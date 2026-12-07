import { startOver } from "@/lib/services/portfolio";
import { getViewer } from "@/lib/session";

export async function POST() {
    try {
        const viewer = await getViewer();
        if (!viewer || !(await startOver(viewer.id))) {
            return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401 });
        }

        return new Response(null, { status: 204 });
    } catch (error) {
        console.error('Could not reset portfolio:', error);
        return Response.json({ message: 'Could not reset the portfolio.' }, { status: 500 });
    }
}