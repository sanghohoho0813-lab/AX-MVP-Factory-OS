/**
 * Growth Connect 서버 어댑터(공통 · 고객사 AX 의 **서버**에서만 쓴다) — 미래AI랩 중앙 성장관리 연결 v1.
 *
 * 지키는 것
 *  1) 설치 키(gxk_…)는 이 서버의 환경변수에만 둔다. 브라우저 번들 · 저장소 · 기록에 넣지 않는다.
 *  2) 사용자 표시(X-Growth-User)는 **서버가 확인한 로그인**에서만 만든다(브라우저가 보낸 사용자 번호 · 헤더를 믿지 않는다).
 *     표시는 회사 번호 + 사용자 번호를 서버 비밀값으로 HMAC 한 가린 값(u-…) — 이메일 · 이름 · 전화 0.
 *  3) 역할은 이 서버가 자기 DB 로 확인한다(대표 · 성장관리 담당자만 중앙에 묻는다 — 직원 · 고객 계정은 부르지 않는다).
 *  4) 중앙이 느리거나 꺼져도 AX 의 핵심 기능은 그대로 — 모든 호출은 시간 한도 안에서 끝나고, 실패하면 던지지 않고 { ok:false, kind:'unavailable' } 를 준다.
 *  5) 응답에 키 · 비밀값을 싣지 않는다. 중앙 오류 원문도 그대로 넘기지 않고 짧은 종류(kind)만.
 *
 * 쓰는 법(예): const growth = createGrowthConnect({ baseUrl, apiKey, userRefSecret })
 *              const me = growth.forViewer({ companyId, userId, role })   // 로그인 · 소속 · 역할은 이 서버가 확인한 값
 *              const r = await me.items()                                  // { ok, data } | { ok:false, kind }
 * 의존성 0(Node 18+ fetch · node:crypto). 프레임워크와 상관없다(express-example.js · next-route-example.js).
 */
import { createHmac, randomUUID } from 'node:crypto'

export const CONTRACT = 'growth-connect/1'
export const CONSENT_VERSION = 'gc-2026-11-30'
/** 중앙이 받는 사용자 표시 모양(글자 · 숫자로 시작 · 8~80자) */
export const USER_REF = /^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$/
/** 중앙에 물을 수 있는 역할 — 나머지(직원 · 고객 계정 · 손님)는 이 어댑터가 부르지 않는다 */
export const ALLOWED_ROLES = new Set(['representative', 'growth_manager'])

const KIND_OF_STATUS = { 400: 'bad_input', 401: 'not_allowed', 403: 'not_allowed', 404: 'not_found', 405: 'bad_input', 413: 'bad_input', 429: 'rate', 503: 'unavailable' }
const KNOWN_CODES = new Set(['not_found', 'not_allowed', 'bad_input', 'limit', 'rate', 'user_required', 'user_not_allowed', 'consent_required', 'consent_version', 'key_superseded', 'not_installed', 'unavailable'])
/** 형식 오류 계열은 하나로(화면은 '다시 확인해 주세요' 하나면 된다) */
const AS_BAD_INPUT = new Set(['too_large', 'bad_json', 'method', 'unknown_op'])
const SCOPES = new Set(['growth_items', 'consultations'])

/** 회사 번호 + 사용자 번호 → 가린 표시(같은 입력이면 늘 같다 · 서버 비밀값 없이는 거꾸로 못 푼다) */
export function userRefFor(secret, companyId, userId) {
  if (typeof secret !== 'string' || secret.length < 24) throw new Error('userRefSecret 는 24자 이상이어야 합니다(서버 환경변수).')
  const c = String(companyId ?? '').trim()
  const u = String(userId ?? '').trim()
  if (!c || !u) throw new Error('회사 번호와 사용자 번호가 필요합니다(서버가 확인한 값).')
  const ref = `u-${createHmac('sha256', secret).update(`${c}\u0000${u}`).digest('hex').slice(0, 40)}`
  if (!USER_REF.test(ref)) throw new Error('user ref shape')
  return ref
}

/**
 * @param {{ baseUrl: string, apiKey: string, userRefSecret: string, timeoutMs?: number, fetch?: typeof fetch, onEvent?: (e:{op:string,kind:string,ms:number})=>void }} opts
 */
export function createGrowthConnect(opts) {
  const baseUrl = String(opts?.baseUrl ?? '').replace(/\/+$/, '')
  const apiKey = String(opts?.apiKey ?? '')
  const secret = String(opts?.userRefSecret ?? '')
  const timeoutMs = Math.min(10_000, Math.max(500, Number(opts?.timeoutMs) || 4_000))
  const f = opts?.fetch ?? globalThis.fetch
  const onEvent = typeof opts?.onEvent === 'function' ? opts.onEvent : () => {}
  // 주소 · 사람 표시 비밀값이 없거나 짧으면 부르지 않는다(예외를 던지지 않고 not_configured — AX 의 다른 기능은 그대로)
  const configured = (/^https:\/\//.test(baseUrl) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseUrl)) && secret.length >= 24
  const keyOk = /^gxk_[0-9a-f]{64}$/.test(apiKey)
  const notConfigured = async () => ({ ok: false, kind: 'not_configured' })

  async function call(op, { method = 'GET', body, query = '', userRef = null, noKey = false } = {}) {
    const started = Date.now()
    if (!configured || (!noKey && !keyOk)) {
      onEvent({ op, kind: 'not_configured', ms: 0 })
      return { ok: false, kind: 'not_configured' }
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const r = await f(`${baseUrl}/api/growth-connect?op=${encodeURIComponent(op)}${query}`, {
        method,
        headers: {
          ...(noKey ? {} : { Authorization: `Bearer ${apiKey}` }),
          ...(userRef ? { 'X-Growth-User': userRef } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          'X-Request-Id': randomUUID(),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      })
      let j = null
      try {
        j = await r.json()
      } catch {
        j = null
      }
      if (r.ok && j && j.ok === true) {
        onEvent({ op, kind: 'ok', ms: Date.now() - started })
        return { ok: true, status: r.status, data: j.data, requestId: typeof j.request_id === 'string' ? j.request_id : null }
      }
      const raw = j && j.error && typeof j.error.code === 'string' ? j.error.code : null
      const code = raw && KNOWN_CODES.has(raw) ? raw : raw && AS_BAD_INPUT.has(raw) ? 'bad_input' : null
      const kind = r.status >= 500 && code !== 'not_installed' ? 'unavailable' : (code ?? KIND_OF_STATUS[r.status] ?? 'unavailable')
      onEvent({ op, kind, ms: Date.now() - started })
      return { ok: false, kind, status: r.status }
    } catch {
      // 시간 초과 · 연결 끊김 — 던지지 않는다(AX 핵심 기능은 그대로)
      onEvent({ op, kind: 'unavailable', ms: Date.now() - started })
      return { ok: false, kind: 'unavailable' }
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    /** 연결 상태(사용자 없이 — 운영 화면 · 상태 점검용) */
    hello: () => call('hello'),
    /**
     * 처음 한 번 — 미래AI랩 담당자가 준 연결 토큰(gxl_…)으로 설치 키를 받는다. 설치 키 없이 부른다.
     * 받은 apiKey 는 이 함수를 부른 서버 코드가 곧바로 비밀 저장소(환경변수)로 옮긴다 — 화면 · 기록 · 저장소에 내보내지 않는다(forBrowser 에 넣지 않는다).
     * representative 는 이 서버가 확인한 대표(resolveViewer 결과 · role 'representative').
     * @param {{ linkToken: string, representative: { companyId: string, userId: string, role: string }, consentScopes?: string[], representativeLabel?: string }} p
     */
    async exchange({ linkToken, representative, consentScopes = ['growth_items', 'consultations'], representativeLabel = '대표' }) {
      if (!configured) return { ok: false, kind: 'not_configured' }
      if (!/^gxl_[0-9a-f]{20,}$/.test(String(linkToken ?? ''))) return { ok: false, kind: 'bad_input' }
      if (!representative || representative.role !== 'representative') return { ok: false, kind: 'not_allowed' }
      const scopes = [...new Set((Array.isArray(consentScopes) ? consentScopes : []).filter((s) => SCOPES.has(s)))]
      if (!scopes.length) return { ok: false, kind: 'bad_input' }
      const r = await call('exchange', {
        method: 'POST',
        noKey: true,
        body: { linkToken, representativeLabel: String(representativeLabel).slice(0, 40), consentScopes: scopes, userRef: userRefFor(secret, representative.companyId, representative.userId), consentVersion: CONSENT_VERSION },
      })
      if (!r.ok) return r
      const key = r.data && typeof r.data.api_key === 'string' ? r.data.api_key : null
      if (!key) return { ok: false, kind: 'unavailable' }
      return { ok: true, apiKey: key, installationId: r.data.installation_id ?? null, scopes: Array.isArray(r.data.scopes) ? r.data.scopes : [] }
    },
    /**
     * 서버가 확인한 사람으로 묻기 — viewer 는 이 서버의 로그인 · 회사 소속 · 역할에서만 만든다(요청 몸 · 헤더 · 쿼리의 값을 쓰지 않는다).
     * @param {{ companyId: string, userId: string, role: string }} viewer
     */
    forViewer(viewer) {
      const allowed = !!viewer && ALLOWED_ROLES.has(String(viewer.role)) && !!viewer.companyId && !!viewer.userId
      if (!allowed || !configured) {
        const no = allowed ? notConfigured : async () => ({ ok: false, kind: 'not_allowed' })
        return { allowed: false, userRef: null, items: no, setState: no, servicePref: no, seen: no, consult: no, consults: no, users: no, invite: no, revokeUser: no, consent: no, revoke: no, rotateKey: no }
      }
      const userRef = userRefFor(secret, viewer.companyId, viewer.userId)
      const as = (op, o = {}) => call(op, { ...o, userRef })
      // 대상 사람도 이 viewer 의 회사로만 표시를 만든다(빈 번호면 부르지 않음 — 예외 0)
      const sameCompany = async (targetUserId, go) => {
        let ref
        try {
          ref = userRefFor(secret, viewer.companyId, targetUserId)
        } catch {
          return { ok: false, kind: 'bad_input' }
        }
        return go(ref)
      }
      return {
        allowed: true,
        userRef,
        items: ({ includeHidden = false } = {}) => as('items', { query: includeHidden ? '&includeHidden=1' : '' }),
        setState: (itemId, state, snoozeDays) => as('item-state', { method: 'POST', body: { itemId, state, ...(snoozeDays != null ? { snoozeDays } : {}) } }),
        servicePref: (serviceId, state, snoozeDays) => as('service-pref', { method: 'POST', body: { serviceId, state, ...(snoozeDays != null ? { snoozeDays } : {}) } }),
        seen: (itemIds) => as('seen', { method: 'POST', body: { itemIds: Array.isArray(itemIds) ? itemIds.slice(0, 50) : [] } }),
        /**
         * 같은 요청을 다시 보내도 한 건 — 요청 번호(requestId)를 사람마다 묶어 중앙 번호로 바꾼다(없으면 새로).
         * 화면이 고른 번호가 다른 사람의 번호와 같아도 서로 겹치지 않는다(중앙 번호 = 사람 표시 + 요청 번호의 HMAC).
         */
        consult: ({ topics, message, itemId, idempotencyKey }) => {
          const rid = /^[A-Za-z0-9:_-]{8,80}$/.test(String(idempotencyKey ?? '')) ? String(idempotencyKey) : randomUUID()
          const key = `ax:${createHmac('sha256', secret).update(`consult\u0000${userRef}\u0000${rid}`).digest('hex').slice(0, 40)}`
          return as('consult', { method: 'POST', body: { topics, message, idempotencyKey: key, ...(itemId ? { itemId } : {}) } })
        },
        consults: () => as('consults'),
        users: () => as('users'),
        /** 대표만 · 같은 회사 사람만(회사는 이 viewer 의 회사로 고정 — 다른 회사 사람 표시를 만들 길이 없다) */
        invite: (targetUserId) => sameCompany(targetUserId, (ref) => as('user', { method: 'POST', body: { action: 'invite', targetUserRef: ref } })),
        revokeUser: (targetUserId) => sameCompany(targetUserId, (ref) => as('user', { method: 'POST', body: { action: 'revoke', targetUserRef: ref } })),
        /** 본인 동의(이 viewer 본인 · 지금 판) */
        consent: (scopes = ['growth_items', 'consultations']) => as('user', { method: 'POST', body: { action: 'consent', consentVersion: CONSENT_VERSION, scopes: scopes.filter((s) => SCOPES.has(s)) } }),
        /** 본인 스스로 거두기 */
        revoke: () => as('user', { method: 'POST', body: { action: 'revoke' } }),
        /**
         * 대표만 · 새 키는 응답에 한 번만 — 받은 즉시 이 서버의 비밀 저장소로 옮기고(60분 안) 기록에 남기지 않는다.
         * 새 키는 data 밖(apiKey)으로만 준다 — forBrowser 에 넣어도 화면으로 가지 않는다.
         */
        rotateKey: async () => {
          const r = await as('rotate-key', { method: 'POST', body: {} })
          if (!r.ok) return r
          const key = r.data && typeof r.data.api_key === 'string' ? r.data.api_key : null
          if (!key) return { ok: false, kind: 'unavailable' }
          return { ok: true, apiKey: key, expiresAt: r.data.expires_at ?? null, oldKeyValidUntil: r.data.old_key_valid_until ?? null, data: { rotated: true } }
        },
      }
    },
  }
}

/**
 * 여러 회사가 쓰는 AX(다기업) — 회사마다 설치 키가 따로다(미래AI랩이 회사마다 연결을 만들고, 그 회사 대표가 동의해 받은 키).
 *  - 키는 이 서버의 비밀 저장소에서 '서버가 확인한 회사 번호(viewer.companyId)' 로만 찾는다(keyFor). 화면이 키 · 회사를 고르는 칸은 없다.
 *  - 한 키를 여러 회사에 함께 쓰지 않는다 — 중앙은 키로 회사를 정하므로, 함께 쓰면 다른 회사 항목이 섞인다.
 *  - 사람 표시는 회사 번호 + 사용자 번호로 만들어, 같은 사람이 두 회사에 속해도 회사마다 다른 표시(다른 회사 권한이 따라가지 않음).
 *  - 그 회사 키가 없으면(아직 연결 전) 부르지 않고 not_configured — 다른 회사 키로 대신하지 않는다.
 * @param {{ baseUrl: string, userRefSecret: string, keyFor: (companyId: string) => (string | null | Promise<string | null>), timeoutMs?: number, fetch?: typeof fetch, onEvent?: Function }} opts
 */
export function createGrowthConnectForCompanies(opts) {
  const keyFor = typeof opts?.keyFor === 'function' ? opts.keyFor : async () => null
  const no = (kind) => async () => ({ ok: false, kind })
  const blocked = (kind) => ({ allowed: false, userRef: null, items: no(kind), setState: no(kind), servicePref: no(kind), seen: no(kind), consult: no(kind), consults: no(kind),
    users: no(kind), invite: no(kind), revokeUser: no(kind), consent: no(kind), revoke: no(kind), rotateKey: no(kind) })
  return {
    /** 처음 연결(그 회사 대표 · 연결 토큰) — 받은 키는 호출한 서버 코드가 그 회사 번호로 비밀 저장소에 넣는다 */
    exchange: (p) => createGrowthConnect({ ...opts, apiKey: '' }).exchange(p),
    /** 서버가 확인한 사람으로 — 그 사람 회사의 키로만 부른다 */
    async forViewer(viewer) {
      if (!viewer || !ALLOWED_ROLES.has(String(viewer.role)) || !viewer.companyId || !viewer.userId) return blocked('not_allowed')
      let key = null
      try {
        key = await keyFor(String(viewer.companyId))
      } catch {
        key = null
      }
      if (typeof key !== 'string' || !/^gxk_[0-9a-f]{64}$/.test(key)) return blocked('not_configured')
      return createGrowthConnect({ ...opts, apiKey: key }).forViewer(viewer)
    },
  }
}

/** 화면으로 보내지 않는 칸 — 설치 키 · 연결 번호 · 사람 표시(가린 값이라도 브라우저가 중앙을 직접 부르는 데 쓰일 수 있다) */
const NEVER_TO_BROWSER = new Set(['api_key', 'apiKey', 'installation_id', 'user_ref', 'userRef', 'request_id', 'requestId', 'targetUserRef'])
function strip(v, depth = 0) {
  if (depth > 8) return null
  if (Array.isArray(v)) return v.map((x) => strip(x, depth + 1))
  if (v && typeof v === 'object') {
    const out = {}
    for (const [k, x] of Object.entries(v)) if (!NEVER_TO_BROWSER.has(k)) out[k] = strip(x, depth + 1)
    return out
  }
  if (typeof v === 'string' && /^gx[kl]_[0-9a-f]{20,}$/.test(v)) return null
  return v
}

/**
 * 브라우저로 보낼 때 쓰는 모양 — 중앙이 준 것 가운데 화면에 필요한 칸만(키 · 연결 번호 · 사람 표시 · 요청 번호 0).
 * 담당자 목록(users)의 사람 표시는 빠진다 — 화면에 이름을 보이려면 이 서버에서 자기 사용자 목록으로 맞춰(userRefFor) 이름을 붙인다.
 */
export function forBrowser(result) {
  if (!result?.ok) return { ok: false, unavailable: result?.kind === 'unavailable' || result?.kind === 'not_configured', kind: result?.kind ?? 'unavailable' }
  return { ok: true, data: strip(result.data) }
}
