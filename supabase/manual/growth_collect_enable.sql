-- 중앙 공고 수집 켜기 준비 — 대표가 SQL Editor 에서(0037 을 넣은 뒤 · 대표 승인 뒤에만).
-- 하는 일: 서버 비밀값의 sha256 해시(64자리)만 DB 에 넣는다(평문은 Vercel 환경변수 GROWTH_COLLECT_SECRET 에만). 처음엔 꺼진 채.
-- 비밀값 만들기: 사람이 짓지 말고 무작위로(예: 터미널에서 `openssl rand -hex 32` → 64자) — 수집 함수는 누구나 부를 수 있어 비밀값이 짧거나 짐작되면 안 된다.
-- 해시 만들기(내 컴퓨터 터미널 · 평문을 SQL Editor 에 넣지 않게): `printf '%s' '그 값' | sha256sum`(맥: `shasum -a 256`) → 앞의 64자리.
-- 쓰는 법: 아래 '여기에_64자리_해시' 를 그 64자리로 바꾼 뒤 실행(값 자리 그대로면 아무것도 안 바뀜) → 센터 › 공고 수집 '서버 준비' 확인 →
--          맨 아래 켜기 줄의 주석을 풀어 따로 실행. 끄기: enabled = false.

insert into public.growth_collect_config (id, secret_hash, enabled)
select 1, case when lower(x.h) ~ '^[0-9a-f]{64}$' then decode(lower(x.h), 'hex') end, false
  from (select '여기에_64자리_해시'::text as h) x where lower(x.h) ~ '^[0-9a-f]{64}$'
on conflict (id) do update set secret_hash = excluded.secret_hash, enabled = false, updated_at = now();

select case when secret_hash is null then '해시 없음(값 자리를 바꾸지 않았어요)' else '비밀값 해시 있음 · 꺼진 채' end as 결과, enabled as 켜짐
  from (select 1) one left join public.growth_collect_config c on c.id = 1;

-- 켜기(서버 준비가 '있음 · 있음' 인 것을 본 뒤에만):
-- update public.growth_collect_config set enabled = true, updated_at = now() where id = 1;
