# 성장관리 연결 키트(Growth Connect · 고객사 AX 서버용)

고객사 AX 가 미래AI랩 중앙 성장관리에서 **자기 회사의 성장 항목 · 상담**을 받아 가는 공통 연결 모듈입니다. 계약 판: `growth-connect/1`.
이 폴더는 고객사 AX 개발자에게 그대로 드릴 수 있게 썼습니다 — 미래AI랩 내부 판단 기준 · 평가 정보 · 비밀값은 들어 있지 않습니다(API 응답에도 없습니다).

| 파일 | 하는 일 |
|---|---|
| `growthConnect.js` | 서버 어댑터 — 설치 키 · 가린 사용자 표시 · 시간 한도 · 장애 시 조용히 비켜 서기 |
| `viewer.js` | 서버 측 권한 확인 — 로그인 · 회사 소속 · 역할을 AX 서버 DB 로 정함 |
| `express-example.js` · `next-route-example.js` | 붙이는 모양(그 AX 의 로그인 · DB 에 맞게 고쳐 씁니다) |
| `test/growthConnect.test.mjs` | `node --test` 시험(의존성 0 · 중앙은 가짜) |

Node 18 이상 · 의존성 0(`fetch` · `node:crypto`).

## 1. 꼭 지킬 것

1. **설치 키(`gxk_…`)는 AX 서버 환경변수에만.** 브라우저 번들 · 앱 화면 코드 · 저장소 · 기록에 넣지 않습니다. 화면은 AX 서버의 `/api/growth/*` 만 부릅니다.
2. **사람 확인은 AX 서버가 합니다.** 누가 · 어느 회사 · 어떤 역할인지는 AX 서버의 로그인 세션과 AX DB 로만 정합니다.
   브라우저가 보낸 사용자 번호 · 역할 · 회사 번호를 그대로 믿지 않습니다(회사 고르기는 소속 목록 안에 있을 때만 씀 — `viewer.js`).
3. 중앙에 묻는 사람은 **대표 · 성장관리 담당자** 둘뿐입니다. 직원 · 그 회사의 고객 계정은 어댑터가 부르지 않습니다(중앙도 막습니다).
4. 사용자 표시(`X-Growth-User`)는 회사 번호 + 사용자 번호를 **AX 서버 비밀값으로 HMAC 한 값**(`u-…` 42자)입니다 — 이메일 · 이름 · 전화 · 원래 번호가 들어가지 않습니다.
5. **중앙이 느리거나 꺼져도 AX 핵심 기능은 그대로.** 모든 호출은 시간 한도(기본 4초 · 0.5~10초) 안에서 끝나고, 실패해도 예외를 던지지 않고 `{ ok:false, kind:'unavailable' }` 를 줍니다.
   화면은 성장관리 칸에만 '잠시 뒤 다시' 를 보이고 나머지는 평소대로 둡니다.
6. 중앙 오류 원문을 화면에 넘기지 않습니다 — `forBrowser()` 는 `ok · data` 또는 `ok:false · kind` 만 넘기고, data 안의 설치 키 · 연결 번호 · 사람 표시(`user_ref`) · 요청 번호는 지웁니다.
   담당자 목록에 이름을 보이려면 AX 서버에서 자기 사용자 목록으로 `userRefFor` 를 만들어 맞춘 뒤 이름만 붙여 보냅니다.
7. **바꾸는 요청(POST)은 AX 화면에서 온 JSON 만** 받습니다 — 다른 사이트에서 몰래 보낸 폼 · 이미지 요청으로 동의 · 초대 · 상담이 적히지 않게(예시의 Origin · JSON 확인 · 쓰는 CSRF 토큰이 있으면 그것으로).
8. 주소 · 설치 키 · 사람 표시 비밀값이 없거나 틀리면 어댑터는 부르지 않고 `not_configured` 를 줍니다(예외 0).

## 2. 환경변수(AX 서버에만)

| 이름 | 값 |
|---|---|
| `GROWTH_CONNECT_URL` | 미래AI랩 운영 OS 주소(https) — 담당자가 알려 드립니다 |
| `GROWTH_CONNECT_KEY` | 설치 키 `gxk_…`(처음 연결 때 한 번 받음) |
| `GROWTH_USER_REF_SECRET` | 24자 이상 임의 값(AX 서버가 만들고 바꾸지 않음 — 바꾸면 사람 표시가 모두 달라져 다시 초대 · 동의가 필요) |

브라우저로 나가는 이름(`NEXT_PUBLIC_*` · `VITE_*` 등)으로 만들지 않습니다.

## 3. 쓰는 법

```js
import { createGrowthConnect, forBrowser } from './growthConnect.js'
import { resolveViewer } from './viewer.js'

const growth = createGrowthConnect({ baseUrl: process.env.GROWTH_CONNECT_URL, apiKey: process.env.GROWTH_CONNECT_KEY, userRefSecret: process.env.GROWTH_USER_REF_SECRET })

// 요청마다: 로그인(세션) → AX DB 소속 · 역할 → 그 사람으로 묻기
const viewer = await resolveViewer({ sessionUserId: session.userId, requestedCompanyId: req.headers['x-company'], lookupMemberships })
if (!viewer) return res.status(401).end()
const me = growth.forViewer(viewer)          // 직원 · 고객 계정이면 me.allowed === false(중앙 0)
res.json(forBrowser(await me.items()))       // { ok:true, data } | { ok:false, unavailable, kind }
```

| 어댑터 | 중앙 요청 | 누가 |
|---|---|---|
| `growth.exchange({ linkToken, representative })` | 처음 연결(설치 키 받기 · 한 번) | 대표 |
| `growth.hello()` | 연결 상태 | (서버 점검) |
| `me.items({ includeHidden })` | 우리 회사 성장 항목 | 대표 · 담당자 |
| `me.setState(itemId, state, snoozeDays?)` | 항목 상태(확인함 · 관심 · 나중에 · 숨김 · 이미 신청 · 완료 · 되살리기 …) | 대표 · 담당자 |
| `me.servicePref(serviceId, 'hidden' \| 'snoozed' \| 'restore', snoozeDays?)` | 서비스 전체 숨김 · 보류 | 대표 · 담당자 |
| `me.seen(itemIds)` | 화면에서 본 항목(50개까지) | 대표 · 담당자 |
| `me.consult({ topics, message, itemId?, idempotencyKey? })` | 상담 요청(같은 요청 번호 = 한 건) | 대표 · 담당자 |
| `me.consults()` | 우리 회사 상담 목록 | 대표 · 담당자 |
| `me.users()` · `me.invite(userId)` · `me.revokeUser(userId)` | 담당자 목록 · 초대 · 거두기(같은 회사로 고정) | 대표 |
| `me.consent(scopes?)` · `me.revoke()` | 본인 동의(동의 화면에서 누른 뒤) · 스스로 거두기 | 본인 |
| `me.rotateKey()` | 설치 키 바꾸기 — 새 키는 결과의 `apiKey` 에 한 번만(`data` 밖 — `forBrowser` 로 화면에 가지 않음) · 예전 키는 60분 동안 **읽기만** | 대표 |

- 처음 연결: 미래AI랩 담당자가 준 연결 토큰(`gxl_…` · 30분 · 한 번)을 AX 서버에서 `exchange` → 받은 `apiKey` 를 곧바로 비밀 저장소에 넣고 배포 → 토큰은 버립니다. `apiKey` 를 화면 · 기록으로 내보내지 않습니다.
- 키 바꾸기: 새 키를 저장 · 배포할 때까지 예전 키로는 **읽기만** 됩니다(상태 바꾸기 · 숨김 · 열람 기록 · 상담 · 사람 관리 · 키 바꾸기는 `key_superseded`). 60분 안에 새 키로 바꿔 배포합니다.
- 상담 요청 번호: 화면이 만든 번호를 넘기면 어댑터가 **사람마다 묶은 중앙 번호**로 바꿉니다 — 두 번 눌러도 한 건, 다른 사람과 번호가 같아도 겹치지 않습니다.

## 3-1. 여러 회사가 쓰는 AX(다기업) — 회사마다 키 · 사람 따로

한 AX 프로그램을 여러 회사가 함께 쓰면(예: 그룹 · 협력사), **회사마다 연결을 따로** 만듭니다.

1. 미래AI랩 담당자가 **회사마다** 연결 토큰을 만들고, **그 회사 대표**가 동의해 그 회사의 설치 키를 받습니다. 한 회사의 키를 다른 회사에 쓰지 않습니다(중앙은 키로 회사를 정하므로 섞이면 다른 회사 항목이 보입니다).
2. AX 서버는 키를 **회사 번호로** 비밀 저장소에 둡니다(환경변수 하나에 여러 키를 늘어놓지 말고, 서버 비밀 저장소 · 암호화한 표 등).
3. 요청마다 키는 **서버가 확인한 사람의 회사 번호(`viewer.companyId`)로만** 고릅니다 — `createGrowthConnectForCompanies({ baseUrl, userRefSecret, keyFor })`.
   화면이 키 · 회사 번호를 고르는 칸은 없습니다. 그 회사 키가 없으면(아직 연결 전) 부르지 않고 `not_configured` — 다른 회사 키로 대신하지 않습니다.
4. 사람 표시는 회사 번호 + 사용자 번호로 만들어, 같은 사람이 두 회사에 속해도 **회사마다 다른 사람**입니다(한 회사의 담당자 권한이 다른 회사로 따라가지 않음). 초대 · 동의 · 거두기도 회사마다 따로입니다.
5. 회사 고르기(여러 회사 소속 사용자)는 `resolveViewer` 가 그 사람의 **살아 있는 소속 목록 안에서만** 받아 줍니다.

```js
const growth = createGrowthConnectForCompanies({ baseUrl: process.env.GROWTH_CONNECT_URL, userRefSecret: process.env.GROWTH_USER_REF_SECRET,
  keyFor: async (companyId) => secretStore.get(`growth-key:${companyId}`) })   // 서버 비밀 저장소에서만
const me = await growth.forViewer(viewer)                                       // viewer = resolveViewer(...) 결과
res.json(forBrowser(await me.items()))
```

## 4. 실패 종류(`kind`)

| kind | 뜻 | 화면 |
|---|---|---|
| `unavailable` | 중앙이 느림 · 꺼짐 · 연결 끊김 | 성장관리 칸만 '잠시 뒤 다시' |
| `not_configured` | 환경변수 없음 · 키 모양 틀림 · https 아님 | 성장관리 칸 숨김(운영자 확인) |
| `not_installed` | 미래AI랩 쪽 성장관리가 꺼져 있음 | 성장관리 칸 숨김 |
| `not_allowed` · `user_required` · `user_not_allowed` | 이 사람은 볼 수 없음 · 대표만 하는 일 | 칸 숨김 또는 '대표님께 요청' |
| `consent_required` · `consent_version` | 동의가 필요함 · 동의 판이 바뀜 | 동의 화면 |
| `key_superseded` | 예전 키로 쓰기 | 운영자에게 새 키 배포 알림 |
| `not_found` | 항목 없음 · 연결 멈춤 · 남의 회사 항목 | '찾을 수 없어요' |
| `bad_input` | 형식이 틀림 | '다시 확인해 주세요' |
| `limit` · `rate` | 하루 · 1분 한도 | '잠시 뒤 다시' |

## 5. 보내지 않는 것 · 받지 않는 것

- 중앙에 보내는 것: 가린 사용자 표시 · 항목 번호 · 상태 · 상담 주제와 글 · 요청 번호. **이메일 · 이름 · 전화 · AX 안의 원래 사용자 번호는 보내지 않습니다.**
- 중앙에서 받는 것: 계약 문서(`growth-connect/1`)의 칸뿐 — 제목 · 한 줄 이유 · 마감 · 공식 주소 · 상태 · 확인된 금액 표시. 내부 점수 · 판단 기준 · 메모는 오지 않습니다.
- 회사 범위는 중앙이 설치 키로 정합니다(요청에 회사 번호 칸이 없음). 다른 회사 항목 번호를 넣어도 `not_found` 입니다.

## 6. 시험

```bash
node --test examples/growth-connect-kit/test/
```

사람 표시 모양 · 역할 거름 · 키는 Authorization 에만 · 브라우저 모양에 키 · 사람 표시 · 연결 번호 0(키 바꾸기 · 담당자 목록 포함) · 시간 초과 · 연결 끊김 · 5xx → `unavailable`(예외 0) · 오류 원문 0 ·
설정 없음 · 사람 표시 비밀값 없음 → 부르지 않음(예외 0) · 상담 번호 사람마다 · 처음 연결 · 서버 측 권한 확인(로그인 없음 · 소속 아님 · 멈춘 소속 · 여러 회사 · DB 오류) · 예시 파일이 요청 몸의 사람 칸을 읽지 않음 · Express 예시 CSRF 확인 · 이 폴더에 비밀값 · 내부 기준 0.
