# 중앙 공고 수집 — 기업마당 → 중앙 저장(D-704 · 2026-11-30)

> 업체마다 따로 받지 않고 **서버가 한 번 받아 한곳에 모은다**(`grant_notices`). 지금은 **꺼진 채**다 — 켜는 것은 대표 승인 뒤(§3).
> 화면용 받아오기(`api/grants-feed.js` · 지원사업 화면)는 그대로 둔다(하위 호환). 두 길은 같은 주소 · 같은 칸 · 같은 다듬기를 쓴다.

## 1. 흐름

```
예약(CRON_SECRET) 또는 대표 [지금 새로 받기](로그인 + 성장관리 권한 + 3분)
  → api/growth-collect.js
     → growth_collect_begin(비밀값 · 종류 · 열쇠)   — 같은 열쇠면 그대로(already) · 10분 안에 도는 수집이 있으면 locked · 10분 넘은 'running' 은 오류로 닫음
     → 기업마당 한 쪽씩(다시 시도 1초 · 3초 · 4xx 는 다시 안 함 · 429/5xx/시간 초과/JSON 아님은 다시)
     → growth_collect_ingest(500건씩)               — 새 공고 · 바뀐 공고(판 +1 · 판 기록) · 그대로(본 때만) · 번호 · 제목 없는 줄은 건너뜀
     → growth_collect_finish(끝 상태 · 다 받았나)    — 다 받은 수집(ok)일 때만 이번에 안 보인 공고에 missing_since 표시
```

- **예약 열쇠** = `cron:<KST 날짜>:<시>` — 같은 시각에 두 번 와도 한 번. **수동 열쇠** = `manual:<요청 번호>`(누를 때마다 새로).
- **끝 상태**: `ok`(마지막 쪽이 한 쪽 크기보다 짧음 = 다 받음) · `partial`(쪽 한도 · 같은 쪽 되풀이 · 중간 실패 · 시간 한도 45초) · `empty`(0건 — 점검 · 요청 한도일 수 있어 성공으로 치지 않음) · `error`(한 건도 못 넣음).
- **지우지 않는다**: 한 번 수집에 안 보였다고 공고를 지우거나 닫지 않는다. 닫힘은 접수 끝날 · 철회(`withdrawn`)로만. 일부 · 비어 있음 · 오류 수집은 `missing_since` 도 찍지 않는다.
- **신청 기간**: 해 · 달 · 날이 다 적힌 날짜 둘일 때만 시작 · 끝으로 읽는다(`20261201 ~ 20261231` · `2026.12.01 ~ 2026-12-31`). '예산 소진시까지' · '상시' · 날짜 하나는 원문 글(`period_text`)로만 — 짐작하지 않는다.
- **주소**: http(s) 만 저장(`javascript:` 등은 빈칸).

## 2. 확인하지 못한 것(사실대로)

- 기업마당 API 가 쪽 번호(`pageUnit` · `pageIndex`)를 받는지 **운영 키로 확인하지 못했다**(이 환경에 키 없음). 그래서 기본은 예전 화면 받아오기와 같은 '한 번에 1,000건' 이다.
  - 1,000건이 꽉 차면 다 받았는지 모르므로 `partial` — 안 보임 표시를 하지 않는다(안전 쪽).
  - 쪽 나눠 받기는 `GROWTH_COLLECT_PAGED=1` 을 넣은 때만. 같은 쪽을 되풀이하면 멈추고 `partial`(끝없이 돌지 않음 · COL28 · GC5).
- 실제 기업마당 응답으로 돌린 적 없음 — 가짜 응답(시험)과 예전 화면 받아오기의 칸 모양으로만 맞췄다.

## 3. 켜는 법(대표 승인 뒤 · 순서대로)

1. 운영 DB 에 0037(`GROWTH_MASTER_PLAN.md` §0).
2. 비밀값 하나 만들기(24자 이상 · 아무 데도 적지 않음) → Vercel 환경변수 `GROWTH_COLLECT_SECRET` 에 넣기(VITE_ 금지).
3. 같은 비밀값의 해시만 DB 에 — `supabase/manual/growth_collect_enable.sql`(값 자리만 바꿔 SQL Editor 에서 · 처음엔 `enabled = false`).
4. 기업마당 키는 이미 있는 `BIZINFO_API_KEY` 를 같이 쓴다.
5. 센터 › 공고 수집 '서버 준비' 가 `있음 · 있음 · …` 인지 보고 → SQL 로 `enabled = true` → [지금 새로 받기] 한 번 → 마지막 실행 '다 받음/일부만 받음'.
6. 예약(매일 아침)은 **그다음 따로 승인** — Vercel 환경변수 `CRON_SECRET`(16자 이상) + `vercel.json` 에 아래 한 덩어리. **지금 저장소에는 넣지 않았다.**

```json
"crons": [{ "path": "/api/growth-collect", "schedule": "0 0 * * *" }]
```
(UTC 0시 = KST 9시 · 예약 길은 `Authorization: Bearer <CRON_SECRET>` 로만 열린다.)

끄기: SQL `update public.growth_collect_config set enabled = false where id = 1;`(바로 꺼짐) 또는 환경변수 `GROWTH_COLLECT_SECRET` 지우기. 완전히 멈추기: `rollback_0037.sql`.

## 4. 기록 · 감사

- `grant_collect_runs` — 실행마다 한 줄(종류 · 열쇠 · 상태 · 받은 · 새 · 바뀐 · 그대로 · 건너뜀 · 쪽 · 다 받음 · 오류 코드). 센터에는 열쇠를 빼고 보인다.
- `grant_notice_versions` — 내용이 바뀔 때마다 판 한 줄(그때 모양 그대로).
- `growth_audit` — 시작 · 끝(숫자만 · 비밀값 0).
