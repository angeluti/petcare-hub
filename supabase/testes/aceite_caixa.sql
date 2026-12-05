-- =====================================================================
-- PetCare Hub · Aceite do arquivo 24 (caixa do dia)
--   K01 quem usa o caixa: recepção, dono e gerente; profissional não
--   K02 check-out com o caixa fechado: fora de caixa, sem bloquear
--   K03 abertura: fundo de troco, um caixa aberto, fora de caixa entra na sessão
--   K04 check-out com o caixa aberto: entra na sessão, todas as formas
--   K05 suprimento e sangria (só dinheiro; sangria até o disponível)
--   K06 despesa no balcão: conta a pagar já paga + saída do caixa
--   K07 conta a pagar pelo caixa entra; sem caixa não entra; reabrir estorna
--   K08 fiado recebido depois: pelo caixa entra; sem caixa não entra
--   K09 fechamento cego: recepção não vê esperado nem diferença; dono vê
--   K10 reabrir só dono e gerente; novo fechamento guarda as duas contagens
--   K11 isolamento: outro pet shop não mexe no caixa
--   K12 caixa_esta_aberto (arquivo 25): profissional sabe só se está aberto; outro pet shop barrado; desligado = null
-- Esperado do roteiro: dinheiro 120,00 (100 + 20 + 30 + 30 − 50 − 10 − 40 + 40),
-- pix 65,00 (50 + 15), crédito 45,00.
-- K12 exige o arquivo 25.
-- Roda no SQL Editor, no Pet Feliz. Tudo é desfeito no final.
-- Resultado esperado na última linha: "ACEITE CAIXA OK".
-- =====================================================================

create or replace function private.aceite_caixa() returns setof text
language plpgsql volatile as $fn$
declare
  tz      constant text := 'America/Sao_Paulo';
  pf      constant uuid := '11111111-1111-4111-8111-111111111111';
  ana     constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  s_banho constant uuid := 'b0000000-0000-4000-8000-000000000001';
  saida text[] := '{}';
  ok boolean;
  j jsonb;
  dia date := current_date + 400 + (8 - extract(isodow from current_date + 400))::int % 7;   -- segunda-feira (três segundas seguidas, às 10h)
  u_pf uuid; u_pr uuid; u_rec uuid; u_prof uuid;
  v_tutor uuid; v_pet uuid;
  a1 uuid; a2 uuid; a3 uuid;
  v_sessao uuid;
  v_cat uuid; v_grupo uuid; c1 uuid; c2 uuid;
  n numeric;
begin
  perform set_config('plpgsql.check_asserts', 'on', true);
  perform set_config('request.jwt.claims', '', true);
  select id into u_pf from auth.users where email = 'petfeliz@gmail.com';
  select id into u_pr from auth.users where email = 'pataamigapetshop@outlook.com';
  begin
    assert private.caixa_aberto(pf) is null, 'FALHOU K00: há um caixa aberto no Pet Feliz; feche antes de rodar o aceite';
    insert into auth.users (id, email) values (gen_random_uuid(), 'recepcao.caixa@teste.local') returning id into u_rec;
    insert into auth.users (id, email) values (gen_random_uuid(), 'profissional.caixa@teste.local') returning id into u_prof;
    insert into public.petshop_membros (petshop_id, user_id, nome, papel) values (pf, u_rec, 'Recepção aceite', 'recepcao');
    insert into public.petshop_membros (petshop_id, user_id, nome, papel) values (pf, u_prof, 'Profissional aceite', 'profissional');
    perform private.administracao_preparar(pf);
    select id into v_cat from public.financeiro_categorias where petshop_id = pf and nome = 'Outras despesas';
    v_tutor := public.cadastrar_tutor(pf, '(19) 97777-0024', 'Tutor Caixa Aceite');
    v_pet   := public.cadastrar_pet(pf, v_tutor, 'Caixinha', 'M');
    a1 := (public.reservar_agendamento(pf, v_pet, v_tutor, array[s_banho], (dia + time '10:00') at time zone tz, ana)).id;
    a2 := (public.reservar_agendamento(pf, v_pet, v_tutor, array[s_banho], ((dia + 7) + time '10:00') at time zone tz, ana)).id;
    a3 := (public.reservar_agendamento(pf, v_pet, v_tutor, array[s_banho], ((dia + 14) + time '10:00') at time zone tz, ana)).id;
    update public.agendamentos set status = 'em_atendimento' where id in (a1, a2, a3);

    -- ---------------------------------------------------------------- K01
    perform set_config('request.jwt.claims', json_build_object('sub', u_prof, 'role', 'authenticated')::text, true);
    set local role authenticated;
    ok := false;
    begin perform public.caixa_situacao(pf); exception when insufficient_privilege then ok := true; end;
    assert ok, 'FALHOU K01: profissional abriu a situação do caixa';
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', u_rec, 'role', 'authenticated')::text, true);
    set local role authenticated;
    j := public.caixa_situacao(pf);
    assert not (j ->> 'aberto')::boolean and not (j ->> 've_valores')::boolean, 'FALHOU K01: situação da recepção ' || j::text;
    saida := saida || 'OK K01 caixa para recepção, dono e gerente; profissional fora'::text;

    -- ---------------------------------------------------------------- K02 (recepção, caixa fechado)
    perform public.fazer_checkout(a1, '[{"forma":"pix","valor":50},{"forma":"dinheiro","valor":20}]'::jsonb);
    assert (public.caixa_situacao(pf) ->> 'fora_de_caixa')::int = 2, 'FALHOU K02: pagamentos fora de caixa';
    saida := saida || 'OK K02 check-out com o caixa fechado não bloqueia e fica fora de caixa'::text;

    -- ---------------------------------------------------------------- K03
    v_sessao := (public.caixa_abrir(pf, 100)).id;
    ok := false;
    begin perform public.caixa_abrir(pf, 0); exception when unique_violation then ok := true; end;
    assert ok, 'FALHOU K03: abriu dois caixas';
    assert (public.caixa_situacao(pf) ->> 'fora_de_caixa')::int = 0
       and (public.caixa_situacao(pf) -> 'sessao' ->> 'movimentos')::int = 2, 'FALHOU K03: fora de caixa não entrou na sessão';
    saida := saida || 'OK K03 abertura com fundo, um caixa por pet shop, fora de caixa entra na sessão'::text;

    -- ---------------------------------------------------------------- K04
    perform public.fazer_checkout(a2, '[{"forma":"dinheiro","valor":30},{"forma":"credito","valor":45}]'::jsonb);
    assert (public.caixa_situacao(pf) -> 'sessao' ->> 'movimentos')::int = 4, 'FALHOU K04: check-out não entrou';
    saida := saida || 'OK K04 check-out com o caixa aberto entra na sessão, em todas as formas'::text;

    -- ---------------------------------------------------------------- K05
    perform public.caixa_movimentar(pf, 'suprimento', 30, 'Troco');
    ok := false;
    begin perform public.caixa_movimentar(pf, 'sangria', 1000, 'Teste'); exception when check_violation then ok := true; end;
    assert ok, 'FALHOU K05: sangria acima do disponível';
    perform public.caixa_movimentar(pf, 'sangria', 50, 'Depósito');
    assert (select count(*) from public.caixa_movimentos) = 0, 'FALHOU K05: recepção leu os movimentos';
    ok := false;
    begin perform public.caixa_resumo(v_sessao); exception when insufficient_privilege then ok := true; end;
    assert ok, 'FALHOU K05: recepção viu o resumo';
    saida := saida || 'OK K05 suprimento e sangria em dinheiro, sangria até o disponível, valores ocultos da recepção'::text;

    -- ---------------------------------------------------------------- K06
    assert exists (select 1 from public.caixa_categorias(pf) where id = v_cat), 'FALHOU K06: recepção sem categorias de despesa';
    c1 := public.caixa_despesa(pf, 'Compra no balcão (aceite)', v_cat, 'dinheiro', 10);
    reset role;
    assert (select status = 'paga' and valor_pago = 10 from public.contas_pagar where id = c1), 'FALHOU K06: conta da despesa';
    assert exists (select 1 from public.caixa_movimentos where conta_pagar_id = c1 and tipo = 'despesa' and sessao_id = v_sessao),
           'FALHOU K06: saída da despesa';
    saida := saida || 'OK K06 despesa no balcão vira conta paga e saída do caixa'::text;

    -- ---------------------------------------------------------------- K07 (dono)
    perform set_config('request.jwt.claims', json_build_object('sub', u_pf, 'role', 'authenticated')::text, true);
    set local role authenticated;
    v_grupo := public.conta_lancar(pf, 'pagar', 'Conta pelo caixa (aceite)', v_cat, '[{"vencimento":"2030-01-05","valor":40}]');
    select id into c1 from public.contas_pagar where grupo_id = v_grupo;
    perform public.conta_baixar('pagar', c1, 'dinheiro', p_pelo_caixa => true);
    v_grupo := public.conta_lancar(pf, 'pagar', 'Conta pelo banco (aceite)', v_cat, '[{"vencimento":"2030-01-05","valor":25}]');
    select id into c2 from public.contas_pagar where grupo_id = v_grupo;
    perform public.conta_baixar('pagar', c2, 'boleto');
    assert exists (select 1 from public.caixa_movimentos where conta_pagar_id = c1 and tipo = 'pagamento_conta'), 'FALHOU K07: pelo caixa';
    assert not exists (select 1 from public.caixa_movimentos where conta_pagar_id = c2), 'FALHOU K07: sem caixa entrou';
    perform public.conta_reabrir('pagar', c1);
    assert exists (select 1 from public.caixa_movimentos where conta_pagar_id = c1 and tipo = 'estorno' and sentido = 'entrada'),
           'FALHOU K07: estorno';
    saida := saida || 'OK K07 conta pelo caixa entra, sem caixa não entra, reabrir estorna'::text;

    -- ---------------------------------------------------------------- K08 (dono)
    reset role;
    perform set_config('request.jwt.claims', '', true);
    perform public.fazer_checkout(a3, '[]'::jsonb, true);
    perform set_config('request.jwt.claims', json_build_object('sub', u_pf, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.receber_agendamento(a3, 'pix', 15, true);
    perform public.receber_agendamento(a3, 'dinheiro', 5);
    assert (select count(*) from public.caixa_movimentos m join public.pagamentos p on p.id = m.pagamento_id where p.agendamento_id = a3) = 1,
           'FALHOU K08: fiado pelo caixa e sem caixa';
    saida := saida || 'OK K08 fiado recebido depois entra só pelo caixa'::text;
    reset role;

    -- ---------------------------------------------------------------- K09 (recepção fecha, cego)
    perform set_config('request.jwt.claims', json_build_object('sub', u_rec, 'role', 'authenticated')::text, true);
    set local role authenticated;
    ok := false;
    begin perform public.caixa_fechar(v_sessao, '[{"forma":"dinheiro","contado":118},{"forma":"pix","contado":65}]');
    exception when check_violation then ok := true; end;
    assert ok, 'FALHOU K09: fechou sem contar o crédito';
    j := public.caixa_fechar(v_sessao, '[{"forma":"dinheiro","contado":118},{"forma":"pix","contado":65},{"forma":"credito","contado":45}]');
    assert (j ->> 'diferenca_total') is null, 'FALHOU K09: recepção viu a diferença';
    assert (select count(*) from public.caixa_conferencias) = 0, 'FALHOU K09: recepção leu a conferência';
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', u_pf, 'role', 'authenticated')::text, true);
    set local role authenticated;
    j := public.caixa_resumo(v_sessao);
    assert (select (e ->> 'esperado')::numeric from jsonb_array_elements(j -> 'conferencias') e where e ->> 'forma' = 'dinheiro') = 120
       and (select (e ->> 'esperado')::numeric from jsonb_array_elements(j -> 'conferencias') e where e ->> 'forma' = 'pix') = 65
       and (select (e ->> 'esperado')::numeric from jsonb_array_elements(j -> 'conferencias') e where e ->> 'forma' = 'credito') = 45,
           'FALHOU K09: esperado ' || (j -> 'conferencias')::text;
    assert (select sum((e ->> 'diferenca')::numeric) from jsonb_array_elements(j -> 'conferencias') e) = -2, 'FALHOU K09: diferença';
    saida := saida || 'OK K09 fechamento cego: recepção conta sem ver; dono vê esperado e diferença (−2,00)'::text;
    reset role;

    -- ---------------------------------------------------------------- K10
    perform set_config('request.jwt.claims', json_build_object('sub', u_rec, 'role', 'authenticated')::text, true);
    set local role authenticated;
    ok := false;
    begin perform public.caixa_reabrir(v_sessao, 'Recontar'); exception when insufficient_privilege then ok := true; end;
    assert ok, 'FALHOU K10: recepção reabriu';
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', u_pf, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.caixa_reabrir(v_sessao, 'Recontar o dinheiro');
    j := public.caixa_fechar(v_sessao, '[{"forma":"dinheiro","contado":120},{"forma":"pix","contado":65},{"forma":"credito","contado":45}]');
    assert (j ->> 'diferenca_total')::numeric = 0, 'FALHOU K10: segundo fechamento';
    assert (select count(distinct fechamento) from public.caixa_conferencias where sessao_id = v_sessao) = 2, 'FALHOU K10: contagens guardadas';
    saida := saida || 'OK K10 reabrir só dono e gerente; as duas contagens ficam guardadas'::text;
    reset role;

    -- ---------------------------------------------------------------- K11
    perform set_config('request.jwt.claims', json_build_object('sub', u_pr, 'role', 'authenticated')::text, true);
    set local role authenticated;
    ok := false;
    begin perform public.caixa_reabrir(v_sessao, 'invasão'); exception when insufficient_privilege then ok := true; end;
    assert ok, 'FALHOU K11: Pata Amiga mexeu no caixa do Pet Feliz';
    assert (select count(*) from public.caixa_sessoes where petshop_id = pf) = 0, 'FALHOU K11: Pata Amiga vê o caixa do Pet Feliz';
    saida := saida || 'OK K11 isolamento entre pet shops'::text;
    reset role;

    -- ---------------------------------------------------------------- K12 (arquivo 25)
    -- O caixa do roteiro ficou fechado no K10.
    perform set_config('request.jwt.claims', json_build_object('sub', u_prof, 'role', 'authenticated')::text, true);
    set local role authenticated;
    assert public.caixa_esta_aberto(pf) = false, 'FALHOU K12: profissional com o caixa fechado';
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', u_rec, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform public.caixa_abrir(pf, 0);
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', u_prof, 'role', 'authenticated')::text, true);
    set local role authenticated;
    assert public.caixa_esta_aberto(pf) = true, 'FALHOU K12: profissional com o caixa aberto';
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', u_pr, 'role', 'authenticated')::text, true);
    set local role authenticated;
    ok := false;
    begin perform public.caixa_esta_aberto(pf); exception when insufficient_privilege then ok := true; end;
    assert ok, 'FALHOU K12: outro pet shop consultou o caixa';
    reset role;
    perform set_config('request.jwt.claims', '', true);
    insert into public.petshop_funcionalidades (petshop_id, funcionalidade_codigo, ativo, origem)
    values (pf, 'administracao.caixa', false, 'bloqueio')
    on conflict (petshop_id, funcionalidade_codigo) do update set ativo = false;
    perform set_config('request.jwt.claims', json_build_object('sub', u_prof, 'role', 'authenticated')::text, true);
    set local role authenticated;
    assert public.caixa_esta_aberto(pf) is null, 'FALHOU K12: funcionalidade desligada deveria dar null';
    saida := saida || 'OK K12 caixa_esta_aberto: false/true para o profissional, outro pet shop barrado, desligado = null'::text;
    reset role;

    raise exception 'FIM_DO_ACEITE';
  exception
    when assert_failure then saida := saida || sqlerrm;
    when others then
      if sqlerrm = 'FIM_DO_ACEITE' then saida := saida || 'ACEITE CAIXA OK ✅ (nada foi gravado)'::text;
      else saida := saida || ('ERRO inesperado: ' || sqlerrm || ' [' || sqlstate || ']'); end if;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return query select unnest(saida);
end $fn$;

revoke all on function private.aceite_caixa() from public, anon, authenticated;

select * from private.aceite_caixa() as resultado;
-- Para remover depois da POC: drop function private.aceite_caixa();
