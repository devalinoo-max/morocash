import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bridgeDriver } from '../../src/lib/print/drivers/bridge';
import { DEFAULT_PREFS } from '../../src/lib/print/devicePrefs';
import { detectFrom } from '../../src/lib/print/detectDevice';
import { availableDrivers, needsChoice } from '../../src/lib/print/printManager';
import { printMessage } from '../../src/lib/print/messages';
import { buildTestTicket } from '../../src/lib/print/receipt/ticket';
import { canOfferPont } from '../../src/lib/print/pont';
import type { SearchUpdate } from '../../src/lib/print/types';
import type { ShopSettings } from '../../src/types';

const settings = { shopName: 'Boutique Essai', currency: 'XOF' } as unknown as ShopSettings;
const printer = { driver: 'bridge' as const, name: 'InnerPrinter', deviceId: 'bt:00:11:22:33:44:55' };
const job = (p: typeof printer | null = printer) => ({
  tickets: [buildTestTicket(settings)],
  prefs: { ...DEFAULT_PREFS, logo: false, printer: p },
});
const android = detectFrom('Mozilla (Linux; Android 11; V2 PRO SUNMI)', '', 5);

function fake(over: Record<string, unknown> = {}) {
  let states: any[] = [{ state: 'running', code: null }, { state: 'done', code: null }];
  const sent: [string, string][] = [];
  const api = {
    listPrinters: () => '{}',
    selectPrinter: () => '{"ok":true}',
    print: (b: string, o: string) => (sent.push([b, o]), '{"job":"1"}'),
    status: () => JSON.stringify({ jobs: { 1: states.length > 1 ? states.shift() : states[0] } }),
    ...over,
  };
  vi.stubGlobal('window', { MoroPrint: api });
  return { sent, ends: (s: any) => (states = [s]) };
}

beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('pont Android', () => {
  it('n’imprime pas avant la fin du travail, et vise la bonne imprimante', async () => {
    const { sent } = fake();
    await expect(bridgeDriver.print(job())).resolves.toEqual({ status: 'printed' });
    expect(JSON.parse(sent[0][1])).toEqual({ printer: printer.deviceId });
    expect(Buffer.from(sent[0][0], 'base64').subarray(0, 2)).toEqual(Buffer.from([0x1b, 0x40]));
  });
  it.each([
    ['BLUETOOTH_OFF', 'BLUETOOTH_OFF'],
    ['PERMISSION', 'PERMISSION'],
    ['NOT_CHOSEN', 'NEEDS_RECONNECT'],
    ['FORBIDDEN', 'UNAVAILABLE'],
    ['INCONNU', 'UNAVAILABLE'],
  ])('échec %s → %s', async (code, expected) => {
    fake().ends({ state: 'error', code });
    await expect(bridgeDriver.print(job())).rejects.toMatchObject({ code: expected });
  });
  it('refus immédiat, travail perdu, imprimante pas choisie', async () => {
    fake({ print: () => '{"error":"FORBIDDEN"}' });
    await expect(bridgeDriver.print(job())).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    fake({ status: () => '{"jobs":{}}' });
    await expect(bridgeDriver.print(job())).rejects.toMatchObject({ code: 'DISCONNECTED' });
    const { sent } = fake();
    await expect(bridgeDriver.print(job(null))).rejects.toMatchObject({ code: 'NEEDS_RECONNECT' });
    expect(sent).toHaveLength(0);
  });
  it('la liste se remplit, puis la recherche s’arrête', async () => {
    const answers = [
      { searching: true, bluetooth: 'ok', printers: [] },
      { searching: false, bluetooth: 'ok', printers: [{ id: 'net:192.168.1.9', name: 'Caisse', type: 'network' }] },
    ];
    let calls = 0;
    fake({ listPrinters: () => JSON.stringify(answers[calls++]) });
    const seen: SearchUpdate[] = [];
    await bridgeDriver.search!((s) => seen.push(s), () => false);
    expect(calls).toBe(2);
    expect(seen.map((s) => s.printers.length)).toEqual([0, 1]);
    expect(seen[1].printers[0]).toEqual({ driver: 'bridge', name: 'Caisse', deviceId: 'net:192.168.1.9', link: 'network' });
  });
  it('fenêtre fermée : on ne demande plus rien', async () => {
    let calls = 0;
    fake({ listPrinters: () => (calls++, '{"searching":true,"printers":[]}') });
    await bridgeDriver.search!(() => undefined, () => calls >= 1);
    expect(calls).toBe(1);
  });
  it('dans le pont, aucun moyen du navigateur ; ailleurs, pas de pont', async () => {
    fake();
    const inside = await availableDrivers(android);
    expect(inside[0]).toBe('bridge');
    for (const id of ['webusb', 'webbluetooth', 'webserial', 'rawbt']) expect(inside).not.toContain(id);
    vi.stubGlobal('window', {});
    expect(await availableDrivers(android)).not.toContain('bridge');
    expect(needsChoice('bridge')).toBe(true);
  });
  it('rien n’est proposé tant que l’APK n’est pas publié', () => {
    vi.stubGlobal('window', {});
    expect(canOfferPont(android)).toBe(false);
    vi.stubGlobal('__PONT_APK__', true);
    expect(canOfferPont(android)).toBe(true);
    expect(canOfferPont(detectFrom('Mozilla (Windows NT 10.0)', '', 0))).toBe(false);
    fake();
    expect(canOfferPont(android)).toBe(false);
  });
  it('messages en français simple', () => {
    for (const c of ['BLUETOOTH_OFF', 'PERMISSION'] as const) expect(printMessage(c)).not.toMatch(/SPP|ESC|driver|error/i);
  });
});
