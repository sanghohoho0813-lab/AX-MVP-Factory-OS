-- =====================================================================
-- D-750 무료 기간 설문 — 설문 5개에 답하면 무료 7일 더(운영 미적용 · 대표 승인 뒤 SQL Editor 에서 · 0040 다음)
--
-- 대표(2026-12-06): "무료 기간 7일로 하고 설문조사 해 주면 7일 무료 연장"
--
-- 하는 일(추가만):
--   1) billing_config.survey_days — 설문에 답하면 늘려 줄 날 수(0~30 · 0 = 끔 · 기본 7). 대표만 바꾼다.
--   2) trial_surveys — 사람마다 한 줄(한 번만) · 답(정해진 값 + 자유 글 500자) · 늘린 날 · 늘리기 전/뒤 기한.
--      계정을 지워도 답은 남는다(FK 없음 · 업체 자료 아님 · 대표만 함수로 읽음).
--   3) 대상: 구독 고객(os_access.audience = customer) · 무료 기간 요금제(ai_entitlements.plan = 'trial') ·
--      아직 한 번도 결제(billing_payments done)하지 않은 사람 · 계정마다 한 번.
--      무료 기간 중이든 끝난 뒤(결제 전)든 된다 → 이용 기간 = greatest(지금, 지금 끝) + N일. 읽기만(0040)도 그 순간 풀린다.
--   4) 함수: trial_survey_state() · trial_survey_submit(jsonb)(고객) · trial_survey_admin() · trial_survey_set_days(int)(대표 full)
--
-- 표 · 열 · 자료 삭제 없음. 여러 번 실행해도 같다.
-- 선행: 0040(없으면 아무것도 바꾸지 않고 멈춘다).
-- 되돌리기: supabase/manual/rollback_0041.sql(함수 권한만 거둠 · 설문 답 · 늘린 기간은 그대로)
-- =====================================================================
begin;

do $$
begin
  if to_regclass('public.billing_config') is null or to_regclass('public.billing_payments') is null
     or to_regclass('public.ai_entitlements') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'os_access' and column_name = 'audience') then
    raise exception '0040(구독 결제)을 먼저 실행하세요. 0041 은 아무것도 바꾸지 않았습니다.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1) 설문으로 늘려 줄 날 수(대표가 바꿈 · 0 = 끔)
-- ---------------------------------------------------------------------
alter table public.billing_config add column if not exists survey_days integer not null default 7 check (survey_days between 0 and 30);

-- ---------------------------------------------------------------------
-- 2) 설문 답 — 사람마다 한 줄(한 번만)
-- ---------------------------------------------------------------------
create table if not exists public.trial_surveys (
  user_id       uuid primary key,
  answers       jsonb not null check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 4000),
  days          integer not null check (days between 1 and 30),
  until_before  timestamptz,
  until_after   timestamptz not null,
  created_at    timestamptz not null default now()
);
comment on table public.trial_surveys is
  'D-750 무료 기간 설문(사람마다 한 번). 답하면 무료 기간을 billing_config.survey_days 만큼 늘린다. 계정을 지워도 답은 남는다(FK 없음). 앱은 함수로만 · 대표만 읽음.';
alter table public.trial_surveys enable row level security;
revoke all on public.trial_surveys from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) 안쪽 — 답 모양 검사(정해진 값만 · 자유 글 500자 · 줄바꿈 정리). 틀리면 null.
--    work: 하시는 일 · clients: 관리하는 고객사 · helpful: 가장 도움이 된 것 · price: 월 요금이면 · wish: 더 있었으면 하는 것(자유 글)
-- ---------------------------------------------------------------------
create or replace function public.trial_survey_clean(p_answers jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_wish text;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    return null;
  end if;
  if coalesce(p_answers ->> 'work', '') not in ('consulting', 'tax', 'accounting', 'insurance', 'finance', 'other')
     or coalesce(p_answers ->> 'clients', '') not in ('lt5', '5to20', '20to50', 'gt50')
     or coalesce(p_answers ->> 'helpful', '') not in ('clients', 'schedule', 'marketing', 'assistant', 'unsure')
     or coalesce(p_answers ->> 'price', '') not in ('ok', 'pricey', 'more', 'unsure') then
    return null;
  end if;
  if p_answers ? 'wish' and jsonb_typeof(p_answers -> 'wish') not in ('string', 'null') then
    return null;
  end if;
  v_wish := coalesce(p_answers ->> 'wish', '');
  -- 줄바꿈 · 탭은 한 칸으로, 보이지 않는 제어 글자는 빼고, 앞뒤 공백을 지운다
  v_wish := btrim(regexp_replace(regexp_replace(v_wish, '[\r\n\t]+', ' ', 'g'), '[[:cntrl:]]', '', 'g'));
  if char_length(v_wish) > 500 then
    return null;
  end if;
  return jsonb_build_object('work', p_answers ->> 'work', 'clients', p_answers ->> 'clients', 'helpful', p_answers ->> 'helpful',
                            'price', p_answers ->> 'price', 'wish', v_wish);
end;
$$;
revoke all on function public.trial_survey_clean(jsonb) from public, anon, authenticated;

-- 안쪽 — 지금 이 사람이 설문을 할 수 있나(까닭 이름 하나)
--   ok · not_customer · off · no_trial · paid · done
create or replace function public.trial_survey_reason(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_user is null or not exists (select 1 from public.os_access a where a.user_id = p_user and a.audience = 'customer') then 'not_customer'
    when exists (select 1 from public.trial_surveys s where s.user_id = p_user) then 'done'
    when coalesce((select c.survey_days from public.billing_config c where c.id = 1), 0) = 0 then 'off'
    when not exists (select 1 from public.ai_entitlements e where e.user_id = p_user and e.plan = 'trial') then 'no_trial'
    when exists (select 1 from public.billing_payments p where p.user_id = p_user and p.status = 'done') then 'paid'
    else 'ok'
  end;
$$;
revoke all on function public.trial_survey_reason(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) 앱(로그인한 사람)
-- ---------------------------------------------------------------------
-- 내 설문 상태 — 할 수 있나 · 몇 일 · 이미 답했으면 언제 · 늘린 기한
create or replace function public.trial_survey_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_reason text;
  s public.trial_surveys;
begin
  if uid is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_reason := public.trial_survey_reason(uid);
  if v_reason = 'not_customer' then
    return jsonb_build_object('available', false, 'reason', v_reason);
  end if;
  select * into s from public.trial_surveys where user_id = uid;
  return jsonb_build_object(
    'available', v_reason = 'ok',
    'reason', v_reason,
    'days', coalesce((select c.survey_days from public.billing_config c where c.id = 1), 0),
    'price', coalesce((select c.price_krw from public.billing_config c where c.id = 1), 0),
    'activeUntil', (select e.active_until from public.ai_entitlements e where e.user_id = uid),
    'doneAt', s.created_at,
    'untilAfter', s.until_after
  );
end;
$$;
revoke all on function public.trial_survey_state() from public, anon;
grant execute on function public.trial_survey_state() to authenticated;

-- 설문 보내기 — 한 번만 · 답 모양 검사 · 무료 기간 N일 더(지금 또는 지금 끝 중 늦은 날부터)
--   두 번 눌러도 한 번(두 번째는 state = already · 기간 그대로)
create or replace function public.trial_survey_submit(p_answers jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_days integer;
  v_clean jsonb;
  e public.ai_entitlements;
  old public.trial_surveys;
  v_until timestamptz;
begin
  if uid is null or not exists (select 1 from public.os_access a where a.user_id = uid and a.audience = 'customer') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- 같은 사람이 동시에 두 번 보내도 한 줄씩(두 번째는 첫 번째 답을 본다)
  perform pg_advisory_xact_lock(hashtext('trial_survey:' || uid::text));
  select * into old from public.trial_surveys where user_id = uid;
  if old.user_id is not null then
    return jsonb_build_object('state', 'already', 'days', old.days, 'activeUntil', old.until_after);
  end if;
  select c.survey_days into v_days from public.billing_config c where c.id = 1;
  if coalesce(v_days, 0) = 0 then
    raise exception 'survey_off' using errcode = '55000';
  end if;
  select * into e from public.ai_entitlements where user_id = uid for update;
  if e.user_id is null or e.plan <> 'trial' then
    raise exception 'no_trial' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.billing_payments p where p.user_id = uid and p.status = 'done') then
    raise exception 'paid' using errcode = '42501';
  end if;
  v_clean := public.trial_survey_clean(p_answers);
  if v_clean is null then
    raise exception 'bad_answers' using errcode = '22023';
  end if;
  v_until := greatest(now(), coalesce(e.active_until, now())) + make_interval(days => v_days);
  update public.ai_entitlements set active_until = v_until, updated_at = now() where user_id = uid;
  insert into public.trial_surveys (user_id, answers, days, until_before, until_after)
  values (uid, v_clean, v_days, e.active_until, v_until);
  return jsonb_build_object('state', 'done', 'days', v_days, 'activeUntil', v_until);
end;
$$;
revoke all on function public.trial_survey_submit(jsonb) from public, anon;
grant execute on function public.trial_survey_submit(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 5) 대표(등급 full) — 설정 › 작업공간 '요금제 · 결제' 칸의 설문 판
-- ---------------------------------------------------------------------
create or replace function public.trial_survey_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.os_access a where a.user_id = uid and a.tier = 'full') then
    return jsonb_build_object('role', 'none');
  end if;
  return jsonb_build_object(
    'role', 'owner',
    'days', coalesce((select c.survey_days from public.billing_config c where c.id = 1), 0),
    'count', (select count(*) from public.trial_surveys),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('email', coalesce(u.email, '(지운 계정)'), 'answers', s.answers, 'days', s.days, 'at', s.created_at, 'untilAfter', s.until_after)
                       order by s.created_at desc)
      from (select * from public.trial_surveys x order by x.created_at desc limit 200) s
      left join auth.users u on u.id = s.user_id
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.trial_survey_admin() from public, anon;
grant execute on function public.trial_survey_admin() to authenticated;

create or replace function public.trial_survey_set_days(p_days integer)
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
  if p_days is null or p_days not between 0 and 30 then
    raise exception 'bad_input' using errcode = '22023';
  end if;
  update public.billing_config set survey_days = p_days, updated_at = now(), updated_by = uid where id = 1;
  return public.trial_survey_admin();
end;
$$;
revoke all on function public.trial_survey_set_days(integer) from public, anon;
grant execute on function public.trial_survey_set_days(integer) to authenticated;

commit;
