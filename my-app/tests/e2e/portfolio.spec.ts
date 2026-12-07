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

test('buys from the Stock Screen and sells from Portfolio', async ({ page }) => {
    await query(`
        INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
        VALUES ($1, '2026-11-27', 25, 25, 25, 25, 100)
    `, [stockId]);

    await page.goto('/stock/PORT');
    await expect(page.getByRole('heading', { name: 'PORT', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Trade', exact: true })).toHaveCount(0);

    await signIn(page.request);
    await page.reload();
    await page.getByRole('button', { name: 'Trade', exact: true }).click();

    const modal = page.getByRole('dialog', { name: 'Trade PORT' });
    const shares = modal.getByRole('spinbutton', { name: 'Shares' });
    const placeOrder = modal.getByRole('button', { name: 'Place Order' });
    await expect(modal.getByRole('button', { name: 'Buy', pressed: true })).toBeVisible();
    await expect(placeOrder).toBeDisabled();
    await shares.fill('10');
    await expect(modal.getByText('$250.00', { exact: true })).toBeVisible();
    await placeOrder.click();
    await expect(page.getByText('Bought 10 shares of PORT at $25.00 per share.')).toBeVisible();
    await expect(modal).toHaveCount(0);

    await page.getByRole('link', { name: 'Portfolio', exact: true }).click();
    await expect(page).toHaveURL('/portfolio');
    const positions = page.getByRole('table', { name: 'Positions' });
    await expect(positions.getByRole('cell', { name: '10', exact: true })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Trade history' }).getByRole('cell', { name: 'Buy' })).toBeVisible();

    await positions.getByRole('button', { name: 'Sell PORT' }).click();
    await expect(modal.getByRole('button', { name: 'Sell', pressed: true })).toBeVisible();
    await shares.fill('11');
    await placeOrder.click();
    await expect(modal.getByRole('alert')).toHaveText('You do not own enough shares.');

    const unchanged = await page.request.get('/api/portfolio');
    expect(unchanged.status()).toBe(200);
    expect(await unchanged.json()).toMatchObject({
        summary: { cash: '99750' },
        positions: [{ securityId: stockId, shares: 10 }],
        tradePage: { total: 1 },
    });
    await shares.fill('10');
    await placeOrder.click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByText('Sold 10 shares of PORT at $25.00 per share.')).toBeVisible();
    await expect(page.getByText('You don’t hold any stocks yet.')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Trade history' }).getByRole('cell', { name: 'Sell' })).toBeVisible();
});

test('portfolio reset requires a signed-in session', async ({ request }) => {
    expect((await request.post('/api/portfolio/reset')).status()).toBe(401);
});

test("portfolio reset clears only the caller's trading data", async ({ request }) => {
    await signIn(request);
    await seedTrades(request);

    const otherId = '10000000-0000-4000-8000-000000000002';
    await query(`
        INSERT INTO users (id, email, username, password_hash, cash)
        VALUES ($1, 'other-portfolio@example.test', 'Other Trader', 'unused', 99900)
    `, [otherId]);
    await query(
        'INSERT INTO positions (user_id, security_id, shares, avg_cost) VALUES ($1, $2, 4, 25)',
        [otherId, stockId],
    );
    await query(
        "INSERT INTO trades (user_id, security_id, side, shares, price) VALUES ($1, $2, 'BUY', 4, 25)",
        [otherId, stockId],
    );
    const [list] = await query<{ id: string }>(`
        INSERT INTO lists (owner_id) SELECT id FROM users WHERE email = $1 RETURNING id
    `, [account.email]);
    await query(`
        INSERT INTO comments (author_id, list_id, content)
        SELECT id, $2, 'Keep this comment' FROM users WHERE email = $1
    `, [account.email, list.id]);

    const response = await request.post('/api/portfolio/reset');
    expect(response.status()).toBe(204);
    expect(await response.text()).toBe('');

    const after = await request.get('/api/portfolio');
    expect(after.status()).toBe(200);
    expect(await after.json()).toEqual({
        summary: { cash: '100000', holdingsValue: '0', equity: '100000', totalReturn: 0, asOf: '2026-11-27' },
        positions: [],
        tradePage: { rows: [], total: 0, page: 1, pageSize: 25 },
    });

    const [other] = await query(`
        SELECT u.cash::text AS cash, p.shares, p.avg_cost::text AS "avgCost",
               (SELECT COUNT(*)::int FROM trades WHERE user_id = u.id) AS "tradeCount"
        FROM users AS u
        JOIN positions AS p ON p.user_id = u.id AND p.security_id = $2
        WHERE u.id = $1
    `, [otherId, stockId]);
    expect(other).toEqual({ cash: '99900', shares: 4, avgCost: '25', tradeCount: 1 });

    const [kept] = await query(`
        SELECT EXISTS (SELECT 1 FROM lists WHERE id = $1) AS list,
               EXISTS (SELECT 1 FROM comments WHERE list_id = $1 AND content = 'Keep this comment') AS comment
    `, [list.id]);
    expect(kept).toEqual({ list: true, comment: true });
});

test('Start Over can be canceled and confirmed from Portfolio', async ({ page }) => {
    await signIn(page.request);
    await seedTrades(page.request);
    const before = await (await page.request.get('/api/portfolio')).json();
    await page.goto('/portfolio');

    const startOver = page.getByRole('button', { name: 'Start Over', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Start over?' });
    await startOver.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(await (await page.request.get('/api/portfolio')).json()).toEqual(before);

    await startOver.click();
    await dialog.getByRole('button', { name: 'Confirm reset', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('You don’t hold any stocks yet.')).toBeVisible();
    await expect(page.getByText('You haven’t placed any trades yet.')).toBeVisible();

    const cash = page.getByRole('region', { name: 'Portfolio summary' }).locator('dl > div').filter({
        has: page.getByText('Cash', { exact: true }),
    });
    await expect(cash.locator('dd')).toHaveText('$100,000.00');
});