import { error } from "console";
import { AVATAR_TYPES, MAX_AVATAR_BYTES, MIN_PASSWORD_LENGTH } from "./definitions";


export interface RegistrationInput {    // the input types for each field
    email: string;
    username: string;
    password: string;
    confirmPassword: string;
    avatar: File | null;
}

export interface AccountChangesInput {
    username: string;
    avatar: File | null;
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
    sharePortfolio: boolean;
}

export interface RegistrationErrors {   // the error message types for each field
    email?: string;
    username?: string;
    password?: string;
    confirmPassword?: string;
    avatar?: string;
}

export interface AccountChangesErrors {
    username?: string;
    avatar?: string;
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
}

export interface LoginInput {
    email: string,
    password: string;
}

export type LoginErrors = Partial<Record<keyof LoginInput, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

export function avatarProblem(avatar: File): string | null {
    if (!AVATAR_TYPES.includes(avatar.type)) {
        return 'Avatar image must either be a png, jpeg, or webp';
    }
    if (avatar.size >= MAX_AVATAR_BYTES) {
        return 'Avatar image size must be smaller than 1 MB';
    }
    return null;
}

export function validateRegistration(input: RegistrationInput): RegistrationErrors {
    const errors: RegistrationErrors = {};

    if (!EMAIL.test(normalizeEmail(input.email))) {
        errors.email = 'Enter a valid email address';
    }
    if (input.username.trim().length === 0) {
        errors.username = 'Enter a user name';
    }
    if (input.password.length < MIN_PASSWORD_LENGTH) {
        errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
    }
    if (input.confirmPassword !== input.password) {
        errors.confirmPassword = 'Passwords do not match';
    }
    if (input.avatar !== null) {
        const problem = avatarProblem(input.avatar);
        if (problem !== null)
        {
            errors.avatar = problem;
        }
    }

    return errors;
}

export function validateLogin(input: LoginInput): LoginErrors {
    const errors: LoginErrors = {};
    if (!EMAIL.test(normalizeEmail(input.email))) {
        errors.email = 'Enter a valid email address';
    }
    if (input.password.length === 0) {
        errors.password = 'Enter your password.';
    }
    return errors;
}

export function hasErrors(errors: RegistrationErrors): boolean {
    return Object.keys(errors).length > 0;
}

export function checkWantsPasswordChange(input: AccountChangesInput): boolean {
    return input.currentPassword !== '' || input.newPassword !== '' || input.confirmPassword !== '';
}

export function validateAccountChanges(input: AccountChangesInput): AccountChangesErrors {
    const errors: AccountChangesErrors = {};

    if (input.username.trim().length === 0) {
        errors.username = 'Enter a user name';
    }

    if (input.avatar !== null) {
        const problem = avatarProblem(input.avatar);
        if (problem !== null) {
            errors.avatar = problem;
        }
    }
    
    if (checkWantsPasswordChange(input)) {
        if (input.currentPassword === '') {
            errors.currentPassword = 'Enter your current password to change it';
        }
        if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
            errors.newPassword = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
        }
        if (input.confirmPassword !== input.newPassword) {
            errors.confirmPassword = 'Passwords do not match';
        }
    }

    return errors;
}