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
}

export default async function ListPage({ params }: ListPageProps) {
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
        <main>
            <div>
                <ListScreen key={list.id} list={list}/>
            </div>
        </main>
    )
}