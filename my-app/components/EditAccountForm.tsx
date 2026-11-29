'use client';

import { useAccount } from "@/hooks/useAccount";
import { AccountChangesErrors, hasErrors } from "@/lib/accountRules";
import { useRouter } from "next/dist/client/components/navigation";
import { useState, SubmitEvent } from "react";
import AvatarPicker from "./AvatarPicker";
import Field from '@/components/Field';
import { Share } from "next/dist/compiled/@next/font/dist/google";

type FieldName = keyof AccountChangesErrors;

export interface EditableAccount {
    email: string;
    username: string;
    sharePortfolio: boolean;
    avatarUrl: string | null;
}

interface EditAccountFormProps {
    initialAccount: EditableAccount;
    returnTo: string;   // where to go after the form is submitted (on either complete or cancel)
}

export default function EditAccountForm({ initialAccount, returnTo }: EditAccountFormProps) {
    const router = useRouter();
    const { validateChanges, saveAccount } = useAccount();

    const [username, setUsername] = useState(initialAccount.username);
    const [sharePortfolio, setSharePortfolio] = useState(initialAccount.sharePortfolio);
    const [avatar, setAvatar] = useState<File | null>(null);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
    const [serverErrors, setServerErrors] = useState<AccountChangesErrors>({});
    const [formMessage, setFormMessage] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const input = { username, sharePortfolio, currentPassword, newPassword, confirmPassword, avatar };
    const fieldErrors = validateChanges(input);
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

        function resetForm() {
            setUsername(initialAccount.username);
            setSharePortfolio(initialAccount.sharePortfolio);
            setAvatar(null);
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setTouched({});
            setServerErrors({});
            setFormMessage(null);
            setPending(false);
        }
    
        async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
            event.preventDefault();
            if (!canSubmit) {
                return;
            }
            setPending(true);
            setFormMessage(null);
    
            const result = await saveAccount(input);
            if (result.ok) {
                setPending(false);
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
                setTouched({});
                setServerErrors({});
                setFormMessage(null);
                router.push(returnTo);
                router.refresh();
                return;
            }
    
            setServerErrors(result.fieldErrors);
            if (!hasErrors(result.fieldErrors)) {
                setFormMessage(result.message);
            }
            setPending(false);
        }

        return (
            <form noValidate onSubmit={handleSubmit} className="flex w-full flex-col gap-4 rounded-md bg-white p-6 shadow-md text-black">

                <h1 className="text-base font-semibold">Edit Account</h1>

                <AvatarPicker avatar={avatar} currentAvatarUrl={initialAccount.avatarUrl} username={username}
                          onChanged={handleAvatarChanged} error={errorFor('avatar')} disabled={pending} />

                <Field id='edit-email' label='Email (cannot be changed)' type="email" autoComplete="email" value={initialAccount.email} readOnly />

                <Field id='edit-username' label='User name' type="text" autoComplete="nickname" value={username} error={errorFor('username')} 
                    disabled={pending} onChange={(value) => { 
                        setUsername(value); 
                        clearServerError('username'); }} onBlur={() => markTouched('username')} />

                <label className="flex items-center gap-2 text-sm">
                    <input className="h-4 w-4" type="checkbox" checked={sharePortfolio} disabled={pending} onChange={(event) =>
                        setSharePortfolio(event.target.checked)}/>
                    Share my portfolio on my profile and the leaderboard
                </label>

                <Field id='edit-current-password' label='Current Password' type="password" autoComplete="current-password" value={currentPassword} error={errorFor('currentPassword')} 
                    disabled={pending} onChange={(value) => { 
                        setCurrentPassword(value); 
                        clearServerError('currentPassword'); }} onBlur={() => markTouched('currentPassword')} />

                <Field id='edit-new-password' label='New Password' type="password" autoComplete="new-password" value={newPassword} error={errorFor('newPassword')} 
                    disabled={pending} onChange={(value) => { 
                        setNewPassword(value); 
                        clearServerError('newPassword'); }} onBlur={() => markTouched('newPassword')} />

                <Field id='edit-confirm-password' label='Confirm new password' type="password" autoComplete="new-password" value={confirmPassword} error={errorFor('confirmPassword')} 
                    disabled={pending} onChange={(value) => { 
                        setConfirmPassword(value); 
                        clearServerError('confirmPassword'); }} onBlur={() => markTouched('confirmPassword')} />
    
                {formMessage !== null && <p className="text-sm text-red-400">{formMessage}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => {
                        resetForm();
                        router.push(returnTo);
                    }} disabled={pending} className="rounded-md border border-gray-400 bg-white px-4 py-2 text-sm font-semibold hover:not-disabled:bg-gray-100 disabled:opacity-50">
                        Cancel
                    </button>
                    <button type="submit" disabled={!canSubmit} className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:not-disabled:bg-red-900 disabled:cursor-not-allowed disabled:opacity-50">
                        {pending ? 'Saving...' : 'Complete'}
                    </button>
                </div>
            </form>
        )
}