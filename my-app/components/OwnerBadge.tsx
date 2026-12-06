interface OwnerBadgeProps {
    username: string;
    avatarUrl: string | null;
}

export default function OwnerBadge({ username, avatarUrl }: OwnerBadgeProps) {
    let initials = '';
    for (const word of username.trim().split(/\s+/).slice(0, 2)) {
        initials += word.charAt(0).toUpperCase();
    }

    return (
        <div className="flex items-center gap-2 text-sm">
            {avatarUrl !== null ? (
                <img src={avatarUrl} alt="" className="h-6 w-6 rounded-full object-cover"/>
            ) : (
                <span aria-hidden="true" 
                className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-700 text-xs font-semibold text-white">
                    {initials}
                </span>
            )}
            <span>{username}</span>
        </div>
    );
}