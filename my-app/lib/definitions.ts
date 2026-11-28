export const MIN_PASSWORD_LENGTH = 8;
export const AVATAR_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];``
export const MAX_AVATAR_BYTES = 1024 * 1024;
export const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export interface Viewer {
    id: string;
    username: string;
    avatarUrl: string | null;
}