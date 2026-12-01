// Administração · Caixa do dia (FN-01) e livro do caixa (FN-04).
// Recepção, dono e gerente abrem, movimentam e fecham. O fechamento é cego:
// valores esperados, movimentos e diferenças só aparecem para dono e gerente.
import { useState } from 'react';
import { usePetshop } from '../contexto/PetshopAtual';
import { usePrepararAdministracao } from '../lib/administracao';
import { erroCaixa, usePermissoesCaixa } from '../lib/caixa';
import { Carregando, Vazio } from '../componentes/ui';
import { AbaAtual } from './caixa/AbaAtual';
import { AbaHistorico } from './caixa/AbaHistorico';
import '../administracao.css';

type Aba = 'atual' | 'historico';

export function Caixa() {
  const { petshop } = usePetshop();
  const preparo = usePrepararAdministracao(petshop.id);
  const perm = usePermissoesCaixa(petshop.id);
  const [aba, setAba] = useState<Aba>('atual');

  return (
    <div className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Caixa</h1>
          <p className="mudo">Abertura, movimentos do balcão e fechamento do dia</p>
        </div>
      </header>
      {preparo.isLoading || perm.carregando ? <Carregando /> : preparo.error ? (
        <p className="erro-texto destaque">{erroCaixa(preparo.error)}</p>
      ) : !perm.caixa ? (
        <Vazio>O caixa é usado pela recepção, pelo dono e pelo gerente.</Vazio>
      ) : (
        <>
          <nav className="abas" role="tablist">
            {([['atual', 'Caixa atual'], ['historico', 'Histórico']] as [Aba, string][]).map(([id, rotulo]) => (
              <button key={id} role="tab" aria-selected={aba === id} className={aba === id ? 'ativo' : ''} onClick={() => setAba(id)}>{rotulo}</button>
            ))}
          </nav>
          {aba === 'atual' && <AbaAtual config={perm.config} />}
          {aba === 'historico' && <AbaHistorico config={perm.config} />}
        </>
      )}
    </div>
  );
}
