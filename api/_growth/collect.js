/**
 * 중앙 수집 순서(G6-4) — 시작(잠금 · 멱등) → 쪽마다 받기(다시 시도) → 500건씩 넣기 → 끝(전부 받았을 때만 '안 보임' 표시).
 *
 *  - 무엇이 '전부 받음(complete)' 인가: 마지막 쪽이 한 쪽 크기보다 적게 왔을 때만. 쪽 한도에 걸리거나 · 같은 쪽이 되풀이되거나 · 중간에 실패하면 '일부(partial)'.
 *    일부 수집은 안 보인 공고에 아무 표시도 하지 않는다(지우지 · 닫지 않는 것은 DB 가 늘 지킨다).
 *  - 0건은 '비어 있음(empty)' — 기업마당 점검 · 요청 한도일 수 있어 성공으로 치지 않는다(예전 화면 받아오기와 같은 판단).
 *  - 시간 한도(기본 45초) 안에서 멈춘다 — 서버 함수가 중간에 끊겨 'running' 으로 남는 일을 줄인다(남아도 10분 뒤 다음 시작이 오류로 닫음).
 * 받는 것 · 넣는 것은 바꿔 끼울 수 있다(시험).
 */

export const INGEST_CHUNK = 500

/** KST 날짜 · 시(예약 열쇠) */
export function kstStamp(now = Date.now()) {
  const k = new Date(now + 9 * 3600_000)
  const p = (n) => String(n).padStart(2, '0')
  return { day: `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}`, hour: p(k.getUTCHours()) }
}

/** 수동 요청 번호(화면이 누를 때마다 새로) — 글자 · 숫자 · '-' 8~60자만 */
export function cleanRequestId(v) {
  const s = String(v ?? '').trim()
  return /^[A-Za-z0-9-]{8,60}$/.test(s) ? s : ''
}

/**
 * deps:
 *   rpc(name, args) → { ok, body, kind }       — 수집 함수 세 개(비밀값은 deps 쪽이 붙인다)
 *   fetchPage(pageIndex) → { ok, items, code }
 *   now() → ms · pageSize · maxPages · budgetMs
 */
export const SPLIT_LIMIT = 60

export async function runCollect({ rpc, fetchPage, trigger, idempotencyKey, pageSize = 1000, maxPages = 1, budgetMs = 45_000, now = () => Date.now() }) {
  const started = now()
  const begin = await rpc('growth_collect_begin', { p_trigger: trigger, p_idempotency_key: idempotencyKey })
  if (!begin.ok) return { state: begin.kind }
  const b = begin.body || {}
  if (b.locked) return { state: 'locked' }
  if (b.already) return { state: 'already', run_id: b.run_id, status: b.status }
  const runId = b.run_id
  let fetched = 0
  let pages = 0
  let complete = false
  let errorCode = null
  let badItems = 0
  let splitCalls = 0
  const seen = new Set()
  const totals = { inserted: 0, changed: 0, unchanged: 0, skipped: 0 }

  /**
   * 한 묶음 넣기. 자료 탓 실패(bad_input · db_error)면 반씩 나눠 다시 — 끝내 안 되는 한 건만 건너뛴다(독립 검토 P2-2: 공고 한 건이 수집 전체를 멈추지 않게).
   * DB 가 꺼짐 · 닿지 못함 · 도는 수집 아님 같은 탓이면 나누지 않고 멈춘다. 나눠 부르기는 한 번 수집에 60번까지.
   */
  const ingest = async (batch) => {
    const r = await rpc('growth_collect_ingest', { p_run_id: runId, p_items: batch })
    if (r.ok) {
      for (const k of Object.keys(totals)) totals[k] += Number(r.body?.[k] ?? 0)
      fetched += batch.length
      return true
    }
    // 자료 탓(400대 — 형식 · 글자 변환)만 나눈다. 500(DB 안 오류) · 꺼짐 · 닿지 못함은 그대로 멈춤
    const dataProblem = r.kind === 'bad_input' || (r.kind === 'db_error' && r.status >= 400 && r.status < 500)
    if (!dataProblem || splitCalls >= SPLIT_LIMIT) {
      errorCode = `db_${r.kind}`.slice(0, 40)
      return false
    }
    if (batch.length === 1) {
      badItems += 1
      return true
    }
    splitCalls += 2
    const mid = Math.ceil(batch.length / 2)
    return (await ingest(batch.slice(0, mid))) && (await ingest(batch.slice(mid)))
  }

  outer: for (let page = 1; page <= maxPages; page++) {
    if (now() - started > budgetMs) {
      errorCode = 'time_budget'
      break
    }
    const res = await fetchPage(page)
    if (!res.ok) {
      errorCode = res.code || 'fetch_failed'
      break
    }
    const items = res.items || []
    const ids = items.map((x) => x.pblancId).filter(Boolean)
    // 쪽 번호를 모르는 곳이 같은 쪽을 다시 줄 때 — 끝없이 돌지 않고 '일부' 로 끝낸다
    if (page > 1 && ids.length > 0 && ids.every((id) => seen.has(id))) {
      errorCode = 'page_repeat'
      break
    }
    for (const id of ids) seen.add(id)
    pages++
    for (let i = 0; i < items.length; i += INGEST_CHUNK) {
      if (!(await ingest(items.slice(i, i + INGEST_CHUNK)))) break outer
    }
    if (items.length < pageSize) {
      complete = true
      break
    }
    if (page === maxPages) errorCode = 'more_pages'
  }

  // 독립 검토 P2-3: '다 받음' 은 실제로 저장한 공고가 있고(번호 · 제목 없는 줄만 왔으면 아님) · 건너뛴 공고가 없을 때만 — 그래야 안 보인 공고 표시가 틀리지 않는다
  const stored = totals.inserted + totals.changed + totals.unchanged
  if (!errorCode && badItems > 0) errorCode = 'bad_items'
  if (!errorCode && fetched > 0 && stored === 0) errorCode = 'no_valid_items'
  const status = stored === 0 && fetched === 0 ? (errorCode ? 'error' : 'empty') : stored === 0 ? 'empty' : complete && !errorCode ? 'ok' : 'partial'
  const fin = await rpc('growth_collect_finish', {
    p_run_id: runId,
    p_status: status,
    p_pages: pages,
    p_complete: status === 'ok',
    p_error_code: errorCode,
    p_error_detail: badItems > 0 ? `건너뛴 공고 ${badItems}건` : null,
  })
  return {
    state: fin.ok ? 'done' : 'finish_failed',
    run_id: runId,
    status,
    fetched,
    pages,
    complete: status === 'ok',
    error_code: errorCode,
    bad_items: badItems,
    missing_marked: fin.ok ? Number(fin.body?.missing_marked ?? 0) : 0,
    ...totals,
  }
}
