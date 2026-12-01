-- 중앙 성장관리 2단계(0038) 시험 — 로컬 시험 DB(axqa)에서만. test-0037 다음에 돈다. 운영 DB 에는 절대 실행하지 않는다.
--   대표 O(19…a1 · 성장관리 권한 · 업체 A · B · C) · 내부 팀장 P(19…b1 · 권한 없음) · 로그인 안 한 사람(anon = 고객사 AX 서버)
--   AX 사용자: A사 대표(rep-a-0001) · A사 담당자(mgr-a-0001) · A사 직원(emp-a-0001 · 등록 안 됨) · A사의 고객 계정(cust-a-0001 · 등록 안 됨) · B사 대표(rep-b-0001)
--   홈페이지 계정: A사 두 계정(38…a1 · 38…a2) · B사 한 계정(38…b1)
\set QUIET 1
\set ON_ERROR_STOP 1
reset role;
-- 0039 를 넣은 DB — 자동 공개 관문을 재려고 '대표가 승인 뒤 SQL 로 자동 공개를 켠' 상태(기본 꺼짐은 test-0039 가 잰다)
update public.growth_engine_config set auto_publish = true, paused = false where id = 1;
select set_config('request.jwt.claim.sub', '', false);

create table if not exists qa.g38 (k text primary key, v text);
truncate qa.g38;
grant all on qa.g38 to anon, authenticated;
-- 막힌 까닭까지 맞춰 보는 도우미(막혀야 하고 · 오류 글에 want 가 있어야 PASS)
create or replace function qa.err(label text, q text, want text) returns void language plpgsql as $$
begin execute q; raise notice 'FAIL  % — 막혀야 하는데 통과', label;
exception when others then
  if position(want in sqlerrm) > 0 then raise notice 'PASS  % (막힘: %)', label, sqlerrm;
  else raise notice 'FAIL  % — 다른 까닭으로 막힘: % (기대 %)', label, sqlerrm, want; end if;
end $$;
-- 오늘(한국 시각) — 서버 관문이 쓰는 날과 같게(UTC 날짜와 하루 어긋나는 시간대가 있다)
create or replace function qa.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;
grant execute on all functions in schema qa to anon, authenticated;

insert into auth.users (id, email) values
  ('38000000-0000-0000-0000-0000000000a1', 'a1@cust38.kr'),
  ('38000000-0000-0000-0000-0000000000a2', 'a2@cust38.kr'),
  ('38000000-0000-0000-0000-0000000000b1', 'b1@cust38.kr') on conflict do nothing;
insert into public.profiles (id, email) values
  ('38000000-0000-0000-0000-0000000000a1', 'a1@cust38.kr'),
  ('38000000-0000-0000-0000-0000000000a2', 'a2@cust38.kr'),
  ('38000000-0000-0000-0000-0000000000b1', 'b1@cust38.kr') on conflict (id) do update set email = excluded.email;

do $$ begin
  set local session_replication_role = replica;
  delete from public.growth_item_views; delete from public.growth_service_prefs; delete from public.growth_portal_access; delete from public.growth_install_users;
  delete from public.growth_consultation_events; delete from public.growth_consultations; delete from public.growth_connect_reads;
  delete from public.growth_install_secrets; delete from public.growth_installations; delete from public.growth_item_events; delete from public.growth_items;
  delete from public.grant_notice_versions; delete from public.grant_notices; delete from public.grant_collect_runs;
  delete from public.growth_rule_status; delete from public.customer_events where source_type = 'growth_connect';
  delete from public.portal_client_links where operations_client_id in ('g38-a', 'g38-b', 'g38-c');
  update public.growth_source_registry set scope = 'partial', verified_by = null, verified_at = null, review_due = qa.today() + 30 where scope = 'full';
end $$;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g38-a', v, '(주)에이삼팔', '{}' from qa.ids where k = 'O' on conflict (id) do nothing;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g38-b', v, '비삼팔(주)', '{}' from qa.ids where k = 'O' on conflict (id) do nothing;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g38-c', v, '씨삼팔', '{}' from qa.ids where k = 'O' on conflict (id) do nothing;
insert into public.user_capabilities (user_id, capability, note) values ('19000000-0000-0000-0000-0000000000a1', 'can_manage_growth_network', 'qa') on conflict do nothing;
with x as (insert into public.portal_client_links (workspace_id, operations_client_id, profile_id) select v, 'g38-a', '38000000-0000-0000-0000-0000000000a1' from qa.ids where k = 'O' returning id) insert into qa.g38 select 'linkA1', id::text from x;
with x as (insert into public.portal_client_links (workspace_id, operations_client_id, profile_id) select v, 'g38-a', '38000000-0000-0000-0000-0000000000a2' from qa.ids where k = 'O' returning id) insert into qa.g38 select 'linkA2', id::text from x;
with x as (insert into public.portal_client_links (workspace_id, operations_client_id, profile_id) select v, 'g38-b', '38000000-0000-0000-0000-0000000000b1' from qa.ids where k = 'O' returning id) insert into qa.g38 select 'linkB1', id::text from x;
-- 공고(수집기가 넣은 모양 그대로 — 제목으로 정정 · 취소를 알아보는지)
insert into public.grant_notices (source, source_id, title, apply_start, apply_end, url, content_hash) values
  ('bizinfo', 'PBLN_38_OPEN', '2027 지역 AX 전환 지원', qa.today() - 5, qa.today() + 40, 'https://www.bizinfo.go.kr/o', md5('o')),
  ('bizinfo', 'PBLN_38_FIX', '[정정공고] 2027 스마트공장 보급', qa.today() - 5, qa.today() + 40, 'https://www.bizinfo.go.kr/f', md5('f')),
  ('bizinfo', 'PBLN_38_CXL', '2027 혁신바우처 모집 공고 취소 안내', qa.today() - 5, qa.today() + 40, 'https://www.bizinfo.go.kr/c', md5('c')),
  ('bizinfo', 'PBLN_38_END', '2026 교육 · 멘토링 지원', qa.today() - 60, qa.today() - 1, 'https://www.bizinfo.go.kr/e', md5('e')),
  ('bizinfo', 'PBLN_38_TWO', '2027 시설 · 장비 지원', qa.today() - 5, qa.today() + 20, 'https://www.bizinfo.go.kr/t', md5('t'));
insert into qa.g38 select 'n' || substr(source_id, 9), id::text from public.grant_notices where source_id like 'PBLN_38_%';

-- ---------- A. 구조 ----------
select qa.eq('A1 새 표 7개 RLS 켜짐 · anon 권한 0 · 앱 계정 쓰기 0',
  (select count(*) filter (where c.relrowsecurity)::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in
     ('growth_service_registry','growth_source_registry','growth_service_prefs','growth_item_views','growth_install_users','growth_portal_access','growth_practice_params')) || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and table_name in
     ('growth_service_registry','growth_source_registry','growth_service_prefs','growth_item_views','growth_install_users','growth_portal_access','growth_practice_params')) || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT','UPDATE','DELETE') and table_name in
     ('growth_service_registry','growth_source_registry','growth_service_prefs','growth_item_views','growth_install_users','growth_portal_access','growth_practice_params')), '7 0 0');
select qa.eq('A2 서비스 등록부 120 · 전문가 전용 5 · 법정 의무 8 · 자동 공개 가능 69 · 출처 18',
  (select count(*)::text from public.growth_service_registry) || ' ' || (select count(*) filter (where expert_only)::text from public.growth_service_registry) || ' ' ||
  (select count(*) filter (where obligation)::text from public.growth_service_registry) || ' ' || (select count(*) filter (where publication = 'PUBLIC_AUTO')::text from public.growth_service_registry) || ' ' ||
  (select count(*)::text from public.growth_source_registry where source_kind = 'official' and source_id <= 'L18'), '120 5 8 69 18');
select qa.eq('A3 0037 전문가 전용 목록과 등록부가 같음', (select string_agg(service_id, ',' order by service_id) from public.growth_service_registry where expert_only), 'RISK08,SITE07,VALUE06,VALUE07,VALUE08');
select qa.eq('A4 새 내부 함수는 앱 계정도 못 부름(관문 · 목록 · 상담 · 사용자 확인 · 정리)',
  (select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('growth_rule_stopped','growth_sources_full','growth_items_for','growth_mark_seen','growth_consult_create','growth_connect_user','growth_portal_link',
                       'growth_items_sweep_core','growth_service_pref_apply','growth_item_notice_ok','growth_connect_exchange_core','growth_service_muted')
     and has_function_privilege('authenticated', p.oid, 'execute')), null);

-- ---------- B. 규칙 관문(서비스 · 출처 등록부 · 전문가 검증 · 법령 기간 · 다시 볼 날) ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.err('B1 없는 서비스 번호 검증 막힘', $q$select public.growth_rule_verify('ZZZ99', '1.0.0', '{L04}', qa.today() - 1, null, qa.today() + 30)$q$, '등록되지 않은 서비스');
select qa.err('B2 없는 서비스 번호 켜기 막힘', $q$select public.growth_rule_set_status('GOV99', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L08}', '')$q$, '등록되지 않은 서비스');
select qa.err('B3 임의 출처 번호(L99) 검증 막힘', $q$select public.growth_rule_verify('CERT02', '1.0.0', '{L04,L99}', qa.today() - 1, null, qa.today() + 30)$q$, '등록된 공식 출처');
select qa.err('B4 공개 정책 바꿔치기(FIN01 을 PUBLIC_AUTO 로) 막힘', $q$select public.growth_rule_set_status('FIN01', 'REVIEW_REQUIRED', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L15}', '')$q$, '공개 정책');
select qa.err('B5 전문가 검증 없이 켜기 막힘', $q$select public.growth_rule_set_status('CERT02', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L04}', '')$q$, '전문가 검증');
select qa.ok('B6 전문가 검증 기록(출처 L04 · 법령 시행 중 · 다시 볼 날)', $q$select public.growth_rule_verify('CERT02', '1.0.0', '{L04}', qa.today() - 100, null, qa.today() + 30, true, '시험')$q$);
select qa.eq('B7 검증만으로는 켜지지 않음(REVIEW_REQUIRED · 막는 까닭 = 켜짐 전 · 출처 일부 확인)', (select status from public.growth_rule_status where service_id = 'CERT02') || ' ' ||
  (select (x->>'live') || ' ' || (x->>'blocks') from jsonb_array_elements(public.growth_rule_gates('{CERT02}')) x), 'REVIEW_REQUIRED false ["not_active", "source_not_full"]');
select qa.err('B8 출처가 전문 검증(full) 전이면 켜기 막힘(L04 = 일부 확인)', $q$select public.growth_rule_set_status('CERT02', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L04}', '')$q$, '전문 검증');
select qa.ok('B9 출처 L04 전문 검증(사람 · 때 기록)', $q$select public.growth_source_set('L04', 'full', qa.today() + 30, '시험 — 운영규정 전문 확인')$q$);
select qa.err('B10 다른 판(1.1.0)으로 켜기 막힘 — 같은 판 검증 필요', $q$select public.growth_rule_set_status('CERT02', 'ACTIVE', 'PUBLIC_AUTO', '1.1.0', qa.today() + 30, '{L04}', '')$q$, '같은 판');
select qa.ok('B11 같은 판 · full 출처 · 법령 시행 중 → 켜짐', $q$select public.growth_rule_set_status('CERT02', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L04}', '시험 켜기')$q$);
select qa.eq('B12 live = true · 검증한 사람 = 대표 · 전문가 검증 기록 있음', (select x->>'live' from jsonb_array_elements(public.growth_rule_gates('{CERT02}')) x) || ' ' ||
  (select (verified_by = '19000000-0000-0000-0000-0000000000a1' and expert_verified_by = '19000000-0000-0000-0000-0000000000a1' and expert_verified_version = '1.0.0')::text from public.growth_rule_status where service_id = 'CERT02'), 'true true');
select qa.err('B13 법령 시행 전(시작일 내일)이면 켜기 막힘', $q$select public.growth_rule_verify('CERT03', '1.0.0', '{L03}', qa.today() + 1, null, qa.today() + 30), public.growth_source_set('L03', 'full', qa.today() + 30), public.growth_rule_set_status('CERT03', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L03}', '')$q$, '법령 시행 기간');
select qa.err('B14 전문가 전용(VALUE06) 검증 막힘', $q$select public.growth_rule_verify('VALUE06', '1.0.0', '{L01}', qa.today() - 1, null, qa.today() + 30)$q$, '전문가 전용');
select qa.err('B15 전문가 전용이 아닌 서비스를 EXPERT_ONLY 상태로 막힘', $q$select public.growth_rule_set_status('GOV02', 'EXPERT_ONLY', 'PUBLIC_AUTO', '1.0.0', null, '{}', '')$q$, '전문가 전용 서비스가 아닙니다');
select qa.err('B16 출처 다시 볼 날 400일 넘게 막힘', $q$select public.growth_source_set('L08', 'full', qa.today() + 401)$q$, '400일');
reset role;
select qa.no('B17 표에 직접 ACTIVE(전문가 검증 없이) — 검사 제약이 막음', $q$update public.growth_rule_status set status = 'ACTIVE', expert_verified_at = null where service_id = 'CERT02'$q$);
-- 시간이 지난 경우를 표에서 흉내(관리자) — 관문이 늘 다시 본다
update public.growth_source_registry set review_due = qa.today() - 1 where source_id = 'L04';
select qa.eq('B18 출처 다시 볼 날 지남 → live false · 까닭 source_overdue', public.growth_rule_live('CERT02')::text || ' ' || array_to_string(public.growth_rule_blocks('CERT02'), ','), 'false source_overdue');
update public.growth_source_registry set review_due = qa.today() + 30 where source_id = 'L04';
update public.growth_rule_status set review_due = qa.today() - 1 where service_id = 'CERT02';
select qa.eq('B19 규칙 다시 볼 날 지남 → live false · 까닭 review_overdue', public.growth_rule_live('CERT02')::text || ' ' || array_to_string(public.growth_rule_blocks('CERT02'), ','), 'false review_overdue');
update public.growth_rule_status set review_due = qa.today() + 30, legal_to = qa.today() - 1, legal_from = qa.today() - 100 where service_id = 'CERT02';
select qa.eq('B20 법령 적용 끝(legal_to 어제) → live false · 까닭 legal_ended · 멈춤으로 봄', public.growth_rule_live('CERT02')::text || ' ' || array_to_string(public.growth_rule_blocks('CERT02'), ',') || ' ' || public.growth_rule_stopped('CERT02')::text, 'false legal_ended true');
update public.growth_rule_status set legal_to = null where service_id = 'CERT02';
update public.growth_source_registry set scope = 'partial', verified_by = null, verified_at = null where source_id = 'L04';
select qa.eq('B21 출처를 일부 확인으로 내림 → live false · 까닭 source_not_full', public.growth_rule_live('CERT02')::text || ' ' || array_to_string(public.growth_rule_blocks('CERT02'), ','), 'false source_not_full');
update public.growth_source_registry set scope = 'full', verified_by = '19000000-0000-0000-0000-0000000000a1', verified_at = now() where source_id = 'L04';
select qa.eq('B22 되돌리면 다시 live true · 까닭 0', public.growth_rule_live('CERT02')::text || ' ' || cardinality(public.growth_rule_blocks('CERT02'))::text, 'true 0');
select qa.eq('B22b 등록 안 된 번호 · 보험 · 전문가 전용 · 승인 필요 서비스의 까닭', array_to_string(public.growth_rule_blocks('ZZZ99'), ',') || ' | ' || array_to_string(public.growth_rule_blocks('RISK08'), ',') || ' | ' ||
  array_to_string(public.growth_rule_blocks('FIN01'), ','),
  'unknown_service | insurance,expert_only,not_active,not_expert_verified,no_review_due,legal_not_started,no_official_source | not_public_auto,not_active,not_expert_verified,no_review_due,legal_not_started,no_official_source');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('B23 새 판 1.1.0 검증 → 켜짐이 내려감(새 판은 다시 켜야)', $q$select public.growth_rule_verify('CERT02', '1.1.0', '{L04}', qa.today() - 100, null, qa.today() + 30)$q$);
select qa.eq('B24 판 바뀜 → REVIEW_REQUIRED · live false', (select status from public.growth_rule_status where service_id = 'CERT02') || ' ' || (select x->>'live' from jsonb_array_elements(public.growth_rule_gates('{CERT02}')) x), 'REVIEW_REQUIRED false');
select qa.ok('B25 1.1.0 으로 다시 켬', $q$select public.growth_rule_set_status('CERT02', 'ACTIVE', 'PUBLIC_AUTO', '1.1.0', qa.today() + 30, '{L04}', '')$q$);
-- GOV02 · GOV03 · GOV06: 기업마당 공고(출처 L08) — 회사 필수 자격은 공고마다 확인(필요)
select qa.ok('B26 L08 full · GOV02 검증 · 켜기', $q$select public.growth_source_set('L08', 'full', qa.today() + 30), public.growth_rule_verify('GOV02', '1.0.0', '{L08}', qa.today() - 30, null, qa.today() + 30, true, ''), public.growth_rule_set_status('GOV02', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L08}', '')$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.err('B27 권한 없는 팀장 — 출처 검증 막힘', $q$select public.growth_source_set('L01', 'full', qa.today() + 30)$q$, 'not allowed');
select qa.err('B28 권한 없는 팀장 — 규칙 검증 막힘', $q$select public.growth_rule_verify('CERT01', '1.0.0', '{L01}', qa.today() - 1, null, qa.today() + 30)$q$, 'not allowed');
select qa.eq('B29 권한 없는 팀장 — 등록부 · 실무 기준값 표 0줄', (select count(*)::text from public.growth_service_registry) || ' ' || (select count(*)::text from public.growth_source_registry) || ' ' || (select count(*)::text from public.growth_practice_params), '0 0 0');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('B30 대표(성장관리 권한) — 실무 기준값 11줄 읽음 · 고치기 막힘', (select count(*)::text from public.growth_practice_params), '11');
select qa.no('B31 대표도 표에 직접 쓰기 막힘(함수 없음 — SQL 로만)', $q$update public.growth_practice_params set value = 1 where key = 'credit_warn'$q$);
reset role;
set role anon;
select qa.no('B32 anon — 실무 기준값 읽기 막힘', $q$select count(*) from public.growth_practice_params$q$);
reset role;

-- ---------- C. 공고 상태 · 금액(검증한 것만 · 전체 예산은 고객에게 0) ----------
select qa.eq('C1 제목으로 정정 · 취소 알아봄(정상 · 정정 · 취소)',
  (select string_agg(substr(source_id, 9) || ':' || notice_status, ',' order by source_id) from public.grant_notices where source_id like 'PBLN_38_%'),
  'CXL:cancelled,END:normal,FIX:corrected,OPEN:normal,TWO:normal');
update public.grant_notices set title = '2027 지역 AX 전환 지원(마감 연장)' where source_id = 'PBLN_38_OPEN';
select qa.eq('C2 평범한 제목 바뀜(마감 연장)은 정상 그대로', (select notice_status from public.grant_notices where source_id = 'PBLN_38_OPEN'), 'normal');
update public.grant_notices set title = '2027 혁신바우처 모집' where source_id = 'PBLN_38_CXL';
select qa.eq('C3 취소된 공고는 제목이 바뀌어도 취소 그대로', (select notice_status from public.grant_notices where source_id = 'PBLN_38_CXL'), 'cancelled');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.err('C4 금액 검증 — 공식 출처 없이 막힘', $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nOPEN')::uuid, '{"per_company_max": 50000000, "verified": true}')$q$, '공식 출처');
select qa.no('C5 회사당 최대 > 사업 전체 예산 막힘', $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nOPEN')::uuid, '{"per_company_max": 900000000, "program_budget_total": 500000000}')$q$);
select qa.no('C6 범위 최소 > 최대 막힘', $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nOPEN')::uuid, '{"range_min": 30000000, "range_max": 10000000}')$q$);
select qa.no('C7 자부담 + 지원 비율 > 100 막힘', $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nOPEN')::uuid, '{"self_pay_ratio": 40, "support_ratio": 80}')$q$);
select qa.err('C8 금액에 글자 막힘', $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nOPEN')::uuid, '{"per_company_max": "오천만원"}')$q$, '숫자');
select qa.ok('C9 금액 구조 적기(회사당 최대 5천만 · 범위 2~5천만 · 전체 예산 30억 · 자부담 30 · 지원 70 · 보조금 · 출처 · 검증)',
  $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nOPEN')::uuid, '{"per_company_max": 50000000, "range_min": 20000000, "range_max": 50000000, "program_budget_total": 3000000000, "self_pay_ratio": 30, "support_ratio": 70, "support_method": "grant", "source": "공고문 2쪽 지원 내용", "source_url": "https://www.bizinfo.go.kr/o", "verified": true}')$q$);
select qa.ok('C10 다른 공고 금액은 검증 없이(전체 예산만)', $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nTWO')::uuid, '{"program_budget_total": 2000000000}')$q$);
reset role;
select qa.eq('C11 고객 금액 — 검증된 공고: 회사당 최대 · 범위 · 비율 · 방식 · 전체 예산 없음',
  (select (a->>'verified') || ' ' || (a->>'per_company_max') || ' ' || (a->>'range_min') || ' ' || (a->>'method') || ' ' || (a->>'label') || ' ' || (a ? 'program_budget_total')::text || ' ' || (a::text like '%3000000000%')::text
     from (select public.growth_notice_amount_public((select v from qa.g38 where k = 'nOPEN')::uuid) a) x),
  'true 50000000 20000000 grant 회사당 최대 false false');
select qa.eq('C12 고객 금액 — 검증 전: 숫자 없이 확인 필요(전체 예산 20억이 회사당 금액으로 나가지 않음)',
  (select (a->>'verified') || ' ' || (a->>'label') || ' ' || (a::text like '%2000000000%')::text from (select public.growth_notice_amount_public((select v from qa.g38 where k = 'nTWO')::uuid) a) x),
  'false 확인 필요 false');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('C13 공고를 담당자가 정정으로 표시 → 판 +1', $q$select public.growth_notice_set_status((select v from qa.g38 where k = 'nTWO')::uuid, 'corrected', '첨부 바뀜')$q$);
select qa.eq('C14 정정 표시 → 판 2 · 판 기록 한 줄', (select version::text from public.grant_notices where source_id = 'PBLN_38_TWO') || ' ' ||
  (select count(*)::text from public.grant_notice_versions v join public.grant_notices n on n.id = v.notice_id where n.source_id = 'PBLN_38_TWO'), '2 1');
select qa.ok('C15 다시 정상으로', $q$select public.growth_notice_set_status((select v from qa.g38 where k = 'nTWO')::uuid, 'normal')$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.err('C16 권한 없는 팀장 — 금액 · 공고 상태 막힘', $q$select public.growth_notice_set_amount((select v from qa.g38 where k = 'nOPEN')::uuid, '{}')$q$, 'not allowed');
reset role;

-- ---------- D. 항목(등록된 서비스 · 공개 정책 고정 · 공식 자격 · 공고 판 · 닫힘/취소 · 법정 의무) ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.err('D1 없는 서비스 번호로 항목 막힘', $q$select public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-a', 'service_id', 'GOV77', 'scope_key', 'x', 'title', 't'))$q$, '등록되지 않은 서비스');
select qa.err('D2 서비스 전체 숨김 줄(별표)을 담당자가 만들기 막힘', $q$select public.growth_item_upsert((select v from qa.ids where k = 'O'), 'g38-a', 'GOV02', '*', 'manual', 'REVIEW_REQUIRED', 't')$q$, '서비스 전체 숨김');
insert into qa.g38 select 'itFin', (public.growth_item_upsert(v, 'g38-a', 'FIN01', 'event:x', 'auto', 'PUBLIC_AUTO', '보증 재검토', '매출이 늘었어요'))->>'id' from qa.ids where k = 'O';
select qa.eq('D3 예전 함수로 PUBLIC_AUTO 를 보내도 등록부 정책(REVIEW_REQUIRED) · 고객에게 0', (select publication from public.growth_items where id = (select v from qa.g38 where k = 'itFin')::uuid) || ' ' ||
  (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'id' = (select v from qa.g38 where k = 'itFin')), 'REVIEW_REQUIRED 0');
-- 자동 공개(CERT02 켜짐) — 공식 자격이 확인된 항목만 고객에게(0039: 판정한 규칙 판 = DB 에서 검증한 판 1.1.0 이어야 자동 공개)
insert into qa.g38 select 'itCertPre', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-a', 'service_id', 'CERT02', 'scope_key', 'cert_validity:2027', 'title', '메인비즈 준비', 'rule_version', '1.1.0',
  'reason', '업력 3년이 다가와요', 'eligibility', 'precheck', 'customer_fit', 'HIGH', 'fit', 'HIGH', 'internal_note', '내부: 매출 근거')))->>'id' from qa.ids where k = 'O';
insert into qa.g38 select 'itCertNo', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-b', 'service_id', 'CERT02', 'scope_key', 'cert_validity:2027', 'title', '메인비즈 준비', 'rule_version', '1.1.0', 'eligibility', 'not_eligible')))->>'id' from qa.ids where k = 'O';
insert into qa.g38 select 'itCertOk', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-c', 'service_id', 'CERT02', 'scope_key', 'cert_validity:2027', 'title', '메인비즈 준비', 'rule_version', '1.1.0', 'eligibility', 'confirmed', 'customer_fit', 'HIGH')))->>'id' from qa.ids where k = 'O';
select qa.eq('D4 자동 공개 — 자격 추정(precheck) 0 · 자격 없음 0 · 자격 확인 1',
  (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'service_id' = 'CERT02') || ' ' ||
  (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-b')) x where x->>'service_id' = 'CERT02') || ' ' ||
  (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-c')) x where x->>'service_id' = 'CERT02'), '0 0 1');
select qa.err('D5 자격 없는 회사 항목 승인 막힘', $q$select public.growth_item_review((select v from qa.g38 where k = 'itCertNo')::uuid, 'approve')$q$, '필수 자격');
select qa.eq('D6a 담당자 승인(자격 추정 그대로) → 보임', (select (public.growth_item_review((select v from qa.g38 where k = 'itCertPre')::uuid, 'approve'))->>'visible'), 'true');
select qa.eq('D6 승인해도 고객 글 check_needed true(승인 ≠ 공식 자격 확인)',
  'true ' ||
  (select x->>'check_needed' from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'id' = (select v from qa.g38 where k = 'itCertPre')), 'true true');
select qa.ok('D7 공식 자격 확인(사람 · 때)', $q$select public.growth_item_set_eligibility((select v from qa.g38 where k = 'itCertPre')::uuid, 'confirmed', '확인서 봄')$q$);
select qa.eq('D8 자격 확인 → check_needed false · 확인한 사람 = 대표',
  (select x->>'check_needed' from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'id' = (select v from qa.g38 where k = 'itCertPre')) || ' ' ||
  (select (eligibility_by = '19000000-0000-0000-0000-0000000000a1')::text from public.growth_items where id = (select v from qa.g38 where k = 'itCertPre')::uuid), 'false true');
select qa.eq('D9 고객 모양에 내부 칸 0(메모 · 내부 적합도 · 규칙 판 · 자격 확인자 · 작업공간 · 업체 · 전체 예산)',
  (select bool_or(x ? 'internal_note' or x ? 'fit' or x ? 'rule_version' or x ? 'eligibility_by' or x ? 'workspace_id' or x ? 'operations_client_id' or x ? 'program_budget_total' or x::text like '%내부:%')::text
     from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x), 'false');
-- 공고 항목 — 닫힘 · 취소면 안 만듦 / 바뀌면 다시 보기 / 취소되면 내림(고객이 손댄 것은 남김)
select qa.eq('D10 접수 끝난 공고 → 안 만듦(notice_closed) · 취소 공고 → 안 만듦',
  ((public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-a', 'service_id', 'GOV07', 'scope_key', 'notice:PBLN_38_END', 'title', 't', 'notice_id', (select v from qa.g38 where k = 'nEND'))))->>'suppressed') || ' ' ||
  ((public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-a', 'service_id', 'GOV04', 'scope_key', 'notice:PBLN_38_CXL', 'title', 't', 'notice_id', (select v from qa.g38 where k = 'nCXL'))))->>'suppressed'),
  'notice_closed notice_closed');
insert into qa.g38 select 'itOpen', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-a', 'service_id', 'GOV02', 'scope_key', 'notice:PBLN_38_OPEN', 'title', 'AX 전환 지원', 'rule_version', '1.0.0',
  'reason', '지역 · 업종이 맞아요', 'notice_id', (select v from qa.g38 where k = 'nOPEN'), 'eligibility', 'confirmed', 'customer_fit', 'HIGH')))->>'id' from qa.ids where k = 'O';
insert into qa.g38 select 'itTwo', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-a', 'service_id', 'GOV06', 'scope_key', 'notice:PBLN_38_TWO', 'title', '시설 · 장비 지원',
  'notice_id', (select v from qa.g38 where k = 'nTWO'), 'eligibility', 'precheck', 'customer_fit', 'MEDIUM')))->>'id' from qa.ids where k = 'O';
select qa.eq('D11 공고 항목 — 마감일 · 공식 주소 · 공고 판을 공고에서 채움',
  (select (deadline = qa.today() + 40)::text || ' ' || link_url || ' ' || notice_version::text from public.growth_items where id = (select v from qa.g38 where k = 'itOpen')::uuid), 'true https://www.bizinfo.go.kr/o 1');
select qa.eq('D12 자동 공개(GOV02 켜짐 · 자격 확인) → 보임 · 금액 검증(회사당 최대)',
  (select (x->'amount'->>'per_company_max') || ' ' || (x->>'fit_label') from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'id' = (select v from qa.g38 where k = 'itOpen')), '50000000 high');
select qa.ok('D13 GOV06 항목 승인', $q$select public.growth_item_review((select v from qa.g38 where k = 'itTwo')::uuid, 'approve')$q$);
reset role;
update public.grant_notices set version = version + 1, title = title || ' (첨부 바뀜)' where source_id = 'PBLN_38_TWO';
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('D14 승인 뒤 공고가 바뀜 → 고객에게 내려감 · 다시 볼 항목에 notice_changed',
  (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'id' = (select v from qa.g38 where k = 'itTwo')) || ' ' ||
  (select string_agg(r, ',') from jsonb_array_elements(public.growth_items_rereview((select v from qa.ids where k = 'O'))) x, jsonb_array_elements_text(x->'reasons') r where x->>'id' = (select v from qa.g38 where k = 'itTwo')),
  '0 notice_changed');
select qa.eq('D15 다시 승인 → 새 판으로 다시 보임', (select (public.growth_item_review((select v from qa.g38 where k = 'itTwo')::uuid, 'approve'))->>'visible'), 'true');
-- 승인 전 자동 후보는 같은 열쇠로 다시 돌리면 새 판으로 고쳐 쓴다(새 줄 · 새 알림 0)
insert into qa.g38 select 'itCand', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-b', 'service_id', 'GOV03', 'scope_key', 'notice:PBLN_38_FIX', 'title', '스마트공장',
  'notice_id', (select v from qa.g38 where k = 'nFIX'), 'eligibility', 'unknown')))->>'id' from qa.ids where k = 'O';
reset role;
update public.grant_notices set version = version + 1 where source_id = 'PBLN_38_FIX';
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('D16 같은 규칙 다시 — 같은 id · 새 판으로 고침(refreshed) · 사건 줄 그대로 1',
  (select ((r->>'id') = (select v from qa.g38 where k = 'itCand'))::text || ' ' || coalesce(r->>'refreshed', 'false') from (select public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-b', 'service_id', 'GOV03', 'scope_key', 'notice:PBLN_38_FIX', 'title', '스마트공장(새 판)',
     'notice_id', (select v from qa.g38 where k = 'nFIX'), 'eligibility', 'unknown')) r from qa.ids where k = 'O') s) || ' ' ||
  (select count(*)::text from public.growth_item_events where item_id = (select v from qa.g38 where k = 'itCand')::uuid), 'true true 1');
-- 법정 의무
insert into qa.g38 select 'itObl', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-a', 'service_id', 'LAB03', 'scope_key', 'cycle_year:2027', 'title', '4대보험 정기 신고', 'eligibility', 'confirmed')))->>'id' from qa.ids where k = 'O';
select qa.eq('D17a 법정 의무 승인 → 보임', ((public.growth_item_review((select v from qa.g38 where k = 'itObl')::uuid, 'approve'))->>'visible'), 'true');
select qa.eq('D17 법정 의무 서비스 → 항목 종류 obligation · 승인 뒤 고객 모양 obligation true',
  (select item_kind from public.growth_items where id = (select v from qa.g38 where k = 'itObl')::uuid) || ' true ' ||
  (select x->>'obligation' from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'id' = (select v from qa.g38 where k = 'itObl')), 'obligation true true');
reset role;

-- ---------- E. 고객사 AX 사용자(대표 · 승인된 담당자만 · 직원 · 회사 고객 계정 막힘 · 동의 판 · 철회 · 열람 · 키 바꾸기) ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g38 select 'instA', (public.growth_install_create(v, 'g38-a', 'A사 AX', 'ax-38-a', 'LIVE', '{growth_items,consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g38 select 'instB', (public.growth_install_create(v, 'g38-b', 'B사 AX', 'ax-38-b', 'LIVE', '{growth_items,consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g38 select 'instD', (public.growth_install_create(v, 'g38-a', '데모', 'ax-38-demo', 'DEMO', '{growth_items,consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g38 select 'linkA', (public.growth_install_issue_link((select v from qa.g38 where k = 'instA')::uuid, 30))->>'link_token';
insert into qa.g38 select 'linkB', (public.growth_install_issue_link((select v from qa.g38 where k = 'instB')::uuid, 30))->>'link_token';
insert into qa.g38 select 'linkD', (public.growth_install_issue_link((select v from qa.g38 where k = 'instD')::uuid, 30))->>'link_token';
reset role;
select qa.eq('E1 새 설치는 사용자 인증 필수(true)', (select string_agg(user_auth_required::text, ',') from public.growth_installations where id in ((select v from qa.g38 where k = 'instA')::uuid)), 'true');
set role anon;
select qa.err('E2 사용자 없는 예전 연결(교환) 막힘', $q$select public.growth_connect_exchange((select v from qa.g38 where k = 'linkA'), '대표', '{growth_items,consultations}')$q$, 'user_required');
select qa.err('E3 동의 판이 틀리면 막힘', $q$select public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkA'), '대표', '{growth_items,consultations}', 'rep-a-0001', 'gc-old')$q$, 'consent_version');
select qa.err('E4 사용자 표시 모양이 틀리면(이메일) 막힘', $q$select public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkA'), '대표', '{growth_items,consultations}', 'ceo@a.kr', 'gc-2026-11-30')$q$, 'user_required');
insert into qa.g38 select 'keyA', (public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkA'), '김대표', '{growth_items,consultations}', 'rep-a-0001', 'gc-2026-11-30'))->>'api_key';
insert into qa.g38 select 'keyB', (public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkB'), '이대표', '{growth_items,consultations}', 'rep-b-0001', 'gc-2026-11-30'))->>'api_key';
insert into qa.g38 select 'keyD', (public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkD'), '데모', '{growth_items,consultations}', 'rep-d-0001', 'gc-2026-11-30'))->>'api_key';
select qa.eq('E5 대표 = 대표 역할 · 동의 지금 판 · 키 끝나는 날 있음',
  (select (h->'user'->>'role') || ' ' || (h->'user'->>'consent_current') || ' ' || ((h->>'key_expires_at') is not null)::text from (select public.growth_connect_hello_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001') h) x), 'representative true true');
select qa.err('E6 사용자 없이 항목 막힘(설치 키만으로는 사람을 모름)', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), null)$q$, 'user_required');
select qa.err('E7 예전(0037) 항목 함수도 막힘', $q$select public.growth_connect_items((select v from qa.g38 where k = 'keyA'))$q$, 'user_required');
select qa.err('E8 등록 안 된 직원 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'emp-a-0001')$q$, 'user_not_allowed');
select qa.err('E9 그 회사의 고객 계정 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'cust-a-0001')$q$, 'user_not_allowed');
select qa.err('E10 B사 대표 표시를 A 키로 → 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-b-0001')$q$, 'user_not_allowed');
select qa.eq('E11 A사 대표 — A 회사 보이는 항목만(승인 · 자동 · 법정 의무 · 자격 확인 순서는 첫 화면 먼저)',
  (select string_agg(x->>'service_id', ',' order by x->>'service_id') from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items') x), 'CERT02,GOV02,GOV06,LAB03');
select qa.eq('E12 첫 화면(featured) = 적합도 높음 · 자격 확인/추정만 · 5개까지',
  (select string_agg(x->>'service_id', ',' order by x->>'service_id') from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items') x where (x->>'featured')::boolean), 'CERT02,GOV02');
select qa.eq('E13 응답에 내부 칸 0(메모 · 내부 적합도 · 규칙 판 · 전체 예산 · 작업공간 · 업체)',
  (select (t like '%내부:%' or t like '%internal_note%' or t like '%"fit"%' or t like '%rule_version%' or t like '%3000000000%' or t like '%workspace_id%' or t like '%operations_client_id%' or t like '%eligibility_by%')::text
     from (select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001')::text t) x), 'false');
-- 담당자 초대 → 동의 전 막힘 → 동의 → 열림
select qa.ok('E14 대표가 담당자 초대', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'invite', 'mgr-a-0001')$q$);
select qa.err('E15 동의 전 담당자 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001')$q$, 'user_not_allowed');
select qa.err('E16 담당자 — 틀린 동의 판 막힘', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', 'consent', null, 'gc-old', '{growth_items}')$q$, 'consent_version');
select qa.err('E17 담당자 — 연결 범위 밖 동의 막힘', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', 'consent', null, 'gc-2026-11-30', '{growth_items,reports}')$q$, '연결 범위');
select qa.ok('E18 담당자 동의(항목만)', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', 'consent', null, 'gc-2026-11-30', '{growth_items}')$q$);
select qa.eq('E19 담당자 — 항목 보임 · 상담은 동의 안 한 범위라 막힘',
  (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001'))->'items')), '4');
select qa.err('E20 담당자 — 상담 범위 막힘', $q$select public.growth_connect_consult_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', '{grant}', 'x', 'idem-38-mgr-001')$q$, 'not allowed');
select qa.err('E21 담당자는 다른 사람 초대 · 목록 못 함', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', 'invite', 'emp-a-0001')$q$, 'user_not_allowed');
select qa.err('E22 대표 표시를 담당자로 초대 못 함', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'invite', 'rep-a-0001')$q$, '대표 표시');
-- 열람은 계정마다 · 상태는 회사 공통
select qa.eq('E23 대표가 GOV02 를 봄 → 대표 seen true · 담당자 seen false',
  (select (public.growth_connect_seen((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', array[(select v from qa.g38 where k = 'itOpen')::uuid]))->>'recorded') || ' ' ||
  (select x->>'seen' from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items') x where x->>'id' = (select v from qa.g38 where k = 'itOpen')) || ' ' ||
  (select x->>'seen' from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001'))->'items') x where x->>'id' = (select v from qa.g38 where k = 'itOpen')), '1 true false');
select qa.eq('E24 담당자가 관심 → 대표 화면에도 관심(회사 공통 상태)',
  ((public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', (select v from qa.g38 where k = 'itOpen')::uuid, 'interested'))->>'state') || ' ' ||
  (select x->>'state' from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items') x where x->>'id' = (select v from qa.g38 where k = 'itOpen')), 'interested interested');
select qa.err('E25 A 키 + A 담당자로 B 회사 항목 바꾸기(id 위조) 막힘', $q$select public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', (select v from qa.g38 where k = 'itCertNo')::uuid, 'hidden')$q$, 'not found');
-- 고객 상태 넓힘 · 법정 의무
select qa.eq('E26 고객이 전문가와 확인함 · 완료 · 되살리기',
  ((public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itCertPre')::uuid, 'expert_reviewed'))->>'state') || ' ' ||
  ((public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itCertPre')::uuid, 'done'))->>'state') || ' ' ||
  ((public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itCertPre')::uuid, 'restore'))->>'state'), 'expert_reviewed done acknowledged');
select qa.err('E27 고객이 진행 중(담당자 상태) 막힘', $q$select public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itCertPre')::uuid, 'in_progress')$q$, '바꿀 수 없는 상태');
select qa.err('E28 법정 의무 숨김 막힘', $q$select public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itObl')::uuid, 'hidden')$q$, '법정');
select qa.err('E29 법정 의무 해당 없음 막힘', $q$select public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itObl')::uuid, 'not_applicable')$q$, '법정');
select qa.err('E30 법정 의무 60일 보류 막힘(30일까지)', $q$select public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itObl')::uuid, 'snoozed', 60)$q$, '1~30일');
select qa.eq('E31 법정 의무 — 기본 보류 30일 · 이미 신청', ((public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itObl')::uuid, 'snoozed'))->>'snooze_until') || ' ' ||
  ((public.growth_connect_set_state_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', (select v from qa.g38 where k = 'itObl')::uuid, 'already_applied'))->>'state'),
  ((now() at time zone 'Asia/Seoul')::date + 30)::text || ' already_applied');
-- 서비스 전체 숨김 — 새 공고에도 그대로 · 법정 의무는 못 숨김 · 되살리기
select qa.err('E32 법정 의무 서비스 통째 숨김 막힘', $q$select public.growth_connect_service_pref((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'LAB03', 'hidden')$q$, '법정');
select qa.err('E33 없는 서비스 숨김 막힘', $q$select public.growth_connect_service_pref((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'GOV77', 'hidden')$q$, '등록되지 않은 서비스');
select qa.eq('E34 GOV06(시설 · 장비) 통째 숨김 → 기본 목록에서 빠짐 · 숨긴 것 보기에 있음 · services_muted 한 줄',
  ((public.growth_connect_service_pref((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'GOV06', 'hidden'))->>'state') || ' ' ||
  (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items') x where x->>'service_id' = 'GOV06') || ' ' ||
  (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', true))->'items') x where x->>'service_id' = 'GOV06') || ' ' ||
  (select jsonb_array_length((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'services_muted')::text), 'hidden 0 1 1');
reset role;
insert into public.grant_notices (source, source_id, title, apply_start, apply_end, url, content_hash) values ('bizinfo', 'PBLN_38_NEW', '2028 시설 · 장비 지원', qa.today(), qa.today() + 60, 'https://www.bizinfo.go.kr/n', md5('n'));
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('E35 숨긴 서비스의 새 공고 → 항목 안 만듦(service_hidden)',
  ((public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-a', 'service_id', 'GOV06', 'scope_key', 'notice:PBLN_38_NEW', 'title', '2028 시설',
     'notice_id', (select id from public.grant_notices where source_id = 'PBLN_38_NEW'))))->>'suppressed'), 'service_hidden');
reset role;
set role anon;
select qa.ok('E36 되살리기', $q$select public.growth_connect_service_pref((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'GOV06', 'restore')$q$);
select qa.eq('E37 되살린 뒤 다시 보임 · services_muted 0',
  (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items') x where x->>'service_id' = 'GOV06') || ' ' ||
  (select jsonb_array_length((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'services_muted')::text), '1 0');
select qa.eq('E38 서비스 30일 보류 → 그동안 빠짐(until = 오늘 + 30)',
  ((public.growth_connect_service_pref((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'GOV02', 'snoozed', 30))->>'until') || ' ' ||
  (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items') x where x->>'service_id' = 'GOV02'),
  ((now() at time zone 'Asia/Seoul')::date + 30)::text || ' 0');
select qa.ok('E39 보류 풀기', $q$select public.growth_connect_service_pref((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'GOV02', 'restore')$q$);
-- 상담(사용자) · 진행 · '내 것'
select qa.eq('E40 대표 상담 → 접수 · 같은 요청 번호 다시 → 같은 한 건',
  ((public.growth_connect_consult_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', '{grant,funding}', '같이 상담', 'idem-38-rep-001', (select v from qa.g38 where k = 'itOpen')::uuid))->>'created') || ' ' ||
  ((public.growth_connect_consult_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', '{grant}', '다시', 'idem-38-rep-001'))->>'created'), 'true false');
select qa.eq('E41 상담 목록 — 대표에게 mine true · 담당자 키로는 범위 밖',
  (select x->>'mine' from jsonb_array_elements((public.growth_connect_consults_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'consultations') x limit 1), 'true');
reset role;
select qa.eq('E42 상담 줄에 사용자 id · 요청자 = 대표 · 항목은 상담 요청',
  (select (install_user_id is not null)::text || ' ' || requester_label from public.growth_consultations where idempotency_key = 'idem-38-rep-001') || ' ' ||
  (select state from public.growth_items where id = (select v from qa.g38 where k = 'itOpen')::uuid), 'true 대표 consult_requested');
set role anon;
-- 동의 판이 바뀌면 다시 동의해야(흉내)
reset role;
update public.growth_install_users set consent_version = 'gc-2026-01-01' where user_ref = 'mgr-a-0001';
set role anon;
select qa.err('E43 동의 판 지남 → consent_required', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001')$q$, 'consent_required');
select qa.ok('E44 다시 동의 → 열림', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', 'consent', null, 'gc-2026-11-30', '{growth_items}'), public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001')$q$);
select qa.eq('E45 대표 목록 = 대표 · 담당자 둘(활성)', (select string_agg(x->>'role' || ':' || (x->>'status'), ',' order by x->>'role') from jsonb_array_elements((public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'list'))->'users') x), 'growth_manager:active,representative:active');
select qa.eq('E46 대표가 담당자 거둠 → 담당자 막힘', ((public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'revoke', 'mgr-a-0001'))->>'revoked'), 'true');
select qa.err('E47 거둔 담당자 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001')$q$, 'user_not_allowed');
select qa.ok('E48 다시 초대 → 동의 → 스스로 철회', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'rep-a-0001', 'invite', 'mgr-a-0001'), public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', 'consent', null, 'gc-2026-11-30', '{growth_items}'), public.growth_connect_users((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001', 'revoke')$q$);
select qa.err('E49 스스로 철회한 담당자 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001')$q$, 'user_not_allowed');
-- 키 바꾸기 · 다시 연결
select qa.err('E50 담당자(거둔)는 키 바꾸기 막힘', $q$select public.growth_connect_rotate_key((select v from qa.g38 where k = 'keyA'), 'mgr-a-0001')$q$, 'user_not_allowed');
insert into qa.g38 select 'keyA2', (public.growth_connect_rotate_key((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->>'api_key';
select qa.eq('E51 새 키 · 예전 키 모두 지금은 됨(60분 틈)',
  (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA2'), 'rep-a-0001'))->'items')) || ' ' ||
  (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001'))->'items')), '4 4');
reset role;
select qa.eq('E52 예전 키 끝나는 때 = 60분 안 · 평문 0', (select (expires_at <= now() + interval '61 minutes')::text from public.growth_install_secrets where secret_hash = public.growth_hash((select v from qa.g38 where k = 'keyA')))
  || ' ' || (select count(*)::text from public.growth_install_secrets s where s.prefix like 'gxk_%' and char_length(s.prefix) > 8), 'true 0');
set role anon;
insert into qa.g38 select 'keyA3', (public.growth_connect_rotate_key((select v from qa.g38 where k = 'keyA2'), 'rep-a-0001'))->>'api_key';
select qa.err('E53 두 번째로 바꾸면 가장 예전 키는 바로 거둠', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA'), 'rep-a-0001')$q$, 'not found');
-- DEMO
select qa.eq('E54 DEMO — 데모 한 줄 · 상담 접수 0', ((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyD'), 'rep-d-0001'))->>'demo') || ' ' ||
  ((public.growth_connect_consult_v2((select v from qa.g38 where k = 'keyD'), 'rep-d-0001', '{grant}', 'x', 'idem-38-demo-01'))->>'accepted'), 'true false');
reset role;
-- 다시 연결 · 담당자가 설치 거두기 · 사용자 한 명 거두기
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g38 select 'linkB2', (public.growth_install_issue_link((select v from qa.g38 where k = 'instB')::uuid, 30))->>'link_token';
reset role;
set role anon;
insert into qa.g38 select 'keyB2', (public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkB2'), '새 대표', '{growth_items}', 'rep-b-0002', 'gc-2026-11-30'))->>'api_key';
select qa.err('E55 다시 연결하면 예전 대표 표시는 거둠', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyB2'), 'rep-b-0001')$q$, 'user_not_allowed');
select qa.err('E56 다시 연결하면 예전 키도 거둠', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyB'), 'rep-b-0002')$q$, 'not found');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.err('E57 권한 없는 팀장 — 사용자 거두기 막힘', $q$select public.growth_install_user_revoke((select id from public.growth_install_users where user_ref = 'rep-b-0002'))$q$, 'not found');
select qa.eq('E58 권한 없는 팀장 — AX 사용자 표 0줄', (select count(*)::text from public.growth_install_users), '0');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('E59 대표(센터)가 B사 새 대표 표시 거둠', $q$select public.growth_install_user_revoke((select id from public.growth_install_users where user_ref = 'rep-b-0002'), '시험')$q$);
reset role;
set role anon;
select qa.err('E60 센터가 거둔 사용자 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyB2'), 'rep-b-0002')$q$, 'user_not_allowed');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('E61 설치 해제', $q$select public.growth_install_set_status((select v from qa.g38 where k = 'instB')::uuid, 'revoked', '시험')$q$);
reset role;
select qa.eq('E62 해제 → 그 설치 사용자 모두 거둠 · 감사에 키 평문 0',
  (select count(*) filter (where status <> 'revoked')::text from public.growth_install_users where installation_id = (select v from qa.g38 where k = 'instB')::uuid) || ' ' ||
  (select coalesce(bool_or(detail::text like '%gxk_%' or detail::text like '%gxl_%' or detail::text like '%rep-a-0001%'), false)::text from public.growth_audit), '0 false');

-- ---------- F. 홈페이지(My MIRAE) 계정 — 담당자가 열어 준 계정만 · 동의 · AX 와 같은 항목/상태 · 계정마다 열람 ----------
select set_config('request.jwt.claim.sub', '38000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.err('F1 열어 주기 전 — 막힘', $q$select public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid)$q$, 'user_not_allowed');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('F2 대표(센터)가 A사 계정 둘 열어 줌 · B사 한 계정', $q$select public.growth_portal_grant((select v from qa.g38 where k = 'linkA1')::uuid, 'representative', true), public.growth_portal_grant((select v from qa.g38 where k = 'linkA2')::uuid, 'growth_manager', true), public.growth_portal_grant((select v from qa.g38 where k = 'linkB1')::uuid, 'representative', true)$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.err('F3 권한 없는 팀장 — 열어 주기 막힘', $q$select public.growth_portal_grant((select v from qa.g38 where k = 'linkA1')::uuid, 'representative', true)$q$, 'not allowed');
reset role;
select set_config('request.jwt.claim.sub', '38000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('F4 동의 전 — 항목 0 · 동의 필요', (select (r->>'consent_required') || ' ' || jsonb_array_length(r->'items')::text from (select public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid) r) x), 'true 0');
select qa.err('F5 동의 전 상태 바꾸기 막힘', $q$select public.portal_growth_item_state((select v from qa.g38 where k = 'linkA1')::uuid, (select v from qa.g38 where k = 'itOpen')::uuid, 'acknowledged')$q$, 'consent_required');
select qa.err('F6 틀린 동의 판 막힘', $q$select public.portal_growth_consent((select v from qa.g38 where k = 'linkA1')::uuid, 'gc-old')$q$, 'consent_version');
select qa.ok('F7 동의', $q$select public.portal_growth_consent((select v from qa.g38 where k = 'linkA1')::uuid, 'gc-2026-11-30')$q$);
select qa.eq('F8 홈페이지 = AX 와 같은 항목 · 같은 상태(관심 · 상담 요청은 AX 에서 바꾼 그대로)',
  (select string_agg((x->>'service_id') || ':' || (x->>'state'), ',' order by x->>'service_id') from jsonb_array_elements((public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid))->'items') x),
  'CERT02:acknowledged,GOV02:consult_requested,GOV06:new,LAB03:already_applied');
select qa.err('F9 남의 연결(A2 계정의 연결) 막힘', $q$select public.portal_growth_items((select v from qa.g38 where k = 'linkA2')::uuid)$q$, 'not found');
select qa.err('F10 B 회사 항목 id 위조 막힘', $q$select public.portal_growth_item_state((select v from qa.g38 where k = 'linkA1')::uuid, (select v from qa.g38 where k = 'itCertNo')::uuid, 'hidden')$q$, 'not found');
select qa.eq('F11 홈페이지에서 GOV06 숨김 → AX 에도 숨김(회사 공통)',
  ((public.portal_growth_item_state((select v from qa.g38 where k = 'linkA1')::uuid, (select v from qa.g38 where k = 'itTwo')::uuid, 'hidden'))->>'state'), 'hidden');
reset role;
set role anon;
select qa.eq('F12 AX 대표 목록에서도 빠짐(숨김 · 회사 공통)', (select count(*)::text from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g38 where k = 'keyA3'), 'rep-a-0001'))->'items') x where x->>'id' = (select v from qa.g38 where k = 'itTwo')), '0');
reset role;
select set_config('request.jwt.claim.sub', '38000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('F13 홈페이지 계정 열람은 따로(AX 대표가 본 GOV02 도 이 계정엔 seen false → 보고 나면 true)',
  (select x->>'seen' from jsonb_array_elements((public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid))->'items') x where x->>'id' = (select v from qa.g38 where k = 'itOpen')) || ' ' ||
  ((public.portal_growth_seen((select v from qa.g38 where k = 'linkA1')::uuid, array[(select v from qa.g38 where k = 'itOpen')::uuid]))->>'recorded') || ' ' ||
  (select x->>'seen' from jsonb_array_elements((public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid))->'items') x where x->>'id' = (select v from qa.g38 where k = 'itOpen')), 'false 1 true');
select qa.eq('F14 홈페이지 상담 → 접수(homepage) · 같은 번호 다시 → 한 건',
  ((public.portal_growth_consult((select v from qa.g38 where k = 'linkA1')::uuid, '{tax_save}', '절세 상담', 'idem-38-web-001'))->>'created') || ' ' ||
  ((public.portal_growth_consult((select v from qa.g38 where k = 'linkA1')::uuid, '{tax_save}', '절세 상담', 'idem-38-web-001'))->>'created'), 'true false');
select qa.eq('F15 홈페이지 상담 목록 = 회사 전체(AX 상담 포함) · 내 것 표시', (select count(*)::text || ' ' || count(*) filter (where (x->>'mine')::boolean)::text from jsonb_array_elements((public.portal_growth_consults((select v from qa.g38 where k = 'linkA1')::uuid))->'consultations') x), '2 1');
select qa.eq('F15b 내 것 표시는 참 · 거짓만(남의 채널 상담도 null 0)', (select string_agg(jsonb_typeof(x->'mine'), ',' order by jsonb_typeof(x->'mine')) from jsonb_array_elements((public.portal_growth_consults((select v from qa.g38 where k = 'linkA1')::uuid))->'consultations') x), 'boolean,boolean');
reset role;
select set_config('request.jwt.claim.sub', '38000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.ok('F16 B사 계정 동의', $q$select public.portal_growth_consent((select v from qa.g38 where k = 'linkB1')::uuid, 'gc-2026-11-30')$q$);
select qa.eq('F17 B사 계정 — A 회사 항목 0', (select count(*)::text from jsonb_array_elements((public.portal_growth_items((select v from qa.g38 where k = 'linkB1')::uuid))->'items') x where x->>'id' in (select v from qa.g38 where k in ('itOpen', 'itTwo', 'itObl', 'itCertPre'))), '0');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('F18 A1 계정 닫기', $q$select public.growth_portal_grant((select v from qa.g38 where k = 'linkA1')::uuid, null, false)$q$);
reset role;
select set_config('request.jwt.claim.sub', '38000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.err('F19 닫힌 계정 막힘', $q$select public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid)$q$, 'user_not_allowed');
reset role;

-- ---------- G. 센터(일괄 발행 · 보완 과제 · 다시 볼 항목 · 타임라인 · 닫힌 공고 정리) ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
reset role;
-- 고객 쪽 숨김 기록 흉내 — C사는 GOV05(지역특화) 통째 숨김(아래 일괄 발행이 건너뛰는지) · A사는 GOV08(창업보육) 숨김(타임라인)
insert into public.growth_service_prefs (workspace_id, operations_client_id, service_id, state, actor_kind) select v, 'g38-c', 'GOV05', 'hidden', 'customer' from qa.ids where k = 'O';
insert into public.growth_service_prefs (workspace_id, operations_client_id, service_id, state, actor_kind) select v, 'g38-a', 'GOV08', 'hidden', 'customer' from qa.ids where k = 'O';
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('G1 일괄 발행 — A · B 올림 · C(숨긴 서비스) 건너뜀 · 업체마다 고객 글',
  (select (r->>'published') || ' ' || (r->>'skipped') from (select public.growth_items_publish_batch(jsonb_build_array(
     jsonb_build_object('workspace_id', v, 'client_id', 'g38-a', 'service_id', 'GOV05', 'scope_key', 'notice:PBLN_38_OPEN', 'notice_id', (select v from qa.g38 where k = 'nOPEN'), 'title', 'A사: 지역 AX 공고', 'reason', 'A사 맞춤 문구', 'eligibility', 'precheck', 'customer_fit', 'HIGH'),
     jsonb_build_object('workspace_id', v, 'client_id', 'g38-b', 'service_id', 'GOV05', 'scope_key', 'notice:PBLN_38_OPEN', 'notice_id', (select v from qa.g38 where k = 'nOPEN'), 'title', 'B사: 지역 AX 공고', 'reason', 'B사 맞춤 문구'),
     jsonb_build_object('workspace_id', v, 'client_id', 'g38-c', 'service_id', 'GOV05', 'scope_key', 'notice:PBLN_38_OPEN', 'notice_id', (select v from qa.g38 where k = 'nOPEN'), 'title', 'C사', 'reason', '')
   )) r from qa.ids where k = 'O') x), '2 1');
reset role;
select qa.eq('G2 업체마다 다른 고객 글 · 둘 다 보임', (select string_agg(operations_client_id || ':' || public_reason || ':' || public.growth_item_visible(i)::text, ',' order by operations_client_id) from public.growth_items i where service_id = 'GOV05'),
  'g38-a:A사 맞춤 문구:true,g38-b:B사 맞춤 문구:true');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('G3 일괄 발행 감사 한 줄(올림 2 · 건너뜀 1)', (select (detail->>'published') || ' ' || (detail->>'skipped') from public.growth_audit where action = 'batch_publish' order by at desc limit 1), '2 1');
select qa.err('G4 한 줄이라도 틀리면 전부 되돌림(없는 서비스)', $q$select public.growth_items_publish_batch(jsonb_build_array(
     jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-c', 'service_id', 'GOV07', 'scope_key', 'x1', 'title', '정상 줄'),
     jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-c', 'service_id', 'GOV88', 'scope_key', 'x2', 'title', '틀린 줄')))$q$, '등록되지 않은 서비스');
select qa.eq('G5 되돌림 확인 — 정상 줄도 0', (select count(*)::text from public.growth_items where operations_client_id = 'g38-c' and service_id = 'GOV07'), '0');
select qa.err('G6 101줄 막힘', $q$select public.growth_items_publish_batch((select jsonb_agg(jsonb_build_object('client_id', 'g38-a')) from generate_series(1, 101)))$q$, '1~100');
-- 보완 과제
select qa.eq('G7a 보완 과제 2개 만들기', (select jsonb_array_length((public.growth_item_add_remedies((select v from qa.g38 where k = 'itFin')::uuid, '[{"title": "매출 증빙(세금계산서) 정리", "reason": "다음 신청 전에"}, {"title": "기존 보증 잔액 확인", "reason": "상환 일정 확인"}]'))->'tasks')::text), '2');
select qa.eq('G7 보완 과제 2개 → 승인된 remedy · 고객에게 kind remedy',
  '2 ' ||
  (select string_agg(x->>'kind', ',') from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'title' like '%보증 잔액%' or x->>'title' like '%세금계산서%'), '2 remedy,remedy');
select qa.eq('G8 같은 보완 과제 다시 → 새 줄 0', (select count(*)::text from public.growth_items where parent_item_id = (select v from qa.g38 where k = 'itFin')::uuid) || ' ' ||
  (select jsonb_array_length((public.growth_item_add_remedies((select v from qa.g38 where k = 'itFin')::uuid, '[{"title": "기존 보증 잔액 확인"}]'))->'tasks')::text) || ' ' ||
  (select count(*)::text from public.growth_items where parent_item_id = (select v from qa.g38 where k = 'itFin')::uuid), '2 1 2');
-- 규칙 멈춤 → 승인 항목도 내림 · 다시 볼 항목
select qa.ok('G9 CERT02 멈춤', $q$select public.growth_rule_set_status('CERT02', 'SUSPENDED', 'PUBLIC_AUTO', '1.1.0', null, '{L04}', '출처 개정 확인 중')$q$);
select qa.eq('G10 멈춘 규칙의 항목(승인 · 자동 모두) 고객에게 0 · 다시 볼 항목 rule_suspended',
  (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'service_id' = 'CERT02') || ' ' ||
  (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-c')) x where x->>'service_id' = 'CERT02') || ' ' ||
  (select count(*)::text from jsonb_array_elements(public.growth_items_rereview((select v from qa.ids where k = 'O'))) x where x->'reasons' ? 'rule_suspended'), '0 0 3');
-- 닫힌 공고 정리 — 고객이 손대지 않은 것만 끝냄
reset role;
update public.grant_notices set apply_end = qa.today() - 1 where source_id = 'PBLN_38_OPEN';
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('G11a 접수 끝 정리 → 2건 끝냄', ((public.growth_items_sweep((select v from qa.ids where k = 'O')))->>'expired'), '2');
select qa.eq('G11 접수 끝 → 손대지 않은 항목(A · B사 GOV05)만 끝남 · 상담 요청한 A사 GOV02 는 그대로',
  '2 ' ||
  (select string_agg(operations_client_id || ':' || service_id || ':' || state, ',' order by operations_client_id, service_id) from public.growth_items where notice_id = (select v from qa.g38 where k = 'nOPEN')::uuid),
  '2 g38-a:GOV02:consult_requested,g38-a:GOV05:expired,g38-b:GOV05:expired');
select qa.eq('G12 상담 요청한 항목은 공고가 닫혀도 고객에게 보임(진행 상황)', (select count(*)::text from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g38-a')) x where x->>'id' = (select v from qa.g38 where k = 'itOpen')), '1');
select qa.eq('G13 타임라인 — 항목 · 상담 · 열람 · 서비스 줄이 있음',
  (select string_agg(distinct x->>'kind', ',' order by x->>'kind') from jsonb_array_elements(public.growth_client_timeline((select v from qa.ids where k = 'O'), 'g38-a')) x), 'consult,item,service,view');
select qa.eq('G14 타임라인 최근 것부터', (select bool_and(a >= b)::text from (select (x->>'at')::timestamptz a, lead((x->>'at')::timestamptz) over () b from jsonb_array_elements(public.growth_client_timeline((select v from qa.ids where k = 'O'), 'g38-a')) x) s where b is not null), 'true');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.err('G15 권한 없는 팀장 — 일괄 발행 막힘', $q$select public.growth_items_publish_batch(jsonb_build_array(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-a', 'service_id', 'GOV07', 'scope_key', 'y', 'title', 't')))$q$, 'not allowed');
select qa.err('G16 권한 없는 팀장 — 타임라인 · 다시 볼 항목 · 정리 막힘', $q$select public.growth_client_timeline((select v from qa.ids where k = 'O'), 'g38-a')$q$, 'not allowed');
select qa.eq('G17 권한 없는 팀장 — 열람 · 서비스 숨김 · 홈페이지 열기 표 0줄', (select count(*)::text from public.growth_item_views) || ' ' || (select count(*)::text from public.growth_service_prefs) || ' ' || (select count(*)::text from public.growth_portal_access), '0 0 0');
reset role;
set role anon;
select qa.no('G18 anon — 수집 정리(비밀값 없음) 막힘', $q$select public.growth_collect_sweep('wrong')$q$);
select qa.no('G19 anon — 새 표 직접 읽기 막힘', $q$select count(*) from public.growth_install_users$q$);
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- ---------- H. 수집 — 실패한 수집은 같은 열쇠로 다시 받기(세 번까지) · 다 받음 · 일부는 그대로 ----------
insert into public.growth_collect_config (id, secret_hash, enabled) values (1, sha256(convert_to('qa-0038-collect-secret-0123456789', 'UTF8')), true)
on conflict (id) do update set secret_hash = excluded.secret_hash, enabled = true;
set role anon;
insert into qa.g38 select 'run1', (public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'cron', 'cron:2026-12-01:09'))->>'run_id';
select qa.ok('H1 첫 수집 → 오류로 끝(기업마당 실패 흉내)', $q$select public.growth_collect_finish('qa-0038-collect-secret-0123456789', (select v from qa.g38 where k = 'run1')::uuid, 'error', 0, false, 'upstream_500')$q$);
insert into qa.g38 select 'run1r', public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'cron', 'cron:2026-12-01:09')::text;
select qa.eq('H2 같은 열쇠로 다시 → 새 수집(#r1) · already 아님', (select ((v::jsonb)->>'already') || ' ' || ((v::jsonb)->>'retry') from qa.g38 where k = 'run1r'), 'false 1');
reset role;
select qa.eq('H3 다시 받기 줄의 열쇠 = 열쇠#r1 · 첫 줄(오류)은 그대로 남음', (select string_agg(idempotency_key || ':' || status, ',' order by started_at) from public.grant_collect_runs where idempotency_key like 'cron:2026-12-01:09%'),
  'cron:2026-12-01:09:error,cron:2026-12-01:09#r1:running');
set role anon;
select qa.eq('H4 도는 중에 같은 열쇠 → 그 수집 그대로(already · 같은 id) · 다른 열쇠는 잠금(locked)',
  (select (r->>'already') || ' ' || ((r->>'run_id') = ((select v from qa.g38 where k = 'run1r')::jsonb ->> 'run_id'))::text from (select public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'cron', 'cron:2026-12-01:09') r) x)
  || ' ' || (select (public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:other-0001'))->>'locked'), 'true true true');
select qa.ok('H5 다시 받기 → 다 받음(ok)으로 끝', $q$select public.growth_collect_finish('qa-0038-collect-secret-0123456789', ((select v from qa.g38 where k = 'run1r')::jsonb ->> 'run_id')::uuid, 'ok', 1, true)$q$);
select qa.eq('H6 다 받은 뒤 같은 열쇠 → already(다시 받지 않음)', (select (r->>'already') || ' ' || (r->>'status') from (select public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'cron', 'cron:2026-12-01:09') r) x), 'true ok');
-- 세 번까지 — 계속 실패하면 넷째는 already
insert into qa.g38 select 'runE', (public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:req-38-retry'))->>'run_id';
select public.growth_collect_finish('qa-0038-collect-secret-0123456789', (select v from qa.g38 where k = 'runE')::uuid, 'empty', 1, false);
select public.growth_collect_finish('qa-0038-collect-secret-0123456789', ((public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:req-38-retry'))->>'run_id')::uuid, 'error', 0, false);
select public.growth_collect_finish('qa-0038-collect-secret-0123456789', ((public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:req-38-retry'))->>'run_id')::uuid, 'error', 0, false);
select public.growth_collect_finish('qa-0038-collect-secret-0123456789', ((public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:req-38-retry'))->>'run_id')::uuid, 'error', 0, false);
select qa.eq('H7 다시 받기는 세 번까지 — 넷째는 already(끝없이 돌지 않음)', (select (r->>'already') || ' ' || (r->>'retries') from (select public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:req-38-retry') r) x), 'true 3');
insert into qa.g38 select 'runP', (public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:req-38-part'))->>'run_id';
select public.growth_collect_finish('qa-0038-collect-secret-0123456789', (select v from qa.g38 where k = 'runP')::uuid, 'partial', 1, false, 'time_budget');
select qa.eq('H8 일부(partial)로 끝난 열쇠는 그대로(already) — 다음 예약 · 새 요청이 받음', (select (public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:req-38-part'))->>'already'), 'true');
select qa.err('H9 열쇠가 너무 길면(77자) 막힘 — #r 자리를 남김', $q$select public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'manual', 'manual:' || repeat('a', 70))$q$, '열쇠');
reset role;
-- 끊긴 수집(10분 넘은 running)은 다음 시작이 오류로 닫고, 같은 열쇠면 다시 받기로 이어짐
update public.grant_collect_runs set started_at = now() - interval '11 minutes' where id = (select v from qa.g38 where k = 'run1')::uuid;
insert into public.grant_collect_runs (trigger, idempotency_key, started_at) values ('cron', 'cron:2026-12-02:09', now() - interval '11 minutes');
set role anon;
select qa.eq('H10 끊긴 수집(11분 running) → 다음 시작이 오류로 닫고 같은 열쇠는 다시 받기(#r1)', (select (r->>'already') || ' ' || (r->>'retry') from (select public.growth_collect_begin('qa-0038-collect-secret-0123456789', 'cron', 'cron:2026-12-02:09') r) x), 'false 1');
reset role;
select qa.eq('H11 끊긴 줄은 stale_running 오류로 남음(지운 것 0)', (select status || ':' || error_code from public.grant_collect_runs where idempotency_key = 'cron:2026-12-02:09'), 'error:stale_running');
update public.grant_collect_runs set status = 'error', finished_at = now() where status = 'running';

-- ---------- I. 독립 검토(2단계) 고친 것 — 키 바꾸기 · 멈춘 설치 다시 연결 · 담당자가 거둔 사람 · 끝난 항목 다시 열기 · 승인 대기 · 홈페이지 동의 · 다시 검증 · 일괄 발행 수 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g38 select 'instR', (public.growth_install_create(v, 'g38-c', 'C사 AX', 'ax-38-c', 'LIVE', '{growth_items,consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g38 select 'linkR', (public.growth_install_issue_link((select v from qa.g38 where k = 'instR')::uuid, 30))->>'link_token';
reset role;
set role anon;
insert into qa.g38 select 'keyR', (public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkR'), '박대표', '{growth_items,consultations}', 'rep-c-0001', 'gc-2026-11-30'))->>'api_key';
insert into qa.g38 select 'keyR2', (public.growth_connect_rotate_key((select v from qa.g38 where k = 'keyR'), 'rep-c-0001'))->>'api_key';
-- P1: 바뀐 예전 키(60분 틈)는 읽기만 — 다시 바꾸기(새 키 빼앗기) · 초대 · 남 거두기 막힘
select qa.ok('I1 바뀐 예전 키 — 60분 틈 동안 읽기는 됨', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyR'), 'rep-c-0001')$q$);
select qa.err('I2 바뀐 예전 키로 다시 바꾸기 → key_superseded(새 키를 빼앗지 못함)', $q$select public.growth_connect_rotate_key((select v from qa.g38 where k = 'keyR'), 'rep-c-0001')$q$, 'key_superseded');
select qa.err('I3 바뀐 예전 키로 담당자 초대 → key_superseded', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyR'), 'rep-c-0001', 'invite', 'mgr-c-0001')$q$, 'key_superseded');
select qa.ok('I4 새 키는 그대로 됨(예전 키의 시도 뒤에도)', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyR2'), 'rep-c-0001')$q$);
insert into qa.g38 select 'keyR3', (public.growth_connect_rotate_key((select v from qa.g38 where k = 'keyR2'), 'rep-c-0001'))->>'api_key';
select qa.err('I5 새 키로 다시 바꾸면 그보다 앞선 예전 키는 바로 꺼짐', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyR'), 'rep-c-0001')$q$, 'not found');
select qa.ok('I6 대표 초대(새 키) → 담당자 동의', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyR3'), 'rep-c-0001', 'invite', 'mgr-c-0001'), public.growth_connect_users((select v from qa.g38 where k = 'keyR3'), 'mgr-c-0001', 'consent', null, 'gc-2026-11-30', '{growth_items}')$q$);
reset role;
-- P3: 미래AI랩 담당자가 거둔 사람은 고객사 대표가 다시 살리지 못함
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('I7 센터가 C사 담당자 거둠', $q$select public.growth_install_user_revoke((select id from public.growth_install_users where user_ref = 'mgr-c-0001'), '시험')$q$);
reset role;
set role anon;
select qa.err('I8 센터가 거둔 사람을 대표가 다시 초대 → 막힘', $q$select public.growth_connect_users((select v from qa.g38 where k = 'keyR3'), 'rep-c-0001', 'invite', 'mgr-c-0001')$q$, '다시 초대할 수 없어요');
reset role;
-- P2: 멈춘 설치 — '다시 켜기' 없이 새 연결 토큰 → 교환하면 켜짐 · 예전 키는 살아나지 않음
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('I9 C사 설치 멈춤', $q$select public.growth_install_set_status((select v from qa.g38 where k = 'instR')::uuid, 'paused')$q$);
insert into qa.g38 select 'linkR2', (public.growth_install_issue_link((select v from qa.g38 where k = 'instR')::uuid, 30))->>'link_token';
reset role;
set role anon;
select qa.err('I10 멈춘 동안 예전 키 막힘', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyR3'), 'rep-c-0001')$q$, 'not found');
insert into qa.g38 select 'keyR4', (public.growth_connect_exchange_v2((select v from qa.g38 where k = 'linkR2'), '박대표', '{growth_items}', 'rep-c-0001', 'gc-2026-11-30'))->>'api_key';
select qa.ok('I11 멈춘 뒤 만든 토큰으로 다시 연결 → 새 키 됨', $q$select public.growth_connect_items_v2((select v from qa.g38 where k = 'keyR4'), 'rep-c-0001')$q$);
reset role;
select qa.eq('I12 다시 연결 → 설치 켜짐 · 예전 키(R3) 거둠 · 살아 있는 키 1',
  (select status from public.growth_installations where id = (select v from qa.g38 where k = 'instR')::uuid) || ' ' ||
  (select (revoked_at is not null)::text from public.growth_install_secrets where secret_hash = public.growth_hash((select v from qa.g38 where k = 'keyR3'))) || ' ' ||
  (select count(*)::text from public.growth_install_secrets where installation_id = (select v from qa.g38 where k = 'instR')::uuid and kind = 'api' and revoked_at is null and expires_at > now()), 'active true 1');
select qa.eq('I13 잠금 도우미 · 바뀐 키 확인은 앱 계정이 못 부름', (has_function_privilege('anon', 'public.growth_connect_lock(text)', 'execute') or has_function_privilege('authenticated', 'public.growth_connect_lock(text)', 'execute')
  or has_function_privilege('anon', 'public.growth_key_superseded(text)', 'execute') or has_function_privilege('authenticated', 'public.growth_item_reopen_core(public.growth_items,text)', 'execute'))::text, 'false');
-- P2: 끝난 항목 — 공고가 다시 열리면 다시 볼 항목(notice_reopened) → [다시 열기]
insert into public.grant_notices (source_id, title, content_hash, apply_end) values ('PBLN_38_RO', '다시 열릴 공고', md5('PBLN_38_RO'), qa.today() - 1);
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g38 select 'itRO', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-c', 'service_id', 'GOV07', 'scope_key', 'notice:PBLN_38_RO', 'title', '다시 열릴 공고 안내',
  'origin', 'manual', 'notice_id', (select id from public.grant_notices where source_id = 'PBLN_38_RO'))))->>'suppressed' from qa.ids where k = 'O';
reset role;
select qa.eq('I14 이미 닫힌 공고로는 항목 안 만듦(notice_closed)', (select v from qa.g38 where k = 'itRO'), 'notice_closed');
update public.grant_notices set apply_end = qa.today() + 20 where source_id = 'PBLN_38_RO';
delete from qa.g38 where k = 'itRO';
set role authenticated;
insert into qa.g38 select 'itRO', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-c', 'service_id', 'GOV07', 'scope_key', 'notice:PBLN_38_RO', 'title', '다시 열릴 공고 안내',
  'origin', 'manual', 'notice_id', (select id from public.grant_notices where source_id = 'PBLN_38_RO'))))->>'id' from qa.ids where k = 'O';
select public.growth_item_review((select v from qa.g38 where k = 'itRO')::uuid, 'approve');
reset role;
update public.grant_notices set apply_end = qa.today() - 1 where source_id = 'PBLN_38_RO';
set role authenticated;
select public.growth_items_sweep((select v from qa.ids where k = 'O'));
select qa.err('I15 공고가 닫힌 채로는 다시 열기 막힘', $q$select public.growth_item_reopen((select v from qa.g38 where k = 'itRO')::uuid)$q$, '공고가 아직 닫혀');
reset role;
update public.grant_notices set apply_end = qa.today() + 30 where source_id = 'PBLN_38_RO';  -- 마감 연장
set role authenticated;
select qa.eq('I16 마감 연장 → 다시 볼 항목에 notice_reopened(끝난 항목은 이 까닭만)', (select x->>'reasons' from jsonb_array_elements(public.growth_items_rereview((select v from qa.ids where k = 'O'))) x where x->>'id' = (select v from qa.g38 where k = 'itRO')), '["notice_reopened"]');
select qa.eq('I17 [다시 열기] → 신규 · 고객에게 보임', (select (r->>'state') || ' ' || (r->>'visible') from (select public.growth_item_reopen((select v from qa.g38 where k = 'itRO')::uuid) r) s), 'new true');
select qa.err('I18 끝나지 않은 항목은 다시 열기 막힘', $q$select public.growth_item_reopen((select v from qa.g38 where k = 'itRO')::uuid)$q$, '끝난 항목만');
-- P2: 승인 대기 = DB 한 곳(고객에게 안 보이는 후보만)
insert into qa.g38 select 'itPend', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g38-c', 'service_id', 'FIN02', 'scope_key', 'year:2027', 'title', '보증 검토 후보')))->>'id' from qa.ids where k = 'O';
select qa.eq('I19 승인 대기 — 승인 전 후보는 있고 · 다시 연 승인 항목은 없음',
  (select count(*) filter (where x->>'id' = (select v from qa.g38 where k = 'itPend'))::text || ' ' || count(*) filter (where x->>'id' = (select v from qa.g38 where k = 'itRO'))::text
     from jsonb_array_elements(public.growth_pending_items((select v from qa.ids where k = 'O'))) x), '1 0');
-- P3: 일괄 발행 — 고객이 숨긴 같은 항목은 '올림' 이어도 보이는 수에서 빠짐
reset role;
update public.growth_items set state = 'hidden' where id = (select v from qa.g38 where k = 'itPend')::uuid;
set role authenticated;
select qa.eq('I20 일괄 발행 — 고객이 숨긴 같은 항목: published 1 · shown 0',
  (select (r->>'published') || ' ' || (r->>'shown') from (select public.growth_items_publish_batch(jsonb_build_array(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g38-c',
     'service_id', 'FIN02', 'scope_key', 'year:2027', 'title', '보증 검토 안내'))) r) s), '1 0');
-- P3: 다시 검증하면(판이 같아도) 켜짐을 내림
select public.growth_source_set('L08', 'full', qa.today() + 60, '시험');
select public.growth_rule_verify('GOV01', '0.1.0', '{L08}', '2026-01-01', null, qa.today() + 60, false, '시험');
select qa.ok('I21 GOV01 켬', $q$select public.growth_rule_set_status('GOV01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', qa.today() + 60, '{L08}', '시험')$q$);
select public.growth_rule_verify('GOV01', '0.1.0', '{L08}', '2026-01-01', null, qa.today() + 90, true, '같은 판 다시 검증');
select qa.eq('I22 같은 판을 다시 검증 → 켜짐 내려감(검증과 켜기는 따로)', (select status from public.growth_rule_status where service_id = 'GOV01'), 'REVIEW_REQUIRED');
-- P3: 홈페이지 계정 — 거뒀다 다시 열면 동의부터 다시 · 스스로 동의 거두기
select public.growth_portal_grant((select v from qa.g38 where k = 'linkA1')::uuid, 'representative', true);
reset role;
select set_config('request.jwt.claim.sub', '38000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('I23 닫았다 다시 연 계정 — 예전 동의 그대로 쓰지 않음(동의 필요)', (public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid))->>'consent_required', 'true');
select public.portal_growth_consent((select v from qa.g38 where k = 'linkA1')::uuid, 'gc-2026-11-30');
select qa.ok('I24 스스로 동의 거두기', $q$select public.portal_growth_consent_revoke((select v from qa.g38 where k = 'linkA1')::uuid)$q$);
select qa.eq('I25 동의 거둔 뒤 — 항목 0 · 동의 필요', (public.portal_growth_items((select v from qa.g38 where k = 'linkA1')::uuid))->>'consent_required', 'true');
reset role;
