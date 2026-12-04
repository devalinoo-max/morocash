import { bridge } from './drivers/bridge';

/**
 * Une WebView Android n'a ni impression, ni téléchargement de fichiers
 * fabriqués par la page, ni second onglet. Dans le pont, ces trois gestes
 * passent par l'application ; ailleurs, rien ne change.
 */
export function adaptToBridge(): void {
  const api = bridge();
  if (!api) return;

  window.print = () => void api.printPage();

  const save = async (link: HTMLAnchorElement) => {
    const blob = await (await fetch(link.href)).blob();
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result).split(',')[1] ?? '';
      api.saveFile(link.download || 'fichier', blob.type || 'application/octet-stream', base64);
    };
    reader.readAsDataURL(blob);
  };
  const isFile = (a: HTMLAnchorElement | null | undefined): a is HTMLAnchorElement =>
    Boolean(a?.hasAttribute('download') && /^(blob|data):/.test(a.href));

  // Lien cliqué par la personne.
  document.addEventListener(
    'click',
    (e) => {
      const link = (e.target as Element | null)?.closest?.('a');
      if (!isFile(link)) return;
      e.preventDefault();
      void save(link);
    },
    true
  );
  // Lien cliqué par le code, attaché à la page ou non.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (isFile(this)) void save(this);
    else click.call(this);
  };

  // Pas de second onglet : les écrans proposent alors « Télécharger ».
  const open = window.open.bind(window);
  window.open = (url, ...rest) => (!url || /^(about|blob|data):/.test(String(url)) ? null : open(url, ...rest));
}
