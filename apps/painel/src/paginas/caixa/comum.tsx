// Peças do caixa visíveis só para dono e gerente: esperado, conferência e livro.
import { usePetshop } from '../../contexto/PetshopAtual';
import { TIPOS_MOVIMENTO, useMovimentosCaixa, type Conferencia, type Esperado } from '../../lib/caixa';
import { FORMAS } from '../../lib/contas';
import { moeda } from '../../lib/formato';
import { diaDe, hora } from '../../lib/tempo';
import { Carregando, Vazio } from '../../componentes/ui';
import { dataCurta } from '../compras/comum';

export function TabelaEsperado({ esperado }: { esperado: Esperado[] }) {
  return (
    <div className="tabela-wrap">
      <table className="tabela">
        <thead><tr><th>Forma</th><th className="num">Entradas</th><th className="num">Saídas</th><th className="num">Esperado</th></tr></thead>
        <tbody>
          {esperado.map((e) => (
            <tr key={e.forma}>
              <td>{FORMAS[e.forma] ?? e.forma}{e.forma === 'dinheiro' ? ' (com fundo)' : ''}</td>
              <td className="num">{moeda(Number(e.entradas))}</td>
              <td className="num">{moeda(Number(e.saidas))}</td>
              <td className="num"><b>{moeda(Number(e.esperado))}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TabelaConferencia({ conferencias }: { conferencias: Conferencia[] }) {
  const fechamentos = [...new Set(conferencias.map((c) => c.fechamento))].sort((a, b) => b - a);
  if (fechamentos.length === 0) return <Vazio>Este caixa ainda não foi fechado.</Vazio>;
  return (
    <>
      {fechamentos.map((n) => {
        const linhas = conferencias.filter((c) => c.fechamento === n);
        const total = linhas.reduce((s, c) => s + Number(c.diferenca), 0);
        return (
          <div key={n} className="tabela-wrap">
            {fechamentos.length > 1 && <p className="mudo adm-pequeno">{n === fechamentos[0] ? `Fechamento ${n} (atual)` : `Fechamento ${n} (antes da reabertura)`}</p>}
            <table className="tabela">
              <thead><tr><th>Forma</th><th className="num">Esperado</th><th className="num">Contado</th><th className="num">Diferença</th></tr></thead>
              <tbody>
                {linhas.map((c) => (
                  <tr key={c.forma}>
                    <td>{FORMAS[c.forma] ?? c.forma}</td>
                    <td className="num">{moeda(Number(c.esperado))}</td>
                    <td className="num">{moeda(Number(c.contado))}</td>
                    <td className="num"><Diferenca v={Number(c.diferenca)} /></td>
                  </tr>
                ))}
                <tr><td><b>Total</b></td><td /><td /><td className="num"><b><Diferenca v={total} /></b></td></tr>
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

function Diferenca({ v }: { v: number }) {
  const c = Math.round(v * 100);
  if (c === 0) return <span className="adm-status adm-ct-ok">sem diferença</span>;
  return <span className={`adm-status ${c < 0 ? 'adm-ct-vencida' : 'adm-ct-hoje'}`}>{c < 0 ? 'falta ' : 'sobra '}{moeda(Math.abs(v))}</span>;
}

export function LivroCaixa({ sessaoId }: { sessaoId: string }) {
  const { petshop } = usePetshop();
  const q = useMovimentosCaixa(petshop.id, sessaoId, true);
  if (q.isLoading) return <Carregando />;
  const lista = q.data ?? [];
  if (lista.length === 0) return <Vazio>Nenhum movimento neste caixa.</Vazio>;
  return (
    <div className="tabela-wrap">
      <table className="tabela">
        <thead><tr><th>Quando</th><th>Tipo</th><th>Descrição</th><th>Forma</th><th className="num">Entrada</th><th className="num">Saída</th></tr></thead>
        <tbody>
          {lista.map((m) => (
            <tr key={m.id}>
              <td>{dataCurta(diaDe(m.ocorrido_em, petshop.fuso))} {hora(m.ocorrido_em, petshop.fuso)}</td>
              <td>
                {TIPOS_MOVIMENTO[m.tipo] ?? m.tipo}
                {m.fora_de_caixa && <span className="adm-status adm-ct-hoje adm-espaco">fora de caixa</span>}
              </td>
              <td>{m.descricao ?? '—'}</td>
              <td>{FORMAS[m.forma] ?? m.forma}</td>
              <td className="num">{m.sentido === 'entrada' ? moeda(Number(m.valor)) : ''}</td>
              <td className="num">{m.sentido === 'saida' ? moeda(Number(m.valor)) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
