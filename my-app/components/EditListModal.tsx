import { useDraftEditor } from "@/hooks/useDraftEditor";
import { useLists } from "@/hooks/useLists";
import { DraftState, ListDetail, targetPriceProblem, toDraftSnapshot } from "@/lib/listRules";
import { useEffect, useRef, useState } from "react";
import StockPicker from "./StockPicker";
import DraftItemRow from "./DraftItemRow";

interface EditListModalProps {
    listId: string;
    initialDraft: DraftState;
    onClose: () => void;
    onSaved: (list: ListDetail) => void;
    onPublished: (list: ListDetail) => void;
}

const outlinedButton = `rounded-md border border-grey-300 bg-white px-3 py-1.5 text-sm font-semibold hover:not-disabled:bg-grey-100 disabled:opacity-45 hover:not-disabled:cursor-pointer`;

export default function EditListModal({ listId, initialDraft, onClose, onSaved, onPublished }: EditListModalProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const editor = useDraftEditor(initialDraft);
    const { saveDraft, publishList } = useLists();
    const draft = editor.draft;

    const [pending, setPending] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        dialogRef.current?.showModal();
    }, []);

    let hasBadTarget = false;
    for (const item of draft.items) {
        if (targetPriceProblem(item.targetPrice) !== null) {
            hasBadTarget = true;
        }
    }

    const hasStocks = draft.items.length > 0;
    const canSave = !hasBadTarget && !pending;
    const canPublish = canSave && hasStocks;

    const chosenIds = new Set<string>();
    for (const item of draft.items) {
        chosenIds.add(item.securityId);
    }

    async function handleSave() {
        setPending(true);
        setErrorMessage(null);
        const result = await saveDraft(listId, toDraftSnapshot(draft));
        if (!result.ok) {
            setPending(false);
            setErrorMessage(result.message);
            return;
        }
        onSaved(result.list);
    }

    async function handlePublish() {
        setPending(true);
        setErrorMessage(null);
        const result = await publishList(listId, toDraftSnapshot(draft));
        if (!result.ok) {
            setPending(false);
            setErrorMessage(result.message);
            return;
        }
        onPublished(result.list);
    }

    let publishHint: string | undefined = undefined;
    if (!hasStocks) {
        publishHint = 'Add at least one stock to publish';
    }
    else if (hasBadTarget) {
        publishHint = 'Fix the target prices outlined in red';
    }

    return (
        <dialog ref={dialogRef} onCancel={onClose} aria-labelledby="edit-list-heading" 
            className="m-auto max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg p-0 shadow-lg backdrop:bg-black/40 open:flex">
            <h2 className="bg-red-800 px-5 py-3 text-base font-semibold text-white">
                Edit List
            </h2>

            <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
                <div className="flex flex-col gap-1">
                    <label htmlFor="edit-list-description" className="text-sm font-semibold">Description</label>
                    <textarea rows={2} value={draft.description} disabled={pending} placeholder="Optional: give the list a description"
                        onChange={(event) => editor.setDescription(event.target.value)}
                        className="rounded-md border border-grey-300 px-3 py-2 text-sm outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800" />
                </div>

                <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold">Add a stock</span>
                    <StockPicker chosenIds={chosenIds} disabled={pending} onPick={(stock) => editor.addStock({
                                     securityId: stock.id,
                                     symbol: stock.symbol,
                                     companyName: stock.companyName,
                                 })} />
                </div>

                {draft.items.length === 0 ? (
                    <p className="text-sm text-grey-700">No stocks yet. Search above to add some.</p>
                ) : (
                    <ul className="flex flex-col gap-2">
                        {draft.items.map((item, index) => (
                            <DraftItemRow
                                key={item.securityId}
                                item={item}
                                isFirst={index === 0}
                                isLast={index === draft.items.length - 1}
                                disabled={pending}
                                onRatingChange={(rating) => editor.updateItem(index, { rating })}
                                onTargetChange={(targetPrice) => editor.updateItem(index, { targetPrice })}
                                onNoteChange={(note) => editor.updateItem(index, { note })}
                                onMoveUp={() => editor.moveItem(index, -1)}
                                onMoveDown={() => editor.moveItem(index, 1)}
                                onRemove={() => editor.removeItem(index)} />
                        ))}
                    </ul>
                )}
            </div>
            
            <div className="flex flex-col gap-2 border-t border-grey-300 px-5 py-3">
                {errorMessage !== null && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-2">
                        <button type="button" onClick={editor.undo} disabled={!editor.canUndo || pending} className={outlinedButton}>
                            ↶
                        </button>
                            
                        <button type="button" onClick={editor.redo} disabled={!editor.canRedo || pending} className={outlinedButton}>
                            ↷
                        </button>
                    </div>

                    <div className="flex gap-2">
                        <button type="button" onClick={onClose} disabled={pending} className={outlinedButton}>
                            Cancel
                        </button>

                        <button type="button" onClick={handleSave} disabled={!canSave} className={outlinedButton}>
                            Save Draft
                        </button>

                        <button type="button" onClick={handlePublish} disabled={!canPublish} title={publishHint}
                            className="rounded-md bg-red-800 px-3 py-1.5 text-sm font-semibold text-white hover:not-disabled:bg-red-900 hover:not-disabled:cursor-pointer disabled:opacity-45">
                            Publish
                        </button>
                    </div>
                    
                </div>
            </div>
            
        </dialog>
    )
}