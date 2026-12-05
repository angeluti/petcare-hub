-- =====================================================================
-- PetCare Hub · 25 · Caixa: aviso de "caixa fechado" no check-out
-- Pedido do chat "Painel · layout e navegação" (05/12/2026), Pendências da
-- Administração item 5.
--   • Quem faz check-out (papéis de operação: dono, gerente, recepção,
--     profissional, veterinário, hospedagem) pergunta só se há caixa aberto.
--     São os mesmos papéis da RLS de escrita de pagamentos, que é o que o
--     fazer_checkout (security invoker) usa. O estoquista fica de fora.
--   • Não devolve valor, número nem nome: o fechamento cego continua.
--   • true = aberto · false = fechado · null = administracao.caixa desligada.
--   • Sem papel de operação no pet shop: erro 42501.
-- Não toca no que a POC usa: só uma função de leitura nova.
-- Rode depois do 24. Idempotente.
-- =====================================================================
begin;

create or replace function public.caixa_esta_aberto(p_petshop uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_papel(p_petshop, private.papeis_operacao());
  if not private.tem_funcionalidade(p_petshop, 'administracao.caixa') then
    return null;
  end if;
  return private.caixa_aberto(p_petshop) is not null;
end $$;

revoke all on function public.caixa_esta_aberto(uuid) from public, anon;
grant execute on function public.caixa_esta_aberto(uuid) to authenticated, service_role;

select 'Arquivo 25 aplicado: caixa_esta_aberto para o aviso do check-out.' as resultado;

commit;
