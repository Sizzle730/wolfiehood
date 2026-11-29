import { getViewer } from "@/lib/session";
import { AccountChanges, getAccountDetails, updateAccount } from "@/lib/dal/accounts";
import { validateAccountChanges, hasErrors, checkWantsPasswordChange } from "@/lib/accountRules";
import { hashPassword, passwordMatches } from "@/lib/passwords";


function textField(formData: FormData, name: string): string {
    const value = formData.get(name);
    if (typeof value === 'string') 
    {
        return value;
    }
    return '';
}

export async function PATCH(request: Request) {
    const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'multipart/form-data') {
        return Response.json( { message: 'Send account changes as multipart/form-data.' }, { status: 415 });
    }

    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'You must be signed in.' }, { status: 401 });
        }
    
        const account = await getAccountDetails(viewer.id);
        if (!account) {
            return Response.json({ message: 'You must be signed in.' }, { status: 401 });
        }

        const formData = await request.formData();

        let username = account.username;
        if (formData.has('username')) {
            username = textField(formData, 'username');
        }
        let sharePortfolio = account.share_portfolio;
        if (formData.has('sharePortfolio')) {
            sharePortfolio = formData.get('sharePortfolio') === 'true';
        }
        let avatarEntry = formData.get('avatar');
        let avatarFile: File | null = null;
        if (avatarEntry instanceof File && avatarEntry.size > 0) {
            avatarFile = avatarEntry;
        }

        const input = {
            username,
            sharePortfolio,
            currentPassword: textField(formData, 'currentPassword'),
            newPassword: textField(formData, 'newPassword'),
            confirmPassword: textField(formData, 'confirmPassword'),
            avatar: avatarFile,
        };

        const fieldErrors = validateAccountChanges(input);
        if (hasErrors(fieldErrors)) {
            return Response.json({ message: 'Check the highlighted fields.', fieldErrors }, { status: 400 });
        }

        const changes: AccountChanges = {
            username: username.trim(),
            sharePortfolio,
        };

        if (avatarFile !== null) {
            changes.avatar = { data: Buffer.from(await avatarFile.arrayBuffer()), type: avatarFile.type };
        }

        if (checkWantsPasswordChange(input)) {
            const currentIsCorrect = await passwordMatches(input.currentPassword, account.password_hash);
            if (!currentIsCorrect) {
                return Response.json(
                    {
                        message: 'Check the highlighted fields.',
                        fieldErrors: { currentPassword: 'Current password is incorrect.' },
                    },
                    { status: 400 }
                );
            }
            changes.passwordHash = await hashPassword(input.newPassword);
        }

        await updateAccount(viewer.id, changes);
        return new Response(null, { status: 204 });
                    
    } catch (error) {
        console.error('Could not update the account:', error);
        return Response.json(
            { message: 'Could not update the account. Please try again.' },
            { status: 500 }
        );
    }
}