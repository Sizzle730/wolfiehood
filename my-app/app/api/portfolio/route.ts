import { connection } from "next/server";
import { readPortfolio } from "@/lib/dal/portfolio";
import { parsePortfolioPaging } from "@/lib/portfolioPaging";
import { getViewer } from "@/lib/session";

export async function GET(request: Request) {
    await connection();
    const headers = { 'Cache-Control': 'no-store' };
    try {
        const viewer = await getViewer();
        if (!viewer) return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401, headers });

        const paging = parsePortfolioPaging(new URL(request.url).searchParams);
        if (!paging) return Response.json({ message: 'Invalid trade history paging parameters.' }, { status: 400, headers });

        const portfolio = await readPortfolio(viewer.id, paging);
        if (!portfolio) return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401, headers });

        return Response.json(portfolio, { headers });
    } catch (error) {
        console.error('Could not load portfolio:', error);
        return Response.json({ message: 'Could not load the portfolio.' }, { status: 500, headers });
    }
}