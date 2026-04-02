import * as http from 'http';

export const postBackendJson = (port: number, path: string, payload: Record<string, unknown>): Promise<void> => {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(payload);
        const req = http.request({ host: '127.0.0.1', port, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), timeout: 5000 }, timeout: 5000 }, (res) => {
            let responseBody = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => { responseBody += chunk; });
            res.on('end', () => {
                if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) { resolve(); return; }
                reject(new Error(responseBody || `Request failed with ${res.statusCode ?? 'unknown'}`));
            });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
        req.write(body);
        req.end();
    });
};
