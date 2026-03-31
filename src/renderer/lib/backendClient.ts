const DEFAULT_PORT = 8000;
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);

export class BackendRequestError extends Error {
    public status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'BackendRequestError';
        this.status = status;
    }
}

const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

const getBackendPort = async (): Promise<number> => {
    const port = await window.electronAPI.getBackendPort();
    return port && port > 0 ? port : DEFAULT_PORT;
};

const buildBackendUrl = async (path: string): Promise<string> => {
    const port = await getBackendPort();
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `http://127.0.0.1:${port}${normalizedPath}`;
};

const extractErrorMessage = async (response: Response): Promise<string> => {
    try {
        const payload = await response.json() as { detail?: string; message?: string };
        return payload.detail ?? payload.message ?? `Request failed with ${response.status}`;
    } catch {
        return `Request failed with ${response.status}`;
    }
};

export const fetchBackend = async (
    path: string,
    init?: RequestInit,
    attempts = 3,
): Promise<Response> => {
    let lastError: unknown = null;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
        const url = await buildBackendUrl(path);

        try {
            const response = await fetch(url, init);
            if (response.ok) {
                return response;
            }

            if (RETRYABLE_STATUS_CODES.has(response.status) && attempt < attempts - 1) {
                await delay(1000 * (attempt + 1));
                continue;
            }

            throw new BackendRequestError(await extractErrorMessage(response), response.status);
        } catch (error) {
            // Never retry aborted requests or explicit HTTP errors
            if (error instanceof Error && error.name === 'AbortError') throw error;
            if (error instanceof BackendRequestError) throw error;
            // Network errors (ERR_CONNECTION_REFUSED): retry up to attempts with backoff
            lastError = error;
            if (attempt === attempts - 1) {
                break;
            }
            await delay(1000 * (attempt + 1));
        }
    }

    if (lastError instanceof Error) {
        throw lastError;
    }

    throw new Error('Backend request failed');
};

export const fetchBackendJson = async <T>(
    path: string,
    init?: RequestInit,
    attempts = 8,
): Promise<T> => {
    const response = await fetchBackend(path, init, attempts);
    return response.json() as Promise<T>;
};
