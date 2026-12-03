// Shell do painel: menu lateral (computador) ou barra no topo (celular).
// O menu vem das funcionalidades ligadas no plano (minhas_funcionalidades) e dos
// papéis efetivos do usuário (principal + adicionais, por meus_papeis).
import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { usePetshop } from '../contexto/PetshopAtual';
import { useSessao } from '../contexto/Sessao';
import { useTema, type Tema } from '../contexto/Tema';
import { supabase, dado } from '../lib/supabase';
import { PAPEL_ROTULO } from '../lib/tipos';
import {
  EMAIL_COMERCIAL, EMAIL_SUPORTE, WHATSAPP_COMERCIAL, WHATSAPP_SUPORTE, linkEmailEquipe, linkWhatsAppEquipe,
} from '../config';
import { Logo } from './Logo';
import { Modal } from './ui';

interface ItemMenu {
  to: string; rotulo: string; icone: string;
  /** funcionalidades: basta uma ligada */
  exige?: string[];
  soConfig?: boolean;
  /** papéis efetivos que veem o item (dono, gerente e super admin sempre veem) */
  papeis?: string[];
}

export const MENU: ItemMenu[] = [
  { to: '/agenda', rotulo: 'Agenda', icone: '▦', exige: ['spa.agenda'] },
  { to: '/clientes', rotulo: 'Tutores e pets', icone: '◉', exige: ['spa.agenda'] },
  { to: '/conversas', rotulo: 'Atendimento humano', icone: '✆', exige: ['spa.bot'] },
  { to: '/relatorios', rotulo: 'Relatórios', icone: '▤', exige: ['spa.relatorios'], soConfig: true },
  { to: '/caixa', rotulo: 'Caixa', icone: '▣', exige: ['administracao.caixa'], papeis: ['recepcao'] },
  { to: '/estoque', rotulo: 'Estoque', icone: '▥', exige: ['administracao.estoque'] },
  { to: '/compras', rotulo: 'Compras', icone: '▧', exige: ['administracao.compras'] },
  { to: '/contas', rotulo: 'Contas', icone: '▨', exige: ['administracao.contas_pagar', 'administracao.contas_receber'], soConfig: true },
  { to: '/configuracao', rotulo: 'Configuração', icone: '⚙', soConfig: true },
];

// Ligadas no plano, mas ainda não construídas no painel: aparecem como "em breve".
const EM_BREVE: { rotulo: string; exige: string }[] = [
  { rotulo: 'Hotel e creche', exige: 'daycare.hotel' },
  { rotulo: 'Prontuário', exige: 'vet.prontuario' },
];

export function itensVisiveis(tem: (c: string) => boolean, podeConfigurar: boolean, temPapel: (...p: string[]) => boolean) {
  return MENU.filter((i) => (!i.exige || i.exige.some(tem)) && (!i.soConfig || podeConfigurar)
    && (!i.papeis || podeConfigurar || temPapel(...i.papeis)));
}

export function Layout() {
  const { petshop, vinculos, trocar, tem, podeConfigurar, temPapel } = usePetshop();
  const itens = itensVisiveis(tem, podeConfigurar, temPapel);
  const breve = EM_BREVE.filter((i) => tem(i.exige));
  const [contaAberta, setContaAberta] = useState(false);

  return (
    <div className="app">
      <aside className="lateral">
        {/* Computador: logo horizontal. Celular (barra no topo): só o símbolo. */}
        <NavLink to="/" className="marca" aria-label="PetCare Hub, início">
          <Logo tipo="horizontal" altura={40} className="marca-horizontal" />
          <Logo tipo="simbolo" altura={32} className="marca-simbolo" />
        </NavLink>

        {vinculos.length > 1 ? (
          <select className="seletor-petshop" value={petshop.id} onChange={(e) => trocar(e.target.value)} aria-label="Pet shop">
            {vinculos.map((v) => (
              <option key={v.petshop.id} value={v.petshop.id}>{v.petshop.nome}</option>
            ))}
          </select>
        ) : (
          <div className="petshop-nome">
            {petshop.logo_url && <img src={petshop.logo_url} alt="" width={28} height={28} />}
            <span>{petshop.nome}</span>
          </div>
        )}

        {/* Celular: plano, suporte, tema e sair ficam no botão "Conta". */}
        <button className="btn conta-celular" onClick={() => setContaAberta(true)} aria-haspopup="dialog">Conta</button>

        <nav className="menu">
          {itens.map((i) => (
            <NavLink key={i.to} to={i.to} className={({ isActive }) => (isActive ? 'menu-item ativo' : 'menu-item')}>
              <span className="menu-icone" aria-hidden>{i.icone}</span>
              {i.rotulo}
            </NavLink>
          ))}
        </nav>

        {breve.length > 0 && (
          <div className="menu-breve">
            <span className="menu-breve-titulo">No seu plano · em breve</span>
            {breve.map((i) => <span key={i.exige} className="menu-breve-item">{i.rotulo}</span>)}
          </div>
        )}

        <div className="conta-lateral">
          <PainelConta />
        </div>
      </aside>

      <Modal titulo="Sua conta" aberto={contaAberta} aoFechar={() => setContaAberta(false)}>
        <div className="conta-modal"><PainelConta /></div>
      </Modal>

      <main className="conteudo">
        <Outlet />
      </main>
    </div>
  );
}

// ------------------------------------------------------------------ Conta: plano, suporte, tema, usuário
interface Plano { codigo: string; nome: string; ativo: boolean; ordem: number }

function usePlanos() {
  return useQuery({
    queryKey: ['planos'],
    staleTime: 60 * 60_000,
    queryFn: async () => dado<Plano[]>(await supabase.from('planos').select('codigo, nome, ativo, ordem').order('ordem')),
  });
}

function PainelConta() {
  const { petshop, papel, papeis, temPapel } = usePetshop();
  const { sessao, sair } = useSessao();
  const { pathname } = useLocation();
  const [modal, setModal] = useState<null | 'suporte' | 'plano'>(null);
  const planos = usePlanos().data ?? [];

  const atual = planos.find((p) => p.codigo === petshop.plano_codigo);
  // Só planos à venda e acima do atual. Sem preço na tela: os valores ainda são sugestão.
  const acima = atual ? planos.filter((p) => p.ativo && p.ordem > atual.ordem) : [];
  const ehHarpia = papel === 'super_admin';
  const podeUpgrade = !ehHarpia && temPapel('dono', 'gerente') && acima.length > 0;
  const email = sessao?.user.email ?? '';
  const rotuloPapeis = ehHarpia
    ? PAPEL_ROTULO.super_admin
    : [papel, ...papeis.filter((p) => p !== papel)].map((p) => PAPEL_ROTULO[p] ?? p).join(' · ');

  return (
    <div className="conta">
      <div className="conta-plano">
        <span className="conta-rotulo">Plano</span>
        <b>{atual?.nome ?? petshop.plano_codigo}</b>
        {podeUpgrade && <button className="btn-link" onClick={() => setModal('plano')}>Fazer upgrade</button>}
      </div>

      <button className="btn conta-ajuda" onClick={() => setModal('suporte')}>
        <span aria-hidden>?</span> Ajuda e suporte
      </button>

      <SeletorTema />

      <div className="usuario">
        <span className="usuario-email" title={email}>{email}</span>
        <span className="usuario-papel">{rotuloPapeis}</span>
        <button className="btn-link" onClick={sair}>Sair</button>
      </div>

      <Modal titulo="Ajuda e suporte" aberto={modal === 'suporte'} aoFechar={() => setModal(null)}>
        <Suporte petshop={petshop.nome} slug={petshop.slug} email={email} tela={pathname} />
      </Modal>
      <Modal titulo="Mudar de plano" aberto={modal === 'plano'} aoFechar={() => setModal(null)}>
        <Upgrade petshop={petshop.nome} slug={petshop.slug} atual={atual?.nome ?? ''} acima={acima.map((p) => p.nome)} />
      </Modal>
    </div>
  );
}

// Ícones em SVG (currentColor): os glifos ☀ ◐ ☾ variam conforme a fonte do aparelho.
const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const ICONE_TEMA: Record<Tema, ReactNode> = {
  claro: svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
  sistema: svg(<><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></>),
  escuro: svg(<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />),
};

function SeletorTema() {
  const { tema, mudar } = useTema();
  const opcoes: [Tema, ReactNode, string][] = [['claro', ICONE_TEMA.claro, 'Claro'], ['sistema', ICONE_TEMA.sistema, 'Sistema'], ['escuro', ICONE_TEMA.escuro, 'Escuro']];
  const escolhido = opcoes.find(([v]) => v === tema)![2];
  return (
    <div className="conta-tema">
      <span className="conta-rotulo" id="rotulo-tema">Tema · <b>{escolhido}</b></span>
      <div className="segmentado pequeno tema" role="radiogroup" aria-labelledby="rotulo-tema">
        {opcoes.map(([v, icone, rotulo]) => (
          <button key={v} role="radio" aria-checked={tema === v} aria-label={rotulo} className={tema === v ? 'ativo' : ''}
                  title={v === 'sistema' ? 'Seguir o tema do aparelho' : `Tema ${rotulo.toLowerCase()}`} onClick={() => mudar(v)}>
            <span aria-hidden>{icone}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Suporte(props: { petshop: string; slug: string | null; email: string; tela: string }) {
  const contexto = `\n\n---\nPet shop: ${props.petshop}${props.slug ? ` (${props.slug})` : ''}\nUsuário: ${props.email}\nTela: ${props.tela}`;
  const mail = linkEmailEquipe(EMAIL_SUPORTE, `Suporte · ${props.petshop}`, `Descreva o que aconteceu:${contexto}`);
  const wa = linkWhatsAppEquipe(WHATSAPP_SUPORTE, `Olá! Preciso de ajuda com o painel do ${props.petshop}.`);
  return (
    <div className="contato-equipe">
      <p>Conte o que aconteceu e, se puder, a tela e o horário. O e-mail já vai com o nome do pet shop e do seu usuário.</p>
      <div className="acoes-linha inicio">
        <a className="btn primario" href={mail}>Escrever para o suporte</a>
        {wa && <a className="btn" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
      </div>
      <p className="nota">Respondemos por e-mail em até 1 dia útil, em {EMAIL_SUPORTE}.</p>
    </div>
  );
}

function Upgrade(props: { petshop: string; slug: string | null; atual: string; acima: string[] }) {
  const texto = `Olá! Sou do ${props.petshop}${props.slug ? ` (${props.slug})` : ''} e quero conversar sobre mudar do plano ${props.atual} para ${props.acima.join(' ou ')}.`;
  const wa = linkWhatsAppEquipe(WHATSAPP_COMERCIAL, texto);
  const mail = linkEmailEquipe(EMAIL_COMERCIAL, `Mudança de plano · ${props.petshop}`, texto);
  return (
    <div className="contato-equipe">
      <p>Hoje o {props.petshop} está no plano <b>{props.atual}</b>. Para ir para o <b>{props.acima.join(' ou ')}</b>, fale com a equipe PetCare Hub: a gente explica o que muda e faz a troca para você.</p>
      <div className="acoes-linha inicio">
        {wa && <a className="btn primario" href={wa} target="_blank" rel="noopener noreferrer">Falar pelo WhatsApp</a>}
        <a className={wa ? 'btn' : 'btn primario'} href={mail}>Enviar e-mail</a>
      </div>
    </div>
  );
}
