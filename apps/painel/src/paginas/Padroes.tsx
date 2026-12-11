// Catálogo de padrões do painel (/padroes, só super admin).
// Referência viva para todos os chats que mexem no painel: cada componente de ui.tsx no
// estado real, nos dois temas (troque no menu) e a 400 px (DevTools). Antes de criar um
// estilo novo numa tela, veja se o padrão já existe aqui.
import { useState } from 'react';
import {
  AcoesFormulario, CabecalhoPagina, Campo, CampoMoeda, CampoTelefone, Resumo, ResumoItem, Selo, type TomSelo,
} from '../componentes/ui';
import { moeda, telefone } from '../lib/formato';
import { STATUS_ROTULO, type StatusAgendamento } from '../lib/tipos';

const TONS: [TomSelo, string, string][] = [
  ['neutro', 'Rascunho', 'sem destaque, encerrado'],
  ['info', 'Enviado', 'em andamento, aberto'],
  ['alerta', 'Vence hoje', 'pede atenção, parcial'],
  ['ok', 'Recebido', 'concluído, pago'],
  ['perigo', 'Vencida', 'erro, atraso, recusado'],
];

export function Padroes() {
  const [valor, setValor] = useState<number | null>(1234.5);
  const [valorVazio, setValorVazio] = useState<number | null>(null);
  const [fixo, setFixo] = useState<string | null>('+551938881234');
  const [cel, setCel] = useState<string | null>(null);
  const [bot, setBot] = useState(true);

  return (
    <div className="pagina">
      <CabecalhoPagina titulo="Padrões do painel" subtitulo="Componentes de ui.tsx no estado real. Troque o tema no menu e veja a 400 px"
                       acao={<button className="btn primario">Ação principal</button>} />

      <section className="padroes-secao">
        <h2>Campos por tipo</h2>
        <p className="nota">xs ~96 px (quantidade, porte, sigla) · p ~160 px (data, hora, valor, telefone) · m padrão, cresce · g nome, e-mail, endereço. xs e p não esticam.</p>
        <div className="linha-campos">
          <Campo rotulo="Nome do tutor" tamanho="g"><input defaultValue="Elisa Andrade" /></Campo>
          <Campo rotulo="E-mail" tamanho="g" dica="Opcional"><input type="email" placeholder="nome@exemplo.com" /></Campo>
        </div>
        <div className="linha-campos">
          <Campo rotulo="Data" tamanho="p"><input type="date" defaultValue="2026-12-11" /></Campo>
          <Campo rotulo="Hora" tamanho="p"><input type="time" defaultValue="09:30" /></Campo>
          <Campo rotulo="Porte" tamanho="xs"><select defaultValue="M"><option>P</option><option>M</option><option>G</option><option>GG</option></select></Campo>
          <Campo rotulo="Qtd." tamanho="xs"><input inputMode="numeric" defaultValue="2" /></Campo>
          <Campo rotulo="Observação" tamanho="m"><input placeholder="Texto curto" /></Campo>
        </div>
      </section>

      <section className="padroes-secao">
        <h2>Com e sem legenda na mesma linha</h2>
        <p className="nota">Checkbox e botão usam &lt;Campo semRotulo&gt;: a linha do rótulo fica reservada e tudo alinha pelo topo da caixa. Dica ou erro embaixo de um campo não empurra os vizinhos.</p>
        <div className="linha-campos">
          <Campo rotulo="Serviço" tamanho="m" dica="Dica com duas linhas não desalinha os vizinhos: a linha alinha pelo topo."><input defaultValue="Banho e tosa" /></Campo>
          <Campo semRotulo>
            <label className="check"><input type="checkbox" checked={bot} onChange={(e) => setBot(e.target.checked)} /> Oferecer no bot</label>
          </Campo>
          <Campo semRotulo><button className="btn">Buscar</button></Campo>
        </div>
      </section>

      <section className="padroes-secao">
        <h2>Valor em reais e telefone</h2>
        <p className="nota">Valor: os dígitos entram pelos centavos (1, 2, 5, 0 → 12,50); colar aceita 1.234,56 · 1234,56 · 1234.56. Telefone: só Brasil, (DDD) número; salva +55… no banco.</p>
        <div className="linha-campos">
          <CampoMoeda rotulo="Valor" valor={valor} aoMudar={setValor} dica={`Entregue à tela: ${valor ?? 'null'}`} />
          <CampoMoeda rotulo="Valor opcional" valor={valorVazio} aoMudar={setValorVazio} dica={valorVazio === null ? 'Vazio (null)' : moeda(valorVazio)} />
          <CampoTelefone rotulo="Telefone de contato" valor={fixo} aoMudar={(e) => setFixo(e)} dica={fixo ? `Salva ${fixo}` : 'Fixo ou celular'} />
          <CampoTelefone rotulo="WhatsApp" celular obrigatorio valor={cel} aoMudar={(e) => setCel(e)} dica={cel ? `Salva ${cel} · ${telefone(cel)}` : 'Celular com 9'} />
        </div>
      </section>

      <section className="padroes-secao">
        <h2>Selos de status</h2>
        <div className="padroes-selos">
          {TONS.map(([tom, rotulo, uso]) => (
            <span key={tom} className="padroes-selo"><Selo tom={tom}>{rotulo}</Selo><span className="nota">{tom}: {uso}</span></span>
          ))}
        </div>
        <p className="nota">Agenda: cor própria de cada status, no mesmo formato.</p>
        <div className="padroes-selos">
          {(Object.keys(STATUS_ROTULO) as StatusAgendamento[]).map((st) => (
            <Selo key={st} cor={`var(--st-${st})`}>{STATUS_ROTULO[st]}</Selo>
          ))}
        </div>
      </section>

      <section className="padroes-secao">
        <h2>Resumo</h2>
        <p className="nota">Linha: contadores no topo de uma lista. Cartões: números grandes (Caixa, Contas, Relatórios).</p>
        <Resumo densidade="linha">
          <ResumoItem rotulo="Hoje" valor="12" />
          <ResumoItem rotulo="Confirmados" valor="9" />
          <ResumoItem rotulo="Pendentes" valor="3" tom="alerta" />
        </Resumo>
        <div style={{ height: 12 }} />
        <Resumo>
          <ResumoItem rotulo="A receber" valor={moeda(1840)} detalhe="7 contas" />
          <ResumoItem rotulo="Vencidas" valor={moeda(320)} detalhe="2 contas" tom="perigo" />
          <ResumoItem rotulo="Recebido no mês" valor={moeda(12450.9)} tom="ok" />
        </Resumo>
      </section>

      <section className="padroes-secao">
        <h2>Ações do formulário</h2>
        <p className="nota">Principal à direita e por último; Cancelar ao lado; destrutiva separada, à esquerda.</p>
        <div className="cartao">
          <AcoesFormulario destrutiva={<button className="btn perigo">Excluir</button>}>
            <button className="btn">Cancelar</button>
            <button className="btn primario">Salvar</button>
          </AcoesFormulario>
        </div>
      </section>
    </div>
  );
}
