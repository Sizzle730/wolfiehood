import { RegistrationErrors, validateRegistration, RegistrationInput } from "@/lib/accountRules";

export interface RegisterResult {
    ok: boolean;
    fieldErrors: RegistrationErrors;
    message: string | null;
}
export function useAccount() {
    function validateForm(input: RegistrationInput): RegistrationErrors {
        return validateRegistration(input);
    }

    async function register(input: RegistrationInput): Promise<RegisterResult> {
        const formData = new FormData();
        formData.append('email', input.email);
        formData.append('username', input.username);
        formData.append('password', input.password);
        formData.append('confirmPassword', input.confirmPassword);
        if (input.avatar !== null) {
            formData.append('avatar', input.avatar);
        }

        let response: Response;
        try {
            response = await fetch('/api/auth/register', { method: 'POST', body: formData })
        } catch {
            return { ok: false, fieldErrors: {}, message: 'Could not reach the server'};
        }

        if (response.status === 201) {
            return { ok: true, fieldErrors: {}, message: null };
        }

        // for a 400 or 409 answer:
        let fieldErrors: RegistrationErrors = {};
        let message = 'Something went wrong. Please try again.';
        try {
            const body = await response.json();
            if (body.error !== undefined) {
                if (body.error.fields !== undefined) {
                    fieldErrors = body.error.fields;
                }
                if (body.error.message !== undefined) {
                    message = body.error.message;
                }
            }
        } catch {
            // the body was not json
        }
        return { ok: false, fieldErrors, message };
    }

    return { validateForm, register };
}
