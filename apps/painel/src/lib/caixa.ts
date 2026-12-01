// Administração · Caixa do dia (FN-01) e livro do caixa (FN-04).
// Abrir, receber, sangria, suprimento, despesa e fechar: recepção, dono e gerente.
// Reabrir e ver valores (esperado, movimentos, diferenças): só dono e gerente.
// Fechamento cego: quem fecha informa o contado; o banco calcula o esperado.
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { supabase, dado } from './supabase';
import type { Json } from './database.types';
import { erroAdm, useMeusPapeis, PAPEIS_CONFIG } from './administracao';

export const PAPEIS_CAIXA = ['dono', 'gerente', 'recepcao', 'super_admin'];

export const TIPOS_MOVIMENTO: Record<string, string> = {
  recebimento_atendimento: 'Atendimento',
  recebimento_conta: 'Conta recebida',
  suprimento: 'Suprimento',
  pagamento_conta: 'Conta paga',
  despesa: 'Despesa no balcão',
  sangria: 'Sangria',
  estorno: 'Estorno',
};

export interface SituacaoCaixa {
  aberto: boolean;
  sessao: null | {
    id: string; numero: number; aberto_em: string; fundo_troco: number;
    aberto_por: string | null; movimentos: number; reaberto: boolean;
  };
  fora_de_caixa: number;
  ultimo_fechado: null | { id: string; numero: number; fechado_em: string };
  ve_valores: boolean;
}

export interface SessaoCaixa {
  id: string; numero: number; status: 'aberto' | 'fechado'; fundo_troco: number;
  aberto_em: string; fechado_em: string | null; fechamentos: number;
  reaberto_em: string | null; motivo_reabertura: string | null; observacao: string | null;
}

export interface MovimentoCaixa {
  id: string; sessao_id: string | null; fora_de_caixa: boolean; tipo: string; sentido: 'entrada' | 'saida';
  forma: string; valor: number; descricao: string | null; ocorrido_em: string; estorno_de_id: string | null;
}

export interface Esperado { forma: string; entradas: number; saidas: number; esperado: number }
export interface Conferencia { forma: string; fechamento: number; esperado: number; contado: number; diferenca: number }
export interface ResumoCaixa { sessao: SessaoCaixa; esperado: Esperado[]; conferencias: Conferencia[] }

// ------------------------------------------------------------------ Permissões
export function usePermissoesCaixa(petshopId: string) {
  const q = useMeusPapeis(petshopId);
  const papeis = q.data ?? [];
  return {
    carregando: q.isLoading,
    /** abre, movimenta e fecha (cego) */
    caixa: papeis.some((p) => PAPEIS_CAIXA.includes(p)),
    /** vê valores e reabre */
    config: papeis.some((p) => PAPEIS_CONFIG.includes(p)),
  };
}

// ------------------------------------------------------------------ Leituras
export function useSituacaoCaixa(petshopId: string, habilitado: boolean) {
  return useQuery({
    queryKey: [petshopId, 'caixa_situacao'],
    enabled: habilitado,
    queryFn: async () => dado<SituacaoCaixa>(await supabase.rpc('caixa_situacao', { p_petshop: petshopId }) as never),
    refetchInterval: 60_000,
  });
}

export function useSessoesCaixa(petshopId: string, habilitado: boolean) {
  return useQuery({
    queryKey: [petshopId, 'caixa_sessoes'],
    enabled: habilitado,
    queryFn: async () =>
      dado<SessaoCaixa[]>(await supabase.from('caixa_sessoes')
        .select('id, numero, status, fundo_troco, aberto_em, fechado_em, fechamentos, reaberto_em, motivo_reabertura, observacao')
        .eq('petshop_id', petshopId).order('numero', { ascending: false }).limit(60)),
  });
}

/** Só dono e gerente (RLS). */
export function useMovimentosCaixa(petshopId: string, sessaoId: string | null, habilitado: boolean) {
  return useQuery({
    queryKey: [petshopId, 'caixa_movimentos', sessaoId],
    enabled: habilitado && !!sessaoId,
    queryFn: async () =>
      dado<MovimentoCaixa[]>(await supabase.from('caixa_movimentos')
        .select('id, sessao_id, fora_de_caixa, tipo, sentido, forma, valor, descricao, ocorrido_em, estorno_de_id')
        .eq('sessao_id', sessaoId!).order('ocorrido_em')),
  });
}

/** Só dono e gerente. */
export function useResumoCaixa(petshopId: string, sessaoId: string | null, habilitado: boolean) {
  return useQuery({
    queryKey: [petshopId, 'caixa_resumo', sessaoId],
    enabled: habilitado && !!sessaoId,
    queryFn: async () => dado<ResumoCaixa>(await supabase.rpc('caixa_resumo', { p_sessao: sessaoId! }) as never),
  });
}

export function useCategoriasCaixa(petshopId: string, habilitado: boolean) {
  return useQuery({
    queryKey: [petshopId, 'caixa_categorias'],
    enabled: habilitado,
    queryFn: async () => dado<{ id: string; nome: string }[]>(await supabase.rpc('caixa_categorias', { p_petshop: petshopId })),
  });
}

export async function atualizarCaixa(qc: QueryClient, petshopId: string) {
  await Promise.all(['caixa_situacao', 'caixa_sessoes', 'caixa_movimentos', 'caixa_resumo', 'contas_pagar', 'contas_receber',
    'contas_receber_abertas', 'agendamentos']
    .map((k) => qc.invalidateQueries({ queryKey: [petshopId, k] })));
}

// ------------------------------------------------------------------ Ações
export async function abrirCaixa(petshopId: string, fundo: number, observacao?: string) {
  dado(await supabase.rpc('caixa_abrir', { p_petshop: petshopId, p_fundo: fundo, p_observacao: observacao?.trim() || undefined }));
}

export async function movimentarCaixa(petshopId: string, tipo: 'sangria' | 'suprimento', valor: number, motivo: string) {
  dado(await supabase.rpc('caixa_movimentar', { p_petshop: petshopId, p_tipo: tipo, p_valor: valor, p_motivo: motivo.trim() }));
}

export async function despesaCaixa(args: {
  petshopId: string; descricao: string; categoriaId: string; forma: string; valor: number; documento?: string;
}) {
  dado(await supabase.rpc('caixa_despesa', {
    p_petshop: args.petshopId, p_descricao: args.descricao.trim(), p_categoria: args.categoriaId,
    p_forma: args.forma, p_valor: args.valor, p_documento: args.documento?.trim() || undefined,
  }));
}

export async function fecharCaixa(sessaoId: string, contagem: { forma: string; contado: number }[]) {
  return dado<{ diferenca_total: number | null }>(
    await supabase.rpc('caixa_fechar', { p_sessao: sessaoId, p_contagem: contagem as unknown as Json }) as never);
}

export async function reabrirCaixa(sessaoId: string, motivo: string) {
  dado(await supabase.rpc('caixa_reabrir', { p_sessao: sessaoId, p_motivo: motivo.trim() }));
}

/** Mensagens das RPCs do caixa (23505 e P0002 também vêm em português). */
export function erroCaixa(e: unknown): string {
  const err = (e ?? {}) as { code?: string; message?: string };
  if ((err.code === '23505' || err.code === 'P0002' || err.code === '23514') && err.message
      && !/duplicate key|violates|row-level security/i.test(err.message)) return err.message;
  if (err.code === '42501') return 'Seu papel não permite esta ação no caixa.';
  return erroAdm(e);
}
