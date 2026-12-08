import { withTransaction, closeDatabase, query } from '@/db/db';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd());

const USER_AGENT = 'Wolfiehood Bucks syed.z.raza@stonybrook.edu';
const FRAMES_URL = 'https://data.sec.gov/api/xbrl/frames';
const TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const PAUSE_BETWEEN_REQUESTS = 150;

const REVENUE_NAMES = [
    'Revenues',
    'RevenueFromContractWithCustomerExcludingAssessedTax',
    'RevenueFromContractWithCustomerIncludingAssessedTax',
    'SalesRevenueNet',
];
const NET_INCOME_NAMES = ['NetIncomeLoss', 'ProfitLoss'];
const EPS_NAMES = ['EarningsPerShareDiluted', 'EarningsPerShareBasic'];
const NUM_SHARES_NAMES = ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic'];
const ASSETS_NAMES = ['Assets'];
const LIABILITIES_NAMES = ['Liabilities'];
const EQUITY_NAMES = ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'];

interface FrameFact {
    cik: number;
    end: string;
    val: number;
}

type FactsByCompany = Map<string, Map<string, number>>; // cik -> {end date -> value}

interface CompanyFundamentals {
    fiscalYear: number;
    fiscalPeriodEnd: string;
    revenue: number | null;
    netIncome: number | null;
    eps: number | null;
    totalAssets: number | null;
    liabilities: number | null;
    equity: number | null;
    sharesOutstanding: number | null;
}

function pause(time: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, time));
}

async function fetchSecJson(url: string): Promise<unknown | null> {
    await pause(PAUSE_BETWEEN_REQUESTS);

    let response: Response;
    try {
        response = await fetch(url, { headers: { 'User-Agent': USER_AGENT} });
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`Could not download ${url} (${reason}). Might be a network issue`);
    }

    if (response.status === 404) {
        return null;
    }
    if (!response.ok) {
        throw new Error(`Could not download ${url}: SEC answered ${response.status} ${response.statusText}`);
    }
    return response.json();
}

async function loadTickerCiks(): Promise<Map<string, string>> {
    const json = await fetchSecJson(TICKERS_URL);
    if (json === null) {
        throw new Error(`Could not download ${TICKERS_URL}: SEC answered 404.`);
    }
    const entries = Object.values(json as Record<string, { cik_str: number; ticker: string }>);

    const ciks = new Map<string, string>();

    for (const entry of entries) {
        const symbol = entry.ticker.replace('-', '.'); // SEC uses '-' for tickers with a dot in them
        ciks.set(symbol, String(entry.cik_str));
    }
    return ciks;
}

async function loadFigure(conceptNames: string[], unit: string, periods: string[]): Promise<FactsByCompany> {
    const facts: FactsByCompany = new Map();

    for (const concept of conceptNames) {
        for (const period of periods) {
            const url = `${FRAMES_URL}/us-gaap/${concept}/${unit}/${period}.json`;
            const json = await fetchSecJson(url);
            if (json === null) {
                continue;
            }
            const frame = json as { data: FrameFact[] };

            for (const fact of frame.data) {
                const cik = String(fact.cik);
                let valuesByDate = facts.get(cik);
                if (valuesByDate === undefined) {
                    valuesByDate = new Map();
                    facts.set(cik, valuesByDate);
                }

                if (!valuesByDate.has(fact.end)) {
                    valuesByDate.set(fact.end, fact.val);
                }
            }
        }
        console.log(` ${concept}: ${facts.size} companies so far`);
    }
    return facts;
}

function valueOn(facts: FactsByCompany, cik: string, endDate: string): number | null {
    const valuesByDate = facts.get(cik);
    if (valuesByDate === undefined) {
        return null;
    }

    const value = valuesByDate.get(endDate);
    if (value === undefined) {
        return null;
    }
    return value;
}

function latestEndDate(facts: FactsByCompany, cik: string): string | null {
    const valuesByDate = facts.get(cik);
    if (valuesByDate === undefined) {
        return null;
    }
    let latest: string | null = null;

    for (const endDate of valuesByDate.keys()) {
        if (latest === null || endDate > latest) {
            latest = endDate;
        }
    }
    return latest;
}

async function importFundamentals() {
    const securities = await query<{ id: string; symbol: string; cik: string | null }>(
        'SELECT id, symbol, cik FROM securities');
    if (securities.length === 0) {
        throw new Error('The securities table is empty.');
    }

    const thisYear = new Date().getFullYear();
    const years = [thisYear, thisYear - 1];
    const annualPeriods = years.map((year) => `CY${year}`);
    const instantPeriods: string[] = [];
    for (const year of years) {
        for (const quarter of [1, 2, 3, 4]) {
            instantPeriods.push(`CY${year}Q${quarter}I`);
        }
    }

    console.log('Donwloading list of tickers and CIKs...');
    const tickerCiks = await loadTickerCiks();

    console.log('Downloading figures from SEC EDGAR frames>>>');
    const revenue = await loadFigure(REVENUE_NAMES, 'USD', annualPeriods);
    const netIncome = await loadFigure(NET_INCOME_NAMES, 'USD', annualPeriods);
    const eps = await loadFigure(EPS_NAMES, 'USD-per-shares', annualPeriods);
    const shares = await loadFigure(NUM_SHARES_NAMES, 'shares', annualPeriods);
    const assets = await loadFigure(ASSETS_NAMES, 'USD', instantPeriods);
    const liabilities = await loadFigure(LIABILITIES_NAMES, 'USD', instantPeriods);
    const equity = await loadFigure(EQUITY_NAMES, 'USD', instantPeriods);

    const fundamentalsByCik = new Map<string, CompanyFundamentals>();
    function fundamentalsFor(cik: string): CompanyFundamentals | null {
        const alreadyWorkedOut = fundamentalsByCik.get(cik);
        if (alreadyWorkedOut !== undefined) {
            return alreadyWorkedOut;
        }

        let endDate = latestEndDate(netIncome, cik);
        if (endDate === null) {
            endDate = latestEndDate(revenue, cik);
            if (endDate === null) {
                return null;    // for when there aren't any fundamentals
            }
        }
        
        const totalAssets = valueOn(assets, cik, endDate);
        const totalEquity = valueOn(equity, cik, endDate);
        let totalLiabilities = valueOn(liabilities, cik, endDate);
        if (totalLiabilities === null && totalAssets !== null && totalEquity !== null) {
            totalLiabilities = totalAssets - totalEquity;   // calculate liabilities if the company doesn't report them
        }
        
        let sharesOutstanding = valueOn(shares, cik, endDate);
        if (sharesOutstanding !== null) {
            sharesOutstanding = Math.round(sharesOutstanding); // sharesOutstanding is a bigint
        }
        const result: CompanyFundamentals = {
            fiscalYear: Number(endDate.slice(0, 4)),
            fiscalPeriodEnd: endDate,
            revenue: valueOn(revenue, cik, endDate),
            netIncome: valueOn(netIncome, cik, endDate),
            eps: valueOn(eps, cik, endDate),
            totalAssets: totalAssets,
            liabilities: totalLiabilities,
            equity: totalEquity,
            sharesOutstanding,
        };
        fundamentalsByCik.set(cik, result);
        return result;
    }

    let savedCount = 0;
    await withTransaction(async (client) => {
        for (const security of securities) {
            let cik = security.cik;
            if (cik === null) {
                cik = tickerCiks.get(security.symbol) ?? null;
                if (cik === null) {
                    continue;
                }
            }

            const figures = fundamentalsFor(cik.replace(/^0+/, ''));
            if (figures === null) {
                await client.query('UPDATE securities SET cik = $1 WHERE id = $2', [cik, security.id]);
                continue;
            }

            await client.query(`
                UPDATE securities SET
                    cik = $1,
                    fiscal_year = $2,
                    fiscal_period_end = $3,
                    revenue = $4,
                    net_income = $5,
                    eps = $6,
                    total_assets = $7,
                    liabilities = $8,
                    equity = $9,
                    shares_outstanding = $10,
                    fundamentals_updated_at = now()
                WHERE id = $11`,
            [
                cik,
                figures.fiscalYear,
                figures.fiscalPeriodEnd,
                figures.revenue,
                figures.netIncome,
                figures.eps,
                figures.totalAssets,
                figures.liabilities,
                figures.equity,
                figures.sharesOutstanding,
                security.id,
            ]);
            savedCount++;
        }

        await client.query(
            `Update securities SET
                market_cap      = close_price * shares_outstanding,
                pe_ratio        = CASE WHEN eps > 0 THEN close_price / eps ELSE NULL END
            WHERE close_price IS NOT NULL AND shares_outstanding IS NOT NULL`
        );
    });
    console.log(`Saved fundamentals for ${savedCount} securities.`);
}

try {
    await importFundamentals();
} catch (error) {
    console.log(`Importing fundamentals failed: ${error instanceof Error ? error.message: error}`);
    process.exitCode = 1;
} finally {
    await closeDatabase();
}