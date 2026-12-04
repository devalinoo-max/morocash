export interface DeviceInfo {
  ios: boolean;
  android: boolean;
  windows: boolean;
  /** Terminal Android avec imprimante intégrée (Sunmi, iMin…). */
  builtInPrinter: boolean;
}

const TERMINALS = /sunmi|\bimin\b|telpo|\bpax\b|urovo|newland|nexgo|ciontek|senraise/i;

export function detectFrom(userAgent: string, model: string, touchPoints: number): DeviceInfo {
  const android = /android/i.test(userAgent);
  return {
    // L'iPad se présente comme un Mac : seul l'écran tactile le trahit.
    ios: /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && touchPoints > 1),
    android,
    windows: /windows/i.test(userAgent),
    builtInPrinter: android && TERMINALS.test(`${userAgent} ${model}`),
  };
}

export async function detectDevice(): Promise<DeviceInfo> {
  let model = '';
  try {
    // Chrome Android masque le modèle (« K ») : il faut le demander à part.
    const data = (navigator as any).userAgentData;
    if (data?.getHighEntropyValues) model = (await data.getHighEntropyValues(['model'])).model ?? '';
  } catch {
    // Refusé par le navigateur : le user agent suffira.
  }
  return detectFrom(navigator.userAgent, model, navigator.maxTouchPoints ?? 0);
}
