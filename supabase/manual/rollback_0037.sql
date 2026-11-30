-- 0037 되돌리기 — 중앙 성장관리(공고 중앙 저장 · 성장 항목 · AX 연결 · 통합 상담)를 멈춘다. 대표가 되돌리라고 할 때만.
-- 하는 일: 0037 함수의 실행 권한(anon · authenticated)과 새 표의 읽기 권한을 거둔다 → 연결된 AX 는 모두 'not found' · 수집기는 멈춤 · OS 성장관리 센터는 '꺼짐'.
-- 남기는 것: 표 · 기록(공고 · 판 · 항목 · 상태 · 설치 · 키 해시 · 상담 · 감사) · 함수 본문 · 0033~0036 — 아무것도 지우지 않는다.
-- 다시 켜려면 0037 파일을 통째로 다시 실행(기록이 그대로 돌아온다 · 거둔 키는 거둔 그대로).
-- 🚨 0038(2단계)도 넣었던 DB 라면 0037 을 다시 넣은 **바로 뒤에 0038 도 다시** 넣는다 — 0037 만 다시 넣으면 0038 이 고쳐 둔 함수(사용자 인증 · 관문)가
--    0037 판으로 돌아간다. 이 파일은 0038 의 함수 권한도 같이 거둔다(0038 이 없으면 그 이름은 건너뜀).
--    가장 쉬운 길: 되돌린 뒤 다시 켤 때는 묶음(supabase/manual/apply_0037_0038_all.sql)을 통째로.
begin;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('growth_admin', 'growth_rule_set_status', 'growth_collect_begin', 'growth_collect_ingest', 'growth_collect_finish', 'growth_collect_status',
                              'growth_item_upsert', 'growth_item_review', 'growth_item_staff_state', 'growth_preview_items',
                              'growth_install_create', 'growth_install_issue_link', 'growth_install_set_status',
                              'growth_connect_exchange', 'growth_connect_hello', 'growth_connect_items', 'growth_connect_set_state', 'growth_connect_consult', 'growth_connect_consults',
                              'growth_consult_set_status',
                              -- 0038(있으면)
                              'growth_source_set', 'growth_rule_verify', 'growth_rule_gates', 'growth_notice_set_status', 'growth_notice_set_amount',
                              'growth_item_put', 'growth_item_set_eligibility', 'growth_connect_hello_v2', 'growth_connect_items_v2', 'growth_connect_set_state_v2',
                              'growth_connect_service_pref', 'growth_connect_seen', 'growth_connect_consult_v2', 'growth_connect_consults_v2', 'growth_connect_users',
                              'growth_connect_rotate_key', 'growth_connect_exchange_v2', 'growth_install_user_revoke', 'growth_portal_grant',
                              'portal_growth_consent', 'portal_growth_items', 'portal_growth_item_state', 'portal_growth_service_pref', 'portal_growth_seen',
                              'portal_growth_consult', 'portal_growth_consults', 'growth_items_publish_batch', 'growth_item_add_remedies', 'growth_items_rereview',
                              'growth_client_timeline', 'growth_items_sweep', 'growth_collect_sweep') loop
    execute format('revoke execute on function %s from anon, authenticated', r.f);
  end loop;
end $$;
revoke select on public.growth_audit, public.growth_rule_status, public.grant_collect_runs, public.grant_notices, public.grant_notice_versions,
                 public.growth_items, public.growth_item_events, public.growth_installations, public.growth_connect_reads,
                 public.growth_consultations, public.growth_consultation_events from authenticated;
do $$
declare t text;
begin
  foreach t in array array['growth_service_registry', 'growth_source_registry', 'growth_service_prefs', 'growth_item_views', 'growth_install_users', 'growth_portal_access'] loop
    if to_regclass('public.' || t) is not null then execute format('revoke select on public.%I from authenticated', t); end if;
  end loop;
end $$;
commit;
-- 확인: false | false | false 이면 되돌려진 것
select has_function_privilege('anon', 'public.growth_connect_items(text,boolean)', 'execute') as ax_items,
       has_function_privilege('anon', 'public.growth_collect_begin(text,text,text)', 'execute') as collector,
       has_table_privilege('authenticated', 'public.growth_items', 'select') as staff_read;
