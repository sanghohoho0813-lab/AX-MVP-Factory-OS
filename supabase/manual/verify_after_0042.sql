-- 0042(D-1035 하루 안에 다시 보낸 상담 신청 글도 적기) 적용 뒤 확인 — 읽기만
-- SQL Editor 에 통째로 붙여 실행. 1~3 이 모두 '좋음' 이면 들어간 것이다. 4 는 지금 상태 안내(개인 정보 없음 · 숫자만).
set transaction read only;
select n, item, val, verdict from (
  select 1 as n, '다시 보낸 글을 이어 적는 함수' as item,
         (position('다시 보낸 글' in pg_get_functiondef('public.public_intake_submit(text, jsonb)'::regprocedure)) > 0)::text as val,
         case when position('다시 보낸 글' in pg_get_functiondef('public.public_intake_submit(text, jsonb)'::regprocedure)) > 0 then '좋음' else '없음' end as verdict
  union all
  select 2, '공개 화면 함수가 그 사실을 알림',
         (position('again' in pg_get_functiondef('public.public_intake_form(text)'::regprocedure)) > 0)::text,
         case when position('again' in pg_get_functiondef('public.public_intake_form(text)'::regprocedure)) > 0 then '좋음' else '없음' end
  union all
  select 3, '두 함수 모두 주인 권한 · 찾는 곳 고정 · 로그인 없이 부름(예전 그대로)',
         (select string_agg(p.prosecdef::text || ' ' || coalesce(array_to_string(p.proconfig, ','), '-'), ' · ' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('public_intake_form', 'public_intake_submit')),
         case when (select bool_and(p.prosecdef and p.proconfig @> array['search_path=public']) and count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('public_intake_form', 'public_intake_submit'))
               and has_function_privilege('anon', 'public.public_intake_submit(text, jsonb)', 'execute') and has_function_privilege('anon', 'public.public_intake_form(text)', 'execute') then '좋음' else '확인' end
  union all
  select 4, '열린 상담 신청 링크 수', (select count(*)::text from public.public_intake_links where revoked_at is null), '안내'
) x
order by n;
