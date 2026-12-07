import { rankTrending } from "@/lib/dal/lists";
import { TRENDING_LIMIT } from "@/lib/trendingTypes";
import { connection } from "next/server";

export async function GET() {
    await connection();
    const headers = { 'Cache-control': 'no-store' };

    try {
        const rows = await rankTrending(TRENDING_LIMIT);
        return Response.json({ rows }, { headers });
    } catch (error) {
        console.log('Could not load the trending ranking: ', error);
        return Response.json({ message: 'Could not load the trending ranking.'}, { status: 500, headers });
    }
}