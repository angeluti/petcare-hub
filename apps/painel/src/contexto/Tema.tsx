// Tema do painel: claro, escuro ou o do sistema.
//
// Como funciona:
// - O tokens.css (packages/brand) já troca as cores por <html data-theme="light|dark">;
//   sem o atributo, segue o sistema (prefers-color-scheme).
// - A escolha fica no aparelho (localStorage) e vale antes do primeiro desenho da tela:
//   o index.html aplica o atributo num script inline, sem piscar o tema errado.
// - Com login, a escolha também vai para a conta (user_metadata.tema, Supabase Auth).
//   Assim ela acompanha a pessoa em outro aparelho, sem tabela nova no banco.
//   Ao entrar, a escolha da conta vale sobre a do aparelho.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { useSessao } from './Sessao';

export type Tema = 'claro' | 'escuro' | 'sistema';

const CHAVE = 'petcarehub.tema'; // mesma chave do script do index.html
const TEMAS: Tema[] = ['claro', 'escuro', 'sistema'];
const midiaEscura = () => window.matchMedia('(prefers-color-scheme: dark)');

function valido(t: unknown): t is Tema {
  return typeof t === 'string' && (TEMAS as string[]).includes(t);
}

function lerLocal(): Tema {
  try {
    const t = localStorage.getItem(CHAVE);
    return valido(t) ? t : 'sistema';
  } catch {
    return 'sistema';
  }
}

function gravarLocal(t: Tema) {
  try { localStorage.setItem(CHAVE, t); } catch { /* navegação privada: vale só nesta aba */ }
}

/** Aplica o atributo e a cor da barra do navegador (celular). */
function aplicar(t: Tema) {
  const html = document.documentElement;
  if (t === 'sistema') delete html.dataset.theme;
  else html.dataset.theme = t === 'escuro' ? 'dark' : 'light';
  // A barra do navegador acompanha a superfície do topo do painel (token da marca).
  const cor = getComputedStyle(html).getPropertyValue('--pc-superficie').trim();
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && cor) meta.content = cor;
}

interface TemaCtx {
  /** escolha da pessoa */
  tema: Tema;
  /** o que está na tela agora */
  efetivo: 'claro' | 'escuro';
  mudar: (t: Tema) => void;
}

const Ctx = createContext<TemaCtx | null>(null);

export function TemaProvider({ children }: { children: ReactNode }) {
  const { sessao } = useSessao();
  const [tema, setTema] = useState<Tema>(lerLocal);
  const [sistemaEscuro, setSistemaEscuro] = useState(() => midiaEscura().matches);

  useEffect(() => { aplicar(tema); }, [tema, sistemaEscuro]);

  // Sistema mudou (ex.: celular no modo noturno automático): acompanha na hora.
  useEffect(() => {
    const m = midiaEscura();
    const ouvir = () => setSistemaEscuro(m.matches);
    m.addEventListener('change', ouvir);
    return () => m.removeEventListener('change', ouvir);
  }, []);

  // Outra aba do mesmo navegador mudou o tema.
  useEffect(() => {
    const ouvir = (e: StorageEvent) => { if (e.key === CHAVE) setTema(lerLocal()); };
    window.addEventListener('storage', ouvir);
    return () => window.removeEventListener('storage', ouvir);
  }, []);

  // Ao entrar (uma vez por usuário), a escolha guardada na conta vale sobre a do aparelho.
  const usuarioAplicado = useRef<string | null>(null);
  useEffect(() => {
    const u = sessao?.user;
    if (!u || usuarioAplicado.current === u.id) return;
    usuarioAplicado.current = u.id;
    const daConta = u.user_metadata?.tema;
    if (valido(daConta)) { gravarLocal(daConta); setTema(daConta); }
  }, [sessao]);

  const mudar = useCallback((t: Tema) => {
    gravarLocal(t);
    setTema(t);
    // Persistência na conta: melhor esforço. Se falhar, a escolha continua neste aparelho.
    if (sessao?.user && sessao.user.user_metadata?.tema !== t) {
      supabase.auth.updateUser({ data: { tema: t } }).catch(() => {});
    }
  }, [sessao]);

  const efetivo = tema === 'sistema' ? (sistemaEscuro ? 'escuro' : 'claro') : tema;

  return <Ctx.Provider value={{ tema, efetivo, mudar }}>{children}</Ctx.Provider>;
}

export function useTema() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTema fora do TemaProvider');
  return c;
}
