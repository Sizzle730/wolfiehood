import 'server-only';
import { UUID_PATTERN } from './definitions';
import { parseDraftSnapshot } from './listRules';
import { getViewer } from './session';
import { findVisibileListById, writeDraft } from './dal/lists';

// for use by both save draft and publish draft requests
export async function handleDraftWrite(request: Request, listId: string, publish: boolean): Promise<Response> {
    if (!UUID_PATTERN.test(listId)) {
        return Response.json({ message: 'The list ID is not a valid UUID'}, { status: 400 });
    }

    const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'applications/json') {
        return Response.json({ message: 'Send the request as application/json' }, { status: 415 });
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ message: 'The request body is not valid JSON.'}, { status: 400 });
    }

    const parsed = parseDraftSnapshot(body, publish);
    if (!parsed.ok) {
        return Response.json({ message: parsed.message }, { status: 400 });
    }

    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401 });
        }

        const result = await writeDraft(viewer.id, listId, parsed.snapshot, publish);
        if (result === 'notFound') {
            return Response.json({ message: 'The list could not be found.'}, { status: 404 });
        }
        if (result === 'notOwner') {
            return Response.json({ message: 'Only the owner can edit this list.'}, { status: 403 });
        }
        if (result === 'published') {
            return Response.json({ message: 'This list has already been published and cannot be changed.' }, { status: 409 });
        }
        if (result === 'unknownStock') {
            return Response.json({ message: 'One of the stocks could not be found.' }, { status: 404 });
        }

        const savedList = await findVisibileListById(viewer.id, listId);
        return Response.json(savedList);

    } catch (error) {
        console.log('Could not save the list: ', error);
        return Response.json({ message: 'Could not save the list. Please try again.'}, { status: 500 });
    }
}