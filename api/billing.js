/**
 * D-749 구독 결제 — 서버 함수(토스페이먼츠 카드 자동결제 · 기본 꺼짐).
 *
 * 켜지는 조건(넷 다): 서버 환경변수 TOSS_SECRET_KEY · TOSS_CLIENT_KEY(같은 종류 — 시험 test_ / 실제 live_) ·
 *   BILLING_SERVER_SECRET(24자 이상 · 그 sha256 해시가 DB billing_config 에) · DB billing_config.enabled = true(대표가 설정 화면에서).
 * 하나라도 없으면 결제하지 않고 '준비 중' 을 알린다. 정기 결제 예약(cron)은 vercel.json 에 넣지 않았다 — 켜는 것은 대표 승인 뒤.
 *
 *  GET  ?status=1 (로그인)                   — 서버 준비(있음 · 없음 — 값 0) · 준비됐으면 토스 공개 키(clientKey · 카드 등록 창을 여는 값)
 *  POST {action:'issue', authKey, customerKey} — 토스 카드 등록 창이 돌려준 인증 → 결제 키 발급 → 저장 → 결제가 필요하면 바로 결제
 *  POST {action:'pay'}                       — 저장된 카드로 지금 결제(기간이 끝났거나 지난 결제가 실패한 뒤)
 *  POST {action:'renew'} (대표)               — 정기 결제 차례를 지금 돌리기(예약이 꺼져 있는 동안 대표 단추)
 *  GET  (Authorization: Bearer CRON_SECRET)   — 정기 결제 예약용(지금은 아무도 부르지 않는다)
 *
 * 카드 번호는 여기에 오지 않는다(토스 창이 받는다). 결제 키 · 비밀 키 · 토스 응답 원문은 응답 · 기록에 싣지 않는다.
 * service_role 0 — 사람 확인은 그 사람 로그인으로(DB 함수), 기록은 서버 비밀값으로(DB 가 해시로 확인).
 */
import { callRpc, bearerOf, readJsonBody, sameSecret } from './_growth/supa.js'
import { TOSS_SDK_URL, chargeBillingKey, declineText, issueBillingKey, lookupOrder, tossConfig } from './_billing/toss.js'

/** 결과를 모르는 결제(pending)를 토스에 다시 물어보기까지 기다리는 시간 */
export const PENDING_RECHECK_SECONDS = 120
/** 한 번 부를 때 쓸 시간(서버 함수 최대 60초 안 — 남은 시간이 모자라면 토스를 부르지 않는다) */
export const CALL_BUDGET_MS = 55_000
/** 한 사람 결제 한 번에 드는 가장 긴 시간(DB 5 + 토스 결제 20 + DB 5 · 여유 2) */
export const ONE_CHARGE_MS = 32_000
/** 정기 결제 한 번에 쓸 시간 — 예전 이름(시험이 부른다) */
export const RENEW_BUDGET_MS = CALL_BUDGET_MS - ONE_CHARGE_MS
const DB_MS = 5_000

function serverSecret(env = process.env) {
  const v = env.BILLING_SERVER_SECRET
  return typeof v === 'string' && v.trim().length >= 24 ? v.trim() : ''
}
function cronSecret(env = process.env) {
  const v = env.CRON_SECRET
  return typeof v === 'string' && v.trim().length >= 16 ? v.trim() : ''
}
function send(res, status, body) {
  res.setHeader('Cache-Control', 'no-store')
  res.status(status).json(body)
}

/** 화면에 보낼 실패 — 짧은 이름 + 한국어 글(원문 0) */
const FAIL_TEXT = {
  not_ready: '결제를 준비하고 있어요 — 조금 뒤 다시 열어 주세요.',
  billing_off: '지금은 결제를 받지 않고 있어요 — 문의하기로 알려 주세요.',
  not_allowed: '이 계정에서는 결제할 수 없어요.',
  bad_request: '요청을 읽지 못했어요 — 화면을 새로 고친 뒤 다시 눌러 주세요.',
  issue_failed: '카드를 등록하지 못했어요 — 다시 눌러 주세요. 계속 안 되면 다른 카드로 해 주세요.',
  no_card: '등록된 카드가 없어요 — 카드를 먼저 등록해 주세요.',
  pending: '결제를 확인하고 있어요 — 1~2분 뒤 다시 열어 주세요. 두 번 빠져나가지 않아요.',
  retry: '지난번 결제는 되지 않은 것을 확인했어요 — 한 번 더 눌러 주세요. 돈은 빠져나가지 않았어요.',
  session: '로그인이 끝났어요 — 다시 로그인한 뒤 눌러 주세요.',
  busy: '지금 결제가 몰려 있어요 — 1분 뒤 다시 눌러 주세요.',
  server_error: '처리하지 못했어요 — 잠시 뒤 다시 눌러 주세요.',
}
function fail(res, status, error, extra = {}) {
  return send(res, status, { ok: false, error, message: extra.message ?? FAIL_TEXT[error] ?? FAIL_TEXT.server_error, ...extra })
}

/** DB 함수 실패 → 화면에 보낼 짧은 이름. 서버 비밀값이 틀리면 '준비 중'(고객 탓이 아님) · 로그인이 끝났으면 '다시 로그인' */
function rpcError(r) {
  if (r?.body && typeof r.body === 'object' && r.body.message === 'bad_secret') return 'not_ready'
  if (r?.status === 401) return 'session'
  return kindToError(r?.kind)
}
function kindToError(kind) {
  if (kind === 'not_allowed' || kind === 'user_required') return 'not_allowed'
  if (kind === 'disabled') return 'billing_off'
  if (kind === 'not_installed') return 'not_ready'
  if (kind === 'not_found') return 'no_card'
  if (kind === 'bad_input') return 'bad_request'
  return 'server_error'
}

/**
 * 한 사람 결제 한 번 — DB 가 주문 번호를 먼저 잡고(pending) → 토스 → DB 에 끝을 적는다.
 * 결과: { state: done · failed · not_needed · not_due · pending · retry · busy · error, ... }
 *  d.deadline(밀리초 시각)이 있으면 남은 시간이 한 번 결제에 모자랄 때 토스를 부르지 않는다(서버 함수 60초 안).
 */
export async function chargeOne(userId, kind, d) {
  const { secret, toss } = d
  const left = () => (d.deadline ? d.deadline - d.now() : Infinity)
  const rpc = (name, args) => callRpc(name, args, { fetch: d.fetch, env: d.env, timeoutMs: DB_MS })
  const finish = (orderId, ok, extra) =>
    rpc('billing_server_finish', {
      p_secret: secret,
      p_user: userId,
      p_order_id: orderId,
      p_ok: ok,
      p_payment_key: extra.paymentKey ?? null,
      p_approved_at: extra.approvedAt ?? null,
      p_receipt_url: extra.receiptUrl ?? null,
      p_fail_code: extra.code ?? '',
    })
  if (left() < ONE_CHARGE_MS) return { state: 'busy' }
  const begin = await rpc('billing_server_begin', { p_secret: secret, p_user: userId, p_kind: kind })
  if (!begin.ok) return { state: 'error', error: rpcError(begin) }
  const b = begin.body ?? {}
  if (b.state === 'not_needed' || b.state === 'not_due') return { state: b.state, activeUntil: b.activeUntil ?? null }
  if (b.state === 'pending') {
    // 지난 시도의 결과를 모른다 — 2분이 지났으면 토스에 주문 번호로 물어본다(두 번 결제하지 않게)
    if (!(Number(b.ageSeconds) >= PENDING_RECHECK_SECONDS)) return { state: 'pending' }
    const look = await lookupOrder({ orderId: b.orderId, amount: b.amount, secretKey: toss.secretKey, fetch: d.fetch })
    if (look.state === 'unknown') return { state: 'pending' }
    const fin =
      look.state === 'found'
        ? await finish(b.orderId, true, { paymentKey: look.paymentKey, approvedAt: look.approvedAt, receiptUrl: look.receiptUrl })
        : await finish(b.orderId, false, { code: 'NOT_FOUND_AFTER_WAIT' }) // 결제가 일어나지 않았다 — 실패 횟수에 넣지 않는다
    if (!fin.ok) return { state: 'pending' }
    if (look.state === 'found') return { state: 'done', activeUntil: fin.body?.activeUntil ?? null }
    // 결제가 없었다 — 새 주문 번호로 한 번 더(시간이 남을 때만 · 한 번만)
    if (d.retried || left() < ONE_CHARGE_MS + DB_MS) return { state: 'retry' }
    return chargeOne(userId, kind, { ...d, retried: true })
  }
  if (b.state !== 'ok') return { state: 'error', error: 'server_error' }
  const r = await chargeBillingKey({ plan: b, secretKey: toss.secretKey, fetch: d.fetch })
  if (r.kind === 'unreachable') return { state: 'pending' } // 결과를 모른다 — 실패로 적지 않는다(다음에 주문 번호로 확인)
  if (r.kind === 'config') {
    // 우리 토스 키 문제 — 결제는 일어나지 않았다. 고객 실패 횟수에 넣지 않고 '준비 중' 으로 알린다
    const fin = await finish(b.orderId, false, { code: 'SERVER_CONFIG' })
    return fin.ok ? { state: 'error', error: 'not_ready' } : { state: 'pending' }
  }
  const fin = r.ok
    ? await finish(b.orderId, true, { paymentKey: r.paymentKey, approvedAt: r.approvedAt, receiptUrl: r.receiptUrl })
    : await finish(b.orderId, false, { code: r.code })
  if (!fin.ok) return r.ok ? { state: 'pending' } : { state: 'failed', code: r.code }
  return r.ok ? { state: 'done', activeUntil: fin.body?.activeUntil ?? null, amount: b.amount } : { state: 'failed', code: r.code }
}

function chargeReply(res, r, extra = {}) {
  if (r.state === 'done') return send(res, 200, { ok: true, state: 'done', activeUntil: r.activeUntil ?? null, ...extra })
  if (r.state === 'not_needed') return send(res, 200, { ok: true, state: 'not_needed', activeUntil: r.activeUntil ?? null, ...extra })
  if (r.state === 'pending') return fail(res, 202, 'pending', { state: 'pending', ...extra })
  if (r.state === 'failed') return fail(res, 402, 'card_declined', { state: 'failed', message: declineText(r.code), ...extra })
  if (r.state === 'retry') return fail(res, 409, 'retry', { state: 'retry', ...extra })
  if (r.state === 'busy') return fail(res, 503, 'busy', { state: 'busy', ...extra })
  const e = r.error ?? 'server_error'
  return fail(res, e === 'not_allowed' ? 403 : e === 'session' ? 401 : e === 'billing_off' ? 409 : e === 'not_ready' ? 503 : 500, e, extra)
}

/** 정기 결제 차례를 돌린다(예약 · 대표 단추) — 시간 한도 안에서 한 사람씩 */
export async function runRenewals(d) {
  const started = d.now()
  const dd = { ...d, deadline: Math.min(d.deadline ?? Infinity, started + CALL_BUDGET_MS) }
  const due = await callRpc('billing_server_due', { p_secret: d.secret, p_limit: 50 }, { fetch: d.fetch, env: d.env, timeoutMs: DB_MS })
  if (!due.ok) return { ok: false, error: rpcError(due) }
  const ids = Array.isArray(due.body) ? due.body.filter((x) => typeof x === 'string') : []
  const sum = { due: ids.length, done: 0, failed: 0, pending: 0, skipped: 0, left: 0 }
  for (const id of ids) {
    if (dd.deadline - d.now() < ONE_CHARGE_MS) {
      sum.left += 1
      continue
    }
    const r = await chargeOne(id, 'renew', dd)
    if (r.state === 'done') sum.done += 1
    else if (r.state === 'failed') sum.failed += 1
    else if (r.state === 'pending') sum.pending += 1
    else if (r.state === 'busy') sum.left += 1
    else sum.skipped += 1
  }
  return { ok: true, ...sum }
}

export default async function handler(req, res, deps = {}) {
  const env = deps.env ?? process.env
  const now = deps.now ?? (() => Date.now())
  const d = { fetch: deps.fetch ?? globalThis.fetch, env, now, deadline: now() + CALL_BUDGET_MS }
  const url = new URL(req.url || '/', 'http://localhost')
  const token = bearerOf(req)
  const toss = tossConfig(env)
  const secret = serverSecret(env)
  const ready = toss.ok && !!secret
  const dd = { ...d, toss, secret }

  // 정기 결제 예약(cron) — 지금은 vercel.json 에 없다
  if (req.method === 'GET' && !url.searchParams.get('status')) {
    const cs = cronSecret(env)
    if (!cs || !sameSecret(token, cs)) return send(res, 401, { error: 'not_allowed' })
    if (!ready) return send(res, 200, { ok: false, error: 'not_ready' })
    return send(res, 200, await runRenewals(dd))
  }

  if (!token) return fail(res, 401, 'not_allowed')

  if (req.method === 'GET') {
    // 로그인한 사람만 — 서버 준비 여부(값 0) · 준비됐으면 공개 키
    const me = await callRpc('billing_state', {}, { token, fetch: d.fetch, env, timeoutMs: DB_MS })
    if (!me.ok) {
      if (me.kind === 'not_installed') return fail(res, 200, 'not_ready', { installed: false })
      const e = rpcError(me)
      return fail(res, e === 'session' ? 401 : 403, e === 'session' ? 'session' : 'not_allowed', { installed: true })
    }
    return send(res, 200, {
      ok: true,
      installed: true,
      ready,
      mode: toss.mode || null,
      clientKey: ready ? toss.clientKey : null,
      sdk: TOSS_SDK_URL,
      server: { tossSecret: toss.hasSecret, tossClient: toss.hasClient, sameMode: toss.ok, serverSecret: !!secret, cron: !!cronSecret(env) },
    })
  }

  if (req.method !== 'POST') return fail(res, 405, 'bad_request')
  const body = await readJsonBody(req, 4096)
  if (!body.ok || !body.value || typeof body.value !== 'object') return fail(res, 400, 'bad_request')
  const action = String(body.value.action ?? '')

  if (action === 'renew') {
    const admin = await callRpc('billing_admin', {}, { token, fetch: d.fetch, env, timeoutMs: DB_MS })
    if (!admin.ok && admin.status === 401) return fail(res, 401, 'session')
    if (!admin.ok || admin.body?.role !== 'owner') return fail(res, 403, 'not_allowed')
    if (!ready) return fail(res, 409, 'not_ready')
    const sum = await runRenewals(dd)
    return send(res, sum.ok ? 200 : 500, sum)
  }

  if (action !== 'issue' && action !== 'pay') return fail(res, 400, 'bad_request')
  if (!ready) return fail(res, 409, 'not_ready')

  // 이 사람이 결제할 수 있는가 · 손님 번호 — DB 가 그 사람 로그인으로 판단(구독 고객 · 결제 켜짐)
  const prep = await callRpc('billing_prepare', {}, { token, fetch: d.fetch, env, timeoutMs: DB_MS })
  if (!prep.ok) {
    const e = rpcError(prep)
    return fail(res, e === 'not_allowed' ? 403 : e === 'session' ? 401 : e === 'billing_off' ? 409 : e === 'not_ready' ? 409 : 500, e)
  }
  const userId = String(prep.body?.userId ?? '')
  const customerKey = String(prep.body?.customerKey ?? '')
  if (!userId || !customerKey) return fail(res, 500, 'server_error')

  if (action === 'pay') {
    const r = await chargeOne(userId, 'first', dd)
    return chargeReply(res, r)
  }

  // issue — 토스 창이 successUrl 로 돌려준 authKey · customerKey
  const authKey = typeof body.value.authKey === 'string' ? body.value.authKey.trim() : ''
  const sentKey = typeof body.value.customerKey === 'string' ? body.value.customerKey.trim() : ''
  if (!authKey || authKey.length > 300 || !/^[A-Za-z0-9_=.@:+/-]+$/.test(authKey)) return fail(res, 400, 'bad_request')
  if (sentKey !== customerKey) return fail(res, 403, 'not_allowed') // 남의 손님 번호로 온 인증
  const issued = await issueBillingKey({ authKey, customerKey, secretKey: toss.secretKey, fetch: d.fetch })
  if (!issued.ok) {
    if (issued.kind === 'config') return fail(res, 503, 'not_ready') // 우리 토스 키 문제
    return fail(res, issued.kind === 'unreachable' ? 502 : 400, 'issue_failed')
  }
  const saved = await callRpc(
    'billing_server_card',
    { p_secret: secret, p_user: userId, p_customer_key: customerKey, p_billing_key: issued.billingKey, p_card_label: issued.label },
    { fetch: d.fetch, env, timeoutMs: DB_MS },
  )
  if (!saved.ok) {
    const e = rpcError(saved)
    return fail(res, e === 'not_ready' ? 503 : e === 'not_allowed' ? 409 : 500, e === 'not_ready' || e === 'not_allowed' ? 'not_ready' : 'server_error')
  }
  if (!saved.body?.charge) return send(res, 200, { ok: true, state: 'card_changed', card: issued.label })
  const r = await chargeOne(userId, 'first', dd)
  return chargeReply(res, r, { card: issued.label })
}
