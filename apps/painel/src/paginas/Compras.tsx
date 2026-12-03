// Administração · Compras (ES-15 pedido de compra, ES-04 recebimento e entrada sem pedido).
// Só dono, gerente e estoquista (papéis efetivos, os mesmos da RLS).
import { usePetshop } from '../contexto/PetshopAtual';
import { erroAdm, usePermissoesEstoque, usePrepararAdministracao } from '../lib/administracao';
import { Abas, Carregando, Vazio, useAba } from '../componentes/ui';
import { AbaPedidos } from './compras/AbaPedidos';
import { AbaRecebimentos } from './compras/AbaRecebimentos';
import '../administracao.css';

type Aba = 'pedidos' | 'recebimentos';
const ABAS: [Aba, string][] = [['pedidos', 'Pedidos'], ['recebimentos', 'Recebimentos']];

export function Compras() {
  const { petshop } = usePetshop();
  const preparo = usePrepararAdministracao(petshop.id);
  const perm = usePermissoesEstoque(petshop.id);
  const [aba, setAba] = useAba(ABAS.map(([id]) => id));

  return (
    <div className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Compras</h1>
          <p className="mudo">Pedidos aos fornecedores e entrada do que chegou</p>
        </div>
      </header>
      {preparo.isLoading || perm.carregando ? (
        <Carregando />
      ) : preparo.error ? (
        <p className="erro-texto destaque">{erroAdm(preparo.error)}</p>
      ) : !perm.estoque ? (
        <Vazio>Compras é usada pelo dono, pelo gerente e pelo estoquista.</Vazio>
      ) : (
        <>
          <Abas abas={ABAS} atual={aba} aoMudar={setAba} />
          {aba === 'pedidos' ? <AbaPedidos /> : <AbaRecebimentos />}
        </>
      )}
    </div>
  );
}
