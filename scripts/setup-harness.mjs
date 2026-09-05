import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serviceFile = path.join(root, 'services/harness-gateway/.env');
const webFile = path.join(root, 'apps/web/.env');
const read = file => existsSync(file) ? readFileSync(file, 'utf8') : '';
const previous = dotenv.parse(read(serviceFile));
const token = previous.HARNESS_INTERNAL_TOKEN && previous.HARNESS_INTERNAL_TOKEN !== 'replace-with-a-random-secret' ? previous.HARNESS_INTERNAL_TOKEN : randomBytes(32).toString('hex');
const port = process.env.DSH_PORT || previous.DSH_PORT || '3081';
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('Invalid DSH_PORT');
function update(file, values) {
    const lines = read(file).split(/\r?\n/).filter(line => !Object.keys(values).some(key => new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`).test(line)));
    writeFileSync(file, `${lines.join('\n').trimEnd()}\n${Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n')}\n`, { mode: 0o600 });
}
update(serviceFile, { HARNESS_GATEWAY_PORT: previous.HARNESS_GATEWAY_PORT || '8630', HARNESS_INTERNAL_TOKEN: token, DSH_PORT: port });
update(webFile, { HARNESS_GATEWAY_URL: `http://127.0.0.1:${previous.HARNESS_GATEWAY_PORT || '8630'}`, HARNESS_INTERNAL_TOKEN: token });
mkdirSync(path.join(root, 'integrations/deepseek-harness/data/home'), { recursive: true, mode: 0o700 });
console.log(`Harness local configuration updated; workbench port ${port}. No model key was copied.`);
