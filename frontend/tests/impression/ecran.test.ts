import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';

/** Impression vue par le commerçant, dans un vrai navigateur, avec un faux pont Android. */
const tests = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && fs.existsSync(p));
const CAPTURES = process.env.RECU_CAPTURES;
const ANDROID = 'Mozilla/5.0 (Linux; Android 11; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

/** Exécuté dans la page : se comporte comme window.MoroPrint. */
function fakeBridge(mode: 'ok' | 'error' | 'off' | 'empty') {
  const log: any = { prints: [], saved: [], pages: 0, selected: null, lists: 0 };
  let failing = mode === 'error';
  const j = JSON.stringify;
  Object.assign(window, {
    pontLog: log,
    pontRepair: () => (failing = false),
    MoroPrint: {
      listPrinters: () => {
        log.lists++;
        const some = mode === 'off' || mode === 'empty' ? [] : [
          { id: 'bt:00:11:22:33:44:55', name: 'InnerPrinter', type: 'bluetooth' },
          { id: 'net:192.168.1.50', name: 'Imprimante 192.168.1.50', type: 'network' },
        ];
        return j({ searching: log.lists < 3, bluetooth: mode === 'off' ? 'off' : 'ok', printers: some.slice(0, log.lists - 1) });
      },
      selectPrinter: (id: string) => ((log.selected = id), j({ ok: true })),
      print: (data: string, o: string) => (log.prints.push({ data, ...JSON.parse(o) }), j({ job: String(log.prints.length) })),
      status: () =>
        j({
          version: '1.0',
          jobs: Object.fromEntries(log.prints.map((_: unknown, i: number) => [i + 1, failing ? { state: 'error', code: 'DISCONNECTED' } : { state: 'done', code: null }])),
        }),
      version: () => '1.0',
      printPage: () => (log.pages++, j({ ok: true })),
      saveFile: (name: string, mime: string, b: string) => (log.saved.push({ name, mime, text: atob(b) }), j({ ok: true })),
    },
  });
}

describe.skipIf(!chrome)('Impression à l’écran', () => {
  let server: ViteDevServer;
  let browser: Browser;
  let base = '';
  let apk = false;
  let context: BrowserContext;
  const errors: string[] = [];

  beforeAll(async () => {
    server = await createServer({
      configFile: false,
      root: path.join(tests, 'ecran'),
      logLevel: 'error',
      // Son propre cache : recu-ecran lance le même banc au même moment.
      cacheDir: path.resolve(tests, '../node_modules/.vite-impression'),
      plugins: [react(), tailwindcss()],
      define: { __PONT_APK__: 'globalThis.pontApk === true' },
      resolve: { alias: [{ find: /^.*\/context\/AppContext$/, replacement: path.join(tests, 'ecran', 'fauxContexte.tsx') }] },
      server: { port: 0, fs: { allow: [path.resolve(tests, '..')] } },
    });
    await server.listen();
    base = `http://localhost:${(server.httpServer!.address() as any).port}`;
    browser = await chromium.launch({ executablePath: chrome, headless: true });
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    await server?.close();
  });
  afterEach(async () => {
    await context?.close();
    apk = false;
    expect(errors.splice(0)).toEqual([]);
  });

  async function open(query: string, o: { bridge?: Parameters<typeof fakeBridge>[0]; ua?: string; width?: number; height?: number; init?: () => void } = {}): Promise<Page> {
    context = await browser.newContext({
      viewport: { width: o.width ?? 360, height: o.height ?? 640 },
      userAgent: o.ua ?? ANDROID,
      acceptDownloads: true,
    });
    if (apk) await context.addInitScript(() => Object.assign(globalThis, { pontApk: true }));
    if (o.bridge) await context.addInitScript(fakeBridge, o.bridge);
    if (o.init) await context.addInitScript(o.init);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/?${query}`);
    await page.waitForSelector(query.includes('pont') ? 'main' : '#btn-receipt-print', { timeout: 60_000 });
    return page;
  }
  const log = (page: Page) => page.evaluate(() => (window as any).pontLog);
  const shot = async (page: Page, name: string) => {
    if (!CAPTURES) return;
    fs.mkdirSync(CAPTURES, { recursive: true });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(CAPTURES, `${name}.png`) });
  };
  const toPrinter = async (page: Page) => {
    await page.click('#btn-receipt-print');
    await page.getByText('InnerPrinter').click();
  };

  it('pont : liste qui se remplit, ticket test, puis le reçu ; ensuite un seul toucher suffit', async () => {
    const page = await open('ecran=recu&articles=3', { bridge: 'ok' });
    await page.click('#btn-receipt-print');
    await page.getByText('Recherche des imprimantes').waitFor();
    await page.getByText('Imprimante 192.168.1.50').waitFor();
    await shot(page, 'pont-liste');
    await page.getByText('InnerPrinter').click();
    await page.getByRole('button', { name: 'Ticket test' }).click();
    await page.getByRole('button', { name: /imprimer le reçu/ }).click();
    await expect.poll(async () => (await log(page)).prints.length).toBe(2);
    await expect.poll(() => page.getByRole('dialog', { name: 'Ton imprimante' }).count()).toBe(0);
    await page.waitForTimeout(500);
    await page.click('#btn-receipt-print');
    await expect.poll(async () => (await log(page)).prints.length).toBe(3);
    const l = await log(page);
    expect(l.selected).toBe('bt:00:11:22:33:44:55');
    for (const p of l.prints) {
      expect(p.printer).toBe('bt:00:11:22:33:44:55');
      expect(Buffer.from(p.data, 'base64').subarray(0, 2)).toEqual(Buffer.from([0x1b, 0x40]));
    }
    expect(Buffer.from(l.prints[2].data, 'base64').toString('latin1')).toContain('TOTAL');
  }, 90_000);

  it('pont : rien d’autre que les moyens qui marchent dans l’app', async () => {
    const page = await open('ecran=recu&articles=3', { bridge: 'ok' });
    await page.click('#btn-receipt-print');
    await page.getByRole('button', { name: 'Un autre moyen' }).click();
    const text = await page.getByRole('dialog', { name: 'Ton imprimante' }).innerText();
    expect(text).toContain('Imprimante Bluetooth, USB ou Wi-Fi');
    expect(text).not.toMatch(/RawBT|jumelé/);
  }, 60_000);

  it('pont : Bluetooth éteint ou rien trouvé, en français', async () => {
    let page = await open('ecran=recu&articles=3', { bridge: 'off' });
    await page.click('#btn-receipt-print');
    await page.getByText('Le Bluetooth est éteint').waitFor();
    await shot(page, 'pont-bluetooth-eteint');
    await context.close();
    page = await open('ecran=recu&articles=3', { bridge: 'empty' });
    await page.click('#btn-receipt-print');
    await page.getByText('Aucune imprimante trouvée').waitFor();
    await page.getByRole('button', { name: 'Rechercher encore' }).click();
  }, 60_000);

  it('pont : imprimante éteinte → message, puis « Réessayer » imprime', async () => {
    const page = await open('ecran=recu&articles=3', { bridge: 'error' });
    await page.evaluate(() =>
      localStorage.setItem('morocash_impression_appareil', JSON.stringify({ printer: { driver: 'bridge', name: 'InnerPrinter', deviceId: 'bt:00:11:22:33:44:55' } }))
    );
    await page.reload();
    await page.click('#btn-receipt-print');
    await page.getByText('Le reçu n’est pas sorti').waitFor();
    await page.getByText('L’imprimante ne répond pas').waitFor();
    await shot(page, 'pont-echec');
    await page.evaluate(() => (window as any).pontRepair());
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect.poll(() => page.getByText('Le reçu n’est pas sorti').count()).toBe(0);
    await expect.poll(async () => (await log(page)).prints.length).toBe(2);
  }, 60_000);

  it('pont : impression Android, téléchargements et onglets', async () => {
    const page = await open('ecran=recu&articles=3', { bridge: 'ok' });
    await page.evaluate(() => {
      window.print();
      for (const attached of [true, false]) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['abc'], { type: 'text/csv' }));
        a.download = 'ventes.csv';
        if (attached) document.body.appendChild(a);
        a.click();
        URL.revokeObjectURL(a.href);
      }
      const c = document.createElement('a');
      c.id = 'lien';
      c.style.cssText = 'position:fixed;top:0;left:0;z-index:9999';
      c.textContent = 'lien';
      c.href = URL.createObjectURL(new Blob(['xyz']));
      c.download = 'x.pdf';
      document.body.appendChild(c);
    });
    await page.locator('#lien').click();
    await expect.poll(async () => (await log(page)).saved.length).toBe(3);
    const l = await log(page);
    expect(l.pages).toBe(1);
    expect(l.saved.filter((s: any) => s.name === 'ventes.csv' && s.text === 'abc')).toHaveLength(2);
    expect(await page.evaluate(() => [window.open(''), window.open('blob:x')])).toEqual([null, null]);
  }, 60_000);

  it('navigateur : imprimante virtuelle, et aucun effet des adaptations du pont', async () => {
    const page = await open('ecran=recu&articles=3');
    expect(await page.evaluate(() => /native code/.test(String(window.open)) && /native code/.test(String(window.print)))).toBe(true);
    await page.click('#btn-receipt-print');
    await page.getByText('Imprimante virtuelle (essai)').click();
    await page.getByRole('button', { name: 'Ticket test' }).click();
    await page.locator('#mc-ticket-virtuel').waitFor();
    await shot(page, 'virtuelle-ticket-test');
    await page.getByRole('button', { name: 'Fermer' }).last().click();
    await page.getByRole('button', { name: /imprimer le reçu/ }).click();
    await expect.poll(() => page.locator('#mc-ticket-virtuel').innerText()).toContain('TOTAL');
    await shot(page, 'virtuelle-recu');
  }, 60_000);

  it('navigateur : « Imprimer sans rien régler » ouvre la fenêtre de l’appareil', async () => {
    const page = await open('ecran=recu&articles=3', { init: () => void (window.print = () => void ((window as any).printed = true)) });
    await page.click('#btn-receipt-print');
    await page.getByRole('button', { name: 'Imprimer sans rien régler' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).printed)).toBe(true);
    await page.emulateMedia({ media: 'print' });
    const seen = await page.evaluate(() => [...document.body.children].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.id));
    expect(seen).toEqual(['mc-print-root']);
    await shot(page, 'systeme-page');
  }, 60_000);

  it('Bluetooth introuvable dans Chrome : le pont est proposé, si son APK est publié', async () => {
    for (const published of [false, true]) {
      apk = published;
      const page = await open('ecran=recu&articles=3', {
        init: () =>
          Object.defineProperty(navigator, 'bluetooth', {
            value: { requestDevice: () => Promise.reject(new DOMException('x', 'NotFoundError')), getAvailability: async () => true },
          }),
      });
      await page.click('#btn-receipt-print');
      await page.getByRole('button', { name: /Imprimante Bluetooth/ }).click();
      await page.getByText(/ancien Bluetooth/).waitFor();
      expect(await page.getByRole('alert').count()).toBe(published ? 0 : 1);
      expect(await page.getByText('Installe le pont MoroCash (gratuit, une seule fois)').count()).toBe(published ? 1 : 0);
      if (published) await shot(page, 'pont-propose');
      await context.close();
    }
  }, 60_000);

  it('terminal avec imprimante intégrée : le pont est proposé tout de suite', async () => {
    apk = true;
    const page = await open('ecran=recu&articles=3', { ua: ANDROID.replace('; K)', '; V2 PRO SUNMI)') });
    await page.click('#btn-receipt-print');
    const link = page.getByRole('link', { name: 'Installer le pont' });
    await link.waitFor();
    expect(await link.getAttribute('href')).toBe('/pont');
  }, 60_000);

  for (const [width, height] of [[320, 568], [390, 844], [1366, 768]]) {
    it(`page /pont ${width}×${height} : trois images, rien ne déborde`, async () => {
      apk = true;
      const page = await open('ecran=pont', { width, height });
      expect(await page.locator('main svg[role="img"]').count()).toBe(3);
      expect(await page.getByRole('link', { name: 'Télécharger le pont' }).getAttribute('href')).toBe('/morocash-pont.apk');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(page, `page-pont-${width}`);
    }, 60_000);
  }
  // Faux backend : connecté ou non, et ce que la connexion du pont répond.
  const CODE = 'ab12'.repeat(16);
  const backend = async (page: Page, o: { connected: boolean; redeem?: number }) => {
    const calls: { url: string; body: string | null }[] = [];
    await page.route('**/api/v1/**', (route) => {
      const url = route.request().url();
      calls.push({ url, body: route.request().postData() });
      const ok = (data: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
      const ko = (status: number, code: string) =>
        route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: code } }) });
      if (url.endsWith('/auth/pont/code')) return o.connected ? ok({ code: CODE }) : ko(401, 'AUTH_SESSION_EXPIRED');
      if (url.endsWith('/auth/pont/connexion')) return o.redeem === 200 ? ok({ userId: 'u', businessId: 'b' }) : ko(o.redeem ?? 401, 'OTP_EXPIRED');
      return ko(401, 'AUTH_SESSION_EXPIRED');
    });
    return calls;
  };
  const fallback = (page: Page) => encodeURIComponent(page.url());

  it('page /pont, connecté : « Ouvrir le pont » ouvre l’app sur le même compte', async () => {
    apk = true;
    const page = await open('ecran=pont');
    const calls = await backend(page, { connected: true });
    await page.reload();
    const link = page.getByRole('link', { name: 'Ouvrir le pont' });
    await expect.poll(() => link.getAttribute('href')).toContain(CODE);
    expect(await link.getAttribute('href')).toBe(
      `intent://connexion?code=${CODE}#Intent;scheme=morocashpont;package=net.morocash.pont;S.browser_fallback_url=${fallback(page)};end`,
    );
    expect(calls.filter((c) => c.url.endsWith('/auth/pont/code'))).toHaveLength(1);
    await shot(page, 'page-pont-ouvrir');
  }, 60_000);

  it('page /pont, pas connecté : le pont s’ouvre quand même, sans code', async () => {
    apk = true;
    const page = await open('ecran=pont');
    await backend(page, { connected: false });
    await page.reload();
    await page.waitForTimeout(500);
    expect(await page.getByRole('link', { name: 'Ouvrir le pont' }).getAttribute('href')).toBe(
      `intent://connexion#Intent;scheme=morocashpont;package=net.morocash.pont;S.browser_fallback_url=${fallback(page)};end`,
    );
  }, 60_000);

  it('page /pont sur PC, ou déjà dans le pont : pas de bouton « Ouvrir le pont »', async () => {
    apk = true;
    const pc = await open('ecran=pont', { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' });
    expect(await pc.getByRole('link', { name: 'Télécharger le pont' }).count()).toBe(1);
    expect(await pc.getByRole('link', { name: 'Ouvrir le pont' }).count()).toBe(0);
    await context.close();
    const inPont = await open('ecran=pont', { bridge: 'ok' });
    expect(await inPont.getByRole('link', { name: 'Ouvrir le pont' }).count()).toBe(0);
  }, 60_000);

  it('dans le pont : le code ouvre la session, puis l’accueil', async () => {
    const page = await open('ecran=pont');
    const calls = await backend(page, { connected: false, redeem: 200 });
    await page.goto(`${base}/?ecran=pont-connexion&code=${CODE}`);
    await page.waitForURL(/\/accueil$/);
    const redeem = calls.find((c) => c.url.endsWith('/auth/pont/connexion'));
    expect(JSON.parse(redeem!.body!)).toEqual({ code: CODE });
  }, 60_000);

  it('dans le pont : lien expiré → explication en français, et le code quitte l’adresse', async () => {
    const page = await open('ecran=pont');
    await backend(page, { connected: false, redeem: 401 });
    await page.goto(`${base}/?ecran=pont-connexion&code=${CODE}`);
    await page.getByRole('alert').waitFor();
    expect(await page.getByRole('alert').textContent()).toContain('Ce lien ne marche plus');
    expect(page.url()).not.toContain(CODE);
    expect(await page.getByRole('link', { name: 'Me connecter autrement' }).getAttribute('href')).toBe('/connexion');
    await shot(page, 'pont-connexion-expire');
  }, 60_000);

  it('page /pont sans APK : pas de bouton mort', async () => {
    const page = await open('ecran=pont');
    await page.getByText('Bientôt disponible').waitFor();
    expect(await page.getByRole('link', { name: 'Télécharger le pont' }).count()).toBe(0);
  }, 60_000);
});
