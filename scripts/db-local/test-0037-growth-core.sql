-- 중앙 성장관리(0037) 시험 — 로컬 시험 DB(axqa)에서만. test-0036 다음에 돈다. 운영 DB 에는 절대 실행하지 않는다.
--   대표 O(19…a1 · 업체 A · B · 성장관리 권한) · 내부 팀장 P(19…b1 · 권한 없음) · 로그인 안 한 사람(anon = 고객사 AX 서버 · 수집기)
\set QUIET 1
\set ON_ERROR_STOP 1
reset role;
select set_config('request.jwt.claim.sub', '', false);
create table if not exists qa.g37 (k text primary key, v text);
truncate qa.g37;
grant usage on schema qa to anon;
grant execute on all functions in schema qa to anon;
grant all on qa.g37 to anon, authenticated;
grant select on qa.ids to anon;

do $$ begin
  set local session_replication_role = replica;
  delete from public.growth_consultation_events; delete from public.growth_consultations; delete from public.growth_connect_reads;
  delete from public.growth_install_secrets; delete from public.growth_installations; delete from public.growth_item_events; delete from public.growth_items;
  delete from public.grant_notice_versions; delete from public.grant_notices; delete from public.grant_collect_runs; delete from public.growth_collect_config;
  delete from public.growth_rule_status; delete from public.customer_events where source_type = 'growth_connect';
end $$;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g37-a', v, '(주)에이성장', '{}' from qa.ids where k = 'O' on conflict (id) do nothing;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g37-b', v, '비성장(주)', '{}' from qa.ids where k = 'O' on conflict (id) do nothing;
insert into public.operations_clients (id, workspace_id, company_name, payload) select 'g37-p', v, '팀장 고객사', '{}' from qa.ids where k = 'P' on conflict (id) do nothing;
insert into public.user_capabilities (user_id, capability, note) values ('19000000-0000-0000-0000-0000000000a1', 'can_manage_growth_network', 'qa') on conflict do nothing;
-- 0039 를 넣은 DB 에서 돈다 — 이 파일 · 0038 시험은 자동 공개 관문 자체를 재므로 '대표가 승인 뒤 SQL 로 자동 공개를 켠' 상태로 시작한다.
-- (기본 꺼짐 = 안전 모드 · 꺼져 있으면 자동 항목이 하나도 안 보이는 것은 test-0039 가 잰다)
update public.growth_engine_config set auto_publish = true, paused = false where id = 1;

-- ---------- A. 구조 · 권한 ----------
select qa.eq('A1 표 13개 RLS 켜짐 · anon 읽기 0 · 앱 계정 쓰기 0',
  (select count(*) filter (where c.relrowsecurity)::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in
     ('growth_audit','growth_rule_status','growth_collect_config','grant_collect_runs','grant_notices','grant_notice_versions','growth_items','growth_item_events',
      'growth_installations','growth_install_secrets','growth_connect_reads','growth_consultations','growth_consultation_events')) || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and table_name in
     ('growth_audit','growth_rule_status','growth_collect_config','grant_collect_runs','grant_notices','grant_notice_versions','growth_items','growth_item_events',
      'growth_installations','growth_install_secrets','growth_connect_reads','growth_consultations','growth_consultation_events')) || ' ' ||
  (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT','UPDATE','DELETE') and table_name in
     ('growth_audit','growth_rule_status','growth_collect_config','grant_collect_runs','grant_notices','grant_notice_versions','growth_items','growth_item_events',
      'growth_installations','growth_install_secrets','growth_connect_reads','growth_consultations','growth_consultation_events')),
  '13 0 0');
select qa.eq('A2 비밀값 · 키 해시 표는 앱 계정도 못 읽음 · 감사는 권한자 · 자기 작업공간 줄만 + 0026 허락 문(정책 둘)',
  has_table_privilege('authenticated', 'public.growth_install_secrets', 'select')::text || has_table_privilege('authenticated', 'public.growth_collect_config', 'select')::text
  || (select count(*)::text from pg_policies where tablename = 'growth_audit'),
  'falsefalse2');
-- 0039 까지 넣은 DB 에서 돈다 — 0037 의 연결 6 + 수집 3 에 0038 의 사용자 길(연결 10) + 수집 정리 1, 0039 의 엔진 7(비밀값 · 로그인 둘 다 함수가 확인)이 더해진 목록과 정확히 같아야 한다(내부 함수 0)
select qa.eq('A3 anon 이 부를 수 있는 함수 = 연결 · 수집 · 엔진 함수뿐(0037 아홉 + 0038 열하나 + 0039 일곱 · 내부 함수 0)',
  (select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'grow%' and has_function_privilege('anon', p.oid, 'execute')),
  'growth_collect_begin,growth_collect_finish,growth_collect_ingest,growth_collect_sweep,growth_connect_consult,growth_connect_consult_v2,growth_connect_consults,growth_connect_consults_v2,growth_connect_exchange,growth_connect_exchange_v2,growth_connect_hello,growth_connect_hello_v2,growth_connect_items,growth_connect_items_v2,growth_connect_rotate_key,growth_connect_seen,growth_connect_service_pref,growth_connect_set_state,growth_connect_set_state_v2,growth_connect_users,growth_engine_begin,growth_engine_client_error,growth_engine_clients,growth_engine_finish,growth_engine_notices,growth_engine_put_client,growth_engine_targets');
select qa.eq('A4 대표 AI 작업실 권한자는 성장관리 권한도(마이그레이션이 준 줄 — 시험 DB 는 시험이 넣음)',
  (select count(*)::text from public.user_capabilities where user_id = '19000000-0000-0000-0000-0000000000a1' and capability = 'can_manage_growth_network'), '1');

-- ---------- B. 규칙 켜짐 ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.no('B1 출처 없이 ACTIVE 막힘', $q$select public.growth_rule_set_status('GOV01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', current_date + 30, '{}', '')$q$);
select qa.no('B2 지난 다시 볼 날로 ACTIVE 막힘', $q$select public.growth_rule_set_status('GOV01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', current_date - 1, '{L08}', '')$q$);
-- 0038: 켜기 전에 출처 전문 검증(full) + 같은 판의 전문가 검증 · 법령 시행일이 먼저(그 시험은 test-0038). 여기서는 0037 흐름을 위해 미리 해 둔다.
--        GOV01 은 공고마다 회사 조건을 이미 맞춰 본 뒤 만드는 항목이므로 '회사 필수 자격 확인' 을 따로 요구하지 않게 검증한다.
select qa.ok('B3a (0038 준비) 출처 L08 전문 검증 · GOV01 0.1.0 전문가 검증', $q$select public.growth_source_set('L08', 'full', current_date + 30), public.growth_rule_verify('GOV01', '0.1.0', '{L08}', current_date - 30, null, current_date + 30, false, '시험')$q$);
select qa.ok('B3 출처 · 다시 볼 날로 ACTIVE(검증한 사람 · 때 기록)', $q$select public.growth_rule_set_status('GOV01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', current_date + 30, '{L08}', '시험 검증')$q$);
select qa.eq('B4 ACTIVE 줄에 검증한 사람 = 대표', (select (verified_by = '19000000-0000-0000-0000-0000000000a1' and verified_at is not null)::text from public.growth_rule_status where service_id = 'GOV01'), 'true');
select qa.no('B5 보험(RISK08) 켜기 막힘', $q$select public.growth_rule_set_status('RISK08', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', current_date + 30, '{L01}', '')$q$);
select qa.no('B6 전문가 전용 + ACTIVE 막힘(검사 제약)', $q$select public.growth_rule_set_status('VALUE06', 'ACTIVE', 'EXPERT_ONLY', '0.1.0', current_date + 30, '{L01}', '')$q$);
select qa.no('B7 표에 직접 넣기 막힘', $q$insert into public.growth_rule_status (service_id, status, publication) values ('GOV02', 'DRAFT', 'PUBLIC_AUTO')$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.no('B8 권한 없는 팀장 — 규칙 바꾸기 막힘', $q$select public.growth_rule_set_status('GOV02', 'DRAFT', 'PUBLIC_AUTO', '0.1.0', null, '{}', '')$q$);
select qa.eq('B9 권한 없는 팀장 — 규칙 표 0줄', (select count(*)::text from public.growth_rule_status), '0');
reset role;

-- ---------- C. 중앙 공고 수집(비밀값 · 잠금 · 멱등 · 판 · 지우지 않음) ----------
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select qa.no('C1 비밀값 설정 전 — 수집 시작 막힘', $q$select public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'cron', 'cron:2026-11-30')$q$);
reset role;
insert into public.growth_collect_config (id, secret_hash, enabled) values (1, sha256(convert_to('qa-collector-secret-0037-abcdefgh', 'UTF8')), false);
set role anon;
select qa.no('C2 꺼진 수집기 — 막힘(기본 꺼짐)', $q$select public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'cron', 'cron:2026-11-30')$q$);
reset role;
update public.growth_collect_config set enabled = true where id = 1;
set role anon;
select qa.no('C3 틀린 비밀값 막힘', $q$select public.growth_collect_begin('wrong-secret-wrong-secret-wrong', 'cron', 'cron:2026-11-30')$q$);
insert into qa.g37 select 'run1', (public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'cron', 'cron:2026-11-30'))->>'run_id';
select qa.eq('C4 같은 열쇠로 또 — 같은 수집(already)', (select (r->>'already') || ' ' || ((r->>'run_id') = (select v from qa.g37 where k = 'run1'))::text from (select public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'cron', 'cron:2026-11-30') r) s), 'true true');
select qa.eq('C5 다른 열쇠 · 도는 중 — 잠금(locked)', (select (public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'manual', 'manual:qa-0001'))->>'locked'), 'true');
select qa.eq('C6 넣기 — 새 2 · 번호 없는 1 건너뜀',
  (select (r->>'inserted') || ' ' || (r->>'skipped') from (select public.growth_collect_ingest('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run1')::uuid,
     '[{"pblancId":"PBLN_A","pblancNm":"2027 사업화 지원","jrsdInsttNm":"중기부","applyStart":"2026-12-01","applyEnd":"2026-12-31","pblancUrl":"https://www.bizinfo.go.kr/a"},
       {"pblancId":"PBLN_B","pblancNm":"스마트공장 보급","pblancUrl":"javascript:alert(1)"},
       {"pblancNm":"번호 없는 공고"}]'::jsonb) r) s), '2 1');
select qa.eq('C7 같은 내용 다시 — 그대로 1 · 제목 바뀜 — 바뀜 1',
  (select (public.growth_collect_ingest('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run1')::uuid, '[{"pblancId":"PBLN_A","pblancNm":"2027 사업화 지원","jrsdInsttNm":"중기부","applyStart":"2026-12-01","applyEnd":"2026-12-31","pblancUrl":"https://www.bizinfo.go.kr/a"}]'::jsonb))->>'unchanged')
  || ' ' || (select (public.growth_collect_ingest('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run1')::uuid, '[{"pblancId":"PBLN_A","pblancNm":"2027 사업화 지원(변경)","jrsdInsttNm":"중기부","applyStart":"2026-12-01","applyEnd":"2027-01-15","pblancUrl":"https://www.bizinfo.go.kr/a"}]'::jsonb))->>'changed'),
  '1 1');
select qa.no('C8 501건 한 번에 막힘', $q$select public.growth_collect_ingest('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run1')::uuid, (select jsonb_agg(jsonb_build_object('pblancId', 'X' || g, 'pblancNm', 't')) from generate_series(1, 501) g))$q$);
select qa.ok('C9 끝(ok · 전부 받음)', $q$select public.growth_collect_finish('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run1')::uuid, 'ok', 1, true)$q$);
select qa.no('C10 끝난 수집에 또 넣기 막힘', $q$select public.growth_collect_ingest('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run1')::uuid, '[]'::jsonb)$q$);
reset role;
select qa.eq('C11 판 2 · 판 기록 2줄 · 위험 주소(javascript:)는 비움',
  (select version::text from public.grant_notices where source_id = 'PBLN_A') || ' ' || (select count(*)::text from public.grant_notice_versions v join public.grant_notices n on n.id = v.notice_id where n.source_id = 'PBLN_A')
  || ' ' || (select coalesce(url, '없음') from public.grant_notices where source_id = 'PBLN_B'), '2 2 없음');
set role anon;
insert into qa.g37 select 'run2', (public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'cron', 'cron:2026-12-01'))->>'run_id';
select public.growth_collect_ingest('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run2')::uuid, '[{"pblancId":"PBLN_A","pblancNm":"2027 사업화 지원(변경)","jrsdInsttNm":"중기부","applyStart":"2026-12-01","applyEnd":"2027-01-15","pblancUrl":"https://www.bizinfo.go.kr/a"}]'::jsonb);
select qa.eq('C12 전부 받은 수집에 안 보인 공고 — 표시만(missing) · 지우지 · 닫지 않음',
  (select (public.growth_collect_finish('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run2')::uuid, 'ok', 1, true))->>'missing_marked'), '1');
insert into qa.g37 select 'run3', (public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'manual', 'manual:qa-0003'))->>'run_id';
select qa.eq('C13 일부만 받은 수집(partial)은 표시 0 · complete 꺼짐',
  (select (public.growth_collect_finish('qa-collector-secret-0037-abcdefgh', (select v from qa.g37 where k = 'run3')::uuid, 'partial', 3, true))->>'missing_marked'), '0');
select qa.no('C14 anon — 공고 표 직접 읽기 막힘', $q$select count(*) from public.grant_notices$q$);
reset role;
select qa.eq('C15 공고 2줄 그대로(지운 것 0 · 철회 0)', (select count(*)::text || ' ' || count(*) filter (where withdrawn)::text from public.grant_notices), '2 0');
insert into public.grant_collect_runs (trigger, idempotency_key, status, started_at) values ('cron', 'cron:stale-qa', 'running', now() - interval '30 minutes');
set role anon;
insert into qa.g37 select 'run4', (public.growth_collect_begin('qa-collector-secret-0037-abcdefgh', 'cron', 'cron:2026-12-02'))->>'run_id';
reset role;
select qa.eq('C16 끊긴 수집(30분 running)은 오류로 닫고 새 수집 시작', (select status || ' ' || error_code from public.grant_collect_runs where idempotency_key = 'cron:stale-qa'), 'error stale_running');
update public.grant_collect_runs set status = 'ok', finished_at = now() where id = (select v from qa.g37 where k = 'run4')::uuid;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.eq('C17 대표 — 수집 상태(켜짐 · 공고 2 · 안 보인 1)',
  (select (s->>'enabled') || ' ' || (s->>'notices_total') || ' ' || (s->>'notices_missing') || ' ' || ((s->'last_run') ? 'idempotency_key')::text from (select public.growth_collect_status() s) x), 'true 2 1 false');
select qa.eq('C18 대표 — 공고 표 읽기', (select count(*)::text from public.grant_notices), '2');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.no('C19 권한 없는 팀장 — 수집 상태 막힘', $q$select public.growth_collect_status()$q$);
select qa.eq('C20 권한 없는 팀장 — 공고 표 0줄', (select count(*)::text from public.grant_notices), '0');
reset role;

-- ---------- D. 업체별 성장 항목(열쇠 하나 · 승인 · 공개 관문 · 내부 칸 0) ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g37 select 'itemGov', (public.growth_item_upsert(v, 'g37-a', 'GOV01', 'notice:PBLN_A', 'auto', 'PUBLIC_AUTO', '2027 사업화 지원', '지역 · 업종이 맞아요', '2027-01-15', 'https://www.bizinfo.go.kr/a', null, '내부: 매출 7억 근거', 'HIGH'))->>'id' from qa.ids where k = 'O';
select qa.eq('D1 같은 열쇠로 다시 — 새 줄 0(created false · 같은 id)',
  (select (r->>'created') || ' ' || ((r->>'id') = (select v from qa.g37 where k = 'itemGov'))::text from (select public.growth_item_upsert(v, 'g37-a', 'GOV01', 'notice:PBLN_A', 'auto', 'PUBLIC_AUTO', '다른 제목') r from qa.ids where k = 'O') s), 'false true');
insert into qa.g37 select 'itemFin', (public.growth_item_upsert(v, 'g37-a', 'FIN05', 'event:rev-2026h1', 'auto', 'REVIEW_REQUIRED', '정책자금 재검토', '매출이 늘었어요', null, null, null, '내부: 기관 우선순위 메모', 'MEDIUM'))->>'id' from qa.ids where k = 'O';
insert into qa.g37 select 'itemIns', (public.growth_item_upsert(v, 'g37-a', 'RISK08', 'once', 'manual', 'PUBLIC_AUTO', '보험 검토'))->>'id' from qa.ids where k = 'O';
insert into qa.g37 select 'itemB', (public.growth_item_upsert(v, 'g37-b', 'GOV01', 'notice:PBLN_A', 'auto', 'PUBLIC_AUTO', '2027 사업화 지원(B)', '', null, null))->>'id' from qa.ids where k = 'O';
select qa.eq('D2 미리보기 — 자동 관문을 지난 공고만(승인 전 정책금융 · 보험 0)',
  (select string_agg(x->>'service_id', ',') from jsonb_array_elements((select public.growth_preview_items(v, 'g37-a') from qa.ids where k = 'O')) x), 'GOV01');
select qa.eq('D3 보험은 공개 등급이 EXPERT_ONLY 로 강제', (select publication from public.growth_items where id = (select v from qa.g37 where k = 'itemIns')::uuid), 'EXPERT_ONLY');
select qa.no('D4 보험 승인 막힘', $q$select public.growth_item_review((select v from qa.g37 where k = 'itemIns')::uuid, 'approve')$q$);
select qa.eq('D5 정책금융 승인 → 미리보기에 들어옴',
  (select (public.growth_item_review((select v from qa.g37 where k = 'itemFin')::uuid, 'approve', null, '매출 증가로 다시 검토해 볼 수 있어요'))->>'visible'), 'true');
select qa.eq('D6 미리보기 모양에 내부 칸 0(메모 · 적합도 · 규칙 판 · 작업공간 · 업체 id)',
  (select bool_or(x ? 'internal_note' or x ? 'fit' or x ? 'rule_version' or x ? 'workspace_id' or x ? 'operations_client_id' or x::text like '%내부:%')::text
     from jsonb_array_elements((select public.growth_preview_items(v, 'g37-a') from qa.ids where k = 'O')) x), 'false');
select qa.eq('D7 미리보기는 기록 0(항목 사건 = 만든 줄 4개뿐)', (select count(*)::text from public.growth_item_events), '4');
select qa.no('D8 담당자가 숨김 만들기 막힘', $q$select public.growth_item_staff_state((select v from qa.g37 where k = 'itemGov')::uuid, 'hidden')$q$);
select qa.no('D9 표에 직접 넣기 막힘', $q$insert into public.growth_items (workspace_id, operations_client_id, service_id, scope_key, origin, publication, title) select v, 'g37-a', 'GOV02', 'x', 'auto', 'PUBLIC_AUTO', 't' from qa.ids where k = 'O'$q$);
select qa.no('D10 표 직접 상태 바꾸기 막힘', $q$update public.growth_items set state = 'done' where id = (select v from qa.g37 where k = 'itemGov')::uuid$q$);
select qa.no('D11 다른 작업공간(팀장) 업체에 항목 넣기 막힘', $q$select public.growth_item_upsert((select v from qa.ids where k = 'P'), 'g37-p', 'GOV01', 'notice:PBLN_A', 'auto', 'PUBLIC_AUTO', 't')$q$);
select qa.no('D12 내 작업공간 id + 남의 업체 막힘', $q$select public.growth_item_upsert((select v from qa.ids where k = 'O'), 'g37-p', 'GOV01', 'notice:PBLN_A', 'auto', 'PUBLIC_AUTO', 't')$q$);
select qa.no('D13 javascript: 주소 막힘', $q$select public.growth_item_upsert((select v from qa.ids where k = 'O'), 'g37-a', 'GOV02', 'notice:x', 'auto', 'PUBLIC_AUTO', 't', '', null, 'javascript:alert(1)')$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.no('D14 권한 없는 팀장 — 자기 작업공간에도 항목 넣기 막힘', $q$select public.growth_item_upsert((select v from qa.ids where k = 'P'), 'g37-p', 'GOV01', 'notice:PBLN_A', 'auto', 'PUBLIC_AUTO', 't')$q$);
select qa.eq('D15 권한 없는 팀장 — 대표 항목 0줄', (select count(*)::text from public.growth_items), '0');
reset role;

-- ---------- E. 고객사 AX 연결(설치 · 일회성 토큰 · 키 · 회사 범위 · DEMO · 해제) ----------
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g37 select 'instA', (public.growth_install_create(v, 'g37-a', 'A사 본업 AX', 'ax-a-prod', 'LIVE', '{growth_items,consultations}', 'A사 생산관리', 'https://a.example.kr', 'org/a-ax'))->>'id' from qa.ids where k = 'O';
insert into qa.g37 select 'instB', (public.growth_install_create(v, 'g37-b', 'B사 본업 AX', 'ax-shared', 'LIVE', '{growth_items,consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g37 select 'instD', (public.growth_install_create(v, 'g37-a', '데모 AX', 'ax-demo', 'DEMO', '{growth_items,consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g37 select 'instN', (public.growth_install_create(v, 'g37-a', '항목만 AX', 'ax-items-only', 'LIVE', '{growth_items}'))->>'id' from qa.ids where k = 'O';
select qa.no('E1 http(보안 아님) 배포 주소 막힘', $q$select public.growth_install_create((select v from qa.ids where k = 'O'), 'g37-a', 'x', 'ax-http', 'LIVE', '{growth_items}', '', 'http://a.example.kr')$q$);
select qa.no('E2 허용 밖 자료 범위(내부 재무) 막힘', $q$select public.growth_install_create((select v from qa.ids where k = 'O'), 'g37-a', 'x', 'ax-fin', 'LIVE', '{growth_items,internal_finance}')$q$);
select qa.no('E3 대표 동의 전 [다시 켜기] 막힘', $q$select public.growth_install_set_status((select v from qa.g37 where k = 'instA')::uuid, 'active')$q$);
insert into qa.g37 select 'linkA', (public.growth_install_issue_link((select v from qa.g37 where k = 'instA')::uuid, 30))->>'link_token';
insert into qa.g37 select 'linkB', (public.growth_install_issue_link((select v from qa.g37 where k = 'instB')::uuid, 30))->>'link_token';
insert into qa.g37 select 'linkD', (public.growth_install_issue_link((select v from qa.g37 where k = 'instD')::uuid, 30))->>'link_token';
insert into qa.g37 select 'linkN', (public.growth_install_issue_link((select v from qa.g37 where k = 'instN')::uuid, 30))->>'link_token';
insert into qa.g37 select 'linkOld', (public.growth_install_issue_link((select v from qa.g37 where k = 'instN')::uuid, 30))->>'link_token';
reset role;
-- 0038: 이 시험은 예전(사용자 없이) 설치 길을 본다 — 앱 · 함수로는 만들 수 없고 DB 관리자만 바꿀 수 있는 표시(사용자 인증 길은 test-0038)
update public.growth_installations set user_auth_required = false where workspace_id = (select v from qa.ids where k = 'O')::uuid;
select qa.eq('E4 DB 에는 토큰 평문 0(해시 · 앞 8자만)', (select count(*)::text from public.growth_install_secrets s where encode(s.secret_hash, 'escape') like '%gxl_%' or s.prefix like 'gxl_%' and char_length(s.prefix) > 8), '0');
-- 두 번째로 낸 링크(linkOld)는 첫 링크(linkN)를 거둔다 → linkN 은 이제 못 씀
set role anon;
select qa.no('E5 거둔(새로 낸) 링크 토큰 막힘', $q$select public.growth_connect_exchange((select v from qa.g37 where k = 'linkN'), '대표', '{growth_items}')$q$);
select qa.no('E6 틀린 링크 토큰 막힘', $q$select public.growth_connect_exchange('gxl_wrongwrongwrongwrongwrongwrongwrongwrong', '대표', '{growth_items}')$q$);
select qa.no('E7 동의 범위가 설치 범위 밖 막힘', $q$select public.growth_connect_exchange((select v from qa.g37 where k = 'linkA'), '대표', '{growth_items,reports}')$q$);
insert into qa.g37 select 'keyA', (public.growth_connect_exchange((select v from qa.g37 where k = 'linkA'), '김대표(대표)', '{growth_items,consultations}'))->>'api_key';
select qa.no('E8 같은 링크 토큰 두 번째 막힘(한 번만)', $q$select public.growth_connect_exchange((select v from qa.g37 where k = 'linkA'), '대표', '{growth_items}')$q$);
insert into qa.g37 select 'keyB', (public.growth_connect_exchange((select v from qa.g37 where k = 'linkB'), '비대표', '{growth_items,consultations}'))->>'api_key';
insert into qa.g37 select 'keyD', (public.growth_connect_exchange((select v from qa.g37 where k = 'linkD'), '데모', '{growth_items,consultations}'))->>'api_key';
insert into qa.g37 select 'keyN', (public.growth_connect_exchange((select v from qa.g37 where k = 'linkOld'), '대표', '{growth_items}'))->>'api_key';
select qa.eq('E9 연결 확인 — A 키 = A 회사 이름 · LIVE', (select (h->>'company_name') || ' ' || (h->>'env') from (select public.growth_connect_hello((select v from qa.g37 where k = 'keyA')) h) x), '(주)에이성장 LIVE');
select qa.eq('E10 A 키 항목 = A 회사 것만(B 공고 0 · 승인 전 · 보험 0)',
  (select string_agg(x->>'service_id', ',' order by x->>'service_id') from jsonb_array_elements((public.growth_connect_items((select v from qa.g37 where k = 'keyA')))->'items') x), 'FIN05,GOV01');
select qa.eq('E11 B 키 항목 = B 회사 것만', (select string_agg(x->>'title', ',') from jsonb_array_elements((public.growth_connect_items((select v from qa.g37 where k = 'keyB')))->'items') x), '2027 사업화 지원(B)');
select qa.no('E12 A 키로 B 회사 항목 상태 바꾸기(id 위조) 막힘', $q$select public.growth_connect_set_state((select v from qa.g37 where k = 'keyA'), (select v from qa.g37 where k = 'itemB')::uuid, 'hidden')$q$);
select qa.no('E13 A 키로 승인 전 · 보험 항목 바꾸기 막힘', $q$select public.growth_connect_set_state((select v from qa.g37 where k = 'keyA'), (select v from qa.g37 where k = 'itemIns')::uuid, 'interested')$q$);
select qa.eq('E14 A 키 응답에 내부 칸 0', (select (t like '%내부:%' or t like '%internal_note%' or t like '%"fit"%' or t like '%workspace_id%')::text from (select public.growth_connect_items((select v from qa.g37 where k = 'keyA'))::text t) x), 'false');
select qa.eq('E15 A 키 — 영구 숨김 → 기본 목록에서 빠짐 · 숨긴 항목 보기에는 있음',
  (select (public.growth_connect_set_state((select v from qa.g37 where k = 'keyA'), (select v from qa.g37 where k = 'itemGov')::uuid, 'hidden', null, 'local-user-7'))->>'state')
  || ' ' || (select count(*)::text from jsonb_array_elements((public.growth_connect_items((select v from qa.g37 where k = 'keyA')))->'items'))
  || ' ' || (select count(*)::text from jsonb_array_elements((public.growth_connect_items((select v from qa.g37 where k = 'keyA'), true))->'items')), 'hidden 1 2');
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.no('E16 고객이 숨긴 것 — 담당자가 진행 중으로 못 바꿈', $q$select public.growth_item_staff_state((select v from qa.g37 where k = 'itemGov')::uuid, 'in_progress')$q$);
select qa.eq('E17 같은 공고를 다시 넣어도 새 줄 0 · 숨김 그대로', (select (r->>'created') || ' ' || (r->>'state') from (select public.growth_item_upsert(v, 'g37-a', 'GOV01', 'notice:PBLN_A', 'auto', 'PUBLIC_AUTO', '다시') r from qa.ids where k = 'O') s), 'false hidden');
select qa.ok('E18a (0038 준비) 새 판 0.2.0 전문가 검증', $q$select public.growth_rule_verify('GOV01', '0.2.0', '{L08}', current_date - 30, null, current_date + 30, false, '판 올림')$q$);
select qa.ok('E18 규칙 판이 바뀌어도(0.2.0) 숨김 그대로 — 열쇠에 판 없음', $q$select public.growth_rule_set_status('GOV01', 'ACTIVE', 'PUBLIC_AUTO', '0.2.0', current_date + 30, '{L08}', '판 올림')$q$);
select qa.eq('E19 판 올린 뒤에도 상태 hidden', (select state from public.growth_items where id = (select v from qa.g37 where k = 'itemGov')::uuid), 'hidden');
-- 0039: 예전 판(0.1.0) 판정은 새 판(0.2.0) 의 자동 공개 관문을 지나지 못한다 — 엔진이 새 판으로 다시 평가한 뒤에야 다시 보인다(숨김은 그대로)
select qa.eq('E19b (0039) 새 판으로 다시 평가 → 같은 줄 · 숨김 그대로',
  (select (r->>'created') || ' ' || (r->>'state')
     from (select public.growth_item_upsert(p_workspace_id => v::uuid, p_client_id => 'g37-a', p_service_id => 'GOV01', p_scope_key => 'notice:PBLN_A', p_origin => 'auto',
                                            p_publication => 'PUBLIC_AUTO', p_title => '2027 사업화 지원', p_reason => '지역 · 업종이 맞아요', p_rule_version => '0.2.0') r
             from qa.ids where k = 'O') s), 'false hidden');
select qa.eq('E19c (0039) 판정 판 0.2.0 으로 고쳐 씀', (select eligibility_rule_version from public.growth_items where id = (select v from qa.g37 where k = 'itemGov')::uuid), '0.2.0');
reset role;
set role anon;
select qa.eq('E20 A 키 [복원] → 확인함', (select (public.growth_connect_set_state((select v from qa.g37 where k = 'keyA'), (select v from qa.g37 where k = 'itemGov')::uuid, 'restore'))->>'state'), 'acknowledged');
select qa.no('E21 나중에 보기 0일 막힘', $q$select public.growth_connect_set_state((select v from qa.g37 where k = 'keyA'), (select v from qa.g37 where k = 'itemGov')::uuid, 'snoozed', 0)$q$);
select qa.eq('E22 나중에 보기 30일 → 기본 목록에서 빠짐', (select (public.growth_connect_set_state((select v from qa.g37 where k = 'keyA'), (select v from qa.g37 where k = 'itemGov')::uuid, 'snoozed', 30))->>'state')
  || ' ' || (select count(*)::text from jsonb_array_elements((public.growth_connect_items((select v from qa.g37 where k = 'keyA')))->'items')), 'snoozed 1');
-- 0038(대표 지시 '완료 · 전문가와 확인함' 도 고객 상태): 고객 쪽 '완료' 는 열렸다(test-0038) — 담당자만의 상태는 '진행 중'
select qa.no('E23 AX 가 진행 중(담당자 상태) 만들기 막힘', $q$select public.growth_connect_set_state((select v from qa.g37 where k = 'keyA'), (select v from qa.g37 where k = 'itemFin')::uuid, 'in_progress')$q$);
insert into qa.g37 select 'cons1', (public.growth_connect_consult((select v from qa.g37 where k = 'keyA'), '{funding,grant,funding}', '사업자금과 지원사업 같이 상담하고 싶어요', 'idem-a-00000001', (select v from qa.g37 where k = 'itemFin')::uuid, '김대표'))->>'id';
select qa.eq('E24 같은 요청 번호로 다시 — 한 건(created false · 같은 id)',
  (select (r->>'created') || ' ' || ((r->>'id') = (select v from qa.g37 where k = 'cons1'))::text from (select public.growth_connect_consult((select v from qa.g37 where k = 'keyA'), '{funding}', '다시', 'idem-a-00000001') r) s), 'false true');
select qa.eq('E25 B 키가 A 와 같은 요청 번호를 써도 B 의 새 상담(따로 · A 상담 그대로 · 서로 막지 않음)',
  (select (r->>'created') || ' ' || ((r->>'id') <> (select v from qa.g37 where k = 'cons1'))::text from (select public.growth_connect_consult((select v from qa.g37 where k = 'keyB'), '{funding}', 'B 상담', 'idem-a-00000001') r) s), 'true true');
select qa.no('E26 모르는 상담 주제 막힘', $q$select public.growth_connect_consult((select v from qa.g37 where k = 'keyA'), '{insurance}', 'x', 'idem-a-00000002')$q$);
select qa.no('E27 상담 범위 동의 없는 설치 — 상담 막힘', $q$select public.growth_connect_consult((select v from qa.g37 where k = 'keyN'), '{funding}', 'x', 'idem-n-00000001')$q$);
reset role;
select qa.eq('E28 주제 겹침 정리(funding · grant) · 항목은 상담 요청 · 고객 이벤트함 한 줄(내부 칸 0)',
  (select array_to_string(topics, ',') from public.growth_consultations where id = (select v from qa.g37 where k = 'cons1')::uuid)
  || ' ' || (select state from public.growth_items where id = (select v from qa.g37 where k = 'itemFin')::uuid)
  || ' ' || (select count(*)::text from public.customer_events where source_type = 'growth_connect')
  || ' ' || (select (customer_safe_payload ? 'internal_note')::text from public.customer_events where source_type = 'growth_connect' limit 1), 'funding,grant consult_requested 2 false');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('E29 담당자 — 단계 · 공개 문구 · 내부 메모', $q$select public.growth_consult_set_status((select v from qa.g37 where k = 'cons1')::uuid, 'docs_requested', '부가세 과세표준증명을 올려 주세요', '내부: 신보보다 기보 먼저')$q$);
reset role;
set role anon;
select qa.eq('E30 A 키 상담 진행 — 단계 · 공개 문구만(내부 메모 0)',
  (select (c->>'status') || ' ' || (c->>'public_note') || ' ' || (c::text like '%내부:%')::text from jsonb_array_elements((public.growth_connect_consults((select v from qa.g37 where k = 'keyA')))->'consultations') c), 'docs_requested 부가세 과세표준증명을 올려 주세요 false');
select qa.eq('E31 B 키 상담 진행 = B 것 1건만(A 것 안 보임)', (select jsonb_array_length((public.growth_connect_consults((select v from qa.g37 where k = 'keyB')))->'consultations'))::text || ' ' || (select bool_or(c->>'public_note' like '%부가세%')::text from jsonb_array_elements((public.growth_connect_consults((select v from qa.g37 where k = 'keyB')))->'consultations') c), '1 false');
select qa.eq('E32 DEMO 키 — 데모 한 줄 · 상담 접수 0(가짜 성공 0)',
  (select ((public.growth_connect_items((select v from qa.g37 where k = 'keyD')))->>'demo') || ' ' || ((public.growth_connect_consult((select v from qa.g37 where k = 'keyD'), '{funding}', 'x', 'idem-d-00000001'))->>'accepted')
     || ' ' || ((public.growth_connect_hello((select v from qa.g37 where k = 'keyD')))->>'company_name')), 'true false 데모 기업');
reset role;
select qa.eq('E33 DEMO 상담은 표에 0줄', (select count(*)::text from public.growth_consultations where installation_id = (select v from qa.g37 where k = 'instD')::uuid), '0');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('E34 A 설치 멈춤', $q$select public.growth_install_set_status((select v from qa.g37 where k = 'instA')::uuid, 'paused')$q$);
reset role;
set role anon;
select qa.no('E35 멈춘 설치 키 — 즉시 막힘', $q$select public.growth_connect_items((select v from qa.g37 where k = 'keyA'))$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('E36 다시 켜기', $q$select public.growth_install_set_status((select v from qa.g37 where k = 'instA')::uuid, 'active')$q$);
reset role;
set role anon;
select qa.ok('E37 다시 켜면 같은 키로 됨', $q$select public.growth_connect_items((select v from qa.g37 where k = 'keyA'))$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.ok('E38 A 설치 해제(권한 철회)', $q$select public.growth_install_set_status((select v from qa.g37 where k = 'instA')::uuid, 'revoked', '고객 요청')$q$);
select qa.no('E39 해제한 설치 다시 켜기 막힘', $q$select public.growth_install_set_status((select v from qa.g37 where k = 'instA')::uuid, 'active')$q$);
select qa.no('E40 해제한 설치에 새 링크 막힘', $q$select public.growth_install_issue_link((select v from qa.g37 where k = 'instA')::uuid, 30)$q$);
insert into qa.g37 select 'linkB2', (public.growth_install_issue_link((select v from qa.g37 where k = 'instB')::uuid, 30))->>'link_token';
reset role;
set role anon;
select qa.no('E41 해제된 설치 키 — 막힘(항목 · 상담 진행 · 연결 확인)', $q$select public.growth_connect_hello((select v from qa.g37 where k = 'keyA'))$q$);
insert into qa.g37 select 'keyB2', (public.growth_connect_exchange((select v from qa.g37 where k = 'linkB2'), '비대표', '{growth_items}'))->>'api_key';
select qa.no('E42 키 회전 — 다시 연결하면 예전 B 키 막힘', $q$select public.growth_connect_items((select v from qa.g37 where k = 'keyB'))$q$);
select qa.eq('E43 새 B 키 됨 · 동의를 줄인 범위(상담 뺌) 그대로', (select ((public.growth_connect_hello((select v from qa.g37 where k = 'keyB2')))->>'scopes')), '["growth_items"]');
select qa.no('E44 줄인 동의 — 새 B 키로 상담 막힘', $q$select public.growth_connect_consults((select v from qa.g37 where k = 'keyB2'))$q$);
select qa.no('E45 짧은 · 엉뚱한 키 막힘', $q$select public.growth_connect_items('gxk_short')$q$);
reset role;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g37 select 'linkExp', (public.growth_install_issue_link((select v from qa.g37 where k = 'instN')::uuid, 5))->>'link_token';
reset role;
update public.growth_install_secrets set expires_at = now() - interval '1 minute' where kind = 'link' and used_at is null and revoked_at is null and installation_id = (select v from qa.g37 where k = 'instN')::uuid;
set role anon;
select qa.no('E46 시간 지난 링크 토큰 막힘', $q$select public.growth_connect_exchange((select v from qa.g37 where k = 'linkExp'), '대표', '{growth_items}')$q$);
select qa.no('E47 anon — 설치 · 키 표 직접 읽기 막힘', $q$select count(*) from public.growth_installations$q$);
reset role;
select qa.eq('E48 감사 — 연결 · 해제 · 승인 기록 있음 · 키 평문 0',
  (select (count(*) filter (where action = 'connect_exchange') >= 4 and count(*) filter (where action = 'install_revoked') = 1 and count(*) filter (where action = 'item_approve') = 1)::text
     || ' ' || bool_or(detail::text like '%gxk_%' or detail::text like '%gxl_%')::text from public.growth_audit), 'true false');
select qa.eq('E49 조회 기록 — 설치 · 날 · 종류마다 한 줄(횟수 누적)', (select (count(*) > 0 and max(count) > 1)::text from public.growth_connect_reads), 'true');
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select qa.eq('E50 권한 없는 팀장 — 설치 · 상담 0줄', (select count(*)::text from public.growth_installations) || ' ' || (select count(*)::text from public.growth_consultations), '0 0');
select qa.no('E51 권한 없는 팀장 — 대표 설치 멈추기 막힘', $q$select public.growth_install_set_status((select v from qa.g37 where k = 'instB')::uuid, 'paused')$q$);
reset role;
select set_config('request.jwt.claim.sub', '', false);
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g37 select 'instC', (public.growth_install_create(v, 'g37-b', 'B사 상담 AX', 'ax-consult', 'LIVE', '{consultations}'))->>'id' from qa.ids where k = 'O';
insert into qa.g37 select 'linkC', (public.growth_install_issue_link((select v from qa.g37 where k = 'instC')::uuid, 30))->>'link_token';
reset role;
update public.growth_installations set user_auth_required = false where id = (select v from qa.g37 where k = 'instC')::uuid;  -- 0038: 예전 길(위와 같음)
set role anon;
insert into qa.g37 select 'keyC', (public.growth_connect_exchange((select v from qa.g37 where k = 'linkC'), '대표', '{consultations}'))->>'api_key';
reset role;
-- 하루 한도 — 설치 · 범위마다 3,000번(넘으면 그 요청만 막힘 · 센 수는 한도에 머묾) · 새 상담 접수 24시간 30건(같은 요청 번호 다시 보냄은 그대로)
update public.growth_connect_reads set count = 3000
 where installation_id = (select v from qa.g37 where k = 'instB')::uuid and op = 'growth_items' and day = (now() at time zone 'Asia/Seoul')::date;
set role anon;
select qa.no('E52 하루 3,000번 넘음 — 막힘(53400)', $q$select public.growth_connect_items((select v from qa.g37 where k = 'keyB2'))$q$);
reset role;
select qa.eq('E53 막힌 요청은 세지 않음(3000 그대로)', (select count::text from public.growth_connect_reads where installation_id = (select v from qa.g37 where k = 'instB')::uuid and op = 'growth_items' and day = (now() at time zone 'Asia/Seoul')::date), '3000');
insert into public.growth_consultations (workspace_id, operations_client_id, installation_id, channel, topics, idempotency_key, created_at)
select (select v from qa.ids where k = 'O'), 'g37-b', (select v from qa.g37 where k = 'instC')::uuid, 'ax', '{funding}', 'flood-' || lpad(g::text, 6, '0'), now() - interval '1 hour'
  from generate_series(1, 30) g;
set role anon;
select qa.no('E54 새 상담 접수 24시간 30건 넘음 — 막힘', $q$select public.growth_connect_consult((select v from qa.g37 where k = 'keyC'), '{funding}', 'x', 'flood-new-0001')$q$);
select qa.eq('E55 같은 요청 번호 다시 보냄은 한도와 상관없이 그대로', (select (public.growth_connect_consult((select v from qa.g37 where k = 'keyC'), '{funding}', 'x', 'flood-000001'))->>'created'), 'false');
reset role;
-- 독립 검토 P1 — 멈춘 설치: 안 쓴 연결 토큰은 멈출 때 거둠 · 토큰으로 다시 켜지지 않음 · 멈춘 동안 새 토큰 0
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
insert into qa.g37 select 'instP', (public.growth_install_create(v, 'g37-b', '멈춤 시험 AX', 'ax-pause-test', 'LIVE', '{growth_items}'))->>'id' from qa.ids where k = 'O';
insert into qa.g37 select 'linkP', (public.growth_install_issue_link((select v from qa.g37 where k = 'instP')::uuid, 60))->>'link_token';
select qa.ok('E56a 연결 전 설치 멈춤', $q$select public.growth_install_set_status((select v from qa.g37 where k = 'instP')::uuid, 'paused')$q$);
-- 0038: 멈춘 설치에도 담당자는 새 토큰을 만들 수 있다(키가 샌 것 같아 멈춘 뒤 '다시 켜기' 없이 새로 잇게 — 멈추기 전 토큰은 그대로 막힘)
select qa.ok('E56b 멈춘 설치에 새 연결 토큰 — 담당자는 만들 수 있음(멈춘 뒤 만든 것만 살아 있음)', $q$select public.growth_install_issue_link((select v from qa.g37 where k = 'instP')::uuid, 30)$q$);
reset role;
set role anon;
select qa.no('E56c 멈추기 전에 보낸 토큰으로 연결 — 막힘(다시 켜지지 않음)', $q$select public.growth_connect_exchange((select v from qa.g37 where k = 'linkP'), '대표', '{growth_items}')$q$);
reset role;
select qa.eq('E56d 설치는 그대로 멈춤 · 멈추기 전 토큰은 거둠(살아 있는 토큰 = 멈춘 뒤 만든 1개) · 설치 키 0', (select status from public.growth_installations where id = (select v from qa.g37 where k = 'instP')::uuid)
  || ' ' || (select count(*)::text from public.growth_install_secrets where installation_id = (select v from qa.g37 where k = 'instP')::uuid and kind = 'link' and revoked_at is null)
  || ' ' || (select count(*)::text from public.growth_install_secrets where installation_id = (select v from qa.g37 where k = 'instP')::uuid and kind = 'api'), 'paused 1 0');
-- 독립 검토 P2-4 — 카탈로그 전문가 전용(사업용 부동산 · 가업승계 · 주식소각 · M&A)은 켜기 · 자동 공개 · 승인 모두 막힘
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select qa.no('E57a 전문가 전용(SITE07) ACTIVE 켜기 막힘', $q$select public.growth_rule_set_status('SITE07', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', current_date + 30, '{L01}', 'x')$q$);
select qa.no('E57b 전문가 전용(VALUE08) 을 자동 공개 등급으로 막힘', $q$select public.growth_rule_set_status('VALUE08', 'DRAFT', 'PUBLIC_AUTO')$q$);
insert into qa.g37 select 'itemExp', (public.growth_item_upsert(v, 'g37-a', 'VALUE06', 'once', 'auto', 'PUBLIC_AUTO', '가업승계 검토'))->>'id' from qa.ids where k = 'O';
select qa.no('E57c 전문가 전용 항목 승인 막힘', $q$select public.growth_item_review((select v from qa.g37 where k = 'itemExp')::uuid, 'approve')$q$);
reset role;
select qa.eq('E57d 전문가 전용 항목은 EXPERT_ONLY 로 저장 · 고객에게 안 보임', (select publication || ' ' || public.growth_item_visible(i)::text from public.growth_items i where id = (select v from qa.g37 where k = 'itemExp')::uuid), 'EXPERT_ONLY false');
-- 독립 검토 P2-5 — 성장관리(설치 · 토큰 · 항목)는 작업공간 '주인' 만. 허락 · 구성원으로 들여다보는 사람(팀장 화면을 보는 대표 · 직원)은 권한이 있어도 막힘
insert into public.user_capabilities (user_id, capability, note) values ('19000000-0000-0000-0000-0000000000e1', 'can_manage_growth_network', 'qa 0037') on conflict do nothing;
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000e1', false);
set role authenticated;
select qa.eq('E58 직원(대표 작업공간 구성원 · 쓰기 가능 · 성장관리 권한 있음) — 쓰기는 되는 사람', (select public.can_write_workspace(v)::text || ' ' || public.growth_admin()::text from qa.ids where k = 'O'), 'true true');
select qa.no('E58b 그래도 주인이 아니면 설치 만들기 막힘', $q$select public.growth_install_create((select v from qa.ids where k = 'O'), 'g37-a', 'x', 'ax-staff', 'DEMO', '{growth_items}')$q$);
select qa.no('E58c 주인이 아니면 성장 항목 넣기 막힘', $q$select public.growth_item_upsert((select v from qa.ids where k = 'O'), 'g37-a', 'GOV02', 'once', 'manual', 'REVIEW_REQUIRED', 'x')$q$);
reset role;
delete from public.user_capabilities where user_id = '19000000-0000-0000-0000-0000000000e1' and capability = 'can_manage_growth_network';
select set_config('request.jwt.claim.sub', '', false);
