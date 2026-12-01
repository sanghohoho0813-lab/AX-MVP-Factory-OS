-- 🚨 중앙 엔진 예약 실행 켜기 준비(0039 뒤 · 대표 승인 뒤에만 · 운영 DB)
--
-- 이 파일이 하는 일: 서버 비밀값의 해시(sha256 · 64자리)만 저장한다. 예약 실행(cron_enabled)은 **켜지 않는다**(꺼진 채).
--   비밀값 평문은 SQL Editor 에도 넣지 않는다 — 내 컴퓨터에서 해시를 만들어 그 64자리만 붙인다(Editor 기록 · 저장한 글에 평문이 남지 않게).
--   값 자리를 그대로 두고 실행하면 아무것도 바뀌지 않는다. 같은 값으로 두 번 실행해도 결과는 같다.
-- 켜는 차례(docs/GROWTH_OPS_RUNBOOK.md §9):
--   1) Vercel 환경변수 GROWTH_ENGINE_SECRET 에 무작위 값을 넣는다(예: 터미널 `openssl rand -hex 32` · 브라우저 · 저장소에 넣지 않는다).
--   2) 내 컴퓨터 터미널에서 해시 만들기: `printf '%s' '그 값' | sha256sum`(맥: `shasum -a 256`) → 앞의 64자리.
--   3) 아래 '여기에_64자리_해시' 자리에 그 64자리를 넣고 SQL Editor 에서 실행한다.
--   4) 센터 › 후보 계산 › [예약 대상에 넣기] 로 작업공간을 고른다.
--   5) 정말 켤 때만 맨 아래 주석 한 줄(cron_enabled = true)을 따로 실행한다 — vercel.json 예약(cron) 등록도 대표 승인 뒤.
-- 자동 공개(auto_publish)는 이 파일과 상관없다(growth_auto_publish_enable.sql — 따로 · 대표 승인 뒤).
begin;
update public.growth_engine_config
   set secret_hash = case when lower('여기에_64자리_해시') ~ '^[0-9a-f]{64}$' then decode(lower('여기에_64자리_해시'), 'hex') end, cron_enabled = false, updated_at = now()
 where id = 1 and lower('여기에_64자리_해시') ~ '^[0-9a-f]{64}$';
commit;
-- 확인(읽기만): 비밀값 해시 있음 · 예약 꺼짐
select (secret_hash is not null) as secret_set, cron_enabled, auto_publish, paused, cardinality(target_workspaces) as targets from public.growth_engine_config where id = 1;
-- 정말 켤 때(대표 승인 뒤 · 따로 실행):
-- update public.growth_engine_config set cron_enabled = true, updated_at = now() where id = 1 and secret_hash is not null;
