'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { formatClose } from '@/components/MarketOverview';
import { MAX_TRADE_SHARES, type TradeFill, type TradeRequest, type TradeSide } from '@/lib/tradingRules';

export interface TradeTarget {
    securityId: string;
    symbol: string;
    companyName?: string;
    close: string | null;
}

interface TradeModalProps {
    target: TradeTarget;
    initialSide?: TradeSide;
    onDismiss: () => void;
    onFilled: (fill: TradeFill) => void;
}

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function tradeFillMessage(symbol: string, fill: TradeFill): string {
    const verb = fill.side === 'BUY' ? 'Bought' : 'Sold';
    return `${verb} ${fill.shares.toLocaleString('en-US')} ${fill.shares === 1 ? 'share' : 'shares'} of ${symbol} at ${formatClose(fill.price)} per share.`;
}

export default function TradeModal({ target, initialSide = 'BUY', onDismiss, onFilled }: TradeModalProps) {
    const router = useRouter();
    const dialog = useRef<HTMLDialogElement>(null);
    const submitting = useRef(false);
    const headingId = useId();
    const sharesId = useId();
    const [side, setSide] = useState(initialSide);
    const [quantity, setQuantity] = useState('');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const shares = Number(quantity);
    const validShares = /^\d+$/.test(quantity) && shares >= 1 && shares <= MAX_TRADE_SHARES;
    const price = Number(target.close);
    const hasClose = Number.isFinite(price) && price > 0;
    const estimate = hasClose && validShares ? currency.format(price * shares) : '—';

    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => element?.close();
    }, []);

    function dismiss() {
        if (submitting.current) return;
        dialog.current?.close();
        onDismiss();
    }

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting.current || !hasClose || !validShares) return;

        submitting.current = true;
        setPending(true);
        setError(null);

        try {
            const order: TradeRequest = { securityId: target.securityId, side, shares };
            const response = await fetch('/api/trades', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(order),
            });
            if (!response.ok) {
                const { message } = await response.json() as { message?: string };
                setError(message ?? 'The order could not be placed.');
                return;
            }

            const fill = await response.json() as TradeFill;
            dialog.current?.close();
            onFilled(fill);
            router.refresh();
        } catch {
            setError('Could not confirm the order. Check your Portfolio before trying again.');
        } finally {
            submitting.current = false;
            setPending(false);
        }
    }

    return (
        <dialog
            ref={dialog}
            aria-labelledby={headingId}
            onCancel={(event) => { event.preventDefault(); dismiss(); }}
            className="m-auto w-11/12 max-w-md rounded-xl bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/50"
        >
            <h2 id={headingId} className="bg-red-800 px-5 py-3 text-base font-semibold text-white">
                Trade {target.symbol}
            </h2>
            <form onSubmit={submit} className="space-y-4 px-5 py-4">
                <div className="text-sm text-stone-700">
                    {target.companyName && <>{target.companyName} · </>}
                    Latest close <strong>{formatClose(target.close)}</strong>
                </div>
                <fieldset disabled={pending} className="flex gap-1">
                    <legend className="sr-only">Order side</legend>
                    {(['BUY', 'SELL'] as const).map((option) => (
                        <button
                            key={option}
                            type="button"
                            aria-pressed={side === option}
                            onClick={() => { setSide(option); setError(null); }}
                            className={`rounded-md border px-3 py-1.5 text-sm font-semibold ${side === option
                                ? 'border-red-800 bg-red-800 text-white'
                                : 'border-stone-300 bg-white hover:bg-stone-100'}`}
                        >
                            {option === 'BUY' ? 'Buy' : 'Sell'}
                        </button>
                    ))}
                </fieldset>
                <div>
                    <label htmlFor={sharesId} className="block text-sm font-semibold">Shares</label>
                    <input
                        id={sharesId}
                        type="number"
                        min={1}
                        max={MAX_TRADE_SHARES}
                        step={1}
                        value={quantity}
                        disabled={pending}
                        onChange={(event) => { setQuantity(event.target.value); setError(null); }}
                        className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-red-800"
                    />
                    {quantity !== '' && !validShares && (
                        <p className="mt-1 text-sm text-red-800">Enter a positive whole number of shares within the order limit.</p>
                    )}
                </div>
                <p className="text-sm text-stone-600">
                    {hasClose ? (
                        <>
                            Fills at the latest imported close. Estimated total: <strong>{estimate}</strong>
                        </>
                    ) : 'No positive closing price is available for this order.'}
                </p>
                {error && <p role="alert" className="text-sm font-medium text-red-800">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={dismiss} disabled={pending}
                        className="rounded-md border border-stone-300 px-3 py-1.5 text-sm font-semibold disabled:opacity-50">
                        Cancel
                    </button>
                    <button type="submit" disabled={pending || !hasClose || !validShares}
                        className="rounded-md bg-red-800 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
                        {pending ? 'Placing order…' : 'Place Order'}
                    </button>
                </div>
            </form>
        </dialog>
    );
}