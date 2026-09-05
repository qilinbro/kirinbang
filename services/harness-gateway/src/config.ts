import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(root, '.env') });
function port(value: string | undefined, fallback: number) {
    const result = Number(value || fallback);
    if (!Number.isInteger(result) || result < 1 || result > 65535) throw new Error('Invalid service port');
    return result;
}
const token = process.env.HARNESS_INTERNAL_TOKEN?.trim();
if (!token || token === 'replace-with-a-random-secret') throw new Error('HARNESS_INTERNAL_TOKEN is required');

export const config = {
    token,
    port: port(process.env.HARNESS_GATEWAY_PORT, 8630),
    harnessPort: port(process.env.DSH_PORT, 3080),
    integration: path.resolve(root, '../../integrations/deepseek-harness'),
};
