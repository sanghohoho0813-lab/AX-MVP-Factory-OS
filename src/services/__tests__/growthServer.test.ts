/**
 * 중앙 성장관리 성장관리 서버 함수 시험(G6-4 · G6-5) — 진짜 서버 코드(api/growth-collect · api/growth-connect), 밖(기업마당 · DB)만 가짜 fetch.
 *  COL: 꺼짐(비밀값 · 키 · DB 켜짐) · 예약 비밀값 · 대표 '지금 받기'(권한 · 3분) · 잠금 · 멱등 · 다시 시도 · 일부 · 비어 있음 · 오류 · 쪽 되풀이 · 넣기 실패 · 키 노출 0
 *       · 2단계: SQL 건너뜀 = 일부 · 끝내기 실패 = 502 · 시간 한도(넣기 · 나눠 넣기 · 끝내기) · 끝난 뒤 정리
 *  PER: 신청 기간 읽기(짐작 0)
 *  CON: 모르는 요청 · 방법 · 키 형식(DB 안 부름) · 오류 종류(원문 0) · 상담 201/200 · 몸 크기 · 짧은 되풀이 · 요청 번호
 * 진짜 DB 판단(잠금 · 멱등 · 회사 범위 · 한도)은 scripts/db-local/test-0037 · e2e/growth-connect.mjs(진짜 PostgREST).
 */
import collect, { MANUAL_COOLDOWN_MS } from '../../../api/growth-collect.js'
import connect, { __resetConnectState, API_VERSION } from '../../../api/growth-connect.js'
import { attachmentsOf, clip, periodDates, reportedTotal, slimNotice, strip } from '../../../api/_growth/bizinfo.js'
import { FINISH_RESERVE_MS, kstStamp, runCollect } from '../../../api/_growth/collect.js'
import { rpcErrorKind } from '../../../api/_growth/supa.js'
import engineHandler from '../../../api/growth-engine.js'
import { engineCode, runEngine } from '../../../api/_growth/engine.js'
import { evaluateClient, ENGINE_VERSION } from '../../../api/_growth/engine.gen.mjs'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log('PASS ', name)
  } else {
    failed++
    console.log('FAIL ', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 900))
  }
}

/* ---------- 가짜 요청 · 응답 ---------- */
type Res = { code: number; body: any; headers: Record<string, string>; status(c: number): Res; json(b: unknown): Res; setHeader(k: string, v: string): void }
function mkRes(): Res {
  const r: Res = {
    code: 0,
    body: null,
    headers: {},
    status(c) {
      r.code = c
      return r
    },
    json(b) {
      r.body = b
      return r
    },
    setHeader(k, v) {
      r.headers[k.toLowerCase()] = v
    },
  }
  return r
}
const mkReq = (method: string, url: string, headers: Record<string, string> = {}, body?: unknown) => ({ method, url, headers, body })

const SECRET = 'collect-secret-0123456789abcdef'
const CRON = 'cron-secret-0123456789'
const BIZKEY = 'BIZ-KEY-SHOULD-NEVER-LEAK-777'
const ENV = { GROWTH_COLLECT_SECRET: SECRET, CRON_SECRET: CRON, BIZINFO_API_KEY: BIZKEY, SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon-key' }
const OWNER = 'Bearer owner-jwt'

type Call = { url: string; body: any; auth: string }
interface Fake {
  calls: Call[]
  fetch: (url: string, init?: any) => Promise<any>
}
const json = (b: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => b, text: async () => (typeof b === 'string' ? b : JSON.stringify(b)) })

function notice(i: number) {
  return { pblancId: `PBLN_${String(i).padStart(6, '0')}`, pblancNm: `<b>공고 ${i}</b>`, reqstBeginEndDe: '20261201 ~ 20261231', pblancUrl: 'https://www.bizinfo.go.kr/x' }
}

/** 기업마당 · DB 흉내 — pages: 기업마당을 부를 때마다 차례로(배열 = 성공 · 숫자 = 그 상태 · 'text' = JSON 아님) */
function fake(o: { pages?: Array<unknown[] | number | 'text'>; begin?: any; beginErr?: any; ingestErr?: boolean; admin?: boolean; lastStarted?: string | null; finishErr?: boolean; sweep?: 'ok' | 'missing' | 'fail'; onIngest?: () => void } = {}): Fake {
  const calls: Call[] = []
  let page = 0
  const fetch = async (url: string, init: any = {}) => {
    const body = init.body ? JSON.parse(init.body) : null
    calls.push({ url, body, auth: init.headers?.Authorization ?? '' })
    if (url.startsWith('https://www.bizinfo.go.kr/')) {
      const cur = o.pages?.[page]
      page++
      if (cur === undefined) return json({ jsonArray: [] })
      if (typeof cur === 'number') return json('err', cur)
      if (cur === 'text') return json('인증키가 틀렸습니다', 200)
      return json({ jsonArray: cur })
    }
    const fn = url.split('/rpc/')[1]
    if (fn === 'growth_admin') return json(o.admin === true && init.headers?.Authorization === OWNER)
    if (fn === 'growth_collect_status') return json({ last_run: o.lastStarted ? { started_at: o.lastStarted } : null })
    if (fn === 'growth_collect_begin') {
      if (o.beginErr) return json(o.beginErr, 400)
      return json(o.begin ?? { run_id: 'run-1', status: 'running', already: false })
    }
    if (fn === 'growth_collect_ingest') {
      o.onIngest?.()
      if (o.ingestErr) return json({ code: 'XX000', message: 'internal detail leak?' }, 500)
      if (body.p_items.some((x: { pblancId?: string }) => x.pblancId === 'PBLN_BAD')) return json({ code: '22P02', message: 'invalid input syntax' }, 400)
      const ok = body.p_items.filter((x: { pblancId?: string; pblancNm?: string }) => x.pblancId && x.pblancNm).length
      return json({ inserted: ok, changed: 0, unchanged: 0, skipped: body.p_items.length - ok })
    }
    if (fn === 'growth_collect_finish') {
      if (o.finishErr) return json({ code: 'XX000', message: 'deadlock detected' }, 500)
      return json({ run_id: body.p_run_id, status: body.p_status, missing_marked: body.p_complete ? 2 : 0 })
    }
    if (fn === 'growth_collect_sweep') {
      if (o.sweep === 'missing' || o.sweep === undefined) return json({ code: 'PGRST202' }, 404)
      if (o.sweep === 'fail') return json({ code: 'XX000' }, 500)
      return json({ expired: 3 })
    }
    return json({ code: 'PGRST202' }, 404)
  }
  return { calls, fetch }
}
const noSleep = async () => {}
const T0 = Date.parse('2026-11-30T00:05:00Z') // KST 09:05
const run = async (req: any, f: Fake, env: Record<string, string> = ENV, now = T0) => {
  const res = mkRes()
  await collect(req, res, { env, fetch: f.fetch, now: () => now, sleep: noSleep })
  return res
}
const rpcCalls = (f: Fake, name: string) => f.calls.filter((c) => c.url.endsWith(`/rpc/${name}`))
const bizCalls = (f: Fake) => f.calls.filter((c) => c.url.startsWith('https://www.bizinfo.go.kr/'))

/* ---------------- PER ---------------- */
check('PER1 20261201 ~ 20261231 → 시작 · 끝', JSON.stringify(periodDates('20261201 ~ 20261231')) === '{"applyStart":"2026-12-01","applyEnd":"2026-12-31"}')
check('PER2 2026.12.01 ~ 2026-12-31 → 시작 · 끝', periodDates('2026.12.01 ~ 2026-12-31').applyEnd === '2026-12-31')
check('PER3 예산 소진시까지 · 상시 → 둘 다 빈칸(짐작 0)', periodDates('예산 소진시까지').applyEnd === '' && periodDates('상시 접수').applyStart === '')
check('PER4 날짜 하나 · 셋 · 거꾸로 · 없는 날 → 빈칸', periodDates('~ 2026.12.31').applyEnd === '' && periodDates('20261201 20261202 20261203').applyEnd === '' && periodDates('20261231 ~ 20261201').applyEnd === '' && periodDates('20260230 ~ 20260301').applyEnd === '')
const sn = slimNotice({ pblancId: ' PBLN_1 ', pblancNm: '<script>x</script>공고 &amp; 지원', pblancUrl: 'javascript:alert(1)', bsnsSumryCn: 'a'.repeat(900) })
check('PER6 제어 문자(\\u0000) · 짝 없는 서로게이트 지움 · 이모지는 그대로', strip('공고\u0000이름\uD83D끝') === '공고이름끝' && strip('행사 \uD83D\uDE80 시작') === '행사 \uD83D\uDE80 시작')
check('PER7 자르기는 글자(코드 포인트) 단위 — 이모지를 반쪽으로 안 자름', clip('가\uD83D\uDE80나', 2) === '가\uD83D\uDE80' && Array.from(clip('😀'.repeat(250), 200)).length === 200)
check('PER5 다듬기 — 꺾쇠 · 엔티티 정리 · 요약 400자 · 주소는 DB 가 http(s) 만 받음(여기선 글 그대로)', sn.pblancNm === 'x 공고 & 지원' && sn.bsnsSumryCn.length === 400 && sn.pblancId === 'PBLN_1', sn)

/* ---------------- COL ---------------- */
{
  const f = fake({ admin: false })
  const r = await run(mkReq('GET', '/api/growth-collect?status=1', { authorization: 'Bearer someone' }), f)
  check('COL1 상태 보기 — 성장관리 권한 없으면 403', r.code === 403)
  const f2 = fake({ admin: true })
  const r2 = await run(mkReq('GET', '/api/growth-collect?status=1', { authorization: OWNER }), f2)
  check('COL2 상태 보기 — 권한자에게 설정 여부만(값 0)', r2.code === 200 && r2.body.secret === true && r2.body.bizinfoKey === true && !JSON.stringify(r2.body).includes(BIZKEY) && !JSON.stringify(r2.body).includes(SECRET), r2.body)
}
{
  const f = fake()
  const a = await run(mkReq('GET', '/api/growth-collect'), f)
  const b = await run(mkReq('GET', '/api/growth-collect', { authorization: 'Bearer cron-secret-WRONG-6789' }), f)
  check('COL3 예약 — 비밀값 없음 · 틀림 → 401 · 기업마당 · DB 0번', a.code === 401 && b.code === 401 && f.calls.length === 0)
  const noCron = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f, { ...ENV, CRON_SECRET: '' })
  check('COL4 서버에 예약 비밀값이 없으면 예약 길 자체가 닫힘(401)', noCron.code === 401)
}
{
  const f = fake()
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f, { ...ENV, GROWTH_COLLECT_SECRET: 'short' })
  check('COL5 수집 비밀값 없음(24자 미만) → 503 꺼짐 · 아무것도 안 받음', r.code === 503 && r.body.error === 'off' && r.body.missing.secret === true && f.calls.length === 0, r.body)
  const f2 = fake()
  const r2 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f2, { ...ENV, BIZINFO_API_KEY: '' })
  check('COL6 기업마당 키 없음 → 503 꺼짐', r2.code === 503 && r2.body.missing.bizinfoKey === true && f2.calls.length === 0)
  const f3 = fake({ beginErr: { code: '55000', message: 'collector disabled' } })
  const r3 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f3)
  check('COL7 DB 켜짐 꺼짐(기본) → 503 꺼짐 · 기업마당 0번', r3.code === 503 && r3.body.missing.enabled === true && bizCalls(f3).length === 0, r3.body)
  const f4 = fake({ beginErr: { code: '42501', message: 'not allowed' } })
  const r4 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f4)
  check('COL8 비밀값이 DB 해시와 다름 → 503 꺼짐(비밀값 맞지 않음)', r4.code === 503 && r4.body.missing.secretMatch === true)
  const f5 = fake({ beginErr: { code: 'PGRST202', message: 'Could not find the function' } })
  const r5 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f5)
  check('COL9 0037 전(함수 없음) → 503 not_installed', r5.code === 503 && r5.body.error === 'not_installed')
}
{
  const f = fake({ pages: [[notice(1), notice(2), notice(3)]] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  const begin = rpcCalls(f, 'growth_collect_begin')[0]
  const fin = rpcCalls(f, 'growth_collect_finish')[0]
  check('COL10 예약 열쇠 = KST 날짜 + 시(같은 시각 두 번 → DB 가 한 번)', begin?.body.p_idempotency_key === `cron:${kstStamp(T0).day}:${kstStamp(T0).hour}` && begin.body.p_trigger === 'cron' && kstStamp(T0).hour === '09', begin?.body)
  check('COL11 3건(한 쪽 1000 미만) → 전부 받음 · ok · 안 보인 공고 표시는 DB(complete=true)', r.code === 200 && r.body.status === 'ok' && r.body.complete === true && fin.body.p_complete === true && r.body.fetched === 3 && r.body.inserted === 3, r.body)
  check('COL12 DB 에는 비밀값을 인자로(anon) · 응답에는 비밀값 · 기업마당 키 0', begin.body.p_secret === SECRET && begin.auth === 'Bearer anon-key' && !JSON.stringify(r.body).includes(SECRET) && !JSON.stringify(r.body).includes(BIZKEY))
  check('COL13 기업마당 주소에 키 · json · 1000건', bizCalls(f).length === 1 && bizCalls(f)[0].url.includes('crtfcKey=') && bizCalls(f)[0].url.includes('searchCnt=1000') && bizCalls(f)[0].url.includes('dataType=json'))
  const ing = rpcCalls(f, 'growth_collect_ingest')[0]
  check('COL14 넣는 자료 = 다듬은 칸 + 신청 시작 · 끝', ing.body.p_items[0].pblancNm === '공고 1' && ing.body.p_items[0].applyStart === '2026-12-01' && ing.body.p_items[0].applyEnd === '2026-12-31', ing.body.p_items[0])
}
{
  // 한 쪽: 500 → 503 → 성공
  const f = fake({ pages: [500, 503, [notice(1)]] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL15 500 · 503 뒤 세 번째에 됨 → 다시 시도 2번 · ok', r.code === 200 && r.body.status === 'ok' && bizCalls(f).length === 3, r.body)
}
{
  let n = 0
  const base = fake()
  const f: Fake = {
    calls: base.calls,
    fetch: async (url: string, init: any = {}) => {
      if (url.startsWith('https://www.bizinfo.go.kr/')) {
        n++
        return json('x', 500)
      }
      return base.fetch(url, init)
    },
  }
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  const fin = rpcCalls(base, 'growth_collect_finish')[0]
  check('COL16 늘 500 → 3번 시도 · 오류(error) 로 끝 · 넣기 0 · 안 보임 표시 0', r.code === 502 && r.body.status === 'error' && n === 3 && rpcCalls(base, 'growth_collect_ingest').length === 0 && fin.body.p_complete === false && fin.body.p_error_code === 'upstream_500', r.body)
}
{
  let n = 0
  const base = fake()
  const f: Fake = {
    calls: base.calls,
    fetch: async (url: string, init: any = {}) => {
      if (url.startsWith('https://www.bizinfo.go.kr/')) {
        n++
        return json('x', 401)
      }
      return base.fetch(url, init)
    },
  }
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL17 401(키 거절) → 다시 하지 않음(1번) · 오류', n === 1 && r.body.status === 'error' && r.body.error_code === 'upstream_401', r.body)
}
{
  const thousand = Array.from({ length: 1000 }, (_, i) => notice(i))
  const f = fake({ pages: [thousand] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  const fin = rpcCalls(f, 'growth_collect_finish')[0]
  check('COL18 딱 1000건(한도에 걸림) → 일부(partial) · 안 보임 표시 0 · 500건씩 두 번 넣음', r.body.status === 'partial' && fin.body.p_complete === false && r.body.error_code === 'more_pages' && rpcCalls(f, 'growth_collect_ingest').length === 2, r.body)
}
{
  const f = fake({ pages: [[]] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL19 0건 → 비어 있음(empty) · 성공 아님 · 안 보임 표시 0', r.body.status === 'empty' && rpcCalls(f, 'growth_collect_finish')[0].body.p_complete === false && r.body.missing_marked === 0, r.body)
}
{
  const f = fake({ pages: ['text', 'text', 'text', 'text'] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL20 JSON 아님(키 틀림 · 점검) → 다시 시도 뒤 오류 upstream_not_json', r.body.status === 'error' && r.body.error_code === 'upstream_not_json', r.body)
}
{
  const f = fake({ begin: { locked: true } })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL21 다른 수집이 도는 중 → 409 · 기업마당 0번', r.code === 409 && bizCalls(f).length === 0)
  const f2 = fake({ begin: { run_id: 'run-old', status: 'ok', already: true } })
  const r2 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f2)
  check('COL22 같은 열쇠로 이미 끝남 → 200 already · 기업마당 0번', r2.code === 200 && r2.body.already === true && r2.body.run_id === 'run-old' && bizCalls(f2).length === 0)
}
{
  const f = fake({ admin: false })
  const r = await run(mkReq('POST', '/api/growth-collect', { authorization: 'Bearer pilot-jwt' }, { requestId: 'req-abcdef12' }), f)
  check('COL23 지금 받기 — 권한 없는 계정 403 · 수집 0', r.code === 403 && rpcCalls(f, 'growth_collect_begin').length === 0)
  const f2 = fake({ admin: true, lastStarted: new Date(T0 - 60_000).toISOString() })
  const r2 = await run(mkReq('POST', '/api/growth-collect', { authorization: OWNER }, { requestId: 'req-abcdef12' }), f2)
  check('COL24 지금 받기 — 1분 전에 받았으면 429(3분 안 다시 누름)', r2.code === 429 && r2.body.error === 'too_soon' && MANUAL_COOLDOWN_MS === 180_000)
  const f3 = fake({ admin: true, lastStarted: new Date(T0 - 10 * 60_000).toISOString(), pages: [[notice(1)]] })
  const r3 = await run(mkReq('POST', '/api/growth-collect', { authorization: OWNER }, { requestId: 'req-abcdef12' }), f3)
  const b3 = rpcCalls(f3, 'growth_collect_begin')[0]
  check('COL25 지금 받기 — 10분 전이면 됨 · 열쇠 manual:<요청 번호> · 비밀값은 서버가 붙임', r3.code === 200 && b3.body.p_trigger === 'manual' && b3.body.p_idempotency_key === 'manual:req-abcdef12' && b3.auth === 'Bearer anon-key')
  const f4 = fake({ admin: true })
  const r4 = await run(mkReq('POST', '/api/growth-collect', { authorization: OWNER }, { requestId: 'x; drop' }), f4)
  check('COL26 지금 받기 — 이상한 요청 번호 400', r4.code === 400 && r4.body.error === 'bad_request_id')
  const r5 = await run(mkReq('PUT', '/api/growth-collect', { authorization: OWNER }), fake({ admin: true }))
  check('COL27 다른 방법(PUT) 405', r5.code === 405)
}
{
  const page1 = Array.from({ length: 200 }, (_, i) => notice(i))
  const f = fake({ pages: [page1, page1] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f, { ...ENV, GROWTH_COLLECT_PAGED: '1' })
  check('COL28 쪽 나눠 받기 — 같은 쪽이 되풀이되면 멈추고 일부(page_repeat) · 끝없이 안 돎', r.body.status === 'partial' && r.body.error_code === 'page_repeat' && bizCalls(f).length === 2 && bizCalls(f)[1].url.includes('pageIndex=2'), r.body)
  const f2 = fake({ pages: [page1, [notice(900), notice(901)]] })
  const r2 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f2, { ...ENV, GROWTH_COLLECT_PAGED: '1' })
  check('COL29 쪽 나눠 받기 — 둘째 쪽이 짧으면 전부 받음(ok) · 202건', r2.body.status === 'ok' && r2.body.fetched === 202 && r2.body.pages === 2, r2.body)
  const f3 = fake({ pages: [page1, 500, 500, 500] as any })
  const r3 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f3, { ...ENV, GROWTH_COLLECT_PAGED: '1' })
  check('COL30 쪽 나눠 받기 — 둘째 쪽 실패 → 첫 쪽은 넣고 일부(partial) · 안 보임 표시 0', r3.body.status === 'partial' && r3.body.fetched === 200 && rpcCalls(f3, 'growth_collect_finish')[0].body.p_complete === false, r3.body)
}
{
  const f = fake({ pages: [[notice(1)]], ingestErr: true })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL31 넣기 실패(DB) → 오류로 끝 · DB 원문 글 0', r.body.status === 'error' && String(r.body.error_code).startsWith('db_') && !JSON.stringify(r.body).includes('internal detail'), r.body)
}

{
  const items = Array.from({ length: 9 }, (_, i) => notice(i))
  items.splice(4, 0, { pblancId: 'PBLN_BAD', pblancNm: '깨진 공고' } as any)
  const f = fake({ pages: [items] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  const fin = rpcCalls(f, 'growth_collect_finish')[0]
  check(
    'COL32 깨진 공고 한 건 → 반씩 나눠 다시 넣어 나머지 9건은 저장 · 그 한 건만 건너뜀 · 일부(partial) · 안 보임 표시 0',
    r.body.inserted === 9 && r.body.bad_items === 1 && r.body.status === 'partial' && r.body.error_code === 'bad_items' && fin.body.p_complete === false && /건너뛴 공고 1건/.test(fin.body.p_error_detail ?? ''),
    r.body,
  )
}
{
  const f = fake({ pages: [[{ pblancNm: '번호 없음' }, { pblancId: 'X1' }] as any] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL33 번호 · 제목 없는 줄만 옴 → 저장 0 → 비어 있음(no_valid_items) · 다 받음 아님(안 보임 표시 0)', r.body.status === 'empty' && r.body.error_code === 'no_valid_items' && rpcCalls(f, 'growth_collect_finish')[0].body.p_complete === false, r.body)
}
{
  const f = fake({ pages: [500, 500, 500] })
  let t = T0
  const res = mkRes()
  await collect(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), res, { env: ENV, fetch: f.fetch, now: () => (t += 20_000), sleep: noSleep })
  check('COL34 시간이 모자라면 다시 시도를 멈춤(서버 함수 60초 안) · 기업마당 3번 미만', bizCalls(f).length < 3 && res.body.status === 'error', { calls: bizCalls(f).length, body: res.body })
}

// 2단계 — SQL 이 건너뛴 줄 · 끝내기 실패 · 시간 한도(넣기 · 나눠 넣기까지) · 끝난 뒤 정리
{
  // 기업마당 10건 가운데 번호 없는 줄 2건(다듬기를 지나 DB 가 건너뜀 — SQL skipped)
  const items = [...Array.from({ length: 8 }, (_, i) => notice(i)), { pblancNm: '번호 없음 1' }, { pblancNm: '번호 없음 2' }] as any[]
  const f = fake({ pages: [items] })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  const fin = rpcCalls(f, 'growth_collect_finish')[0]
  check('COL35 SQL 이 건너뛴 줄이 섞이면 다 받음 아님 — 일부(bad_items) · 안 보임 표시 0 · 건너뛴 2건 기록', r.body.status === 'partial' && r.body.error_code === 'bad_items' && fin.body.p_complete === false && /건너뛴 공고 2건/.test(fin.body.p_error_detail ?? '') && r.body.inserted === 8, r.body)
}
{
  const f = fake({ pages: [[notice(1), notice(2)]], finishErr: true })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  check('COL36 끝내기 실패 → 502 finish_failed · 다 받음 아님 · 성공으로 안 보임 · DB 원문 0', r.code === 502 && r.body.error === 'finish_failed' && r.body.complete === false && r.body.error_code === 'finish_failed' && !JSON.stringify(r.body).includes('deadlock'), r.body)
}
{
  // 수집 순서를 직접 — DB 부르기는 받은 기다림(timeoutMs)보다 오래 걸리지 못한다(진짜 서버처럼 끊김) · 한 번에 cost 초
  const sim = (cost: number, pages: unknown[][], failIds: string[] = []) => {
    let t = T0
    const calls: { name: string; timeoutMs: number; at: number }[] = []
    const rpc = async (name: string, args: any, o: { timeoutMs?: number } = {}) => {
      const timeoutMs = o.timeoutMs ?? 15_000
      calls.push({ name, timeoutMs, at: t - T0 })
      if (name === 'growth_collect_begin') return { ok: true, body: { run_id: 'r1', already: false }, kind: 'ok' }
      if (name === 'growth_collect_ingest') {
        const spend = Math.min(cost, timeoutMs)
        t += spend
        if (spend < cost) return { ok: false, body: null, kind: 'unreachable' }
        if (args.p_items.some((x: any) => failIds.includes(x.pblancId))) return { ok: false, status: 400, body: null, kind: 'bad_input' }
        return { ok: true, body: { inserted: args.p_items.length, changed: 0, unchanged: 0, skipped: 0 }, kind: 'ok' }
      }
      if (name === 'growth_collect_finish') {
        t += Math.min(1500, timeoutMs)
        return { ok: true, body: { missing_marked: 0 }, kind: 'ok' }
      }
      return { ok: false, body: null, kind: 'not_installed' }
    }
    let p = 0
    const fetchPage = async () => ({ ok: true, items: pages[p++] ?? [] })
    return { calls, now: () => t, run: () => runCollect({ rpc, fetchPage, trigger: 'cron', idempotencyKey: 'cron:x:09', pageSize: 200, maxPages: 10, deadline: T0 + 55_000, now: () => t }) }
  }
  const page = (n: number, from = 0) => Array.from({ length: n }, (_, i) => notice(from + i))
  const s1 = sim(14_000, [page(200), page(200, 200), page(200, 400), page(200, 600), page(200, 800)])
  const o1 = await s1.run()
  const fin1 = s1.calls.filter((c) => c.name === 'growth_collect_finish')
  const ing1 = s1.calls.filter((c) => c.name === 'growth_collect_ingest')
  check('COL37 시간 한도는 넣기에도 — 한 번에 14초 걸리는 DB · 쪽 다섯 → 넷째 넣기는 남은 7초만 기다리다 끊김 = 시간 한도(일부) · 끝내기 한 번 · 55초 안',
    o1.status === 'partial' && o1.error_code === 'time_budget' && ing1.length === 4 && ing1.every((c) => c.at + c.timeoutMs <= 49_000) && fin1.length === 1 && s1.now() - T0 <= 55_000 && FINISH_RESERVE_MS === 6_000, { o1, used: s1.now() - T0, ing1 })
  const items = page(9)
  items.splice(4, 0, { pblancId: 'PBLN_BAD', pblancNm: '깨진 공고' } as any)
  const s2 = sim(12_000, [items], ['PBLN_BAD'])
  const o2 = await s2.run()
  const ing2 = s2.calls.filter((c) => c.name === 'growth_collect_ingest')
  check('COL38 나눠 넣기도 시간 한도 안 — 넣기마다 남은 시간만 기다림(끝내기 몫 6초는 남김) · 끝내기 한 번 · 55초 안',
    o2.error_code === 'time_budget' && ing2.every((c) => c.at + c.timeoutMs <= 49_000) && s2.calls.filter((c) => c.name === 'growth_collect_finish').length === 1 && s2.now() - T0 <= 55_000, { o2, used: s2.now() - T0, ing2 })
  const s3 = sim(1_000, [page(150)])
  const o3 = await s3.run()
  check('COL38b 시간이 넉넉하면 다 받음(ok) — 시간 한도가 정상 수집을 막지 않음', o3.status === 'ok' && o3.complete === true, o3)
}
{
  // 2026-12-01 운영 준비 — 기업마당 공식 설명서의 전체 건수(totCnt) · 첨부 칸(fileNm · flpthNm · printFileNm · printFlpthNm)
  const T0 = Date.UTC(2026, 11, 1, 1, 0, 0)
  const notice = (i: number) => ({ pblancId: `PBLN_${String(i).padStart(4, '0')}`, pblancNm: `공고 ${i}` })
  const page = (n: number, from = 0) => Array.from({ length: n }, (_, i) => notice(from + i))
  const sim = (pages: { items: unknown[]; total?: number | null }[]) => {
    const fin: any[] = []
    const rpc = async (name: string, args: any) => {
      if (name === 'growth_collect_begin') return { ok: true, body: { run_id: 'r1', already: false }, kind: 'ok' }
      if (name === 'growth_collect_ingest') return { ok: true, body: { inserted: args.p_items.length, changed: 0, unchanged: 0, skipped: 0 }, kind: 'ok' }
      if (name === 'growth_collect_finish') {
        fin.push(args)
        return { ok: true, body: { missing_marked: 0 }, kind: 'ok' }
      }
      return { ok: false, body: null, kind: 'not_installed' }
    }
    let p = 0
    const fetchPage = async () => ({ ok: true, ...(pages[p++] ?? { items: [] }) })
    return { fin, run: () => runCollect({ rpc, fetchPage, trigger: 'manual', idempotencyKey: 'manual:x', pageSize: 200, maxPages: 10, deadline: T0 + 55_000, now: () => T0 }) }
  }
  // 쪽 나눠 받기가 제대로 돌면: 200 · 200 · 150 = 550 = 기업마당 전체 550 → 다 받음
  const a = sim([{ items: page(200), total: 550 }, { items: page(200, 200), total: 550 }, { items: page(150, 400), total: 550 }])
  const oa = await a.run()
  check('COL40 쪽 나눠 받기 — 받은 공고 수 = 기업마당 전체 건수(totCnt) → 다 받음 · 전체 · 받은 수가 결과에',
    oa.status === 'ok' && oa.reported_total === 550 && oa.distinct_ids === 550 && a.fin[0].p_complete === true, oa)
  check('COL40b 다 받은 수집에도 수집 기록에 "기업마당 전체 550건 · 받은 550건" 한 줄(첫 수집 쪽 나눔 확인용)', a.fin[0].p_error_detail === '기업마당 전체 550건 · 받은 550건', a.fin[0])
  // 쪽 번호를 무시하고 같은 쪽을 다시 주면 — 되풀이(page_repeat) · 일부
  const b = sim([{ items: page(200), total: 550 }, { items: page(200), total: 550 }])
  const ob = await b.run()
  check('COL41 쪽 번호를 무시(같은 쪽 되풀이) → 일부(page_repeat) · 안 보임 표시 0', ob.status === 'partial' && ob.error_code === 'page_repeat' && b.fin[0].p_complete === false, ob)
  // 마지막 쪽이 덜 찼어도 전체 건수보다 적게 받았으면 — 일부(total_short) · 무엇이 모자랐는지 한 줄
  const c = sim([{ items: page(200), total: 900 }, { items: page(100, 200), total: 900 }])
  const oc = await c.run()
  check('COL42 받은 수(300) < 전체 건수(900) → 일부(total_short) · "기업마당 전체 900건 · 받은 300건" · 안 보임 표시 0',
    oc.status === 'partial' && oc.error_code === 'total_short' && c.fin[0].p_error_detail === '기업마당 전체 900건 · 받은 300건' && c.fin[0].p_complete === false, { oc, fin: c.fin[0] })
  // 전체 건수를 주지 않으면 예전 판단 그대로(마지막 쪽이 덜 차면 다 받음)
  const d = sim([{ items: page(120) }])
  const od = await d.run()
  check('COL43 전체 건수 없음 → 예전 판단 그대로(덜 찬 쪽 = 다 받음) · 전체 null · 기록 한 줄 없음', od.status === 'ok' && od.reported_total === null && d.fin[0].p_error_detail === null, od)
  const att = attachmentsOf({ fileNm: '공고문.hwpx', flpthNm: 'https://www.bizinfo.go.kr/cmm/fms/getImageFile.do?atchFileId=A1', printFileNm: '<b>본문</b>.pdf', printFlpthNm: '' })
  check('COL44 첨부 지문 — 파일 이름 · 경로 · 본문출력 파일(빈 칸 빼고) 한 줄 · 꺾쇠 지움 · 600자 · 첨부 없으면 빈 글 · slimNotice 에 실림',
    att === '공고문.hwpx | https://www.bizinfo.go.kr/cmm/fms/getImageFile.do?atchFileId=A1 | 본문 .pdf' && attachmentsOf({}) === '' &&
      Array.from(attachmentsOf({ fileNm: '가'.repeat(900) })).length === 600 && slimNotice({ pblancId: 'P', pblancNm: 'n', fileNm: 'a.hwp' }).attachments === 'a.hwp', att)
  check('COL45 전체 건수 읽기 — 첫 줄 totCnt(숫자 · "1,234") · 없거나 0 · 글자면 null',
    reportedTotal([{ totCnt: '1,234' }]) === 1234 && reportedTotal([{ totCnt: 87 }]) === 87 && reportedTotal([{}]) === null && reportedTotal([{ totCnt: '' }]) === null && reportedTotal([]) === null)
}
{
  const f = fake({ pages: [[notice(1)]], sweep: 'ok' })
  const r = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f)
  const f2 = fake({ pages: [[notice(1)]], sweep: 'missing' })
  const r2 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f2)
  const f3 = fake({ pages: [[notice(1)]], sweep: 'fail' })
  const r3 = await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f3)
  const f4 = fake({ pages: [500, 500, 500], sweep: 'ok' })
  await run(mkReq('GET', '/api/growth-collect', { authorization: `Bearer ${CRON}` }), f4)
  check('COL39 끝난 뒤 정리(닫힌 공고 추천 끝내기) — 됨 3건 · 0038 전이면 건너뜀 · 실패해도 수집 결과 200 · 오류 수집 뒤에는 정리 0',
    r.code === 200 && r.body.sweep === 'done' && r.body.expired === 3 && r2.code === 200 && r2.body.sweep === 'not_installed' && r3.code === 200 && r3.body.sweep === 'failed' && rpcCalls(f4, 'growth_collect_sweep').length === 0, [r.body, r2.body, r3.body])
}

/* ---------------- CON ---------------- */
const KEY = 'gxk_' + 'a'.repeat(64)
const LINK = 'gxl_' + 'b'.repeat(64)
function cfake(reply: (fn: string, body: any) => { status: number; body: unknown }) {
  const calls: Call[] = []
  return {
    calls,
    fetch: async (url: string, init: any = {}) => {
      const body = init.body ? JSON.parse(init.body) : null
      calls.push({ url, body, auth: init.headers?.Authorization ?? '' })
      const r = reply(url.split('/rpc/')[1], body)
      return json(r.body, r.status)
    },
  }
}
const ok200 = (b: unknown) => ({ status: 200, body: b })
async function call(method: string, url: string, headers: Record<string, string>, body: unknown, f: { fetch: any }, env = ENV) {
  const res = mkRes()
  await connect(mkReq(method, url, headers, body), res, { env, fetch: f.fetch, now: () => T0 })
  return res
}
{
  __resetConnectState()
  const f = cfake(() => ok200({}))
  const a = await call('GET', '/api/growth-connect?op=nope', {}, null, f)
  const b = await call('POST', '/api/growth-connect?op=hello', { authorization: `Bearer ${KEY}` }, {}, f)
  check('CON1 모르는 요청 404 · 틀린 방법 405 · DB 0번', a.code === 404 && a.body.error.code === 'unknown_op' && b.code === 405 && f.calls.length === 0)
  const c = await call('GET', '/api/growth-connect?op=hello', {}, null, f)
  const d = await call('GET', '/api/growth-connect?op=items', { authorization: 'Bearer gxk_short' }, null, f)
  const e = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${LINK}` }, null, f)
  check('CON2 키 없음 · 짧은 키 · 링크 토큰을 키로 → 모두 같은 404 not_found · DB 0번', [c, d, e].every((x) => x.code === 404 && x.body.error.code === 'not_found') && f.calls.length === 0)
}
{
  __resetConnectState()
  const f = cfake((fn, body) => (fn === 'growth_connect_hello_v2' && body.p_key === KEY ? ok200({ installation_id: 'i-1', env: 'LIVE', company_name: '(주)에이' }) : { status: 404, body: {} }))
  const r = await call('GET', '/api/growth-connect?op=hello', { authorization: `Bearer ${KEY}`, 'x-request-id': 'ax-req-12345678' }, null, f)
  check('CON3 연결 확인 — 키는 DB 인자로(anon) · 판 · 요청 번호 되돌려 줌', r.code === 200 && r.body.ok === true && r.body.api_version === API_VERSION && r.body.request_id === 'ax-req-12345678' && r.headers['x-request-id'] === 'ax-req-12345678' && r.body.data.company_name === '(주)에이' && f.calls[0].auth === 'Bearer anon-key' && r.headers['cache-control'] === 'no-store', r.body)
  const r2 = await call('GET', '/api/growth-connect?op=hello', { authorization: `Bearer ${KEY}`, 'x-request-id': 'bad id!' }, null, f)
  check('CON4 이상한 요청 번호는 새로 만듦', r2.body.request_id !== 'bad id!' && String(r2.body.request_id).length >= 8)
}
{
  __resetConnectState()
  const codes: Array<[string, number, string]> = [
    ['P0002', 404, 'not_found'],
    ['42501', 403, 'not_allowed'],
    ['53400', 429, 'limit'],
    ['22023', 400, 'bad_input'],
    ['PGRST202', 503, 'not_installed'],
    ['XX000', 503, 'unavailable'],
  ]
  let all = true
  for (const [code, http, api] of codes) {
    const f = cfake(() => ({ status: code === 'PGRST202' ? 404 : 400, body: { code, message: `relation growth_installations secret ${code}`, details: 'workspace 19000000-…' } }))
    const r = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}` }, null, f)
    const ok = r.code === http && r.body.error.code === api && !JSON.stringify(r.body).includes('growth_installations') && !JSON.stringify(r.body).includes('workspace') && /[가-힣]/.test(r.body.error.message)
    if (!ok) all = false
    if (!ok) console.log('   ', code, r.code, JSON.stringify(r.body))
  }
  check('CON5 DB 오류 → API 오류 종류 · 한국어 안내 · DB 원문(표 이름 · 작업공간) 0', all)
  const down = { fetch: async () => { throw new Error('ECONNREFUSED 10.0.0.1') } }
  const r = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}` }, null, down)
  check('CON6 DB 닿지 못함 → 503 unavailable · 원문 0', r.code === 503 && r.body.error.code === 'unavailable' && !JSON.stringify(r.body).includes('ECONN'))
  const r2 = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}` }, null, cfake(() => ok200({})), { ...ENV, SUPABASE_URL: '' })
  check('CON7 서버 설정 없음 → 503 unavailable', r2.code === 503)
}
{
  __resetConnectState()
  const f = cfake((fn, b) => (fn === 'growth_connect_items_v2' ? ok200({ demo: false, items: [], hidden: b.p_include_hidden }) : { status: 404, body: {} }))
  const r = await call('GET', '/api/growth-connect?op=items&includeHidden=1', { authorization: `Bearer ${KEY}` }, null, f)
  const r2 = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}` }, null, f)
  check('CON8 숨긴 항목 보기는 includeHidden=1 일 때만', r.body.data.hidden === true && r2.body.data.hidden === false)
}
{
  __resetConnectState()
  const f = cfake((fn) => (fn === 'growth_connect_exchange' ? ok200({ installation_id: 'i', api_key: 'gxk_x', env: 'LIVE' }) : { status: 404, body: {} }))
  const a = await call('POST', '/api/growth-connect?op=exchange', {}, { linkToken: 'gxl_short', consentScopes: ['growth_items'] }, f)
  const b = await call('POST', '/api/growth-connect?op=exchange', {}, { linkToken: LINK, consentScopes: [] }, f)
  check('CON9 연결 — 토큰 형식 틀림 · 동의 범위 없음 → 404 · DB 0번', a.code === 404 && b.code === 404 && f.calls.length === 0)
  const c = await call('POST', '/api/growth-connect?op=exchange', {}, { linkToken: LINK, representativeLabel: '김대표', consentScopes: ['growth_items', 7, 'consultations'] }, f)
  check('CON10 연결 — 글자 아닌 범위는 빼고 DB 로 · 200', c.code === 200 && JSON.stringify(f.calls[0].body.p_consent_scopes) === '["growth_items","consultations"]' && f.calls[0].body.p_link_token === LINK)
}
{
  __resetConnectState()
  let created = true
  const f = cfake((fn) => (fn === 'growth_connect_consult_v2' ? ok200({ id: 'c-1', status: 'received', created }) : { status: 404, body: {} }))
  const body = { topics: ['funding', 'grant'], message: '같이 상담', idempotencyKey: 'ax-consult-0001' }
  const a = await call('POST', '/api/growth-connect?op=consult', { authorization: `Bearer ${KEY}` }, body, f)
  created = false
  const b = await call('POST', '/api/growth-connect?op=consult', { authorization: `Bearer ${KEY}` }, body, f)
  check('CON11 상담 — 새 접수 201 · 같은 요청 번호 다시 200(같은 id)', a.code === 201 && b.code === 200 && b.body.data.id === 'c-1')
  const n = f.calls.length
  const c = await call('POST', '/api/growth-connect?op=consult', { authorization: `Bearer ${KEY}` }, { topics: ['funding'], idempotencyKey: 'short' }, f)
  const d = await call('POST', '/api/growth-connect?op=consult', { authorization: `Bearer ${KEY}` }, { topics: [], idempotencyKey: 'ax-consult-0002' }, f)
  const e = await call('POST', '/api/growth-connect?op=consult', { authorization: `Bearer ${KEY}` }, { topics: ['funding'], idempotencyKey: 'ax-consult-0003', itemId: 'not-uuid' }, f)
  check('CON12 상담 — 짧은 요청 번호 · 주제 없음 · 항목 번호 형식 틀림 → 400 · DB 0번', [c, d, e].every((x) => x.code === 400 && x.body.error.code === 'bad_input') && f.calls.length === n)
  const big = await call('POST', '/api/growth-connect?op=consult', { authorization: `Bearer ${KEY}` }, { topics: ['funding'], idempotencyKey: 'ax-consult-0004', message: 'x'.repeat(9000) }, f)
  check('CON13 몸 8KB 넘음 → 413', big.code === 413 && big.body.error.code === 'too_large')
  const st = await call('POST', '/api/growth-connect?op=item-state', { authorization: `Bearer ${KEY}` }, { itemId: '00000000-0000-0000-0000-00000000000g', state: 'hidden' }, f)
  check('CON14 상태 — 항목 번호 형식 틀림 → 400', st.code === 400)
}
{
  __resetConnectState()
  const f = cfake(() => ok200({ ok: 1 }))
  let last = mkRes()
  for (let i = 0; i < 121; i++) last = await call('GET', '/api/growth-connect?op=hello', { authorization: `Bearer ${KEY}` }, null, f)
  check('CON15 같은 키 1분 121번째 → 429 rate(보조 장치 · 하루 한도는 DB)', last.code === 429 && last.body.error.code === 'rate' && f.calls.length === 120)
  __resetConnectState()
}

// 2단계 — 사용자 표시(X-Growth-User) · 새 요청(서비스 숨김 · 열람 · 사용자 · 키 바꾸기) · 사용자 오류 종류
{
  __resetConnectState()
  const f = cfake((fn, b) => ok200({ fn, user: b.p_user_ref ?? null, args: b }))
  const bad = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}`, 'x-growth-user': 'ceo@company.kr' }, null, f)
  const short = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}`, 'x-growth-user': 'abc' }, null, f)
  check('CON16 사용자 표시가 이메일 모양 · 너무 짧음 → 400 · DB 0번(개인정보 모양은 받지 않음)', bad.code === 400 && short.code === 400 && f.calls.length === 0)
  const ok = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}`, 'x-growth-user': 'u_8f3a91c2' }, null, f)
  const none = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}` }, null, f)
  check('CON17 사용자 표시 → DB 인자 p_user_ref · 없으면 null(DB 가 사용자 인증 설치를 막음) · v2 함수', ok.body.data.fn === 'growth_connect_items_v2' && ok.body.data.user === 'u_8f3a91c2' && none.body.data.user === null)
}
{
  __resetConnectState()
  const kinds: Array<[string, string, number]> = [['user_required', 'user_required', 403], ['user_not_allowed', 'user_not_allowed', 403], ['consent_required', 'consent_required', 403]]
  let all = true
  for (const [msg, code, http] of kinds) {
    const r = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}`, 'x-growth-user': 'emp-a-0001' }, null, cfake(() => ({ status: 403, body: { code: '42501', message: msg } })))
    if (!(r.code === http && r.body.error.code === code && /[가-힣]/.test(r.body.error.message))) all = false
  }
  const cv = await call('POST', '/api/growth-connect?op=user', { authorization: `Bearer ${KEY}`, 'x-growth-user': 'mgr-a-0001' }, { action: 'consent', consentVersion: 'old', scopes: ['growth_items'] }, cfake(() => ({ status: 400, body: { code: '22023', message: 'consent_version' } })))
  const other = await call('GET', '/api/growth-connect?op=items', { authorization: `Bearer ${KEY}`, 'x-growth-user': 'emp-a-0001' }, null, cfake(() => ({ status: 403, body: { code: '42501', message: 'something else leaked' } })))
  check('CON18 사용자 오류 → user_required · user_not_allowed · consent_required(403) · consent_version(400) · 그 밖 42501 은 not_allowed(원문 0)',
    all && cv.code === 400 && cv.body.error.code === 'consent_version' && other.body.error.code === 'not_allowed' && !JSON.stringify(other.body).includes('leaked'))
}
{
  __resetConnectState()
  const f = cfake((fn, b) => ok200({ fn, b }))
  const v2 = await call('POST', '/api/growth-connect?op=exchange', {}, { linkToken: LINK, representativeLabel: '대표', consentScopes: ['growth_items'], userRef: 'rep-a-0001', consentVersion: 'gc-2026-11-30' }, f)
  const v1 = await call('POST', '/api/growth-connect?op=exchange', {}, { linkToken: LINK, consentScopes: ['growth_items'] }, f)
  const n = f.calls.length
  const badRef = await call('POST', '/api/growth-connect?op=exchange', {}, { linkToken: LINK, consentScopes: ['growth_items'], userRef: 'a@b.kr' }, f)
  check('CON19 연결 — 사용자 표시 있으면 v2(대표 등록 · 동의 판) · 없으면 예전 함수 · 표시가 이메일 모양이면 404 · DB 0번',
    v2.body.data.fn === 'growth_connect_exchange_v2' && v2.body.data.b.p_user_ref === 'rep-a-0001' && v2.body.data.b.p_consent_version === 'gc-2026-11-30' && v1.body.data.fn === 'growth_connect_exchange' && badRef.code === 404 && f.calls.length === n)
}
{
  __resetConnectState()
  const f = cfake((fn, b) => ok200({ fn, b }))
  const H = { authorization: `Bearer ${KEY}`, 'x-growth-user': 'rep-a-0001' }
  const sp = await call('POST', '/api/growth-connect?op=service-pref', H, { serviceId: 'GOV06', state: 'snoozed', snoozeDays: 30 }, f)
  const n = f.calls.length
  const sp2 = await call('POST', '/api/growth-connect?op=service-pref', H, { serviceId: 'gov06', state: 'hidden' }, f)
  const sp3 = await call('POST', '/api/growth-connect?op=service-pref', H, { serviceId: 'GOV06', state: 'in_progress' }, f)
  check('CON20 서비스 숨김 — 번호 · 상태 형식 · DB 인자(서비스 · 상태 · 일수) · 틀리면 400 · DB 0번',
    sp.body.data.fn === 'growth_connect_service_pref' && sp.body.data.b.p_service_id === 'GOV06' && sp.body.data.b.p_days === 30 && sp2.code === 400 && sp3.code === 400 && f.calls.length === n)
  const uuid = '11111111-1111-4111-8111-111111111111'
  const se = await call('POST', '/api/growth-connect?op=seen', H, { itemIds: [uuid] }, f)
  const m = f.calls.length
  const se2 = await call('POST', '/api/growth-connect?op=seen', H, { itemIds: [uuid, 'x'] }, f)
  const se3 = await call('POST', '/api/growth-connect?op=seen', H, { itemIds: Array.from({ length: 51 }, () => uuid) }, f)
  check('CON21 열람 — 항목 번호만 · 50개까지 · 섞이면 400', se.body.data.fn === 'growth_connect_seen' && se2.code === 400 && se3.code === 400 && f.calls.length === m)
  const inv = await call('POST', '/api/growth-connect?op=user', H, { action: 'invite', targetUserRef: 'mgr-a-0001' }, f)
  const k = f.calls.length
  const inv2 = await call('POST', '/api/growth-connect?op=user', H, { action: 'promote', targetUserRef: 'mgr-a-0001' }, f)
  const inv3 = await call('POST', '/api/growth-connect?op=user', H, { action: 'invite', targetUserRef: 'x@y.kr' }, f)
  const ls = await call('GET', '/api/growth-connect?op=users', H, null, f)
  const rk = await call('POST', '/api/growth-connect?op=rotate-key', H, {}, f)
  check('CON22 사용자 관리 · 키 바꾸기 — invite/consent/revoke 만 · 표시 형식 · 목록 · 키 바꾸기 함수',
    inv.body.data.b.p_action === 'invite' && inv.body.data.b.p_target_ref === 'mgr-a-0001' && inv2.code === 400 && inv3.code === 400 && f.calls.length === k + 2 && ls.body.data.b.p_action === 'list' && rk.body.data.fn === 'growth_connect_rotate_key')
  __resetConnectState()
}
{
  // 독립 검토 P1 — 바뀐 예전 키로 키 바꾸기 · 초대: DB 가 key_superseded → API 403 · 한국어 안내 · 원문 0
  const f = (async () => new Response(JSON.stringify({ code: '42501', message: 'key_superseded', details: null }), { status: 403, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch
  const res = { code: 0, body: null as unknown as Record<string, unknown>, headers: {} as Record<string, string> }
  const r = {
    status: (c: number) => ((res.code = c), r),
    json: (b: Record<string, unknown>) => ((res.body = b), r),
    setHeader: (k: string, v: string) => (res.headers[k] = v),
  }
  await connect({ method: 'POST', url: '/api/growth-connect?op=rotate-key', headers: { authorization: `Bearer gxk_${'a'.repeat(64)}`, 'x-growth-user': 'rep-a-0001' }, body: {} }, r, { env: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }, fetch: f, now: () => 1 })
  const err = (res.body?.error ?? {}) as Record<string, string>
  check('CON23 바뀐 예전 키 — key_superseded 403 · 한국어 안내(새 키로) · DB 원문 · 영어 0',
    rpcErrorKind(403, { code: '42501', message: 'key_superseded' }) === 'key_superseded' && res.code === 403 && err.code === 'key_superseded' && /새 키/.test(err.message ?? '') && !/42501|permission/i.test(JSON.stringify(res.body)), res)
  __resetConnectState()
}

{
  // 3단계 — 바뀐 예전 키는 모든 쓰기에서 403 key_superseded(DB 가 막고 API 는 같은 말로) · 읽기는 그대로 지나감
  const writes: [string, string, Record<string, unknown>][] = [
    ['POST', '/api/growth-connect?op=item-state', { itemId: '00000000-0000-4000-8000-000000000001', state: 'interested' }],
    ['POST', '/api/growth-connect?op=service-pref', { serviceId: 'GOV02', state: 'hidden' }],
    ['POST', '/api/growth-connect?op=seen', { itemIds: ['00000000-0000-4000-8000-000000000001'] }],
    ['POST', '/api/growth-connect?op=consult', { topics: ['grant'], message: '문의', idempotencyKey: 'idem-key-000001' }],
    ['POST', '/api/growth-connect?op=user', { action: 'invite', targetUserRef: 'mgr-a-0001' }],
    ['POST', '/api/growth-connect?op=user', { action: 'consent', consentVersion: 'gc-2026-11-30', scopes: ['growth_items'] }],
    ['POST', '/api/growth-connect?op=user', { action: 'revoke' }],
  ]
  const codes: string[] = []
  for (const [m, u, b] of writes) {
    const f = (async () => new Response(JSON.stringify({ code: '42501', message: 'key_superseded', details: null }), { status: 403, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch
    const res = { code: 0, body: null as unknown as Record<string, unknown> }
    const r = { status: (c: number) => ((res.code = c), r), json: (x: Record<string, unknown>) => ((res.body = x), r), setHeader: () => undefined }
    await connect({ method: m, url: u, headers: { authorization: `Bearer gxk_${'a'.repeat(64)}`, 'x-growth-user': 'rep-a-0001' }, body: b }, r, { env: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }, fetch: f, now: () => 1 })
    codes.push(`${res.code}:${((res.body?.error ?? {}) as Record<string, string>).code ?? '-'}`)
    __resetConnectState()
  }
  check('CON24 예전 키 — 쓰기 7가지(상태 · 숨김 · 열람 · 상담 · 초대 · 동의 · 철회) 모두 403 key_superseded', codes.every((c) => c === '403:key_superseded'), codes)
}

/* ---------- 3단계 — 중앙 엔진 실행(runEngine · api/growth-engine) ---------- */
type EngCall = { name: string; args: Record<string, unknown> }
function fakeEngineRpc(opts: { clients?: string[]; begin?: Record<string, unknown>; putFail?: Record<string, string>; noticesFail?: boolean; pausedAfter?: number } = {}) {
  const calls: EngCall[] = []
  const clients = opts.clients ?? ['c1', 'c2', 'c3']
  let puts = 0
  const rpc = async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args })
    if (name === 'growth_engine_begin') return { ok: true, body: opts.begin ?? { run_id: 'run-1', status: 'running', cursor: '' }, kind: 'ok' }
    if (name === 'growth_engine_notices') return opts.noticesFail ? { ok: false, body: null, kind: 'db_error' } : { ok: true, body: [{ id: 'n1' }], kind: 'ok' }
    if (name === 'growth_engine_clients') {
      if (Array.isArray(args.p_ids)) return { ok: true, body: clients.filter((c) => (args.p_ids as string[]).includes(c)).map((id) => ({ id, workspace_id: 'w', payload: {} })), kind: 'ok' }
      const after = String(args.p_after ?? '')
      const lim = Number(args.p_limit)
      return { ok: true, body: clients.filter((c) => c > after).slice(0, lim).map((id) => ({ id, workspace_id: 'w', payload: {} })), kind: 'ok' }
    }
    if (name === 'growth_engine_put_client') {
      puts += 1
      if (opts.pausedAfter !== undefined && puts > opts.pausedAfter) return { ok: false, body: null, kind: 'disabled' }
      const k = opts.putFail?.[String(args.p_client_id)]
      if (k) return { ok: false, body: null, kind: k }
      return { ok: true, body: { created: 1, refreshed: 0, suppressed: 0, stale: 0 }, kind: 'ok' }
    }
    if (name === 'growth_engine_client_error') return { ok: true, body: { recorded: true }, kind: 'ok' }
    if (name === 'growth_engine_finish') return { ok: true, body: { status: args.p_status }, kind: 'ok' }
    return { ok: false, body: null, kind: 'not_installed' }
  }
  return { rpc, calls }
}
const evalOk = (row: { id: string }) => ({ rows: [{ service_id: 'GOV02', scope_key: `k:${row.id}` }], asks: [], profileHash: 'h' })
{
  for (const [label, begin, want] of [
    ['멈춤', { paused: true }, 'paused'],
    ['다른 실행 도는 중', { locked: true }, 'locked'],
    ['같은 열쇠 도는 중', { already: true, status: 'running', run_id: 'r' }, 'running'],
    ['같은 열쇠 다 됨', { already: true, status: 'done', run_id: 'r' }, 'already'],
  ] as const) {
    const { rpc, calls } = fakeEngineRpc({ begin })
    const out = await runEngine({ rpc, evaluate: evalOk, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: Date.now() + 50_000 })
    check(`ENG1 시작에서 멈춤 — ${label} → ${want} · 업체 0 · 끝내기 0`, out.state === want && !calls.some((c) => c.name === 'growth_engine_put_client' || c.name === 'growth_engine_finish'), { out, calls })
  }
}
{
  const { rpc, calls } = fakeEngineRpc({ clients: ['a1', 'a2', 'a3', 'a4', 'a5'] })
  const out = await runEngine({ rpc, evaluate: evalOk, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: Date.now() + 50_000, pageSize: 2 })
  const puts = calls.filter((c) => c.name === 'growth_engine_put_client').map((c) => c.args.p_client_id)
  const fin = calls.find((c) => c.name === 'growth_engine_finish')
  check('ENG2 다섯 곳을 두 곳씩 — 다섯 번 넣기(차례 · 빠짐 0) · 끝 done · 셈', out.state === 'done' && puts.join(',') === 'a1,a2,a3,a4,a5' && fin?.args.p_status === 'done' && out.done === 5 && out.created === 5, { out, puts })
}
{
  const { rpc, calls } = fakeEngineRpc({ clients: ['b1', 'b2', 'b3'], putFail: { b2: 'db_error' } })
  const evalSome = (row: { id: string }) => {
    if (row.id === 'b1') throw new Error('업체 자료 원문 x')
    return evalOk(row)
  }
  const out = await runEngine({ rpc, evaluate: evalSome, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: Date.now() + 50_000 })
  const errs = calls.filter((c) => c.name === 'growth_engine_client_error').map((c) => `${c.args.p_client_id}:${c.args.p_code}`)
  check('ENG3 한 곳 평가 실패 · 한 곳 넣기 실패 → 그 업체만 실패로 적고 나머지는 넣음(짧은 이름만 · 원문 0)',
    out.state === 'done' && errs.join(',') === 'b1:evaluate_failed,b2:put_db_error' && out.done === 1 && out.failed === 2 && !JSON.stringify(calls).includes('원문'), { out, errs })
}
{
  const { rpc, calls } = fakeEngineRpc({ clients: ['p1', 'p2', 'p3'], pausedAfter: 1 })
  const out = await runEngine({ rpc, evaluate: evalOk, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: Date.now() + 50_000 })
  const fin = calls.find((c) => c.name === 'growth_engine_finish')
  check('ENG4 센터 [멈추기] → 넣기가 막히면(engine_paused) 멈춤으로 끝 · 넣은 한 곳 그대로', out.state === 'done' && fin?.args.p_status === 'stopped' && fin?.args.p_error_code === 'paused' && out.done === 1, { out })
}
{
  let t = 0
  const now = () => t
  const { rpc, calls } = fakeEngineRpc({ clients: ['t1', 't2', 't3', 't4'] })
  const slow = (row: { id: string }) => {
    t += 20_000
    return evalOk(row)
  }
  const out = await runEngine({ rpc, evaluate: slow, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: 50_000, now })
  const fin = calls.find((c) => c.name === 'growth_engine_finish')
  check('ENG5 시간 한도 — 끝내기 몫을 남기고 일부(time_budget) · 멈춘 자리 = 마지막으로 넣은 곳', out.state === 'done' && fin?.args.p_status === 'partial' && fin?.args.p_error_code === 'time_budget' && out.cursor === 't2' && out.done === 2, { out })
  const again = fakeEngineRpc({ clients: ['t1', 't2', 't3', 't4'], begin: { run_id: 'run-1', status: 'running', cursor: 't2', resumed: true } })
  const out2 = await runEngine({ rpc: again.rpc, evaluate: evalOk, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: Date.now() + 50_000 })
  const firstPage = again.calls.find((c) => c.name === 'growth_engine_clients')
  check('ENG6 같은 열쇠로 이어 하기 — 멈춘 자리 다음부터(t3 · t4) · 다 됨', out2.state === 'done' && firstPage?.args.p_after === 't2' && again.calls.filter((c) => c.name === 'growth_engine_put_client').map((c) => c.args.p_client_id).join(',') === 't3,t4', { out2 })
}
{
  const { rpc, calls } = fakeEngineRpc({ noticesFail: true })
  const out = await runEngine({ rpc, evaluate: evalOk, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: Date.now() + 50_000 })
  check('ENG7 공고 읽기 실패 → 오류로 끝 · 넣기 0', out.state === 'done' && calls.find((c) => c.name === 'growth_engine_finish')?.args.p_status === 'error' && !calls.some((c) => c.name === 'growth_engine_put_client'), out)
  check('ENG8 실패 이름 다듬기 — 소문자 · 짧은 글자만', engineCode('Put DB<Error>!') === 'putdberror' && engineCode('') === 'failed' && engineCode('x'.repeat(90)).length === 60)
}
{
  // 이어 하기 — DB 가 알려 준 '지난번 실패한 업체' 부터 다시 넣고, 그다음 멈춘 자리부터(독립 검토 P2)
  const { rpc, calls } = fakeEngineRpc({ clients: ['r1', 'r2', 'r3', 'r4'], begin: { run_id: 'run-2', status: 'running', cursor: 'r3', resumed: true, retry: ['r1', 'r2'] } })
  const out = await runEngine({ rpc, evaluate: evalOk, workspaceId: 'w', idempotencyKey: 'manual:x', today: '2026-12-01', deadline: Date.now() + 50_000 })
  const puts = calls.filter((c) => c.name === 'growth_engine_put_client').map((c) => c.args.p_client_id).join(',')
  const firstRead = calls.find((c) => c.name === 'growth_engine_clients')
  check('ENG15 이어 하기 — 실패한 업체(r1 · r2) 먼저 다시 → 멈춘 자리(r3) 다음(r4) · 다 됨 · 멈춘 자리는 실패 업체로 되돌아가지 않음',
    out.state === 'done' && puts === 'r1,r2,r4' && Array.isArray(firstRead?.args.p_ids) && out.cursor === 'r4', { out, puts })
}
{
  // 서버 함수 — 수동(로그인 · 권한) · 예약(비밀값) · 꺼짐 · 응답에 비밀값 · 토큰 0
  const ENV = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', GROWTH_ENGINE_SECRET: 'engine-secret-0123456789abcdefgh', CRON_SECRET: 'cron-secret-0123456789' }
  const mk = (admin: boolean, targets: unknown = ['11111111-1111-4111-8111-111111111111'], targetKind = 'ok') => {
    const seen: { url: string; auth: string; body: Record<string, unknown> }[] = []
    const fake = fakeEngineRpc({ clients: ['k1'] })
    const f = (async (url: string, init: RequestInit) => {
      const name = String(url).split('/rpc/')[1]
      const body = JSON.parse(String(init.body ?? '{}'))
      seen.push({ url: name, auth: String((init.headers as Record<string, string>).Authorization), body })
      if (name === 'growth_admin') return new Response(JSON.stringify(admin), { status: 200 })
      if (name === 'growth_engine_targets') {
        if (targetKind === 'disabled') return new Response(JSON.stringify({ code: '55000', message: 'engine disabled' }), { status: 400 })
        return new Response(JSON.stringify(targets), { status: 200 })
      }
      const r = await fake.rpc(name, body)
      return new Response(JSON.stringify(r.body), { status: r.ok ? 200 : 400 })
    }) as unknown as typeof fetch
    return { f, seen }
  }
  const call = async (method: string, url: string, headers: Record<string, string>, body: unknown, f: typeof fetch, env: Record<string, string> = ENV) => {
    const res = { code: 0, body: null as unknown as Record<string, unknown> }
    const r = { status: (c: number) => ((res.code = c), r), json: (x: Record<string, unknown>) => ((res.body = x), r), setHeader: () => undefined }
    await engineHandler({ method, url, headers, body }, r, { env, fetch: f, now: () => Date.parse('2026-12-01T01:00:00Z'), loadEvaluator: async () => ({ evaluate: evalOk, version: 't' }) })
    return res
  }
  const a = mk(false)
  const r1 = await call('POST', '/api/growth-engine', { authorization: 'Bearer user-token' }, { requestId: 'req-00000001', workspaceId: '11111111-1111-4111-8111-111111111111' }, a.f)
  const r2 = await call('POST', '/api/growth-engine', { authorization: 'Bearer user-token' }, { requestId: 'x', workspaceId: '11111111-1111-4111-8111-111111111111' }, a.f)
  const r3 = await call('POST', '/api/growth-engine', { authorization: 'Bearer user-token' }, { requestId: 'req-00000001', workspaceId: 'nope' }, a.f)
  check('ENG9 수동 — 권한 없으면 403 · 요청 번호 · 작업공간 모양 틀리면 400(엔진 함수 0)', r1.code === 403 && r2.code === 400 && r3.code === 400 && !a.seen.some((x) => x.url.startsWith('growth_engine_')), [r1, r2, r3])
  const b = mk(true)
  const r4 = await call('POST', '/api/growth-engine', { authorization: 'Bearer user-token' }, { requestId: 'req-00000001', workspaceId: '11111111-1111-4111-8111-111111111111', clientId: 'k1' }, b.f)
  const beg = b.seen.find((x) => x.url === 'growth_engine_begin')
  check('ENG10 수동 — 대표 로그인으로만 부름(비밀값 0) · 열쇠 manual:<요청 번호> · 업체 한 곳 · 200 · 셈',
    r4.code === 200 && beg?.body.p_idempotency_key === 'manual:req-00000001' && beg?.body.p_client_id === 'k1' && b.seen.filter((x) => x.url.startsWith('growth_engine_')).every((x) => x.auth === 'Bearer user-token' && !('p_secret' in x.body)) && r4.body.done === 1, r4)
  const c = mk(true)
  const r5 = await call('GET', '/api/growth-engine', { authorization: 'Bearer wrong' }, null, c.f)
  const r6 = await call('GET', '/api/growth-engine', { authorization: 'Bearer cron-secret-0123456789' }, null, c.f, { ...ENV, GROWTH_ENGINE_SECRET: '' })
  const d = mk(true, [], 'disabled')
  const r7 = await call('GET', '/api/growth-engine', { authorization: 'Bearer cron-secret-0123456789' }, null, d.f)
  const e = mk(true, [])
  const r8 = await call('GET', '/api/growth-engine', { authorization: 'Bearer cron-secret-0123456789' }, null, e.f)
  check('ENG11 예약 — 예약 비밀값 틀리면 401 · 엔진 비밀값 없으면 503 꺼짐 · DB 에서 꺼져 있으면 503 꺼짐 · 대상 0 이면 200 아무것도 안 함',
    r5.code === 401 && r6.code === 503 && r7.code === 503 && (r7.body.missing as Record<string, boolean>)?.enabled === true && r8.code === 200 && r8.body.note === 'no_targets' && !e.seen.some((x) => x.url === 'growth_engine_begin'), [r5, r6, r7, r8])
  const g = mk(true)
  const r9 = await call('GET', '/api/growth-engine', { authorization: 'Bearer cron-secret-0123456789' }, null, g.f)
  const gb = g.seen.find((x) => x.url === 'growth_engine_begin')
  check('ENG12 예약 — 모든 엔진 함수에 비밀값 · 열쇠 cron:<KST 날짜> · 응답에 비밀값 · 토큰 · 작업공간 전체 번호 0',
    r9.code === 200 && gb?.body.p_idempotency_key === 'cron:2026-12-01' && g.seen.filter((x) => x.url.startsWith('growth_engine_')).every((x) => x.body.p_secret === ENV.GROWTH_ENGINE_SECRET && x.auth === 'Bearer anon')
      && !/engine-secret|cron-secret|11111111-1111-4111/.test(JSON.stringify(r9.body)), r9)
}
{
  // 서버 묶음(api/_growth/engine.gen.mjs)이 node 에서 그대로 돈다 — 화면과 같은 판정 · 같은 입력이면 같은 줄 · 판정 판 칸
  const row = { id: 'srv-1', workspace_id: 'w', company_name: '시험', payload: { customFields: [{ id: 'f', label: '결산월', value: '12' }] }, updated_at: '2026-11-20T00:00:00Z' }
  const notices = [{ id: '11111111-1111-1111-1111-111111111111', source_id: 'PBLN_1', title: '2026 소프트웨어 창업기업 사업화 지원', agency: '서울시', period_text: '2026-11-20 ~ 2026-12-30', target: '중소기업', summary: '창업 7년 이내', url: 'https://www.bizinfo.go.kr/x', apply_end: '2026-12-30' }]
  const e1 = evaluateClient(row, notices, '2026-12-01')
  const e2 = evaluateClient(row, notices, '2026-12-01')
  const r0 = e1.rows[0] as Record<string, unknown> | undefined
  check('ENG13 서버 묶음 — 같은 입력 같은 줄 · 판정 판(규칙 판 · 기준일 · 유효기간 · 근거 · 지문) · 엔진 판',
    JSON.stringify(e1) === JSON.stringify(e2) && !!r0 && typeof r0.eligibility_rule_version === 'string' && r0.eligibility_basis_date === '2026-11-20' && String(r0.eligibility_valid_until) >= '2026-12-01'
      && typeof (r0.eligibility_evidence as Record<string, unknown>)?.kind === 'string' && /^[0-9a-f]{32}$/.test(e1.profileHash) && typeof ENGINE_VERSION === 'string', { e1: JSON.stringify(e1).slice(0, 400) })
  const changed = evaluateClient({ ...row, payload: { customFields: [{ id: 'f', label: '결산월', value: '6' }] } }, notices, '2026-12-01')
  const later = evaluateClient(row, notices, '2026-12-02')
  check('ENG14 회사 정보 지문 — 결산월이 바뀌면 다름 · 날짜만 지나면 같음(매일 실행이 승인 항목을 흔들지 않음)', changed.profileHash !== e1.profileHash && later.profileHash === e1.profileHash)
}

console.log(`\n성장관리 서버 시험 — 통과 ${passed} · 실패 ${failed}`)
if (failed > 0) process.exit(1)
