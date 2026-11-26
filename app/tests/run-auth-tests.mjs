import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const runner = spawn(process.execPath, [
  process.env.npm_execpath,
  'exec', '--yes', '--package', 'firebase-tools@15.37.0', '--',
  'firebase', 'emulators:exec', '--only', 'auth,firestore',
  '--project', 'demo-notre-mobile', '--config', 'firebase.json', '--non-interactive',
  'node --test app/tests/auth.integration.test.mjs',
], {
  cwd: fileURLToPath(new URL('../../', import.meta.url)),
  stdio: 'inherit',
  windowsHide: true,
  env: {
    ...process.env,
    CI: 'true',
    DEBUG: '',
    FIREBASE_EMULATORS_PATH: join(tmpdir(), 'notre-mobile-firebase-emulators'),
    VITE_USE_FIREBASE_EMULATORS: 'true',
    VITE_FIREBASE_PROJECT_ID: 'demo-notre-mobile',
    VITE_FIREBASE_API_KEY: 'demo-api-key',
    VITE_FIREBASE_AUTH_DOMAIN: 'demo-notre-mobile.firebaseapp.com',
    VITE_FIREBASE_APP_ID: 'demo-app-id',
  },
});

runner.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
runner.on('exit', (code) => { process.exitCode = code ?? 1; });
