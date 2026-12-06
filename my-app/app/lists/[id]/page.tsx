import NotFound from '@/app/not-found';
import ListScreen from '@/components/ListScreen';
import { findThread } from '@/lib/dal/discussions';
import { findVisibileListById } from '@/lib/dal/lists';
import { UUID_PATTERN } from '@/lib/definitions';
import { getViewer } from '@/lib/session';
import { Metadata } from 'next'
import React, { Suspense } from 'react'

export const metadata: Metadata = { title: 'List - Wolfiehood' };

interface ListPageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ edit?: string }>;
}

export default async function ListPage({ params, searchParams }: ListPageProps) {
    
    
    return (
        <main className='px-4 py-6 text-gray-800'>
            <div className='mx-auto w-full max-w-5xl'>
                <Suspense fallback={<ListSkeleton />}>
                    <ListContent params={params} searchParams={searchParams}/>
                </Suspense>
            </div>
        </main>
    )
}

async function ListContent({ params, searchParams }: ListPageProps) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        NotFound();
        return;
    }

    const viewer = await getViewer();
    const viewerId = viewer === null ? null : viewer.id;
    const list = await findVisibileListById(viewerId, id);
    if (list === null)
    {
        NotFound();
        return;
    }

    const { edit } = await searchParams;
    const initialThread = await findThread(viewerId, { kind: 'list', id: list.id }, 'newest');

    return <ListScreen key={list.id} list={list} openEdit={edit === '1'} initialThread={initialThread} />;
}

function ListSkeleton() {

    const placeholderRows = [1, 2, 3, 4, 5, 6];
    return (
        <div className="flex flex-col gap-4" aria-busy="true">
            <div className="flex flex-col gap-2">
                <div className="h-8 w-64 animate-pulse rounded-md bg-gray-300" />
                <div className="h-4 w-48 animate-pulse rounded-md bg-gray-300" />
            </div>
            <ul className="flex flex-col gap-2 rounded-lg bg-white p-4 shadow-lg">
                {placeholderRows.map((number) => (
                    <li key={number} className="h-8 animate-pulse rounded-md bg-gray-100" />
                ))}
            </ul>
            <p className="sr-only">Loading list…</p>
        </div>
    )
}