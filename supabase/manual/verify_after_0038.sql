-- 0038(중앙 성장관리 2단계) 적용 뒤 확인 — 읽기만
-- SQL Editor 에 통째로 붙여 실행. 결과: 번호 | 무엇 | 값 | 판정 — 1~6 이 모두 '좋음' 이면 들어간 것이다. 7~9 는 지금 상태 안내(판정 아님).
set transaction read only;
select n, item, val, verdict from (
  select 1 as n, '새 표 7개 · 모두 RLS 켜짐' as item,
         (select count(*)::text || ' · ' || count(*) filter (where relrowsecurity)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in
            ('growth_service_registry', 'growth_source_registry', 'growth_service_prefs', 'growth_item_views', 'growth_install_users', 'growth_portal_access', 'growth_practice_params')) as val,
         case when (select count(*) filter (where relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in
            ('growth_service_registry', 'growth_source_registry', 'growth_service_prefs', 'growth_item_views', 'growth_install_users', 'growth_portal_access', 'growth_practice_params')) = 7 then '좋음' else '없음' end as verdict
  union all
  select 2, '서비스 등록부 120 · 전문가 전용 5 · 법정 의무 8 · 공식 출처 L01~L18',
         (select count(*)::text || ' · ' || count(*) filter (where expert_only)::text || ' · ' || count(*) filter (where obligation)::text from public.growth_service_registry)
           || ' · ' || (select count(*)::text from public.growth_source_registry where source_id between 'L01' and 'L18'),
         case when (select count(*) from public.growth_service_registry) = 120 and (select count(*) filter (where expert_only) from public.growth_service_registry) = 5
               and (select count(*) filter (where obligation) from public.growth_service_registry) = 8 and (select count(*) from public.growth_source_registry where source_id between 'L01' and 'L18') = 18 then '좋음' else '확인' end
  union all
  select 3, 'anon 이 부를 수 있는 0038 함수 = AX 사용자 길 10 + 수집 정리 1 · 내부 함수 0',
         (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_connect_exchange_v2', 'growth_connect_hello_v2', 'growth_connect_items_v2', 'growth_connect_set_state_v2', 'growth_connect_service_pref',
                               'growth_connect_seen', 'growth_connect_consult_v2', 'growth_connect_consults_v2', 'growth_connect_users', 'growth_connect_rotate_key', 'growth_collect_sweep'))
           || ' · ' || (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_rule_blocks', 'growth_items_for', 'growth_connect_user', 'growth_portal_link', 'growth_consult_create', 'growth_service_pref_apply', 'growth_mark_seen',
                               'growth_items_sweep_core', 'growth_connect_exchange_core', 'growth_item_put', 'growth_items_publish_batch', 'portal_growth_items')),
         case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_connect_exchange_v2', 'growth_connect_hello_v2', 'growth_connect_items_v2', 'growth_connect_set_state_v2', 'growth_connect_service_pref',
                               'growth_connect_seen', 'growth_connect_consult_v2', 'growth_connect_consults_v2', 'growth_connect_users', 'growth_connect_rotate_key', 'growth_collect_sweep')) = 11
               and (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname in ('growth_rule_blocks', 'growth_items_for', 'growth_connect_user', 'growth_portal_link', 'growth_consult_create', 'growth_service_pref_apply', 'growth_mark_seen',
                               'growth_items_sweep_core', 'growth_connect_exchange_core', 'growth_item_put', 'growth_items_publish_batch', 'portal_growth_items')) = 0 then '좋음' else '확인' end
  union all
  select 4, '관문이 등록부를 본다(없는 번호 = 막힘 · 까닭 unknown_service)',
         array_to_string(public.growth_rule_blocks('ZZZ99'), ',') || ' · ' || public.growth_rule_live('ZZZ99')::text,
         case when public.growth_rule_blocks('ZZZ99') = array['unknown_service'] and not public.growth_rule_live('ZZZ99') then '좋음' else '확인' end
  union all
  select 5, '예전(0037) 연결 함수는 사용자 확인 길로 · 새 설치는 사용자 인증 기본',
         (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('growth_connect_items', 'growth_connect_set_state', 'growth_connect_consult', 'growth_connect_consults')
             and p.prosrc like '%_v2(%') || ' · ' ||
         coalesce((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'growth_installations' and column_name = 'user_auth_required'), '없음'),
         case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('growth_connect_items', 'growth_connect_set_state', 'growth_connect_consult', 'growth_connect_consults')
             and p.prosrc like '%_v2(%') = 4
               and (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'growth_installations' and column_name = 'user_auth_required') = 'true' then '좋음' else '확인' end
  union all
  select 6, '허락 문(0026) · 작업공간 고정 · 같은 작업공간 지킴(서비스 숨김 표) · 새 표 읽기 정책 7',
         (select count(*)::text from pg_policies where tablename = 'growth_service_prefs' and policyname = 'zz View consent gate') || ' · ' ||
         (select count(*)::text from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'growth_service_prefs' and g.tgname in ('zz_workspace_id_lock', 'zz_growth_same_ws')) || ' · ' ||
         (select count(*)::text from pg_policies where tablename in ('growth_service_registry', 'growth_source_registry', 'growth_service_prefs', 'growth_item_views', 'growth_install_users', 'growth_portal_access', 'growth_practice_params')
             and policyname <> 'zz View consent gate'),
         case when (select count(*) from pg_policies where tablename = 'growth_service_prefs' and policyname = 'zz View consent gate') = 1
               and (select count(*) from pg_trigger g join pg_class c on c.oid = g.tgrelid where c.relname = 'growth_service_prefs' and g.tgname in ('zz_workspace_id_lock', 'zz_growth_same_ws')) = 2
               and (select count(*) from pg_policies where tablename in ('growth_service_registry', 'growth_source_registry', 'growth_service_prefs', 'growth_item_views', 'growth_install_users', 'growth_portal_access', 'growth_practice_params')
                     and policyname <> 'zz View consent gate') = 7 then '좋음' else '확인' end
  union all
  select 7, '켜진(ACTIVE) 규칙 · 자동 공개 가능 규칙(안내 — 처음 0 · 0)',
         (select count(*)::text from public.growth_rule_status where status = 'ACTIVE') || ' · ' ||
         (select count(*)::text from public.growth_service_registry g where public.growth_rule_live(g.service_id)), '안내'
  union all
  select 8, '전문 검증(full) 출처 수(안내 — 처음 0)', (select count(*)::text from public.growth_source_registry where scope = 'full'), '안내'
  union all
  select 9, '사용자 인증 없는 예전 설치 수(안내 — 운영 0 이어야)', (select count(*)::text from public.growth_installations where not user_auth_required), '안내'
) x order by n;
