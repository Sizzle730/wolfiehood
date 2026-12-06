
export const MAX_COMMENT_LENGTH = 1000;

export type CommentSort = 'newest' | 'mostLiked';

export type DiscussionTarget =
    | { kind: 'list'; id: string }
    | { kind: 'stock'; id: string };

export interface DiscussionAuthor {
    id: string;
    username: string;
    avatarUrl: string | null;
}

export interface DiscussionReply {
    id: string;
    commentId: string;
    author: DiscussionAuthor;
    content: string;
    createdAt: string;
    liked: boolean;
    likeCount: number;
}

export interface DiscussionComment {
    id: string;
    author: DiscussionAuthor;
    content: string;
    edited: boolean;
    createdAt: string;
    liked: boolean;
    likeCount: number;
    canEdit: boolean;
    canDelete: boolean;
    replies: DiscussionReply[];
}

export function contentProblem(content: string): string | null {
    if (content.trim() === '') {
        return 'Comment cannot be empty';
    }
    if (content.trim().length > MAX_COMMENT_LENGTH) {
        return `Comments can be at most ${MAX_COMMENT_LENGTH} characters`;
    }
    return null;
}

type ContentResult = { ok: true; content: string } 
                   | { ok: false; message: string };

export function parseContent(body: unknown): ContentResult {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return { ok: false, message: 'The request body must be a JSON object.' };
    }

    const content = (body as Record<string, unknown>).content;
    if (typeof content !== 'string') {
        return { ok: false, message: 'content must be text.' };
    }

    const problem = contentProblem(content);
    if (problem !== null) {
        return { ok: false, message: `${problem}.` };
    }
    
    return { ok: true, content: content.trim() };
}