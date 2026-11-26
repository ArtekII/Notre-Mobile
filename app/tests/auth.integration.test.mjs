import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createServer } from 'vite';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, terminate } from 'firebase/firestore';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function until(check, description, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await check()) return;
    await pause(100);
  }
  throw new Error(`Timed out: ${description}`);
}

async function openBrowser() {
  const profile = await mkdtemp(join(tmpdir(), 'notre-mobile-auth-'));
  const browser = spawn(process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });
  let startupError;
  browser.on('error', (error) => { startupError = error; });
  const close = async () => {
    browser.kill();
    await until(() => browser.exitCode !== null || browser.signalCode !== null, 'browser exit', 5000).catch(() => {});
    if (resolve(profile).startsWith(resolve(join(tmpdir(), 'notre-mobile-auth-')))) {
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  };

  try {
    let port;
    await until(async () => {
      if (startupError) throw startupError;
      try { port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return true; }
      catch { return false; }
    }, 'Chrome debugging port');
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((done, reject) => {
      socket.addEventListener('open', done, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let sequence = 0;
    const pending = new Map();
    const exceptions = [];
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
      if (!message.id) return;
      const callbacks = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) callbacks.reject(new Error(message.error.message));
      else callbacks.resolve(message.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Runtime.enable');
    return { send, evaluate, exceptions, close: async () => { socket.close(); await close(); } };
  } catch (error) {
    await close();
    throw error;
  }
}

test('accounts, profile persistence, ownership rules and browser navigation', { timeout: 120000 }, async (t) => {
  assert.equal(process.env.VITE_USE_FIREBASE_EMULATORS, 'true', 'Run only with the local emulators enabled.');
  assert.match(process.env.VITE_FIREBASE_PROJECT_ID || '', /^demo-/, 'Never run these tests against a production project.');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, server: { host: '127.0.0.1', port: 0, strictPort: true }, clearScreen: false });
  let primary;
  let secondary;
  let otherDb;
  let browser;

  try {
    await vite.listen();
    const services = await vite.ssrLoadModule('/src/services/auth.ts');
    primary = await vite.ssrLoadModule('/src/services/firebase.ts');
    const email = `first-${Date.now()}@example.test`;
    const password = 'LocalTest123!';
    let firstUid;

    await t.test('register and save the profile without storing the password', async () => {
      const user = await services.register({ nom: 'Test', prenom: 'Alice', email, password, timezone: 'Indian/Antananarivo' });
      firstUid = user.uid;
      const profile = await services.loadUserProfile();
      assert.equal(profile.prenom, 'Alice');
      assert.equal(profile.nom, 'Test');
      assert.equal(profile.timezone, 'Indian/Antananarivo');
      const stored = (await getDoc(doc(primary.db, 'users', firstUid))).data();
      assert.equal(stored.password, undefined);
      assert.ok(stored.createdAt.toDate());
    });

    await t.test('logout, reject a wrong password and log back in with the saved profile', async () => {
      await services.logout();
      assert.equal(primary.auth.currentUser, null);
      await assert.rejects(services.login(email, 'WrongPassword!'));
      await services.login(email, password);
      assert.equal(primary.auth.currentUser.uid, firstUid);
      assert.equal((await services.loadUserProfile()).prenom, 'Alice');
    });

    await t.test('deny another account and signed-out access to private documents', async () => {
      secondary = initializeApp(primary.firebaseApp.options, 'second-test-account');
      const otherAuth = getAuth(secondary);
      connectAuthEmulator(otherAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
      otherDb = getFirestore(secondary);
      connectFirestoreEmulator(otherDb, '127.0.0.1', 8080);
      const { user } = await createUserWithEmailAndPassword(otherAuth, `second-${Date.now()}@example.test`, password);
      const denied = (operation) => assert.rejects(operation, (error) => error.code === 'permission-denied');
      await denied(getDoc(doc(otherDb, 'users', firstUid)));
      await denied(setDoc(doc(otherDb, 'users', firstUid), { prenom: 'Intrusion' }));
      for (const collection of ['tasks', 'occurrences']) {
        await setDoc(doc(primary.db, 'users', firstUid, collection, 'private'), { libelle: 'Privé' });
        await denied(getDoc(doc(otherDb, 'users', firstUid, collection, 'private')));
        await denied(setDoc(doc(otherDb, 'users', firstUid, collection, 'private'), { libelle: 'Intrusion' }));
        await setDoc(doc(otherDb, 'users', user.uid, collection, 'own'), { libelle: 'Personnel' });
        assert.equal((await getDoc(doc(otherDb, 'users', user.uid, collection, 'own'))).data().libelle, 'Personnel');
      }
      await services.logout();
      await denied(getDoc(doc(primary.db, 'users', firstUid)));
    });

    await t.test('browser forms, restored session and protected routes', async () => {
      browser = await openBrowser();
      const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
      const active = '.ion-page:not(.ion-page-hidden):not(.ion-page-invisible)';
      const pagePath = (path) => {
        const title = { '/connexion': 'Connexion', '/inscription': 'Inscription', '/taches': 'Mes tâches' }[path];
        return until(() => browser.evaluate(`location.pathname === ${JSON.stringify(path)} && document.querySelector(${JSON.stringify(active + ' ion-title')})?.textContent === ${JSON.stringify(title)} && !!document.querySelector(${JSON.stringify(active + ' h1')})`), path);
      };
      const navigate = async (path) => { await browser.send('Page.navigate', { url: base + path }); await pagePath(path); };
      const fill = async (values) => {
        await browser.evaluate(`(() => {
          const inputs = document.querySelectorAll(${JSON.stringify(active + ' form input')});
          const values = ${JSON.stringify(values)};
          values.forEach((value, index) => { inputs[index].value = value; inputs[index].dispatchEvent(new Event('input', { bubbles: true })); });
        })()`);
      };
      const submit = () => browser.evaluate(`document.querySelector(${JSON.stringify(active + ' form')}).requestSubmit()`);
      await browser.send('Page.navigate', { url: base + '/taches' });
      await pagePath('/connexion');
      // Use the actual navigation button to cover the two cached Ionic views.
      await browser.evaluate(`document.querySelector(${JSON.stringify(active + ' ion-button[fill="clear"]')}).click()`);
      await pagePath('/inscription');
      const browserEmail = `browser-${Date.now()}@example.test`;
      await fill(['Zoé', 'Test', browserEmail, password, 'Mismatch123!']);
      await submit();
      await until(() => browser.evaluate(`document.querySelector(${JSON.stringify(active + ' [role="alert"]')})?.textContent.includes('ne correspondent pas')`), 'password confirmation validation');
      await fill(['Zoé', 'Test', browserEmail, password, password]);
      await submit();
      await pagePath('/taches');
      await until(() => browser.evaluate(`document.querySelector(${JSON.stringify(active)})?.textContent.includes('Zoé Test')`), 'saved profile');
      await browser.send('Page.reload');
      await pagePath('/taches');
      await until(() => browser.evaluate(`document.querySelector(${JSON.stringify(active)})?.textContent.includes('Zoé Test')`), 'restored session');
      await browser.evaluate(`document.querySelector(${JSON.stringify(active + ' ion-buttons ion-button')}).click()`);
      await pagePath('/connexion');
      await navigate('/connexion');
      await fill([browserEmail, 'WrongPassword!']);
      await submit();
      await until(() => browser.evaluate(`document.querySelector(${JSON.stringify(active + ' [role="alert"]')})?.textContent.includes('incorrect')`), 'wrong password message');
      await fill([browserEmail, password]);
      await submit();
      await pagePath('/taches');
      await browser.send('Page.navigate', { url: base + '/inscription' });
      await pagePath('/taches');
      assert.deepEqual(browser.exceptions, []);
    });
  } finally {
    if (browser) await browser.close();
    if (otherDb) await terminate(otherDb);
    if (primary) await terminate(primary.db);
    if (secondary) await deleteApp(secondary);
    if (primary) await deleteApp(primary.firebaseApp);
    await vite.close();
  }
});
