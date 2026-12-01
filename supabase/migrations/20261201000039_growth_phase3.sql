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

begin;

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

commit;

-- 표 4(엔진 설정 · 실행 · 실행별 업체 · 업체별 마지막 결과) · 열 더하기(공고 6 · 항목 9 · 출처 1)
-- · 0037 · 0038 함수 다시 정의(같은 인자 — AX 쓰기 5 · 금액 2 · 항목 넣기 · 승인 · 자격 확인 · 보이기 · 다시 볼 항목 · 승인 대기)
-- · 새 함수(쓰기 막기 · 변경 종류 · 금액 판 · 판정 판 · 종류 · 다시 볼 까닭 · 넣기 한 곳 · 엔진 12).
