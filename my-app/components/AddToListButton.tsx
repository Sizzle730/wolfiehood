'use client';

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useViewer } from "@/components/ViewerProvider";
import { loadDraftChoices, useLists } from '@/hooks/useLists';
import { RATING_CHOICES, RATING_LABELS, type ListCardSummary, type Rating } from '@/lib/listRules';

interface StockProps {
    securityId: string;
    symbol: string;
}

// Time formats
const savedDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });

// Tailwind classes
const fieldClass = 'mt-1 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm';
const buttonClass = 'rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-semibold hover:bg-stone-100 disabled:opacity-50';

export default function AddToListButton({ securityId, symbol }: StockProps) {
    const viewer = useViewer();
    const [open, setOpen] = useState(false);
    if (!viewer) return null;

    return (
        <>
            <button type="button" className={buttonClass} onClick={() => setOpen(true)}>Add to List</button>
            {open && <AddToListModal securityId={securityId} symbol={symbol} onDismiss={() => setOpen(false)} />}
        </>
    );
}

function AddToListModal({ securityId, symbol, onDismiss }: StockProps & { onDismiss: () => void }) {
    const router = useRouter();
    const { createDraft, addStockToDraft } = useLists();
    const dialog = useRef<HTMLDialogElement>(null);
    const submitting = useRef(false);
    const headingId = useId();
    const [drafts, setDrafts] = useState<ListCardSummary[] | null>(null);
    const [draftError, setDraftError] = useState('');
    const [listId, setListId] = useState('');
    const [rating, setRating] = useState<Rating>(1);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        const element = dialog.current;
        element?.showModal();

        void loadDraftChoices(controller.signal).then((result) => {
            if (controller.signal.aborted) return;
            if (result.ok) setDrafts(result.drafts);
            else setDraftError(result.message);
        });

        return () => {
            controller.abort();
            element?.close();
        };
    }, []);

    function close() {
        dialog.current?.close();
        onDismiss();
    }

    function cancel() {
        if (!submitting.current) close();
    }

    async function submit() {
        if (submitting.current) return;
        submitting.current = true;
        setPending(true);
        setError('');
        try {
            const item = { securityId, rating };
            const result = listId ? await addStockToDraft(listId, item) : await createDraft(item);
            if (!result.ok) {
                setError(result.message);
                return;
            }
            close();
            router.push(`/lists/${result.list.id}`);
        } finally {
            submitting.current = false;
            setPending(false);
        }
    }

    return (
        <dialog ref={dialog} aria-labelledby={headingId}
            onCancel={(event) => { event.preventDefault(); cancel(); }}
            className="m-auto w-11/12 max-w-md overflow-hidden rounded-lg bg-white p-0 shadow-lg backdrop:bg-black/40">
            <h2 id={headingId} className="bg-red-800 px-5 py-3 font-semibold text-white">Add {symbol} to a list</h2>
            <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="space-y-4 px-5 py-4">
                <label className="block text-sm font-semibold">
                    Draft
                    <select value={listId} disabled={pending} className={fieldClass}
                        onChange={(event) => { setListId(event.target.value); setError(''); }}>
                        <option value="">New draft</option>
                        {drafts?.map((draft) => (
                            <option key={draft.id} value={draft.id}>
                                {draft.previewSymbols.join(', ') || draft.description?.slice(0, 40) || 'Empty draft'}
                                {' · '}{savedDate.format(new Date(draft.updatedAt))}
                            </option>
                        ))}
                    </select>
                </label>
                {drafts === null && !draftError && <p role="status" className="text-sm">Loading drafts…</p>}
                {draftError && <p role="alert" className="text-sm text-red-800">{draftError}</p>}

                <label className="block text-sm font-semibold">
                    Rating
                    <select value={rating} disabled={pending} className={fieldClass}
                        onChange={(event) => { setRating(Number(event.target.value) as Rating); setError(''); }}>
                        {RATING_CHOICES.map((choice) => (
                            <option key={choice} value={choice}>{RATING_LABELS[choice]}</option>
                        ))}
                    </select>
                </label>
                {error && <p role="alert" className="text-sm text-red-800">{error}</p>}

                <div className="flex justify-end gap-2">
                    <button type="button" disabled={pending} onClick={cancel} className={buttonClass}>Cancel</button>
                    <button type="submit" disabled={pending}
                        className="rounded-md bg-red-800 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
                        {pending ? 'Adding…' : 'Add to List'}
                    </button>
                </div>
            </form>
        </dialog>
    );
}