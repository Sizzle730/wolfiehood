import NotFound from '@/app/not-found';
import ListScreen from '@/components/ListScreen';
import { findVisibileListById } from '@/lib/dal/lists';
import { UUID_PATTERN } from '@/lib/definitions';
import { getViewer } from '@/lib/session';
import { Metadata } from 'next'
import React from 'react'

export const metadata: Metadata = { title: 'List - Wolfiehood' };

interface ListPageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ edit?: string }>;
}

export default async function ListPage({ params, searchParams }: ListPageProps) {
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
    
    return (
        <main className='px-4 py-6 text-gray-800'>
            <div className='mx-auto w-full max-w-5xl'>
                <ListScreen key={list.id} list={list} openEdit={(await searchParams).edit === '1'}/>
            </div>
        </main>
    )
}