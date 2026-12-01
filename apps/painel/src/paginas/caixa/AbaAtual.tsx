// Caixa atual: abrir com o fundo de troco, suprimento, sangria, despesa no balcão
// e fechamento cego. Dono e gerente veem o esperado por forma e o livro da sessão.
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { usePetshop } from '../../contexto/PetshopAtual';
import {
  abrirCaixa, atualizarCaixa, despesaCaixa, erroCaixa, fecharCaixa, movimentarCaixa, reabrirCaixa,
  useCategoriasCaixa, useResumoCaixa, useSituacaoCaixa,
} from '../../lib/caixa';
import { FORMAS } from '../../lib/contas';
import { lerNumero } from '../../lib/administracao';
import { moeda } from '../../lib/formato';
import { diaDe, hora } from '../../lib/tempo';
import { Campo, Carregando, Modal, useAvisos } from '../../componentes/ui';
import { dataCurta } from '../compras/comum';
import { LivroCaixa, TabelaEsperado } from './comum';

type Janela = 'abrir' | 'suprimento' | 'sangria' | 'despesa' | 'fechar' | 'reabrir' | null;

export function AbaAtual({ config }: { config: boolean }) {
  const { petshop } = usePetshop();
  const q = useSituacaoCaixa(petshop.id, true);
  const [janela, setJanela] = useState<Janela>(null);
  const s = q.data;
  const sessao = s?.sessao ?? null;
  const resumoQ = useResumoCaixa(petshop.id, sessao?.id ?? null, config);

  if (q.isLoading) return <Carregando />;
  if (q.error || !s) return <p className="erro-texto destaque">{erroCaixa(q.error)}</p>;
  const fechar = () => setJanela(null);

  return (
    <div className="aba-corpo adm-larga">
      {!s.aberto && s.fora_de_caixa > 0 && (
        <p className="adm-alerta">
          {s.fora_de_caixa === 1 ? '1 pagamento foi registrado' : `${s.fora_de_caixa} pagamentos foram registrados`} com o caixa fechado.
          {' '}Eles entram no próximo caixa aberto, marcados como fora de caixa.
        </p>
      )}

      {!sessao ? (
        <div className="adm-confirmacao">
          <h2 className="adm-subtitulo">Caixa fechado</h2>
          {s.ultimo_fechado && (
            <p className="mudo">Último: caixa nº {s.ultimo_fechado.numero}, fechado em {dataCurta(diaDe(s.ultimo_fechado.fechado_em, petshop.fuso))} às {hora(s.ultimo_fechado.fechado_em, petshop.fuso)}.</p>
          )}
          <div className="adm-botoes">
            {config && s.ultimo_fechado && <button className="btn" onClick={() => setJanela('reabrir')}>Reabrir caixa nº {s.ultimo_fechado.numero}</button>}
            <button className="btn primario" onClick={() => setJanela('abrir')}>Abrir caixa</button>
          </div>
        </div>
      ) : (
        <>
          <div className="adm-confirmacao">
            <h2 className="adm-subtitulo">
              Caixa nº {sessao.numero} aberto{sessao.reaberto && <span className="adm-status adm-ct-hoje adm-espaco">reaberto</span>}
            </h2>
            <p className="mudo">
              Desde {dataCurta(diaDe(sessao.aberto_em, petshop.fuso))} às {hora(sessao.aberto_em, petshop.fuso)}
              {sessao.aberto_por ? ` · por ${sessao.aberto_por}` : ''} · fundo de troco {moeda(Number(sessao.fundo_troco))}
              {' '}· {sessao.movimentos} movimento{sessao.movimentos === 1 ? '' : 's'}
            </p>
            <div className="adm-botoes">
              <button className="btn" onClick={() => setJanela('suprimento')}>Suprimento</button>
              <button className="btn" onClick={() => setJanela('sangria')}>Sangria</button>
              <button className="btn" onClick={() => setJanela('despesa')}>Despesa no balcão</button>
              <button className="btn primario" onClick={() => setJanela('fechar')}>Fechar caixa</button>
            </div>
          </div>
          <p className="nota">
            Os pagamentos do check-out entram aqui sozinhos. Contas e fiados recebidos depois entram quando a baixa é marcada “pelo caixa”.
          </p>
          {config && (
            resumoQ.isLoading ? <Carregando /> : resumoQ.data && (
              <>
                <h3 className="adm-subtitulo">Esperado agora (visível só para dono e gerente)</h3>
                <TabelaEsperado esperado={resumoQ.data.esperado} />
                <h3 className="adm-subtitulo">Livro do caixa</h3>
                <LivroCaixa sessaoId={sessao.id} />
              </>
            )
          )}
        </>
      )}

      {janela === 'abrir' && <AbrirModal aoFechar={fechar} />}
      {(janela === 'suprimento' || janela === 'sangria') && <MovimentoModal tipo={janela} aoFechar={fechar} />}
      {janela === 'despesa' && <DespesaModal aoFechar={fechar} />}
      {janela === 'fechar' && sessao && <FecharModal sessaoId={sessao.id} numero={sessao.numero} aoFechar={fechar} />}
      {janela === 'reabrir' && s.ultimo_fechado && <ReabrirModal sessaoId={s.ultimo_fechado.id} numero={s.ultimo_fechado.numero} aoFechar={fechar} />}
    </div>
  );
}

// ================================================================ Execução comum
function useExecutar(aoFechar: () => void) {
  const { petshop } = usePetshop();
  const qc = useQueryClient();
  const avisar = useAvisos();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function executar(fn: () => Promise<string>) {
    setErro(null); setOcupado(true);
    try {
      const ok = await fn();
      await atualizarCaixa(qc, petshop.id);
      avisar(ok);
      aoFechar();
    } catch (e) {
      setErro(erroCaixa(e));
    } finally {
      setOcupado(false);
    }
  }
  return { erro, setErro, ocupado, executar };
}

function Rodape({ ocupado, rotulo, aoFechar, aoConfirmar, perigo }: {
  ocupado: boolean; rotulo: string; aoFechar: () => void; aoConfirmar: () => void; perigo?: boolean;
}) {
  return (
    <>
      <button className="btn" onClick={aoFechar}>Cancelar</button>
      <button className={`btn ${perigo ? 'perigo' : 'primario'}`} disabled={ocupado} onClick={aoConfirmar}>{ocupado ? 'Registrando…' : rotulo}</button>
    </>
  );
}

// ================================================================ Abrir
function AbrirModal({ aoFechar }: { aoFechar: () => void }) {
  const { petshop } = usePetshop();
  const [fundoTxt, setFundoTxt] = useState('');
  const [obs, setObs] = useState('');
  const { erro, setErro, ocupado, executar } = useExecutar(aoFechar);
  function confirmar() {
    const v = fundoTxt.trim() === '' ? 0 : lerNumero(fundoTxt);
    if (v === null || v < 0) return setErro('Fundo de troco inválido.');
    executar(async () => { await abrirCaixa(petshop.id, Math.round(v * 100) / 100, obs); return 'Caixa aberto.'; });
  }
  return (
    <Modal titulo="Abrir caixa" aberto aoFechar={aoFechar}
      rodape={<Rodape ocupado={ocupado} rotulo="Abrir caixa" aoFechar={aoFechar} aoConfirmar={confirmar} />}>
      <div className="linha-campos">
        <Campo rotulo="Fundo de troco (dinheiro na gaveta)"><input inputMode="decimal" placeholder="0,00" value={fundoTxt} onChange={(e) => setFundoTxt(e.target.value)} autoFocus /></Campo>
      </div>
      <Campo rotulo="Observação" largo><input value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
      <p className="nota">Pagamentos registrados com o caixa fechado entram neste caixa.</p>
      {erro && <p className="erro-texto">{erro}</p>}
    </Modal>
  );
}

// ================================================================ Suprimento e sangria
function MovimentoModal({ tipo, aoFechar }: { tipo: 'sangria' | 'suprimento'; aoFechar: () => void }) {
  const { petshop } = usePetshop();
  const [valorTxt, setValorTxt] = useState('');
  const [motivo, setMotivo] = useState('');
  const { erro, setErro, ocupado, executar } = useExecutar(aoFechar);
  const titulo = tipo === 'sangria' ? 'Sangria (retirada de dinheiro)' : 'Suprimento (reforço de troco)';
  function confirmar() {
    const v = lerNumero(valorTxt);
    if (v === null || v <= 0) return setErro('Informe o valor.');
    if (!motivo.trim()) return setErro('Informe o motivo.');
    executar(async () => {
      await movimentarCaixa(petshop.id, tipo, Math.round(v * 100) / 100, motivo);
      return tipo === 'sangria' ? 'Sangria registrada.' : 'Suprimento registrado.';
    });
  }
  return (
    <Modal titulo={titulo} aberto aoFechar={aoFechar}
      rodape={<Rodape ocupado={ocupado} rotulo="Registrar" aoFechar={aoFechar} aoConfirmar={confirmar} />}>
      <div className="linha-campos">
        <Campo rotulo="Valor em dinheiro"><input inputMode="decimal" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} autoFocus /></Campo>
        <Campo rotulo="Motivo"><input value={motivo} onChange={(e) => setMotivo(e.target.value)}
          placeholder={tipo === 'sangria' ? 'Depósito no banco' : 'Troco do cofre'} /></Campo>
      </div>
      {erro && <p className="erro-texto">{erro}</p>}
    </Modal>
  );
}

// ================================================================ Despesa no balcão
function DespesaModal({ aoFechar }: { aoFechar: () => void }) {
  const { petshop } = usePetshop();
  const catQ = useCategoriasCaixa(petshop.id, true);
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState('');
  const [forma, setForma] = useState('dinheiro');
  const [valorTxt, setValorTxt] = useState('');
  const [documento, setDocumento] = useState('');
  const { erro, setErro, ocupado, executar } = useExecutar(aoFechar);
  const categorias = catQ.data ?? [];
  const cat = categoria || categorias[0]?.id || '';
  function confirmar() {
    const v = lerNumero(valorTxt);
    if (!descricao.trim()) return setErro('Informe a descrição.');
    if (!cat) return setErro('Escolha a categoria.');
    if (v === null || v <= 0) return setErro('Informe o valor.');
    executar(async () => {
      await despesaCaixa({ petshopId: petshop.id, descricao, categoriaId: cat, forma, valor: Math.round(v * 100) / 100, documento });
      return 'Despesa registrada e lançada como conta paga.';
    });
  }
  return (
    <Modal titulo="Despesa paga no balcão" aberto aoFechar={aoFechar}
      rodape={<Rodape ocupado={ocupado} rotulo="Registrar despesa" aoFechar={aoFechar} aoConfirmar={confirmar} />}>
      <div className="linha-campos">
        <Campo rotulo="Descrição"><input value={descricao} onChange={(e) => setDescricao(e.target.value)} autoFocus /></Campo>
        <Campo rotulo="Categoria">
          <select value={cat} onChange={(e) => setCategoria(e.target.value)} disabled={catQ.isLoading}>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Campo>
      </div>
      <div className="linha-campos">
        <Campo rotulo="Forma">
          <select value={forma} onChange={(e) => setForma(e.target.value)}>
            {Object.entries(FORMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Valor"><input inputMode="decimal" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} /></Campo>
        <Campo rotulo="Documento" dica="Nota ou recibo, se houver"><input value={documento} onChange={(e) => setDocumento(e.target.value)} /></Campo>
      </div>
      <p className="nota">A despesa sai do caixa e fica em Contas a pagar como já paga.</p>
      {erro && <p className="erro-texto">{erro}</p>}
    </Modal>
  );
}

// ================================================================ Fechamento cego
const FORMAS_CONTAGEM = ['dinheiro', 'pix', 'debito', 'credito', 'transferencia', 'boleto', 'outro'];

function FecharModal({ sessaoId, numero, aoFechar }: { sessaoId: string; numero: number; aoFechar: () => void }) {
  const { petshop } = usePetshop();
  const qc = useQueryClient();
  const avisar = useAvisos();
  const [valores, setValores] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function confirmar() {
    setErro(null);
    if (!(valores.dinheiro ?? '').trim()) return setErro('Conte o dinheiro da gaveta (inclusive o fundo de troco).');
    const contagem: { forma: string; contado: number }[] = [];
    for (const f of FORMAS_CONTAGEM) {
      const txt = (valores[f] ?? '').trim();
      const v = txt === '' ? 0 : lerNumero(txt);
      if (v === null || v < 0) return setErro(`Valor inválido em ${FORMAS[f]}.`);
      contagem.push({ forma: f, contado: Math.round(v * 100) / 100 });
    }
    setOcupado(true);
    try {
      const r = await fecharCaixa(sessaoId, contagem);
      await atualizarCaixa(qc, petshop.id);
      const dif = r.diferenca_total;
      avisar(dif === null || dif === undefined
        ? 'Caixa fechado. A conferência fica com o dono e o gerente.'
        : Number(dif) === 0 ? 'Caixa fechado sem diferença.'
        : `Caixa fechado com diferença de ${moeda(Number(dif))}.`);
      aoFechar();
    } catch (e) {
      setErro(erroCaixa(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal titulo={`Fechar caixa nº ${numero}`} aberto aoFechar={aoFechar}
      rodape={<Rodape ocupado={ocupado} rotulo="Fechar caixa" aoFechar={aoFechar} aoConfirmar={confirmar} />}>
      <p className="mudo">Informe o que você contou. O sistema compara com o esperado depois do fechamento.</p>
      <div className="linha-campos">
        {FORMAS_CONTAGEM.map((f) => (
          <Campo key={f} rotulo={FORMAS[f]} dica={f === 'dinheiro' ? 'Toda a gaveta, com o fundo de troco' : f === 'pix' ? 'Total do extrato' : f === 'debito' || f === 'credito' ? 'Total da maquininha' : undefined}>
            <input inputMode="decimal" placeholder="0,00" value={valores[f] ?? ''} autoFocus={f === 'dinheiro'}
              onChange={(e) => setValores({ ...valores, [f]: e.target.value })} />
          </Campo>
        ))}
      </div>
      <p className="nota">Deixe em branco a forma que não teve movimento. O valor em branco conta como zero.</p>
      {erro && <p className="erro-texto">{erro}</p>}
    </Modal>
  );
}

// ================================================================ Reabrir (dono e gerente)
function ReabrirModal({ sessaoId, numero, aoFechar }: { sessaoId: string; numero: number; aoFechar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const { erro, setErro, ocupado, executar } = useExecutar(aoFechar);
  function confirmar() {
    if (!motivo.trim()) return setErro('Informe o motivo.');
    executar(async () => { await reabrirCaixa(sessaoId, motivo); return `Caixa nº ${numero} reaberto.`; });
  }
  return (
    <Modal titulo={`Reabrir caixa nº ${numero}`} aberto aoFechar={aoFechar}
      rodape={<Rodape ocupado={ocupado} rotulo="Reabrir" aoFechar={aoFechar} aoConfirmar={confirmar} perigo />}>
      <Campo rotulo="Motivo" largo><input value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus /></Campo>
      <p className="nota">A contagem anterior fica guardada. O novo fechamento gera outra conferência.</p>
      {erro && <p className="erro-texto">{erro}</p>}
    </Modal>
  );
}

