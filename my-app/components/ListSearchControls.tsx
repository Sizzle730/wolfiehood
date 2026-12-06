import { SubmitEvent } from "react";

export interface ListFilters {
    owner: string;
    symbol: string;
}

interface ListSearchControlProps {
    filters: ListFilters;
    onChange: (field: keyof ListFilters, value: string) => void;
    onSearch: () => void;
    onClear: () => void;
}

export default function ListSearchControls({ filters, onChange, onSearch, onClear }: ListSearchControlProps) {
    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault(); // to prevent page reload
        onSearch();
    }

    return(
        <form onSubmit={handleSubmit} role="search" className="flex flex-wrap items-center gap-2 rounded-md bg-white p-3 shadow-md">
            <input type="text" placeholder="Owner's user name" aria-label="Owner's user name" value={filters.owner}
                    onChange={(event) => onChange('owner', event.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm outline-none 
                    focus:border-red-700 focus:ring-1 focus:ring-red-800"/>
            
            <input type="text" placeholder="Contains symbol" aria-label="Contains symbol" value={filters.symbol}
                    onChange={(event) => onChange('symbol', event.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm outline-none 
                    focus:border-red-700 focus:ring-1 focus:ring-red-800"/>
    
            <button type="submit" className="rounded-md bg-red-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-900 cursor-pointer">
                Search
            </button>
            <button type="button" onClick={onClear} className="rounded-md broder border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold hover:bg-gray-100 cursor-pointer">
                Clear
            </button>
        </form>
    )
}
