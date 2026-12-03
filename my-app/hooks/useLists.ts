import { ListCardSummary } from "@/lib/listRules";

type CreateDraftResult = 
    | { ok: true; list: ListCardSummary }
    | { ok: false; message: string };

export function useLists() {
    // POST /api/lists (empty body)
    async function createDraft(): Promise<CreateDraftResult> {
        const fallbackMessage = 'Could not create the list. Please try again.';
        try {
            const response = await fetch('api/lists', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
            });

            if (response.status === 201) {
                const list = await response.json() as ListCardSummary;
                return { ok: true, list };
            }
            else {
                const body = await response.json() as { message?: string };
                return { ok: false, message: body.message ?? fallbackMessage };
            }
        } catch {
            return { ok: false, message: fallbackMessage };
        }
    }
    return { createDraft };
}