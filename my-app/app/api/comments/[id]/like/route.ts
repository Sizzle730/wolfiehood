import { findCommentAccess, setCommentLike } from "@/lib/dal/discussions";
import { UUID_PATTERN } from "@/lib/definitions";
import { readJsonBody, readLiked } from "@/lib/requestBody";
import { getViewer } from "@/lib/session";

export async function PUT(request: Request, { params }: RouteContext<'/api/comments/[id]/like'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The comment ID is not a valid UUID.' }, { status: 400 });
    }

    const read = await readJsonBody(request);
    if (!read.ok) {
        return read.response;
    }

    const liked = readLiked(read.body);
    if (liked === null) {
        return Response.json({ message: 'Invalid liked value' }, { status: 400 });
    }

    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401 });
        }

        const access = await findCommentAccess(viewer.id, id);
        if (access === null) {
            return Response.json({ message:'The comment could not be found.' }, { status: 404 });
        }

        const likeState = await setCommentLike(viewer.id, id, liked);
        return Response.json(likeState);

    } catch (error) {
        console.log('Could not save the like:', error);
        return Response.json({ message: 'Could not save your like. Please try again.' }, { status: 500 });
    }
}