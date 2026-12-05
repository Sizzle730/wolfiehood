import { LikeState, ListCardSummary } from "@/lib/listRules";

type CreateDraftResult = 
    | { ok: true; list: ListCardSummary }
    | { ok: false; message: string };

type LikeResult = 
    | { ok: true; likeState: LikeState}
    | { ok: false; message: string };

type DeleteResult =
    | { ok: true }
    | { ok: false; message: string };

export function useLists() {
    // POST /api/lists (empty body)
    async function createDraft(): Promise<CreateDraftResult> {
        const fallbackMessage = 'Could not create the list. Please try again.';
        try {
            const response = await fetch('/api/lists', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
            });

            if (response.status === 201) {
                const list = await response.json() as ListCardSummary;
                return { ok: true, list };
            }

            return { ok: false, message: await errorMessage(response, fallbackMessage) };

        } catch {
            return { ok: false, message: fallbackMessage };
        }
    }

    // DELETE /api/lists/{id}
    async function deleteList(listId: string): Promise<DeleteResult> {
        const fallbackMessage = 'Could not delete the list. Please try again.';
        try {
            const response = await fetch(`/api/lists/${listId}`, {
                method: 'DELETE'
            });

            if (response.status === 204) {
                return { ok: true };
            }

            return { ok: false, message: await errorMessage(response, fallbackMessage) };

        } catch {
            return { ok: false, message: fallbackMessage };
        }
    }

    // POST /api/lists/{id}/copy
    async function copyList(listId: string): Promise<CreateDraftResult> {
        const fallbackMessage = 'Could not copy the list. Please try again.';
        try {
            const response = await fetch(`/api/lists/${listId}/copy`, {
                method: 'POST'
            });

            if (response.status === 201) {
                const list = await response.json() as ListCardSummary;
                return { ok: true, list };
            }

            return { ok: false, message: await errorMessage(response, fallbackMessage) };

        } catch {
            return { ok: false, message: fallbackMessage };
        }
    }

    // PUT /api/lists/{id}/like
    async function setLike(listId: string, liked: boolean): Promise<LikeResult> {
        const fallbackMessage = 'Could not save your like. Please try again.';
        try {
            const response = await fetch(`/api/lists/${listId}/like`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ liked }),
            });

            if (response.ok) {
                const likeState = await response.json() as LikeState;
                return { ok: true, likeState };
            }

            return { ok: false, message: await errorMessage(response, fallbackMessage) };
            
        } catch {
            return { ok: false, message: fallbackMessage };
        }
    }

    return { createDraft, deleteList, copyList, setLike };
}

async function errorMessage(response: Response, fallbackMessage: string): Promise<string> {
    try {
        const body = await response.json() as { message?: string };
        return body.message ?? fallbackMessage;
    } catch {
        return fallbackMessage;
    }
}