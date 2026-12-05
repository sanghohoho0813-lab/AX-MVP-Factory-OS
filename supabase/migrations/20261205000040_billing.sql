-- =====================================================================
-- D-749 SALE-3 구독 결제(토스페이먼츠 카드 자동결제) — 운영 미적용(대표 승인 뒤 SQL Editor 에서)
--
-- 대표(2026-12-05): "결제시스템부터 붙여 보자 · 무료로 쓸 수 있는 기간도 정하고"
--   → 무료 7일 · 토스페이먼츠 카드 자동결제 · 기간이 끝나면 읽기만 · 기본 월 39,000원
--
-- 하는 일(추가만 · 기본은 모두 꺼짐):
--   1) billing_config(한 줄) — 결제 받기(enabled) · 기간이 끝난 고객은 읽기만(enforce) · 월 요금 · 결제 기간 AI 월 한도 · 서버 비밀값 해시
--   2) billing_customers — 사람마다 결제 손님 번호(추측할 수 없는 64자) · 결제 키(카드 번호가 아님 · 앱은 못 읽음) · 가린 카드 번호 · 상태 · 해지 예약
--   3) billing_payments — 결제 한 번 = 한 줄(주문 번호 하나 = 한 번 · 지우지 않음 · 계정을 지워도 거래 기록은 남는다)
--   4) 이용 기간은 원래 자리(ai_entitlements.active_until · 0022) 하나 — 결제하면 그 날짜에서 한 달 늘린다(남은 무료 기간은 뒤에 붙음)
--   5) 기간이 끝난 구독 고객 작업공간 = 읽기만 — 대표가 enforce 를 켰을 때만 · 고객 자료 표마다 RESTRICTIVE 쓰기 정책(읽기 · 내려받기는 그대로)
--   6) 무료 기간 14일 → 7일(대표가 바꾸지 않은 기본값일 때만 · 설정 › 작업공간에서 언제든 바꾼다)
--
-- 카드 번호 · 유효기간 · 비밀번호는 우리 DB 에 오지 않는다(토스 결제창이 받는다). 결제 키 · 토스 비밀 키는 서버만 쓴다.
-- 서버는 service_role 을 쓰지 않는다 — 서버 비밀값(BILLING_SERVER_SECRET)을 함수 인자로 보내고 DB 가 sha256 해시로 맞춘다(0022 · 0037 과 같은 길).
-- 대표 · 내부 팀장(os_access.audience = internal)은 결제 · 읽기만과 상관없다.
-- 표 · 열 · 자료 삭제 없음. 함수는 새 이름만. 여러 번 실행해도 같다.
-- 선행: 0019 · 0022 · 0024 · 0028(없으면 아무것도 바꾸지 않고 멈춘다).
-- 되돌리기: supabase/manual/rollback_0040.sql(함수 권한 거둠 · 읽기만 정책만 뺌 · 결제 기록 · 이용 기간은 그대로)
-- =====================================================================
begin;

do $$
begin
  if to_regclass('public.os_access') is null or to_regclass('public.ai_entitlements') is null or to_regclass('public.self_signup_policy') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'os_access' and column_name = 'audience') then
    raise exception '0019 · 0022 · 0024 · 0028 을 먼저 실행하세요. 0040 은 아무것도 바꾸지 않았습니다.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1) 결제 설정 — 한 줄 · 기본 꺼짐
-- ---------------------------------------------------------------------
create table if not exists public.billing_config (
  id            integer primary key default 1 check (id = 1),
  enabled       boolean not null default false,
  enforce       boolean not null default false,
  price_krw     integer not null default 39000 check (price_krw between 100 and 10000000),
  plan_name     text not null default '기본' check (char_length(btrim(plan_name)) between 1 and 20),
  monthly_units integer check (monthly_units is null or monthly_units between 0 and 1000000),
  secret_hash   bytea check (secret_hash is null or octet_length(secret_hash) = 32),
  updated_at    timestamptz not null default now(),
  updated_by    uuid
);
comment on table public.billing_config is
  'D-749 구독 결제 설정(한 줄). enabled = 고객이 카드를 등록하고 결제할 수 있음 · enforce = 기간이 끝난 구독 고객 작업공간은 읽기만. 기본 둘 다 꺼짐. 앱은 함수로만(대표만 바꿈) · 서버 비밀값 해시는 SQL Editor 에서만.';
insert into public.billing_config (id) values (1) on conflict (id) do nothing;
alter table public.billing_config enable row level security;
revoke all on public.billing_config from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) 결제 손님 — 사람마다 한 줄
-- ---------------------------------------------------------------------
create table if not exists public.billing_customers (
  user_id              uuid primary key references auth.users (id) on delete cascade,
  customer_key         text not null unique
                         default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
                         check (customer_key ~ '^[A-Za-z0-9_=.@-]{22,255}$'),
  billing_key          text check (billing_key is null or char_length(billing_key) between 1 and 200),
  card_label           text not null default '' check (char_length(card_label) <= 60),
  card_at              timestamptz,
  status               text not null default 'none' check (status in ('none', 'active', 'canceled', 'past_due')),
  cancel_at_period_end boolean not null default false,
  fail_count           integer not null default 0 check (fail_count between 0 and 1000),
  last_error           text not null default '' check (char_length(last_error) <= 80),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
comment on table public.billing_customers is
  'D-749 결제 손님(사람마다). customer_key = 토스에 보내는 손님 번호(추측 불가) · billing_key = 토스 결제 키(카드 번호 아님 · 토스 비밀 키 없이는 못 씀) · 앱은 직접 읽기 · 쓰기 0(함수로만).';
alter table public.billing_customers enable row level security;
revoke all on public.billing_customers from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) 결제 기록 — 한 번 = 한 줄 · 지우지 않음(사용자 id 는 외래 키 없이 — 계정을 지워도 거래 기록은 남는다)
-- ---------------------------------------------------------------------
create table if not exists public.billing_payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null,
  order_id     text not null unique check (order_id ~ '^[A-Za-z0-9_=-]{6,64}$'),
  kind         text not null check (kind in ('first', 'renew')),
  amount       integer not null check (amount between 0 and 10000000),
  status       text not null check (status in ('pending', 'done', 'failed')),
  payment_key  text check (payment_key is null or char_length(payment_key) <= 200),
  approved_at  timestamptz,
  period_start timestamptz,
  period_end   timestamptz,
  receipt_url  text check (receipt_url is null or (receipt_url ~ '^https://' and char_length(receipt_url) <= 500)),
  fail_code    text not null default '' check (char_length(fail_code) <= 80),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table public.billing_payments is
  'D-749 결제 기록(한 번 = 한 줄 · pending → done/failed). 주문 번호가 같으면 두 번 결제하지 않는다. 앱은 직접 읽기 · 쓰기 0(billing_state 가 내 것만 · 결제 키 빼고).';
create index if not exists billing_payments_user_idx on public.billing_payments (user_id, created_at desc);
alter table public.billing_payments enable row level security;
revoke all on public.billing_payments from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) 안쪽 도우미 — 앱이 직접 부르지 못한다
-- ---------------------------------------------------------------------
create or replace function public.billing_secret_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_secret is not null and char_length(p_secret) >= 24
     and exists (select 1 from public.billing_config c where c.id = 1 and c.secret_hash is not null and c.secret_hash = sha256(convert_to(p_secret, 'UTF8')));
$$;
revoke all on function public.billing_secret_ok(text) from public, anon, authenticated;

create or replace function public.billing_is_customer(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.os_access a where a.user_id = p_user and a.audience = 'customer');
$$;
revoke all on function public.billing_is_customer(uuid) from public, anon, authenticated;

-- 이번에 결제할 것 — 이용 기간이 남았으면 그 끝에서, 끝났으면 지금부터 한 달.
--   (두 번 결제 막기는 billing_server_begin 이 한다 — 사람마다 줄을 잠그고 '확인 중(pending)' 결제가 있으면 새로 시작하지 않는다)
create or replace function public.billing_plan_row(p_user uuid, p_kind text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cfg public.billing_config;
  b public.billing_customers;
  v_until timestamptz;
  s timestamptz;
  v_email text;
  v_name text;
begin
  select * into cfg from public.billing_config where id = 1;
  select * into b from public.billing_customers where user_id = p_user;
  if b.user_id is null or b.billing_key is null then
    return null;
  end if;
  select e.active_until into v_until from public.ai_entitlements e where e.user_id = p_user;
  s := greatest(now(), coalesce(v_until, now()));
  select u.email, coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), '') into v_email, v_name from auth.users u where u.id = p_user;
  -- 토스는 이름 · 이메일을 100자까지 받는다(넘으면 그 사람 결제가 늘 거절된다) · 한 달은 한국 날짜로 센다
  return jsonb_build_object(
    'userId', p_user, 'customerKey', b.customer_key, 'billingKey', b.billing_key,
    'amount', cfg.price_krw, 'orderName', left(btrim(cfg.plan_name) || ' 요금제 1개월', 100),
    'email', left(coalesce(v_email, ''), 100), 'name', left(coalesce(v_name, ''), 100), 'kind', p_kind,
    'periodStart', s, 'periodEnd', ((s at time zone 'Asia/Seoul') + interval '1 month') at time zone 'Asia/Seoul'
  );
end;
$$;
revoke all on function public.billing_plan_row(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) 읽기만 — 기간이 끝난 구독 고객 작업공간(대표가 enforce 를 켰을 때만)
-- ---------------------------------------------------------------------
create or replace function public.billing_locked_workspaces()
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not coalesce((select c.enforce from public.billing_config c where c.id = 1), false) then '{}'::uuid[]
    else coalesce((
      select array_agg(w.id)
      from public.workspaces w
      join public.os_access a on a.user_id = w.owner_id and a.audience = 'customer'
      left join public.ai_entitlements e on e.user_id = w.owner_id
      where (e.active_until is null or e.active_until <= now())
        -- 부른 사람이 구성원인 작업공간만(남의 고객 작업공간 번호를 알려 주지 않는다 · 문 계산도 작게)
        and exists (select 1 from public.workspace_members m where m.workspace_id = w.id and m.user_id = auth.uid())
    ), '{}'::uuid[])
  end;
$$;
revoke all on function public.billing_locked_workspaces() from public, anon;
grant execute on function public.billing_locked_workspaces() to authenticated;

-- 고객 자료 표마다 쓰기(넣기 · 고치기 · 지우기) 막기 — 읽기는 그대로.
--   문(RLS)이 아니라 트리거로 막는다: 문은 고치기 · 지우기를 '0줄' 로 조용히 넘겨 화면이 '저장됐어요' · '누가 먼저 고쳤어요' 로 잘못 알린다.
--   트리거는 분명한 오류(42501 billing_locked)를 내고, 보안 정의 함수(올리기 링크 · 상담 신청 링크 · 보고서 발행 · 추천)를 거친 쓰기도 막는다.
--   부른 사람이 그 작업공간 구성원일 때만 막는다 — 로그인 없는 손님(상담 신청 · 서류 올리기) · 고객의 고객(My MIRAE) · 서버는 그대로.
--   빼는 표(읽기만이어도 쓸 수 있어야 하거나 고객 자료가 아닌 것): 구성원 · 초대 · 화면 설정 · AI 장부 · AI 권한 · 등급 · 문의하기 ·
--   허락 기록 · 상담신청 받는 곳 · 가입 기록 · 가입 결정 기록 · 감사 기록 · 대표의 중앙 성장관리(growth_*)
--   0040 뒤에 workspace_id 가 있는 새 표를 만들면 그 표에도 이 트리거를 단다(qa:db test-0040 D4b 가 빠진 표를 잡는다).
create or replace function public.billing_lock_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  locked uuid[];
begin
  if not coalesce((select c.enforce from public.billing_config c where c.id = 1), false) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  locked := public.billing_locked_workspaces();
  if cardinality(locked) > 0 and (
       (tg_op <> 'DELETE' and new.workspace_id = any (locked))
    or (tg_op <> 'INSERT' and old.workspace_id = any (locked))) then
    raise exception 'billing_locked' using errcode = '42501', hint = '이용 기간이 끝나 읽기만 돼요 — 결제하면 바로 다시 써요.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.billing_lock_guard() from public, anon, authenticated;

do $$
declare t text;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'workspace_id'
      and c.table_name not like 'growth\_%'
      and c.table_name not in (
        'workspace_members', 'workspace_invites', 'ui_preferences', 'ai_usage_ledger', 'ai_usage_config', 'ai_entitlements',
        'os_access', 'support_messages', 'workspace_view_grants', 'workspace_view_requests', 'workspace_view_always',
        'customer_intake_routing', 'self_signup_accounts', 'signup_decisions', 'audit_events')
    order by 1
  loop
    -- 예전 시험 판(문)으로 넣은 DB 를 위해 — 운영에는 없다
    execute format('drop policy if exists %I on public.%I', 'zz Billing read-only insert', t);
    execute format('drop policy if exists %I on public.%I', 'zz Billing read-only update', t);
    execute format('drop policy if exists %I on public.%I', 'zz Billing read-only delete', t);
    execute format('drop trigger if exists zz_billing_read_only on public.%I', t);
    execute format('create trigger zz_billing_read_only before insert or update or delete on public.%I for each row execute function public.billing_lock_guard()', t);
  end loop;
end $$;

-- 업체 서류 파일 — 올리기 · 바꾸기 · 지우기만 막는다(내려받기 · 미리보기는 그대로 · 첫 폴더 = 작업공간 id)
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "zz Billing read-only files insert" on storage.objects';
    execute 'drop policy if exists "zz Billing read-only files update" on storage.objects';
    execute 'drop policy if exists "zz Billing read-only files delete" on storage.objects';
    execute $p$create policy "zz Billing read-only files insert" on storage.objects as restrictive for insert to authenticated
      with check (bucket_id <> 'client-documents' or not (coalesce((storage.foldername(name))[1], '') = any ((select public.billing_locked_workspaces())::text[])))$p$;
    execute $p$create policy "zz Billing read-only files update" on storage.objects as restrictive for update to authenticated
      using (bucket_id <> 'client-documents' or not (coalesce((storage.foldername(name))[1], '') = any ((select public.billing_locked_workspaces())::text[])))
      with check (bucket_id <> 'client-documents' or not (coalesce((storage.foldername(name))[1], '') = any ((select public.billing_locked_workspaces())::text[])))$p$;
    execute $p$create policy "zz Billing read-only files delete" on storage.objects as restrictive for delete to authenticated
      using (bucket_id <> 'client-documents' or not (coalesce((storage.foldername(name))[1], '') = any ((select public.billing_locked_workspaces())::text[])))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 6) 앱(로그인한 사람)이 부르는 함수
-- ---------------------------------------------------------------------
-- 내 요금제 · 결제 상태 — 구독 고객이 아니면 required = false 만
create or replace function public.billing_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  cfg public.billing_config;
  e public.ai_entitlements;
  b public.billing_customers;
  v_trial integer;
  v_active boolean;
begin
  if uid is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into cfg from public.billing_config where id = 1;
  if not public.billing_is_customer(uid) then
    return jsonb_build_object('required', false, 'enabled', cfg.enabled, 'enforce', cfg.enforce);
  end if;
  select p.trial_days into v_trial from public.self_signup_policy p where p.id = 1;
  select * into e from public.ai_entitlements where user_id = uid;
  select * into b from public.billing_customers where user_id = uid;
  v_active := coalesce(e.active_until > now(), false);
  return jsonb_build_object(
    'required', true,
    'enabled', cfg.enabled,
    'enforce', cfg.enforce,
    'price', cfg.price_krw,
    'planName', btrim(cfg.plan_name),
    'trialDays', coalesce(v_trial, 7),
    'plan', coalesce(e.plan, 'none'),
    'activeUntil', e.active_until,
    'active', v_active,
    'locked', cfg.enforce and not v_active,
    'status', coalesce(b.status, 'none'),
    'hasCard', b.billing_key is not null,
    'card', coalesce(b.card_label, ''),
    'cancelAtPeriodEnd', coalesce(b.cancel_at_period_end, false),
    'lastError', coalesce(b.last_error, ''),
    'pending', exists (select 1 from public.billing_payments x where x.user_id = uid and x.status = 'pending'),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'at', coalesce(p.approved_at, p.created_at), 'amount', p.amount, 'status', p.status, 'kind', p.kind,
               'periodEnd', p.period_end, 'receipt', p.receipt_url) order by p.created_at desc)
      from (select * from public.billing_payments x where x.user_id = uid order by x.created_at desc limit 12) p
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.billing_state() from public, anon;
grant execute on function public.billing_state() to authenticated;

-- 카드 등록을 열기 전 — 손님 번호(토스 결제창에 넣는 값). 구독 고객 · 결제 켜짐일 때만.
create or replace function public.billing_prepare()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  cfg public.billing_config;
  v_key text;
  v_email text;
  v_name text;
begin
  if uid is null or not public.billing_is_customer(uid) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into cfg from public.billing_config where id = 1;
  if not cfg.enabled then
    raise exception 'billing_off' using errcode = '55000';
  end if;
  insert into public.billing_customers (user_id) values (uid) on conflict (user_id) do nothing;
  select customer_key into v_key from public.billing_customers where user_id = uid;
  select u.email, coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), '') into v_email, v_name from auth.users u where u.id = uid;
  return jsonb_build_object('userId', uid, 'customerKey', v_key, 'email', coalesce(v_email, ''), 'name', coalesce(v_name, ''),
                            'price', cfg.price_krw, 'planName', btrim(cfg.plan_name));
end;
$$;
revoke all on function public.billing_prepare() from public, anon;
grant execute on function public.billing_prepare() to authenticated;

-- 해지 예약 · 해지 취소(내 것만) — 해지해도 지금 기간 끝까지 쓴다 · 다음 결제만 멈춘다 · 자료는 그대로
create or replace function public.billing_set_cancel(p_cancel boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.billing_is_customer(uid) or p_cancel is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.billing_customers
     set cancel_at_period_end = p_cancel,
         status = case
                    when p_cancel and status in ('active', 'past_due') then 'canceled'
                    when not p_cancel and status = 'canceled' and billing_key is not null then 'active'
                    else status
                  end,
         updated_at = now()
   where user_id = uid;
  if not found then
    raise exception 'no_billing' using errcode = 'P0002';
  end if;
  return public.billing_state();
end;
$$;
revoke all on function public.billing_set_cancel(boolean) from public, anon;
grant execute on function public.billing_set_cancel(boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 7) 서버(api/billing.js)가 부르는 함수 — anon 키 + 서버 비밀값(DB 가 해시로 확인). 사람 로그인으로는 비밀값 없이 못 쓴다.
-- ---------------------------------------------------------------------
-- 토스가 내준 결제 키 저장 — 손님 번호가 그 사람 것일 때만. 지금 결제가 필요한지(charge)를 같이 알려 준다.
create or replace function public.billing_server_card(p_secret text, p_user uuid, p_customer_key text, p_billing_key text, p_card_label text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.billing_customers;
  v_until timestamptz;
begin
  if not public.billing_secret_ok(p_secret) then
    raise exception 'bad_secret' using errcode = '42501';
  end if;
  if p_user is null or not public.billing_is_customer(p_user) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_billing_key is null or char_length(p_billing_key) not between 1 and 200 then
    raise exception 'bad_input' using errcode = '22023';
  end if;
  update public.billing_customers
     set billing_key = p_billing_key,
         card_label = left(coalesce(btrim(p_card_label), ''), 60),
         card_at = now(),
         last_error = '',
         updated_at = now()
   where user_id = p_user and customer_key = p_customer_key
  returning * into b;
  if b.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select e.active_until into v_until from public.ai_entitlements e where e.user_id = p_user;
  return jsonb_build_object('charge', b.status <> 'active' and not (b.status = 'canceled' and coalesce(v_until > now(), false))
                                      or v_until is null or v_until <= now());
end;
$$;
revoke all on function public.billing_server_card(text, uuid, text, text, text) from public;
grant execute on function public.billing_server_card(text, uuid, text, text, text) to anon, authenticated;

-- 결제 시작 — 사람마다 줄을 잠그고(동시에 두 번 와도 한 줄씩) · 확인 중 결제가 있으면 새로 시작하지 않는다 · 새 주문 번호를 먼저 적는다(pending).
--   주문 번호 = 'ax' + 손님 번호 앞 16자 + 한국 시각(초) + 종류(f 첫 결제 · r 정기) + 실패 횟수 + 무작위 6자 — 시도마다 새 번호(토스는 같은 번호를 두 번 받지 않는다)
create or replace function public.billing_server_begin(p_secret text, p_user uuid, p_kind text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  cfg public.billing_config;
  b public.billing_customers;
  v_until timestamptz;
  plan jsonb;
  old public.billing_payments;
begin
  if not public.billing_secret_ok(p_secret) then
    raise exception 'bad_secret' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('first', 'renew') then
    raise exception 'bad_input' using errcode = '22023';
  end if;
  if p_user is null or not public.billing_is_customer(p_user) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into cfg from public.billing_config where id = 1;
  if not cfg.enabled then
    raise exception 'billing_off' using errcode = '55000';
  end if;
  -- 사람마다 한 줄씩 — 같은 사람의 결제 시작이 동시에 와도 차례로(두 번째는 첫 번째의 pending 을 본다)
  select * into b from public.billing_customers where user_id = p_user for update;
  select e.active_until into v_until from public.ai_entitlements e where e.user_id = p_user;
  if b.user_id is null or b.billing_key is null then
    raise exception 'no_card' using errcode = 'P0002';
  end if;
  -- 확인 중(pending) 결제가 있으면 먼저 — 토스를 다시 부르지 않게 그 번호만 알려 준다(서버가 2분 뒤 주문 번호로 확인).
  --   '이미 결제됨 · 아직 차례 아님' 보다 앞에 둔다: 결과를 모르는 결제는 차례와 상관없이 꼭 정리돼야 한다.
  select * into old from public.billing_payments where user_id = p_user and status = 'pending' order by created_at desc limit 1;
  if old.id is not null then
    return jsonb_build_object('state', 'pending', 'orderId', old.order_id, 'ageSeconds', extract(epoch from clock_timestamp() - old.created_at)::int,
                              'amount', old.amount, 'activeUntil', v_until);
  end if;
  if p_kind = 'first' and b.status in ('active', 'canceled') and coalesce(v_until > now(), false) then
    return jsonb_build_object('state', 'not_needed', 'activeUntil', v_until);
  end if;
  -- 정기 결제 차례 — 기간 끝 3일 전부터(예약이 하루 한 번이어도 끊기지 않게 · 기간은 지금 끝에서 이어 붙어 날이 줄지 않는다).
  --   실패한 뒤에는 20시간 지나서 다시(같은 날 세 번 눌러 기회를 다 쓰지 않게 · 성공하면 실패 횟수가 0 이 되어 이 조건도 풀린다).
  if p_kind = 'renew' and (b.status not in ('active', 'past_due') or b.cancel_at_period_end or b.fail_count >= 3
                           or coalesce(v_until > now() + interval '3 days', false)
                           or b.fail_count > 0 and exists (select 1 from public.billing_payments x where x.user_id = p_user and x.status = 'failed'
                                        and x.fail_code not in ('NOT_FOUND_AFTER_WAIT', 'SERVER_CONFIG')
                                        and x.created_at > now() - interval '20 hours')) then
    return jsonb_build_object('state', 'not_due', 'activeUntil', v_until);
  end if;
  plan := public.billing_plan_row(p_user, p_kind);
  plan := plan || jsonb_build_object('orderId',
    'ax' || left(b.customer_key, 16) || '-' || to_char(clock_timestamp() at time zone 'Asia/Seoul', 'YYMMDDHH24MISS') || '-'
    || left(p_kind, 1) || b.fail_count::text || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  insert into public.billing_payments (user_id, order_id, kind, amount, status, period_start, period_end)
  values (p_user, plan ->> 'orderId', p_kind, (plan ->> 'amount')::int, 'pending', (plan ->> 'periodStart')::timestamptz, (plan ->> 'periodEnd')::timestamptz)
  on conflict (order_id) do nothing;
  if not found then
    return jsonb_build_object('state', 'pending', 'orderId', plan ->> 'orderId', 'ageSeconds', 0, 'activeUntil', v_until);
  end if;
  return plan || jsonb_build_object('state', 'ok');
end;
$$;
revoke all on function public.billing_server_begin(text, uuid, text) from public;
grant execute on function public.billing_server_begin(text, uuid, text) to anon, authenticated;

-- 결제 끝 — 성공이면 이용 기간을 늘리고(남은 기간 뒤에 한 달) · 실패면 실패 횟수만. 두 번 와도 한 번만.
create or replace function public.billing_server_finish(p_secret text, p_user uuid, p_order_id text, p_ok boolean, p_payment_key text, p_approved_at timestamptz, p_receipt_url text, p_fail_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  cfg public.billing_config;
  p public.billing_payments;
  v_until timestamptz;
begin
  if not public.billing_secret_ok(p_secret) then
    raise exception 'bad_secret' using errcode = '42501';
  end if;
  select * into p from public.billing_payments where order_id = p_order_id and user_id = p_user for update;
  if p.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'pending' then
    select e.active_until into v_until from public.ai_entitlements e where e.user_id = p_user;
    return jsonb_build_object('state', p.status, 'activeUntil', v_until);
  end if;
  select * into cfg from public.billing_config where id = 1;
  if coalesce(p_ok, false) then
    update public.billing_payments
       set status = 'done', payment_key = left(p_payment_key, 200), approved_at = coalesce(p_approved_at, now()),
           receipt_url = case when p_receipt_url ~ '^https://' and char_length(p_receipt_url) <= 500 then p_receipt_url end,
           fail_code = '', updated_at = now()
     where id = p.id;
    insert into public.ai_entitlements (user_id, kind, plan, marketing, monthly_units, active_until, note)
    values (p_user, 'customer', 'basic', true, coalesce(cfg.monthly_units, 100), p.period_end, '구독 결제')
    on conflict (user_id) do update
      set kind = 'customer', plan = 'basic', marketing = true,
          monthly_units = coalesce(cfg.monthly_units, public.ai_entitlements.monthly_units, 100),
          active_until = greatest(coalesce(public.ai_entitlements.active_until, '-infinity'::timestamptz), excluded.active_until),
          note = '구독 결제', updated_at = now();
    update public.billing_customers
       set status = case when p.kind = 'renew' and cancel_at_period_end then 'canceled' else 'active' end,
           cancel_at_period_end = case when p.kind = 'first' then false else cancel_at_period_end end,
           fail_count = 0, last_error = '', updated_at = now()
     where user_id = p_user;
  else
    update public.billing_payments
       set status = 'failed', fail_code = left(coalesce(p_fail_code, ''), 80), updated_at = now()
     where id = p.id;
    -- 결제가 일어나지 않은 것(토스에 주문이 없음 · 우리 서버 키 문제)은 카드 실패가 아니다 — 실패 횟수 · 상태는 그대로
    if coalesce(p_fail_code, '') in ('NOT_FOUND_AFTER_WAIT', 'SERVER_CONFIG') then
      select e.active_until into v_until from public.ai_entitlements e where e.user_id = p_user;
      return jsonb_build_object('state', 'failed', 'counted', false, 'activeUntil', v_until);
    end if;
    update public.billing_customers
       set fail_count = fail_count + 1, last_error = left(coalesce(p_fail_code, ''), 80),
           status = case when p.kind = 'renew' then 'past_due' else status end,
           updated_at = now()
     where user_id = p_user;
  end if;
  select e.active_until into v_until from public.ai_entitlements e where e.user_id = p_user;
  return jsonb_build_object('state', case when coalesce(p_ok, false) then 'done' else 'failed' end, 'activeUntil', v_until);
end;
$$;
revoke all on function public.billing_server_finish(text, uuid, text, boolean, text, timestamptz, text, text) from public;
grant execute on function public.billing_server_finish(text, uuid, text, boolean, text, timestamptz, text, text) to anon, authenticated;

-- 정기 결제 차례 — (1) 기간 끝이 3일 안으로 다가온(또는 지난) 자동결제 고객(해지 예약 · 실패 3번 · 실패 20시간 안은 빼고)
--                  (2) 결과를 모르는 결제가 2분 넘게 남은 사람(무료 기간 첫 결제 · 해지 예약한 사람도 — 주문 번호로 정리)
create or replace function public.billing_server_due(p_secret text, p_limit integer default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.billing_secret_ok(p_secret) then
    raise exception 'bad_secret' using errcode = '42501';
  end if;
  if not coalesce((select c.enabled from public.billing_config c where c.id = 1), false) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(x.user_id order by x.active_until)
    from (
      select b.user_id, e.active_until
      from public.billing_customers b
      join public.os_access a on a.user_id = b.user_id and a.audience = 'customer'
      left join public.ai_entitlements e on e.user_id = b.user_id
      where (b.billing_key is not null and b.status in ('active', 'past_due') and not b.cancel_at_period_end and b.fail_count < 3
             and (e.active_until is null or e.active_until <= now() + interval '3 days')
             and (b.fail_count = 0 or not exists (select 1 from public.billing_payments x where x.user_id = b.user_id and x.status = 'failed'
                               and x.fail_code not in ('NOT_FOUND_AFTER_WAIT', 'SERVER_CONFIG')
                               and x.created_at > now() - interval '20 hours')))
         or exists (select 1 from public.billing_payments x where x.user_id = b.user_id and x.status = 'pending'
                      and x.created_at < now() - interval '2 minutes')
      order by e.active_until nulls first
      limit greatest(1, least(coalesce(p_limit, 20), 200))
    ) x
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.billing_server_due(text, integer) from public;
grant execute on function public.billing_server_due(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 8) 대표(등급 full) — 설정 › 작업공간 '요금제 · 결제' 칸
-- ---------------------------------------------------------------------
create or replace function public.billing_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  cfg public.billing_config;
begin
  if uid is null or not exists (select 1 from public.os_access a where a.user_id = uid and a.tier = 'full') then
    return jsonb_build_object('role', 'none');
  end if;
  select * into cfg from public.billing_config where id = 1;
  return jsonb_build_object(
    'role', 'owner',
    'config', jsonb_build_object('enabled', cfg.enabled, 'enforce', cfg.enforce, 'price', cfg.price_krw, 'planName', btrim(cfg.plan_name),
                                 'monthlyUnits', cfg.monthly_units, 'secretSet', cfg.secret_hash is not null, 'updatedAt', cfg.updated_at),
    'trialDays', (select p.trial_days from public.self_signup_policy p where p.id = 1),
    'customers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'email', u.email,
               'name', coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), ''),
               'status', coalesce(b.status, 'none'),
               'plan', coalesce(e.plan, 'none'),
               'activeUntil', e.active_until,
               'card', coalesce(b.card_label, ''),
               'cancelAtPeriodEnd', coalesce(b.cancel_at_period_end, false),
               'failCount', coalesce(b.fail_count, 0),
               'lastError', coalesce(b.last_error, ''),
               'pending', exists (select 1 from public.billing_payments x where x.user_id = a.user_id and x.status = 'pending'),
               'lastPaidAt', (select max(x.approved_at) from public.billing_payments x where x.user_id = a.user_id and x.status = 'done'),
               'paidTotal', coalesce((select sum(x.amount) from public.billing_payments x where x.user_id = a.user_id and x.status = 'done'), 0))
             order by e.active_until nulls first, u.email)
      from public.os_access a
      join auth.users u on u.id = a.user_id
      left join public.ai_entitlements e on e.user_id = a.user_id
      left join public.billing_customers b on b.user_id = a.user_id
      where a.audience = 'customer'
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.billing_admin() from public, anon;
grant execute on function public.billing_admin() to authenticated;

create or replace function public.billing_admin_save(p_enabled boolean, p_enforce boolean, p_price integer, p_monthly_units integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.os_access a where a.user_id = uid and a.tier = 'full') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_enabled is null or p_enforce is null or p_price is null or p_price not between 100 and 10000000
     or (p_monthly_units is not null and p_monthly_units not between 0 and 1000000) then
    raise exception 'bad_input' using errcode = '22023';
  end if;
  update public.billing_config
     -- 결제 받기가 꺼져 있으면 읽기만도 꺼진다 — 결제할 길이 없는데 잠그지 않는다
     set enabled = p_enabled, enforce = p_enforce and p_enabled, price_krw = p_price, monthly_units = p_monthly_units,
         updated_at = now(), updated_by = uid
   where id = 1;
  return public.billing_admin();
end;
$$;
revoke all on function public.billing_admin_save(boolean, boolean, integer, integer) from public, anon;
grant execute on function public.billing_admin_save(boolean, boolean, integer, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 9) 무료 기간 14일 → 7일(대표가 바꾸지 않은 기본값일 때만)
-- ---------------------------------------------------------------------
update public.self_signup_policy set trial_days = 7, updated_at = now() where id = 1 and trial_days = 14;
alter table public.self_signup_policy alter column trial_days set default 7;

commit;
