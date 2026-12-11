import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  digitosTelefone, mascaraMoeda, mascaraTelefone, moedaDeDigitos, moedaDeTextoColado, problemaTelefone, telefoneLocal,
  type ProblemaTelefone,
} from '../lib/formato';

// ---------------------------------------------------------------- Modal
export function Modal(props: {
  titulo: string;
  aberto: boolean;
  aoFechar: () => void;
  children: ReactNode;
  rodape?: ReactNode;
  largo?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.aberto && !d.open) d.showModal();
    if (!props.aberto && d.open) d.close();
  }, [props.aberto]);
  return (
    <dialog
      ref={ref}
      className={props.largo ? 'modal largo' : 'modal'}
      onCancel={(e) => { e.preventDefault(); props.aoFechar(); }}
      onClick={(e) => { if (e.target === ref.current) props.aoFechar(); }}
    >
      {props.aberto && (
        <div className="modal-caixa">
          <header className="modal-topo">
            <h2>{props.titulo}</h2>
            <button className="btn-icone" aria-label="Fechar" onClick={props.aoFechar}>×</button>
          </header>
          <div className="modal-corpo">{props.children}</div>
          {props.rodape && <footer className="modal-rodape">{props.rodape}</footer>}
        </div>
      )}
    </dialog>
  );
}

// ---------------------------------------------------------------- Avisos (toast)
type TipoAviso = 'ok' | 'erro' | 'info';
interface Aviso { id: number; texto: string; tipo: TipoAviso }
const AvisoCtx = createContext<(texto: string, tipo?: TipoAviso) => void>(() => {});

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const avisar = useCallback((texto: string, tipo: TipoAviso = 'ok') => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === 'erro' ? 7000 : 3500);
  }, []);
  return (
    <AvisoCtx.Provider value={avisar}>
      <ConfirmacaoProvider>{children}</ConfirmacaoProvider>
      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso aviso-${a.tipo}`}>{a.texto}</div>
        ))}
      </div>
    </AvisoCtx.Provider>
  );
}

export function useAvisos() {
  return useContext(AvisoCtx);
}

// ---------------------------------------------------------------- Pequenos
export type TamanhoCampo = 'xs' | 'p' | 'm' | 'g';

/**
 * Campo com rótulo, controle e dica.
 * - tamanho: xs (~96 px: quantidade, porte, sigla) · p (~160 px: data, hora, valor, telefone)
 *   · m (padrão, cresce) · g (nome, e-mail, endereço; cresce mais). xs e p não esticam.
 * - largo: ocupa a linha toda.
 * - semRotulo: reserva a linha do rótulo, invisível, para checkbox ou botão alinhar com
 *   os campos ao lado pelo topo da caixa.
 */
export function Campo(props: {
  rotulo?: string; dica?: ReactNode; erro?: string | null; children: ReactNode;
  largo?: boolean; tamanho?: TamanhoCampo; semRotulo?: boolean;
}) {
  const classes = ['campo', props.largo && 'largo', props.tamanho && `campo-${props.tamanho}`, props.semRotulo && 'sem-rotulo']
    .filter(Boolean).join(' ');
  const Elemento = props.semRotulo ? 'div' : 'label';
  return (
    <Elemento className={classes} data-tamanho={props.tamanho}>
      <span className="campo-rotulo" aria-hidden={props.semRotulo || undefined}>{props.semRotulo ? '\u00a0' : props.rotulo}</span>
      {props.semRotulo ? <div className="campo-controle">{props.children}</div> : props.children}
      {props.erro ? <span className="campo-erro" role="alert">{props.erro}</span>
        : props.dica ? <span className="campo-dica">{props.dica}</span> : null}
    </Elemento>
  );
}

const PROBLEMA_TELEFONE: Record<Exclude<ProblemaTelefone, null>, string> = {
  incompleto: 'Telefone incompleto: DDD + número.',
  ddd: 'DDD inválido.',
  celular: 'Informe um celular: DDD + 9 + 8 dígitos.',
};

/**
 * Telefone do Brasil: a tela mostra (DDD) número e grava E.164 (+55…).
 * aoMudar(e164, valido): e164 = +55 + o que foi digitado (mesmo incompleto) ou null se vazio;
 * valido = número completo, com DDD válido (e celular, se exigido). Quem salva decide o que
 * fazer com um número inválido; o campo já mostra o erro ao sair dele.
 * Número de outro país (entrado pelo bot) aparece só para leitura.
 */
export function CampoTelefone(props: {
  rotulo: string; valor: string | null; aoMudar: (e164: string | null, valido: boolean) => void;
  /** exige celular (WhatsApp, avisos) */
  celular?: boolean; obrigatorio?: boolean; dica?: ReactNode; desabilitado?: boolean; tamanho?: TamanhoCampo; largo?: boolean;
}) {
  const local = telefoneLocal(props.valor);
  const [digitos, setDigitos] = useState(local ?? '');
  const [tocado, setTocado] = useState(false);
  const ultimoEnviado = useRef<string | null>(props.valor);
  // Valor trocado por fora (outro registro aberto no mesmo formulário).
  useEffect(() => {
    if ((props.valor || null) !== (ultimoEnviado.current || null)) { setDigitos(telefoneLocal(props.valor) ?? ''); ultimoEnviado.current = props.valor; }
  }, [props.valor]);

  if (local === null) {
    return <Campo rotulo={props.rotulo} tamanho={props.tamanho ?? 'p'} largo={props.largo} dica="Número de fora do Brasil"><input value={props.valor ?? ''} readOnly /></Campo>;
  }
  const problema = digitos ? problemaTelefone(digitos, !!props.celular) : props.obrigatorio ? 'incompleto' : null;

  function mudar(txt: string) {
    let d = digitosTelefone(txt);
    // Apagou só um caractere da máscara ("(", ")", "-", espaço): apaga o dígito anterior.
    if (d === digitos && txt.length < mascaraTelefone(digitos).length) d = d.slice(0, -1);
    setDigitos(d);
    const e164 = d ? `+55${d}` : null;
    ultimoEnviado.current = e164;
    props.aoMudar(e164, !!d && !problemaTelefone(d, !!props.celular));
  }

  return (
    <Campo rotulo={props.rotulo} tamanho={props.tamanho ?? 'p'} largo={props.largo} dica={props.dica}
           erro={tocado && problema ? PROBLEMA_TELEFONE[problema] : null}>
      <input inputMode="tel" autoComplete="tel-national" value={mascaraTelefone(digitos)} disabled={props.desabilitado}
             placeholder={props.celular ? '(19) 99123-4567' : '(19) 3888-1234'} aria-invalid={tocado && !!problema}
             onChange={(e) => mudar(e.target.value)} onBlur={() => setTocado(true)} />
    </Campo>
  );
}

/**
 * Valor em reais: "R$ 1.234,56" no próprio campo, à direita, com milhar e centavos. Os dígitos
 * entram pelos centavos (1, 2, 5, 0 → 0,01 → 0,12 → 1,25 → 12,50); apagar tira o último dígito.
 * aoMudar recebe o número em reais (2 casas) ou null quando vazio. Nunca negativo.
 * EntradaMoeda é só o input (célula de tabela, linha de parcelas); CampoMoeda vem com rótulo.
 */
export function EntradaMoeda(props: {
  valor: number | null; aoMudar: (v: number | null) => void;
  desabilitado?: boolean; autoFocus?: boolean; className?: string; rotuloAcessivel?: string; aoSair?: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const fimDoCampo = () => requestAnimationFrame(() => { const el = ref.current; if (el) el.setSelectionRange(el.value.length, el.value.length); });
  return (
    <input ref={ref} className={`campo-moeda ${props.className ?? ''}`.trim()} inputMode="numeric"
           value={props.valor === null ? '' : `R$ ${mascaraMoeda(props.valor)}`} placeholder="R$ 0,00"
           disabled={props.desabilitado} autoFocus={props.autoFocus} aria-label={props.rotuloAcessivel}
           onChange={(e) => {
             const txt = e.target.value;
             let v = moedaDeDigitos(txt);
             // Apagando em "R$ 0,00": esvazia o campo (senão os zeros nunca saem).
             if (v === 0 && props.valor === 0 && txt.length < `R$ ${mascaraMoeda(0)}`.length) v = null;
             props.aoMudar(v); fimDoCampo();
           }}
           onPaste={(e) => { e.preventDefault(); props.aoMudar(moedaDeTextoColado(e.clipboardData.getData('text'))); fimDoCampo(); }}
           onFocus={fimDoCampo} onBlur={props.aoSair} />
  );
}

export function CampoMoeda(props: {
  rotulo: string; valor: number | null; aoMudar: (v: number | null) => void;
  dica?: ReactNode; erro?: string | null; desabilitado?: boolean; tamanho?: TamanhoCampo; largo?: boolean; autoFocus?: boolean;
}) {
  return (
    <Campo rotulo={props.rotulo} tamanho={props.tamanho ?? 'p'} largo={props.largo} dica={props.dica} erro={props.erro}>
      <EntradaMoeda valor={props.valor} aoMudar={props.aoMudar} desabilitado={props.desabilitado} autoFocus={props.autoFocus} />
    </Campo>
  );
}

/** Cabeçalho de página: título (Young Serif), subtítulo e a ação principal à direita. */
export function CabecalhoPagina(props: { titulo: string; subtitulo?: ReactNode; acao?: ReactNode }) {
  return (
    <header className="pagina-topo">
      <div>
        <h1>{props.titulo}</h1>
        {props.subtitulo && <p className="mudo">{props.subtitulo}</p>}
      </div>
      {props.acao && <div className="pagina-acao">{props.acao}</div>}
    </header>
  );
}

export type TomSelo = 'neutro' | 'info' | 'alerta' | 'ok' | 'perigo';

/** Selo de status num formato só. cor: cor própria (ex.: status da agenda, var(--st-confirmado)). */
export function Selo(props: { tom?: TomSelo; cor?: string; children: ReactNode; titulo?: string }) {
  const estilo = props.cor ? ({ '--selo-cor': props.cor } as CSSProperties) : undefined;
  return <span className={`selo selo-${props.cor ? 'cor' : props.tom ?? 'neutro'}`} style={estilo} title={props.titulo}>{props.children}</span>;
}

/** Números de resumo: "linha" (contadores no topo) ou "cartoes" (números grandes). */
export function Resumo(props: { densidade?: 'linha' | 'cartoes'; children: ReactNode }) {
  return <div className={`resumo-${props.densidade ?? 'cartoes'}`}>{props.children}</div>;
}

export function ResumoItem(props: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; tom?: TomSelo }) {
  return (
    <div className={`resumo-item${props.tom ? ` tom-${props.tom}` : ''}`}>
      <span className="resumo-rotulo">{props.rotulo}</span>
      <b className="resumo-valor">{props.valor}</b>
      {props.detalhe && <span className="resumo-detalhe">{props.detalhe}</span>}
    </div>
  );
}

/**
 * Ações do formulário: a principal à direita e por último; "Cancelar" ao lado dela.
 * destrutiva (Excluir, Cancelar agendamento…) fica separada, à esquerda.
 */
export function AcoesFormulario(props: { destrutiva?: ReactNode; children: ReactNode }) {
  return (
    <div className="acoes-form">
      {props.destrutiva && <div className="acoes-form-destrutiva">{props.destrutiva}</div>}
      <div className="acoes-form-principais">{props.children}</div>
    </div>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="vazio">{children}</div>;
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return <div className="carregando">{texto}</div>;
}

// ---------------------------------------------------------------- Confirmação
// Substitui o window.confirm: mesmo visual dos outros modais e funciona no tema escuro.
//   const confirmar = useConfirmar();
//   if (!(await confirmar({ titulo: 'Remover?', texto: '…', confirmar: 'Remover', perigo: true }))) return;
interface PedidoConfirmacao { titulo: string; texto: ReactNode; confirmar?: string; cancelar?: string; perigo?: boolean }
const ConfirmarCtx = createContext<(p: PedidoConfirmacao) => Promise<boolean>>(async () => false);

function ConfirmacaoProvider({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<(PedidoConfirmacao & { responder: (ok: boolean) => void }) | null>(null);
  const confirmar = useCallback((p: PedidoConfirmacao) => new Promise<boolean>((responder) => setPedido({ ...p, responder })), []);
  const fechar = (ok: boolean) => { pedido?.responder(ok); setPedido(null); };
  return (
    <ConfirmarCtx.Provider value={confirmar}>
      {children}
      <Modal titulo={pedido?.titulo ?? ''} aberto={!!pedido} aoFechar={() => fechar(false)}
        rodape={<>
          <button className="btn" onClick={() => fechar(false)}>{pedido?.cancelar ?? 'Voltar'}</button>
          <button className={pedido?.perigo ? 'btn perigo' : 'btn primario'} onClick={() => fechar(true)} autoFocus>
            {pedido?.confirmar ?? 'Confirmar'}
          </button>
        </>}>
        <div className="confirmacao-texto">{pedido?.texto}</div>
      </Modal>
    </ConfirmarCtx.Provider>
  );
}

export function useConfirmar() {
  return useContext(ConfirmarCtx);
}

// ---------------------------------------------------------------- Abas
// A aba fica na URL (?aba=…): recarregar mantém a aba e dá para mandar o link dela.
// Aba pedida que não existe para o papel ou o plano cai na primeira.
export function useAba<T extends string>(validas: readonly T[]): [T, (aba: T) => void] {
  const [params, setParams] = useSearchParams();
  const pedida = params.get('aba') as T | null;
  const atual = pedida && validas.includes(pedida) ? pedida : validas[0];
  const mudar = useCallback((aba: T) => {
    setParams((p) => { const n = new URLSearchParams(p); n.set('aba', aba); return n; }, { replace: true });
  }, [setParams]);
  return [atual, mudar];
}

export function Abas<T extends string>(props: { abas: readonly (readonly [T, string])[]; atual: T; aoMudar: (aba: T) => void }) {
  return (
    <nav className="abas" role="tablist">
      {props.abas.map(([id, rotulo]) => (
        <button key={id} role="tab" aria-selected={props.atual === id} className={props.atual === id ? 'ativo' : ''}
                onClick={() => props.aoMudar(id)}>{rotulo}</button>
      ))}
    </nav>
  );
}
