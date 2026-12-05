/**
 * D-749 토스페이먼츠 자동결제 — 서버에서만 부른다(비밀 키는 서버 환경변수 TOSS_SECRET_KEY 에만 · 브라우저 · 번들 0).
 *
 *  - 결제 키 발급: POST /v1/billing/authorizations/issue { authKey, customerKey }
 *  - 결제 키로 결제: POST /v1/billing/{billingKey} { customerKey, amount, orderId, orderName, customerEmail, customerName }
 *  - 주문 번호로 결제 조회: GET /v1/payments/orders/{orderId}(응답이 끊겨 결과를 모를 때만)
 *  - 인증: Basic base64('<비밀 키>:') — 토스 설명서 그대로.
 *  응답 원문 · 키는 밖으로 내보내지 않는다. 화면에는 우리가 정한 한국어 글만(D-676).
 */

export const TOSS_API = 'https://api.tosspayments.com'
/** 브라우저가 카드 등록 창을 열 때 쓰는 토스 스크립트(공개 · 키 없음) */
export const TOSS_SDK_URL = 'https://js.tosspayments.com/v2/standard'

function env1(name, env = process.env) {
  const v = env[name]
  return typeof v === 'string' ? v.trim() : ''
}

/** 시험 키(test_) · 실제 키(live_) — 둘이 섞이면 준비 안 됨 */
export function tossConfig(env = process.env) {
  const secretKey = env1('TOSS_SECRET_KEY', env)
  const clientKey = env1('TOSS_CLIENT_KEY', env)
  const mode = (k) => (/^test_/.test(k) ? 'test' : /^live_/.test(k) ? 'live' : '')
  const sm = mode(secretKey)
  const cm = mode(clientKey)
  const ok = !!secretKey && !!clientKey && sm !== '' && sm === cm
  return { ok, secretKey: ok ? secretKey : '', clientKey: ok ? clientKey : '', mode: ok ? sm : '', hasSecret: !!secretKey, hasClient: !!clientKey }
}

export function basicAuth(secretKey) {
  return 'Basic ' + Buffer.from(`${secretKey}:`).toString('base64')
}

/** 결과를 모른다 — 토스가 처리 중이거나 잠깐 막힘(같은 요청이 처리 중 · 너무 많이 부름 · 토스 쪽 문제) */
const UNKNOWN_CODES = /^(IDEMPOTENT_REQUEST_PROCESSING|PROVIDER_ERROR|FAILED_INTERNAL_SYSTEM_PROCESSING|FAILED_PAYMENT_INTERNAL_SYSTEM_PROCESSING|UNKNOWN_PAYMENT_ERROR)$/

/**
 * 토스 한 번 부르기 — { ok, status, body, code, kind }
 *  kind: ok · declined(토스가 거절 — 카드 문제) · config(우리 서버 키 문제 — 결제는 일어나지 않음)
 *        · unreachable(닿지 못함 · 시간 넘김 · 처리 중 · 너무 많이 부름 — 결과를 모름)
 */
export async function tossCall(path, { method = 'POST', body, secretKey, fetch: f = globalThis.fetch, timeoutMs = 40_000, idempotencyKey = '' } = {}) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const headers = { Authorization: basicAuth(secretKey), 'Content-Type': 'application/json' }
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
    const r = await f(`${TOSS_API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl.signal })
    let j = null
    try {
      j = await r.json()
    } catch {
      j = null
    }
    if (r.ok) return { ok: true, status: r.status, body: j, code: '', kind: 'ok' }
    const code = j && typeof j === 'object' && typeof j.code === 'string' ? j.code.slice(0, 80) : `HTTP_${r.status}`
    // 5xx · 409(같은 요청 처리 중) · 429(너무 많이 부름) · 처리 중 코드는 결과를 모른다 — 결제를 '실패' 로 적지 않는다
    if (r.status >= 500 || r.status === 409 || r.status === 429 || UNKNOWN_CODES.test(code)) return { ok: false, status: r.status, body: null, code, kind: 'unreachable' }
    // 401 · 403 은 우리 키 문제(틀린 키 · 바꾼 키) — 카드 실패가 아니다(고객 실패 횟수에 넣지 않는다)
    if (r.status === 401 || r.status === 403) return { ok: false, status: r.status, body: null, code, kind: 'config' }
    return { ok: false, status: r.status, body: null, code, kind: 'declined' }
  } catch {
    return { ok: false, status: 0, body: null, code: 'UNREACHABLE', kind: 'unreachable' }
  } finally {
    clearTimeout(timer)
  }
}

/** 카드 이름 한 줄 — '신용 4330****1234' (토스가 가려 준 번호 그대로 · 60자 안) */
export function cardLabel(billing) {
  const card = billing && typeof billing === 'object' ? billing.card ?? {} : {}
  const type = typeof card.cardType === 'string' ? card.cardType.trim() : ''
  const num = typeof card.number === 'string' ? card.number.replace(/[^0-9*]/g, '').slice(0, 20) : ''
  return [type || '카드', num].filter(Boolean).join(' ').slice(0, 60)
}

/** 시간 한도 — 서버 함수 하나가 60초 안에 끝나게(카드 등록 길 전체 합 52초: DB 5 × 4 + 등록 12 + 결제 20) */
export const TOSS_TIMEOUT = { issue: 12_000, charge: 20_000, lookup: 10_000 }

export async function issueBillingKey({ authKey, customerKey, secretKey, fetch }) {
  const r = await tossCall('/v1/billing/authorizations/issue', { body: { authKey, customerKey }, secretKey, fetch, timeoutMs: TOSS_TIMEOUT.issue, idempotencyKey: `issue-${authKey}`.slice(0, 300) })
  if (!r.ok) return r
  const billingKey = r.body && typeof r.body.billingKey === 'string' ? r.body.billingKey : ''
  if (!billingKey || billingKey.length > 200) return { ok: false, status: r.status, body: null, code: 'NO_BILLING_KEY', kind: 'declined' }
  return { ...r, billingKey, label: cardLabel(r.body) }
}

export async function chargeBillingKey({ plan, secretKey, fetch }) {
  const r = await tossCall(`/v1/billing/${encodeURIComponent(plan.billingKey)}`, {
    body: {
      customerKey: plan.customerKey,
      amount: plan.amount,
      orderId: plan.orderId,
      orderName: plan.orderName,
      ...(plan.email ? { customerEmail: plan.email } : {}),
      ...(plan.name ? { customerName: plan.name } : {}),
    },
    secretKey,
    fetch,
    timeoutMs: TOSS_TIMEOUT.charge,
    idempotencyKey: plan.orderId,
  })
  if (!r.ok) return r
  const b = r.body ?? {}
  // 200 인데 DONE 이 아니면 결과를 모른다(처리 중일 수 있음) — 실패로 적지 않고 주문 번호로 다시 확인
  if (b.status !== 'DONE') return { ok: false, status: r.status, body: null, code: `STATUS_${String(b.status ?? '').slice(0, 30)}`, kind: 'unreachable' }
  if (Number(b.totalAmount) !== Number(plan.amount)) return { ok: false, status: r.status, body: null, code: 'AMOUNT_MISMATCH', kind: 'unreachable' }
  return { ...r, paymentKey: String(b.paymentKey ?? '').slice(0, 200), approvedAt: typeof b.approvedAt === 'string' ? b.approvedAt : null, receiptUrl: b.receipt && typeof b.receipt.url === 'string' ? b.receipt.url : null }
}

/**
 * 결과를 모를 때 — 주문 번호로 조회.
 *  found: DONE 이고 금액이 맞음 · none: 주문이 없음(404 + NOT_FOUND 코드) 또는 결제가 일어나지 않고 끝남(ABORTED · EXPIRED · CANCELED)
 *  unknown: 그 밖(처리 중 · 금액이 다름 · 닿지 못함 · 키 문제) — 실패로 적지 않고 기다린다(다시 결제하지 않는다)
 */
export async function lookupOrder({ orderId, amount, secretKey, fetch }) {
  const r = await tossCall(`/v1/payments/orders/${encodeURIComponent(orderId)}`, { method: 'GET', secretKey, fetch, timeoutMs: TOSS_TIMEOUT.lookup })
  if (r.ok && r.body && typeof r.body === 'object') {
    const st = String(r.body.status ?? '')
    if (st === 'DONE') {
      if (amount !== undefined && Number(r.body.totalAmount) !== Number(amount)) return { state: 'unknown' }
      return { state: 'found', paymentKey: String(r.body.paymentKey ?? '').slice(0, 200), approvedAt: typeof r.body.approvedAt === 'string' ? r.body.approvedAt : null, receiptUrl: r.body.receipt && typeof r.body.receipt.url === 'string' ? r.body.receipt.url : null, amount: Number(r.body.totalAmount) }
    }
    if (st === 'ABORTED' || st === 'EXPIRED' || st === 'CANCELED') return { state: 'none' }
    return { state: 'unknown' }
  }
  // 404 라도 토스가 '그런 결제 없음' 이라고 답했을 때만(주소가 틀린 404 를 '결제 없음' 으로 읽고 다시 결제하지 않게)
  if (r.status === 404 && /NOT_FOUND/.test(r.code)) return { state: 'none' }
  return { state: 'unknown' }
}

/** 화면 글(한국어) — 토스 코드 원문은 보이지 않는다 */
export function declineText(code) {
  const c = String(code ?? '')
  if (/CARD|REJECT|EXCEED|LIMIT|BALANCE|EXPIR|STOLEN|LOST|RESTRICT|INVALID_CARD|NOT_AVAILABLE/i.test(c)) {
    return '카드사에서 결제를 받지 않았어요 — 한도 · 유효기간을 확인하거나 다른 카드로 다시 등록해 주세요.'
  }
  return '결제가 되지 않았어요 — 잠시 뒤 다시 눌러 주세요. 계속 안 되면 문의하기로 알려 주세요.'
}
