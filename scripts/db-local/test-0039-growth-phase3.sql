-- 중앙 성장관리 3단계(0039) 시험 — 로컬 시험 DB(axqa)에서만. test-0038 다음에 돈다. 운영 DB 에는 절대 실행하지 않는다.
--   대표 O(19…a1 · 성장관리 권한 · 업체 g39-a · g39-b) · 내부 팀장 P(19…b1 · 권한 없음 · 업체 g39-p) · 로그인 안 한 사람(anon = 고객사 AX 서버 · 엔진 예약 실행)
--   AX 사용자: A사 대표(rep-39-a001) · A사 담당자(mgr-39-a001 · 초대만 받음)
\set QUIET 1
\set ON_ERROR_STOP 1
reset role;
select set_config('request.jwt.claim.sub', '', false);
create table if not exists qa.g39 (k text primary key, v text);
truncate qa.g39;
grant all on qa.g39 to anon, authenticated;
create or replace function qa.err(label text, q text, want text) returns void language plpgsql as $$
begin execute q; raise notice 'FAIL  % — 막혀야 하는데 통과', label;
exception when others then
  if position(want in sqlerrm) > 0 then raise notice 'PASS  % (막힘: %)', label, sqlerrm;
  else raise notice 'FAIL  % — 다른 까닭으로 막힘: % (기대 %)', label, sqlerrm, want; end if;
end $$;
create or replace function qa.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;
grant execute on all functions in schema qa to anon, authenticated;

do $$ begin
  set local session_replication_role = replica;
  delete from public.growth_engine_run_clients; delete from public.growth_engine_client_state; delete from public.growth_engine_runs;
  delete from public.growth_item_views; delete from public.growth_service_prefs; delete from public.growth_portal_access; delete from public.growth_install_users;
  delete from public.growth_consultation_events; delete from public.growth_consultations; delete from public.growth_connect_reads;
  delete from public.growth_install_secrets; delete from public.growth_installations; delete from public.growth_item_events; delete from public.growth_items;
  delete from public.grant_notice_versions; delete from public.grant_notices; delete from public.grant_collect_runs;
  delete from public.growth_rule_status; delete from public.customer_events where source_type = 'growth_connect';
  update public.growth_source_registry set scope = 'partial', verified_by = null, verified_at = null, review_due = qa.today() + 30 where scope = 'full';
end $$;
-- 기본(안전 모드) — 이 파일은 꺼진 상태부터 잰다(앞 시험이 켜 둔 것을 되돌림)
update public.growth_engine_config set auto_publish = false, cron_enabled = false, paused = false, secret_hash = null, target_workspaces = '{}' where id = 1;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g39-a', v, '(주)에이삼구', '{}' from qa.ids where k = 'O' on conflict (id) do nothing;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g39-b', v, '비삼구(주)', '{}' from qa.ids where k = 'O' on conflict (id) do nothing;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g39-p', v, '팀장 삼구', '{}' from qa.ids where k = 'P' on conflict (id) do nothing;
insert into public.user_capabilities (user_id, capability, note) values ('19000000-0000-0000-0000-0000000000a1', 'can_manage_growth_network', 'qa') on conflict do nothing;
insert into public.grant_notices (source, source_id, title, target, period_text, apply_start, apply_end, url, content_hash) values
  ('bizinfo', 'PBLN_39_A', '2027 지역 AX 전환 지원', '중소기업', '접수 30일', qa.today() - 5, qa.today() + 40, 'https://www.bizinfo.go.kr/39a', md5('39a')),
  ('bizinfo', 'PBLN_39_B', '2027 디지털 바우처', '중소기업', '접수 20일', qa.today() - 5, qa.today() + 30, 'https://www.bizinfo.go.kr/39b', md5('39b')),
  ('bizinfo', 'PBLN_39_C', '2027 시설 지원', '중소기업', '접수 20일', qa.today() - 5, qa.today() + 30, 'https://www.bizinfo.go.kr/39c', md5('39c'));
insert into qa.g39 select 'n' || substr(source_id, 9), id::text from public.grant_notices where source_id like 'PBLN_39_%';

-- ---------- A. 구조 · 기본 꺼짐 ----------
select qa.eq('A1 엔진 표 4개 RLS 켜짐 · anon 권한 0 · 앱 계정 쓰기 0 · 설정 표는 앱 계정도 못 읽음',
  (select count(*) filter (where c.relrowsecurity)::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in
     ('growth_engine_config','growth_engine_runs','growth_engine_run_clients','growth_engine_client_state')) || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and table_name in
     ('growth_engine_config','growth_engine_runs','growth_engine_run_clients','growth_engine_client_state')) || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT','UPDATE','DELETE') and table_name in
     ('growth_engine_config','growth_engine_runs','growth_engine_run_clients','growth_engine_client_state')) || ' ' ||
  has_table_privilege('authenticated', 'public.growth_engine_config', 'select')::text, '4 0 0 false');
select qa.eq('A2 기본 꺼짐 — 자동 공개 · 예약 실행 · 비밀값 없음',
  (select auto_publish::text || ' ' || cron_enabled::text || ' ' || (secret_hash is null)::text from public.growth_engine_config where id = 1), 'false false true');
select qa.eq('A3 AX 쓰기 함수 5 + 사용자 관리가 모두 쓰기 막기를 부름(직접 RPC 도 같은 자리)',
  (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%growth_connect_write_guard(p_key)%'
     and p.proname in ('growth_connect_set_state_v2', 'growth_connect_service_pref', 'growth_connect_seen', 'growth_connect_consult_v2', 'growth_connect_users')), '5');
select qa.eq('A4 예전(0037) 쓰기 함수는 v2 를 지난다(같은 막기)',
  (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('growth_connect_set_state', 'growth_connect_consult') and p.prosrc like '%_v2(%'), '2');

-- 규칙 GOV02 켜기(출처 L08 full · 1.0.0 전문가 검증)
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('A5 GOV02 1.0.0 켬', $q$select public.growth_source_set('L08', 'full', qa.today() + 30), public.growth_rule_verify('GOV02', '1.0.0', '{L08}', qa.today() - 30, null, qa.today() + 30, true, ''), public.growth_rule_set_status('GOV02', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{L08}', '')$q$);
-- A사 승인 항목(공고 A) · B사 자동 항목은 D 에서
insert into qa.g39 select 'itA', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-a', 'service_id', 'GOV02', 'scope_key', 'notice:PBLN_39_A', 'title', 'AX 전환 지원',
  'notice_id', (select v from qa.g39 where k = 'nA'), 'origin', 'manual', 'eligibility', 'precheck', 'customer_fit', 'HIGH')))->>'id' from qa.ids where k = 'O';
select qa.eq('A6 승인 항목 → 보임', ((public.growth_item_review((select v from qa.g39 where k = 'itA')::uuid, 'approve'))->>'visible'), 'true');
insert into qa.g39 select 'itA2', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-a', 'service_id', 'GOV03', 'scope_key', 'notice:PBLN_39_C', 'title', '시설 지원',
  'notice_id', (select v from qa.g39 where k = 'nC'), 'origin', 'manual', 'eligibility', 'precheck')))->>'id' from qa.ids where k = 'O';
select qa.ok('A7 둘째 승인 항목', $q$select public.growth_item_review((select v from qa.g39 where k = 'itA2')::uuid, 'approve')$q$);
insert into qa.g39 select 'instA', (public.growth_install_create(v, 'g39-a', 'A사 AX', 'ax-39-a', 'LIVE', '{growth_items,consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g39 select 'linkA', (public.growth_install_issue_link((select v from qa.g39 where k = 'instA')::uuid, 30))->>'link_token';
reset role;

-- ---------- B. 바뀐 예전 키 = 읽기 전용(모든 쓰기 · 직접 RPC) ----------
set role anon;
insert into qa.g39 select 'keyOld', (public.growth_connect_exchange_v2((select v from qa.g39 where k = 'linkA'), '김대표', '{growth_items,consultations}', 'rep-39-a001', 'gc-2026-11-30'))->>'api_key';
select qa.ok('B0 대표가 담당자 초대(지금 키)', $q$select public.growth_connect_users((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', 'invite', 'mgr-39-a001')$q$);
insert into qa.g39 select 'keyNew', (public.growth_connect_rotate_key((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001'))->>'api_key';
select qa.eq('B1 예전 키 — 항목 읽기는 됨(60분 틈)',
  (select (jsonb_array_length((public.growth_connect_items_v2((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001'))->'items') >= 1)::text), 'true');
select qa.ok('B2 예전 키 — 상담 목록 읽기는 됨', $q$select public.growth_connect_consults_v2((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001')$q$);
select qa.ok('B3 예전 키 — 사용자 목록 읽기는 됨', $q$select public.growth_connect_users((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', 'list')$q$);
select qa.ok('B3b 예전 키 — 인사(hello) 읽기는 됨', $q$select public.growth_connect_hello_v2((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001')$q$);
select qa.err('B4 예전 키 — 항목 상태 바꾸기 막힘', $q$select public.growth_connect_set_state_v2((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', (select v from qa.g39 where k = 'itA')::uuid, 'interested')$q$, 'key_superseded');
select qa.err('B5 예전 키 — 서비스 전체 숨김 막힘', $q$select public.growth_connect_service_pref((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', 'GOV03', 'hidden')$q$, 'key_superseded');
select qa.err('B6 예전 키 — 열람 적기 막힘', $q$select public.growth_connect_seen((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', array[(select v from qa.g39 where k = 'itA')::uuid])$q$, 'key_superseded');
select qa.err('B7 예전 키 — 상담 신청 막힘', $q$select public.growth_connect_consult_v2((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', '{grant}', '문의', 'idem-39-old-0001')$q$, 'key_superseded');
select qa.err('B8 예전 키 — 초대 막힘', $q$select public.growth_connect_users((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', 'invite', 'mgr-39-a002')$q$, 'key_superseded');
select qa.err('B9 예전 키 — (담당자) 자기 동의도 막힘', $q$select public.growth_connect_users((select v from qa.g39 where k = 'keyOld'), 'mgr-39-a001', 'consent', null, 'gc-2026-11-30', '{growth_items}')$q$, 'key_superseded');
select qa.err('B10 예전 키 — 자기 철회도 막힘', $q$select public.growth_connect_users((select v from qa.g39 where k = 'keyOld'), 'mgr-39-a001', 'revoke')$q$, 'key_superseded');
select qa.err('B11 예전 키 — 남 거두기 막힘', $q$select public.growth_connect_users((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001', 'revoke', 'mgr-39-a001')$q$, 'key_superseded');
select qa.err('B12 예전 키 — 키 다시 바꾸기 막힘', $q$select public.growth_connect_rotate_key((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001')$q$, 'key_superseded');
reset role;
select qa.eq('B13 막힌 쓰기는 흔적 0(상담 · 열람 · 서비스 숨김 · 상태)',
  (select count(*)::text from public.growth_consultations where operations_client_id = 'g39-a') || ' ' ||
  (select count(*)::text from public.growth_item_views where item_id = (select v from qa.g39 where k = 'itA')::uuid) || ' ' ||
  (select count(*)::text from public.growth_service_prefs where operations_client_id = 'g39-a') || ' ' ||
  (select state from public.growth_items where id = (select v from qa.g39 where k = 'itA')::uuid), '0 0 0 new');
set role anon;
select qa.eq('B14 새 키 — 상태 바꾸기 됨', (select (public.growth_connect_set_state_v2((select v from qa.g39 where k = 'keyNew'), 'rep-39-a001', (select v from qa.g39 where k = 'itA')::uuid, 'interested'))->>'state'), 'interested');
select qa.eq('B15 새 키 — 담당자 자기 동의 됨', (select (public.growth_connect_users((select v from qa.g39 where k = 'keyNew'), 'mgr-39-a001', 'consent', null, 'gc-2026-11-30', '{growth_items}'))->>'status'), 'active');
select qa.eq('B16 새 키 — 상담 신청 됨', (select (public.growth_connect_consult_v2((select v from qa.g39 where k = 'keyNew'), 'rep-39-a001', '{grant}', '문의', 'idem-39-new-0001', (select v from qa.g39 where k = 'itA')::uuid))->>'status'), 'received');
reset role;
update public.growth_install_secrets set expires_at = now() - interval '1 second' where superseded_at is not null and installation_id = (select v from qa.g39 where k = 'instA')::uuid;
set role anon;
select qa.err('B17 60분이 지나면 예전 키로는 읽기도 막힘', $q$select public.growth_connect_items_v2((select v from qa.g39 where k = 'keyOld'), 'rep-39-a001')$q$, 'not found');
reset role;

-- ---------- C. 금액 검증 = 그 공고 판 · 공식 원문 주소 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.err('C1 원문 주소 없이 검증 막힘', $q$select public.growth_notice_set_amount((select v from qa.g39 where k = 'nA')::uuid, '{"per_company_max": 50000000, "source": "공고문 2쪽", "verified": true}')$q$, '주소');
select qa.err('C2 http 가 아닌 주소 막힘', $q$select public.growth_notice_set_amount((select v from qa.g39 where k = 'nA')::uuid, '{"per_company_max": 50000000, "source": "공고문", "source_url": "javascript:alert(1)", "verified": true}')$q$, 'http');
select qa.eq('C3 원문 주소와 함께 검증 → 그때 판 1 에 묶임',
  (select (r->>'verified') || ' ' || (r->>'version') from (select public.growth_notice_set_amount((select v from qa.g39 where k = 'nA')::uuid,
     '{"per_company_max": 50000000, "source": "공고문 2쪽 지원 내용", "source_url": "https://www.bizinfo.go.kr/39a", "verified": true}') r) s), 'true 1');
select qa.ok('C4 출처 글 안의 주소도 원문 주소로 인정(공고 B)', $q$select public.growth_notice_set_amount((select v from qa.g39 where k = 'nB')::uuid, '{"range_max": 30000000, "source": "공고문 https://www.bizinfo.go.kr/39b 3쪽", "verified": true}')$q$);
reset role;
select qa.eq('C5 고객 금액 — 검증된 판이면 그대로', (select (a->>'verified') || ' ' || (a->>'per_company_max') from (select public.growth_notice_amount_public((select v from qa.g39 where k = 'nA')::uuid) a) s), 'true 50000000');
-- 기간만 바뀐 판(마감 연장) — 금액 검증은 이어 간다
update public.grant_notices set version = version + 1, apply_end = apply_end + 7, period_text = '접수 37일', content_hash = md5('39a-2') where source_id = 'PBLN_39_A';
select qa.eq('C6 기간만 바뀐 판 → 변경 종류 period · 금액 검증 이어 감',
  (select last_change_kind || ' ' || (amount_verified_version = version)::text from public.grant_notices where source_id = 'PBLN_39_A') || ' ' ||
  (select a->>'verified' from (select public.growth_notice_amount_public((select v from qa.g39 where k = 'nA')::uuid) a) s), 'period true true');
-- 자격 조건(대상)이 바뀐 판 — 금액은 다시 확인
update public.grant_notices set version = version + 1, target = '창업 7년 이내 중소기업', content_hash = md5('39a-3') where source_id = 'PBLN_39_A';
select qa.eq('C7 자격 조건이 바뀐 판 → 변경 종류 eligibility · 고객 금액 = 다시 확인 중(예전 금액 0)',
  (select last_change_kind from public.grant_notices where source_id = 'PBLN_39_A') || ' ' ||
  (select (a->>'verified') || ' ' || (a->>'label') || ' ' || (a ? 'per_company_max')::text from (select public.growth_notice_amount_public((select v from qa.g39 where k = 'nA')::uuid) a) s),
  'eligibility false 공고가 바뀌어 다시 확인 중 false');
set role anon;
select qa.eq('C8 상담 중인 고객(관심 → 상담 요청) — 항목은 보이고 금액은 다시 확인 중',
  (select (x->'amount'->>'verified') || ' ' || (x->'amount'->>'label') from jsonb_array_elements((public.growth_connect_items_v2((select v from qa.g39 where k = 'keyNew'), 'rep-39-a001'))->'items') x
    where x->>'id' = (select v from qa.g39 where k = 'itA')), 'false 공고가 바뀌어 다시 확인 중');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('C9 다시 볼 까닭 — 공고 바뀜 · 자격 조건 바뀜 · 금액 다시 확인',
  (select string_agg(r, ',' order by r) from jsonb_array_elements(public.growth_items_rereview((select v from qa.ids where k = 'O'))) x, jsonb_array_elements_text(x->'reasons') r
    where x->>'id' = (select v from qa.g39 where k = 'itA') and r in ('notice_changed', 'notice_eligibility_changed', 'amount_stale')), 'amount_stale,notice_changed,notice_eligibility_changed');
select qa.ok('C10 지금 판으로 다시 검증', $q$select public.growth_notice_set_amount((select v from qa.g39 where k = 'nA')::uuid, '{"per_company_max": 40000000, "source": "정정 공고문", "source_url": "https://www.bizinfo.go.kr/39a", "verified": true}')$q$);
reset role;
select qa.eq('C11 다시 검증 → 고객 금액 새 값', (select (a->>'verified') || ' ' || (a->>'per_company_max') from (select public.growth_notice_amount_public((select v from qa.g39 where k = 'nA')::uuid) a) s), 'true 40000000');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('C12 담당자가 정정 공고로 표시', $q$select public.growth_notice_set_status((select v from qa.g39 where k = 'nA')::uuid, 'corrected', '첨부 정정')$q$);
reset role;
select qa.eq('C13 정정 → 변경 종류 corrected · 금액 다시 확인', (select last_change_kind from public.grant_notices where source_id = 'PBLN_39_A') || ' ' ||
  (select a->>'verified' from (select public.growth_notice_amount_public((select v from qa.g39 where k = 'nA')::uuid) a) s), 'corrected false');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('C14 공고 C 취소 표시', $q$select public.growth_notice_set_status((select v from qa.g39 where k = 'nC')::uuid, 'cancelled', '')$q$);
select qa.err('C15 취소된 공고 금액 검증 막힘', $q$select public.growth_notice_set_amount((select v from qa.g39 where k = 'nC')::uuid, '{"per_company_max": 1, "source": "x", "source_url": "https://www.bizinfo.go.kr/39c", "verified": true}')$q$, '취소');
reset role;

-- ---------- D. 자동 추천 자격 판정의 판 · 자동 공개 스위치 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g39 select 'itAuto', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-b', 'service_id', 'GOV02', 'scope_key', 'notice:PBLN_39_B', 'title', '디지털 바우처',
  'notice_id', (select v from qa.g39 where k = 'nB'), 'origin', 'auto', 'eligibility', 'confirmed', 'customer_fit', 'HIGH', 'rule_version', '1.0.0',
  'eligibility_basis_date', qa.today() - 3, 'eligibility_evidence', jsonb_build_object('kind', 'grant', 'needs', '[]'::jsonb, 'hard', false), 'profile_hash', 'hash-b-1')))->>'id' from qa.ids where k = 'O';
reset role;
select qa.eq('D1 판정 판이 저장됨(규칙 1.0.0 · 공고 판 · 기준일 · 유효기간 · 근거 · 지문)',
  (select eligibility_rule_version || ' ' || (eligibility_notice_version = (select version from public.grant_notices where id = notice_id))::text || ' ' ||
          (eligibility_basis_date = qa.today() - 3)::text || ' ' || (eligibility_valid_until between qa.today() and qa.today() + 60)::text || ' ' ||
          (eligibility_evidence ->> 'kind') || ' ' || eligibility_profile_hash from public.growth_items where id = (select v from qa.g39 where k = 'itAuto')::uuid),
  '1.0.0 true true true grant hash-b-1');
select qa.eq('D2 자동 공개 꺼짐(기본) → 관문을 다 지나도 안 보임 · 종류 = 자동 공개 가능',
  (select public.growth_item_visible(i)::text || ' ' || public.growth_item_category(i) from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid), 'false auto_ready');
update public.growth_engine_config set auto_publish = true where id = 1;
select qa.eq('D3 대표가 SQL 로 켬 → 보임', (select public.growth_item_visible(i)::text || ' ' || public.growth_item_category(i) from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid), 'true visible');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('D4 규칙 판을 1.1.0 으로 올림(검증 · 켜기)', $q$select public.growth_rule_verify('GOV02', '1.1.0', '{L08}', qa.today() - 30, null, qa.today() + 30, true, ''), public.growth_rule_set_status('GOV02', 'ACTIVE', 'PUBLIC_AUTO', '1.1.0', qa.today() + 30, '{L08}', '')$q$);
reset role;
select qa.eq('D5 예전 판(1.0.0) 판정 → 새 판의 자동 공개 관문을 못 지남 · 검토 중 · 까닭 = 규칙 판 바뀜',
  (select public.growth_item_visible(i)::text || ' ' || public.growth_item_category(i) || ' ' || ('eligibility_rule_changed' = any (public.growth_item_rereview_reasons(i, true)))::text
     from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid), 'false under_review true');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('D6 새 판으로 다시 평가 → 같은 줄 고쳐 씀(새 줄 · 새 알림 0)',
  (select (r->>'created') || ' ' || (r->>'refreshed') from (select public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-b', 'service_id', 'GOV02', 'scope_key', 'notice:PBLN_39_B',
     'title', '디지털 바우처', 'notice_id', (select v from qa.g39 where k = 'nB'), 'origin', 'auto', 'eligibility', 'confirmed', 'customer_fit', 'HIGH', 'rule_version', '1.1.0', 'profile_hash', 'hash-b-1')) r
     from qa.ids where k = 'O') s), 'false true');
reset role;
select qa.eq('D7 다시 보임 · 항목 1줄 · 만든 기록 1줄',
  (select public.growth_item_visible(i)::text from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid) || ' ' ||
  (select count(*)::text from public.growth_items where operations_client_id = 'g39-b' and scope_key = 'notice:PBLN_39_B') || ' ' ||
  (select count(*)::text from public.growth_item_events where item_id = (select v from qa.g39 where k = 'itAuto')::uuid), 'true 1 1');
update public.growth_items set eligibility_valid_until = qa.today() - 1 where id = (select v from qa.g39 where k = 'itAuto')::uuid;
select qa.eq('D8 판정 유효기간이 지남 → 안 보임 · 까닭 = 유효기간 지남',
  (select public.growth_item_visible(i)::text || ' ' || ('eligibility_expired' = any (public.growth_item_rereview_reasons(i, true)))::text from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid), 'false true');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('D9 엔진이 다시 평가(유효기간 새로)', $q$select public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g39-b', 'service_id', 'GOV02', 'scope_key', 'notice:PBLN_39_B',
     'title', '디지털 바우처', 'notice_id', (select v from qa.g39 where k = 'nB'), 'origin', 'auto', 'eligibility', 'confirmed', 'customer_fit', 'HIGH', 'rule_version', '1.1.0', 'profile_hash', 'hash-b-1'))$q$);
reset role;
select qa.eq('D10 다시 보임', (select public.growth_item_visible(i)::text from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid), 'true');
-- 담당자가 확인한 자격은 엔진이 다시 계산해도 덮지 않는다(독립 확인 — 전체 흐름 시험에서 찾음)
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g39 select 'itStaff', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-a', 'service_id', 'CERT02', 'scope_key', 'cert:mainbiz:qa', 'title', '메인비즈 준비',
  'origin', 'auto', 'eligibility', 'precheck', 'rule_version', '0.1.0')))->>'id' from qa.ids where k = 'O';
select qa.ok('D10a 담당자 자격 확인', $q$select public.growth_item_set_eligibility((select v from qa.g39 where k = 'itStaff')::uuid, 'confirmed', '확인서 봄')$q$);
select qa.ok('D10b 엔진이 다시 평가(precheck · 새 지문)', $q$select public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g39-a', 'service_id', 'CERT02',
  'scope_key', 'cert:mainbiz:qa', 'title', '메인비즈 준비(새 글)', 'origin', 'auto', 'eligibility', 'precheck', 'rule_version', '0.1.0', 'profile_hash', 'hash-a-x'))$q$);
reset role;
select qa.eq('D10c 담당자 확인 그대로(confirmed · 확인한 사람 · 근거 staff) · 글은 새로',
  (select eligibility || ' ' || (eligibility_by is not null)::text || ' ' || (eligibility_evidence ->> 'by') || ' ' || title from public.growth_items where id = (select v from qa.g39 where k = 'itStaff')::uuid),
  'confirmed true staff 메인비즈 준비(새 글)');
-- 승인된 항목 + 회사 정보가 바뀜(지문이 다름) → 다시 볼 항목 표시(내용은 그대로 · 고객 화면은 그대로)
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('D11 승인 항목에 첫 지문(기준선) — 표시 0',
  coalesce((select r->>'stale' from (select public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-a', 'service_id', 'GOV03', 'scope_key', 'notice:PBLN_39_C',
     'title', 'x', 'origin', 'auto', 'profile_hash', 'hash-a-1')) r from qa.ids where k = 'O') s), '없음'), '없음');
select qa.eq('D12 회사 정보가 바뀐 지문 → 회사 정보 바뀜 표시',
  (select r->>'stale' from (select public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-a', 'service_id', 'GOV03', 'scope_key', 'notice:PBLN_39_C',
     'title', 'x', 'origin', 'auto', 'profile_hash', 'hash-a-2')) r from qa.ids where k = 'O') s), 'client_info_changed');
select qa.eq('D13 승인 항목 내용(제목)은 그대로 · 다시 볼 까닭에 회사 정보 바뀜',
  (select title from public.growth_items where id = (select v from qa.g39 where k = 'itA2')::uuid) || ' ' ||
  (select ('client_info_changed' = any (array(select jsonb_array_elements_text(x->'reasons'))))::text from jsonb_array_elements(public.growth_items_rereview((select v from qa.ids where k = 'O'))) x
    where x->>'id' = (select v from qa.g39 where k = 'itA2')), '시설 지원 true');
select qa.ok('D14 담당자가 다시 보고 승인', $q$select public.growth_item_review((select v from qa.g39 where k = 'itA2')::uuid, 'approve')$q$);
select qa.eq('D15 승인하면 표시 지워짐', (select coalesce(eligibility_stale, '없음') from public.growth_items where id = (select v from qa.g39 where k = 'itA2')::uuid), '없음');
reset role;
-- 담당자 자격 확인도 그때의 규칙 판 · 공고 판 · 기준일 · 유효기간에 묶인다
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('D16 담당자 자격 확인', $q$select public.growth_item_set_eligibility((select v from qa.g39 where k = 'itA')::uuid, 'confirmed', '확인서 봄')$q$);
reset role;
select qa.eq('D17 확인 = 지금 규칙 판 · 지금 공고 판 · 오늘 · 180일 안 · 확인한 사람 기록',
  (select eligibility_rule_version || ' ' || (eligibility_notice_version = (select version from public.grant_notices where id = notice_id))::text || ' ' || (eligibility_basis_date = qa.today())::text
          || ' ' || (eligibility_valid_until <= qa.today() + 180)::text || ' ' || (eligibility_evidence ->> 'by') from public.growth_items where id = (select v from qa.g39 where k = 'itA')::uuid),
  '1.1.0 true true true staff');
select qa.eq('D18 고객 모양에 판정 판 칸 0(규칙 판 · 기준일 · 유효기간 · 근거 · 지문 · 종류)',
  (select bool_or(x ? 'eligibility_rule_version' or x ? 'eligibility_basis_date' or x ? 'eligibility_valid_until' or x ? 'eligibility_evidence' or x ? 'eligibility_profile_hash'
                  or x ? 'category' or x ? 'engine_run_id' or x::text like '%hash-%')::text
     from jsonb_array_elements(public.growth_preview_items((select v from qa.ids where k = 'O'), 'g39-b')) x), 'false');
update public.growth_engine_config set auto_publish = false where id = 1;
select qa.eq('D19 다시 끄면(안전 모드) 자동 항목은 그 순간 0 · 승인 항목(상담 중)은 그대로',
  (select public.growth_item_visible(i)::text from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid) || ' ' ||
  (select public.growth_item_visible(i)::text from public.growth_items i where id = (select v from qa.g39 where k = 'itA')::uuid), 'false true');

-- ---------- E. 중앙 엔진 실행(수동 · 예약) ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g39 select 'run1', (public.growth_engine_begin(v, null, 'manual:qa-39-0001', '3.0.0'))->>'run_id' from qa.ids where k = 'O';
select qa.eq('E1 대표 수동 실행 시작 — 전체 · 업체 수 = 작업공간의 보관 안 된 업체',
  (select scope || ' ' || trigger || ' ' || status || ' ' || (clients_total = (select count(*) from public.operations_clients c where c.workspace_id = r.workspace_id and coalesce(c.payload ->> 'archivedAt', '') = ''))::text
     from public.growth_engine_runs r where id = (select v from qa.g39 where k = 'run1')::uuid), 'all manual running true');
select qa.eq('E2 같은 열쇠로 다시 → 같은 실행(도는 중)', (select (r->>'run_id' = (select v from qa.g39 where k = 'run1'))::text || ' ' || (r->>'already') from (select public.growth_engine_begin(v, null, 'manual:qa-39-0001', '3.0.0') r from qa.ids where k = 'O') s), 'true true');
select qa.eq('E3 다른 열쇠 — 도는 실행이 있으면 막음', (select r->>'locked' from (select public.growth_engine_begin(v, null, 'manual:qa-39-0002', '3.0.0') r from qa.ids where k = 'O') s), 'true');
select qa.eq('E4 업체 읽기 — 그 작업공간 것만(팀장 업체 0) · 이름 순',
  (select (bool_or(x->>'id' = 'g39-a') and bool_or(x->>'id' = 'g39-b') and not bool_or(x->>'id' = 'g39-p'))::text from jsonb_array_elements(public.growth_engine_clients((select v from qa.g39 where k = 'run1')::uuid, 'g39', 50)) x), 'true');
select qa.eq('E5 멈춘 자리 다음부터 — g39-a 다음은 g39-a 0',
  (select count(*)::text from jsonb_array_elements(public.growth_engine_clients((select v from qa.g39 where k = 'run1')::uuid, 'g39-a', 50)) x where x->>'id' <= 'g39-a'), '0');
select qa.eq('E6 공고 읽기 — 취소된 공고(C) 0 · 열린 공고 A · B',
  (select (bool_or(x->>'source_id' = 'PBLN_39_A') and bool_or(x->>'source_id' = 'PBLN_39_B') and not bool_or(x->>'source_id' = 'PBLN_39_C'))::text from jsonb_array_elements(public.growth_engine_notices((select v from qa.g39 where k = 'run1')::uuid)) x), 'true');
-- B사: 예전 자동 후보 하나(이번 평가에서 안 나올 것) 미리
insert into qa.g39 select 'itOld', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-b', 'service_id', 'FIS01', 'scope_key', 'year:2026', 'title', '가결산',
  'origin', 'auto', 'eligibility', 'confirmed', 'rule_version', '0.1.0')))->>'id' from qa.ids where k = 'O';
select qa.eq('E7 업체 한 곳 넣기 — 새 후보 1 · 고쳐 씀 0 · 예전 후보 표시 1 · 종류별 수',
  (select (r->>'created') || ' ' || (r->>'refreshed') || ' ' || (r->>'stale') || ' ' || (r->'counts'->>'asks')
     from (select public.growth_engine_put_client((select v from qa.g39 where k = 'run1')::uuid, 'g39-b',
       jsonb_build_array(
         jsonb_build_object('service_id', 'GOV02', 'scope_key', 'notice:PBLN_39_B', 'title', '디지털 바우처', 'notice_id', (select v from qa.g39 where k = 'nB'), 'eligibility', 'confirmed', 'customer_fit', 'HIGH', 'rule_version', '1.1.0', 'eligibility_rule_version', '1.1.0'),
         jsonb_build_object('service_id', 'CERT02', 'scope_key', 'cert:mainbiz:none', 'title', '메인비즈 준비', 'eligibility', 'precheck', 'rule_version', '0.1.0', 'eligibility_valid_until', qa.today() + 20,
                            'workspace_id', (select v from qa.ids where k = 'P'), 'client_id', 'g39-p')),
       '[{"serviceId":"TAX01","ask":"최근 5년 법인세 신고서"}]'::jsonb, 'hash-b-1') r) s), '1 0 1 1');
select qa.eq('E8 줄에 적은 다른 작업공간 · 업체는 무시 — 실행의 작업공간 · 업체로만 들어감',
  (select count(*)::text from public.growth_items where scope_key = 'cert:mainbiz:none' and operations_client_id = 'g39-b') || ' ' ||
  (select count(*)::text from public.growth_items where operations_client_id = 'g39-p'), '1 0');
reset role;
select qa.eq('E9 이번에 안 나온 예전 자동 후보 → 지우지 않고 표시(not_produced) · 자동 공개 관문에서 빠짐',
  (select eligibility_stale || ' ' || public.growth_item_verdict_current(i)::text from public.growth_items i where id = (select v from qa.g39 where k = 'itOld')::uuid), 'not_produced false');
set role authenticated;
select qa.eq('E10 같은 업체를 다시 넣어도 새 줄 0(중복 추천 0)',
  (select (r->>'created') from (select public.growth_engine_put_client((select v from qa.g39 where k = 'run1')::uuid, 'g39-b',
       jsonb_build_array(jsonb_build_object('service_id', 'GOV02', 'scope_key', 'notice:PBLN_39_B', 'title', '디지털 바우처', 'notice_id', (select v from qa.g39 where k = 'nB'), 'eligibility', 'confirmed', 'customer_fit', 'HIGH', 'rule_version', '1.1.0'),
                         jsonb_build_object('service_id', 'CERT02', 'scope_key', 'cert:mainbiz:none', 'title', '메인비즈 준비', 'eligibility', 'precheck', 'rule_version', '0.1.0')),
       '[]'::jsonb, 'hash-b-1') r) s) || ' ' ||
  (select count(*)::text from public.growth_items where operations_client_id = 'g39-b' and scope_key in ('notice:PBLN_39_B', 'cert:mainbiz:none')), '0 2');
select qa.eq('E11 업체 상태 — 종류별 수(고객에게 보임 0 = 안전 모드) · 받을 자료',
  (select (counts ? 'visible')::text || ' ' || coalesce(counts->>'auto_ready', '0') || ' ' || jsonb_array_length(asks)::text || ' ' || status
     from public.growth_engine_client_state where operations_client_id = 'g39-b'), 'false 1 0 ok');
select qa.err('E12 다른 작업공간 업체 넣기 막힘', $q$select public.growth_engine_put_client((select v from qa.g39 where k = 'run1')::uuid, 'g39-p', '[]'::jsonb)$q$, 'not found');
select qa.err('E13 한 업체 61줄 막힘', $q$select public.growth_engine_put_client((select v from qa.g39 where k = 'run1')::uuid, 'g39-a', (select jsonb_agg(jsonb_build_object('service_id', 'GOV02', 'scope_key', 'k' || g, 'title', 't')) from generate_series(1, 61) g))$q$, '0~60');
select qa.ok('E14 업체 한 곳 실패 기록(그 업체만)', $q$select public.growth_engine_client_error((select v from qa.g39 where k = 'run1')::uuid, 'g39-a', 'Engine Error! <x>')$q$);
select qa.eq('E15 실패 기록 — 이름은 짧은 글자만 · 실행 셈', (select error_code from public.growth_engine_run_clients where run_id = (select v from qa.g39 where k = 'run1')::uuid and client_id = 'g39-a') || ' ' ||
  (select clients_done::text || ' ' || clients_failed::text || ' ' || cursor from public.growth_engine_runs where id = (select v from qa.g39 where k = 'run1')::uuid), 'engineerrorx 1 1 g39-b');
select qa.eq('E16 끝(done) → 실패 업체가 있으면 일부(partial)', (select (public.growth_engine_finish((select v from qa.g39 where k = 'run1')::uuid, 'done'))->>'status'), 'partial');
select qa.eq('E17 같은 열쇠 → 멈춘 자리부터 이어 하기(두 번째 시도)', (select (r->>'resumed') || ' ' || (r->>'cursor') || ' ' || (r->>'attempts') from (select public.growth_engine_begin(v, null, 'manual:qa-39-0001', '3.0.0') r from qa.ids where k = 'O') s), 'true g39-b 2');
select qa.ok('E18 센터에서 멈춤', $q$select public.growth_engine_set((select v from qa.ids where k = 'O'), 'pause')$q$);
select qa.err('E19 멈춘 동안 넣기 막힘', $q$select public.growth_engine_put_client((select v from qa.g39 where k = 'run1')::uuid, 'g39-a', '[]'::jsonb)$q$, 'engine_paused');
select qa.eq('E20 멈춘 동안 새 시작 0', (select r->>'paused' from (select public.growth_engine_begin(v, null, 'manual:qa-39-0003', '3.0.0') r from qa.ids where k = 'O') s), 'true');
select qa.eq('E21 멈춤으로 끝', (select (public.growth_engine_finish((select v from qa.g39 where k = 'run1')::uuid, 'stopped', 'paused'))->>'status'), 'stopped');
select qa.ok('E22 다시 켬', $q$select public.growth_engine_set((select v from qa.ids where k = 'O'), 'resume')$q$);
select qa.eq('E23 다시 켠 뒤 같은 열쇠 → 이어 하기(세 번째)', (select (r->>'resumed') || ' ' || (r->>'attempts') from (select public.growth_engine_begin(v, null, 'manual:qa-39-0001', '3.0.0') r from qa.ids where k = 'O') s), 'true 3');
select qa.eq('E24 다 됨', (select (public.growth_engine_finish((select v from qa.g39 where k = 'run1')::uuid, 'done'))->>'status'), 'partial');
select qa.eq('E25 업체 한 곳 실행(g39-a) — 범위 client · 업체 수 1',
  (select (r->>'total') from (select public.growth_engine_begin(v, 'g39-a', 'manual:qa-39-0004', '3.0.0') r from qa.ids where k = 'O') s), '1');
select qa.err('E26 한 곳 실행에 다른 업체 넣기 막힘', $q$select public.growth_engine_put_client((select id from public.growth_engine_runs where idempotency_key = 'manual:qa-39-0004'), 'g39-b', '[]'::jsonb)$q$, 'not found');
select qa.ok('E27 한 곳 실행 끝', $q$select public.growth_engine_finish((select id from public.growth_engine_runs where idempotency_key = 'manual:qa-39-0004'), 'done')$q$);
select qa.eq('E28 센터 상태 — 설정(비밀값 · 해시 0) · 최근 실행 · 업체별 결과',
  (select (s->'config'->>'paused') || ' ' || (s->'config'->>'auto_publish') || ' ' || (s->'config'->>'cron_enabled') || ' ' || (s::text like '%secret_hash%')::text || ' '
          || (jsonb_array_length(s->'runs') >= 2)::text || ' ' || (select count(*)::text from jsonb_array_elements(s->'clients') c where c->>'client_id' in ('g39-a', 'g39-b'))
     from (select public.growth_engine_status((select v from qa.ids where k = 'O')) s) x), 'false false false false true 2');
reset role;
-- 권한 — 팀장 · anon · 예약 실행(비밀값 · 켜짐 · 대상)
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.err('E29 팀장 — 대표 작업공간 실행 막힘', $q$select public.growth_engine_begin((select v from qa.ids where k = 'O'), null, 'manual:qa-39-p001')$q$, 'not allowed');
select qa.err('E30 팀장 — 자기 작업공간도 권한 없으면 막힘', $q$select public.growth_engine_begin((select v from qa.ids where k = 'P'), null, 'manual:qa-39-p002')$q$, 'not allowed');
select qa.err('E31 팀장 — 엔진 상태 막힘', $q$select public.growth_engine_status((select v from qa.ids where k = 'O'))$q$, 'not allowed');
select qa.err('E32 팀장 — 멈춤 막힘', $q$select public.growth_engine_set((select v from qa.ids where k = 'O'), 'pause')$q$, 'not allowed');
select qa.eq('E33 팀장 — 실행 기록 표 직접 읽기 0줄', (select count(*)::text from public.growth_engine_runs), '0');
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select qa.err('E34 anon — 비밀값 없이 실행 막힘', $q$select public.growth_engine_begin((select v from qa.ids where k = 'O'), null, 'cron:qa-39-0001')$q$, 'not allowed');
select qa.err('E35 anon — 비밀값이 설정 전이면 막힘', $q$select public.growth_engine_begin((select v from qa.ids where k = 'O'), null, 'cron:qa-39-0001', '3.0.0', 'qa-engine-secret-0123456789abcdef')$q$, 'not allowed');
select qa.no('E36 anon — 실행 표 직접 읽기 막힘', $q$select * from public.growth_engine_runs$q$);
reset role;
update public.growth_engine_config set secret_hash = sha256(convert_to('qa-engine-secret-0123456789abcdef', 'UTF8')) where id = 1;
set role anon;
select qa.err('E37 비밀값은 맞아도 예약 실행이 꺼져 있으면 막힘', $q$select public.growth_engine_begin((select v from qa.ids where k = 'O'), null, 'cron:qa-39-0001', '3.0.0', 'qa-engine-secret-0123456789abcdef')$q$, 'engine disabled');
reset role;
update public.growth_engine_config set cron_enabled = true where id = 1;
set role anon;
select qa.err('E38 켜져 있어도 대상 작업공간이 아니면 막힘', $q$select public.growth_engine_begin((select v from qa.ids where k = 'O'), null, 'cron:qa-39-0001', '3.0.0', 'qa-engine-secret-0123456789abcdef')$q$, 'not allowed');
select qa.err('E39 틀린 비밀값 막힘', $q$select public.growth_engine_targets('qa-engine-secret-WRONG-0123456789')$q$, 'not allowed');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('E40 대표가 이 작업공간을 예약 대상으로', (select (public.growth_engine_set((select v from qa.ids where k = 'O'), 'target_on'))->>'cron_target'), 'true');
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
insert into qa.g39 select 'runC', (public.growth_engine_begin(v, null, 'cron:qa-39-0001', '3.0.0', 'qa-engine-secret-0123456789abcdef'))->>'run_id' from qa.ids where k = 'O';
reset role;
select qa.eq('E41 예약 실행 시작(비밀값 길) · 대상 목록 = 이 작업공간',
  (select trigger || ' ' || status from public.growth_engine_runs where id = (select v from qa.g39 where k = 'runC')::uuid) || ' ' ||
  (select (public.growth_engine_targets('qa-engine-secret-0123456789abcdef') ? (select v::text from qa.ids where k = 'O'))::text), 'cron running true');
set role anon;
select qa.eq('E42 예약 실행이 넣은 새 항목 — 만든 사람 system',
  (select (r->>'created') from (select public.growth_engine_put_client((select v from qa.g39 where k = 'runC')::uuid, 'g39-a',
     jsonb_build_array(jsonb_build_object('service_id', 'CERT03', 'scope_key', 'cert:innobiz:none', 'title', '이노비즈 준비', 'eligibility', 'precheck', 'rule_version', '0.1.0')),
     '[]'::jsonb, 'hash-a-2', 'qa-engine-secret-0123456789abcdef') r) s), '1');
select qa.err('E43 비밀값 없이(anon) 예약 실행 줄 넣기 막힘', $q$select public.growth_engine_put_client((select v from qa.g39 where k = 'runC')::uuid, 'g39-a', '[]'::jsonb)$q$, 'not allowed');
select qa.eq('E44 예약 실행 끝', (select (public.growth_engine_finish((select v from qa.g39 where k = 'runC')::uuid, 'done', '', 'qa-engine-secret-0123456789abcdef'))->>'status'), 'done');
reset role;
select qa.eq('E45 예약 실행 기록 — 사람 0 · 항목 사건 system',
  (select coalesce(started_by::text, '없음') from public.growth_engine_runs where id = (select v from qa.g39 where k = 'runC')::uuid) || ' ' ||
  (select ev.actor_kind from public.growth_item_events ev join public.growth_items i on i.id = ev.item_id where i.scope_key = 'cert:innobiz:none' and i.operations_client_id = 'g39-a' limit 1),
  '없음 system');
select qa.eq('E46 엔진이 넣은 항목은 안전 모드에서 고객 0(자동 공개 꺼짐)',
  (select count(*)::text from public.growth_items i where i.engine_run_id is not null and public.growth_item_visible(i) and i.review_status <> 'approved'), '0');
-- ---------- R. 독립 검토 뒤 보완 — 담당자 확인 지문 · 안 나온 항목 넓게 · 다시 나오면 걷음 · ok 덮지 않음 · 실패 업체 다시 · 한 곳 실행 · 종류 순서 · 공고 창 ----------
update public.growth_engine_config set auto_publish = true, cron_enabled = false, secret_hash = null where id = 1;
insert into public.grant_notices (source, source_id, title, target, period_text, apply_start, apply_end, url, content_hash) values
  ('bizinfo', 'PBLN_39_D', '2027 수출 지원', '중소기업', '접수 20일', qa.today() - 5, qa.today() + 30, 'https://www.bizinfo.go.kr/39d', md5('39d'));
insert into qa.g39 select 'nD', id::text from public.grant_notices where source_id = 'PBLN_39_D';
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g39 select 'itR1', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-a', 'service_id', 'CERT03', 'scope_key', 'cert:innobiz:r1', 'title', '이노비즈 준비',
  'origin', 'auto', 'eligibility', 'precheck', 'rule_version', '0.1.0', 'profile_hash', 'hash-r1-old')))->>'id' from qa.ids where k = 'O';
select qa.ok('R1a 담당자 자격 확인', $q$select public.growth_item_set_eligibility((select v from qa.g39 where k = 'itR1')::uuid, 'confirmed', '확인')$q$);
reset role;
select qa.eq('R1b 확인한 때의 기준 지문 = 엔진이 이 업체에서 마지막으로 본 회사 정보', (select eligibility_profile_hash from public.growth_items where id = (select v from qa.g39 where k = 'itR1')::uuid), 'hash-a-2');
set role authenticated;
select qa.ok('R1c 같은 회사 정보로 다시 평가(엔진은 안 맞음이라 해도)', $q$select public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g39-a', 'service_id', 'CERT03',
  'scope_key', 'cert:innobiz:r1', 'title', '이노비즈 준비', 'origin', 'auto', 'eligibility', 'not_eligible', 'rule_version', '0.1.0', 'profile_hash', 'hash-a-2'))$q$);
reset role;
select qa.eq('R1d 회사 정보 그대로 → 담당자 확인 그대로 · 표시 0', (select eligibility || ' ' || coalesce(eligibility_stale, '없음') from public.growth_items where id = (select v from qa.g39 where k = 'itR1')::uuid), 'confirmed 없음');
set role authenticated;
select qa.ok('R1e 회사 정보가 바뀐 뒤 다시 평가', $q$select public.growth_item_put(jsonb_build_object('workspace_id', (select v from qa.ids where k = 'O'), 'client_id', 'g39-a', 'service_id', 'CERT03',
  'scope_key', 'cert:innobiz:r1', 'title', '이노비즈 준비', 'origin', 'auto', 'eligibility', 'not_eligible', 'rule_version', '0.1.0', 'profile_hash', 'hash-a-3'))$q$);
reset role;
select qa.eq('R1f 담당자 확인 후보도 회사 정보가 바뀌면 회사 정보 바뀜 · 지금 판정 아님(자동 공개 관문 못 지남) · 기준 지문 그대로',
  (select eligibility || ' ' || eligibility_stale || ' ' || public.growth_item_verdict_current(i)::text || ' ' || eligibility_profile_hash from public.growth_items i where id = (select v from qa.g39 where k = 'itR1')::uuid),
  'confirmed client_info_changed false hash-a-2');
-- 승인된 자동 항목 · 고객이 손댄 자동 후보 · 창 밖(마감) 공고 항목
set role authenticated;
insert into qa.g39 select 'itR2', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-b', 'service_id', 'CERT03', 'scope_key', 'cert:innobiz:r2', 'title', '이노비즈 승인',
  'origin', 'auto', 'eligibility', 'precheck', 'rule_version', '0.1.0', 'profile_hash', 'hash-b-1')))->>'id' from qa.ids where k = 'O';
select qa.ok('R2a 승인', $q$select public.growth_item_review((select v from qa.g39 where k = 'itR2')::uuid, 'approve')$q$);
insert into qa.g39 select 'itR9', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-b', 'service_id', 'GOV03', 'scope_key', 'notice:PBLN_39_D', 'title', '수출 지원',
  'notice_id', (select v from qa.g39 where k = 'nD'), 'origin', 'auto', 'eligibility', 'unknown', 'rule_version', '0.1.0')))->>'id' from qa.ids where k = 'O';
reset role;
update public.grant_notices set apply_end = qa.today() - 1 where id = (select v from qa.g39 where k = 'nD')::uuid;
update public.growth_items set state = 'interested' where id = (select v from qa.g39 where k = 'itAuto')::uuid;
set role authenticated;
insert into qa.g39 select 'runR', (public.growth_engine_begin(v, null, 'manual:qa-39-0005', '3.0.0'))->>'run_id' from qa.ids where k = 'O';
select qa.eq('R2b 업체 넣기 — 승인 항목 · 관심 표시한 후보가 이번에 안 나옴 → 표시 2(창 밖 공고 항목 0)',
  (select r->>'stale' from (select public.growth_engine_put_client((select v from qa.g39 where k = 'runR')::uuid, 'g39-b',
     jsonb_build_array(jsonb_build_object('service_id', 'CERT02', 'scope_key', 'cert:mainbiz:none', 'title', '메인비즈 준비', 'eligibility', 'precheck', 'rule_version', '0.1.0')),
     '[]'::jsonb, 'hash-b-1') r) s), '2');
reset role;
select qa.eq('R2c 승인 항목 — 표시(엔진이 더는 안 냄) · 고객 화면은 그대로 · 다시 볼 항목에 뜸',
  (select eligibility_stale || ' ' || public.growth_item_visible(i)::text || ' ' || ('engine_dropped' = any (public.growth_item_rereview_reasons(i, false)))::text
     from public.growth_items i where id = (select v from qa.g39 where k = 'itR2')::uuid), 'not_produced true true');
select qa.eq('R3 관심 표시한 자동 후보 — 표시 · 자동 공개 관문 못 지남(예전 판정으로 고객에게 남지 않음) · 다시 볼 항목',
  (select eligibility_stale || ' ' || public.growth_item_visible(i)::text || ' ' || ('engine_dropped' = any (public.growth_item_rereview_reasons(i, false)))::text
     from public.growth_items i where id = (select v from qa.g39 where k = 'itAuto')::uuid), 'not_produced false true');
select qa.eq('R9 엔진이 읽는 공고 창 밖(마감) 공고의 항목은 표시 0 · 공고 읽기와 같은 창',
  coalesce((select eligibility_stale from public.growth_items where id = (select v from qa.g39 where k = 'itR9')::uuid), '없음') || ' ' ||
  (select (not exists (select 1 from public.growth_engine_notice_window() w where w = (select v from qa.g39 where k = 'nD')::uuid))::text), '없음 true');
set role authenticated;
select qa.eq('R4a 같은 회사 정보로 다시 나옴(승인 항목 표시 걷힘 = 고쳐 씀 1)',
  (select r->>'refreshed' from (select public.growth_engine_put_client((select v from qa.g39 where k = 'runR')::uuid, 'g39-b',
     jsonb_build_array(jsonb_build_object('service_id', 'CERT02', 'scope_key', 'cert:mainbiz:none', 'title', '메인비즈 준비', 'eligibility', 'precheck', 'rule_version', '0.1.0'),
                       jsonb_build_object('service_id', 'CERT03', 'scope_key', 'cert:innobiz:r2', 'title', '이노비즈 승인', 'eligibility', 'precheck', 'rule_version', '0.1.0')),
     '[]'::jsonb, 'hash-b-1') r) s), '1');
select qa.eq('R4b 승인 항목 표시 걷힘', (select coalesce(eligibility_stale, '없음') from public.growth_items where id = (select v from qa.g39 where k = 'itR2')::uuid), '없음');
select qa.ok('R5a 넣기가 끝난 업체에 늦은 실패 기록', $q$select public.growth_engine_client_error((select v from qa.g39 where k = 'runR')::uuid, 'g39-b', 'put_timeout')$q$);
select qa.eq('R5b 이미 넣은(ok) 업체는 실패로 덮지 않음(실행 · 업체 상태 둘 다)',
  (select status from public.growth_engine_run_clients where run_id = (select v from qa.g39 where k = 'runR')::uuid and client_id = 'g39-b') || ' ' ||
  (select status from public.growth_engine_client_state where operations_client_id = 'g39-b'), 'ok ok');
select qa.ok('R6a 다른 업체 실패', $q$select public.growth_engine_client_error((select v from qa.g39 where k = 'runR')::uuid, 'g39-a', 'evaluate_failed')$q$);
select qa.eq('R6b 끝 → 일부(실패 업체 있음)', (select (public.growth_engine_finish((select v from qa.g39 where k = 'runR')::uuid, 'done'))->>'status'), 'partial');
select qa.eq('R6c 같은 열쇠로 이어 하기 → 지난번 실패한 업체 목록(g39-a)',
  (select (r->>'resumed') || ' ' || (r->'retry')::text from (select public.growth_engine_begin(v, null, 'manual:qa-39-0005', '3.0.0') r from qa.ids where k = 'O') s), 'true ["g39-a"]');
select qa.eq('R6d 그 업체만 읽기(p_ids) — 멈춘 자리와 상관없이',
  (select string_agg(x->>'id', ',') from jsonb_array_elements(public.growth_engine_clients((select v from qa.g39 where k = 'runR')::uuid, '', 50, null, array['g39-a', 'g39-p'])) x), 'g39-a');
select qa.ok('R6e 다시 넣음', $q$select public.growth_engine_put_client((select v from qa.g39 where k = 'runR')::uuid, 'g39-a', '[]'::jsonb, '[]'::jsonb, 'hash-a-3')$q$);
select qa.eq('R6f 실패가 0이 되면 끝 = 다 됨', (select (public.growth_engine_finish((select v from qa.g39 where k = 'runR')::uuid, 'done'))->>'status'), 'done');
-- 업체 한 곳 실행의 업체가 지워졌을 때(on delete set null) — 작업공간 전체로 넓어지지 않음
insert into qa.g39 select 'runOne', (public.growth_engine_begin(v, 'g39-a', 'manual:qa-39-0007', '3.0.0'))->>'run_id' from qa.ids where k = 'O';
reset role;
update public.growth_engine_runs set client_id = null where id = (select v from qa.g39 where k = 'runOne')::uuid;
set role authenticated;
select qa.eq('R7a 업체가 지워진 한 곳 실행 — 업체 읽기 0', (select jsonb_array_length(public.growth_engine_clients((select v from qa.g39 where k = 'runOne')::uuid, '', 50))::text), '0');
select qa.err('R7b 그 실행으로 다른 업체 넣기 막힘', $q$select public.growth_engine_put_client((select v from qa.g39 where k = 'runOne')::uuid, 'g39-b', '[]'::jsonb)$q$, 'not found');
select qa.ok('R7c 끝', $q$select public.growth_engine_finish((select v from qa.g39 where k = 'runOne')::uuid, 'done')$q$);
reset role;
update public.growth_items set eligibility = 'not_yet' where id = (select v from qa.g39 where k = 'itR2')::uuid;
select qa.eq('R8 고객에게 보이는 승인 항목은 자격이 not_yet 이어도 종류 = 보임(제외로 세지 않음)',
  (select public.growth_item_visible(i)::text || ' ' || public.growth_item_category(i) from public.growth_items i where id = (select v from qa.g39 where k = 'itR2')::uuid), 'true visible');

-- ---------- S. 운영 준비(2026-12-01) — 출처 종류 · 벤처기업확인요령 두 판 · 내부 경영관리 기준 · 원문 주소 · 첨부가 바뀌면 금액 다시 확인 ----------
reset role;
select set_config('request.jwt.claim.sub', '', false);
select qa.eq('S1 출처 — 공식 20(L01~L20) · 내부 기준 1(M01) · 벤처 두 판 존재 확인만 · 경정청구 원문 확인 반영(주소 · 확인일)',
  (select count(*) filter (where source_kind = 'official')::text || ' ' || count(*) filter (where source_kind = 'internal')::text from public.growth_source_registry) || ' ' ||
  (select string_agg(source_id || ':' || scope, ',' order by source_id) from public.growth_source_registry where source_id in ('L19', 'L20', 'M01')) || ' ' ||
  (select (url like '%lsJoLnkSeq=900034547' and checked_at = '2026-12-01')::text from public.growth_source_registry where source_id = 'L02'),
  '20 1 L19:existence,L20:existence,M01:existence true');
select qa.err('S2a 내부 기준에 L 번호 막힘', $q$insert into public.growth_source_registry (source_id, title, url, scope, checked_at, review_due, source_kind) values ('L98', 'x', 'internal:x', 'existence', '2026-12-01', '2026-12-31', 'internal')$q$, 'growth_source_registry_kind_check');
select qa.err('S2b 공식 출처에 내부 주소 막힘', $q$insert into public.growth_source_registry (source_id, title, url, scope, checked_at, review_due) values ('L97', 'x', 'internal:x', 'existence', '2026-12-01', '2026-12-31')$q$, 'growth_source_registry_kind_check');
select qa.err('S2c 내부 기준에 http 주소 막힘', $q$insert into public.growth_source_registry (source_id, title, url, scope, checked_at, review_due, source_kind) values ('M98', 'x', 'https://example.com', 'existence', '2026-12-01', '2026-12-31', 'internal')$q$, 'growth_source_registry_kind_check');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.err('S3a 내부 기준을 세무 규칙(경정청구 TAX01)에 — 막힘', $q$select public.growth_rule_verify('TAX01', '1.0.0', '{M01}', qa.today() - 1, null, qa.today() + 30, true, '')$q$, '내부 기준');
select qa.err('S3b 내부 기준을 법정 의무(확정 결산 FIS02)에 — 막힘', $q$select public.growth_rule_verify('FIS02', '1.0.0', '{M01}', qa.today() - 1, null, qa.today() + 30, true, '')$q$, '내부 기준');
select qa.err('S3c 내부 기준을 인증(벤처 CERT01)에 — 막힘', $q$select public.growth_rule_verify('CERT01', '1.0.0', '{L19,M01}', qa.today() - 1, null, qa.today() + 30, true, '')$q$, '내부 기준');
select qa.ok('S3d 가결산(FIS01) — 내부 기준으로 검증 기록', $q$select public.growth_rule_verify('FIS01', '1.0.0', '{M01}', qa.today() - 1, null, qa.today() + 30, false, '미래AI랩 경영관리 기준')$q$);
select qa.err('S3e 내부 기준이 아직 승인 전(existence) — 켜기 막힘', $q$select public.growth_rule_set_status('FIS01', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{M01}', '')$q$, 'full');
select qa.ok('S4a 대표가 내부 기준 승인(full · 다시 볼 날)', $q$select public.growth_source_set('M01', 'full', qa.today() + 30)$q$);
select qa.ok('S4b 가결산 규칙 켜기', $q$select public.growth_rule_set_status('FIS01', 'ACTIVE', 'PUBLIC_AUTO', '1.0.0', qa.today() + 30, '{M01}', '')$q$);
reset role;
select qa.eq('S4c 가결산 — 관문 통과(막는 까닭 0) · 켜짐', (select coalesce(array_length(public.growth_rule_blocks('FIS01'), 1), 0)::text || ' ' || public.growth_rule_live('FIS01')::text), '0 true');
update public.growth_engine_config set auto_publish = true where id = 1;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g39 select 'itFis', (public.growth_item_put(jsonb_build_object('workspace_id', v, 'client_id', 'g39-a', 'service_id', 'FIS01', 'scope_key', 'year:2026', 'title', '올해 가결산을 같이 점검해요',
  'reason', '연말 전에 올해 실적을 미리 보면 세금 · 자금 계획을 미리 세울 수 있어요', 'origin', 'auto', 'eligibility', 'confirmed', 'rule_version', '1.0.0', 'profile_hash', 'hash-a-3')))->>'id' from qa.ids where k = 'O';
reset role;
select qa.eq('S4d 일반 가결산 안내 — 자동 공개(검증 뒤) · 고객 모양에 법정 의무 아님(false) · 담당자 승인 없이',
  (select public.growth_item_visible(i)::text || ' ' || (public.growth_item_public(i) ->> 'obligation') || ' ' || i.review_status from public.growth_items i where id = (select v from qa.g39 where k = 'itFis')::uuid),
  'true false candidate');
select qa.eq('S4e 구체 재무개선 전략(가지급금 FIS05 · 이익잉여금 FIS07)은 여전히 담당자 승인 서비스',
  (select string_agg(service_id || ':' || publication, ',' order by service_id) from public.growth_service_registry where service_id in ('FIS05', 'FIS07')), 'FIS05:REVIEW_REQUIRED,FIS07:REVIEW_REQUIRED');
-- 원문 주소 · 첨부가 바뀌면 금액 검증이 풀린다(기간만 바뀌면 이어 감)
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('S5a 공고 A 금액 검증(공식 원문 주소)', $q$select public.growth_notice_set_amount((select v from qa.g39 where k = 'nA')::uuid, jsonb_build_object('per_company_max', 30000000, 'verified', true, 'source_url', 'https://www.bizinfo.go.kr/39a'))$q$);
reset role;
update public.grant_notices set apply_end = apply_end + 1, version = version + 1 where id = (select v from qa.g39 where k = 'nA')::uuid;
select qa.eq('S5b 기간만 바뀜 → period · 금액 검증 이어 감', (select last_change_kind || ' ' || public.growth_notice_amount_valid(n)::text from public.grant_notices n where id = (select v from qa.g39 where k = 'nA')::uuid), 'period true');
update public.grant_notices set url = 'https://www.bizinfo.go.kr/39a-v2', version = version + 1 where id = (select v from qa.g39 where k = 'nA')::uuid;
select qa.eq('S5c 원문 주소가 바뀜 → content · 금액 다시 확인 · 고객 글 "다시 확인 중"',
  (select last_change_kind || ' ' || ('url' = any (last_change_fields))::text || ' ' || public.growth_notice_amount_valid(n)::text || ' ' || (public.growth_notice_amount_public(n.id) ->> 'label')
     from public.grant_notices n where id = (select v from qa.g39 where k = 'nA')::uuid), 'content true false 공고가 바뀌어 다시 확인 중');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('S5d 다시 검증', $q$select public.growth_notice_set_amount((select v from qa.g39 where k = 'nA')::uuid, jsonb_build_object('per_company_max', 30000000, 'verified', true, 'source_url', 'https://www.bizinfo.go.kr/39a-v2'))$q$);
reset role;
update public.grant_notices set attachments = '2027 지역 AX 전환 지원 공고문(정정).hwpx | https://www.bizinfo.go.kr/cmm/fms/getImageFile.do?atchFileId=X2', version = version + 1 where id = (select v from qa.g39 where k = 'nA')::uuid;
select qa.eq('S5e 첨부(공고문 파일)가 바뀜 → content · 금액 다시 확인', (select last_change_kind || ' ' || ('attachments' = any (last_change_fields))::text || ' ' || public.growth_notice_amount_valid(n)::text from public.grant_notices n where id = (select v from qa.g39 where k = 'nA')::uuid), 'content true false');
-- 수집기가 첨부 지문을 저장 · 내용 지문에 더함(첨부 없는 공고는 예전 지문 그대로)
insert into public.growth_collect_config (id, secret_hash, enabled) values (1, sha256(convert_to('qa-collector-secret-0039-abcdefgh', 'UTF8')), true)
  on conflict (id) do update set secret_hash = excluded.secret_hash, enabled = true;
set role anon;
insert into qa.g39 select 'crun', (public.growth_collect_begin('qa-collector-secret-0039-abcdefgh', 'manual', 'manual:qa-39-c001'))->>'run_id';
select qa.eq('S6a 첨부 있는 새 공고 · 첨부 없는 새 공고 넣기 → 새 2',
  (select r->>'inserted' from (select public.growth_collect_ingest('qa-collector-secret-0039-abcdefgh', (select v from qa.g39 where k = 'crun')::uuid,
     '[{"pblancId":"PBLN_39_F","pblancNm":"2027 수출 바우처","pblancUrl":"https://www.bizinfo.go.kr/39f","attachments":"공고문.hwpx | https://www.bizinfo.go.kr/cmm/fms/getImageFile.do?atchFileId=F1"},
       {"pblancId":"PBLN_39_G","pblancNm":"2027 판로 지원","pblancUrl":"https://www.bizinfo.go.kr/39g"}]'::jsonb) r) s), '2');
select qa.eq('S6b 같은 첨부로 다시 → 그대로 · 첨부만 바뀜 → 바뀜',
  (select r->>'unchanged' from (select public.growth_collect_ingest('qa-collector-secret-0039-abcdefgh', (select v from qa.g39 where k = 'crun')::uuid,
     '[{"pblancId":"PBLN_39_F","pblancNm":"2027 수출 바우처","pblancUrl":"https://www.bizinfo.go.kr/39f","attachments":"공고문.hwpx | https://www.bizinfo.go.kr/cmm/fms/getImageFile.do?atchFileId=F1"}]'::jsonb) r) s) || ' ' ||
  (select r->>'changed' from (select public.growth_collect_ingest('qa-collector-secret-0039-abcdefgh', (select v from qa.g39 where k = 'crun')::uuid,
     '[{"pblancId":"PBLN_39_F","pblancNm":"2027 수출 바우처","pblancUrl":"https://www.bizinfo.go.kr/39f","attachments":"공고문(정정).hwpx | https://www.bizinfo.go.kr/cmm/fms/getImageFile.do?atchFileId=F2"}]'::jsonb) r) s), '1 1');
select qa.ok('S6c 수집 끝(일부 — 안 보인 공고 표시 0)', $q$select public.growth_collect_finish('qa-collector-secret-0039-abcdefgh', (select v from qa.g39 where k = 'crun')::uuid, 'partial', 1, false, 'qa')$q$);
reset role;
select qa.eq('S6d 첨부가 바뀐 공고 — 판 2 · content · 첨부 지문 저장 / 첨부 없는 공고 — 지문에 첨부 칸 없음(예전 지문과 같음)',
  (select version::text || ' ' || last_change_kind || ' ' || (attachments like '공고문(정정).hwpx%')::text from public.grant_notices where source_id = 'PBLN_39_F') || ' ' ||
  (select (not (v.snapshot ? 'attachments'))::text || ' ' || (v.content_hash = md5(v.snapshot::text))::text from public.grant_notice_versions v join public.grant_notices n on n.id = v.notice_id where n.source_id = 'PBLN_39_G'),
  '2 content true true true');
update public.growth_collect_config set enabled = false where id = 1;

-- 끝 — 기본으로 되돌림(다음 시험 · 다른 파일에 영향 0)
update public.growth_engine_config set auto_publish = false, cron_enabled = false, paused = false, secret_hash = null, target_workspaces = '{}' where id = 1;
select qa.eq('E47 기본으로 되돌림', (select auto_publish::text || ' ' || cron_enabled::text || ' ' || (secret_hash is null)::text || ' ' || cardinality(target_workspaces)::text from public.growth_engine_config where id = 1), 'false false true 0');
