# 중앙 기업성장관리 — 전체 계획 · 지금 상태 · 켜는 법 (D-704 · 2026-11-30)

> 대표 지시(2026-11-30): "미래AI랩 중앙 기업성장관리 시스템 — 이미 있는 것을 넓혀서(다시 만들지 않고) · 일반 OS 구독과 고객사 AX 성장 네트워크를 나눠서 · 보안 먼저."
> 이 문서는 **새로 만든 네 부품의 지도**다. 고객 화면(My MIRAE) 쪽은 `CUSTOMER_GROWTH_*` 문서가 그대로 기준이고, 여기서는 겹쳐 쓰지 않는다.
> 함께 보는 문서: [`GROWTH_DATA_PIPELINE.md`](GROWTH_DATA_PIPELINE.md)(중앙 공고 수집) · [`GROWTH_CONNECT_API.md`](GROWTH_CONNECT_API.md)(고객사 AX 연결 API) · [`CUSTOMER_GROWTH_QA.md`](CUSTOMER_GROWTH_QA.md) §16(시험 결과).

## 0. 🚨 지금 켜져 있지 않은 것 — 대표 승인 전에는 그대로

| 무엇 | 지금 | 켜려면(대표만) |
|---|---|---|
| 운영 DB 0037 | **안 넣음**(로컬 DB 시험만) | SQL Editor 에 `supabase/migrations/20261130000037_growth_core.sql` 한 번 → `supabase/manual/verify_after_0037.sql` 1~5 '좋음' |
| main 병합 · Production 배포 | **안 함**(작업 브랜치 `claude/growth-network-v6` 만) | "병합해" 한마디 |
| 중앙 공고 예약 수집 | **꺼짐**(서버 비밀값 · DB 켜짐 · 예약 셋 다 없음) | [`GROWTH_DATA_PIPELINE.md`](GROWTH_DATA_PIPELINE.md) §3 |
| 실제 고객사 AX 연결(LIVE) | **0곳** | 센터 › 연결된 AX › [새 연결] 실제 → 연결 토큰을 고객사 AX 서버에 |
| 외부 문자 · 이메일 · 알림톡 발송 · 과금 | **0**(만들지 않았다) | 따로 지시 |
| 새 가격(무료 · 유료) | **정하지 않음** | 대표 결정 |
| 홈페이지 · 고객사 저장소 · 운영 버전 | **안 건드림** | 따로 지시 |

## 1. 네 부품 — 무엇을 넓혔나(재사용 지도)

| 부품 | 하는 일 | 이미 있던 것(그대로 씀) | 새로 더한 것 |
|---|---|---|---|
| **Growth Core** | 업체 하나 = 기록 하나 · 권한 · 감사 | `operations_clients`(업체 기록 — 두 벌 만들지 않음) · 작업공간 · `user_capabilities` · 0023 작업공간 고정 · 0026 허락 문 | 기능 권한 `can_manage_growth_network`(처음엔 대표만) · `growth_audit`(덧붙이기만) |
| **Growth Engine** | 서비스 120 · 우선 규칙 40 · 규모 판정 · 항목 상태 | 맞는 공고 규칙(`grantMatch`) · 맞춤 추천(`clientInsights`) · 기업마당 받아오기 칸(`api/grants-feed.js`) | `src/services/growth/*`(카탈로그 · 규칙 · 출처 · 규모 · 상태 — 순수 함수) · `growth_rule_status` · `growth_items` · `grant_notices`(중앙 저장) |
| **Growth Connect** | 고객사 AX 가 받아 가는 길 | 0006 고객 다리 · `customer_events`(받은함) · 0036 추천의 '고객 안전 모양' 생각 | `growth_installations` · 일회성 연결 토큰 · 설치 키(해시만) · `api/growth-connect.js` v1 |
| **Growth Hub** | 대표가 한곳에서 봄 | 설정 › 시스템(D-690) · 고객 화면 보기(D-683) | `/growth-center` 기업성장관리 센터(공고 수집 · 승인 대기 · 연결된 AX · 통합 상담) |

일반 OS 구독(`os_access` · `customerEntitlements`)과 고객사 AX 성장 네트워크(설치 키)는 **다른 문**이다 — AX 설치 키로는 OS 화면 · 작업공간에 들어올 수 없고, OS 구독 고객에게 AX 연결 · 전문 모듈이 저절로 열리지 않는다(D-562 그대로).

## 2. 지금 상태 — 있음 / 부분 / 없음(2026-11-30 · 작업 브랜치)

| 범위 | 상태 | 근거 |
|---|---|---|
| 서비스 마스터 15분류 × 8 = 120 · 우선 규칙 40 · 공식 출처 18 | **있음** — 코드에 켜짐(ACTIVE) 0 · 우선 규칙은 REVIEW_REQUIRED · 나머지 DRAFT · 보험 RISK08 은 EXPERT_ONLY | `src/services/growth/catalog.ts` · `rules.ts` · `sources.ts` · test:growthnet CAT |
| 자동 공개 관문(fail closed) | **있음** — DB 에서 ACTIVE + 검증한 사람 · 때 · 출처 · 다시 볼 날(오늘 이후) + PUBLIC_AUTO 여야만 · 보험은 늘 0 | 0037 `growth_rule_live` · `growth_item_visible` · test-0037 B · D |
| 기업규모(중소 · 소상공인 · 소기업 따로) · 확인서 · 경계 사례 | **있음(순수 함수)** — 판단 못 하면 UNKNOWN · 공식 제외만 INELIGIBLE | `companySize.ts` · test:growthnet SIZE · FUND · REV |
| 항목 상태 12 · 같은 열쇠 새 알림 0 · 영구 숨김 · 규칙 판이 바뀌어도 숨김 그대로 | **있음** — 화면 규칙(`itemState.ts`)과 DB(0037)가 같은 규칙 | test:growthnet ST · test-0037 D · E |
| 중앙 공고 저장 · 판 · 안 보여도 지우지 않음 · 잠금 · 멱등 · 끊긴 수집 정리 | **있음(꺼진 채)** | 0037 · `api/growth-collect.js` · test:growthserver COL · qa:growthconnect GC2~GC5 |
| 고객사 AX 연결(일회성 토큰 → 설치 키 · 회사 범위 · DEMO · 멈춤 · 회전 · 해제 · 하루 한도) | **있음(LIVE 0곳)** | 0037 · `api/growth-connect.js` · test-0037 E · qa:growthconnect GC6~GC15 |
| 통합 상담(주제 10 · 한 건 · 같은 요청 번호 한 건 · 받은함 한 줄) | **있음** — AX 에서 오는 길만. 홈페이지 · OS 안에서 여는 길은 아직 | 0037 `growth_connect_consult` · GC10 |
| 기업성장관리 센터(대표만) | **있음** | `/growth-center` · GC16~GC23 · 사진 |
| 규칙이 업체 기록을 읽어 후보(성장 항목)를 저절로 만드는 일 | **없음** — 지금은 담당자 · 시험이 `growth_item_upsert` 로 넣는다 | 다음 차례 §4 P2 |
| 생애주기 달력 · 매출 증가 이벤트 → 알림 | **부분** — 판정 함수(`revenueGrowthEvent`)만 · 달력 연결 없음 | 다음 차례 |
| 잠재고객 · 계약 끝난 고객에게 성장 항목 | **없음** — 표는 업체 기록 기준이라 막지는 않음 · 화면 · 규칙 없음 | 다음 차례 |
| 홈페이지(My MIRAE)에 성장 항목 · 통합 상담 | **없음**(승인 전 수정 금지) | 대표 승인 뒤 |

## 3. 고객에게 보이는 것 · 안 보이는 것(서버가 지킴)

- 보이는 것: 제목(80자) · 한 줄 까닭(200자) · 마감 · 공식 주소(http/https 만) · 상태 · 종류(auto/manual) · 바뀐 때.
- 안 보이는 것(응답 모양에 칸 자체가 없음): 내부 메모 · 적합도(HIGH/MEDIUM/LOW) · 규칙 판 · 출처 번호 · 승인한 사람 · 작업공간 id · 업체 id · 점수 · 가능성(%) · 예상 금액.
- 승인 정책: **A 자동**(검증 끝난 규칙만 · 지금 0개) · **B 담당자 승인**(센터 › 승인 대기) · **C 전문가 전용**(보험 · 고객 화면 0 · 승인 단추 꺼짐 · 서버도 막음).
- 상담 진행: 단계 + 담당자가 쓴 '고객에게 보일 한 줄' 만. 승인 가능성 · 부결 위험 같은 말은 칸이 없다.

## 4. 단계(Phase) — 무엇을 했고 다음은 무엇인가

| 단계 | 내용 | 상태 |
|---|---|---|
| P1 | 서비스 마스터 · 규칙 관문 · 규모 판정 · 중앙 공고 저장 · 예약 수집 구조 · 항목 상태 · AX 연결 · API 계약 · 통합 상담 접수 · 센터 | **이번에 함(꺼진 채 · 브랜치)** |
| P2 | 규칙 40개 공식 검증(사람이 출처 확인 → `growth_rule_set_status` ACTIVE) · 업체 기록 → 후보 자동 생성(하루 한 번 · 같은 열쇠 새 알림 0) · 생애주기 달력 | 다음 |
| P3 | 홈페이지 My MIRAE 성장 항목 · 통합 상담 입구 · 잠재고객 · 계약 끝난 고객 화면 | 대표 승인 뒤 |
| P4 | 알림(문자 · 이메일 · 알림톡) · 파트너 연결 · 과금 | 대표 승인 · 계약 뒤 |

## 5. 권한 · 보안 규칙(새로 지키는 것)

- service_role 0 · 서버 함수는 anon 키 + 그 사람 로그인(대표 화면) 또는 비밀값 해시(수집기) · 설치 키 해시(AX)로만 DB 에 닿는다.
- 고객사 AX 프런트엔드 · 저장소에 넣지 않는 것: 관리자 키 · Supabase 키 · 기업마당 키 · 수집 비밀값 · 이 문서들(내부 판단 기준). 설치 키는 **AX 의 서버(백엔드)에만**.
- 회사 이름 · 주소가 같다고 저절로 잇지 않는다 — 담당자가 설치를 만들고 대표(고객사 대표)가 일회성 토큰으로 동의해야 켜진다.
- 틀린 키 · 남의 회사 · 멈춤 · 해제 = 모두 같은 'not found'(있는지조차 알리지 않는다). 동의하지 않은 범위만 'not allowed'.
- 하루 한도: 설치 · 범위마다 3,000번 · 새 상담 24시간 30건(DB 가 셈) + 서버 함수 1분 120번(보조).
- 팀장 · 구독 고객은 성장관리 표 · 함수 0(권한 · 주소 · 서버 셋 다 막힘). 대표가 팀장 화면을 보는 중에도 센터는 막힘.
- 되돌리기: `supabase/manual/rollback_0037.sql` — 실행 · 읽기 권한만 거둠(표 · 기록 · 함수 본문 그대로) → 0037 다시 넣으면 같은 키로 다시 됨(GC15).

## 6. 시험(다시 돌리는 법)

```bash
npm run test:growthnet          # 순수 규칙 58(카탈로그 · 관문 · 규모 · 자격 · 매출 증가 · 상태)
npm run test:growthserver       # 서버 함수 51(수집기 · 연결 API — 가짜 기업마당 · DB)
npm run qa:db                   # 0037 SQL 시험(test-0037) + 되돌리기 왕복 + 운영 모양(0033~0036 묶음 뒤 0037)
npm run qa:growthconnect        # 진짜 DB · PostgREST · 서버 함수 · 브라우저 30(AX 둘 · DEMO · 수집 · 센터 · 390)
```
