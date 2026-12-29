#!/bin/bash
# D-687 고객성장관리 운영 묶음 연습 — 운영과 같은 모양(0032 까지)의 로컬 DB 에 SQL Editor 처럼 '붙여 넣은 글 한 덩어리' 로 넣어 본다.
# 묶음 둘을 같은 차례로: apply_0033_0035_all.sql(세 개) · apply_0033_0036_all.sql(네 개 — D-689 · 대표가 실제로 붙일 한 장)
# + 0033 ~ 0035 묶음을 먼저 넣은 DB 에 0033 ~ 0036 묶음(⑨). 운영 DB 와 상관없다(로컬 PostgreSQL 16 만).
#   ① 묶음 = 마이그레이션 원문(만드는 스크립트 --check · 예전 0026~0031 묶음도 그대로)
#   ② 넣기 전 점검: 읽기 전용 · 세 줄 '없음'
#   ③ 먼저 있어야 하는 것(0026)이 빠진 DB — 그 자리에서 멈춤 · 아무것도 안 들어감
#   ④ 중간에 멈추면(끝에 오류를 끼운 묶음) 세 개 모두 안 들어감 — 전부 또는 전무
#   ⑤ 묶음 그대로: 오류 0 · 마지막 결과 세 줄 '들어감' · 파일마다 있던 확인 SQL 도 '좋음' · 보고서 · 열람 기록 0(켜지기만)
#   ⑥ 다시 넣어도 · 계단 들여쓰기로 붙여도(D-597) 같음 · '기록을 남기기 시작한 때'(0034) 그대로
#   ⑦ 0033 만 · 0033 + 0034 를 따로 넣어 둔 DB 에도 그대로 — 먼저 넣은 때를 덮지 않음
#   ⑧ 되돌리기(0036 →)0035 → 0034 → 0033 뒤 묶음을 다시 넣으면 권한이 돌아옴 · 예전 묶음(0026~0031) · 0032 는 그대로
#   ⑨ 0033 ~ 0035 묶음을 이미 넣은 DB 에 0033 ~ 0036 묶음 — 오류 0 · 네 줄 '들어감' · 넣은 때 그대로
# 사용: sudo bash scripts/db-local/run-growth-bundle.sh   (pg_ctlcluster 16 main start 먼저)
set -u
cd "$(dirname "$0")/../.."
DB=axqagrowthbundle
q() { su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB"; }
# 글 한 덩어리로(SQL Editor 와 같게 — 마지막 결과만 본다)
blk() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat)\"" < "$1" 2>&1; }
blks() { su postgres -c "psql -At -F '|' -d $DB -c \"\$(cat)\"" 2>&1; }
one() { su postgres -c "psql -At -d $DB" <<<"$1" 2>&1; }
BAD=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1 = $2"; else echo "FAIL  $1 = $2 (기대 $3)"; BAD=1; fi; }
LATER='20261127000033_customer_growth|20261128000034_result_receipts|20261128000035_result_new|20261128000036_recommendations|20261130000037_growth_core|20261130000038_growth_phase2|20261201000039_growth_phase3|20261205000040_billing|20261206000041_trial_survey|20261230000042_intake_again'

# 운영 모양 — 0032 까지(0033 뒤 것은 빼고 차례대로). 인자로 더 뺄 것을 줄 수 있다(③)
fresh() {
  local skip="$LATER${1:+|$1}"
  su postgres -c "dropdb --if-exists $DB; createdb $DB" || exit 1
  q < scripts/db-local/supabase-shim.sql > /dev/null || exit 1
  for f in supabase/migrations/*.sql; do
    if echo "$f" | grep -qE "$skip"; then continue; fi
    q < "$f" > /dev/null 2>/tmp/growth-bundle-err || { echo "적용 실패 $f"; cat /tmp/growth-bundle-err; exit 1; }
  done
}
since() { if [ "$(one "select to_regproc('public.portal_result_receipts_since') is null;")" = t ]; then echo 없음; else one "select public.portal_result_receipts_since()::text;"; fi; }
good() { blk "$1" | grep -cE "^[1-$2]\|.*\|좋음$"; }

# suite 이름 묶음 점검 번호들(33|34|35) 줄수 '세' 확인들('파일:끝번호' …) 되돌리기들(뒤에서부터)
suite() {
  local T=$1 BUNDLE=$2 CHECK=$3 NOS=$4 N=$5 NW=$6 VERIFY=$7 ROLLBACK=$8
  rows() { echo "$1" | grep -cE "^00($NOS)\|.*\|$2\$"; }
  goods() { local out=""; for v in $VERIFY; do out="$out $(good supabase/manual/verify_after_${v%%:*}.sql ${v##*:})"; done; echo "${out# }"; }
  local want=""; for v in $VERIFY; do want="$want ${v##*:}"; done; want="${want# }"

  fresh
  local out after S1 S2 before
  out=$(blk $CHECK)
  check "$T ② 넣기 전 점검: 오류 0 · $NW 줄 '없음' · 맨 위 set transaction read only · 만들기/고치기 문장 0" "$(echo "$out" | grep -c ERROR) $(rows "$out" 없음) $(grep -v '^--' $CHECK | grep -m1 -v '^\s*$') $(grep -v '^\s*--' $CHECK | grep -ciE '\b(create|alter|drop|insert|update|delete|grant|revoke|truncate)\b')" "0 $N set transaction read only; 0"
  check "$T ② 묶음에 지우는 문장 0(drop table · drop column · truncate · delete from)" "$(grep -v '^\s*--' $BUNDLE | grep -ciE 'drop table|drop column|truncate|delete from')" "0"

  # ③ 먼저 있어야 하는 것이 빠진 DB(0026 ~ 0032 없음)
  fresh '20261114000026_view_consent|20261114000027_intake_links|20261115000028_self_signup|20261118000029_signup_approval|20261119000030_ai_assist_results|20261123000031_upload_links|20261126000032_view_always'
  out=$(blk $BUNDLE)
  after=$(blk $CHECK)
  check "$T ③ 0026 이 없는 DB — '0033 은 … 넣은 뒤에' 로 멈춤 · $NW 줄 모두 '없음' 그대로" "$(echo "$out" | grep -c '0033 은 0006 · 0016 · 0023 · 0026 을 넣은 뒤에') $(rows "$after" 없음)" "1 $N"

  fresh
  # ④ 전부 또는 전무 — 맨 아래 commit 바로 앞에 오류를 끼운다
  sed 's/^commit;$/select 1\/0;\ncommit;/' $BUNDLE > /tmp/growth-bundle-broken.sql
  out=$(blk /tmp/growth-bundle-broken.sql)
  after=$(blk $CHECK)
  check "$T ④ 중간에 멈추면(끝에 오류) — 오류 남 · $NW 개 모두 '없음' 그대로 · 넣은 때 함수도 없음(전부 또는 전무)" "$(echo "$out" | grep -c 'division by zero') $(rows "$after" 없음) $(since)" "1 $N 없음"

  # ⑤ 그대로 넣기
  out=$(blk $BUNDLE)
  check "$T ⑤ 한 번 붙여 넣기 — 오류 0 · 마지막 결과 $NW 줄 모두 '들어감'" "$(echo "$out" | grep -c ERROR) $(rows "$out" 들어감)" "0 $N"
  check "$T ⑤ 넣은 뒤 점검 한 장: $NW 줄 '들어감' · 일부만 0" "$(rows "$(blk $CHECK)" 들어감) $(rows "$(blk $CHECK)" 일부만)" "$N 0"
  check "$T ⑤ 확인 SQL — 모두 '좋음'($want)" "$(goods)" "$want"
  check "$T ⑤ 켜지기만 — 보고서 0 · 열람 기록 0 · 넣은 때 = 오늘" "$(one "select (select count(*) from public.portal_reports) || ' ' || (select count(*) from public.portal_receipts) || ' ' || (public.portal_result_receipts_since()::date = current_date);")" "0 0 true"
  S1=$(since)

  # ⑥ 다시 · 들여쓰기 — 넣은 때는 처음 그대로
  sleep 1
  out=$(blk $BUNDLE)
  check "$T ⑥ 다시 넣어도 같음 — 오류 0 · $NW 줄 '들어감' · 넣은 때 그대로" "$(echo "$out" | grep -c ERROR) $(rows "$out" 들어감) $([ "$(since)" = "$S1" ] && echo 같음 || echo 바뀜)" "0 $N 같음"
  out=$(sed 's/^/    /' $BUNDLE | blks)
  check "$T ⑥ 계단 들여쓰기로 붙여 넣어도(D-597) 오류 0 · $NW 줄 '들어감' · 넣은 때 그대로" "$(echo "$out" | grep -c ERROR) $(rows "$out" 들어감) $([ "$(since)" = "$S1" ] && echo 같음 || echo 바뀜)" "0 $N 같음"
  check "$T ⑥ 다시 넣은 뒤에도 확인 SQL 그대로 '좋음'($want)" "$(goods)" "$want"

  # ⑧ 되돌리기 → 다시(같은 DB 에서 이어서)
  out=$(for r in $ROLLBACK; do blk supabase/manual/rollback_$r.sql; done)
  check "$T ⑧ 되돌리기 $(echo $ROLLBACK | sed 's/ / → /g') — 오류 0 · 고객 함수 권한 0 · 점검 한 장은 '들어감'(권한만 거둠)" "$(echo "$out" | grep -c ERROR) $(one "select has_function_privilege('authenticated', 'public.portal_result_summary()', 'execute') or has_function_privilege('authenticated', 'public.portal_mark_item_seen(uuid,text,uuid)', 'execute') or has_function_privilege('authenticated', 'public.portal_reports(uuid)', 'execute') or coalesce(to_regproc('public.portal_show_recommendation') is not null and has_function_privilege('authenticated', 'public.portal_recommendations(uuid)', 'execute'), false);") $(rows "$(blk $CHECK)" 들어감)" "0 f $N"
  out=$(blk $BUNDLE)
  check "$T ⑧ 되돌린 뒤 묶음을 다시 — 오류 0 · 확인 SQL '좋음'($want) · 넣은 때 그대로" "$(echo "$out" | grep -c ERROR) $(goods) $([ "$(since)" = "$S1" ] && echo 같음 || echo 바뀜)" "0 $want 같음"
  check "$T ⑧ 예전 것은 그대로 — 0026~0031 한 장 점검 여섯 줄 '들어감' · 0032 확인 1~5 '좋음'" "$(blk supabase/manual/check_applied_0026_0031.sql | grep -cE '^00(26|27|28|29|30|31)\|.*\|들어감$') $(good supabase/manual/verify_after_0032.sql 5)" "6 5"

  # ⑦ 0033 만 따로 넣어 둔 DB
  fresh
  q < supabase/migrations/20261127000033_customer_growth.sql > /dev/null 2>/tmp/growth-bundle-err || { echo "0033 실패"; cat /tmp/growth-bundle-err; exit 1; }
  before=$(blk $CHECK)
  out=$(blk $BUNDLE)
  check "$T ⑦ 0033 을 먼저 따로 넣어 둔 DB — 넣기 전 '들어감' 1 · '없음' $((N - 1)) → 묶음 뒤 오류 0 · $NW 줄 '들어감'" "$(rows "$before" 들어감) $(rows "$before" 없음) $(echo "$out" | grep -c ERROR) $(rows "$out" 들어감)" "1 $((N - 1)) 0 $N"

  # ⑦ 0033 + 0034 를 따로 넣어 둔 DB — 먼저 넣은 때를 덮지 않음
  fresh
  for m in 20261127000033_customer_growth 20261128000034_result_receipts; do q < supabase/migrations/$m.sql > /dev/null 2>/tmp/growth-bundle-err || { echo "$m 실패"; cat /tmp/growth-bundle-err; exit 1; }; done
  S2=$(since)
  sleep 1
  before=$(blk $CHECK)
  out=$(blk $BUNDLE)
  check "$T ⑦ 0033 · 0034 를 따로 넣어 둔 DB — 넣기 전 '들어감' 2 · '없음' $((N - 2)) → 묶음 뒤 오류 0 · $NW 줄 '들어감' · 넣은 때는 먼저 넣은 때 그대로" "$(rows "$before" 들어감) $(rows "$before" 없음) $(echo "$out" | grep -c ERROR) $(rows "$out" 들어감) $([ "$(since)" = "$S2" ] && echo 같음 || echo 바뀜)" "2 $((N - 2)) 0 $N 같음"
}

out=$(node scripts/make-ops-bundle.mjs --check 2>&1); echo "$out"; echo "$out" | grep -q '^PASS' || BAD=1

suite '성장 묶음' supabase/manual/apply_0033_0035_all.sql supabase/manual/check_applied_0033_0035.sql '33|34|35' 3 세 '0033:6 0034:4 0035:3' '0035 0034 0033'
suite '성장 묶음(0036까지)' supabase/manual/apply_0033_0036_all.sql supabase/manual/check_applied_0033_0036.sql '33|34|35|36' 4 네 '0033:6 0034:4 0035:3 0036:6' '0036 0035 0034 0033'

# ⑨ 0033 ~ 0035 묶음을 먼저 넣은 DB(대표가 예전 안내대로 이미 넣었을 때)에 0033 ~ 0036 묶음
fresh
blk supabase/manual/apply_0033_0035_all.sql > /dev/null
S9=$(since)
sleep 1
before=$(blk supabase/manual/check_applied_0033_0036.sql)
out=$(blk supabase/manual/apply_0033_0036_all.sql)
check "성장 묶음 ⑨ 0033 ~ 0035 묶음을 이미 넣은 DB — 넣기 전 '들어감' 3 · '없음' 1(0036) → 0033 ~ 0036 묶음 뒤 오류 0 · 네 줄 '들어감' · 넣은 때 그대로 · 0036 확인 1~6 '좋음'" "$(echo "$before" | grep -cE '^00(33|34|35|36)\|.*\|들어감$') $(echo "$before" | grep -cE '^0036\|.*\|없음$') $(echo "$out" | grep -c ERROR) $(echo "$out" | grep -cE '^00(33|34|35|36)\|.*\|들어감$') $([ "$(since)" = "$S9" ] && echo 같음 || echo 바뀜) $(good supabase/manual/verify_after_0036.sql 6)" "3 1 0 4 같음 6"

# ⑩ 중앙 성장관리 — 대표가 0033 ~ 0036 묶음을 넣은 운영 모양 DB 에 0037 하나만(대표 승인 뒤 할 일의 연습) — 오류 0 · 확인 1~5 '좋음' · 앞 묶음 그대로 · 다시 넣어도 같음
out=$(blk supabase/migrations/20261130000037_growth_core.sql)
out2=$(blk supabase/migrations/20261130000037_growth_core.sql)
after=$(blk supabase/manual/check_applied_0033_0036.sql)
check "성장 묶음 ⑩ 0033 ~ 0036 묶음 뒤 0037 — 오류 0 · 두 번째도 오류 0 · 0037 확인 1~5 '좋음' · 앞 네 줄 '들어감' 그대로 · 넣은 때 그대로" "$(echo "$out" | grep -c ERROR) $(echo "$out2" | grep -c ERROR) $(good supabase/manual/verify_after_0037.sql 5) $(echo "$after" | grep -cE '^00(33|34|35|36)\|.*\|들어감$') $([ "$(since)" = "$S9" ] && echo 같음 || echo 바뀜)" "0 0 5 4 같음"

# ⑪ 중앙 성장관리 0037 + 0038 묶음
CB=supabase/manual/apply_0037_0038_all.sql
CC=supabase/manual/check_applied_0037_0038.sql
# 이 묶음은 26만 자 — 셸 인자 한 개 한도(128KB)를 넘어 '-c 한 덩어리' 로는 못 보낸다. 표준 입력으로 한 번에(첫 오류에서 멈춤 · 한 거래 = 전부 또는 전무)
blkf() { su postgres -c "psql -q -At -F '|' -v ON_ERROR_STOP=1 -d $DB -f -" < "$1" 2>&1; }
blkfs() { su postgres -c "psql -q -At -F '|' -v ON_ERROR_STOP=1 -d $DB -f -" 2>&1; }
crow() { echo "$1" | grep -cE "^00(37|38)\|.*\|$2\$"; }
quiet() { one "select (select count(*) from public.growth_rule_status where status = 'ACTIVE') || ' ' || (select count(*) from public.growth_collect_config where enabled) || ' ' || (select count(*) from public.growth_installations) || ' ' || (select count(*) from public.growth_items);"; }
fresh
blk supabase/manual/apply_0033_0036_all.sql > /dev/null
out=$(blk $CC)
check "중앙 묶음 ⑪ 넣기 전 점검: 오류 0 · 두 줄 '없음' · 맨 위 set transaction read only · 만들기/고치기 문장 0 · 묶음에 표 · 열 지우기 0 · 자료 지우기는 서비스 숨김 되살리기 한 곳뿐(고객이 [되살리기] 를 누를 때 그 숨김 줄)" "$(echo "$out" | grep -c ERROR) $(crow "$out" 없음) $(grep -v '^--' $CC | grep -m1 -v '^\s*$') $(grep -v '^\s*--' $CC | grep -ciE '\b(create|alter|drop|insert|update|delete|grant|revoke|truncate)\b') $(grep -v '^\s*--' $CB | grep -ciE 'drop table|drop column|truncate') $(grep -v '^\s*--' $CB | grep -iE 'delete from' | grep -vc 'delete from public.growth_service_prefs where workspace_id = p_ws')" "0 2 set transaction read only; 0 0 0"
fresh
out=$(blkf $CB)
check "중앙 묶음 ⑪ 0033 ~ 0036 이 없는 DB — '0037 은 … 넣은 뒤에' 로 멈춤 · 두 줄 '없음' 그대로" "$(echo "$out" | grep -c '0037 은 0021 · 0023 · 0026 · 0033 · 0036 을 넣은 뒤에') $(crow "$(blk $CC)" 없음)" "1 2"
blk supabase/manual/apply_0033_0036_all.sql > /dev/null
sed 's/^commit;$/select 1\/0;\ncommit;/' $CB > /tmp/central-bundle-broken.sql
out=$(blkf /tmp/central-bundle-broken.sql)
check "중앙 묶음 ⑪ 중간에 멈추면(끝에 오류) — 오류 남 · 두 줄 모두 '없음'(전부 또는 전무)" "$(echo "$out" | grep -c 'division by zero') $(crow "$(blk $CC)" 없음)" "1 2"
out=$(blkf $CB)
check "중앙 묶음 ⑪ 한 번 붙여 넣기 — 오류 0 · 마지막 결과 두 줄 '들어감' · 0037 확인 1~5 · 0038 확인 1~6 '좋음' · 앞 네 줄 그대로" "$(echo "$out" | grep -c ERROR) $(crow "$out" 들어감) $(good supabase/manual/verify_after_0037.sql 5) $(good supabase/manual/verify_after_0038.sql 6) $(blk supabase/manual/check_applied_0033_0036.sql | grep -cE '^00(33|34|35|36)\|.*\|들어감$')" "0 2 5 6 4"
check "중앙 묶음 ⑪ 넣어도 켜진 것 0 — 규칙 켜짐 0 · 수집 켜짐 0 · 연결 0 · 항목 0" "$(quiet)" "0 0 0 0"
out=$(blkf $CB)
out2=$(sed 's/^/    /' $CB | blkfs)
check "중앙 묶음 ⑪ 다시 넣어도 · 계단 들여쓰기로 붙여도 — 오류 0 · 두 줄 '들어감' · 확인 '좋음' 그대로 · 켜진 것 0" "$(echo "$out" | grep -c ERROR) $(echo "$out2" | grep -c ERROR) $(crow "$out2" 들어감) $(good supabase/manual/verify_after_0037.sql 5) $(good supabase/manual/verify_after_0038.sql 6) $(quiet)" "0 0 2 5 6 0 0 0 0"
out=$(blk supabase/manual/rollback_0038.sql; blk supabase/manual/rollback_0037.sql)
check "중앙 묶음 ⑪ 되돌리기 0038 → 0037 — 오류 0 · 앱 길(연결 · 센터) 실행 권한 0 · 표는 남음(점검 '들어감')" "$(echo "$out" | grep -c ERROR) $(one "select has_function_privilege('anon', 'public.growth_connect_items_v2(text,text,boolean)', 'execute') or has_function_privilege('authenticated', 'public.growth_items_publish_batch(jsonb)', 'execute') or has_function_privilege('anon', 'public.growth_connect_items(text,boolean)', 'execute');") $(crow "$(blk $CC)" 들어감)" "0 f 2"
out=$(blkf $CB)
check "중앙 묶음 ⑪ 되돌린 뒤 묶음을 다시 — 오류 0 · 확인 '좋음'(5 · 6) · 권한 돌아옴" "$(echo "$out" | grep -c ERROR) $(good supabase/manual/verify_after_0037.sql 5) $(good supabase/manual/verify_after_0038.sql 6) $(one "select has_function_privilege('anon', 'public.growth_connect_items_v2(text,text,boolean)', 'execute');")" "0 5 6 t"
fresh
blk supabase/manual/apply_0033_0036_all.sql > /dev/null
q < supabase/migrations/20261130000037_growth_core.sql > /dev/null
before=$(blk $CC)
out=$(blkf $CB)
check "중앙 묶음 ⑪ 0037 만 먼저 넣어 둔 DB — 넣기 전 '들어감' 1 · '없음' 1 → 묶음 뒤 오류 0 · 두 줄 '들어감' · 0038 확인 '좋음' 6" "$(crow "$before" 들어감) $(crow "$before" 없음) $(echo "$out" | grep -c ERROR) $(crow "$out" 들어감) $(good supabase/manual/verify_after_0038.sql 6)" "1 1 0 2 6"

# ⑫ 중앙 성장관리 0037 + 0038 + 0039 묶음(3단계 · 운영 순서서의 한 장) — 같은 연습을 세 줄로
CB3=supabase/manual/apply_0037_0039_all.sql
CC3=supabase/manual/check_applied_0037_0039.sql
crow3() { echo "$1" | grep -cE "^00(37|38|39)\|.*\|$2\$"; }
quiet3() { one "select (select count(*) from public.growth_rule_status where status = 'ACTIVE') || ' ' || (select count(*) from public.growth_collect_config where enabled) || ' ' || (select count(*) from public.growth_installations) || ' ' || (select count(*) from public.growth_items) || ' ' || (select (auto_publish or cron_enabled)::text from public.growth_engine_config where id = 1) || ' ' || (select count(*) from public.growth_engine_runs);"; }
fresh
blk supabase/manual/apply_0033_0036_all.sql > /dev/null
pre=$(blk supabase/manual/precheck_growth_ops.sql)
check "중앙 묶음 ⑫ 사전 점검 SQL(읽기만) — 0033~0036 '들어감' 4 · 0037~0039 '없음' 3 · 수집 · 엔진 · 규칙 · 연결 '표 없음' 4 · 오류 0" "$(echo "$pre" | grep -cE '^[1-4]\|.*\|들어감\|') $(echo "$pre" | grep -cE '^[5-7]\|.*\|없음\|') $(echo "$pre" | grep -cE '^(8|9|10|11)\|.*\|표 없음\|') $(echo "$pre" | grep -c ERROR)" "4 3 4 0"
out=$(blk $CC3)
check "중앙 묶음 ⑫ 넣기 전 점검: 오류 0 · 세 줄 '없음' · 읽기 전용 · 만들기/고치기 문장 0 · 묶음에 표 · 열 지우기 0" "$(echo "$out" | grep -c ERROR) $(crow3 "$out" 없음) $(grep -v '^--' $CC3 | grep -m1 -v '^\s*$') $(grep -v '^\s*--' $CC3 | grep -ciE '\b(create|alter|drop|insert|update|delete|grant|revoke|truncate)\b') $(grep -v '^\s*--' $CB3 | grep -ciE 'drop table|drop column|truncate')" "0 3 set transaction read only; 0 0"
sed 's/^commit;$/select 1\/0;\ncommit;/' $CB3 > /tmp/central3-bundle-broken.sql
out=$(blkf /tmp/central3-bundle-broken.sql)
check "중앙 묶음 ⑫ 중간에 멈추면 — 오류 남 · 세 줄 모두 '없음'(전부 또는 전무)" "$(echo "$out" | grep -c 'division by zero') $(crow3 "$(blk $CC3)" 없음)" "1 3"
out=$(blkf $CB3)
check "중앙 묶음 ⑫ 한 번 붙여 넣기 — 오류 0 · 세 줄 '들어감' · 확인 0037 1~5 · 0038 1~6 · 0039 1~6 '좋음' · 앞 네 줄 그대로" "$(echo "$out" | grep -c ERROR) $(crow3 "$out" 들어감) $(good supabase/manual/verify_after_0037.sql 5) $(good supabase/manual/verify_after_0038.sql 6) $(good supabase/manual/verify_after_0039.sql 6) $(blk supabase/manual/check_applied_0033_0036.sql | grep -cE '^00(33|34|35|36)\|.*\|들어감$')" "0 3 5 6 6 4"
check "중앙 묶음 ⑫ 넣어도 켜진 것 0 — 규칙 0 · 수집 0 · 연결 0 · 항목 0 · 자동 공개/예약 꺼짐 · 엔진 실행 0" "$(quiet3)" "0 0 0 0 false 0"
pre=$(blk supabase/manual/precheck_growth_ops.sql)
check "중앙 묶음 ⑫ 넣은 뒤 사전 점검 SQL — 일곱 줄 '들어감' · 수집 false · 자동 공개 false · 예약 false · ACTIVE 0 · 연결 0" "$(echo "$pre" | grep -cE '^[1-7]\|.*\|들어감\|') $(echo "$pre" | grep -E '^8\|' | cut -d'|' -f3) $(echo "$pre" | grep -E '^9\|' | cut -d'|' -f3) $(echo "$pre" | grep -E '^10\|' | cut -d'|' -f3) $(echo "$pre" | grep -E '^11\|' | cut -d'|' -f3)" "7 false 자동 공개 false · 예약 false 0 0"
out=$(blkf $CB3)
out2=$(sed 's/^/    /' $CB3 | blkfs)
check "중앙 묶음 ⑫ 다시 넣어도 · 들여쓰기로 붙여도 — 오류 0 · 세 줄 '들어감' · 확인 '좋음' 그대로 · 켜진 것 0" "$(echo "$out" | grep -c ERROR) $(echo "$out2" | grep -c ERROR) $(crow3 "$out2" 들어감) $(good supabase/manual/verify_after_0039.sql 6) $(quiet3)" "0 0 3 6 0 0 0 0 false 0"
out=$(blk supabase/manual/rollback_0039.sql; blk supabase/manual/rollback_0038.sql; blk supabase/manual/rollback_0037.sql)
check "중앙 묶음 ⑫ 되돌리기 0039 → 0038 → 0037 — 오류 0 · 엔진 · 연결 · 센터 실행 권한 0 · 표는 남음" "$(echo "$out" | grep -c ERROR) $(one "select has_function_privilege('anon', 'public.growth_engine_begin(uuid,text,text,text,text)', 'execute') or has_function_privilege('anon', 'public.growth_connect_items_v2(text,text,boolean)', 'execute') or has_function_privilege('authenticated', 'public.growth_engine_status(uuid)', 'execute');") $(crow3 "$(blk $CC3)" 들어감)" "0 f 3"
out=$(blkf $CB3)
check "중앙 묶음 ⑫ 되돌린 뒤 묶음을 다시 — 오류 0 · 확인 '좋음'(5 · 6 · 6) · 권한 돌아옴 · 엔진은 멈춤 그대로(되돌릴 때 멈춤 — 다시 켜는 것은 센터)" "$(echo "$out" | grep -c ERROR) $(good supabase/manual/verify_after_0037.sql 5) $(good supabase/manual/verify_after_0038.sql 6) $(good supabase/manual/verify_after_0039.sql 6) $(one "select has_function_privilege('anon', 'public.growth_engine_begin(uuid,text,text,text,text)', 'execute')::text || ' ' || (select paused::text from public.growth_engine_config where id = 1);")" "0 5 6 6 true true"
fresh
blk supabase/manual/apply_0033_0036_all.sql > /dev/null
blkf supabase/manual/apply_0037_0038_all.sql > /dev/null
before=$(blk $CC3)
out=$(blkf $CB3)
check "중앙 묶음 ⑫ 0037 · 0038 을 먼저 넣어 둔 DB — 넣기 전 '들어감' 2 · '없음' 1 → 묶음 뒤 오류 0 · 세 줄 '들어감' · 0039 확인 '좋음' 6" "$(crow3 "$before" 들어감) $(crow3 "$before" 없음) $(echo "$out" | grep -c ERROR) $(crow3 "$out" 들어감) $(good supabase/manual/verify_after_0039.sql 6)" "2 1 0 3 6"

su postgres -c "dropdb --if-exists $DB" > /dev/null 2>&1
exit $BAD
