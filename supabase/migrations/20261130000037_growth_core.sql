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

begin;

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

commit;

-- 표 13 · 내부 함수(규칙 · 수집 상태 · 항목 · 설치 · 상담) · 설치 함수(연결 · 확인 · 항목 · 상태 · 상담 · 상담 진행) · 수집 함수 3(비밀값).
