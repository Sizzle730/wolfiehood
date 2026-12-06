'use client';

import Link from "next/link";
import { useViewer } from "./ViewerProvider";
import { useState } from "react";
import { contentProblem, MAX_COMMENT_LENGTH } from "@/lib/discussionRules";

interface CommentComposerProps {
    onPost: (content: string) => Promise<string | null>;
}

export default function CommentComposer({ onPost }: CommentComposerProps) {
    const viewer = useViewer();
    const [content, setContent] = useState('');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (viewer === null) {
        return (
            <p className="rounded-md bg-gray-100 px-3 py-2 text-sm text-gray-700">
                <Link href="/login" className="font-semibold text-red-800 hover:underline">Log in</Link> to comment.
            </p>
        );
    }

    const tooLong = content.trim().length > MAX_COMMENT_LENGTH;
    const canPost = contentProblem(content) === null && !pending;

    async function handlePost() {
        setPending(true);
        setError(null);

        const message = await onPost(content);
        setPending(false);
        if (message !== null) {
            setError(message);
            return;
        }
        setContent(''); // empty the content box on post
    }

    return (
        <div className="flex flex-col gap-2">
            <textarea value={content} onChange={(event) => setContent(event.target.value)} disabled={pending}
                rows={2} placeholder="Add a comment" aria-label="Add a comment"
                className="rounded-md border border-gray-300 px-3 py-2 text-sm outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800"/>
            <div className="flex items-center justify-end gap-3">
                {tooLong && (
                    <span className="text-sm text-red-700">
                        {content.trim().length} / {MAX_COMMENT_LENGTH} characters
                    </span>
                )}

                {error != null && <span role="alert" className="text-sm text-red-700">{error}</span> }

                <button type="button" onClick={handlePost} disabled={!canPost}
                    className="rounded-md bg-red-800 px-4 py-1.5 text-sm font-semibold text-white hover:not-disabled:bg-red-900 disabled:opacity-45
                     hover:not-disabled:cursor-pointer">
                    {pending ? 'Posting...' : 'Post'}
                </button>
            </div>
        </div>
    );

}