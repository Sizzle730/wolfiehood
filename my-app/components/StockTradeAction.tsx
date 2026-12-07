'use client';

import { useState } from "react";
import TradeModal, { tradeFillMessage, type TradeTarget } from "@/components/TradeModal";
import TradeToast from "@/components/TradeToast";
import { useViewer } from "@/components/ViewerProvider";

export default function StockTradeAction({ target }: { target: TradeTarget }) {
    const viewer = useViewer();
    const [open, setOpen] = useState(false);
    const [notice, setNotice] = useState('');
    if (!viewer) return null;

    return (
        <div>
            <button type="button" onClick={() => { setNotice(''); setOpen(true); }} className="rounded-md bg-red-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-900">
                Trade
            </button>
            <TradeToast message={notice} onDismiss={() => setNotice('')} />
            {open && (
                <TradeModal 
                    target={target}
                    onDismiss={() => setOpen(false)}
                    onFilled={(fill) => {
                        setNotice(tradeFillMessage(target.symbol, fill));
                        setOpen(false);
                    }}
                />
            )}
        </div>
    );
}