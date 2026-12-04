import type { DriverId, PrintErrorCode } from './types';

/** Tout ce que lit le commerçant quand une impression échoue. Jamais de jargon. */
export function printMessage(code: PrintErrorCode, driver?: DriverId, windows = false): string {
  switch (code) {
    case 'CANCELLED':
      return driver === 'webbluetooth'
        ? 'Tu n’as pas trouvé ton imprimante ? Elle utilise peut-être l’ancien Bluetooth. Essaie un autre moyen ci-dessous.'
        : 'Aucune imprimante choisie. Réessaie, ou prends un autre moyen ci-dessous.';
    case 'NOT_FOUND':
      return 'Imprimante introuvable. Vérifie qu’elle est allumée et bien branchée.';
    case 'NEEDS_RECONNECT':
      return 'Ton imprimante doit être reconnectée. Touche « Reconnecter », puis choisis-la.';
    case 'ACCESS_BLOCKED':
      return windows
        ? 'Windows utilise déjà cette imprimante. Choisis plutôt « Imprimante de l’ordinateur ».'
        : 'Cette imprimante est déjà utilisée par une autre application. Ferme-la, puis réessaie.';
    case 'NOT_A_PRINTER':
      return 'Cet appareil ne peut pas imprimer de reçus depuis MoroCash. Choisis-en un autre.';
    case 'DISCONNECTED':
      return 'L’imprimante ne répond pas. Vérifie qu’elle est allumée, qu’elle a du papier et qu’elle est près de toi.';
    case 'BLUETOOTH_OFF':
      return 'Le Bluetooth est éteint. Allume-le, puis réessaie.';
    case 'PERMISSION':
      return 'MoroCash n’a pas le droit d’utiliser le Bluetooth. Autorise « Appareils à proximité » dans les réglages du téléphone, puis réessaie.';
    case 'UNAVAILABLE':
      return 'Ce moyen d’impression ne marche pas sur cet appareil. Choisis-en un autre.';
  }
}

export function driverLabel(driver: DriverId, android = false): string {
  switch (driver) {
    case 'bridge':
      return 'Imprimante Bluetooth, USB ou Wi-Fi';
    case 'webusb':
      return 'Imprimante USB';
    case 'webserial':
      return android ? 'Bluetooth déjà jumelé' : 'Câble série ou Bluetooth jumelé';
    case 'webbluetooth':
      return 'Imprimante Bluetooth';
    case 'rawbt':
      return 'Application RawBT';
    case 'system':
      return android ? 'Imprimante du téléphone' : 'Imprimante de l’ordinateur';
    case 'share':
      return 'WhatsApp';
    case 'virtual':
      return 'Imprimante virtuelle (essai)';
  }
}
