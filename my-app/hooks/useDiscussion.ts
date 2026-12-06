import { CommentSort, DiscussionComment, DiscussionReply, DiscussionTarget } from "@/lib/discussionRules";
import { LikeState } from "@/lib/listRules";

type Result<Data> = ({ ok: true } & Data) 
                   | { ok: false; message: string };

export function useDiscussion() {
    async function loadThread(target: DiscussionTarget, sort: CommentSort): Promise<Result<{ comments: DiscussionComment[] }>> {
        const fallbackMessage = 'Could not load the comments. Please try again.';
        const params = new URLSearchParams({ ...targetField(target), sort });

        try {
            const response = await fetch(`/api/comments?${params.toString()}`);
            if (response.ok) {
                const body = await response.json() as { comments: DiscussionComment[] };
                return { ok: true, comments: body.comments };
            }
            return { ok: false, message: await errorMessage(response, fallbackMessage)};

        } catch {
            return { ok: false, message: fallbackMessage };
        }
    }

    // POST /api/comments
    async function postComment(target: DiscussionTarget, content: string) {
        return sendJson<DiscussionComment>('/api/comments', 'POST', { ...targetField(target), content },
            'Could not post your comment. Please try again.');
    }

    // POST /api/comments/{id}/replies
    async function postReply(commentId: string, content: string) {
        return sendJson<DiscussionReply>(`/api/comments/${commentId}/replies`, 'POST', { content },
            'Could not post your reply. Please try again.');
    }

    // PATCH /api/comments/{id}
    async function editComment(commentId: string, content: string) {
        return sendJson<DiscussionComment>(`/api/comments/${commentId}`, 'PATCH', { content },
            'Could not save your edit. Please try again.');
    }

    // DELETE /api/comments/{id}
    async function deleteComment(commentId: string): Promise<Result<object>> {
        const fallbackMessage = 'Could not delete the comment. Please try again.';
        try {
            const response = await fetch(`/api/comments/${commentId}`, { method: 'DELETE' });
            if (response.status === 204) {
                return { ok: true };
            }
            return { ok: false, message: await errorMessage(response, fallbackMessage) };

        } catch {
            return { ok: false, message: fallbackMessage };
        }
    }

    // PUT /api/comments{id}/like
    async function setCommentLike(commentId: string, liked: boolean) {
        return sendJson<LikeState>(`/api/comments/${commentId}/like`, 'PUT', { liked },
            'Could not save your like. Please try again.');
    }

    // PUT /api/replies/{id}/like
    async function setReplyLike(replyId: string, liked: boolean) {
        return sendJson<LikeState>(`/api/replies/${replyId}/like`, 'PUT', { liked },
            'Could not save your like. Please try again.');
    }

    return { loadThread, postComment, postReply, editComment, deleteComment, setCommentLike, setReplyLike };
}

async function errorMessage(response: Response, fallbackMessage: string): Promise<string> {
    try {
        const body = await response.json() as { message?: string };
        return body.message ?? fallbackMessage;
    } catch {
        return fallbackMessage;
    }
}

async function sendJson<Answer>(url: string, method: string, body: unknown, fallbackMessage: string): Promise<Result<{ data: Answer }>> {
    try {
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });

        if (response.ok) {
            const data = await response.json() as Answer;
            return { ok: true, data };
        }

        return { ok: false, message: await errorMessage(response, fallbackMessage) };

    } catch {
        return { ok: false, message: fallbackMessage };
    }
}

function targetField(target: DiscussionTarget): { listId: string } | { securityId: string } {
    if (target.kind === 'list') {
        return { listId: target.id };
    }
    return { securityId: target.id };
}

