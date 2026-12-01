-- =====================================================================
-- PetCare Hub · 24 · Administração: caixa do dia (FN-01) e livro do caixa (FN-04)
-- Decisões de 30/11/2026 (chat "Administração · estoque e compras"):
--   • Caixa = sessão: aberta com o fundo de troco e fechada com a contagem.
--     Um caixa aberto por pet shop (amplia com o PDV).
--   • Livro do caixa gravado no momento (caixa_movimentos): cada pagamento
--     de atendimento entra na sessão aberta por uma trigger em pagamentos.
--     O fazer_checkout não muda.
--   • Pagamento com o caixa fechado não é bloqueado: fica "fora de caixa" e
--     entra na próxima abertura, marcado.
--   • Todas as formas entram (pix, cartão, dinheiro...). Só o dinheiro tem
--     fundo de troco, sangria e suprimento.
--   • Contas a pagar e a receber só entram no caixa com baixa "pelo caixa".
--     O recebimento posterior de um fiado é baixa de conta a receber: entra
--     só "pelo caixa".
--   • Despesa paga no balcão vira conta a pagar já paga + saída do caixa.
--   • Abrir, receber, sangria, suprimento, despesa e fechar: recepção, dono
--     e gerente. Reabrir: só dono e gerente.
--   • Fechamento cego sempre: quem fecha informa o contado sem ver o
--     esperado. Esperado, movimentos e diferenças só para dono e gerente.
--   • Reabrir uma conta paga pelo caixa estorna o movimento (na sessão aberta).
--
-- Toca no que a POC usa (com OK de 30/11/2026): trigger AFTER INSERT em
-- pagamentos e constraint única (id, petshop_id) em pagamentos (para a
-- chave composta). Recria conta_baixar e receber_agendamento (do 22) com o
-- parâmetro novo p_pelo_caixa (padrão false) e conta_reabrir com o estorno.
--
-- Rode depois do 23. Idempotente.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Papéis do caixa
-- ---------------------------------------------------------------------
create or replace function private.papeis_caixa() returns text[]
language sql immutable set search_path = '' as $$ select array['dono','gerente','recepcao'] $$;

-- ---------------------------------------------------------------------
-- 2. Tabelas
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pagamentos_id_petshop_uq') then
    alter table public.pagamentos add constraint pagamentos_id_petshop_uq unique (id, petshop_id);
  end if;
end $$;

create table if not exists public.caixa_sessoes (
  id                 uuid primary key default gen_random_uuid(),
  petshop_id         uuid not null references public.petshops(id) on delete cascade,
  numero             int  not null,
  status             text not null default 'aberto' check (status in ('aberto','fechado')),
  fundo_troco        numeric(12,2) not null default 0 check (fundo_troco >= 0),
  observacao         text,
  aberto_por         uuid references auth.users(id) on delete set null,
  aberto_em          timestamptz not null default now(),
  fechado_por        uuid references auth.users(id) on delete set null,
  fechado_em         timestamptz,
  fechamentos        int  not null default 0,          -- quantas vezes fechou (reabertura soma)
  reaberto_por       uuid references auth.users(id) on delete set null,
  reaberto_em        timestamptz,
  motivo_reabertura  text,
  unique (id, petshop_id),
  unique (petshop_id, numero)
);
create unique index if not exists caixa_um_aberto_uq on public.caixa_sessoes (petshop_id) where status = 'aberto';

create table if not exists public.caixa_movimentos (
  id               uuid primary key default gen_random_uuid(),
  petshop_id       uuid not null references public.petshops(id) on delete cascade,
  sessao_id        uuid,                       -- nulo = fora de caixa (entra na próxima abertura)
  fora_de_caixa    boolean not null default false,   -- registrado com o caixa fechado
  tipo             text not null check (tipo in ('recebimento_atendimento','recebimento_conta','suprimento',
                                                 'pagamento_conta','despesa','sangria','estorno')),
  sentido          text not null check (sentido in ('entrada','saida')),
  forma            text not null check (forma in ('pix','dinheiro','debito','credito','boleto','transferencia','outro')),
  valor            numeric(12,2) not null check (valor > 0),
  descricao        text,
  pagamento_id     uuid,
  conta_pagar_id   uuid,
  conta_receber_id uuid,
  estorno_de_id    uuid,
  ocorrido_em      timestamptz not null default now(),
  registrado_por   uuid references auth.users(id) on delete set null,
  check ((tipo in ('recebimento_atendimento','recebimento_conta','suprimento') and sentido = 'entrada')
      or (tipo in ('pagamento_conta','despesa','sangria') and sentido = 'saida')
      or (tipo = 'estorno' and estorno_de_id is not null)),
  check (tipo not in ('suprimento','sangria') or forma = 'dinheiro'),
  unique (id, petshop_id),
  foreign key (sessao_id, petshop_id)        references public.caixa_sessoes (id, petshop_id),
  foreign key (pagamento_id, petshop_id)     references public.pagamentos (id, petshop_id) on delete set null (pagamento_id),
  foreign key (conta_pagar_id, petshop_id)   references public.contas_pagar (id, petshop_id),
  foreign key (conta_receber_id, petshop_id) references public.contas_receber (id, petshop_id),
  foreign key (estorno_de_id, petshop_id)    references public.caixa_movimentos (id, petshop_id)
);
create index if not exists caixa_mov_sessao_idx on public.caixa_movimentos (sessao_id);
create index if not exists caixa_mov_fora_idx on public.caixa_movimentos (petshop_id) where sessao_id is null;
create unique index if not exists caixa_mov_pagamento_uq on public.caixa_movimentos (pagamento_id) where pagamento_id is not null;

-- Contagem informada em cada fechamento (o esperado é gravado junto, no banco)
create table if not exists public.caixa_conferencias (
  id          uuid primary key default gen_random_uuid(),
  petshop_id  uuid not null,
  sessao_id   uuid not null,
  fechamento  int  not null,
  forma       text not null check (forma in ('pix','dinheiro','debito','credito','boleto','transferencia','outro')),
  esperado    numeric(12,2) not null,
  contado     numeric(12,2) not null check (contado >= 0),
  diferenca   numeric(12,2) generated always as (contado - esperado) stored,
  unique (sessao_id, fechamento, forma),
  foreign key (sessao_id, petshop_id) references public.caixa_sessoes (id, petshop_id) on delete cascade
);

-- ---------------------------------------------------------------------
-- 3. Funções internas
-- ---------------------------------------------------------------------
create or replace function private.caixa_aberto(p_petshop uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.caixa_sessoes where petshop_id = p_petshop and status = 'aberto';
$$;

-- Grava um movimento na sessão aberta (ou fora de caixa, sem sessão).
create or replace function private.caixa_registrar(
  p_petshop uuid, p_tipo text, p_forma text, p_valor numeric, p_descricao text default null,
  p_pagamento uuid default null, p_conta_pagar uuid default null, p_conta_receber uuid default null,
  p_estorno_de uuid default null, p_sentido text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_sessao uuid := private.caixa_aberto(p_petshop);
  v_id uuid;
begin
  insert into public.caixa_movimentos (petshop_id, sessao_id, fora_de_caixa, tipo, sentido, forma, valor, descricao,
                                       pagamento_id, conta_pagar_id, conta_receber_id, estorno_de_id, registrado_por)
  values (p_petshop, v_sessao, v_sessao is null, p_tipo,
          coalesce(p_sentido, case when p_tipo in ('recebimento_atendimento','recebimento_conta','suprimento') then 'entrada' else 'saida' end),
          p_forma, round(p_valor, 2), nullif(trim(p_descricao), ''),
          p_pagamento, p_conta_pagar, p_conta_receber, p_estorno_de, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Esperado por forma na sessão (dinheiro inclui o fundo de troco).
create or replace function private.caixa_esperado(p_sessao uuid)
returns table (forma text, entradas numeric, saidas numeric, esperado numeric)
language sql stable security definer set search_path = '' as $$
  with m as (
    select forma,
           sum(valor) filter (where sentido = 'entrada') as e,
           sum(valor) filter (where sentido = 'saida')   as s
      from public.caixa_movimentos where sessao_id = p_sessao group by forma
  ), f as (
    select 'dinheiro'::text as forma
    union select forma from m
  )
  select f.forma, coalesce(m.e, 0), coalesce(m.s, 0),
         coalesce(m.e, 0) - coalesce(m.s, 0)
         + case when f.forma = 'dinheiro' then (select fundo_troco from public.caixa_sessoes where id = p_sessao) else 0 end
    from f left join m on m.forma = f.forma;
$$;

-- ---------------------------------------------------------------------
-- 4. Trigger em pagamentos: todo pagamento de atendimento entra no caixa,
--    salvo quando a função que gravou pediu "fora do caixa" (fiado recebido
--    depois sem ser pelo caixa). Só com a funcionalidade ligada.
-- ---------------------------------------------------------------------
create or replace function private.pagamentos_para_caixa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('petcare.pagamento_fora_caixa', true), 'off') = 'on' then return null; end if;
  if not private.tem_funcionalidade(new.petshop_id, 'administracao.caixa') then return null; end if;
  perform private.caixa_registrar(new.petshop_id, 'recebimento_atendimento', new.forma, new.valor,
                                  'Atendimento', p_pagamento => new.id);
  return null;
end $$;
drop trigger if exists pagamentos_para_caixa on public.pagamentos;
create trigger pagamentos_para_caixa after insert on public.pagamentos
  for each row execute function private.pagamentos_para_caixa();

-- ---------------------------------------------------------------------
-- 5. RPCs do caixa
-- ---------------------------------------------------------------------

-- Situação para qualquer papel do caixa, sem valores (fechamento cego).
create or replace function public.caixa_situacao(p_petshop uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.caixa_sessoes; v_ultimo public.caixa_sessoes;
begin
  perform private.exigir_papel(p_petshop, private.papeis_caixa());
  perform private.exigir_funcionalidade(p_petshop, 'administracao.caixa');
  select * into s from public.caixa_sessoes where petshop_id = p_petshop and status = 'aberto';
  select * into v_ultimo from public.caixa_sessoes where petshop_id = p_petshop and status = 'fechado'
   order by fechado_em desc nulls last limit 1;
  return jsonb_build_object(
    'aberto', s.id is not null,
    'sessao', case when s.id is null then null else jsonb_build_object(
                'id', s.id, 'numero', s.numero, 'aberto_em', s.aberto_em, 'fundo_troco', s.fundo_troco,
                'aberto_por', (select nome from public.petshop_membros where user_id = s.aberto_por and petshop_id = p_petshop limit 1),
                'movimentos', (select count(*) from public.caixa_movimentos where sessao_id = s.id),
                'reaberto', s.reaberto_em is not null) end,
    'fora_de_caixa', (select count(*) from public.caixa_movimentos where petshop_id = p_petshop and sessao_id is null),
    'ultimo_fechado', case when v_ultimo.id is null then null else jsonb_build_object(
                'id', v_ultimo.id, 'numero', v_ultimo.numero, 'fechado_em', v_ultimo.fechado_em) end,
    've_valores', private.pode(p_petshop, private.papeis_config()));
end $$;

create or replace function public.caixa_abrir(p_petshop uuid, p_fundo numeric default 0, p_observacao text default null)
returns public.caixa_sessoes
language plpgsql security definer set search_path = '' as $$
declare s public.caixa_sessoes;
begin
  perform private.exigir_papel(p_petshop, private.papeis_caixa());
  perform private.exigir_funcionalidade(p_petshop, 'administracao.caixa');
  if p_fundo is null or p_fundo < 0 then raise exception 'Fundo de troco inválido' using errcode = '23514'; end if;
  if private.caixa_aberto(p_petshop) is not null then
    raise exception 'Já existe um caixa aberto neste pet shop' using errcode = '23505';
  end if;
  insert into public.caixa_sessoes (petshop_id, numero, fundo_troco, observacao, aberto_por)
  values (p_petshop, private.proximo_numero(p_petshop, 'caixa'), round(p_fundo, 2), nullif(trim(p_observacao), ''), auth.uid())
  returning * into s;
  -- O que entrou com o caixa fechado vem para esta sessão (marcado como fora de caixa)
  update public.caixa_movimentos set sessao_id = s.id where petshop_id = p_petshop and sessao_id is null;
  return s;
end $$;

-- Sangria (retirada) e suprimento (reforço), só em dinheiro e com o caixa aberto.
create or replace function public.caixa_movimentar(p_petshop uuid, p_tipo text, p_valor numeric, p_motivo text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_sessao uuid; v_disp numeric;
begin
  perform private.exigir_papel(p_petshop, private.papeis_caixa());
  perform private.exigir_funcionalidade(p_petshop, 'administracao.caixa');
  if p_tipo not in ('sangria','suprimento') then raise exception 'Tipo deve ser sangria ou suprimento' using errcode = '22023'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;
  if nullif(trim(p_motivo), '') is null then raise exception 'Informe o motivo' using errcode = '23514'; end if;
  select id into v_sessao from public.caixa_sessoes where petshop_id = p_petshop and status = 'aberto' for update;
  if v_sessao is null then raise exception 'Abra o caixa antes' using errcode = '23514'; end if;
  if p_tipo = 'sangria' then
    select esperado into v_disp from private.caixa_esperado(v_sessao) where forma = 'dinheiro';
    if round(p_valor, 2) > coalesce(v_disp, 0) then
      raise exception 'Sangria acima do dinheiro disponível no caixa' using errcode = '23514';
    end if;
  end if;
  return private.caixa_registrar(p_petshop, p_tipo, 'dinheiro', p_valor, p_motivo);
end $$;

-- Categorias de despesa para a recepção (que não lê financeiro_categorias).
create or replace function public.caixa_categorias(p_petshop uuid)
returns table (id uuid, nome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_papel(p_petshop, private.papeis_caixa());
  perform private.exigir_funcionalidade(p_petshop, 'administracao.caixa');
  return query select c.id, c.nome from public.financeiro_categorias c
                where c.petshop_id = p_petshop and c.tipo = 'despesa' and c.ativo order by c.nome;
end $$;

-- Despesa paga no balcão: conta a pagar já paga + saída do caixa.
create or replace function public.caixa_despesa(
  p_petshop uuid, p_descricao text, p_categoria uuid, p_forma text, p_valor numeric,
  p_fornecedor uuid default null, p_documento text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_conta uuid; v_tipo text; v_disp numeric; v_sessao uuid;
begin
  perform private.exigir_papel(p_petshop, private.papeis_caixa());
  perform private.exigir_funcionalidade(p_petshop, 'administracao.caixa');
  perform private.administracao_preparar(p_petshop);
  if nullif(trim(p_descricao), '') is null then raise exception 'Informe a descrição' using errcode = '23514'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;
  select tipo into v_tipo from public.financeiro_categorias where id = p_categoria and petshop_id = p_petshop and ativo;
  if v_tipo is distinct from 'despesa' then raise exception 'Categoria de despesa inválida' using errcode = '23514'; end if;
  select id into v_sessao from public.caixa_sessoes where petshop_id = p_petshop and status = 'aberto' for update;
  if v_sessao is null then raise exception 'Abra o caixa antes' using errcode = '23514'; end if;
  if p_forma = 'dinheiro' then
    select esperado into v_disp from private.caixa_esperado(v_sessao) where forma = 'dinheiro';
    if round(p_valor, 2) > coalesce(v_disp, 0) then
      raise exception 'Despesa acima do dinheiro disponível no caixa' using errcode = '23514';
    end if;
  end if;
  insert into public.contas_pagar (petshop_id, grupo_id, descricao, categoria_id, fornecedor_id, documento, vencimento, valor,
                                   status, pago_em, valor_pago, forma_pagamento, criado_por, baixado_por)
  values (p_petshop, gen_random_uuid(), trim(p_descricao), p_categoria, p_fornecedor, nullif(trim(p_documento), ''),
          (now() at time zone (select fuso from public.petshops where id = p_petshop))::date, round(p_valor, 2),
          'paga', (now() at time zone (select fuso from public.petshops where id = p_petshop))::date, round(p_valor, 2),
          p_forma, auth.uid(), auth.uid())
  returning id into v_conta;
  perform private.caixa_registrar(p_petshop, 'despesa', p_forma, p_valor, p_descricao, p_conta_pagar => v_conta);
  return v_conta;
end $$;

-- Fechamento cego: p_contagem [{forma, contado}]. O dinheiro é obrigatório;
-- toda forma com movimento na sessão também. Quem fecha não recebe o esperado.
create or replace function public.caixa_fechar(p_sessao uuid, p_contagem jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.caixa_sessoes;
  e record;
  v_contado numeric;
  v_n int;
  v_dif numeric := 0;
begin
  select * into s from public.caixa_sessoes where id = p_sessao for update;
  if s.id is null then raise exception 'Caixa não encontrado' using errcode = 'P0002'; end if;
  perform private.exigir_papel(s.petshop_id, private.papeis_caixa());
  if s.status <> 'aberto' then raise exception 'O caixa não está aberto' using errcode = '23514'; end if;
  if jsonb_typeof(p_contagem) <> 'array' then raise exception 'Contagem inválida' using errcode = '23514'; end if;
  if exists (select 1 from jsonb_array_elements(p_contagem) x
              where coalesce((x ->> 'contado')::numeric, -1) < 0
                 or (x ->> 'forma') not in ('pix','dinheiro','debito','credito','boleto','transferencia','outro')) then
    raise exception 'Contagem inválida (forma ou valor)' using errcode = '23514';
  end if;
  v_n := s.fechamentos + 1;
  for e in select * from private.caixa_esperado(s.id) loop
    v_contado := (select (x ->> 'contado')::numeric from jsonb_array_elements(p_contagem) x where x ->> 'forma' = e.forma limit 1);
    if v_contado is null and (e.forma = 'dinheiro' or e.entradas > 0 or e.saidas > 0) then
      raise exception 'Informe o contado em %', e.forma using errcode = '23514';
    end if;
    insert into public.caixa_conferencias (petshop_id, sessao_id, fechamento, forma, esperado, contado)
    values (s.petshop_id, s.id, v_n, e.forma, round(e.esperado, 2), round(coalesce(v_contado, 0), 2));
    v_dif := v_dif + round(coalesce(v_contado, 0), 2) - round(e.esperado, 2);
  end loop;
  -- Forma contada sem movimento (ex.: troco em outra forma) também fica registrada
  insert into public.caixa_conferencias (petshop_id, sessao_id, fechamento, forma, esperado, contado)
  select s.petshop_id, s.id, v_n, x ->> 'forma', 0, round((x ->> 'contado')::numeric, 2)
    from jsonb_array_elements(p_contagem) x
   where (x ->> 'contado')::numeric > 0
     and not exists (select 1 from private.caixa_esperado(s.id) e2 where e2.forma = x ->> 'forma')
  on conflict (sessao_id, fechamento, forma) do nothing;
  update public.caixa_sessoes set status = 'fechado', fechado_por = auth.uid(), fechado_em = now(), fechamentos = v_n
   where id = s.id;
  return jsonb_build_object('sessao_id', s.id, 'numero', s.numero, 'fechado', true,
         'diferenca_total', case when private.pode(s.petshop_id, private.papeis_config())
                                 then (select sum(diferenca) from public.caixa_conferencias where sessao_id = s.id and fechamento = v_n) end);
end $$;

-- Reabrir: só dono e gerente, só o último fechado e sem outro aberto.
create or replace function public.caixa_reabrir(p_sessao uuid, p_motivo text)
returns public.caixa_sessoes
language plpgsql security definer set search_path = '' as $$
declare s public.caixa_sessoes;
begin
  select * into s from public.caixa_sessoes where id = p_sessao for update;
  if s.id is null then raise exception 'Caixa não encontrado' using errcode = 'P0002'; end if;
  perform private.exigir_papel(s.petshop_id, private.papeis_config());
  if s.status <> 'fechado' then raise exception 'O caixa não está fechado' using errcode = '23514'; end if;
  if nullif(trim(p_motivo), '') is null then raise exception 'Informe o motivo' using errcode = '23514'; end if;
  if private.caixa_aberto(s.petshop_id) is not null then
    raise exception 'Feche o caixa aberto antes de reabrir outro' using errcode = '23505';
  end if;
  if exists (select 1 from public.caixa_sessoes where petshop_id = s.petshop_id and numero > s.numero) then
    raise exception 'Só o último caixa pode ser reaberto' using errcode = '23514';
  end if;
  update public.caixa_sessoes
     set status = 'aberto', reaberto_por = auth.uid(), reaberto_em = now(), motivo_reabertura = trim(p_motivo),
         fechado_por = null, fechado_em = null
   where id = s.id returning * into s;
  update public.caixa_movimentos set sessao_id = s.id where petshop_id = s.petshop_id and sessao_id is null;
  return s;
end $$;

-- Resumo com valores: só dono e gerente.
create or replace function public.caixa_resumo(p_sessao uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.caixa_sessoes;
begin
  select * into s from public.caixa_sessoes where id = p_sessao;
  if s.id is null then raise exception 'Caixa não encontrado' using errcode = 'P0002'; end if;
  perform private.exigir_papel(s.petshop_id, private.papeis_config());
  return jsonb_build_object(
    'sessao', to_jsonb(s),
    'esperado', coalesce((select jsonb_agg(to_jsonb(e) order by e.forma) from private.caixa_esperado(s.id) e), '[]'::jsonb),
    'conferencias', coalesce((select jsonb_agg(to_jsonb(c) order by c.fechamento, c.forma)
                                from public.caixa_conferencias c where c.sessao_id = s.id), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------
-- 6. Contas e fiado "pelo caixa" (recriadas do 22 com p_pelo_caixa)
-- ---------------------------------------------------------------------
drop function if exists public.conta_baixar(text, uuid, text, date, numeric);
create or replace function public.conta_baixar(
  p_tipo text, p_conta uuid, p_forma text, p_data date default null, p_valor numeric default null,
  p_pelo_caixa boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_ps uuid; v_status text; v_valor numeric; v_desc text; v_pago numeric;
begin
  if p_tipo = 'pagar' then
    select petshop_id, status, valor, descricao into v_ps, v_status, v_valor, v_desc from public.contas_pagar where id = p_conta for update;
  elsif p_tipo = 'receber' then
    select petshop_id, status, valor, descricao into v_ps, v_status, v_valor, v_desc from public.contas_receber where id = p_conta for update;
  else raise exception 'Tipo deve ser pagar ou receber' using errcode = '22023'; end if;
  if v_ps is null then raise exception 'Conta não encontrada' using errcode = 'P0002'; end if;
  perform private.exigir_papel(v_ps, private.papeis_financeiro());
  if v_status <> 'aberta' then raise exception 'Só conta aberta recebe baixa' using errcode = '23514'; end if;
  v_pago := coalesce(p_valor, v_valor);
  if v_pago < 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;
  if p_pelo_caixa then
    perform private.exigir_funcionalidade(v_ps, 'administracao.caixa');
    if p_tipo = 'pagar' and p_forma = 'dinheiro' and private.caixa_aberto(v_ps) is not null
       and round(v_pago, 2) > coalesce((select esperado from private.caixa_esperado(private.caixa_aberto(v_ps)) where forma = 'dinheiro'), 0) then
      raise exception 'Pagamento acima do dinheiro disponível no caixa' using errcode = '23514';
    end if;
  end if;
  if p_tipo = 'pagar' then
    update public.contas_pagar set status = 'paga', pago_em = coalesce(p_data, current_date),
           valor_pago = v_pago, forma_pagamento = p_forma, baixado_por = auth.uid()
     where id = p_conta;
    if p_pelo_caixa and v_pago > 0 then
      perform private.caixa_registrar(v_ps, 'pagamento_conta', p_forma, v_pago, v_desc, p_conta_pagar => p_conta);
    end if;
  else
    update public.contas_receber set status = 'recebida', recebido_em = coalesce(p_data, current_date),
           valor_recebido = v_pago, forma_pagamento = p_forma, baixado_por = auth.uid()
     where id = p_conta;
    if p_pelo_caixa and v_pago > 0 then
      perform private.caixa_registrar(v_ps, 'recebimento_conta', p_forma, v_pago, v_desc, p_conta_receber => p_conta);
    end if;
  end if;
end $$;

-- Reabrir conta: se foi paga ou recebida pelo caixa, estorna o movimento.
create or replace function public.conta_reabrir(p_tipo text, p_conta uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_ps uuid; v_status text; m public.caixa_movimentos;
begin
  if p_tipo = 'pagar' then
    select petshop_id, status into v_ps, v_status from public.contas_pagar where id = p_conta for update;
  elsif p_tipo = 'receber' then
    select petshop_id, status into v_ps, v_status from public.contas_receber where id = p_conta for update;
  else raise exception 'Tipo deve ser pagar ou receber' using errcode = '22023'; end if;
  if v_ps is null then raise exception 'Conta não encontrada' using errcode = 'P0002'; end if;
  perform private.exigir_papel(v_ps, private.papeis_financeiro());
  if v_status = 'aberta' then raise exception 'A conta já está aberta' using errcode = '23514'; end if;
  for m in select * from public.caixa_movimentos cm
            where (cm.conta_pagar_id = p_conta or cm.conta_receber_id = p_conta) and cm.tipo <> 'estorno'
              and not exists (select 1 from public.caixa_movimentos e where e.estorno_de_id = cm.id)
  loop
    perform private.caixa_registrar(v_ps, 'estorno', m.forma, m.valor, 'Estorno: ' || coalesce(m.descricao, m.tipo),
                                    p_conta_pagar => m.conta_pagar_id, p_conta_receber => m.conta_receber_id,
                                    p_estorno_de => m.id,
                                    p_sentido => case m.sentido when 'entrada' then 'saida' else 'entrada' end);
  end loop;
  if p_tipo = 'pagar' then
    update public.contas_pagar set status = 'aberta', pago_em = null, valor_pago = null, forma_pagamento = null,
           motivo = null, baixado_por = null where id = p_conta;
  else
    update public.contas_receber set status = 'aberta', recebido_em = null, valor_recebido = null, forma_pagamento = null,
           motivo = null, baixado_por = null where id = p_conta;
  end if;
end $$;

-- Fiado recebido depois: entra no caixa só pelo caixa.
drop function if exists public.receber_agendamento(uuid, text, numeric);
create or replace function public.receber_agendamento(p_agendamento uuid, p_forma text, p_valor numeric,
                                                      p_pelo_caixa boolean default false)
returns public.agendamentos
language plpgsql security definer set search_path = '' as $$
declare
  a public.agendamentos;
  v_pago numeric;
begin
  select * into a from public.agendamentos where id = p_agendamento for update;
  if a.id is null then raise exception 'Agendamento não encontrado' using errcode = 'P0002'; end if;
  perform private.exigir_papel(a.petshop_id, private.papeis_financeiro());
  perform private.exigir_funcionalidade(a.petshop_id, 'administracao.contas_receber');
  if p_pelo_caixa then perform private.exigir_funcionalidade(a.petshop_id, 'administracao.caixa'); end if;
  if a.status <> 'entregue' then raise exception 'Só atendimento entregue tem conta a receber' using errcode = '23514'; end if;
  select coalesce(sum(valor), 0) into v_pago from public.pagamentos where agendamento_id = a.id;
  if p_valor is null or p_valor <= 0 or p_valor > a.valor_total - v_pago then
    raise exception 'Valor inválido: saldo a receber é R$ %', a.valor_total - v_pago using errcode = '23514';
  end if;
  perform set_config('petcare.pagamento_fora_caixa', case when p_pelo_caixa then 'off' else 'on' end, true);
  insert into public.pagamentos (petshop_id, agendamento_id, forma, valor, registrado_por)
  values (a.petshop_id, a.id, p_forma, p_valor, auth.uid());
  perform set_config('petcare.pagamento_fora_caixa', 'off', true);
  v_pago := v_pago + p_valor;
  update public.agendamentos
     set pagamento_status = case when v_pago >= valor_total and valor_total > 0 then 'pago'
                                 when v_pago > 0 then 'parcial' else pagamento_status end
   where id = a.id returning * into a;
  return a;
end $$;

-- ---------------------------------------------------------------------
-- 7. RLS e permissões
-- ---------------------------------------------------------------------
-- Sessões: os papéis do caixa veem a sessão (sem valores além do fundo que digitaram).
-- Movimentos e conferências: só dono e gerente (fechamento cego).
do $$
declare r record; pol text; e text;
begin
  for r in select * from (values
      ('caixa_sessoes',      '(select private.eh_super_admin()) or petshop_id in (select private.petshops_com_papel(private.papeis_caixa()))'),
      ('caixa_movimentos',   private.expr_acesso('config')),
      ('caixa_conferencias', private.expr_acesso('config'))
    ) v(tabela, ler)
  loop
    execute format('alter table public.%I enable row level security', r.tabela);
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = r.tabela loop
      execute format('drop policy %I on public.%I', pol, r.tabela);
    end loop;
    execute format('create policy %I on public.%I for select to authenticated using (%s)', r.tabela || '_ler', r.tabela, r.ler);
    execute format('revoke all on public.%I from anon, authenticated', r.tabela);
    execute format('grant select on public.%I to authenticated', r.tabela);
    execute format('grant all on public.%I to service_role', r.tabela);
  end loop;
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'public' and p.proname in ('caixa_situacao','caixa_categorias','caixa_abrir','caixa_movimentar','caixa_despesa','caixa_fechar',
                                                   'caixa_reabrir','caixa_resumo','conta_baixar','conta_reabrir','receber_agendamento'))
        or (n.nspname = 'private' and p.proname in ('papeis_caixa','caixa_aberto','caixa_esperado','caixa_registrar','pagamentos_para_caixa'))
  loop
    execute format('revoke all on function %s from public, anon', f.assinatura);
    execute format('grant execute on function %s to authenticated, service_role', f.assinatura);
  end loop;
end $$;
revoke execute on function private.caixa_registrar(uuid, text, text, numeric, text, uuid, uuid, uuid, uuid, text) from authenticated;

select 'Arquivo 24 aplicado: caixa do dia com livro gravado no momento e fechamento cego.' as resultado;

commit;
