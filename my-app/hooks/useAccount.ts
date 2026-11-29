import { RegistrationErrors, validateRegistration, RegistrationInput } from "@/lib/accountRules";
import type { LoginErrors, LoginInput } from "@/lib/accountRules";

export interface RegisterResult {
    ok: boolean;
    fieldErrors: RegistrationErrors;
    message: string | null;
}

type LoginResult = 
    | { ok: true }
    | { ok: false; fieldErrors: LoginErrors; message: string };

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

    async function login(input: LoginInput): Promise<LoginResult> {
        const fallbackMessage = 'Could not login sign in. Please try again.';
        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(input),
            });
            if (response.status === 204) return { ok: true };

            const body = await response.json() as {
                message?: string;
                fieldErrors?: LoginErrors;
            };

            return {
                ok: false,
                fieldErrors: body.fieldErrors ?? {},
                message: body.message ?? fallbackMessage,
            };
        } catch {
            return { ok: false, fieldErrors: {}, message: fallbackMessage };
        }
    }

    async function logout(): Promise<boolean> {
        try {
            const response = await fetch('/api/auth/logout', { method: 'POST' });
            return response.status === 204 || response.status === 401;
        } catch {
            return false;
        }
    }

    return { validateForm, register, login, logout };
}