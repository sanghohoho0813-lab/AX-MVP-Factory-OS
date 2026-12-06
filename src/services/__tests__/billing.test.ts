/**
 * D-749 구독 결제 시험 — 진짜 서버 코드(api/billing · api/_billing/toss)에 밖(토스 · DB)만 가짜 fetch.
 *  BS: 서버 준비(키 · 비밀값 · 종류 섞임) · 공개 키만 · 값 0
 *  BI: 카드 등록(남의 손님 번호 · 이상한 인증 · 발급 실패 · 성공 → 저장 → 결제 · 카드만 바꾸기)
 *  BC: 결제(거절 → 한국어 · 끊김 → 실패로 안 적음 · 금액 다름 · 결과 모름 → 2분 뒤 주문 번호로 확인 · 없으면 새 번호로 한 번 더)
 *  BR: 정기 결제(예약 비밀값 · 대표만 · 시간 한도)
 *  BX: 응답 · 토스로 가는 값에 결제 키 · 비밀 키 · 서버 비밀값이 새지 않음 · Basic 인증 모양
 *  BU: 화면 규칙(상태 한 줄 · 할 일 · 결과 글 · 대표 목록)
 * 진짜 DB 판단(두 번 결제 막기 · 기간 늘리기 · 읽기만)은 scripts/db-local/test-0040 · e2e/billing.mjs(진짜 PostgREST).
 */
import handler, { PENDING_RECHECK_SECONDS, chargeOne } from '../../../api/billing.js'
import { basicAuth, cardLabel, declineText, tossConfig } from '../../../api/_billing/toss.js'
import { readFileSync } from 'node:fs'
import { errorText } from '../../lib/errorText'
import {
  SURVEY_QUESTIONS,
  buildSurveyPayload,
  cleanWish,
  parseSurveyAdmin,
  parseSurveyState,
  surveyAnswerLine,
  surveyComplete,
  surveyDoneText,
  surveyErrorText,
  surveyLabel,
  surveyOfferText,
} from '../trialSurvey'
import { BILLING_LOCKED_TEXT } from '../../lib/billingLock'
import { adminCustomerLine, billingSummary, failReturnText, parseBillingAdmin, parseBillingResult, parseBillingState, showBillingPanel, won, wouldLockCount } from '../billing'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log('PASS ', name)
  } else {
    failed++
    console.log('FAIL ', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 900))
  }
}

type Res = { code: number; body: any; headers: Record<string, string>; status(c: number): Res; json(b: unknown): Res; setHeader(k: string, v: string): void }
function mkRes(): Res {
  const r: Res = {
    code: 0,
    body: null,
    headers: {},
    status(c) {
      r.code = c
      return r
    },
    json(b) {
      r.body = b
      return r
    },
    setHeader(k, v) {
      r.headers[k.toLowerCase()] = v
    },
  }
  return r
}

const BASE = 'https://bill.supabase.local'
const SECRET_KEY = 'test_sk_billing_unit_000000000000'
const CLIENT_KEY = 'test_ck_billing_unit_000000000000'
const SERVER_SECRET = 'billing-server-secret-0123456789-abcdef'
const ENV = { SUPABASE_URL: BASE, SUPABASE_ANON_KEY: 'anon-key', TOSS_SECRET_KEY: SECRET_KEY, TOSS_CLIENT_KEY: CLIENT_KEY, BILLING_SERVER_SECRET: SERVER_SECRET, CRON_SECRET: 'cron-secret-0123456789' }
const USER = '24000000-0000-0000-0000-0000000000d1'
const CKEY = 'a'.repeat(64)

/* ---------- 가짜 DB(함수 이름 → 응답) · 가짜 토스 ---------- */
type Call = { url: string; method: string; headers: Record<string, string>; body: any }
let calls: Call[] = []
let rpc: Record<string, (args: any, token: string) => { status: number; body: any }> = {}
let toss: Record<string, (body: any) => { status: number; body: any } | 'throw'> = {}
function reset() {
  calls = []
  const plan = (state = 'ok', extra = {}) => ({ state, userId: USER, customerKey: CKEY, billingKey: 'bk_unit_1', amount: 39000, orderName: '기본 요금제 1개월', email: 'c@x.kr', name: '김고객', kind: 'first', orderId: 'axaaaaaaaaaaaaaaaa-20261212-0', periodStart: '2026-12-12T00:00:00Z', periodEnd: '2027-01-12T00:00:00Z', ...extra })
  rpc = {
    billing_state: () => ({ status: 200, body: { required: true } }),
    billing_prepare: () => ({ status: 200, body: { userId: USER, customerKey: CKEY, email: 'c@x.kr', name: '김고객', price: 39000 } }),
    billing_server_card: () => ({ status: 200, body: { charge: true } }),
    billing_server_begin: () => ({ status: 200, body: plan() }),
    billing_server_finish: (a) => ({ status: 200, body: { state: a.p_ok ? 'done' : 'failed', activeUntil: '2027-01-12T00:00:00Z' } }),
    billing_server_due: () => ({ status: 200, body: [USER] }),
    billing_admin: () => ({ status: 200, body: { role: 'owner' } }),
  }
  toss = {
    '/v1/billing/authorizations/issue': () => ({ status: 200, body: { billingKey: 'bk_unit_1', customerKey: CKEY, card: { number: '43301234****123*', cardType: '신용', issuerCode: '61' } } }),
    '/v1/billing/bk_unit_1': (b) => ({ status: 200, body: { status: 'DONE', paymentKey: 'pay_unit_1', approvedAt: '2026-12-05T10:00:00+09:00', totalAmount: b.amount, receipt: { url: 'https://dashboard.tosspayments.com/receipt/1' } } }),
    '/v1/payments/orders/axaaaaaaaaaaaaaaaa-20261212-0': () => ({ status: 404, body: { code: 'NOT_FOUND_PAYMENT', message: '존재하지 않는 결제' } }),
  }
  ;(globalThis as any).__plan = plan
}
const fakeFetch = async (url: string, init: any = {}) => {
  const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]))
  const body = init.body ? JSON.parse(init.body) : null
  calls.push({ url, method: init.method ?? 'GET', headers, body })
  if (url.startsWith(`${BASE}/rest/v1/rpc/`)) {
    const name = url.slice(`${BASE}/rest/v1/rpc/`.length)
    const h = rpc[name]
    const r = h ? h(body, headers.authorization ?? '') : { status: 404, body: { code: 'PGRST202', message: 'not found' } }
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } })
  }
  if (url.startsWith('https://api.tosspayments.com')) {
    const p = url.slice('https://api.tosspayments.com'.length)
    const h = toss[p]
    if (!h) return new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'x' }), { status: 404, headers: { 'content-type': 'application/json' } })
    const r = h(body)
    if (r === 'throw') throw new TypeError('fetch failed')
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } })
  }
  throw new Error('모르는 주소 ' + url)
}
async function call(method: string, url: string, body?: unknown, token = 'user-token', env: Record<string, string> = ENV) {
  const res = mkRes()
  await handler({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) } as any, res as any, { env, fetch: fakeFetch as any, now: () => Date.now() })
  return res
}
const tossCalls = () => calls.filter((c) => c.url.startsWith('https://api.tosspayments.com'))
const rpcCalls = (name: string) => calls.filter((c) => c.url.endsWith(`/rpc/${name}`))

async function main() {
  /* ---------- BS 서버 준비 ---------- */
  reset()
  let r = await call('GET', '/api/billing?status=1', undefined, '')
  check('BS1 로그인 없이 상태 → 401', r.code === 401)
  r = await call('GET', '/api/billing?status=1', undefined, 'user-token', { SUPABASE_URL: BASE, SUPABASE_ANON_KEY: 'anon-key' })
  check('BS2 키 없음 → ready false · 공개 키 없음 · 서버 준비 넷 다 없음', r.code === 200 && r.body.ready === false && r.body.clientKey === null && r.body.server.tossSecret === false && r.body.server.serverSecret === false, r.body)
  r = await call('GET', '/api/billing?status=1', undefined, 'user-token', { ...ENV, TOSS_CLIENT_KEY: 'live_ck_x0000000000' })
  check('BS3 시험 비밀 키 + 실제 공개 키(섞임) → ready false', r.body.ready === false && r.body.server.sameMode === false, r.body)
  r = await call('GET', '/api/billing?status=1', undefined, 'user-token', { ...ENV, BILLING_SERVER_SECRET: 'short' })
  check('BS4 서버 비밀값이 짧으면 → ready false', r.body.ready === false && r.body.server.serverSecret === false)
  r = await call('GET', '/api/billing?status=1')
  check('BS5 준비됨 → 공개 키 · 시험 모드 · 토스 스크립트 주소', r.body.ready === true && r.body.clientKey === CLIENT_KEY && r.body.mode === 'test' && /^https:\/\/js\.tosspayments\.com\//.test(r.body.sdk), r.body)
  check('BS6 상태 응답에 비밀 키 · 서버 비밀값 0', !JSON.stringify(r.body).includes(SECRET_KEY) && !JSON.stringify(r.body).includes(SERVER_SECRET))
  rpc.billing_state = () => ({ status: 404, body: { code: 'PGRST202', message: 'x' } })
  r = await call('GET', '/api/billing?status=1')
  check('BS7 0040 전(함수 없음) → installed false · not_ready(화면은 칸 없음)', r.body.installed === false && r.body.error === 'not_ready', r.body)
  check('BS8 tossConfig — live 둘 = live · 하나만 = 준비 안 됨', tossConfig({ TOSS_SECRET_KEY: 'live_sk_a', TOSS_CLIENT_KEY: 'live_ck_b' }).mode === 'live' && tossConfig({ TOSS_SECRET_KEY: 'test_sk_a' }).ok === false)

  /* ---------- BI 카드 등록 ---------- */
  reset()
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_1', customerKey: 'b'.repeat(64) })
  check('BI1 남의 손님 번호로 온 인증 → 403 · 토스 0번', r.code === 403 && tossCalls().length === 0, r.body)
  reset()
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'bad key<script>', customerKey: CKEY })
  check('BI2 이상한 인증 값 → 400 · 토스 0번', r.code === 400 && tossCalls().length === 0)
  reset()
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_1', customerKey: CKEY }, 'user-token', { ...ENV, BILLING_SERVER_SECRET: '' })
  check('BI3 서버 준비 전 → 409 not_ready · DB · 토스 0번', r.code === 409 && r.body.error === 'not_ready' && calls.length === 0, r.body)
  reset()
  rpc.billing_prepare = () => ({ status: 400, body: { code: '55000', message: 'billing_off' } })
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_1', customerKey: CKEY })
  check('BI4 결제 꺼짐 → 409 billing_off · 한국어 글', r.code === 409 && r.body.error === 'billing_off' && /[가-힣]/.test(r.body.message) && tossCalls().length === 0, r.body)
  reset()
  rpc.billing_prepare = () => ({ status: 403, body: { code: '42501', message: 'not_allowed' } })
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_1', customerKey: CKEY })
  check('BI5 구독 고객 아님(팀장) → 403', r.code === 403 && r.body.error === 'not_allowed')
  reset()
  toss['/v1/billing/authorizations/issue'] = () => ({ status: 400, body: { code: 'INVALID_AUTH_KEY', message: '원문' } })
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_1', customerKey: CKEY })
  check('BI6 발급 실패 → 400 issue_failed · 원문 0 · 저장 0', r.code === 400 && r.body.error === 'issue_failed' && !JSON.stringify(r.body).includes('원문') && rpcCalls('billing_server_card').length === 0, r.body)
  reset()
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_1', customerKey: CKEY })
  const issue = tossCalls()[0]
  const charge = tossCalls()[1]
  check('BI7 성공 → 200 done · 카드 이름 · 다음 결제 날', r.code === 200 && r.body.state === 'done' && r.body.card === '신용 43301234****123*' && r.body.activeUntil === '2027-01-12T00:00:00Z', r.body)
  check('BI8 토스 발급 — Basic(비밀 키 + ":") · 몸 = authKey · customerKey', issue?.headers.authorization === basicAuth(SECRET_KEY) && basicAuth(SECRET_KEY) === 'Basic ' + Buffer.from(SECRET_KEY + ':').toString('base64') && issue?.body.authKey === 'auth_1' && issue?.body.customerKey === CKEY)
  check('BI9 저장 — 서버 비밀값 · 그 사람 · 결제 키 · 카드 이름', rpcCalls('billing_server_card')[0]?.body.p_secret === SERVER_SECRET && rpcCalls('billing_server_card')[0]?.body.p_user === USER && rpcCalls('billing_server_card')[0]?.body.p_billing_key === 'bk_unit_1')
  check('BI10 결제 — DB 가 정한 금액 · 주문 번호 · 같은 번호를 멱등 키로', charge?.body.amount === 39000 && charge?.body.orderId === 'axaaaaaaaaaaaaaaaa-20261212-0' && charge?.headers['idempotency-key'] === 'axaaaaaaaaaaaaaaaa-20261212-0' && charge?.body.customerKey === CKEY, charge)
  check('BI11 끝 — 성공 · 결제 번호 · 영수증', rpcCalls('billing_server_finish')[0]?.body.p_ok === true && rpcCalls('billing_server_finish')[0]?.body.p_payment_key === 'pay_unit_1' && /^https:/.test(rpcCalls('billing_server_finish')[0]?.body.p_receipt_url))
  check('BI12 응답에 결제 키 · 비밀 키 · 서버 비밀값 0', !/bk_unit_1|test_sk|billing-server-secret/.test(JSON.stringify(r.body)))
  reset()
  rpc.billing_server_card = () => ({ status: 200, body: { charge: false } })
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_2', customerKey: CKEY })
  check('BI13 이미 결제 중 → 카드만 바꿈(card_changed) · 결제 0번', r.code === 200 && r.body.state === 'card_changed' && tossCalls().length === 1 && rpcCalls('billing_server_begin').length === 0, r.body)

  /* ---------- BC 결제 ---------- */
  reset()
  toss['/v1/billing/bk_unit_1'] = () => ({ status: 400, body: { code: 'REJECT_CARD_COMPANY', message: '카드사 원문' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC1 카드사 거절 → 402 · 한국어 글 · 원문 0 · DB 에 실패 + 코드', r.code === 402 && r.body.error === 'card_declined' && r.body.message === declineText('REJECT_CARD_COMPANY') && !JSON.stringify(r.body).includes('카드사 원문') && rpcCalls('billing_server_finish')[0]?.body.p_ok === false && rpcCalls('billing_server_finish')[0]?.body.p_fail_code === 'REJECT_CARD_COMPANY', r.body)
  reset()
  toss['/v1/billing/bk_unit_1'] = () => 'throw'
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC2 토스에 닿지 못함 → 202 pending · DB 에 끝을 적지 않음(실패로 안 적음)', r.code === 202 && r.body.state === 'pending' && rpcCalls('billing_server_finish').length === 0, r.body)
  reset()
  toss['/v1/billing/bk_unit_1'] = () => ({ status: 503, body: { code: 'PROVIDER_ERROR' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC3 토스 5xx → pending(실패로 안 적음)', r.code === 202 && rpcCalls('billing_server_finish').length === 0)
  reset()
  toss['/v1/billing/bk_unit_1'] = () => ({ status: 200, body: { status: 'DONE', paymentKey: 'p', totalAmount: 1000 } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC4 금액이 다름 → pending(대표 확인) · 성공으로 안 적음', r.code === 202 && rpcCalls('billing_server_finish').length === 0)
  reset()
  rpc.billing_server_begin = () => ({ status: 200, body: { state: 'pending', orderId: 'axaaaaaaaaaaaaaaaa-20261212-0', ageSeconds: 30 } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC5 방금 시작한 결제가 있음(두 번 누름) → pending · 토스 0번', r.code === 202 && tossCalls().length === 0)
  reset()
  let begins = 0
  rpc.billing_server_begin = () => {
    begins++
    return begins === 1 ? { status: 200, body: { state: 'pending', orderId: 'axaaaaaaaaaaaaaaaa-20261212-0', ageSeconds: PENDING_RECHECK_SECONDS + 5 } } : { status: 200, body: (globalThis as any).__plan('ok', { orderId: 'axaaaaaaaaaaaaaaaa-20261212-1' }) }
  }
  toss['/v1/payments/orders/axaaaaaaaaaaaaaaaa-20261212-0'] = () => ({ status: 200, body: { status: 'DONE', paymentKey: 'pay_late', approvedAt: '2026-12-05T10:00:00+09:00', totalAmount: 39000, receipt: { url: 'https://r/1' } } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC6 결과 모름 2분 뒤 → 주문 번호로 조회 → 이미 결제됨 → 성공으로 적음 · 새 결제 0번', r.code === 200 && r.body.state === 'done' && rpcCalls('billing_server_finish')[0]?.body.p_payment_key === 'pay_late' && tossCalls().filter((c) => c.url.includes('/v1/billing/')).length === 0, r.body)
  reset()
  begins = 0
  rpc.billing_server_begin = () => {
    begins++
    return begins === 1 ? { status: 200, body: { state: 'pending', orderId: 'axaaaaaaaaaaaaaaaa-20261212-0', ageSeconds: PENDING_RECHECK_SECONDS + 5 } } : { status: 200, body: (globalThis as any).__plan('ok', { orderId: 'axaaaaaaaaaaaaaaaa-20261212-1' }) }
  }
  r = await call('POST', '/api/billing', { action: 'pay' })
  const fins = rpcCalls('billing_server_finish').map((c) => `${c.body.p_order_id}:${c.body.p_ok}`)
  check('BC7 조회해 보니 결제 없음 → 그 번호는 실패로 · 새 번호(-1)로 한 번 더 → 성공', r.code === 200 && r.body.state === 'done' && fins.join(',') === 'axaaaaaaaaaaaaaaaa-20261212-0:false,axaaaaaaaaaaaaaaaa-20261212-1:true', fins)
  reset()
  rpc.billing_server_begin = () => ({ status: 200, body: { state: 'not_needed', activeUntil: '2027-01-12T00:00:00Z' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC8 이미 결제됨 → not_needed · 토스 0번', r.code === 200 && r.body.state === 'not_needed' && tossCalls().length === 0)
  reset()
  rpc.billing_server_begin = () => ({ status: 400, body: { code: 'P0002', message: 'no_card' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC9 카드 없음 → no_card 한국어', r.body.error === 'no_card' && /카드/.test(r.body.message), r.body)
  // 검토 뒤(D-749) — 우리 키 문제 · 처리 중 · 금액 다름 · 주소 404 · 비밀값 틀림 · 로그인 끝 · 시간 한도
  reset()
  toss['/v1/billing/bk_unit_1'] = () => ({ status: 401, body: { code: 'UNAUTHORIZED_KEY', message: '원문' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC10 토스 401(우리 키 틀림) → 503 not_ready · DB 에는 SERVER_CONFIG(실패 횟수에 안 넣는 코드) · 카드 실패 글 0', r.code === 503 && r.body.error === 'not_ready' && rpcCalls('billing_server_finish')[0]?.body.p_fail_code === 'SERVER_CONFIG' && !/카드사/.test(r.body.message), r.body)
  reset()
  toss['/v1/billing/bk_unit_1'] = () => ({ status: 409, body: { code: 'IDEMPOTENT_REQUEST_PROCESSING' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC11 토스 409 처리 중 → pending(실패로 안 적음)', r.code === 202 && rpcCalls('billing_server_finish').length === 0, r.body)
  reset()
  toss['/v1/billing/bk_unit_1'] = () => ({ status: 429, body: { code: 'TOO_MANY_REQUESTS' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC12 토스 429 → pending(실패로 안 적음)', r.code === 202 && rpcCalls('billing_server_finish').length === 0)
  reset()
  toss['/v1/billing/bk_unit_1'] = () => ({ status: 200, body: { status: 'IN_PROGRESS', paymentKey: 'p', totalAmount: 39000 } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC13 200 인데 DONE 아님(처리 중) → pending · 실패로 안 적음', r.code === 202 && rpcCalls('billing_server_finish').length === 0)
  const pendingOld = { status: 200, body: { state: 'pending', orderId: 'axaaaaaaaaaaaaaaaa-20261212-0', ageSeconds: PENDING_RECHECK_SECONDS + 5, amount: 39000 } }
  reset()
  rpc.billing_server_begin = () => pendingOld
  toss['/v1/payments/orders/axaaaaaaaaaaaaaaaa-20261212-0'] = () => ({ status: 200, body: { status: 'WAITING_FOR_DEPOSIT', totalAmount: 39000 } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC14 조회 — 처리 중 상태 → 모름(pending) · 실패로 안 적음 · 다시 결제 0번', r.code === 202 && rpcCalls('billing_server_finish').length === 0 && tossCalls().filter((c) => c.url.includes('/v1/billing/')).length === 0, r.body)
  reset()
  rpc.billing_server_begin = () => pendingOld
  toss['/v1/payments/orders/axaaaaaaaaaaaaaaaa-20261212-0'] = () => ({ status: 200, body: { status: 'DONE', paymentKey: 'p', totalAmount: 1000 } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC15 조회 — DONE 이지만 금액이 다름 → 모름(pending) · 성공으로 안 적음', r.code === 202 && rpcCalls('billing_server_finish').length === 0)
  reset()
  rpc.billing_server_begin = () => pendingOld
  toss['/v1/payments/orders/axaaaaaaaaaaaaaaaa-20261212-0'] = () => ({ status: 404, body: '<html>Not Found</html>' })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC16 조회 — 주소가 틀린 404(토스 코드 없음) → 모름 · "결제 없음" 으로 읽고 다시 결제하지 않음', r.code === 202 && rpcCalls('billing_server_finish').length === 0 && tossCalls().filter((c) => c.url.includes('/v1/billing/')).length === 0)
  reset()
  rpc.billing_server_begin = () => pendingOld
  toss['/v1/payments/orders/axaaaaaaaaaaaaaaaa-20261212-0'] = () => ({ status: 200, body: { status: 'ABORTED', totalAmount: 39000 } })
  {
    const res2 = mkRes()
    let tt = 0
    await handler({ method: 'POST', url: '/api/billing', headers: { authorization: 'Bearer u' }, body: JSON.stringify({ action: 'pay' }) } as any, res2 as any, { env: ENV, fetch: fakeFetch as any, now: () => (tt += 6_000) })
    check('BC17 조회 — 결제가 일어나지 않고 끝남 · 남은 시간이 모자람 → 409 retry(다시 누르면 됨) · NOT_FOUND_AFTER_WAIT · 새 결제 0번', res2.code === 409 && res2.body.state === 'retry' && rpcCalls('billing_server_finish')[0]?.body.p_fail_code === 'NOT_FOUND_AFTER_WAIT' && tossCalls().filter((c) => c.url.includes('/v1/billing/')).length === 0, res2.body)
  }
  reset()
  rpc.billing_server_begin = () => ({ status: 403, body: { code: '42501', message: 'bad_secret' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC18 서버 비밀값 해시가 다름 → 503 not_ready("준비 중") · "이 계정은 결제할 수 없어요" 아님', r.code === 503 && r.body.error === 'not_ready', r.body)
  reset()
  rpc.billing_prepare = () => ({ status: 401, body: { code: 'PGRST301', message: 'JWT expired' } })
  r = await call('POST', '/api/billing', { action: 'pay' })
  check('BC19 로그인이 끝남 → 401 session · 다시 로그인 글', r.code === 401 && r.body.error === 'session' && /로그인/.test(r.body.message), r.body)
  reset()
  toss['/v1/billing/authorizations/issue'] = () => ({ status: 403, body: { code: 'FORBIDDEN_REQUEST' } })
  r = await call('POST', '/api/billing', { action: 'issue', authKey: 'auth_1', customerKey: CKEY })
  check('BC20 카드 등록 — 토스 403(우리 키 문제) → 503 not_ready', r.code === 503 && r.body.error === 'not_ready', r.body)
  reset()
  {
    const one2 = await chargeOne(USER, 'first', { fetch: fakeFetch as any, env: ENV as any, now: () => 1_000, deadline: 20_000, secret: SERVER_SECRET, toss: tossConfig(ENV as any) })
    check('BC21 남은 시간이 한 번 결제에 모자람 → busy · DB · 토스 0번(60초를 넘기지 않게)', one2.state === 'busy' && calls.length === 0, one2)
  }

  /* ---------- BR 정기 결제 ---------- */
  reset()
  r = await call('GET', '/api/billing', undefined, 'wrong')
  check('BR1 예약 — 비밀값 틀림 → 401 · DB 0번', r.code === 401 && calls.length === 0)
  reset()
  r = await call('GET', '/api/billing', undefined, ENV.CRON_SECRET)
  check('BR2 예약 — 차례 1명 → 결제 1 · renew', r.code === 200 && r.body.done === 1 && rpcCalls('billing_server_begin')[0]?.body.p_kind === 'renew', r.body)
  reset()
  rpc.billing_admin = () => ({ status: 200, body: { role: 'none' } })
  r = await call('POST', '/api/billing', { action: 'renew' })
  check('BR3 대표 단추 — 대표 아니면 403 · 결제 0', r.code === 403 && tossCalls().length === 0)
  reset()
  rpc.billing_server_due = () => ({ status: 200, body: [USER, USER, USER] })
  let t = 0
  const res = mkRes()
  await handler({ method: 'POST', url: '/api/billing', headers: { authorization: 'Bearer owner' }, body: JSON.stringify({ action: 'renew' }) } as any, res as any, { env: ENV, fetch: fakeFetch as any, now: () => (t += 30_000) })
  check('BR4 대표 단추 — 시간 한도(45초) 넘으면 남은 사람은 다음에(left)', res.code === 200 && res.body.due === 3 && res.body.left >= 1 && res.body.done + res.body.left === 3, res.body)
  reset()
  const one = await chargeOne(USER, 'renew', { fetch: fakeFetch as any, env: ENV as any, now: () => 0, secret: SERVER_SECRET, toss: tossConfig(ENV as any) })
  check('BR5 chargeOne renew → done', one.state === 'done', one)

  /* ---------- BX 새지 않음 ---------- */
  check('BX1 카드 이름 — 가린 번호만 · 60자 안 · 이상한 글자 빼기', cardLabel({ card: { cardType: '체크', number: '9410-12**-****-5678<b>' } }) === '체크 941012******5678' && cardLabel({}) === '카드')
  check('BX2 거절 글 — 카드 쪽 / 그 밖', /카드사/.test(declineText('EXCEED_MAX_CARD_LIMIT')) && /잠시 뒤/.test(declineText('UNKNOWN')))

  /* ---------- BU 화면 규칙 ---------- */
  const now = Date.parse('2026-12-05T03:00:00Z')
  const st = (o: Record<string, unknown>) => parseBillingState({ required: true, enabled: true, enforce: false, price: 39000, planName: '기본', trialDays: 7, plan: 'trial', active: true, status: 'none', hasCard: false, card: '', payments: [], ...o })!
  const trial = billingSummary(st({ activeUntil: '2026-12-10T03:00:00Z' }), now)
  check('BU1 무료 기간 → 12월 10일까지(5일 남음) · 카드 등록', trial.key === 'trial' && trial.title === '무료 기간 · 12월 10일까지(5일 남음)' && trial.action === 'start' && trial.detail.includes('39,000원'), trial)
  const paid = billingSummary(st({ plan: 'basic', status: 'active', hasCard: true, card: '신용 4330****1234', activeUntil: '2027-01-10T03:00:00Z' }), now)
  check('BU2 결제 중 → 기본 요금제 · 월 39,000원 · 다음 결제 1월 10일 · 카드', paid.key === 'paid' && paid.title === '기본 요금제 · 월 39,000원' && paid.detail === '다음 결제 1월 10일 · 신용 4330****1234' && paid.action === 'card', paid)
  const ended = billingSummary(st({ active: false, activeUntil: '2026-12-01T03:00:00Z', enforce: true, locked: true }), now)
  check('BU3 끝남 + 읽기만 → 12월 1일에 끝났어요 · 읽기만 · 카드 등록', ended.key === 'ended' && ended.title === '이용 기간이 12월 1일에 끝났어요' && ended.detail.includes('읽기만') && ended.action === 'start' && ended.tone === 'danger', ended)
  const endedCard = billingSummary(st({ active: false, activeUntil: '2026-12-01T03:00:00Z', hasCard: true }), now)
  check('BU4 끝남 + 카드 있음 → 바로 결제', endedCard.action === 'pay')
  const pd = billingSummary(st({ status: 'past_due', hasCard: true, activeUntil: '2026-12-05T03:30:00Z' }), now)
  check('BU5 결제 실패 → 다시 결제', pd.key === 'past_due' && pd.action === 'pay', pd)
  const cc = billingSummary(st({ status: 'canceled', cancelAtPeriodEnd: true, hasCard: true, activeUntil: '2027-01-10T03:00:00Z' }), now)
  check('BU6 해지 예약 → 1월 10일까지 · 해지 취소 단추', cc.key === 'canceled' && cc.detail.startsWith('1월 10일까지') && cc.action === 'resume', cc)
  check('BU7 칸 그리기 — 고객 · 켜짐만(팀장 · 꺼짐 · 0040 전은 0) · 꺼졌어도 읽기만이면 보임', showBillingPanel(st({})) && !showBillingPanel(st({ enabled: false })) && showBillingPanel(st({ enabled: false, locked: true })) && !showBillingPanel(parseBillingState({ required: false })) && !showBillingPanel(null))
  check('BU8 결과 — 202 → pending · 한국어 글만 · 영어 원문은 버림', parseBillingResult(202, {}).state === 'pending' && parseBillingResult(400, { error: 'bad_request', message: 'TypeError: x' }).message === '처리하지 못했어요 — 잠시 뒤 다시 눌러 주세요.' && parseBillingResult(402, { state: 'failed', message: '카드사에서 결제를 받지 않았어요' }).message.startsWith('카드사'))
  const r504 = parseBillingResult(504, null)
  const r500 = parseBillingResult(500, { message: 'TypeError: x' })
  check('BU8b 서버가 답을 못 함(504 · JSON 아님 · 오류 이름 없는 500) → unknown · "확인하고 있어요"(안 됐다고 하지 않음)', r504.state === 'unknown' && r500.state === 'unknown' && /확인하고 있어요/.test(r504.message) && !/되지 않았/.test(r504.message), [r504, r500])
  const r500k = parseBillingResult(500, { ok: false, error: 'server_error', message: '처리하지 못했어요 — 잠시 뒤 다시 눌러 주세요.' })
  const r409 = parseBillingResult(409, { ok: false, state: 'retry', error: 'retry', message: '지난번 결제는 되지 않은 것을 확인했어요 — 한 번 더 눌러 주세요.' })
  check('BU8c 서버가 정한 실패는 그대로(error) · 다시 누르기(retry)', r500k.state === 'error' && r409.state === 'retry' && /한 번 더/.test(r409.message))
  const chk = billingSummary(st({ activeUntil: '2026-12-10T03:00:00Z', pending: true, hasCard: true }), now)
  check('BU11 결과 모르는 결제 → "확인하고 있어요" · 결제 단추 없음(action null)', chk.key === 'checking' && chk.action === null && /두 번 빠져나가지 않아요/.test(chk.detail), chk)
  const tf = billingSummary(st({ activeUntil: '2026-12-10T03:00:00Z', hasCard: true, lastError: 'REJECT_CARD_COMPANY' }), now)
  check('BU12 무료 기간 · 첫 결제 실패 → 지난 결제 안 됨 · 지금 결제하기 · 코드 원문 0', tf.key === 'trial' && tf.action === 'pay' && tf.tone === 'danger' && /지난 결제가 되지 않았어요/.test(tf.detail) && !/REJECT/.test(tf.detail), tf)
  check('BU14 DB 가 읽기만으로 막은 오류(billing_locked) → 띠를 읽기 전이어도 사람 말 · 다른 오류는 화면 글 그대로', errorText({ message: 'billing_locked', code: '42501' }, '저장하지 못했어요') === BILLING_LOCKED_TEXT && errorText({ message: 'duplicate key' }, '저장하지 못했어요') !== BILLING_LOCKED_TEXT)
  const ce = billingSummary(st({ activeUntil: '2026-12-01T03:00:00Z', active: false, status: 'canceled', cancelAtPeriodEnd: true, hasCard: true }), now)
  check('BU13 해지 뒤 기간 끝 → 결제하면 자동 결제도 다시 켜진다는 한 줄', ce.key === 'ended' && ce.action === 'pay' && /자동 결제도 다시 켜져요/.test(ce.detail), ce)
  check('BU9 토스 창 실패 코드 → 그만둠 · 그 밖', /그만두셨어요/.test(failReturnText('PAY_PROCESS_CANCELED')) && /다시 해 주세요/.test(failReturnText(null)))
  check('BU10 won', won(39000) === '39,000원' && won(-5) === '0원')
  const admin = parseBillingAdmin({ role: 'owner', config: { enabled: true, enforce: false, price: 39000, planName: '기본', monthlyUnits: null, secretSet: true }, trialDays: 7, customers: [
    { email: 'a@x.kr', status: 'active', plan: 'basic', activeUntil: '2027-01-10T03:00:00Z', paidTotal: 78000 },
    { email: 'b@x.kr', status: 'none', plan: 'trial', activeUntil: '2026-12-01T03:00:00Z' },
    { email: 'c@x.kr', status: 'none', plan: 'none', activeUntil: null },
    { email: 'd@x.kr', status: 'past_due', failCount: 2, activeUntil: '2026-12-06T03:00:00Z', pending: false },
  ] })!
  check('BU11 대표 목록 한 줄 — 자동결제 · 받은 돈 / 무료 기간 끝남 / 기간 없음 / 실패 2번', adminCustomerLine(admin.customers[0], now) === '자동결제 · 1월 10일까지 · 받은 돈 78,000원' && adminCustomerLine(admin.customers[1], now) === '무료 기간 · 12월 1일에 끝남' && adminCustomerLine(admin.customers[2], now) === '결제 전 · 기간 없음' && adminCustomerLine(admin.customers[3], now).startsWith('결제 실패 2번'), admin.customers.map((c) => adminCustomerLine(c, now)))
  check('BU12 읽기만을 켜면 바로 읽기만이 될 고객 = 2명(끝남 · 기간 없음)', wouldLockCount(admin, now) === 2)
  check('BU13 대표가 아니면 목록 null', parseBillingAdmin({ role: 'none' }) === null)

  /* ---------- SV 무료 기간 설문(D-750) — 화면 규칙 · DB 와 같은 값 ---------- */
  const sv = parseSurveyState({ available: true, reason: 'ok', days: 7, price: 39000, activeUntil: '2026-12-08T03:00:00Z', doneAt: null, untilAfter: null })!
  check('SV1 상태 — 할 수 있음 · 7일 · 월 39000 · 글 "설문 5개에 답하면 무료 7일 더"', sv.available && sv.days === 7 && sv.price === 39000 && surveyOfferText(sv) === '설문 5개에 답하면 무료 7일 더', sv)
  check('SV2 모르는 까닭 → null(그리지 않음) · done 인데 available true 로 와도 할 수 없음 · 날 수는 0~30',
    parseSurveyState({ available: true, reason: 'weird' }) === null && parseSurveyState({ available: true, reason: 'done' })!.available === false && parseSurveyState({ reason: 'ok', available: true, days: 99 })!.days === 30 && parseSurveyState(null) === null)
  check('SV3 자유 글 정리 — 줄바꿈 · 탭 → 한 칸 · 보이지 않는 글자 빼기 · 앞뒤 공백 · 500자', cleanWish('  대표님께\n\t카톡' + String.fromCharCode(7) + ' 알림  ') === '대표님께 카톡 알림' && cleanWish('가'.repeat(600)).length === 500)
  const full = { work: 'consulting', clients: '5to20', helpful: 'assistant', price: 'pricey', wish: ' 좋아요\n ' }
  check('SV4 다 답해야 보냄 · 정해진 값만 · 보낼 모양은 다섯 칸만',
    !surveyComplete({ work: 'tax' }) && buildSurveyPayload({ ...full, work: 'hacker' }) === null && JSON.stringify(buildSurveyPayload({ ...full, extra: 'x' } as never)) === JSON.stringify({ work: 'consulting', clients: '5to20', helpful: 'assistant', price: 'pricey', wish: '좋아요' }))
  // DB(0041 trial_survey_clean)가 받는 값과 화면 질문의 값이 같아야 한다 — 한쪽만 바꾸면 여기서 걸린다
  const mig = readFileSync('supabase/migrations/20261206000041_trial_survey.sql', 'utf8')
  const dbList = (key: string) => {
    const m = new RegExp(`'${key}', ''\\) not in \\(([^)]*)\\)`).exec(mig)
    return m ? m[1].split(',').map((x) => x.trim().replace(/'/g, '')).sort() : []
  }
  const same = (['work', 'clients', 'helpful', 'price'] as const).every((k) => {
    const ui = (SURVEY_QUESTIONS.find((q) => q.key === k)?.choices ?? []).map((c) => c.value).sort()
    return ui.length > 0 && JSON.stringify(ui) === JSON.stringify(dbList(k))
  })
  check('SV5 질문 5개(고르는 것 4 + 자유 글 1) · 고르는 값 = DB 가 받는 값(0041)', SURVEY_QUESTIONS.length === 5 && SURVEY_QUESTIONS[4].key === 'wish' && same, (['work', 'clients', 'helpful', 'price'] as const).map((k) => dbList(k)))
  check('SV6 값 → 화면 글 · 대표 판 한 줄 · 넷째 질문은 요금이 들어감', surveyLabel('helpful', 'assistant') === 'AI 비서' && surveyAnswerLine(full) === '경영 컨설팅 · 5~20곳 · AI 비서 · 조금 비싸요' && SURVEY_QUESTIONS[3].title(39000) === '월 39,000원이면 어떠세요?')
  check('SV7 DB 가 막은 까닭 → 한국어 한 줄(원문 0)',
    /받지 않고/.test(surveyErrorText('survey_off')) && /이미 결제/.test(surveyErrorText('paid')) && /무료 기간 계정/.test(surveyErrorText('no_trial')) && /다시 골라/.test(surveyErrorText('bad_answers')) && !/[A-Za-z]/.test(surveyErrorText('TypeError: x')))
  check('SV8 끝난 뒤 글 — 무료 기간이 M월 D일까지로 늘었어요', surveyDoneText('2026-12-15T03:00:00Z') === '무료 기간이 12월 15일까지로 늘었어요' && surveyDoneText(null) === '무료 기간이 늘었어요')
  const sa = parseSurveyAdmin({ role: 'owner', days: 7, count: 1, items: [{ email: 'y@x.kr', answers: { work: 'tax', clients: 'lt5', helpful: 'clients', price: 'ok', wish: '좋아요', extra: 1 }, days: 7, at: '2026-12-06T03:00:00Z' }] })!
  check('SV9 대표 설문 판 — owner 만 · 답 칸 다섯 · 대표 아니면 null', sa.count === 1 && sa.items[0].answers.wish === '좋아요' && !('extra' in sa.items[0].answers) && parseSurveyAdmin({ role: 'none' }) === null)

  console.log(`\nbilling: ${passed} passed, ${failed} failed`)
  if (failed) process.exit(1)
}
void main()
