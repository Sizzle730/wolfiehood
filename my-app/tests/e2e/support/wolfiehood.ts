/**
 * wolfiehood.ts
 *
 * Shared helpers for Zain's end-to-end specs: fixture data written straight
 * into the throwaway e2e schema, signing in through the real API, and running
 * the project's npm scripts against the test database only.
 *
 * Every price written here is invented. It lives only in the per-run e2e
 * schema that setup.ts creates and drops, so it can never reach the running
 * application's own database.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import bcrypt from 'bcrypt';
import { closeDatabase, connectDatabase, query } from '../../../db/db';

export { query };

export const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

export const RATING = { strongSell: -2, sell: -1, hold: 0, buy: 1, strongBuy: 2 } as const;

/** "Nov 3, 2026, 2:15 PM": the title of a published list (use case 2.14) */
export const PUBLISHED_TITLE = /^[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s?(AM|PM)$/;

export function testDatabaseUrl(): string {
    const url = process.env.WOLFIEHOOD_E2E_DATABASE_URL;
    if (!url) throw new Error('WOLFIEHOOD_E2E_DATABASE_URL is not set; run through playwright.config.ts.');

    // never let a helper reach the development database
    const searchPath = new URL(url).searchParams.get('options') ?? '';
    if (!/search_path=e2e_[0-9a-f]{32}/.test(searchPath)) {
        throw new Error('Refusing to use a database URL that is not the per-run e2e schema.');
    }
    return url;
}

/** connects this spec file to the e2e schema and wipes all fixture data around it */
export function setupTestDatabase() {
    test.beforeAll(() => connectDatabase(testDatabaseUrl()));
    test.beforeEach(resetDatabase);
    test.afterAll(async () => {
        try {
            await resetDatabase();
        } finally {
            await closeDatabase();
        }
    });
}

export async function resetDatabase() {
    await query('TRUNCATE users, securities, imported_dates CASCADE');
}

export interface TestUser {
    id: string;
    email: string;
    username: string;
    password: string;
}

let userCounter = 0;

export async function createUser(options: {
    username: string;
    email?: string;
    password?: string;
    sharePortfolio?: boolean;
    cash?: number;
}): Promise<TestUser> {
    userCounter += 1;
    const email = options.email ?? `user${userCounter}.${Date.now()}@example.test`;
    const password = options.password ?? 'fixture-password';
    const [row] = await query<{ id: string }>(
        `INSERT INTO users (email, username, password_hash, share_portfolio, cash)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [email, options.username, await bcrypt.hash(password, 4), options.sharePortfolio ?? true, options.cash ?? 100000],
    );
    return { id: row.id, email, username: options.username, password };
}

export async function createSecurity(symbol: string, options: {
    name?: string;
    sector?: string | null;
    type?: string;
    sp500?: boolean;
    dow30?: boolean;
    nasdaq?: boolean;
} = {}): Promise<string> {
    const [row] = await query<{ id: string }>(
        `INSERT INTO securities (symbol, company_name, sector, security_type, is_sp500, is_dow30, is_nasdaq)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [symbol, options.name ?? `${symbol} Fixture Inc.`, options.sector ?? null, options.type ?? 'Stock',
            options.sp500 ?? false, options.dow30 ?? false, options.nasdaq ?? true],
    );
    return row.id;
}

/** writes invented daily bars; open/high/low follow the close */
export async function addPrices(symbol: string, bars: { date: string; close: number; volume?: number }[]) {
    for (const bar of bars) {
        await query(
            `INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
             SELECT id, $2::date, $3, $3, $3, $3, $4 FROM securities WHERE symbol = $1`,
            [symbol, bar.date, bar.close, bar.volume ?? 1000],
        );
    }
    if (bars.length === 0) return;
    // like the price importer, record every calendar day covered, closed days included
    const dates = bars.map((bar) => bar.date).sort();
    await query(
        `INSERT INTO imported_dates (date, row_count)
         SELECT day::date, 0 FROM generate_series($1::date, $2::date, interval '1 day') AS day
         ON CONFLICT (date) DO NOTHING`,
        [dates[0], dates[dates.length - 1]],
    );
}

export interface ListItemFixture {
    symbol: string;
    rating: number;
    target?: number | null;
    note?: string | null;
}

/**
 * Creates a list owned by ownerId. publishedAt null makes a draft; a string
 * or Date publishes it at that moment.
 */
export async function createList(ownerId: string, options: {
    publishedAt?: string | Date | null;
    updatedAt?: string | Date;
    description?: string | null;
    items?: ListItemFixture[];
} = {}): Promise<string> {
    const publishedAt = options.publishedAt === undefined ? new Date() : options.publishedAt;
    const updatedAt = options.updatedAt ?? publishedAt ?? new Date();
    const [list] = await query<{ id: string }>(
        `INSERT INTO lists (owner_id, description, published_at, updated_at)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [ownerId, options.description ?? null, publishedAt, updatedAt],
    );

    const items = options.items ?? [];
    for (let index = 0; index < items.length; index++) {
        const item = items[index];
        await query(
            `INSERT INTO list_items (list_id, security_id, rating, target_price, note, position_index)
             SELECT $1, id, $3, $4, $5, $6 FROM securities WHERE symbol = $2`,
            [list.id, item.symbol, item.rating, item.target ?? null, item.note ?? null, index],
        );
    }
    return list.id;
}

export async function likeList(listId: string, userIds: string[]) {
    for (const userId of userIds) {
        await query('INSERT INTO list_likes (list_id, user_id) VALUES ($1, $2)', [listId, userId]);
    }
}

export async function addListComment(listId: string, authorId: string, content: string, createdAt?: string | Date): Promise<string> {
    const [row] = await query<{ id: string }>(
        `INSERT INTO comments (author_id, list_id, content, created_at)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, now())) RETURNING id`,
        [authorId, listId, content, createdAt ?? null],
    );
    return row.id;
}

export async function addReply(commentId: string, authorId: string, content: string, createdAt?: string | Date): Promise<string> {
    const [row] = await query<{ id: string }>(
        `INSERT INTO replies (comment_id, author_id, content, created_at)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, now())) RETURNING id`,
        [commentId, authorId, content, createdAt ?? null],
    );
    return row.id;
}

export async function likeComment(commentId: string, userIds: string[]) {
    for (const userId of userIds) {
        await query('INSERT INTO comment_likes (user_id, comment_id) VALUES ($1, $2)', [userId, commentId]);
    }
}

export async function securityId(symbol: string): Promise<string> {
    const [row] = await query<{ id: string }>('SELECT id FROM securities WHERE symbol = $1', [symbol]);
    return row.id;
}

/** signs in through the real login API; a page's request shares the page's cookies */
export async function signIn(request: APIRequestContext, user: Pick<TestUser, 'email' | 'password'>) {
    const response = await request.post('/api/auth/login', { data: { email: user.email, password: user.password } });
    expect(response.status(), `sign in as ${user.email}`).toBe(204);
}

export async function signOut(request: APIRequestContext) {
    await request.post('/api/auth/logout');
}

export async function openAccountMenu(page: Page) {
    await page.getByLabel(/^Account menu/).click();
}

/** a 1x1 transparent PNG */
export const TINY_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
);

/** the same weekdays the importers and the generator would see, ending yesterday */
export function recentWeekdays(count: number, endingDaysAgo = 1): string[] {
    const days: string[] = [];
    const day = new Date();
    day.setUTCHours(12, 0, 0, 0);
    day.setUTCDate(day.getUTCDate() - endingDaysAgo);
    while (days.length < count) {
        const weekday = day.getUTCDay();
        if (weekday !== 0 && weekday !== 6) days.unshift(day.toISOString().slice(0, 10));
        day.setUTCDate(day.getUTCDate() - 1);
    }
    return days;
}

export interface MockRoute {
    status?: number;
    /** absolute path of a recorded response body */
    file?: string;
    json?: unknown;
    body?: string;
    /** the route answers every URL that starts with its key */
    prefix?: boolean;
    /** answer 403, as SEC EDGAR does, when no User-Agent header is sent */
    requireUserAgent?: boolean;
    /** fail the way fetch fails when the network is down */
    networkError?: boolean;
}

export interface ScriptResult {
    code: number;
    stdout: string;
    stderr: string;
    output: string;
    /** every fetch the script made, when it ran with mocked routes */
    requests: { url: string; userAgent: string | null }[];
}

/**
 * Runs one of the project's scripts the way its npm script does (tsx), in a
 * child process whose DATABASE_URL is the e2e schema. With routes, fetch is
 * replaced so the script never reaches the network: any URL without a route
 * fails like a network error.
 */
export async function runScript(script: string, args: string[], options: {
    routes?: Record<string, MockRoute>;
    workDir?: string;
    timeout?: number;
} = {}): Promise<ScriptResult> {
    const nodeArgs = ['--import', 'tsx'];
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        DATABASE_URL: testDatabaseUrl(),
        BCRYPT_ROUNDS: '4',
    };

    let logFile: string | null = null;
    if (options.routes) {
        const workDir = options.workDir ?? join(APP_ROOT, 'test-results', 'script-runs');
        mkdirSync(workDir, { recursive: true });
        const stamp = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const routesFile = join(workDir, `routes-${stamp}.json`);
        logFile = join(workDir, `requests-${stamp}.jsonl`);
        writeFileSync(routesFile, JSON.stringify(options.routes));
        writeFileSync(logFile, '');
        env.MOCK_FETCH_ROUTES_FILE = routesFile;
        env.MOCK_FETCH_LOG_FILE = logFile;
        nodeArgs.push('--import', pathToFileURL(join(APP_ROOT, 'tests/e2e/support/mock-fetch.mjs')).href);
    }

    const result = await new Promise<{ code: number; stdout: string; stderr: string }>((resolvePromise) => {
        execFile(process.execPath, [...nodeArgs, script, ...args], {
            cwd: APP_ROOT,
            env,
            timeout: options.timeout ?? 120_000,
            maxBuffer: 16 * 1024 * 1024,
            windowsHide: true,
        }, (error, stdout, stderr) => {
            let code = 0;
            if (error) code = typeof error.code === 'number' ? error.code : 1;
            resolvePromise({ code, stdout: String(stdout), stderr: String(stderr) });
        });
    });

    let requests: ScriptResult['requests'] = [];
    if (logFile) {
        requests = readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
    }
    return { ...result, output: `${result.stdout}\n${result.stderr}`, requests };
}
