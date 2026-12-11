// Shell do painel: menu lateral (computador) ou gaveta (celular).
// O que aparece vem das funcionalidades ligadas no plano (minhas_funcionalidades) e dos
// papéis efetivos do usuário (principal + adicionais, por meus_papeis). Nenhuma regra de
// plano fixa aqui: a estrutura só diz onde cada item fica.
//
// Ordem (storytelling do pet shop):
//   1. base comum: Agenda e Tutores e pets (servem a Spa, Day Care e Vet);
//   2. módulos, em grupos que abrem e fecham: Spa, Day Care, Vet, Loja, Administração.
//      Módulo no plano sem tela própria ainda aparece como "em breve";
//   3. visão geral: Relatórios e Atendimento humano (bot, add-on dos planos);
//   4. Configuração.
import { useEffect, useRef, useState, type ReactNode } from 'react';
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
import { ICONES, type NomeIcone } from './Icones';
import { Logo } from './Logo';
import { Modal } from './ui';

interface ItemMenu {
  to: string; rotulo: string; icone: NomeIcone;
  /** funcionalidades: basta uma ligada */
  exige?: string[];
  soConfig?: boolean;
  /** papéis efetivos que veem o item (dono, gerente e super admin sempre veem) */
  papeis?: string[];
}

interface Modulo { codigo: string; nome: string; itens: ItemMenu[] }

type Secao = { tipo: 'itens'; itens: ItemMenu[] } | { tipo: 'modulos'; modulos: Modulo[] };

export const ESTRUTURA: Secao[] = [
  { tipo: 'itens', itens: [
    { to: '/agenda', rotulo: 'Agenda', icone: 'agenda', exige: ['spa.agenda'] },
    { to: '/clientes', rotulo: 'Tutores e pets', icone: 'tutores', exige: ['spa.agenda'] },
  ] },
  { tipo: 'modulos', modulos: [
    // Spa, Day Care, Vet e Loja: telas próprias a definir pelo Mapa de Funcionalidades.
    { codigo: 'spa', nome: 'Spa', itens: [] },
    { codigo: 'daycare', nome: 'Day Care', itens: [] },
    { codigo: 'vet', nome: 'Vet', itens: [] },
    { codigo: 'loja', nome: 'Loja', itens: [] },
    { codigo: 'administracao', nome: 'Administração', itens: [
      { to: '/caixa', rotulo: 'Caixa', icone: 'caixa', exige: ['administracao.caixa'], papeis: ['recepcao'] },
      { to: '/estoque', rotulo: 'Estoque', icone: 'estoque', exige: ['administracao.estoque'] },
      { to: '/compras', rotulo: 'Compras', icone: 'compras', exige: ['administracao.compras'] },
      { to: '/contas', rotulo: 'Contas', icone: 'contas', exige: ['administracao.contas_pagar', 'administracao.contas_receber'], soConfig: true },
    ] },
  ] },
  { tipo: 'itens', itens: [
    { to: '/relatorios', rotulo: 'Relatórios', icone: 'relatorios', exige: ['spa.relatorios'], soConfig: true },
    { to: '/conversas', rotulo: 'Atendimento humano', icone: 'conversas', exige: ['spa.bot'] },
  ] },
  { tipo: 'itens', itens: [
    { to: '/configuracao', rotulo: 'Configuração', icone: 'configuracao', soConfig: true },
  ] },
];

type Pode = (i: ItemMenu) => boolean;

function usePodeVer(): Pode {
  const { tem, podeConfigurar, temPapel } = usePetshop();
  return podeVerCom(tem, podeConfigurar, temPapel);
}

function podeVerCom(tem: (c: string) => boolean, podeConfigurar: boolean, temPapel: (...p: string[]) => boolean): Pode {
  return (i) => (!i.exige || i.exige.some(tem)) && (!i.soConfig || podeConfigurar)
    && (!i.papeis || podeConfigurar || temPapel(...i.papeis));
}

/** Itens visíveis na ordem do menu (a rota inicial é o primeiro). */
export function itensVisiveis(tem: (c: string) => boolean, podeConfigurar: boolean, temPapel: (...p: string[]) => boolean) {
  const pode = podeVerCom(tem, podeConfigurar, temPapel);
  return ESTRUTURA.flatMap((s) => (s.tipo === 'itens' ? s.itens : s.modulos.flatMap((m) => m.itens))).filter(pode);
}

// Grupos fechados ficam lembrados no aparelho.
const CHAVE_FECHADOS = 'petcarehub.menu.fechados';
function lerFechados(): string[] {
  try { const v = JSON.parse(localStorage.getItem(CHAVE_FECHADOS) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export function Layout() {
  const { petshop, vinculos, trocar, funcionalidades } = usePetshop();
  const pode = usePodeVer();
  const { pathname, search } = useLocation();
  const [gaveta, setGaveta] = useState(false);
  const [fechados, setFechados] = useState<string[]>(lerFechados);
  const botaoMenu = useRef<HTMLButtonElement>(null);
  const botaoFechar = useRef<HTMLButtonElement>(null);

  const noPlano = (modulo: string) => [...funcionalidades].some((c) => c.startsWith(`${modulo}.`));
  const ativo = (i: ItemMenu) => pathname === i.to || pathname.startsWith(`${i.to}/`);

  function alternar(codigo: string) {
    setFechados((f) => {
      const n = f.includes(codigo) ? f.filter((c) => c !== codigo) : [...f, codigo];
      try { localStorage.setItem(CHAVE_FECHADOS, JSON.stringify(n)); } catch { /* sem armazenamento: vale nesta aba */ }
      return n;
    });
  }

  // Entrar numa tela de um grupo fechado (link, atalho, rota inicial) abre o grupo.
  useEffect(() => {
    for (const s of ESTRUTURA) {
      if (s.tipo !== 'modulos') continue;
      const m = s.modulos.find((x) => x.itens.some(ativo));
      if (m && fechados.includes(m.codigo)) alternar(m.codigo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Gaveta (celular): fecha ao navegar e com Esc; trava a rolagem da página por trás.
  useEffect(() => { setGaveta(false); }, [pathname, search]);
  useEffect(() => {
    if (!gaveta) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setGaveta(false); };
    document.addEventListener('keydown', tecla);
    document.body.classList.add('gaveta-aberta');
    botaoFechar.current?.focus();
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.classList.remove('gaveta-aberta');
      botaoMenu.current?.focus();
    };
  }, [gaveta]);

  // Seções visíveis; o divisor só entra entre seções que têm conteúdo.
  const secoes = ESTRUTURA.map((s, n) => {
    if (s.tipo === 'itens') {
      const itens = s.itens.filter(pode);
      return itens.length ? <MenuItens key={n} itens={itens} /> : null;
    }
    const grupos = s.modulos.filter((m) => noPlano(m.codigo));
    if (!grupos.length) return null;
    return (
      <div key={n} className="menu-modulos">
        {grupos.map((m) => (
          <GrupoModulo key={m.codigo} modulo={m} itens={m.itens.filter(pode)}
                       aberto={!fechados.includes(m.codigo)} aoAlternar={() => alternar(m.codigo)} />
        ))}
      </div>
    );
  }).filter(Boolean);


  return (
    <div className={gaveta ? 'app gaveta-aberta' : 'app'}>
      {/* Celular: barra do topo com o botão da gaveta e a marca do pet shop. No computador fica escondida. */}
      <header className="topo-celular">
        <button ref={botaoMenu} className="btn-icone topo-menu" onClick={() => setGaveta(true)}
                aria-label="Abrir menu" aria-expanded={gaveta} aria-controls="menu-lateral">{ICONES.menu}</button>
        <NavLink to="/" className="marca-petshop pequena" aria-label={`${petshop.nome}, início`}>
          <MarcaPetshop nome={petshop.nome} logo={petshop.logo_url} />
        </NavLink>
      </header>

      <div className="gaveta-fundo" onClick={() => setGaveta(false)} aria-hidden />

      {/* Três faixas: cabeça e rodapé fixos; só o menu rola entre eles (telas baixas e gaveta). */}
      <aside id="menu-lateral" className="lateral" aria-label="Menu">
        <div className="lateral-cabeca">
          <div className="lateral-topo">
            {/* O pet shop abre o menu: o cliente é a peça principal; o PetCare Hub fica no rodapé. */}
            <NavLink to="/" className="marca-petshop" aria-label={`${petshop.nome}, início`}>
              <MarcaPetshop nome={petshop.nome} logo={petshop.logo_url} />
            </NavLink>
            <button ref={botaoFechar} className="btn-icone gaveta-fechar" onClick={() => setGaveta(false)} aria-label="Fechar menu">
              {ICONES.fechar}
            </button>
          </div>
          {vinculos.length > 1 && (
            <select className="seletor-petshop" value={petshop.id} onChange={(e) => trocar(e.target.value)} aria-label="Pet shop">
              {vinculos.map((v) => (
                <option key={v.petshop.id} value={v.petshop.id}>{v.petshop.nome}</option>
              ))}
            </select>
          )}
          <Usuario />
          <SeletorTema />
        </div>

        <nav className="menu">
          {secoes.map((s, n) => (
            <div key={n} className="menu-secao">{s}</div>
          ))}
        </nav>

        <div className="lateral-rodape">
          <RodapeConta />
        </div>
      </aside>

      <main className="conteudo">
        <Outlet />
      </main>
    </div>
  );
}

/** Logo do pet shop num retângulo (a imagem inteira, sem cortar); sem logo, o nome em Young Serif. */
function MarcaPetshop({ nome, logo }: { nome: string; logo: string | null }) {
  return logo
    ? <img src={logo} alt={nome} />
    : <span className="marca-petshop-nome">{nome}</span>;
}

function MenuItens({ itens }: { itens: ItemMenu[] }) {
  return (
    <>
      {itens.map((i) => (
        <NavLink key={i.to} to={i.to} className={({ isActive }) => (isActive ? 'menu-item ativo' : 'menu-item')}>
          <span className="menu-icone">{ICONES[i.icone]}</span>
          {i.rotulo}
        </NavLink>
      ))}
    </>
  );
}

function GrupoModulo(props: { modulo: Modulo; itens: ItemMenu[]; aberto: boolean; aoAlternar: () => void }) {
  const { modulo, itens } = props;
  // No plano, mas sem tela no painel ainda (ou nenhuma para este papel): só o título, "em breve".
  if (!itens.length) {
    const construido = modulo.itens.length > 0;
    if (construido) return null; // o módulo tem telas, mas nenhuma para este papel
    return (
      <div className="menu-grupo breve">
        <span className="menu-grupo-titulo">{modulo.nome}</span>
        <span className="menu-breve-tag">em breve</span>
      </div>
    );
  }
  const id = `grupo-${modulo.codigo}`;
  return (
    <div className="menu-grupo">
      <button className="menu-grupo-titulo" aria-expanded={props.aberto} aria-controls={id} onClick={props.aoAlternar}>
        <span>{modulo.nome}</span>
        <span className="menu-grupo-seta">{ICONES.seta}</span>
      </button>
      <div id={id} className="menu-grupo-itens" hidden={!props.aberto}>
        <MenuItens itens={itens} />
      </div>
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

function useRotuloUsuario() {
  const { papel, papeis, nomeUsuario } = usePetshop();
  const { sessao } = useSessao();
  const email = sessao?.user.email ?? '';
  const rotuloPapeis = papel === 'super_admin'
    ? PAPEL_ROTULO.super_admin
    : [papel, ...papeis.filter((p) => p !== papel)].map((p) => PAPEL_ROTULO[p] ?? p).join(' · ');
  return { nome: nomeUsuario, email, rotuloPapeis };
}

/** Quem está logado: nome e Sair; papel e e-mail na segunda linha (cortado, completo no title). */
function Usuario() {
  const { sair } = useSessao();
  const { nome, email, rotuloPapeis } = useRotuloUsuario();
  const detalhe = nome ? `${rotuloPapeis} · ${email}` : rotuloPapeis;
  return (
    <div className="usuario">
      <div className="usuario-linha">
        <b className="usuario-nome" title={nome ?? email}>{nome ?? email}</b>
        <button className="btn-link usuario-sair" onClick={sair}>Sair</button>
      </div>
      <span className="usuario-detalhe" title={detalhe}>{detalhe}</span>
    </div>
  );
}

/** Rodapé do menu: marca PetCare Hub, plano (com upgrade para dono e gerente) e suporte. */
function RodapeConta() {
  const { petshop, papel, temPapel } = usePetshop();
  const { email } = useRotuloUsuario();
  const { pathname } = useLocation();
  const [modal, setModal] = useState<null | 'suporte' | 'plano'>(null);
  const planos = usePlanos().data ?? [];

  const atual = planos.find((p) => p.codigo === petshop.plano_codigo);
  // Só planos à venda e acima do atual. Sem preço na tela: os valores ainda são sugestão.
  const acima = atual ? planos.filter((p) => p.ativo && p.ordem > atual.ordem) : [];
  const podeUpgrade = papel !== 'super_admin' && temPapel('dono', 'gerente') && acima.length > 0;

  return (
    <div className="conta">
      <Logo tipo="horizontal" altura={28} className="rodape-marca" />
      <div className="conta-plano">
        <span>Plano <b>{atual?.nome ?? petshop.plano_codigo}</b></span>
        {podeUpgrade && <button className="btn-link" onClick={() => setModal('plano')}>Fazer upgrade</button>}
      </div>
      <button className="btn conta-ajuda" onClick={() => setModal('suporte')}>
        <span aria-hidden>?</span> Ajuda e suporte
      </button>

      <Modal titulo="Ajuda e suporte" aberto={modal === 'suporte'} aoFechar={() => setModal(null)}>
        <Suporte petshop={petshop.nome} slug={petshop.slug} email={email} tela={pathname} />
      </Modal>
      <Modal titulo="Mudar de plano" aberto={modal === 'plano'} aoFechar={() => setModal(null)}>
        <Upgrade petshop={petshop.nome} slug={petshop.slug} atual={atual?.nome ?? ''} acima={acima.map((p) => p.nome)} />
      </Modal>
    </div>
  );
}

function SeletorTema() {
  const { tema, mudar } = useTema();
  const opcoes: [Tema, ReactNode, string][] = [['claro', ICONES.temaClaro, 'Claro'], ['sistema', ICONES.temaSistema, 'Sistema'], ['escuro', ICONES.temaEscuro, 'Escuro']];
  return (
    <div className="conta-tema">
      <div className="segmentado pequeno tema" role="radiogroup" aria-label="Tema">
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
