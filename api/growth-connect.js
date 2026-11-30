/**
 * 중앙 성장관리 Growth Connect v1 — 고객사 AX 설치가 부르는 서버 함수(G6-5).
 *
 * 고객사 AX 는 이 주소만 안다. 중앙 DB 주소 · 관리자 키 · 기업마당 키 · service_role 은 AX 에 가지 않는다.
 * 설치 키(gxk_…)는 AX 의 서버(백엔드)에만 둔다 — 브라우저 번들에 넣지 않는다(docs/GROWTH_CONNECT_API.md).
 *
 *  POST ?op=exchange   {linkToken, representativeLabel, consentScopes[]}  — 일회성 연결 토큰 → 설치 키(한 번만 · 예전 키 거둠)
 *  GET  ?op=hello                                       (Bearer gxk_…)  — 연결 확인(회사 이름 · 범위 · 환경)
 *  GET  ?op=items[&includeHidden=1]                     (Bearer gxk_…)  — 성장 항목(보여도 되는 것만)
 *  POST ?op=item-state {itemId, state, snoozeDays?, actorRef?}          — 확인 · 관심 · 보류 · 숨김 · 이미 적용 · 해당 없음 · 복원
 *  POST ?op=consult    {topics[], message, idempotencyKey, itemId?, requesterLabel?} — 통합 상담(같은 번호면 한 건)
 *  GET  ?op=consults                                                     — 상담 단계 · 공개 문구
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
}
const STATUS = { not_found: 404, not_allowed: 403, bad_input: 400, limit: 429, rate: 429, too_large: 413, bad_json: 400, method: 405, unknown_op: 404, not_installed: 503, unavailable: 503 }

const OPS = {
  exchange: { method: 'POST', key: false },
  hello: { method: 'GET', key: true },
  items: { method: 'GET', key: true },
  'item-state': { method: 'POST', key: true },
  consult: { method: 'POST', key: true },
  consults: { method: 'GET', key: true },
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

/** 몸 → DB 함수 인자. 형식이 틀리면 null(DB 에 보내지 않는다) */
export function argsFor(op, key, body, query) {
  switch (op) {
    case 'exchange': {
      const t = str(body.linkToken, 120)
      const scopes = Array.isArray(body.consentScopes) ? body.consentScopes.filter((x) => typeof x === 'string').slice(0, 4) : null
      if (!/^gxl_[0-9a-f]{64}$/.test(t) || !scopes || scopes.length === 0) return null
      return { p_link_token: t, p_representative_label: str(body.representativeLabel, 40), p_consent_scopes: scopes }
    }
    case 'hello':
    case 'consults':
      return { p_key: key }
    case 'items':
      return { p_key: key, p_include_hidden: query.get('includeHidden') === '1' }
    case 'item-state': {
      const state = str(body.state, 30)
      if (!UUID.test(String(body.itemId ?? '')) || !/^[a-z_]{3,30}$/.test(state)) return null
      const days = body.snoozeDays == null ? null : Number(body.snoozeDays)
      if (days != null && !Number.isInteger(days)) return null
      return { p_key: key, p_item_id: body.itemId, p_state: state, p_snooze_days: days, p_actor_ref: str(body.actorRef, 80) }
    }
    case 'consult': {
      const topics = Array.isArray(body.topics) ? body.topics.filter((x) => typeof x === 'string').slice(0, 10) : null
      const idem = str(body.idempotencyKey, 80)
      if (!topics || topics.length === 0 || !/^[A-Za-z0-9:_-]{8,80}$/.test(idem)) return null
      if (body.itemId != null && !UUID.test(String(body.itemId))) return null
      return {
        p_key: key,
        p_topics: topics,
        p_message: str(body.message, 1000),
        p_idempotency_key: idem,
        p_item_id: body.itemId ?? null,
        p_requester_label: str(body.requesterLabel, 40),
      }
    }
    default:
      return null
  }
}

const RPC = {
  exchange: 'growth_connect_exchange',
  hello: 'growth_connect_hello',
  items: 'growth_connect_items',
  'item-state': 'growth_connect_set_state',
  consult: 'growth_connect_consult',
  consults: 'growth_connect_consults',
}

/** DB 오류 종류 → API 오류(원문 0) */
function apiError(kind) {
  if (kind === 'not_found' || kind === 'not_allowed' || kind === 'bad_input' || kind === 'limit' || kind === 'not_installed') return kind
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
  const args = argsFor(op, key, body, url.searchParams)
  if (!args) return fail(op === 'exchange' ? 'not_found' : 'bad_input')

  const r = await callRpc(RPC[op], args, { fetch: f, env })
  if (!r.ok) return fail(r.kind === 'no_config' ? 'unavailable' : apiError(r.kind))
  return res.status(op === 'consult' && r.body?.created ? 201 : 200).json({ ok: true, api_version: API_VERSION, request_id: requestId, data: r.body })
}
