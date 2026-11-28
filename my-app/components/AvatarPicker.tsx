
'use client';

import { useEffect, useState, type ChangeEvent } from 'react';

interface AvatarPickerProps {
    avatar: File | null;
    username: string;   // to get user's initials for default avatar
    onChanged: (file: File | null) => void;
    error?: string;
    disabled?: boolean;
    currentAvatarUrl?: string | null;   // if the user already has an avatar
}

function initialsOf(name: string): string {
    const names = name?.trim().split(/\s+/).filter((word) => word.length > 0);
    if (names.length === 0) {
        return '?';
    }
    const firstInitial = names[0][0];
    let secondInitial = '';
    if (names.length > 1) {
        secondInitial = names[1][0];
    }
    return (firstInitial + secondInitial).toUpperCase();
}

export default function AvatarPicker({ avatar, currentAvatarUrl = null, username, onChanged, error, disabled = false }: AvatarPickerProps) {
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    // a preview URL holds the file in memory until it is revoked
    useEffect(() => {
        if (avatar === null) {
            setPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(avatar);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [avatar]);

    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const files = event.target.files;
        if (files === null || files.length === 0) {
            onChanged(null);
            return;
        }
        onChanged(files[0]);
    }

    let imageUrl = previewUrl;
    if (imageUrl === null) {
        imageUrl = currentAvatarUrl;
    }

    return (
        <div className='flex flex-col gap-1'>
            <div className='flex items-center gap-3'>
                {previewUrl !== null ? (
                    <img src={previewUrl} alt='' className='h-12 w-12 shrink-0 rounded-full object-cover'/> // if there is an avatar the user uploaded
                ) : (   // the default avatar
                    <div className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gray-500 text-lg font-semibold text-white'>
                        {initialsOf(username)} 
                    </div>  
                )}
                <div className='flex min-w-0 flex-col gap-1'>
                    <label htmlFor='register-avatar' className='text-sm font-semibold'>
                        Avatar (PNG, JPEG or WebP, under 1 MB)
                    </label>
                    <input className='text-sm'
                            id='register-avatar' 
                            type='file' 
                            accept='image/png,image/jpeg, image/webp'
                            onChange={handleChange}
                            disabled={disabled}
                            aria-invalid={error !== undefined}
                            aria-describedby={error !== undefined ? 'register-avatar-error' : undefined}/>
                </div>
            </div>
            {error !== undefined && (
                <p id='register-avatar-error' className='text-sm text-red-400'>{error}</p>
            )}
        </div>
    );
}