import 'server-only';
import { CommentSort, DiscussionComment, DiscussionReply, DiscussionTarget } from '../discussionRules';
import { findListAccess } from './lists';
import { query } from '@/db/db';
import { LikeState } from '../listRules';

export async function targetIsVisible(viewerId: string | null, target: DiscussionTarget): Promise<boolean> {
    if (target.kind === 'list') {
        const access = await findListAccess(viewerId, target.id);
        return access !== null;
    }

    const rows = await query('SELECT 1 FROM securities WHERE id = $1', [target.id]);
    return rows.length > 0;
}

interface CommentRow {
    id: string;
    content: string;
    edited: boolean;
    created_at: Date;
    author_id: string;
    author_name: string;
    author_has_avatar: boolean;
    like_count: number;
    liked: boolean;
}

interface ReplyRow {
    id: string;
    comment_id: string;
    content: string;
    created_at: Date;
    author_id: string;
    author_name: string;
    author_has_avatar: boolean;
    like_count: number;
    liked: boolean;
}

const COMMENT_SELECT = `
    SELECT c.id,
           c.content,
           c.edited,
           c.created_at,
           u.id AS author_id,
           u.username AS author_name,
           (u.avatar IS NOT NULL) AS author_has_avatar,
           (SELECT COUNT(*)::int FROM comment_likes cl where cl.comment_id = c.id) AS like_count,
           EXISTS (SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = $1) AS liked
        FROM comments c
        JOIN users u ON u.id = c.author_id`;

function avatarUrl(userId: string, hasAvatar: boolean): string | null {
    if (hasAvatar) {
        return `/api/users/${userId}/avatar`;
    }
    return null;
}

const REPLY_SELECT = `
    SELECT r.id,
           r.comment_id,
           r.content,
           r.created_at,
           u.id AS author_id,
           u.username AS author_name,
           (u.avatar IS NOT NULL) AS author_has_avatar,
           (SELECT COUNT(*)::int FROM reply_likes rl where rl.reply_id = r.id) AS like_count,
           EXISTS (SELECT 1 FROM reply_likes rl WHERE rl.reply_id = r.id AND rl.user_id = $1) AS liked
        FROM replies r
        JOIN users u ON u.id = r.author_id`;

async function findReplies(viewerId: string | null, commentIds: string[]): Promise<Map<string, DiscussionReply[]>> {
    const repliesByComment = new Map<string, DiscussionReply[]>();
    
    if (commentIds.length === 0) {
        return repliesByComment;
    }

    const rows = await query<ReplyRow>(
        `${REPLY_SELECT}
          WHERE r.comment_id = ANY($2::uuid[])
          ORDER BY r.created_at ASC, r.id ASC`,
        [viewerId, commentIds]
    );
    
    for (const row of rows) {
        let replies = repliesByComment.get(row.comment_id);
        if (replies === undefined) {
            replies = [];
            repliesByComment.set(row.comment_id, replies);
        }
        replies.push(toReply(row));
    }

    return repliesByComment;
}

function toReply(row: ReplyRow): DiscussionReply {
    return {
        id: row.id,
        commentId: row.comment_id,
        author: { id: row.author_id, username: row.author_name, avatarUrl: avatarUrl(row.author_id, row.author_has_avatar) },
        content: row.content,
        createdAt: row.created_at.toISOString(),
        liked: row.liked,
        likeCount: row.like_count,
    };
}

async function withReplies(viewerId: string | null, rows: CommentRow[]): Promise<DiscussionComment[]> {
    const commentIds: string[] = [];
    for (const row of rows) {
        commentIds.push(row.id);
    }

    const repliesByComment = await findReplies(viewerId, commentIds);

    const comments: DiscussionComment[] = [];
    for (const row of rows) {
        const isAuthor = viewerId !== null && viewerId === row.author_id;
        comments.push({
            id: row.id,
            author: { id: row.author_id, username: row.author_name, avatarUrl: avatarUrl(row.author_id, row.author_has_avatar) },
            content: row.content,
            edited: row.edited,
            createdAt: row.created_at.toISOString(),
            liked: row.liked,
            likeCount: row.like_count,
            canEdit: isAuthor,
            canDelete: isAuthor,
            replies: repliesByComment.get(row.id) ?? [],
        });
    }

    return comments;
}

export async function findThread(viewerId: string | null, target: DiscussionTarget, sort: CommentSort): Promise<DiscussionComment[]> {
    const targetColumn = target.kind === 'list' ? 'c.list_id' : 'c.security_id';
    let orderBy = 'c.created_at DESC, c.id DESC';

    if (sort === 'mostLiked') {
        orderBy = 'like_count DESC, c.created_at DESC, c.id DESC';
    }

    const rows = await query<CommentRow>(
        `${COMMENT_SELECT}
          WHERE ${targetColumn} = $2
          ORDER BY ${orderBy}`,
          [viewerId, target.id]
    );
    
    return withReplies(viewerId, rows);
}

export async function findComment(viewerId: string | null, commentId: string): Promise<DiscussionComment | null> {
    const rows = await query<CommentRow>(`${COMMENT_SELECT} WHERE c.id = $2`, [viewerId, commentId]);
    const comments = await withReplies(viewerId, rows);

    return comments[0] ?? null;
}

export async function findCommentAccess(viewerId: string | null, commentId: string): Promise<{ authorId: string } | null> {
    const [row] = await query<{ author_id: string }>(
        `SELECT c.author_id
         FROM comments c
         LEFT JOIN lists l ON l.id = c.list_id
         WHERE c.id = $1
         AND (c.list_id IS NULL OR l.published_at IS NOT NULL OR l.owner_id = $2)`,
        [commentId, viewerId]
    );

    if (!row) {
        return null;
    }

    return { authorId: row.author_id };
}

export async function replyExists(replyId: string): Promise<boolean> {
    const rows = await query('SELECT 1 FROM replies WHERE id = $1', [replyId]);
    return rows.length > 0;
}

export async function insertComment(authorId: string, target: DiscussionTarget, content: string): Promise<string> {
    let listId: string | null = null;
    let securityId: string | null = null;
    
    if (target.kind === 'list') {
        listId = target.id;
    }
    else {
        securityId = target.id;
    }

    const [row] = await query<{ id: string }>(
        `INSERT INTO comments (author_id, list_id, security_id, content)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [authorId, listId, securityId, content]
    );

    return row.id;
}

export async function insertReply(authorId: string, commentId: string, content: string): Promise<DiscussionReply> {
    const [inserted] = await query<{ id: string }>(
        'INSERT INTO replies (comment_id, author_id, content) VALUES ($1, $2, $3) RETURNING id',
        [commentId, authorId, content]
    );

    const [row] = await query<ReplyRow>(`${REPLY_SELECT} WHERE r.id = $2`, [authorId, inserted.id]);

    return toReply(row);
}

export async function updateCommentContent(commentId: string, content: string): Promise<void> {
    await query('UPDATE comments SET content = $1, edited = true WHERE id = $2', [content, commentId]);
}

export async function deleteComment(commentId: string): Promise<void> {
    await query('DELETE FROM comments WHERE id = $1', [commentId]);
}

export async function setCommentLike(userId: string, commentId: string, liked: boolean): Promise<LikeState> {
    if (liked) {
        await query(
            'INSERT INTO comment_likes (user_id, comment_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [userId, commentId]
        );
    }
    else {
        await query('DELETE FROM comment_likes WHERE user_id = $1 AND comment_id = $2', [userId, commentId]);
    }

    const [countRow] = await query<{ like_count: number }>(
        'SELECT COUNT(*)::int AS like_count FROM comment_likes WHERE comment_id = $1',
        [commentId]
    );

    return { liked, likeCount: countRow.like_count };
}

export async function setReplyLike(userId: string, replyId: string, liked: boolean): Promise<LikeState> {
    if (liked) {
        await query(
            'INSERT INTO reply_likes (user_id, reply_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [userId, replyId]
        );
    }
    else {
        await query('DELETE FROM reply_likes WHERE user_id = $1 AND reply_id = $2', [userId, replyId]);
    }

    const [countRow] = await query<{ like_count: number }>(
        'SELECT COUNT(*)::int AS like_count FROM reply_likes WHERE reply_id = $1',
        [replyId]
    );

    return { liked, likeCount: countRow.like_count };
}