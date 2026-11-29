import { deleteSession, getViewer } from "@/lib/session"

export async function POST() {
    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json(
                { message: 'Sign in to continue.' },
                { status: 401 },
            );
        }

        await deleteSession();
        return new Response(null, { status: 204 });
    } catch(error) {
        console.error('Could not complete sign-out:', error);
        return Response.json(
            { message: 'Could not sign out. Please try again.' },
            { status: 500 },
        );
    }
}