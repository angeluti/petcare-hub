// Ícones de traço do painel (SVG, currentColor). Caracteres Unicode (☀ ▦ ⚙) mudam de
// desenho conforme a fonte do aparelho; estes são iguais em todo lugar.
import type { ReactNode } from 'react';

function svg(corpo: ReactNode, tamanho = 18) {
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.8"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">{corpo}</svg>
  );
}

export const ICONES = {
  agenda: svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 17.5h2" /></>),
  tutores: svg(<>
    <circle cx="5.5" cy="10.5" r="1.9" /><circle cx="9.2" cy="6" r="1.9" /><circle cx="14.8" cy="6" r="1.9" /><circle cx="18.5" cy="10.5" r="1.9" />
    <path d="M12 11.5c-2.9 0-5.6 4.1-5.6 6.8 0 1.5 1.1 2.4 2.6 2.4 1.2 0 1.9-.6 3-.6s1.8.6 3 .6c1.5 0 2.6-.9 2.6-2.4 0-2.7-2.7-6.8-5.6-6.8z" />
  </>),
  caixa: svg(<><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></>),
  estoque: svg(<><path d="M21 8 12 3 3 8l9 5 9-5z" /><path d="M3 8v8l9 5 9-5V8M12 13v8" /></>),
  compras: svg(<><circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" /><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21.5 7H6" /></>),
  contas: svg(<><path d="M6 2.5h12v19l-3-2-3 2-3-2-3 2z" /><path d="M9 7.5h6M9 11h6M9 14.5h3.5" /></>),
  relatorios: svg(<path d="M3 21h18M6.5 17v-5M11 17V7M15.5 17v-8M20 17V4" />),
  conversas: svg(<><path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.4-4.6A8.5 8.5 0 1 1 20.5 12z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" /></>),
  configuracao: svg(<><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></>),
  menu: svg(<path d="M4 6h16M4 12h16M4 18h16" />, 22),
  fechar: svg(<path d="M6 6l12 12M18 6 6 18" />, 22),
  seta: svg(<path d="m9 6 6 6-6 6" />, 14),
  temaClaro: svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>, 16),
  temaSistema: svg(<><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></>, 16),
  temaEscuro: svg(<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />, 16),
};

export type NomeIcone = keyof typeof ICONES;
