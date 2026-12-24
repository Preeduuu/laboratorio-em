// Ícones de comando (botões e menu), na cor do texto em volta. O material do laboratório está em figuras.js.

const ICONES = {
  turmas: '<path class="cheio" d="M2 3h20v13H2zM5 18h2.500l-1.500 4H3.500zM16.500 18H19l1.500 4H18z"/>',
  estoque: '<path class="cheio" fill-rule="evenodd" d="M3 2h18v20H3zM5 4h14v4.500H5zM5 10h14v4.500H5zM5 16h14v4H5zM9.500 5.700h5v1.300h-5zM9.500 11.700h5V13h-5zM9.500 17.400h5v1.300h-5z"/>',
  reposicao: '<path class="cheio" d="M1 3h4.200l.900 3H22l-3 10H8.200L4.300 5H1z"/><circle class="cheio" cx="9.500" cy="20" r="2.200"/><circle class="cheio" cx="17" cy="20" r="2.200"/>',
  registrar: '<path d="M12 5v14M5 12h14"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v6H3zM3 13h5l1.5 3h5L16 13h5"/>',
  professores: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.500 3.600-7 8-7s7.400 2.500 8 7"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3M20 14v6h-6"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>',
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  certo: '<path d="M5 12.500l4.500 4.500L19 7"/>',
  abrir: '<path d="M9 5l7 7-7 7"/>',
  lupa: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.700a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.500M12 16.500v.1"/>',
  tema: '<path class="cheio" fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 4.500v15a7.500 7.500 0 0 1 0-15z"/>',
};

export const icone = (nome) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONES[nome] || ''}</svg>`;
