// LEITOR DE ETIQUETA: abre a câmera dentro do app e lê o QR Code da gaveta.
// Usa o leitor do próprio navegador quando existe (Android); nos outros (iPhone), a biblioteca jsQR.
// A imagem não sai do celular: é lida quadro a quadro e descartada.

import { abrirDialogo } from './dialogos.js';
import { lerEtiqueta } from '../core/comigo.js';

const JSQR = {
  src: 'https://cdnjs.cloudflare.com/ajax/libs/jsqr/1.4.0/jsQR.min.js',
  integrity: 'sha512-km2iymd3n1jAWdN6++f1GnldlL9NWguUZjno1ipEzYzbY4pXjNh4LQ0/LuK8mCmi58kpGy6AmLS3xMhPdyGMFA==',
};
const INTERVALO_MS = 180;
const LADO_MAX = 640; // quadro reduzido: lê mais rápido e sobra nitidez para uma etiqueta

/** Devolve uma função (video) => texto do QR ou null. */
async function criarLeitor() {
  try {
    if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      return async (video) => (await detector.detect(video))[0]?.rawValue || null;
    }
  } catch { /* cai na biblioteca */ }
  if (!window.jsQR) {
    await new Promise((ok, falha) => {
      const s = Object.assign(document.createElement('script'), { ...JSQR, crossOrigin: 'anonymous', onload: ok, onerror: () => falha(new Error('sem leitor')) });
      document.head.append(s);
    });
  }
  const tela = document.createElement('canvas');
  const c = tela.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const k = Math.min(1, LADO_MAX / Math.max(video.videoWidth, video.videoHeight));
    tela.width = Math.round(video.videoWidth * k); tela.height = Math.round(video.videoHeight * k);
    c.drawImage(video, 0, 0, tela.width, tela.height);
    const img = c.getImageData(0, 0, tela.width, tela.height);
    return window.jsQR(img.data, img.width, img.height)?.data || null;
  };
}

const MOTIVO = {
  NotAllowedError: 'A câmera está bloqueada. Libere nas permissões do navegador ou procure o material pelo nome.',
  NotFoundError: 'Este aparelho não tem câmera. Procure o material pelo nome.',
  NotReadableError: 'Outro aplicativo está usando a câmera. Feche-o e tente de novo.',
};

/**
 * Abre a câmera. `aoLer(id)` recebe o id do material da etiqueta e devolve uma mensagem de erro
 * (a leitura continua) ou nada (deu certo, fecha).
 */
export async function abrirLeitor(aoLer) {
  const { dlg, erro } = abrirDialogo({
    titulo: 'Aponte para a etiqueta',
    corpo: '<div class="visor"><video playsinline muted aria-label="Imagem da câmera"></video><i></i></div><p class="muted small" data-dica>Abrindo a câmera…</p>',
  });
  const video = dlg.querySelector('video'), dica = dlg.querySelector('[data-dica]');
  let fluxo = null, relogio = null, aberto = true;
  dlg.addEventListener('close', () => { aberto = false; clearTimeout(relogio); fluxo?.getTracks().forEach((t) => t.stop()); });
  const falhar = (texto) => { dica.textContent = ''; dlg.querySelector('.visor').hidden = true; erro(texto); };

  if (!navigator.mediaDevices?.getUserMedia) { falhar('Este navegador não abre a câmera aqui. Procure o material pelo nome.'); return; }
  let ler;
  try {
    [fluxo, ler] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then((f) => { fluxo = f; return f; }),
      criarLeitor(),
    ]);
    if (!aberto) { fluxo.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = fluxo;
    await video.play();
  } catch (e) {
    fluxo?.getTracks().forEach((t) => t.stop());
    if (aberto) falhar(MOTIVO[e.name] || 'Não deu para abrir o leitor agora. Procure o material pelo nome.');
    return;
  }
  dica.textContent = 'Chegue perto até o quadrado da etiqueta aparecer inteiro.';

  const tentar = async () => {
    if (!aberto) return;
    const texto = video.videoWidth ? await ler(video).catch(() => null) : null;
    if (!aberto) return;
    if (texto) {
      const id = lerEtiqueta(texto);
      const problema = id === null ? 'Este QR Code não é do laboratório.' : id === '' ? 'Esta é a etiqueta da porta. Aponte para a da gaveta.' : aoLer(id);
      if (!problema) { navigator.vibrate?.(60); dlg.close(); return; }
      erro(problema);
    }
    relogio = setTimeout(tentar, INTERVALO_MS);
  };
  tentar();
}
