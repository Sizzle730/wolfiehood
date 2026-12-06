import { connection } from "next/server";
import { readStockDetail } from "@/lib/dal/market";

export async function GET(_request: Request, { params }: { params: Promise<{ symbol: string }> }) {
    await connection();
    const { symbol } = await params;
    const headers = { 'Cache-Control': 'no-store' };
    try {
        const stock = await readStockDetail(symbol);
        if (!stock) return Response.json({ message: 'Stock not found.' }, { status: 404, headers });
        return Response.json(stock, { headers });
    } catch (error) {
        console.error('Could not load stock details:', error);
        return Response.json(
            { message: 'Could not load stock details.' },
            { status: 500, headers },
        );
    }
}