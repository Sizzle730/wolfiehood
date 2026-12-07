'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type SubmitEvent } from 'react';
import { investorsHref, type InvestorSearchOptions } from '@/lib/investorSearch';

const sortChoices = [
    ['totalReturn', 'descending', 'Total return (high to low)'],
    ['totalReturn', 'ascending', 'Total return (low to high)'],
    ['publishedListCount', 'descending', 'Published lists (most to fewest)'],
    ['publishedListCount', 'ascending', 'Published lists (fewest to most)'],
    ['username', 'ascending', 'Username (A–Z)'],
    ['username', 'descending', 'Username (Z–A)'],
] as const;

// tailwind classes
const fieldClass = 'rounded-md border border-stone-300 bg-white px-3 py-2 text-sm';

export default function InvestorSearchControls({ options }: { options: InvestorSearchOptions }) {
    const router = useRouter();
    const [q, setQ] = useState(options.q ?? '');
    const [pending, startTransition] = useTransition();

    function navigate(href: string) {
        startTransition(() => router.push(href, { scroll: false }));
    }

    function search(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        navigate(investorsHref({ ...options, q: q.trim() || null, page: 1 }));
    }

    return (
        <div className="space-y-4">
            <form onSubmit={search} role="search" aria-label="Find investors"
                className="mx-auto flex max-w-xl flex-wrap gap-2 rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
                <input type="search" aria-label="Investor username" placeholder="Investor's username" value={q}
                    onChange={(event) => setQ(event.target.value)}
                    className={`${fieldClass} min-w-0 flex-1`} />
                <button type="submit" disabled={pending}
                    className="rounded-md bg-red-800 px-3 py-2 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-60">
                    Search
                </button>
                <button type="button" onClick={() => { setQ(''); navigate('/investors'); }}
                    className={`${fieldClass} font-semibold hover:bg-stone-100`}>
                    Clear
                </button>
            </form>

            <div className="flex justify-end">
                <label className="flex items-center gap-2 text-sm">
                    Sort
                    <select value={`${options.sort}:${options.direction}`} disabled={pending} className={fieldClass}
                        onChange={(event) => {
                            const choice = sortChoices.find(
                                ([sort, direction]) => `${sort}:${direction}` === event.target.value,
                            );
                            if (!choice) return;

                            const [sort, direction] = choice;
                            navigate(investorsHref({ ...options, sort, direction, page: 1 }));
                        }}>
                        {sortChoices.map(([sort, direction, label]) => (
                            <option key={label} value={`${sort}:${direction}`}>{label}</option>
                        ))}
                    </select>
                </label>
            </div>
        </div>
    );
}