import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const SERVICE_NAME = 'minitok-desktop';
let keytarModule = null;
let keytarFailed = false;
async function getKeytar() {
    if (keytarFailed)
        return null;
    if (keytarModule)
        return keytarModule;
    try {
        const mod = await import('keytar');
        // CJS module imported from ESM: functions live on the default export.
        keytarModule = (mod.default ?? mod);
        if (typeof keytarModule.setPassword !== 'function')
            throw new Error('keytar shape unexpected');
        return keytarModule;
    }
    catch {
        keytarFailed = true;
        console.warn('[keychain] keytar unavailable, falling back to encrypted file storage');
        return null;
    }
}
function fallbackDir() {
    return path.join(app.getPath('userData'), 'secrets');
}
function fallbackFile(providerId) {
    const safe = providerId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(fallbackDir(), `${safe}.enc`);
}
function getEncryptionKey() {
    const machineId = app.getLocale() + ':' + app.getName() + ':' + (process.env.USERNAME ?? process.env.USER ?? 'default');
    return crypto.scryptSync(machineId, 'minitok-salt-v1', 32);
}
export async function storeApiKey(providerId, apiKey) {
    const kt = await getKeytar();
    if (kt) {
        await kt.setPassword(SERVICE_NAME, providerId, apiKey);
        return { ok: true, method: 'keychain' };
    }
    const dir = fallbackDir();
    fs.mkdirSync(dir, { recursive: true });
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', getEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
    const payload = Buffer.concat([iv, encrypted]).toString('base64');
    fs.writeFileSync(fallbackFile(providerId), payload, 'utf-8');
    return { ok: true, method: 'file' };
}
export async function retrieveApiKey(providerId) {
    const kt = await getKeytar();
    if (kt) {
        return await kt.getPassword(SERVICE_NAME, providerId);
    }
    const file = fallbackFile(providerId);
    if (!fs.existsSync(file))
        return null;
    try {
        const raw = fs.readFileSync(file, 'utf-8');
        const buf = Buffer.from(raw, 'base64');
        const iv = buf.subarray(0, 16);
        const data = buf.subarray(16);
        const decipher = crypto.createDecipheriv('aes-256-cbc', getEncryptionKey(), iv);
        return decipher.update(data, undefined, 'utf8') + decipher.final('utf8');
    }
    catch {
        return null;
    }
}
export async function deleteApiKey(providerId) {
    const kt = await getKeytar();
    if (kt) {
        return await kt.deletePassword(SERVICE_NAME, providerId);
    }
    const file = fallbackFile(providerId);
    if (fs.existsSync(file)) {
        fs.unlinkSync(file);
        return true;
    }
    return false;
}
//# sourceMappingURL=keychain.js.map