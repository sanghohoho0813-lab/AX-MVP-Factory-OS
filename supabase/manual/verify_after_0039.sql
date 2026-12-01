-- 0039(중앙 성장관리 3단계) 적용 뒤 확인 — 읽기만
-- SQL Editor 에 통째로 붙여 실행. 결과: 번호 | 무엇 | 값 | 판정 — 1~6 · 10 이 모두 '좋음' 이면 들어간 것이다. 7~9 는 지금 상태 안내(판정 아님).
set transaction read only;
select n, item, val, verdict from (
  select 1 as n, '바뀐 예전 키는 쓰기 막힘 — AX 쓰기 함수 5개가 같은 자리(쓰기 막기)를 부름' as item,
         (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%growth_connect_write_guard(p_key)%'
             and p.proname in ('growth_connect_set_state_v2', 'growth_connect_service_pref', 'growth_connect_seen', 'growth_connect_consult_v2', 'growth_connect_users')) as val,
         case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%growth_connect_write_guard(p_key)%'
             and p.proname in ('growth_connect_set_state_v2', 'growth_connect_service_pref', 'growth_connect_seen', 'growth_connect_consult_v2', 'growth_connect_users')) = 5
              and to_regproc('public.growth_connect_write_guard') is not null then '좋음' else '없음' end as verdict
  union all
  select 2, '금액 검증 판 · 공식 원문 주소 칸 · 첨부 지문 · 공고 변경 종류 기록(트리거 켜짐 · 원문 주소 · 첨부가 바뀌면 다시 확인)',
         (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'grant_notices'
             and column_name in ('amount_verified_version', 'amount_verified_hash', 'amount_source_url', 'last_change_kind', 'last_change_fields', 'attachments')) || ' · ' ||
         coalesce((select g.tgenabled::text from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'grant_notices' and g.tgname = 'zzz_growth_notice_change'), '없음'),
         case when (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'grant_notices'
             and column_name in ('amount_verified_version', 'amount_verified_hash', 'amount_source_url', 'last_change_kind', 'last_change_fields', 'attachments')) = 6
              and (select p.prosrc from pg_proc p where p.oid = 'public.growth_notice_change_track()'::regprocedure) like '%''url'', ''attachments''%'
              and (select p.prosrc from pg_proc p where p.oid = 'public.growth_collect_ingest(text,uuid,jsonb)'::regprocedure) like '%attachments%'
              and (select g.tgenabled from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'grant_notices' and g.tgname = 'zzz_growth_notice_change') = 'O'
              and (select p.prosrc from pg_proc p where p.oid = 'public.growth_notice_amount_public(uuid)'::regprocedure) like '%growth_notice_amount_valid%' then '좋음' else '확인' end
  union all
  select 3, '자동 추천 판정 판 칸 9 · 보이기 함수가 자동 공개 스위치 · 지금 판정을 본다',
         (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'growth_items' and column_name like 'eligibility\_%'
             and column_name in ('eligibility_rule_version', 'eligibility_notice_version', 'eligibility_basis_date', 'eligibility_valid_until', 'eligibility_evidence',
                                 'eligibility_profile_hash', 'eligibility_stale', 'eligibility_stale_at'))
           || ' + ' || (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'growth_items' and column_name = 'engine_run_id'),
         case when (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'growth_items'
             and column_name in ('eligibility_rule_version', 'eligibility_notice_version', 'eligibility_basis_date', 'eligibility_valid_until', 'eligibility_evidence',
                                 'eligibility_profile_hash', 'eligibility_stale', 'eligibility_stale_at', 'engine_run_id')) = 9
              and (select p.prosrc from pg_proc p where p.oid = 'public.growth_item_visible(public.growth_items)'::regprocedure) like '%growth_auto_publish_on()%'
              and (select p.prosrc from pg_proc p where p.oid = 'public.growth_item_visible(public.growth_items)'::regprocedure) like '%growth_item_verdict_current(i)%' then '좋음' else '확인' end
  union all
  select 4, '엔진 표 4개 · 모두 RLS 켜짐 · anon 권한 0 · 설정 표는 앱 계정도 못 읽음',
         (select count(*)::text || ' · ' || count(*) filter (where relrowsecurity)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in
            ('growth_engine_config', 'growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state')) || ' · ' ||
         (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and table_name like 'growth_engine_%') || ' · ' ||
         has_table_privilege('authenticated', 'public.growth_engine_config', 'select')::text,
         case when (select count(*) filter (where relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in
            ('growth_engine_config', 'growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state')) = 4
              and (select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and table_name like 'growth_engine_%') = 0
              and not has_table_privilege('authenticated', 'public.growth_engine_config', 'select') then '좋음' else '확인' end
  union all
  select 5, 'anon 이 부를 수 있는 0039 함수 = 엔진 7(비밀값 · 로그인을 함수가 확인) · 내부 함수 0',
         (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_engine_begin', 'growth_engine_clients', 'growth_engine_notices', 'growth_engine_put_client', 'growth_engine_client_error', 'growth_engine_finish', 'growth_engine_targets'))
           || ' · ' || (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_connect_write_guard', 'growth_item_put_core', 'growth_item_verdict_current', 'growth_item_category', 'growth_item_rereview_reasons',
                               'growth_auto_publish_on', 'growth_engine_check', 'growth_engine_auth', 'growth_engine_run_open', 'growth_notice_amount_valid', 'growth_engine_status', 'growth_engine_set')),
         case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_engine_begin', 'growth_engine_clients', 'growth_engine_notices', 'growth_engine_put_client', 'growth_engine_client_error', 'growth_engine_finish', 'growth_engine_targets')) = 7
              and (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_connect_write_guard', 'growth_item_put_core', 'growth_item_verdict_current', 'growth_item_category', 'growth_item_rereview_reasons',
                               'growth_auto_publish_on', 'growth_engine_check', 'growth_engine_auth', 'growth_engine_run_open', 'growth_notice_amount_valid', 'growth_engine_status', 'growth_engine_set')) = 0 then '좋음' else '확인' end
  union all
  select 6, '허락 문(0026) · 작업공간 고정 · 같은 작업공간 지킴(엔진 업체 표) · 엔진 읽기 정책 3',
         (select count(*)::text from pg_policies where tablename in ('growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state') and policyname = 'zz View consent gate') || ' · ' ||
         (select count(*)::text from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'growth_engine_client_state' and g.tgname in ('zz_workspace_id_lock', 'zz_growth_same_ws')) || ' · ' ||
         (select count(*)::text from pg_policies where tablename in ('growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state') and policyname <> 'zz View consent gate'),
         case when (select count(*) from pg_policies where tablename in ('growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state') and policyname = 'zz View consent gate') = 3
              and (select count(*) from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'growth_engine_client_state' and g.tgname in ('zz_workspace_id_lock', 'zz_growth_same_ws')) = 2
              and (select count(*) from pg_policies where tablename in ('growth_engine_runs', 'growth_engine_run_clients', 'growth_engine_client_state') and policyname <> 'zz View consent gate') = 3 then '좋음' else '확인' end
  union all
  select 7, '자동 공개 · 예약 실행 · 멈춤(안내 — 처음 꺼짐 · 꺼짐 · 꺼짐)',
         coalesce((select case when auto_publish then '자동 공개 켜짐' else '자동 공개 꺼짐' end || ' · ' || case when cron_enabled then '예약 켜짐' else '예약 꺼짐' end || ' · '
                          || case when paused then '멈춤' else '멈춤 아님' end from public.growth_engine_config where id = 1), '설정 줄 없음'), '안내'
  union all
  select 8, '엔진 실행 수 · 엔진이 만든 항목 수(안내 — 처음 0 · 0)',
         (select count(*)::text from public.growth_engine_runs) || ' · ' || (select count(*)::text from public.growth_items where engine_run_id is not null), '안내'
  union all
  select 9, '검증된 금액 가운데 공고가 바뀌어 다시 확인할 것(안내)',
         (select count(*)::text from public.grant_notices n where n.amount_verified and not public.growth_notice_amount_valid(n)), '안내'
  union all
  select 10, '출처 종류(공식 L · 내부 기준 M) · 벤처기업확인요령 두 판(L19 · L20) · 내부 경영관리 기준(M01) · 내부 기준을 법령 · 의무 규칙에 못 붙이게 막는 트리거',
         (select count(*)::text from public.growth_source_registry where source_kind = 'official') || ' · ' ||
         (select count(*)::text from public.growth_source_registry where source_kind = 'internal') || ' · ' ||
         coalesce((select g.tgenabled::text from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'growth_rule_status' and g.tgname = 'zz_growth_rule_sources_guard'), '없음'),
         case when (select count(*) from public.growth_source_registry where source_id in ('L19', 'L20') and source_kind = 'official') = 2
              and (select count(*) from public.growth_source_registry where source_id = 'M01' and source_kind = 'internal') = 1
              and (select g.tgenabled from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'growth_rule_status' and g.tgname = 'zz_growth_rule_sources_guard') = 'O'
              then '좋음' else '확인' end
) x order by n;
