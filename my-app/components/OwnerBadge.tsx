import Link from "next/link";

interface OwnerBadgeProps {
    investorId?: string;
    username: string;
    avatarUrl: string | null;
}

export default function OwnerBadge({ investorId, username, avatarUrl }: OwnerBadgeProps) {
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
            {investorId ? (
                <Link
                    href={`/investors/${investorId}`}
                    className="font-semibold text-red-800 underline-offset-4 hover:underline focus-visible:underline"
                >
                    {username}
                </Link>
            ) : (
                <span>{username}</span>
            )}
        </div>
    );
}