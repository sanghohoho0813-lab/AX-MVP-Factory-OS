-- 구독 결제 서버 비밀값 넣기 — 대표가 SQL Editor 에서(0040 을 넣은 뒤 · 한 번).
-- 하는 일: 서버 비밀값의 sha256 해시(64자리)만 DB 에 넣는다(평문은 Vercel 환경변수 BILLING_SERVER_SECRET 에만). 결제 스위치는 건드리지 않는다.
-- 비밀값 만들기: 사람이 짓지 말고 무작위로(예: 터미널에서 `openssl rand -hex 32` → 64자) — 결제 서버 함수는 누구나 부를 수 있어 비밀값이 짧거나 짐작되면 안 된다.
-- 해시 만들기(내 컴퓨터 터미널 · 평문을 SQL Editor 에 넣지 않게): `printf '%s' '그 값' | sha256sum`(맥: `shasum -a 256`) → 앞의 64자리.
-- 쓰는 법: 아래 '여기에_64자리_해시' 를 그 64자리로 바꾼 뒤 실행(값 자리 그대로면 아무것도 안 바뀜) →
--          설정 › 작업공간 › 요금제 · 결제 에서 '서버 준비' 가 모두 '있음' 인지 본다 → 그 칸에서 [결제 받기] 를 켠다.
-- 비밀값을 바꾸고 싶으면: Vercel 환경변수를 먼저 바꾸고 → 새 해시로 이 파일을 다시 실행(그 사이 몇 분은 결제가 '준비 중' 으로 보인다).

update public.billing_config
   set secret_hash = case when lower(x.h) ~ '^[0-9a-f]{64}$' then decode(lower(x.h), 'hex') end, updated_at = now()
  from (select '여기에_64자리_해시'::text as h) x
 where public.billing_config.id = 1 and lower(x.h) ~ '^[0-9a-f]{64}$';

select case when secret_hash is null then '해시 없음(값 자리를 바꾸지 않았어요)' else '비밀값 해시 있음' end as 결과,
       enabled as 결제_받기, enforce as 읽기만
  from public.billing_config where id = 1;
