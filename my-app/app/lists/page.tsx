import { findVisibleLists } from '@/lib/dal/lists';
import { Metadata } from 'next';
import { DEFAULT_LIST_QUERY, ListQueryToSearch, parseListQuery } from '@/lib/listRules';
import { getViewer } from '@/lib/session';
import React, { Suspense } from 'react'
import next from 'next';
import ListsScreen from '@/components/ListsScreen';

export const metadata: Metadata = { title: 'Lists - Wolfiehood'};
interface ListsPageProps {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ListsPage({searchParams}:ListsPageProps) {
    
    return (
        <main className='px-4 py-6 text-gray-800'>
            <div className='mx-auto w-full max-w-5xl'>
                <Suspense fallback={<p className="text-center">Loading Lists…</p>}>
                    <ListsContent searchParams={searchParams}/>
                </Suspense>
            </div>
        </main>
    );
}

async function ListsContent({ searchParams }: ListsPageProps) {
    const rawParams = await searchParams;
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(rawParams)) {
        if (typeof value === 'string') {
            params.set(name, value);
        }
    }

    const parsed = parseListQuery(params);
    let listQuery = DEFAULT_LIST_QUERY;
    if (parsed.ok) {
        listQuery = parsed.query;
    }

    const viewer = await getViewer();
    const viewerId = viewer === null ? null : viewer.id;
    const result = await findVisibleLists(viewerId, listQuery);

    return (
        <ListsScreen
            key={ListQueryToSearch(listQuery)}
            appliedQuery={listQuery}
            listCards={result.rows}
            total={result.total}
            signedIn={viewer !== null} />
    )
}