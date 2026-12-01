/**
 * 중앙 수집 순서(G6-4) — 시작(잠금 · 멱등) → 쪽마다 받기(다시 시도) → 500건씩 넣기 → 끝(전부 받았을 때만 '안 보임' 표시).
 *
 *  - 무엇이 '전부 받음(complete)' 인가: 마지막 쪽이 한 쪽 크기보다 적게 왔을 때만. 쪽 한도에 걸리거나 · 같은 쪽이 되풀이되거나 · 중간에 실패하면 '일부(partial)'.
 *    일부 수집은 안 보인 공고에 아무 표시도 하지 않는다(지우지 · 닫지 않는 것은 DB 가 늘 지킨다).
 *  - 0건은 '비어 있음(empty)' — 기업마당 점검 · 요청 한도일 수 있어 성공으로 치지 않는다(예전 화면 받아오기와 같은 판단).
 *  - 시간 한도는 수집 전체(기업마당 받기 · DB 넣기 · 나눠 넣기 · 끝내기)에 건다(2단계) — 끝(deadline)에서 끝내기 몫(finishReserveMs)을 남기고
 *    받기 · 넣기를 멈춘 뒤 '일부(time_budget)' 로 끝낸다. DB 부르기마다 남은 시간만큼만 기다린다. 끝내기가 실패하면 성공으로 보이지 않는다(finish_failed).
 *  - DB 가 건너뛴 줄(번호 · 제목 없음 — SQL 의 skipped)도 '건너뜀' 이다 — 섞인 수집을 '다 받음' 으로 적지 않는다.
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
 *   rpc(name, args, { timeoutMs }) → { ok, body, kind }   — 수집 함수(비밀값은 deps 쪽이 붙인다)
 *   fetchPage(pageIndex) → { ok, items, code }
 *   now() → ms · pageSize · maxPages · deadline(절대 시각 ms) · finishReserveMs
 *   (예전 인자 budgetMs 도 받는다 — deadline 이 없으면 시작 + budgetMs + 끝내기 몫)
 */
export const SPLIT_LIMIT = 60
export const FINISH_RESERVE_MS = 6_000

export async function runCollect({ rpc, fetchPage, trigger, idempotencyKey, pageSize = 1000, maxPages = 1, budgetMs = 45_000, deadline, finishReserveMs = FINISH_RESERVE_MS, now = () => Date.now() }) {
  const started = now()
  const end = Number.isFinite(deadline) ? deadline : started + budgetMs + finishReserveMs
  const workUntil = end - finishReserveMs
  const left = () => workUntil - now()
  const wait = (ms) => ({ timeoutMs: Math.max(1000, Math.min(15_000, ms)) })
  const begin = await rpc('growth_collect_begin', { p_trigger: trigger, p_idempotency_key: idempotencyKey }, wait(left()))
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
  // 기업마당이 알려 준 전체 건수(totCnt) — 받은 수가 이보다 적으면 '다 받음' 으로 적지 않는다(쪽 나눠 받기 확인 · 첫 수집)
  let reported = 0
  const totals = { inserted: 0, changed: 0, unchanged: 0, skipped: 0 }

  /**
   * 한 묶음 넣기. 자료 탓 실패(bad_input · db_error)면 반씩 나눠 다시 — 끝내 안 되는 한 건만 건너뛴다(독립 검토 P2-2: 공고 한 건이 수집 전체를 멈추지 않게).
   * DB 가 꺼짐 · 닿지 못함 · 도는 수집 아님 같은 탓이면 나누지 않고 멈춘다. 나눠 부르기는 한 번 수집에 60번까지.
   */
  const ingest = async (batch) => {
    // 시간 한도는 넣기 · 나눠 넣기에도 — 끝내기 몫을 남기고 멈춘다(3초도 안 남았으면 부르지 않는다)
    const room = left()
    if (room < 3000) {
      errorCode = 'time_budget'
      return false
    }
    const r = await rpc('growth_collect_ingest', { p_run_id: runId, p_items: batch }, wait(room))
    // 남은 시간으로 줄여 준 기다림이 끝나 끊긴 것은 '시간 한도' 다(DB 가 죽은 것과 가른다)
    if (!r.ok && r.kind === 'unreachable' && room < 15_000) {
      errorCode = 'time_budget'
      return false
    }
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
    if (left() <= 0) {
      errorCode = 'time_budget'
      break
    }
    const res = await fetchPage(page)
    if (!res.ok) {
      errorCode = res.code || 'fetch_failed'
      break
    }
    const items = res.items || []
    if (Number.isFinite(res.total) && res.total > reported) reported = res.total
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
  // 2단계: DB 가 건너뛴 줄(SQL skipped)도 건너뜀으로 센다 — 깨진 공고가 섞인 수집을 '다 받음' 으로 적지 않는다
  // 마지막 쪽이 덜 차서 '다 받음' 처럼 보여도, 기업마당이 알려 준 전체 건수보다 적게 받았으면 일부(total_short) — 안 보인 공고 표시를 하지 않는다
  if (complete && !errorCode && reported > 0 && seen.size < reported) errorCode = 'total_short'
  const stored = totals.inserted + totals.changed + totals.unchanged
  const skippedAll = badItems + totals.skipped
  if (!errorCode && skippedAll > 0 && stored > 0) errorCode = 'bad_items'
  if (!errorCode && fetched > 0 && stored === 0) errorCode = 'no_valid_items'
  const status = stored === 0 && fetched === 0 ? (errorCode ? 'error' : 'empty') : stored === 0 ? 'empty' : complete && !errorCode ? 'ok' : 'partial'
  const fin = await rpc(
    'growth_collect_finish',
    {
      p_run_id: runId,
      p_status: status,
      p_pages: pages,
      p_complete: status === 'ok',
      p_error_code: errorCode,
      // 운영 적용 준비: 기업마당이 전체 건수를 알려 주면 다 받은 수집에도 남긴다 — 첫 수집에서 쪽 나눔이 되는지 기록으로 확인(grant_collect_runs.error_detail)
      p_error_detail: [reported > 0 ? `기업마당 전체 ${reported}건 · 받은 ${seen.size}건` : '', skippedAll > 0 ? `건너뛴 공고 ${skippedAll}건` : ''].filter(Boolean).join(' · ') || null,
    },
    { timeoutMs: Math.max(1000, end - now()) },
  )
  // 끝난 수집 뒤 — 접수 끝 · 취소 · 철회 공고의 손대지 않은 추천을 끝냄(0038 · 없으면 건너뜀 · 실패해도 수집 결과는 그대로 알림)
  let sweep = 'skipped'
  let expired = 0
  if (fin.ok && (status === 'ok' || status === 'partial') && end - now() > 1000) {
    const sw = await rpc('growth_collect_sweep', {}, { timeoutMs: Math.max(1000, end - now()) })
    sweep = sw.ok ? 'done' : sw.kind === 'not_installed' ? 'not_installed' : 'failed'
    expired = sw.ok ? Number(sw.body?.expired ?? 0) : 0
  }
  return {
    state: fin.ok ? 'done' : 'finish_failed',
    run_id: runId,
    status,
    fetched,
    pages,
    complete: status === 'ok' && fin.ok,
    error_code: fin.ok ? errorCode : 'finish_failed',
    bad_items: skippedAll,
    reported_total: reported || null,
    distinct_ids: seen.size,
    missing_marked: fin.ok ? Number(fin.body?.missing_marked ?? 0) : 0,
    sweep,
    expired,
    ...totals,
  }
}
