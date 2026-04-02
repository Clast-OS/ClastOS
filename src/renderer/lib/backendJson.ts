import { fetchBackend } from './fetchBackend';

export const fetchBackendJson = async <T>(path: string, init?: RequestInit, attempts = 8): Promise<T> => {
    const response = await fetchBackend(path, init, attempts);
    return response.json() as Promise<T>;
};
