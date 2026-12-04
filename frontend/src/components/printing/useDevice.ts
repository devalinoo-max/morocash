import { useEffect, useState } from 'react';
import { detectDevice, type DeviceInfo } from '../../lib/print/detectDevice';
import { availableDrivers } from '../../lib/print/printManager';
import type { DriverId } from '../../lib/print/types';

export interface PrintDevice {
  device: DeviceInfo;
  drivers: DriverId[];
}

/** Les moyens d'impression possibles sur cet appareil ; null pendant l'examen. */
export function useDevice(): PrintDevice | null {
  const [found, setFound] = useState<PrintDevice | null>(null);
  useEffect(() => {
    let cancelled = false;
    void detectDevice().then(async (device) => {
      const drivers = await availableDrivers(device);
      if (!cancelled) setFound({ device, drivers });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return found;
}
