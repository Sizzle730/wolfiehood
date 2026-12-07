import { expect, test } from '@playwright/test';
import bcrypt from 'bcrypt';
import { closeDatabase, connectDatabase, query } from '../../db/db';

const credentials = { email: 'detail@example.test', password: 'stock-fixture-password' };
const resetFixtures = () => query('TRUNCATE users, securities, imported_dates CASCADE');

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.beforeEach(async () => {
    await resetFixtures();
    await query(
        'INSERT INTO users (email, username, password_hash) VALUES ($1, $2, $3)',
        [credentials.email, 'Detail Fixture', await bcrypt.hash(credentials.password, 4)],
    );
    await query(`
        INSERT INTO securities (
            symbol, company_name, exchange, sector, is_sp500, is_nasdaq,
            fiscal_year, revenue, net_income, eps, total_assets, liabilities, equity,
            shares_outstanding, sub_industry
        ) VALUES (
            'DETAIL', 'Detail Fixture', 'NASDAQ', 'Technology', true, true,
            2025, 2000, 500, 5, 2500, 1000, 1500, 1000, 'Semiconductors'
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

        INSERT INTO comments (author_id, security_id, content)
        SELECT u.id, s.id, fixture.content
        FROM (VALUES
            ('DETAIL', 'Watching the next earnings report.'),
            ('SHORT', 'This belongs to a different stock.')
        ) AS fixture(symbol, content)
        JOIN securities AS s ON s.symbol = fixture.symbol
        JOIN users AS u ON u.email = 'detail@example.test';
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
        subIndustry: 'Semiconductors',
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

test('a guest can research a stock from Markets and open its Lists results', async ({ page }) => {
    await page.goto('/markets?q=DETAIL');
    const search = page.getByRole('region', { name: 'Find Stocks' });
    await search.getByRole('link', { name: 'DETAIL', exact: true }).click();
    await expect(page).toHaveURL('/stock/DETAIL');
    await expect(page.getByRole('heading', { name: 'Comments (1)', exact: true })).toBeVisible();
    await expect(page.getByText('Watching the next earnings report.')).toBeVisible();
    await expect(page.getByText('This belongs to a different stock.')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Add a comment' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'DETAIL', exact: true })).toBeVisible();
    await expect(page.getByText('NASDAQ · Technology · Semiconductors · Indexes: S&P 500, NASDAQ')).toBeVisible();

    const statistics = page.getByRole('region', { name: 'Statistics' });
    const dayHigh = statistics.locator('dl > div').filter({ has: page.getByText('Day high', { exact: true }) });
    await expect(dayHigh.getByText('$110.00', { exact: true })).toBeVisible();
    await expect(statistics.locator('time')).toHaveAttribute('datetime', '2026-11-30');
    await expect(page.getByRole('region', { name: 'Returns' }).getByText('+400.00%')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Fundamentals (FY 2025)' })).toBeVisible();

    const ratings = page.getByRole('region', { name: 'Published list ratings' });
    await expect(ratings.getByText('3 published lists')).toBeVisible();
    await expect(ratings.getByText('$130.00')).toBeVisible();
    await ratings.getByRole('link', { name: 'View lists containing DETAIL' }).click();
    await expect(page).toHaveURL('/lists?scope=browse&symbol=DETAIL');
    await expect(page.getByRole('textbox', { name: 'Contains symbol' })).toHaveValue('DETAIL');
});

test('a signed-in user can post a stock comment that survives reload', async ({ page }) => {
    const login = await page.request.post('/api/auth/login', { data: credentials });
    expect(login.status()).toBe(204);

    await page.goto('/stock/DETAIL');
    await expect(page.getByLabel('Account menu for Detail Fixture', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'DETAIL', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Published list ratings' })).toBeVisible();

    const content = 'I am following this stock.';
    await page.getByRole('textbox', { name: 'Add a comment' }).fill(content);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page.getByText(content, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Comments (2)', exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText(content, { exact: true })).toBeVisible();
});

test('missing data and unknown symbols render their expected states', async ({ page }) => {
    await page.goto('/stock/UNPRICED');
    await expect(page.getByText('No closing prices are available.')).toBeVisible();
    await expect(page.getByText('Annual fundamentals are unavailable.')).toBeVisible();
    await expect(page.getByText('No published lists include UNPRICED yet.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Returns' }).getByText('Unavailable')).toHaveCount(5);

    await page.goto('/stock/NO-SUCH-SYMBOL');
    await expect(page.getByRole('heading', { name: /Page not found/ })).toBeVisible();
});

test('draft item API creates a draft atomically and appends without duplicates', async ({ request }) => {
    const login = await request.post('/api/auth/login', { data: credentials });
    expect(login.status()).toBe(204);

    const [stock] = await query<{ id: string }>("SELECT id FROM securities WHERE symbol = 'DETAIL'");
    const [second] = await query<{ id: string }>("SELECT id FROM securities WHERE symbol = 'SHORT'");
    const missing = await request.post('/api/lists', { data: { firstItem: { securityId: '10000000-0000-4000-8000-000000000000', rating: 1 } } });
    expect(missing.status()).toBe(404);

    const choices = await request.get('/api/lists?scope=myDrafts');
    expect(await choices.json()).toMatchObject({ total: 1 });

    const created = await request.post('/api/lists', { data: { firstItem: { securityId: stock.id, rating: 1 } } });
    expect(created.status()).toBe(201);

    const draft = await created.json();
    expect(draft).toMatchObject({ publishedAt: null, stockCount: 1, previewSymbols: ['DETAIL'] });

    const url = `/api/lists/${draft.id}/items`;
    const data = { securityId: second.id, rating: -1 };
    const responses = await Promise.all([request.post(url, { data }), request.post(url, { data })]);
    expect(responses.map((response) => response.status()).sort()).toEqual([201, 409]);

    const updated = await request.get(`/api/lists/${draft.id}`);
    expect(await updated.json()).toMatchObject({
        stockCount: 2,
        items: [
            { symbol: 'DETAIL', rating: 1, positionIndex: 0 },
            { symbol: 'SHORT', rating: -1, positionIndex: 1 },
        ],
    });
});

test('draft item API enforces sign-in, ownership, and publication', async ({ request }) => {
    const [stock] = await query<{ id: string }>("SELECT id FROM securities WHERE symbol = 'SHORT'");
    const [published] = await query<{ id: string }>("SELECT id FROM lists WHERE title = 'Published A'");
    const data = { securityId: stock.id, rating: 0 };
    const ownPublishedUrl = `/api/lists/${published.id}/items`;
    expect((await request.post(ownPublishedUrl, { data })).status()).toBe(401);

    const login = await request.post('/api/auth/login', { data: credentials });
    expect(login.status()).toBe(204);
    expect((await request.post(ownPublishedUrl, { data })).status()).toBe(409);

    const [other] = await query<{ id: string }>(`
        INSERT INTO users (email, username, password_hash)
        VALUES ('other-drafts@example.test', 'Other Owner', 'unused') RETURNING id
    `);
    const lists = await query<{ id: string; published_at: Date | null }>(`
        INSERT INTO lists (owner_id, published_at) VALUES ($1, NULL), ($1, now())
        RETURNING id, published_at
    `, [other.id]);
    for (const list of lists) {
        const response = await request.post(`/api/lists/${list.id}/items`, { data });
        expect(response.status()).toBe(list.published_at ? 403 : 404);
    }
});

test('Add to List offers drafts, rejects a duplicate, and opens the new draft', async ({ page }) => {
    const [draft] = await query<{ id: string }>("SELECT id FROM lists WHERE published_at IS NULL");
    await page.goto('/stock/DETAIL');
    await expect(page.getByRole('heading', { name: 'DETAIL', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add to List', exact: true })).toHaveCount(0);

    const login = await page.request.post('/api/auth/login', { data: credentials });
    expect(login.status()).toBe(204);
    await page.reload();
    await page.getByRole('button', { name: 'Add to List', exact: true }).click();

    const modal = page.getByRole('dialog', { name: 'Add DETAIL to a list' });
    const draftPicker = modal.getByRole('combobox', { name: 'Draft', exact: true });
    const submit = modal.getByRole('button', { name: 'Add to List', exact: true });
    await expect(draftPicker.locator('option')).toHaveCount(2);
    await draftPicker.selectOption(draft.id);
    await submit.click();
    await expect(modal.getByRole('alert')).toHaveText('This draft already contains this stock.');
    await draftPicker.selectOption('');
    await modal.getByRole('combobox', { name: 'Rating' }).selectOption('-1');
    await submit.click();
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]+$/);

    const item = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'DETAIL', exact: true }) });
    await expect(item.getByRole('cell', { name: 'Sell', exact: true })).toBeVisible();
});