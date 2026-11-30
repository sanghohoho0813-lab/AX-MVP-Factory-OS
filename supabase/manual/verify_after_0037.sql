-- 0037(중앙 성장관리) 적용 뒤 확인 — 읽기만
-- SQL Editor 에 통째로 붙여 실행. 결과: 번호 | 무엇 | 값 | 판정 — 1~5 가 모두 '좋음' 이면 들어간 것이다. 6~8 은 지금 상태 안내(판정 아님).
set transaction read only;
select n, item, val, verdict from (
  select 1 as n, '새 표 13개' as item,
         (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in
            ('growth_audit','growth_rule_status','growth_collect_config','grant_collect_runs','grant_notices','grant_notice_versions','growth_items','growth_item_events',
             'growth_installations','growth_install_secrets','growth_connect_reads','growth_consultations','growth_consultation_events')) as val,
         case when (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in
            ('growth_audit','growth_rule_status','growth_collect_config','grant_collect_runs','grant_notices','grant_notice_versions','growth_items','growth_item_events',
             'growth_installations','growth_install_secrets','growth_connect_reads','growth_consultations','growth_consultation_events')) = 13 then '좋음' else '없음' end as verdict
  union all
  select 2, '13개 모두 RLS 켜짐',
         (select count(*) filter (where relrowsecurity)::text from pg_class where relnamespace = 'public'::regnamespace and relname like any (array['growth_%', 'grant_notice%', 'grant_collect_runs'])),
         case when (select bool_and(relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like any (array['growth_%', 'grant_notice%', 'grant_collect_runs'])) then '좋음' else '확인' end
  union all
  -- 0038 을 함께 넣은 DB 에서도 같은 답이 나오게 0037 의 함수 이름으로만 센다(0038 은 verify_after_0038.sql)
  select 3, 'anon 이 부를 수 있는 0037 함수 = 연결 6 + 수집 3 · 그 밖의 0037 함수 0',
         (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_connect_exchange', 'growth_connect_hello', 'growth_connect_items', 'growth_connect_set_state', 'growth_connect_consult', 'growth_connect_consults',
                               'growth_collect_begin', 'growth_collect_ingest', 'growth_collect_finish'))
           || ' · ' || (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_admin', 'growth_rule_set_status', 'growth_collect_status', 'growth_item_upsert', 'growth_item_review', 'growth_item_staff_state', 'growth_preview_items',
                               'growth_install_create', 'growth_install_issue_link', 'growth_install_set_status', 'growth_consult_set_status', 'growth_connect_resolve', 'growth_item_visible')),
         case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_connect_exchange', 'growth_connect_hello', 'growth_connect_items', 'growth_connect_set_state', 'growth_connect_consult', 'growth_connect_consults',
                               'growth_collect_begin', 'growth_collect_ingest', 'growth_collect_finish')) = 9
               and (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_admin', 'growth_rule_set_status', 'growth_collect_status', 'growth_item_upsert', 'growth_item_review', 'growth_item_staff_state', 'growth_preview_items',
                               'growth_install_create', 'growth_install_issue_link', 'growth_install_set_status', 'growth_consult_set_status', 'growth_connect_resolve', 'growth_item_visible')) = 0
              then '좋음' else '확인' end
  union all
  select 4, 'anon 표 권한 0 · 키 해시 · 수집 비밀값은 앱 계정도 못 읽음',
         (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and (table_name like 'growth_%' or table_name like 'grant_%'))
           || ' · ' || has_table_privilege('authenticated', 'public.growth_install_secrets', 'select')::text || ' · ' || has_table_privilege('authenticated', 'public.growth_collect_config', 'select')::text,
         case when (select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and (table_name like 'growth_%' or table_name like 'grant_%')) = 0
               and not has_table_privilege('authenticated', 'public.growth_install_secrets', 'select') and not has_table_privilege('authenticated', 'public.growth_collect_config', 'select') then '좋음' else '확인' end
  union all
  select 5, '허락 문(0026) · 작업공간 고정(0023) · 같은 작업공간 지킴',
         (select count(*)::text from pg_policies where policyname = 'zz View consent gate'
             and tablename in ('growth_items', 'growth_item_events', 'growth_consultations', 'growth_consultation_events', 'growth_installations', 'growth_audit')) || ' · ' ||
         (select count(*)::text from pg_trigger g join pg_class c on c.oid = g.tgrelid
           where c.relname in ('growth_items', 'growth_item_events', 'growth_consultations', 'growth_consultation_events', 'growth_installations') and g.tgname in ('zz_workspace_id_lock', 'zz_growth_same_ws')),
         case when (select count(*) from pg_policies where policyname = 'zz View consent gate'
             and tablename in ('growth_items', 'growth_item_events', 'growth_consultations', 'growth_consultation_events', 'growth_installations', 'growth_audit')) = 6
               and (select count(*) from pg_trigger g join pg_class c on c.oid = g.tgrelid
           where c.relname in ('growth_items', 'growth_item_events', 'growth_consultations', 'growth_consultation_events', 'growth_installations') and g.tgname in ('zz_workspace_id_lock', 'zz_growth_same_ws')) = 8 then '좋음' else '확인' end
  union all
  select 6, '성장관리 권한자 수(안내)', (select count(*)::text from public.user_capabilities where capability = 'can_manage_growth_network'), '안내'
  union all
  select 7, '예약 수집 비밀값 · 켜짐(안내 — 기본 없음/꺼짐)',
         coalesce((select '있음 · ' || case when enabled then '켜짐' else '꺼짐' end from public.growth_collect_config where id = 1), '없음'), '안내'
  union all
  select 8, '켜진(ACTIVE) 규칙 수(안내 — 처음 0)', (select count(*)::text from public.growth_rule_status where status = 'ACTIVE'), '안내'
) x order by n;
