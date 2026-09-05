import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function launchConfig(source = process.env) {
    const port = Number(source.DSH_PORT || 3080);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid DSH_PORT');
    const allowed = /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|HOME|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|PROGRAMFILES|PROGRAMFILES\(X86\)|PROGRAMDATA|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NO_PROXY|DEEPSEEK_API_KEY)$/i;
    const env = Object.fromEntries(Object.entries(source).filter(([key, value]) => allowed.test(key) && typeof value === 'string'));
    return {
        port,
        workspace: path.join(root, 'data/workspace'),
        env: {
            ...env,
            DSH_HOME: path.join(root, 'data/home'),
            DSH_PERMISSION_MODE: 'workspace-write',
            DSH_TELEMETRY_MODE: 'DISABLED',
            DSH_TELEMETRY_DISABLED: '1',
        },
    };
}
