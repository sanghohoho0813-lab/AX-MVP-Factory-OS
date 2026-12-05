-- 0040(D-749 구독 결제 · 무료 7일 · 기간 끝나면 읽기만) 적용 뒤 확인 — 읽기만
-- SQL Editor 에 통째로 붙여 실행. 맨 위 줄이 이 거래를 읽기 전용으로 묶는다(같은 덩어리 안 쓰기 문장은 오류로 막힌다).
-- 결과: 번호 | 무엇 | 값 | 판정 — 1~6 이 모두 '좋음' 이면 들어간 것이다. 7 ~ 10 은 지금 상태 안내(판정 아님 · 개인 정보 없음 · 숫자만).
set transaction read only;
select n, item, val, verdict from (
  select 1 as n, '결제 표 셋(설정 · 손님 · 결제 기록)' as item,
         (select count(*)::text from pg_tables where schemaname = 'public' and tablename in ('billing_config', 'billing_customers', 'billing_payments')) as val,
         case when (select count(*) from pg_tables where schemaname = 'public' and tablename in ('billing_config', 'billing_customers', 'billing_payments')) = 3 then '좋음' else '없음' end as verdict
  union all
  select 2, '세 표 RLS 켜짐 · 앱 계정 표 권한 0(함수로만)',
         (select string_agg(relrowsecurity::text, ' ' order by relname) from pg_class where relnamespace = 'public'::regnamespace and relname in ('billing_config', 'billing_customers', 'billing_payments'))
           || ' · 권한 ' || (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and table_name in ('billing_config', 'billing_customers', 'billing_payments') and grantee in ('anon', 'authenticated')),
         case when (select bool_and(relrowsecurity) and count(*) = 3 from pg_class where relnamespace = 'public'::regnamespace and relname in ('billing_config', 'billing_customers', 'billing_payments'))
               and (select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name in ('billing_config', 'billing_customers', 'billing_payments') and grantee in ('anon', 'authenticated')) = 0 then '좋음' else '확인' end
  union all
  select 3, '함수 12개(앱 3 · 서버 4 · 대표 2 · 읽기만 2 · 안쪽 1)',
         (select count(*)::text from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'
            and p.proname in ('billing_state', 'billing_prepare', 'billing_set_cancel', 'billing_server_card', 'billing_server_begin', 'billing_server_finish', 'billing_server_due',
                              'billing_admin', 'billing_admin_save', 'billing_locked_workspaces', 'billing_lock_guard', 'billing_plan_row')),
         case when (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'
            and p.proname in ('billing_state', 'billing_prepare', 'billing_set_cancel', 'billing_server_card', 'billing_server_begin', 'billing_server_finish', 'billing_server_due',
                              'billing_admin', 'billing_admin_save', 'billing_locked_workspaces', 'billing_lock_guard', 'billing_plan_row')) = 12 then '좋음' else '없음' end
  union all
  select 4, '로그인한 앱은 내 상태를 부름 · 로그인 안 한 사람은 못 부름 · 안쪽 함수는 아무도 못 부름',
         has_function_privilege('authenticated', 'public.billing_state()', 'execute')::text || ' · ' || has_function_privilege('anon', 'public.billing_state()', 'execute')::text
           || ' · ' || has_function_privilege('authenticated', 'public.billing_plan_row(uuid,text)', 'execute')::text,
         case when has_function_privilege('authenticated', 'public.billing_state()', 'execute') and not has_function_privilege('anon', 'public.billing_state()', 'execute')
               and not has_function_privilege('anon', 'public.billing_prepare()', 'execute') and not has_function_privilege('anon', 'public.billing_admin_save(boolean,boolean,integer,integer)', 'execute')
               and not has_function_privilege('authenticated', 'public.billing_plan_row(uuid,text)', 'execute') and not has_function_privilege('anon', 'public.billing_secret_ok(text)', 'execute')
               and has_function_privilege('anon', 'public.billing_server_begin(text,uuid,text)', 'execute') then '좋음' else '확인' end
  union all
  select 5, '읽기만 막기 — 고객 자료 표 수(트리거) · 파일 문 · 중앙 성장관리 0',
         (select count(distinct c.relname)::text from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and t.tgname = 'zz_billing_read_only') || ' · 파일 '
           || (select count(*)::text from pg_policies where schemaname = 'storage' and policyname like 'zz Billing read-only files %') || ' · 성장관리 '
           || (select count(*)::text from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and t.tgname = 'zz_billing_read_only' and c.relname like 'growth\_%'),
         case when (select count(distinct c.relname) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and t.tgname = 'zz_billing_read_only') >= 20
               and (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'zz Billing read-only files %') = 3
               and (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and t.tgname = 'zz_billing_read_only' and c.relname like 'growth\_%') = 0 then '좋음' else '확인' end
  union all
  select 6, '무료 기간 기본값 7일',
         (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'self_signup_policy' and column_name = 'trial_days'),
         case when (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'self_signup_policy' and column_name = 'trial_days') = '7' then '좋음' else '확인' end
  union all
  select 7, '지금 설정 — 결제 받기 · 읽기만 · 월 요금 · 서버 비밀값',
         (select (case when enabled then '켜짐' else '꺼짐' end) || ' · ' || (case when enforce then '켜짐' else '꺼짐' end) || ' · ' || price_krw::text || '원 · '
                 || (case when secret_hash is null then '없음' else '있음' end) from public.billing_config where id = 1),
         '안내'
  union all
  select 8, '지금 무료 기간(가입 승인 · 가입하면 바로 쓰기)',
         (select trial_days::text || '일' from public.self_signup_policy where id = 1),
         '안내'
  union all
  select 9, '구독 고객 수 · 그중 이용 기간 없음/끝남(읽기만을 켜면 읽기만이 될 사람)',
         (select count(*)::text from public.os_access where audience = 'customer') || ' · '
           || (select count(*)::text from public.os_access a left join public.ai_entitlements e on e.user_id = a.user_id where a.audience = 'customer' and (e.active_until is null or e.active_until <= now())),
         '안내'
  union all
  select 10, '결제 기록 — 성공 · 실패 · 확인 중(pending)',
         (select count(*) filter (where status = 'done') || ' · ' || count(*) filter (where status = 'failed') || ' · ' || count(*) filter (where status = 'pending') from public.billing_payments),
         '안내'
) x
order by n;
