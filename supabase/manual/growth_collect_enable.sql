-- 중앙 공고 수집 켜기 준비 — 대표가 SQL Editor 에서(0037 을 넣은 뒤 · 대표 승인 뒤에만).
-- 하는 일: 서버 비밀값의 sha256 해시만 DB 에 넣는다(평문은 Vercel 환경변수 GROWTH_COLLECT_SECRET 에만). 처음엔 꺼진 채.
-- 비밀값 만들기: 사람이 짓지 말고 무작위로(예: 터미널에서 `openssl rand -hex 32` → 64자) — 수집 함수는 누구나 부를 수 있어 비밀값이 짧거나 짐작되면 안 된다.
-- 쓰는 법: 아래 '여기에_서버_비밀값' 을 Vercel 에 넣은 값과 똑같이 바꾼 뒤 실행 → 센터 › 공고 수집 '서버 준비' 확인 →
--          맨 아래 켜기 줄의 주석을 풀어 따로 실행. 끄기: enabled = false.
-- 이 파일을 비밀값을 넣은 채로 저장 · 공유하지 않는다(실행 뒤 Editor 에서 지운다).

insert into public.growth_collect_config (id, secret_hash, enabled)
values (1, sha256(convert_to('여기에_서버_비밀값', 'UTF8')), false)
on conflict (id) do update set secret_hash = excluded.secret_hash, enabled = false, updated_at = now();

select '비밀값 해시 넣음 · 꺼진 채' as 결과, enabled as 켜짐 from public.growth_collect_config where id = 1;

-- 켜기(서버 준비가 '있음 · 있음' 인 것을 본 뒤에만):
-- update public.growth_collect_config set enabled = true, updated_at = now() where id = 1;
