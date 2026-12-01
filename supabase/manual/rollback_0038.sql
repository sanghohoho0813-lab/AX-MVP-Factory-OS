-- 0038 되돌리기 — 중앙 성장관리 2단계(AX 사용자 인증 길 · 홈페이지 계정 길 · 센터 새 기능 · 수집 정리)를 멈춘다. 대표가 되돌리라고 할 때만.
-- 하는 일: 0038 이 새로 만든 함수의 실행 권한(anon · authenticated)과 새 표 7개의 읽기 권한을 거둔다.
--   → 고객사 AX · 홈페이지는 성장 항목을 받지 못한다(예전 0037 연결 함수도 사용자 확인을 거치므로 'user_required').
--   → 센터의 0037 기능(공고 수집 상태 · 승인 대기 · 연결 목록)은 그대로 — 관문은 0038 의 엄한 판 그대로(더 열리지 않는다).
-- 남기는 것: 표 · 열 · 기록(등록부 · 사용자 · 열람 · 서비스 숨김 · 금액 · 공고 상태) · 함수 본문 — 아무것도 지우지 않는다.
-- 다시 켜려면 0038 파일을 통째로 다시 실행(0039 를 넣은 DB 면 그다음 0039 파일도 다시 — 0038 이 0039 판 함수를 0038 판으로 되돌리므로). ⚠ 0037 파일만 다시 넣어 '0037 판' 으로 돌리는 것은 권하지 않는다(사용자 인증 · 등록부 관문이 빠진다).
begin;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('growth_source_set', 'growth_rule_verify', 'growth_rule_gates', 'growth_notice_set_status', 'growth_notice_set_amount',
                              'growth_item_put', 'growth_item_set_eligibility', 'growth_connect_hello_v2', 'growth_connect_items_v2', 'growth_connect_set_state_v2',
                              'growth_connect_service_pref', 'growth_connect_seen', 'growth_connect_consult_v2', 'growth_connect_consults_v2', 'growth_connect_users',
                              'growth_connect_rotate_key', 'growth_connect_exchange_v2', 'growth_install_user_revoke', 'growth_portal_grant',
                              'portal_growth_consent', 'portal_growth_items', 'portal_growth_item_state', 'portal_growth_service_pref', 'portal_growth_seen',
                              'portal_growth_consult', 'portal_growth_consults', 'growth_items_publish_batch', 'growth_item_add_remedies', 'growth_items_rereview',
                              'growth_client_timeline', 'growth_items_sweep', 'growth_collect_sweep',
                              'growth_item_reopen', 'growth_pending_items', 'portal_growth_consent_revoke') loop
    execute format('revoke execute on function %s from anon, authenticated', r.f);
  end loop;
end $$;
revoke select on public.growth_service_registry, public.growth_source_registry, public.growth_service_prefs, public.growth_item_views,
                 public.growth_install_users, public.growth_portal_access, public.growth_practice_params from authenticated;
commit;
-- 확인: false | false | false | false 이면 되돌려진 것
select has_function_privilege('anon', 'public.growth_connect_items_v2(text,text,boolean)', 'execute') as ax_items_v2,
       has_function_privilege('authenticated', 'public.portal_growth_items(uuid,boolean)', 'execute') as portal_items,
       has_function_privilege('authenticated', 'public.growth_items_publish_batch(jsonb)', 'execute') as center_batch,
       has_table_privilege('authenticated', 'public.growth_install_users', 'select') as staff_read;
