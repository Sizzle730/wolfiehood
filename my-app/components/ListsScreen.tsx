'use client';

import { useLists } from "@/hooks/useLists";
import { hasListFilters, ListCardSummary, ListQuery, ListQueryToSearch, SORT_OPTIONS } from "@/lib/listRules";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ListCardGrid from '@/components/ListCardGrid';
import ListSearchControls, { ListFilters } from '@/components/ListSearchControls';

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
    const [filters, setFilters] = useState<ListFilters>({
        owner: appliedQuery.owner,
        symbol: appliedQuery.symbol,
    });

    function showQuery(nextQuery: ListQuery) {
        router.push(`/lists${ListQueryToSearch(nextQuery)}`);
    }

    function handleFilterChange(field: keyof ListFilters, value: string) {
        setFilters((previous) => ({ ...previous, [field]: value }));
    }

    function handleSearch() {
        showQuery({
            ...appliedQuery,
            owner: filters.owner.trim(),
            symbol: filters.symbol.trim().toUpperCase(),
            scope: 'browse',
            page: 1,
        });
    }

    function handleClear() {
        router.push('/lists');
    }

    function handleSortChange(optionIndex: number) {
        const option = SORT_OPTIONS[optionIndex];
        showQuery({
            ...appliedQuery,
            sort: option.sort,
            direction: option.direction,
            page: 1,
        });
    }

    function handlePageChange(page: number) {
        showQuery({ ...appliedQuery, page });
    }

    async function handleCreate() {
        setCreating(true);
        setErrorMessage(null);
        const result = await createDraft();
        setCreating(false);
        if (!result.ok) {
            setErrorMessage(result.message);
            return;
        }
        router.push('/lists');  // go back to the lists page for now. change this when implemeting edit list modal
        router.refresh();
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
                    <select id="list-sort" value={selectedSortIndex} className="rounded-md border border-grey-300 bg-white px-2 py-1.5 text-sm"
                            onChange={(event) => handleSortChange(Number(event.target.value))}>
                        {SORT_OPTIONS.map((option, index) => (
                            <option key={option.label} value={index}>{option.label}</option>
                        ))}
                    </select>
                    {signedIn && (
                        <button type="button" disabled={creating} onClick={handleCreate}
                        className="rounded-md bg-red-800 px-3 py-1.5 text-sm font-semibold text-white
                                hover:not-disabled:bg-red-900 disabled:opacity-50 cursor-pointer">
                            {creating ? 'Creating...' : 'Create List'}
                        </button>
                    )}
                </div>
            </div>
            <ListSearchControls filters={filters} onChange={handleFilterChange} onSearch={handleSearch} onClear={handleClear}/>

            <ListCardGrid listCards={listCards} total={total} page={appliedQuery.page} pageSize={appliedQuery.pageSize}
            onPageChange={handlePageChange}/>
        </div>
    );
}