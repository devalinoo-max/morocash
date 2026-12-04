import { Bluetooth, Cable, MessageCircle, Monitor, Printer, Smartphone, Usb, type LucideIcon } from 'lucide-react';
import type { DriverId } from '../../lib/print/types';

export const DRIVER_ICONS: Record<DriverId, LucideIcon> = {
  bridge: Printer,
  webusb: Usb,
  webserial: Cable,
  webbluetooth: Bluetooth,
  rawbt: Smartphone,
  system: Monitor,
  share: MessageCircle,
  virtual: Printer,
};
