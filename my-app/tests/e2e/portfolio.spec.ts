import { expect, test, type APIRequestContext } from '@playwright/test';
import bcrypt from 'bcrypt';
import { closeDatabase, connectDatabase, query } from '../../db/db';

const account = { email: 'portfolio@example.test', password: 'portfolio-test-password' };
const stockId = '20000000-0000-4000-8000-000000000001';
const reset = () => query('TRUNCATE users, securities, imported_dates CASCADE');

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.beforeEach(async () => {
    await reset();
    await query(
        'INSERT INTO users (email, username, password_hash) VALUES ($1, $2, $3)',
        [account.email, 'Portfolio Fixture', await bcrypt.hash(account.password, 4)],
    );
    await query(
        "INSERT INTO securities (id, symbol, company_name) VALUES ($1, 'PORT', 'Portfolio Fixture Stock')",
        [stockId],
    );
});

test.afterAll(async () => {
    try {
        await reset();
    } finally {
        await closeDatabase();
    }
});

async function signIn(request: APIRequestContext) {
    const response = await request.post('/api/auth/login', { data: account });
    expect(response.status()).toBe(204);
}

async function seedTrades(request: APIRequestContext) {
    await query(`
        INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
        VALUES ($1, '2026-11-26', 20, 20, 20, 20, 100)
    `, [stockId]);
    const buy = await request.post('/api/trades', { data: { securityId: stockId, side: 'BUY', shares: 10 } });
    expect(buy.status()).toBe(201);

    await query(`
        INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
        VALUES ($1, '2026-11-27', 25, 25, 25, 25, 100)
    `, [stockId]);
    const sell = await request.post('/api/trades', { data: { securityId: stockId, side: 'SELL', shares: 2 } });
    expect(sell.status()).toBe(201);

    return { buyId: (await buy.json()).id, sellId: (await sell.json()).id };
}

test('portfolio API requires a signed-in session', async ({ request }) => {
    expect((await request.get('/api/portfolio')).status()).toBe(401);
});

test('portfolio API returns starting cash and empty data for a new account', async ({ request }) => {
    await signIn(request);
    const response = await request.get('/api/portfolio');
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');
    expect(await response.json()).toEqual({
        summary: { cash: '100000', holdingsValue: '0', equity: '100000', totalReturn: 0, asOf: null },
        positions: [],
        tradePage: { rows: [], total: 0, page: 1, pageSize: 25 },
    });
});

test('portfolio API values positions and pages from newest fill to oldest', async ({ request }) => {
    await signIn(request);
    const { buyId, sellId } = await seedTrades(request);

    const first = await request.get('/api/portfolio?tradePageSize=1');
    expect(first.status()).toBe(200);
    expect(await first.json()).toMatchObject({
        summary: { cash: '99850', holdingsValue: '200', equity: '100050', totalReturn: 0.0005, asOf: '2026-11-27' },
        positions: [{
            securityId: stockId, symbol: 'PORT', shares: 8, avgCost: '20',
            close: '25', dayChangePercent: 25, value: '200', gainPercent: 25,
        }],
        tradePage: { rows: [{ id: sellId, side: 'SELL', shares: 2, price: '25', total: '50' }], total: 2, page: 1, pageSize: 1 },
    });

    const second = await request.get('/api/portfolio?tradePage=2&tradePageSize=1');
    expect(second.status()).toBe(200);
    expect(await second.json()).toMatchObject({
        tradePage: { rows: [{ id: buyId, side: 'BUY', shares: 10, price: '20', total: '200' }], total: 2, page: 2, pageSize: 1 },
    });

    const pastEnd = await request.get('/api/portfolio?tradePage=3&tradePageSize=1');
    expect(await pastEnd.json()).toMatchObject({ tradePage: { rows: [], total: 2, page: 3 } });

    for (const parameters of ['tradePage=0', 'tradePageSize=101', 'tradePage=1&tradePage=2']) {
        expect((await request.get(`/api/portfolio?${parameters}`)).status(), parameters).toBe(400);
    }
});

test('portfolio screen shows the empty state after sign-in', async ({ page }) => {
    await page.goto('/portfolio');
    await expect(page).toHaveURL('/login');

    await signIn(page.request);
    await page.goto('/portfolio');
    await expect(page.getByRole('heading', { name: 'My Portfolio' })).toBeVisible();
    await expect(page.getByText('You don’t hold any stocks yet.')).toBeVisible();
    await expect(page.getByText('You haven’t placed any trades yet.')).toBeVisible();
});

test('portfolio screen shows valuation and lets the user page through trades', async ({ page }) => {
    await signIn(page.request);
    await seedTrades(page.request);
    await page.goto('/portfolio?tradePageSize=1');

    await expect(page.getByRole('region', { name: 'Portfolio summary' }).getByText('$100,050.00')).toBeVisible();
    await expect(page.locator('header time').filter({ hasText: 'Nov 27, 2026' })).toHaveAttribute('datetime', '2026-11-27');

    const positions = page.getByRole('table', { name: 'Positions' });
    await expect(positions.getByRole('link', { name: 'PORT' })).toHaveAttribute('href', '/stock/PORT');

    const history = page.getByRole('table', { name: 'Trade history' });
    await expect(history.getByRole('cell', { name: 'Sell', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Next', exact: true }).click();
    await expect(page).toHaveURL('/portfolio?tradePage=2&tradePageSize=1');
    await expect(history.getByRole('cell', { name: 'Buy', exact: true })).toBeVisible();
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
});