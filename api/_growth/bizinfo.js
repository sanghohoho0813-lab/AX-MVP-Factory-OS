/**
 * 중앙 수집 — 기업마당 공고 받아오기(서버 전용 · G6-4).
 *
 *  - 화면용 받아오기(api/grants-feed.js)와 같은 주소 · 같은 칸 · 같은 다듬기. 그 파일은 그대로 둔다(지금 화면이 쓰는 길 · 하위 호환).
 *  - 인증키는 서버 환경변수에서만(VITE_ 이름은 받지 않는다) · 응답 · 기록 · 오류 글에 키를 싣지 않는다.
 *  - 한 쪽 실패는 다시 시도(네트워크 · 시간 초과 · 5xx · 429 · JSON 아님) — 1초 · 3초 쉬고 최대 3번(한 번 12초). 4xx(429 밖)는 다시 하지 않는다.
 *  - 남은 시간(deadline)이 모자라면 더 하지 않는다 — 서버 함수가 중간에 끊겨 'running' 으로 남지 않게.
 *  - 신청 기간은 해 · 달 · 날이 다 적힌 날짜 둘일 때만 시작 · 끝으로 읽는다(짐작하지 않는다 — 나머지는 원문 글로만 둔다).
 */

const KEY_NAMES = ['BIZINFO_API_KEY', 'BIZINFO_KEY', 'BIZINFO_CRTFC_KEY', 'BIZINFO_API', 'BIZINFO_SERVICE_KEY']
export const BIZINFO_ENDPOINT = 'https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do'

export function bizinfoKey(env = process.env) {
  for (const name of KEY_NAMES) {
    const v = env[name]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

export const strip = (s) =>
  String(s ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // 독립 검토 P2-2: 제어 문자(\u0000 등) · 짝 없는 서로게이트는 DB(jsonb)가 받지 못해 묶음 전체가 실패했다 — 지운다
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** 글자(코드 포인트) 단위로 자르기 — 이모지를 반쪽으로 자르지 않는다(DB char_length 와 같은 셈) */
export const clip = (s, max) => {
  const cps = Array.from(s)
  return cps.length <= max ? s : cps.slice(0, max).join('')
}

export function itemsOf(data) {
  if (Array.isArray(data)) return data
  if (data && Array.isArray(data.jsonArray)) return data.jsonArray
  if (data && data.response && Array.isArray(data.response.items)) return data.response.items
  if (data && data.response && data.response.body && Array.isArray(data.response.body.items)) return data.response.body.items
  return null
}

function ymd(y, m, d) {
  const mm = Number(m)
  const dd = Number(d)
  const t = new Date(Date.UTC(Number(y), mm - 1, dd))
  if (!(mm >= 1 && mm <= 12) || t.getUTCMonth() !== mm - 1 || t.getUTCDate() !== dd) return ''
  return `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
}

/** '20261101 ~ 20261130' · '2026-11-01 ~ 2026-11-30' · '2026.11.01~2026.11.30' → 시작 · 끝. 날짜 둘이 아니면 둘 다 '' */
export function periodDates(text) {
  const found = []
  const re = /(20\d{2})(?:[.\-/]\s?(\d{1,2})[.\-/]\s?(\d{1,2})|(\d{2})(\d{2}))(?!\d)/g
  for (const m of String(text ?? '').matchAll(re)) {
    const v = m[2] ? ymd(m[1], m[2], m[3]) : ymd(m[1], m[4], m[5])
    if (v) found.push(v)
  }
  if (found.length !== 2 || found[1] < found[0]) return { applyStart: '', applyEnd: '' }
  return { applyStart: found[0], applyEnd: found[1] }
}

/**
 * 첨부 지문 — 공식 설명서의 첨부 칸(첨부파일명 fileNm · 첨부파일경로명 flpthNm · 본문출력파일명 printFileNm · 본문출력파일경로명 printFlpthNm).
 * 파일을 받지 않고 이름 · 경로만 이어 붙인다(600자). 공고문 · 첨부가 바뀌면 지문이 바뀌어 공고 판이 오르고 금액 검증이 풀린다(DB 0039).
 */
export function attachmentsOf(it) {
  const parts = ['fileNm', 'flpthNm', 'printFileNm', 'printFlpthNm'].map((k) => strip(it?.[k])).filter(Boolean)
  return clip(parts.join(' | '), 600)
}

/** 기업마당이 알려 준 전체 건수(totCnt) — 첫 줄에서. 없거나 숫자가 아니면 null(쪽 나눠 받기 확인용) */
export function reportedTotal(items) {
  for (const it of Array.isArray(items) ? items.slice(0, 3) : []) {
    const n = Number(String(it?.totCnt ?? '').replace(/[^0-9]/g, ''))
    if (Number.isFinite(n) && n > 0 && String(it?.totCnt ?? '').trim() !== '') return n
  }
  return null
}

/** 한 건 — DB(growth_collect_ingest)가 받는 칸 그대로 + 신청 시작 · 끝 */
export function slimNotice(it) {
  const pick = (k, max) => clip(strip(it?.[k]), max)
  const period = pick('reqstBeginEndDe', 80)
  return {
    pblancId: pick('pblancId', 40),
    pblancNm: pick('pblancNm', 200),
    jrsdInsttNm: pick('jrsdInsttNm', 80),
    excInsttNm: pick('excInsttNm', 80),
    reqstBeginEndDe: period,
    ...periodDates(period),
    pldirSportRealmLclasCodeNm: pick('pldirSportRealmLclasCodeNm', 30),
    trgetNm: pick('trgetNm', 300),
    bsnsSumryCn: pick('bsnsSumryCn', 400),
    pblancUrl: pick('pblancUrl', 300),
    attachments: attachmentsOf(it),
    hashtags: pick('hashtags', 300),
    creatPnttm: pick('creatPnttm', 30),
  }
}

/**
 * 한 쪽 받아오기(다시 시도 포함). 돌려주는 것: { ok: true, items } · { ok: false, code, retried }
 * deps: fetch · sleep · key · pageSize · pageIndex · timeoutMs — 시험에서 바꿔 끼운다.
 */
export async function fetchBizinfoPage({ fetch: f = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), key, pageSize, pageIndex = 1, paged = false, timeoutMs = 12_000, backoff = [1000, 3000], deadline = Infinity, now = () => Date.now() }) {
  const q = new URLSearchParams({ crtfcKey: key, dataType: 'json', searchCnt: String(pageSize) })
  // 쪽 나눠 받기는 대표가 켠 때만(GROWTH_COLLECT_PAGED) — 기업마당이 쪽 번호를 받는지 운영에서 확인하지 못했다(docs/GROWTH_DATA_PIPELINE.md)
  if (paged) {
    q.set('pageUnit', String(pageSize))
    q.set('pageIndex', String(pageIndex))
  }
  const url = `${BIZINFO_ENDPOINT}?${q.toString()}`
  let last = 'fetch_failed'
  for (let attempt = 0; attempt <= backoff.length; attempt++) {
    if (attempt > 0) await sleep(backoff[attempt - 1])
    // 독립 검토 P2-7: 서버 함수 시간(60초) 안에서 끝낸다 — 2단계: 남은 시간만큼만 기다리고(최대 12초), 3초도 안 남았으면 더 하지 않는다
    const wait = Math.min(timeoutMs, deadline - now())
    if (!(wait >= 3000)) return { ok: false, code: attempt === 0 ? 'time_budget' : last, retried: attempt }
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), wait)
    try {
      const r = await f(url, { signal: ctrl.signal, headers: { Accept: 'application/json', 'User-Agent': 'MIRAE-AI-LAB-OS/1.0' } })
      const text = await r.text()
      if (!r.ok) {
        last = `upstream_${r.status}`
        if (r.status === 429 || r.status >= 500) continue
        return { ok: false, code: last, retried: attempt }
      }
      let data
      try {
        data = JSON.parse(text)
      } catch {
        // 키가 틀리면 기업마당이 JSON 이 아닌 글을 돌려준다 — 다시 해도 같을 수 있지만 점검 중일 수도 있어 한 번 더
        last = 'upstream_not_json'
        continue
      }
      const items = itemsOf(data)
      if (!items) return { ok: false, code: 'upstream_shape', retried: attempt }
      return { ok: true, items: items.map(slimNotice), total: reportedTotal(items), retried: attempt }
    } catch (e) {
      last = e && e.name === 'AbortError' ? 'timeout' : 'fetch_failed'
    } finally {
      clearTimeout(timer)
    }
  }
  return { ok: false, code: last, retried: backoff.length }
}
