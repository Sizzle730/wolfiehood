import nextEnv from '@next/env';
import { closeDatabase } from '../db/db';
import { importPrices } from './priceImporter';

nextEnv.loadEnvConfig(process.cwd());

function newYorkToday(): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts();
    const byType = new Map(parts.map(({ type, value }) => [type, value]));
    return `${byType.get('year')}-${byType.get('month')}-${byType.get('day')}`;
}

try {
    const [from, through, ...extra] = process.argv.slice(2);
    if (!from || !through || extra.length > 0) throw new Error('Usage: npm run import:prices -- YYYY-MM-DD YYYY-MM-DD');
    if (through >= newYorkToday()) throw new Error('Choose an end date before today in New York.');

    const apiKey = process.env.MASSIVE_API_KEY?.trim();
    if (!apiKey) throw new Error('Set MASSIVE_API_KEY in my-app/.env.');

    const imported = await importPrices({
        from,
        through,
        requestDay: async (date) => {
            const url = `https://api.massive.com/v2/aggs/grouped/locale/us/market/stocks/${date}?adjusted=false`;
            try {
                return await fetch(url, {
                    headers: { Authorization: `Bearer ${apiKey}` },
                    signal: AbortSignal.timeout(30_000),
                });
            } catch {
                throw new Error('Could not reach Massive. Run the same command to resume.');
            }
        },
    });

    console.log(`Finished ${imported} new date(s).`);
} catch(error) {
    console.error(`Importing prices failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
} finally {
    await closeDatabase();
}