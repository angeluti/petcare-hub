import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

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
export function Campo(props: { rotulo: string; dica?: string; children: ReactNode; largo?: boolean }) {
  return (
    <label className={props.largo ? 'campo largo' : 'campo'}>
      <span className="campo-rotulo">{props.rotulo}</span>
      {props.children}
      {props.dica && <span className="campo-dica">{props.dica}</span>}
    </label>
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
