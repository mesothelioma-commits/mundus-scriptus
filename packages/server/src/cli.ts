/**
 * Mundus Scriptus without a window: shares the app on the network from a computer nobody sits
 * at (a home server, a NAS, a Docker container). Browsers sign in exactly as they do when the
 * desktop app shares itself. Settings come from flags or environment variables and are kept
 * in the data folder's settings.json, like the desktop app's.
 *
 *   node cli.cjs --data ~/mundus --password-env MS_PASSWORD
 *
 * See `--help` for everything.
 */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { NETWORK_MODES, type HostSettings } from '@wb/core';
import { hashPassword, verifyPassword } from './host/auth.js';
import { HostController } from './host/controller.js';
import { AppState } from './state.js';

const HELP = `Mundus Scriptus, shared on the network with no window.

Options (each also as an environment variable):
  --data <dir>          MS_DATA_DIR      Settings and certificates (default ~/.mundus-scriptus)
  --worlds <dir>        MS_WORLDS_DIR    Where new worlds go (default <data>/worlds)
  --ui <dir>            MS_UI_DIR        The built pages (packages/ui/dist)
  --mode <lan|internet> MS_MODE          Who may connect (default lan)
  --port <n>            MS_PORT          Port to listen on (default 47822)
  --https <off|self-signed|own>
                        MS_HTTPS         Default off for lan, self-signed for internet
  --cert <file>         MS_CERT_FILE     With --https own
  --key <file>          MS_KEY_FILE      With --https own
  --behind-proxy        MS_BEHIND_PROXY=1  Internet mode through a reverse proxy on this machine
  --password-env <VAR>                   Read the sign-in password from this variable
                        MS_PASSWORD      ...or from MS_PASSWORD

The password is stored as a hash; it only needs giving again to change it.`;

function fail(message: string): never {
  console.error(`mundus-scriptus: ${message}`);
  process.exit(1);
}

async function main() {
  const { values } = parseArgs({
    options: {
      data: { type: 'string' },
      worlds: { type: 'string' },
      ui: { type: 'string' },
      mode: { type: 'string' },
      port: { type: 'string' },
      https: { type: 'string' },
      cert: { type: 'string' },
      key: { type: 'string' },
      'behind-proxy': { type: 'boolean' },
      'password-env': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(HELP);
    return;
  }
  const env = process.env;
  const dataDir = path.resolve(
    values.data ?? env.MS_DATA_DIR ?? path.join(homedir(), '.mundus-scriptus'),
  );
  const worldsDir = path.resolve(
    values.worlds ?? env.MS_WORLDS_DIR ?? path.join(dataDir, 'worlds'),
  );
  const uiDir =
    values.ui ??
    env.MS_UI_DIR ??
    [path.join(__dirname, 'ui'), path.join(__dirname, '../../ui/dist')].find((d) => existsSync(d));
  if (!uiDir || !existsSync(path.join(uiDir, 'index.html')))
    fail('the built pages were not found. Run `pnpm --filter @wb/ui build` and pass --ui <dir>.');

  const mode = values.mode ?? env.MS_MODE ?? 'lan';
  if (mode === 'offline' || !(NETWORK_MODES as readonly string[]).includes(mode))
    fail('--mode must be lan or internet');
  const portText = values.port ?? env.MS_PORT;
  const port = portText === undefined ? undefined : Number(portText);
  if (port !== undefined && (!Number.isInteger(port) || port < 1024 || port > 65_535))
    fail('--port must be a number from 1024 to 65535');
  const https = values.https ?? env.MS_HTTPS;
  if (https !== undefined && !['off', 'self-signed', 'own'].includes(https))
    fail('--https must be off, self-signed or own');

  const state = new AppState(dataDir, worldsDir);
  state.reopenLast();

  const given = values['password-env'] ? env[values['password-env']] : env.MS_PASSWORD;
  if (given !== undefined) {
    if (given.length < 8) fail('the password needs at least 8 characters');
    // Only a new password is stored (which signs every device out); the same one is kept.
    if (!(await verifyPassword(given, state.settings.get().host.passwordHash))) {
      const passwordHash = await hashPassword(given);
      state.settings.update((s) => {
        s.host.passwordHash = passwordHash;
      });
      state.sessions.revokeAll();
    }
  }
  if (!state.settings.get().host.passwordHash)
    fail('no password set. Give one with MS_PASSWORD (or --password-env).');

  state.settings.update((s) => {
    const h: HostSettings = s.host;
    h.mode = mode as HostSettings['mode'];
    if (port !== undefined) h.port = port;
    if (https !== undefined) h.https = https as HostSettings['https'];
    else if (h.mode === 'internet' && h.https === 'off') h.https = 'self-signed';
    if (values.cert ?? env.MS_CERT_FILE)
      h.certFile = path.resolve((values.cert ?? env.MS_CERT_FILE)!);
    if (values.key ?? env.MS_KEY_FILE) h.keyFile = path.resolve((values.key ?? env.MS_KEY_FILE)!);
    if (values['behind-proxy'] !== undefined || env.MS_BEHIND_PROXY !== undefined)
      h.behindProxy = !!values['behind-proxy'] || env.MS_BEHIND_PROXY === '1';
  });

  const host = new HostController(state, { uiDir });
  state.host = host;
  await host.apply();
  const status = host.status();
  if (!status.running) fail(status.error ?? 'could not start');

  console.log(
    `Mundus Scriptus is shared (${status.mode === 'lan' ? 'home network' : 'internet'}).`,
  );
  console.log(`Settings: ${dataDir}`);
  console.log(`Worlds:   ${worldsDir}`);
  for (const url of status.urls) console.log(`Open:     ${url}`);
  if (status.urls.length === 0) console.log(`Listening on port ${status.port}.`);

  const stop = async () => {
    await host.stop();
    state.shutdown();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

void main().catch((err: Error) => fail(err.message));
