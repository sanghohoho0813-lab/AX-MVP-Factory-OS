-- D-750 무료 기간 설문(0041) 시험 — 로컬 시험 DB(axqa)에서만. test-0040 다음에 돈다.
--   대표 O(19…a1 · full) · 내부 팀장 P(19…b1 · pilot) · 결제한 고객 X(40…01 — test-0040 에서 결제함)
--   새 무료 기간 고객 Y(41…01 · 2일 남음) · 기간이 끝난 무료 고객 Z(41…02) · AI 권한 줄이 없는 고객 W(41…03)
\set QUIET 1
\set ON_ERROR_STOP 1
grant usage on schema qa to anon;
grant execute on all functions in schema qa to anon, authenticated;
select set_config('request.headers', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- 준비: Y · Z · W(구독 고객) — Y · Z 는 무료 기간(plan trial) 줄 · W 는 줄 없음
insert into auth.users (id, email, raw_user_meta_data) values
  ('41000000-0000-0000-0000-000000000001', 'y41@x.kr', '{"display_name":"이설문"}'),
  ('41000000-0000-0000-0000-000000000002', 'z41@x.kr', '{"display_name":"박끝남"}'),
  ('41000000-0000-0000-0000-000000000003', 'w41@x.kr', '{}') on conflict do nothing;
insert into public.profiles (id, email) values
  ('41000000-0000-0000-0000-000000000001', 'y41@x.kr'),
  ('41000000-0000-0000-0000-000000000002', 'z41@x.kr'),
  ('41000000-0000-0000-0000-000000000003', 'w41@x.kr') on conflict do nothing;
insert into public.os_access (user_id, tier, note, audience) values
  ('41000000-0000-0000-0000-000000000001', 'pilot', '시험 41', 'customer'),
  ('41000000-0000-0000-0000-000000000002', 'pilot', '시험 41', 'customer'),
  ('41000000-0000-0000-0000-000000000003', 'pilot', '시험 41', 'customer') on conflict do nothing;
insert into public.ai_entitlements (user_id, kind, plan, marketing, monthly_units, active_until, note) values
  ('41000000-0000-0000-0000-000000000001', 'customer', 'trial', true, 100, now() + interval '2 days', '시험 41'),
  ('41000000-0000-0000-0000-000000000002', 'customer', 'trial', true, 100, now() - interval '1 day', '시험 41')
on conflict (user_id) do update set plan = excluded.plan, active_until = excluded.active_until;
select set_config('qa.y_until0', (select active_until::text from public.ai_entitlements where user_id = '41000000-0000-0000-0000-000000000001'), false);
select set_config('request.jwt.claim.sub', '41000000-0000-0000-0000-000000000002', false);
set role authenticated;
select qa.ok('준비: Z 작업공간 만들기', $q$insert into qa.ids select 'Z', (public.create_workspace('설문 시험 작업공간')).id$q$);
reset role;
select set_config('request.jwt.claim.sub', '', false);

select qa.eq('D1 설치 직후 — 설문으로 늘려 줄 날 7일 · 설문 표 RLS 켜짐 · 앱 권한 0 · 읽기만 트리거 대상 아님(작업공간 칸 없음)',
  (select survey_days::text from public.billing_config where id = 1) || ' ' ||
  (select relrowsecurity::text from pg_class where relnamespace = 'public'::regnamespace and relname = 'trial_surveys') || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and table_name = 'trial_surveys' and grantee in ('anon', 'authenticated')) || ' ' ||
  (select count(*)::text from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'trial_surveys' and t.tgname = 'zz_billing_read_only'),
  '7 true 0 0');

-- ---------- 로그인 안 한 사람 ----------
set role anon;
select qa.no('A1 설문 상태 부를 수 없음', $q$select public.trial_survey_state()$q$);
select qa.no('A2 설문 보내기 부를 수 없음', $q$select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients","price":"ok"}')$q$);
select qa.no('A3 대표 설문 판 부를 수 없음', $q$select public.trial_survey_admin()$q$);
select qa.no('A4 설문 표 읽기 막힘', $q$select count(*) from public.trial_surveys$q$);
select qa.no('A5 안쪽 함수(답 검사) 부를 수 없음', $q$select public.trial_survey_clean('{}')$q$);
reset role;

-- ---------- 내부 팀장 P — 설문 대상 아님 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.eq('P1 팀장 상태 = 대상 아님(not_customer)', (select concat_ws(' ', s->>'available', s->>'reason') from (select public.trial_survey_state() s) x), 'false not_customer');
select qa.no('P2 팀장 설문 보내기 막힘', $q$select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients","price":"ok"}')$q$);
select qa.eq('P3 팀장 대표 설문 판 = none', public.trial_survey_admin()->>'role', 'none');
select qa.no('P4 팀장 날 수 바꾸기 막힘', $q$select public.trial_survey_set_days(30)$q$);
select qa.no('P5 팀장 설문 표 직접 읽기 막힘', $q$select count(*) from public.trial_surveys$q$);
select qa.no('P6 안쪽 함수(대상 판단) 부를 수 없음', $q$select public.trial_survey_reason(auth.uid())$q$);
reset role;

-- ---------- 대표 O — 끄기 → 고객이 못 함 → 다시 켜기 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('O1 대표 설문 판 — owner · 7일 · 답 0', (select concat_ws(' ', s->>'role', s->>'days', s->>'count') from (select public.trial_survey_admin() s) x), 'owner 7 0');
select qa.no('O2 날 수 31 은 막힘', $q$select public.trial_survey_set_days(31)$q$);
select qa.eq('O3 0 으로 끔', public.trial_survey_set_days(0)->>'days', '0');
reset role;
select set_config('request.jwt.claim.sub', '41000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.eq('Y0 꺼져 있으면 Y 도 못 함(off)', (select concat_ws(' ', s->>'available', s->>'reason') from (select public.trial_survey_state() s) x), 'false off');
select qa.no('Y0b 꺼져 있으면 보내기 막힘(survey_off)', $q$select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients","price":"ok"}')$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('O4 다시 7일로 켬', public.trial_survey_set_days(7)->>'days', '7');
reset role;

-- ---------- 고객 Y — 무료 기간 2일 남음 ----------
select set_config('request.jwt.claim.sub', '41000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.eq('Y1 상태 = 할 수 있음 · ok · 7일 · 월 39000 · 아직 안 함',
  (select concat_ws(' ', s->>'available', s->>'reason', s->>'days', s->>'price', coalesce(s->>'doneAt', '없음')) from (select public.trial_survey_state() s) x), 'true ok 7 39000 없음');
select qa.no('Y2 질문 하나 빠짐 → 막힘', $q$select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients"}')$q$);
select qa.no('Y3 정해지지 않은 값 → 막힘', $q$select public.trial_survey_submit('{"work":"hacker","clients":"lt5","helpful":"clients","price":"ok"}')$q$);
select qa.no('Y4 자유 글 501자 → 막힘', $q$select public.trial_survey_submit(jsonb_build_object('work','tax','clients','lt5','helpful','clients','price','ok','wish', repeat('가', 501)))$q$);
select qa.no('Y5 자유 글이 글자가 아님 → 막힘', $q$select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients","price":"ok","wish":123}')$q$);
select qa.no('Y6 배열 → 막힘', $q$select public.trial_survey_submit('[1,2]')$q$);
select qa.eq('Y7 바른 답 → done · 7일 · 기간 = 예전 끝 + 7일(지금보다 늦은 쪽에서)',
  (select concat_ws(' ', s->>'state', s->>'days', (abs(extract(epoch from (s->>'activeUntil')::timestamptz - (current_setting('qa.y_until0')::timestamptz + interval '7 days'))) < 2)::text)
   from (select public.trial_survey_submit(jsonb_build_object('work','consulting','clients','5to20','helpful','assistant','price','pricey','wish', E'  대표님께\n\t카톡 알림도 있으면 ' || chr(7) || '좋겠어요  ', 'extra', '버려질 칸')) s) x),
  'done 7 true');
select qa.eq('Y8 두 번 보내도 한 번(already) · 기간 그대로',
  (select concat_ws(' ', s->>'state', (abs(extract(epoch from (s->>'activeUntil')::timestamptz - (current_setting('qa.y_until0')::timestamptz + interval '7 days'))) < 2)::text)
   from (select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients","price":"ok"}') s) x),
  'already true');
select qa.eq('Y9 상태 = 이미 답함(done) · 할 수 없음 · 답한 때 · 늘린 기한',
  (select concat_ws(' ', s->>'available', s->>'reason', (s->>'doneAt' is not null)::text, (s->>'untilAfter' is not null)::text) from (select public.trial_survey_state() s) x), 'false done true true');
select qa.no('Y10 Y 가 설문 표 직접 읽기 막힘(함수로만)', $q$select count(*) from public.trial_surveys$q$);
select qa.no('Y11 Y 가 대표 날 수 바꾸기 막힘', $q$select public.trial_survey_set_days(30)$q$);
select qa.eq('Y12 Y 의 대표 설문 판 = none', public.trial_survey_admin()->>'role', 'none');
reset role;
select qa.eq('Y13 저장된 답 — 줄바꿈 · 제어 글자 정리 · 정해진 칸만(extra 버림) · 늘리기 전 기한 · 늘린 날',
  (select concat_ws(' | ', answers->>'work', answers->>'wish', (answers ? 'extra')::text, (until_before = current_setting('qa.y_until0')::timestamptz)::text, days) from public.trial_surveys where user_id = '41000000-0000-0000-0000-000000000001'),
  'consulting | 대표님께 카톡 알림도 있으면 좋겠어요 | false | true | 7');
select qa.eq('Y14 이용 기간(ai_entitlements) = 늘린 기한 · 요금제는 trial 그대로',
  (select concat_ws(' ', (e.active_until = s.until_after)::text, e.plan) from public.ai_entitlements e join public.trial_surveys s on s.user_id = e.user_id where e.user_id = '41000000-0000-0000-0000-000000000001'),
  'true trial');

-- ---------- 결제한 고객 · 무료 기간 줄 없는 고객 ----------
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.eq('X1 결제해서 요금제가 바뀐 X = no_trial', public.trial_survey_state()->>'reason', 'no_trial');
reset role;
-- 결제는 했는데 요금제 이름만 trial 로 남은 경우(대표가 손으로 바꾼 때 같은) — 결제 기록으로 막는다
update public.ai_entitlements set plan = 'trial' where user_id = '40000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.eq('X2 결제 기록이 있으면 paid', public.trial_survey_state()->>'reason', 'paid');
select qa.no('X3 결제한 사람 보내기 막힘(paid)', $q$select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients","price":"ok"}')$q$);
reset role;
update public.ai_entitlements set plan = 'basic' where user_id = '40000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '41000000-0000-0000-0000-000000000003', false);
set role authenticated;
select qa.eq('W1 AI 권한 줄이 없는 고객 = no_trial', public.trial_survey_state()->>'reason', 'no_trial');
select qa.no('W2 보내기 막힘(no_trial)', $q$select public.trial_survey_submit('{"work":"tax","clients":"lt5","helpful":"clients","price":"ok"}')$q$);
reset role;

-- ---------- 기간이 끝나 읽기만이 된 고객 Z — 설문에 답하면 바로 풀림 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('Z0 대표가 결제 받기 · 읽기만 켬', (select concat_ws(' ', s->'config'->>'enabled', s->'config'->>'enforce') from (select public.billing_admin_save(true, true, 39000, null) s) x), 'true true');
reset role;
select set_config('request.jwt.claim.sub', '41000000-0000-0000-0000-000000000002', false);
set role authenticated;
select qa.eq('Z1 Z 는 잠김 · 설문은 할 수 있음', public.billing_state()->>'locked' || ' ' || (public.trial_survey_state()->>'reason'), 'true ok');
select qa.no('Z2 잠긴 Z 업체 넣기 막힘', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'z41-a', v, 'Z 업체', '{}' from qa.ids where k = 'Z'$q$);
select qa.eq('Z3 잠긴 채 설문 보내기 → done · 기간 = 지금 + 7일(끝난 날이 아니라 지금부터)',
  (select concat_ws(' ', s->>'state', (abs(extract(epoch from (s->>'activeUntil')::timestamptz - (now() + interval '7 days'))) < 5)::text)
   from (select public.trial_survey_submit('{"work":"insurance","clients":"lt5","helpful":"unsure","price":"more","wish":""}') s) x),
  'done true');
select qa.eq('Z4 바로 풀림(locked false · active)', (select concat_ws(' ', s->>'locked', s->>'active') from (select public.billing_state() s) x), 'false true');
select qa.ok('Z5 풀린 뒤 업체 넣기 됨', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'z41-b', v, 'Z 업체', '{}' from qa.ids where k = 'Z'$q$);
reset role;

-- ---------- 대표 설문 판 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('O5 대표 설문 판 — 답 2 · 최신이 위(z41) · 답 · 늘린 날 · 업체 자료 0',
  (select concat_ws(' ', s->>'count', s->'items'->0->>'email', s->'items'->0->'answers'->>'work', s->'items'->1->>'email', s->'items'->1->'answers'->>'price', s->'items'->1->>'days',
                    (s::text like '%Z 업체%')::text, (s::text like '%workspace%')::text)
   from (select public.trial_survey_admin() s) x),
  '2 z41@x.kr insurance y41@x.kr pricey 7 false false');
select qa.eq('O6 결제 받기 · 읽기만 다시 끔', (select concat_ws(' ', s->'config'->>'enabled', s->'config'->>'enforce') from (select public.billing_admin_save(false, false, 39000, null) s) x), 'false false');
reset role;

-- 뒷정리(다른 시험이 설치 직후 값을 기대한다)
update public.billing_config set enabled = false, enforce = false, survey_days = 7, updated_by = null where id = 1;
select set_config('request.jwt.claim.sub', '', false);
