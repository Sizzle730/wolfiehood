'use client';

import { StockSearchPage, StockSearchRow } from "@/lib/marketTypes";
import { useEffect, useState } from "react";

const RESULT_COUNT = 8;
const TYPING_PAUSE_MS = 250;

interface StockPickerProps {
    chosenIds: Set<string>;
    onPick: (stock: StockSearchRow) => void;
    disabled: boolean;
}

export default function StockPicker({ chosenIds, onPick, disabled }: StockPickerProps) {
    const [text, setText] = useState('');
    const [results, setResults] = useState<StockSearchRow[]>([]);
    const [searchError, setSearchError] = useState<string | null>(null);

    useEffect(() => {
        const searchText = text.trim();
        if (searchText === '') {
            setResults([]);
            return;
        } 

        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const url = `/api/stocks?q=${encodeURIComponent(searchText)}&pageSize=${RESULT_COUNT}`;

                const response = await fetch(url, { signal: controller.signal });
                if (!response.ok) {
                    setSearchError('Could not search for stocks.');
                    setResults([]);
                    return;
                }

                const page = await response.json() as StockSearchPage;
                setResults(page.rows);
                setSearchError(null);
            } catch {

            }
        }, TYPING_PAUSE_MS);

        return () => {
            clearTimeout(timer);
            controller.abort();
        }
    }, [text]);

    function handlePick(stock: StockSearchRow) {
        onPick(stock);
        setText('');
        setResults([]);
    }

    return (
        <div>
            <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Search by symbol or name" aria-label="Add a stock" disabled={disabled}
                    className="w-full rounded-control border border-gray-300 px-3 py-2 text-sm outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800" />
            
            {searchError !== null && <p className="mt-1 text-sm text-red-700">{searchError}</p>}
            
            {results.length > 0 && (
                <ul>
                    {results.map((stock) => {
                        const alreadyChosen = chosenIds.has(stock.id);
                        return (
                            <li key={stock.id}>
                                <button type="button" onClick={() => handlePick(stock)} disabled={alreadyChosen}
                                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:not-disabled:bg-gray-100 disabled:opacity-50">
                                    <span className="w-16 font-semibold">{stock.symbol}</span>
                                    <span className="flex-1 truncate">{stock.companyName}</span>
                                    {alreadyChosen && <span className="text-xs text-gray-700">In list</span>}
                                </button>
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    );
}