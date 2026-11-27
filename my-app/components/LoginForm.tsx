'use client';

import Link from "next/link";
import { useState, type SubmitEvent } from "react";
import { useAccount } from "@/hooks/useAccount";
import { validateLogin, type LoginErrors } from "@/lib/accountRules";

const inputClasses = 
    'w-full rounded-md border border-gray-400 bg-white px-3 py-2.5 ' +
    'aria-[invalid=true]:border-red-800 focus-visible:outline-2 ' +
    'focus-visible:outline-offset-2 focus-visible:outline-red-900';

export default function LoginForm() {
    const { login } = useAccount();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fieldErrors, setFieldErrors] = useState<LoginErrors>({});
    const [message, setMessage] = useState('');
    const [pending, setPending] = useState(false);

    function clearFieldError(field: keyof LoginErrors) {
        setFieldErrors((previous) => ({ ...previous, [field]: undefined }));
        setMessage('');
    }

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending) return;

        const input = { email, password };
        const errors = validateLogin(input);
        setMessage('');
        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) return;

        setPending(true);
        const result = await login(input);
        if (result.ok) {
            window.location.replace('/portfolio');
            return;
        }
        
        setPassword('');
        setFieldErrors(result.fieldErrors);
        if (Object.keys(result.fieldErrors).length === 0) {
            setMessage(result.message);
        }
        setPending(false);
    }

    return (
        <form
            method="post"
            noValidate
            onSubmit={handleSubmit}
            aria-labelledby="login-title"
            aria-busy={pending}
            className="grid w-full max-w-md gap-5 rounded-xl border border-gray-200 bg-white p-6 text-gray-900 shadow-md shadow-red-950/30 sm:p-10"
        >
            <h1 id="login-title" className="text-2xl font-bond">Log In</h1>

            <div className="grid gap-1.5">
                <label htmlFor="login-email" className="text-sm font-semibold">Email</label>
                <input 
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    className={inputClasses}
                    value={email}
                    readOnly={pending}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                    onChange={(event) => {
                        setEmail(event.target.value);
                        clearFieldError('email');
                    }}
                />
                {fieldErrors.email && (
                    <p id="login-email-error" role="alert" className="text-sm text-red-900">
                        {fieldErrors.email}
                    </p>
                )}
            </div>

            <div className="grid gap-1.5">
                <label htmlFor="login-password" className="text-sm font-semibold">
                    Password
                </label>
                <input
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    className={inputClasses}
                    value={password}
                    readOnly={pending}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    onChange={(event) => {
                        setPassword(event.target.value);
                        clearFieldError('password');
                    }}
                />
                {fieldErrors.password && (
                    <p id="login-password-error" role="alert" className="text-sm text-red-900">
                        {fieldErrors.password}
                    </p>
                )}
            </div>

            {message && <p role="alert" className="text-sm text-red-900">{message}</p>}

            <button
                type="submit"
                disabled={pending}
                className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-bold text-white
                    hover:bg-red-900 focus-visible:outline-2 focus-visible:outline-offset-4
                    focus-visible:outline-red-900 disabled:cursor-wait disabled:opacity-70"
            >
                {pending ? 'Logging in…' : 'Log In'}
            </button>

            <p className="text-center text-sm text-gray-600">
                New to Wolfiehood?{' '}
                <Link href="/register" className="font-bold text-red-900 underline underline-offset-4">
                    Create an account
                </Link>
            </p>
        </form>
    )
}