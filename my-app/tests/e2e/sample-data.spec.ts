/**
 * Use cases 2.35 Generate Sample Data and 2.36 Reset Sample Data. The real scripts run against the
 * e2e schema, over invented prices that exist only there (the tests never touch the development
 * database, so these prices can never reach the running application).
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_ROOT, createUser, query, recentWeekdays, runScript, signIn, setupTestDatabase } from './support/wolfiehood';

setupTestDatabase();
test.setTimeout(240_000);

const GENERATE = 'scripts/sampleGenerate.ts';
const RESET = 'scripts/sampleReset.ts';
const SMALL = ['--seed=730', '--size=small'];

const USER_TABLES = ['users', 'lists', 'list_items', 'list_likes', 'comments', 'replies', 'comment_likes', 'reply_likes', 'trades', 'positions'];

/**
 * Invented daily closes for `count` stocks over the weekdays of the last `days` weekdays, ending
 * yesterday, with every calendar day in the range recorded as imported. Prices are a fixed function
 * of symbol and date, so the same call always gives the same market data.
 */
async function inventMarket(count: number, days: number) {
    const weekdays = recentWeekdays(days);
    const [first, last] = [weekdays[0], weekdays[weekdays.length - 1]];
    await query(
        `INSERT INTO securities (symbol, company_name, security_type, sector, is_nasdaq, is_sp500, is_dow30, market_cap)
         SELECT 'S' || lpad(n::text, 3, '0'), 'Sample Company ' || n, 'Stock', 'Industrials', true, n <= $2, n <= 10,
                (1000 - n) * 1e9
         FROM generate_series(1, $1) AS n`,
        [count, Math.floor(count * 0.8)],
    );
    await query(
        `INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
         SELECT s.id, d::date, p.close, p.close, p.close, p.close, 100000
         FROM securities s
         CROSS JOIN generate_series($1::date, $2::date, interval '1 day') AS d
         CROSS JOIN LATERAL (
             SELECT round((20 + abs(hashtext(s.symbol)) % 380
                    + 8 * sin(extract(epoch FROM d) / 604800.0 + abs(hashtext(s.symbol)) % 13))::numeric, 2) AS close
         ) AS p
         WHERE extract(isodow FROM d) < 6`,
        [first, last],
    );
    await query(
        `INSERT INTO imported_dates (date, row_count)
         SELECT d::date, CASE WHEN extract(isodow FROM d) < 6 THEN $3 ELSE 0 END
         FROM generate_series($1::date, $2::date, interval '1 day') AS d`,
        [first, last, count],
    );
}

function run(script: string, args: string[], timeout = 180_000) {
    return runScript(script, args, { timeout });
}

/** every user-made row, without timestamps or password hashes (bcrypt salts differ every time) */
async function userData(): Promise<Record<string, string[]>> {
    const snapshot: Record<string, string[]> = {};
    for (const table of USER_TABLES) {
        const rows = await query<{ row: Record<string, unknown> }>(`SELECT to_jsonb(t) AS row FROM ${table} t`);
        snapshot[table] = rows.map(({ row }) => {
            const kept = Object.fromEntries(Object.entries(row)
                .filter(([key]) => !key.endsWith('_at') && key !== 'password_hash')
                .sort(([a], [b]) => a.localeCompare(b)));
            return JSON.stringify(kept);
        }).sort();
    }
    return snapshot;
}

async function marketData() {
    const [row] = await query<{ securities: string; prices: string; dates: string }>(
        `SELECT (SELECT md5(string_agg(to_jsonb(s)::text, ',' ORDER BY s.id)) FROM securities s) AS securities,
                (SELECT md5(string_agg(to_jsonb(p)::text, ',' ORDER BY p.security_id, p.date)) FROM daily_prices p) AS prices,
                (SELECT md5(string_agg(to_jsonb(i)::text, ',' ORDER BY i.date)) FROM imported_dates i) AS dates`);
    return row;
}

async function counts() {
    const [row] = await query<Record<string, number>>(
        `SELECT (SELECT COUNT(*)::int FROM users) AS users,
                (SELECT COUNT(*)::int FROM lists) AS lists,
                (SELECT COUNT(*)::int FROM comments) AS comments,
                (SELECT COUNT(*)::int FROM replies) AS replies,
                (SELECT COUNT(*)::int FROM trades) AS trades,
                (SELECT COUNT(*)::int FROM list_likes) + (SELECT COUNT(*)::int FROM comment_likes)
                    + (SELECT COUNT(*)::int FROM reply_likes) AS likes`);
    return row;
}

test('both scripts are documented npm scripts', () => {
    const pkg = JSON.parse(readFileSync(join(APP_ROOT, 'package.json'), 'utf8'));
    expect(Object.values<string>(pkg.scripts)).toContain(`tsx ${GENERATE}`);
    expect(Object.values<string>(pkg.scripts)).toContain(`tsx ${RESET}`);
    const readme = readFileSync(join(APP_ROOT, '..', 'README.md'), 'utf8');
    expect(readme).toMatch(/npm run sample:generate/);
    expect(readme).toMatch(/npm run sample:reset/);
});

test.describe('2.35 Generate Sample Data', () => {
    test.beforeEach(() => inventMarket(35, 60));

    test('scenario: Joe and Jane can log in and find a portfolio, lists, comments and likes already there', async ({ page }) => {
        const generated = await run(GENERATE, SMALL);
        expect(generated.code, generated.output).toBe(0);

        const [joe] = await query<{ id: string }>("SELECT id FROM users WHERE email = 'joe@shmo.com'");
        const [jane] = await query<{ id: string }>("SELECT id FROM users WHERE email = 'jane@doe.com'");
        expect(joe).toBeDefined();
        expect(jane).toBeDefined();

        await page.goto('/login');
        await page.getByLabel('Email').fill('joe@shmo.com');
        await page.getByLabel('Password', { exact: true }).fill('12345678');
        await page.getByRole('button', { name: 'Log In' }).click();
        await expect(page).toHaveURL(/\/portfolio/);
        await expect(page.getByRole('heading', { name: 'My Portfolio' })).toBeVisible();

        const [joeHas] = await query<Record<string, number>>(
            `SELECT (SELECT COUNT(*)::int FROM trades WHERE user_id = $1) AS trades,
                    (SELECT COUNT(*)::int FROM lists WHERE owner_id = $1) AS lists,
                    (SELECT COUNT(*)::int FROM comments WHERE author_id = $1)
                        + (SELECT COUNT(*)::int FROM replies WHERE author_id = $1) AS comments,
                    (SELECT COUNT(*)::int FROM list_likes l JOIN lists ON lists.id = l.list_id WHERE lists.owner_id = $1)
                        + (SELECT COUNT(*)::int FROM list_likes WHERE user_id = $1)
                        + (SELECT COUNT(*)::int FROM comment_likes WHERE user_id = $1) AS likes`, [joe.id]);
        expect(joeHas.trades).toBeGreaterThan(0);
        expect(joeHas.lists).toBeGreaterThan(0);
        expect(joeHas.comments).toBeGreaterThan(0);
        expect(joeHas.likes).toBeGreaterThan(0);

        await expect(page.getByRole('table').first()).toBeVisible();
        await page.goto('/lists');
        await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible();

        const asJane = (await page.context().browser()!.newContext()).request;
        await signIn(asJane, { email: 'jane@doe.com', password: 'abcdefgh' });
    });

    test('it refuses to run if there are already users, and changes nothing', async () => {
        await createUser({ username: 'Early Bird' });
        const before = await userData();
        const refused = await run(GENERATE, SMALL);
        expect(refused.code).not.toBe(0);
        expect(refused.output).toMatch(/already.*users|users.*already|users exist/i);
        expect(await userData()).toEqual(before);
    });

    test('cash and positions always agree with trade history, and trades obey the trading rules at real closes', async () => {
        const generated = await run(GENERATE, SMALL);
        expect(generated.code, generated.output).toBe(0);

        const offPrice = await query(
            `SELECT t.id FROM trades t
             LEFT JOIN daily_prices p ON p.security_id = t.security_id AND p.date = (t.traded_at AT TIME ZONE 'UTC')::date
             WHERE p.close_price IS NULL OR p.close_price <> t.price`);
        expect(offPrice).toEqual([]);

        const users = await query<{ id: string; cash: string }>('SELECT id, cash::text FROM users');
        const trades = await query<{ user_id: string; security_id: string; side: string; shares: number; price: string }>(
            'SELECT user_id, security_id, side, shares, price::text FROM trades ORDER BY user_id, traded_at, id');
        const positions = await query<{ user_id: string; security_id: string; shares: number; avg_cost: string }>(
            'SELECT user_id, security_id, shares, avg_cost::text FROM positions');

        for (const user of users) {
            let cents = 100_000 * 100;
            const held = new Map<string, { shares: number; avgCost: number }>();
            for (const trade of trades.filter((row) => row.user_id === user.id)) {
                const priceCents = Math.round(Number(trade.price) * 100);
                const holding = held.get(trade.security_id) ?? { shares: 0, avgCost: 0 };
                if (trade.side === 'BUY') {
                    cents -= trade.shares * priceCents;
                    expect(cents, `${user.id} spent more cash than they had`).toBeGreaterThanOrEqual(0);
                    holding.avgCost = (holding.shares * holding.avgCost + trade.shares * Number(trade.price)) / (holding.shares + trade.shares);
                    holding.shares += trade.shares;
                    held.set(trade.security_id, holding);
                } else {
                    expect(trade.shares, `${user.id} sold shares they did not hold`).toBeLessThanOrEqual(holding.shares);
                    cents += trade.shares * priceCents;
                    holding.shares -= trade.shares;
                    if (holding.shares === 0) held.delete(trade.security_id);
                }
            }
            expect(Math.round(Number(user.cash) * 100), `cash of ${user.id}`).toBe(cents);

            const stored = positions.filter((row) => row.user_id === user.id);
            expect(stored.length, `positions of ${user.id}`).toBe(held.size);
            for (const position of stored) {
                const replayed = held.get(position.security_id);
                expect(replayed?.shares, `shares of ${position.security_id}`).toBe(position.shares);
                expect(Math.abs(Number(position.avg_cost) - replayed!.avgCost)).toBeLessThanOrEqual(0.005 + 1e-9);
            }
        }
    });

    test('the same seed and market data always produce the same data, and another seed different data', async () => {
        const first = await run(GENERATE, SMALL);
        expect(first.code, first.output).toBe(0);
        const once = await userData();

        await query('TRUNCATE users CASCADE');
        const second = await run(GENERATE, SMALL);
        expect(second.code, second.output).toBe(0);
        const again = await userData();
        for (const table of USER_TABLES) expect(again[table], table).toEqual(once[table]);

        await query('TRUNCATE users CASCADE');
        const other = await run(GENERATE, ['--seed=731', '--size=small']);
        expect(other.code, other.output).toBe(0);
        const different = await userData();
        expect(different.trades).not.toEqual(once.trades);
        expect(different.lists).not.toEqual(once.lists);
    });

    test('recent activity is relative to the current time, and nothing is in the future', async () => {
        const generated = await run(GENERATE, SMALL);
        expect(generated.code, generated.output).toBe(0);
        const [times] = await query<{ newest: Date; future: number }>(
            `SELECT GREATEST((SELECT MAX(published_at) FROM lists), (SELECT MAX(created_at) FROM comments),
                             (SELECT MAX(traded_at) FROM trades)) AS newest,
                    (SELECT COUNT(*)::int FROM lists WHERE published_at > now() OR updated_at > now())
                        + (SELECT COUNT(*)::int FROM comments WHERE created_at > now())
                        + (SELECT COUNT(*)::int FROM replies WHERE created_at > now())
                        + (SELECT COUNT(*)::int FROM trades WHERE traded_at > now()) AS future`);
        expect(times.future).toBe(0);
        expect(Date.now() - times.newest.getTime()).toBeLessThan(4 * 86_400_000);

        const [recent] = await query<{ count: number }>(
            "SELECT COUNT(*)::int AS count FROM comments WHERE created_at > now() - interval '7 days'");
        expect(recent.count).toBeGreaterThan(0);
    });

    test('many users have several lists that rate the same stocks differently over time', async () => {
        const generated = await run(GENERATE, SMALL);
        expect(generated.code, generated.output).toBe(0);
        const [{ users }] = await query<{ users: number }>(
            `SELECT COUNT(DISTINCT l.owner_id)::int AS users
             FROM list_items a JOIN lists l ON l.id = a.list_id
             JOIN list_items b ON b.security_id = a.security_id AND b.list_id <> a.list_id AND b.rating <> a.rating
             JOIN lists m ON m.id = b.list_id AND m.owner_id = l.owner_id
             WHERE l.published_at IS NOT NULL AND m.published_at IS NOT NULL`);
        const [{ total }] = await query<{ total: number }>('SELECT COUNT(*)::int AS total FROM users');
        expect(users).toBeGreaterThanOrEqual(Math.ceil(total * 0.25));
    });

    test('some users, lists and stocks are far more popular than others', async () => {
        const generated = await run(GENERATE, SMALL);
        expect(generated.code, generated.output).toBe(0);

        const spread = async (sql: string) => {
            const values = (await query<{ n: number }>(sql)).map((row) => row.n).sort((a, b) => a - b);
            return { max: values[values.length - 1], median: values[Math.floor(values.length / 2)] };
        };
        const listLikes = await spread(
            `SELECT COUNT(ll.user_id)::int AS n FROM lists l LEFT JOIN list_likes ll ON ll.list_id = l.id
             WHERE l.published_at IS NOT NULL GROUP BY l.id`);
        const stockMentions = await spread(
            `SELECT COUNT(li.list_id)::int AS n FROM securities s
             LEFT JOIN list_items li ON li.security_id = s.id GROUP BY s.id`);
        const userTrades = await spread(
            `SELECT COUNT(t.id)::int AS n FROM users u LEFT JOIN trades t ON t.user_id = u.id GROUP BY u.id`);

        expect(listLikes.max).toBeGreaterThanOrEqual(Math.max(3, listLikes.median * 3));
        expect(stockMentions.max).toBeGreaterThanOrEqual(Math.max(3, stockMentions.median * 3));
        expect(userTrades.max).toBeGreaterThanOrEqual(userTrades.median * 3);
    });
});

test.describe('full sample data', () => {
    test.setTimeout(600_000);

    test('meets every minimum count within a minute or so, and Trending answers in under a second', async ({ request }) => {
        await inventMarket(220, 260);
        const started = Date.now();
        const generated = await run(GENERATE, ['--seed=316'], 300_000);
        const seconds = (Date.now() - started) / 1000;
        expect(generated.code, generated.output).toBe(0);
        expect(seconds).toBeLessThan(120);

        const made = await counts();
        expect(made.users).toBeGreaterThanOrEqual(500);
        expect(made.lists).toBeGreaterThanOrEqual(2000);
        expect(made.comments).toBeGreaterThanOrEqual(20000);
        expect(made.trades).toBeGreaterThanOrEqual(50000);
        expect(made.likes).toBeGreaterThanOrEqual(10000);

        expect((await request.get('/api/trending')).status()).toBe(200);
        const timings: number[] = [];
        for (let attempt = 0; attempt < 3; attempt++) {
            const start = performance.now();
            const response = await request.get('/api/trending');
            timings.push(performance.now() - start);
            expect(response.status()).toBe(200);
            expect((await response.json()).rows).toHaveLength(25);
        }
        timings.sort((a, b) => a - b);
        expect(timings[1]).toBeLessThan(1000);
    });
});

test.describe('2.36 Reset Sample Data', () => {
    test.beforeEach(() => inventMarket(35, 60));

    test('scenario: after a mess, reset makes the data exactly as the sample script makes it, leaving market data alone', async () => {
        const generated = await run(GENERATE, SMALL);
        expect(generated.code, generated.output).toBe(0);
        const pristine = await userData();
        const market = await marketData();

        const [joe] = await query<{ id: string }>("SELECT id FROM users WHERE email = 'joe@shmo.com'");
        await query('DELETE FROM positions WHERE user_id = $1', [joe.id]);
        await query("UPDATE users SET cash = 1, username = 'Messy Joe' WHERE id = $1", [joe.id]);
        await query('DELETE FROM lists WHERE id IN (SELECT id FROM lists ORDER BY id LIMIT 5)');
        await createUser({ username: 'Test Leftover' });

        const reset = await run(RESET, SMALL);
        expect(reset.code, reset.output).toBe(0);
        const restored = await userData();
        for (const table of USER_TABLES) expect(restored[table], table).toEqual(pristine[table]);
        expect(await marketData()).toEqual(market);
    });

    test('a teammate resetting with the same seed has identical data', async () => {
        const mine = await run(RESET, SMALL);
        expect(mine.code, mine.output).toBe(0);
        const first = await userData();
        const theirs = await run(RESET, SMALL);
        expect(theirs.code, theirs.output).toBe(0);
        expect(await userData()).toEqual(first);
    });

    test('reset works from any state, including no users at all', async () => {
        const market = await marketData();
        const reset = await run(RESET, SMALL);
        expect(reset.code, reset.output).toBe(0);
        expect((await counts()).users).toBeGreaterThan(0);
        expect(await marketData()).toEqual(market);
    });
});
