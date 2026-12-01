-- 🚨 중앙 엔진 예약 실행 켜기 준비(0039 뒤 · 대표 승인 뒤에만 · 운영 DB)
--
-- 이 파일이 하는 일: 서버 비밀값의 해시(sha256)만 저장한다. 예약 실행(cron_enabled)은 **켜지 않는다**(꺼진 채).
--   평문 비밀값은 DB 에 남지 않는다. 같은 값으로 두 번 실행해도 결과는 같다.
-- 켜는 차례(docs/GROWTH_OPS_RUNBOOK.md §6):
--   1) Vercel 환경변수 GROWTH_ENGINE_SECRET 에 24자 이상 임의 값을 넣는다(브라우저 · 저장소에 넣지 않는다).
--   2) 아래 '여기에_서버_비밀값' 자리에 같은 값을 넣고 SQL Editor 에서 실행한다(해시만 들어간다).
--   3) 센터 › 엔진 › [예약 대상에 넣기] 로 작업공간을 고른다.
--   4) 정말 켤 때만 맨 아래 주석 한 줄(cron_enabled = true)을 따로 실행한다 — vercel.json 예약(cron) 등록도 대표 승인 뒤.
-- 자동 공개(auto_publish)는 이 파일과 상관없다(growth_auto_publish_enable.sql — 따로 · 대표 승인 뒤).
begin;
update public.growth_engine_config
   set secret_hash = sha256(convert_to('여기에_서버_비밀값', 'UTF8')), cron_enabled = false, updated_at = now()
 where id = 1 and char_length('여기에_서버_비밀값') >= 24;
commit;
-- 확인(읽기만): 비밀값 해시 있음 · 예약 꺼짐
select (secret_hash is not null) as secret_set, cron_enabled, auto_publish, paused, cardinality(target_workspaces) as targets from public.growth_engine_config where id = 1;
-- 정말 켤 때(대표 승인 뒤 · 따로 실행):
-- update public.growth_engine_config set cron_enabled = true, updated_at = now() where id = 1 and secret_hash is not null;
