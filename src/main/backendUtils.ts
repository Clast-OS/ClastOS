import * as net from 'net';
import * as http from 'http';

/**
 * Find an open port dynamically
 */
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

/**
 * Try to use a specific port
 */
export const tryUsePort = (port: number): Promise<number> => {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
            const boundPort = (server.address() as net.AddressInfo).port;
            server.close((closeError) => {
                if (closeError) {
                    reject(closeError);
                    return;
                }
                resolve(boundPort);
            });
        });
    });
};

/**
 * Check if backend is healthy
 */
export const checkBackendHealth = (port: number): Promise<boolean> => {
    return new Promise((resolve) => {
        const req = http.get(
            {
                host: '127.0.0.1',
                port,
                path: '/health',
                timeout: 1000,
            },
            (res) => {
                if (res.statusCode !== 200) {
                    res.resume();
                    resolve(false);
                    return;
                }

                let body = '';
                res.setEncoding('utf8');
                res.on('data', (chunk: string) => {
                    body += chunk;
                });
                res.on('end', () => {
                    try {
                        const payload = JSON.parse(body) as { status?: string };
                        resolve(payload.status === 'ok');
                    } catch {
                        resolve(false);
                    }
                });
            }
        );

        req.on('error', () => resolve(false));
        req.on('timeout', () => {
            req.destroy();
            resolve(false);
        });
    });
};

/**
 * POST JSON to backend
 */
export const postBackendJson = (port: number, path: string, payload: Record<string, unknown>): Promise<void> => {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(payload);
        const req = http.request(
            {
                host: '127.0.0.1',
                port,
                path,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(body),
                    timeout: 5000,
                },
                timeout: 5000,
            },
            (res) => {
                let responseBody = '';
                res.setEncoding('utf8');
                res.on('data', (chunk: string) => {
                    responseBody += chunk;
                });
                res.on('end', () => {
                    if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                        resolve();
                        return;
                    }

                    reject(new Error(responseBody || `Request failed with ${res.statusCode ?? 'unknown'}`));
                });
            },
        );

        req.on('error', reject);
        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Request timed out'));
        });
        req.write(body);
        req.end();
    });
};
