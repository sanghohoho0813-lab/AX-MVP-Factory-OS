-- 0041(D-750 무료 기간 설문 — 답하면 무료 7일 더) 적용 뒤 확인 — 읽기만
-- SQL Editor 에 통째로 붙여 실행. 맨 위 줄이 이 거래를 읽기 전용으로 묶는다(같은 덩어리 안 쓰기 문장은 오류로 막힌다).
-- 결과: 번호 | 무엇 | 값 | 판정 — 1~4 가 모두 '좋음' 이면 들어간 것이다. 5 · 6 은 지금 상태 안내(판정 아님 · 개인 정보 없음 · 숫자만).
set transaction read only;
select n, item, val, verdict from (
  select 1 as n, '설문 표 · 늘려 줄 날 칸' as item,
         (select count(*)::text from pg_tables where schemaname = 'public' and tablename = 'trial_surveys') || ' · '
           || (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'billing_config' and column_name = 'survey_days') as val,
         case when (select count(*) from pg_tables where schemaname = 'public' and tablename = 'trial_surveys') = 1
               and (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'billing_config' and column_name = 'survey_days') = 1 then '좋음' else '없음' end as verdict
  union all
  select 2, '설문 표 RLS 켜짐 · 앱 계정 표 권한 0(함수로만)',
         (select relrowsecurity::text from pg_class where relnamespace = 'public'::regnamespace and relname = 'trial_surveys')
           || ' · 권한 ' || (select count(*)::text from information_schema.role_table_grants where table_schema = 'public' and table_name = 'trial_surveys' and grantee in ('anon', 'authenticated')),
         case when (select relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = 'trial_surveys')
               and (select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name = 'trial_surveys' and grantee in ('anon', 'authenticated')) = 0 then '좋음' else '확인' end
  union all
  select 3, '함수 6개(앱 2 · 대표 2 · 안쪽 2)',
         (select count(*)::text from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'
            and p.proname in ('trial_survey_state', 'trial_survey_submit', 'trial_survey_admin', 'trial_survey_set_days', 'trial_survey_clean', 'trial_survey_reason')),
         case when (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'
            and p.proname in ('trial_survey_state', 'trial_survey_submit', 'trial_survey_admin', 'trial_survey_set_days', 'trial_survey_clean', 'trial_survey_reason')) = 6 then '좋음' else '없음' end
  union all
  select 4, '로그인한 앱은 설문 상태 · 보내기를 부름 · 로그인 안 한 사람 · 안쪽 함수는 못 부름',
         has_function_privilege('authenticated', 'public.trial_survey_submit(jsonb)', 'execute')::text || ' · ' || has_function_privilege('anon', 'public.trial_survey_submit(jsonb)', 'execute')::text
           || ' · ' || has_function_privilege('authenticated', 'public.trial_survey_clean(jsonb)', 'execute')::text,
         case when has_function_privilege('authenticated', 'public.trial_survey_state()', 'execute') and has_function_privilege('authenticated', 'public.trial_survey_submit(jsonb)', 'execute')
               and not has_function_privilege('anon', 'public.trial_survey_submit(jsonb)', 'execute') and not has_function_privilege('anon', 'public.trial_survey_admin()', 'execute')
               and not has_function_privilege('authenticated', 'public.trial_survey_clean(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.trial_survey_reason(uuid)', 'execute') then '좋음' else '확인' end
  union all
  select 5, '지금 설정 — 설문에 답하면 늘려 줄 날(0 = 끔)',
         (select survey_days::text || '일' from public.billing_config where id = 1),
         '안내'
  union all
  select 6, '설문 답 수',
         (select count(*)::text from public.trial_surveys),
         '안내'
) x
order by n;
