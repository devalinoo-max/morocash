import { pageCss, ticketCss, ticketsBodyHtml } from '../receipt/html';
import { PrintError, type PrintDriver } from '../types';

const ROOT = 'mc-print-root';

let cleanup: (() => void) | null = null;

/**
 * La fenêtre d'impression de l'appareil. Le ticket est posé dans la page, pas
 * dans une iframe : sur téléphone, imprimer une iframe imprime toute la page.
 */
export const systemDriver: PrintDriver = {
  id: 'system',
  isAvailable: async () => typeof window.print === 'function',
  async print(job) {
    cleanup?.();
    const root = document.createElement('div');
    root.id = ROOT;
    const html = await ticketsBodyHtml(job);
    root.innerHTML = html;
    const style = document.createElement('style');
    style.textContent = `
#${ROOT}{display:none}
@media print{
${pageCss(job.prefs.paper)}
html,body{height:auto!important;min-height:0!important;overflow:visible!important;margin:0!important;padding:0!important;background:#fff!important}
body>*:not(#${ROOT}){display:none!important}
#${ROOT}{display:block!important}
#${ROOT},#${ROOT} *{visibility:visible!important}
${ticketCss(job.prefs.paper, `#${ROOT}`)}
}`;
    document.head.append(style);
    document.body.append(root);
    const title = document.title;
    document.title = job.tickets.length === 1 ? `Reçu ${job.tickets[0].title}` : 'Reçus';

    const timer = setTimeout(() => cleanup?.(), 60_000);
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', onAfterPrint);
      root.remove();
      style.remove();
      document.title = title;
      cleanup = null;
    };
    // Sur téléphone, « afterprint » arrive avant que la page soit prise en photo.
    const mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
    const onAfterPrint = () => {
      if (!mobile) done();
    };
    cleanup = done;
    window.addEventListener('afterprint', onAfterPrint);

    await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => undefined)));
    try {
      window.print();
    } catch (e) {
      done();
      throw new PrintError('UNAVAILABLE', e);
    }
    return { status: 'sent' };
  },
};
