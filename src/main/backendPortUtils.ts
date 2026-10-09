import * as net from 'net';

/** Pinned backend port from the environment, if valid.
 *
 * Lets static-URL clients (OpenWebUI native MCP) reach the backend at a
 * stable address. Invalid values fall back to a random free port — discovery
 * must never break boot. When the pinned port is occupied, the backend takes
 * a random port instead; ~/.clastos/backend.port always tells the truth.
 */
export const preferredBackendPort = (): number | undefined => {
    const raw = process.env.CLASTOS_PORT?.trim();
    if (!raw) return undefined;
    const port = Number(raw);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        console.error(`Ignoring invalid CLASTOS_PORT=${JSON.stringify(raw)} (want 1-65535).`);
        return undefined;
    }
    return port;
};

export const findOpenPort = (): Promise<number> => {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.listen(0, '127.0.0.1', () => {
            const port = (server.address() as net.AddressInfo).port;
            server.close(() => resolve(port));
        });
        server.on('error', reject);
    });
};

export const tryUsePort = (port: number): Promise<number> => {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
            const boundPort = (server.address() as net.AddressInfo).port;
            server.close((closeError) => {
                if (closeError) { reject(closeError); return; }
                resolve(boundPort);
            });
        });
    });
};
