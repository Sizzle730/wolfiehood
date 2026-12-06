'use client';
import { useLists } from "@/hooks/useLists";
import { LikeState, ListDetail, toDraftState } from "@/lib/listRules";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ListActions from "./ListActions";
import ListDetails from "./ListDetails";
import VerifyDeleteListModal from "./VerifyDeleteListModal";
import EditListModal from "./EditListModal";
import { DiscussionComment } from "@/lib/discussionRules";
import DiscussionPanel from "./DiscussionPanel";

interface ListScreenProps {
    list: ListDetail;
    openEdit: boolean;
    initialThread: DiscussionComment[];
}

export default function ListScreen({ list, openEdit, initialThread }: ListScreenProps) {
    const router = useRouter();
    const { setLike, copyList, deleteList } = useLists();
    const [likeState, setLikeState] = useState<LikeState>({ liked: list.liked, likeCount: list.likeCount });
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [editModalOpen, setEditModalOpen] = useState(openEdit && list.permissions.canEdit);
    const [pending, setPending] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    async function handleLike() {
        setPending(true);
        setErrorMessage(null);
        const result = await setLike(list.id, !likeState.liked);
        setPending(false);

        if (!result.ok) {
            setErrorMessage(result.message);
            return;
        }

        setLikeState(result.likeState);
    }

    async function handleCopy() {
        setPending(true);
        setErrorMessage(null);
        const result = await copyList(list.id);

        if (!result.ok) {
            setPending(false);
            setErrorMessage(result.message);
            return;
        }

        router.push(`/lists/${result.list.id}?edit=1`);
    }

    async function handleConfirmDelete(): Promise<string | null> {
        const result = await deleteList(list.id);

        if (!result.ok) {
            return result.message;
        }

        router.push('/lists');
        router.refresh();
        return null;
    }

    function closeEditModal() {
        setEditModalOpen(false);
        router.replace(`/lists/${list.id}`);
    }

    function handleEditSaved() {
        closeEditModal();
        router.refresh();
    }


    return (
        <div className="flex flex-col gap-4">
            
            {errorMessage !== null && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}

            <ListDetails
                title={list.title}
                owner={list.owner}
                description={list.description}
                items={list.items} 
                updatedAt={list.updatedAt}
                actions={
                    <ListActions
                        permissions={list.permissions}
                        liked={likeState.liked}
                        likeCount={likeState.likeCount}
                        pending={pending}
                        onLike={handleLike}
                        onCopy={handleCopy}
                        onEdit={() => setEditModalOpen(true)}
                        onDelete={() => setDeleteModalOpen(true)} />
                } />
            
            <DiscussionPanel target={{ kind: 'list', id: list.id }} initialThread={initialThread} />
            
            {editModalOpen && (
                <EditListModal
                    listId={list.id}
                    initialDraft={toDraftState(list)}
                    onClose={closeEditModal}
                    onSaved={handleEditSaved}
                    onPublished={handleEditSaved} />
                )
            }

            {deleteModalOpen && (
                <VerifyDeleteListModal
                listTitle={list.title}
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteModalOpen(false)}/>
                )
            }
            
        </div>
    );
}
