# Growth Connect API v1 — 고객사 AX 연결 계약(D-704 · 2026-11-30)

> 고객사에 만들어 드린 AX 프로그램이 **자기 회사의 성장 항목 · 상담**만 받아 가는 길. 계약 판: `growth-connect/1`.
> 이 문서는 고객사 AX 개발자에게 줄 수 있게 썼다 — 내부 판단 기준 · 규칙 · 출처 · 점수는 들어 있지 않다(API 에도 없다).
> 지금 실제(LIVE) 연결은 **0곳**이다. 실제 고객사 연결은 대표 승인 뒤(`GROWTH_MASTER_PLAN.md` §0).

## 1. 지켜야 할 것(고객사 AX 쪽)

1. **설치 키(`gxk_…`)는 AX 의 서버(백엔드 · 서버 함수)에만** 둔다. 브라우저 번들 · 앱 화면 코드 · 저장소에 넣지 않는다. 환경변수로.
2. 미래AI랩 쪽 DB 주소 · 관리자 키 · 기업마당 키는 받지도 쓰지도 않는다. 이 API 주소 하나만 안다.
3. 연결 토큰(`gxl_…`)은 **한 번만 · 30분(최대 24시간)** 쓴다. 받은 설치 키를 저장한 뒤 토큰은 버린다.
4. 다른 회사의 항목 번호를 넣어도 'not found' 다. 회사 범위는 서버가 키로 정한다(요청에 회사 id 를 넣는 칸이 없다).
5. 상담 요청에는 **요청 번호(`idempotencyKey`)** 를 꼭 붙인다 — 같은 번호로 다시 보내면 같은 한 건(두 번 눌러도 한 건). 번호는 회사(업체)마다 따로 센다 — 다른 회사 AX 와 겹쳐도 서로 막지 않는다.
6. 담당자가 연결을 **멈추면** 그 순간부터 404 이고, 멈추기 전에 받은 연결 토큰도 쓸 수 없다. 다시 켜는 것은 미래AI랩 담당자만 한다.
   키가 샌 것 같으면 담당자가 멈춘 채로 **새 연결 토큰**을 만들어 줄 수 있다 — 그 토큰으로 다시 연결하면 새 키만 살고(예전 키 · 예전 사람 모두 꺼짐) 설치가 다시 켜진다(예전 키를 살리는 '다시 켜기' 를 거치지 않는다).
7. **사람 확인은 AX 서버가 한다(2단계).** 설치 키는 '어느 회사의 AX' 만 알려 준다. AX 서버가 로그인 · 그 회사 소속 · 역할을 확인한 뒤,
   요청마다 `X-Growth-User: <가린 사용자 표시>` 를 붙인다. 표시는 AX 안의 사용자 번호를 가린 값(8~80자 · 글자 · 숫자 · `_ . : -` · 이메일 · 이름 · 전화 0)이다.
   - 열리는 사람: **연결한 대표** · 대표가 초대하고 본인이 동의한 **성장관리 담당자**. 직원 · 그 회사의 고객 계정 · 다른 회사 사람은 늘 막힌다(403 `user_not_allowed`).
   - 사람마다 **동의 판**(`gc-2026-11-30`)과 범위를 따로 남긴다. 판이 바뀌면 다시 동의할 때까지 403 `consent_required`.
   - 화면에서 실제로 본 항목은 `seen` 으로 알려 준다 — 열람은 사람마다 따로 남고, 한 사람이 봤다고 다른 사람의 '새 항목' 이 사라지지 않는다.
8. **한 AX 를 여러 회사가 쓰면(다기업 · 2026-12-01)** — 회사마다 연결 · 설치 키가 **따로**다(한 키를 여러 회사가 나눠 쓰지 않는다).
   - AX 서버는 키를 회사 번호로 서버 비밀 저장소에 두고, **AX 서버가 확인한 그 사람의 소속 회사**로만 키를 고른다 — 요청 · 주소 · 화면이 보낸 회사 번호로 고르지 않는다.
   - 사람 표시(`X-Growth-User`)도 회사마다 다르게 가린다 — 같은 사람이 두 회사에 있어도 두 회사의 표시가 이어지지 않는다.
   - 키가 없는 회사 · 키를 못 읽은 때는 중앙을 부르지 않고 '연결 안 됨' 으로 끝낸다. 공통 키트 `createGrowthConnectForCompanies`(`examples/growth-connect-kit/README.md` §3-1 · 시험 KIT13).

## 2. 주소 · 공통

- 주소: `https://<미래AI랩 OS 도메인>/api/growth-connect?op=<요청>`
- 인증: `Authorization: Bearer gxk_<64자>`(연결 `exchange` 만 키 없이 · 토큰을 몸에)
- 요청 번호: `X-Request-Id`(8~60자 · 글자 · 숫자 · '-') — 주면 그대로 돌려주고, 없으면 서버가 만든다.
- 몸: JSON · 8KB 까지. 캐시하지 않음(`Cache-Control: no-store`).
- 응답(성공): `{ "ok": true, "api_version": "growth-connect/1", "request_id": "…", "data": { … } }`
- 응답(실패): `{ "ok": false, "api_version": "growth-connect/1", "request_id": "…", "error": { "code": "…", "message": "한국어 안내" } }`

| error.code | HTTP | 뜻 |
|---|---|---|
| `not_found` | 404 | 키가 틀림 · 멈춤 · 해제 · 시간 지난 토큰 · 남의 회사 항목(모두 같은 답) |
| `not_allowed` | 403 | 대표님(또는 그 사람)이 동의하지 않은 범위(예: 상담 범위 없이 상담 요청) |
| `user_required` | 403 | `X-Growth-User` 없음(2단계 설치는 사람 확인이 꼭 필요) |
| `user_not_allowed` | 403 | 등록되지 않은 사람(직원 · 고객 계정 · 다른 회사) · 동의 전 담당자 · 거둔 사람 · 대표만 하는 일(초대 · 목록 · 키 바꾸기) |
| `consent_required` | 403 | 지금 동의 판에 동의하지 않음 |
| `consent_version` | 400 | 보낸 동의 판이 지금 판과 다름 |
| `key_superseded` | 403 | 이미 새 키로 바뀐 예전 키(60분 틈) — 읽기만 되고 키 바꾸기 · 사람 초대 · 남 거두기는 새 키로 |
| `bad_input` | 400 | 형식이 틀림(요청 번호 · 주제 · 항목 번호 · 상태 · 사용자 표시 모양 · 서비스 번호) · 법정 의무를 숨기려 함 · 연결 밖 범위에 동의 |
| `limit` | 429 | 하루 한도(설치 · 범위마다 3,000번 · 새 상담 24시간 30건) |
| `rate` | 429 | 1분 120번 넘음(잠시 뒤 다시) |
| `too_large` · `bad_json` | 413 · 400 | 몸이 너무 큼 · JSON 아님 |
| `not_installed` | 503 | 미래AI랩 쪽 성장관리가 꺼져 있음(되돌림 · 적용 전) |
| `unavailable` | 503 | 잠깐 연결 안 됨 — 조금 뒤 다시 |
| `method` · `unknown_op` | 405 · 404 | 방법 · 요청 이름이 틀림 |

## 3. 요청

| op | 방법 | 몸 · 쿼리 | data |
|---|---|---|---|
| `exchange` | POST | `{ linkToken, representativeLabel, consentScopes[], userRef, consentVersion }` | `{ installation_id, api_key, env, scopes, contract_version, consent_version, user: { role: 'representative' } }` — **api_key 는 이때 한 번만** · 다시 연결하면 예전 키 · 예전 사용자 모두 꺼짐(담당자는 대표가 다시 초대) |
| `hello` | GET | — | `{ installation_id, env, scopes, contract_version, company_name, server_time, key_expires_at, consent_version, user_auth_required, user }`(DEMO 는 company_name '데모 기업' · 사용자 표시 없이도 답함) |
| `items` | GET | `&includeHidden=1`(숨긴 항목 관리 화면만) | `{ demo, synced_at, items: GrowthItem[], services_muted: [{ service_id, label, state, until }] }` |
| `item-state` | POST | `{ itemId, state, snoozeDays? }` | `GrowthItem`(바뀐 뒤 · 이 사람의 열람도 함께 적힘) |
| `service-pref` | POST | `{ serviceId, state: 'hidden' \| 'snoozed' \| 'restore', snoozeDays? }` | `{ service_id, state, until }` — 서비스 전체 숨김 · 기간 보류(1~365일 · 기본 90) · 되살리기. 숨긴 동안 그 서비스의 새 추천도 만들지 않는다 · **법정 의무는 못 숨김(400)** |
| `seen` | POST | `{ itemIds[] }`(1~50개) | `{ recorded }` — 이 사람이 화면에서 본 항목 |
| `consult` | POST | `{ topics[], message, idempotencyKey, itemId?, requesterLabel? }` | `{ id, status, created }` — 새 접수 201 · 같은 번호 200 · DEMO 는 `{ demo: true, accepted: false }`(표에 안 남음) |
| `consults` | GET | — | `{ demo, consultations: [{ id, topics, status, public_note, created_at, updated_at, channel, mine }] }` — 회사 전체(홈페이지에서 한 상담 포함) · `mine` 은 이 사람이 한 것(참 · 거짓) |
| `users` | GET | — | 대표만 · `{ users: [{ user_ref, role, status, consent_current, scopes, consented_at }] }`(거둔 사람 빼고) |
| `user` | POST | `{ action: 'invite' \| 'consent' \| 'revoke', targetUserRef?, consentVersion?, scopes? }` | 대표: 담당자 초대(`pending`) · 거두기. 본인: 동의(`consent` — 지금 판 · 연결 범위 안) · 스스로 거두기. 한 연결에 사람 20명까지 |
| `rotate-key` | POST | — | 대표만 · `{ api_key, expires_at, old_key_valid_until }` — 새 키는 이때 한 번만 · **지금 쓰던 키는 60분 뒤 끝**(배포 바꿀 틈 · 그동안 **읽기만**(hello · items · consults · users list) — 그 키로 하는 **모든 쓰기**(item-state · service-pref · seen · consult · users invite/consent/revoke · rotate-key)는 403 `key_superseded` · DB 함수가 막으므로 서버를 거치지 않고 불러도 같다) · 그보다 앞선 키는 바로 꺼짐 · 키는 1년마다 끝나므로 그 전에 바꾼다. 응답을 받지 못했으면(새 키를 잃음) 담당자에게 새 연결 토큰을 받아 다시 연결한다 |

- 범위(scope): `growth_items`(items · item-state · service-pref · seen) · `consultations`(consult · consults). 설치 범위 안에서 그 사람이 동의한 것만 열린다.
- `item-state` 의 `state`: `acknowledged` 확인함 · `interested` 관심 있음 · `consult_requested` 상담 요청 · `snoozed` 나중에 보기(`snoozeDays` 1~365 · 기본 90 · 법정 의무는 1~30 · 기본 30) · `hidden` 영구 숨김 · `already_applied` 이미 신청 · `expert_reviewed` 전문가와 확인함 · `not_applicable` 해당 없음 · `done` 완료 · `restore` 되살리기(숨김 · 나중에 · 해당 없음 · 이미 신청 · 전문가 확인 · 완료 → 확인함). 진행 중은 담당자만.
- **법정 의무 항목**(`obligation: true` — 신고 · 등기처럼 해야 하는 일)은 숨김 · 해당 없음으로 닫을 수 없다(400) — 했으면 `done` · `already_applied`. 고르는 추천과 섞어 보이지 않게 화면에서 따로 묶는 것을 권한다.
- 같은 상태로 다시 보내면 그대로(멱등). 영구 숨김은 고객 쪽 `restore` 로만 풀린다 — 담당자도 못 바꾼다.
- 상담 주제(`topics`, 1~10개 · 겹치면 하나로): `funding` 사업자금 · `grant` 지원사업 · `cert` 기업인증 · `tax_save` 절세 · `tax_refund` 세금 환급 · `corp_funds` 법인 자금 · `dividend` 배당 · `exec_pay` 임원 보수 · `fin_structure` 재무 구조 · `ax` AX 도입.

## 4. 타입(TypeScript — AX 서버 쪽에 복사해 써도 된다)

```ts
export type GrowthItemState =
  | 'new' | 'acknowledged' | 'interested' | 'consult_requested' | 'in_progress' | 'done'
  | 'already_applied' | 'expert_reviewed' | 'not_applicable' | 'snoozed' | 'hidden' | 'expired'

export interface GrowthItem {
  id: string
  service_id: string        // 예: 'GOV01' — 종류 표시용(판단 기준 아님)
  title: string             // 80자까지
  reason: string            // 200자까지 · 담당자가 확인한 한 줄
  deadline: string | null   // 'YYYY-MM-DD'
  link_url: string | null   // http(s) 공식 주소
  state: GrowthItemState
  snooze_until: string | null
  kind: 'auto' | 'expert' | 'remedy' // 자동 추천 · 담당자가 고른 것 · 탈락 뒤 보완 과제(2단계에서 'remedy' 더함)
  updated_at: string
  // ── 2단계에서 더한 칸(예전 칸은 그대로) ──
  obligation: boolean        // 법정 의무(숨김 · 해당 없음 불가)
  fit_label: 'high' | 'medium' | null // 고객에게 보여도 되는 적합도(내부 점수와 따로)
  check_needed: boolean      // 공식 자격을 아직 확인하지 않음 — '확인 필요' 로 보여 준다
  amount: { verified: false; label: '확인 필요' }
        | { verified: true; label: '회사당 최대' | '지원 금액 범위' | '지원 비율'; per_company_max: number | null; range_min: number | null;
            range_max: number | null; support_ratio: number | null; self_pay_ratio: number | null; method: string }
        | null               // 공고가 없는 항목. 사업 전체 예산은 회사당 금액으로 오해하지 않게 싣지 않는다
  featured: boolean          // 첫 화면에 먼저 보일 것(최대 5개)
  service_hidden: boolean    // 서비스 전체 숨김 · 보류 중(includeHidden 에서만 보임)
  seen: boolean              // 이 사람이 본 적 있음(사람마다)
}

export type ConsultTopic = 'funding' | 'grant' | 'cert' | 'tax_save' | 'tax_refund' | 'corp_funds' | 'dividend' | 'exec_pay' | 'fin_structure' | 'ax'
export type ConsultStatus = 'received' | 'acknowledged' | 'docs_requested' | 'scheduled' | 'reviewed' | 'follow_up' | 'closed' | 'withdrawn'

export type ConnectOk<T> = { ok: true; api_version: 'growth-connect/1'; request_id: string; data: T }
export type ConnectErr = { ok: false; api_version: 'growth-connect/1'; request_id: string; error: { code: string; message: string } }
```

## 5. 연결 예시(AX 서버 쪽 · Node 18+)

> 고객사 AX 마다 다시 짜지 않게 **공통 연결 키트**를 둔다 — `examples/growth-connect-kit/`(서버 어댑터 · 서버 측 권한 확인 · Express/Next 예시 · 시험).
> 키트는 설치 키를 서버에만 두고, 사람 표시를 서버가 확인한 로그인 · 회사 소속으로만 만들고, 중앙이 꺼지거나 느려도 예외 없이 `unavailable` 로 비켜 선다.
> 진짜 연결 서버 · 진짜 DB 위에서 키트를 그대로 돌린 시험: `qa:growthflow` GF20b ~ GF20d. 키트 단위 시험: `npm run test:growthkit`(test:all 안).
> 아래는 키트 없이 직접 부르는 모양이다.

```js
// 1) 한 번만 — 담당자가 준 연결 토큰으로 설치 키 받기 → 비밀 저장소(환경변수)에 넣고 토큰은 버림
const r = await fetch(`${OS}/api/growth-connect?op=exchange`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  // userRef = 대표의 AX 안 사용자 번호를 가린 값(예: HMAC(사용자 id) 앞 32자) · consentVersion = 화면에서 대표가 동의한 판
  body: JSON.stringify({ linkToken: process.env.GROWTH_LINK_TOKEN, representativeLabel: '대표', consentScopes: ['growth_items', 'consultations'], userRef, consentVersion: 'gc-2026-11-30' }),
})
const { data } = await r.json() // data.api_key → GROWTH_API_KEY 로 저장

// 2) 평소 — 서버에서만 부르고, 화면에는 필요한 칸만 넘긴다
// 로그인 · 회사 소속 · 역할은 AX 서버가 먼저 확인하고, 통과한 사람의 가린 표시만 붙인다
const call = (op, userRef, init = {}) =>
  fetch(`${OS}/api/growth-connect?op=${op}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${process.env.GROWTH_API_KEY}`, 'X-Growth-User': userRef, 'X-Request-Id': crypto.randomUUID() } }).then((x) => x.json())
const items = await call('items', userRef)
await call('seen', userRef, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemIds: items.data.items.slice(0, 5).map((x) => x.id) }) })
await call('item-state', userRef, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: items.data.items[0].id, state: 'interested' }) })
await call('consult', userRef, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topics: ['funding', 'grant'], message: '자금과 지원사업 같이 상담하고 싶어요', idempotencyKey: `ax-${userRef}-${Date.now()}` }) })

// 3) 담당자 — 대표가 초대 → 담당자 본인이 동의 화면에서 동의
await call('user', repRef, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'invite', targetUserRef: managerRef }) })
await call('user', managerRef, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'consent', consentVersion: 'gc-2026-11-30', scopes: ['growth_items'] }) })

// 4) 키 바꾸기(대표만 · 1년 안에) — 새 키를 저장 · 배포한 뒤 60분 안에 옛 키를 지운다
const rot = await call('rotate-key', repRef, { method: 'POST' })
```

- DEMO 설치는 실제 자료 0 — 데모 한 줄 · 상담 접수 안 됨(가짜 성공 0). 화면 개발 · 시연은 DEMO 로.
- 실패하면 `error.message` 를 그대로 보여 줘도 된다(한국어 · 내부 원문 0). 503 · 429 는 잠시 뒤 다시.
- **예전(1단계) 연결과의 관계**: 계약 판은 그대로 `growth-connect/1`(칸 · 요청을 더하기만). 2단계 DB(0038) 뒤 새로 연결하는 설치는 모두 사용자 확인이 필요하다.
  사용자 확인 없이 쓰던 설치는 운영자가 DB 에서 표시한 것만(앱 · 함수로는 만들 수 없다) — 지금 실제 연결이 0곳이라 그런 설치도 0이다.
- **홈페이지(My MIRAE) 계정**도 같은 항목 · 같은 회사 상태를 본다 — 담당자가 이은 계정 가운데 성장관리를 열어 준 계정만, 그 계정이 동의한 뒤에(`portal_growth_*` · 이 API 를 거치지 않음). 열람은 계정마다 따로.
  담당자가 닫았다 다시 열거나 역할을 바꾸면 동의부터 다시 받고, 계정이 스스로 동의를 거둘 수 있다(`portal_growth_consent_revoke`).
- 미래AI랩 담당자가 거둔 사람은 고객사 대표가 다시 초대해도 살아나지 않는다(담당자에게 문의).

## 6. 미래AI랩 쪽에서 하는 일(센터 › 연결된 AX)

[새 연결](업체 · 이름표 · 연습/실제 · 상담 받기 · https 배포 주소) → 눌러서 [연결 토큰 만들기](30분 · 한 번만 보임 · DB 에는 해시만) → 고객사 AX 서버에 전달 → 연결되면 '연결됨' · 마지막 접속 → [멈추기](즉시 404) · [다시 켜기] · [다시 연결(키 바꾸기)] · [연결 해제](두 번 확인 · 되돌리지 않음).
사람 한 명만 막아야 하면 센터에서 그 사람만 거둘 수 있다(`growth_install_user_revoke` — 다른 사람 · 키는 그대로).

## 7. 동시에 여러 요청이 와도(2단계)

DB 는 늘 같은 차례로 잠근다 — **설치 → 키 · 토큰 → 사용자 → 항목**. 연결 토큰 · 교환 · 멈춤/켬 · 키 바꾸기 · 목록 · 초대를 한꺼번에 30번 보내도
교착(deadlock) 0 · 500대 0 · 살아 있는 키 2개 이하 · 대표 한 명(qa:growthconnect GC29 — 진짜 DB · PostgREST 로 잼).
