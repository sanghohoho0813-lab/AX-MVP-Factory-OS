#!/bin/bash
# 로컬 PostgreSQL 16 에 시험 DB(axqa)를 새로 만들고 마이그레이션을 차례로 적용한 뒤 보안 시험(test-*.sql)을 모두 돌린다.
# 운영 DB 와 상관없다. 사용: sudo bash scripts/db-local/run.sh   (pg_ctlcluster 16 main start 먼저)
# 결과: PASS/FAIL 줄. FAIL 이 하나라도 있으면 끝 코드 1.
set -u
cd "$(dirname "$0")/../.."
DIR=scripts/db-local
DB=${AXQA_DB:-axqa}
psqlq() { su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB"; }
su postgres -c "dropdb --if-exists $DB; createdb $DB" || exit 1
psqlq < $DIR/supabase-shim.sql > /dev/null || exit 1
for f in supabase/migrations/*.sql; do
  if ! psqlq < "$f" > /dev/null 2> /tmp/db-local-err.txt; then echo "적용 실패: $f"; cat /tmp/db-local-err.txt; exit 1; fi
done
echo "마이그레이션 $(ls supabase/migrations/*.sql | wc -l)개 적용"
out=$(for t in $DIR/test-*.sql; do su postgres -c "psql -d $DB" < "$t" 2>&1; done | grep -E "PASS|FAIL|ERROR" | sed 's/^NOTICE:  //')
# 대표가 운영에서 맨 먼저 실행할 읽기 전용 점검(check_applied_0026_0028.sql) — 마이그레이션을 전부 넣은 DB 에서는 여덟 줄 모두 '들어감'
chk=$(su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/check_applied_0026_0028.sql)\"" 2>&1)
got="$(echo "$chk" | grep -cE '^1 먼저\|.*\|들어감$') $(echo "$chk" | grep -cE '^2 이번\|.*\|들어감$') $(echo "$chk" | grep -E '^2 이번' | grep -oE '[0-9]+/[0-9]+' | tr '\n' ' ')"
if [ "$got" = "5 3 12/12 8/8 10/10 " ]; then out="$out
PASS  점검 SQL(0026~0028 · 전부 넣은 DB): 먼저 5줄 · 이번 3줄 모두 '들어감'(12/12 · 8/8 · 10/10)"; else out="$out
FAIL  점검 SQL(0026~0028 · 전부 넣은 DB): $got (기대 5 3 12/12 8/8 10/10)"; fi
# D-635 0029 점검(check_applied_0029.sql) — 전부 넣은 DB 에서는 먼저 5줄 · 이번 1줄 '들어감'(7/7)
chk=$(su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/check_applied_0029.sql)\"" 2>&1)
got="$(echo "$chk" | grep -cE '^1 먼저\|.*\|들어감$') $(echo "$chk" | grep -cE '^2 이번\|.*\|들어감$') $(echo "$chk" | grep -E '^2 이번' | grep -oE '[0-9]+/[0-9]+' | tr '\n' ' ')$(echo "$chk" | grep -E '^0 확인' | cut -d'|' -f5)"
if [ "$got" = "5 1 7/7 on" ]; then out="$out
PASS  점검 SQL(0029 · 전부 넣은 DB): 읽기 전용 on · 먼저 5줄 · 이번 1줄 '들어감'(7/7)"; else out="$out
FAIL  점검 SQL(0029 · 전부 넣은 DB): $got (기대 5 1 7/7 on)"; fi
vfy=$(su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0029.sql)\"" 2>&1)
got="$(echo "$vfy" | grep -cE '^[1-5]\|.*\|좋음$') $(echo "$vfy" | grep -E '^8\|' | cut -d'|' -f3) $(echo "$vfy" | grep -c ERROR)"
if [ "$got" = "5 꺼짐 0" ]; then out="$out
PASS  확인 SQL(0029 · 전부 넣은 DB): 1~5 '좋음' · 0028 꺼짐 · 오류 0"; else out="$out
FAIL  확인 SQL(0029 · 전부 넣은 DB): $got (기대 5 꺼짐 0)"; fi
# D-638 0030 점검(check_applied_0030.sql) — 전부 넣은 DB: 읽기 전용 on · '들어감'(5/5) → 되돌리기 → '꺼짐(되돌림)' → 0030 다시 → '들어감'
c30() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/check_applied_0030.sql)\"" 2>&1 | tr '\n' ' '; }
a=$(c30); psqlq < supabase/manual/rollback_0030.sql > /dev/null 2>&1; b=$(c30); psqlq < supabase/migrations/20261119000030_ai_assist_results.sql > /dev/null 2>&1; c=$(c30)
if echo "$a" | grep -q '0 확인|0|읽기 전용 거래|on|on' && echo "$a" | grep -q '5/5|들어감' && echo "$b" | grep -q '꺼짐(되돌림)' && echo "$c" | grep -q '5/5|들어감'; then out="$out
PASS  점검 SQL(0030): 읽기 전용 on · '들어감'(5/5) → 되돌리기 → '꺼짐(되돌림)' → 다시 실행 → '들어감'"; else out="$out
FAIL  점검 SQL(0030): [$a] [$b] [$c]"; fi
# D-652 0031 점검(check_applied_0031.sql) — 전부 넣은 DB: 읽기 전용 on · 먼저 3줄 · '들어감'(7/7) → 되돌리기 → '꺼짐(되돌림)' → 0031 다시 → '들어감' · 확인 SQL 1~5 '좋음'
c31() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/check_applied_0031.sql)\"" 2>&1 | tr '\n' ' '; }
a=$(c31); psqlq < supabase/manual/rollback_0031.sql > /dev/null 2>&1; b=$(c31); psqlq < supabase/migrations/20261123000031_upload_links.sql > /dev/null 2>&1; c=$(c31)
v31=$(su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0031.sql)\"" 2>&1 | grep -cE '^[1-5]\|.*\|좋음$')
if echo "$a" | grep -q '0 확인|0|읽기 전용 거래|on|on' && [ "$(echo "$a" | grep -o '|들어감' | wc -l)" = "4" ] && echo "$a" | grep -q '7/7|들어감' && echo "$b" | grep -q '꺼짐(되돌림)' && echo "$c" | grep -q '7/7|들어감' && [ "$v31" = "5" ]; then out="$out
PASS  점검 SQL(0031): 읽기 전용 on · 먼저 3줄 · '들어감'(7/7) → 되돌리기 → '꺼짐(되돌림)' → 다시 실행 → '들어감' · 확인 SQL 1~5 '좋음'"; else out="$out
FAIL  점검 SQL(0031): [$a] [$b] [$c] 확인 $v31/5"; fi
# D-675 0032 확인(verify_after_0032.sql) — 전부 넣은 DB: 1~5 '좋음' → 대표가 켠 뒤 되돌리기 → 켜진 0 · 앱이 못 켬 → 0032 다시 → 다시 켤 수 있음
v32() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0032.sql)\"" 2>&1; }
on32() { su postgres -c "psql -At -d $DB" 2>&1 <<SQL
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select coalesce((public.view_always_set((select w.id from public.workspaces w where w.owner_id = '19000000-0000-0000-0000-0000000000b1' limit 1), $1)->'always') is not null, false);
SQL
}
a=$(v32 | grep -cE '^[1-5]\|.*\|좋음$'); t=$(on32 true | tail -1); n1=$(v32 | grep -E '^6\|' | cut -d'|' -f3)
psqlq < supabase/manual/rollback_0032.sql > /dev/null 2>&1; n2=$(v32 | grep -E '^6\|' | cut -d'|' -f3); e=$(on32 true | grep -c 'permission denied')
psqlq < supabase/migrations/20261126000032_view_always.sql > /dev/null 2>&1; t2=$(on32 true | tail -1); on32 false > /dev/null
if [ "$a" = "5" ] && [ "$t" = "t" ] && echo "$n1" | grep -q '최 팀장 작업공간' && [ "$n2" = "0곳" ] && [ "$e" = "1" ] && [ "$t2" = "t" ]; then out="$out
PASS  확인 SQL(0032): 1~5 '좋음' · 켜면 6번에 그 작업공간 이름 → 되돌리기 → '0곳' · 앱이 못 켬 → 다시 실행 → 다시 켤 수 있음"; else out="$out
FAIL  확인 SQL(0032): 좋음 $a/5 · 켜기 [$t] · 켠 뒤 [$n1] · 되돌린 뒤 [$n2] · 막힘 $e · 다시 [$t2]"; fi
# D-681 0033 확인(verify_after_0033.sql) — 전부 넣은 DB: 1~6 '좋음' → 되돌리기 → 앱이 부를 수 없음(false · false · false) → 0033 다시 → 다시 '좋음' · 부를 수 있음
v33() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0033.sql)\"" 2>&1; }
a=$(v33 | grep -cE '^[1-6]\|.*\|좋음$'); w=$(v33 | grep -c ERROR)
r=$(psqlq < supabase/manual/rollback_0033.sql 2>&1 | grep -E '^ *f *\| *f *\| *f' | wc -l)
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('authenticated', 'public.portal_growth_summary()', 'execute')::text || has_function_privilege('authenticated', 'public.portal_withdraw_report(uuid,text)', 'execute')::text || has_table_privilege('authenticated', 'public.portal_reports', 'select')::text\"" 2>&1)
psqlq < supabase/migrations/20261127000033_customer_growth.sql > /dev/null 2>&1
b=$(v33 | grep -cE '^[1-6]\|.*\|좋음$')
ra=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('authenticated', 'public.portal_growth_summary()', 'execute')::text || has_function_privilege('authenticated', 'public.portal_withdraw_report(uuid,text)', 'execute')::text || has_table_privilege('authenticated', 'public.portal_reports', 'select')::text\"" 2>&1)
if [ "$a $w $rb $b $ra" = "6 0 falsefalsefalse 6 truetruetrue" ]; then out="$out
PASS  확인 SQL(0033): 1~6 '좋음' · 읽기 전용 · 되돌리기 → 앱이 부를 수 없음 · 표도 못 읽음 → 0033 다시 → 다시 '좋음' · 부를 수 있음"; else out="$out
FAIL  확인 SQL(0033): 좋음 $a/6 · 오류 $w · 되돌린 뒤 [$rb] · 다시 넣은 뒤 좋음 $b/6 · [$ra]"; fi
# D-685 0034 확인(verify_after_0034.sql) — 전부 넣은 DB: 1~4 '좋음' · 오류 0 → 되돌리기 → false · false → 0034 다시 → 다시 '좋음' · 넣은 때는 처음 그대로
v34() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0034.sql)\"" 2>&1; }
s34() { su postgres -c "psql -At -d $DB -c \"select public.portal_result_receipts_since()::text\"" 2>&1; }
a=$(v34 | grep -cE '^[1-4]\|.*\|좋음$'); w=$(v34 | grep -c ERROR); s1=$(s34)
r=$(psqlq < supabase/manual/rollback_0034.sql 2>&1 | grep -cE '^ *f *\| *f *$')
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('authenticated', 'public.portal_mark_item_seen(uuid,text,uuid)', 'execute')::text || has_function_privilege('authenticated', 'public.portal_result_receipts_since()', 'execute')::text\"" 2>&1)
sleep 1
psqlq < supabase/migrations/20261128000034_result_receipts.sql > /dev/null 2>&1
b=$(v34 | grep -cE '^[1-4]\|.*\|좋음$'); s2=$(s34)
if [ "$a $w $r $rb $b" = "4 0 1 falsefalse 4" ] && [ -n "$s1" ] && [ "$s1" = "$s2" ]; then out="$out
PASS  확인 SQL(0034): 1~4 '좋음' · 읽기 전용 · 되돌리기 → 고객이 기록을 못 남김 → 0034 다시 → 다시 '좋음' · 넣은 때는 처음 그대로($s1)"; else out="$out
FAIL  확인 SQL(0034): 좋음 $a/4 · 오류 $w · 되돌리기 줄 $r · 되돌린 뒤 [$rb] · 다시 넣은 뒤 좋음 $b/4 · 넣은 때 [$s1] → [$s2]"; fi
# D-686 0035 확인(verify_after_0035.sql) — 전부 넣은 DB: 1~3 '좋음' · 오류 0 → 되돌리기 → false · false → 0035 다시 → 다시 '좋음'
v35() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0035.sql)\"" 2>&1; }
a=$(v35 | grep -cE '^[1-3]\|.*\|좋음$'); w=$(v35 | grep -c ERROR)
r=$(psqlq < supabase/manual/rollback_0035.sql 2>&1 | grep -cE '^ *f *\| *f *$')
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('authenticated', 'public.portal_results_state(uuid)', 'execute')::text || has_function_privilege('authenticated', 'public.portal_result_summary()', 'execute')::text\"" 2>&1)
psqlq < supabase/migrations/20261128000035_result_new.sql > /dev/null 2>&1
b=$(v35 | grep -cE '^[1-3]\|.*\|좋음$')
if [ "$a $w $r $rb $b" = "3 0 1 falsefalse 3" ]; then out="$out
PASS  확인 SQL(0035): 1~3 '좋음' · 읽기 전용 · 되돌리기 → 고객이 새 결과 자료를 못 읽음 → 0035 다시 → 다시 '좋음'"; else out="$out
FAIL  확인 SQL(0035): 좋음 $a/3 · 오류 $w · 되돌리기 줄 $r · 되돌린 뒤 [$rb] · 다시 넣은 뒤 좋음 $b/3"; fi
# D-689 0036 확인(verify_after_0036.sql) — 전부 넣은 DB: 1~6 '좋음' · 오류 0 → 되돌리기 → false · false · false → 0036 다시 → 다시 '좋음' · 올린 추천 · 관심 기록 그대로
v36() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0036.sql)\"" 2>&1; }
cnt36() { su postgres -c "psql -At -d $DB -c \"select (select count(*) from public.portal_recommendations)::text || ':' || (select count(*) from public.portal_recommendation_interest)::text\"" 2>&1; }
a=$(v36 | grep -cE '^[1-6]\|.*\|좋음$'); w=$(v36 | grep -c ERROR); n1=$(cnt36)
r=$(psqlq < supabase/manual/rollback_0036.sql 2>&1 | grep -cE '^ *f *\| *f *\| *f *$')
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('authenticated', 'public.portal_recommendations(uuid)', 'execute')::text || has_function_privilege('authenticated', 'public.portal_show_recommendation(uuid,text,text,text,text,text,date,text,jsonb)', 'execute')::text || has_table_privilege('authenticated', 'public.portal_recommendation_interest', 'select')::text\"" 2>&1)
psqlq < supabase/migrations/20261128000036_recommendations.sql > /dev/null 2>&1
b=$(v36 | grep -cE '^[1-6]\|.*\|좋음$'); n2=$(cnt36)
if [ "$a $w $r $rb $b" = "6 0 1 falsefalsefalse 6" ] && [ "$n1" = "$n2" ]; then out="$out
PASS  확인 SQL(0036): 1~6 '좋음' · 읽기 전용 · 되돌리기 → 고객 · 직원 함수 · 표 읽기 권한 거둠 → 0036 다시 → 다시 '좋음' · 추천 · 관심 기록 그대로($n2)"; else out="$out
FAIL  확인 SQL(0036): 좋음 $a/6 · 오류 $w · 되돌리기 줄 $r · 되돌린 뒤 [$rb] · 다시 넣은 뒤 좋음 $b/6 · 기록 $n1 → $n2"; fi
# 중앙 성장관리 0037 확인(verify_after_0037.sql) — 전부 넣은 DB: 1~5 '좋음' · 오류 0 → 되돌리기 → AX · 수집기 · 직원 읽기 모두 false → 0037 다시 → 다시 '좋음' · 항목 · 설치 기록 그대로
v37() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0037.sql)\"" 2>&1; }
cnt37() { su postgres -c "psql -At -d $DB -c \"select (select count(*) from public.growth_items)::text || ':' || (select count(*) from public.growth_installations)::text || ':' || (select count(*) from public.grant_notices)::text\"" 2>&1; }
a=$(v37 | grep -cE '^[1-5]\|.*\|좋음$'); w=$(v37 | grep -c ERROR); n1=$(cnt37)
r=$(psqlq < supabase/manual/rollback_0037.sql 2>&1 | grep -cE '^ *f *\| *f *\| *f *$')
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('anon', 'public.growth_connect_items(text,boolean)', 'execute')::text || has_function_privilege('anon', 'public.growth_collect_begin(text,text,text)', 'execute')::text || has_table_privilege('authenticated', 'public.growth_items', 'select')::text\"" 2>&1)
psqlq < supabase/migrations/20261130000037_growth_core.sql > /dev/null 2>&1
psqlq < supabase/migrations/20261130000038_growth_phase2.sql > /dev/null 2>&1   # 0038 을 넣었던 DB 는 0037 다음에 0038 도 다시(rollback_0037.sql 안내)
psqlq < supabase/migrations/20261201000039_growth_phase3.sql > /dev/null 2>&1   # 0039 도 다시(0038 을 다시 넣으면 0038 판 함수로 돌아가므로 — rollback_0039.sql 안내)
b=$(v37 | grep -cE '^[1-5]\|.*\|좋음$'); n2=$(cnt37)
if [ "$a $w $r $rb $b" = "5 0 1 falsefalsefalse 5" ] && [ "$n1" = "$n2" ]; then out="$out
PASS  확인 SQL(0037): 1~5 '좋음' · 읽기 전용 · 되돌리기 → AX 연결 · 수집기 · 직원 읽기 권한 거둠 → 0037 다시 → 다시 '좋음' · 항목 · 설치 · 공고 기록 그대로($n2)"; else out="$out
FAIL  확인 SQL(0037): 좋음 $a/5 · 오류 $w · 되돌리기 줄 $r · 되돌린 뒤 [$rb] · 다시 넣은 뒤 좋음 $b/5 · 기록 $n1 → $n2"; fi
# 중앙 성장관리 2단계 0038 확인(verify_after_0038.sql) — 전부 넣은 DB: 1~6 '좋음' · 오류 0 → 되돌리기 → AX v2 · 홈페이지 · 센터 일괄 · 직원 읽기 모두 false
#   → 0038 다시 → 다시 '좋음' · 사용자 · 열람 · 서비스 숨김 기록 그대로
v38() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0038.sql)\"" 2>&1; }
cnt38() { su postgres -c "psql -At -d $DB -c \"select (select count(*) from public.growth_install_users)::text || ':' || (select count(*) from public.growth_item_views)::text || ':' || (select count(*) from public.growth_service_prefs)::text\"" 2>&1; }
a=$(v38 | grep -cE '^[1-6]\|.*\|좋음$'); w=$(v38 | grep -c ERROR); n1=$(cnt38)
r=$(psqlq < supabase/manual/rollback_0038.sql 2>&1 | grep -cE '^ *f *\| *f *\| *f *\| *f *$')
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('anon', 'public.growth_connect_items_v2(text,text,boolean)', 'execute')::text || has_function_privilege('authenticated', 'public.portal_growth_items(uuid,boolean)', 'execute')::text || has_table_privilege('authenticated', 'public.growth_install_users', 'select')::text\"" 2>&1)
psqlq < supabase/migrations/20261130000038_growth_phase2.sql > /dev/null 2>&1
psqlq < supabase/migrations/20261201000039_growth_phase3.sql > /dev/null 2>&1
b=$(v38 | grep -cE '^[1-6]\|.*\|좋음$'); n2=$(cnt38)
if [ "$a $w $r $rb $b" = "6 0 1 falsefalsefalse 6" ] && [ "$n1" = "$n2" ]; then out="$out
PASS  확인 SQL(0038): 1~6 '좋음' · 읽기 전용 · 되돌리기 → AX 사용자 길 · 홈페이지 · 센터 새 기능 · 직원 읽기 권한 거둠 → 0038 다시 → 다시 '좋음' · 사용자 · 열람 · 서비스 숨김 기록 그대로($n2)"; else out="$out
FAIL  확인 SQL(0038): 좋음 $a/6 · 오류 $w · 되돌리기 줄 $r · 되돌린 뒤 [$rb] · 다시 넣은 뒤 좋음 $b/6 · 기록 $n1 → $n2"; fi
# 중앙 성장관리 3단계 0039 확인(verify_after_0039.sql) — 전부 넣은 DB: 1~6 '좋음' · 오류 0 → 되돌리기 → 엔진 실행 · 상태 · 표 읽기 권한 0 · 자동 공개 꺼짐
#   → 0039 다시 → 다시 '좋음' · 엔진 실행 · 업체 결과 기록 그대로 · 엔진 설정은 되돌린 그대로(멈춤 — 다시 켜는 것은 센터 [다시 켜기])
v39() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0039.sql)\"" 2>&1; }
cnt39() { su postgres -c "psql -At -d $DB -c \"select (select count(*) from public.growth_engine_runs)::text || ':' || (select count(*) from public.growth_engine_client_state)::text\"" 2>&1; }
a=$(v39 | grep -cE '^[1-6]\|.*\|좋음$'); a10=$(v39 | grep -cE '^10\|.*\|좋음$'); w=$(v39 | grep -c ERROR); n1=$(cnt39)
r=$(psqlq < supabase/manual/rollback_0039.sql 2>&1 | grep -cE '^ *f *\| *f *\| *f *\| *t *$')
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('anon', 'public.growth_engine_begin(uuid,text,text,text,text)', 'execute')::text || has_function_privilege('authenticated', 'public.growth_engine_status(uuid)', 'execute')::text || has_table_privilege('authenticated', 'public.growth_engine_runs', 'select')::text\"" 2>&1)
psqlq < supabase/migrations/20261201000039_growth_phase3.sql > /dev/null 2>&1
b=$(v39 | grep -cE '^[1-6]\|.*\|좋음$'); n2=$(cnt39)
su postgres -c "psql -q -d $DB -c \"update public.growth_engine_config set paused = false where id = 1\"" > /dev/null 2>&1
if [ "$a $a10 $w $r $rb $b" = "6 1 0 1 falsefalsefalse 6" ] && [ "$n1" = "$n2" ]; then out="$out
PASS  확인 SQL(0039): 1~6 · 10(출처 종류 · 내부 기준 막기) '좋음' · 읽기 전용 · 되돌리기 → 엔진 실행 · 상태 · 표 읽기 권한 거둠 · 자동 공개 꺼짐 → 0039 다시 → 다시 '좋음' · 엔진 기록 그대로($n2)"; else out="$out
FAIL  확인 SQL(0039): 좋음 $a/6 · 10번 $a10 · 오류 $w · 되돌리기 줄 $r · 되돌린 뒤 [$rb] · 다시 넣은 뒤 좋음 $b/6 · 기록 $n1 → $n2"; fi
# 엔진 예약 켜기 준비 SQL(growth_engine_enable.sql) — 값 자리 그대로면 아무것도 안 바뀜 · 64자리 해시를 넣으면 해시만 · 꺼진 채 · 평문 0(파일에도 평문 자리가 없음)
su postgres -c "psql -q -d $DB" < supabase/manual/growth_engine_enable.sql > /dev/null 2>&1
e0=$(su postgres -c "psql -At -d $DB -c \"select (secret_hash is null)::text from public.growth_engine_config where id = 1\"" 2>&1)
eg_sec='qa-local-engine-secret-0123456789'
eg_hash=$(printf '%s' "$eg_sec" | sha256sum | cut -c1-64)
sed "s/여기에_64자리_해시/$eg_hash/g" supabase/manual/growth_engine_enable.sql | psqlq > /dev/null 2>&1
eg=$(su postgres -c "psql -At -d $DB -c \"select cron_enabled::text || '|' || (secret_hash = sha256(convert_to('$eg_sec', 'UTF8')))::text || '|' || (c::text like '%$eg_sec%')::text || '|' || auto_publish::text from public.growth_engine_config c where id = 1\"" 2>&1)
su postgres -c "psql -q -d $DB -c \"update public.growth_engine_config set secret_hash = null where id = 1\"" > /dev/null 2>&1
if [ "$e0 $eg" = "true false|true|false|false" ]; then out="$out
PASS  엔진 예약 켜기 준비 SQL: 값 자리 그대로면 바뀜 0 · 64자리 해시만 · 예약 꺼진 채 · 평문 0 · 자동 공개 그대로 꺼짐"; else out="$out
FAIL  엔진 예약 켜기 준비 SQL: $e0 $eg"; fi
# 자동 공개 켜기 SQL(growth_auto_publish_enable.sql) — 확인 문구 자리 그대로면 바뀜 0 · 문구를 정확히 바꾸면 켜짐 → 끄기 줄로 다시 꺼짐
su postgres -c "psql -q -d $DB" < supabase/manual/growth_auto_publish_enable.sql > /dev/null 2>&1
ap0=$(su postgres -c "psql -At -d $DB -c \"select auto_publish::text from public.growth_engine_config where id = 1\"" 2>&1)
sed "s/'여기에_확인_문구'/'자동 공개를 켭니다'/" supabase/manual/growth_auto_publish_enable.sql | psqlq > /dev/null 2>&1
ap1=$(su postgres -c "psql -At -d $DB -c \"select auto_publish::text from public.growth_engine_config where id = 1\"" 2>&1)
su postgres -c "psql -q -d $DB -c \"update public.growth_engine_config set auto_publish = false where id = 1\"" > /dev/null 2>&1
if [ "$ap0 $ap1" = "false true" ]; then out="$out
PASS  자동 공개 켜기 SQL: 확인 문구 그대로면 꺼진 채 · 문구를 바꿔야만 켜짐"; else out="$out
FAIL  자동 공개 켜기 SQL: 그대로 $ap0 · 바꾼 뒤 $ap1"; fi
# 수집 켜기 준비 SQL(growth_collect_enable.sql) — 값 자리 그대로면 바뀜 0 · 64자리 해시 → 해시만 · 꺼진 채 · 두 번 실행해도 꺼진 채 · 평문 0
cbefore=$(su postgres -c "psql -At -d $DB -c \"select coalesce(string_agg(id::text || encode(coalesce(secret_hash, ''::bytea), 'hex') || enabled::text, ','), 'none') from public.growth_collect_config\"" 2>&1)
c0=$(su postgres -c "psql -q -d $DB" < supabase/manual/growth_collect_enable.sql 2>&1 | grep -c ERROR)
cafter=$(su postgres -c "psql -At -d $DB -c \"select coalesce(string_agg(id::text || encode(coalesce(secret_hash, ''::bytea), 'hex') || enabled::text, ','), 'none') from public.growth_collect_config\"" 2>&1)
c0n=$([ "$cbefore" = "$cafter" ] && echo same || echo changed)
en_sec='qa-local-collect-secret-0123456789'
en_hash=$(printf '%s' "$en_sec" | sha256sum | cut -c1-64)
sed "s/여기에_64자리_해시/$en_hash/" supabase/manual/growth_collect_enable.sql | psqlq > /dev/null 2>&1
sed "s/여기에_64자리_해시/$en_hash/" supabase/manual/growth_collect_enable.sql | psqlq > /dev/null 2>&1
en=$(su postgres -c "psql -At -d $DB -c \"select enabled::text || '|' || (secret_hash = sha256(convert_to('$en_sec', 'UTF8')))::text || '|' || (c::text like '%$en_sec%')::text from public.growth_collect_config c where id = 1\"" 2>&1)
if [ "$c0 $c0n $en" = "0 same false|true|false" ]; then out="$out
PASS  수집 켜기 준비 SQL: 값 자리 그대로면 바뀜 0 · 64자리 해시만 · 꺼진 채 · 두 번 실행해도 꺼진 채 · 평문 0"; else out="$out
FAIL  수집 켜기 준비 SQL: 오류 $c0 · 그대로 실행 뒤 해시 $c0n · $en"; fi
# D-749 0040 확인(verify_after_0040.sql) — 전부 넣은 DB: 1~6 '좋음' · 오류 0 → 비밀값 SQL(값 자리 그대로 = 바뀜 0 · 64자리 → 해시만 · 스위치 그대로) → 되돌리기 → 앱 · 서버 함수 못 부름 · 읽기만 문 0 · 기록 그대로 → 0040 다시 → '좋음'
v40() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0040.sql)\"" 2>&1; }
a=$(v40 | grep -cE '^[1-6]\|.*\|좋음$'); w=$(v40 | grep -c ERROR)
s0=$(su postgres -c "psql -q -d $DB" < supabase/manual/billing_secret_set.sql 2>&1 | grep -c ERROR)
h0=$(su postgres -c "psql -At -d $DB -c \"select (secret_hash is null)::text from public.billing_config where id = 1\"" 2>&1)
b_sec='qa-local-billing-secret-0123456789'
b_hash=$(printf '%s' "$b_sec" | sha256sum | cut -c1-64)
sed "s/여기에_64자리_해시/$b_hash/" supabase/manual/billing_secret_set.sql | psqlq > /dev/null 2>&1
h1=$(su postgres -c "psql -At -d $DB -c \"select (secret_hash = sha256(convert_to('$b_sec', 'UTF8')))::text || '|' || enabled::text || '|' || enforce::text from public.billing_config where id = 1\"" 2>&1)
pay=$(su postgres -c "psql -At -d $DB -c \"select count(*) from public.billing_payments\"" 2>&1)
psqlq < supabase/manual/rollback_0040.sql > /dev/null 2>&1
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('authenticated', 'public.billing_state()', 'execute')::text || has_function_privilege('anon', 'public.billing_server_begin(text,uuid,text)', 'execute')::text || ((select count(*) from pg_policies where policyname like 'zz Billing read-only%') + (select count(*) from pg_trigger where tgname = 'zz_billing_read_only'))::text || (select count(*) from public.billing_payments)::text\"" 2>&1)
psqlq < supabase/migrations/20261205000040_billing.sql > /dev/null 2>&1
b=$(v40 | grep -cE '^[1-6]\|.*\|좋음$')
su postgres -c "psql -q -d $DB -c \"update public.billing_config set secret_hash = null where id = 1\"" > /dev/null 2>&1
if [ "$a $w $s0 $h0 $h1 $rb $b" = "6 0 0 true true|false|false falsefalse0$pay 6" ]; then out="$out
PASS  확인 SQL(0040): 1~6 '좋음' · 오류 0 · 비밀값 SQL 값 자리 그대로면 바뀜 0 · 해시만 · 스위치 그대로 → 되돌리기 → 앱 · 서버 함수 못 부름 · 읽기만 막기(트리거 · 문) 0 · 결제 기록 그대로 → 다시 → '좋음'"; else out="$out
FAIL  확인 SQL(0040): 좋음 $a/6 · 오류 $w · 비밀값 [$s0 $h0 $h1] · 되돌린 뒤 [$rb] (기록 $pay) · 다시 $b/6"; fi
# D-750 0041 확인(verify_after_0041.sql) — 전부 넣은 DB: 1~4 '좋음' · 오류 0 → 되돌리기 → 앱 · 대표 함수 못 부름 · 설문 답 그대로 → 0041 다시 → '좋음' · 날 수 그대로
v41() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0041.sql)\"" 2>&1; }
a=$(v41 | grep -cE '^[1-4]\|.*\|좋음$'); w=$(v41 | grep -c ERROR)
su postgres -c "psql -q -d $DB -c \"update public.billing_config set survey_days = 9 where id = 1\"" > /dev/null 2>&1
n0=$(su postgres -c "psql -At -d $DB -c \"select count(*) from public.trial_surveys\"" 2>&1)
psqlq < supabase/manual/rollback_0041.sql > /dev/null 2>&1
rb=$(su postgres -c "psql -At -d $DB -c \"select has_function_privilege('authenticated', 'public.trial_survey_state()', 'execute')::text || has_function_privilege('authenticated', 'public.trial_survey_admin()', 'execute')::text || (select count(*) from public.trial_surveys)::text\"" 2>&1)
psqlq < supabase/migrations/20261206000041_trial_survey.sql > /dev/null 2>&1
b=$(v41 | grep -cE '^[1-4]\|.*\|좋음$'); d9=$(v41 | grep -E '^5\|' | cut -d'|' -f3)
su postgres -c "psql -q -d $DB -c \"update public.billing_config set survey_days = 7 where id = 1\"" > /dev/null 2>&1
if [ "$a $w $rb $b $d9" = "4 0 falsefalse$n0 4 9일" ] && [ "$n0" -ge 1 ]; then out="$out
PASS  확인 SQL(0041): 1~4 '좋음' · 오류 0 → 되돌리기 → 앱 · 대표 함수 못 부름 · 설문 답 그대로($n0) → 다시 → '좋음' · 대표가 바꾼 날 수 그대로"; else out="$out
FAIL  확인 SQL(0041): 좋음 $a/4 · 오류 $w · 되돌린 뒤 [$rb] (답 $n0) · 다시 $b/4 · 날 수 [$d9]"; fi
# D-1035 0042 확인(verify_after_0042.sql) — 전부 넣은 DB: 1~3 '좋음' → 되돌리기(0027 의 두 함수 그대로) → '없음' → 다시 → '좋음'
v42() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat supabase/manual/verify_after_0042.sql)\"" 2>&1; }
a=$(v42 | grep -cE '^[1-3]\|.*\|좋음$'); w=$(v42 | grep -c ERROR)
psqlq < supabase/manual/rollback_0042.sql > /dev/null 2>&1; r1=$(v42 | grep -cE '^[12]\|.*\|없음$'); r3=$(v42 | grep -cE '^3\|.*\|좋음$')
psqlq < supabase/migrations/20261230000042_intake_again.sql > /dev/null 2>&1; b=$(v42 | grep -cE '^[1-3]\|.*\|좋음$')
if [ "$a $w $r1 $r3 $b" = "3 0 2 1 3" ]; then out="$out
PASS  확인 SQL(0042): 1~3 '좋음' · 오류 0 → 되돌리기 → 예전 함수(권한 그대로) → 다시 → '좋음'"; else out="$out
FAIL  확인 SQL(0042): 좋음 $a/3 · 오류 $w · 되돌린 뒤 $r1/2 · 권한 $r3 · 다시 $b/3"; fi
echo "$out"
pass=$(echo "$out" | grep -c '^PASS'); bad=$(echo "$out" | grep -cE '^FAIL|ERROR')
echo "통과 $pass · 실패 $bad"
[ "$bad" -eq 0 ]
