import EditAccountForm from '@/components/EditAccountForm'
import React from 'react'
import { Metadata } from 'next';
import { requireUser } from '@/lib/session';
import { getAccountDetails } from '@/lib/dal/accounts';
import { redirect } from 'next/dist/client/components/navigation';

export const metadata = { title: 'Edit Account - Wolfiehood' };

interface AccountPageProps {
  searchParams: Promise<{ returnTo?: string }>;
}

export default async function EditAccountPage({ searchParams }: AccountPageProps) {
  const viewer = await requireUser();
  const account = await getAccountDetails(viewer.id);
  if (!account) {
    redirect('/login');
  }

  const { returnTo } = await searchParams;
  let returnPath = '/portfolio';  // for if no returnTo
  if (returnTo !== undefined && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
    returnPath = returnTo;
  }

  let avatarUrl: string | null = null;
  if (account.avatar_type !== null) {
    avatarUrl = `/api/users/${account.id}/avatar`;
  }

  return (
    <main className='px-4 py-6'>
      <div className='mx-auto w-full max-w-md'>
        <EditAccountForm initialAccount={{
          email: account.email,
          username: account.username,
          sharePortfolio: account.share_portfolio,
          avatarUrl,
        }}
        returnTo={returnPath} />
      </div>
    </main>
  )
}
