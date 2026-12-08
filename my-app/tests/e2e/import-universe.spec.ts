/**
 * Use case 2.32 Import Stock Universe. The real script runs in a child process against the e2e
 * schema; its downloads are answered from recorded-format files in fixtures/universe, so the test
 * never depends on the network.
 */
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { APP_ROOT, createList, createUser, query, RATING, runScript, setupTestDatabase, type MockRoute } from './support/wolfiehood';

setupTestDatabase();
test.setTimeout(180_000);

const NASDAQ_LISTED_URL = 'https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt';
const OTHER_LISTED_URL = 'https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt';
const SP500_URL = 'https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv';

const FIXTURES = join(APP_ROOT, 'tests/e2e/fixtures/universe');
const SCRIPT = 'scripts/importUniverse.ts';

function recordedRoutes(overrides: Partial<Record<string, MockRoute>> = {}): Record<string, MockRoute> {
    return {
        [NASDAQ_LISTED_URL]: { file: join(FIXTURES, 'nasdaqlisted.txt') },
        [OTHER_LISTED_URL]: { file: join(FIXTURES, 'otherlisted.txt') },
        [SP500_URL]: { file: join(FIXTURES, 'constituents.csv') },
        ...overrides,
    } as Record<string, MockRoute>;
}

interface Security {
    id: string; symbol: string; company_name: string; exchange: string; security_type: string; sector: string | null;
    is_nasdaq: boolean; is_sp500: boolean; is_dow30: boolean;
}

const securities = () => query<Security>(
    `SELECT id, symbol, company_name, exchange, security_type, sector, is_nasdaq, is_sp500, is_dow30
     FROM securities ORDER BY symbol`);

/** NASDAQ-listed (all but the test issue), plus S&P 500 or Dow 30 members listed elsewhere */
const EXPECTED_SYMBOLS = ['AAPL', 'COKE', 'COST', 'DUOL', 'JPM', 'KO', 'NVDA', 'QQQ', 'TRV', 'XOM'];

test('it is one documented npm script', () => {
    const pkg = JSON.parse(readFileSync(join(APP_ROOT, 'package.json'), 'utf8'));
    const npmScript = Object.values<string>(pkg.scripts).find((command) => command.includes('importUniverse'));
    expect(npmScript).toBe(`tsx ${SCRIPT}`);
    const readme = readFileSync(join(APP_ROOT, '..', 'README.md'), 'utf8');
    expect(readme).toMatch(/npm run import:universe/);
});

test('scenario: the team runs the script and it reports the securities, S&P 500 and Dow 30 counts', async () => {
    const started = Date.now();
    const run = await runScript(SCRIPT, [], { routes: recordedRoutes() });
    expect(run.code, run.output).toBe(0);
    expect(Date.now() - started).toBeLessThan(60_000);

    expect(run.requests.map((request) => request.url).sort()).toEqual([NASDAQ_LISTED_URL, OTHER_LISTED_URL, SP500_URL].sort());

    const rows = await securities();
    expect(rows.map((row) => row.symbol)).toEqual(EXPECTED_SYMBOLS);
    expect(rows.filter((row) => row.is_sp500).map((row) => row.symbol)).toEqual(['AAPL', 'COST', 'JPM', 'KO', 'NVDA', 'XOM']);
    expect(rows.filter((row) => row.is_dow30).map((row) => row.symbol)).toEqual(['AAPL', 'JPM', 'KO', 'NVDA', 'TRV']);

    expect(run.output).toMatch(/\b10\b[^\n]*securities/i);
    expect(run.output).toMatch(/\b6\b[^\n]*S&P|S&P[^\n]*\b6\b/i);
    expect(run.output).toMatch(/\b5\b[^\n]*Dow|Dow[^\n]*\b5\b/i);
});

test('each security is marked with its exchange, type, indexes and sector if known', async () => {
    const run = await runScript(SCRIPT, [], { routes: recordedRoutes() });
    expect(run.code, run.output).toBe(0);
    const bySymbol = Object.fromEntries((await securities()).map((row) => [row.symbol, row]));

    expect(bySymbol.AAPL).toMatchObject({ exchange: 'NASDAQ', security_type: 'Stock', sector: 'Information Technology', is_nasdaq: true, is_sp500: true, is_dow30: true });
    expect(bySymbol.COST).toMatchObject({ exchange: 'NASDAQ', security_type: 'Stock', sector: 'Consumer Staples', is_nasdaq: true, is_sp500: true, is_dow30: false });
    expect(bySymbol.QQQ).toMatchObject({ exchange: 'NASDAQ', security_type: 'ETF', sector: null, is_nasdaq: true, is_sp500: false, is_dow30: false });
    expect(bySymbol.DUOL).toMatchObject({ exchange: 'NASDAQ', security_type: 'Stock', sector: null, is_nasdaq: true, is_sp500: false, is_dow30: false });
    expect(bySymbol.KO).toMatchObject({ exchange: 'NYSE', security_type: 'Stock', sector: 'Consumer Staples', is_nasdaq: false, is_sp500: true, is_dow30: true });
    expect(bySymbol.XOM).toMatchObject({ exchange: 'NYSE', security_type: 'Stock', sector: 'Energy', is_nasdaq: false, is_sp500: true, is_dow30: false });
    expect(bySymbol.TRV).toMatchObject({ exchange: 'NYSE', security_type: 'Stock', sector: null, is_nasdaq: false, is_sp500: false, is_dow30: true });

    expect(bySymbol.GE).toBeUndefined();
    expect(bySymbol.SPY).toBeUndefined();
});

test('company names are kept whole', async () => {
    const run = await runScript(SCRIPT, [], { routes: recordedRoutes() });
    expect(run.code, run.output).toBe(0);
    const bySymbol = Object.fromEntries((await securities()).map((row) => [row.symbol, row]));
    expect(bySymbol.DUOL.company_name).toBe('Duolingo, Inc.');
    expect(bySymbol.COKE.company_name).toBe('Coca-Cola Consolidated, Inc.');
    expect(bySymbol.TRV.company_name).toMatch(/^The Travelers Companies, Inc\./);
});

test('test issues are left out', async () => {
    const run = await runScript(SCRIPT, [], { routes: recordedRoutes() });
    expect(run.code, run.output).toBe(0);
    const symbols = (await securities()).map((row) => row.symbol);
    expect(symbols).not.toContain('ZXZZT');
    expect(symbols).not.toContain('ZTST');
});

test('it is safe to run again: a second run updates what is there, without duplicates, and keeps every reference', async () => {
    const first = await runScript(SCRIPT, [], { routes: recordedRoutes() });
    expect(first.code, first.output).toBe(0);
    const before = await securities();

    const owner = await createUser({ username: 'List Owner' });
    const list = await createList(owner.id, { items: [{ symbol: 'XOM', rating: RATING.buy }, { symbol: 'KO', rating: RATING.hold }] });

    // a day later XOM has left the S&P 500 and Costco has a new sector
    const workDir = mkdtempSync(join(tmpdir(), 'universe-'));
    const csv = readFileSync(join(FIXTURES, 'constituents.csv'), 'utf8')
        .split('\n').filter((line) => !line.startsWith('XOM,')).join('\n')
        .replace('COST,Costco,Consumer Staples', 'COST,Costco,Consumer Discretionary');
    writeFileSync(join(workDir, 'constituents.csv'), csv);

    const second = await runScript(SCRIPT, [], { routes: recordedRoutes({ [SP500_URL]: { file: join(workDir, 'constituents.csv') } }) });
    expect(second.code, second.output).toBe(0);

    const after = await securities();
    const [{ count }] = await query<{ count: number }>('SELECT COUNT(DISTINCT symbol)::int AS count FROM securities');
    expect(count).toBe(after.length);
    for (const row of before) {
        if (row.symbol === 'XOM') continue;
        expect(after.find((other) => other.symbol === row.symbol)?.id, row.symbol).toBe(row.id);
    }
    const bySymbol = Object.fromEntries(after.map((row) => [row.symbol, row]));
    expect(bySymbol.COST.sector).toBe('Consumer Discretionary');
    expect(after.filter((row) => row.is_sp500).map((row) => row.symbol)).toEqual(['AAPL', 'COST', 'JPM', 'KO', 'NVDA']);

    const [{ items }] = await query<{ items: number }>('SELECT COUNT(*)::int AS items FROM list_items WHERE list_id = $1', [list]);
    expect(items).toBe(2);
});

for (const [what, override] of [
    ['the S&P 500 file answers 500', { [SP500_URL]: { status: 500, body: 'Server Error' } }],
    ['the network is down for the NASDAQ directory', { [NASDAQ_LISTED_URL]: { networkError: true } }],
    ['the other-listed directory is missing', { [OTHER_LISTED_URL]: { status: 404, body: 'Not Found' } }],
] as const) {
    test(`a failed download stops with a clear message and leaves the existing data alone: ${what}`, async () => {
        const first = await runScript(SCRIPT, [], { routes: recordedRoutes() });
        expect(first.code, first.output).toBe(0);
        const before = await securities();

        const failed = await runScript(SCRIPT, [], { routes: recordedRoutes(override as Record<string, MockRoute>) });
        expect(failed.code).not.toBe(0);
        const url = Object.keys(override)[0];
        expect(failed.output).toContain(url);
        expect(failed.output).toMatch(/could not download|failed/i);
        expect(failed.output).not.toMatch(/^\s+at /m);

        expect(await securities()).toEqual(before);
    });
}

test('a failed download on an empty database leaves it empty', async () => {
    const failed = await runScript(SCRIPT, [], { routes: recordedRoutes({ [SP500_URL]: { status: 503, body: '' } }) });
    expect(failed.code).not.toBe(0);
    expect(await securities()).toEqual([]);
});
