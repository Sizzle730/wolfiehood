'use client';

import { contentProblem, DiscussionAuthor, DiscussionComment, DiscussionReply } from "@/lib/discussionRules";
import OwnerBadge from "./OwnerBadge";
import { formatDay } from "@/lib/listRules";
import { useState } from "react";

interface CommentThreadProps {
    comments: DiscussionComment[];
    signedIn: boolean;
    editingCommentId: string | null;
    onStartEdit: (commentId: string) => void;
    onCancelEdit: () => void;
    onSaveEdit: (commentId: string, content: string) => Promise<string | null>;
    onReply: (commentId: string, content: string) => Promise<string | null>;
    onLikeComment: (comment: DiscussionComment) => void;
    onLikeReply: (reply: DiscussionReply) => void;
    onRequestDelete: (commentId: string) => void;
}

const linkButtonClasses = 'text-xs text-gray-700 hover:underline disabled:opacity-45 cursor-pointer';
const textareaClasses = `w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800`;
const smallButton = `rounded-md border border-gray-300 bg-white px-3 py-1 text-xs font-semibold hover:not-disabled:bg-gray-100 disabled:opacity-45`;
const smallRedButton = `rounded-md bg-red-800 px-3 py-1 text-xs font-semibold text-white hover:not-disabled:bg-red-dark disabled:opacity-45`;

export default function CommentThread(props: CommentThreadProps) {
    return (
        <ul className="flex flex-col">
            {props.comments.map((comment) => (
                <CommentView key={comment.id} comment={comment} {...props} />
            ))}
        </ul>
    );
}

function AuthorLine({ author, createdAt, edited }: { author: DiscussionAuthor; createdAt: string; edited: boolean }) {
    return (
        <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold">
                <OwnerBadge investorId={author.id} username={author.username} avatarUrl={author.avatarUrl} />
            </span>
            <span className="text-gray-700">
                {formatDay(createdAt)} {edited && '(edited)'}
            </span>
        </div>
    );
}

function LikeButton({ liked, likeCount, signedIn, onClick }: { liked: boolean; likeCount: number; signedIn: boolean; onClick: () => void }) {
    if (!signedIn) {
        return <span className="text-xs text-gray-700">Like ({likeCount})</span>;
    }

    let classes = linkButtonClasses;
    if (liked) {
        classes = 'text-xs font-semibold text-red-800 hover:underline cursor-pointer';
    }

    return (
        <button type="button" onClick={onClick} aria-pressed={liked} className={classes}>
            {liked ? 'Liked' : 'Like'} ({likeCount})
        </button>
    );
}

interface CommentViewProps extends CommentThreadProps {
    comment: DiscussionComment;
}

function CommentView({ comment, signedIn, editingCommentId, onStartEdit, onCancelEdit, onSaveEdit, onReply,
                        onLikeComment, onLikeReply, onRequestDelete }: CommentViewProps) {

    const isEditing = editingCommentId === comment.id;

    const [editText, setEditText] = useState(comment.content);
    const [replyOpen, setReplyOpen] = useState(false);
    const [replyText, setReplyText] = useState('');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    function handleStartEdit() {
        setEditText(comment.content);
        setError(null);
        onStartEdit(comment.id);
    }

    async function handleSaveEdit() {
        setPending(true);
        setError(null);
        const message = await onSaveEdit(comment.id, editText);
        setPending(false);

        if (message !== null) {
            setError(message);
        }
    }

    async function handleSendReply() {
        setPending(true);
        setError(null);
        const message = await onReply(comment.id, replyText);
        setPending(false);

        if (message !== null) {
            setError(message);
            return;
        }

        setReplyText('');
        setReplyOpen(false);
    }

    return (
        <li className="flex flex-col gap-1.5 border-t border-gray-100 py-3">
            <AuthorLine author={comment.author} createdAt={comment.createdAt} edited={comment.edited}/>

            {isEditing ? (
                <div className="flex flex-col gap-2">
                    <textarea value={editText} onChange={(event) => setEditText(event.target.value)} rows={2} 
                        disabled={pending} aria-label="Edit comment" className={textareaClasses}/>
                    <div className="flex gap-2">
                        <button type="button" onClick={handleSaveEdit} disabled={pending || contentProblem(editText) !== null} className={smallRedButton}>
                            Save
                        </button>
                        <button type="button" onClick={onCancelEdit} disabled={pending} className={smallButton}>
                            Cancel
                        </button>
                    </div>
                </div>
                ) : (
                    <p className="text-sm">{comment.content}</p>
                )}

                <div className="flex items-center gap-3">
                    <LikeButton liked={comment.liked} likeCount={comment.likeCount} signedIn={signedIn}
                            onClick={() => onLikeComment(comment)} />
                    
                    {signedIn && (
                        <button type="button" onClick={() => setReplyOpen(true)} className={linkButtonClasses}>
                            Reply
                        </button>
                    )}

                    {comment.canEdit && !isEditing && (
                        <button type="button" onClick={handleStartEdit} className={linkButtonClasses}>
                            Edit
                        </button>
                    )}

                    {comment.canDelete && (
                        <button type="button" onClick={() => onRequestDelete(comment.id)} className={linkButtonClasses}>
                            Delete
                        </button>
                    )}
                </div>

                {error !== null && <p role="alert" className="text-xs text-red-700">{error}</p>}

                {comment.replies.length > 0 && (
                    <ul className="ml-2 flex flex-col gap-3 border-l-2 border-gray-300 pl-3 pt-1">
                        {comment.replies.map((reply) => (
                            <li key={reply.id} className="flex flex-col gap-1">
                                <AuthorLine author={reply.author} createdAt={reply.createdAt} edited={false} />
                                <p className="text-sm">{reply.content}</p>
                                <div className="flex items-center gap-3">
                                    <LikeButton liked={reply.liked} likeCount={reply.likeCount} signedIn={signedIn}
                                            onClick={() => onLikeReply(reply)} />
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

                {replyOpen && (
                    <div className="ml-2 flex flex-col gap-2 border-l-2 border-gray-300 pl-3">
                        <textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} rows={2} disabled={pending} 
                        placeholder="Write a reply" aria-label="Write a reply" className={textareaClasses}/>
                        <div>
                            <button type="button" onClick={handleSendReply} disabled={pending || contentProblem(replyText) !== null} className={smallRedButton}>
                                Reply
                            </button>
                            <button type="button" onClick={() => setReplyOpen(false)} disabled={pending} className={smallButton}>
                                Cancel
                            </button>
                        </div>
                    </div>
                )}
        </li>
    );

}