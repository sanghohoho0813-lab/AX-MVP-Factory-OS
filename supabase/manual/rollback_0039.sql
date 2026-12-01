-- 0039 되돌리기 — 중앙 성장관리 3단계(엔진 실행 길 · 자동 공개 스위치 · 공고 변경 기록)를 멈춘다. 대표가 되돌리라고 할 때만.
-- 하는 일:
--   1) 엔진 설정을 모두 끈다(자동 공개 · 예약 실행 끔 · 멈춤) — 지금 도는 엔진 실행은 다음 넣기에서 멈춘다.
--   2) 엔진 함수(실행 · 상태 · 멈춤)의 실행 권한과 엔진 표 읽기 권한을 거둔다.
--   3) 공고 변경 기록 트리거를 끈다(지우지 않음 — 0039 를 다시 넣으면 켜진다).
-- 남기는 것: 표 · 열 · 기록(엔진 실행 이력 · 업체별 결과 · 판정 판 칸 · 금액 판 칸) · 함수 본문 — 아무것도 지우지 않는다.
-- ⚠ 이 파일 다음에 20261130000038_growth_phase2.sql 을 통째로 다시 넣으면 AX 쓰기 · 금액 · 항목 넣기 · 보이기 함수가 0038 판으로 돌아간다
--   (예전 키 쓰기 막기 · 금액 판 · 자동 판정 판이 빠진다 — 운영 ACTIVE 규칙이 0개일 때만 권한다). 0039 를 다시 켜려면 0039 파일을 통째로 다시 실행.
begin;
update public.growth_engine_config set auto_publish = false, cron_enabled = false, paused = true, updated_at = now() where id = 1;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('growth_engine_begin', 'growth_engine_clients', 'growth_engine_notices', 'growth_engine_put_client', 'growth_engine_client_error',
                              'growth_engine_finish', 'growth_engine_targets', 'growth_engine_status', 'growth_engine_set') loop
    execute format('revoke execute on function %s from anon, authenticated', r.f);
  end loop;
end $$;
revoke select on public.growth_engine_runs, public.growth_engine_run_clients, public.growth_engine_client_state from authenticated;
alter table public.grant_notices disable trigger zzz_growth_notice_change;
commit;
-- 확인: false | false | false | t 이면 되돌려진 것(엔진 실행 · 상태 · 표 읽기 권한 0 · 자동 공개 꺼짐)
select has_function_privilege('anon', 'public.growth_engine_begin(uuid,text,text,text,text)', 'execute') as engine_begin,
       has_function_privilege('authenticated', 'public.growth_engine_status(uuid)', 'execute') as engine_status,
       has_table_privilege('authenticated', 'public.growth_engine_runs', 'select') as staff_read,
       not coalesce((select auto_publish from public.growth_engine_config where id = 1), false) as auto_publish_off;
