/**
 * 중앙 성장관리 성장관리 서버 — DB 함수 부르기(anon 키 + 그 사람 로그인 또는 anon 그대로).
 *
 *  - service_role 키는 쓰지 않는다. 서버 비밀값(수집기) · 설치 키(AX)는 함수 인자로만 보내고, DB 가 해시로 맞춘다.
 *  - 오류는 PostgREST 코드로 나눈다 — 함수 없음(0037 전) · 권한 없음 · 꺼짐 · 닿지 못함. 원문 글은 밖으로 내보내지 않는다.
 */

const SUPA_URL_NAMES = ['SUPABASE_URL', 'VITE_SUPABASE_URL']
const SUPA_ANON_NAMES = ['SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY']

export function envAny(names, env = process.env) {
  for (const n of names) {
    const v = env[n]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

export function supaConfig(env = process.env) {
  return { base: envAny(SUPA_URL_NAMES, env).replace(/\/+$/, ''), anon: envAny(SUPA_ANON_NAMES, env) }
}

/** 오류 몸 → 짧은 종류(원문 0) */
export function rpcErrorKind(status, body) {
  const code = body && typeof body === 'object' ? String(body.code ?? '') : ''
  const msg = body && typeof body === 'object' ? String(body.message ?? '') : ''
  if (status === 0) return 'unreachable'
  // 코드가 먼저(PostgREST 가 함수 안 오류를 어떤 상태 번호로 내든)
  if (code === 'P0002') return 'not_found'
  if (code === '55000') return 'disabled'
  if (code === '53400') return 'limit'
  if (code === 'PGRST202' || code === '42883') return 'not_installed'
  // 되돌리기(rollback_0037)로 실행 권한을 거둔 때 — '동의 범위 아님' 과 섞지 않는다
  if (code === '42501' && /^permission denied for (function|table|schema)/i.test(msg)) return 'not_installed'
  // 0038 사용자 확인 — DB 가 정해 둔 짧은 이름만(원문 그대로 내보내지 않는다)
  if (code === '42501' && /^(user_required|user_not_allowed|consent_required|key_superseded)$/.test(msg)) return msg
  if (code === '22023' && msg === 'consent_version') return 'consent_version'
  if (code === '42501' || status === 401 || status === 403) return 'not_allowed'
  if (status === 404) return 'not_installed'
  if (code === '22023' || code === '23514' || code === '22P02' || code === '22P05' || code === '22021') return 'bad_input'
  if (code === '40001') return 'conflict'
  return 'db_error'
}

/**
 * 함수 하나 부르기 — { ok, status, body, kind }
 * token 이 없으면 anon 으로(설치 키 · 수집 비밀값은 인자로 · DB 가 확인).
 */
export async function callRpc(name, args, { token = '', fetch: f = globalThis.fetch, env = process.env, timeoutMs = 8000 } = {}) {
  const { base, anon } = supaConfig(env)
  if (!base || !anon) return { ok: false, status: 0, body: null, kind: 'no_config' }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const r = await f(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: anon, Authorization: `Bearer ${token || anon}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(args ?? {}),
      signal: ctrl.signal,
    })
    let body = null
    try {
      body = await r.json()
    } catch {
      body = null
    }
    if (r.ok) return { ok: true, status: r.status, body, kind: 'ok' }
    return { ok: false, status: r.status, body, kind: rpcErrorKind(r.status, body) }
  } catch {
    return { ok: false, status: 0, body: null, kind: 'unreachable' }
  } finally {
    clearTimeout(timer)
  }
}

/** 같은 길이로 비교(비밀값) */
export function sameSecret(a, b) {
  const x = String(a ?? '')
  const y = String(b ?? '')
  if (!x || !y) return false
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i % x.length) || 0) ^ (y.charCodeAt(i % y.length) || 0)
  return diff === 0
}

/** 요청의 'Authorization: Bearer …' 값 */
export function bearerOf(req) {
  const h = req?.headers?.authorization ?? req?.headers?.Authorization ?? ''
  const m = /^Bearer\s+(.+)$/i.exec(String(h).trim())
  return m ? m[1].trim() : ''
}

export async function readJsonBody(req, max = 16_384) {
  if (req.body && typeof req.body === 'object') {
    const s = JSON.stringify(req.body)
    if (s.length > max) return { ok: false, error: 'too_large' }
    return { ok: true, value: req.body }
  }
  if (typeof req.body === 'string') {
    if (req.body.length > max) return { ok: false, error: 'too_large' }
    try {
      return { ok: true, value: req.body ? JSON.parse(req.body) : {} }
    } catch {
      return { ok: false, error: 'bad_json' }
    }
  }
  if (typeof req.on !== 'function') return { ok: true, value: {} }
  return new Promise((resolve) => {
    let size = 0
    const chunks = []
    let done = false
    req.on('data', (c) => {
      if (done) return
      size += c.length
      if (size > max) {
        done = true
        resolve({ ok: false, error: 'too_large' })
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      if (done) return
      done = true
      const s = Buffer.concat(chunks).toString('utf8')
      try {
        resolve({ ok: true, value: s ? JSON.parse(s) : {} })
      } catch {
        resolve({ ok: false, error: 'bad_json' })
      }
    })
    req.on('error', () => {
      if (!done) {
        done = true
        resolve({ ok: false, error: 'bad_json' })
      }
    })
  })
}
