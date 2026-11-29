import { connection } from "next/server";
import { getViewer } from "@/lib/session";

export async function GET() {
    await connection();
    const headers = { 'Cache-Control': 'no-store' };

    try {
        const viewer = await getViewer();
        return Response.json({ viewer }, { headers });
    } catch(error) {
        console.error('Could not read session:', error);
        return Response.json(
            { message: 'Could not read the session.' },
            { status: 500, headers },
        );
    }
}