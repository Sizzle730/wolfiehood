import 'server-only';

import { query } from '@/db/db';
import type { MarketOverview, StockDetail, StockSearchOptions, StockSearchPage, StockSearchRow } from '@/lib/marketTypes';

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

export const previousTradingSession = `
    SELECT prior.date
    FROM (
        SELECT date
        FROM daily_prices
        WHERE date < latest.date
        ORDER BY date DESC
        LIMIT 1
    ) AS prior
    WHERE (
        SELECT COUNT(*)
        FROM imported_dates
        WHERE date > prior.date AND date < latest.date
    ) = latest.date - prior.date - 1
`;

export async function readOverview(): Promise<MarketOverview> {
    const rows = await query<OverviewRow>(`
        WITH latest AS (
            SELECT date
            FROM daily_prices
            ORDER BY date DESC
            LIMIT 1
        ),
        comparison AS (
            SELECT previous.date
            FROM latest
            CROSS JOIN LATERAL (${previousTradingSession}) AS previous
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

const sortColumns: Record<StockSearchOptions['sort'], string> = {
    symbol: 'symbol',
    name: 'LOWER(company_name)',
    price: 'close_price',
    dayChangePercent: 'day_change_percent',
    volume: 'volume',
};

export async function searchStocks(options: StockSearchOptions): Promise<StockSearchPage> {
    const { q, index, sector, type, minPrice, maxPrice, sort, direction, page, pageSize } = options;
    const sortDirection = direction === 'desc' ? 'DESC' : 'ASC';
    const order = `(close_price IS NULL) ASC, ${sortColumns[sort]} ${sortDirection} NULLS LAST, symbol ASC`;
    const [result] = await query<{ rows: StockSearchRow[]; total: number }>(`
        WITH filtered as (
            SELECT s.id, s.symbol, s.company_name, s.exchange, s.sector, s.security_type,
                   bar.date, bar.close_price, bar.volume
            FROM securities AS s
            LEFT JOIN LATERAL (
                SELECT date, close_price, volume
                FROM daily_prices
                WHERE security_id = s.id
                ORDER BY date DESC
                LIMIT 1
            ) AS bar ON true
            WHERE 
                ($1::text IS NULL
                   OR STRPOS(LOWER(s.symbol), LOWER($1)) > 0
                   OR STRPOS(LOWER(s.company_name), LOWER($1)) > 0)
                AND ($2::text IS NULL OR CASE $2
                     WHEN 'SP500' THEN s.is_sp500
                     WHEN 'DOW30' THEN s.is_dow30
                     WHEN 'NASDAQ' THEN s.is_nasdaq
                     ELSE false END)
                AND ($3::text IS NULL OR LOWER(s.sector) = LOWER($3))
                AND ($4::text IS NULL OR UPPER(s.security_type) = $4)
                AND ($5::numeric IS NULL OR bar.close_price >= $5)
                AND ($6::numeric IS NULL OR bar.close_price <= $6) 
        ),
        comparison_dates AS (
            SELECT latest.date AS latest_date, previous.date AS previous_date
            FROM (SELECT DISTINCT date FROM filtered WHERE date IS NOT NULL) AS latest
            CROSS JOIN LATERAL (${previousTradingSession}) AS previous
        ),
        matching AS (
            SELECT f.id, f.symbol, f.company_name, f.exchange, f.sector, f.security_type,
                   f.close_price, f.volume, ((f.close_price - prior.close_price) * 100 / prior.close_price)::double precision AS day_change_percent
            FROM filtered AS f
            LEFT JOIN comparison_dates AS dates ON dates.latest_date = f.date
            LEFT JOIN daily_prices AS prior ON prior.security_id = f.id AND prior.date = dates.previous_date
        ),
        requested_page AS (
            SELECT *
            FROM matching
            ORDER BY ${order}
            LIMIT $7::int OFFSET (($8::bigint - 1) * $7::int)
        )
        SELECT (SELECT COUNT(*)::int FROM matching) AS total,
               COALESCE(jsonb_agg(jsonb_build_object(
                   'id', id,
                   'symbol', symbol,
                   'companyName', company_name,
                   'exchange', exchange,
                   'sector', sector,
                   'close', close_price::text,
                   'dayChangePercent', day_change_percent,
                   'volume', volume::text,
                   'securityType', CASE UPPER(security_type)
                        WHEN 'STOCK' THEN 'STOCK'
                        WHEN 'ETF' THEN 'ETF'
                    END
               ) ORDER BY ${order}), '[]'::jsonb) AS rows
        FROM requested_page
    `, [q, index, sector, type, minPrice, maxPrice, pageSize, page]);

    return { ...result, page, pageSize };
}

export async function readStockSectors(): Promise<string[]> {
    const rows = await query<{ sector: string }>(`
        SELECT DISTINCT sector
        FROM securities
        WHERE sector IS NOT NULL AND BTRIM(sector) <> ''
        ORDER BY sector
    `);
    return rows.map(({ sector }) => sector);
}

export async function findStockIdentity(symbol: string) {
    const [security] = await query<{ symbol: string; companyName: string }>(
        'SELECT symbol, company_name AS "companyName" FROM securities WHERE symbol = $1',
        [symbol],
    );
    return security ?? null;
}

export async function readStockDetail(symbol: string): Promise<StockDetail | null> {
    const normalizedSymbol = symbol.trim().toUpperCase();
    if (!normalizedSymbol || normalizedSymbol.includes('\0')) return null;

    const [stock] = await query<StockDetail>(`
        SELECT s.id, s.symbol, s.company_name AS "companyName", s.exchange, s.sector,
            array_remove(ARRAY[
                CASE WHEN s.is_sp500 THEN 'SP500' END,
                CASE WHEN s.is_dow30 THEN 'DOW30' END,
                CASE WHEN s.is_nasdaq THEN 'NASDAQ' END
            ], NULL) AS "indexMemberships",
            CASE WHEN latest.date IS NOT NULL THEN jsonb_build_object(
                'asOf', latest.date::text,
                'close', latest.close_price::text,
                'dayChangePercent', ((latest.close_price - prior.close_price) * 100 / prior.close_price)::double precision,
                'open', latest.open_price::text,
                'dayHigh', latest.high_price::text,
                'dayLow', latest.low_price::text,
                'volume', latest.volume::text,
                'averageVolume', recent.average_volume,
                'fiftyTwoWeekHigh', range_stats.high,
                'fiftyTwoWeekLow', range_stats.low,
                'marketCap', CASE WHEN s.shares_outstanding > 0 THEN (latest.close_price * s.shares_outstanding)::text END,
                'peRatio', CASE WHEN s.eps > 0 THEN (latest.close_price / s.eps)::double precision END
            ) END AS market,
            period_returns.summary AS returns,
            CASE WHEN s.fiscal_period_end IS NOT NULL OR s.fiscal_year IS NOT NULL
                THEN jsonb_build_object(
                    'fiscalYear', s.fiscal_year,
                    'revenue', s.revenue::text,
                    'netIncome', s.net_income::text,
                    'eps', s.eps::text,
                    'assets', s.total_assets::text,
                    'liabilities', s.liabilities::text,
                    'equity', s.equity::text
                )
            END AS fundamentals,
            ratings.summary AS "ratingSummary"
        FROM securities AS s
        LEFT JOIN LATERAL (
            SELECT date, open_price, high_price, low_price, close_price, volume
            FROM daily_prices
            WHERE security_id = s.id
            ORDER BY date DESC
            LIMIT 1
        ) AS latest ON true
        LEFT JOIN LATERAL (${previousTradingSession}) AS previous ON true
        LEFT JOIN daily_prices AS prior ON prior.security_id = s.id AND prior.date = previous.date
        CROSS JOIN LATERAL (
            SELECT ROUND(AVG(volume))::text AS average_volume
            FROM (
                SELECT volume
                FROM daily_prices
                WHERE security_id = s.id
                ORDER BY date DESC
                LIMIT 30
            ) AS recent_bars
        ) AS recent
        CROSS JOIN LATERAL (
            SELECT MAX(high_price)::text AS high, MIN(low_price)::text AS low
            FROM daily_prices
            WHERE security_id = s.id AND date > latest.date - 364 AND date <= latest.date
        ) AS range_stats
        CROSS JOIN LATERAL (
            SELECT jsonb_object_agg(period.name, ((latest.close_price - base.close_price) * 100 / base.close_price)::double precision) AS summary
            FROM (VALUES ('oneWeek', INTERVAL '1 week'), ('oneMonth', INTERVAL '1 month'), ('threeMonths', INTERVAL '3 months'),
                         ('sixMonths', INTERVAL '6 months'), ('oneYear', INTERVAL '1 year')) AS period(name, span)
            LEFT JOIN LATERAL (
                SELECT close_price
                FROM daily_prices
                WHERE security_id = s.id AND date <= (latest.date - period.span)::date
                ORDER BY date DESC
                LIMIT 1
            ) AS base ON true
        ) AS period_returns
        CROSS JOIN LATERAL (
            SELECT jsonb_build_object(
                'strongBuy', COUNT(*) FILTER (WHERE item.rating = 2),
                'buy', COUNT(*) FILTER (WHERE item.rating = 1),
                'hold', COUNT(*) FILTER (WHERE item.rating = 0),
                'sell', COUNT(*) FILTER (WHERE item.rating = -1),
                'strongSell', COUNT(*) FILTER (WHERE item.rating = -2),
                'averageTargetPrice', trim_scale(AVG(item.target_price))::text
            ) AS summary
            FROM list_items AS item
            JOIN lists AS list ON list.id = item.list_id
            WHERE item.security_id = s.id AND list.published_at IS NOT NULL
        ) AS ratings
        WHERE s.symbol = $1
    `, [normalizedSymbol]);

    return stock ?? null;
}