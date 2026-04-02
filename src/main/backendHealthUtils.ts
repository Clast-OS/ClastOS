import * as http from 'http';

export const checkBackendHealth = (port: number): Promise<boolean> => {
    return new Promise((resolve) => {
        const req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: 1000 }, (res) => {
            if (res.statusCode !== 200) { res.resume(); resolve(false); return; }
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => { body += chunk; });
            res.on('end', () => {
                try { resolve((JSON.parse(body) as { status?: string }).status === 'ok'); } catch { resolve(false); }
            });
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => { req.destroy(); resolve(false); });
    });
};
