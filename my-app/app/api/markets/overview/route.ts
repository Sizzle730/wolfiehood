import { connection } from "next/server";
import { readOverview } from "@/lib/dal/market";

export async function GET() {
    await connection();
    const headers = { 'Cache-Control': 'no-store' };
    try {
        return Response.json(await readOverview(), { headers });
    } catch(error) {
        console.error('Could not load market overview:', error);
        return Response.json(
            { message: 'Could not load market overview.' },
            { status: 500, headers },
        );
    }
}