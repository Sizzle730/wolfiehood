import nextEnv from '@next/env';
import { closeDatabase, withTransaction, query } from '../db/db';
import { PoolClient } from 'pg';

nextEnv.loadEnvConfig(process.cwd());

const NASDAQ_LISTED_URL = 'https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt';
const OTHER_LISTED_URL = 'https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt';
const SP500_URL = 'https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv';

const DOW_30_SYMBOLS = [
    'AAPL', 'AMGN', 'AMZN', 'AXP', 'BA', 'CAT', 'CRM', 'CSCO', 'CVX', 'DIS', 'GOOGL', 'GS', 'HD', 
    'HON', 'IBM', 'JNJ', 'JPM', 'KO', 'MCD', 'MMM','MRK', 'MSFT', 'NKE', 'NVDA', 'PG', 'SHW', 
    'TRV', 'UNH', 'V', 'WMT',
];

const EXCHANGE_NAMES: Record<string, string> = {
    A: 'NYSE American',
    N: 'NYSE',
    P: 'NYSE Arca',
    Z: 'Cboe BZX',
    V: 'IEX',
};

interface UniverseSecurity {
    symbol: string;
    companyName: string;
    exchange: string;
    securityType: 'Stock' | 'ETF';
    sector: string | null;
    subIndustry: string | null;
    cik: string | null;
    isNasdaq: boolean;
    isSp500: boolean;
    isDow30: boolean;
}

interface Sp500Member {
    companyName: string;
    sector: string;
    subIndustry: string | null;
    cik: string;
}

async function download(url: string): Promise<string> {
    let response: Response;
    try {
        response = await fetch(url);
    } catch (error) {
        const reason = error instanceof Error? error.message : String(error);
        throw new Error(`Could not download ${url} (${reason}). Might be a network problem`);
    }
    if (!response.ok) {
        throw new Error(`Could not download ${url}. Server response: ${response.status} ${response.statusText}`);
    }
    return response.text();
}

function parseFile(text: string): Record<string, string>[] {    // returns an object per security
    const lines = text.split(/\r?\n/);
    const columnNames = lines[0].split('|');
    const rows: Record<string, string>[] = [];

    for (let lineNumber = 1; lineNumber < lines.length; lineNumber++) {
        const line = lines[lineNumber];
        if (line.trim() === '' || line.startsWith('File Creation Time')) {  // File Creation Time is the last line in the nasdaq trader files
            continue;
        }
        const fields = line.split('|');
        const row: Record<string, string> = {};
        for (let column = 0; column < columnNames.length; column++) {
            row[columnNames[column]] = fields[column] ?? '';
        }
        rows.push(row);
    }
    return rows;
}

function splitCsvLine(line: string): string[] {
    const fields: string[] = [];
    let current = '';
    let insideQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (insideQuotes) {
            if (char === '"' && line[i + 1] === '"') {
                current += '"';
                i++;
            } 
            else if (char === '"') {
                insideQuotes = false;
            }
            else {
                current += char;
            }
        }
        else if (char === '"') {
            insideQuotes = true;
        }
        else if (char === ',') {
            fields.push(current);
            current = '';
        }
        else {
            current += char;
        }
    }
    fields.push(current);
    return fields;
}

function parseSp500(text: string): Map<string, Sp500Member> {
    const lines = text.split(/\r?\n/);
    const symbolColumn = 0;
    const nameColumn = 1;
    const sectorColumn = 2;
    const subIndustryColumn = 3;
    const cikColumn = 6;

    const members = new Map<string, Sp500Member>();
    for (let lineNumber = 1; lineNumber < lines.length; lineNumber++) {
        const line = lines[lineNumber];
        if (line.trim() === '') {
            continue;
        }
        const fields = splitCsvLine(line);
        members.set(fields[symbolColumn], {
            companyName: fields[nameColumn],
            sector: fields[sectorColumn],
            subIndustry: fields[subIndustryColumn]?.trim() || null,
            cik: fields[cikColumn],
        });
    }
    return members;
}

function cleanCompanyName(name: string): string {
    const dashPos = name.indexOf(' - ');
    if (dashPos === -1) {
        return name.trim();
    }
    return name.slice(0, dashPos).trim();
}

function buildUniverse(nasdaqText: string, otherText: string, sp500Text: Map<string, Sp500Member>): UniverseSecurity[] {
    const dowSymbols = new Set(DOW_30_SYMBOLS);
    const universe: UniverseSecurity[] = [];

    for (const row of parseFile(nasdaqText)) {
        if (row['Test Issue'] === 'Y') {
            continue;
        }
        const symbol = row['Symbol'];
        const member = sp500Text.get(symbol);
        const isSp500 = member !== undefined;
        const isDow30 = dowSymbols.has(symbol);

        universe.push({
            symbol,
            companyName: member ? member.companyName: cleanCompanyName(row['Security Name']),
            exchange: 'NASDAQ',
            securityType: row['ETF'] === 'Y' ? 'ETF' : 'Stock',
            sector: member ? member.sector : null,
            subIndustry: member?.subIndustry ?? null,
            cik: member ? member.cik : null,
            isNasdaq: true,
            isSp500,
            isDow30,
        });
    }

    for (const row of parseFile(otherText)) {
        if (row['Test Issue'] === 'Y') {
            continue;
        }
        const symbol = row['ACT Symbol'];
        const member = sp500Text.get(symbol);
        const isSp500 = member !== undefined;
        const isDow30 = dowSymbols.has(symbol);
        
        if (!isSp500 && !isDow30) {
            continue;
        }

        universe.push({
            symbol,
            companyName: member ? member.companyName: cleanCompanyName(row['Security Name']),
            exchange: EXCHANGE_NAMES[row['Exchange']] ?? row['Exchange'],
            securityType: row['ETF'] === 'Y' ? 'ETF' : 'Stock',
            sector: member ? member.sector : null,
            subIndustry: member?.subIndustry ?? null,
            cik: member ? member.cik : null,
            isNasdaq: false,
            isSp500,
            isDow30,
        });
    }

    return universe;
}

async function saveSecurity(client: PoolClient, security: UniverseSecurity) {
    await client.query(
        `INSERT INTO securities
            (symbol, company_name, exchange, security_type, sector, cik, is_nasdaq, is_sp500, is_dow30, sub_industry)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (symbol) DO UPDATE SET
                company_name        = EXCLUDED.company_name,
                exchange            = EXCLUDED.exchange,
                security_type       = EXCLUDED.security_type,
                sector              = COALESCE(EXCLUDED.sector, securities.sector),
                cik                 = COALESCE(EXCLUDED.cik, securities.cik),
                is_nasdaq           = EXCLUDED.is_nasdaq,
                is_sp500            = EXCLUDED.is_sp500,
                is_dow30            = EXCLUDED.is_dow30,
                sub_industry        = COALESCE(EXCLUDED.sub_industry, securities.sub_industry)`,
        [
            security.symbol,
            security.companyName,
            security.exchange,
            security.securityType,
            security.sector,
            security.cik,
            security.isNasdaq,
            security.isSp500,
            security.isDow30,
            security.subIndustry
        ]
    );
}

async function importUniverse() {
    console.log('Downloading symbol directories and S&P 500 list...');
    console.log('');
    const nasdaqText = await download(NASDAQ_LISTED_URL);
    const otherText = await download(OTHER_LISTED_URL);
    const sp500Text = await download(SP500_URL);

    const sp500 = parseSp500(sp500Text);
    const universe = buildUniverse(nasdaqText, otherText, sp500);

    if (universe.length === 0) {
        throw new Error('No securities found in the downloaded data. Something is wrong.');
    }
    console.log(`Found ${universe.length} securities in the downloaded data.`);

    await withTransaction(async (client) => {
        await client.query('UPDATE securities SET is_sp500 = false, is_dow30 = false, is_nasdaq = false');  // reset all flags in case some securities are no longer in the universe

        for (const security of universe) {
            await saveSecurity(client, security);       // add those flags back for the securities that are still in the universe and update the other fields in case they changed
        }
    });

    const [counts] = await query<{ total: string; sp500: string; dow30: string; nasdaq: string }>(
        `SELECT COUNT(*) AS total,
                COUNT(*) FILTER (WHERE is_sp500) AS sp500,
                COUNT(*) FILTER (WHERE is_dow30) AS dow30,
                COUNT(*) FILTER (WHERE is_nasdaq) AS nasdaq
         FROM securities`);
    
    console.log('');
    console.log(`Imported ${universe.length} securities`);
    console.log(`S&P 500 members: ${counts.sp500}`);
    console.log(`Dow 30 members: ${counts.dow30}`);
    
    const savedSymbols = new Set(universe.map((security) => security.symbol));
    const missingDow = DOW_30_SYMBOLS.filter((symbol) => !savedSymbols.has(symbol));
    if (missingDow.length > 0) {
        console.log(`Warning: some Dow 30 symbols were not found (they may have been replaced): ${missingDow.join(', ')}`);
    }
}

try {
    await importUniverse();
} catch (error) {
    console.error(`Importing stock universe failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
} finally {
    await closeDatabase();
}