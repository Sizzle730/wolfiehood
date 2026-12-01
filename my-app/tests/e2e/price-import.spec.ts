import { expect, test } from "@playwright/test";
import { closeDatabase, connectDatabase, query } from "../../db/db";
import { importPrices } from "../../scripts/priceImporter";

const symbol = 'TEST.PRICES';
const friday = '2025-11-28';
const saturday = '2025-11-29';
const monday = '2025-12-01';

function bar() {
    return { T: symbol, o: 10, h: 12, l: 9, c: 11.25, v: 100 };
}

function marketDay() {
    return Response.json({ status: 'OK', resultsCount: 1, results: [bar()] });
}

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.afterAll(closeDatabase);

test.beforeEach(async () => {
    await query(`TRUNCATE daily_prices, imported_dates`);
    await query(
        `INSERT INTO securities (symbol, company_name, is_nasdaq)
         VALUES ($1, 'Price test security', true)
         ON CONFLICT (symbol) DO UPDATE SET is_nasdaq = true`,
        [symbol],
    );
});

test('prices retry, checkpoint zero rows, and resume after a failure', async () => {
    const calls: string[] = [];
    const waits: number[] = [];
    await expect(importPrices({
        from: friday,
        through: monday,
        wait: async (ms) => { waits.push(ms); },
        requestDay: async (date) => {
            calls.push(date);

            if (calls.length === 1) {
                return new Response(null, {
                    status: 429,
                    headers: { 'Retry-After': '30' ,}
                });
            }
            if (date === friday) return marketDay();
            if (date === monday) return new Response(null, { status: 503 });

            return Response.json({ status: 'OK', resultsCount: 0 });
        },
    })).rejects.toThrow(`${monday}: Massive returned HTTP 503`);

    expect(calls).toEqual([friday, friday, saturday, '2025-11-30', monday]);
    expect(waits).toEqual([30_000, 12_500, 12_500, 12_500]);
    expect(await query('SELECT date::text, row_count FROM imported_dates ORDER BY date')).toEqual([
        { date: friday, row_count: 1 },
        { date: saturday, row_count: 0 },
        { date: '2025-11-30', row_count: 0 },
    ]);
    expect(await query('SELECT date::text, close_price::text, volume::text FROM daily_prices')).toEqual([
        { date: friday, close_price: '11.25', volume: '100' },
    ]);

    const resumed: string[] = [];
    const options = {
        from: friday,
        through: monday,
        requestDay: async (date: string) => {
            resumed.push(date);
            return marketDay();
        },
    };

    expect(await importPrices(options)).toBe(1);
    expect(await importPrices(options)).toBe(0);
    expect(resumed).toEqual([monday]);
    expect(await query('SELECT date::text FROM daily_prices ORDER BY date')).toEqual([
        { date: friday },
        { date: monday },
    ]);
});

test('a failed price write rolls back its checkpoint', async () => {
    await expect(importPrices({
        from: friday,
        through: friday,
        requestDay: async () => {
            await query('DELETE FROM securities WHERE symbol = $1', [symbol]);
            return marketDay();
        },
    })).rejects.toThrow(/foreign key/);

    expect(await query('SELECT date FROM daily_prices')).toEqual([]);
    expect(await query('SELECT date FROM imported_dates')).toEqual([]);
});