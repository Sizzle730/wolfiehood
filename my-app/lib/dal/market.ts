import 'server-only';

import { query } from '@/db/db';
import type { MarketOverview, StockSearchRow } from '@/lib/marketTypes';

interface OverviewRow extends StockSearchRow {
    asOf: string;
    close: string;
    volume: string;
    isSp500: boolean;
    isDow30: boolean;
    isNasdaq: boolean;
};

const indexMemberships = [
    { index: 'SP500', membership: 'isSp500' },
    { index: 'DOW30', membership: 'isDow30' },
    { index: 'NASDAQ', membership: 'isNasdaq' },
] as const;

function summarize(rows: OverviewRow[]) {
    let total = 0;
    let count = 0;
    let advancers = 0;
    let decliners = 0;
    for (const { dayChangePercent } of rows) {
        if (dayChangePercent === null) continue;
        total += dayChangePercent;
        count++;
        if (dayChangePercent > 0) advancers++;
        if (dayChangePercent < 0) decliners++;
    }

    return {
        dayChangePercent: count === 0 ? null : total / count,
        advancers,
        decliners,
        comparedMembers: count,
    };
}

function topFive(rows: OverviewRow[], compare: (left: OverviewRow, right: OverviewRow) => number): StockSearchRow[] {
    return rows
        .sort((left, right) => compare(left, right) || left.symbol.localeCompare(right.symbol))
        .slice(0, 5)
        .map(({ id, symbol, companyName, exchange, sector, close, dayChangePercent, volume }) =>
            ({ id, symbol, companyName, exchange, sector, close, dayChangePercent, volume })
        );
}

function byVolumeDescending(left: OverviewRow, right: OverviewRow): number {
    const leftVolume = BigInt(left.volume);
    const rightVolume = BigInt(right.volume);
    if (leftVolume === rightVolume) return 0;
    return leftVolume > rightVolume ? -1 : 1;
}

export async function readOverview(): Promise<MarketOverview> {
    const rows = await query<OverviewRow>(`
        WITH latest AS (
            SELECT date
            FROM daily_prices
            ORDER BY date DESC
            LIMIT 1
        ),
        prior AS (
            SELECT date
            FROM daily_prices
            WHERE date < (SELECT date FROM latest)
            ORDER BY date DESC
            LIMIT 1
        ),
        comparison AS (
            SELECT prior.date
            FROM prior
            CROSS JOIN latest
            WHERE (
                SELECT COUNT(*)
                FROM imported_dates
                WHERE date > prior.date AND date < latest.date
            ) = latest.date - prior.date - 1
        )
        SELECT s.id, s.symbol, s.company_name AS "companyName", s.exchange, s.sector,
               s.is_sp500 AS "isSp500", s.is_dow30 AS "isDow30", s.is_nasdaq AS "isNasdaq",
               current_bar.date::text AS "asOf",
               current_bar.close_price::text AS close,
               ((current_bar.close_price - prior_bar.close_price) * 100 / prior_bar.close_price)::double precision AS "dayChangePercent",
               current_bar.volume::text AS volume
        FROM latest
        JOIN daily_prices AS current_bar ON current_bar.date = latest.date
        JOIN securities AS s ON s.id = current_bar.security_id
        LEFT JOIN daily_prices AS prior_bar
            ON prior_bar.security_id = current_bar.security_id
            AND prior_bar.date = (SELECT date FROM comparison)
    `);

    const asOf = rows[0]?.asOf ?? null;
    if (asOf === null) {
        return {
            asOf: null,
            indexSummaries: [],
            sectorSummaries: [],
            gainers: [],
            losers: [],
            mostActive: [],
        };
    }

    const bySector = new Map<string, OverviewRow[]>();
    for (const row of rows) {
        if (!row.sector) continue;
        const members = bySector.get(row.sector);
        if (members) members.push(row);
        else bySector.set(row.sector, [row]);
    }

    const sp500 = rows.filter((row) => row.isSp500);
    const byChange = (left: OverviewRow, right: OverviewRow) => (left.dayChangePercent ?? 0) - (right.dayChangePercent ?? 0);
    return {
        asOf,
        indexSummaries: indexMemberships.map(({ index, membership }) => ({
            index,
            ...summarize(rows.filter((row) => row[membership])),
        })),
        sectorSummaries: [...bySector]
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([sector, members]) => ({
                sector,
                dayChangePercent: summarize(members).dayChangePercent,
            })),
        gainers: topFive(
            sp500.filter((row) => (row.dayChangePercent ?? 0) > 0),
            (left, right) => byChange(right, left),
        ),
        losers: topFive(
            sp500.filter((row) => (row.dayChangePercent ?? 0) < 0),
            byChange,
        ),
        mostActive: topFive(rows, byVolumeDescending),
    };
}