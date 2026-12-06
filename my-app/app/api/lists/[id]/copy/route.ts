import { copyList, findListAccess, findVisibileListById } from "@/lib/dal/lists";
import { UUID_PATTERN } from "@/lib/definitions";
import { getViewer } from "@/lib/session";

export async function POST(_request: Request, { params }: RouteContext<'/api/lists/[id]/copy'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({message: 'The source list ID is not a valid UUID.'}, {status: 400 });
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

        const newListId = await copyList(viewer.id, id);
        const newList = await findVisibileListById(viewer.id, newListId);
        return Response.json(newList, { status: 201 });
        
    } catch (error) {
        console.log('Could not copy the list: ', error);
        return Response.json({ message: 'The server could not copy the list.'}, { status: 500 });
    }
}

