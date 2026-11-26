'use client'

import { useAccount } from "@/hooks/useAccount";
import { hasErrors, RegistrationErrors } from "@/lib/accountRules"
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import AvatarPicker from "./AvatarPicker";
import Link from 'next/link';

type FieldName = keyof RegistrationErrors;

export default function CreateAccountForm() {
    const router = useRouter();
    const { validateForm, register } = useAccount();

    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [avatar, setAvatar] = useState<File | null>(null);

    const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});    // so that it doesn't give the error message until after the user clicks away from the input
    const [serverErrors, setServerErrors] = useState<RegistrationErrors>({});   // for a taken email (the browser can't know that)
    const [formMessage, setFormMessage] = useState<string | null>(null);    // for when server can't be reached
    const [pending, setPending] = useState(false);
    
    const input = {
        email,
        username,
        password,
        confirmPassword,
        avatar
    };
    const fieldErrors = validateForm(input);
    const canSubmit = !hasErrors(fieldErrors) && !pending;
    
    function markTouched(field: FieldName) {
        setTouched((previous) => ({ ...previous, [field]: true }));
    }

    function errorFor(field: FieldName): string | undefined {
        if (serverErrors[field] !== undefined) {
            return serverErrors[field];
        }

        if (touched[field]) {
            return fieldErrors[field];
        }

        return undefined;
    }

    function clearServerError(field: FieldName) {    // clears field error when user changes a field
        if (serverErrors[field] === undefined) {
            return;
        }
        const remaining = { ...serverErrors };
        delete remaining[field];
        setServerErrors(remaining);
    }

    function handleAvatarChanged(file: File | null) {
        setAvatar(file);
        markTouched('avatar');
        clearServerError('avatar');
    }

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setPending(true);
        setFormMessage(null);

        const result = await register(input);
        if (result.ok) {
            router.push('/login');
            return;
        }

        setServerErrors(result.fieldErrors);
        if (!hasErrors(result.fieldErrors)) {
            setFormMessage(result.message);
        }
        setPending(false);
    }

    return (
        <form noValidate onSubmit={handleSubmit}
            className="text-gray-700 flex w-full max-w-md flex-col gap-4 rounded-xl bg-white p-6 shadow-xl">
            <h1 className="text-base font-semibold">Create Account</h1>

            <AvatarPicker 
                avatar={avatar}
                username={username}
                onChanged={handleAvatarChanged}
                error={errorFor('avatar')}
                disabled={pending} />
            
            <Field id='register-email' label='Email' type="email" autoComplete="email" value={email} error={errorFor('email')} 
                disabled={pending} onChange={(value) => { 
                    setEmail(value); 
                    clearServerError('email'); }} onBlur={() => markTouched('email')} />
            <Field id='register-username' label='User name' type="text" autoComplete="nickname" value={username} error={errorFor('username')} 
                disabled={pending} onChange={(value) => { 
                    setUsername(value); 
                    clearServerError('username'); }} onBlur={() => markTouched('username')} />
            <Field id='register-password' label='Password' type="password" autoComplete="new-password" value={password} error={errorFor('password')} 
                disabled={pending} onChange={(value) => { 
                    setPassword(value); 
                    clearServerError('password'); }} onBlur={() => markTouched('password')} />
            <Field id='register-confirm-password' label='Confirm password' type="password" autoComplete="new-password" value={confirmPassword} error={errorFor('confirmPassword')} 
                disabled={pending} onChange={(value) => { 
                    setConfirmPassword(value); 
                    clearServerError('confirmPassword'); }} onBlur={() => markTouched('confirmPassword')} />

            {formMessage !== null && <p className="text-sm text-red-400">{formMessage}</p>}

            <div className="flex flex-col gap-2">
                <button type="submit" disabled={!canSubmit} className="w-full bg-red-700 rounded-lg px-4 py-2 text-sm font-semibold text-white hover:not-disabled:bg-red-900 disabled:cursor-not-allowed disabled:opacity-50">
                    {pending ? 'Creating Account...' : 'Create Account'}
                </button>
                <p className="text-sm">
                    Already have an account?{' '}
                    <Link href="/login" className="hover:underline">Log in</Link>
                </p>
            </div>
        </form>

    );
}

interface FieldProps {
    id: string;
    label: string;
    type: string;
    autoComplete: string;   // for password managers
    value: string;
    error?: string;
    disabled: boolean;
    onChange: (value: string) => void;
    onBlur: () => void;
}

function Field({ id, label, type, autoComplete, value, error, disabled, onChange, onBlur }: FieldProps) {
    const errorId = `${id}-error`;
    const hasError = error !== undefined;

    let borderColor = 'border-gray-400';
    if (hasError) {
        borderColor = 'border-red-400';
    }

    return (
        <div className="flex flex-col gap-1">
            <label htmlFor={id} className="text-sm font-semibold">{label}</label>
            <input className={`rounded-md border ${borderColor} px-3 py-2 text-sm outline-none`}
                id={id} 
                type={type} 
                autoComplete={autoComplete} 
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                onBlur={onBlur}/>
            {hasError && <p id={errorId} className="text-sm text-red-400">{error}</p>}
        </div>
    )
}