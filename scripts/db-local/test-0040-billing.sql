-- D-749 구독 결제(0040) 시험 — 로컬 시험 DB(axqa)에서만. test-0019 · 0024 · 0028 다음에 돈다.
--   대표 O(19…a1 · full) · 내부 팀장 P(19…b1 · pilot) · 외부 고객 C(24…d1 · 작업공간 k='C' · 이용 기간 30일)
--   새 고객 X(40…01 · 작업공간 k='X' · 이용 기간 없음 = 끝난 것과 같음)
\set QUIET 1
\set ON_ERROR_STOP 1
create or replace function qa.rows(q text) returns text language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n::text; end $$;
grant execute on function qa.rows(text) to anon, authenticated;
-- 오류 이름 받기(오류 원문은 화면에 안 나가지만 · 앱이 알아보는 짧은 이름이 맞는지)
create or replace function qa.billing_err() returns text language plpgsql as $$
begin
  update public.operations_clients set company_name = 'X 바꿈' where id = 'x40-a';
  return 'no error';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end $$;
create or replace function qa.bad_secret_err() returns text language plpgsql as $$
begin
  perform public.billing_server_due('틀린-비밀값-0123456789-abcdef', 5);
  return 'no error';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end $$;
grant usage on schema qa to anon;
grant execute on all functions in schema qa to anon, authenticated;
select set_config('request.headers', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- 준비: 새 고객 X(등급 pilot · customer) · 자기 작업공간
insert into auth.users (id, email, raw_user_meta_data) values ('40000000-0000-0000-0000-000000000001', 'x40@x.kr', '{"display_name":"김결제"}') on conflict do nothing;
insert into public.profiles (id, email) values ('40000000-0000-0000-0000-000000000001', 'x40@x.kr') on conflict do nothing;
insert into public.os_access (user_id, tier, note, audience) values ('40000000-0000-0000-0000-000000000001', 'pilot', '시험 40', 'customer') on conflict do nothing;
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.ok('준비: X 작업공간 만들기', $q$insert into qa.ids select 'X', (public.create_workspace('결제 시험 작업공간')).id$q$);
reset role;
select set_config('request.jwt.claim.sub', '', false);

select qa.eq('D1 설치 직후 = 결제 꺼짐 · 읽기만 꺼짐 · 39000 · 기본 · 비밀값 없음',
  (select concat_ws(' ', enabled::text, enforce::text, price_krw, plan_name, (secret_hash is null)::text) from public.billing_config), 'false false 39000 기본 true');
select qa.eq('D2 무료 기간 기본값 = 7일', (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'self_signup_policy' and column_name = 'trial_days'), '7');
select qa.eq('D3 세 표 RLS 켜짐 · 앱 권한 0',
  (select string_agg(relrowsecurity::text, ' ' order by relname) from pg_class where relnamespace = 'public'::regnamespace and relname in ('billing_config', 'billing_customers', 'billing_payments')) || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and table_name like 'billing\_%' and grantee in ('anon', 'authenticated')),
  'true true true 0');
select qa.eq('D4 읽기만 막기 — 고객 자료 표 20개 이상 트리거 · 업체 표 1 · 예전 문 0 · 파일 문 3 · 중앙 성장관리 0 · 구성원 0',
  ((select count(distinct c.relname) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and t.tgname = 'zz_billing_read_only') >= 20)::text || ' ' ||
  (select count(*)::text from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and c.relname = 'operations_clients' and t.tgname = 'zz_billing_read_only') || ' ' ||
  (select count(*)::text from pg_policies where schemaname = 'public' and policyname like 'zz Billing read-only %') || ' ' ||
  (select count(*)::text from pg_policies where schemaname = 'storage' and policyname like 'zz Billing read-only files %') || ' ' ||
  (select count(*)::text from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and c.relname like 'growth\_%' and t.tgname = 'zz_billing_read_only') || ' ' ||
  (select count(*)::text from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and c.relname in ('workspace_members', 'support_messages', 'ui_preferences') and t.tgname = 'zz_billing_read_only'),
  'true 1 0 3 0 0');
-- 0040 뒤에 workspace_id 가 있는 새 표를 만들고 트리거를 빠뜨리면 여기서 걸린다(마이그레이션 전부 넣은 DB)
select qa.eq('D4b workspace_id 가 있는 고객 자료 표 중 읽기만 트리거가 빠진 표 = 없음',
  coalesce((select string_agg(c.table_name, ',' order by c.table_name)
   from information_schema.columns c
   join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
   where c.table_schema = 'public' and c.column_name = 'workspace_id' and c.table_name not like 'growth\_%'
     and c.table_name not in ('workspace_members', 'workspace_invites', 'ui_preferences', 'ai_usage_ledger', 'ai_usage_config', 'ai_entitlements',
       'os_access', 'support_messages', 'workspace_view_grants', 'workspace_view_requests', 'workspace_view_always',
       'customer_intake_routing', 'self_signup_accounts', 'signup_decisions', 'audit_events')
     and not exists (select 1 from pg_trigger t join pg_class k on k.oid = t.tgrelid where k.relnamespace = 'public'::regnamespace and k.relname = c.table_name and t.tgname = 'zz_billing_read_only')), '없음'),
  '없음');

-- ---------- 로그인 안 한 사람 ----------
set role anon;
select qa.no('A1 상태 함수 부를 수 없음', $q$select public.billing_state()$q$);
select qa.no('A2 손님 번호 함수 부를 수 없음', $q$select public.billing_prepare()$q$);
select qa.no('A3 설정 표 읽기 막힘', $q$select count(*) from public.billing_config$q$);
select qa.no('A4 결제 키 표 읽기 막힘', $q$select count(*) from public.billing_customers$q$);
select qa.no('A5 서버 함수 — 비밀값이 없을 때(설정 전) 막힘', $q$select public.billing_server_due('billing-test-secret-0123456789-abc', 5)$q$);
select qa.no('A6 안쪽 함수 부를 수 없음', $q$select public.billing_plan_row('24000000-0000-0000-0000-0000000000d1', 'first')$q$);
select qa.no('A7 대표 설정 바꾸기 막힘', $q$select public.billing_admin_save(true, true, 1000, null)$q$);
reset role;

-- ---------- 내부 팀장 P — 결제와 상관없음 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.eq('P1 팀장 상태 = 결제 대상 아님', public.billing_state()->>'required', 'false');
select qa.no('P2 팀장 손님 번호 막힘', $q$select public.billing_prepare()$q$);
select qa.eq('P3 팀장 대표 설정 = none', public.billing_admin()->>'role', 'none');
select qa.no('P4 팀장 설정 바꾸기 막힘', $q$select public.billing_admin_save(true, true, 1000, null)$q$);
select qa.no('P5 팀장 해지 함수 막힘', $q$select public.billing_set_cancel(true)$q$);
select qa.no('P6 팀장 결제 표 직접 읽기 막힘', $q$select count(*) from public.billing_payments$q$);
reset role;

-- ---------- 고객 C — 결제 꺼져 있을 때 ----------
select set_config('request.jwt.claim.sub', '24000000-0000-0000-0000-0000000000d1', false);
set role authenticated;
select qa.eq('C1 고객 상태 = 대상 · 꺼짐 · 이용 중 · 읽기만 아님 · 카드 없음 · 39000',
  (select concat_ws(' ', s->>'required', s->>'enabled', s->>'active', s->>'locked', s->>'status', s->>'hasCard', s->>'price', s->>'planName') from (select public.billing_state() s) x),
  'true false true false none false 39000 기본');
select qa.no('C2 꺼져 있으면 손님 번호 막힘(billing_off)', $q$select public.billing_prepare()$q$);
select qa.no('C3 결제 키 표 직접 읽기 막힘', $q$select billing_key from public.billing_customers$q$);
select qa.no('C4 설정 표 직접 켜기 막힘', $q$update public.billing_config set enabled = true$q$);
select qa.no('C5 이용 기간 직접 늘리기 막힘', $q$update public.ai_entitlements set active_until = now() + interval '10 years' where user_id = auth.uid()$q$);
select qa.no('C6 결제 기록 직접 넣기 막힘', $q$insert into public.billing_payments (user_id, order_id, kind, amount, status) values (auth.uid(), 'fake-order-1', 'first', 0, 'done')$q$);
reset role;

-- ---------- 대표 O — 켜기 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('O1 대표 설정 = owner · 꺼짐 · 비밀값 없음 · 고객 목록에 C',
  (select concat_ws(' ', s->>'role', s->'config'->>'enabled', s->'config'->>'secretSet', ((s->'customers')::text like '%cust24@x.kr%')::text) from (select public.billing_admin() s) x), 'owner false false true');
select qa.no('O2 요금 50원 막힘', $q$select public.billing_admin_save(true, false, 50, null)$q$);
select qa.no('O3 빈 값 막힘', $q$select public.billing_admin_save(null, false, 39000, null)$q$);
select qa.eq('O4 결제 켜기(읽기만은 꺼진 채) → 그대로', (select concat_ws(' ', s->'config'->>'enabled', s->'config'->>'enforce', s->'config'->>'price') from (select public.billing_admin_save(true, false, 39000, null) s) x), 'true false 39000');
reset role;
-- 서버 비밀값(대표가 SQL Editor 에서 한 번)
update public.billing_config set secret_hash = sha256(convert_to('billing-test-secret-0123456789-abc', 'UTF8')) where id = 1;

-- ---------- 고객 C — 손님 번호 ----------
select set_config('request.jwt.claim.sub', '24000000-0000-0000-0000-0000000000d1', false);
set role authenticated;
select qa.eq('C7 손님 번호 64자 · 이메일', (select concat_ws(' ', length(s->>'customerKey'), s->>'email') from (select public.billing_prepare() s) x), '64 cust24@x.kr');
select qa.eq('C8 다시 불러도 같은 번호', ((public.billing_prepare()->>'customerKey') = (public.billing_prepare()->>'customerKey'))::text, 'true');
reset role;

-- ---------- 서버 — 카드 · 첫 결제 ----------
set role anon;
select qa.no('S1 틀린 비밀값 막힘', $q$select public.billing_server_card('wrong-secret-0123456789-abcdef', '24000000-0000-0000-0000-0000000000d1', 'x', 'bk', '')$q$);
select qa.no('S2 남의 손님 번호로 카드 저장 막힘', $q$select public.billing_server_card('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'not-the-right-customer-key-000000', 'bk_test_1', '신용 4330****1234')$q$);
select qa.no('S3 팀장(고객 아님) 카드 저장 막힘', $q$select public.billing_server_card('billing-test-secret-0123456789-abc', '19000000-0000-0000-0000-0000000000b1', 'x', 'bk', '')$q$);
reset role;
select set_config('qa.ckey', (select customer_key from public.billing_customers where user_id = '24000000-0000-0000-0000-0000000000d1'), false);
select set_config('qa.until1', (select active_until::text from public.ai_entitlements where user_id = '24000000-0000-0000-0000-0000000000d1'), false);
set role anon;
select qa.eq('S4 카드 저장 → 지금 결제 필요(무료 · 첫 결제 전)', public.billing_server_card('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', current_setting('qa.ckey'), 'bk_test_1', '신용 4330****1234')->>'charge', 'true');
select qa.eq('S5 결제 시작 → ok · 39000 · 주문 번호 모양 · 기간 = 지금 기간 끝 + 1달',
  (select concat_ws(' ', s->>'state', s->>'amount', ((s->>'orderId') ~ '^ax[0-9a-f]{16}-[0-9]{12}-f0-[0-9a-f]{6}$')::text,
     (abs(extract(epoch from (s->>'periodStart')::timestamptz - current_setting('qa.until1')::timestamptz)) < 2)::text,
     ((s->>'periodEnd')::timestamptz = (((s->>'periodStart')::timestamptz at time zone 'Asia/Seoul') + interval '1 month') at time zone 'Asia/Seoul')::text, s->>'billingKey')
   from (select public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'first') s) x),
  'ok 39000 true true true bk_test_1');
select qa.eq('S6 같은 결제 다시 시작(두 번 누름) → pending · 토스 안 부름', public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'first')->>'state', 'pending');
reset role;
select set_config('qa.order1', (select order_id from public.billing_payments where user_id = '24000000-0000-0000-0000-0000000000d1' and status = 'pending'), false);
select set_config('qa.end1', (select period_end::text from public.billing_payments where user_id = '24000000-0000-0000-0000-0000000000d1' and status = 'pending'), false);
set role anon;
select qa.eq('S7 결제 끝(성공) → done', public.billing_server_finish('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', current_setting('qa.order1'), true, 'pay_key_1', now(), 'https://receipt.example/1', '')->>'state', 'done');
select qa.eq('S8 같은 끝을 또 보내도 한 번만(done)', public.billing_server_finish('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', current_setting('qa.order1'), true, 'pay_key_1', now(), 'https://receipt.example/1', '')->>'state', 'done');
reset role;
select qa.eq('S9 이용 기간 = 결제 기간 끝(남은 무료 기간 뒤 한 달) · 요금제 basic · 마케팅 포함 · 상태 active',
  (select concat_ws(' ', (e.active_until = current_setting('qa.end1')::timestamptz)::text, e.plan, e.marketing::text, b.status, b.fail_count)
   from public.ai_entitlements e join public.billing_customers b on b.user_id = e.user_id where e.user_id = '24000000-0000-0000-0000-0000000000d1'),
  'true basic true active 0');
set role anon;
select qa.eq('S10 이미 결제한 사람이 또 결제 시작 → not_needed', public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'first')->>'state', 'not_needed');
select qa.eq('S11 카드만 바꾸기 → 결제 필요 없음', public.billing_server_card('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', current_setting('qa.ckey'), 'bk_test_2', '체크 9410****5678')->>'charge', 'false');
select qa.eq('S12 정기 결제 차례 — 아직 아님(0명)', jsonb_array_length(public.billing_server_due('billing-test-secret-0123456789-abc', 10))::text, '0');
reset role;

-- ---------- 고객 C — 내 상태 · 해지 예약 ----------
select set_config('request.jwt.claim.sub', '24000000-0000-0000-0000-0000000000d1', false);
set role authenticated;
select qa.eq('C9 내 상태 = active · 카드 있음 · 새 카드 이름 · 결제 1줄 39000 · 영수증 · 결제 키는 안 보임',
  (select concat_ws(' ', s->>'status', s->>'hasCard', s->>'card', jsonb_array_length(s->'payments'), s->'payments'->0->>'amount', s->'payments'->0->>'receipt', (s::text like '%pay_key_1%')::text, (s::text like '%bk_test%')::text) from (select public.billing_state() s) x),
  'active true 체크 9410****5678 1 39000 https://receipt.example/1 false false');
select qa.eq('C10 해지 예약 → canceled · 이용 기간은 그대로', (select concat_ws(' ', s->>'status', s->>'cancelAtPeriodEnd', s->>'active') from (select public.billing_set_cancel(true) s) x), 'canceled true true');
select qa.eq('C11 해지 취소 → active', (select concat_ws(' ', s->>'status', s->>'cancelAtPeriodEnd') from (select public.billing_set_cancel(false) s) x), 'active false');
reset role;

-- ---------- 정기 결제 — 실패 → 다시 → 성공 ----------
update public.ai_entitlements set active_until = now() + interval '4 days' where user_id = '24000000-0000-0000-0000-0000000000d1';
set role anon;
select qa.eq('R0 기간 끝 4일 전 → 아직 차례 아님(0명 · not_due)', jsonb_array_length(public.billing_server_due('billing-test-secret-0123456789-abc', 10))::text || ' ' || (public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'renew')->>'state'), '0 not_due');
reset role;
update public.ai_entitlements set active_until = now() + interval '2 days' where user_id = '24000000-0000-0000-0000-0000000000d1';
select set_config('qa.until2', (select active_until::text from public.ai_entitlements where user_id = '24000000-0000-0000-0000-0000000000d1'), false);
set role anon;
select qa.eq('R1 기간 끝 2일 전 → 차례 1명(C · 하루 한 번 돌려도 끊기지 않게 3일 전부터)', public.billing_server_due('billing-test-secret-0123456789-abc', 10)::text, '["24000000-0000-0000-0000-0000000000d1"]');
select qa.eq('R2 정기 결제 시작 → ok · 새 주문 번호', (select concat_ws(' ', s->>'state', ((s->>'orderId') <> current_setting('qa.order1'))::text) from (select public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'renew') s) x), 'ok true');
reset role;
select set_config('qa.order2', (select order_id from public.billing_payments where user_id = '24000000-0000-0000-0000-0000000000d1' and status = 'pending'), false);
set role anon;
select qa.eq('R3 카드사 거절 → failed', public.billing_server_finish('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', current_setting('qa.order2'), false, null, null, null, 'REJECT_CARD_COMPANY')->>'state', 'failed');
reset role;
select qa.eq('R4 실패 → past_due · 1번 · 까닭 · 이용 기간 안 늘어남',
  (select concat_ws(' ', b.status, b.fail_count, b.last_error, (e.active_until = current_setting('qa.until2')::timestamptz)::text) from public.billing_customers b join public.ai_entitlements e on e.user_id = b.user_id where b.user_id = '24000000-0000-0000-0000-0000000000d1'),
  'past_due 1 REJECT_CARD_COMPANY true');
set role anon;
select qa.eq('R5a 실패 직후 다시 시작 → not_due(20시간 뒤에 다시) · 차례에서도 빠짐', (public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'renew')->>'state') || ' ' || jsonb_array_length(public.billing_server_due('billing-test-secret-0123456789-abc', 10))::text, 'not_due 0');
reset role;
update public.billing_payments set created_at = now() - interval '21 hours' where order_id = current_setting('qa.order2');
set role anon;
select qa.eq('R5 21시간 뒤 다시 시작 → 실패 횟수가 붙은 새 주문 번호(r1)', (select concat_ws(' ', s->>'state', ((s->>'orderId') ~ '-r1-[0-9a-f]{6}$' and (s->>'orderId') <> current_setting('qa.order2'))::text) from (select public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'renew') s) x), 'ok true');
reset role;
select set_config('qa.order3', (select order_id from public.billing_payments where user_id = '24000000-0000-0000-0000-0000000000d1' and status = 'pending'), false);
set role anon;
select qa.eq('R6 성공 → done', public.billing_server_finish('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', current_setting('qa.order3'), true, 'pay_key_3', now(), 'javascript:alert(1)', '')->>'state', 'done');
reset role;
select qa.eq('R7 active · 실패 0 · 기간 = 예전 끝 + 1달(앞당겨 결제해도 날이 줄지 않음) · 이상한 영수증 주소는 버림',
  (select concat_ws(' ', b.status, b.fail_count, (e.active_until = ((current_setting('qa.until2')::timestamptz at time zone 'Asia/Seoul') + interval '1 month') at time zone 'Asia/Seoul')::text, (select (receipt_url is null)::text from public.billing_payments where order_id = current_setting('qa.order3')))
   from public.billing_customers b join public.ai_entitlements e on e.user_id = b.user_id where b.user_id = '24000000-0000-0000-0000-0000000000d1'),
  'active 0 true true');
select qa.eq('R8 결제 기록 3줄(성공 2 · 실패 1) · 남은 pending 0',
  (select count(*) filter (where status = 'done') || ' ' || count(*) filter (where status = 'failed') || ' ' || count(*) filter (where status = 'pending') from public.billing_payments where user_id = '24000000-0000-0000-0000-0000000000d1'), '2 1 0');
-- 해지 예약한 사람은 정기 결제 차례에서 빠진다
update public.billing_customers set cancel_at_period_end = true, status = 'canceled' where user_id = '24000000-0000-0000-0000-0000000000d1';
update public.ai_entitlements set active_until = now() + interval '10 minutes' where user_id = '24000000-0000-0000-0000-0000000000d1';
set role anon;
select qa.eq('R9 해지 예약 → 차례 0 · 시작해도 not_due', jsonb_array_length(public.billing_server_due('billing-test-secret-0123456789-abc', 10))::text || ' ' || (public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'renew')->>'state'), '0 not_due');
reset role;
-- 해지 예약한 사람의 정기 결제가 '결과 모름' 으로 남으면 — 차례(due)에 다시 올라와 주문 번호로 정리된다
reset role;
insert into public.billing_payments (user_id, order_id, kind, amount, status, period_start, period_end, created_at)
values ('24000000-0000-0000-0000-0000000000d1', 'axtestpending-r9', 'renew', 39000, 'pending', now(), now() + interval '1 month', now() - interval '3 minutes');
set role anon;
select qa.eq('R10 결과 모르는 결제 3분 → 해지 예약이어도 차례 1명 · 시작하면 pending(먼저) · 금액',
  jsonb_array_length(public.billing_server_due('billing-test-secret-0123456789-abc', 10))::text || ' ' ||
  (select concat_ws(' ', s->>'state', s->>'orderId', s->>'amount', ((s->>'ageSeconds')::int >= 120)::text) from (select public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'renew') s) x),
  '1 pending axtestpending-r9 39000 true');
select qa.eq('R11 토스에 주문이 없었음(NOT_FOUND_AFTER_WAIT) → failed · 실패 횟수에 안 넣음',
  (select concat_ws(' ', s->>'state', s->>'counted') from (select public.billing_server_finish('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'axtestpending-r9', false, null, null, null, 'NOT_FOUND_AFTER_WAIT') s) x),
  'failed false');
reset role;
select qa.eq('R12 상태 · 실패 횟수 그대로(canceled 0) · 차례 0',
  (select concat_ws(' ', status, fail_count) from public.billing_customers where user_id = '24000000-0000-0000-0000-0000000000d1') || ' ' ||
  (select jsonb_array_length(public.billing_server_due('billing-test-secret-0123456789-abc', 10))::text), 'canceled 0 0');
update public.billing_customers set cancel_at_period_end = false, status = 'active' where user_id = '24000000-0000-0000-0000-0000000000d1';
update public.ai_entitlements set active_until = now() + interval '30 days' where user_id = '24000000-0000-0000-0000-0000000000d1';
-- 이미 결제한 사람도 '결과 모름' 이 있으면 not_needed 보다 pending 이 먼저(정리돼야 한다)
insert into public.billing_payments (user_id, order_id, kind, amount, status, period_start, period_end, created_at)
values ('24000000-0000-0000-0000-0000000000d1', 'axtestpending-r13', 'first', 39000, 'pending', now(), now() + interval '1 month', now() - interval '5 minutes');
set role anon;
select qa.eq('R13 기간이 남은 사람 · 결과 모르는 첫 결제 → not_needed 대신 pending', public.billing_server_begin('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'first')->>'state', 'pending');
select qa.eq('R14 서버 키 문제(SERVER_CONFIG) → failed · 실패 횟수에 안 넣음', public.billing_server_finish('billing-test-secret-0123456789-abc', '24000000-0000-0000-0000-0000000000d1', 'axtestpending-r13', false, null, null, null, 'SERVER_CONFIG')->>'counted', 'false');
select qa.eq('R15 틀린 비밀값 → 42501 bad_secret(서버가 "준비 중" 으로 알림 · "이 계정은 결제할 수 없어요" 가 아님)', qa.bad_secret_err(), '42501 bad_secret');
reset role;

-- ---------- 읽기만 — X(이용 기간 없음) ----------
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.ok('L1 읽기만 꺼짐(enforce=false) → 기간 없는 X 도 업체 넣기 됨', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'x40-a', v, 'X 업체', '{}' from qa.ids where k = 'X'$q$);
select qa.eq('L2 X 상태 locked = false(꺼짐)', public.billing_state()->>'locked', 'false');
select qa.ok('L2b X 상담 신청 링크 만들기 됨(잠기기 전)', $q$select public.intake_link_save((select v from qa.ids where k = 'X'), 'X 상담 신청')$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('L3 대표가 읽기만 켬', public.billing_admin_save(true, true, 39000, null)->'config'->>'enforce', 'true');
reset role;
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.eq('L4 X 상태 locked = true', public.billing_state()->>'locked', 'true');
select qa.no('L5 X 업체 넣기 막힘', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'x40-b', v, 'X 업체2', '{}' from qa.ids where k = 'X'$q$);
select qa.eq('L6 X 업체 읽기는 됨(1곳)', (select count(*)::text from public.operations_clients where id = 'x40-a'), '1');
select qa.no('L7 X 업체 고치기 → 오류(조용히 0줄이 아님)', $q$update public.operations_clients set company_name = 'X 바꿈' where id = 'x40-a'$q$);
select qa.no('L8 X 업체 지우기 → 오류(조용히 0줄이 아님)', $q$delete from public.operations_clients where id = 'x40-a'$q$);
select qa.eq('L8b 오류는 42501 billing_locked(화면이 사람 말로 바꾼다)',
  qa.billing_err(), '42501 billing_locked');
select qa.eq('L8c 고치기 · 지우기 뒤에도 업체는 그대로', (select company_name from public.operations_clients where id = 'x40-a'), 'X 업체');
select qa.no('L8d 보안 정의 함수로 쓰기도 막힘(상담 신청 링크 제목 고치기)', $q$select public.intake_link_save((select v from qa.ids where k = 'X'), 'X 바꿈')$q$);
select qa.no('L8e 보안 정의 함수로 쓰기도 막힘(상담 신청 주소 새로 만들기)', $q$select public.intake_link_rotate((select v from qa.ids where k = 'X'))$q$);
reset role;
select set_config('qa.xslug', (select slug from public.public_intake_links where workspace_id = (select v from qa.ids where k = 'X') and revoked_at is null), false);
select set_config('request.jwt.claim.sub', '', false); -- 로그인 없는 손님(진짜 PostgREST anon 과 같게)
set role anon;
select qa.eq('L8f 로그인 없는 손님의 상담 신청은 그대로 받음(잠긴 고객도 문의를 잃지 않게)', public.public_intake_submit(current_setting('qa.xslug'), '{"name":"손님","phone":"010-4040-0001","consent":true}'), 'ok');
reset role;
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.no('L9 X 모듈 기록 넣기 막힘', $q$insert into public.module_data (id, workspace_id, module_key, bucket, payload) select 'x40-md', v, 'marketing', 'threads', '{}' from qa.ids where k = 'X'$q$);
select qa.no('L10 X 서류 파일 올리기 막힘', $q$insert into storage.objects (bucket_id, name, owner) select 'client-documents', v::text || '/clients/x40-a/a.pdf', auth.uid() from qa.ids where k = 'X'$q$);
select qa.eq('L11 X 가 아는 잠긴 작업공간 = 자기 것 하나', (select array_length(public.billing_locked_workspaces(), 1)::text), '1');
reset role;
select set_config('request.jwt.claim.sub', '24000000-0000-0000-0000-0000000000d1', false);
set role authenticated;
select qa.ok('L12 이용 중인 고객 C 는 그대로 넣기 됨', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'c40-a', v, 'C 업체', '{}' from qa.ids where k = 'C'$q$);
select qa.ok('L12b 이용 중인 고객 C 는 서류 파일 올리기 됨(L10 이 문 때문에 막힌 것인지 대조)', $q$insert into storage.objects (bucket_id, name, owner) select 'client-documents', v::text || '/clients/c40-a/a.pdf', auth.uid() from qa.ids where k = 'C'$q$);
select qa.eq('L13 C 가 아는 잠긴 작업공간 = 0(남의 것을 알려 주지 않음)', coalesce(array_length(public.billing_locked_workspaces(), 1), 0)::text, '0');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.ok('L14 내부 팀장 P 는 그대로 넣기 됨', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'p40-a', v, 'P 업체', '{}' from qa.ids where k = 'P'$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('L15 대표 O 는 그대로 넣기 됨', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'o40-a', v, 'O 업체', '{}' from qa.ids where k = 'O'$q$);
select qa.eq('L16 대표 목록 — X 상태 none · 기간 없음', (select x->>'status' || ' ' || coalesce(x->>'activeUntil', '없음') from jsonb_array_elements(public.billing_admin()->'customers') x where x->>'email' = 'x40@x.kr'), 'none 없음');
reset role;
-- X 가 결제하면(서버) 바로 다시 쓴다
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.eq('L17 X 손님 번호(잠겨 있어도 결제는 열림)', length(public.billing_prepare()->>'customerKey')::text, '64');
reset role;
select set_config('qa.xkey', (select customer_key from public.billing_customers where user_id = '40000000-0000-0000-0000-000000000001'), false);
set role anon;
select qa.eq('L18 X 카드 → 결제 필요', public.billing_server_card('billing-test-secret-0123456789-abc', '40000000-0000-0000-0000-000000000001', current_setting('qa.xkey'), 'bk_x_1', '신용 5310****0001')->>'charge', 'true');
select qa.eq('L19 X 결제 시작 → 지금부터 한 달', (select concat_ws(' ', s->>'state', (abs(extract(epoch from (s->>'periodStart')::timestamptz - now())) < 5)::text) from (select public.billing_server_begin('billing-test-secret-0123456789-abc', '40000000-0000-0000-0000-000000000001', 'first') s) x), 'ok true');
reset role;
select set_config('qa.xorder', (select order_id from public.billing_payments where user_id = '40000000-0000-0000-0000-000000000001' and status = 'pending'), false);
set role anon;
select qa.eq('L20 X 결제 성공', public.billing_server_finish('billing-test-secret-0123456789-abc', '40000000-0000-0000-0000-000000000001', current_setting('qa.xorder'), true, 'pay_x', now(), 'https://receipt.example/x', '')->>'state', 'done');
reset role;
select set_config('request.jwt.claim.sub', '40000000-0000-0000-0000-000000000001', false);
set role authenticated;
select qa.eq('L21 결제 뒤 locked = false · active', (select concat_ws(' ', s->>'locked', s->>'active', s->>'plan') from (select public.billing_state() s) x), 'false true basic');
select qa.ok('L22 결제 뒤 업체 넣기 다시 됨', $q$insert into public.operations_clients (id, workspace_id, company_name, payload) select 'x40-c', v, 'X 업체3', '{}' from qa.ids where k = 'X'$q$);
reset role;
-- 결제를 끄면(대표) 서버 결제 · 정기 결제도 멈춘다
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('L23 대표가 결제 · 읽기만 끔', (select concat_ws(' ', s->'config'->>'enabled', s->'config'->>'enforce') from (select public.billing_admin_save(false, false, 39000, null) s) x), 'false false');
select qa.eq('L23b 결제가 꺼진 채 읽기만만 켜기 → 읽기만도 꺼진 채(결제할 길 없이 잠그지 않음)', (select concat_ws(' ', s->'config'->>'enabled', s->'config'->>'enforce') from (select public.billing_admin_save(false, true, 39000, null) s) x), 'false false');
reset role;
set role anon;
select qa.no('L24 결제 꺼짐 → 서버 결제 시작 막힘', $q$select public.billing_server_begin('billing-test-secret-0123456789-abc', '40000000-0000-0000-0000-000000000001', 'renew')$q$);
select qa.eq('L25 결제 꺼짐 → 정기 결제 차례 0', public.billing_server_due('billing-test-secret-0123456789-abc', 10)::text, '[]');
reset role;

-- 뒷정리(다른 시험이 설치 직후 값을 기대한다)
update public.billing_config set enabled = false, enforce = false, price_krw = 39000, monthly_units = null, secret_hash = null, updated_by = null where id = 1;
select set_config('request.jwt.claim.sub', '', false);
