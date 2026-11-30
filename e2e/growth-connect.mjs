/**
 * qa:growthconnect — 중앙 성장관리 G6-4 · G6-5 통합(진짜 DB · 진짜 PostgREST · 진짜 서버 함수 코드).
 *
 *   로컬 PostgreSQL(마이그레이션 전부 + 0037) ← PostgREST ← api/growth-collect.js · api/growth-connect.js(이 파일 안에서 그대로 부름)
 *   밖에서 흉내 내는 것은 기업마당 응답 하나뿐. 로그인은 서명한 JWT(PostgREST 가 검증) · anon 키도 서명한 anon JWT.
 *
 *   GC1  준비 — 0037 · 대표 성장관리 권한(0021 다음에 자동) · 팀장 0
 *   GC2  수집기 꺼짐 — 설정 없음 · 꺼짐(enabled=false) → '꺼짐' · 기업마당 0번 · 공고 0
 *   GC3  수집 — 3건 → ok · 공고 3 · 판 3 · 같은 시각 예약 다시 → already · 그대로
 *   GC4  대표 '지금 받기' — 바뀐 1 · 없어진 1 → 판 2 · 안 보임 표시 1 · 지운 공고 0 · 3분 안 다시 → 429
 *   GC5  일부 수집(쪽 되풀이) → 안 보임 표시 새로 0 · 팀장 '지금 받기' 403
 *   GC6  설치 A(한빛) · B(바다) · D(DEMO) · 연결 토큰 → 설치 키(한 번만) · 같은 토큰 두 번째 404
 *   GC7  hello — A 키 = 한빛 · B 키 = 바다 · DEMO = 데모 기업
 *   GC8  items — A 키는 A 것만(승인 전 · B 것 0) · B 키는 B 것만 · 내부 칸 0
 *   GC9  남의 항목 — A 키로 B 항목 상태 바꾸기 404 · 숨김 → 기본 목록 빠짐 → includeHidden → 복원
 *   GC10 상담 — A 201 → 같은 번호 200(같은 id) · B 가 A 번호 404 · 고객 이벤트함 한 줄(대표 REST 로 보임) · A 상담 목록 = A 것만
 *   GC11 DEMO — 데모 한 줄 · 상담 accepted false · 표 0줄
 *   GC12 멈춤 → A 키 404 → 다시 켬 → 됨 · B 다시 연결 → 예전 B 키 404 · 해제 → 영구 404
 *   GC13 팀장 — 설치 만들기 막힘 · 표 0줄 · anon REST 로 설치 · 키 표 직접 읽기 막힘
 *   GC14 응답 전부 — 작업공간 id · 내부 메모 · 키 해시 · 적합도 0
 *   GC15 되돌리기(rollback_0037) → 연결 'not_installed'(동의 범위 오류와 다름) · 수집 '꺼짐' 아님 not_installed → 0037 다시 → 같은 키로 됨 · 기록 그대로
 *
 *   node e2e/growth-connect.mjs   (pg_ctlcluster 16 main start 먼저 · root)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import collect from '../api/growth-collect.js'
import connect, { __resetConnectState } from '../api/growth-connect.js'

const DB = process.env.AXGC_DB ?? 'axgc'
const SHOTS = process.argv[2] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const REF = 'qagc'
const OS_PORT = 4562
const OS = `http://localhost:${OS_PORT}`
const OS_OUT = 'dist-qa-gc'
const PGRST_PORT = 4561
const SECRET = 'e2e-local-jwt-secret-at-least-32-characters-long'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ' — ' + (typeof detail === 'object' ? JSON.stringify(detail) : String(detail)).slice(0, 600)}`)
}

const OWNER = { id: '0e000000-0000-4000-8000-0000000000a1', email: 'owner@e2e.kr', password: 'owner-pass' }
const PILOT = { id: '0e000000-0000-4000-8000-0000000000b1', email: 'pilot@e2e.kr', password: 'pilot-pass' }
const USERS = [OWNER, PILOT]
const OWNER_WS = '0e0000aa-0000-4000-8000-00000000000a'

// ---------- DB ----------
execSync('bash scripts/db-local/e2e-pilot-db.sh', { stdio: 'ignore', env: { ...process.env, AXE2E_DB: DB } })
const sql = (q) => execSync(`su postgres -c "psql -At -q -v ON_ERROR_STOP=1 -d ${DB}"`, { input: q, stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim()
sql(`
insert into public.operations_clients (id, workspace_id, company_name, status, payload, created_at, updated_at) values
  ('gc-a', '${OWNER_WS}', '한빛정밀(주)', 'active', jsonb_build_object('notes', '내부 메모 — 대표 개인 채무'), now(), now()),
  ('gc-b', '${OWNER_WS}', '바다상사', 'active', '{}'::jsonb, now(), now());
`)
check(
  'GC1 준비 — 0037 들어감 · 대표만 성장관리 권한(0021 다음) · 팀장 0',
  sql(`select count(*) from pg_proc where proname = 'growth_connect_items'`) === '1' &&
    sql(`select string_agg((select email from auth.users u where u.id = c.user_id), ',') from public.user_capabilities c where capability = 'can_manage_growth_network'`) === OWNER.email,
)

// ---------- PostgREST ----------
let PGRST = process.env.POSTGREST_BIN ?? '.cache/postgrest/postgrest'
if (!existsSync(PGRST)) {
  mkdirSync('.cache/postgrest', { recursive: true })
  execSync('curl -sSL -o .cache/postgrest/p.tar.xz https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz && tar xf .cache/postgrest/p.tar.xz -C .cache/postgrest')
  PGRST = '.cache/postgrest/postgrest'
}
const pgrst = spawn(PGRST, [], {
  stdio: 'ignore',
  detached: true,
  env: { ...process.env, PGRST_DB_URI: `postgres://authenticator:e2e-local@127.0.0.1:5432/${DB}`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(PGRST_PORT), PGRST_DB_POOL: '5' },
})
const stop = () => {
  try {
    process.kill(-pgrst.pid)
  } catch {
    /* 이미 꺼짐 */
  }
}
for (let i = 0; i < 80; i += 1) {
  try {
    const r = await fetch(`http://127.0.0.1:${PGRST_PORT}/`)
    if (r.status < 500) break
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 250))
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const sign = (p) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' })
  const body = b64(p)
  return `${h}.${body}.${createHmac('sha256', SECRET).update(`${h}.${body}`).digest('base64url')}`
}
const jwt = (u) => sign({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: 4102444800 })
const ANON = sign({ role: 'anon', exp: 4102444800 })
const BASE = 'https://gc.supabase.local'
// 서버 함수가 부르는 Supabase 주소(/rest/v1/…) → 로컬 PostgREST(/…)
const routed = (url, init) => fetch(url.startsWith(BASE) ? url.replace(`${BASE}/rest/v1`, `http://127.0.0.1:${PGRST_PORT}`) : url, init)

// 기업마당 흉내 — 차례로 줄 응답
let bizPages = []
let bizCalls = 0
const serverFetch = async (url, init) => {
  if (url.startsWith('https://www.bizinfo.go.kr/')) {
    bizCalls += 1
    const next = bizPages.shift() ?? []
    return new Response(JSON.stringify({ jsonArray: next }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return routed(url, init)
}
const COLLECT_SECRET = 'gc-collect-secret-0123456789-abcdef'
const ENV = { SUPABASE_URL: BASE, SUPABASE_ANON_KEY: ANON, GROWTH_COLLECT_SECRET: COLLECT_SECRET, CRON_SECRET: 'gc-cron-secret-0123456789', BIZINFO_API_KEY: 'gc-biz-key' }

function mkRes() {
  const r = { code: 0, body: null, headers: {} }
  r.status = (c) => ((r.code = c), r)
  r.json = (b) => ((r.body = b), r)
  r.setHeader = (k, v) => (r.headers[k.toLowerCase()] = v)
  return r
}
// DB 가 적는 시각(started_at)은 실제 시각 — 서버 함수 시계도 실제 시각에서 출발해 앞으로만 민다(예약 열쇠는 KST 시각마다)
let clock = Date.now()
async function runCollect(method, headers = {}, body = undefined, env = ENV) {
  const res = mkRes()
  await collect({ method, url: '/api/growth-collect', headers, body }, res, { env, fetch: serverFetch, now: () => clock, sleep: async () => {} })
  return res
}
const cron = () => runCollect('GET', { authorization: `Bearer ${ENV.CRON_SECRET}` })
const allBodies = []
async function api(method, op, key, body, query = '') {
  const res = mkRes()
  await connect({ method, url: `/api/growth-connect?op=${op}${query}`, headers: key ? { authorization: `Bearer ${key}` } : {}, body }, res, { env: ENV, fetch: serverFetch, now: () => clock })
  allBodies.push(JSON.stringify(res.body))
  return res
}
async function rpc(u, fn, body) {
  const r = await fetch(`http://127.0.0.1:${PGRST_PORT}/rpc/${fn}`, { method: 'POST', headers: { authorization: `Bearer ${jwt(u)}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const t = await r.text()
  let j = null
  try {
    j = JSON.parse(t)
  } catch {
    j = t
  }
  return { status: r.status, body: j }
}
const notice = (id, title, extra = {}) => ({ pblancId: id, pblancNm: title, jrsdInsttNm: '중소벤처기업부', reqstBeginEndDe: '20261201 ~ 20261231', pblancUrl: `https://www.bizinfo.go.kr/${id}`, ...extra })

try {
  // ---------- GC2 꺼짐 ----------
  bizCalls = 0
  const off1 = await cron()
  sql(`insert into public.growth_collect_config (id, secret_hash, enabled) values (1, sha256(convert_to('${COLLECT_SECRET}', 'UTF8')), false)`)
  const off2 = await cron()
  check(
    'GC2 수집기 꺼짐 — 설정 없음 · enabled=false 모두 503 꺼짐 · 기업마당 0번 · 공고 0',
    off1.code === 503 && off1.body.error === 'off' && off2.code === 503 && off2.body.missing?.enabled === true && bizCalls === 0 && sql('select count(*) from public.grant_notices') === '0',
    { off1: off1.body, off2: off2.body },
  )

  // ---------- GC3 수집 ----------
  sql('update public.growth_collect_config set enabled = true where id = 1')
  bizPages = [[notice('PBLN_000001', '2027 창업 사업화 지원'), notice('PBLN_000002', '스마트공장 보급'), notice('PBLN_000003', '수출 바우처')]]
  const c1 = await cron()
  check(
    'GC3 수집 3건 → ok · 공고 3 · 판 3 · 신청 끝날 읽음 · 수집 기록 ok',
    c1.code === 200 && c1.body.status === 'ok' && sql('select count(*) from public.grant_notices') === '3' && sql('select count(*) from public.grant_notice_versions') === '3' &&
      sql(`select apply_end from public.grant_notices where source_id = 'PBLN_000001'`) === '2026-12-31' && sql(`select status from public.grant_collect_runs order by started_at desc limit 1`) === 'ok',
    c1.body,
  )
  bizCalls = 0
  const c2 = await cron()
  check('GC3b 같은 시각 예약 다시 → already · 기업마당 0번 · 공고 그대로', c2.code === 200 && c2.body.already === true && bizCalls === 0 && sql('select count(*) from public.grant_collect_runs') === '1', c2.body)

  // ---------- GC4 지금 받기 ----------
  clock += 10 * 60_000
  bizPages = [[notice('PBLN_000001', '2027 창업 사업화 지원(마감 연장)'), notice('PBLN_000002', '스마트공장 보급')]]
  const m1 = await runCollect('POST', { authorization: `Bearer ${jwt(OWNER)}` }, { requestId: 'gc-manual-0001' })
  check(
    'GC4 대표 지금 받기 — 바뀐 1(판 2) · 없어진 1(안 보임 표시) · 지운 공고 0',
    m1.code === 200 && m1.body.status === 'ok' && m1.body.changed === 1 && m1.body.missing_marked === 1 &&
      sql(`select version from public.grant_notices where source_id = 'PBLN_000001'`) === '2' &&
      sql(`select (missing_since is not null)::text from public.grant_notices where source_id = 'PBLN_000003'`) === 'true' &&
      sql('select count(*) from public.grant_notices') === '3',
    m1.body,
  )
  clock = Date.now() + 60_000 // 방금 받은 지 1분 뒤
  const m2 = await runCollect('POST', { authorization: `Bearer ${jwt(OWNER)}` }, { requestId: 'gc-manual-0002' })
  check('GC4b 3분 안 다시 누름 → 429 too_soon', m2.code === 429 && m2.body.error === 'too_soon')

  // ---------- GC5 일부 수집 ----------
  clock += 61 * 60_000
  const page = Array.from({ length: 50 }, (_, i) => notice(`PBLN_1${String(i).padStart(5, '0')}`, `대량 공고 ${i}`))
  bizPages = [page, page]
  const before = sql('select count(*) from public.grant_notices where missing_since is not null')
  const p1 = await runCollect('GET', { authorization: `Bearer ${ENV.CRON_SECRET}` }, undefined, { ...ENV, GROWTH_COLLECT_PAGED: '1', GROWTH_COLLECT_PAGE_SIZE: '50' })
  check(
    'GC5 쪽 되풀이 → 일부(partial) · 새 공고 50은 넣음 · 안 보임 표시 새로 0',
    p1.body.status === 'partial' && p1.body.error_code === 'page_repeat' && sql('select count(*) from public.grant_notices') === '53' &&
      sql('select count(*) from public.grant_notices where missing_since is not null') === before,
    p1.body,
  )
  const pp = await runCollect('POST', { authorization: `Bearer ${jwt(PILOT)}` }, { requestId: 'gc-manual-0003' })
  check('GC5b 팀장 지금 받기 → 403', pp.code === 403)

  // ---------- 성장 항목(대표 · 진짜 권한 길) ----------
  const nid = sql(`select id from public.grant_notices where source_id = 'PBLN_000001'`)
  await rpc(OWNER, 'growth_rule_set_status', { p_service_id: 'GOV01', p_status: 'ACTIVE', p_publication: 'PUBLIC_AUTO', p_rule_version: '0.1.0', p_review_due: '2027-06-30', p_source_ids: ['L08'], p_note: '로컬 시험' })
  const up = async (client, service, scope, title, pub = 'PUBLIC_AUTO', extra = {}) =>
    (await rpc(OWNER, 'growth_item_upsert', { p_workspace_id: OWNER_WS, p_client_id: client, p_service_id: service, p_scope_key: scope, p_origin: 'auto', p_publication: pub, p_title: title, p_reason: '업종 · 지역이 맞아요', p_internal_note: '내부: 적합도 높음', p_fit: 'HIGH', ...extra })).body
  const ia = await up('gc-a', 'GOV01', 'notice:PBLN_000001', '창업 사업화 지원', 'PUBLIC_AUTO', { p_notice_id: nid, p_deadline: '2026-12-31', p_link_url: 'https://www.bizinfo.go.kr/PBLN_000001' })
  const ia2 = await up('gc-a', 'FIN01', 'year:2027', '정책자금 상담 후보', 'REVIEW_REQUIRED')
  const ib = await up('gc-b', 'GOV01', 'notice:PBLN_000002', '스마트공장 보급')
  const ir = await up('gc-a', 'RISK08', 'once', '보험 검토', 'PUBLIC_AUTO')
  const appr = await rpc(OWNER, 'growth_item_review', { p_item_id: ir.id, p_decision: 'approve' })
  check('항목 준비 — A 셋 · B 하나 · 보험 승인 막힘', ia.created && ia2.created && ib.created && ir.created && appr.status >= 400, { ia, ia2, ib, ir, appr })

  // ---------- GC6 설치 · 연결 ----------
  const inst = async (client, ref, env, scopes) => (await rpc(OWNER, 'growth_install_create', { p_workspace_id: OWNER_WS, p_client_id: client, p_label: `${client} AX`, p_install_ref: ref, p_env: env, p_scopes: scopes })).body.id
  const iA = await inst('gc-a', 'hanbit-ax', 'LIVE', ['growth_items', 'consultations'])
  const iB = await inst('gc-b', 'bada-ax', 'LIVE', ['growth_items', 'consultations'])
  const iD = await inst('gc-a', 'demo-ax', 'DEMO', ['growth_items', 'consultations'])
  const link = async (id) => (await rpc(OWNER, 'growth_install_issue_link', { p_installation_id: id, p_minutes: 30 })).body.link_token
  const [lA, lB, lD] = [await link(iA), await link(iB), await link(iD)]
  __resetConnectState()
  const ex = async (t, scopes = ['growth_items', 'consultations']) => api('POST', 'exchange', '', { linkToken: t, representativeLabel: '대표', consentScopes: scopes })
  const eA = await ex(lA)
  const eA2 = await ex(lA)
  const eB = await ex(lB)
  const eD = await ex(lD)
  const kA = eA.body?.data?.api_key
  const kB = eB.body?.data?.api_key
  const kD = eD.body?.data?.api_key
  check(
    'GC6 연결 토큰 → 설치 키(gxk_) · 같은 토큰 두 번째 404 not_found · DB 에 평문 0',
    /^gxk_[0-9a-f]{64}$/.test(kA ?? '') && /^gxk_/.test(kB ?? '') && /^gxk_/.test(kD ?? '') && eA2.code === 404 && eA2.body.error.code === 'not_found' &&
      sql(`select count(*) from public.growth_install_secrets s where char_length(s.prefix) > 8 or s::text like '%${(kA ?? 'x').slice(4)}%' or s::text like '%${(lA ?? 'x').slice(4)}%'`) === '0',
    { eA: eA.body, eA2: eA2.body },
  )

  // ---------- GC7 hello ----------
  const hA = await api('GET', 'hello', kA)
  const hB = await api('GET', 'hello', kB)
  const hD = await api('GET', 'hello', kD)
  check('GC7 hello — A = 한빛 · B = 바다 · DEMO = 데모 기업 · 판 growth-connect/1', hA.body.data.company_name === '한빛정밀(주)' && hB.body.data.company_name === '바다상사' && hD.body.data.company_name === '데모 기업' && hA.body.api_version === 'growth-connect/1', { hA: hA.body, hB: hB.body })

  // ---------- GC8 items ----------
  const itA = await api('GET', 'items', kA)
  const itB = await api('GET', 'items', kB)
  const titlesA = (itA.body.data.items ?? []).map((x) => x.title)
  const titlesB = (itB.body.data.items ?? []).map((x) => x.title)
  check('GC8 A 키 = A 의 자동 공개 1건만(승인 전 · 보험 · B 것 0) · B 키 = B 것만', JSON.stringify(titlesA) === '["창업 사업화 지원"]' && JSON.stringify(titlesB) === '["스마트공장 보급"]', { titlesA, titlesB })
  await rpc(OWNER, 'growth_item_review', { p_item_id: ia2.id, p_decision: 'approve', p_reason: '담당자가 확인했어요' })
  const itA2 = await api('GET', 'items', kA)
  check('GC8b 담당자 승인 → A 목록에 2건', itA2.body.data.items.length === 2)

  // ---------- GC9 남의 항목 · 숨김 ----------
  const cross = await api('POST', 'item-state', kA, { itemId: ib.id, state: 'hidden' })
  check('GC9 A 키로 B 항목 숨기기 → 404 not_found · B 항목 그대로 new', cross.code === 404 && sql(`select state from public.growth_items where id = '${ib.id}'`) === 'new')
  const hide = await api('POST', 'item-state', kA, { itemId: ia.id, state: 'hidden', actorRef: 'ceo' })
  const lsHidden = await api('GET', 'items', kA)
  const lsAll = await api('GET', 'items', kA, undefined, '&includeHidden=1')
  const restore = await api('POST', 'item-state', kA, { itemId: ia.id, state: 'restore' })
  check(
    'GC9b 숨김 → 기본 목록 빠짐 · includeHidden 에는 있음 · 복원 → 확인함',
    hide.code === 200 && lsHidden.body.data.items.length === 1 && lsAll.body.data.items.length === 2 && restore.body.data.state === 'acknowledged',
    { hide: hide.body, restore: restore.body },
  )

  // ---------- GC10 상담 ----------
  const cA = await api('POST', 'consult', kA, { topics: ['funding', 'grant', 'funding'], message: '자금과 지원사업 같이요', idempotencyKey: 'hanbit-consult-0001', itemId: ia.id, requesterLabel: '이한빛' })
  const cA2 = await api('POST', 'consult', kA, { topics: ['funding'], message: '다시', idempotencyKey: 'hanbit-consult-0001' })
  const cBx = await api('POST', 'consult', kB, { topics: ['funding'], message: 'x', idempotencyKey: 'hanbit-consult-0001' })
  const ev = await fetch(`http://127.0.0.1:${PGRST_PORT}/customer_events?source_type=eq.growth_connect&select=event_type,operations_client_id,customer_safe_payload`, { headers: { authorization: `Bearer ${jwt(OWNER)}` } }).then((r) => r.json())
  const lA2 = await api('GET', 'consults', kA)
  const lB2 = await api('GET', 'consults', kB)
  check(
    'GC10 상담 — A 201 → 같은 번호 200 같은 id · B 가 같은 번호를 써도 B 의 새 상담(201 · 다른 id · 서로 안 막음) · 대표 받은함(REST) 회사마다 한 줄 · 목록은 자기 것만',
    cA.code === 201 && cA2.code === 200 && cA2.body.data.id === cA.body.data.id && cBx.code === 201 && cBx.body.data.id !== cA.body.data.id &&
      Array.isArray(ev) && ev.length === 2 && ev.filter((e) => e.operations_client_id === 'gc-a').length === 1 &&
      JSON.stringify(ev.find((e) => e.operations_client_id === 'gc-a').customer_safe_payload.topics) === '["funding","grant"]' &&
      lA2.body.data.consultations.length === 1 && lB2.body.data.consultations.length === 1 && lB2.body.data.consultations[0].id === cBx.body.data.id &&
      sql(`select state from public.growth_items where id = '${ia.id}'`) === 'consult_requested',
    { cA: cA.body, cBx: cBx.body, ev },
  )

  // ---------- GC11 DEMO ----------
  const dI = await api('GET', 'items', kD)
  const dC = await api('POST', 'consult', kD, { topics: ['funding'], message: '데모', idempotencyKey: 'demo-consult-0001' })
  check('GC11 DEMO — 데모 한 줄 · 상담 accepted false · 표 0줄(실제 자료 0)', dI.body.data.demo === true && dI.body.data.items.length === 1 && dC.body.data.accepted === false && sql(`select count(*) from public.growth_consultations where installation_id = '${iD}'`) === '0')

  // ---------- GC12 멈춤 · 회전 · 해제 ----------
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iA, p_status: 'paused' })
  const pA = await api('GET', 'items', kA)
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iA, p_status: 'active' })
  const rA = await api('GET', 'items', kA)
  const lB3 = await link(iB)
  const eB2 = await ex(lB3, ['growth_items'])
  const oldB = await api('GET', 'items', kB)
  const newB = await api('GET', 'items', eB2.body.data.api_key)
  const newBc = await api('GET', 'consults', eB2.body.data.api_key)
  // 독립 검토 P1 — 멈추기 전에 보낸 연결 토큰으로 상대가 다시 켜지 못함
  const iP = await inst('gc-b', 'pause-ax', 'LIVE', ['growth_items'])
  const lP = await link(iP)
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iP, p_status: 'paused' })
  const exP = await ex(lP, ['growth_items'])
  check('GC12b 멈춘 설치 — 멈추기 전에 보낸 토큰으로 연결 404 · 설치는 그대로 멈춤 · 설치 키 0', exP.code === 404 && sql(`select status from public.growth_installations where id = '${iP}'`) === 'paused' && sql(`select count(*) from public.growth_install_secrets where installation_id = '${iP}' and kind = 'api'`) === '0', exP.body)
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iA, p_status: 'revoked', p_reason: '고객 요청' })
  const vA = await api('GET', 'hello', kA)
  const reA = await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iA, p_status: 'active' })
  check(
    'GC12 멈춤 404 → 다시 켬 200 · B 다시 연결 → 예전 키 404 · 새 키 200 · 줄인 동의(상담 뺌) 403 · 해제 404 · 해제 다시 켜기 막힘',
    pA.code === 404 && rA.code === 200 && oldB.code === 404 && newB.code === 200 && newBc.code === 403 && vA.code === 404 && reA.status >= 400,
    { pA: pA.code, rA: rA.code, oldB: oldB.code, newB: newB.code, newBc: newBc.body, vA: vA.code },
  )

  // ---------- GC13 팀장 · anon ----------
  const pc = await rpc(PILOT, 'growth_install_create', { p_workspace_id: OWNER_WS, p_client_id: 'gc-a', p_label: 'x', p_install_ref: 'pilot-ax', p_env: 'LIVE', p_scopes: ['growth_items'] })
  const pr = await fetch(`http://127.0.0.1:${PGRST_PORT}/growth_installations?select=id`, { headers: { authorization: `Bearer ${jwt(PILOT)}` } }).then((r) => r.json())
  const pi = await fetch(`http://127.0.0.1:${PGRST_PORT}/growth_items?select=id`, { headers: { authorization: `Bearer ${jwt(PILOT)}` } }).then((r) => r.json())
  const an = await fetch(`http://127.0.0.1:${PGRST_PORT}/growth_install_secrets?select=prefix`, { headers: { authorization: `Bearer ${ANON}` } })
  const an2 = await fetch(`http://127.0.0.1:${PGRST_PORT}/growth_installations?select=id`, { headers: { authorization: `Bearer ${ANON}` } })
  const ow = await fetch(`http://127.0.0.1:${PGRST_PORT}/growth_install_secrets?select=prefix`, { headers: { authorization: `Bearer ${jwt(OWNER)}` } })
  check(
    'GC13 팀장 설치 만들기 막힘 · 설치 · 항목 0줄 · anon 키 · 설치 표 막힘 · 대표도 키 표는 못 읽음',
    pc.status >= 400 && Array.isArray(pr) && pr.length === 0 && Array.isArray(pi) && pi.length === 0 && an.status >= 400 && an2.status >= 400 && ow.status >= 400,
    { pc: pc.status, pr, an: an.status, an2: an2.status, ow: ow.status },
  )

  // ---------- GC14 응답 모양 ----------
  const leak = allBodies.filter((b) => /workspace_id|internal_note|secret_hash|"fit"|내부:|채무|0e0000aa/.test(b))
  check(`GC14 연결 응답 ${allBodies.length}개 — 작업공간 id · 내부 메모 · 키 해시 · 적합도 0`, leak.length === 0, leak.slice(0, 2))

  // ---------- GC15 되돌리기 → 다시 ----------
  const newKeyB = eB2.body.data.api_key
  sql(execSync('cat supabase/manual/rollback_0037.sql').toString())
  __resetConnectState()
  const rb = await api('GET', 'items', newKeyB)
  clock += 61 * 60_000
  const rbc = await cron()
  sql(execSync('cat supabase/migrations/20261130000037_growth_core.sql').toString())
  const back = await api('GET', 'items', newKeyB)
  check(
    'GC15 되돌리기 → 연결 503 not_installed(동의 범위 오류와 다름) · 수집 not_installed → 0037 다시 → 같은 키 200 · 항목 · 공고 · 상담 기록 그대로',
    rb.code === 503 && rb.body.error.code === 'not_installed' && rbc.code === 503 && rbc.body.error === 'not_installed' && back.code === 200 &&
      sql('select count(*) from public.grant_notices') === '53' && sql('select count(*) from public.growth_consultations') === '2',
    { rb: rb.body, rbc: rbc.body, back: back.code },
  )

  // ================= 화면(대표 센터) — 진짜 DB · 진짜 서버 함수 · 브라우저 =================
  // 승인할 후보 하나 더(B · 담당자 확인 뒤)
  const ib2 = await up('gc-b', 'CERT01', 'cert:venture:none', '벤처 확인 준비', 'REVIEW_REQUIRED')
  execSync(`npx vite build --outDir ${OS_OUT} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon', VITE_DATA_MODE: 'supabase' } })
  const osServer = spawn('npx', ['vite', 'preview', '--outDir', OS_OUT, '--port', String(OS_PORT), '--strictPort'], { stdio: 'ignore', detached: true })
  const stopOs = () => {
    try {
      process.kill(-osServer.pid)
    } catch {
      /* 이미 꺼짐 */
    }
  }
  for (let i = 0; i < 80; i += 1) {
    try {
      if ((await fetch(OS)).ok) break
    } catch {
      /* 아직 */
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  const userObj = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
  const sessionOf = (u) => ({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: `refresh-${u.id}`, user: userObj(u) })
  const whoOf = (auth) => USERS.find((u) => jwt(u) === (auth ?? '').replace(/^Bearer /, '')) ?? null
  const jr = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  const supaRoute = async (r) => {
    const req = r.request()
    const url = new URL(req.url())
    const p = decodeURIComponent(url.pathname)
    const headers = req.headers()
    if (p === '/auth/v1/token') {
      const body = JSON.parse(req.postData() ?? '{}')
      const u = url.searchParams.get('grant_type') === 'refresh_token' ? USERS.find((x) => `refresh-${x.id}` === body.refresh_token) : USERS.find((x) => x.email === body.email && x.password === body.password)
      return u ? r.fulfill(jr(sessionOf(u))) : r.fulfill(jr({ error: 'invalid_grant' }, 400))
    }
    if (p === '/auth/v1/user') {
      const u = whoOf(headers['authorization'])
      return u ? r.fulfill(jr(userObj(u))) : r.fulfill(jr({ msg: 'no' }, 401))
    }
    if (p === '/auth/v1/logout') return r.fulfill({ status: 204, body: '' })
    if (p.startsWith('/storage/v1/')) return r.fulfill(jr([]))
    if (p.startsWith('/rest/v1/')) {
      const fwd = { ...headers }
      delete fwd['host']
      if (!whoOf(fwd['authorization'])) delete fwd['authorization']
      const res = await r.fetch({ url: `http://127.0.0.1:${PGRST_PORT}${p.slice('/rest/v1'.length)}${url.search}`, headers: fwd })
      return r.fulfill({ status: res.status(), headers: { ...res.headers(), 'access-control-allow-origin': '*' }, body: await res.text() })
    }
    return r.fulfill(jr([]))
  }
  // 화면이 부르는 /api/growth-collect — 진짜 서버 함수 코드 그대로(비밀값 · 기업마당 흉내는 이 시험 안)
  const apiRoute = async (r) => {
    const req = r.request()
    const res = mkRes()
    await collect({ method: req.method(), url: new URL(req.url()).pathname + new URL(req.url()).search, headers: req.headers(), body: req.postData() ?? undefined }, res, {
      env: ENV,
      fetch: serverFetch,
      now: () => Date.now() + 10 * 60_000,
      sleep: async () => {},
    })
    return r.fulfill(jr(res.body, res.code))
  }
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
  const errors = []
  const shot = async (page, name) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
  }
  async function login(u, viewport = { width: 1440, height: 900 }) {
    const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
    await ctx.route(`https://${REF}.supabase.co/**`, supaRoute)
    await ctx.route(`${OS}/api/growth-collect**`, apiRoute)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${u.email}: ${String(e)}`))
    await page.goto(`${OS}/login`, { waitUntil: 'networkidle' })
    await page.getByLabel('이메일').fill(u.email)
    await page.getByLabel('비밀번호').fill(u.password)
    await page.getByRole('button', { name: /^로그인/ }).click()
    await page.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 15000 }).catch(() => {})
    await page.waitForLoadState('networkidle')
    return { ctx, page }
  }
  const go = async (page, path) => {
    await page.goto(OS + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
  }
  const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  try {
    const o = await login(OWNER)
    await go(o.page, '/settings?tab=system')
    const entry = o.page.getByTestId('growth-center-entry')
    await entry.waitFor({ timeout: 15000 })
    await shot(o.page, 'gc-ui-0-settings-entry')
    await entry.click()
    await o.page.getByTestId('gc-home').waitFor({ timeout: 15000 })
    const homeText = await o.page.getByTestId('gc-home').innerText()
    await shot(o.page, 'gc-ui-1-home-pc')
    check('GC16 대표 — 설정 › 시스템 줄 → 센터 첫 화면 줄 넷(공고 수집 · 승인 대기 2건 · 연결된 AX · 통합 상담)', /공고 수집/.test(homeText) && /승인 대기\s*2건/.test(homeText) && /연결된 AX/.test(homeText) && /통합 상담/.test(homeText), homeText)

    // 승인 — B 후보 제목을 다듬어 승인 → 서버 approved · B 의 새 키로 보임
    await o.page.getByTestId('gc-row-review').click()
    await o.page.getByTestId('gc-review').waitFor()
    await shot(o.page, 'gc-ui-2-review')
    await o.page.getByTestId('gc-review-row').filter({ hasText: '벤처 확인 준비' }).click()
    await o.page.getByTestId('gc-review-title').fill('벤처기업 확인 준비 안내')
    await o.page.getByTestId('gc-review-reason').fill('업력 · 연구 인력 조건을 함께 확인해 드려요')
    await shot(o.page, 'gc-ui-3-review-modal')
    await o.page.getByTestId('gc-review-approve').click()
    await o.page.waitForTimeout(800)
    const bItems = await api('GET', 'items', newKeyB)
    check(
      'GC17 승인 대기 → 제목 다듬어 [승인] → 서버 approved · 바다 AX 목록에 다듬은 제목 · 보험 후보는 [승인] 꺼짐',
      sql(`select review_status || '|' || title from public.growth_items where id = '${ib2.id}'`) === 'approved|벤처기업 확인 준비 안내' && bItems.body.data.items.some((x) => x.title === '벤처기업 확인 준비 안내'),
      bItems.body,
    )
    await o.page.getByTestId('gc-review-row').filter({ hasText: '보험' }).click()
    const insDisabled = await o.page.getByTestId('gc-review-approve').isDisabled()
    const insNote = await o.page.getByTestId('gc-review-expert').count()
    check('GC17b 보험 후보 — 승인 단추 꺼짐 · 전문가 전용 한 줄', insDisabled && insNote === 1)
    await o.page.keyboard.press('Escape')

    // 새 연결 → 연결 토큰 → AX 서버가 연결 → 확인
    await go(o.page, '/growth-center?view=ax')
    await o.page.getByTestId('gc-ax-new').click()
    await o.page.getByTestId('gc-ax-client').selectOption('gc-b')
    await o.page.getByTestId('gc-ax-label').fill('바다 견적 AX')
    await o.page.getByTestId('gc-ax-url').fill('http://not-secure.example')
    const urlBlocked = await o.page.getByTestId('gc-ax-create').isDisabled()
    await o.page.getByTestId('gc-ax-url').fill('https://bada-quote.example.kr')
    await shot(o.page, 'gc-ui-4-ax-new')
    await o.page.getByTestId('gc-ax-create').click()
    await o.page.waitForTimeout(800)
    await o.page.getByTestId('gc-ax-row').filter({ hasText: '바다 견적 AX' }).click()
    await o.page.getByTestId('gc-ax-issue').click()
    const tokenEl = o.page.getByTestId('gc-ax-link-token')
    await tokenEl.waitFor({ timeout: 10000 })
    const uiToken = (await tokenEl.innerText()).trim()
    await shot(o.page, 'gc-ui-5-ax-token')
    const exUi = await ex(uiToken, ['growth_items'])
    const helloUi = await api('GET', 'hello', exUi.body?.data?.api_key)
    check(
      'GC18 새 연결(http 주소 막힘 · DEMO 기본) → 연결 토큰 한 번 보임 → AX 서버가 연결 → 연습(DEMO) · 데모 기업 · DB 에 토큰 평문 0',
      urlBlocked && /^gxl_[0-9a-f]{64}$/.test(uiToken) && helloUi.code === 200 && helloUi.body.data.env === 'DEMO' && helloUi.body.data.company_name === '데모 기업' &&
        sql(`select count(*) from public.growth_install_secrets s where s::text like '%${uiToken.slice(4)}%'`) === '0',
      { uiToken, helloUi: helloUi.body },
    )
    await o.page.keyboard.press('Escape')

    // 통합 상담 — 단계 · 고객에게 보일 한 줄 · 내부 메모
    await go(o.page, '/growth-center?view=consult')
    await o.page.getByTestId('gc-consult-row').first().click()
    await o.page.getByTestId('gc-consult-status').selectOption('docs_requested')
    await o.page.getByTestId('gc-consult-public').fill('부가세 과세표준증명을 올려 주세요')
    await o.page.getByTestId('gc-consult-internal').fill('내부: 기보 먼저')
    await shot(o.page, 'gc-ui-6-consult')
    await o.page.getByTestId('gc-consult-save').click()
    await o.page.waitForTimeout(800)
    check(
      'GC19 상담 단계 · 공개 한 줄 · 내부 메모 저장(서버) · 단계 기록 한 줄',
      sql(`select string_agg(status || '|' || public_note || '|' || internal_note, ',') from public.growth_consultations where status = 'docs_requested'`) === 'docs_requested|부가세 과세표준증명을 올려 주세요|내부: 기보 먼저' &&
        sql(`select count(*) from public.growth_consultation_events where to_status = 'docs_requested'`) === '1',
    )

    // 공고 수집 — 서버 준비 · [지금 새로 받기](진짜 서버 함수 → DB)
    const runsBefore = sql(`select count(*) from public.grant_collect_runs where trigger = 'manual'`)
    bizPages = [[notice('PBLN_000001', '2027 창업 사업화 지원(마감 연장)'), notice('PBLN_000004', '새 공고 — 디자인 바우처')]]
    await go(o.page, '/growth-center?view=collect')
    await o.page.getByTestId('gc-collect').waitFor()
    const server = await o.page.getByTestId('gc-collect-server').innerText()
    await o.page.getByTestId('gc-collect-now').click()
    await o.page.waitForTimeout(1200)
    await shot(o.page, 'gc-ui-7-collect')
    check(
      'GC20 공고 수집 — 서버 준비 있음 · 있음 · 있음 · [지금 새로 받기] → 수동 수집 한 번 · 새 공고 들어옴',
      /있음 · 있음 · 있음/.test(server) && Number(sql(`select count(*) from public.grant_collect_runs where trigger = 'manual'`)) === Number(runsBefore) + 1 &&
        sql(`select count(*) from public.grant_notices where source_id = 'PBLN_000004'`) === '1',
      { server, runsBefore },
    )

    // 팀장 — 센터 막힘 · 설정 줄 없음 · 성장 표 읽기 0
    const pl = await login(PILOT)
    await go(pl.page, '/growth-center')
    const blocked = await pl.page.getByTestId('growth-center-blocked').count()
    const homeRows = await pl.page.getByTestId('gc-home').count()
    await go(pl.page, '/settings?tab=system')
    const pEntry = await pl.page.getByTestId('growth-center-entry').count()
    check('GC21 팀장 — 센터 열면 막힘(줄 0) · 설정 › 시스템에 센터 줄 0', (blocked === 1 || homeRows === 0) && homeRows === 0 && pEntry === 0, { blocked, homeRows, pEntry })
    await pl.ctx.close()

    // 휴대폰 390 — 첫 화면 · AX 목록 넘침 0
    const m = await login(OWNER, { width: 390, height: 844 })
    await go(m.page, '/growth-center')
    await m.page.getByTestId('gc-home').waitFor({ timeout: 15000 })
    const ox1 = await overflowX(m.page)
    await shot(m.page, 'gc-ui-8-home-390')
    await go(m.page, '/growth-center?view=ax')
    const ox2 = await overflowX(m.page)
    await shot(m.page, 'gc-ui-9-ax-390')
    check('GC22 390 — 센터 첫 화면 · 연결된 AX 옆 넘침 0', ox1 <= 0 && ox2 <= 0, { ox1, ox2 })
    await m.ctx.close()
    await o.ctx.close()
    check('GC23 화면 JS 오류 0', errors.length === 0, errors.slice(0, 3))
  } finally {
    await browser.close()
    stopOs()
  }
} catch (e) {
  check('예외 없이 끝남', false, String(e?.stack ?? e))
} finally {
  stop()
}

console.log(`\n중앙 성장관리 연결 통합 — 통과 ${pass} · 실패 ${fail}`)
process.exit(fail > 0 ? 1 : 0)
