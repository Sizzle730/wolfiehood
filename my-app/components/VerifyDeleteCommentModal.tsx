'use client';

import { listTitle } from "@/lib/listRules";
import { useEffect, useRef, useState } from "react";

interface VerifyDeleteCommentModalProps {
    replyCount: number;
    onConfirm: () => Promise<string | null>;
    onCancel: () => void;
}

export default function VerifyDeleteCommentModal({ replyCount, onConfirm, onCancel }: VerifyDeleteCommentModalProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        dialogRef.current?.showModal();
    }, []);

    async function handleDelete() {
        setPending(true);
        setError(null);
        const message = await onConfirm();

        if (message !== null) {
            setError(message);
            setPending(false);
        }
    }

    return (
        <dialog ref={dialogRef} onCancel={onCancel} aria-labelledby="delete-list-heading"
        className="m-auto w-full max-w-md overflow-hidden rounded-lg p-0 shadow-lg backdrop:bg-black/40">
            
            <h2 className="bg-red-800 text-white px-5 py-3 font-semibold">Delete comment?</h2>
            
            <div className="flex flex-col gap-4 px-5 py-4">
                <p className="text-sm text-gray-700">This will also delete its replies.</p>
                {error !== null && <p role="alert" className="text-sm text-red-700">{error}</p>}

                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onCancel} disabled={pending}
                        className="rounded-md border border-gray-400 bg-white px-4 py-1.5 text-sm font-semibold cursor-pointer">
                        Cancel
                    </button>
                    <button type="button" onClick={handleDelete} disabled={pending}
                        className="rounded-md border border-red-700 bg-white px-4 py-1.5 text-sm font-semibold text-red-700 cursor-pointer">
                        {pending ? 'Deleting...' : 'Delete Comment'}
                    </button>
                </div>
            </div>
        </dialog>
    );
}