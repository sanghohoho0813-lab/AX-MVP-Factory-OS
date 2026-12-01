/**
 * 중앙 엔진 실행 순서(3단계) — 시작(잠금 · 멱등 · 이어 하기) → 공고 읽기 → 업체를 25곳씩 읽어 한 곳씩 평가 · 넣기 → 끝.
 *
 *  - 업체 한 곳 = DB 한 덩어리(growth_engine_put_client). 그 업체에서 실패하면 그 업체만 실패로 적고(client_error) 다음 업체로 간다(부분 실패 복구).
 *  - 이어 하기: 같은 열쇠로 다시 부르면 지난번에 실패한 업체부터 다시 넣고(DB 가 알려 줌) 멈춘 자리(cursor)부터 이어 간다.
 *  - 시간 한도: 끝(deadline)에서 끝내기 몫(FINISH_RESERVE_MS)을 남기고 멈춘 뒤 '일부(partial)' 로 끝낸다 — 같은 열쇠로 다시 부르면 멈춘 자리(cursor)부터.
 *  - 멈춤: 센터에서 [멈추기] 를 누르면 DB 가 넣기를 막는다(engine_paused) → 여기서 '멈춤(stopped)' 으로 끝낸다. 다시 켜고 같은 열쇠로 부르면 이어 간다.
 *  - 중복 0: 항목은 (작업공간 · 업체 · 서비스 · 열쇠) 한 줄 — 같은 업체를 몇 번 넣어도 새 줄이 생기지 않는다(DB 가 지킨다).
 *  - 안전 모드(자동 공개 꺼짐)는 DB 가 늘 본다 — 여기서 무엇을 넣어도 고객 화면에는 승인된 항목만.
 * 평가(evaluate)는 바꿔 끼울 수 있다(시험) — 운영에서는 api/_growth/engine.gen.mjs(화면과 같은 판정 함수 묶음).
 */
import { FINISH_RESERVE_MS } from './collect.js'

export const ENGINE_PAGE = 25

/** 실패 이름은 짧은 글자만(원문 · 업체 자료 0) */
export function engineCode(kind) {
  const s = String(kind ?? '').toLowerCase().replace(/[^a-z0-9_:-]/g, '')
  return s.slice(0, 60) || 'failed'
}

/**
 * deps:
 *   rpc(name, args, { timeoutMs }) → { ok, body, kind } — 엔진 함수(로그인 토큰 또는 비밀값은 deps 쪽이 붙인다)
 *   evaluate(row, notices, today) → { rows, asks, profileHash }
 *   workspaceId · clientId(null = 전체) · idempotencyKey · engineVersion · today(YYYY-MM-DD 한국 날짜) · deadline(ms) · now()
 */
export async function runEngine({ rpc, evaluate, workspaceId, clientId = null, idempotencyKey, engineVersion = '', today, deadline, now = () => Date.now(), pageSize = ENGINE_PAGE, finishReserveMs = FINISH_RESERVE_MS }) {
  const left = () => deadline - finishReserveMs - now()
  const wait = (cap) => Math.max(1_000, Math.min(cap, deadline - now()))
  const begin = await rpc('growth_engine_begin', { p_workspace_id: workspaceId, p_client_id: clientId, p_idempotency_key: idempotencyKey, p_engine_version: engineVersion }, { timeoutMs: wait(10_000) })
  if (!begin.ok) {
    if (begin.kind === 'not_installed') return { state: 'not_installed' }
    if (begin.kind === 'not_allowed') return { state: 'not_allowed' }
    if (begin.kind === 'disabled') return { state: 'disabled' }
    if (begin.kind === 'not_found') return { state: 'not_found' }
    return { state: 'begin_failed', kind: begin.kind }
  }
  const b = begin.body ?? {}
  if (b.paused) return { state: 'paused' }
  if (b.locked) return { state: 'locked' }
  if (b.already && b.status === 'running') return { state: 'running', run_id: b.run_id }
  if (b.already) return { state: 'already', run_id: b.run_id, status: b.status, attempts: Number(b.attempts) || 0 }
  const runId = b.run_id
  let cursor = String(b.cursor ?? '')
  const tally = { done: 0, failed: 0, created: 0, refreshed: 0, suppressed: 0, stale: 0 }
  const finish = async (status, code = '') => {
    const f = await rpc('growth_engine_finish', { p_run_id: runId, p_status: status, p_error_code: code }, { timeoutMs: Math.max(1_000, deadline - now()) })
    if (!f.ok) return { state: 'finish_failed', run_id: runId, status, ...tally }
    return { state: 'done', run_id: runId, status: f.body?.status ?? status, cursor, ...tally, totals: f.body ?? null }
  }

  const n = await rpc('growth_engine_notices', { p_run_id: runId }, { timeoutMs: wait(15_000) })
  if (!n.ok) return finish('error', engineCode(`notices_${n.kind}`))
  const notices = Array.isArray(n.body) ? n.body : []

  // 업체 한 곳 — 평가 → 넣기. 멈춰야 하면 끝 결과를, 아니면 null(다음 업체로)
  const one = async (row, advance) => {
    if (left() <= 0) return finish('partial', 'time_budget')
    let ev
    try {
      ev = evaluate(row, notices, today)
    } catch {
      ev = null
    }
    if (!ev) {
      const e = await rpc('growth_engine_client_error', { p_run_id: runId, p_client_id: row.id, p_code: 'evaluate_failed' }, { timeoutMs: wait(8_000) })
      if (!e.ok && e.kind === 'disabled') return finish('stopped', 'paused')
      tally.failed += 1
      if (advance) cursor = row.id
      return null
    }
    // 평가가 오래 걸려 끝내기 몫을 먹었으면 이 업체는 넣지 않고 멈춘다(다음에 같은 열쇠로 이 업체부터)
    if (left() <= 0) return finish('partial', 'time_budget')
    const put = await rpc('growth_engine_put_client', { p_run_id: runId, p_client_id: row.id, p_rows: ev.rows ?? [], p_asks: ev.asks ?? [], p_profile_hash: ev.profileHash ?? null }, { timeoutMs: wait(15_000) })
    if (!put.ok) {
      // 센터 [멈추기] · 닫힌 실행 — 넣은 것은 그대로 두고 멈춘다(같은 열쇠로 이어 하기)
      if (put.kind === 'disabled') return finish('stopped', 'paused')
      // 실패 기록 — 넣기가 DB 에서는 끝났는데 응답만 늦은 경우 DB 가 'ok' 를 지킨다(실패로 덮지 않음)
      const e = await rpc('growth_engine_client_error', { p_run_id: runId, p_client_id: row.id, p_code: engineCode(`put_${put.kind}`) }, { timeoutMs: wait(8_000) })
      if (!e.ok && e.kind === 'disabled') return finish('stopped', 'paused')
      tally.failed += 1
      if (advance) cursor = row.id
      return null
    }
    const r = put.body ?? {}
    tally.done += 1
    tally.created += Number(r.created) || 0
    tally.refreshed += Number(r.refreshed) || 0
    tally.suppressed += Number(r.suppressed) || 0
    tally.stale += Number(r.stale) || 0
    if (advance) cursor = row.id
    return null
  }

  // 이어 하기: 지난번에 실패한 업체부터 다시(멈춘 자리는 그대로)
  const retry = Array.isArray(b.retry) ? b.retry.filter((x) => typeof x === 'string' && x).slice(0, 50) : []
  if (retry.length) {
    if (left() <= 0) return finish('partial', 'time_budget')
    const again = await rpc('growth_engine_clients', { p_run_id: runId, p_ids: retry, p_limit: 50 }, { timeoutMs: wait(15_000) })
    if (!again.ok) {
      if (again.kind === 'disabled') return finish('stopped', 'paused')
      return finish('partial', engineCode(`clients_${again.kind}`))
    }
    for (const row of Array.isArray(again.body) ? again.body : []) {
      const stop = await one(row, false)
      if (stop) return stop
    }
  }

  for (;;) {
    if (left() <= 0) return finish('partial', 'time_budget')
    const page = await rpc('growth_engine_clients', { p_run_id: runId, p_after: cursor, p_limit: pageSize }, { timeoutMs: wait(15_000) })
    if (!page.ok) {
      if (page.kind === 'disabled') return finish('stopped', 'paused')
      return finish('partial', engineCode(`clients_${page.kind}`))
    }
    const rows = Array.isArray(page.body) ? page.body : []
    for (const row of rows) {
      const stop = await one(row, true)
      if (stop) return stop
    }
    if (rows.length < pageSize) return finish('done')
  }
}
