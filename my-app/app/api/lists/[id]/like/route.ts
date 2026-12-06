import { findListAccess, setListLike } from "@/lib/dal/lists";
import { UUID_PATTERN } from "@/lib/definitions";
import { getViewer } from "@/lib/session";

export async function PUT(_request: Request, { params }: RouteContext<'/api/lists/[id]/like'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The list ID is not valid UUID'}, { status: 400 });
    }

    const contentType = _request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
        return Response.json({ message: 'Request must be sent as application/json'}, { status: 415 });
    }

    let body: unknown;
    try {
        body = await _request.json();
    } catch {
        return Response.json({ message: 'The request body is not valid JSON'}, { status: 400 });
    }

    if (typeof body !== 'object' || body === null || !('liked' in body) || typeof body.liked !== 'boolean') {
        return Response.json({ message: 'Invalid liked value'}, { status: 400 });
    }
    const liked = body.liked;

    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'A valid signed-in session is required.'}, { status: 401 });
        }

        const access = await findListAccess(viewer.id, id);
        if (access === null) {
            return Response.json({ message: 'The list could not be found '}, { status: 404 });
        }
        const likeState = await setListLike(viewer.id, id, liked);
        return Response.json(likeState);
    } catch (error) {
        console.log('Could not save the like: ', error);
        return Response.json({ message: 'The server could not update the like.' }, { status: 500 });
    }
}