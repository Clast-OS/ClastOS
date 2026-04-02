export class BackendRequestError extends Error {
    public status: number;
    constructor(message: string, status: number) {
        super(message);
        this.name = 'BackendRequestError';
        this.status = status;
    }
}
