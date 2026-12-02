# 중앙 성장관리 — 운영 적용 순서서(한 장 · 3단계 · 2026-12-01)

> 🚨 이 문서의 어떤 단계도 **대표 승인 전에는 실행하지 않는다.** 운영 DB 변경 · main 병합 · Production 배포 · 수집 켜기 · 예약 · 자동 공개 · 실제 고객사 연결 · 외부 발송 · 과금은 모두 승인 뒤.
> 이 저장소의 작업 환경에서는 운영 DB 를 읽을 수 없다 — '운영에 0037 · 0038 이 아직 없다' 는 기록(GROWTH_MASTER_PLAN §0 · 2026-11-30)과 아래 §2 사전 점검 SQL 결과로 대표가 확인한다.

## 0. 한눈에

| 차례 | 하는 일 | 파일 | 바뀌는 것 |
|---|---|---|---|
| 1 | 백업 | (Supabase 대시보드) | 0 |
| 2 | 사전 점검(읽기만) | `supabase/manual/precheck_growth_ops.sql` | 0 |
| 3 | 넣기(한 장 · 한 거래) | `supabase/manual/apply_0037_0039_all.sql` | 표 · 함수 더하기만 |
| 4 | 넣은 뒤 확인(읽기만) | `check_applied_0037_0039.sql` · `verify_after_0037/0038/0039.sql` · 사전 점검 다시 | 0 |
| 5 | main 병합 · 배포 | (git · Vercel) | 화면 · 서버 함수 |
| 6 | 배포 뒤 확인 | 아래 §6 | 0 |
| 7 | (따로 승인) 첫 공고 수집 | `growth_collect_enable.sql` + 센터 [지금 받기] | 공고 저장 |
| 8 | (따로 승인) 엔진 첫 계산 | 센터 › 후보 계산 [전체 다시 계산] | 승인 대기열 |
| 9 | (따로 승인) 규칙 하나씩 · 자동 공개 · 예약 | `docs/GROWTH_FIRST_RULES.md` · `growth_auto_publish_enable.sql` · `growth_engine_enable.sql` | 고객 화면 |

## 1. 백업

- Supabase 대시보드 › Database › Backups 에서 **가장 최근 일일 백업이 있는지** 확인한다(시각을 적어 둔다).
- 넣기 전에 스키마를 따로 받아 두고 싶으면(선택): 대시보드 › Database › Backups › 내려받기, 또는 운영 연결 문자열로 `pg_dump --schema-only`.
- 이 묶음은 **더하기만** 한다(표 · 열 · 자료 지우기 0). 되돌리기는 §7(권한만 거둔다 · 자료는 남는다).

## 2. 사전 점검(읽기만)

`supabase/manual/precheck_growth_ops.sql` 을 SQL Editor 에 통째로 붙여 실행. 넣기 전 기대값:

| 번호 | 무엇 | 넣기 전 기대 |
|---|---|---|
| 1~4 | 0033 ~ 0036(고객 성장 화면) | `들어감`(2026-11-30 운영 적용 기록) — **하나라도 '없음' 이면 멈추고** `apply_0033_0036_all.sql` 부터 |
| 5~7 | 0037 · 0038 · 0039 | `없음` |
| 8~11 | 수집 · 엔진 · 규칙 · 연결 | `표 없음` |
| 12 | 성장관리 권한 | 0 |

0033 ~ 0036 만 따로 보려면 `check_applied_0033_0036.sql`(읽기만 · 네 줄).

## 3. 넣기(대표 승인 뒤)

- `supabase/manual/apply_0037_0039_all.sql` 을 SQL Editor 에 **통째로** 붙여 실행 → 맨 아래 결과 표 세 줄이 모두 `들어감`.
- 한 거래다(전부 또는 전무 · 잠금 5초 넘으면 멈춤 — 조금 뒤 다시). 여러 번 실행해도 같다. 0037 · 0038 만 먼저 넣어 둔 DB 에도 된다.
- 파일이 크다(약 36만 자). SQL Editor 가 붙여 넣기를 받지 않으면 **같은 차례로 세 파일을 따로**: `supabase/migrations/20261130000037_growth_core.sql` → `…0038_growth_phase2.sql` → `…0039_growth_phase3.sql`(각각 한 거래).
- 로컬 연습: `npm run qa:db` 의 '중앙 묶음 ⑫'(운영 모양 DB · 중간 멈춤 · 다시 넣기 · 들여쓰기 · 되돌린 뒤 다시 · 일부만 넣은 DB). **실제 SQL Editor 붙여 넣기는 확인하지 못했다.**

## 4. 넣은 뒤 확인(읽기만)

1. `check_applied_0037_0039.sql` — 세 줄 `들어감`.
2. `verify_after_0037.sql`(1~5) · `verify_after_0038.sql`(1~6) · `verify_after_0039.sql`(1~6 · **10**) — 모두 `좋음`.
   0039 의 10번 = 출처 종류(공식 20 · 내부 기준 1 · 벤처 두 판 · M01 내부) · 내부 기준 막기 트리거 켜짐. 7~9번은 '안내'(처음 숫자 0).
3. 사전 점검 다시 — 1~7 `들어감` · 8 `false` · 9 `자동 공개 false · 예약 false` · 10 `0` · 11 `0` · 12 `1`.

**넣어도 꺼져 있는 것(기본):** 공고 수집(설정 줄 없음) · 엔진 예약 실행 · 자동 공개(안전 모드) · 켜진 규칙 0 · 연결된 AX 0 · 외부 문자 · 이메일 · 알림톡 발송(코드에 없음) · 과금(없음).
고객 화면(홈페이지 · 고객사 AX)은 넣기 전과 같다.

## 5. main 병합 · 배포(대표 승인 뒤)

배포 전 점검(작업 브랜치에서 모두 녹색):

```bash
npx tsc --noEmit -p tsconfig.app.json && npx oxlint src && npm run build
npm run test:all                     # test:growthnet · test:growthengine · test:growthserver(엔진 묶음 --check 포함)
npm run qa:db                        # test-0037 · 0038 · 0039 · 확인/되돌리기 · 중앙 묶음 ⑪ ⑫
npm run qa:growthconnect             # 연결 · 관문 일치 · 사용자 인증 · 센터 2단계
npm run qa:growthflow                # 3단계 전체 흐름(엔진 · 안전 모드 · 정정 · 규칙 판 · 예전 키 · 화면)
npm run qa:growthportal              # 홈페이지 고객 화면(0033 ~ 0036 · 성장관리 계정 길)
npm run qa:pilot && npm run qa:isolation
```

그다음 main 으로 fast-forward → push(Vercel 자동 배포). **DB 를 먼저 넣고(§3) 배포한다** — 반대 차례여도 화면은 '아직 없음' 으로 줄만 숨기지만, 센터 새 줄은 DB 뒤에 보인다.

> **2026-12-02 기록** — 대표 지시("메인에 병합 배포 진행해줘")로 **배포를 DB 보다 먼저** 했다(운영 DB 에는 0037~0039 없음 — 공개 키로 물으니 '없는 함수'). 배포 전 점검은 위 목록 전부 녹색.
> 이제 §1 ~ §4(백업 → 사전 점검 → 넣기 → 확인)만 하면 센터가 켜진다 — 다시 배포할 것 없음. 그 전에는 센터가 '아직 꺼져 있어요 — 운영 DB 에 성장관리(0037)를 넣은 뒤 켜져요.'

## 6. 배포 뒤 확인

- 대표 계정: 설정 › 시스템 › 기업성장관리 — 첫 화면 줄(공고 수집 '꺼짐' · 후보 계산 '아직 없음' · 승인 대기 0 · 연결된 AX 0곳).
- 후보 계산 화면 — '자동 공개 꺼짐 — 승인 대기열에만' · '예약 실행 꺼짐'.
- 팀장 · 구독 고객 계정 — 기업성장관리 화면 0(권한 없음).
- 홈페이지 My MIRAE — 예전과 같음(성장관리 계정 길은 담당자가 열어 준 계정만).
- 서버 함수: `/api/growth-engine?status=1`(대표 로그인) → `{ secret: false, cron: …, supabase: true }` · 예약 호출(CRON_SECRET)은 503 '꺼짐'.

## 7. 되돌리기(대표가 '되돌려' 라고 할 때만)

`rollback_0039.sql` → `rollback_0038.sql` → `rollback_0037.sql` 차례로 — 실행 권한 · 읽기 권한만 거둔다(표 · 열 · 기록 그대로). 0039 되돌리기는 엔진 설정을 멈춤 · 자동 공개 끔 · 예약 끔으로 바꾼다.
다시 켜기: 묶음(`apply_0037_0039_all.sql`)을 통째로 다시 → 확인 SQL 다시. 엔진은 멈춤 그대로이므로 센터 › 후보 계산 [다시 켜기].

## 8. 첫 기업마당 수집(따로 승인)

1. **기업마당 키는 새로 받지 않는다** — 운영에 이미 `BIZINFO_API_KEY` 가 있다(2026-12-01 공개 상태 주소 `/api/grants-feed?status=1` → `configured: true · keyName: BIZINFO_API_KEY`). 중앙 수집기는 같은 이름을 읽는다. 배포 뒤 센터 › 공고 수집 '서버 준비' 에서 `기업마당 키 있음` 으로 다시 본다.
2. Vercel 환경변수(새로 넣는 것): `GROWTH_COLLECT_SECRET`(`openssl rand -hex 32`) · `CRON_SECRET`(예약을 켤 때만 — 지금 아님). 브라우저 · 저장소에 넣지 않는다(VITE_ 금지).
3. 내 컴퓨터 터미널에서 그 비밀값의 해시를 만든다 — `printf '%s' '그 값' | sha256sum`(맥: `shasum -a 256`) → 앞의 64자리.
   `supabase/manual/growth_collect_enable.sql` 의 '여기에_64자리_해시' 자리에 그 64자리를 넣어 실행 — 해시만 들어가고 **꺼진 채**(평문은 SQL Editor 에도 넣지 않는다 · 값 자리를 그대로 두면 아무것도 안 바뀜).
4. 정말 받을 때만 `update public.growth_collect_config set enabled = true where id = 1;`
5. 센터 › 공고 수집 [지금 새로 받기](3분에 한 번) → '다 받음 · 받은 n · 새 n'. 비어 있으면(0건) 성공으로 치지 않는다(기업마당 점검 · 한도 가능).
   - **첫 번째는 쪽 나눔 없이**(기본 1,000건 한 번) → 결과의 `reported_total`(기업마당이 말한 전체)과 `distinct_ids`(받은 공고 수)를 적어 둔다.
   - **두 번째(쪽 나눔 확인)**: Vercel 에 `GROWTH_COLLECT_PAGED=1` · `GROWTH_COLLECT_PAGE_SIZE=100` · `GROWTH_COLLECT_MAX_PAGES=20` → 다시 배포 → [지금 새로 받기].
     `다 받음` 이고 `reported_total = distinct_ids` 이면 쪽 나눔이 된다. `일부 · page_repeat` 면 기업마당이 쪽 번호를 무시하는 것 → 세 값을 지우고 1,000건 한 번으로. `일부 · total_short` · `more_pages` 는 `docs/GROWTH_DATA_PIPELINE.md` §2 표대로.
   - 센터 알림에 '전체 n건 중 m건' 이 같이 나온다(기업마당이 전체 건수를 줄 때). 같은 한 줄이 수집 기록에도 남는다 — 읽기만:
     `select started_at, status, complete, pages, fetched, inserted, changed, error_code, error_detail from public.grant_collect_runs order by started_at desc limit 5;`
6. 표본 20건을 원문과 대조(지역 · 업종 · 업력 · 규모 조건 읽기) → `docs/GROWTH_FIRST_RULES.md` §2-4 체크.
7. 예약(하루 한 번)은 `vercel.json` 에 cron 을 더하는 것 — **대표 승인 뒤 · 지금은 없음**.

## 9. 엔진 첫 계산 · 자동 공개(따로 승인)

- 센터 › 후보 계산 › [전체 다시 계산] — 안전 모드라 승인 대기열에만 들어간다. 업체마다 '승인 필요 · 자료 부족 · 검토 중' 을 보고 승인한다.
- 예약 계산: Vercel `GROWTH_ENGINE_SECRET`(무작위) → 그 값의 sha256 64자리를 `growth_engine_enable.sql` 에(해시만 · 꺼진 채 · 평문 0) → 센터 [예약 대상에 넣기] → 정말 켤 때 맨 아래 한 줄 → `vercel.json` cron(승인 뒤).
  - 예약 열쇠는 하루에 하나(`cron:<KST 날짜>`) — 같은 날 다시 부르면 멈춘 자리부터 이어 간다(실패한 업체 먼저 · 다섯 번까지). 업체가 많아 한 번(55초)에 다 못 하면 cron 을 하루 여러 번(예: 4시간마다)으로 두면 그날 안에 끝까지 간다. 대상 작업공간이 여럿이면 앞 작업공간이 끝난 뒤에 다음으로 넘어간다.
  - 멈춤 · 다시 켜기는 엔진 전체 한 스위치다(작업공간마다가 아님) — 지금은 성장관리 권한이 대표 한 명뿐이라 그대로 둔다.
- 자동 공개: 규칙을 하나씩 검증해 켠 뒤(`GROWTH_FIRST_RULES.md`) `growth_auto_publish_enable.sql`(확인 문구 '자동 공개를 켭니다' 로 바꿔야만 켜짐 — 그대로 실행하면 바뀜 0). 끄면 그 순간 자동 항목은 고객 화면에서 빠진다(승인 항목은 그대로).
