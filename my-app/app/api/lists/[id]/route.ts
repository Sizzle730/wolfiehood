import { deleteList, findListAccess, findVisibileListById } from "@/lib/dal/lists";
import { UUID_PATTERN } from "@/lib/definitions";
import { handleDraftWrite } from "@/lib/draftRequest";
import { getViewer } from "@/lib/session";

export async function GET(_request: Request, { params }: RouteContext<'/api/lists/[id]'>) {
    const { id } = await params;

    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The list ID is not a valid UUID'}, { status: 400 });
    }

    try {
        const viewer = await getViewer();
        const viewerId = viewer === null ? null : viewer.id;
        const list = await findVisibileListById(viewerId, id);

        if (list === null) {
            return Response.json({ message: 'The list could not be found.'}, { status: 404 });
        }
        return Response.json(list);

    } catch (error) {
        console.log('Could not load the list: ', error);
        return Response.json({ message: 'The server could not load the list.'}, { status: 500 });
    }
}

export async function DELETE(_request: Request, { params }: RouteContext<'/api/lists/[id]'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The list ID is not a valid UUID'}, { status: 400 });
    }

    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'A valid signed-in session is required.'}, { status: 401 });
        }

        const access = await findListAccess(viewer.id, id);
        if (access === null) {
            return Response.json({ message: 'The list could not be found.'}, { status: 404 });
        }

        if (access.ownerId !== viewer.id) {
            return Response.json({ message: 'This visible list belongs to a different user.'}, { status: 403 });
        }

        await deleteList(id);
        return new Response(null, { status: 204 });
    } catch (error) {
        console.log('Could not delete the list: ', error);
        return Response.json({ message: 'The server could not delete the list.'}, { status: 500 });
    }
}

export async function PATCH(request: Request, { params }: RouteContext<'/api/lists/[id]'>) {
    const { id } = await params;
    return handleDraftWrite(request, id, false);
}
