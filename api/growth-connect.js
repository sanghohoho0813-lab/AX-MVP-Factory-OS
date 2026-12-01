/**
 * 중앙 성장관리 Growth Connect v1 — 고객사 AX 설치가 부르는 서버 함수(G6-5).
 *
 * 고객사 AX 는 이 주소만 안다. 중앙 DB 주소 · 관리자 키 · 기업마당 키 · service_role 은 AX 에 가지 않는다.
 * 설치 키(gxk_…)는 AX 의 서버(백엔드)에만 둔다 — 브라우저 번들에 넣지 않는다(docs/GROWTH_CONNECT_API.md).
 *
 *  POST ?op=exchange   {linkToken, representativeLabel, consentScopes[], userRef, consentVersion}  — 일회성 연결 토큰 → 설치 키(한 번만 · 예전 키 · 사용자 거둠)
 *  GET  ?op=hello                                       (Bearer gxk_…)  — 연결 확인(회사 이름 · 범위 · 환경 · 키 끝나는 날 · 사용자 상태)
 *  GET  ?op=items[&includeHidden=1]                     (Bearer gxk_… + X-Growth-User)  — 성장 항목(보여도 되는 것만 · 계정마다 seen)
 *  POST ?op=item-state {itemId, state, snoozeDays?}     — 확인 · 관심 · 상담 · 보류 · 숨김 · 이미 신청 · 전문가와 확인함 · 해당 없음 · 완료 · 되살리기
 *  POST ?op=service-pref {serviceId, state, snoozeDays?} — 서비스 전체 숨김 · 기간 보류 · 되살리기(법정 의무는 못 숨김)
 *  POST ?op=seen       {itemIds[]}                      — 이 사용자가 화면에서 본 항목(계정마다)
 *  POST ?op=consult    {topics[], message, idempotencyKey, itemId?, requesterLabel?} — 통합 상담(같은 번호면 한 건)
 *  GET  ?op=consults                                                     — 상담 단계 · 공개 문구(내 것 표시)
 *  GET  ?op=users · POST ?op=user {action, targetUserRef?, consentVersion?, scopes?} — 대표가 담당자 초대 · 동의 · 철회
 *  POST ?op=rotate-key                                  — 대표만 · 새 설치 키(한 번만) · 지금 키는 60분 뒤 끝(그동안 읽기만 — 모든 쓰기 403 key_superseded · DB 함수가 막는다)
 *
 * 사용자 확인(0038): 설치 키는 '어느 회사의 AX' 만 알려 준다. AX 서버가 로그인 · 회사 소속 · 역할을 확인한 뒤
 * 가린 사용자 표시(X-Growth-User · 이메일 · 이름 0)를 붙인다. 등록된 대표 · 승인된 성장관리 담당자 · 지금 동의 판만 열린다.
 *
 * 응답: { ok: true, api_version, request_id, data } · { ok: false, api_version, request_id, error: { code, message } }
 * 틀린 키 · 남의 회사 · 해제 · 멈춤은 모두 같은 'not_found'(있는지조차 알리지 않는다).
 */
import { bearerOf, callRpc, readJsonBody } from './_growth/supa.js'

export const API_VERSION = 'growth-connect/1'
export const BODY_MAX = 8192
const MESSAGES = {
  not_found: '연결을 찾지 못했습니다. 연결 키를 확인하거나 담당자에게 새 연결을 요청해 주세요.',
  not_allowed: '이 연결에 동의되지 않은 범위입니다.',
  bad_input: '보낸 값이 형식에 맞지 않습니다.',
  limit: '오늘 요청 한도를 넘었습니다. 내일 다시 시도해 주세요.',
  rate: '요청이 너무 잦습니다. 잠시 뒤 다시 시도해 주세요.',
  too_large: '보낸 내용이 너무 큽니다.',
  bad_json: '보낸 내용을 읽지 못했습니다(JSON).',
  method: '이 방법으로는 부를 수 없습니다.',
  unknown_op: '모르는 요청입니다.',
  not_installed: '성장관리 연결이 아직 켜지지 않았습니다.',
  unavailable: '잠시 연결이 원활하지 않습니다. 잠시 뒤 다시 시도해 주세요.',
  user_required: '사용자 확인이 필요합니다(X-Growth-User). AX 서버가 로그인한 사용자를 확인한 뒤 붙여 주세요.',
  user_not_allowed: '이 사용자는 성장관리를 볼 수 없습니다 — 대표님 또는 대표님이 승인한 성장관리 담당자만 볼 수 있어요.',
  consent_required: '동의가 필요합니다 — 지금 동의 판에 동의한 뒤 다시 시도해 주세요.',
  consent_version: '동의 판이 바뀌었습니다 — 지금 판으로 다시 보내 주세요.',
  key_superseded: '이 키는 이미 새 키로 바뀌었습니다 — 60분 동안 읽기만 됩니다. 상태 바꾸기 · 숨김 · 열람 기록 · 상담 · 사용자 관리 · 키 바꾸기는 새 키로 해 주세요.',
}
const STATUS = {
  not_found: 404, not_allowed: 403, bad_input: 400, limit: 429, rate: 429, too_large: 413, bad_json: 400, method: 405, unknown_op: 404, not_installed: 503, unavailable: 503,
  user_required: 403, user_not_allowed: 403, consent_required: 403, consent_version: 400, key_superseded: 403,
}

const OPS = {
  exchange: { method: 'POST', key: false },
  hello: { method: 'GET', key: true },
  items: { method: 'GET', key: true },
  'item-state': { method: 'POST', key: true },
  consult: { method: 'POST', key: true },
  consults: { method: 'GET', key: true },
  'service-pref': { method: 'POST', key: true },
  seen: { method: 'POST', key: true },
  users: { method: 'GET', key: true },
  user: { method: 'POST', key: true },
  'rotate-key': { method: 'POST', key: true },
}

/** 가린 사용자 표시 — 글자 · 숫자로 시작 · 8~80자 · 이메일(@) 같은 개인정보 모양은 받지 않는다 */
export const USER_REF = /^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$/
export function userRefOf(req) {
  const v = String(req?.headers?.['x-growth-user'] ?? '').trim()
  if (!v) return { ok: true, ref: null }
  return USER_REF.test(v) ? { ok: true, ref: v } : { ok: false, ref: null }
}

// 짧은 시간 되풀이 막기(인스턴스마다 · 보조 장치) — 진짜 하루 한도는 DB 가 센다(설치 · 범위마다 3,000번 · 상담 24시간 30건)
const WINDOW_MS = 60_000
const PER_WINDOW = 120
const hits = new Map()
export function __resetConnectState() {
  hits.clear()
}
function tooMany(id, now) {
  const h = hits.get(id)
  if (!h || now - h.at > WINDOW_MS) {
    hits.set(id, { at: now, n: 1 })
    if (hits.size > 5000) hits.clear()
    return false
  }
  h.n += 1
  return h.n > PER_WINDOW
}

function clientIp(req) {
  const xf = String(req?.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim()
  return xf || String(req?.socket?.remoteAddress ?? 'unknown')
}

function newRequestId(req) {
  const given = String(req?.headers?.['x-request-id'] ?? '').trim()
  if (/^[A-Za-z0-9-]{8,60}$/.test(given)) return given
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')

/** 몸 → DB 함수 인자. 형식이 틀리면 null(DB 에 보내지 않는다). user = 가린 사용자 표시(없으면 null — 예전 설치만 통과) */
export function argsFor(op, key, body, query, user = null) {
  const days = () => (body.snoozeDays == null ? null : Number(body.snoozeDays))
  switch (op) {
    case 'exchange': {
      const t = str(body.linkToken, 120)
      const scopes = Array.isArray(body.consentScopes) ? body.consentScopes.filter((x) => typeof x === 'string').slice(0, 4) : null
      if (!/^gxl_[0-9a-f]{64}$/.test(t) || !scopes || scopes.length === 0) return null
      const base = { p_link_token: t, p_representative_label: str(body.representativeLabel, 40), p_consent_scopes: scopes }
      if (body.userRef == null) return base
      const ref = str(body.userRef, 80)
      if (!USER_REF.test(ref)) return null
      return { ...base, p_user_ref: ref, p_consent_version: str(body.consentVersion, 40) }
    }
    case 'hello':
      return { p_key: key, p_user_ref: user }
    case 'consults':
      return { p_key: key, p_user_ref: user }
    case 'items':
      return { p_key: key, p_user_ref: user, p_include_hidden: query.get('includeHidden') === '1' }
    case 'item-state': {
      const state = str(body.state, 30)
      if (!UUID.test(String(body.itemId ?? '')) || !/^[a-z_]{3,30}$/.test(state)) return null
      const d = days()
      if (d != null && !Number.isInteger(d)) return null
      return { p_key: key, p_user_ref: user, p_item_id: body.itemId, p_state: state, p_snooze_days: d, p_actor_ref: str(body.actorRef, 80) }
    }
    case 'service-pref': {
      const sid = str(body.serviceId, 10)
      const state = str(body.state, 20)
      const d = days()
      if (!/^[A-Z]{2,5}[0-9]{2}$/.test(sid) || !['hidden', 'snoozed', 'restore'].includes(state) || (d != null && !Number.isInteger(d))) return null
      return { p_key: key, p_user_ref: user, p_service_id: sid, p_state: state, p_days: d }
    }
    case 'seen': {
      const ids = Array.isArray(body.itemIds) ? body.itemIds.filter((x) => typeof x === 'string' && UUID.test(x)) : null
      if (!ids || ids.length === 0 || ids.length > 50 || ids.length !== body.itemIds.length) return null
      return { p_key: key, p_user_ref: user, p_item_ids: ids }
    }
    case 'consult': {
      const topics = Array.isArray(body.topics) ? body.topics.filter((x) => typeof x === 'string').slice(0, 10) : null
      const idem = str(body.idempotencyKey, 80)
      if (!topics || topics.length === 0 || !/^[A-Za-z0-9:_-]{8,80}$/.test(idem)) return null
      if (body.itemId != null && !UUID.test(String(body.itemId))) return null
      return {
        p_key: key,
        p_user_ref: user,
        p_topics: topics,
        p_message: str(body.message, 1000),
        p_idempotency_key: idem,
        p_item_id: body.itemId ?? null,
        p_requester_label: str(body.requesterLabel, 40),
      }
    }
    case 'users':
      return { p_key: key, p_user_ref: user, p_action: 'list' }
    case 'user': {
      const action = str(body.action, 10)
      if (!['invite', 'consent', 'revoke'].includes(action)) return null
      const target = body.targetUserRef == null ? null : str(body.targetUserRef, 80)
      if (target != null && !USER_REF.test(target)) return null
      const scopes = body.scopes == null ? null : Array.isArray(body.scopes) ? body.scopes.filter((x) => typeof x === 'string').slice(0, 4) : undefined
      if (scopes === undefined) return null
      return { p_key: key, p_user_ref: user, p_action: action, p_target_ref: target, p_consent_version: body.consentVersion == null ? null : str(body.consentVersion, 40), p_scopes: scopes }
    }
    case 'rotate-key':
      return { p_key: key, p_user_ref: user }
    default:
      return null
  }
}

const RPC = {
  hello: 'growth_connect_hello_v2',
  items: 'growth_connect_items_v2',
  'item-state': 'growth_connect_set_state_v2',
  'service-pref': 'growth_connect_service_pref',
  seen: 'growth_connect_seen',
  consult: 'growth_connect_consult_v2',
  consults: 'growth_connect_consults_v2',
  users: 'growth_connect_users',
  user: 'growth_connect_users',
  'rotate-key': 'growth_connect_rotate_key',
}
/** 연결 교환 — 사용자 표시를 보냈으면 2단계(대표 등록 · 동의 판), 아니면 예전 함수(사용자 인증 설치는 DB 가 user_required 로 막는다) */
const rpcFor = (op, args) => (op === 'exchange' ? (args.p_user_ref ? 'growth_connect_exchange_v2' : 'growth_connect_exchange') : RPC[op])

/** DB 오류 종류 → API 오류(원문 0) */
function apiError(kind) {
  if (kind === 'not_found' || kind === 'not_allowed' || kind === 'bad_input' || kind === 'limit' || kind === 'not_installed') return kind
  if (kind === 'user_required' || kind === 'user_not_allowed' || kind === 'consent_required' || kind === 'consent_version' || kind === 'key_superseded') return kind
  if (kind === 'conflict') return 'bad_input'
  return 'unavailable'
}

export default async function handler(req, res, deps = {}) {
  const env = deps.env ?? process.env
  const f = deps.fetch ?? globalThis.fetch
  const now = (deps.now ?? (() => Date.now()))()
  const requestId = newRequestId(req)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Request-Id', requestId)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const fail = (code) => res.status(STATUS[code] ?? 500).json({ ok: false, api_version: API_VERSION, request_id: requestId, error: { code, message: MESSAGES[code] ?? MESSAGES.unavailable } })

  const url = new URL(req.url || '/', 'http://localhost')
  const op = url.searchParams.get('op') ?? ''
  const spec = OPS[op]
  if (!spec) return fail('unknown_op')
  if (req.method !== spec.method) {
    res.setHeader('Allow', spec.method)
    return fail('method')
  }
  const key = spec.key ? bearerOf(req) : ''
  if (spec.key && !/^gxk_[0-9a-f]{64}$/.test(key)) return fail('not_found')
  if (tooMany(spec.key ? `k:${key.slice(0, 20)}` : `ip:${clientIp(req)}`, now)) return fail('rate')

  let body = {}
  if (spec.method === 'POST') {
    const b = await readJsonBody(req, BODY_MAX)
    if (!b.ok) return fail(b.error)
    body = b.value && typeof b.value === 'object' && !Array.isArray(b.value) ? b.value : {}
  }
  const user = userRefOf(req)
  if (!user.ok) return fail('bad_input')
  const args = argsFor(op, key, body, url.searchParams, user.ref)
  if (!args) return fail(op === 'exchange' ? 'not_found' : 'bad_input')

  const r = await callRpc(rpcFor(op, args), args, { fetch: f, env })
  if (!r.ok) return fail(r.kind === 'no_config' ? 'unavailable' : apiError(r.kind))
  return res.status(op === 'consult' && r.body?.created ? 201 : 200).json({ ok: true, api_version: API_VERSION, request_id: requestId, data: r.body })
}
