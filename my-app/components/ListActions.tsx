import { ListPermissions } from "@/lib/listRules";

interface ListActionsProps {
    permissions: ListPermissions;
    liked: boolean;
    likeCount: number;
    pending: boolean;
    onLike: () => void;
    onCopy: () => void;
    onEdit: () => void;
    onDelete: () => void;
}

const buttonClasses = `rounded-md border border-gray-300 bg-white px-3 py-1.5 mx-1 text-sm font-semibold hover:not-disabled:bg-gray-100 disabled:opacity-50 hover:not-disabled:cursor-pointer`;

export default function ListActions({ permissions, liked, likeCount, pending, onLike, onCopy, onEdit, onDelete }: ListActionsProps) {
    const likeWord = likeCount === 1 ? 'like' : 'likes';

    let likeButtonClasses = buttonClasses;
    if (liked) {
        likeButtonClasses = `rounded-md border border-red-800 bg-red-800 px-2 py-1.5 text-sm text-white font-semibold hover:not-disabled:bg-red-900 disabled:opacity-50 hover:not-disabled:cursor-pointer`
    }

    return (
        <div>
            {permissions.canLike ? (
                <button type="button" onClick={onLike} disabled={pending} aria-pressed={liked} className={likeButtonClasses}>
                    {liked ? 'Liked' : 'Like'} ({likeCount})
                </button>
            ) : (
                <span className="text-sm text-gray-700">{likeCount} {likeWord}</span>
            )}

            {permissions.canCopy && (
                <button type="button" onClick={onCopy} disabled={pending} className={buttonClasses}>
                    Copy
                </button>
            )}
            
            {permissions.canEdit && (
                <button type="button" onClick={onEdit} disabled={pending}
                className={'rounded-md border border-gray-300 bg-red-800 px-3 py-1.5 mx-1 text-sm text-white font-semibold hover:not-disabled:bg-red-900 disabled:opacity-50 cursor-pointer'}>
                    Edit
                </button>
            )}
            
            {permissions.canDelete && (
                <button type="button" onClick={onDelete} disabled={pending} 
                className="rounded-md border border-red bg-white px-3 py-1.5 text-sm font-semibold text-red-800 hover:not-disabled:bg-gray-100 disabled:opacity-50 cursor-pointer">
                    Delete
                </button>
            )}
            
        </div>
    )
}