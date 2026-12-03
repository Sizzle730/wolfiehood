'use client';

import { useLists } from "@/hooks/useLists";
import { hasListFilters, ListCardSummary, ListQuery, ListQueryToSearch, SORT_OPTIONS } from "@/lib/listRules";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ListCardGrid from '@/components/ListCardGrid';
import ListSearchControls from '@/components/ListSearchControls';

interface ListsScreenProps {
    appliedQuery: ListQuery;
    listCards: ListCardSummary[];
    total: number;
    signedIn: boolean;
}

export default function ListsScreen({ appliedQuery, listCards, total, signedIn }: ListsScreenProps) {
    const router = useRouter();
    const { createDraft } = useLists();

    const [creating, setCreating] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    function showQuery(nextQuery: ListQuery) {
        router.push(`/lists${ListQueryToSearch(nextQuery)}`);
    }

    function handleFilterChange() {

    }

    function handleSearch() {

    }

    function handleClear() {

    }

    function handleSortChange() {

    }

    function handlePageChange() {

    }

    async function handleCreate() {

    }

    let selectedSortIndex = 0;
    for (let i = 0; i < SORT_OPTIONS.length; i++) {
        const option = SORT_OPTIONS[i];
        if (option.sort === appliedQuery.sort && option.direction === appliedQuery.direction) {
            selectedSortIndex = i;
        }
    }

    let heading = 'Recommendation Lists';
    if (signedIn && !hasListFilters(appliedQuery)) {
        heading = 'My Recommendation Lists';
    }

    return(
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-semibold">{heading}</h1>
                <div className="flex items-center gap-2">
                    <label htmlFor="list-sort" className="text-sm">Sort</label>
                    <select id="list-sort" value={selectedSortIndex} className="rounded-md border border-grey-300 bg-white px-2 py-1.5 text-sm">
                        {SORT_OPTIONS.map((option, index) => (
                            <option>{option.label}</option>
                        ))}
                    </select>
                    {signedIn && (
                        <button type="button" disabled={creating}
                        className="rounded-md bg-red-800 px-3 py-1.5 text-sm font-semibold text-white
                                hover:not-disabled:bg-red-900 disabled:opacity-50">
                            {creating ? 'Creating...' : 'Create List'}
                        </button>
                    )}
                </div>
            </div>
            <ListSearchControls/>

            <ListCardGrid/>
        </div>
    );
}