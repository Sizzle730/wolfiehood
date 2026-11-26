import CreateAccountForm from '@/components/CreateAccountForm'
import { Metadata } from 'next';
import React from 'react'

export const metadata: Metadata = { title: 'Create Account - Wolfiehood' };

const RegisterPage = () => {
  return (
    <main className='px-4 py-6'>
      <div className='mx-auto w-full max-w-md'>
        <CreateAccountForm />
      </div>
    </main>
  )
}

export default RegisterPage