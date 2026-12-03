// Administração · Caixa do dia (FN-01) e livro do caixa (FN-04).
// Recepção, dono e gerente abrem, movimentam e fecham. O fechamento é cego:
// valores esperados, movimentos e diferenças só aparecem para dono e gerente.
import { usePetshop } from '../contexto/PetshopAtual';
import { usePrepararAdministracao } from '../lib/administracao';
import { erroCaixa, usePermissoesCaixa } from '../lib/caixa';
import { Abas, Carregando, Vazio, useAba } from '../componentes/ui';
import { AbaAtual } from './caixa/AbaAtual';
import { AbaHistorico } from './caixa/AbaHistorico';
import '../administracao.css';

type Aba = 'atual' | 'historico';
const ABAS: [Aba, string][] = [['atual', 'Caixa atual'], ['historico', 'Histórico']];

export function Caixa() {
  const { petshop } = usePetshop();
  const preparo = usePrepararAdministracao(petshop.id);
  const perm = usePermissoesCaixa(petshop.id);
  const [aba, setAba] = useAba(ABAS.map(([id]) => id));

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
          <Abas abas={ABAS} atual={aba} aoMudar={setAba} />
          {aba === 'atual' && <AbaAtual config={perm.config} />}
          {aba === 'historico' && <AbaHistorico config={perm.config} />}
        </>
      )}
    </div>
  );
}
