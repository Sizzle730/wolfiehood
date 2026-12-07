import { readPublicProfile } from "@/lib/dal/investors";
import { UUID_PATTERN } from "@/lib/definitions";
import { getViewer } from "@/lib/session";

export async function GET(_request: Request, { params }: RouteContext<'/api/investors/[id]'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The investor ID is not a valid UUID.' }, { status: 400 });
    }

    try {
        const viewer = await getViewer();
        const viewerId = viewer === null ? null : viewer.id;
        const profile = await readPublicProfile(id, viewerId);
        if (profile === null) {
            return Response.json({ message: 'The investor could not be found.' }, { status: 404 });
        }
        return Response.json(profile);

    } catch (error) {
        console.log('Could not load the investor:', error);
        return Response.json({ message: 'Could not load the investor. Please try again.' }, { status: 500 });
    }
}