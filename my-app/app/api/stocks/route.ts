import { connection } from 'next/server';
import { searchStocks } from '@/lib/dal/market';
import { parseStockSearch, StockSearchInputError } from '@/lib/stockSearch';

export async function GET(request: Request) {
    await connection();
    const headers = { 'Cache-Control': 'no-store' };
    try {
        const options = parseStockSearch(new URL(request.url).searchParams);
        return Response.json(await searchStocks(options), { headers });
    } catch (error) {
        if (error instanceof StockSearchInputError) {
            return Response.json({ message: error.message }, { status: 400, headers });
        }

        console.error('Could not load stock search results:', error);
        return Response.json(
            { message: 'Could not load the stock search results.' },
            { status: 500, headers },
        );
    }
}