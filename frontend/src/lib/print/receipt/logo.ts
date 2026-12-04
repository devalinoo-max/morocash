/** Logo sur fond blanc, aux dimensions multiples de 8 qu'exige l'ESC/POS. */
export async function logoCanvas(src: string | null, maxWidth: number): Promise<HTMLCanvasElement | null> {
  if (!src || typeof document === 'undefined') return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('logo trop long à charger')), 2000);
      img.onload = () => {
        clearTimeout(timer);
        resolve();
      };
      img.onerror = () => {
        clearTimeout(timer);
        reject(new Error('logo illisible'));
      };
      img.src = src;
    });
    const ratio = Math.min(maxWidth / img.width, 160 / img.height, 1);
    const eight = (n: number) => Math.max(8, Math.round(n / 8) * 8);
    const canvas = document.createElement('canvas');
    canvas.width = eight(img.width * ratio);
    canvas.height = eight(img.height * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Fond blanc d'abord : un logo transparent sortirait sinon tout noir.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Lecture de contrôle : une image d'un autre site sans autorisation échoue ici.
    ctx.getImageData(0, 0, 1, 1);
    return canvas;
  } catch {
    // Un logo illisible n'empêche jamais d'imprimer.
    return null;
  }
}
