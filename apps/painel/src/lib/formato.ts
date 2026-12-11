const moedaFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function moeda(v: number | null | undefined): string {
  return moedaFmt.format(Number(v ?? 0));
}

/** +5519991234567 → (19) 99123-4567 */
export function telefone(e164: string | null | undefined): string {
  if (!e164) return '';
  const d = e164.replace(/\D/g, '');
  const local = d.startsWith('55') ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return e164;
}

/** Mesma regra de private.normalizar_telefone: DDD + número vira +55… */
export function normalizarTelefone(txt: string): string | null {
  let d = txt.replace(/\D/g, '');
  if (!d) return null;
  // Com "+" na frente, o número já vem com o país: não acrescenta o 55.
  if (!txt.trim().startsWith('+') && (d.length === 10 || d.length === 11)) d = '55' + d;
  return '+' + d;
}

// Celular que recebe WhatsApp (mesma regra do arquivo 18):
// Brasil +55 DDD 9XXXXXXXX; outros países 10 a 15 dígitos.
export function celularValido(e164: string | null): boolean {
  if (!e164) return false;
  if (e164.startsWith('+55')) return /^\+55[1-9]{2}9\d{8}$/.test(e164);
  return /^\+[1-9]\d{9,14}$/.test(e164);
}

export function linkWhatsApp(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, '')}`;
}

export const PORTES = ['P', 'M', 'G', 'GG'] as const;
export type Porte = (typeof PORTES)[number];

export const ESPECIES: Record<string, string> = { cao: 'Cão', gato: 'Gato', outro: 'Outro' };

export function normalizar(txt: string): string {
  return txt.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// ------------------------------------------------------------------ Máscaras (catálogo de padrões)
// Telefone: só Brasil na tela (DDD + número, sem +55); o banco guarda E.164 (+55…).

/** Dígitos locais (DDD + número, até 11) a partir do que foi digitado ou colado. */
export function digitosTelefone(txt: string): string {
  let d = txt.replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2); // colou com o país
  return d.slice(0, 11);
}

/** 19 → (19 · 1938881234 → (19) 3888-1234 · 19991234567 → (19) 99123-4567 */
export function mascaraTelefone(d: string): string {
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** E.164 brasileiro → dígitos locais; null se o número não é do Brasil. */
export function telefoneLocal(e164: string | null | undefined): string | null {
  if (!e164) return '';
  if (!e164.startsWith('+55')) return null;
  return e164.slice(3).replace(/\D/g, '').slice(0, 11);
}

export type ProblemaTelefone = 'incompleto' | 'ddd' | 'celular' | null;

/** DDD válido (dois dígitos de 1 a 9); celular = 11 dígitos com 9 depois do DDD; fixo = 10 dígitos começando de 2 a 5. */
export function problemaTelefone(d: string, celular: boolean): ProblemaTelefone {
  if (d.length < 10) return 'incompleto';
  if (!/^[1-9]{2}/.test(d)) return 'ddd';
  const ehCelular = d.length === 11 && d[2] === '9';
  const ehFixo = d.length === 10 && /[2-5]/.test(d[2]);
  if (celular) return ehCelular ? null : 'celular';
  return ehCelular || ehFixo ? null : 'incompleto';
}

// Valor em reais: digitação pelos centavos (como maquininha). Interno: número em reais.
export const MOEDA_MAX_CENTAVOS = 999_999_999; // R$ 9.999.999,99
const numeroFmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1234.5 → "1.234,50" (sem o R$, que fica fixo no campo). */
export function mascaraMoeda(v: number | null): string {
  return v === null ? '' : numeroFmt.format(v);
}

/** Digitação: os dígitos entram pelos centavos. "12345" → 123.45 · "0" → 0 · "" → null */
export function moedaDeDigitos(txt: string): number | null {
  const d = txt.replace(/\D/g, '');
  if (!d) return null;
  return Math.min(Number(d), MOEDA_MAX_CENTAVOS) / 100;
}

/** Colar: aceita 1.234,56 · 1234,56 · 1234.56 · 1234 (reais inteiros). */
export function moedaDeTextoColado(txt: string): number | null {
  const t = txt.replace(/[^\d.,]/g, '');
  if (!t) return null;
  const m = t.match(/^(.*?)[.,](\d{1,2})$/); // separador decimal = último . ou , seguido de 1 ou 2 dígitos
  const inteiro = (m ? m[1] : t).replace(/[.,]/g, '');
  const centavos = m ? m[2].padEnd(2, '0') : '00';
  const total = Number(`${inteiro || '0'}${centavos}`);
  return Number.isFinite(total) ? Math.min(total, MOEDA_MAX_CENTAVOS) / 100 : null;
}

/** Telas que guardam o valor como texto ("1234,5"): texto → número (null se vazio ou inválido). */
export function numeroDeTexto(txt: string | null | undefined): number | null {
  const t = (txt ?? '').trim();
  if (!t) return null;
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Número → texto no formato que essas telas já leem ("1234,5"); null → "". */
export function textoDeNumero(v: number | null | undefined): string {
  return v === null || v === undefined ? '' : String(v).replace('.', ',');
}
