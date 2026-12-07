'use client';

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { STARTING_CASH } from "@/lib/tradingRules";

const startingBalance = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0, }).format(STARTING_CASH);

export default function StartOverButton() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button type="button" onClick={() => setOpen(true)}
                className="text-sm font-semibold text-red-800 underline underline-offset-4 hover:text-red-950">
                Start Over
            </button>
            {open && <VerifyStartOverModal onDismiss={() => setOpen(false)} />}
        </>
    );
}

function VerifyStartOverModal({ onDismiss }: { onDismiss: () => void }) {
    const router = useRouter();
    const dialog = useRef<HTMLDialogElement>(null);
    const submitting = useRef(false);
    const headingId = useId();
    const descriptionId = useId();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => element?.close();
    }, [])

    function close() {
        dialog.current?.close();
        onDismiss();
    }

    function cancel() {
        if (!submitting.current) close();
    }

    async function confirm() {
        if (submitting.current) return;
        submitting.current = true;
        setPending(true);
        setError(null);
        try {
            const response = await fetch('/api/portfolio/reset', { method: 'POST' });
            if (response.status !== 204) {
                const { message } = await response.json() as { message?: string};
                setError(message ?? 'Could not reset the portfolio.');
                return;
            }
            close();
            router.refresh();
        } catch {
            setError('Could not confirm the reset. Reload Portfolio to check your balance.');
        } finally {
            submitting.current = false;
            setPending(false);
        }
    }

    return (
        <dialog ref={dialog} aria-labelledby={headingId} aria-describedby={descriptionId}
            onCancel={(event) => {
                event.preventDefault();
                cancel();
            }}
            className="m-auto w-11/12 max-w-md overflow-hidden rounded-lg bg-white p-0 shadow-lg backdrop:bg-black/40"
        >
            <h2 id={headingId} className="bg-red-800 px-5 py-3 font-semibold text-white">Start over?</h2>
            <div className="flex flex-col gap-4 px-5 py-4">
                <p id={descriptionId} className="text-sm leading-relaxed text-gray-700">
                    This permanently deletes your positions and trade history and restores
                    your simulated cash to <strong>{startingBalance}</strong>.
                    Your lists and comments are kept.
                </p>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={cancel} disabled={pending}
                        className="rounded-md border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50">
                        Cancel
                    </button>
                    <button type="button" onClick={confirm} disabled={pending}
                        className="rounded-md border border-red-700 bg-white px-4 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                        {pending ? 'Resetting…' : 'Confirm reset'}
                    </button>
                </div>
            </div>
        </dialog>
    );
}