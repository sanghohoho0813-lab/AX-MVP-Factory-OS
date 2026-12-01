-- =====================================================================
-- 🚨 운영 DB — 0037 ~ 0039 세 개를 한 번에 넣는 묶음(D-704 · D-706 · 대표 승인 뒤에만 · 실행은 대표)
--
-- 이 파일은 `node scripts/make-ops-bundle.mjs` 가 만든다. 손으로 고치지 않는다(세 마이그레이션 원문 그대로 · 차례대로).
-- 사용: Supabase SQL Editor 에 이 파일을 **통째로** 붙여 넣고 실행 → 맨 아래 결과 표 세 줄이 모두 `들어감`.
-- 전부 또는 전무: 한 거래다. 중간에 하나라도 멈추면 세 개 모두 들어가지 않는다(잠금이 5초 넘게 걸려도 멈춘다 — 조금 뒤 다시).
-- 여러 번 실행해도 결과는 같다. 이미 몇 개를 따로 넣었어도 된다(있는 것은 그대로 두고 없는 것만 더한다).
-- 더하기만 한다 — 기존 표 · 열 · 자료는 지우거나 바꾸지 않는다.
-- 먼저 있어야 하는 것: 0021 · 0023 · 0026 · 0033 ~ 0036(운영에는 2026-11-30 0036 까지 들어가 있음 — P1). 없으면 그 자리에서 멈추고 아무것도 바뀌지 않는다.
--
-- 넣으면 바로 달라지는 것
--   0037 중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704) — 설정 › 시스템에 '기업성장관리' 줄이 생긴다(대표만). 공고 수집은 꺼진 채 · 연결된 AX 0 · 규칙 켜짐 0 — 고객 화면은 그대로.
--   0038 중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704) — 센터에 '공고로 추천 보내기 · 다시 볼 항목 · 업체별 진행' 줄이 생긴다. 0037 때 켜 둔 규칙이 있어도 전문가 검증 전이면 멈춤으로 내려간다(운영은 0개).
--   0039 중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706) — 센터에 '엔진' 줄이 생긴다(대표 수동 실행 · 멈춤). 자동 공개 · 예약 실행은 꺼진 채 — 자동 후보는 승인 대기열에만(안전 모드).
--
-- 넣기 전 · 넣은 뒤 보기(읽기만): supabase/manual/check_applied_0037_0039.sql
-- 자세한 확인(읽기만): verify_after_0037 · 0038 · 0039.sql · 안내서 docs/GROWTH_OPS_RUNBOOK.md
-- 되돌리기: rollback_0039 → 0038 → 0037.sql 차례로(기록 · 자료는 남는다) — 대표가 '되돌려' 라고 할 때만.
-- =====================================================================
begin;
set local lock_timeout = '5s';

-- ───────────────────────────── 0037 중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704) ─────────────────────────────
-- 20261130000037_growth_core.sql
--
-- 중앙 성장관리(Growth Core · Engine 의 저장 · Connect 의 관문) — 대표 2026-11-30 지시 '중앙 기업성장관리 시스템'.
--   1) 규칙 켜짐 상태(growth_rule_status) — 코드의 서비스 마스터(src/services/growth/catalog.ts)는 그대로, '켜짐(ACTIVE)' 만 DB 에서 검증 기록과 함께.
--   2) 중앙 공고 저장(grant_notices · grant_notice_versions · grant_collect_runs · growth_collect_config) — 서버 예약 수집이 비밀값으로 넣는다(service_role 0).
--   3) 업체별 성장 항목(growth_items · growth_item_events) — 열쇠(업체 + serviceId + scopeKey)로 중복 0 · 상태 12 · 영구 숨김 보존 · 승인 전 고객 응답 0.
--   4) 고객사 AX 연결(growth_installations · growth_install_secrets · growth_connect_reads) — 일회성 연결 토큰 → 설치 키(해시만 저장) · 회사 범위 서버 검증 · DEMO 분리.
--   5) 통합 상담(growth_consultations · growth_consultation_events) — 기존 고객 이벤트함(customer_events)에 한 줄 같이 · 멱등 · 공개 문구만 고객에게.
--   6) 감사(growth_audit) — 덧붙이기만.
--
-- 원칙: 추가만(표 13 · 함수 · 정책 · 트리거). 예전 표 · 열 · 정책 · 함수 변경 0. 여러 번 실행해도 같다.
-- 먼저 있어야 하는 것: 0006 · 0021(user_capabilities · has_capability) · 0023(workspace_id_lock) · 0026(view_consent_ok) · 0033(portal_link_owned · portal_growth_text) · 0036.
-- 되돌리기: supabase/manual/rollback_0037.sql(실행 · 읽기 권한만 거둠 — 표 · 기록 · 함수 본문 그대로) · 확인: supabase/manual/verify_after_0037.sql
-- 운영 적용 · 예약 실행 켜기 · 실제 고객사 연결은 대표 승인 뒤(docs/GROWTH_MASTER_PLAN.md).

-- (묶음: 거래는 맨 위 begin 하나)

do $$
begin
  if to_regproc('public.portal_link_owned') is null
     or to_regproc('public.portal_growth_text') is null
     or to_regproc('public.portal_show_recommendation') is null
     or to_regproc('public.has_capability') is null
     or to_regproc('public.can_write_workspace') is null
     or to_regproc('public.is_workspace_member') is null
     or to_regproc('public.workspace_id_lock') is null
     or to_regproc('public.view_consent_ok') is null
     or to_regproc('public.view_consent_blocked_workspaces') is null then
    raise exception '0037 은 0021 · 0023 · 0026 · 0033 · 0036 을 넣은 뒤에 넣습니다(먼저 넣을 것이 빠졌습니다).';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 0. 권한 — 성장관리 센터는 기능 권한 'can_manage_growth_network'(이름으로 판별하지 않는다)
--    처음에는 대표 AI 작업실 권한이 있는 사람(= 대표)에게만. 다른 담당자는 SQL 한 줄로(대표가 정함).
-- ---------------------------------------------------------------------
insert into public.user_capabilities (user_id, capability, note)
select c.user_id, 'can_manage_growth_network', '0037 — 대표(AI 작업실 권한자)에게 처음 부여'
  from public.user_capabilities c where c.capability = 'can_use_owner_ai_workspace'
on conflict do nothing;

create or replace function public.growth_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select public.has_capability('can_manage_growth_network') $$;
revoke all on function public.growth_admin() from public, anon;
grant execute on function public.growth_admin() to authenticated;

-- 이 작업공간의 성장관리를 다룰 수 있는가 — 권한 + 쓸 수 있음 + 0026 허락 문
create or replace function public.growth_can_manage(p_ws uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and p_ws is not null and public.growth_admin() and public.can_write_workspace(p_ws) and public.view_consent_ok(p_ws)
     -- 독립 검토 P2-5: 허락으로 들여다보는 남의(팀장) 작업공간에는 설치 · 연결 토큰 · 항목을 만들지 않는다 — 자기 작업공간만
     and exists (select 1 from public.workspaces w where w.id = p_ws and w.owner_id = auth.uid())
$$;
revoke all on function public.growth_can_manage(uuid) from public, anon, authenticated;

-- 글 다듬기(0033 portal_growth_text 그대로) · http(s) 주소 검사
create or replace function public.growth_url(p text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare v text := nullif(btrim(coalesce(p, '')), '');
begin
  if v is null then return null; end if;
  if char_length(v) > 500 or v !~* '^https?://[^[:space:]<>"]+$' then
    raise exception '주소는 http:// 나 https:// 로 시작해야 합니다.' using errcode = '22023';
  end if;
  return v;
end;
$$;
revoke all on function public.growth_url(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. 감사 — 덧붙이기만(고치기 · 지우기 권한 없음). 비밀값 · 키는 적지 않는다.
-- ---------------------------------------------------------------------
create table if not exists public.growth_audit (
  id            bigserial primary key,
  at            timestamptz not null default now(),
  actor         uuid,
  actor_kind    text not null check (actor_kind in ('staff', 'customer', 'installation', 'collector', 'system')),
  action        text not null check (char_length(action) between 1 and 60),
  target_kind   text not null default '' check (char_length(target_kind) <= 40),
  target_id     text not null default '' check (char_length(target_id) <= 120),
  workspace_id  uuid references public.workspaces (id) on delete set null,
  detail        jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object')
);
create index if not exists growth_audit_ws_idx on public.growth_audit (workspace_id, at desc);

create or replace function public.growth_log(p_kind text, p_action text, p_target_kind text, p_target_id text, p_ws uuid, p_detail jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.growth_audit (actor, actor_kind, action, target_kind, target_id, workspace_id, detail)
  values (auth.uid(), p_kind, p_action, coalesce(p_target_kind, ''), coalesce(p_target_id, ''), p_ws, coalesce(p_detail, '{}'::jsonb));
$$;
revoke all on function public.growth_log(text, text, text, text, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. 규칙 켜짐 상태 — 코드가 시작 상태를 정하고, ACTIVE 는 여기서 검증한 사람 · 때 · 다시 볼 날과 함께만
-- ---------------------------------------------------------------------
create table if not exists public.growth_rule_status (
  service_id    text primary key check (service_id ~ '^[A-Z]{2,5}[0-9]{2}$'),
  status        text not null check (status in ('DRAFT', 'REVIEW_REQUIRED', 'ACTIVE', 'SUSPENDED', 'EXPERT_ONLY')),
  publication   text not null check (publication in ('PUBLIC_AUTO', 'REVIEW_REQUIRED', 'EXPERT_ONLY')),
  rule_version  text not null default '0.1.0' check (char_length(rule_version) between 1 and 20),
  source_ids    text[] not null default '{}',
  verified_at   timestamptz,
  verified_by   uuid references auth.users (id) on delete set null,
  review_due    date,
  note          text not null default '' check (char_length(note) <= 500),
  updated_at    timestamptz not null default now(),
  check (status <> 'ACTIVE' or (verified_at is not null and verified_by is not null and review_due is not null and cardinality(source_ids) > 0)),
  check (not (status = 'ACTIVE' and publication = 'EXPERT_ONLY'))
);
comment on table public.growth_rule_status is
  '성장관리 규칙의 켜짐 상태. 코드(서비스 마스터)가 시작 상태를 정하고, ACTIVE 는 검증한 사람 · 때 · 출처 · 다시 볼 날이 있어야만(검사 제약). 보험(RISK08)은 늘 꺼짐.';

-- 전문가 전용 서비스 — 코드 카탈로그(src/services/growth/catalog.ts)의 EXPERT_ONLY 와 같은 목록(test:growthnet CAT 이 맞춰 본다)
-- 켤 수 없고 · 승인할 수 없고 · 고객 응답 0. 보험(RISK08)은 표 check 로도 막는다.
create or replace function public.growth_expert_only(p_service_id text)
returns boolean
language sql
immutable
set search_path = public
as $$ select coalesce(p_service_id, '') in ('RISK08', 'SITE07', 'VALUE06', 'VALUE07', 'VALUE08') $$;
revoke all on function public.growth_expert_only(text) from public, anon, authenticated;

-- 자동 공개해도 되는 규칙인가(서버가 늘 다시 본다 — 화면 판단을 믿지 않는다)
create or replace function public.growth_rule_live(p_service_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not public.growth_expert_only(p_service_id) and exists (
    select 1 from public.growth_rule_status s
     where s.service_id = p_service_id and s.status = 'ACTIVE' and s.publication = 'PUBLIC_AUTO'
       and s.review_due >= (now() at time zone 'Asia/Seoul')::date)
$$;
revoke all on function public.growth_rule_live(text) from public, anon, authenticated;

create or replace function public.growth_rule_set_status(
  p_service_id text, p_status text, p_publication text, p_rule_version text default '0.1.0',
  p_review_due date default null, p_source_ids text[] default '{}', p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if public.growth_expert_only(p_service_id) and (p_status = 'ACTIVE' or p_publication <> 'EXPERT_ONLY') then
    raise exception '전문가 전용 서비스는 켜지 않습니다(고객 화면 노출 금지).' using errcode = '22023';
  end if;
  if p_status = 'ACTIVE' and (p_review_due is null or p_review_due < (now() at time zone 'Asia/Seoul')::date or coalesce(cardinality(p_source_ids), 0) = 0) then
    raise exception '켜려면 공식 출처 번호와 다시 볼 날(오늘 이후)이 필요합니다.' using errcode = '22023';
  end if;
  insert into public.growth_rule_status (service_id, status, publication, rule_version, source_ids, verified_at, verified_by, review_due, note, updated_at)
  values (p_service_id, p_status, p_publication, coalesce(p_rule_version, '0.1.0'), coalesce(p_source_ids, '{}'),
          case when p_status = 'ACTIVE' then now() end, case when p_status = 'ACTIVE' then auth.uid() end, p_review_due,
          public.portal_growth_text(p_note, 500, true), now())
  on conflict (service_id) do update set
    status = excluded.status, publication = excluded.publication, rule_version = excluded.rule_version, source_ids = excluded.source_ids,
    verified_at = excluded.verified_at, verified_by = excluded.verified_by, review_due = excluded.review_due, note = excluded.note, updated_at = now();
  perform public.growth_log('staff', 'rule_status', 'rule', p_service_id, null, jsonb_build_object('status', p_status, 'publication', p_publication, 'version', p_rule_version));
  return jsonb_build_object('service_id', p_service_id, 'status', p_status);
end;
$$;
revoke all on function public.growth_rule_set_status(text, text, text, text, date, text[], text) from public, anon;
grant execute on function public.growth_rule_set_status(text, text, text, text, date, text[], text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. 중앙 공고 저장 — 공용 공개 자료(작업공간 밖) · 공식 번호로 한 줄 · 바뀌면 판 · 안 보여도 지우거나 닫지 않음
-- ---------------------------------------------------------------------
create table if not exists public.growth_collect_config (
  id          int primary key default 1 check (id = 1),
  secret_hash bytea not null check (octet_length(secret_hash) = 32),
  enabled     boolean not null default false,
  updated_at  timestamptz not null default now()
);
comment on table public.growth_collect_config is
  '서버 예약 수집의 비밀값(sha256 만) · 켜짐. 대표가 SQL Editor 에서 넣는다(docs/GROWTH_MASTER_PLAN.md). 기본 꺼짐.';

create table if not exists public.grant_collect_runs (
  id              uuid primary key default gen_random_uuid(),
  source          text not null default 'bizinfo' check (source in ('bizinfo')),
  trigger         text not null check (trigger in ('cron', 'manual')),
  idempotency_key text not null check (char_length(idempotency_key) between 6 and 80),
  status          text not null default 'running' check (status in ('running', 'ok', 'partial', 'empty', 'error')),
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  pages           int not null default 0 check (pages >= 0),
  fetched         int not null default 0 check (fetched >= 0),
  inserted        int not null default 0 check (inserted >= 0),
  changed         int not null default 0 check (changed >= 0),
  unchanged       int not null default 0 check (unchanged >= 0),
  skipped         int not null default 0 check (skipped >= 0),
  complete        boolean not null default false,
  error_code      text check (error_code is null or char_length(error_code) <= 40),
  error_detail    text check (error_detail is null or char_length(error_detail) <= 300),
  unique (source, idempotency_key)
);
create index if not exists grant_collect_runs_started_idx on public.grant_collect_runs (source, started_at desc);

create table if not exists public.grant_notices (
  id              uuid primary key default gen_random_uuid(),
  source          text not null default 'bizinfo' check (source in ('bizinfo')),
  source_id       text not null check (char_length(source_id) between 1 and 40),
  title           text not null check (char_length(title) between 1 and 200),
  agency          text not null default '' check (char_length(agency) <= 80),
  executor        text not null default '' check (char_length(executor) <= 80),
  period_text     text not null default '' check (char_length(period_text) <= 80),
  apply_start     date,
  apply_end       date,
  category        text not null default '' check (char_length(category) <= 30),
  target          text not null default '' check (char_length(target) <= 300),
  summary         text not null default '' check (char_length(summary) <= 400),
  url             text check (url is null or (char_length(url) <= 300 and url ~* '^https?://')),
  hashtags        text not null default '' check (char_length(hashtags) <= 300),
  posted_at       text not null default '' check (char_length(posted_at) <= 30),
  content_hash    text not null check (char_length(content_hash) = 32),
  version         int not null default 1 check (version >= 1),
  withdrawn       boolean not null default false,
  budget_state    text not null default 'unknown' check (budget_state in ('unknown', 'available', 'exhausted')),
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  last_changed_at timestamptz not null default now(),
  missing_since   timestamptz,
  last_run_id     uuid references public.grant_collect_runs (id) on delete set null,
  unique (source, source_id)
);
comment on table public.grant_notices is
  '중앙에서 한 번 받은 공고(공식 번호로 한 줄). 내용이 바뀌면 version + 판 기록. 한 번 수집에 안 보였다고 지우거나 닫지 않는다(missing_since 만) — 닫힘은 접수 끝날 · 철회로만.';
create index if not exists grant_notices_end_idx on public.grant_notices (apply_end);

create table if not exists public.grant_notice_versions (
  id           bigserial primary key,
  notice_id    uuid not null references public.grant_notices (id) on delete cascade,
  version      int not null check (version >= 1),
  content_hash text not null,
  snapshot     jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  seen_at      timestamptz not null default now(),
  run_id       uuid references public.grant_collect_runs (id) on delete set null,
  unique (notice_id, version)
);

create or replace function public.growth_collect_check(p_secret text)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare v public.growth_collect_config;
begin
  select * into v from public.growth_collect_config where id = 1;
  if v.id is null or p_secret is null or char_length(p_secret) < 24 or sha256(convert_to(p_secret, 'UTF8')) <> v.secret_hash then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not v.enabled then
    raise exception 'collector disabled' using errcode = '55000';
  end if;
end;
$$;
revoke all on function public.growth_collect_check(text) from public, anon, authenticated;

-- 수집 시작 — 같은 열쇠로 이미 끝난 수집이 있으면 그대로(멱등) · 10분 안에 도는 수집이 있으면 막음(동시 실행 잠금)
create or replace function public.growth_collect_begin(p_secret text, p_trigger text, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_done public.grant_collect_runs;
  v_id   uuid;
begin
  perform public.growth_collect_check(p_secret);
  if p_trigger is null or p_trigger not in ('cron', 'manual') then raise exception '수집 종류가 틀렸습니다.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('grant_collect:bizinfo', 0));
  select * into v_done from public.grant_collect_runs where source = 'bizinfo' and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('run_id', v_done.id, 'status', v_done.status, 'already', true);
  end if;
  if exists (select 1 from public.grant_collect_runs where source = 'bizinfo' and status = 'running' and started_at > now() - interval '10 minutes') then
    return jsonb_build_object('locked', true);
  end if;
  -- 10분 넘게 'running' 인 것은 끊긴 수집 — 오류로 닫는다(지운 공고 0)
  update public.grant_collect_runs set status = 'error', finished_at = now(), error_code = 'stale_running'
   where source = 'bizinfo' and status = 'running';
  insert into public.grant_collect_runs (trigger, idempotency_key) values (p_trigger, p_idempotency_key) returning id into v_id;
  perform public.growth_log('collector', 'collect_begin', 'run', v_id::text, null, jsonb_build_object('trigger', p_trigger));
  return jsonb_build_object('run_id', v_id, 'status', 'running', 'already', false);
end;
$$;
revoke all on function public.growth_collect_begin(text, text, text) from public, anon, authenticated;
grant execute on function public.growth_collect_begin(text, text, text) to anon, authenticated;

-- 한 묶음 넣기(500건까지) — 새 공고 · 바뀐 공고(판 +1) · 그대로(본 때만)
create or replace function public.growth_collect_ingest(p_secret text, p_run_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  it        jsonb;
  v_sid     text;
  v_title   text;
  v_hash    text;
  v_snap    jsonb;
  v_old     public.grant_notices;
  v_new_id  uuid;
  v_ins int := 0; v_chg int := 0; v_same int := 0; v_skip int := 0;
  v_start date; v_end date;
begin
  perform public.growth_collect_check(p_secret);
  if not exists (select 1 from public.grant_collect_runs where id = p_run_id and status = 'running') then
    raise exception '도는 중인 수집이 아닙니다.' using errcode = '40001';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then
    raise exception '한 번에 500건까지 넣습니다.' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v_sid := left(btrim(coalesce(it ->> 'pblancId', '')), 40);
    v_title := left(btrim(coalesce(it ->> 'pblancNm', '')), 200);
    if v_sid = '' or v_title = '' then v_skip := v_skip + 1; continue; end if;
    v_start := null; v_end := null;
    begin
      v_start := nullif(it ->> 'applyStart', '')::date;
      v_end := nullif(it ->> 'applyEnd', '')::date;
    exception when others then v_start := null; v_end := null;
    end;
    v_snap := jsonb_build_object(
      'title', v_title,
      'agency', left(coalesce(it ->> 'jrsdInsttNm', ''), 80),
      'executor', left(coalesce(it ->> 'excInsttNm', ''), 80),
      'period_text', left(coalesce(it ->> 'reqstBeginEndDe', ''), 80),
      'apply_start', v_start, 'apply_end', v_end,
      'category', left(coalesce(it ->> 'pldirSportRealmLclasCodeNm', ''), 30),
      'target', left(coalesce(it ->> 'trgetNm', ''), 300),
      'summary', left(coalesce(it ->> 'bsnsSumryCn', ''), 400),
      'url', case when coalesce(it ->> 'pblancUrl', '') ~* '^https?://[^[:space:]<>"]+$' then left(it ->> 'pblancUrl', 300) end,
      'hashtags', left(coalesce(it ->> 'hashtags', ''), 300),
      'posted_at', left(coalesce(it ->> 'creatPnttm', ''), 30));
    v_hash := md5(v_snap::text);
    select * into v_old from public.grant_notices where source = 'bizinfo' and source_id = v_sid for update;
    if not found then
      insert into public.grant_notices (source, source_id, title, agency, executor, period_text, apply_start, apply_end, category, target, summary, url, hashtags, posted_at, content_hash, last_run_id)
      values ('bizinfo', v_sid, v_title, v_snap ->> 'agency', v_snap ->> 'executor', v_snap ->> 'period_text', v_start, v_end, v_snap ->> 'category', v_snap ->> 'target',
              v_snap ->> 'summary', v_snap ->> 'url', v_snap ->> 'hashtags', v_snap ->> 'posted_at', v_hash, p_run_id)
      returning id into v_new_id;
      insert into public.grant_notice_versions (notice_id, version, content_hash, snapshot, run_id) values (v_new_id, 1, v_hash, v_snap, p_run_id);
      v_ins := v_ins + 1;
    elsif v_old.content_hash <> v_hash then
      update public.grant_notices set title = v_title, agency = v_snap ->> 'agency', executor = v_snap ->> 'executor', period_text = v_snap ->> 'period_text',
             apply_start = v_start, apply_end = v_end, category = v_snap ->> 'category', target = v_snap ->> 'target', summary = v_snap ->> 'summary',
             url = v_snap ->> 'url', hashtags = v_snap ->> 'hashtags', posted_at = v_snap ->> 'posted_at', content_hash = v_hash,
             version = v_old.version + 1, last_seen_at = now(), last_changed_at = now(), missing_since = null, last_run_id = p_run_id
       where id = v_old.id;
      insert into public.grant_notice_versions (notice_id, version, content_hash, snapshot, run_id) values (v_old.id, v_old.version + 1, v_hash, v_snap, p_run_id)
      on conflict (notice_id, version) do nothing;
      v_chg := v_chg + 1;
    else
      update public.grant_notices set last_seen_at = now(), missing_since = null, last_run_id = p_run_id where id = v_old.id;
      v_same := v_same + 1;
    end if;
  end loop;
  update public.grant_collect_runs
     set fetched = fetched + jsonb_array_length(p_items), inserted = inserted + v_ins, changed = changed + v_chg, unchanged = unchanged + v_same, skipped = skipped + v_skip
   where id = p_run_id;
  return jsonb_build_object('inserted', v_ins, 'changed', v_chg, 'unchanged', v_same, 'skipped', v_skip);
end;
$$;
revoke all on function public.growth_collect_ingest(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.growth_collect_ingest(text, uuid, jsonb) to anon, authenticated;

-- 수집 끝 — 전부 받은 수집(complete)일 때만 이번에 안 보인 공고에 missing_since(지우지 · 닫지 않음)
create or replace function public.growth_collect_finish(p_secret text, p_run_id uuid, p_status text, p_pages int, p_complete boolean, p_error_code text default null, p_error_detail text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_run public.grant_collect_runs; v_missing int := 0;
begin
  perform public.growth_collect_check(p_secret);
  if p_status is null or p_status not in ('ok', 'partial', 'empty', 'error') then raise exception '끝 상태가 틀렸습니다.' using errcode = '22023'; end if;
  update public.grant_collect_runs
     set status = p_status, finished_at = now(), pages = greatest(coalesce(p_pages, 0), 0), complete = coalesce(p_complete, false) and p_status = 'ok',
         error_code = left(p_error_code, 40), error_detail = left(p_error_detail, 300)
   where id = p_run_id and status = 'running'
  returning * into v_run;
  if not found then raise exception '도는 중인 수집이 아닙니다.' using errcode = '40001'; end if;
  if v_run.complete then
    update public.grant_notices set missing_since = coalesce(missing_since, now())
     where source = 'bizinfo' and (last_run_id is distinct from p_run_id) and missing_since is null;
    get diagnostics v_missing = row_count;
  end if;
  perform public.growth_log('collector', 'collect_finish', 'run', p_run_id::text, null,
    jsonb_build_object('status', p_status, 'fetched', v_run.fetched, 'inserted', v_run.inserted, 'changed', v_run.changed, 'missing_marked', v_missing));
  return jsonb_build_object('run_id', p_run_id, 'status', p_status, 'missing_marked', v_missing);
end;
$$;
revoke all on function public.growth_collect_finish(text, uuid, text, int, boolean, text, text) from public, anon, authenticated;
grant execute on function public.growth_collect_finish(text, uuid, text, int, boolean, text, text) to anon, authenticated;

-- 센터: 수집 상태(마지막 실행 · 마지막 성공 · 공고 수) — 권한 있는 사람만
create or replace function public.growth_collect_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'enabled', coalesce((select enabled from public.growth_collect_config where id = 1), false),
    'configured', exists (select 1 from public.growth_collect_config where id = 1),
    'last_run', (select to_jsonb(r) - 'idempotency_key' from public.grant_collect_runs r where r.source = 'bizinfo' order by started_at desc limit 1),
    'last_success_at', (select max(finished_at) from public.grant_collect_runs where source = 'bizinfo' and status in ('ok', 'partial')),
    'notices_total', (select count(*) from public.grant_notices),
    'notices_open', (select count(*) from public.grant_notices where not withdrawn and (apply_end is null or apply_end >= v_today)),
    'notices_new_today', (select count(*) from public.grant_notices where (first_seen_at at time zone 'Asia/Seoul')::date = v_today),
    'notices_missing', (select count(*) from public.grant_notices where missing_since is not null));
end;
$$;
revoke all on function public.growth_collect_status() from public, anon;
grant execute on function public.growth_collect_status() to authenticated;

-- ---------------------------------------------------------------------
-- 3. 업체별 성장 항목 — 열쇠(업체 + serviceId + scopeKey) 하나 · 규칙 판은 열쇠 밖(판이 바뀌어도 숨김 그대로)
-- ---------------------------------------------------------------------
create table if not exists public.growth_items (
  id                    uuid primary key default gen_random_uuid(),
  workspace_id          uuid not null references public.workspaces (id) on delete cascade,
  operations_client_id  text not null references public.operations_clients (id) on delete cascade,
  service_id            text not null check (service_id ~ '^[A-Z]{2,5}[0-9]{2}$'),
  scope_key             text not null check (char_length(scope_key) between 1 and 120),
  origin                text not null check (origin in ('auto', 'manual')),
  publication           text not null check (publication in ('PUBLIC_AUTO', 'REVIEW_REQUIRED', 'EXPERT_ONLY')),
  review_status         text not null default 'candidate' check (review_status in ('candidate', 'approved', 'rejected')),
  reviewed_by           uuid references auth.users (id) on delete set null,
  reviewed_at           timestamptz,
  -- 고객에게 보일 수 있는 칸(승인 · 자동 관문을 지난 뒤에만)
  title                 text not null check (char_length(btrim(title)) between 1 and 80),
  public_reason         text not null default '' check (char_length(public_reason) <= 200),
  deadline              date,
  link_url              text check (link_url is null or (char_length(link_url) <= 500 and link_url ~* '^https?://[^[:space:]<>"]+$')),
  notice_id             uuid references public.grant_notices (id) on delete set null,
  -- 내부 칸(고객 투영에 절대 없음)
  internal_note         text not null default '' check (char_length(internal_note) <= 1000),
  fit                   text not null default 'UNKNOWN' check (fit in ('HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')),
  rule_version          text not null default '0.1.0' check (char_length(rule_version) <= 20),
  client_key            text check (client_key is null or char_length(client_key) between 8 and 80),
  -- 업체 공통 상태(계정마다 열람과 별개)
  state                 text not null default 'new' check (state in ('new', 'acknowledged', 'interested', 'consult_requested', 'in_progress', 'done',
                                                                       'already_applied', 'expert_reviewed', 'not_applicable', 'snoozed', 'hidden', 'expired')),
  snooze_until          date,
  state_changed_at      timestamptz not null default now(),
  state_actor_kind      text not null default 'system' check (state_actor_kind in ('customer', 'staff', 'system', 'installation')),
  created_by            uuid references auth.users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (workspace_id, operations_client_id, service_id, scope_key),
  check (service_id <> 'RISK08' or publication = 'EXPERT_ONLY')
);
create unique index if not exists growth_items_client_key_idx on public.growth_items (workspace_id, client_key) where client_key is not null;
create index if not exists growth_items_client_idx on public.growth_items (workspace_id, operations_client_id, state, updated_at desc);
create index if not exists growth_items_review_idx on public.growth_items (workspace_id, review_status, created_at desc);
comment on table public.growth_items is
  '업체별 성장 항목(추천 · 과제). 열쇠 하나에 한 줄 — 같은 공고를 다시 받아도 새 줄 0. 영구 숨김(hidden)은 고객만 풀고, 숨김 동안 자동 · 수동 발송 모두 0. 내부 칸은 고객 투영에 없다.';

create table if not exists public.growth_item_events (
  id           bigserial primary key,
  item_id      uuid not null references public.growth_items (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  at           timestamptz not null default now(),
  actor_kind   text not null check (actor_kind in ('customer', 'staff', 'system', 'installation')),
  actor        uuid,
  actor_ref    text not null default '' check (char_length(actor_ref) <= 80),
  from_state   text,
  to_state     text not null,
  note         text not null default '' check (char_length(note) <= 300)
);
create index if not exists growth_item_events_item_idx on public.growth_item_events (item_id, at desc);

-- 고객에게 보여도 되는가(서버가 늘 이 한 곳으로 본다)
create or replace function public.growth_item_visible(i public.growth_items)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not public.growth_expert_only(i.service_id)
     and i.review_status <> 'rejected'
     and (i.review_status = 'approved' or (i.publication = 'PUBLIC_AUTO' and public.growth_rule_live(i.service_id)))
$$;
revoke all on function public.growth_item_visible(public.growth_items) from public, anon, authenticated;

-- 고객 모양 — 내부 칸(메모 · 적합도 · 규칙 판 · 출처 · 승인한 사람 · 작업공간 · 업체 id) 0
create or replace function public.growth_item_public(i public.growth_items)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', i.id, 'service_id', i.service_id, 'title', i.title, 'reason', i.public_reason, 'deadline', i.deadline,
    'link_url', i.link_url, 'state', i.state, 'snooze_until', i.snooze_until,
    'kind', case when i.review_status = 'approved' and i.origin = 'manual' then 'expert' else 'auto' end,
    'updated_at', i.state_changed_at)
$$;
revoke all on function public.growth_item_public(public.growth_items) from public, anon, authenticated;

-- 상태 바꾸기 한 곳(고객 · 설치 · 담당자 · 시스템) — itemState.ts 와 같은 규칙
create or replace function public.growth_item_apply_state(p_item public.growth_items, p_actor_kind text, p_state text, p_snooze_days int, p_actor_ref text, p_note text)
returns public.growth_items
language plpgsql
security definer
set search_path = public
as $$
declare
  v_out   public.growth_items;
  v_cust  boolean := p_actor_kind in ('customer', 'installation');
  v_next  text := p_state;
  v_until date := null;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_state = 'restore' then
    if not v_cust then raise exception '숨긴 항목은 고객만 되살릴 수 있습니다.' using errcode = '42501'; end if;
    if p_item.state not in ('hidden', 'snoozed', 'not_applicable') then return p_item; end if;
    v_next := 'acknowledged';
  else
    if p_item.state = 'expired' then raise exception '끝난 항목입니다.' using errcode = '22023'; end if;
    if p_item.state = 'hidden' and not v_cust then raise exception '고객이 숨긴 항목은 담당자가 바꿀 수 없습니다.' using errcode = '42501'; end if;
    if v_cust and p_state not in ('acknowledged', 'interested', 'consult_requested', 'snoozed', 'hidden', 'already_applied', 'not_applicable') then
      raise exception '바꿀 수 없는 상태입니다.' using errcode = '22023';
    end if;
    if p_actor_kind = 'staff' and p_state not in ('in_progress', 'done', 'expert_reviewed', 'not_applicable', 'expired', 'consult_requested') then
      raise exception '바꿀 수 없는 상태입니다.' using errcode = '22023';
    end if;
    if p_actor_kind = 'system' and p_state <> 'expired' then raise exception '바꿀 수 없는 상태입니다.' using errcode = '22023'; end if;
    if p_state = 'snoozed' then
      if coalesce(p_snooze_days, 90) not between 1 and 365 then raise exception '나중에 보기는 1~365일입니다.' using errcode = '22023'; end if;
      v_until := v_today + coalesce(p_snooze_days, 90);
    elsif p_item.state = p_state then
      return p_item;  -- 같은 상태 다시 = 그대로(멱등 · 기록 0)
    end if;
  end if;
  update public.growth_items set state = v_next, snooze_until = v_until, state_changed_at = now(), state_actor_kind = p_actor_kind, updated_at = now()
   where id = p_item.id returning * into v_out;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, actor_ref, from_state, to_state, note)
  values (p_item.id, p_item.workspace_id, p_actor_kind, auth.uid(), left(coalesce(p_actor_ref, ''), 80), p_item.state, v_next, left(coalesce(p_note, ''), 300));
  return v_out;
end;
$$;
revoke all on function public.growth_item_apply_state(public.growth_items, text, text, int, text, text) from public, anon, authenticated;

-- 내부: 항목 넣기(같은 열쇠면 그대로 — 상태 · 숨김 안 건드림 · 서비스 전체 숨김(*)이면 안 만듦)
create or replace function public.growth_item_upsert(
  p_workspace_id uuid, p_client_id text, p_service_id text, p_scope_key text, p_origin text, p_publication text,
  p_title text, p_reason text default '', p_deadline date default null, p_link_url text default null, p_notice_id uuid default null,
  p_internal_note text default '', p_fit text default 'UNKNOWN', p_rule_version text default '0.1.0', p_client_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.growth_items;
  v_id  uuid;
  v_pub text := case when public.growth_expert_only(p_service_id) then 'EXPERT_ONLY' else p_publication end;
  v_title text;
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.operations_clients c where c.id = p_client_id and c.workspace_id = p_workspace_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_origin not in ('auto', 'manual') or v_pub not in ('PUBLIC_AUTO', 'REVIEW_REQUIRED', 'EXPERT_ONLY') or p_fit not in ('HIGH', 'MEDIUM', 'LOW', 'UNKNOWN') then
    raise exception '항목 모양이 틀렸습니다.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('growth_item:' || p_workspace_id::text || ':' || p_client_id, 0));
  if p_client_key is not null then
    select * into v_old from public.growth_items where workspace_id = p_workspace_id and client_key = p_client_key;
    if found then return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state); end if;
  end if;
  select * into v_old from public.growth_items
   where workspace_id = p_workspace_id and operations_client_id = p_client_id and service_id = p_service_id and scope_key = p_scope_key;
  if found then return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state); end if;
  if exists (select 1 from public.growth_items where workspace_id = p_workspace_id and operations_client_id = p_client_id
              and service_id = p_service_id and scope_key = '*' and state = 'hidden') then
    return jsonb_build_object('id', null, 'created', false, 'suppressed', 'service_hidden');
  end if;
  v_title := public.portal_growth_text(p_title, 80, false);
  if v_title = '' then raise exception '제목을 적어 주세요.' using errcode = '22023'; end if;
  insert into public.growth_items (workspace_id, operations_client_id, service_id, scope_key, origin, publication, title, public_reason, deadline, link_url,
                                   notice_id, internal_note, fit, rule_version, client_key, created_by)
  values (p_workspace_id, p_client_id, p_service_id, p_scope_key, p_origin, v_pub, v_title, public.portal_growth_text(p_reason, 200, true), p_deadline,
          public.growth_url(p_link_url), p_notice_id, public.portal_growth_text(p_internal_note, 1000, true), p_fit, coalesce(p_rule_version, '0.1.0'), p_client_key, auth.uid())
  returning id into v_id;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, from_state, to_state, note)
  values (v_id, p_workspace_id, 'staff', auth.uid(), null, 'new', p_origin);
  return jsonb_build_object('id', v_id, 'created', true, 'state', 'new');
end;
$$;
revoke all on function public.growth_item_upsert(uuid, text, text, text, text, text, text, text, date, text, uuid, text, text, text, text) from public, anon;
grant execute on function public.growth_item_upsert(uuid, text, text, text, text, text, text, text, date, text, uuid, text, text, text, text) to authenticated;

-- 내부: 승인 · 반려(고객에게 보일 글을 이때 다듬어 확정) — 보험은 승인 불가
create or replace function public.growth_item_review(p_item_id uuid, p_decision text, p_title text default null, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items;
begin
  select * into v from public.growth_items where id = p_item_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_decision not in ('approve', 'reject') then raise exception '결정이 틀렸습니다.' using errcode = '22023'; end if;
  if public.growth_expert_only(v.service_id) and p_decision = 'approve' then raise exception '전문가 전용은 고객 화면에 올리지 않습니다.' using errcode = '22023'; end if;
  update public.growth_items
     set review_status = case when p_decision = 'approve' then 'approved' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now(),
         title = coalesce(nullif(public.portal_growth_text(p_title, 80, false), ''), title),
         public_reason = case when p_reason is null then public_reason else public.portal_growth_text(p_reason, 200, true) end,
         updated_at = now()
   where id = p_item_id returning * into v;
  perform public.growth_log('staff', 'item_' || p_decision, 'item', p_item_id::text, v.workspace_id, jsonb_build_object('service', v.service_id));
  return jsonb_build_object('id', v.id, 'review_status', v.review_status, 'visible', public.growth_item_visible(v));
end;
$$;
revoke all on function public.growth_item_review(uuid, text, text, text) from public, anon;
grant execute on function public.growth_item_review(uuid, text, text, text) to authenticated;

-- 내부: 담당자 상태(진행 중 · 완료 · 전문가 확인 · 해당 없음 · 만료) — 고객이 숨긴 것은 못 바꿈
create or replace function public.growth_item_staff_state(p_item_id uuid, p_state text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items;
begin
  select * into v from public.growth_items where id = p_item_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  v := public.growth_item_apply_state(v, 'staff', p_state, null, '', p_note);
  return jsonb_build_object('id', v.id, 'state', v.state);
end;
$$;
revoke all on function public.growth_item_staff_state(uuid, text, text) from public, anon;
grant execute on function public.growth_item_staff_state(uuid, text, text) to authenticated;

-- 내부: 고객 화면 미리보기 — 고객이 보는 모양 그대로 · 기록 0
create or replace function public.growth_preview_items(p_workspace_id uuid, p_client_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(public.growth_item_public(i) order by i.deadline nulls last, i.created_at desc)
                     from public.growth_items i
                    where i.workspace_id = p_workspace_id and i.operations_client_id = p_client_id and i.scope_key <> '*'
                      and i.state <> 'hidden' and public.growth_item_visible(i)), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_preview_items(uuid, text) from public, anon;
grant execute on function public.growth_preview_items(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. 고객사 AX 연결 — 설치(업체마다 한 줄 · 한 AX 가 여러 업체면 업체마다 따로) · 키는 해시만
-- ---------------------------------------------------------------------
create table if not exists public.growth_installations (
  id                    uuid primary key default gen_random_uuid(),
  workspace_id          uuid not null references public.workspaces (id) on delete cascade,
  operations_client_id  text not null references public.operations_clients (id) on delete cascade,
  label                 text not null check (char_length(btrim(label)) between 1 and 80),
  service_name          text not null default '' check (char_length(service_name) <= 80),
  deploy_url            text check (deploy_url is null or (char_length(deploy_url) <= 300 and deploy_url ~* '^https://[^[:space:]<>"]+$')),
  repo_ref              text not null default '' check (char_length(repo_ref) <= 120),
  install_ref           text not null check (char_length(install_ref) between 3 and 80),
  env                   text not null default 'DEMO' check (env in ('DEMO', 'LIVE')),
  status                text not null default 'pending' check (status in ('pending', 'active', 'paused', 'revoked')),
  scopes                text[] not null default '{growth_items}' check (scopes <@ array['growth_items', 'grant_notices', 'consultations', 'reports']::text[]),
  contract_version      text not null default 'v1' check (contract_version in ('v1')),
  representative_label  text not null default '' check (char_length(representative_label) <= 40),
  consent_scopes        text[] not null default '{}',
  consent_at            timestamptz,
  linked_at             timestamptz,
  last_seen_at          timestamptz,
  revoked_at            timestamptz,
  revoked_reason        text not null default '' check (char_length(revoked_reason) <= 300),
  client_key            text check (client_key is null or char_length(client_key) between 8 and 80),
  created_by            uuid references auth.users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (workspace_id, operations_client_id, install_ref)
);
create unique index if not exists growth_installations_client_key_idx on public.growth_installations (workspace_id, client_key) where client_key is not null;
comment on table public.growth_installations is
  '고객사 AX 설치 연결. 업체마다 한 줄(한 AX 가 여러 업체를 다루면 업체마다 따로 · 키도 따로). 회사 이름 · 주소가 같다고 저절로 잇지 않는다 — 담당자가 만들고 대표가 일회성 토큰으로 동의해야 켜진다. DEMO 는 실제 자료 0.';

create table if not exists public.growth_install_secrets (
  id              uuid primary key default gen_random_uuid(),
  installation_id uuid not null references public.growth_installations (id) on delete cascade,
  kind            text not null check (kind in ('link', 'api')),
  secret_hash     bytea not null unique check (octet_length(secret_hash) = 32),
  prefix          text not null check (char_length(prefix) between 4 and 12),
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  used_at         timestamptz,
  revoked_at      timestamptz,
  created_by      uuid references auth.users (id) on delete set null
);
create index if not exists growth_install_secrets_inst_idx on public.growth_install_secrets (installation_id, kind, revoked_at);

create table if not exists public.growth_connect_reads (
  installation_id uuid not null references public.growth_installations (id) on delete cascade,
  day             date not null,
  op              text not null check (char_length(op) between 1 and 30),
  count           int not null default 1,
  last_at         timestamptz not null default now(),
  primary key (installation_id, day, op)
);

-- 무작위 비밀값(두 uuid = 244비트) — 앞 글자로 종류를 알 수 있게
create or replace function public.growth_new_secret(p_prefix text)
returns text
language sql
volatile
set search_path = public
as $$ select p_prefix || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') $$;
revoke all on function public.growth_new_secret(text) from public, anon, authenticated;

create or replace function public.growth_hash(p text)
returns bytea
language sql
immutable
set search_path = public
as $$ select sha256(convert_to(coalesce(p, ''), 'UTF8')) $$;
revoke all on function public.growth_hash(text) from public, anon, authenticated;

-- 내부: 설치 등록
create or replace function public.growth_install_create(
  p_workspace_id uuid, p_client_id text, p_label text, p_install_ref text, p_env text default 'DEMO',
  p_scopes text[] default '{growth_items}', p_service_name text default '', p_deploy_url text default null, p_repo_ref text default '', p_client_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_old public.growth_installations; v_id uuid; v_url text;
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.operations_clients c where c.id = p_client_id and c.workspace_id = p_workspace_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_client_key is not null then
    select * into v_old from public.growth_installations where workspace_id = p_workspace_id and client_key = p_client_key;
    if found then return jsonb_build_object('id', v_old.id, 'created', false); end if;
  end if;
  v_url := nullif(btrim(coalesce(p_deploy_url, '')), '');
  if v_url is not null and v_url !~* '^https://[^[:space:]<>"]+$' then raise exception '배포 주소는 https:// 로 시작해야 합니다.' using errcode = '22023'; end if;
  if p_env not in ('DEMO', 'LIVE') then raise exception '환경은 DEMO · LIVE 둘 중 하나입니다.' using errcode = '22023'; end if;
  if not (coalesce(p_scopes, '{}') <@ array['growth_items', 'grant_notices', 'consultations', 'reports']::text[]) then
    raise exception '허용되지 않은 자료 범위입니다.' using errcode = '22023';
  end if;
  insert into public.growth_installations (workspace_id, operations_client_id, label, install_ref, env, scopes, service_name, deploy_url, repo_ref, client_key, created_by)
  values (p_workspace_id, p_client_id, public.portal_growth_text(p_label, 80, false), btrim(p_install_ref), p_env, coalesce(p_scopes, '{growth_items}'),
          public.portal_growth_text(p_service_name, 80, true), v_url, public.portal_growth_text(p_repo_ref, 120, true), p_client_key, auth.uid())
  returning id into v_id;
  perform public.growth_log('staff', 'install_create', 'installation', v_id::text, p_workspace_id, jsonb_build_object('env', p_env, 'scopes', p_scopes));
  return jsonb_build_object('id', v_id, 'created', true);
end;
$$;
revoke all on function public.growth_install_create(uuid, text, text, text, text, text[], text, text, text, text) from public, anon;
grant execute on function public.growth_install_create(uuid, text, text, text, text, text[], text, text, text, text) to authenticated;

-- 내부: 일회성 연결 토큰 — 평문은 이때 한 번만 돌려준다(DB 에는 해시만) · 기본 30분 · 최대 24시간 · 예전 토큰은 거둠
create or replace function public.growth_install_issue_link(p_installation_id uuid, p_minutes int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations; v_token text; v_exp timestamptz;
begin
  select * into v from public.growth_installations where id = p_installation_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v.status = 'revoked' then raise exception '해제된 연결입니다 — 새로 등록해 주세요.' using errcode = '22023'; end if;
  if v.status = 'paused' then raise exception '멈춘 연결입니다 — 다시 켠 뒤 만들어 주세요.' using errcode = '22023'; end if;
  if coalesce(p_minutes, 30) not between 5 and 1440 then raise exception '연결 토큰은 5분~24시간입니다.' using errcode = '22023'; end if;
  update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and kind = 'link' and revoked_at is null and used_at is null;
  v_token := public.growth_new_secret('gxl_');
  v_exp := now() + make_interval(mins => coalesce(p_minutes, 30));
  insert into public.growth_install_secrets (installation_id, kind, secret_hash, prefix, expires_at, created_by)
  values (v.id, 'link', public.growth_hash(v_token), left(v_token, 8), v_exp, auth.uid());
  perform public.growth_log('staff', 'install_issue_link', 'installation', v.id::text, v.workspace_id, jsonb_build_object('minutes', p_minutes));
  return jsonb_build_object('link_token', v_token, 'expires_at', v_exp);
end;
$$;
revoke all on function public.growth_install_issue_link(uuid, int) from public, anon;
grant execute on function public.growth_install_issue_link(uuid, int) to authenticated;

-- 내부: 멈춤 · 다시 켜기 · 해제(해제하면 키 모두 거둠 — 되돌리지 않음)
create or replace function public.growth_install_set_status(p_installation_id uuid, p_status text, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations;
begin
  select * into v from public.growth_installations where id = p_installation_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('paused', 'active', 'revoked') then raise exception '상태가 틀렸습니다.' using errcode = '22023'; end if;
  if v.status = 'revoked' then raise exception '해제된 연결은 다시 켜지 않습니다 — 새로 등록해 주세요.' using errcode = '22023'; end if;
  if p_status = 'active' and v.linked_at is null then raise exception '아직 대표님 동의(연결)가 없습니다.' using errcode = '22023'; end if;
  update public.growth_installations
     set status = p_status, updated_at = now(),
         revoked_at = case when p_status = 'revoked' then now() else revoked_at end,
         revoked_reason = case when p_status = 'revoked' then public.portal_growth_text(p_reason, 300, true) else revoked_reason end
   where id = v.id;
  if p_status = 'revoked' then
    update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and revoked_at is null;
  elsif p_status = 'paused' then
    -- 독립 검토 P1: 멈추면 아직 안 쓴 연결 토큰도 거둔다(받은 쪽이 그 토큰으로 다시 켜지 못하게)
    update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and kind = 'link' and used_at is null and revoked_at is null;
  end if;
  perform public.growth_log('staff', 'install_' || p_status, 'installation', v.id::text, v.workspace_id, '{}'::jsonb);
  return jsonb_build_object('id', v.id, 'status', p_status);
end;
$$;
revoke all on function public.growth_install_set_status(uuid, text, text) from public, anon;
grant execute on function public.growth_install_set_status(uuid, text, text) to authenticated;

-- 연결(설치 쪽 서버가 부른다 · anon 키 + 일회성 토큰) — 대표 동의 범위 ⊆ 설치 범위 · 성공하면 설치 키(평문 한 번) · 예전 설치 키는 모두 거둠(회전)
create or replace function public.growth_connect_exchange(p_link_token text, p_representative_label text, p_consent_scopes text[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s   public.growth_install_secrets;
  v   public.growth_installations;
  v_key text;
begin
  select * into s from public.growth_install_secrets
   where secret_hash = public.growth_hash(p_link_token) and kind = 'link' for update;
  if not found or s.revoked_at is not null or s.used_at is not null or s.expires_at < now() then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  select * into v from public.growth_installations where id = s.installation_id for update;
  -- 독립 검토 P1: 멈춤 · 해제된 설치는 토큰으로 다시 켜지지 않는다(담당자가 [다시 켜기] 한 뒤 새 토큰으로만)
  if v.status not in ('pending', 'active') then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_consent_scopes is null or cardinality(p_consent_scopes) = 0 or not (p_consent_scopes <@ v.scopes) then
    raise exception '동의 범위는 설치 범위 안이어야 합니다.' using errcode = '22023';
  end if;
  update public.growth_install_secrets set used_at = now() where id = s.id;
  update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and kind = 'api' and revoked_at is null;
  v_key := public.growth_new_secret('gxk_');
  insert into public.growth_install_secrets (installation_id, kind, secret_hash, prefix, expires_at)
  values (v.id, 'api', public.growth_hash(v_key), left(v_key, 8), now() + interval '365 days');
  update public.growth_installations
     set status = 'active', linked_at = coalesce(linked_at, now()), consent_at = now(), consent_scopes = p_consent_scopes,
         representative_label = public.portal_growth_text(p_representative_label, 40, true), updated_at = now()
   where id = v.id;
  insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
  values ('installation', 'connect_exchange', 'installation', v.id::text, v.workspace_id, jsonb_build_object('scopes', p_consent_scopes, 'env', v.env));
  return jsonb_build_object('installation_id', v.id, 'api_key', v_key, 'env', v.env, 'scopes', p_consent_scopes, 'contract_version', v.contract_version);
end;
$$;
revoke all on function public.growth_connect_exchange(text, text, text[]) from public, anon, authenticated;
grant execute on function public.growth_connect_exchange(text, text, text[]) to anon, authenticated;

-- 설치 키 → 설치(살아 있는 키 · 켜진 설치 · 동의한 범위). 틀리면 모두 같은 'not found'
create or replace function public.growth_connect_resolve(p_key text, p_scope text)
returns public.growth_installations
language plpgsql
security definer
set search_path = public
as $$
declare s public.growth_install_secrets; v public.growth_installations; v_n int;
begin
  if p_key is null or char_length(p_key) < 40 or char_length(p_key) > 120 then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into s from public.growth_install_secrets where secret_hash = public.growth_hash(p_key) and kind = 'api';
  if not found or s.revoked_at is not null or s.expires_at < now() then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into v from public.growth_installations where id = s.installation_id;
  if v.status <> 'active' then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_scope is not null and not (p_scope = any (v.consent_scopes)) then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.growth_connect_reads (installation_id, day, op) values (v.id, (now() at time zone 'Asia/Seoul')::date, coalesce(p_scope, 'hello'))
  on conflict (installation_id, day, op) do update set count = growth_connect_reads.count + 1, last_at = now()
  returning count into v_n;
  -- 하루 한도(설치 · 범위마다 3,000번) — 넘으면 이번 요청만 막는다(센 줄도 함께 되돌아가 한도에 머문다)
  if v_n > 3000 then raise exception 'limit' using errcode = '53400'; end if;
  update public.growth_installations set last_seen_at = now() where id = v.id;
  return v;
end;
$$;
revoke all on function public.growth_connect_resolve(text, text) from public, anon, authenticated;

-- 연결 확인(hello) — 회사 이름 · 범위 · 환경 · 계약 판만
create or replace function public.growth_connect_hello(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations;
begin
  v := public.growth_connect_resolve(p_key, null);
  return jsonb_build_object('installation_id', v.id, 'env', v.env, 'scopes', v.consent_scopes, 'contract_version', v.contract_version,
    'company_name', case when v.env = 'LIVE' then (select company_name from public.operations_clients where id = v.operations_client_id) else '데모 기업' end,
    'server_time', now());
end;
$$;
revoke all on function public.growth_connect_hello(text) from public, anon, authenticated;
grant execute on function public.growth_connect_hello(text) to anon, authenticated;

-- 성장 항목 — 자기 회사 · 보여도 되는 것만 · 숨김은 p_include_hidden 일 때만(숨긴 항목 관리) · DEMO 는 데모 한 줄
create or replace function public.growth_connect_items(p_key text, p_include_hidden boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations;
begin
  v := public.growth_connect_resolve(p_key, 'growth_items');
  if v.env = 'DEMO' then
    return jsonb_build_object('demo', true, 'items', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-000000000000', 'service_id', 'GOV01',
      'title', '데모 — 사업화 지원 공고 예시', 'reason', '데모 기업에는 실제 공고 · 추천을 보내지 않습니다.', 'deadline', null, 'link_url', null,
      'state', 'new', 'snooze_until', null, 'kind', 'auto', 'updated_at', now())));
  end if;
  return jsonb_build_object('demo', false, 'synced_at', now(), 'items', coalesce((
    select jsonb_agg(public.growth_item_public(i) order by i.deadline nulls last, i.created_at desc)
      from public.growth_items i
     where i.workspace_id = v.workspace_id and i.operations_client_id = v.operations_client_id and i.scope_key <> '*'
       and public.growth_item_visible(i)
       and (p_include_hidden or i.state <> 'hidden')
       and (i.state <> 'snoozed' or p_include_hidden or i.snooze_until <= (now() at time zone 'Asia/Seoul')::date)), '[]'::jsonb));
end;
$$;
revoke all on function public.growth_connect_items(text, boolean) from public, anon, authenticated;
grant execute on function public.growth_connect_items(text, boolean) to anon, authenticated;

-- 상태 바꾸기(확인 · 관심 · 보류 · 숨김 · 이미 적용 · 해당 없음 · 복원) — 자기 회사 · 보여도 되는 항목만 · 멱등
create or replace function public.growth_connect_set_state(p_key text, p_item_id uuid, p_state text, p_snooze_days int default null, p_actor_ref text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations; i public.growth_items;
begin
  v := public.growth_connect_resolve(p_key, 'growth_items');
  if v.env = 'DEMO' then return jsonb_build_object('demo', true, 'state', p_state); end if;
  select * into i from public.growth_items where id = p_item_id and workspace_id = v.workspace_id and operations_client_id = v.operations_client_id for update;
  if not found or not public.growth_item_visible(i) then raise exception 'not found' using errcode = 'P0002'; end if;
  i := public.growth_item_apply_state(i, 'installation', p_state, p_snooze_days, p_actor_ref, '');
  return public.growth_item_public(i);
end;
$$;
revoke all on function public.growth_connect_set_state(text, uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.growth_connect_set_state(text, uuid, text, int, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. 통합 상담 — 여러 주제를 한 건으로(주제는 그대로 보존) · 같은 요청 번호면 한 건 · 기존 고객 이벤트함에도 한 줄
-- ---------------------------------------------------------------------
create table if not exists public.growth_consultations (
  id                    uuid primary key default gen_random_uuid(),
  workspace_id          uuid not null references public.workspaces (id) on delete cascade,
  operations_client_id  text not null references public.operations_clients (id) on delete cascade,
  installation_id       uuid references public.growth_installations (id) on delete set null,
  channel               text not null check (channel in ('ax', 'homepage', 'os')),
  topics                text[] not null check (cardinality(topics) between 1 and 10 and topics <@ array['funding', 'grant', 'cert', 'tax_save', 'tax_refund', 'corp_funds', 'dividend', 'exec_pay', 'fin_structure', 'ax']::text[]),
  message               text not null default '' check (char_length(message) <= 1000),
  item_id               uuid references public.growth_items (id) on delete set null,
  requester_label       text not null default '' check (char_length(requester_label) <= 40),
  status                text not null default 'received' check (status in ('received', 'acknowledged', 'docs_requested', 'scheduled', 'reviewed', 'follow_up', 'closed', 'withdrawn')),
  public_note           text not null default '' check (char_length(public_note) <= 500),
  internal_note         text not null default '' check (char_length(internal_note) <= 2000),
  idempotency_key       text not null check (char_length(idempotency_key) between 8 and 80),
  customer_event_id     uuid references public.customer_events (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (workspace_id, operations_client_id, idempotency_key)
);
create index if not exists growth_consultations_client_idx on public.growth_consultations (workspace_id, operations_client_id, created_at desc);
comment on table public.growth_consultations is
  '통합 상담(성장관리) — 고객이 고른 주제를 모두 보존한 한 건. 미래AI랩 중앙 접수. 고객에게는 단계와 공개 문구만(내부 메모 · 승인 가능성 · 부결 위험 0). 실제 금융 · 세금 신청이 아니다.';

create table if not exists public.growth_consultation_events (
  id              bigserial primary key,
  consultation_id uuid not null references public.growth_consultations (id) on delete cascade,
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  at              timestamptz not null default now(),
  actor_kind      text not null check (actor_kind in ('customer', 'staff', 'installation', 'system')),
  actor           uuid,
  to_status       text not null,
  public_note     text not null default '' check (char_length(public_note) <= 500)
);

-- 설치(AX)에서 상담 요청 — 같은 요청 번호면 같은 건 · DEMO 는 접수하지 않음(가짜 성공 0)
create or replace function public.growth_connect_consult(p_key text, p_topics text[], p_message text, p_idempotency_key text, p_item_id uuid default null, p_requester_label text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.growth_installations; c public.growth_consultations; v_id uuid; v_ev uuid; i public.growth_items;
  v_topics text[];
begin
  v := public.growth_connect_resolve(p_key, 'consultations');
  if v.env = 'DEMO' then return jsonb_build_object('demo', true, 'accepted', false); end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) not between 8 and 80 then raise exception '요청 번호가 틀렸습니다.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('growth_consult:' || v.workspace_id::text || ':' || v.operations_client_id || ':' || p_idempotency_key, 0));
  -- 독립 검토 P2-1: 요청 번호는 회사(업체)마다 — 다른 회사 AX 가 같은 번호를 써도 서로 막지 않는다
  select * into c from public.growth_consultations
   where workspace_id = v.workspace_id and operations_client_id = v.operations_client_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('id', c.id, 'status', c.status, 'created', false);
  end if;
  -- 새 접수 한도(설치마다 24시간 30건) — 같은 요청 번호 다시 보냄은 위에서 그대로 돌려줘 막히지 않는다
  if (select count(*) from public.growth_consultations where installation_id = v.id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'limit' using errcode = '53400';
  end if;
  select array_agg(distinct t order by t) into v_topics from unnest(coalesce(p_topics, '{}')) t;
  if v_topics is null or not (v_topics <@ array['funding', 'grant', 'cert', 'tax_save', 'tax_refund', 'corp_funds', 'dividend', 'exec_pay', 'fin_structure', 'ax']::text[]) then
    raise exception '상담 주제가 틀렸습니다.' using errcode = '22023';
  end if;
  if p_item_id is not null then
    select * into i from public.growth_items where id = p_item_id and workspace_id = v.workspace_id and operations_client_id = v.operations_client_id for update;
    if not found or not public.growth_item_visible(i) then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  insert into public.customer_events (workspace_id, operations_client_id, event_type, source_type, source_id, dedupe_key, customer_safe_payload, priority)
  values (v.workspace_id, v.operations_client_id, 'consultation_requested', 'growth_connect', v.id::text,
          'growth:' || v.id::text || ':' || p_idempotency_key,
          jsonb_build_object('topics', v_topics, 'message', public.portal_growth_text(p_message, 1000, true), 'channel', 'ax'), 'high')
  returning id into v_ev;
  insert into public.growth_consultations (workspace_id, operations_client_id, installation_id, channel, topics, message, item_id, requester_label, idempotency_key, customer_event_id)
  values (v.workspace_id, v.operations_client_id, v.id, 'ax', v_topics, public.portal_growth_text(p_message, 1000, true), p_item_id,
          public.portal_growth_text(p_requester_label, 40, true), p_idempotency_key, v_ev)
  returning id into v_id;
  insert into public.growth_consultation_events (consultation_id, workspace_id, actor_kind, to_status) values (v_id, v.workspace_id, 'installation', 'received');
  if p_item_id is not null and i.state not in ('hidden', 'done', 'expired') then
    perform public.growth_item_apply_state(i, 'installation', 'consult_requested', null, left(coalesce(p_requester_label, ''), 80), '상담 요청');
  end if;
  return jsonb_build_object('id', v_id, 'status', 'received', 'created', true);
end;
$$;
revoke all on function public.growth_connect_consult(text, text[], text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.growth_connect_consult(text, text[], text, text, uuid, text) to anon, authenticated;

-- 상담 진행 — 자기 회사 · 단계와 공개 문구만
create or replace function public.growth_connect_consults(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations;
begin
  v := public.growth_connect_resolve(p_key, 'consultations');
  if v.env = 'DEMO' then return jsonb_build_object('demo', true, 'consultations', '[]'::jsonb); end if;
  return jsonb_build_object('demo', false, 'consultations', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'topics', c.topics, 'status', c.status, 'public_note', c.public_note, 'created_at', c.created_at, 'updated_at', c.updated_at)
                     order by c.created_at desc)
      from public.growth_consultations c
     where c.workspace_id = v.workspace_id and c.operations_client_id = v.operations_client_id), '[]'::jsonb));
end;
$$;
revoke all on function public.growth_connect_consults(text) from public, anon, authenticated;
grant execute on function public.growth_connect_consults(text) to anon, authenticated;

-- 내부: 상담 단계 바꾸기 · 고객 공개 문구(승인한 글만) · 내부 메모
create or replace function public.growth_consult_set_status(p_id uuid, p_status text, p_public_note text default null, p_internal_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c public.growth_consultations;
begin
  select * into c from public.growth_consultations where id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(c.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('received', 'acknowledged', 'docs_requested', 'scheduled', 'reviewed', 'follow_up', 'closed', 'withdrawn') then
    raise exception '단계가 틀렸습니다.' using errcode = '22023';
  end if;
  update public.growth_consultations
     set status = p_status,
         public_note = case when p_public_note is null then public_note else public.portal_growth_text(p_public_note, 500, true) end,
         internal_note = case when p_internal_note is null then internal_note else public.portal_growth_text(p_internal_note, 2000, true) end,
         updated_at = now()
   where id = p_id returning * into c;
  insert into public.growth_consultation_events (consultation_id, workspace_id, actor_kind, actor, to_status, public_note)
  values (c.id, c.workspace_id, 'staff', auth.uid(), p_status, c.public_note);
  return jsonb_build_object('id', c.id, 'status', c.status);
end;
$$;
revoke all on function public.growth_consult_set_status(uuid, text, text, text) from public, anon;
grant execute on function public.growth_consult_set_status(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 7. 표 권한 — 앱 계정은 읽기(권한 + 작업공간 + 0026 허락 문)만 · 쓰기는 함수만 · anon 0
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['growth_audit', 'growth_rule_status', 'growth_collect_config', 'grant_collect_runs', 'grant_notices', 'grant_notice_versions',
                           'growth_items', 'growth_item_events', 'growth_installations', 'growth_install_secrets', 'growth_connect_reads',
                           'growth_consultations', 'growth_consultation_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
-- 비밀값 · 키 해시는 앱이 읽지 않는다(정책 0 · select 권한 0) · 감사는 권한자가 자기 작업공간 줄만
grant select on public.growth_rule_status, public.grant_collect_runs, public.grant_notices, public.grant_notice_versions to authenticated;
grant select on public.growth_audit, public.growth_items, public.growth_item_events, public.growth_installations, public.growth_connect_reads,
                public.growth_consultations, public.growth_consultation_events to authenticated;

drop policy if exists "Growth admins read rule status" on public.growth_rule_status;
create policy "Growth admins read rule status" on public.growth_rule_status for select to authenticated using (public.growth_admin());
drop policy if exists "Growth admins read collect runs" on public.grant_collect_runs;
create policy "Growth admins read collect runs" on public.grant_collect_runs for select to authenticated using (public.growth_admin());
drop policy if exists "Growth admins read notices" on public.grant_notices;
create policy "Growth admins read notices" on public.grant_notices for select to authenticated using (public.growth_admin());
drop policy if exists "Growth admins read notice versions" on public.grant_notice_versions;
create policy "Growth admins read notice versions" on public.grant_notice_versions for select to authenticated using (public.growth_admin());

do $$
declare t text;
begin
  foreach t in array array['growth_items', 'growth_item_events', 'growth_consultations', 'growth_consultation_events', 'growth_installations'] loop
    execute format('drop policy if exists "Growth admins read workspace rows" on public.%I', t);
    execute format('create policy "Growth admins read workspace rows" on public.%I for select to authenticated using (public.growth_admin() and public.is_workspace_member(workspace_id))', t);
    execute format('drop policy if exists "zz View consent gate" on public.%I', t);
    execute format('create policy "zz View consent gate" on public.%I as restrictive for all to authenticated using (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[]))) with check (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])))', t);
    execute format('drop trigger if exists zz_workspace_id_lock on public.%I', t);
    execute format('create trigger zz_workspace_id_lock before update of workspace_id on public.%I for each row execute function public.workspace_id_lock()', t);
  end loop;
end $$;
drop policy if exists "Growth admins read workspace audit" on public.growth_audit;
create policy "Growth admins read workspace audit" on public.growth_audit for select to authenticated
  using (workspace_id is not null and public.growth_admin() and public.is_workspace_member(workspace_id));
drop policy if exists "zz View consent gate" on public.growth_audit;
create policy "zz View consent gate" on public.growth_audit as restrictive for all to authenticated
  using (workspace_id is null or not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])));
drop policy if exists "Growth admins read connect reads" on public.growth_connect_reads;
create policy "Growth admins read connect reads" on public.growth_connect_reads for select to authenticated
  using (public.growth_admin() and exists (select 1 from public.growth_installations g where g.id = installation_id and public.is_workspace_member(g.workspace_id)));

-- 같은 작업공간 지킴 — 업체 · 설치 · 항목이 그 작업공간 것이어야 한다(0036 지킴과 같은 뜻)
create or replace function public.growth_same_ws_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.operations_clients c where c.id = new.operations_client_id and c.workspace_id = new.workspace_id) then
    raise exception '다른 워크스페이스의 업체에는 넣을 수 없습니다.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.growth_same_ws_guard() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['growth_items', 'growth_installations', 'growth_consultations'] loop
    execute format('drop trigger if exists zz_growth_same_ws on public.%I', t);
    execute format('create trigger zz_growth_same_ws before insert or update of workspace_id, operations_client_id on public.%I for each row execute function public.growth_same_ws_guard()', t);
  end loop;
end $$;

-- (묶음: 맨 아래에서 한 번에 commit)

-- 표 13 · 내부 함수(규칙 · 수집 상태 · 항목 · 설치 · 상담) · 설치 함수(연결 · 확인 · 항목 · 상태 · 상담 · 상담 진행) · 수집 함수 3(비밀값).

-- ───────────────────────────── 0038 중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704) ─────────────────────────────
-- 20261130000038_growth_phase2.sql
--
-- 중앙 성장관리 2단계(대표 2026-11-30 지시 '운영 적용 전 최종 보완') — 0037 위에 더하기만.
--   1) 서비스 등록부(growth_service_registry) · 공식 출처 등록부(growth_source_registry) — 모르는 서비스 번호 · 임의의 출처 번호로는 켜지지도 · 공개되지도 않는다.
--   2) 규칙 관문 일치 — 화면 관문(src/services/growth/rules.ts liveGate)과 같은 것을 DB(growth_rule_live)가 본다:
--      등록된 서비스 · 서비스의 고정 공개 정책 · 출처의 실제 검증 범위(full) · 전문가 검증(사람 · 때 · 판) · 규칙 판 · 법령 시행 시작/끝 · 다시 볼 날 · 회사 필수 자격.
--   3) 공고 상태(정정 · 취소) · 금액 구조(회사당 최대 · 실제 범위 · 사업 전체 예산 · 자부담 · 지원 비율 · 방식 · 공식 출처 · 검증) — 검증 안 된 금액은 고객에게 '확인 필요'.
--   4) 항목 — 공식 자격 확인(eligibility)을 담당자 승인과 따로 · 고객용 적합도(customer_fit)를 내부 적합도와 따로 · 공고 판(notice_version) · 법정 의무 · 보완 과제.
--   5) 고객사 AX 사용자 인증 — 설치 키는 회사(AX)만 알려 준다. 대표 · 승인된 성장관리 담당자만(사용자 등록 · 동의 판 · 철회) · 계정마다 열람 기록.
--   6) 서비스 전체 숨김 · 기간 보류 — 새 공고 · 새 과세연도에도 그대로 · 법정 의무는 숨기지 못함.
--   7) 홈페이지(My MIRAE) 계정 길 — 0006 portal_client_links 를 그대로 써서 AX 와 같은 항목 · 같은 상태.
--   8) 센터 — 일괄 발행(미리보기 뒤 · 한 번에) · 보완 과제 · 다시 볼 항목 · 업체 타임라인 · 닫힌/취소 공고 정리.
--   9) 잠금 순서 하나: 설치(growth_installations) → 비밀값 → 사용자 → 항목. 연결 토큰 · 교환 · 멈춤 · 해제가 서로 엇갈려 막히지 않게.
--
-- 원칙: 추가만(표 7 · 열 · 함수 · 정책). 0037 의 함수는 같은 이름 · 같은 인자로 다시 정의(응답은 칸을 더하기만) — 예전 표 · 열 삭제 0.
-- 먼저 있어야 하는 것: 0037. 되돌리기: supabase/manual/rollback_0038.sql · 확인: supabase/manual/verify_after_0038.sql
-- 운영 적용 · 실제 고객사 연결 · 예약 실행은 대표 승인 뒤(docs/GROWTH_MASTER_PLAN.md).

-- (묶음: 거래는 맨 위 begin 하나)

do $$
begin
  if to_regclass('public.growth_items') is null or to_regproc('public.growth_rule_live') is null or to_regproc('public.growth_connect_resolve') is null then
    raise exception '0038 은 0037(중앙 성장관리)을 넣은 뒤에 넣습니다.';
  end if;
end $$;

-- 오늘(한국 시각)
create or replace function public.growth_today()
returns date
language sql
stable
set search_path = public
as $$ select (now() at time zone 'Asia/Seoul')::date $$;
revoke all on function public.growth_today() from public, anon, authenticated;

-- 지금 받는 동의 판 — 바뀌면 사용자마다 다시 동의해야 항목 · 상담이 열린다
create or replace function public.growth_consent_version()
returns text
language sql
immutable
set search_path = public
as $$ select 'gc-2026-11-30'::text $$;
revoke all on function public.growth_consent_version() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. 서비스 등록부 — 코드 서비스 마스터(catalog.ts)와 같은 120줄(test:growthnet 이 맞춰 본다) · 공개 정책은 서비스마다 고정(바꾸는 함수 없음)
-- ---------------------------------------------------------------------
create table if not exists public.growth_service_registry (
  service_id   text primary key check (service_id ~ '^[A-Z]{2,5}[0-9]{2}$'),
  category     text not null check (category ~ '^[A-Z]{2,5}$'),
  label        text not null check (char_length(label) between 1 and 60),
  publication  text not null check (publication in ('PUBLIC_AUTO', 'REVIEW_REQUIRED', 'EXPERT_ONLY')),
  scope_kind   text not null check (scope_kind in ('notice', 'tax_year', 'cert_validity', 'cycle_year', 'event', 'once')),
  priority     boolean not null default false,
  expert_only  boolean not null default false,
  insurance    boolean not null default false,
  obligation   boolean not null default false,
  retired      boolean not null default false,
  updated_at   timestamptz not null default now(),
  check (expert_only = (publication = 'EXPERT_ONLY')),
  check (not insurance or expert_only),
  check (not (obligation and expert_only))
);
comment on table public.growth_service_registry is
  '성장관리 서비스 등록부(코드 서비스 마스터와 같은 120줄). 공개 정책(PUBLIC_AUTO · REVIEW_REQUIRED · EXPERT_ONLY)은 서비스마다 고정 — 화면 · 함수 인자로 바꾸지 못한다. 없는 번호는 항목 · 규칙 모두 거절.';

insert into public.growth_service_registry (service_id, category, label, publication, scope_kind, priority, expert_only, insurance, obligation) values
  ('FIN01', 'FIN', '신보 일반보증', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIN02', 'FIN', '신보 스타트업', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIN03', 'FIN', '기보 기술보증', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIN04', 'FIN', '지역신보', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIN05', 'FIN', '중진공 정책자금', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIN06', 'FIN', '소진공 정책자금', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIN07', 'FIN', '은행 금융 · 보증료/이차보전', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIN08', 'FIN', '대출 만기 · 보증전환 검토', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('GOV01', 'GOV', '사업화 지원', 'PUBLIC_AUTO', 'notice', true, false, false, false),
  ('GOV02', 'GOV', 'AX · 디지털전환', 'PUBLIC_AUTO', 'notice', true, false, false, false),
  ('GOV03', 'GOV', '스마트공장', 'PUBLIC_AUTO', 'notice', true, false, false, false),
  ('GOV04', 'GOV', '혁신바우처', 'PUBLIC_AUTO', 'notice', true, false, false, false),
  ('GOV05', 'GOV', '지역특화사업', 'PUBLIC_AUTO', 'notice', true, false, false, false),
  ('GOV06', 'GOV', '시설 · 장비 지원', 'PUBLIC_AUTO', 'notice', true, false, false, false),
  ('GOV07', 'GOV', '교육 · 멘토링', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('GOV08', 'GOV', '입주공간 · 창업보육', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('CERT01', 'CERT', '벤처확인', 'PUBLIC_AUTO', 'cert_validity', true, false, false, false),
  ('CERT02', 'CERT', '메인비즈', 'PUBLIC_AUTO', 'cert_validity', true, false, false, false),
  ('CERT03', 'CERT', '이노비즈', 'PUBLIC_AUTO', 'cert_validity', true, false, false, false),
  ('CERT04', 'CERT', 'ISO9001', 'PUBLIC_AUTO', 'cert_validity', false, false, false, false),
  ('CERT05', 'CERT', 'ISO14001', 'PUBLIC_AUTO', 'cert_validity', false, false, false, false),
  ('CERT06', 'CERT', '여성기업', 'PUBLIC_AUTO', 'cert_validity', true, false, false, false),
  ('CERT07', 'CERT', '장애인기업', 'PUBLIC_AUTO', 'cert_validity', false, false, false, false),
  ('CERT08', 'CERT', 'NET/NEP 등 기술인증', 'REVIEW_REQUIRED', 'cert_validity', false, false, false, false),
  ('RD01', 'RD', '기업부설연구소', 'PUBLIC_AUTO', 'once', true, false, false, false),
  ('RD02', 'RD', '연구개발전담부서', 'PUBLIC_AUTO', 'once', true, false, false, false),
  ('RD03', 'RD', '연구인력 요건', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('RD04', 'RD', '연구노트 · 비용 증빙', 'PUBLIC_AUTO', 'cycle_year', false, false, false, false),
  ('RD05', 'RD', '연구개발비 사전심사', 'REVIEW_REQUIRED', 'tax_year', false, false, false, false),
  ('RD06', 'RD', 'R&D 공모', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('RD07', 'RD', '기술사업화', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('RD08', 'RD', '연구조직 변경 · 사후관리', 'PUBLIC_AUTO', 'event', true, false, false, true),
  ('IP01', 'IP', '특허 출원', 'PUBLIC_AUTO', 'once', true, false, false, false),
  ('IP02', 'IP', '특허 등록', 'PUBLIC_AUTO', 'once', true, false, false, false),
  ('IP03', 'IP', '상표', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('IP04', 'IP', '디자인', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('IP05', 'IP', '실용신안', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('IP06', 'IP', '권리 유지', 'PUBLIC_AUTO', 'event', false, false, false, false),
  ('IP07', 'IP', '기술이전 · 라이선스', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('IP08', 'IP', 'IP금융', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('TAX01', 'TAX', '경정청구', 'PUBLIC_AUTO', 'tax_year', true, false, false, false),
  ('TAX02', 'TAX', '창업중소기업 감면', 'REVIEW_REQUIRED', 'tax_year', true, false, false, false),
  ('TAX03', 'TAX', '창업벤처 감면', 'REVIEW_REQUIRED', 'tax_year', true, false, false, false),
  ('TAX04', 'TAX', '중소기업 특별세액감면', 'REVIEW_REQUIRED', 'tax_year', true, false, false, false),
  ('TAX05', 'TAX', '연구개발 세액공제', 'REVIEW_REQUIRED', 'tax_year', true, false, false, false),
  ('TAX06', 'TAX', '고용 관련 세액공제', 'REVIEW_REQUIRED', 'tax_year', true, false, false, false),
  ('TAX07', 'TAX', '투자 세액공제', 'REVIEW_REQUIRED', 'tax_year', true, false, false, false),
  ('TAX08', 'TAX', '이월공제 · 결손금 검토', 'REVIEW_REQUIRED', 'tax_year', true, false, false, false),
  ('PAY01', 'PAY', '대표 급여', 'REVIEW_REQUIRED', 'cycle_year', false, false, false, false),
  ('PAY02', 'PAY', '임원 상여', 'REVIEW_REQUIRED', 'cycle_year', false, false, false, false),
  ('PAY03', 'PAY', '배당', 'REVIEW_REQUIRED', 'cycle_year', false, false, false, false),
  ('PAY04', 'PAY', '임원퇴직금', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('PAY05', 'PAY', '적법한 비용 정산', 'REVIEW_REQUIRED', 'cycle_year', false, false, false, false),
  ('PAY06', 'PAY', '급여 · 배당 비교', 'REVIEW_REQUIRED', 'cycle_year', false, false, false, false),
  ('PAY07', 'PAY', '보상규정 점검', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('PAY08', 'PAY', '법인자금 적법 활용 종합상담', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('FIS01', 'FIS', '가결산', 'PUBLIC_AUTO', 'cycle_year', true, false, false, false),
  ('FIS02', 'FIS', '확정 결산', 'PUBLIC_AUTO', 'cycle_year', true, false, false, true),
  ('FIS03', 'FIS', '부채 · 이자부담', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('FIS04', 'FIS', '자본잠식', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('FIS05', 'FIS', '가지급금', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIS06', 'FIS', '가수금', 'REVIEW_REQUIRED', 'event', true, false, false, false),
  ('FIS07', 'FIS', '이익잉여금', 'REVIEW_REQUIRED', 'cycle_year', true, false, false, false),
  ('FIS08', 'FIS', '매출채권 · 재고 관리', 'PUBLIC_AUTO', 'cycle_year', false, false, false, false),
  ('CORP01', 'CORP', '정관', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('CORP02', 'CORP', '변경등기', 'PUBLIC_AUTO', 'event', false, false, false, true),
  ('CORP03', 'CORP', '임원 임기', 'PUBLIC_AUTO', 'event', true, false, false, true),
  ('CORP04', 'CORP', '정기주주총회', 'PUBLIC_AUTO', 'cycle_year', true, false, false, true),
  ('CORP05', 'CORP', '주주명부', 'PUBLIC_AUTO', 'event', false, false, false, false),
  ('CORP06', 'CORP', '증자', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('CORP07', 'CORP', '사업목적 변경', 'PUBLIC_AUTO', 'event', false, false, false, false),
  ('CORP08', 'CORP', '계약 · 법인 기록 관리', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('LAB01', 'LAB', '근로계약', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('LAB02', 'LAB', '급여 · 최저임금 점검', 'PUBLIC_AUTO', 'cycle_year', false, false, false, false),
  ('LAB03', 'LAB', '4대보험', 'PUBLIC_AUTO', 'cycle_year', true, false, false, true),
  ('LAB04', 'LAB', '원천세', 'PUBLIC_AUTO', 'cycle_year', true, false, false, true),
  ('LAB05', 'LAB', '퇴직연금', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('LAB06', 'LAB', '채용지원', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('LAB07', 'LAB', '고용유지 · 장려금', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('LAB08', 'LAB', '육아휴직 · 가족친화', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('RISK01', 'RISK', '산업안전', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('RISK02', 'RISK', '개인정보', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('RISK03', 'RISK', '정보보안', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('RISK04', 'RISK', '계약 리스크', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('RISK05', 'RISK', '재난 · 복구', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('RISK06', 'RISK', '거래처 신용 · 채권보험', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('RISK07', 'RISK', '법적 의무 일정', 'PUBLIC_AUTO', 'cycle_year', false, false, false, true),
  ('RISK08', 'RISK', '보험 검토(내부 전문가 전용)', 'EXPERT_ONLY', 'once', false, true, true, false),
  ('SALES01', 'SALES', '공공조달 기초', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('SALES02', 'SALES', '나라장터', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('SALES03', 'SALES', '직접생산확인', 'PUBLIC_AUTO', 'cert_validity', false, false, false, false),
  ('SALES04', 'SALES', '벤처나라', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('SALES05', 'SALES', '수출바우처', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('SALES06', 'SALES', '해외규격인증', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('SALES07', 'SALES', '무역보험', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('SALES08', 'SALES', '신규판로 · 마케팅', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX01', 'AX', '업무진단', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX02', 'AX', 'AX MVP', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX03', 'AX', '본업 실증', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX04', 'AX', '운영 안정화', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX05', 'AX', '고객 플랫폼', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX06', 'AX', '데이터 품질', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX07', 'AX', '기술자산 · IP 증빙', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('AX08', 'AX', '신사업 검증', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('SITE01', 'SITE', '공장 매입', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('SITE02', 'SITE', '공장 이전', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('SITE03', 'SITE', '설비 증설', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('SITE04', 'SITE', '시설자금', 'REVIEW_REQUIRED', 'event', false, false, false, false),
  ('SITE05', 'SITE', '에너지효율', 'PUBLIC_AUTO', 'notice', false, false, false, false),
  ('SITE06', 'SITE', '안전시설', 'PUBLIC_AUTO', 'once', false, false, false, false),
  ('SITE07', 'SITE', '사업용 부동산 세제 검토', 'EXPERT_ONLY', 'once', false, true, false, false),
  ('SITE08', 'SITE', '임대차 · 입주', 'PUBLIC_AUTO', 'event', false, false, false, false),
  ('VALUE01', 'VALUE', '기업가치', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('VALUE02', 'VALUE', '투자유치', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('VALUE03', 'VALUE', '지분구조', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('VALUE04', 'VALUE', '사업전환', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('VALUE05', 'VALUE', '사업재편', 'REVIEW_REQUIRED', 'once', false, false, false, false),
  ('VALUE06', 'VALUE', '가업승계', 'EXPERT_ONLY', 'once', false, true, false, false),
  ('VALUE07', 'VALUE', '주식소각 · 자본거래', 'EXPERT_ONLY', 'once', false, true, false, false),
  ('VALUE08', 'VALUE', 'M&A', 'EXPERT_ONLY', 'once', false, true, false, false)
on conflict (service_id) do update set
  category = excluded.category, label = excluded.label, publication = excluded.publication, scope_kind = excluded.scope_kind,
  priority = excluded.priority, expert_only = excluded.expert_only, insurance = excluded.insurance, obligation = excluded.obligation, updated_at = now();

-- 전문가 전용 — 예전 목록(0037)에 등록부를 더해 본다(둘 중 하나라도 전문가 전용이면 전문가 전용)
create or replace function public.growth_expert_only(p_service_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(p_service_id, '') in ('RISK08', 'SITE07', 'VALUE06', 'VALUE07', 'VALUE08')
      or coalesce((select r.expert_only or r.insurance from public.growth_service_registry r where r.service_id = p_service_id), false)
$$;
revoke all on function public.growth_expert_only(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. 공식 출처 등록부 — 처음엔 코드(sources.ts) 그대로(존재 · 일부 확인). 'full' 은 검증한 사람 · 때와 함께 권한자만.
-- ---------------------------------------------------------------------
create table if not exists public.growth_source_registry (
  source_id   text primary key check (source_id ~ '^L[0-9]{2}$'),
  title       text not null check (char_length(title) between 1 and 120),
  url         text not null check (char_length(url) <= 300 and url ~* '^https://[^[:space:]<>"]+$'),
  scope       text not null default 'existence' check (scope in ('existence', 'partial', 'full')),
  checked_at  date not null,
  review_due  date not null,
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  limits      text not null default '' check (char_length(limits) <= 300),
  updated_at  timestamptz not null default now(),
  check (scope <> 'full' or (verified_by is not null and verified_at is not null))
);
comment on table public.growth_source_registry is
  '공식 출처 등록부. 규칙은 이 번호로만 출처를 가리킨다(없는 번호 = 거절). 자동 공개는 출처가 전문 검증(full) · 다시 볼 날 안 지남일 때만.';

insert into public.growth_source_registry (source_id, title, url, scope, checked_at, review_due, limits) values
  ('L01', '조세특례제한법 제6조제2항(창업벤처 세액감면)', 'https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031125999', 'partial', '2026-11-30', '2026-12-31', '창업 후 3년 · 2027-12-31 · 50% · 기산 · 제1항 제외 · 확인 취소/만료. 시행령 · 업종 · 개별 적용은 추가 검토.'),
  ('L02', '국세기본법 제45조의2(경정 등의 청구)', 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1032258625', 'partial', '2026-11-30', '2026-12-31', '일반 5년 및 개별 예외. 세목 · 과세연도별 확인.'),
  ('L03', '이노비즈 운영규정', 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280952&chrClsCd=010201', 'partial', '2026-11-30', '2026-12-31', '2026-06-22 시행 · 업력 3년 · 업종 요건. 제외 · 평가 세부 검증 필요.'),
  ('L04', '메인비즈 운영규정', 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280984', 'partial', '2026-11-30', '2026-12-31', '업력 3년 기본. 제외 및 업력 산정 예외 확인 필요.'),
  ('L05', '연구소 · 전담부서 신규신고 요건', 'https://www.rnd.or.kr/user/newly/requirements.do', 'partial', '2026-11-30', '2026-12-31', '인적 · 물적 요건 및 대표 · 학력 예외. 연구조직 인정과 세액공제는 별도.'),
  ('L06', '2026 중진공 정책자금 변경공고(기업마당)', 'https://bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128114', 'existence', '2026-11-30', '2026-12-07', '공고 존재 및 자금 구분 확인. 첨부 세부 조건 미검증.'),
  ('L07', '2026 소진공 정책자금 변경공고(기업마당)', 'https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128098', 'existence', '2026-11-30', '2026-12-07', '변경공고 존재 확인. 자금별 세부 조건 미검증.'),
  ('L08', '기업마당 공고 API', 'https://bizinfo.go.kr/apiList.do', 'existence', '2026-11-30', '2026-12-31', '공식 공고 API 제공 확인. 실제 키 · 응답 · 이용조건 · 쪽 나눔 한계는 운영 키로 검증 필요.'),
  ('L09', '세무사법 제2조의2(소개 · 알선 대가 금지)', 'https://www.law.go.kr/lsInfoP.do?efYd=20260624&lsiSeq=280355', 'partial', '2026-11-30', '2026-12-31', '세무대리 소개 · 알선 대가 금지. 업무 · 수익모델 별도 검토.'),
  ('L10', '금융소비자보호법 제12조(판매업자 등록)', 'https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1025059005', 'partial', '2026-11-30', '2026-12-31', '판매 · 대리 · 중개 · 자문업 등록. 정책자금별 적용 · 허용 업무 별도 검토.'),
  ('L11', '소상공인기본법 제2조', 'https://law.go.kr/lsInfoP.do?ancYnChk=0&lsId=013671', 'partial', '2026-11-30', '2026-12-31', '소기업 및 근로자 요건. 특례와 시행일 별도.'),
  ('L12', '소상공인기본법 시행령 제3조', 'https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lspttninfSeq=164825', 'partial', '2026-11-30', '2026-12-31', '업종별 10/5명 미만 및 상시근로자 산정. 매출액 표 · 예외 전체는 후속 검증.'),
  ('L13', '중진공 융자제한기업', 'https://search.kosmes.or.kr/nsh/SH/SBI/SHSBI002M0.do', 'existence', '2026-11-30', '2026-12-07', '소상공인 제조업 · 혁신성장 · 초격차 · 신산업 등 예외 및 자금별 조건. 개별 공고별 세부 적용 필요.'),
  ('L14', '중진공 정책자금 절차', 'https://hp.kosmes.or.kr/nsh/SH/SBI/SHSBI003M0.do', 'existence', '2026-11-30', '2026-12-31', '정책우선도 · 평가 · 융자 결정 · 사후관리. 자기 신고와 기관 결정 구분.'),
  ('L15', '신보 공식 FAQ(전환보증)', 'https://www.kodit.or.kr/kodit/na/ntt/selectNttList.do?bbsId=77&mi=2611', 'existence', '2026-11-30', '2026-12-31', '기보 보증 해지 후 신보 전환보증 가능 안내. 상품별 제한 · 실제 조건 별도 확인.'),
  ('L16', '중기부 2026-11-24 중진공 변경공고(제2026-639호)', 'https://www.mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1072735&cbIdx=310', 'existence', '2026-11-30', '2026-12-07', '변경 공고 존재 확인. 첨부 전체 조건 미검증.'),
  ('L17', '중기부 공식 공고 목록(소상공인 정책자금 변경 제2026-616호)', 'https://www.mss.go.kr/site/smba/ex/bbs/List.do?cbIdx=310', 'existence', '2026-11-30', '2026-12-07', '변경 공고 확인. 개별 조건 미검증.'),
  ('L18', '중기부 2026-10-01 중진공 변경공고(혁신성장 공동기준 7차)', 'https://mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1071549&cbIdx=310&parentSeq=1071549', 'existence', '2026-11-30', '2026-12-07', '혁신성장 공동기준 7차 개편 반영 확인. 분야 코드 · 최신 별표 확인 필요.')
on conflict (source_id) do nothing;  -- 다시 실행해도 담당자가 적은 검증 범위 · 한계 글을 덮지 않는다(독립 검토 P3)

-- 출처 검증 범위 적기(권한자만) — full 은 다시 볼 날(오늘 ~ 400일 안) 필수 · 사람 · 때 기록
create or replace function public.growth_source_set(p_source_id text, p_scope text, p_review_due date, p_limits text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_source_registry;
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v from public.growth_source_registry where source_id = p_source_id for update;
  if not found then raise exception '등록되지 않은 출처 번호입니다.' using errcode = '22023'; end if;
  if p_scope is null or p_scope not in ('existence', 'partial', 'full') then raise exception '검증 범위가 틀렸습니다.' using errcode = '22023'; end if;
  if p_review_due is null or p_review_due < public.growth_today() or p_review_due > public.growth_today() + 400 then
    raise exception '다시 볼 날은 오늘부터 400일 안입니다.' using errcode = '22023';
  end if;
  update public.growth_source_registry
     set scope = p_scope, review_due = p_review_due, checked_at = public.growth_today(),
         verified_by = case when p_scope = 'full' then auth.uid() else null end,
         verified_at = case when p_scope = 'full' then now() else null end,
         limits = case when p_limits is null then limits else public.portal_growth_text(p_limits, 300, true) end,
         updated_at = now()
   where source_id = p_source_id returning * into v;
  perform public.growth_log('staff', 'source_set', 'source', p_source_id, null, jsonb_build_object('scope', p_scope, 'review_due', p_review_due));
  return jsonb_build_object('source_id', v.source_id, 'scope', v.scope, 'review_due', v.review_due);
end;
$$;
revoke all on function public.growth_source_set(text, text, date, text) from public, anon;
grant execute on function public.growth_source_set(text, text, date, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. 규칙 상태 — 전문가 검증(사람 · 때 · 판) · 법령 시행 시작/끝 · 회사 필수 자격 필요 여부 · 멈춘 까닭
--    전문가 검증(growth_rule_verify)과 켜기(growth_rule_set_status ACTIVE)는 따로 — 켜려면 같은 판의 검증이 먼저 있어야 한다.
-- ---------------------------------------------------------------------
alter table public.growth_rule_status add column if not exists legal_from date;
alter table public.growth_rule_status add column if not exists legal_to date;
alter table public.growth_rule_status add column if not exists expert_verified_by uuid references auth.users (id) on delete set null;
alter table public.growth_rule_status add column if not exists expert_verified_at timestamptz;
alter table public.growth_rule_status add column if not exists expert_verified_version text check (expert_verified_version is null or char_length(expert_verified_version) between 1 and 20);
alter table public.growth_rule_status add column if not exists eligibility_required boolean not null default true;
alter table public.growth_rule_status add column if not exists suspended_reason text not null default '' check (char_length(suspended_reason) <= 300);

-- 0038 전에 켜 둔 규칙(운영에는 0)은 새 조건(전문가 검증 · 법령 시행일)이 없으므로 멈춤으로 내린다 — 지우지 않음 · 다시 검증하면 켬
update public.growth_rule_status
   set status = 'SUSPENDED', verified_at = null, verified_by = null,
       suspended_reason = '0038: 전문가 검증 · 법령 시행일 기록 전에 켜져 있던 규칙', updated_at = now()
 where status = 'ACTIVE' and (expert_verified_at is null or expert_verified_by is null or legal_from is null or expert_verified_version is distinct from rule_version);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'growth_rule_status_active_v2') then
    alter table public.growth_rule_status add constraint growth_rule_status_active_v2 check (
      status <> 'ACTIVE' or (expert_verified_at is not null and expert_verified_by is not null and expert_verified_version = rule_version
                             and legal_from is not null and (legal_to is null or legal_to >= legal_from)));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'growth_rule_status_legal_range') then
    alter table public.growth_rule_status add constraint growth_rule_status_legal_range check (legal_to is null or legal_from is null or legal_to >= legal_from);
  end if;
end $$;

-- 출처 번호들이 모두 등록부에 있는가 · 모두 전문 검증(full)이고 다시 볼 날 안 지났는가
create or replace function public.growth_sources_known(p_ids text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(cardinality(p_ids), 0) > 0
     and not exists (select 1 from unnest(p_ids) x(id) where not exists (select 1 from public.growth_source_registry r where r.source_id = x.id))
$$;
revoke all on function public.growth_sources_known(text[]) from public, anon, authenticated;

create or replace function public.growth_sources_full(p_ids text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.growth_sources_known(p_ids)
     and not exists (select 1 from unnest(p_ids) x(id) join public.growth_source_registry r on r.source_id = x.id
                      where r.scope <> 'full' or r.review_due < public.growth_today() or r.verified_at is null or r.verified_by is null)
$$;
revoke all on function public.growth_sources_full(text[]) from public, anon, authenticated;

-- 규칙 관문이 막는 까닭(빈 배열 = 자동 공개 가능) — 화면 관문(src/services/growth/rules.ts liveGate)과 같은 이름 · 같은 조건
--   qa:growthconnect 가 같은 경우들을 양쪽에 넣어 까닭 목록까지 맞춰 본다(관문 일치 시험)
create or replace function public.growth_rule_blocks(p_service_id text)
returns text[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  g public.growth_service_registry; s public.growth_rule_status; b text[] := '{}'; v_today date := public.growth_today(); v_row boolean;
begin
  select * into g from public.growth_service_registry where service_id = p_service_id;
  if not found then return array['unknown_service']; end if;
  if g.retired then b := b || 'retired'::text; end if;
  if g.insurance then b := b || 'insurance'::text; end if;
  if g.expert_only or public.growth_expert_only(p_service_id) then b := b || 'expert_only'::text;
  elsif g.publication <> 'PUBLIC_AUTO' then b := b || 'not_public_auto'::text; end if;
  select * into s from public.growth_rule_status where service_id = p_service_id;
  v_row := found;
  if not v_row or s.status <> 'ACTIVE' then b := b || 'not_active'::text;
  elsif s.verified_at is null or s.verified_by is null then b := b || 'not_verified_by_person'::text; end if;
  if v_row and s.publication is distinct from g.publication then b := b || 'publication_mismatch'::text; end if;
  if not v_row or s.expert_verified_at is null or s.expert_verified_by is null then b := b || 'not_expert_verified'::text;
  elsif s.expert_verified_version is distinct from s.rule_version then b := b || 'version_mismatch'::text; end if;
  if not v_row or s.review_due is null then b := b || 'no_review_due'::text;
  elsif s.review_due < v_today then b := b || 'review_overdue'::text; end if;
  if not v_row or s.legal_from is null or s.legal_from > v_today then b := b || 'legal_not_started'::text; end if;
  if v_row and s.legal_to is not null and s.legal_to < v_today then b := b || 'legal_ended'::text; end if;
  if not v_row or coalesce(cardinality(s.source_ids), 0) = 0 then b := b || 'no_official_source'::text;
  else
    if exists (select 1 from unnest(s.source_ids) x(id) where not exists (select 1 from public.growth_source_registry r where r.source_id = x.id)) then
      b := b || 'source_unknown'::text;
    end if;
    if exists (select 1 from unnest(s.source_ids) x(id) join public.growth_source_registry r on r.source_id = x.id
                where r.scope <> 'full' or r.verified_at is null or r.verified_by is null) then
      b := b || 'source_not_full'::text;
    end if;
    if exists (select 1 from unnest(s.source_ids) x(id) join public.growth_source_registry r on r.source_id = x.id
                where r.scope = 'full' and r.verified_at is not null and r.verified_by is not null and r.review_due < v_today) then
      b := b || 'source_overdue'::text;
    end if;
  end if;
  return b;
end;
$$;
revoke all on function public.growth_rule_blocks(text) from public, anon, authenticated;

-- 자동 공개해도 되는 규칙인가 — 막는 까닭이 하나도 없을 때만(서버가 늘 다시 본다)
create or replace function public.growth_rule_live(p_service_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select coalesce(cardinality(public.growth_rule_blocks(p_service_id)), 1) = 0 $$;
revoke all on function public.growth_rule_live(text) from public, anon, authenticated;

-- 센터: 규칙마다 자동 공개 여부와 막는 까닭(권한자만 · 읽기만)
create or replace function public.growth_rule_gates(p_service_ids text[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('service_id', g.service_id, 'live', cardinality(b.blocks) = 0, 'blocks', to_jsonb(b.blocks)) order by g.service_id)
                     from public.growth_service_registry g
                     cross join lateral (select public.growth_rule_blocks(g.service_id) as blocks) b
                    where (p_service_ids is null and (g.priority or exists (select 1 from public.growth_rule_status s where s.service_id = g.service_id)))
                       or g.service_id = any (p_service_ids)), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_rule_gates(text[]) from public, anon;
grant execute on function public.growth_rule_gates(text[]) to authenticated;

-- 이 서비스의 규칙이 지금 멈췄거나 법령 적용이 끝났는가(승인된 항목도 내린다)
create or replace function public.growth_rule_stopped(p_service_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.growth_rule_status s where s.service_id = p_service_id
                  and (s.status = 'SUSPENDED' or (s.legal_to is not null and s.legal_to < public.growth_today())))
$$;
revoke all on function public.growth_rule_stopped(text) from public, anon, authenticated;

-- 전문가 검증 기록(켜지 않는다) — 등록된 서비스 · 등록된 출처 · 법령 시행 시작일 · 다시 볼 날 필수
create or replace function public.growth_rule_verify(
  p_service_id text, p_rule_version text, p_source_ids text[], p_legal_from date, p_legal_to date, p_review_due date,
  p_eligibility_required boolean default true, p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare g public.growth_service_registry; s public.growth_rule_status; v_ver text := btrim(coalesce(p_rule_version, ''));
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into g from public.growth_service_registry where service_id = p_service_id;
  if not found or g.retired then raise exception '등록되지 않은 서비스입니다.' using errcode = '22023'; end if;
  if g.expert_only or g.insurance then raise exception '전문가 전용 서비스는 규칙으로 켜지 않습니다.' using errcode = '22023'; end if;
  if v_ver !~ '^[0-9]+\.[0-9]+\.[0-9]+$' then raise exception '규칙 판은 1.2.3 모양입니다.' using errcode = '22023'; end if;
  if not public.growth_sources_known(p_source_ids) then raise exception '등록된 공식 출처 번호가 필요합니다.' using errcode = '22023'; end if;
  if p_legal_from is null or (p_legal_to is not null and p_legal_to < p_legal_from) then raise exception '법령 시행 시작일(과 끝날)이 필요합니다.' using errcode = '22023'; end if;
  if p_review_due is null or p_review_due < public.growth_today() or p_review_due > public.growth_today() + 400 then
    raise exception '다시 볼 날은 오늘부터 400일 안입니다.' using errcode = '22023';
  end if;
  select * into s from public.growth_rule_status where service_id = p_service_id for update;
  if not found then
    insert into public.growth_rule_status (service_id, status, publication, rule_version, source_ids, review_due, note, legal_from, legal_to,
                                           expert_verified_by, expert_verified_at, expert_verified_version, eligibility_required)
    values (p_service_id, 'REVIEW_REQUIRED', g.publication, v_ver, p_source_ids, p_review_due, public.portal_growth_text(p_note, 500, true),
            p_legal_from, p_legal_to, auth.uid(), now(), v_ver, coalesce(p_eligibility_required, true));
  else
    update public.growth_rule_status
       set publication = g.publication, rule_version = v_ver, source_ids = p_source_ids, review_due = p_review_due,
           legal_from = p_legal_from, legal_to = p_legal_to, eligibility_required = coalesce(p_eligibility_required, true),
           expert_verified_by = auth.uid(), expert_verified_at = now(), expert_verified_version = v_ver,
           -- 다시 검증하면 켜짐을 내린다(판 · 법령일 · 자격 조건이 바뀔 수 있다 — 검증과 켜기는 따로 · 다시 켜야 한다 · 독립 검토 P3)
           status = case when s.status = 'ACTIVE' then 'REVIEW_REQUIRED' else s.status end,
           verified_at = case when s.status = 'ACTIVE' then null else s.verified_at end,
           verified_by = case when s.status = 'ACTIVE' then null else s.verified_by end,
           note = public.portal_growth_text(p_note, 500, true), updated_at = now()
     where service_id = p_service_id;
  end if;
  perform public.growth_log('staff', 'rule_verify', 'rule', p_service_id, null,
    jsonb_build_object('version', v_ver, 'sources', p_source_ids, 'legal_from', p_legal_from, 'legal_to', p_legal_to, 'review_due', p_review_due));
  return jsonb_build_object('service_id', p_service_id, 'verified_version', v_ver);
end;
$$;
revoke all on function public.growth_rule_verify(text, text, text[], date, date, date, boolean, text) from public, anon;
grant execute on function public.growth_rule_verify(text, text, text[], date, date, date, boolean, text) to authenticated;

-- 켜짐 상태 바꾸기(0037 과 같은 인자) — 이제 등록된 서비스 · 서비스의 고정 공개 정책 · 등록된 출처만.
-- ACTIVE: 같은 판의 전문가 검증 · 법령 시행 중 · 다시 볼 날 · 출처 모두 full 이 있어야 한다. 하나라도 없으면 거절.
create or replace function public.growth_rule_set_status(
  p_service_id text, p_status text, p_publication text, p_rule_version text default '0.1.0',
  p_review_due date default null, p_source_ids text[] default '{}', p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare g public.growth_service_registry; s public.growth_rule_status; v_ver text := coalesce(p_rule_version, '0.1.0'); v_found boolean;
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into g from public.growth_service_registry where service_id = p_service_id;
  if not found or g.retired then raise exception '등록되지 않은 서비스입니다.' using errcode = '22023'; end if;
  if p_status is null or p_status not in ('DRAFT', 'REVIEW_REQUIRED', 'ACTIVE', 'SUSPENDED', 'EXPERT_ONLY') then raise exception '상태가 틀렸습니다.' using errcode = '22023'; end if;
  if p_publication is distinct from g.publication then
    raise exception '서비스의 공개 정책(%)은 바꿀 수 없습니다.', g.publication using errcode = '22023';
  end if;
  if (g.expert_only or g.insurance) and p_status <> 'EXPERT_ONLY' then
    raise exception '전문가 전용 서비스는 켜지 않습니다(고객 화면 노출 금지).' using errcode = '22023';
  end if;
  if p_status = 'EXPERT_ONLY' and not g.expert_only then raise exception '전문가 전용 서비스가 아닙니다.' using errcode = '22023'; end if;
  if coalesce(cardinality(p_source_ids), 0) > 0 and not public.growth_sources_known(p_source_ids) then
    raise exception '등록되지 않은 출처 번호가 있습니다.' using errcode = '22023';
  end if;
  select * into s from public.growth_rule_status where service_id = p_service_id for update;
  v_found := found;
  if p_status = 'ACTIVE' then
    if not v_found or s.expert_verified_at is null or s.expert_verified_version is distinct from v_ver then
      raise exception '켜기 전에 같은 판(%)의 전문가 검증 기록이 필요합니다.', v_ver using errcode = '22023';
    end if;
    if p_review_due is null or p_review_due < public.growth_today() then raise exception '다시 볼 날(오늘 이후)이 필요합니다.' using errcode = '22023'; end if;
    if not public.growth_sources_full(p_source_ids) then raise exception '켜려면 출처가 모두 전문 검증(full)이어야 합니다.' using errcode = '22023'; end if;
    if s.legal_from is null or s.legal_from > public.growth_today() or (s.legal_to is not null and s.legal_to < public.growth_today()) then
      raise exception '법령 시행 기간 밖에서는 켜지 않습니다.' using errcode = '22023';
    end if;
  end if;
  if not v_found then
    insert into public.growth_rule_status (service_id, status, publication, rule_version, source_ids, review_due, note, suspended_reason, updated_at)
    values (p_service_id, p_status, g.publication, v_ver, coalesce(p_source_ids, '{}'), p_review_due, public.portal_growth_text(p_note, 500, true),
            case when p_status = 'SUSPENDED' then public.portal_growth_text(p_note, 300, true) else '' end, now());
  else
    update public.growth_rule_status
       set status = p_status, publication = g.publication, rule_version = v_ver, source_ids = coalesce(p_source_ids, '{}'),
           verified_at = case when p_status = 'ACTIVE' then now() end, verified_by = case when p_status = 'ACTIVE' then auth.uid() end,
           review_due = p_review_due, note = public.portal_growth_text(p_note, 500, true),
           suspended_reason = case when p_status = 'SUSPENDED' then public.portal_growth_text(p_note, 300, true) else '' end, updated_at = now()
     where service_id = p_service_id;
  end if;
  perform public.growth_log('staff', 'rule_status', 'rule', p_service_id, null, jsonb_build_object('status', p_status, 'publication', g.publication, 'version', v_ver));
  return jsonb_build_object('service_id', p_service_id, 'status', p_status, 'live', public.growth_rule_live(p_service_id));
end;
$$;
revoke all on function public.growth_rule_set_status(text, text, text, text, date, text[], text) from public, anon;
grant execute on function public.growth_rule_set_status(text, text, text, text, date, text[], text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. 공고 — 정정 · 취소 상태 · 금액 구조(검증한 것만 고객에게)
--    사업 전체 예산(program_budget_total)은 고객 응답에 싣지 않는다 — 회사당 금액으로 오해하지 않게.
-- ---------------------------------------------------------------------
alter table public.grant_notices add column if not exists notice_status text not null default 'normal' check (notice_status in ('normal', 'corrected', 'cancelled'));
alter table public.grant_notices add column if not exists status_changed_at timestamptz;
alter table public.grant_notices add column if not exists amount_per_company_max bigint check (amount_per_company_max is null or amount_per_company_max between 0 and 1000000000000);
alter table public.grant_notices add column if not exists amount_range_min bigint check (amount_range_min is null or amount_range_min between 0 and 1000000000000);
alter table public.grant_notices add column if not exists amount_range_max bigint check (amount_range_max is null or amount_range_max between 0 and 1000000000000);
alter table public.grant_notices add column if not exists program_budget_total bigint check (program_budget_total is null or program_budget_total between 0 and 100000000000000);
alter table public.grant_notices add column if not exists self_pay_ratio numeric(5, 2) check (self_pay_ratio is null or self_pay_ratio between 0 and 100);
alter table public.grant_notices add column if not exists support_ratio numeric(5, 2) check (support_ratio is null or support_ratio between 0 and 100);
alter table public.grant_notices add column if not exists support_method text not null default 'unknown'
  check (support_method in ('grant', 'loan', 'guarantee', 'voucher', 'tax', 'in_kind', 'mixed', 'unknown'));
alter table public.grant_notices add column if not exists amount_source text not null default '' check (char_length(amount_source) <= 300);
alter table public.grant_notices add column if not exists amount_note text not null default '' check (char_length(amount_note) <= 200);
alter table public.grant_notices add column if not exists amount_verified boolean not null default false;
alter table public.grant_notices add column if not exists amount_verified_by uuid references auth.users (id) on delete set null;
alter table public.grant_notices add column if not exists amount_verified_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'grant_notices_amount_shape') then
    alter table public.grant_notices add constraint grant_notices_amount_shape check (
      (amount_range_min is null or amount_range_max is null or amount_range_min <= amount_range_max)
      and (amount_range_max is null or amount_per_company_max is null or amount_range_max <= amount_per_company_max)
      and (amount_per_company_max is null or program_budget_total is null or amount_per_company_max <= program_budget_total)
      and (self_pay_ratio is null or support_ratio is null or self_pay_ratio + support_ratio <= 100));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'grant_notices_amount_verified') then
    alter table public.grant_notices add constraint grant_notices_amount_verified check (
      not amount_verified or (amount_source <> '' and amount_verified_by is not null and amount_verified_at is not null
                              and (amount_per_company_max is not null or amount_range_max is not null or support_ratio is not null)));
  end if;
end $$;

-- 제목으로 정정 · 취소를 알아본다(올리기만 — 취소를 정상으로 저절로 되돌리지 않음 · 사람은 growth_notice_set_status 로)
create or replace function public.growth_notice_title_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v text := regexp_replace(coalesce(new.title, ''), '\s+', '', 'g');
begin
  if v ~ '(공고취소|취소공고|[\[\(【<]취소[\]\)】>]|모집취소|사업취소)' then
    if new.notice_status is distinct from 'cancelled' then new.notice_status := 'cancelled'; new.status_changed_at := now(); end if;
  elsif v ~ '(정정공고|변경공고|[\[\(【<](정정|변경|수정)[^\]\)】>]{0,6}[\]\)】>]|^(정정|변경)\))' then
    if coalesce(new.notice_status, 'normal') = 'normal' then new.notice_status := 'corrected'; new.status_changed_at := now(); end if;
  end if;
  return new;
end;
$$;
revoke all on function public.growth_notice_title_status() from public, anon, authenticated;
drop trigger if exists zz_growth_notice_title_status on public.grant_notices;
create trigger zz_growth_notice_title_status before insert or update of title on public.grant_notices
  for each row execute function public.growth_notice_title_status();

-- 담당자: 공고 상태(정정 · 취소 · 정상) — 정정 · 취소는 판을 하나 올려 그 공고로 만든 추천을 모두 다시 보게 한다
create or replace function public.growth_notice_set_status(p_notice_id uuid, p_status text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare n public.grant_notices;
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('normal', 'corrected', 'cancelled') then raise exception '상태가 틀렸습니다.' using errcode = '22023'; end if;
  select * into n from public.grant_notices where id = p_notice_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if n.notice_status = p_status then return jsonb_build_object('id', n.id, 'status', n.notice_status, 'version', n.version); end if;
  update public.grant_notices
     set notice_status = p_status, status_changed_at = now(),
         version = case when p_status in ('corrected', 'cancelled') then version + 1 else version end,
         last_changed_at = case when p_status in ('corrected', 'cancelled') then now() else last_changed_at end
   where id = n.id returning * into n;
  if p_status in ('corrected', 'cancelled') then
    insert into public.grant_notice_versions (notice_id, version, content_hash, snapshot)
    values (n.id, n.version, n.content_hash, jsonb_build_object('notice_status', p_status, 'note', public.portal_growth_text(p_note, 200, true), 'by', 'staff'))
    on conflict (notice_id, version) do nothing;
  end if;
  perform public.growth_log('staff', 'notice_status', 'notice', n.id::text, null, jsonb_build_object('status', p_status, 'version', n.version));
  return jsonb_build_object('id', n.id, 'status', n.notice_status, 'version', n.version);
end;
$$;
revoke all on function public.growth_notice_set_status(uuid, text, text) from public, anon;
grant execute on function public.growth_notice_set_status(uuid, text, text) to authenticated;

-- 담당자: 금액 구조 적기 — 'verified' 는 공식 출처(공고 원문 · 첨부 · 기관 페이지)를 적어야만 · 값을 바꾸면 검증이 풀린다(다시 확인)
create or replace function public.growth_notice_set_amount(p_notice_id uuid, p_amount jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n public.grant_notices;
  v_max bigint; v_min bigint; v_rmax bigint; v_total bigint; v_self numeric; v_sup numeric; v_method text; v_src text; v_ok boolean;
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_amount is null or jsonb_typeof(p_amount) <> 'object' then raise exception '금액 모양이 틀렸습니다.' using errcode = '22023'; end if;
  select * into n from public.grant_notices where id = p_notice_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  begin
    v_max := nullif(p_amount ->> 'per_company_max', '')::bigint;
    v_min := nullif(p_amount ->> 'range_min', '')::bigint;
    v_rmax := nullif(p_amount ->> 'range_max', '')::bigint;
    v_total := nullif(p_amount ->> 'program_budget_total', '')::bigint;
    v_self := nullif(p_amount ->> 'self_pay_ratio', '')::numeric;
    v_sup := nullif(p_amount ->> 'support_ratio', '')::numeric;
  exception when others then raise exception '금액은 숫자(원)로 적어 주세요.' using errcode = '22023';
  end;
  v_method := coalesce(nullif(p_amount ->> 'support_method', ''), 'unknown');
  v_src := public.portal_growth_text(coalesce(p_amount ->> 'source', ''), 300, true);
  v_ok := coalesce((p_amount ->> 'verified')::boolean, false);
  if v_ok and v_src = '' then raise exception '검증하려면 공식 출처(공고 원문 · 첨부 · 기관 페이지)를 적어 주세요.' using errcode = '22023'; end if;
  update public.grant_notices
     set amount_per_company_max = v_max, amount_range_min = v_min, amount_range_max = v_rmax, program_budget_total = v_total,
         self_pay_ratio = v_self, support_ratio = v_sup, support_method = v_method, amount_source = v_src,
         amount_note = public.portal_growth_text(coalesce(p_amount ->> 'note', ''), 200, true),
         amount_verified = v_ok, amount_verified_by = case when v_ok then auth.uid() end, amount_verified_at = case when v_ok then now() end
   where id = n.id returning * into n;
  perform public.growth_log('staff', 'notice_amount', 'notice', n.id::text, null, jsonb_build_object('verified', v_ok, 'method', v_method));
  return jsonb_build_object('id', n.id, 'verified', n.amount_verified);
end;
$$;
revoke all on function public.growth_notice_set_amount(uuid, jsonb) from public, anon;
grant execute on function public.growth_notice_set_amount(uuid, jsonb) to authenticated;

-- 고객에게 보일 금액 — 검증된 것만 · 회사당 최대 · 실제 범위 · 비율 · 방식(사업 전체 예산 0) · 검증 전은 '확인 필요'
create or replace function public.growth_notice_amount_public(p_notice_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_notice_id is null then null
    when n.amount_verified then jsonb_build_object(
      'verified', true, 'per_company_max', n.amount_per_company_max, 'range_min', n.amount_range_min, 'range_max', n.amount_range_max,
      'support_ratio', n.support_ratio, 'self_pay_ratio', n.self_pay_ratio, 'method', n.support_method,
      'label', case when n.amount_per_company_max is not null then '회사당 최대' when n.amount_range_max is not null then '지원 금액 범위' else '지원 비율' end)
    else jsonb_build_object('verified', false, 'label', '확인 필요') end
    from public.grant_notices n where n.id = p_notice_id
$$;
revoke all on function public.growth_notice_amount_public(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. 항목 — 공식 자격 확인(eligibility)은 담당자 승인(review_status)과 따로 · 고객용 적합도는 내부 적합도(fit)와 따로
--    confirmed(필수 자격을 확인된 자료 · 사람이 확인) · precheck(입력 · 추정 자료로는 맞음) · unknown(자료 부족 — 짐작 0) · not_yet · not_eligible
-- ---------------------------------------------------------------------
alter table public.growth_items add column if not exists eligibility text not null default 'unknown'
  check (eligibility in ('confirmed', 'precheck', 'unknown', 'not_yet', 'not_eligible'));
alter table public.growth_items add column if not exists eligibility_by uuid references auth.users (id) on delete set null;
alter table public.growth_items add column if not exists eligibility_at timestamptz;
alter table public.growth_items add column if not exists customer_fit text check (customer_fit is null or customer_fit in ('HIGH', 'MEDIUM', 'LOW'));
alter table public.growth_items add column if not exists notice_version int check (notice_version is null or notice_version >= 1);
alter table public.growth_items add column if not exists approved_rule_version text check (approved_rule_version is null or char_length(approved_rule_version) <= 20);
alter table public.growth_items add column if not exists item_kind text not null default 'recommendation' check (item_kind in ('recommendation', 'obligation', 'remedy'));
alter table public.growth_items add column if not exists parent_item_id uuid references public.growth_items (id) on delete set null;
create index if not exists growth_items_notice_idx on public.growth_items (notice_id) where notice_id is not null;

-- 0038 전에 만든 항목의 공고 판을 지금 판으로 채운다(그때 본 판을 모르므로 지금 판 = 다시 볼 필요 없음으로 시작)
update public.growth_items i set notice_version = n.version from public.grant_notices n where i.notice_id = n.id and i.notice_version is null;
update public.growth_items i set item_kind = 'obligation' from public.growth_service_registry g where g.service_id = i.service_id and g.obligation and i.item_kind = 'recommendation';

-- 고객이 이미 손댄 상태 — 공고가 닫혀도 진행 상황을 보여 준다
create or replace function public.growth_engaged(p_state text)
returns boolean
language sql
immutable
set search_path = public
as $$ select coalesce(p_state, '') in ('consult_requested', 'in_progress', 'already_applied', 'done', 'expert_reviewed') $$;
revoke all on function public.growth_engaged(text) from public, anon, authenticated;

-- 공고가 아직 유효한가(철회 · 취소 · 접수 끝 · 판이 바뀐 공고 → 고객이 손대지 않은 항목은 내린다)
create or replace function public.growth_item_notice_ok(i public.growth_items)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select i.notice_id is null or coalesce((
    select public.growth_engaged(i.state)
        or (not n.withdrawn and n.notice_status <> 'cancelled'
            and (n.apply_end is null or n.apply_end >= public.growth_today())
            and n.version = coalesce(i.notice_version, n.version))
      from public.grant_notices n where n.id = i.notice_id), false)
$$;
revoke all on function public.growth_item_notice_ok(public.growth_items) from public, anon, authenticated;

-- 이 회사가 이 서비스를 통째로 숨기거나 보류했는가(법정 의무는 해당 없음)
create table if not exists public.growth_service_prefs (
  workspace_id          uuid not null references public.workspaces (id) on delete cascade,
  operations_client_id  text not null references public.operations_clients (id) on delete cascade,
  service_id            text not null references public.growth_service_registry (service_id),
  state                 text not null check (state in ('hidden', 'snoozed')),
  until                 date,
  actor_kind            text not null check (actor_kind in ('installation', 'portal', 'customer')),
  actor_ref             text not null default '' check (char_length(actor_ref) <= 80),
  updated_at            timestamptz not null default now(),
  primary key (workspace_id, operations_client_id, service_id),
  check ((state = 'snoozed') = (until is not null))
);
comment on table public.growth_service_prefs is
  '고객이 서비스 전체를 숨기거나 기간 보류한 기록(회사 공통). 숨긴 동안 그 서비스의 새 공고 · 새 과세연도 항목도 만들지 않고 보이지 않는다. 법정 의무 서비스는 숨기지 못한다. 되살리기는 고객만.';

create or replace function public.growth_service_muted(p_ws uuid, p_client text, p_service_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not coalesce((select g.obligation from public.growth_service_registry g where g.service_id = p_service_id), false)
     and (exists (select 1 from public.growth_service_prefs p where p.workspace_id = p_ws and p.operations_client_id = p_client and p.service_id = p_service_id
                   and (p.state = 'hidden' or p.until > public.growth_today()))
          -- 0037 의 서비스 전체 숨김(scope '*' 항목)도 그대로 따른다
          or exists (select 1 from public.growth_items x where x.workspace_id = p_ws and x.operations_client_id = p_client
                      and x.service_id = p_service_id and x.scope_key = '*' and x.state = 'hidden'))
$$;
revoke all on function public.growth_service_muted(uuid, text, text) from public, anon, authenticated;

-- 고객에게 보여도 되는가(서버가 늘 이 한 곳으로 본다) — 등록된 서비스 · 전문가 전용 아님 · 반려 아님 · 자격 없음 아님 · 규칙 멈춤/법령 끝 아님 · 공고 유효
--   + (담당자 승인) 또는 (자동 공개 서비스 · 규칙 켜짐 · 필수 자격이 확인된 자동 항목)
create or replace function public.growth_item_visible(i public.growth_items)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select not g.retired and not g.expert_only and not g.insurance
       and not public.growth_expert_only(i.service_id)
       and i.review_status <> 'rejected'
       and i.eligibility <> 'not_eligible'
       and not public.growth_rule_stopped(i.service_id)
       and public.growth_item_notice_ok(i)
       and (i.review_status = 'approved'
            or (i.origin = 'auto' and g.publication = 'PUBLIC_AUTO' and public.growth_rule_live(i.service_id)
                and (i.eligibility = 'confirmed'
                     or not coalesce((select s.eligibility_required from public.growth_rule_status s where s.service_id = i.service_id), true))))
      from public.growth_service_registry g where g.service_id = i.service_id), false)
$$;
revoke all on function public.growth_item_visible(public.growth_items) from public, anon, authenticated;

-- 고객 모양 — 예전 칸 그대로 + 더한 칸(금액 · 고객용 적합도 · 확인 필요 · 법정 의무 · 보완 과제) · 내부 칸(메모 · 내부 적합도 · 규칙 판 · 출처 · 승인자 · 작업공간 · 업체 id · 사업 전체 예산) 0
create or replace function public.growth_item_public(i public.growth_items)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', i.id, 'service_id', i.service_id, 'title', i.title, 'reason', i.public_reason, 'deadline', i.deadline,
    'link_url', i.link_url, 'state', i.state, 'snooze_until', i.snooze_until,
    'kind', case when i.item_kind = 'remedy' then 'remedy' when i.review_status = 'approved' and i.origin = 'manual' then 'expert' else 'auto' end,
    'updated_at', i.state_changed_at,
    'obligation', i.item_kind = 'obligation',
    'fit_label', case i.customer_fit when 'HIGH' then 'high' when 'MEDIUM' then 'medium' else null end,
    'check_needed', i.eligibility <> 'confirmed',
    'amount', public.growth_notice_amount_public(i.notice_id))
$$;
revoke all on function public.growth_item_public(public.growth_items) from public, anon, authenticated;

-- 상태 바꾸기 한 곳(고객 · 설치 · 홈페이지 계정 · 담당자 · 시스템) — itemState.ts 와 같은 규칙
--   고객 쪽: 확인 · 관심 · 상담 요청 · 보류 · 숨김 · 이미 신청 · 전문가와 확인함 · 해당 없음 · 완료 · 되살리기
--   법정 의무: 숨김 · 해당 없음 불가 · 보류는 30일까지
create or replace function public.growth_item_apply_state(p_item public.growth_items, p_actor_kind text, p_state text, p_snooze_days int, p_actor_ref text, p_note text)
returns public.growth_items
language plpgsql
security definer
set search_path = public
as $$
declare
  v_out   public.growth_items;
  v_cust  boolean := p_actor_kind in ('customer', 'installation');
  v_next  text := p_state;
  v_until date := null;
  v_obl   boolean := p_item.item_kind = 'obligation';
begin
  if p_state = 'restore' then
    if not v_cust then raise exception '숨긴 항목은 고객만 되살릴 수 있습니다.' using errcode = '42501'; end if;
    if p_item.state not in ('hidden', 'snoozed', 'not_applicable', 'already_applied', 'expert_reviewed', 'done') then return p_item; end if;
    v_next := 'acknowledged';
  else
    if p_item.state = 'expired' then raise exception '끝난 항목입니다.' using errcode = '22023'; end if;
    if p_item.state = 'hidden' and not v_cust then raise exception '고객이 숨긴 항목은 담당자가 바꿀 수 없습니다.' using errcode = '42501'; end if;
    if v_cust and p_state not in ('acknowledged', 'interested', 'consult_requested', 'snoozed', 'hidden', 'already_applied', 'expert_reviewed', 'not_applicable', 'done') then
      raise exception '바꿀 수 없는 상태입니다.' using errcode = '22023';
    end if;
    if v_cust and v_obl and p_state in ('hidden', 'not_applicable') then
      raise exception '법정 신고 · 등기 항목은 숨기거나 해당 없음으로 닫을 수 없어요 — 이미 했다면 [완료] · [이미 신청] 을 눌러 주세요.' using errcode = '22023';
    end if;
    if p_actor_kind = 'staff' and p_state not in ('in_progress', 'done', 'expert_reviewed', 'not_applicable', 'expired', 'consult_requested') then
      raise exception '바꿀 수 없는 상태입니다.' using errcode = '22023';
    end if;
    if p_actor_kind = 'system' and p_state <> 'expired' then raise exception '바꿀 수 없는 상태입니다.' using errcode = '22023'; end if;
    if p_state = 'snoozed' then
      if coalesce(p_snooze_days, case when v_obl then 30 else 90 end) not between 1 and (case when v_obl then 30 else 365 end) then
        raise exception '나중에 보기는 1~%일입니다.', case when v_obl then 30 else 365 end using errcode = '22023';
      end if;
      v_until := public.growth_today() + coalesce(p_snooze_days, case when v_obl then 30 else 90 end);
    elsif p_item.state = p_state then
      return p_item;  -- 같은 상태 다시 = 그대로(멱등 · 기록 0)
    end if;
  end if;
  update public.growth_items set state = v_next, snooze_until = v_until, state_changed_at = now(), state_actor_kind = p_actor_kind, updated_at = now()
   where id = p_item.id returning * into v_out;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, actor_ref, from_state, to_state, note)
  values (p_item.id, p_item.workspace_id, p_actor_kind, auth.uid(), left(coalesce(p_actor_ref, ''), 80), p_item.state, v_next, left(coalesce(p_note, ''), 300));
  return v_out;
end;
$$;
revoke all on function public.growth_item_apply_state(public.growth_items, text, text, int, text, text) from public, anon, authenticated;

-- 항목 넣기(한 곳) — 등록된 서비스만 · 공개 정책은 등록부 값(인자 무시) · 닫힌/취소 공고 · 서비스 전체 숨김이면 안 만듦
--   같은 열쇠면 그대로(상태 · 숨김 안 건드림). 다만 아직 승인 전인 자동 항목은 공고가 바뀌면 새 판으로 고쳐 쓴다(다시 만들지 않음).
create or replace function public.growth_item_put(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws     uuid;
  v_client text := p ->> 'client_id';
  v_sid    text := p ->> 'service_id';
  v_scope  text := btrim(coalesce(p ->> 'scope_key', ''));
  v_origin text := coalesce(p ->> 'origin', 'auto');
  v_elig   text := coalesce(p ->> 'eligibility', 'unknown');
  v_fit    text := coalesce(p ->> 'fit', 'UNKNOWN');
  v_cfit   text := nullif(p ->> 'customer_fit', '');
  v_ckey   text := nullif(p ->> 'client_key', '');
  v_notice uuid;
  v_parent uuid;
  g        public.growth_service_registry;
  n        public.grant_notices;
  v_old    public.growth_items;
  v_id     uuid;
  v_title  text;
  v_dead   date;
  v_kind   text;
begin
  begin
    v_ws := (p ->> 'workspace_id')::uuid;
    v_notice := nullif(p ->> 'notice_id', '')::uuid;
    v_parent := nullif(p ->> 'parent_item_id', '')::uuid;
    v_dead := nullif(p ->> 'deadline', '')::date;
  exception when others then raise exception '항목 모양이 틀렸습니다.' using errcode = '22023';
  end;
  if not public.growth_can_manage(v_ws) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.operations_clients c where c.id = v_client and c.workspace_id = v_ws) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  select * into g from public.growth_service_registry where service_id = v_sid;
  if not found or g.retired then raise exception '등록되지 않은 서비스입니다.' using errcode = '22023'; end if;
  if v_scope = '' or char_length(v_scope) > 120 or v_scope = '*'
     or v_origin not in ('auto', 'manual') or v_fit not in ('HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')
     or (v_cfit is not null and v_cfit not in ('HIGH', 'MEDIUM', 'LOW'))
     or v_elig not in ('confirmed', 'precheck', 'unknown', 'not_yet', 'not_eligible') then
    raise exception '항목 모양이 틀렸습니다.' using errcode = '22023';
  end if;
  v_kind := case when v_parent is not null then 'remedy' when g.obligation then 'obligation' else 'recommendation' end;
  if v_parent is not null and not exists (select 1 from public.growth_items x where x.id = v_parent and x.workspace_id = v_ws and x.operations_client_id = v_client) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if v_notice is not null then
    select * into n from public.grant_notices where id = v_notice;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('growth_item:' || v_ws::text || ':' || v_client, 0));
  if v_ckey is not null then
    select * into v_old from public.growth_items where workspace_id = v_ws and client_key = v_ckey;
    if found then return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state); end if;
  end if;
  select * into v_old from public.growth_items
   where workspace_id = v_ws and operations_client_id = v_client and service_id = v_sid and scope_key = v_scope for update;
  if found then
    -- 승인 전 자동 항목만 새 공고 판으로 고쳐 씀(상태 · 숨김 · 승인은 그대로) — 같은 규칙이 매일 돌아도 새 항목 · 새 알림 0
    if v_old.origin = 'auto' and v_old.review_status = 'candidate' and v_notice is not null and v_old.notice_version is distinct from n.version then
      update public.growth_items
         set notice_version = n.version, deadline = coalesce(v_dead, n.apply_end), title = coalesce(nullif(public.portal_growth_text(p ->> 'title', 80, false), ''), title),
             public_reason = public.portal_growth_text(coalesce(p ->> 'reason', public_reason), 200, true), eligibility = v_elig, customer_fit = v_cfit, updated_at = now()
       where id = v_old.id;
      return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state, 'refreshed', true);
    end if;
    return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state);
  end if;
  if public.growth_service_muted(v_ws, v_client, v_sid) then
    return jsonb_build_object('id', null, 'created', false, 'suppressed', 'service_hidden');
  end if;
  if v_notice is not null and (n.withdrawn or n.notice_status = 'cancelled' or (n.apply_end is not null and n.apply_end < public.growth_today())) then
    return jsonb_build_object('id', null, 'created', false, 'suppressed', 'notice_closed');
  end if;
  v_title := public.portal_growth_text(p ->> 'title', 80, false);
  if v_title = '' then raise exception '제목을 적어 주세요.' using errcode = '22023'; end if;
  insert into public.growth_items (workspace_id, operations_client_id, service_id, scope_key, origin, publication, title, public_reason, deadline, link_url,
                                   notice_id, notice_version, internal_note, fit, customer_fit, eligibility, eligibility_at, rule_version, client_key,
                                   item_kind, parent_item_id, created_by)
  values (v_ws, v_client, v_sid, v_scope, v_origin, g.publication, v_title, public.portal_growth_text(p ->> 'reason', 200, true),
          coalesce(v_dead, case when v_notice is not null then n.apply_end end),
          public.growth_url(coalesce(p ->> 'link_url', case when v_notice is not null then n.url end)), v_notice, case when v_notice is not null then n.version end,
          public.portal_growth_text(p ->> 'internal_note', 1000, true), v_fit, v_cfit, v_elig, case when v_elig <> 'unknown' then now() end,
          coalesce(nullif(p ->> 'rule_version', ''), '0.1.0'), v_ckey, v_kind, v_parent, auth.uid())
  returning id into v_id;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, from_state, to_state, note)
  values (v_id, v_ws, 'staff', auth.uid(), null, 'new', v_origin || coalesce(':' || nullif(p ->> 'batch', ''), ''));
  return jsonb_build_object('id', v_id, 'created', true, 'state', 'new');
end;
$$;
revoke all on function public.growth_item_put(jsonb) from public, anon;
grant execute on function public.growth_item_put(jsonb) to authenticated;

-- 0037 인자 그대로 — 이제 growth_item_put 을 지난다(공개 등급 인자는 무시하고 등록부 값)
create or replace function public.growth_item_upsert(
  p_workspace_id uuid, p_client_id text, p_service_id text, p_scope_key text, p_origin text, p_publication text,
  p_title text, p_reason text default '', p_deadline date default null, p_link_url text default null, p_notice_id uuid default null,
  p_internal_note text default '', p_fit text default 'UNKNOWN', p_rule_version text default '0.1.0', p_client_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_scope_key = '*' then raise exception '서비스 전체 숨김은 고객 쪽 숨김(growth_service_prefs)으로 합니다.' using errcode = '22023'; end if;
  return public.growth_item_put(jsonb_build_object(
    'workspace_id', p_workspace_id, 'client_id', p_client_id, 'service_id', p_service_id, 'scope_key', p_scope_key, 'origin', p_origin,
    'title', p_title, 'reason', p_reason, 'deadline', p_deadline, 'link_url', p_link_url, 'notice_id', p_notice_id,
    'internal_note', p_internal_note, 'fit', p_fit, 'rule_version', p_rule_version, 'client_key', p_client_key));
end;
$$;
revoke all on function public.growth_item_upsert(uuid, text, text, text, text, text, text, text, date, text, uuid, text, text, text, text) from public, anon;
grant execute on function public.growth_item_upsert(uuid, text, text, text, text, text, text, text, date, text, uuid, text, text, text, text) to authenticated;

-- 승인 · 반려(0037 인자 그대로) — 승인하면 지금 공고 판 · 규칙 판을 함께 적는다(바뀌면 다시 보기) · 자격 없음은 승인 불가
create or replace function public.growth_item_review(p_item_id uuid, p_decision text, p_title text default null, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items;
begin
  select * into v from public.growth_items where id = p_item_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_decision not in ('approve', 'reject') then raise exception '결정이 틀렸습니다.' using errcode = '22023'; end if;
  if p_decision = 'approve' then
    if public.growth_expert_only(v.service_id) or not exists (select 1 from public.growth_service_registry g where g.service_id = v.service_id and not g.retired) then
      raise exception '전문가 전용 · 등록되지 않은 서비스는 고객 화면에 올리지 않습니다.' using errcode = '22023';
    end if;
    if v.eligibility = 'not_eligible' then raise exception '필수 자격이 없는 회사에는 올리지 않습니다.' using errcode = '22023'; end if;
    if v.scope_key = '*' then raise exception '서비스 전체 숨김 줄은 올리지 않습니다.' using errcode = '22023'; end if;
  end if;
  update public.growth_items
     set review_status = case when p_decision = 'approve' then 'approved' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now(),
         title = coalesce(nullif(public.portal_growth_text(p_title, 80, false), ''), title),
         public_reason = case when p_reason is null then public_reason else public.portal_growth_text(p_reason, 200, true) end,
         notice_version = case when p_decision = 'approve' and v.notice_id is not null then (select n.version from public.grant_notices n where n.id = v.notice_id) else v.notice_version end,
         approved_rule_version = case when p_decision = 'approve' then coalesce((select s.rule_version from public.growth_rule_status s where s.service_id = v.service_id), v.rule_version) else v.approved_rule_version end,
         updated_at = now()
   where id = p_item_id returning * into v;
  perform public.growth_log('staff', 'item_' || p_decision, 'item', p_item_id::text, v.workspace_id, jsonb_build_object('service', v.service_id));
  return jsonb_build_object('id', v.id, 'review_status', v.review_status, 'visible', public.growth_item_visible(v));
end;
$$;
revoke all on function public.growth_item_review(uuid, text, text, text) from public, anon;
grant execute on function public.growth_item_review(uuid, text, text, text) to authenticated;

-- 담당자: 공식 자격 확인(승인과 따로) — 누가 · 언제
create or replace function public.growth_item_set_eligibility(p_item_id uuid, p_eligibility text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items;
begin
  select * into v from public.growth_items where id = p_item_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_eligibility is null or p_eligibility not in ('confirmed', 'precheck', 'unknown', 'not_yet', 'not_eligible') then raise exception '자격 상태가 틀렸습니다.' using errcode = '22023'; end if;
  update public.growth_items set eligibility = p_eligibility, eligibility_by = auth.uid(), eligibility_at = now(), updated_at = now()
   where id = v.id returning * into v;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, from_state, to_state, note)
  values (v.id, v.workspace_id, 'staff', auth.uid(), v.state, v.state, left('자격 ' || p_eligibility || coalesce(' · ' || nullif(btrim(p_note), ''), ''), 300));
  return jsonb_build_object('id', v.id, 'eligibility', v.eligibility, 'visible', public.growth_item_visible(v));
end;
$$;
revoke all on function public.growth_item_set_eligibility(uuid, text, text) from public, anon;
grant execute on function public.growth_item_set_eligibility(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 6. 서비스 전체 숨김 · 보류(한 곳) — 되살리기(restore)는 기록을 지운다(0037 의 '*' 숨김 줄도 함께 푼다)
-- ---------------------------------------------------------------------
create or replace function public.growth_service_pref_apply(p_ws uuid, p_client text, p_service_id text, p_state text, p_days int, p_actor_kind text, p_actor_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare g public.growth_service_registry; v_until date; x public.growth_items;
begin
  select * into g from public.growth_service_registry where service_id = p_service_id;
  if not found or g.retired or g.expert_only or g.insurance then raise exception '등록되지 않은 서비스입니다.' using errcode = '22023'; end if;
  if p_state not in ('hidden', 'snoozed', 'restore') then raise exception '바꿀 수 없는 상태입니다.' using errcode = '22023'; end if;
  if g.obligation and p_state <> 'restore' then
    raise exception '법정 신고 · 등기 항목은 통째로 숨길 수 없어요.' using errcode = '22023';
  end if;
  if p_state = 'restore' then
    delete from public.growth_service_prefs where workspace_id = p_ws and operations_client_id = p_client and service_id = p_service_id;
    for x in select * from public.growth_items where workspace_id = p_ws and operations_client_id = p_client and service_id = p_service_id and scope_key = '*' and state = 'hidden' for update loop
      perform public.growth_item_apply_state(x, 'customer', 'restore', null, left(coalesce(p_actor_ref, ''), 80), '서비스 전체 되살리기');
    end loop;
  else
    if p_state = 'snoozed' then
      if coalesce(p_days, 90) not between 1 and 365 then raise exception '나중에 보기는 1~365일입니다.' using errcode = '22023'; end if;
      v_until := public.growth_today() + coalesce(p_days, 90);
    end if;
    insert into public.growth_service_prefs (workspace_id, operations_client_id, service_id, state, until, actor_kind, actor_ref)
    values (p_ws, p_client, p_service_id, p_state, v_until, p_actor_kind, left(coalesce(p_actor_ref, ''), 80))
    on conflict (workspace_id, operations_client_id, service_id) do update
      set state = excluded.state, until = excluded.until, actor_kind = excluded.actor_kind, actor_ref = excluded.actor_ref, updated_at = now();
  end if;
  insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
  values (case when p_actor_kind = 'installation' then 'installation' else 'customer' end, 'service_' || p_state, 'service', p_service_id, p_ws,
          jsonb_build_object('client', p_client, 'until', v_until));
  return jsonb_build_object('service_id', p_service_id, 'state', case when p_state = 'restore' then null else p_state end, 'until', v_until);
end;
$$;
revoke all on function public.growth_service_pref_apply(uuid, text, text, text, int, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. 열람 기록 — 계정마다(회사 공통 상태와 따로). 같은 항목을 여러 번 봐도 한 줄(본 횟수만 늘어남)
-- ---------------------------------------------------------------------
create table if not exists public.growth_item_views (
  item_id        uuid not null references public.growth_items (id) on delete cascade,
  viewer_kind    text not null check (viewer_kind in ('install_user', 'portal')),
  viewer_id      uuid not null,
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  seen_count     int not null default 1 check (seen_count >= 1),
  primary key (item_id, viewer_kind, viewer_id)
);
comment on table public.growth_item_views is
  '성장 항목을 계정마다 처음 · 마지막으로 본 때(AX 사용자 · 홈페이지 계정). 회사 공통 상태(growth_items.state)와 따로 — 한 사람이 봤다고 다른 사람에게 새 항목이 사라지지 않는다.';

-- 회사 항목 목록(AX · 홈페이지가 같은 함수) — 보여도 되는 것 · 숨김/서비스 숨김/보류 거름 · 계정마다 seen · 첫 화면 4~5개(featured)
create or replace function public.growth_items_for(p_ws uuid, p_client text, p_viewer_kind text, p_viewer_id uuid, p_include_hidden boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_featured uuid[]; v_today date := public.growth_today();
begin
  select coalesce(array_agg(t.id), '{}') into v_featured from (
    select i.id from public.growth_items i
     where i.workspace_id = p_ws and i.operations_client_id = p_client and i.scope_key <> '*'
       and i.customer_fit = 'HIGH' and i.eligibility in ('confirmed', 'precheck') and i.state in ('new', 'acknowledged', 'interested')
       and public.growth_item_visible(i) and not public.growth_service_muted(p_ws, p_client, i.service_id)
     order by i.deadline nulls last, i.created_at desc limit 5) t;
  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(public.growth_item_public(i) || jsonb_build_object(
               'featured', i.id = any (v_featured),
               'service_hidden', public.growth_service_muted(p_ws, p_client, i.service_id),
               'seen', p_viewer_id is not null and exists (select 1 from public.growth_item_views w where w.item_id = i.id and w.viewer_kind = p_viewer_kind and w.viewer_id = p_viewer_id))
             order by (i.id = any (v_featured)) desc, i.deadline nulls last, i.created_at desc)
        from public.growth_items i
       where i.workspace_id = p_ws and i.operations_client_id = p_client and i.scope_key <> '*'
         and public.growth_item_visible(i)
         and (p_include_hidden or (i.state <> 'hidden' and not public.growth_service_muted(p_ws, p_client, i.service_id)))
         and (i.state <> 'snoozed' or p_include_hidden or i.snooze_until <= v_today)), '[]'::jsonb),
    'services_muted', coalesce((
      select jsonb_agg(jsonb_build_object('service_id', p.service_id, 'label', g.label, 'state', p.state, 'until', p.until) order by p.updated_at desc)
        from public.growth_service_prefs p join public.growth_service_registry g on g.service_id = p.service_id
       where p.workspace_id = p_ws and p.operations_client_id = p_client and (p.state = 'hidden' or p.until > v_today)), '[]'::jsonb));
end;
$$;
revoke all on function public.growth_items_for(uuid, text, text, uuid, boolean) from public, anon, authenticated;

create or replace function public.growth_mark_seen(p_ws uuid, p_client text, p_viewer_kind text, p_viewer_id uuid, p_item_ids uuid[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare v_n int := 0;
begin
  if p_viewer_id is null or p_item_ids is null then return 0; end if;
  if cardinality(p_item_ids) > 50 then raise exception '한 번에 50개까지입니다.' using errcode = '22023'; end if;
  insert into public.growth_item_views (item_id, viewer_kind, viewer_id)
  select i.id, p_viewer_kind, p_viewer_id from public.growth_items i
   where i.id = any (p_item_ids) and i.workspace_id = p_ws and i.operations_client_id = p_client and public.growth_item_visible(i)
  on conflict (item_id, viewer_kind, viewer_id) do update set last_seen_at = now(), seen_count = growth_item_views.seen_count + 1;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.growth_mark_seen(uuid, text, text, uuid, uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 8. 고객사 AX 사용자 — 설치 키는 '어느 회사의 AX' 만 알려 준다. 사람은 AX 서버가 로그인 · 회사 소속 · 역할을 확인한 뒤
--    가린 사용자 표시(user_ref · 이메일 · 이름 0)만 넘긴다. 등록된 대표 · 승인된 성장관리 담당자 · 지금 동의 판이어야 열린다.
--    직원 · 그 회사의 고객 계정은 등록되지 않으므로 늘 막힌다.
-- ---------------------------------------------------------------------
alter table public.growth_installations add column if not exists user_auth_required boolean not null default true;
alter table public.growth_installations add column if not exists key_rotated_at timestamptz;
-- 키를 바꾼 뒤 60분 틈 동안 예전 키는 읽기만(키 바꾸기 · 사용자 초대 · 남 거두기 불가 — 독립 검토 P1)
alter table public.growth_install_secrets add column if not exists superseded_at timestamptz;

create table if not exists public.growth_install_users (
  id               uuid primary key default gen_random_uuid(),
  installation_id  uuid not null references public.growth_installations (id) on delete cascade,
  user_ref         text not null check (user_ref ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$'),
  role             text not null check (role in ('representative', 'growth_manager')),
  status           text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  consent_version  text,
  consent_scopes   text[] not null default '{}',
  consented_at     timestamptz,
  invited_by       uuid references public.growth_install_users (id) on delete set null,
  revoked_at       timestamptz,
  revoked_by       text not null default '' check (revoked_by in ('', 'self', 'representative', 'staff', 'relink')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (installation_id, user_ref),
  check (status <> 'active' or (consent_version is not null and consented_at is not null and cardinality(consent_scopes) > 0))
);
comment on table public.growth_install_users is
  '고객사 AX 의 성장관리 사용자(대표 · 승인된 성장관리 담당자). user_ref 는 AX 가 가린 표시(이메일 · 이름 0). 동의 판 · 범위 · 철회를 사람마다. 다시 연결하면 모두 거두고 대표만 새로.';
create index if not exists growth_install_users_inst_idx on public.growth_install_users (installation_id, status);

alter table public.growth_consultations add column if not exists install_user_id uuid references public.growth_install_users (id) on delete set null;
alter table public.growth_consultations add column if not exists portal_client_link_id uuid references public.portal_client_links (id) on delete set null;

-- 설치 키 → 설치(0037 과 같은 일) · 마지막 접속 적기는 1분에 한 번(같은 설치에 요청이 몰려도 한 줄을 붙잡고 있지 않게)
create or replace function public.growth_connect_resolve(p_key text, p_scope text)
returns public.growth_installations
language plpgsql
security definer
set search_path = public
as $$
declare s public.growth_install_secrets; v public.growth_installations; v_n int;
begin
  if p_key is null or char_length(p_key) < 40 or char_length(p_key) > 120 then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into s from public.growth_install_secrets where secret_hash = public.growth_hash(p_key) and kind = 'api';
  if not found or s.revoked_at is not null or s.expires_at < now() then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into v from public.growth_installations where id = s.installation_id;
  if v.status <> 'active' then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_scope is not null and not (p_scope = any (v.consent_scopes)) then raise exception 'not allowed' using errcode = '42501'; end if;
  -- 잠금 차례: 설치 → 읽기 셈 줄(키 바꾸기 · 사용자 관리가 설치를 먼저 잡으므로 여기서도 설치를 먼저)
  update public.growth_installations set last_seen_at = now() where id = v.id and (last_seen_at is null or last_seen_at < now() - interval '1 minute');
  insert into public.growth_connect_reads (installation_id, day, op) values (v.id, public.growth_today(), coalesce(p_scope, 'hello'))
  on conflict (installation_id, day, op) do update set count = growth_connect_reads.count + 1, last_at = now()
  returning count into v_n;
  if v_n > 3000 then raise exception 'limit' using errcode = '53400'; end if;
  return v;
end;
$$;
revoke all on function public.growth_connect_resolve(text, text) from public, anon, authenticated;

-- 설치 + 사용자 확인 — 사용자 표시가 없으면 '예전(사용자 없이) 설치' 만 통과(앱 · 함수로는 그런 설치를 만들 수 없다)
create or replace function public.growth_connect_user(p_key text, p_scope text, p_user_ref text, p_need_consent boolean default true,
                                                      out inst public.growth_installations, out usr public.growth_install_users)
language plpgsql
security definer
set search_path = public
as $$
begin
  inst := public.growth_connect_resolve(p_key, p_scope);
  if p_user_ref is null or btrim(p_user_ref) = '' then
    if inst.user_auth_required then raise exception 'user_required' using errcode = '42501'; end if;
    return;
  end if;
  select * into usr from public.growth_install_users where installation_id = inst.id and user_ref = p_user_ref;
  if not found or usr.status = 'revoked' or (usr.status = 'pending' and p_need_consent) then
    raise exception 'user_not_allowed' using errcode = '42501';
  end if;
  if p_need_consent and usr.consent_version is distinct from public.growth_consent_version() then
    raise exception 'consent_required' using errcode = '42501';
  end if;
  if p_need_consent and p_scope is not null and not (p_scope = any (usr.consent_scopes)) then raise exception 'not allowed' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.growth_connect_user(text, text, text, boolean) from public, anon, authenticated;

-- 이 키의 설치 줄을 먼저 잡는다(키 바꾸기 · 사용자 관리 — 다시 연결 · 멈춤과 같은 차례: 설치 → 키 → 사용자 · 독립 검토 P2)
create or replace function public.growth_connect_lock(p_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_iid uuid;
begin
  if p_key is null or char_length(p_key) < 40 or char_length(p_key) > 120 then return; end if;
  select installation_id into v_iid from public.growth_install_secrets where secret_hash = public.growth_hash(p_key) and kind = 'api';
  if found then perform 1 from public.growth_installations where id = v_iid for update; end if;
end;
$$;
revoke all on function public.growth_connect_lock(text) from public, anon, authenticated;

-- 이 키가 바뀐 예전 키(60분 틈)인가
create or replace function public.growth_key_superseded(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select coalesce((select s.superseded_at is not null from public.growth_install_secrets s where s.secret_hash = public.growth_hash(p_key) and s.kind = 'api'), false) $$;
revoke all on function public.growth_key_superseded(text) from public, anon, authenticated;

-- 일회성 연결 토큰(0037 인자 그대로) — 잠금 순서: 설치 먼저
create or replace function public.growth_install_issue_link(p_installation_id uuid, p_minutes int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations; v_token text; v_exp timestamptz;
begin
  select * into v from public.growth_installations where id = p_installation_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v.status = 'revoked' then raise exception '해제된 연결입니다 — 새로 등록해 주세요.' using errcode = '22023'; end if;
  -- 멈춘 설치에도 만들 수 있다(키가 샌 것 같아 멈춘 뒤 '다시 켜기' 없이 새로 잇게 — 예전 키는 살아나지 않고, 교환하면 새 키만 · 독립 검토 P2)
  if coalesce(p_minutes, 30) not between 5 and 1440 then raise exception '연결 토큰은 5분~24시간입니다.' using errcode = '22023'; end if;
  update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and kind = 'link' and revoked_at is null and used_at is null;
  v_token := public.growth_new_secret('gxl_');
  v_exp := now() + make_interval(mins => coalesce(p_minutes, 30));
  insert into public.growth_install_secrets (installation_id, kind, secret_hash, prefix, expires_at, created_by)
  values (v.id, 'link', public.growth_hash(v_token), left(v_token, 8), v_exp, auth.uid());
  perform public.growth_log('staff', 'install_issue_link', 'installation', v.id::text, v.workspace_id, jsonb_build_object('minutes', p_minutes));
  return jsonb_build_object('link_token', v_token, 'expires_at', v_exp);
end;
$$;
revoke all on function public.growth_install_issue_link(uuid, int) from public, anon;
grant execute on function public.growth_install_issue_link(uuid, int) to authenticated;

-- 멈춤 · 다시 켜기 · 해제(0037 인자 그대로) — 잠금 순서: 설치 → 비밀값 → 사용자 · 해제하면 사용자도 모두 거둠
create or replace function public.growth_install_set_status(p_installation_id uuid, p_status text, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations;
begin
  select * into v from public.growth_installations where id = p_installation_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('paused', 'active', 'revoked') then raise exception '상태가 틀렸습니다.' using errcode = '22023'; end if;
  if v.status = 'revoked' then raise exception '해제된 연결은 다시 켜지 않습니다 — 새로 등록해 주세요.' using errcode = '22023'; end if;
  if p_status = 'active' and v.linked_at is null then raise exception '아직 대표님 동의(연결)가 없습니다.' using errcode = '22023'; end if;
  update public.growth_installations
     set status = p_status, updated_at = now(),
         revoked_at = case when p_status = 'revoked' then now() else revoked_at end,
         revoked_reason = case when p_status = 'revoked' then public.portal_growth_text(p_reason, 300, true) else revoked_reason end
   where id = v.id;
  if p_status = 'revoked' then
    update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and revoked_at is null;
    update public.growth_install_users set status = 'revoked', revoked_at = now(), revoked_by = 'staff', updated_at = now() where installation_id = v.id and status <> 'revoked';
  elsif p_status = 'paused' then
    update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and kind = 'link' and used_at is null and revoked_at is null;
  end if;
  perform public.growth_log('staff', 'install_' || p_status, 'installation', v.id::text, v.workspace_id, '{}'::jsonb);
  return jsonb_build_object('id', v.id, 'status', p_status);
end;
$$;
revoke all on function public.growth_install_set_status(uuid, text, text) from public, anon;
grant execute on function public.growth_install_set_status(uuid, text, text) to authenticated;

-- 연결 교환(한 곳) — 잠금 순서: 설치 → 토큰 → 사용자. 사용자 인증 설치는 대표 표시 · 지금 동의 판이 꼭 있어야 한다.
create or replace function public.growth_connect_exchange_core(p_link_token text, p_representative_label text, p_consent_scopes text[], p_user_ref text, p_consent_version text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sid  uuid;
  v_iid  uuid;
  s      public.growth_install_secrets;
  v      public.growth_installations;
  v_key  text;
begin
  select id, installation_id into v_sid, v_iid from public.growth_install_secrets where secret_hash = public.growth_hash(p_link_token) and kind = 'link';
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into v from public.growth_installations where id = v_iid for update;
  select * into s from public.growth_install_secrets where id = v_sid for update;
  if s.revoked_at is not null or s.used_at is not null or s.expires_at < now() then raise exception 'not found' using errcode = 'P0002'; end if;
  -- 멈춘 설치는 멈춘 뒤 담당자가 새로 만든 토큰으로만(멈출 때 안 쓴 토큰을 모두 거둔다)
  if v.status not in ('pending', 'active', 'paused') then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_consent_scopes is null or cardinality(p_consent_scopes) = 0 or not (p_consent_scopes <@ v.scopes) then
    raise exception '동의 범위는 설치 범위 안이어야 합니다.' using errcode = '22023';
  end if;
  if v.user_auth_required or p_user_ref is not null then
    if p_user_ref is null or p_user_ref !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$' then raise exception 'user_required' using errcode = '42501'; end if;
    if p_consent_version is distinct from public.growth_consent_version() then raise exception 'consent_version' using errcode = '22023'; end if;
  end if;
  update public.growth_install_secrets set used_at = now() where id = s.id;
  update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and kind = 'api' and revoked_at is null;
  v_key := public.growth_new_secret('gxk_');
  insert into public.growth_install_secrets (installation_id, kind, secret_hash, prefix, expires_at)
  values (v.id, 'api', public.growth_hash(v_key), left(v_key, 8), now() + interval '365 days');
  update public.growth_installations
     set status = 'active', linked_at = coalesce(linked_at, now()), consent_at = now(), consent_scopes = p_consent_scopes, key_rotated_at = now(),
         representative_label = public.portal_growth_text(p_representative_label, 40, true), updated_at = now()
   where id = v.id;
  -- 다시 연결 = 예전 사용자 모두 거둠 → 이번 대표만(담당자는 대표가 다시 초대)
  update public.growth_install_users set status = 'revoked', revoked_at = now(), revoked_by = 'relink', updated_at = now()
   where installation_id = v.id and status <> 'revoked';
  if p_user_ref is not null then
    insert into public.growth_install_users (installation_id, user_ref, role, status, consent_version, consent_scopes, consented_at)
    values (v.id, p_user_ref, 'representative', 'active', p_consent_version, p_consent_scopes, now())
    on conflict (installation_id, user_ref) do update
      set role = 'representative', status = 'active', consent_version = excluded.consent_version, consent_scopes = excluded.consent_scopes,
          consented_at = now(), revoked_at = null, revoked_by = '', invited_by = null, updated_at = now();
  end if;
  insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
  values ('installation', 'connect_exchange', 'installation', v.id::text, v.workspace_id,
          jsonb_build_object('scopes', p_consent_scopes, 'env', v.env, 'user', p_user_ref is not null, 'consent_version', p_consent_version));
  return jsonb_build_object('installation_id', v.id, 'api_key', v_key, 'env', v.env, 'scopes', p_consent_scopes, 'contract_version', v.contract_version,
                            'consent_version', public.growth_consent_version(), 'user', case when p_user_ref is not null then jsonb_build_object('role', 'representative') end);
end;
$$;
revoke all on function public.growth_connect_exchange_core(text, text, text[], text, text) from public, anon, authenticated;

create or replace function public.growth_connect_exchange(p_link_token text, p_representative_label text, p_consent_scopes text[])
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.growth_connect_exchange_core(p_link_token, p_representative_label, p_consent_scopes, null, null) $$;
revoke all on function public.growth_connect_exchange(text, text, text[]) from public, anon, authenticated;
grant execute on function public.growth_connect_exchange(text, text, text[]) to anon, authenticated;

create or replace function public.growth_connect_exchange_v2(p_link_token text, p_representative_label text, p_consent_scopes text[], p_user_ref text, p_consent_version text)
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.growth_connect_exchange_core(p_link_token, p_representative_label, p_consent_scopes, p_user_ref, p_consent_version) $$;
revoke all on function public.growth_connect_exchange_v2(text, text, text[], text, text) from public, anon, authenticated;
grant execute on function public.growth_connect_exchange_v2(text, text, text[], text, text) to anon, authenticated;

-- 연결 확인 — 사용자 상태 · 키 끝나는 날 · 지금 동의 판(사용자가 없어도 답한다 · 회사 자료 0)
create or replace function public.growth_connect_hello_v2(p_key text, p_user_ref text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_installations; u public.growth_install_users; v_exp timestamptz;
begin
  v := public.growth_connect_resolve(p_key, null);
  select expires_at into v_exp from public.growth_install_secrets where secret_hash = public.growth_hash(p_key) and kind = 'api';
  if p_user_ref is not null then select * into u from public.growth_install_users where installation_id = v.id and user_ref = p_user_ref; end if;
  return jsonb_build_object('installation_id', v.id, 'env', v.env, 'scopes', v.consent_scopes, 'contract_version', v.contract_version,
    'company_name', case when v.env = 'LIVE' then (select company_name from public.operations_clients where id = v.operations_client_id) else '데모 기업' end,
    'server_time', now(), 'key_expires_at', v_exp, 'consent_version', public.growth_consent_version(), 'user_auth_required', v.user_auth_required,
    'user', case when u.id is null then null else jsonb_build_object('role', u.role, 'status', u.status, 'scopes', u.consent_scopes,
                                                                     'consent_current', u.consent_version = public.growth_consent_version()) end);
end;
$$;
revoke all on function public.growth_connect_hello_v2(text, text) from public, anon, authenticated;
grant execute on function public.growth_connect_hello_v2(text, text) to anon, authenticated;

-- 데모 한 줄(실제 자료 0)
create or replace function public.growth_demo_items()
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object('demo', true, 'items', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-000000000000', 'service_id', 'GOV01',
    'title', '데모 — 사업화 지원 공고 예시', 'reason', '데모 기업에는 실제 공고 · 추천을 보내지 않습니다.', 'deadline', null, 'link_url', null,
    'state', 'new', 'snooze_until', null, 'kind', 'auto', 'updated_at', now(), 'obligation', false, 'fit_label', null, 'check_needed', true,
    'amount', jsonb_build_object('verified', false, 'label', '확인 필요'), 'featured', false, 'service_hidden', false, 'seen', false)),
    'services_muted', '[]'::jsonb)
$$;
revoke all on function public.growth_demo_items() from public, anon, authenticated;

-- 성장 항목(사용자) — 자기 회사 · 보여도 되는 것만
create or replace function public.growth_connect_items_v2(p_key text, p_user_ref text, p_include_hidden boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'growth_items', p_user_ref);
  if (x.inst).env = 'DEMO' then return public.growth_demo_items(); end if;
  return jsonb_build_object('demo', false, 'synced_at', now())
      || public.growth_items_for((x.inst).workspace_id, (x.inst).operations_client_id, 'install_user', (x.usr).id, coalesce(p_include_hidden, false));
end;
$$;
revoke all on function public.growth_connect_items_v2(text, text, boolean) from public, anon, authenticated;
grant execute on function public.growth_connect_items_v2(text, text, boolean) to anon, authenticated;

-- 0037 인자 그대로 — 사용자 없이는 예전 설치만(사용자 인증 설치는 'user_required')
create or replace function public.growth_connect_items(p_key text, p_include_hidden boolean default false)
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.growth_connect_items_v2(p_key, null, p_include_hidden) $$;
revoke all on function public.growth_connect_items(text, boolean) from public, anon, authenticated;
grant execute on function public.growth_connect_items(text, boolean) to anon, authenticated;

create or replace function public.growth_connect_set_state_v2(p_key text, p_user_ref text, p_item_id uuid, p_state text, p_snooze_days int default null, p_actor_ref text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record; i public.growth_items;
begin
  select * into x from public.growth_connect_user(p_key, 'growth_items', p_user_ref);
  if (x.inst).env = 'DEMO' then return jsonb_build_object('demo', true, 'state', p_state); end if;
  select * into i from public.growth_items where id = p_item_id and workspace_id = (x.inst).workspace_id and operations_client_id = (x.inst).operations_client_id for update;
  if not found or not public.growth_item_visible(i) then raise exception 'not found' using errcode = 'P0002'; end if;
  i := public.growth_item_apply_state(i, 'installation', p_state, p_snooze_days,
         coalesce((x.usr).role || ':' || left((x.usr).user_ref, 60), nullif(left(coalesce(p_actor_ref, ''), 80), ''), 'ax'), '');
  if (x.usr).id is not null then perform public.growth_mark_seen(i.workspace_id, i.operations_client_id, 'install_user', (x.usr).id, array[i.id]); end if;
  return public.growth_item_public(i);
end;
$$;
revoke all on function public.growth_connect_set_state_v2(text, text, uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.growth_connect_set_state_v2(text, text, uuid, text, int, text) to anon, authenticated;

create or replace function public.growth_connect_set_state(p_key text, p_item_id uuid, p_state text, p_snooze_days int default null, p_actor_ref text default '')
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.growth_connect_set_state_v2(p_key, null, p_item_id, p_state, p_snooze_days, p_actor_ref) $$;
revoke all on function public.growth_connect_set_state(text, uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.growth_connect_set_state(text, uuid, text, int, text) to anon, authenticated;

-- 서비스 전체 숨김 · 보류 · 되살리기(사용자)
create or replace function public.growth_connect_service_pref(p_key text, p_user_ref text, p_service_id text, p_state text, p_days int default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'growth_items', p_user_ref);
  if (x.inst).env = 'DEMO' then return jsonb_build_object('demo', true, 'service_id', p_service_id, 'state', p_state); end if;
  return public.growth_service_pref_apply((x.inst).workspace_id, (x.inst).operations_client_id, p_service_id, p_state, p_days, 'installation',
                                          coalesce((x.usr).role || ':' || left((x.usr).user_ref, 60), 'ax'));
end;
$$;
revoke all on function public.growth_connect_service_pref(text, text, text, text, int) from public, anon, authenticated;
grant execute on function public.growth_connect_service_pref(text, text, text, text, int) to anon, authenticated;

-- 열람 적기(사용자마다) — 화면에서 실제로 본 항목만 AX 서버가 보낸다
create or replace function public.growth_connect_seen(p_key text, p_user_ref text, p_item_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'growth_items', p_user_ref);
  if (x.inst).env = 'DEMO' or (x.usr).id is null then return jsonb_build_object('recorded', 0); end if;
  return jsonb_build_object('recorded', public.growth_mark_seen((x.inst).workspace_id, (x.inst).operations_client_id, 'install_user', (x.usr).id, p_item_ids));
end;
$$;
revoke all on function public.growth_connect_seen(text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.growth_connect_seen(text, text, uuid[]) to anon, authenticated;

-- 상담(한 곳) — 같은 요청 번호면 같은 건 · 업체마다 · 새 접수 한도 · 주제 보존 · 고객 이벤트함 한 줄
create or replace function public.growth_consult_create(
  p_ws uuid, p_client text, p_channel text, p_installation_id uuid, p_install_user_id uuid, p_link_id uuid,
  p_topics text[], p_message text, p_idempotency_key text, p_item_id uuid, p_requester_label text, p_actor_kind text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c public.growth_consultations; v_id uuid; v_ev uuid; i public.growth_items; v_topics text[]; v_src text;
begin
  if p_idempotency_key is null or char_length(p_idempotency_key) not between 8 and 80 then raise exception '요청 번호가 틀렸습니다.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('growth_consult:' || p_ws::text || ':' || p_client || ':' || p_idempotency_key, 0));
  select * into c from public.growth_consultations where workspace_id = p_ws and operations_client_id = p_client and idempotency_key = p_idempotency_key;
  if found then return jsonb_build_object('id', c.id, 'status', c.status, 'created', false); end if;
  if p_installation_id is not null and (select count(*) from public.growth_consultations where installation_id = p_installation_id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'limit' using errcode = '53400';
  end if;
  if p_link_id is not null and (select count(*) from public.growth_consultations where portal_client_link_id = p_link_id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'limit' using errcode = '53400';
  end if;
  select array_agg(distinct t order by t) into v_topics from unnest(coalesce(p_topics, '{}')) t;
  if v_topics is null or not (v_topics <@ array['funding', 'grant', 'cert', 'tax_save', 'tax_refund', 'corp_funds', 'dividend', 'exec_pay', 'fin_structure', 'ax']::text[]) then
    raise exception '상담 주제가 틀렸습니다.' using errcode = '22023';
  end if;
  if p_item_id is not null then
    select * into i from public.growth_items where id = p_item_id and workspace_id = p_ws and operations_client_id = p_client for update;
    if not found or not public.growth_item_visible(i) then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  v_src := coalesce(p_installation_id::text, p_link_id::text, 'os');
  insert into public.customer_events (workspace_id, operations_client_id, event_type, source_type, source_id, dedupe_key, customer_safe_payload, priority)
  values (p_ws, p_client, 'consultation_requested', 'growth_connect', v_src, 'growth:' || v_src || ':' || p_idempotency_key,
          jsonb_build_object('topics', v_topics, 'message', public.portal_growth_text(p_message, 1000, true), 'channel', p_channel), 'high')
  returning id into v_ev;
  insert into public.growth_consultations (workspace_id, operations_client_id, installation_id, install_user_id, portal_client_link_id, channel, topics, message, item_id,
                                           requester_label, idempotency_key, customer_event_id)
  values (p_ws, p_client, p_installation_id, p_install_user_id, p_link_id, p_channel, v_topics, public.portal_growth_text(p_message, 1000, true), p_item_id,
          public.portal_growth_text(p_requester_label, 40, true), p_idempotency_key, v_ev)
  returning id into v_id;
  insert into public.growth_consultation_events (consultation_id, workspace_id, actor_kind, to_status) values (v_id, p_ws, p_actor_kind, 'received');
  if p_item_id is not null and i.state not in ('hidden', 'done', 'expired') then
    perform public.growth_item_apply_state(i, case when p_actor_kind = 'installation' then 'installation' else 'customer' end, 'consult_requested', null,
                                           left(coalesce(p_requester_label, ''), 80), '상담 요청');
  end if;
  return jsonb_build_object('id', v_id, 'status', 'received', 'created', true);
end;
$$;
revoke all on function public.growth_consult_create(uuid, text, text, uuid, uuid, uuid, text[], text, text, uuid, text, text) from public, anon, authenticated;

create or replace function public.growth_connect_consult_v2(p_key text, p_user_ref text, p_topics text[], p_message text, p_idempotency_key text,
                                                            p_item_id uuid default null, p_requester_label text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'consultations', p_user_ref);
  if (x.inst).env = 'DEMO' then return jsonb_build_object('demo', true, 'accepted', false); end if;
  return public.growth_consult_create((x.inst).workspace_id, (x.inst).operations_client_id, 'ax', (x.inst).id, (x.usr).id, null,
    p_topics, p_message, p_idempotency_key, p_item_id,
    coalesce(nullif(btrim(coalesce(p_requester_label, '')), ''), case (x.usr).role when 'representative' then '대표' when 'growth_manager' then '성장관리 담당자' else '' end),
    'installation');
end;
$$;
revoke all on function public.growth_connect_consult_v2(text, text, text[], text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.growth_connect_consult_v2(text, text, text[], text, text, uuid, text) to anon, authenticated;

create or replace function public.growth_connect_consult(p_key text, p_topics text[], p_message text, p_idempotency_key text, p_item_id uuid default null, p_requester_label text default '')
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.growth_connect_consult_v2(p_key, null, p_topics, p_message, p_idempotency_key, p_item_id, p_requester_label) $$;
revoke all on function public.growth_connect_consult(text, text[], text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.growth_connect_consult(text, text[], text, text, uuid, text) to anon, authenticated;

create or replace function public.growth_consults_for(p_ws uuid, p_client text, p_install_user_id uuid, p_link_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'topics', c.topics, 'status', c.status, 'public_note', c.public_note, 'created_at', c.created_at,
                                               'updated_at', c.updated_at, 'channel', c.channel,
                                               'mine', coalesce((p_install_user_id is not null and c.install_user_id = p_install_user_id) or (p_link_id is not null and c.portal_client_link_id = p_link_id), false))
                            order by c.created_at desc), '[]'::jsonb)
    from public.growth_consultations c where c.workspace_id = p_ws and c.operations_client_id = p_client
$$;
revoke all on function public.growth_consults_for(uuid, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.growth_connect_consults_v2(p_key text, p_user_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'consultations', p_user_ref);
  if (x.inst).env = 'DEMO' then return jsonb_build_object('demo', true, 'consultations', '[]'::jsonb); end if;
  return jsonb_build_object('demo', false, 'consultations', public.growth_consults_for((x.inst).workspace_id, (x.inst).operations_client_id, (x.usr).id, null));
end;
$$;
revoke all on function public.growth_connect_consults_v2(text, text) from public, anon, authenticated;
grant execute on function public.growth_connect_consults_v2(text, text) to anon, authenticated;

create or replace function public.growth_connect_consults(p_key text)
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.growth_connect_consults_v2(p_key, null) $$;
revoke all on function public.growth_connect_consults(text) from public, anon, authenticated;
grant execute on function public.growth_connect_consults(text) to anon, authenticated;

-- 사용자 관리(AX 서버가 대표 대신 부른다) — 목록 · 초대 · 동의 · 철회
create or replace function public.growth_connect_users(p_key text, p_user_ref text, p_action text, p_target_ref text default null,
                                                      p_consent_version text default null, p_scopes text[] default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record; t public.growth_install_users; v_n int;
begin
  if p_action is null or p_action not in ('list', 'invite', 'consent', 'revoke') then raise exception '요청이 틀렸습니다.' using errcode = '22023'; end if;
  -- 설치를 먼저 잡고(다시 연결 · 멈춤과 같은 차례) 그 안에서 키 · 사용자를 본다 — 다시 연결과 엇갈려 거둔 사람이 살아나지 않게
  perform public.growth_connect_lock(p_key);
  -- 동의 · 철회는 아직 동의 전(pending) · 예전 판 사용자도 할 수 있어야 한다(목록 · 초대는 지금 판 동의가 있어야)
  select * into x from public.growth_connect_user(p_key, null, p_user_ref, p_action in ('list', 'invite'));
  if (x.usr).id is null then raise exception 'user_required' using errcode = '42501'; end if;
  -- 바뀐 예전 키(60분 틈)로는 사람을 늘리거나 남을 거두지 못한다(읽기 · 자기 동의 · 자기 철회만)
  if public.growth_key_superseded(p_key) and (p_action = 'invite' or (p_action = 'revoke' and p_target_ref is not null and p_target_ref <> (x.usr).user_ref)) then
    raise exception 'key_superseded' using errcode = '42501';
  end if;
  if p_action = 'consent' then
    if p_consent_version is distinct from public.growth_consent_version() then raise exception 'consent_version' using errcode = '22023'; end if;
    if p_scopes is null or cardinality(p_scopes) = 0 or not (p_scopes <@ (x.inst).consent_scopes) then
      raise exception '동의 범위는 연결 범위 안이어야 합니다.' using errcode = '22023';
    end if;
    update public.growth_install_users set status = 'active', consent_version = p_consent_version, consent_scopes = p_scopes, consented_at = now(), updated_at = now()
     where id = (x.usr).id and status <> 'revoked' returning * into t;
    if not found then raise exception 'user_not_allowed' using errcode = '42501'; end if;
    insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
    values ('installation', 'user_consent', 'installation', (x.inst).id::text, (x.inst).workspace_id, jsonb_build_object('role', t.role, 'version', p_consent_version, 'scopes', p_scopes));
    return jsonb_build_object('role', t.role, 'status', t.status, 'scopes', t.consent_scopes);
  end if;
  if p_action = 'revoke' and (p_target_ref is null or p_target_ref = (x.usr).user_ref) then
    update public.growth_install_users set status = 'revoked', revoked_at = now(), revoked_by = 'self', updated_at = now() where id = (x.usr).id;
    insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
    values ('installation', 'user_revoke', 'installation', (x.inst).id::text, (x.inst).workspace_id, jsonb_build_object('by', 'self', 'role', (x.usr).role));
    return jsonb_build_object('revoked', true);
  end if;
  if (x.usr).role <> 'representative' then raise exception 'user_not_allowed' using errcode = '42501'; end if;
  if p_action = 'list' then
    return jsonb_build_object('users', coalesce((select jsonb_agg(jsonb_build_object('user_ref', u.user_ref, 'role', u.role, 'status', u.status,
               'consent_current', u.consent_version = public.growth_consent_version(), 'scopes', u.consent_scopes, 'consented_at', u.consented_at) order by u.created_at)
             from public.growth_install_users u where u.installation_id = (x.inst).id and u.status <> 'revoked'), '[]'::jsonb));
  end if;
  if p_target_ref is null or p_target_ref !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$' then raise exception '사용자 표시가 틀렸습니다.' using errcode = '22023'; end if;
  if p_action = 'invite' then
    select count(*) into v_n from public.growth_install_users where installation_id = (x.inst).id and status <> 'revoked';
    if v_n >= 20 then raise exception 'limit' using errcode = '53400'; end if;
    if exists (select 1 from public.growth_install_users where installation_id = (x.inst).id and user_ref = p_target_ref and revoked_by = 'staff') then
      raise exception '미래AI랩 담당자가 거둔 사람은 다시 초대할 수 없어요 — 담당자에게 문의해 주세요.' using errcode = '22023';
    end if;
    insert into public.growth_install_users (installation_id, user_ref, role, status, invited_by)
    values ((x.inst).id, p_target_ref, 'growth_manager', 'pending', (x.usr).id)
    on conflict (installation_id, user_ref) do update
      set status = case when growth_install_users.status = 'revoked' then 'pending' else growth_install_users.status end,
          revoked_at = case when growth_install_users.status = 'revoked' then null else growth_install_users.revoked_at end,
          revoked_by = case when growth_install_users.status = 'revoked' then '' else growth_install_users.revoked_by end,
          invited_by = excluded.invited_by, updated_at = now()
      where growth_install_users.role = 'growth_manager'
    returning * into t;
    if t.id is null then raise exception '대표 표시는 담당자로 초대할 수 없습니다.' using errcode = '22023'; end if;
    insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
    values ('installation', 'user_invite', 'installation', (x.inst).id::text, (x.inst).workspace_id, '{}'::jsonb);
    return jsonb_build_object('user_ref', t.user_ref, 'role', t.role, 'status', t.status);
  end if;
  -- revoke(다른 사람) — 대표가 담당자를
  update public.growth_install_users set status = 'revoked', revoked_at = now(), revoked_by = 'representative', updated_at = now()
   where installation_id = (x.inst).id and user_ref = p_target_ref and role = 'growth_manager' and status <> 'revoked' returning * into t;
  insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
  values ('installation', 'user_revoke', 'installation', (x.inst).id::text, (x.inst).workspace_id, jsonb_build_object('by', 'representative', 'found', t.id is not null));
  return jsonb_build_object('revoked', t.id is not null);
end;
$$;
revoke all on function public.growth_connect_users(text, text, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.growth_connect_users(text, text, text, text, text, text[]) to anon, authenticated;

-- 설치 키 바꾸기(대표만) — 새 키는 이때 한 번만 · 지금 키는 60분 뒤 끝(배포 바꿀 틈) · 그 밖의 예전 키는 바로 거둠
create or replace function public.growth_connect_rotate_key(p_key text, p_user_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record; v public.growth_installations; s public.growth_install_secrets; v_key text; v_grace timestamptz;
begin
  perform public.growth_connect_lock(p_key);
  select * into x from public.growth_connect_user(p_key, null, p_user_ref);
  if (x.usr).id is null or (x.usr).role <> 'representative' then raise exception 'user_not_allowed' using errcode = '42501'; end if;
  select * into v from public.growth_installations where id = (x.inst).id for update;
  if v.status <> 'active' then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into s from public.growth_install_secrets where secret_hash = public.growth_hash(p_key) and kind = 'api' for update;
  if s.revoked_at is not null or s.expires_at < now() then raise exception 'not found' using errcode = 'P0002'; end if;
  -- 이미 바뀐 예전 키로는 다시 바꾸지 못한다(새 키를 빼앗지 못하게 · 같은 요청을 두 번 보내도 첫 새 키가 그대로 — 독립 검토 P1)
  if s.superseded_at is not null then raise exception 'key_superseded' using errcode = '42501'; end if;
  update public.growth_install_secrets set revoked_at = now() where installation_id = v.id and kind = 'api' and revoked_at is null and id <> s.id;
  v_grace := least(s.expires_at, now() + interval '60 minutes');
  update public.growth_install_secrets set expires_at = v_grace, superseded_at = now() where id = s.id;
  v_key := public.growth_new_secret('gxk_');
  insert into public.growth_install_secrets (installation_id, kind, secret_hash, prefix, expires_at)
  values (v.id, 'api', public.growth_hash(v_key), left(v_key, 8), now() + interval '365 days');
  update public.growth_installations set key_rotated_at = now(), updated_at = now() where id = v.id;
  insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
  values ('installation', 'key_rotate', 'installation', v.id::text, v.workspace_id, jsonb_build_object('old_valid_until', v_grace));
  return jsonb_build_object('api_key', v_key, 'expires_at', now() + interval '365 days', 'old_key_valid_until', v_grace);
end;
$$;
revoke all on function public.growth_connect_rotate_key(text, text) from public, anon, authenticated;
grant execute on function public.growth_connect_rotate_key(text, text) to anon, authenticated;

-- 담당자(센터): 사용자 한 명 거두기 — 잠금 순서: 설치 → 사용자
create or replace function public.growth_install_user_revoke(p_user_id uuid, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare u public.growth_install_users; v public.growth_installations;
begin
  select * into u from public.growth_install_users where id = p_user_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into v from public.growth_installations where id = u.installation_id for update;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.growth_install_users set status = 'revoked', revoked_at = now(), revoked_by = 'staff', updated_at = now()
   where id = u.id and status <> 'revoked';
  perform public.growth_log('staff', 'install_user_revoke', 'installation', v.id::text, v.workspace_id, jsonb_build_object('role', u.role, 'reason', left(coalesce(p_reason, ''), 100)));
  return jsonb_build_object('id', u.id, 'status', 'revoked');
end;
$$;
revoke all on function public.growth_install_user_revoke(uuid, text) from public, anon;
grant execute on function public.growth_install_user_revoke(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 9. 홈페이지(My MIRAE) 계정 길 — 0006 portal_client_links(담당자가 확인해 이은 계정)를 그대로 쓰고,
--    그 가운데 담당자가 성장관리를 열어 준 계정(대표 · 성장관리 담당자)만. AX 와 같은 항목 · 같은 회사 상태 · 계정마다 열람.
-- ---------------------------------------------------------------------
create table if not exists public.growth_portal_access (
  portal_client_link_id uuid primary key references public.portal_client_links (id) on delete cascade,
  role             text not null check (role in ('representative', 'growth_manager')),
  granted_by       uuid references auth.users (id) on delete set null,
  granted_at       timestamptz not null default now(),
  consent_version  text,
  consented_at     timestamptz,
  revoked_at       timestamptz,
  updated_at       timestamptz not null default now()
);
comment on table public.growth_portal_access is
  '홈페이지 계정(포털 연결)마다 성장관리를 열어 준 기록. 연결만으로는 열리지 않는다 — 담당자가 열고 그 계정이 지금 동의 판에 동의해야 항목이 보인다.';

create or replace function public.growth_portal_grant(p_link_id uuid, p_role text, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare l public.portal_client_links;
begin
  select * into l from public.portal_client_links where id = p_link_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(l.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_on and (p_role is null or p_role not in ('representative', 'growth_manager')) then raise exception '역할이 틀렸습니다.' using errcode = '22023'; end if;
  if p_on then
    -- 거뒀다가 다시 열거나 역할이 바뀌면 동의부터 다시(예전 동의를 그대로 쓰지 않는다 · 독립 검토 P3)
    insert into public.growth_portal_access (portal_client_link_id, role, granted_by) values (l.id, p_role, auth.uid())
    on conflict (portal_client_link_id) do update set role = excluded.role, granted_by = excluded.granted_by, granted_at = now(), revoked_at = null, updated_at = now(),
      consent_version = case when growth_portal_access.revoked_at is not null or growth_portal_access.role <> excluded.role then null else growth_portal_access.consent_version end,
      consented_at = case when growth_portal_access.revoked_at is not null or growth_portal_access.role <> excluded.role then null else growth_portal_access.consented_at end;
  else
    update public.growth_portal_access set revoked_at = now(), updated_at = now() where portal_client_link_id = l.id and revoked_at is null;
  end if;
  perform public.growth_log('staff', case when p_on then 'portal_grant' else 'portal_revoke' end, 'portal_link', l.id::text, l.workspace_id, jsonb_build_object('role', p_role));
  return jsonb_build_object('link_id', l.id, 'on', p_on);
end;
$$;
revoke all on function public.growth_portal_grant(uuid, text, boolean) from public, anon;
grant execute on function public.growth_portal_grant(uuid, text, boolean) to authenticated;

-- 이 계정의 연결 · 열어 준 기록 — 남의 연결은 'not found'
create or replace function public.growth_portal_link(p_link_id uuid, p_need_consent boolean, out link public.portal_client_links, out acc public.growth_portal_access)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into link from public.portal_client_links where id = p_link_id and profile_id = auth.uid() and status = 'active';
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into acc from public.growth_portal_access where portal_client_link_id = link.id and revoked_at is null;
  if not found then raise exception 'user_not_allowed' using errcode = '42501'; end if;
  if p_need_consent and acc.consent_version is distinct from public.growth_consent_version() then raise exception 'consent_required' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.growth_portal_link(uuid, boolean) from public, anon, authenticated;

create or replace function public.portal_growth_consent(p_link_id uuid, p_consent_version text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_portal_link(p_link_id, false);
  if p_consent_version is distinct from public.growth_consent_version() then raise exception 'consent_version' using errcode = '22023'; end if;
  update public.growth_portal_access set consent_version = p_consent_version, consented_at = now(), updated_at = now() where portal_client_link_id = (x.link).id;
  return jsonb_build_object('consent_version', p_consent_version);
end;
$$;
revoke all on function public.portal_growth_consent(uuid, text) from public, anon;
grant execute on function public.portal_growth_consent(uuid, text) to authenticated;

-- 홈페이지 계정이 스스로 동의 거두기(AX 의 자기 철회와 같게) — 다시 동의하면 다시 보임
create or replace function public.portal_growth_consent_revoke(p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_portal_link(p_link_id, false);
  update public.growth_portal_access set consent_version = null, consented_at = null, updated_at = now() where portal_client_link_id = (x.link).id;
  return jsonb_build_object('consent_version', null);
end;
$$;
revoke all on function public.portal_growth_consent_revoke(uuid) from public, anon;
grant execute on function public.portal_growth_consent_revoke(uuid) to authenticated;

-- 항목 — 동의 전이면 항목 0 + '동의 필요'(화면이 동의 안내를 띄운다)
create or replace function public.portal_growth_items(p_link_id uuid, p_include_hidden boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_portal_link(p_link_id, false);
  if (x.acc).consent_version is distinct from public.growth_consent_version() then
    return jsonb_build_object('consent_required', true, 'consent_version', public.growth_consent_version(), 'items', '[]'::jsonb, 'services_muted', '[]'::jsonb);
  end if;
  return jsonb_build_object('consent_required', false, 'synced_at', now(), 'role', (x.acc).role)
      || public.growth_items_for((x.link).workspace_id, (x.link).operations_client_id, 'portal', auth.uid(), coalesce(p_include_hidden, false));
end;
$$;
revoke all on function public.portal_growth_items(uuid, boolean) from public, anon;
grant execute on function public.portal_growth_items(uuid, boolean) to authenticated;

create or replace function public.portal_growth_item_state(p_link_id uuid, p_item_id uuid, p_state text, p_snooze_days int default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record; i public.growth_items;
begin
  select * into x from public.growth_portal_link(p_link_id, true);
  select * into i from public.growth_items where id = p_item_id and workspace_id = (x.link).workspace_id and operations_client_id = (x.link).operations_client_id for update;
  if not found or not public.growth_item_visible(i) then raise exception 'not found' using errcode = 'P0002'; end if;
  i := public.growth_item_apply_state(i, 'customer', p_state, p_snooze_days, 'portal:' || (x.acc).role, '');
  perform public.growth_mark_seen(i.workspace_id, i.operations_client_id, 'portal', auth.uid(), array[i.id]);
  return public.growth_item_public(i);
end;
$$;
revoke all on function public.portal_growth_item_state(uuid, uuid, text, int) from public, anon;
grant execute on function public.portal_growth_item_state(uuid, uuid, text, int) to authenticated;

create or replace function public.portal_growth_service_pref(p_link_id uuid, p_service_id text, p_state text, p_days int default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_portal_link(p_link_id, true);
  return public.growth_service_pref_apply((x.link).workspace_id, (x.link).operations_client_id, p_service_id, p_state, p_days, 'portal', 'portal:' || (x.acc).role);
end;
$$;
revoke all on function public.portal_growth_service_pref(uuid, text, text, int) from public, anon;
grant execute on function public.portal_growth_service_pref(uuid, text, text, int) to authenticated;

create or replace function public.portal_growth_seen(p_link_id uuid, p_item_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_portal_link(p_link_id, true);
  return jsonb_build_object('recorded', public.growth_mark_seen((x.link).workspace_id, (x.link).operations_client_id, 'portal', auth.uid(), p_item_ids));
end;
$$;
revoke all on function public.portal_growth_seen(uuid, uuid[]) from public, anon;
grant execute on function public.portal_growth_seen(uuid, uuid[]) to authenticated;

create or replace function public.portal_growth_consult(p_link_id uuid, p_topics text[], p_message text, p_idempotency_key text, p_item_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_portal_link(p_link_id, true);
  return public.growth_consult_create((x.link).workspace_id, (x.link).operations_client_id, 'homepage', null, null, (x.link).id,
    p_topics, p_message, p_idempotency_key, p_item_id, case (x.acc).role when 'representative' then '대표' else '성장관리 담당자' end, 'customer');
end;
$$;
revoke all on function public.portal_growth_consult(uuid, text[], text, text, uuid) from public, anon;
grant execute on function public.portal_growth_consult(uuid, text[], text, text, uuid) to authenticated;

create or replace function public.portal_growth_consults(p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_portal_link(p_link_id, true);
  return jsonb_build_object('consultations', public.growth_consults_for((x.link).workspace_id, (x.link).operations_client_id, null, (x.link).id));
end;
$$;
revoke all on function public.portal_growth_consults(uuid) from public, anon;
grant execute on function public.portal_growth_consults(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 10. 센터 — 고객 화면 미리보기(같은 목록 함수 · 기록 0) · 일괄 발행 · 보완 과제 · 다시 볼 항목 · 타임라인 · 닫힌 공고 정리
-- ---------------------------------------------------------------------
create or replace function public.growth_preview_items(p_workspace_id uuid, p_client_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce(public.growth_items_for(p_workspace_id, p_client_id, 'portal', null, false) -> 'items', '[]'::jsonb);
end;
$$;
revoke all on function public.growth_preview_items(uuid, text) from public, anon;
grant execute on function public.growth_preview_items(uuid, text) to authenticated;

-- 끝난(expired) 항목 다시 열기 — 마감 연장 · 잘못 적은 취소를 되돌린 공고. 공고가 지금 열려 있을 때만 · 고객이 숨긴 것은 아님(끝난 것만)
create or replace function public.growth_item_reopen_core(p_item public.growth_items, p_note text)
returns public.growth_items
language plpgsql
security definer
set search_path = public
as $$
declare n public.grant_notices; v_out public.growth_items;
begin
  if p_item.state <> 'expired' then return p_item; end if;
  if p_item.notice_id is not null then
    select * into n from public.grant_notices where id = p_item.notice_id;
    if n.withdrawn or n.notice_status = 'cancelled' or (n.apply_end is not null and n.apply_end < public.growth_today()) then
      raise exception '공고가 아직 닫혀 있어요 — 마감 연장 · 취소 정정이 들어온 뒤 다시 열어 주세요.' using errcode = '22023';
    end if;
  end if;
  update public.growth_items set state = 'new', snooze_until = null, state_changed_at = now(), state_actor_kind = 'staff', updated_at = now(),
         notice_version = case when p_item.notice_id is not null then n.version else notice_version end
   where id = p_item.id returning * into v_out;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, from_state, to_state, note)
  values (p_item.id, p_item.workspace_id, 'staff', auth.uid(), 'expired', 'new', left(coalesce(nullif(p_note, ''), '다시 열기'), 300));
  return v_out;
end;
$$;
revoke all on function public.growth_item_reopen_core(public.growth_items, text) from public, anon, authenticated;

create or replace function public.growth_item_reopen(p_item_id uuid, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items;
begin
  select * into v from public.growth_items where id = p_item_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v.state <> 'expired' then raise exception '끝난 항목만 다시 열 수 있어요.' using errcode = '22023'; end if;
  v := public.growth_item_reopen_core(v, p_note);
  perform public.growth_log('staff', 'item_reopen', 'item', v.id::text, v.workspace_id, jsonb_build_object('service', v.service_id));
  return jsonb_build_object('id', v.id, 'state', v.state, 'visible', public.growth_item_visible(v));
end;
$$;
revoke all on function public.growth_item_reopen(uuid, text) from public, anon;
grant execute on function public.growth_item_reopen(uuid, text) to authenticated;

-- 승인 대기(센터) — 아직 고객에게 안 보이는 후보 전부(공개 여부는 DB 한 곳 growth_item_visible 로 · 화면 기준을 따로 두지 않는다 — 독립 검토 P2)
create or replace function public.growth_pending_items(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'operations_client_id', t.operations_client_id, 'service_id', t.service_id, 'scope_key', t.scope_key,
                                                       'publication', t.publication, 'review_status', t.review_status, 'title', t.title, 'public_reason', t.public_reason,
                                                       'deadline', t.deadline, 'link_url', t.link_url, 'internal_note', t.internal_note, 'state', t.state,
                                                       'created_at', t.created_at, 'eligibility', t.eligibility) order by t.created_at desc)
                     from (select i.* from public.growth_items i
                            where i.workspace_id = p_workspace_id and i.review_status = 'candidate' and i.scope_key <> '*'
                              and i.state not in ('hidden', 'expired', 'done', 'not_applicable') and not public.growth_item_visible(i)
                            order by i.created_at desc limit 200) t), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_pending_items(uuid) from public, anon;
grant execute on function public.growth_pending_items(uuid) to authenticated;

-- 일괄 발행 — 미리보기에서 고른 줄(업체마다 고객 글)을 한 번에 넣고 승인(하나라도 오류면 전부 되돌림 · 숨김/닫힌 공고는 건너뜀)
create or replace function public.growth_items_publish_batch(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb; v_put jsonb; v_rev jsonb; v_out jsonb := '[]'::jsonb; v_batch uuid := gen_random_uuid(); v_ws uuid; v_ok int := 0; v_skip int := 0; v_shown int := 0;
  x public.growth_items;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 100 then
    raise exception '한 번에 1~100줄입니다.' using errcode = '22023';
  end if;
  -- 업체 차례로(작업공간 · 업체 번호 순) — 업체 순서가 다른 일괄 발행 둘이 동시에 돌아도 서로 막히지 않게(독립 검토 P3)
  for r in select e.value from jsonb_array_elements(p_rows) e order by e.value ->> 'workspace_id', e.value ->> 'client_id', e.value ->> 'service_id', e.value ->> 'scope_key' loop
    v_ws := (r ->> 'workspace_id')::uuid;
    v_put := public.growth_item_put(r || jsonb_build_object('origin', 'manual', 'batch', v_batch::text));
    if v_put ->> 'id' is null then
      v_skip := v_skip + 1;
      v_out := v_out || jsonb_build_array(jsonb_build_object('client_id', r ->> 'client_id', 'skipped', v_put ->> 'suppressed'));
      continue;
    end if;
    -- 같은 열쇠의 끝난 항목(마감 연장 · 취소 정정 뒤)은 다시 연다 — 공고가 아직 닫혀 있으면 오류(전부 되돌림)
    select * into x from public.growth_items where id = (v_put ->> 'id')::uuid for update;
    if x.state = 'expired' then x := public.growth_item_reopen_core(x, '일괄 발행으로 다시 열기'); end if;
    v_rev := public.growth_item_review((v_put ->> 'id')::uuid, 'approve', r ->> 'title', r ->> 'reason');
    v_ok := v_ok + 1;
    if (v_rev ->> 'visible')::boolean and x.state <> 'hidden' then v_shown := v_shown + 1; end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('client_id', r ->> 'client_id', 'id', v_put ->> 'id', 'created', (v_put ->> 'created')::boolean,
                                                           'visible', (v_rev ->> 'visible')::boolean and x.state <> 'hidden', 'state', x.state));
  end loop;
  perform public.growth_log('staff', 'batch_publish', 'batch', v_batch::text, v_ws, jsonb_build_object('published', v_ok, 'skipped', v_skip, 'shown', v_shown));
  -- published = 승인한 줄 · shown = 지금 고객 화면에 보이는 줄(고객이 숨긴 같은 항목 · 규칙 · 공고 탓에 안 보이는 줄은 빠짐)
  return jsonb_build_object('batch_id', v_batch, 'published', v_ok, 'skipped', v_skip, 'shown', v_shown, 'rows', v_out);
end;
$$;
revoke all on function public.growth_items_publish_batch(jsonb) from public, anon;
grant execute on function public.growth_items_publish_batch(jsonb) to authenticated;

-- 보완 과제 — 반려 · 부결 뒤 담당자가 고른 과제(1~5개)를 그 항목 아래 승인된 과제로
create or replace function public.growth_item_add_remedies(p_item_id uuid, p_tasks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items; t jsonb; v_put jsonb; v_out jsonb := '[]'::jsonb; v_n int := 0;
begin
  select * into v from public.growth_items where id = p_item_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_tasks is null or jsonb_typeof(p_tasks) <> 'array' or jsonb_array_length(p_tasks) not between 1 and 5 then
    raise exception '보완 과제는 1~5개입니다.' using errcode = '22023';
  end if;
  for t in select * from jsonb_array_elements(p_tasks) loop
    v_n := v_n + 1;
    v_put := public.growth_item_put(jsonb_build_object(
      'workspace_id', v.workspace_id, 'client_id', v.operations_client_id, 'service_id', coalesce(nullif(t ->> 'service_id', ''), v.service_id),
      'scope_key', 'remedy:' || v.id::text || ':' || left(md5(coalesce(t ->> 'title', '')), 12), 'origin', 'manual', 'parent_item_id', v.id,
      'title', t ->> 'title', 'reason', t ->> 'reason', 'deadline', t ->> 'deadline', 'eligibility', 'confirmed', 'customer_fit', 'HIGH'));
    if v_put ->> 'id' is not null then
      perform public.growth_item_review((v_put ->> 'id')::uuid, 'approve', null, null);
    end if;
    v_out := v_out || jsonb_build_array(v_put);
  end loop;
  return jsonb_build_object('parent', v.id, 'tasks', v_out);
end;
$$;
revoke all on function public.growth_item_add_remedies(uuid, jsonb) from public, anon;
grant execute on function public.growth_item_add_remedies(uuid, jsonb) to authenticated;

-- 다시 볼 항목 — 공고가 바뀜 · 닫힘 · 취소 · 규칙 멈춤/법령 끝/다시 볼 날 지남 · 규칙 판이 승인 때와 다름
create or replace function public.growth_items_rereview(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'client_id', t.operations_client_id, 'service_id', t.service_id, 'title', t.title,
                                        'review_status', t.review_status, 'state', t.state, 'reasons', t.reasons) order by t.updated_at desc)
      from (select * from (
        select i.*, case when i.state = 'expired' then
                 -- 끝난 항목은 공고가 다시 열린 것만(마감 연장 · 취소 정정) — [다시 열기]
                 array_remove(array[case when n.id is not null and not n.withdrawn and n.notice_status <> 'cancelled' and (n.apply_end is null or n.apply_end >= public.growth_today()) then 'notice_reopened' end], null)
               else array_remove(array[
                 case when n.id is not null and n.version <> coalesce(i.notice_version, n.version) then 'notice_changed' end,
                 case when n.id is not null and (n.withdrawn or n.notice_status = 'cancelled') then 'notice_cancelled' end,
                 case when n.id is not null and n.apply_end < public.growth_today() then 'notice_closed' end,
                 case when s.status = 'SUSPENDED' then 'rule_suspended' end,
                 case when s.legal_to is not null and s.legal_to < public.growth_today() then 'rule_legal_ended' end,
                 case when s.review_due is not null and s.review_due < public.growth_today() then 'rule_review_overdue' end,
                 case when i.review_status = 'approved' and i.approved_rule_version is not null and s.rule_version is not null and s.rule_version <> i.approved_rule_version then 'rule_version_changed' end
               ], null) end as reasons
          from public.growth_items i
          left join public.grant_notices n on n.id = i.notice_id
          left join public.growth_rule_status s on s.service_id = i.service_id
         where i.workspace_id = p_workspace_id and i.scope_key <> '*' and i.review_status <> 'rejected' and i.state not in ('hidden', 'done')
      ) r where cardinality(r.reasons) > 0
      -- 200 줄은 모으기 전에 자른다(독립 검토 P3)
      order by r.updated_at desc limit 200) t), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_items_rereview(uuid) from public, anon;
grant execute on function public.growth_items_rereview(uuid) to authenticated;

-- 업체 성장 타임라인 — 항목 상태 · 상담 단계 · 열람(사람 수) · 서비스 숨김을 한 줄씩(최근 것부터)
create or replace function public.growth_client_timeline(p_workspace_id uuid, p_client_id text, p_limit int default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x.e order by x.at desc) from (
      select ev.at, jsonb_build_object('at', ev.at, 'kind', 'item', 'title', i.title, 'from', ev.from_state, 'to', ev.to_state, 'actor', ev.actor_kind, 'note', ev.note) as e
        from public.growth_item_events ev join public.growth_items i on i.id = ev.item_id
       where i.workspace_id = p_workspace_id and i.operations_client_id = p_client_id
      union all
      select ce.at, jsonb_build_object('at', ce.at, 'kind', 'consult', 'title', array_to_string(c.topics, ','), 'to', ce.to_status, 'actor', ce.actor_kind)
        from public.growth_consultation_events ce join public.growth_consultations c on c.id = ce.consultation_id
       where c.workspace_id = p_workspace_id and c.operations_client_id = p_client_id
      union all
      select min(w.first_seen_at), jsonb_build_object('at', min(w.first_seen_at), 'kind', 'view', 'title', i.title, 'viewers', count(*))
        from public.growth_item_views w join public.growth_items i on i.id = w.item_id
       where i.workspace_id = p_workspace_id and i.operations_client_id = p_client_id group by i.id, i.title
      union all
      select p.updated_at, jsonb_build_object('at', p.updated_at, 'kind', 'service', 'title', g.label, 'to', p.state, 'until', p.until)
        from public.growth_service_prefs p join public.growth_service_registry g on g.service_id = p.service_id
       where p.workspace_id = p_workspace_id and p.operations_client_id = p_client_id
      order by 1 desc limit greatest(1, least(coalesce(p_limit, 60), 200))
    ) x(at, e)), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_client_timeline(uuid, text, int) from public, anon;
grant execute on function public.growth_client_timeline(uuid, text, int) to authenticated;

-- 닫힌 · 취소 · 철회 공고의 항목 끝내기(고객이 손대지 않은 것만 · 숨김은 그대로) — 센터(작업공간) · 수집기(전체)
create or replace function public.growth_items_sweep_core(p_ws uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare i public.growth_items; v_n int := 0;
begin
  for i in
    select g.* from public.growth_items g join public.grant_notices n on n.id = g.notice_id
     where (p_ws is null or g.workspace_id = p_ws) and g.state in ('new', 'acknowledged', 'interested', 'snoozed')
       and (n.withdrawn or n.notice_status = 'cancelled' or (n.apply_end is not null and n.apply_end < public.growth_today()))
     order by g.id
     for update of g skip locked
  loop
    perform public.growth_item_apply_state(i, 'system', 'expired', null, 'sweep', '공고 접수 끝 · 취소');
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.growth_items_sweep_core(uuid) from public, anon, authenticated;

create or replace function public.growth_items_sweep(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object('expired', public.growth_items_sweep_core(p_workspace_id));
end;
$$;
revoke all on function public.growth_items_sweep(uuid) from public, anon;
grant execute on function public.growth_items_sweep(uuid) to authenticated;

-- 수집 시작(0037 인자 그대로) — 같은 열쇠로 끝난 수집이 '오류 · 비어 있음' 이면 다시 받기(열쇠#r1~r3 · 세 번까지).
--   다 받음 · 일부는 그대로(멱등). 10분 안에 도는 수집이 있으면 막음 · 10분 넘은 'running' 은 끊긴 것으로 닫음(0037 과 같다).
create or replace function public.growth_collect_begin(p_secret text, p_trigger text, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last  public.grant_collect_runs;
  v_id    uuid;
  v_key   text := p_idempotency_key;
  v_tries int;
begin
  perform public.growth_collect_check(p_secret);
  if p_trigger is null or p_trigger not in ('cron', 'manual') then raise exception '수집 종류가 틀렸습니다.' using errcode = '22023'; end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) not between 6 and 76 then raise exception '열쇠가 틀렸습니다.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('grant_collect:bizinfo', 0));
  -- 10분 넘게 'running' 인 것은 끊긴 수집 — 오류로 닫는다(지운 공고 0)
  update public.grant_collect_runs set status = 'error', finished_at = now(), error_code = 'stale_running'
   where source = 'bizinfo' and status = 'running' and started_at <= now() - interval '10 minutes';
  select * into v_last from public.grant_collect_runs
   where source = 'bizinfo' and (idempotency_key = p_idempotency_key or left(idempotency_key, char_length(p_idempotency_key) + 2) = p_idempotency_key || '#r')
   order by started_at desc limit 1;
  if found then
    select count(*) into v_tries from public.grant_collect_runs where source = 'bizinfo' and left(idempotency_key, char_length(p_idempotency_key) + 2) = p_idempotency_key || '#r';
    -- 같은 열쇠가 도는 중 · 다 받음 · 일부 · 세 번 다시 받음 → 그대로(멱등)
    if v_last.status not in ('error', 'empty') or v_tries >= 3 then
      return jsonb_build_object('run_id', v_last.id, 'status', v_last.status, 'already', true, 'retries', v_tries);
    end if;
    v_key := p_idempotency_key || '#r' || (v_tries + 1);
  end if;
  if exists (select 1 from public.grant_collect_runs where source = 'bizinfo' and status = 'running') then
    return jsonb_build_object('locked', true);
  end if;
  insert into public.grant_collect_runs (trigger, idempotency_key) values (p_trigger, v_key) returning id into v_id;
  perform public.growth_log('collector', 'collect_begin', 'run', v_id::text, null, jsonb_build_object('trigger', p_trigger, 'retry', v_key <> p_idempotency_key));
  return jsonb_build_object('run_id', v_id, 'status', 'running', 'already', false, 'retry', case when v_key <> p_idempotency_key then v_tries + 1 else 0 end);
end;
$$;
revoke all on function public.growth_collect_begin(text, text, text) from public, anon, authenticated;
grant execute on function public.growth_collect_begin(text, text, text) to anon, authenticated;

create or replace function public.growth_collect_sweep(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_n int;
begin
  perform public.growth_collect_check(p_secret);
  v_n := public.growth_items_sweep_core(null);
  perform public.growth_log('collector', 'items_sweep', 'items', 'all', null, jsonb_build_object('expired', v_n));
  return jsonb_build_object('expired', v_n);
end;
$$;
revoke all on function public.growth_collect_sweep(text) from public, anon, authenticated;
grant execute on function public.growth_collect_sweep(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 10b. 정책금융 실무 기준값(내부 경험 · 공식 아님) — 화면 번들에 숫자를 넣지 않고 여기서 권한자만 읽는다
--      (기관별 한도 · 예상액 계산에는 쓰지 않는다 — 실무 적합성 HIGH/MEDIUM/LOW 의 참고선만)
-- ---------------------------------------------------------------------
create table if not exists public.growth_practice_params (
  key        text primary key check (key ~ '^[a-z_]{3,40}$'),
  value      numeric not null,
  note       text not null default '' check (char_length(note) <= 200),
  updated_at timestamptz not null default now()
);
comment on table public.growth_practice_params is
  '정책금융 실무 적합성 참고선(사용자 실무 경험 · 공식 하한 아님 · 고객 노출 금지). 성장관리 권한자만 읽는다. 값을 바꾸면 내부 비교만 달라진다.';
insert into public.growth_practice_params (key, value, note) values
  ('kodit_general_revenue_signal', 500000000, '신보 일반 — 연 매출 5~6억은 경험상 강한 준비도 신호(공식 하한 아님)'),
  ('high_revenue_compare', 600000000, '매출 6억 이상 · 재무 양호 — 신보 일반 우선 검토 줄'),
  ('large_mfg_revenue', 2000000000, '매출 20억 이상 제조 — 신보 · 기보 조건 비교 줄'),
  ('tech_mid_revenue', 300000000, '매출 3억 기술기업 — 기보 · 중진공 줄'),
  ('service_band_min', 100000000, '매출 1~3억 일반 서비스 — 지역신보 · 소진공 줄(아래)'),
  ('service_band_max', 300000000, '매출 1~3억 일반 서비스 — 지역신보 · 소진공 줄(위)'),
  ('regional_evidence_months', 3, '지역신보 — 3~6개월 매출 증빙 선호 관찰(공식 최소 아님)'),
  ('semas_evidence_months', 6, '소진공 — 약 6개월 매출 증빙이 실무상 유리했던 경험'),
  ('credit_warn', 750, '대표 신용 750 미만 — 내부 주의 신호만'),
  ('credit_warn_strong', 700, '대표 신용 700 미만 — 내부 주의 신호만'),
  ('interest_coverage_warn', 1, '이자보상배수 1 미만(특히 2년 연속) — 내부 주의 신호만')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 11. 표 권한 — 앱 계정은 읽기(권한 + 작업공간 + 0026 허락 문)만 · 쓰기는 함수만 · anon 0
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['growth_service_registry', 'growth_source_registry', 'growth_service_prefs', 'growth_item_views', 'growth_install_users', 'growth_portal_access', 'growth_practice_params'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

drop policy if exists "Growth admins read service registry" on public.growth_service_registry;
create policy "Growth admins read service registry" on public.growth_service_registry for select to authenticated using (public.growth_admin());
drop policy if exists "Growth admins read practice params" on public.growth_practice_params;
create policy "Growth admins read practice params" on public.growth_practice_params for select to authenticated using (public.growth_admin());
drop policy if exists "Growth admins read source registry" on public.growth_source_registry;
create policy "Growth admins read source registry" on public.growth_source_registry for select to authenticated using (public.growth_admin());

drop policy if exists "Growth admins read workspace rows" on public.growth_service_prefs;
create policy "Growth admins read workspace rows" on public.growth_service_prefs for select to authenticated
  using (public.growth_admin() and public.is_workspace_member(workspace_id));
drop policy if exists "zz View consent gate" on public.growth_service_prefs;
create policy "zz View consent gate" on public.growth_service_prefs as restrictive for all to authenticated
  using (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])))
  with check (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])));
drop trigger if exists zz_workspace_id_lock on public.growth_service_prefs;
create trigger zz_workspace_id_lock before update of workspace_id on public.growth_service_prefs for each row execute function public.workspace_id_lock();
drop trigger if exists zz_growth_same_ws on public.growth_service_prefs;
create trigger zz_growth_same_ws before insert or update of workspace_id, operations_client_id on public.growth_service_prefs for each row execute function public.growth_same_ws_guard();

drop policy if exists "Growth admins read item views" on public.growth_item_views;
create policy "Growth admins read item views" on public.growth_item_views for select to authenticated
  using (public.growth_admin() and exists (select 1 from public.growth_items i where i.id = item_id and public.is_workspace_member(i.workspace_id)
                                            and not (i.workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[]))));
drop policy if exists "Growth admins read install users" on public.growth_install_users;
create policy "Growth admins read install users" on public.growth_install_users for select to authenticated
  using (public.growth_admin() and exists (select 1 from public.growth_installations g where g.id = installation_id and public.is_workspace_member(g.workspace_id)
                                            and not (g.workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[]))));
drop policy if exists "Growth admins read portal access" on public.growth_portal_access;
create policy "Growth admins read portal access" on public.growth_portal_access for select to authenticated
  using (public.growth_admin() and exists (select 1 from public.portal_client_links l where l.id = portal_client_link_id and public.is_workspace_member(l.workspace_id)
                                            and not (l.workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[]))));

-- (묶음: 맨 아래에서 한 번에 commit)

-- 표 7(등록부 2 · 서비스 숨김 · 열람 · AX 사용자 · 홈페이지 계정 열기 · 실무 기준값) · 열 더하기(규칙 · 공고 · 항목 · 설치 · 상담)
-- · 0037 함수 다시 정의(같은 인자) · 새 함수(AX 사용자 길 10 · 홈페이지 계정 7 · 센터 · 수집 정리 1).

-- ───────────────────────────── 0039 중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706) ─────────────────────────────
-- 20261201000039_growth_phase3.sql
--
-- 중앙 성장관리 3단계(대표 2026-12-01 지시 '3단계 및 운영 적용 준비') — 0037 · 0038 위에 더하기만.
--   1) 바뀐 예전 키(60분 틈)는 모든 쓰기에서 읽기 전용 — 항목 상태 · 서비스 숨김 · 열람 · 상담 · 사용자 관리(동의 · 철회 포함) · 키 바꾸기.
--      서버 함수를 거치든 DB 함수를 바로 부르든 같은 자리(growth_connect_write_guard)에서 막는다.
--   2) 금액 검증은 그 공고 판 · 공식 원문 주소에 묶인다 — 판이 바뀌면(정정 · 내용 · 자격 조건 · 취소) 고객 화면은 '다시 확인 중'.
--      기간 · 주소만 바뀐 판은 금액 검증을 이어 간다(바뀐 칸 종류를 공고 줄에 남긴다 — last_change_kind · last_change_fields).
--   3) 자동 추천의 자격 판정은 규칙 판 · 공고 판 · 회사 정보 기준일 · 근거 · 유효기간 · 회사 정보 지문과 함께 저장한다.
--      규칙 판이 바뀌거나 · 유효기간이 지나거나 · 회사 정보가 바뀌면 자동 공개 관문을 지나지 못하고 다시 볼 항목이 된다.
--   4) 자동 공개 전체 스위치(growth_engine_config.auto_publish) — 기본 꺼짐(안전 모드: 자동 후보는 담당자 승인 대기열에만).
--   5) 중앙 엔진 실행 기록 — 대표 수동 실행(업체 한 곳 · 전체) · 예약 실행(기본 꺼짐) · 업체마다 한 덩어리 · 실행 이력 · 이어 하기 · 멈춤.
--      예약 실행은 서버 비밀값(해시만 DB) + cron_enabled 가 모두 켜져야만 — 켜는 SQL 은 대표 승인 뒤(supabase/manual/growth_engine_enable.sql).
--
-- 원칙: 추가만(표 4 · 열 · 함수 · 정책). 0037 · 0038 의 함수는 같은 이름 · 같은 인자로 다시 정의(응답은 칸을 더하기만) — 예전 표 · 열 삭제 0.
-- 먼저 있어야 하는 것: 0037 · 0038. 되돌리기: supabase/manual/rollback_0039.sql · 확인: supabase/manual/verify_after_0039.sql
-- 주의: 0038 을 다시 넣으면 0038 판 함수로 돌아간다 — 그 뒤에는 0039 도 다시 넣는다(rollback_0038.sql 안내).
-- 운영 적용 · 자동 공개 켜기 · 예약 실행 · 실제 고객사 연결은 대표 승인 뒤(docs/GROWTH_MASTER_PLAN.md · docs/GROWTH_OPS_RUNBOOK.md).

-- (묶음: 거래는 맨 위 begin 하나)

do $$
begin
  if to_regproc('public.growth_item_put') is null or to_regproc('public.growth_key_superseded') is null or to_regclass('public.growth_install_users') is null then
    raise exception '0039 는 0037 · 0038(중앙 성장관리)을 넣은 뒤에 넣습니다.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. 바뀐 예전 키는 읽기 전용 — 쓰기 함수마다 같은 자리에서
-- ---------------------------------------------------------------------
create or replace function public.growth_connect_write_guard(p_key text)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.growth_key_superseded(p_key) then raise exception 'key_superseded' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.growth_connect_write_guard(text) from public, anon, authenticated;

create or replace function public.growth_connect_set_state_v2(p_key text, p_user_ref text, p_item_id uuid, p_state text, p_snooze_days int default null, p_actor_ref text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record; i public.growth_items;
begin
  select * into x from public.growth_connect_user(p_key, 'growth_items', p_user_ref);
  perform public.growth_connect_write_guard(p_key);
  if (x.inst).env = 'DEMO' then return jsonb_build_object('demo', true, 'state', p_state); end if;
  select * into i from public.growth_items where id = p_item_id and workspace_id = (x.inst).workspace_id and operations_client_id = (x.inst).operations_client_id for update;
  if not found or not public.growth_item_visible(i) then raise exception 'not found' using errcode = 'P0002'; end if;
  i := public.growth_item_apply_state(i, 'installation', p_state, p_snooze_days,
         coalesce((x.usr).role || ':' || left((x.usr).user_ref, 60), nullif(left(coalesce(p_actor_ref, ''), 80), ''), 'ax'), '');
  if (x.usr).id is not null then perform public.growth_mark_seen(i.workspace_id, i.operations_client_id, 'install_user', (x.usr).id, array[i.id]); end if;
  return public.growth_item_public(i);
end;
$$;
revoke all on function public.growth_connect_set_state_v2(text, text, uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.growth_connect_set_state_v2(text, text, uuid, text, int, text) to anon, authenticated;

create or replace function public.growth_connect_service_pref(p_key text, p_user_ref text, p_service_id text, p_state text, p_days int default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'growth_items', p_user_ref);
  perform public.growth_connect_write_guard(p_key);
  if (x.inst).env = 'DEMO' then return jsonb_build_object('demo', true, 'service_id', p_service_id, 'state', p_state); end if;
  return public.growth_service_pref_apply((x.inst).workspace_id, (x.inst).operations_client_id, p_service_id, p_state, p_days, 'installation',
                                          coalesce((x.usr).role || ':' || left((x.usr).user_ref, 60), 'ax'));
end;
$$;
revoke all on function public.growth_connect_service_pref(text, text, text, text, int) from public, anon, authenticated;
grant execute on function public.growth_connect_service_pref(text, text, text, text, int) to anon, authenticated;

create or replace function public.growth_connect_seen(p_key text, p_user_ref text, p_item_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'growth_items', p_user_ref);
  perform public.growth_connect_write_guard(p_key);
  if (x.inst).env = 'DEMO' or (x.usr).id is null then return jsonb_build_object('recorded', 0); end if;
  return jsonb_build_object('recorded', public.growth_mark_seen((x.inst).workspace_id, (x.inst).operations_client_id, 'install_user', (x.usr).id, p_item_ids));
end;
$$;
revoke all on function public.growth_connect_seen(text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.growth_connect_seen(text, text, uuid[]) to anon, authenticated;

create or replace function public.growth_connect_consult_v2(p_key text, p_user_ref text, p_topics text[], p_message text, p_idempotency_key text,
                                                            p_item_id uuid default null, p_requester_label text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record;
begin
  select * into x from public.growth_connect_user(p_key, 'consultations', p_user_ref);
  perform public.growth_connect_write_guard(p_key);
  if (x.inst).env = 'DEMO' then return jsonb_build_object('demo', true, 'accepted', false); end if;
  return public.growth_consult_create((x.inst).workspace_id, (x.inst).operations_client_id, 'ax', (x.inst).id, (x.usr).id, null,
    p_topics, p_message, p_idempotency_key, p_item_id,
    coalesce(nullif(btrim(coalesce(p_requester_label, '')), ''), case (x.usr).role when 'representative' then '대표' when 'growth_manager' then '성장관리 담당자' else '' end),
    'installation');
end;
$$;
revoke all on function public.growth_connect_consult_v2(text, text, text[], text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.growth_connect_consult_v2(text, text, text[], text, text, uuid, text) to anon, authenticated;

-- 사용자 관리 — 목록(읽기)만 예전 키로 · 초대 · 동의 · 철회(자기 자신 포함)는 새 키로만
create or replace function public.growth_connect_users(p_key text, p_user_ref text, p_action text, p_target_ref text default null,
                                                      p_consent_version text default null, p_scopes text[] default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare x record; t public.growth_install_users; v_n int;
begin
  if p_action is null or p_action not in ('list', 'invite', 'consent', 'revoke') then raise exception '요청이 틀렸습니다.' using errcode = '22023'; end if;
  -- 설치를 먼저 잡고(다시 연결 · 멈춤과 같은 차례) 그 안에서 키 · 사용자를 본다 — 다시 연결과 엇갈려 거둔 사람이 살아나지 않게
  perform public.growth_connect_lock(p_key);
  -- 동의 · 철회는 아직 동의 전(pending) · 예전 판 사용자도 할 수 있어야 한다(목록 · 초대는 지금 판 동의가 있어야)
  select * into x from public.growth_connect_user(p_key, null, p_user_ref, p_action in ('list', 'invite'));
  if (x.usr).id is null then raise exception 'user_required' using errcode = '42501'; end if;
  -- 바뀐 예전 키(60분 틈)는 읽기 전용 — 목록만(3단계: 자기 동의 · 자기 철회도 새 키로)
  if p_action <> 'list' then perform public.growth_connect_write_guard(p_key); end if;
  if p_action = 'consent' then
    if p_consent_version is distinct from public.growth_consent_version() then raise exception 'consent_version' using errcode = '22023'; end if;
    if p_scopes is null or cardinality(p_scopes) = 0 or not (p_scopes <@ (x.inst).consent_scopes) then
      raise exception '동의 범위는 연결 범위 안이어야 합니다.' using errcode = '22023';
    end if;
    update public.growth_install_users set status = 'active', consent_version = p_consent_version, consent_scopes = p_scopes, consented_at = now(), updated_at = now()
     where id = (x.usr).id and status <> 'revoked' returning * into t;
    if not found then raise exception 'user_not_allowed' using errcode = '42501'; end if;
    insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
    values ('installation', 'user_consent', 'installation', (x.inst).id::text, (x.inst).workspace_id, jsonb_build_object('role', t.role, 'version', p_consent_version, 'scopes', p_scopes));
    return jsonb_build_object('role', t.role, 'status', t.status, 'scopes', t.consent_scopes);
  end if;
  if p_action = 'revoke' and (p_target_ref is null or p_target_ref = (x.usr).user_ref) then
    update public.growth_install_users set status = 'revoked', revoked_at = now(), revoked_by = 'self', updated_at = now() where id = (x.usr).id;
    insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
    values ('installation', 'user_revoke', 'installation', (x.inst).id::text, (x.inst).workspace_id, jsonb_build_object('by', 'self', 'role', (x.usr).role));
    return jsonb_build_object('revoked', true);
  end if;
  if (x.usr).role <> 'representative' then raise exception 'user_not_allowed' using errcode = '42501'; end if;
  if p_action = 'list' then
    return jsonb_build_object('users', coalesce((select jsonb_agg(jsonb_build_object('user_ref', u.user_ref, 'role', u.role, 'status', u.status,
               'consent_current', u.consent_version = public.growth_consent_version(), 'scopes', u.consent_scopes, 'consented_at', u.consented_at) order by u.created_at)
             from public.growth_install_users u where u.installation_id = (x.inst).id and u.status <> 'revoked'), '[]'::jsonb));
  end if;
  if p_target_ref is null or p_target_ref !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$' then raise exception '사용자 표시가 틀렸습니다.' using errcode = '22023'; end if;
  if p_action = 'invite' then
    select count(*) into v_n from public.growth_install_users where installation_id = (x.inst).id and status <> 'revoked';
    if v_n >= 20 then raise exception 'limit' using errcode = '53400'; end if;
    if exists (select 1 from public.growth_install_users where installation_id = (x.inst).id and user_ref = p_target_ref and revoked_by = 'staff') then
      raise exception '미래AI랩 담당자가 거둔 사람은 다시 초대할 수 없어요 — 담당자에게 문의해 주세요.' using errcode = '22023';
    end if;
    insert into public.growth_install_users (installation_id, user_ref, role, status, invited_by)
    values ((x.inst).id, p_target_ref, 'growth_manager', 'pending', (x.usr).id)
    on conflict (installation_id, user_ref) do update
      set status = case when growth_install_users.status = 'revoked' then 'pending' else growth_install_users.status end,
          revoked_at = case when growth_install_users.status = 'revoked' then null else growth_install_users.revoked_at end,
          revoked_by = case when growth_install_users.status = 'revoked' then '' else growth_install_users.revoked_by end,
          invited_by = excluded.invited_by, updated_at = now()
      where growth_install_users.role = 'growth_manager'
    returning * into t;
    if t.id is null then raise exception '대표 표시는 담당자로 초대할 수 없습니다.' using errcode = '22023'; end if;
    insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
    values ('installation', 'user_invite', 'installation', (x.inst).id::text, (x.inst).workspace_id, '{}'::jsonb);
    return jsonb_build_object('user_ref', t.user_ref, 'role', t.role, 'status', t.status);
  end if;
  -- revoke(다른 사람) — 대표가 담당자를
  update public.growth_install_users set status = 'revoked', revoked_at = now(), revoked_by = 'representative', updated_at = now()
   where installation_id = (x.inst).id and user_ref = p_target_ref and role = 'growth_manager' and status <> 'revoked' returning * into t;
  insert into public.growth_audit (actor_kind, action, target_kind, target_id, workspace_id, detail)
  values ('installation', 'user_revoke', 'installation', (x.inst).id::text, (x.inst).workspace_id, jsonb_build_object('by', 'representative', 'found', t.id is not null));
  return jsonb_build_object('revoked', t.id is not null);
end;
$$;
revoke all on function public.growth_connect_users(text, text, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.growth_connect_users(text, text, text, text, text, text[]) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. 공고 변경 종류 · 금액 검증 판
-- ---------------------------------------------------------------------
alter table public.grant_notices add column if not exists last_change_kind text
  check (last_change_kind is null or last_change_kind in ('content', 'eligibility', 'period', 'minor', 'corrected', 'cancelled'));
alter table public.grant_notices add column if not exists last_change_fields text[] not null default '{}';
alter table public.grant_notices add column if not exists amount_verified_version int check (amount_verified_version is null or amount_verified_version >= 1);
alter table public.grant_notices add column if not exists amount_verified_hash text check (amount_verified_hash is null or char_length(amount_verified_hash) <= 64);
alter table public.grant_notices add column if not exists amount_source_url text
  check (amount_source_url is null or (char_length(amount_source_url) <= 500 and amount_source_url ~* '^https?://[^[:space:]<>"]+$'));
-- 첨부 지문(첨부파일명 · 경로 · 본문출력파일명 · 경로 — 기업마당 공고 API 의 첨부 칸) — 파일은 받지 않는다. 공고문 · 첨부가 바뀌면 판이 오른다
alter table public.grant_notices add column if not exists attachments text check (attachments is null or char_length(attachments) <= 600);

-- 0038 에서 검증해 둔 금액은 그때의 판으로(그 뒤 판이 바뀌었는지는 알 수 없으므로 지금 판 = 검증한 판으로 시작)
update public.grant_notices set amount_verified_version = version, amount_verified_hash = content_hash
 where amount_verified and amount_verified_version is null;

-- (검증 판이 비어 있는 줄은 공개 함수가 '검증 아님' 으로 본다 — 제약을 두지 않아 0038 판으로 되돌려도 금액 적기가 막히지 않는다)

-- 판이 오를 때 무엇이 바뀌었는지 남기고 · 기간 · 게시일만 바뀐 판이면 금액 검증을 이어 간다(원문 주소 · 첨부가 바뀌면 다시 확인)
-- (이름이 zz_growth_notice_title_status 다음이라 제목으로 고른 정정 · 취소 상태를 본 뒤에 돈다)
create or replace function public.growth_notice_change_track()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare f text[] := '{}'; k text;
begin
  if new.version is not distinct from old.version or new.version < old.version then return new; end if;
  if new.title is distinct from old.title then f := array_append(f, 'title'); end if;
  if new.agency is distinct from old.agency then f := array_append(f, 'agency'); end if;
  if new.executor is distinct from old.executor then f := array_append(f, 'executor'); end if;
  if new.summary is distinct from old.summary then f := array_append(f, 'summary'); end if;
  if new.target is distinct from old.target then f := array_append(f, 'target'); end if;
  if new.category is distinct from old.category then f := array_append(f, 'category'); end if;
  if new.hashtags is distinct from old.hashtags then f := array_append(f, 'hashtags'); end if;
  if new.period_text is distinct from old.period_text then f := array_append(f, 'period_text'); end if;
  if new.apply_start is distinct from old.apply_start then f := array_append(f, 'apply_start'); end if;
  if new.apply_end is distinct from old.apply_end then f := array_append(f, 'apply_end'); end if;
  if new.url is distinct from old.url then f := array_append(f, 'url'); end if;
  if new.posted_at is distinct from old.posted_at then f := array_append(f, 'posted_at'); end if;
  if new.attachments is distinct from old.attachments then f := array_append(f, 'attachments'); end if;
  -- 원문 주소 · 첨부(공고문 · 첨부 파일)가 바뀌면 '내용 바뀜' — 금액은 원문 · 첨부에서 확인하므로 다시 확인한다(2026-12-01 운영 준비)
  k := case
    when new.notice_status = 'cancelled' and old.notice_status is distinct from 'cancelled' then 'cancelled'
    when new.notice_status = 'corrected' and old.notice_status is distinct from 'corrected' then 'corrected'
    when f && array['target', 'category', 'hashtags'] then 'eligibility'
    when f && array['title', 'agency', 'executor', 'summary', 'url', 'attachments'] then 'content'
    when f && array['period_text', 'apply_start', 'apply_end'] then 'period'
    else 'minor' end;
  new.last_change_kind := k;
  new.last_change_fields := f;
  -- 금액 검증은 그 판에 묶인다 — 기간 · 게시일만 바뀐 판(금액 · 자격 · 본문 · 원문 주소 · 첨부는 그대로)은 이어 간다. 정정 · 내용 · 원문 주소 · 첨부 · 자격 조건 · 취소는 다시 확인.
  if old.amount_verified and old.amount_verified_version = old.version and k in ('period', 'minor') then
    new.amount_verified_version := new.version;
    new.amount_verified_hash := new.content_hash;
  end if;
  return new;
end;
$$;
revoke all on function public.growth_notice_change_track() from public, anon, authenticated;
drop trigger if exists zzz_growth_notice_change on public.grant_notices;
create trigger zzz_growth_notice_change before update on public.grant_notices
  for each row execute function public.growth_notice_change_track();

-- 공고 넣기(0037 인자 그대로) — 첨부 지문을 함께 저장 · 내용 지문에 더한다.
--   첨부가 비어 있는 공고는 예전(0037)과 같은 지문이다(빈 첨부는 지문에 넣지 않음 — 이미 받은 공고가 판만 오르지 않게).
create or replace function public.growth_collect_ingest(p_secret text, p_run_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  it        jsonb;
  v_sid     text;
  v_title   text;
  v_att     text;
  v_hash    text;
  v_snap    jsonb;
  v_old     public.grant_notices;
  v_new_id  uuid;
  v_ins int := 0; v_chg int := 0; v_same int := 0; v_skip int := 0;
  v_start date; v_end date;
begin
  perform public.growth_collect_check(p_secret);
  if not exists (select 1 from public.grant_collect_runs where id = p_run_id and status = 'running') then
    raise exception '도는 중인 수집이 아닙니다.' using errcode = '40001';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then
    raise exception '한 번에 500건까지 넣습니다.' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v_sid := left(btrim(coalesce(it ->> 'pblancId', '')), 40);
    v_title := left(btrim(coalesce(it ->> 'pblancNm', '')), 200);
    if v_sid = '' or v_title = '' then v_skip := v_skip + 1; continue; end if;
    v_start := null; v_end := null;
    begin
      v_start := nullif(it ->> 'applyStart', '')::date;
      v_end := nullif(it ->> 'applyEnd', '')::date;
    exception when others then v_start := null; v_end := null;
    end;
    v_att := left(btrim(coalesce(it ->> 'attachments', '')), 600);
    v_snap := jsonb_build_object(
      'title', v_title,
      'agency', left(coalesce(it ->> 'jrsdInsttNm', ''), 80),
      'executor', left(coalesce(it ->> 'excInsttNm', ''), 80),
      'period_text', left(coalesce(it ->> 'reqstBeginEndDe', ''), 80),
      'apply_start', v_start, 'apply_end', v_end,
      'category', left(coalesce(it ->> 'pldirSportRealmLclasCodeNm', ''), 30),
      'target', left(coalesce(it ->> 'trgetNm', ''), 300),
      'summary', left(coalesce(it ->> 'bsnsSumryCn', ''), 400),
      'url', case when coalesce(it ->> 'pblancUrl', '') ~* '^https?://[^[:space:]<>"]+$' then left(it ->> 'pblancUrl', 300) end,
      'hashtags', left(coalesce(it ->> 'hashtags', ''), 300),
      'posted_at', left(coalesce(it ->> 'creatPnttm', ''), 30))
      || case when v_att <> '' then jsonb_build_object('attachments', v_att) else '{}'::jsonb end;
    v_hash := md5(v_snap::text);
    select * into v_old from public.grant_notices where source = 'bizinfo' and source_id = v_sid for update;
    if not found then
      insert into public.grant_notices (source, source_id, title, agency, executor, period_text, apply_start, apply_end, category, target, summary, url, hashtags, posted_at,
                                        attachments, content_hash, last_run_id)
      values ('bizinfo', v_sid, v_title, v_snap ->> 'agency', v_snap ->> 'executor', v_snap ->> 'period_text', v_start, v_end, v_snap ->> 'category', v_snap ->> 'target',
              v_snap ->> 'summary', v_snap ->> 'url', v_snap ->> 'hashtags', v_snap ->> 'posted_at', nullif(v_att, ''), v_hash, p_run_id)
      returning id into v_new_id;
      insert into public.grant_notice_versions (notice_id, version, content_hash, snapshot, run_id) values (v_new_id, 1, v_hash, v_snap, p_run_id);
      v_ins := v_ins + 1;
    elsif v_old.content_hash <> v_hash then
      update public.grant_notices set title = v_title, agency = v_snap ->> 'agency', executor = v_snap ->> 'executor', period_text = v_snap ->> 'period_text',
             apply_start = v_start, apply_end = v_end, category = v_snap ->> 'category', target = v_snap ->> 'target', summary = v_snap ->> 'summary',
             url = v_snap ->> 'url', hashtags = v_snap ->> 'hashtags', posted_at = v_snap ->> 'posted_at', attachments = nullif(v_att, ''), content_hash = v_hash,
             version = v_old.version + 1, last_seen_at = now(), last_changed_at = now(), missing_since = null, last_run_id = p_run_id
       where id = v_old.id;
      insert into public.grant_notice_versions (notice_id, version, content_hash, snapshot, run_id) values (v_old.id, v_old.version + 1, v_hash, v_snap, p_run_id)
      on conflict (notice_id, version) do nothing;
      v_chg := v_chg + 1;
    else
      update public.grant_notices set last_seen_at = now(), missing_since = null, last_run_id = p_run_id where id = v_old.id;
      v_same := v_same + 1;
    end if;
  end loop;
  update public.grant_collect_runs
     set fetched = fetched + jsonb_array_length(p_items), inserted = inserted + v_ins, changed = changed + v_chg, unchanged = unchanged + v_same, skipped = skipped + v_skip
   where id = p_run_id;
  return jsonb_build_object('inserted', v_ins, 'changed', v_chg, 'unchanged', v_same, 'skipped', v_skip);
end;
$$;
revoke all on function public.growth_collect_ingest(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.growth_collect_ingest(text, uuid, jsonb) to anon, authenticated;

-- 금액 검증이 지금 판에도 맞는가(한 곳)
create or replace function public.growth_notice_amount_valid(n public.grant_notices)
returns boolean
language sql
stable
set search_path = public
as $$ select n.amount_verified and n.amount_verified_version = n.version and not n.withdrawn and n.notice_status <> 'cancelled' $$;
revoke all on function public.growth_notice_amount_valid(public.grant_notices) from public, anon, authenticated;

-- 담당자: 금액 구조 적기 — 'verified' 는 공식 원문 주소(공고 원문 · 첨부 · 기관 페이지)가 있어야만 · 그때의 공고 판 · 내용 지문에 묶는다
create or replace function public.growth_notice_set_amount(p_notice_id uuid, p_amount jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n public.grant_notices;
  v_max bigint; v_min bigint; v_rmax bigint; v_total bigint; v_self numeric; v_sup numeric; v_method text; v_src text; v_url text; v_ok boolean;
begin
  if not public.growth_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_amount is null or jsonb_typeof(p_amount) <> 'object' then raise exception '금액 모양이 틀렸습니다.' using errcode = '22023'; end if;
  select * into n from public.grant_notices where id = p_notice_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  begin
    v_max := nullif(p_amount ->> 'per_company_max', '')::bigint;
    v_min := nullif(p_amount ->> 'range_min', '')::bigint;
    v_rmax := nullif(p_amount ->> 'range_max', '')::bigint;
    v_total := nullif(p_amount ->> 'program_budget_total', '')::bigint;
    v_self := nullif(p_amount ->> 'self_pay_ratio', '')::numeric;
    v_sup := nullif(p_amount ->> 'support_ratio', '')::numeric;
  exception when others then raise exception '금액은 숫자(원)로 적어 주세요.' using errcode = '22023';
  end;
  v_method := coalesce(nullif(p_amount ->> 'support_method', ''), 'unknown');
  v_src := public.portal_growth_text(coalesce(p_amount ->> 'source', ''), 300, true);
  v_ok := coalesce((p_amount ->> 'verified')::boolean, false);
  -- 공식 원문 주소: source_url 칸 · 없으면 출처 글 안의 첫 http(s) 주소
  v_url := public.growth_url(coalesce(nullif(btrim(coalesce(p_amount ->> 'source_url', '')), ''), substring(v_src from 'https?://[^[:space:]<>"]+')));
  if v_ok and v_src = '' and v_url is not null then v_src := left(v_url, 300); end if;
  if v_ok and (v_src = '' or v_url is null) then
    raise exception '검증하려면 공식 출처(공고 원문 · 첨부 · 기관 페이지)와 그 주소(http)를 적어 주세요.' using errcode = '22023';
  end if;
  if v_ok and (n.withdrawn or n.notice_status = 'cancelled') then
    raise exception '취소 · 철회된 공고의 금액은 검증하지 않습니다.' using errcode = '22023';
  end if;
  update public.grant_notices
     set amount_per_company_max = v_max, amount_range_min = v_min, amount_range_max = v_rmax, program_budget_total = v_total,
         self_pay_ratio = v_self, support_ratio = v_sup, support_method = v_method, amount_source = v_src, amount_source_url = v_url,
         amount_note = public.portal_growth_text(coalesce(p_amount ->> 'note', ''), 200, true),
         amount_verified = v_ok, amount_verified_by = case when v_ok then auth.uid() end, amount_verified_at = case when v_ok then now() end,
         amount_verified_version = case when v_ok then n.version end, amount_verified_hash = case when v_ok then n.content_hash end
   where id = n.id returning * into n;
  perform public.growth_log('staff', 'notice_amount', 'notice', n.id::text, null, jsonb_build_object('verified', v_ok, 'method', v_method, 'version', n.version));
  return jsonb_build_object('id', n.id, 'verified', n.amount_verified, 'version', n.version);
end;
$$;
revoke all on function public.growth_notice_set_amount(uuid, jsonb) from public, anon;
grant execute on function public.growth_notice_set_amount(uuid, jsonb) to authenticated;

-- 고객에게 보일 금액 — 지금 판에서 검증된 것만. 검증한 뒤 공고가 바뀌었으면(상담 중인 고객에게도) '다시 확인 중' — 예전 금액을 보이지 않는다.
create or replace function public.growth_notice_amount_public(p_notice_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_notice_id is null then null
    when public.growth_notice_amount_valid(n) then jsonb_build_object(
      'verified', true, 'per_company_max', n.amount_per_company_max, 'range_min', n.amount_range_min, 'range_max', n.amount_range_max,
      'support_ratio', n.support_ratio, 'self_pay_ratio', n.self_pay_ratio, 'method', n.support_method,
      'label', case when n.amount_per_company_max is not null then '회사당 최대' when n.amount_range_max is not null then '지원 금액 범위' else '지원 비율' end)
    when n.amount_verified then jsonb_build_object('verified', false, 'label', '공고가 바뀌어 다시 확인 중')
    else jsonb_build_object('verified', false, 'label', '확인 필요') end
    from public.grant_notices n where n.id = p_notice_id
$$;
revoke all on function public.growth_notice_amount_public(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. 자격 판정 판 · 자동 공개 전체 스위치
-- ---------------------------------------------------------------------
alter table public.growth_items add column if not exists eligibility_rule_version text check (eligibility_rule_version is null or char_length(eligibility_rule_version) <= 20);
alter table public.growth_items add column if not exists eligibility_notice_version int check (eligibility_notice_version is null or eligibility_notice_version >= 1);
alter table public.growth_items add column if not exists eligibility_basis_date date;
alter table public.growth_items add column if not exists eligibility_valid_until date;
alter table public.growth_items add column if not exists eligibility_evidence jsonb not null default '{}'::jsonb
  check (jsonb_typeof(eligibility_evidence) = 'object' and octet_length(eligibility_evidence::text) <= 2000);
alter table public.growth_items add column if not exists eligibility_profile_hash text check (eligibility_profile_hash is null or char_length(eligibility_profile_hash) <= 64);
alter table public.growth_items add column if not exists eligibility_stale text check (eligibility_stale is null or eligibility_stale in ('client_info_changed', 'not_produced'));
alter table public.growth_items add column if not exists eligibility_stale_at timestamptz;
alter table public.growth_items add column if not exists engine_run_id uuid;

-- 0039 전에 만든 항목: 판정 판은 그때 적힌 규칙 판 · 공고 판 · 만든 날로. 유효기간은 비워 둔다(자동 공개 관문은 지나지 못함 — 승인 또는 엔진 다시 실행)
update public.growth_items set eligibility_rule_version = rule_version, eligibility_notice_version = notice_version, eligibility_basis_date = created_at::date
 where eligibility_rule_version is null;

-- 엔진 설정(한 줄) — 비밀값은 해시만 · 기본 모두 꺼짐(예약 실행 · 자동 공개). 멈춤 · 대상 작업공간은 센터에서, 예약 · 자동 공개는 SQL(대표 승인 뒤)로만.
create table if not exists public.growth_engine_config (
  id                int primary key default 1 check (id = 1),
  secret_hash       bytea check (secret_hash is null or octet_length(secret_hash) = 32),
  cron_enabled      boolean not null default false,
  auto_publish      boolean not null default false,
  paused            boolean not null default false,
  target_workspaces uuid[] not null default '{}',
  updated_at        timestamptz not null default now(),
  updated_by        uuid references auth.users (id) on delete set null,
  check (not cron_enabled or secret_hash is not null)
);
comment on table public.growth_engine_config is
  '중앙 엔진 설정(한 줄). auto_publish = 자동 후보를 담당자 승인 없이 고객에게 보일지(기본 꺼짐 = 안전 모드). cron_enabled = 예약 실행(비밀값 해시와 함께 · 기본 꺼짐). 둘 다 대표 승인 뒤 SQL 로만 켠다.';
insert into public.growth_engine_config (id) values (1) on conflict (id) do nothing;

create or replace function public.growth_auto_publish_on()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select coalesce((select c.auto_publish from public.growth_engine_config c where c.id = 1), false) $$;
revoke all on function public.growth_auto_publish_on() from public, anon, authenticated;

-- 자동 판정이 지금도 맞는가 — 규칙 판 · 공고 판 · 유효기간 · 회사 정보 그대로(지난 판정은 자동 공개 관문을 지나지 못한다)
create or replace function public.growth_item_verdict_current(i public.growth_items)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select i.eligibility_stale is null
     and i.eligibility_rule_version is not null
     and i.eligibility_rule_version = (select s.rule_version from public.growth_rule_status s where s.service_id = i.service_id)
     and i.eligibility_valid_until is not null and i.eligibility_valid_until >= public.growth_today()
     and (i.notice_id is null or i.eligibility_notice_version = (select n.version from public.grant_notices n where n.id = i.notice_id))
$$;
revoke all on function public.growth_item_verdict_current(public.growth_items) from public, anon, authenticated;

-- 고객에게 보여도 되는가(한 곳) — 0038 조건 + 자동 길에는 전체 스위치 · 지금 판정
create or replace function public.growth_item_visible(i public.growth_items)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select not g.retired and not g.expert_only and not g.insurance
       and not public.growth_expert_only(i.service_id)
       and i.review_status <> 'rejected'
       and i.eligibility <> 'not_eligible'
       and not public.growth_rule_stopped(i.service_id)
       and public.growth_item_notice_ok(i)
       and (i.review_status = 'approved'
            or (i.origin = 'auto' and g.publication = 'PUBLIC_AUTO' and public.growth_rule_live(i.service_id)
                and public.growth_auto_publish_on()
                and public.growth_item_verdict_current(i)
                and (i.eligibility = 'confirmed'
                     or not coalesce((select s.eligibility_required from public.growth_rule_status s where s.service_id = i.service_id), true))))
      from public.growth_service_registry g where g.service_id = i.service_id), false)
$$;
revoke all on function public.growth_item_visible(public.growth_items) from public, anon, authenticated;

-- 다시 볼 까닭(한 곳) — p_all = false 면 센터 '다시 볼 항목' 범위(자격 판정 까닭은 승인됐거나 고객이 손댄 항목만)
create or replace function public.growth_item_rereview_reasons(i public.growth_items, p_all boolean default false)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select case when i.state = 'expired' then
      array_remove(array[case when n.id is not null and not n.withdrawn and n.notice_status <> 'cancelled' and (n.apply_end is null or n.apply_end >= public.growth_today()) then 'notice_reopened' end], null)
    else array_remove(array[
      case when n.id is not null and n.version <> coalesce(i.notice_version, n.version) then 'notice_changed' end,
      case when n.id is not null and n.version <> coalesce(i.notice_version, n.version) and n.last_change_kind = 'eligibility' then 'notice_eligibility_changed' end,
      case when n.id is not null and n.version <> coalesce(i.notice_version, n.version) and n.last_change_kind = 'period' then 'notice_period_changed' end,
      case when n.id is not null and (n.withdrawn or n.notice_status = 'cancelled') then 'notice_cancelled' end,
      case when n.id is not null and n.apply_end < public.growth_today() then 'notice_closed' end,
      case when n.id is not null and n.amount_verified and not public.growth_notice_amount_valid(n) and not n.withdrawn and n.notice_status <> 'cancelled' then 'amount_stale' end,
      case when s.status = 'SUSPENDED' then 'rule_suspended' end,
      case when s.legal_to is not null and s.legal_to < public.growth_today() then 'rule_legal_ended' end,
      case when s.review_due is not null and s.review_due < public.growth_today() then 'rule_review_overdue' end,
      case when i.review_status = 'approved' and i.approved_rule_version is not null and s.rule_version is not null and s.rule_version <> i.approved_rule_version then 'rule_version_changed' end,
      case when (p_all or i.review_status = 'approved' or i.state <> 'new') and i.origin = 'auto' and i.eligibility_rule_version is not null and s.rule_version is not null
                and s.rule_version <> i.eligibility_rule_version then 'eligibility_rule_changed' end,
      case when (p_all or i.review_status = 'approved' or i.state <> 'new') and i.origin = 'auto' and i.eligibility_valid_until is not null
                and i.eligibility_valid_until < public.growth_today() then 'eligibility_expired' end,
      case when (p_all or i.review_status = 'approved' or i.state <> 'new') and i.eligibility_stale = 'client_info_changed' then 'client_info_changed' end,
      case when (p_all or i.review_status = 'approved' or i.state <> 'new') and i.eligibility_stale = 'not_produced' then 'engine_dropped' end
    ], null) end
    from (select 1) one
    left join public.grant_notices n on n.id = i.notice_id
    left join public.growth_rule_status s on s.service_id = i.service_id
$$;
revoke all on function public.growth_item_rereview_reasons(public.growth_items, boolean) from public, anon, authenticated;

create or replace function public.growth_items_rereview(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'client_id', t.operations_client_id, 'service_id', t.service_id, 'title', t.title,
                                        'review_status', t.review_status, 'state', t.state, 'reasons', t.reasons,
                                        'eligibility_basis_date', t.eligibility_basis_date, 'eligibility_valid_until', t.eligibility_valid_until) order by t.updated_at desc)
      from (select * from (
        select i.*, public.growth_item_rereview_reasons(i, false) as reasons
          from public.growth_items i
         where i.workspace_id = p_workspace_id and i.scope_key <> '*' and i.review_status <> 'rejected' and i.state not in ('hidden', 'done')
      ) r where cardinality(r.reasons) > 0
      order by r.updated_at desc limit 200) t), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_items_rereview(uuid) from public, anon;
grant execute on function public.growth_items_rereview(uuid) to authenticated;

-- 회사마다 나누는 종류(한 곳) — 숨김 · 제외 · 고객에게 보임 · 검토 중 · 자료 부족 · 자동 공개 가능(스위치 꺼짐이면 대기) · 승인 필요
create or replace function public.growth_item_category(i public.growth_items)
returns text
language sql
stable
security definer
set search_path = public
as $$
  -- 고객에게 보이는 것은 '보임' 이 먼저(보이는 항목을 '제외' 로 세지 않는다 — 종류별 수 = 고객 화면)
  select case
    when i.state = 'hidden' or public.growth_service_muted(i.workspace_id, i.operations_client_id, i.service_id) then 'hidden'
    when public.growth_item_visible(i) then 'visible'
    when i.review_status = 'rejected' or i.eligibility in ('not_eligible', 'not_yet') or i.state in ('expired', 'not_applicable', 'done')
         or public.growth_rule_stopped(i.service_id) or public.growth_expert_only(i.service_id)
         or (not public.growth_engaged(i.state) and exists (select 1 from public.grant_notices n where n.id = i.notice_id
               and (n.withdrawn or n.notice_status = 'cancelled' or (n.apply_end is not null and n.apply_end < public.growth_today())))) then 'excluded'
    when cardinality(public.growth_item_rereview_reasons(i, true)) > 0 then 'under_review'
    when i.eligibility = 'unknown' then 'data_short'
    when i.origin = 'auto' and i.publication = 'PUBLIC_AUTO' and public.growth_rule_live(i.service_id) and public.growth_item_verdict_current(i)
         and (i.eligibility = 'confirmed' or not coalesce((select s.eligibility_required from public.growth_rule_status s where s.service_id = i.service_id), true)) then 'auto_ready'
    else 'needs_approval' end
$$;
revoke all on function public.growth_item_category(public.growth_items) from public, anon, authenticated;

-- 항목 넣기(한 곳 · 권한 확인 없음 — 부르는 쪽이 확인) — 0038 growth_item_put 규칙 + 자격 판정 판
--   같은 열쇠: 승인 전 자동 항목은 새 평가로 고쳐 쓴다(상태 · 숨김 · 승인은 그대로 · 새 항목 · 새 알림 0).
--             그 밖의 항목은 그대로 두되, 회사 정보 지문이 바뀌었으면 '회사 정보가 바뀜' 으로 다시 볼 항목 표시만.
create or replace function public.growth_item_put_core(p jsonb, p_actor_kind text default 'staff')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws     uuid;
  v_client text := p ->> 'client_id';
  v_sid    text := p ->> 'service_id';
  v_scope  text := btrim(coalesce(p ->> 'scope_key', ''));
  v_origin text := coalesce(p ->> 'origin', 'auto');
  v_elig   text := coalesce(p ->> 'eligibility', 'unknown');
  v_fit    text := coalesce(p ->> 'fit', 'UNKNOWN');
  v_cfit   text := nullif(p ->> 'customer_fit', '');
  v_ckey   text := nullif(p ->> 'client_key', '');
  v_rver   text := left(coalesce(nullif(p ->> 'eligibility_rule_version', ''), nullif(p ->> 'rule_version', ''), '0.1.0'), 20);
  v_hash   text := nullif(left(coalesce(p ->> 'profile_hash', ''), 64), '');
  v_ev     jsonb := case when jsonb_typeof(p -> 'eligibility_evidence') = 'object' and octet_length((p -> 'eligibility_evidence')::text) <= 2000 then p -> 'eligibility_evidence' else '{}'::jsonb end;
  v_run    uuid;
  v_basis  date;
  v_valid  date;
  v_notice uuid;
  v_parent uuid;
  g        public.growth_service_registry;
  n        public.grant_notices;
  v_old    public.growth_items;
  v_id     uuid;
  v_title  text;
  v_dead   date;
  v_kind   text;
  v_changed boolean;
  v_staff  boolean := false;
begin
  begin
    v_ws := (p ->> 'workspace_id')::uuid;
    v_notice := nullif(p ->> 'notice_id', '')::uuid;
    v_parent := nullif(p ->> 'parent_item_id', '')::uuid;
    v_dead := nullif(p ->> 'deadline', '')::date;
    v_basis := least(coalesce(nullif(p ->> 'eligibility_basis_date', '')::date, public.growth_today()), public.growth_today());
    v_valid := nullif(p ->> 'eligibility_valid_until', '')::date;
    v_run := nullif(p ->> 'engine_run_id', '')::uuid;
  exception when others then raise exception '항목 모양이 틀렸습니다.' using errcode = '22023';
  end;
  if p_actor_kind not in ('staff', 'system') then raise exception '항목 모양이 틀렸습니다.' using errcode = '22023'; end if;
  if not exists (select 1 from public.operations_clients c where c.id = v_client and c.workspace_id = v_ws) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  select * into g from public.growth_service_registry where service_id = v_sid;
  if not found or g.retired then raise exception '등록되지 않은 서비스입니다.' using errcode = '22023'; end if;
  if v_scope = '' or char_length(v_scope) > 120 or v_scope = '*'
     or v_origin not in ('auto', 'manual') or v_fit not in ('HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')
     or (v_cfit is not null and v_cfit not in ('HIGH', 'MEDIUM', 'LOW'))
     or v_elig not in ('confirmed', 'precheck', 'unknown', 'not_yet', 'not_eligible') then
    raise exception '항목 모양이 틀렸습니다.' using errcode = '22023';
  end if;
  v_kind := case when v_parent is not null then 'remedy' when g.obligation then 'obligation' else 'recommendation' end;
  if v_parent is not null and not exists (select 1 from public.growth_items x where x.id = v_parent and x.workspace_id = v_ws and x.operations_client_id = v_client) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if v_notice is not null then
    select * into n from public.grant_notices where id = v_notice;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  -- 판정 유효기간: 준 값(오늘 ~ 1년 안) · 없으면 60일(공고 마감이 먼저면 마감까지)
  v_valid := case when v_valid is not null and v_valid >= public.growth_today() and v_valid <= public.growth_today() + 366 then v_valid
                  else least(public.growth_today() + 60, coalesce(case when v_notice is not null then n.apply_end end, public.growth_today() + 60)) end;
  perform pg_advisory_xact_lock(hashtextextended('growth_item:' || v_ws::text || ':' || v_client, 0));
  if v_ckey is not null then
    select * into v_old from public.growth_items where workspace_id = v_ws and client_key = v_ckey;
    if found then return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state); end if;
  end if;
  select * into v_old from public.growth_items
   where workspace_id = v_ws and operations_client_id = v_client and service_id = v_sid and scope_key = v_scope for update;
  if found then
    if v_old.origin = 'auto' and v_old.review_status = 'candidate' and v_origin = 'auto' then
      -- 승인 전 자동 항목 — 새 평가로 고쳐 쓴다(바뀐 것이 있을 때만 · 상태 · 숨김 그대로).
      -- 담당자가 확인한 자격(eligibility_by 있음)은 엔진이 덮지 않는다 — 판정 판(규칙 · 공고 · 기준일 · 유효기간)도 담당자 것 그대로(바뀌면 다시 볼 항목으로)
      --   담당자 판정의 회사 정보 지문은 확인한 때의 것을 그대로 둔다 — 회사 정보가 바뀌면 '회사 정보가 바뀜'(자동 공개 관문에서 빠지고 다시 볼 항목)
      v_staff := v_old.eligibility_by is not null;
      v_changed := (v_old.notice_version is distinct from case when v_notice is not null then n.version end)
                or (not v_staff and (v_old.eligibility is distinct from v_elig or v_old.eligibility_rule_version is distinct from v_rver))
                or v_old.customer_fit is distinct from v_cfit
                or (not v_staff and v_old.eligibility_profile_hash is distinct from coalesce(v_hash, v_old.eligibility_profile_hash))
                or (v_staff and v_hash is not null and (v_old.eligibility_profile_hash is null
                     or (v_old.eligibility_profile_hash <> v_hash and v_old.eligibility_stale is distinct from 'client_info_changed')))
                or (not v_staff and v_old.eligibility_stale is not null)
                -- 유효기간은 30일 안으로 다가왔을 때만 늘린다(매일 실행이 모든 후보를 고쳐 쓰지 않게)
                or (not v_staff and (v_old.eligibility_valid_until is null or v_old.eligibility_valid_until < public.growth_today() + 30) and v_old.eligibility_valid_until is distinct from v_valid)
                or v_old.title is distinct from coalesce(nullif(public.portal_growth_text(p ->> 'title', 80, false), ''), v_old.title)
                or v_old.public_reason is distinct from public.portal_growth_text(coalesce(p ->> 'reason', v_old.public_reason), 200, true)
                or v_old.internal_note is distinct from public.portal_growth_text(coalesce(p ->> 'internal_note', v_old.internal_note), 1000, true);
      if v_changed then
        update public.growth_items
           set notice_version = case when v_notice is not null then n.version else notice_version end,
               deadline = coalesce(v_dead, case when v_notice is not null then n.apply_end end, deadline),
               title = coalesce(nullif(public.portal_growth_text(p ->> 'title', 80, false), ''), title),
               public_reason = public.portal_growth_text(coalesce(p ->> 'reason', public_reason), 200, true),
               internal_note = public.portal_growth_text(coalesce(p ->> 'internal_note', internal_note), 1000, true),
               fit = v_fit, customer_fit = v_cfit, rule_version = v_rver,
               eligibility = case when v_staff then eligibility else v_elig end,
               eligibility_at = case when v_staff then eligibility_at when v_elig <> 'unknown' then now() else eligibility_at end,
               eligibility_rule_version = case when v_staff then eligibility_rule_version else v_rver end,
               eligibility_notice_version = case when v_staff then eligibility_notice_version when v_notice is not null then n.version end,
               eligibility_basis_date = case when v_staff then eligibility_basis_date else v_basis end,
               eligibility_valid_until = case when v_staff then eligibility_valid_until else v_valid end,
               eligibility_evidence = case when v_staff then eligibility_evidence else v_ev end,
               eligibility_profile_hash = case when v_staff then coalesce(eligibility_profile_hash, v_hash) else coalesce(v_hash, eligibility_profile_hash) end,
               eligibility_stale = case when not v_staff then null
                                        when v_hash is not null and eligibility_profile_hash is not null and eligibility_profile_hash <> v_hash then 'client_info_changed'
                                        else eligibility_stale end,
               eligibility_stale_at = case when not v_staff then null
                                           when v_hash is not null and eligibility_profile_hash is not null and eligibility_profile_hash <> v_hash
                                                and eligibility_stale is distinct from 'client_info_changed' then now()
                                           else eligibility_stale_at end,
               engine_run_id = coalesce(v_run, engine_run_id), updated_at = now()
         where id = v_old.id;
      elsif v_run is not null then
        update public.growth_items set engine_run_id = v_run where id = v_old.id;
      end if;
      return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state, 'refreshed', v_changed);
    end if;
    -- 그 밖의 항목(승인 · 반려 · 손으로 만든 것) — 내용은 그대로. 회사 정보 지문만 본다.
    --   엔진이 다시 내놓았고 회사 정보도 그대로면 '이번에 안 나옴' 표시는 걷는다(공고 창이 잠깐 밀렸던 때 등)
    if v_hash is not null and v_old.review_status <> 'rejected' then
      if v_old.eligibility_stale = 'not_produced' and (v_old.eligibility_profile_hash is null or v_old.eligibility_profile_hash = v_hash) then
        update public.growth_items set eligibility_stale = null, eligibility_stale_at = null, eligibility_profile_hash = v_hash,
                                       engine_run_id = coalesce(v_run, engine_run_id), updated_at = now()
         where id = v_old.id;
        return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state, 'refreshed', true);
      elsif v_old.eligibility_profile_hash is null then
        update public.growth_items set eligibility_profile_hash = v_hash, engine_run_id = coalesce(v_run, engine_run_id) where id = v_old.id;
      elsif v_old.eligibility_profile_hash <> v_hash and v_old.eligibility_stale is distinct from 'client_info_changed' then
        update public.growth_items set eligibility_stale = 'client_info_changed', eligibility_stale_at = now(), engine_run_id = coalesce(v_run, engine_run_id), updated_at = now()
         where id = v_old.id;
        return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state, 'stale', 'client_info_changed');
      elsif v_run is not null then
        update public.growth_items set engine_run_id = v_run where id = v_old.id;
      end if;
    end if;
    return jsonb_build_object('id', v_old.id, 'created', false, 'state', v_old.state);
  end if;
  if public.growth_service_muted(v_ws, v_client, v_sid) then
    return jsonb_build_object('id', null, 'created', false, 'suppressed', 'service_hidden');
  end if;
  if v_notice is not null and (n.withdrawn or n.notice_status = 'cancelled' or (n.apply_end is not null and n.apply_end < public.growth_today())) then
    return jsonb_build_object('id', null, 'created', false, 'suppressed', 'notice_closed');
  end if;
  v_title := public.portal_growth_text(p ->> 'title', 80, false);
  if v_title = '' then raise exception '제목을 적어 주세요.' using errcode = '22023'; end if;
  insert into public.growth_items (workspace_id, operations_client_id, service_id, scope_key, origin, publication, title, public_reason, deadline, link_url,
                                   notice_id, notice_version, internal_note, fit, customer_fit, eligibility, eligibility_at, rule_version, client_key,
                                   item_kind, parent_item_id, created_by,
                                   eligibility_rule_version, eligibility_notice_version, eligibility_basis_date, eligibility_valid_until, eligibility_evidence,
                                   eligibility_profile_hash, engine_run_id)
  values (v_ws, v_client, v_sid, v_scope, v_origin, g.publication, v_title, public.portal_growth_text(p ->> 'reason', 200, true),
          coalesce(v_dead, case when v_notice is not null then n.apply_end end),
          public.growth_url(coalesce(p ->> 'link_url', case when v_notice is not null then n.url end)), v_notice, case when v_notice is not null then n.version end,
          public.portal_growth_text(p ->> 'internal_note', 1000, true), v_fit, v_cfit, v_elig, case when v_elig <> 'unknown' then now() end,
          v_rver, v_ckey, v_kind, v_parent, auth.uid(),
          v_rver, case when v_notice is not null then n.version end, v_basis, v_valid, v_ev, v_hash, v_run)
  returning id into v_id;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, from_state, to_state, note)
  values (v_id, v_ws, p_actor_kind, auth.uid(), null, 'new', v_origin || coalesce(':' || nullif(p ->> 'batch', ''), ''));
  return jsonb_build_object('id', v_id, 'created', true, 'state', 'new');
end;
$$;
revoke all on function public.growth_item_put_core(jsonb, text) from public, anon, authenticated;

-- 0038 인자 그대로 — 권한 확인 뒤 한 곳으로
create or replace function public.growth_item_put(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_ws uuid;
begin
  begin
    v_ws := (p ->> 'workspace_id')::uuid;
  exception when others then raise exception '항목 모양이 틀렸습니다.' using errcode = '22023';
  end;
  if not public.growth_can_manage(v_ws) then raise exception 'not allowed' using errcode = '42501'; end if;
  return public.growth_item_put_core(p, 'staff');
end;
$$;
revoke all on function public.growth_item_put(jsonb) from public, anon;
grant execute on function public.growth_item_put(jsonb) to authenticated;

-- 승인 · 반려(0037 인자 그대로) — 승인하면 사람이 다시 본 것이므로 '회사 정보가 바뀜' 표시를 지운다
create or replace function public.growth_item_review(p_item_id uuid, p_decision text, p_title text default null, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items;
begin
  select * into v from public.growth_items where id = p_item_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_decision not in ('approve', 'reject') then raise exception '결정이 틀렸습니다.' using errcode = '22023'; end if;
  if p_decision = 'approve' then
    if public.growth_expert_only(v.service_id) or not exists (select 1 from public.growth_service_registry g where g.service_id = v.service_id and not g.retired) then
      raise exception '전문가 전용 · 등록되지 않은 서비스는 고객 화면에 올리지 않습니다.' using errcode = '22023';
    end if;
    if v.eligibility = 'not_eligible' then raise exception '필수 자격이 없는 회사에는 올리지 않습니다.' using errcode = '22023'; end if;
    if v.scope_key = '*' then raise exception '서비스 전체 숨김 줄은 올리지 않습니다.' using errcode = '22023'; end if;
  end if;
  update public.growth_items
     set review_status = case when p_decision = 'approve' then 'approved' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now(),
         title = coalesce(nullif(public.portal_growth_text(p_title, 80, false), ''), title),
         public_reason = case when p_reason is null then public_reason else public.portal_growth_text(p_reason, 200, true) end,
         notice_version = case when p_decision = 'approve' and v.notice_id is not null then (select n.version from public.grant_notices n where n.id = v.notice_id) else v.notice_version end,
         approved_rule_version = case when p_decision = 'approve' then coalesce((select s.rule_version from public.growth_rule_status s where s.service_id = v.service_id), v.rule_version) else v.approved_rule_version end,
         eligibility_stale = case when p_decision = 'approve' then null else eligibility_stale end,
         eligibility_stale_at = case when p_decision = 'approve' then null else eligibility_stale_at end,
         -- 승인한 때의 회사 정보(엔진이 마지막으로 본 지문)를 기준으로 — 그 뒤 바뀌면 다시 볼 항목
         eligibility_profile_hash = case when p_decision = 'approve'
                                         then coalesce((select s.profile_hash from public.growth_engine_client_state s
                                                         where s.workspace_id = v.workspace_id and s.operations_client_id = v.operations_client_id), eligibility_profile_hash)
                                         else eligibility_profile_hash end,
         updated_at = now()
   where id = p_item_id returning * into v;
  perform public.growth_log('staff', 'item_' || p_decision, 'item', p_item_id::text, v.workspace_id, jsonb_build_object('service', v.service_id));
  return jsonb_build_object('id', v.id, 'review_status', v.review_status, 'visible', public.growth_item_visible(v));
end;
$$;
revoke all on function public.growth_item_review(uuid, text, text, text) from public, anon;
grant execute on function public.growth_item_review(uuid, text, text, text) to authenticated;

-- 담당자: 공식 자격 확인(0038 인자 그대로) — 그때의 규칙 판 · 공고 판 · 오늘(기준일) · 180일 유효로 묶는다
create or replace function public.growth_item_set_eligibility(p_item_id uuid, p_eligibility text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v public.growth_items;
begin
  select * into v from public.growth_items where id = p_item_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not public.growth_can_manage(v.workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_eligibility is null or p_eligibility not in ('confirmed', 'precheck', 'unknown', 'not_yet', 'not_eligible') then raise exception '자격 상태가 틀렸습니다.' using errcode = '22023'; end if;
  update public.growth_items
     set eligibility = p_eligibility, eligibility_by = auth.uid(), eligibility_at = now(),
         eligibility_rule_version = coalesce((select s.rule_version from public.growth_rule_status s where s.service_id = v.service_id), v.rule_version),
         eligibility_notice_version = case when v.notice_id is not null then (select n.version from public.grant_notices n where n.id = v.notice_id) end,
         eligibility_basis_date = public.growth_today(),
         eligibility_valid_until = least(public.growth_today() + 180, coalesce((select n.apply_end from public.grant_notices n where n.id = v.notice_id), public.growth_today() + 180)),
         eligibility_evidence = jsonb_build_object('by', 'staff', 'note', left(coalesce(btrim(p_note), ''), 200)),
         -- 확인한 때의 회사 정보(엔진이 마지막으로 본 지문)를 판정 기준으로 — 그 뒤 회사 정보가 바뀌면 엔진이 '회사 정보가 바뀜' 으로 표시
         eligibility_profile_hash = coalesce((select s.profile_hash from public.growth_engine_client_state s
                                               where s.workspace_id = v.workspace_id and s.operations_client_id = v.operations_client_id), v.eligibility_profile_hash),
         eligibility_stale = null, eligibility_stale_at = null, updated_at = now()
   where id = v.id returning * into v;
  insert into public.growth_item_events (item_id, workspace_id, actor_kind, actor, from_state, to_state, note)
  values (v.id, v.workspace_id, 'staff', auth.uid(), v.state, v.state, left('자격 ' || p_eligibility || coalesce(' · ' || nullif(btrim(p_note), ''), ''), 300));
  return jsonb_build_object('id', v.id, 'eligibility', v.eligibility, 'visible', public.growth_item_visible(v));
end;
$$;
revoke all on function public.growth_item_set_eligibility(uuid, text, text) from public, anon;
grant execute on function public.growth_item_set_eligibility(uuid, text, text) to authenticated;

-- 승인 대기(0038 인자 그대로) — 칸을 더한다(종류 · 판정 기준일 · 유효기간 · 다시 볼 까닭)
create or replace function public.growth_pending_items(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'operations_client_id', t.operations_client_id, 'service_id', t.service_id, 'scope_key', t.scope_key,
                                                       'publication', t.publication, 'review_status', t.review_status, 'title', t.title, 'public_reason', t.public_reason,
                                                       'deadline', t.deadline, 'link_url', t.link_url, 'internal_note', t.internal_note, 'state', t.state,
                                                       'created_at', t.created_at, 'eligibility', t.eligibility, 'origin', t.origin,
                                                       'category', public.growth_item_category(t), 'eligibility_basis_date', t.eligibility_basis_date,
                                                       'eligibility_valid_until', t.eligibility_valid_until, 'eligibility_rule_version', t.eligibility_rule_version,
                                                       'reasons', public.growth_item_rereview_reasons(t, true)) order by t.created_at desc)
                     from (select i.* from public.growth_items i
                            where i.workspace_id = p_workspace_id and i.review_status = 'candidate' and i.scope_key <> '*'
                              and i.state not in ('hidden', 'expired', 'done', 'not_applicable') and not public.growth_item_visible(i)
                            order by i.created_at desc limit 200) t), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_pending_items(uuid) from public, anon;
grant execute on function public.growth_pending_items(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. 중앙 엔진 실행 — 서버가 업체마다 후보를 계산해 한 업체씩 한 덩어리로 넣는다
--    부르는 길 둘: 대표 로그인(수동 · growth_can_manage) · 서버 비밀값(예약 · cron_enabled + 대상 작업공간)
-- ---------------------------------------------------------------------
create table if not exists public.growth_engine_runs (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces (id) on delete cascade,
  client_id        text references public.operations_clients (id) on delete set null,
  scope            text not null check (scope in ('all', 'client')),
  trigger          text not null check (trigger in ('manual', 'cron')),
  idempotency_key  text not null check (char_length(idempotency_key) between 6 and 80),
  engine_version   text not null default '' check (char_length(engine_version) <= 20),
  status           text not null default 'running' check (status in ('running', 'done', 'partial', 'stopped', 'error')),
  cursor           text not null default '' check (char_length(cursor) <= 200),
  clients_total    int not null default 0,
  clients_done     int not null default 0,
  clients_failed   int not null default 0,
  items_created    int not null default 0,
  items_refreshed  int not null default 0,
  items_suppressed int not null default 0,
  items_stale      int not null default 0,
  attempts         int not null default 1,
  error_code       text not null default '' check (char_length(error_code) <= 60),
  started_by       uuid references auth.users (id) on delete set null,
  started_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  finished_at      timestamptz,
  unique (workspace_id, idempotency_key)
);
create index if not exists growth_engine_runs_ws_idx on public.growth_engine_runs (workspace_id, started_at desc);
comment on table public.growth_engine_runs is
  '중앙 엔진 실행 이력(작업공간마다). 같은 열쇠로 다시 부르면 멈춘 자리(cursor)부터 이어 간다. 넣은 항목은 같은 열쇠 한 줄(중복 0).';

create table if not exists public.growth_engine_run_clients (
  run_id       uuid not null references public.growth_engine_runs (id) on delete cascade,
  client_id    text not null check (char_length(client_id) <= 200),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  status       text not null check (status in ('ok', 'error')),
  error_code   text not null default '' check (char_length(error_code) <= 60),
  counts       jsonb not null default '{}'::jsonb,
  created      int not null default 0,
  refreshed    int not null default 0,
  suppressed   int not null default 0,
  stale        int not null default 0,
  at           timestamptz not null default now(),
  primary key (run_id, client_id)
);
comment on table public.growth_engine_run_clients is '엔진 실행 한 번의 업체별 결과(종류별 수 · 오류 이름). 내부 전용.';

create table if not exists public.growth_engine_client_state (
  workspace_id          uuid not null references public.workspaces (id) on delete cascade,
  operations_client_id  text not null references public.operations_clients (id) on delete cascade,
  last_run_id           uuid references public.growth_engine_runs (id) on delete set null,
  last_at               timestamptz not null default now(),
  status                text not null check (status in ('ok', 'error')),
  error_code            text not null default '' check (char_length(error_code) <= 60),
  counts                jsonb not null default '{}'::jsonb,
  asks                  jsonb not null default '[]'::jsonb check (jsonb_typeof(asks) = 'array' and octet_length(asks::text) <= 6000),
  profile_hash          text check (profile_hash is null or char_length(profile_hash) <= 64),
  primary key (workspace_id, operations_client_id)
);
comment on table public.growth_engine_client_state is '업체마다 마지막 엔진 결과(종류별 수 · 받을 자료 · 회사 정보 지문). 내부 전용 — 고객 응답 0.';

-- 예약 실행 비밀값 확인(수집기와 같은 모양) — 해시가 맞고 켜져 있어야
create or replace function public.growth_engine_check(p_secret text)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare v public.growth_engine_config;
begin
  select * into v from public.growth_engine_config where id = 1;
  if v.id is null or v.secret_hash is null or p_secret is null or char_length(p_secret) < 24 or sha256(convert_to(p_secret, 'UTF8')) <> v.secret_hash then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not v.cron_enabled then raise exception 'engine disabled' using errcode = '55000'; end if;
end;
$$;
revoke all on function public.growth_engine_check(text) from public, anon, authenticated;

-- 이 실행을 다룰 수 있는가 — 비밀값 길(대상 작업공간만) 또는 대표 로그인(growth_can_manage)
create or replace function public.growth_engine_auth(p_ws uuid, p_secret text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_secret is not null then
    perform public.growth_engine_check(p_secret);
    if not (p_ws = any (coalesce((select c.target_workspaces from public.growth_engine_config c where c.id = 1), '{}'::uuid[]))) then raise exception 'not allowed' using errcode = '42501'; end if;
    return 'cron';
  end if;
  if not public.growth_can_manage(p_ws) then raise exception 'not allowed' using errcode = '42501'; end if;
  return 'manual';
end;
$$;
revoke all on function public.growth_engine_auth(uuid, text) from public, anon, authenticated;

-- 실행 시작 · 이어 하기 — 같은 열쇠: 다 됨이면 그대로 · 일부 · 멈춤 · 오류면 멈춘 자리부터(다섯 번까지) · 다른 실행이 도는 중이면 막음
create or replace function public.growth_engine_begin(p_workspace_id uuid, p_client_id text, p_idempotency_key text, p_engine_version text default '', p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_way text; r public.growth_engine_runs; v_total int; v_paused boolean;
begin
  v_way := public.growth_engine_auth(p_workspace_id, p_secret);
  if p_idempotency_key is null or char_length(p_idempotency_key) not between 6 and 80 then raise exception '열쇠가 틀렸습니다.' using errcode = '22023'; end if;
  if p_client_id is not null and not exists (select 1 from public.operations_clients c where c.id = p_client_id and c.workspace_id = p_workspace_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  select c.paused into v_paused from public.growth_engine_config c where c.id = 1;
  if coalesce(v_paused, false) then return jsonb_build_object('paused', true); end if;
  perform pg_advisory_xact_lock(hashtextextended('growth_engine:' || p_workspace_id::text, 0));
  -- 10분 넘게 소식 없는 'running' 은 끊긴 실행 — 오류로 닫는다(넣은 항목은 그대로 · 같은 열쇠로 이어 할 수 있음)
  update public.growth_engine_runs set status = 'error', error_code = 'stale_running', updated_at = now()
   where workspace_id = p_workspace_id and status = 'running' and updated_at <= now() - interval '10 minutes';
  select * into r from public.growth_engine_runs where workspace_id = p_workspace_id and idempotency_key = p_idempotency_key for update;
  if found then
    if r.status = 'done' or (r.status in ('partial', 'stopped', 'error') and r.attempts >= 5) or r.status = 'running' then
      return jsonb_build_object('run_id', r.id, 'status', r.status, 'cursor', r.cursor, 'already', true, 'attempts', r.attempts);
    end if;
    if exists (select 1 from public.growth_engine_runs x where x.workspace_id = p_workspace_id and x.status = 'running' and x.id <> r.id) then
      return jsonb_build_object('locked', true);
    end if;
    update public.growth_engine_runs set status = 'running', attempts = attempts + 1, error_code = '', finished_at = null, updated_at = now()
     where id = r.id returning * into r;
    perform public.growth_log(case when v_way = 'cron' then 'system' else 'staff' end, 'engine_resume', 'engine_run', r.id::text, p_workspace_id,
                              jsonb_build_object('cursor_set', r.cursor <> '', 'attempt', r.attempts));
    -- 이어 하기는 지난번에 실패한 업체부터 다시(50곳까지) — 그다음 멈춘 자리부터
    return jsonb_build_object('run_id', r.id, 'status', 'running', 'cursor', r.cursor, 'resumed', true, 'attempts', r.attempts,
                              'retry', coalesce((select jsonb_agg(x.client_id order by x.client_id) from (
                                select rc.client_id from public.growth_engine_run_clients rc
                                 where rc.run_id = r.id and rc.status = 'error' order by rc.client_id limit 50) x), '[]'::jsonb));
  end if;
  if exists (select 1 from public.growth_engine_runs x where x.workspace_id = p_workspace_id and x.status = 'running') then
    return jsonb_build_object('locked', true);
  end if;
  select count(*) into v_total from public.operations_clients c
   where c.workspace_id = p_workspace_id and (p_client_id is null or c.id = p_client_id) and coalesce(c.payload ->> 'archivedAt', '') = '';
  insert into public.growth_engine_runs (workspace_id, client_id, scope, trigger, idempotency_key, engine_version, clients_total, started_by)
  values (p_workspace_id, p_client_id, case when p_client_id is null then 'all' else 'client' end, v_way, p_idempotency_key,
          left(coalesce(p_engine_version, ''), 20), v_total, auth.uid())
  returning * into r;
  perform public.growth_log(case when v_way = 'cron' then 'system' else 'staff' end, 'engine_begin', 'engine_run', r.id::text, p_workspace_id,
                            jsonb_build_object('scope', r.scope, 'trigger', v_way, 'total', v_total));
  return jsonb_build_object('run_id', r.id, 'status', 'running', 'cursor', '', 'already', false, 'total', v_total);
end;
$$;
revoke all on function public.growth_engine_begin(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.growth_engine_begin(uuid, text, text, text, text) to anon, authenticated;

-- 도는 실행 하나 확인(작업공간 · 권한 · 'running')
create or replace function public.growth_engine_run_open(p_run_id uuid, p_secret text)
returns public.growth_engine_runs
language plpgsql
security definer
set search_path = public
as $$
declare r public.growth_engine_runs;
begin
  select * into r from public.growth_engine_runs where id = p_run_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  perform public.growth_engine_auth(r.workspace_id, p_secret);
  if r.status <> 'running' then raise exception 'engine_run_closed' using errcode = '55000'; end if;
  return r;
end;
$$;
revoke all on function public.growth_engine_run_open(uuid, text) from public, anon, authenticated;

-- 업체 읽기 — 이 실행의 작업공간 · 대상만 · 멈춘 자리 다음부터 · 50곳씩. p_ids 를 주면 그 업체들만(이어 하기의 '실패한 업체 다시')
--   업체 하나만 계산하는 실행(scope = client)은 그 업체가 지워졌으면 아무 업체도 읽지 않는다(작업공간 전체로 넓어지지 않음)
create or replace function public.growth_engine_clients(p_run_id uuid, p_after text default '', p_limit int default 25, p_secret text default null, p_ids text[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare r public.growth_engine_runs;
begin
  r := public.growth_engine_run_open(p_run_id, p_secret);
  if p_ids is not null and cardinality(p_ids) > 50 then raise exception '한 번에 50곳까지입니다.' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'workspace_id', c.workspace_id, 'company_name', c.company_name, 'status', c.status,
                                                       'next_action', c.next_action, 'next_action_due_date', c.next_action_due_date, 'payload', c.payload,
                                                       'created_at', c.created_at, 'updated_at', c.updated_at) order by c.id)
                     from (select * from public.operations_clients c
                            where c.workspace_id = r.workspace_id and (r.scope = 'all' or c.id = r.client_id)
                              and coalesce(c.payload ->> 'archivedAt', '') = ''
                              and (case when p_ids is not null then c.id = any (p_ids) else c.id > coalesce(p_after, '') end)
                            order by c.id limit greatest(1, least(coalesce(p_limit, 25), 50))) c), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_engine_clients(uuid, text, int, text, text[]) from public, anon, authenticated;
grant execute on function public.growth_engine_clients(uuid, text, int, text, text[]) to anon, authenticated;

-- 엔진이 읽는 공고 창(한 곳) — 철회 · 취소 아님 · 접수 끝나지 않은 것(곧 시작 포함) · 3000건까지.
--   공고 읽기와 '이번에 안 나옴' 표시가 같은 창을 쓴다 — 창 밖 공고의 항목을 '안 나옴' 으로 잘못 표시하지 않는다.
create or replace function public.growth_engine_notice_window()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select n.id from public.grant_notices n
   where not n.withdrawn and n.notice_status <> 'cancelled' and (n.apply_end is null or n.apply_end >= public.growth_today())
   order by n.last_seen_at desc nulls last, n.id limit 3000
$$;
revoke all on function public.growth_engine_notice_window() from public, anon, authenticated;

create or replace function public.growth_engine_notices(p_run_id uuid, p_secret text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare r public.growth_engine_runs;
begin
  r := public.growth_engine_run_open(p_run_id, p_secret);
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'source_id', n.source_id, 'title', n.title, 'agency', n.agency, 'executor', n.executor,
                                                       'period_text', n.period_text, 'category', n.category, 'target', n.target, 'summary', n.summary,
                                                       'url', n.url, 'hashtags', n.hashtags, 'posted_at', n.posted_at, 'apply_end', n.apply_end, 'version', n.version))
                     from public.grant_notices n where n.id in (select public.growth_engine_notice_window())), '[]'::jsonb);
end;
$$;
revoke all on function public.growth_engine_notices(uuid, text) from public, anon, authenticated;
grant execute on function public.growth_engine_notices(uuid, text) to anon, authenticated;

-- 업체 한 곳 넣기(한 덩어리) — 후보 넣기 · 이번에 안 나온 승인 전 자동 후보 표시 · 종류별 수 · 업체 상태 · 실행 셈 · 멈춘 자리
create or replace function public.growth_engine_put_client(p_run_id uuid, p_client_id text, p_rows jsonb, p_asks jsonb default '[]'::jsonb,
                                                          p_profile_hash text default null, p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.growth_engine_runs; v_way text; e jsonb; v_put jsonb; v_keys text[] := '{}';
  v_created int := 0; v_refreshed int := 0; v_supp int := 0; v_stale int := 0; v_counts jsonb; v_paused boolean;
begin
  r := public.growth_engine_run_open(p_run_id, p_secret);
  v_way := case when p_secret is null then 'staff' else 'system' end;
  select c.paused into v_paused from public.growth_engine_config c where c.id = 1;
  if coalesce(v_paused, false) then raise exception 'engine_paused' using errcode = '55000'; end if;
  if p_client_id is null or not exists (select 1 from public.operations_clients c where c.id = p_client_id and c.workspace_id = r.workspace_id)
     or (r.scope = 'client' and (r.client_id is null or r.client_id <> p_client_id)) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 60 then raise exception '한 업체에 0~60줄입니다.' using errcode = '22023'; end if;
  if p_asks is not null and (jsonb_typeof(p_asks) <> 'array' or jsonb_array_length(p_asks) > 20) then raise exception '받을 자료는 20줄까지입니다.' using errcode = '22023'; end if;
  for e in select x.value from jsonb_array_elements(p_rows) x order by x.value ->> 'service_id', x.value ->> 'scope_key' loop
    -- 작업공간 · 업체 · 만든 길은 실행이 정한다(줄에 적힌 값을 믿지 않는다)
    v_put := public.growth_item_put_core(e || jsonb_build_object('workspace_id', r.workspace_id, 'client_id', p_client_id, 'origin', 'auto',
                                                                 'client_key', null, 'parent_item_id', null, 'engine_run_id', r.id,
                                                                 'profile_hash', coalesce(e ->> 'profile_hash', p_profile_hash), 'batch', 'engine'), v_way);
    v_keys := v_keys || ((e ->> 'service_id') || '|' || btrim(coalesce(e ->> 'scope_key', '')));
    if (v_put ->> 'created')::boolean then v_created := v_created + 1;
    elsif v_put ->> 'suppressed' is not null then v_supp := v_supp + 1;
    elsif coalesce((v_put ->> 'refreshed')::boolean, false) then v_refreshed := v_refreshed + 1;
    elsif v_put ->> 'stale' is not null then v_stale := v_stale + 1;
    end if;
  end loop;
  -- 이번에 안 나온 자동 항목(회사 정보가 바뀌어 더는 맞지 않는 것) — 지우지 않고 표시만.
  --   승인 전 후보 · 고객이 손댄 후보(관심 · 나중에 …) → 자동 공개 관문에서 빠짐 · 승인된 항목 → 보이는 것은 그대로, 다시 볼 항목('엔진이 더는 안 냄')
  --   공고 항목은 엔진이 읽은 공고 창 안의 것만(창 밖 · 마감 · 취소 공고는 공고 쪽 규칙이 다룬다)
  with dropped as (
    update public.growth_items i set eligibility_stale = 'not_produced', eligibility_stale_at = now(), updated_at = now()
     where i.workspace_id = r.workspace_id and i.operations_client_id = p_client_id and i.origin = 'auto' and i.review_status <> 'rejected'
       and i.scope_key <> '*' and i.state not in ('hidden', 'done', 'expired', 'not_applicable') and i.eligibility_stale is null
       and (i.notice_id is null or i.notice_id in (select public.growth_engine_notice_window()))
       and not ((i.service_id || '|' || i.scope_key) = any (v_keys))
    returning 1)
  select v_stale + count(*) into v_stale from dropped;
  select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) into v_counts
    from (select public.growth_item_category(i) k, count(*) n from public.growth_items i
           where i.workspace_id = r.workspace_id and i.operations_client_id = p_client_id and i.scope_key <> '*' group by 1) t;
  v_counts := v_counts || jsonb_build_object('asks', coalesce(jsonb_array_length(p_asks), 0));
  insert into public.growth_engine_client_state (workspace_id, operations_client_id, last_run_id, last_at, status, error_code, counts, asks, profile_hash)
  values (r.workspace_id, p_client_id, r.id, now(), 'ok', '', v_counts, coalesce(p_asks, '[]'::jsonb), nullif(left(coalesce(p_profile_hash, ''), 64), ''))
  on conflict (workspace_id, operations_client_id) do update
    set last_run_id = excluded.last_run_id, last_at = excluded.last_at, status = 'ok', error_code = '', counts = excluded.counts, asks = excluded.asks,
        profile_hash = excluded.profile_hash;
  insert into public.growth_engine_run_clients (run_id, client_id, workspace_id, status, counts, created, refreshed, suppressed, stale)
  values (r.id, p_client_id, r.workspace_id, 'ok', v_counts, v_created, v_refreshed, v_supp, v_stale)
  on conflict (run_id, client_id) do update
    set status = 'ok', error_code = '', counts = excluded.counts, created = excluded.created, refreshed = excluded.refreshed,
        suppressed = excluded.suppressed, stale = excluded.stale, at = now();
  update public.growth_engine_runs
     set clients_done = (select count(*) from public.growth_engine_run_clients x where x.run_id = r.id and x.status = 'ok'),
         clients_failed = (select count(*) from public.growth_engine_run_clients x where x.run_id = r.id and x.status = 'error'),
         items_created = items_created + v_created, items_refreshed = items_refreshed + v_refreshed,
         items_suppressed = items_suppressed + v_supp, items_stale = items_stale + v_stale,
         cursor = greatest(cursor, p_client_id), updated_at = now()
   where id = r.id;
  return jsonb_build_object('client_id', p_client_id, 'counts', v_counts, 'created', v_created, 'refreshed', v_refreshed, 'suppressed', v_supp, 'stale', v_stale);
end;
$$;
revoke all on function public.growth_engine_put_client(uuid, text, jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.growth_engine_put_client(uuid, text, jsonb, jsonb, text, text) to anon, authenticated;

-- 업체 한 곳 실패 기록 — 그 업체만(넣은 것 0 · 다른 업체는 이어 감) · 멈춘 자리는 넘긴다
create or replace function public.growth_engine_client_error(p_run_id uuid, p_client_id text, p_code text, p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r public.growth_engine_runs; v_code text := left(regexp_replace(lower(coalesce(p_code, '')), '[^a-z0-9_:-]', '', 'g'), 60);
begin
  r := public.growth_engine_run_open(p_run_id, p_secret);
  if p_client_id is null or not exists (select 1 from public.operations_clients c where c.id = p_client_id and c.workspace_id = r.workspace_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  -- 같은 실행에서 이미 넣은(ok) 업체는 실패로 덮지 않는다(넣기가 DB 에서는 끝났는데 응답만 늦게 온 경우)
  insert into public.growth_engine_run_clients (run_id, client_id, workspace_id, status, error_code)
  values (r.id, p_client_id, r.workspace_id, 'error', coalesce(nullif(v_code, ''), 'failed'))
  on conflict (run_id, client_id) do update set status = 'error', error_code = excluded.error_code, at = now()
   where public.growth_engine_run_clients.status <> 'ok';
  insert into public.growth_engine_client_state (workspace_id, operations_client_id, last_run_id, last_at, status, error_code)
  values (r.workspace_id, p_client_id, r.id, now(), 'error', coalesce(nullif(v_code, ''), 'failed'))
  on conflict (workspace_id, operations_client_id) do update set last_run_id = excluded.last_run_id, last_at = now(), status = 'error', error_code = excluded.error_code
   where not (public.growth_engine_client_state.last_run_id = excluded.last_run_id and public.growth_engine_client_state.status = 'ok');
  update public.growth_engine_runs
     set clients_failed = (select count(*) from public.growth_engine_run_clients x where x.run_id = r.id and x.status = 'error'),
         clients_done = (select count(*) from public.growth_engine_run_clients x where x.run_id = r.id and x.status = 'ok'),
         cursor = greatest(cursor, p_client_id), updated_at = now()
   where id = r.id;
  return jsonb_build_object('client_id', p_client_id, 'recorded', true);
end;
$$;
revoke all on function public.growth_engine_client_error(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.growth_engine_client_error(uuid, text, text, text) to anon, authenticated;

-- 실행 끝 — done(다 함 · 실패 업체가 있으면 partial 로) · partial(시간이 다 됨 — 같은 열쇠로 이어 하기) · stopped(멈춤) · error
create or replace function public.growth_engine_finish(p_run_id uuid, p_status text, p_error_code text default '', p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r public.growth_engine_runs; v_status text := p_status; v_way text;
begin
  if p_status is null or p_status not in ('done', 'partial', 'stopped', 'error') then raise exception '끝 상태가 틀렸습니다.' using errcode = '22023'; end if;
  select * into r from public.growth_engine_runs where id = p_run_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  v_way := public.growth_engine_auth(r.workspace_id, p_secret);
  if r.status <> 'running' then return jsonb_build_object('run_id', r.id, 'status', r.status, 'already', true); end if;
  if v_status = 'done' and r.clients_failed > 0 then v_status := 'partial'; end if;
  update public.growth_engine_runs
     set status = v_status, error_code = left(regexp_replace(lower(coalesce(p_error_code, '')), '[^a-z0-9_:-]', '', 'g'), 60), updated_at = now(),
         finished_at = case when v_status in ('done', 'error', 'stopped') or r.clients_failed > 0 then now() else null end
   where id = r.id returning * into r;
  perform public.growth_log(case when v_way = 'cron' then 'system' else 'staff' end, 'engine_finish', 'engine_run', r.id::text, r.workspace_id,
                            jsonb_build_object('status', r.status, 'done', r.clients_done, 'failed', r.clients_failed, 'created', r.items_created));
  return jsonb_build_object('run_id', r.id, 'status', r.status, 'clients_done', r.clients_done, 'clients_failed', r.clients_failed, 'clients_total', r.clients_total,
                            'items_created', r.items_created, 'items_refreshed', r.items_refreshed, 'items_suppressed', r.items_suppressed, 'items_stale', r.items_stale);
end;
$$;
revoke all on function public.growth_engine_finish(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.growth_engine_finish(uuid, text, text, text) to anon, authenticated;

-- 센터: 엔진 상태(설정 · 최근 실행 10 · 업체별 마지막 결과 300) — 비밀값 · 해시 0
create or replace function public.growth_engine_status(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare c public.growth_engine_config;
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into c from public.growth_engine_config where id = 1;
  return jsonb_build_object(
    'config', jsonb_build_object('paused', coalesce(c.paused, false), 'auto_publish', coalesce(c.auto_publish, false), 'cron_enabled', coalesce(c.cron_enabled, false),
                                 'secret_set', c.secret_hash is not null, 'cron_target', p_workspace_id = any (coalesce(c.target_workspaces, '{}'))),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'scope', r.scope, 'client_id', r.client_id, 'trigger', r.trigger, 'status', r.status,
                                                          'clients_total', r.clients_total, 'clients_done', r.clients_done, 'clients_failed', r.clients_failed,
                                                          'items_created', r.items_created, 'items_refreshed', r.items_refreshed, 'items_suppressed', r.items_suppressed,
                                                          'items_stale', r.items_stale, 'error_code', r.error_code, 'idempotency_key', r.idempotency_key,
                                                          'started_at', r.started_at, 'finished_at', r.finished_at, 'attempts', r.attempts) order by r.started_at desc)
                        from (select * from public.growth_engine_runs r where r.workspace_id = p_workspace_id order by r.started_at desc limit 10) r), '[]'::jsonb),
    'clients', coalesce((select jsonb_agg(jsonb_build_object('client_id', s.operations_client_id, 'company', oc.company_name, 'last_at', s.last_at, 'status', s.status,
                                                             'error_code', s.error_code, 'counts', s.counts, 'asks', s.asks) order by oc.company_name)
                           from (select * from public.growth_engine_client_state s where s.workspace_id = p_workspace_id order by s.last_at desc limit 300) s
                           join public.operations_clients oc on oc.id = s.operations_client_id), '[]'::jsonb));
end;
$$;
revoke all on function public.growth_engine_status(uuid) from public, anon;
grant execute on function public.growth_engine_status(uuid) to authenticated;

-- 센터: 멈춤 · 다시 켬(성장관리 권한자) · 예약 대상 작업공간 넣기/빼기(그 작업공간을 다룰 수 있는 사람) — 예약 · 자동 공개 켜기는 여기 없음(SQL 만)
create or replace function public.growth_engine_set(p_workspace_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c public.growth_engine_config;
begin
  if not public.growth_can_manage(p_workspace_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('pause', 'resume', 'target_on', 'target_off') then raise exception '요청이 틀렸습니다.' using errcode = '22023'; end if;
  update public.growth_engine_config
     set paused = case p_action when 'pause' then true when 'resume' then false else paused end,
         target_workspaces = case p_action
           when 'target_on' then (select coalesce(array_agg(distinct w), '{}') from unnest(target_workspaces || p_workspace_id) w)
           when 'target_off' then array_remove(target_workspaces, p_workspace_id) else target_workspaces end,
         updated_at = now(), updated_by = auth.uid()
   where id = 1 returning * into c;
  perform public.growth_log('staff', 'engine_' || p_action, 'engine', 'config', p_workspace_id, '{}'::jsonb);
  return jsonb_build_object('paused', c.paused, 'cron_target', p_workspace_id = any (c.target_workspaces));
end;
$$;
revoke all on function public.growth_engine_set(uuid, text) from public, anon;
grant execute on function public.growth_engine_set(uuid, text) to authenticated;

-- 예약 실행이 다룰 작업공간(비밀값 길만) — 대상 목록 그대로
create or replace function public.growth_engine_targets(p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.growth_engine_check(p_secret);
  return to_jsonb(coalesce((select c.target_workspaces from public.growth_engine_config c where c.id = 1), '{}'::uuid[]));
end;
$$;
revoke all on function public.growth_engine_targets(text) from public, anon, authenticated;
grant execute on function public.growth_engine_targets(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. 표 권한 — 앱 계정은 읽기(권한 + 작업공간 + 0026 허락 문)만 · 쓰기는 함수만 · anon 0 · 설정 표는 함수로만
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['growth_engine_config', 'growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state'] loop
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

drop policy if exists "Growth admins read engine runs" on public.growth_engine_runs;
create policy "Growth admins read engine runs" on public.growth_engine_runs for select to authenticated
  using (public.growth_admin() and public.is_workspace_member(workspace_id));
drop policy if exists "zz View consent gate" on public.growth_engine_runs;
create policy "zz View consent gate" on public.growth_engine_runs as restrictive for all to authenticated
  using (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])))
  with check (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])));

drop policy if exists "Growth admins read engine run clients" on public.growth_engine_run_clients;
create policy "Growth admins read engine run clients" on public.growth_engine_run_clients for select to authenticated
  using (public.growth_admin() and public.is_workspace_member(workspace_id));
drop policy if exists "zz View consent gate" on public.growth_engine_run_clients;
create policy "zz View consent gate" on public.growth_engine_run_clients as restrictive for all to authenticated
  using (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])))
  with check (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])));

drop policy if exists "Growth admins read engine client state" on public.growth_engine_client_state;
create policy "Growth admins read engine client state" on public.growth_engine_client_state for select to authenticated
  using (public.growth_admin() and public.is_workspace_member(workspace_id));
drop policy if exists "zz View consent gate" on public.growth_engine_client_state;
create policy "zz View consent gate" on public.growth_engine_client_state as restrictive for all to authenticated
  using (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])))
  with check (not (workspace_id = any ((select public.view_consent_blocked_workspaces())::uuid[])));

drop trigger if exists zz_workspace_id_lock on public.growth_engine_client_state;
create trigger zz_workspace_id_lock before update of workspace_id on public.growth_engine_client_state for each row execute function public.workspace_id_lock();
drop trigger if exists zz_growth_same_ws on public.growth_engine_client_state;
create trigger zz_growth_same_ws before insert or update of workspace_id, operations_client_id on public.growth_engine_client_state for each row execute function public.growth_same_ws_guard();


-- ---------------------------------------------------------------------
-- 6. 출처 종류 — 공식(L##) · 미래AI랩 내부 경영관리 기준(M## · 법령 아님) + 2026-12-01 원문 확인 반영
--    내부 기준은 법정 의무 서비스 · 법령 · 공고 분류(정책금융 · 지원사업 · 인증 · 연구개발 · 지식재산 · 세무 · 보상 · 법인 · 노무 · 위험 · 지분)의 근거가 될 수 없다(트리거).
--    가결산처럼 미래AI랩이 권하는 경영 일정 안내만 — 내부 기준도 대표가 승인(full)해야 관문을 지난다.
--    (0038 의 번호 · 주소 모양 제약을 넓힌다 — 예전 L 번호 · https 주소는 그대로 맞는다)
-- ---------------------------------------------------------------------
alter table public.growth_source_registry add column if not exists source_kind text not null default 'official';
alter table public.growth_source_registry drop constraint if exists growth_source_registry_source_id_check;
alter table public.growth_source_registry drop constraint if exists growth_source_registry_url_check;
alter table public.growth_source_registry drop constraint if exists growth_source_registry_kind_check;
alter table public.growth_source_registry add constraint growth_source_registry_url_check check (char_length(url) <= 300);
alter table public.growth_source_registry add constraint growth_source_registry_kind_check check (
  (source_kind = 'official' and source_id ~ '^L[0-9]{2}$' and url ~* '^https://[^[:space:]<>"]+$')
  or (source_kind = 'internal' and source_id ~ '^M[0-9]{2}$' and url ~ '^internal:[a-z0-9_./-]{1,80}$'));

-- 원문을 확인한 출처 · 새 출처(벤처기업확인요령 두 판 · 내부 기준) — 담당자가 전문 검증(full)으로 적어 둔 줄은 덮지 않는다
insert into public.growth_source_registry (source_id, title, url, scope, checked_at, review_due, limits, source_kind) values
  ('L01', '조세특례제한법 제6조제2항(창업벤처 세액감면)', 'https://www.law.go.kr/LSW/lsLinkProc.do?joLnkStr=%EC%A0%9C6%EC%A1%B0&lsNm=%EC%A1%B0%EC%84%B8%ED%8A%B9%EB%A1%80%EC%A0%9C%ED%95%9C%EB%B2%95&mode=11', 'partial', '2026-12-01', '2026-12-31', '시행 2026-09-18 법률 제21467호 원문 확인 — 제6조②: 창업 후 3년 이내 · 2027-12-31까지 벤처 확인 · 100분의 50 · 확인 취소 · 유효기간 만료(재확인 제외) 시 끝. 업종 제외 · 시행령 · 제1항 겹침은 세무사 확인.', 'official'),
  ('L02', '국세기본법 제45조의2(경정 등의 청구)', 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=900034547', 'partial', '2026-12-01', '2026-12-31', '시행 2026-10-02 법률 제21987호 원문 확인 — ① 법정신고기한이 지난 후 5년 이내 · 처분을 안 날부터 3개월(5년 한정) ② 후발적 사유를 안 날부터 3개월. 세목 · 개별 예외는 세무사 확인.', 'official'),
  ('L19', '벤처기업확인요령(중기부 고시 제2025-28호 · 2025-04-01 시행)', 'https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000256932', 'existence', '2026-12-01', '2026-12-31', '머리(시행 2025-04-01 · 고시 제2025-28호 · 일부개정)만 확인 · 본문이 접혀 조문 미확인. 지금 재확인 기준(만료 2개월 전 ~ 만료 후 1개월)은 기존 기록 — 원문 대조 필요.', 'official'),
  ('L20', '벤처기업확인요령 개정(중기부 고시 제2026-68호 · 2026-08-20 시행)', 'https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000284090', 'existence', '2026-12-01', '2026-12-31', '머리(시행 2026-08-20 · 일부개정) · 중기부 고시 공지(2026-08-20 · 붙임 hwpx · pdf) 확인. 본문 · 부칙 미확인 — 개정 제19조(재확인) 시행일(기존 기록 2027-02-21)은 원문 대조 필요.', 'official'),
  ('M01', '미래AI랩 경영관리 기준 — 가결산 · 결산 준비 권장 일정', 'internal:mirae/management-calendar', 'existence', '2026-12-01', '2026-12-31', '법령 아님(내부 기준 · 법정 의무로 표시하지 않음). 12월 결산 법인 9월 중순 ~ 12월 중순 가결산 안내(10월 집중) — 일반 안내만 자동 추천 가능. 구체 절세 · 재무개선 전략은 담당자 승인.', 'internal')
on conflict (source_id) do update
  set title = excluded.title, url = excluded.url, scope = excluded.scope, checked_at = excluded.checked_at, review_due = excluded.review_due,
      limits = excluded.limits, source_kind = excluded.source_kind, updated_at = now()
  where public.growth_source_registry.verified_at is null and public.growth_source_registry.checked_at <= excluded.checked_at;

-- 내부 기준을 법령 · 의무 규칙에 붙이지 못하게(규칙 검증 · 켜기 · 직접 고침 모두 — 표에 거는 트리거)
create or replace function public.growth_rule_sources_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare g public.growth_service_registry;
begin
  if coalesce(cardinality(new.source_ids), 0) = 0
     or not exists (select 1 from public.growth_source_registry r where r.source_id = any (new.source_ids) and r.source_kind = 'internal') then
    return new;
  end if;
  select * into g from public.growth_service_registry where service_id = new.service_id;
  if not found or g.obligation or g.category <> all (array['FIS', 'SALES', 'AX', 'SITE']) then
    raise exception '미래AI랩 내부 기준은 법정 의무 · 법령 · 공고 규칙의 근거가 될 수 없습니다(경영 일정 안내만).' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.growth_rule_sources_guard() from public, anon, authenticated;
drop trigger if exists zz_growth_rule_sources_guard on public.growth_rule_status;
create trigger zz_growth_rule_sources_guard before insert or update of source_ids on public.growth_rule_status
  for each row execute function public.growth_rule_sources_guard();

-- (묶음: 맨 아래에서 한 번에 commit)

-- 표 4(엔진 설정 · 실행 · 실행별 업체 · 업체별 마지막 결과) · 열 더하기(공고 6 · 항목 9 · 출처 1)
-- · 0037 · 0038 함수 다시 정의(같은 인자 — AX 쓰기 5 · 금액 2 · 항목 넣기 · 승인 · 자격 확인 · 보이기 · 다시 볼 항목 · 승인 대기)
-- · 새 함수(쓰기 막기 · 변경 종류 · 금액 판 · 판정 판 · 종류 · 다시 볼 까닭 · 넣기 한 곳 · 엔진 12).

commit;

-- 결과(바꾸지 않음) — 세 줄 모두 들어감 이면 끝
with fn(name) as (
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
), part(no, what, ok) as (
  values
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_audit') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_rule_status') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_collect_config') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.grant_collect_runs') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.grant_notices') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.grant_notice_versions') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_items') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_item_events') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_installations') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_install_secrets') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_connect_reads') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_consultations') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', to_regclass('public.growth_consultation_events') is not null),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_admin')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_can_manage')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_url')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_log')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_expert_only')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_rule_live')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_rule_set_status')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_collect_check')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_collect_begin')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_collect_ingest')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_collect_finish')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_collect_status')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_item_visible')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_item_public')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_item_apply_state')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_item_upsert')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_item_review')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_item_staff_state')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_preview_items')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_new_secret')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_hash')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_install_create')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_install_issue_link')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_install_set_status')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_connect_exchange')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_connect_resolve')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_connect_hello')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_connect_items')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_connect_set_state')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_connect_consult')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_connect_consults')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_consult_set_status')),
  ('0037', '중앙 성장관리 바탕(공고 저장 · 성장 항목 · AX 연결 · 통합 상담 — D-704)', exists (select 1 from fn where name = 'growth_same_ws_guard')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', to_regclass('public.growth_service_registry') is not null),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', to_regclass('public.growth_source_registry') is not null),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', to_regclass('public.growth_service_prefs') is not null),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', to_regclass('public.growth_item_views') is not null),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', to_regclass('public.growth_install_users') is not null),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', to_regclass('public.growth_portal_access') is not null),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', to_regclass('public.growth_practice_params') is not null),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_today')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_consent_version')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_source_set')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_sources_known')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_sources_full')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_rule_blocks')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_rule_gates')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_rule_stopped')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_rule_verify')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_notice_title_status')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_notice_set_status')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_notice_set_amount')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_notice_amount_public')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_engaged')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_item_notice_ok')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_service_muted')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_item_put')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_item_set_eligibility')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_service_pref_apply')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_items_for')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_mark_seen')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_user')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_lock')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_key_superseded')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_exchange_core')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_exchange_v2')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_hello_v2')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_demo_items')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_items_v2')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_set_state_v2')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_service_pref')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_seen')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_consult_create')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_consult_v2')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_consults_for')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_consults_v2')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_users')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_connect_rotate_key')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_install_user_revoke')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_portal_grant')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_portal_link')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_consent')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_consent_revoke')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_items')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_item_state')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_service_pref')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_seen')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_consult')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'portal_growth_consults')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_item_reopen_core')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_item_reopen')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_pending_items')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_items_publish_batch')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_item_add_remedies')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_items_rereview')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_client_timeline')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_items_sweep_core')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_items_sweep')),
  ('0038', '중앙 성장관리 2단계(규칙 관문 · AX 사용자 인증 · 서비스 숨김 · 금액 · 일괄 발행 — D-704)', exists (select 1 from fn where name = 'growth_collect_sweep')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', to_regclass('public.growth_engine_config') is not null),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', to_regclass('public.growth_engine_runs') is not null),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', to_regclass('public.growth_engine_run_clients') is not null),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', to_regclass('public.growth_engine_client_state') is not null),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_connect_write_guard')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_notice_change_track')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_notice_amount_valid')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_auto_publish_on')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_item_verdict_current')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_item_rereview_reasons')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_item_category')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_item_put_core')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_check')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_auth')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_begin')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_run_open')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_clients')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_notice_window')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_notices')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_put_client')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_client_error')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_finish')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_status')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_set')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_engine_targets')),
  ('0039', '중앙 성장관리 3단계(예전 키 쓰기 막기 · 금액 판 · 자동 판정 판 · 엔진 실행 — D-706)', exists (select 1 from fn where name = 'growth_rule_sources_guard'))
)
select no as 번호, what as 무엇, count(*) filter (where ok) || '/' || count(*) as 있는_것,
       case when bool_and(ok) then '들어감' when bool_or(ok) then '일부만' else '없음' end as 결과
from part group by no, what order by no;
