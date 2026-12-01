import { setTimeout as sleep } from "node:timers/promises";
import { query, withTransaction } from "../db/db";
import { time } from "node:console";
import { stat } from "node:fs";

const REQUEST_SPACING_MS = 12_500;
const DEFAULT_RETRY_MS = 60_000;
const MAX_ATTEMPTS = 4;
const DAY_MS = 86_400_000;

interface PriceRow {
    security_id: string;
    open_price: number;
    high_price: number;
    low_price: number;
    close_price: number;
    volume: number;
}

interface ImportOptions {
    from: string;
    through: string;
    requestDay: (date: string) => Promise<Response>;
    wait?: (ms: number) => Promise<void>;
}

function dayTimestamp(value: string): number {
    const timestamp = Date.parse(value + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
        throw new Error(`Invalid date "${value}". Use YYYY-MM-DD`);
    }

    return timestamp;
}

function retryDelay(header: string | null): number {
    if (!header) return DEFAULT_RETRY_MS;

    const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
    if (!Number.isFinite(delay) || delay < 0) return DEFAULT_RETRY_MS;
    if (delay > 2_147_483_647) throw new Error('Massive retry window is too long. Rerun later.');
    return Math.max(delay, REQUEST_SPACING_MS);
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function price(value: unknown, symbol: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        throw new Error(`Invalid OHLC value for ${symbol}.`);
    }
    return value;
}

function readRows(payload: unknown, ids: Map<string, string>): PriceRow[] {
    const { status, resultsCount, results } = record(payload);
    const bars = results === undefined ? [] : results;
    if (status !== 'OK' || !Array.isArray(bars) || resultsCount !== bars.length) {
        throw new Error('Unexpected massive response. Date was left unfinished.');
    }

    const rows = new Map<string, PriceRow>();
    for (const result of bars) {
        const { T, o, h, l, c, v } = record(result);
        if (typeof T !== 'string' || !T) throw new Error('Massive bar has no ticker.');

        const securityId = ids.get(T);
        if (!securityId) continue;
        if (rows.has(securityId)) throw new Error(`Duplicate Massive bar for ${T}.`);
        if (typeof v !== 'number' || v < 0 || !Number.isSafeInteger(Math.round(v))) {
            throw new Error(`Invalid volume for ${T}.`);
        }

        rows.set(securityId, {
            security_id: securityId,
            open_price: price(o, T),
            high_price: price(h, T),
            low_price: price(l, T),
            close_price: price(c, T),
            volume: Math.round(v),
        });
    }

    if (bars.length > 0 && rows.size === 0) {
        throw new Error('Massive returned bars, but none matched the stock universe.');
    }

    return [...rows.values()];
}

async function saveDay(date: string, rows: PriceRow[]): Promise<boolean> {
    return withTransaction(async (client) => {
        const checkpoint = await client.query(
            `INSERT INTO imported_dates (date, row_count) VALUES ($1, $2)
             ON CONFLICT (date) DO NOTHING RETURNING date`,
            [date, rows.length],
        );
        if (checkpoint.rowCount === 0) return false;
        if (rows.length === 0) return true;

        await client.query(
            `INSERT INTO daily_prices
                (security_id, date, open_price, high_price, low_price, close_price, volume)
             SELECT security_id, $1::date, open_price, high_price, low_price, close_price, volume
             FROM jsonb_to_recordset($2::jsonb) AS bars (
                security_id uuid, open_price numeric, high_price numeric,
                low_price numeric, close_price numeric, volume bigint
             )
             ON CONFLICT(security_id, date) DO UPDATE SET
                open_price = EXCLUDED.open_price,
                high_price = EXCLUDED.high_price,
                low_price = EXCLUDED.low_price,
                close_price = EXCLUDED.close_price,
                volume = EXCLUDED.volume`,
            [date, JSON.stringify(rows)],
        );

        return true;
    });
}

export async function importPrices({ from, through, requestDay, wait = sleep }: ImportOptions) {
    const first = dayTimestamp(from);
    const last  = dayTimestamp(through);
    if (first > last) throw new Error('The start date must be on or before the end date.');

    const securities = await query<{ id: string; symbol: string }>(
        `SELECT id, symbol FROM securities WHERE is_nasdaq OR is_sp500 OR is_dow30`,
    );
    if (securities.length === 0) throw new Error('Run the following command first: npm run import:universe');

    const ids = new Map(securities.map(({ symbol, id }) => [symbol, id]));
    const checkpoints = await query<{ date: string }>(
        `SELECT date::text AS date FROM imported_dates WHERE date BETWEEN $1 and $2`,
        [from, through],
    );
    const finished = new Set(checkpoints.map(({ date }) => date));
    let delay = 0;
    let imported = 0;

    async function fetchDay(date: string): Promise<PriceRow[]> {
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            if (delay > 0) await wait(delay);

            const response = await requestDay(date);
            delay = REQUEST_SPACING_MS;
            if (response.ok) return readRows(await response.json(), ids);
            await response.body?.cancel();
            if (response.status !== 429 || attempt == MAX_ATTEMPTS) {
                throw new Error(`Massive returned HTTP ${response.status}.`);
            }

            delay = retryDelay(response.headers.get('Retry-After'));
            console.log(`${date}: rate limited, retrying in ${Math.ceil(delay / 1_000)}s.`);
        }

        throw new Error('Massive retry limit reached.');
    }

    for (let time = first; time <= last; time += DAY_MS) {
        const date = new Date(time).toISOString().slice(0, 10);
        if (finished.has(date)) continue;
        try {
            const rows = await fetchDay(date);
            if (await saveDay(date, rows)) {
                imported++;
                console.log(`${date}: saved ${rows.length} price rows.`);
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            throw new Error(`${date}: ${message}`);
        }
    }

    return imported;
}