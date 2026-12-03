/**
 * Contatos da equipe PetCare Hub usados pelo painel (suporte e mudança de plano).
 * Nada aqui é segredo: vai para o navegador.
 */

/** Suporte aos pet shops clientes (caixa compartilhada no Microsoft 365, seção 7.3). */
export const EMAIL_SUPORTE = 'suporte@petcarehub.com.br';

/** Comercial: mudança de plano. */
export const EMAIL_COMERCIAL = 'contato@petcarehub.com.br';

/**
 * WhatsApp comercial da Harpia, só dígitos com DDI e DDD.
 * Manter igual a apps/site/src/config.ts (WHATSAPP_COMERCIAL).
 * Vazio = o painel oferece só o e-mail.
 */
export const WHATSAPP_COMERCIAL = '551194943102';

/**
 * WhatsApp de suporte. Vazio de propósito: o suporte do Hub é assíncrono, por e-mail
 * (documento-mestre, seção 1). Preencher quando houver um número de suporte definido.
 */
export const WHATSAPP_SUPORTE = '';

const valido = (n: string) => /^55\d{10,11}$/.test(n);

export function linkWhatsAppEquipe(numero: string, texto: string): string | null {
  return valido(numero) ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` : null;
}

export function linkEmailEquipe(para: string, assunto: string, corpo: string): string {
  return `mailto:${para}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
}
