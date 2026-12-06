-- 0041 되돌리기 — 무료 기간 설문(D-750)을 멈춘다. 대표가 되돌리라고 할 때만.
-- 하는 일: 앱 · 대표 함수의 실행 권한만 거둔다 → 설정의 '설문 답하면 7일 더' 줄 · 대표 칸 설문 판이 숨는다.
-- 남기는 것: 설문 답 · 이미 늘려 준 무료 기간 · 표 · 칸 · 함수 본문 — 아무것도 지우지 않는다.
-- 다시 켜려면 0041 파일을 통째로 다시 실행(답과 날 수가 그대로 돌아온다).
begin;
revoke execute on function public.trial_survey_state() from authenticated;
revoke execute on function public.trial_survey_submit(jsonb) from authenticated;
revoke execute on function public.trial_survey_admin() from authenticated;
revoke execute on function public.trial_survey_set_days(integer) from authenticated;
commit;
-- 확인: false | false 이면 되돌려진 것
select has_function_privilege('authenticated', 'public.trial_survey_state()', 'execute') as app_fn,
       has_function_privilege('authenticated', 'public.trial_survey_admin()', 'execute') as owner_fn;
