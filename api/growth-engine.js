/**
 * 중앙 엔진 실행 — 서버 함수(3단계 · 예약은 기본 꺼짐).
 *
 * 고객이 로그인하지 않아도 서버가 업체마다 후보를 계산해 DB 에 넣는다(화면과 같은 판정 함수 — api/_growth/engine.gen.mjs).
 * 안전 모드(DB growth_engine_config.auto_publish = false · 기본)에서는 후보가 담당자 승인 대기열에만 간다 — 고객 화면은 승인된 항목만.
 *
 *  POST {requestId, workspaceId, clientId?} (로그인 · 성장관리 권한) — 대표 수동 실행(업체 한 곳 · 전체). 같은 requestId 로 다시 부르면 멈춘 자리부터.
 *  GET  (Authorization: Bearer CRON_SECRET) — 예약 실행(하루 한 번 · 열쇠 = KST 날짜 → 같은 날 두 번 와도 이어 하기만).
 *       켜지는 조건(셋 다): 서버 환경변수 GROWTH_ENGINE_SECRET(24자 이상) · CRON_SECRET · DB cron_enabled(대표가 SQL 로) + 대상 작업공간.
 *       vercel.json 예약에는 넣지 않았다 — 대표 승인 뒤(docs/GROWTH_OPS_RUNBOOK.md).
 *  GET  ?status=1 (로그인 · 성장관리 권한) — 서버 설정이 갖춰졌는지(값 0)
 *
 * 비밀값 · 토큰은 응답 · 기록에 싣지 않는다. service_role 0 — 수동은 그 사람 로그인으로, 예약은 비밀값 해시로 엔진 함수만 연다.
 */
import { kstStamp, cleanRequestId } from './_growth/collect.js'
import { runEngine } from './_growth/engine.js'
import { bearerOf, callRpc, readJsonBody, sameSecret, supaConfig } from './_growth/supa.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CLIENT_ID = /^[A-Za-z0-9_.:-]{1,200}$/
export const ENGINE_BUDGET_MS = 55_000

function engineSecret(env = process.env) {
  const v = env.GROWTH_ENGINE_SECRET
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
async function isGrowthAdmin(token, deps) {
  if (!token) return false
  const r = await callRpc('growth_admin', {}, { token, fetch: deps.fetch, env: deps.env })
  return r.ok && r.body === true
}

/** 평가 묶음은 처음 쓸 때 한 번만 읽는다(차가운 시작에서 수집 · 연결 함수가 이 무게를 지지 않게) */
let evaluator = null
async function loadEvaluator() {
  if (!evaluator) {
    const m = await import('./_growth/engine.gen.mjs')
    evaluator = { evaluate: m.evaluateClient, version: m.ENGINE_VERSION }
  }
  return evaluator
}

const OUT_STATUS = { not_installed: 503, disabled: 503, not_allowed: 403, not_found: 404, paused: 409, locked: 409, running: 409, begin_failed: 502, finish_failed: 502 }

function shape(out) {
  if (out.state === 'done') return [200, { run_id: out.run_id, status: out.status, done: out.done, failed: out.failed, created: out.created, refreshed: out.refreshed, suppressed: out.suppressed, stale: out.stale, cursor: out.cursor }]
  if (out.state === 'already') return [200, { already: true, run_id: out.run_id, status: out.status, attempts: out.attempts ?? 0 }]
  return [OUT_STATUS[out.state] ?? 502, { error: out.state }]
}

export default async function handler(req, res, deps = {}) {
  const env = deps.env ?? process.env
  const d = { fetch: deps.fetch ?? globalThis.fetch, env, now: deps.now ?? (() => Date.now()) }
  const url = new URL(req.url || '/', 'http://localhost')
  const { base, anon } = supaConfig(env)
  const token = bearerOf(req)
  const load = deps.loadEvaluator ?? loadEvaluator

  if (req.method === 'GET' && url.searchParams.get('status')) {
    if (!(await isGrowthAdmin(token, d))) return send(res, 403, { error: 'not_allowed' })
    return send(res, 200, { secret: !!engineSecret(env), cron: !!cronSecret(env), supabase: !!(base && anon) })
  }
  if (!base || !anon) return send(res, 503, { error: 'off', missing: { supabase: true } })
  const started = d.now()
  const deadline = started + ENGINE_BUDGET_MS
  const today = kstStamp(started).day

  if (req.method === 'POST') {
    const body = await readJsonBody(req, 2048)
    if (!body.ok) return send(res, 400, { error: body.error })
    const rid = cleanRequestId(body.value?.requestId)
    const ws = String(body.value?.workspaceId ?? '')
    const client = body.value?.clientId == null || body.value?.clientId === '' ? null : String(body.value.clientId)
    if (!rid) return send(res, 400, { error: 'bad_request_id' })
    if (!UUID.test(ws) || (client !== null && !CLIENT_ID.test(client))) return send(res, 400, { error: 'bad_input' })
    if (!(await isGrowthAdmin(token, d))) return send(res, 403, { error: 'not_allowed' })
    const ev = await load()
    // 그 사람 로그인으로만 부른다 — 작업공간 · 업체 권한은 DB(growth_can_manage)가 판단
    const rpc = (name, args, o = {}) => callRpc(name, args, { token, fetch: d.fetch, env, timeoutMs: o.timeoutMs ?? 15_000 })
    const out = await runEngine({ rpc, evaluate: ev.evaluate, workspaceId: ws, clientId: client, idempotencyKey: `manual:${rid}`, engineVersion: ev.version, today, deadline, now: d.now })
    const [code, json] = shape(out)
    return send(res, code, json)
  }

  if (req.method === 'GET') {
    const cs = cronSecret(env)
    if (!cs || !sameSecret(token, cs)) return send(res, 401, { error: 'not_allowed' })
    const secret = engineSecret(env)
    if (!secret) return send(res, 503, { error: 'off', missing: { secret: true } })
    const rpc = (name, args, o = {}) => callRpc(name, { ...args, p_secret: secret }, { fetch: d.fetch, env, timeoutMs: o.timeoutMs ?? 15_000 })
    const t = await rpc('growth_engine_targets', {}, { timeoutMs: 8_000 })
    if (!t.ok) {
      if (t.kind === 'disabled') return send(res, 503, { error: 'off', missing: { enabled: true } })
      if (t.kind === 'not_installed') return send(res, 503, { error: 'not_installed' })
      return send(res, t.kind === 'not_allowed' ? 503 : 502, { error: t.kind === 'not_allowed' ? 'off' : t.kind, ...(t.kind === 'not_allowed' ? { missing: { secretMatch: true } } : {}) })
    }
    const targets = (Array.isArray(t.body) ? t.body : []).filter((x) => UUID.test(String(x)))
    if (!targets.length) return send(res, 200, { runs: [], note: 'no_targets' })
    const ev = await load()
    const runs = []
    for (const ws of targets) {
      if (deadline - d.now() < 8_000) {
        runs.push({ workspace: ws.slice(0, 8), error: 'time_budget' })
        continue
      }
      const out = await runEngine({ rpc, evaluate: ev.evaluate, workspaceId: ws, clientId: null, idempotencyKey: `cron:${today}`, engineVersion: ev.version, today, deadline, now: d.now })
      const [code, json] = shape(out)
      runs.push({ workspace: ws.slice(0, 8), code, ...json })
    }
    return send(res, runs.some((r) => r.code >= 500) ? 502 : 200, { runs })
  }

  res.setHeader('Allow', 'GET, POST')
  return send(res, 405, { error: 'method' })
}
