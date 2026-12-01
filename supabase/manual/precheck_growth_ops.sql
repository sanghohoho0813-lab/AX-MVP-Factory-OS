-- 운영 DB 사전 점검 — 고객 성장 화면(0033 ~ 0036) · 중앙 성장관리(0037 ~ 0039)가 들어가 있는지 + 켜진 것이 있는지 한 장으로
-- **읽기만** 한다(맨 위 set transaction read only + SELECT 한 문장). 넣기 전 · 넣은 뒤 · 언제든 몇 번이든 실행해도 된다.
-- 사용: Supabase SQL Editor 에 통째로 붙여 실행. 결과: 번호 | 무엇 | 지금 | 기대(넣기 전) — docs/GROWTH_OPS_RUNBOOK.md §2
-- 표가 없는 DB 에서도 오류 없이 돈다(없는 표는 '없음' — 이름으로만 찾고, 값은 표가 있을 때만 읽는다).
set transaction read only;
with v as (
  select
    to_regproc('public.portal_growth_summary') is not null as m33,
    to_regproc('public.portal_result_receipts_since') is not null as m34,
    to_regproc('public.portal_result_summary') is not null as m35,
    to_regproc('public.portal_recommendations') is not null as m36,
    to_regclass('public.growth_items') is not null as m37,
    to_regclass('public.growth_install_users') is not null as m38,
    to_regclass('public.growth_engine_runs') is not null as m39
)
select n as 번호, item as 무엇, now_ as 지금, expect as 기대_넣기_전 from (
  select 1 as n, '0033 고객 성장 화면(보고서)' as item, case when m33 then '들어감' else '없음' end as now_, '들어감(2026-11-30 운영 적용 기록)' as expect from v
  union all select 2, '0034 결과 자료 열람', case when m34 then '들어감' else '없음' end, '들어감' from v
  union all select 3, '0035 새 결과 자료', case when m35 then '들어감' else '없음' end, '들어감' from v
  union all select 4, '0036 담당자가 고른 추천', case when m36 then '들어감' else '없음' end, '들어감' from v
  union all select 5, '0037 중앙 성장관리 바탕', case when m37 then '들어감' else '없음' end, '없음(대표 승인 뒤 넣음)' from v
  union all select 6, '0038 중앙 성장관리 2단계', case when m38 then '들어감' else '없음' end, '없음' from v
  union all select 7, '0039 중앙 성장관리 3단계', case when m39 then '들어감' else '없음' end, '없음' from v
  union all select 8, '공고 수집 켜짐(growth_collect_config.enabled)',
    case when to_regclass('public.growth_collect_config') is null then '표 없음'
         else coalesce((xpath('/row/v/text()', query_to_xml('select coalesce(bool_or(enabled), false)::text as v from public.growth_collect_config', false, true, '')))[1]::text, 'false') end,
    '표 없음 · 넣은 뒤 false'
  union all select 9, '엔진 자동 공개 · 예약 실행(growth_engine_config)',
    case when to_regclass('public.growth_engine_config') is null then '표 없음'
         else coalesce((xpath('/row/v/text()', query_to_xml('select ''자동 공개 '' || auto_publish::text || '' · 예약 '' || cron_enabled::text as v from public.growth_engine_config where id = 1', false, true, '')))[1]::text, '줄 없음') end,
    '표 없음 · 넣은 뒤 자동 공개 false · 예약 false'
  union all select 10, '켜진(ACTIVE) 규칙 수',
    case when to_regclass('public.growth_rule_status') is null then '표 없음'
         else (xpath('/row/v/text()', query_to_xml('select count(*)::text as v from public.growth_rule_status where status = ''ACTIVE''', false, true, '')))[1]::text end,
    '표 없음 · 넣은 뒤 0'
  union all select 11, '연결된 고객사 AX(설치 · 실제 LIVE · 켜짐)',
    case when to_regclass('public.growth_installations') is null then '표 없음'
         else (xpath('/row/v/text()', query_to_xml('select count(*)::text as v from public.growth_installations where env = ''LIVE'' and status = ''active''', false, true, '')))[1]::text end,
    '표 없음 · 넣은 뒤 0'
  union all select 12, '이 작업공간 대표의 성장관리 권한(can_manage_growth_network)',
    case when to_regclass('public.user_capabilities') is null then '표 없음'
         else (xpath('/row/v/text()', query_to_xml('select count(*)::text as v from public.user_capabilities where capability = ''can_manage_growth_network''', false, true, '')))[1]::text end,
    '0 · 넣은 뒤 1(0037 이 대표 AI 작업실 권한자에게 준다)'
) x order by n;
