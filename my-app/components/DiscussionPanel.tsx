'use client';

import { CommentSort, DiscussionComment, DiscussionReply, DiscussionTarget } from "@/lib/discussionRules";
import { useViewer } from "./ViewerProvider";
import { useDiscussion } from "@/hooks/useDiscussion";
import { useState } from "react";
import CommentThread from "./CommentThread";
import CommentComposer from "./CommentComposer";
import VerifyDeleteCommentModal from "./VerifyDeleteCommentModal";

const COMMENTS_PER_STEP = 10;

interface DiscussionPanelProps {
    target: DiscussionTarget;
    initialThread: DiscussionComment[];
}

export default function DiscussionPanel({ target, initialThread }: DiscussionPanelProps) {
    const signedIn = useViewer() !== null;
    const discussion = useDiscussion();

    const [comments, setComments] = useState<DiscussionComment[]>(initialThread);
    const [sort, setSort] = useState<CommentSort>('newest');
    const [visibleCount, setVisibleCount] = useState(COMMENTS_PER_STEP);
    const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
    const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [prevInitialThread, setPrevInitialThread] = useState(initialThread);

    if (initialThread !== prevInitialThread) {
        setPrevInitialThread(initialThread);
        setComments(initialThread);
        setSort('newest');
    }

    function updateComment(commentId: string, change: (comment: DiscussionComment) => DiscussionComment) {
        setComments((previous) => previous.map((comment) => {
            if (comment.id === commentId) {
                return change(comment);
            }
            return comment;
        }));
    }

    async function handleSortChange(nextSort: CommentSort) {
        setSort(nextSort);
        setErrorMessage(null);

        const result = await discussion.loadThread(target, nextSort);
        if (!result.ok) {
            setErrorMessage(result.message);
            return;
        }

        setComments(result.comments);
        setVisibleCount(COMMENTS_PER_STEP);
    }

    async function handlePost(content: string): Promise<string | null> {
        const result = await discussion.postComment(target, content);
        if (!result.ok) {
            return result.message;
        }

        setComments((previous) => [result.data, ...previous]);
        return null;
    }

    async function handleReply(commentId: string, content: string): Promise<string | null> {
        const result = await discussion.postReply(commentId, content);
        if (!result.ok) {
            return result.message;
        }

        updateComment(commentId, (comment) => ({ ...comment, replies: [...comment.replies, result.data] }));
        return null;
    }

    async function handleSaveEdit(commentId: string, content: string): Promise<string | null> {
        const result = await discussion.editComment(commentId, content);
        if (!result.ok) {
            return result.message;
        }

        updateComment(commentId, () => result.data);
        setEditingCommentId(null);
        return null;
    }

    async function handleConfirmDelete(): Promise<string | null> {
        if (deletingCommentId === null) {
            return null;
        }

        const result = await discussion.deleteComment(deletingCommentId);
        if (!result.ok) {
            return result.message;
        }

        const deletedId = deletingCommentId;
        setComments((previous) => previous.filter((comment) => comment.id !== deletedId));
        setDeletingCommentId(null);
        return null;
    }

    async function handleLikeComment(comment: DiscussionComment) {
        setErrorMessage(null);
        const result = await discussion.setCommentLike(comment.id, !comment.liked);
        if (!result.ok) {
            setErrorMessage(result.message);
            return;
        }
        updateComment(comment.id, (current) => ({ ...current, liked: result.data.liked, likeCount: result.data.likeCount }));
    }

    async function handleLikeReply(reply: DiscussionReply) {
        setErrorMessage(null);

        const result = await discussion.setReplyLike(reply.id, !reply.liked);
        if (!result.ok) {
            setErrorMessage(result.message);
            return;
        }

        updateComment(reply.commentId, (comment) => ({
            ...comment,
            replies: comment.replies.map((current) => {
                if (current.id === reply.id) {
                    return { ...current, liked: result.data.liked, likeCount: result.data.likeCount };
                }
                return current;
            }),
        }));
    }

    let deletingComment: DiscussionComment | undefined = undefined;
    for (const comment of comments) {
        if (comment.id === deletingCommentId) {
            deletingComment = comment;
        }
    }

    const visibleComments = comments.slice(0, visibleCount);
    const hiddentCount = comments.length - visibleComments.length;

    return (
        <section className="flex flex-col gap-3 rounded-lg bg-white p-5 shadow-lg">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold">Comments ({comments.length})</h2>
                <div className="flex items-center gap-2">
                    <label htmlFor="comment-sort" className="text-sm">Sort</label>
                    <select id="comment-sort" value={sort} onChange={(event) => handleSortChange(event.target.value as CommentSort)}
                            className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm">
                        <option value="newest">Newest</option>
                        <option value="mostLiked">Most liked</option>
                    </select>
                </div>
            </div>

            <CommentComposer onPost={handlePost}/>

            {errorMessage !== null && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}

            {comments.length === 0 ? (
                <p className="border-t border-grey-100 pt-3 text-sm text-gray-700">No comments yet.</p>
            ) : (
                <CommentThread 
                    comments={visibleComments}
                    signedIn={signedIn}
                    editingCommentId={editingCommentId}
                    onStartEdit={setEditingCommentId}
                    onCancelEdit={() => setEditingCommentId(null)}
                    onSaveEdit={handleSaveEdit}
                    onReply={handleReply}
                    onLikeComment={handleLikeComment}
                    onLikeReply={handleLikeReply}
                    onRequestDelete={setDeletingCommentId} />
            )}

            {hiddentCount > 0 && (
                <div>
                    <button type="button" onClick={() => setVisibleCount(visibleCount + COMMENTS_PER_STEP)}
                        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold hover:bg-gray-100 cursor-pointer">
                        Show more comments
                    </button>
                </div>
            )}

            {deletingComment !== undefined && (
                <VerifyDeleteCommentModal
                    replyCount={deletingComment.replies.length}
                    onConfirm={handleConfirmDelete}
                    onCancel={() => setDeletingCommentId(null)} />
            )}
        </section>
    );
}
