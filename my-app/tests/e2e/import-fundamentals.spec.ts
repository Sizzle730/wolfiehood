/**
 * Use case 2.34 Import Fundamentals. The real script runs against the e2e schema; SEC EDGAR is
 * answered from recorded-format frames, and like SEC it refuses requests without a User-Agent.
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_ROOT, createSecurity, query, runScript, setupTestDatabase, type MockRoute } from './support/wolfiehood';

setupTestDatabase();
test.setTimeout(180_000);

const SCRIPT = 'scripts/importFundamentals.ts';
const TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const FRAMES_URL = 'https://data.sec.gov/api/xbrl/frames';

const THIS_YEAR = new Date().getFullYear();
const LAST_YEAR = THIS_YEAR - 1;

const AAPL_CIK = 320193;
const DUOL_CIK = 1562088;
const BRK_CIK = 1067983;
const SHELL_CIK = 1999999;

function fact(cik: number, end: string, val: number, entityName: string) {
    return { accn: '0000000000-00-000000', cik, entityName, loc: 'US-CA', start: undefined, end, val };
}

function frame(concept: string, unit: string, period: string, data: ReturnType<typeof fact>[]): [string, MockRoute] {
    return [`${FRAMES_URL}/us-gaap/${concept}/${unit}/${period}.json`, {
        requireUserAgent: true,
        json: { taxonomy: 'us-gaap', tag: concept, ccp: period, uom: unit, label: concept, pts: data.length, data },
    }];
}

/**
 * AAPL: fiscal years end in late September; revenue only under the newer contract concept.
 * DUOL: calendar fiscal year, latest figures are last year's. BRK.B: SEC writes it BRK-B.
 * SHELL is known to SEC but reports nothing; QQQ is an ETF SEC does not list.
 */
function secRoutes(): Record<string, MockRoute> {
    const aaplEnd = `${THIS_YEAR}-09-26`;
    const aaplPriorEnd = `${LAST_YEAR}-09-27`;
    const duolEnd = `${LAST_YEAR}-12-31`;
    return Object.fromEntries([
        [TICKERS_URL, { requireUserAgent: true, json: {
            0: { cik_str: AAPL_CIK, ticker: 'AAPL', title: 'Apple Inc.' },
            1: { cik_str: DUOL_CIK, ticker: 'DUOL', title: 'Duolingo, Inc.' },
            2: { cik_str: BRK_CIK, ticker: 'BRK-B', title: 'BERKSHIRE HATHAWAY INC' },
            3: { cik_str: SHELL_CIK, ticker: 'SHELL', title: 'Shell Company Corp' },
        } }],
        [`${FRAMES_URL}/`, { prefix: true, requireUserAgent: true, status: 404, json: { message: 'Not Found' } }],

        frame('Revenues', 'USD', `CY${LAST_YEAR}`, [
            fact(DUOL_CIK, duolEnd, 748_000_000, 'Duolingo, Inc.'),
            fact(BRK_CIK, duolEnd, 371_433_000_000, 'BERKSHIRE HATHAWAY INC'),
        ]),
        frame('RevenueFromContractWithCustomerExcludingAssessedTax', 'USD', `CY${THIS_YEAR}`, [fact(AAPL_CIK, aaplEnd, 416_161_000_000, 'Apple Inc.')]),
        frame('RevenueFromContractWithCustomerExcludingAssessedTax', 'USD', `CY${LAST_YEAR}`, [fact(AAPL_CIK, aaplPriorEnd, 391_035_000_000, 'Apple Inc.')]),

        frame('NetIncomeLoss', 'USD', `CY${THIS_YEAR}`, [fact(AAPL_CIK, aaplEnd, 112_010_000_000, 'Apple Inc.')]),
        frame('NetIncomeLoss', 'USD', `CY${LAST_YEAR}`, [
            fact(AAPL_CIK, aaplPriorEnd, 93_736_000_000, 'Apple Inc.'),
            fact(DUOL_CIK, duolEnd, 88_600_000, 'Duolingo, Inc.'),
            fact(BRK_CIK, duolEnd, 89_000_000_000, 'BERKSHIRE HATHAWAY INC'),
        ]),
        frame('EarningsPerShareDiluted', 'USD-per-shares', `CY${THIS_YEAR}`, [fact(AAPL_CIK, aaplEnd, 7.46, 'Apple Inc.')]),
        frame('EarningsPerShareDiluted', 'USD-per-shares', `CY${LAST_YEAR}`, [fact(DUOL_CIK, duolEnd, 1.88, 'Duolingo, Inc.')]),
        frame('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', `CY${THIS_YEAR}`, [fact(AAPL_CIK, aaplEnd, 15_004_697_000, 'Apple Inc.')]),
        frame('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', `CY${LAST_YEAR}`, [fact(DUOL_CIK, duolEnd, 47_000_000, 'Duolingo, Inc.')]),

        frame('Assets', 'USD', `CY${THIS_YEAR}Q3I`, [fact(AAPL_CIK, aaplEnd, 359_241_000_000, 'Apple Inc.')]),
        frame('Liabilities', 'USD', `CY${THIS_YEAR}Q3I`, [fact(AAPL_CIK, aaplEnd, 285_508_000_000, 'Apple Inc.')]),
        frame('StockholdersEquity', 'USD', `CY${THIS_YEAR}Q3I`, [fact(AAPL_CIK, aaplEnd, 73_733_000_000, 'Apple Inc.')]),
        frame('Assets', 'USD', `CY${LAST_YEAR}Q4I`, [fact(DUOL_CIK, duolEnd, 1_300_000_000, 'Duolingo, Inc.')]),
        frame('Liabilities', 'USD', `CY${LAST_YEAR}Q4I`, [fact(DUOL_CIK, duolEnd, 400_000_000, 'Duolingo, Inc.')]),
        frame('StockholdersEquity', 'USD', `CY${LAST_YEAR}Q4I`, [fact(DUOL_CIK, duolEnd, 900_000_000, 'Duolingo, Inc.')]),
    ]);
}

interface Fundamentals {
    symbol: string; fiscal_year: number | null; fiscal_period_end: string | null; revenue: string | null;
    net_income: string | null; eps: string | null; total_assets: string | null; liabilities: string | null;
    equity: string | null; shares_outstanding: string | null;
}

async function fundamentals(): Promise<Record<string, Fundamentals>> {
    const rows = await query<Fundamentals>(
        `SELECT symbol, fiscal_year, fiscal_period_end::text AS fiscal_period_end, revenue::text, net_income::text, eps::text,
                total_assets::text, liabilities::text, equity::text, shares_outstanding::text
         FROM securities ORDER BY symbol`);
    return Object.fromEntries(rows.map((row) => [row.symbol, row]));
}

const asNumbers = (row: Fundamentals) => ({
    fiscal_year: row.fiscal_year === null ? null : Number(row.fiscal_year),
    fiscal_period_end: row.fiscal_period_end,
    revenue: row.revenue === null ? null : Number(row.revenue),
    net_income: row.net_income === null ? null : Number(row.net_income),
    eps: row.eps === null ? null : Number(row.eps),
    total_assets: row.total_assets === null ? null : Number(row.total_assets),
    liabilities: row.liabilities === null ? null : Number(row.liabilities),
    equity: row.equity === null ? null : Number(row.equity),
    shares_outstanding: row.shares_outstanding === null ? null : Number(row.shares_outstanding),
});

/** the universe as the universe import leaves it: S&P members carry the zero-padded CIK from the S&P file */
async function importedUniverse() {
    await createSecurity('AAPL', { name: 'Apple Inc.', sp500: true, dow30: true });
    await query("UPDATE securities SET cik = '0000320193' WHERE symbol = 'AAPL'");
    await createSecurity('DUOL', { name: 'Duolingo, Inc.' });
    await createSecurity('BRK.B', { name: 'Berkshire Hathaway', sp500: true, nasdaq: false });
    await createSecurity('QQQ', { name: 'Invesco QQQ Trust, Series 1', type: 'ETF' });
    await createSecurity('SHELL', { name: 'Shell Company Corp' });
}

test.beforeEach(importedUniverse);

test('it is one documented npm script', () => {
    const pkg = JSON.parse(readFileSync(join(APP_ROOT, 'package.json'), 'utf8'));
    expect(Object.values<string>(pkg.scripts)).toContain(`tsx ${SCRIPT}`);
    expect(readFileSync(join(APP_ROOT, '..', 'README.md'), 'utf8')).toMatch(/npm run import:fundamentals/);
});

test('scenario: the team runs the script and has the latest annual figures, using the alternate revenue concept when needed', async () => {
    const run = await runScript(SCRIPT, [], { routes: secRoutes() });
    expect(run.code, run.output).toBe(0);

    const rows = await fundamentals();
    expect(asNumbers(rows.AAPL)).toEqual({
        fiscal_year: THIS_YEAR,
        fiscal_period_end: `${THIS_YEAR}-09-26`,
        revenue: 416_161_000_000,
        net_income: 112_010_000_000,
        eps: 7.46,
        total_assets: 359_241_000_000,
        liabilities: 285_508_000_000,
        equity: 73_733_000_000,
        shares_outstanding: 15_004_697_000,
    });
});

test('when revenue is missing under the first concept, an alternate one is used', async () => {
    await query("UPDATE securities SET cik = NULL WHERE symbol = 'AAPL'");
    const run = await runScript(SCRIPT, [], { routes: secRoutes() });
    expect(run.code, run.output).toBe(0);
    const aapl = asNumbers((await fundamentals()).AAPL);
    expect(aapl).toMatchObject({ fiscal_year: THIS_YEAR, revenue: 416_161_000_000, net_income: 112_010_000_000 });
});

test('companies are matched to SEC by ticker when the universe has no CIK, and a fiscal year that ended last year is used', async () => {
    const run = await runScript(SCRIPT, [], { routes: secRoutes() });
    expect(run.code, run.output).toBe(0);

    const rows = await fundamentals();
    expect(asNumbers(rows.DUOL)).toEqual({
        fiscal_year: LAST_YEAR,
        fiscal_period_end: `${LAST_YEAR}-12-31`,
        revenue: 748_000_000,
        net_income: 88_600_000,
        eps: 1.88,
        total_assets: 1_300_000_000,
        liabilities: 400_000_000,
        equity: 900_000_000,
        shares_outstanding: 47_000_000,
    });
    expect(asNumbers(rows['BRK.B'])).toMatchObject({ fiscal_year: LAST_YEAR, revenue: 371_433_000_000, net_income: 89_000_000_000 });
});

test('companies with no figures simply have none', async () => {
    const run = await runScript(SCRIPT, [], { routes: secRoutes() });
    expect(run.code, run.output).toBe(0);

    const rows = await fundamentals();
    for (const symbol of ['QQQ', 'SHELL']) {
        expect(asNumbers(rows[symbol]), symbol).toEqual({
            fiscal_year: null, fiscal_period_end: null, revenue: null, net_income: null, eps: null,
            total_assets: null, liabilities: null, equity: null, shares_outstanding: null,
        });
    }
});

test('only a few requests are made, all to the frames API with a User-Agent naming the developer', async () => {
    for (let n = 0; n < 40; n++) await createSecurity(`X${String(n).padStart(3, '0')}`);
    const run = await runScript(SCRIPT, [], { routes: secRoutes() });
    expect(run.code, run.output).toBe(0);

    expect(run.requests.length).toBeGreaterThan(0);
    expect(run.requests.length).toBeLessThan(100);
    for (const request of run.requests) {
        expect(request.url === TICKERS_URL || request.url.startsWith(`${FRAMES_URL}/`), request.url).toBe(true);
        expect(request.userAgent, request.url).toMatch(/\S+@\S+\.\S+/);
    }
    expect(run.requests.filter((request) => /companyfacts|companyconcept|submissions/.test(request.url))).toEqual([]);
});

test('running it again changes nothing', async () => {
    const first = await runScript(SCRIPT, [], { routes: secRoutes() });
    expect(first.code, first.output).toBe(0);
    const before = await fundamentals();
    const second = await runScript(SCRIPT, [], { routes: secRoutes() });
    expect(second.code, second.output).toBe(0);
    expect(await fundamentals()).toEqual(before);
});

test('when SEC cannot be reached it stops with a clear message and leaves the figures alone', async () => {
    await query("UPDATE securities SET fiscal_year = 2024, revenue = 1 WHERE symbol = 'DUOL'");
    const before = await fundamentals();
    const routes = { ...secRoutes(), [TICKERS_URL]: { networkError: true } };
    const run = await runScript(SCRIPT, [], { routes });
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(TICKERS_URL);
    expect(run.output).toMatch(/could not download|failed/i);
    expect(await fundamentals()).toEqual(before);
});
