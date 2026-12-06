import { expect, test } from '@playwright/test';
import { closeDatabase, connectDatabase, query } from '../../db/db';

const resetFixtures = () => query('TRUNCATE users, securities, imported_dates CASCADE');

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.beforeEach(async () => {
    await resetFixtures();
    await query(`
        INSERT INTO securities (
            symbol, company_name, exchange, sector, is_sp500, is_nasdaq,
            fiscal_year, revenue, net_income, eps, total_assets, liabilities, equity,
            shares_outstanding
        ) VALUES (
            'DETAIL', 'Detail Fixture', 'NASDAQ', 'Technology', true, true,
            2025, 2000, 500, 5, 2500, 1000, 1500, 1000
        );

        INSERT INTO securities (symbol, company_name, security_type)
        VALUES ('SHORT', 'Short History Fixture', 'ETF'), ('UNPRICED', 'Unpriced Fixture', 'ETF');

        INSERT INTO daily_prices (
            security_id, date, open_price, high_price, low_price, close_price, volume
        )
        SELECT s.id, b.day::date, b.open, b.high, b.low, b.close, b.volume
        FROM (VALUES
            ('DETAIL', '2025-11-28', 20, 1000, 1, 20, 200),
            ('DETAIL', '2026-05-29', 24, 26, 22, 25, 200),
            ('DETAIL', '2026-08-28', 38, 42, 37, 40, 200),
            ('DETAIL', '2026-10-30', 49, 55, 45, 50, 200),
            ('DETAIL', '2026-11-20', 75, 82, 74, 80, 200),
            ('DETAIL', '2026-11-24', 85, 96, 84, 95, 200),
            ('DETAIL', '2026-11-27', 77, 82, 75, 80, 200),
            ('DETAIL', '2026-11-30', 95, 110, 90, 100, 400),
            ('SHORT', '2026-11-30', 20, 30, 18, 22, 100)
        ) AS b(symbol, day, open, high, low, close, volume)
        JOIN securities AS s ON s.symbol = b.symbol;

        INSERT INTO imported_dates (date, row_count)
        VALUES ('2026-11-28', 0), ('2026-11-29', 0);

        INSERT INTO users (email, username, password_hash)
        VALUES ('detail@example.test', 'Detail Fixture', 'unused-in-guest-tests');

        WITH seeded_lists AS (
            INSERT INTO lists (owner_id, title, published_at)
            SELECT u.id, fixture.title, fixture.published_at::timestamptz
            FROM users AS u
            CROSS JOIN (VALUES
                ('Published A', '2026-11-27'), ('Published B', '2026-11-28'),
                ('Published C', '2026-11-29'), ('Draft', NULL)
            ) AS fixture(title, published_at)
            WHERE u.email = 'detail@example.test'
            RETURNING id, title
        )
        INSERT INTO list_items (list_id, security_id, rating, target_price, position_index)
        SELECT l.id, s.id, fixture.rating, fixture.target, 0
        FROM seeded_lists AS l
        JOIN (VALUES
            ('Published A', 2, 120), ('Published B', 1, 140),
            ('Published C', -2, NULL), ('Draft', 2, 1000)
        ) AS fixture(title, rating, target) ON fixture.title = l.title
        JOIN securities AS s ON s.symbol = 'DETAIL';
    `);
});

test.afterAll(async () => {
    try {
        await resetFixtures();
    } finally {
        await closeDatabase();
    }
});

test('returns prices, fundamentals, and only published ratings to guests', async ({ request }) => {
    const response = await request.get('/api/stocks/detail');
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');
    expect(await response.json()).toEqual({
        id: expect.any(String),
        symbol: 'DETAIL',
        companyName: 'Detail Fixture',
        exchange: 'NASDAQ',
        sector: 'Technology',
        indexMemberships: ['SP500', 'NASDAQ'],
        market: {
            asOf: '2026-11-30', close: '100', dayChangePercent: 25,
            open: '95', dayHigh: '110', dayLow: '90', volume: '400',
            averageVolume: '225', fiftyTwoWeekHigh: '110', fiftyTwoWeekLow: '22',
            marketCap: '100000', peRatio: 20,
        },
        returns: { oneWeek: 25, oneMonth: 100, threeMonths: 150, sixMonths: 300, oneYear: 400 },
        fundamentals: {
            fiscalYear: 2025, revenue: '2000', netIncome: '500', eps: '5',
            assets: '2500', liabilities: '1000', equity: '1500',
        },
        ratingSummary: {
            strongBuy: 1, buy: 1, hold: 0, sell: 0, strongSell: 1, averageTargetPrice: '130',
        },
    });
});

test('returns nulls for missing history, fundamentals, prices, and targets', async ({ request }) => {
    const short = await request.get('/api/stocks/SHORT');
    expect(short.status()).toBe(200);
    expect(await short.json()).toMatchObject({
        market: { close: '22', dayChangePercent: null, marketCap: null, peRatio: null },
        returns: { oneWeek: null, oneMonth: null, threeMonths: null, sixMonths: null, oneYear: null },
        fundamentals: null,
        ratingSummary: { strongBuy: 0, buy: 0, hold: 0, sell: 0, strongSell: 0, averageTargetPrice: null },
    });

    const unpriced = await request.get('/api/stocks/UNPRICED');
    expect(unpriced.status()).toBe(200);
    expect(await unpriced.json()).toMatchObject({ symbol: 'UNPRICED', market: null });
});

test('returns 404 for an unknown symbol', async ({ request }) => {
    for (const symbol of ['NO-SUCH-SYMBOL', '%00']) {
        const response = await request.get(`/api/stocks/${symbol}`);
        expect(response.status()).toBe(404);
        expect(await response.json()).toEqual({ message: 'Stock not found.' });
    }
});