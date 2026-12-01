// Histórico dos caixas. Todos os papéis do caixa veem as sessões; a conferência
// (esperado, contado, diferença) e o livro abrem só para dono e gerente.
import { useState } from 'react';
import { usePetshop } from '../../contexto/PetshopAtual';
import { useResumoCaixa, useSessoesCaixa, type SessaoCaixa } from '../../lib/caixa';
import { moeda } from '../../lib/formato';
import { diaDe, hora } from '../../lib/tempo';
import { Carregando, Modal, Vazio } from '../../componentes/ui';
import { dataCurta } from '../compras/comum';
import { LivroCaixa, TabelaConferencia } from './comum';

export function AbaHistorico({ config }: { config: boolean }) {
  const { petshop } = usePetshop();
  const q = useSessoesCaixa(petshop.id, true);
  const [aberta, setAberta] = useState<SessaoCaixa | null>(null);
  const quando = (iso: string | null) => (iso ? `${dataCurta(diaDe(iso, petshop.fuso))} ${hora(iso, petshop.fuso)}` : '—');

  if (q.isLoading) return <Carregando />;
  const lista = q.data ?? [];
  return (
    <div className="aba-corpo adm-larga">
      {lista.length === 0 ? <Vazio>Nenhum caixa aberto até agora.</Vazio> : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead><tr><th>Nº</th><th>Abertura</th><th>Fechamento</th><th className="num">Fundo de troco</th><th>Situação</th></tr></thead>
            <tbody>
              {lista.map((s) => (
                <tr key={s.id} className={config ? 'clicavel' : undefined} onClick={config ? () => setAberta(s) : undefined}>
                  <td>{s.numero}</td>
                  <td>{quando(s.aberto_em)}</td>
                  <td>{quando(s.fechado_em)}</td>
                  <td className="num">{moeda(Number(s.fundo_troco))}</td>
                  <td>
                    <span className={`adm-status ${s.status === 'aberto' ? 'adm-ct-aberta' : 'adm-ct-ok'}`}>{s.status === 'aberto' ? 'aberto' : 'fechado'}</span>
                    {s.reaberto_em && <span className="adm-status adm-ct-hoje adm-espaco">reaberto</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!config && lista.length > 0 && <p className="nota">A conferência de cada caixa fica com o dono e o gerente.</p>}
      {aberta && <DetalheCaixa sessao={aberta} aoFechar={() => setAberta(null)} />}
    </div>
  );
}

function DetalheCaixa({ sessao, aoFechar }: { sessao: SessaoCaixa; aoFechar: () => void }) {
  const { petshop } = usePetshop();
  const q = useResumoCaixa(petshop.id, sessao.id, true);
  return (
    <Modal titulo={`Caixa nº ${sessao.numero}`} aberto largo aoFechar={aoFechar}
      rodape={<button className="btn" onClick={aoFechar}>Fechar</button>}>
      {sessao.motivo_reabertura && <p className="mudo">Reaberto: {sessao.motivo_reabertura}</p>}
      {sessao.observacao && <p className="mudo">Observação: {sessao.observacao}</p>}
      <h3 className="adm-subtitulo">Conferência</h3>
      {q.isLoading ? <Carregando /> : <TabelaConferencia conferencias={q.data?.conferencias ?? []} />}
      <h3 className="adm-subtitulo">Livro do caixa</h3>
      <LivroCaixa sessaoId={sessao.id} />
    </Modal>
  );
}
