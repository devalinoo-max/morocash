import type { Ticket } from './receipt/ticket';

/** `bridge` : pont Android (phase 2) ou Windows. `virtual` : développement seulement. */
export type DriverId =
  | 'bridge'
  | 'webusb'
  | 'webserial'
  | 'webbluetooth'
  | 'rawbt'
  | 'system'
  | 'share'
  | 'virtual';

export interface PrinterInfo {
  driver: DriverId;
  name: string;
  /** Ce qui permet de retrouver l'imprimante à la prochaine ouverture de l'app. */
  vendorId?: number;
  productId?: number;
  serialNumber?: string;
  deviceId?: string;
  /** Pont : comment elle est reliée. */
  link?: 'bluetooth' | 'usb' | 'network';
}

export interface SearchUpdate {
  searching: boolean;
  bluetooth?: 'ok' | 'off' | 'denied' | 'none';
  printers: PrinterInfo[];
}

export type PaperWidth = 58 | 80;

/** Réglages de CET appareil : un PC et un téléphone n'ont pas la même imprimante. */
export interface DevicePrintPrefs {
  printer: PrinterInfo | null;
  paper: PaperWidth;
  autoPrint: boolean;
  copies: 1 | 2;
  logo: boolean;
  accents: boolean;
  cut: boolean;
  openDrawer: boolean;
}

export interface PrintJob {
  tickets: Ticket[];
  prefs: DevicePrintPrefs;
  /** Le tiroir ne s'ouvre qu'à la vente, jamais à une réimpression. */
  isNewSale?: boolean;
}

/**
 * `printed` : l'imprimante a tout accepté. `sent` : confié à une autre
 * application (fenêtre d'impression, RawBT, WhatsApp) qui ne rend pas compte.
 */
export interface PrintResult {
  status: 'printed' | 'sent';
}

export type PrintErrorCode =
  | 'CANCELLED'
  | 'NOT_FOUND'
  | 'NEEDS_RECONNECT'
  | 'ACCESS_BLOCKED'
  | 'NOT_A_PRINTER'
  | 'DISCONNECTED'
  | 'BLUETOOTH_OFF'
  | 'PERMISSION'
  | 'UNAVAILABLE';

export class PrintError extends Error {
  code: PrintErrorCode;

  constructor(code: PrintErrorCode, cause?: unknown) {
    super(code);
    this.name = 'PrintError';
    this.code = code;
    if (cause !== undefined) console.warn('[impression]', code, cause);
  }
}

export interface PrintDriver {
  id: DriverId;
  isAvailable(): Promise<boolean>;
  /** À appeler dans un clic : le navigateur ouvre sa fenêtre de choix. */
  discover?(): Promise<PrinterInfo[]>;
  /** Le pont liste lui-même les imprimantes, au fur et à mesure. */
  search?(onUpdate: (state: SearchUpdate) => void, stopped: () => boolean): Promise<void>;
  connect?(printer?: PrinterInfo): Promise<void>;
  print(job: PrintJob): Promise<PrintResult>;
}

export function toPrintError(error: unknown, fallback: PrintErrorCode): PrintError {
  return error instanceof PrintError ? error : new PrintError(fallback, error);
}

/** Une imprimante muette ne doit pas bloquer la caisse. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new PrintError('DISCONNECTED', 'délai dépassé')), ms);
    work.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

/** Fenêtre de choix du navigateur fermée, ou refusée par l'appareil. */
export function chooserError(error: unknown): PrintError {
  return new PrintError((error as Error)?.name === 'NotFoundError' ? 'CANCELLED' : 'UNAVAILABLE', error);
}
