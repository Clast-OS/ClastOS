import * as net from 'net';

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
