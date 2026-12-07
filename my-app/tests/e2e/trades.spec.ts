import { expect, test, type APIRequestContext } from '@playwright/test';
import bcrypt from 'bcrypt';
import { closeDatabase, connectDatabase, query } from '../../db/db';

const userId = '10000000-0000-4000-8000-000000000001';
const stockId = '20000000-0000-4000-8000-000000000001';
const unpricedId = '20000000-0000-4000-8000-000000000002';
const zeroPriceId = '20000000-0000-4000-8000-000000000003';
const unknownId = '20000000-0000-4000-8000-000000000004';
const account = { email: 'trade@example.test', password: 'trade-test-password' };
const buy = { securityId: stockId, side: 'BUY', shares: 10 };
const reset = () => query('TRUNCATE users, securities, imported_dates CASCADE');

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.beforeEach(async () => {
    await reset();
    await query(
        'INSERT INTO users (id, email, username, password_hash) VALUES ($1, $2, $3, $4)',
        [userId, account.email, 'Trade Fixture', await bcrypt.hash(account.password, 4)],
    );
    await query(`
        INSERT INTO securities (id, symbol, company_name)
        VALUES ($1, 'TRADE', 'Trade Fixture'), ($2, 'NOQUOTE', 'Unpriced Fixture'),
               ($3, 'ZEROQUOTE', 'Zero Close Fixture')
    `, [stockId, unpricedId, zeroPriceId]);
    await query(`
        INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
        VALUES ($1, '2026-11-25', 20, 20, 20, 20, 100),
               ($1, '2026-11-27', 25.10, 25.10, 25.10, 25.10, 100),
               ($2, '2026-11-25', 20, 20, 20, 20, 100),
               ($2, '2026-11-27', 20, 20, 20, 0, 100)
    `, [stockId, zeroPriceId]);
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

async function portfolioState() {
    const [state] = await query(`
        SELECT trim_scale(u.cash)::text AS cash, p.shares,
               trim_scale(p.avg_cost)::text AS "avgCost",
               (SELECT COUNT(*)::integer FROM trades WHERE user_id = u.id) AS "tradeCount"
        FROM users AS u
        LEFT JOIN positions AS p ON p.user_id = u.id AND p.security_id = $2
        WHERE u.id = $1
    `, [userId, stockId]);

    return state;
}

test('buys and sells at the latest close and maintains the position', async ({ request }) => {
    await signIn(request);
    const first = await request.post('/api/trades', { data: buy });
    expect(first.status()).toBe(201);
    expect(await first.json()).toEqual({
        ...buy, id: expect.any(String), price: '25.10', tradedAt: expect.any(String),
    });
    expect(await portfolioState()).toEqual({ cash: '99749', shares: 10, avgCost: '25.1', tradeCount: 1 });
    await query(`
        INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
        VALUES ($1, '2026-11-30', 40.10, 40.10, 40.10, 40.10, 100)
    `, [stockId]);

    const add = await request.post('/api/trades', { data: { ...buy, shares: 5 } });
    expect(add.status()).toBe(201);
    expect(await add.json()).toMatchObject({ price: '40.10' });
    expect(await portfolioState()).toEqual({ cash: '99548.5', shares: 15, avgCost: '30.1', tradeCount: 2 });

    const partial = await request.post('/api/trades', { data: { ...buy, side: 'SELL', shares: 4 } });
    expect(partial.status()).toBe(201);
    expect(await portfolioState()).toEqual({ cash: '99708.9', shares: 11, avgCost: '30.1', tradeCount: 3 });

    const full = await request.post('/api/trades', { data: { ...buy, side: 'SELL', shares: 11 } });
    expect(full.status()).toBe(201);
    expect(await portfolioState()).toEqual({ cash: '100150', shares: null, avgCost: null, tradeCount: 4 });
});

test('rejects invalid orders and missing or unusable quotes without writing', async ({ request }) => {
    await signIn(request);

    for (const [data, status] of [
        [{ ...buy, shares: 4_001 }, 409],
        [{ ...buy, side: 'SELL' }, 409],
        [{ ...buy, securityId: unpricedId }, 409],
        [{ ...buy, securityId: zeroPriceId }, 409],
        [{ ...buy, securityId: unknownId }, 404],
        [{ ...buy, securityId: 'TRADE' }, 400],
        [{ ...buy, side: 'buy' }, 400],
        [{ ...buy, shares: 0 }, 400],
        [{ ...buy, shares: 1.5 }, 400],
        [{ ...buy, shares: 2_147_483_648 }, 400],
        [{ ...buy, price: '1' }, 400],
    ] as const) {
        const response = await request.post('/api/trades', { data });
        expect(response.status(), JSON.stringify(data)).toBe(status);
        expect(await response.json()).toEqual({ message: expect.any(String) });
        expect(await portfolioState()).toEqual({ cash: '100000', shares: null, avgCost: null, tradeCount: 0 });
    }

    const wrongType = await request.post('/api/trades', { data: 'not JSON' });
    expect(wrongType.status()).toBe(415);
});

test('requires a session to place a trade', async ({ request }) => {
    const response = await request.post('/api/trades', { data: buy });
    expect(response.status()).toBe(401);
    expect(await portfolioState()).toEqual({ cash: '100000', shares: null, avgCost: null, tradeCount: 0 });
});

test('serializes simultaneous buys against the same cash balance', async ({ request }) => {
    await signIn(request);
    await query('UPDATE users SET cash = 100 WHERE id = $1', [userId]);

    const data = { ...buy, shares: 3 };
    const responses = await Promise.all([
        request.post('/api/trades', { data }),
        request.post('/api/trades', { data }),
    ]);

    expect(responses.map((response) => response.status()).sort()).toEqual([201, 409]);
    expect(await portfolioState()).toEqual({ cash: '24.7', shares: 3, avgCost: '25.1', tradeCount: 1 });
});