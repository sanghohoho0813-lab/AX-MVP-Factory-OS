/**
 * 중앙 공고 수집 — 서버 함수(G6-4 · 기본 꺼짐).
 *
 * 켜지는 조건(셋 다): 서버 환경변수 GROWTH_COLLECT_SECRET(24자 이상) · 기업마당 키 · DB growth_collect_config.enabled = true(대표가 SQL 로).
 * 하나라도 없으면 아무것도 받지 않고 '꺼짐' 을 알린다. 예약(cron)은 vercel.json 에 넣지 않았다 — 켜는 것은 대표 승인 뒤(docs/GROWTH_DATA_PIPELINE.md).
 *
 *  GET  ?status=1                — 서버 설정이 갖춰졌는지(값 0) · 성장관리 권한(can_manage_growth_network) 로그인만
 *  GET  (Authorization: Bearer CRON_SECRET) — 예약 수집(열쇠 = KST 날짜 + 시 → 같은 시각에 두 번 와도 한 번)
 *  POST {requestId} (로그인)      — 대표 '지금 새로 받기'(열쇠 = 요청 번호 · 3분 안 다시 누름은 막음)
 *
 * 비밀값 · 키는 응답 · 기록에 싣지 않는다. service_role 0 — DB 는 비밀값 해시로 수집 함수 세 개만 열어 준다.
 */
import { bizinfoKey, fetchBizinfoPage } from './_growth/bizinfo.js'
import { FINISH_RESERVE_MS, cleanRequestId, kstStamp, runCollect } from './_growth/collect.js'
import { bearerOf, callRpc, readJsonBody, sameSecret, supaConfig } from './_growth/supa.js'

export const MANUAL_COOLDOWN_MS = 3 * 60_000

function collectSecret(env = process.env) {
  const v = env.GROWTH_COLLECT_SECRET
  return typeof v === 'string' && v.trim().length >= 24 ? v.trim() : ''
}

function cronSecret(env = process.env) {
  const v = env.CRON_SECRET
  return typeof v === 'string' && v.trim().length >= 16 ? v.trim() : ''
}

function pageConfig(env = process.env) {
  const paged = env.GROWTH_COLLECT_PAGED === '1'
  const size = Math.min(1000, Math.max(50, Number(env.GROWTH_COLLECT_PAGE_SIZE) || (paged ? 200 : 1000)))
  const maxPages = paged ? Math.min(20, Math.max(1, Number(env.GROWTH_COLLECT_MAX_PAGES) || 10)) : 1
  return { paged, size, maxPages }
}

function send(res, status, body) {
  res.setHeader('Cache-Control', 'no-store')
  res.status(status).json(body)
}

/** 로그인한 사람이 성장관리 권한자인가 — DB 가 판단(growth_admin) */
async function isGrowthAdmin(token, deps) {
  if (!token) return false
  const r = await callRpc('growth_admin', {}, { token, fetch: deps.fetch, env: deps.env })
  return r.ok && r.body === true
}

export default async function handler(req, res, deps = {}) {
  const env = deps.env ?? process.env
  const d = { fetch: deps.fetch ?? globalThis.fetch, env, now: deps.now ?? (() => Date.now()), sleep: deps.sleep }
  const url = new URL(req.url || '/', 'http://localhost')
  const secret = collectSecret(env)
  const key = bizinfoKey(env)
  const { base, anon } = supaConfig(env)
  const token = bearerOf(req)

  if (req.method === 'GET' && url.searchParams.get('status')) {
    if (!(await isGrowthAdmin(token, d))) return send(res, 403, { error: 'not_allowed' })
    return send(res, 200, { secret: !!secret, bizinfoKey: !!key, supabase: !!(base && anon), cron: !!cronSecret(env), paged: pageConfig(env).paged })
  }

  let trigger
  let idem
  if (req.method === 'GET') {
    const cs = cronSecret(env)
    if (!cs || !sameSecret(token, cs)) return send(res, 401, { error: 'not_allowed' })
    const k = kstStamp(d.now())
    trigger = 'cron'
    idem = `cron:${k.day}:${k.hour}`
  } else if (req.method === 'POST') {
    const body = await readJsonBody(req, 2048)
    if (!body.ok) return send(res, 400, { error: body.error })
    if (!(await isGrowthAdmin(token, d))) return send(res, 403, { error: 'not_allowed' })
    const rid = cleanRequestId(body.value?.requestId)
    if (!rid) return send(res, 400, { error: 'bad_request_id' })
    // 3분 안 다시 누름 막기(기업마당에 같은 요청을 되풀이하지 않는다)
    const st = await callRpc('growth_collect_status', {}, { token, fetch: d.fetch, env })
    const lastAt = st.ok ? Date.parse(st.body?.last_run?.started_at ?? '') : NaN
    if (Number.isFinite(lastAt) && d.now() - lastAt < MANUAL_COOLDOWN_MS) return send(res, 429, { error: 'too_soon' })
    trigger = 'manual'
    idem = `manual:${rid}`
  } else {
    res.setHeader('Allow', 'GET, POST')
    return send(res, 405, { error: 'method' })
  }

  if (!secret || !key || !base || !anon) {
    return send(res, 503, { error: 'off', missing: { secret: !secret, bizinfoKey: !key, supabase: !(base && anon) } })
  }

  const pc = pageConfig(env)
  const rpc = (name, args, o = {}) => callRpc(name, { p_secret: secret, ...args }, { fetch: d.fetch, env, timeoutMs: o.timeoutMs ?? 15_000 })
  // 서버 함수 한도(60초) 안에서 끝내기 — 수집 전체(받기 · 넣기 · 나눠 넣기 · 끝내기)가 시작부터 55초 안.
  // 받기 · 넣기는 끝내기 몫(6초)을 남기고 멈추고, 기업마당 한 쪽 받기도 그 시각을 넘지 않는다
  const deadline = d.now() + 55_000
  const workUntil = deadline - FINISH_RESERVE_MS
  const fetchPage = (pageIndex) =>
    fetchBizinfoPage({ fetch: d.fetch, sleep: d.sleep, key, pageSize: pc.size, pageIndex, paged: pc.paged, deadline: workUntil, now: d.now })
  const out = await runCollect({ rpc, fetchPage, trigger, idempotencyKey: idem, pageSize: pc.size, maxPages: pc.maxPages, deadline, now: d.now })

  if (out.state === 'disabled') return send(res, 503, { error: 'off', missing: { enabled: true } })
  if (out.state === 'not_allowed') return send(res, 503, { error: 'off', missing: { secretMatch: true } })
  if (out.state === 'not_installed') return send(res, 503, { error: 'not_installed' })
  if (out.state === 'locked') return send(res, 409, { error: 'locked' })
  if (out.state === 'already') return send(res, 200, { already: true, run_id: out.run_id, status: out.status })
  if (out.state !== 'done' && out.state !== 'finish_failed') return send(res, 502, { error: out.state })
  // 끝내기가 실패하면 성공처럼 보이지 않는다(DB 에는 'running' 으로 남아 10분 뒤 다음 시작이 오류로 닫는다)
  if (out.state === 'finish_failed') return send(res, 502, { error: 'finish_failed', ...out })
  return send(res, out.status === 'error' ? 502 : 200, out)
}
