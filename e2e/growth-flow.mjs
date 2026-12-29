/**
 * qa:growthflow — 중앙 성장관리 3단계 전체 흐름(진짜 DB · 진짜 PostgREST · 진짜 서버 함수 코드 · 진짜 엔진 묶음 · 브라우저).
 *
 *   공고 수집 → 고객 정보 → 업체별 자동 후보(서버 엔진 · 안전 모드) → 담당자 승인 → 고객사 AX 목록 → 관심 · 상담 → 고객 이벤트함 → 상담 상태
 *   회사 셋(정밀 제조 · 소프트웨어 · 자료 없음) · 계정: 대표(rep) · 성장관리 담당자(mgr) · 직원(등록 안 됨) · 그 회사의 고객 계정(등록 안 됨)
 *   + 서비스 전체 숨김 · 자료 부족 · 공고 정정 · 규칙 변경 · 예전 자격 판정 무효 · 예전 설치 키 · 연결 멈춤 · 같은 요청 다시(멱등) · 예약 꺼짐
 *   + 고객사 AX 공통 연결 키트(examples/growth-connect-kit) — 진짜 연결 서버에 그대로(GF20b ~ GF20d)
 *   밖에서 흉내 내는 것은 기업마당 응답 하나뿐. 운영 DB · 실제 고객사 · 실발송 0.
 *
 *   node e2e/growth-flow.mjs [사진 폴더]   (pg_ctlcluster 16 main start 먼저 · root)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import collect from '../api/growth-collect.js'
import connect, { __resetConnectState } from '../api/growth-connect.js'
import engine from '../api/growth-engine.js'

const DB = process.env.AXGF_DB ?? 'axgf'
const SHOTS = process.argv[2] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const REF = 'qagf'
const OS_PORT = 4572
const OS = `http://localhost:${OS_PORT}`
const OS_OUT = 'dist-qa-gf'
const PGRST_PORT = 4571
const SECRET = 'e2e-local-jwt-secret-at-least-32-characters-long'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ' — ' + (typeof detail === 'object' ? JSON.stringify(detail) : String(detail)).slice(0, 700)}`)
}

const OWNER = { id: '0e000000-0000-4000-8000-0000000000a1', email: 'owner@e2e.kr', password: 'owner-pass' }
const PILOT = { id: '0e000000-0000-4000-8000-0000000000b1', email: 'pilot@e2e.kr', password: 'pilot-pass' }
const USERS = [OWNER, PILOT]
const OWNER_WS = '0e0000aa-0000-4000-8000-00000000000a'

// ---------- DB ----------
execSync('bash scripts/db-local/e2e-pilot-db.sh', { stdio: 'ignore', env: { ...process.env, AXE2E_DB: DB } })
const sql = (q) => execSync(`su postgres -c "psql -At -q -v ON_ERROR_STOP=1 -d ${DB}"`, { input: q, stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim()
const RICH = { corporateNumber: '110111-1234567', businessNumber: '123-81-45678', businessAddress: '서울특별시 강남구 테헤란로 1', industry: '제조업', businessItem: '정밀기계 부품', establishedAt: '2022-03-02', employeeCount: '12명', customFields: [{ id: 'f1', label: '결산월', value: '12' }], notes: '내부 메모 — 대표 개인 사정' }
const SOFT = { corporateNumber: '110111-7654321', businessNumber: '220-81-11111', businessAddress: '부산광역시 해운대구 센텀로 1', industry: '소프트웨어 개발', establishedAt: '2024-05-10', employeeCount: '5명', customFields: [{ id: 'f1', label: '결산월', value: '12' }] }
const j = (o) => JSON.stringify(o).replace(/'/g, "''")
sql(`
insert into public.operations_clients (id, workspace_id, company_name, status, payload, created_at, updated_at) values
  ('gf-a', '${OWNER_WS}', '(주)새봄정밀', 'active', '${j(RICH)}'::jsonb, now(), now()),
  ('gf-b', '${OWNER_WS}', '(주)한결소프트', 'active', '${j(SOFT)}'::jsonb, now(), now()),
  ('gf-c', '${OWNER_WS}', '자료없음상회', 'active', '{}'::jsonb, now(), now());
`)
check(
  'GF0 준비 — 0039 들어감 · 안전 모드(자동 공개 꺼짐 · 예약 꺼짐) · 대표만 성장관리 권한',
  sql(`select count(*) from pg_proc where proname = 'growth_engine_put_client'`) === '1' &&
    sql(`select auto_publish::text || cron_enabled::text from public.growth_engine_config where id = 1`) === 'falsefalse' &&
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
const BASE = 'https://gf.supabase.local'
const routed = (url, init) => fetch(url.startsWith(BASE) ? url.replace(`${BASE}/rest/v1`, `http://127.0.0.1:${PGRST_PORT}`) : url, init)
let bizPages = []
const serverFetch = async (url, init) => {
  if (url.startsWith('https://www.bizinfo.go.kr/')) return new Response(JSON.stringify({ jsonArray: bizPages.shift() ?? [] }), { status: 200, headers: { 'content-type': 'application/json' } })
  return routed(url, init)
}
const COLLECT_SECRET = 'gf-collect-secret-0123456789-abcdef'
const ENGINE_SECRET = 'gf-engine-secret-0123456789-abcdef'
const ENV = { SUPABASE_URL: BASE, SUPABASE_ANON_KEY: ANON, GROWTH_COLLECT_SECRET: COLLECT_SECRET, CRON_SECRET: 'gf-cron-secret-0123456789', BIZINFO_API_KEY: 'gf-biz-key' }
function mkRes() {
  const r = { code: 0, body: null, headers: {} }
  r.status = (c) => ((r.code = c), r)
  r.json = (b) => ((r.body = b), r)
  r.setHeader = (k, v) => (r.headers[k.toLowerCase()] = v)
  return r
}
const clock = () => Date.now()
async function runEngine(u, body, env = ENV) {
  const res = mkRes()
  await engine({ method: 'POST', url: '/api/growth-engine', headers: { authorization: `Bearer ${jwt(u)}` }, body }, res, { env, fetch: serverFetch, now: clock })
  return res
}
async function cronEngine(env) {
  const res = mkRes()
  await engine({ method: 'GET', url: '/api/growth-engine', headers: { authorization: `Bearer ${env.CRON_SECRET}` } }, res, { env, fetch: serverFetch, now: clock })
  return res
}
const CV = 'gc-2026-11-30'
const userOf = new Map()
const allBodies = []
async function api(method, op, key, body, query = '', user = undefined) {
  const res = mkRes()
  const ref = user === undefined ? userOf.get(key) : user
  const headers = { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(ref ? { 'x-growth-user': ref } : {}) }
  await connect({ method, url: `/api/growth-connect?op=${op}${query}`, headers, body }, res, { env: ENV, fetch: serverFetch, now: clock })
  allBodies.push(JSON.stringify(res.body))
  return res
}
async function rpc(u, fn, body) {
  const r = await fetch(`http://127.0.0.1:${PGRST_PORT}/rpc/${fn}`, { method: 'POST', headers: { authorization: `Bearer ${jwt(u)}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const t = await r.text()
  let v = null
  try {
    v = JSON.parse(t)
  } catch {
    v = t
  }
  return { status: r.status, body: v }
}
const raw = (id, title, extra = {}) => ({ pblancId: id, pblancNm: title, jrsdInsttNm: '중소벤처기업부', reqstBeginEndDe: '20261120 ~ 20261230', pblancUrl: `https://www.bizinfo.go.kr/${id}`, ...extra })
const itemsOf = (cid) => sql(`select coalesce(string_agg(service_id || '|' || scope_key, ',' order by service_id, scope_key), '') from public.growth_items where operations_client_id = '${cid}' and scope_key <> '*'`)

try {
  // ---------- GF1 공고 수집(예약 수집 흉내 — 기업마당 응답만 흉내) ----------
  sql(`insert into public.growth_collect_config (id, secret_hash, enabled) values (1, sha256(convert_to('${COLLECT_SECRET}', 'UTF8')), true)`)
  bizPages = [[
    raw('PBLN_9001', '2027 서울 제조 중소기업 스마트공장 보급', { trgetNm: '중소기업', bsnsSumryCn: '서울 소재 제조업 중소기업', pldirSportRealmLclasCodeNm: '기술' }),
    raw('PBLN_9002', '2027 부산 소프트웨어 창업기업 사업화', { trgetNm: '창업 7년 이내 기업', bsnsSumryCn: '부산 소재 소프트웨어 창업기업', pldirSportRealmLclasCodeNm: '창업' }),
  ]]
  const col = mkRes()
  await collect({ method: 'GET', url: '/api/growth-collect', headers: { authorization: `Bearer ${ENV.CRON_SECRET}` } }, col, { env: ENV, fetch: serverFetch, now: clock, sleep: async () => {} })
  check('GF1 공고 수집 — 2건 ok · 중앙 공고 2', col.code === 200 && col.body.status === 'ok' && sql('select count(*) from public.grant_notices') === '2', col.body)
  const nid = (s) => sql(`select id from public.grant_notices where source_id = '${s}'`)

  // 규칙 GOV02 · GOV03 켜기(대표 · 출처 L08 full · 같은 판 0.1.0 전문가 검증) — 시험 DB 에서만
  const on = async (sid) => {
    await rpc(OWNER, 'growth_source_set', { p_source_id: 'L08', p_scope: 'full', p_review_due: sql(`select (public.growth_today() + 30)::text`) })
    await rpc(OWNER, 'growth_rule_verify', { p_service_id: sid, p_rule_version: '0.1.0', p_source_ids: ['L08'], p_legal_from: '2026-01-01', p_legal_to: null, p_review_due: sql(`select (public.growth_today() + 30)::text`), p_eligibility_required: true, p_note: 'qa' })
    return rpc(OWNER, 'growth_rule_set_status', { p_service_id: sid, p_status: 'ACTIVE', p_publication: 'PUBLIC_AUTO', p_rule_version: '0.1.0', p_review_due: sql(`select (public.growth_today() + 30)::text`), p_source_ids: ['L08'], p_note: 'qa' })
  }
  await on('GOV02')
  await on('GOV03')

  // ---------- GF2 서버 엔진(대표 수동 · 전체) — 진짜 판정 묶음 · 안전 모드 ----------
  const e1 = await runEngine(OWNER, { requestId: 'gf-run-00000001', workspaceId: OWNER_WS })
  const runs = sql(`select status || '|' || trigger || '|' || clients_done || '|' || clients_failed from public.growth_engine_runs order by started_at desc limit 1`)
  check('GF2 엔진 전체 실행 — 200 · 업체 셋 다 됨 · 실패 0 · 실행 기록(수동)', e1.code === 200 && e1.body.status === 'done' && e1.body.done >= 3 && e1.body.failed === 0 && /^done\|manual\|\d+\|0$/.test(runs), { body: e1.body, runs })
  const a0 = itemsOf('gf-a')
  const mdNow = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(5)
  const FIS01_SEASON = mdNow >= '09-15' && mdNow <= '12-15'
  const b0 = itemsOf('gf-b')
  const c0 = itemsOf('gf-c')
  check('GF3 업체별 후보 — 정밀 제조: 서울 제조 공고 · 가결산 · 벤처확인 / 소프트웨어: 부산 공고 / 부산 공고는 서울 회사에 0',
    // 가결산(FIS01)은 엔진이 9/15 ~ 12/15 에만 낸다(12월 결산 법인)(services/growth/engine.ts) — 그 밖의 날에는 없는 것이 맞다(12/16 ~ 8/31 에 돌려도 같은 뜻으로 재게)
    /GOV03\|notice:PBLN_9001/.test(a0) && /FIS01\|year:\d{4}/.test(a0) === FIS01_SEASON && /CERT01\|cert:venture:none/.test(a0) && /GOV02\|notice:PBLN_9002/.test(b0) && !/PBLN_9002/.test(a0), { a0, b0, FIS01_SEASON })
  const st = (await rpc(OWNER, 'growth_engine_status', { p_workspace_id: OWNER_WS })).body
  const cs = Object.fromEntries((st.clients ?? []).map((c) => [c.client_id, c]))
  check('GF4 자료 부족 — 자료 없는 회사는 후보가 모두 확인 필요(자료 부족) · 받을 자료 목록(짐작 0)',
    (cs['gf-c']?.counts?.data_short ?? 0) >= 1 && !(cs['gf-c']?.counts?.needs_approval) && (cs['gf-c']?.asks?.length ?? 0) >= 3 && c0.length > 0, cs['gf-c'])
  check('GF5 안전 모드 — 엔진이 만든 항목은 고객에게 0(자동 공개 꺼짐) · 승인 대기열에 있음',
    sql(`select count(*) from public.growth_items i where i.engine_run_id is not null and public.growth_item_visible(i)`) === '0' &&
      ((await rpc(OWNER, 'growth_pending_items', { p_workspace_id: OWNER_WS })).body ?? []).filter((x) => x.origin === 'auto').length >= 5)
  const before = sql('select count(*) from public.growth_items')
  const e2 = await runEngine(OWNER, { requestId: 'gf-run-00000001', workspaceId: OWNER_WS })
  const e3 = await runEngine(OWNER, { requestId: 'gf-run-00000002', workspaceId: OWNER_WS })
  check('GF6 같은 요청 다시 → 그대로(already) · 새 요청으로 다시 계산 → 새 항목 0(중복 추천 0)',
    e2.code === 200 && e2.body.already === true && e3.code === 200 && e3.body.created === 0 && sql('select count(*) from public.growth_items') === before, { e2: e2.body, e3: e3.body })

  // ---------- GF7 담당자 승인 → 고객사 AX 목록 ----------
  const itB = sql(`select id from public.growth_items where operations_client_id = 'gf-b' and scope_key = 'notice:PBLN_9002'`)
  const ap = await rpc(OWNER, 'growth_item_review', { p_item_id: itB, p_decision: 'approve', p_title: '부산 소프트웨어 창업 사업화', p_reason: '지역 · 업종이 맞는 공고예요 — 신청 전에 세부 조건을 같이 봐요' })
  check('GF7 담당자 승인 → 보임', ap.status === 200 && ap.body.visible === true, ap.body)
  const iB = (await rpc(OWNER, 'growth_install_create', { p_workspace_id: OWNER_WS, p_client_id: 'gf-b', p_label: '한결 AX', p_install_ref: 'ax-gf-b', p_env: 'LIVE', p_scopes: ['growth_items', 'consultations'] })).body.id
  const iA = (await rpc(OWNER, 'growth_install_create', { p_workspace_id: OWNER_WS, p_client_id: 'gf-a', p_label: '새봄 AX', p_install_ref: 'ax-gf-a', p_env: 'LIVE', p_scopes: ['growth_items', 'consultations'] })).body.id
  const link = async (id) => (await rpc(OWNER, 'growth_install_issue_link', { p_installation_id: id, p_minutes: 30 })).body.link_token
  __resetConnectState()
  const ex = async (t, userRef) => {
    const r = await api('POST', 'exchange', '', { linkToken: t, representativeLabel: '대표', consentScopes: ['growth_items', 'consultations'], userRef, consentVersion: CV })
    if (r.body?.data?.api_key) userOf.set(r.body.data.api_key, userRef)
    return r.body?.data?.api_key
  }
  const kB = await ex(await link(iB), 'rep-gf-b-0001')
  const kA = await ex(await link(iA), 'rep-gf-a-0001')
  const lsB = await api('GET', 'items', kB)
  const titlesB = (lsB.body?.data?.items ?? []).map((x) => x.title)
  check('GF8 고객사 AX(한결) — 승인한 한 건만 보임(엔진 후보 · 남의 회사 0) · 금액은 확인 필요', lsB.code === 200 && JSON.stringify(titlesB) === '["부산 소프트웨어 창업 사업화"]' && lsB.body.data.items[0].amount?.verified === false, titlesB)
  const lsA = await api('GET', 'items', kA)
  check('GF9 다른 회사(새봄) 키 — 한결 항목 0 · 승인 전 후보 0', lsA.code === 200 && (lsA.body?.data?.items ?? []).length === 0, lsA.body?.data?.items)
  const crossA = await api('POST', 'item-state', kA, { itemId: itB, state: 'interested' })
  check('GF10 새봄 키로 한결 항목 바꾸기 → 404', crossA.code === 404, crossA.body)

  // ---------- GF11 계정 — 직원 · 그 회사의 고객 계정 · 담당자(초대 → 동의) ----------
  const emp = await api('GET', 'items', kB, undefined, '', 'emp-gf-b-0001')
  const cust = await api('GET', 'items', kB, undefined, '', 'cust-gf-b-0001')
  await api('POST', 'user', kB, { action: 'invite', targetUserRef: 'mgr-gf-b-0001' })
  const mgrBefore = await api('GET', 'items', kB, undefined, '', 'mgr-gf-b-0001')
  const mgrOk = await api('POST', 'user', kB, { action: 'consent', consentVersion: CV, scopes: ['growth_items'] }, '', 'mgr-gf-b-0001')
  const mgrItems = await api('GET', 'items', kB, undefined, '', 'mgr-gf-b-0001')
  const mgrConsult = await api('POST', 'consult', kB, { topics: ['grant'], message: 'x', idempotencyKey: 'gf-mgr-consult-01' }, '', 'mgr-gf-b-0001')
  check('GF11 직원 403 · 그 회사의 고객 계정 403 · 담당자 동의 전 403 → 동의 → 항목만(상담은 동의 안 한 범위라 403)',
    emp.code === 403 && cust.code === 403 && mgrBefore.code === 403 && mgrOk.code === 200 && mgrItems.code === 200 && mgrItems.body.data.items.length === 1 && mgrConsult.code === 403,
    { emp: emp.code, cust: cust.code, mgrBefore: mgrBefore.code, mgrOk: mgrOk.body, mgrItems: mgrItems.code, mgrConsult: mgrConsult.code })

  // ---------- GF12 관심 → 상담 → 고객 이벤트함 → 상담 상태 ----------
  const intr = await api('POST', 'item-state', kB, { itemId: itB, state: 'interested' })
  const c1 = await api('POST', 'consult', kB, { topics: ['grant'], message: '이 공고 신청을 도와주세요', idempotencyKey: 'gf-consult-000001', itemId: itB })
  const c2 = await api('POST', 'consult', kB, { topics: ['grant'], message: '이 공고 신청을 도와주세요', idempotencyKey: 'gf-consult-000001', itemId: itB })
  const ev = sql(`select count(*) from public.customer_events where source_type = 'growth_connect'`)
  check('GF12 관심 → 상담 201 → 같은 번호 다시 200(같은 건) · 항목 상태 상담 요청 · 고객 이벤트함 한 줄',
    intr.code === 200 && c1.code === 201 && c2.code === 200 && c1.body.data.id === c2.body.data.id && sql(`select state from public.growth_items where id = '${itB}'`) === 'consult_requested' && Number(ev) >= 1,
    { intr: intr.code, c1: c1.code, c2: c2.code, ev })
  const cid = c1.body.data.id
  const ss = await rpc(OWNER, 'growth_consult_set_status', { p_id: cid, p_status: 'scheduled', p_public_note: '12월 5일 오후 2시 통화', p_internal_note: '내부: 대표 성향 메모' })
  const lsC = await api('GET', 'consults', kB)
  const mine = (lsC.body?.data?.consultations ?? []).find((x) => x.id === cid)
  check('GF13 담당자가 상담 단계 바꿈 → 고객 상담 목록에 같은 단계 · 공개 메모만(내부 메모 0)',
    ss.status === 200 && mine?.status === 'scheduled' && mine?.public_note === '12월 5일 오후 2시 통화' && !JSON.stringify(lsC.body).includes('내부:'), { ss: ss.status, mine })

  // ---------- GF14 서비스 전체 숨김 → 다시 계산해도 그대로 ----------
  const hideA = await api('POST', 'service-pref', kA, { serviceId: 'GOV03', state: 'hidden' })
  await runEngine(OWNER, { requestId: 'gf-run-00000003', workspaceId: OWNER_WS, clientId: 'gf-a' })
  const st2 = (await rpc(OWNER, 'growth_engine_status', { p_workspace_id: OWNER_WS })).body
  const a2 = (st2.clients ?? []).find((c) => c.client_id === 'gf-a')
  check('GF14 새봄이 서비스 전체 숨김(지원사업 스마트공장) → 업체 한 곳 다시 계산 → 그 후보는 숨김으로 분류 · 새 줄 0',
    hideA.code === 200 && (a2?.counts?.hidden ?? 0) >= 1 && sql(`select count(*) from public.growth_items where operations_client_id = 'gf-a' and service_id = 'GOV03'`) === '1', { hide: hideA.body, counts: a2?.counts })

  // ---------- GF15 공고 정정 → 금액 다시 확인 · 다시 볼 항목 ----------
  await rpc(OWNER, 'growth_notice_set_amount', { p_notice_id: nid('PBLN_9002'), p_amount: { per_company_max: 30000000, source: '공고문 2쪽', source_url: 'https://www.bizinfo.go.kr/PBLN_9002', verified: true } })
  const amt1 = (await api('GET', 'items', kB)).body.data.items[0].amount
  await rpc(OWNER, 'growth_notice_set_status', { p_notice_id: nid('PBLN_9002'), p_status: 'corrected', p_note: '첨부 정정' })
  const after = (await api('GET', 'items', kB)).body.data.items[0]
  const rr = ((await rpc(OWNER, 'growth_items_rereview', { p_workspace_id: OWNER_WS })).body ?? []).find((x) => x.id === itB)
  check('GF15 공고 정정 — 검증된 금액(3천만) → 정정 뒤 상담 중인 고객에게도 \'다시 확인 중\'(예전 금액 0) · 다시 볼 까닭 공고 바뀜 · 금액 다시 확인',
    amt1?.verified === true && amt1?.per_company_max === 30000000 && after?.amount?.verified === false && after?.amount?.label === '공고가 바뀌어 다시 확인 중' && !('per_company_max' in (after?.amount ?? {}))
      && rr?.reasons?.includes('notice_changed') && rr?.reasons?.includes('amount_stale'), { amt1, after: after?.amount, rr })

  // ---------- GF16 예전 자격 판정은 새 규칙의 자동 공개 관문을 못 지난다 ----------
  // 새봄의 자동 후보(서울 제조 공고) 하나를 담당자가 자격 확인 → 자동 공개 켜면(대표 SQL) 보임 → 규칙 판 올림 → 안 보임
  const auto = sql(`select id from public.growth_items where operations_client_id = 'gf-a' and service_id = 'GOV03'`)
  await api('POST', 'service-pref', kA, { serviceId: 'GOV03', state: 'restore' })
  const conf = await rpc(OWNER, 'growth_item_set_eligibility', { p_item_id: auto, p_eligibility: 'confirmed', p_note: '공고 원문 대조' })
  sql(`update public.growth_engine_config set auto_publish = true where id = 1`)
  const vis1 = (await api('GET', 'items', kA)).body.data.items.map((x) => x.id)
  await rpc(OWNER, 'growth_rule_verify', { p_service_id: 'GOV03', p_rule_version: '0.2.0', p_source_ids: ['L08'], p_legal_from: '2026-01-01', p_legal_to: null, p_review_due: sql(`select (public.growth_today() + 30)::text`), p_eligibility_required: true, p_note: 'qa 판 올림' })
  await rpc(OWNER, 'growth_rule_set_status', { p_service_id: 'GOV03', p_status: 'ACTIVE', p_publication: 'PUBLIC_AUTO', p_rule_version: '0.2.0', p_review_due: sql(`select (public.growth_today() + 30)::text`), p_source_ids: ['L08'], p_note: 'qa' })
  const vis2 = (await api('GET', 'items', kA)).body.data.items.map((x) => x.id)
  await runEngine(OWNER, { requestId: 'gf-run-00000004', workspaceId: OWNER_WS, clientId: 'gf-a' })
  const vis3 = (await api('GET', 'items', kA)).body.data.items.map((x) => x.id)
  const cat = sql(`select public.growth_item_category(i) from public.growth_items i where id = '${auto}'`)
  sql(`update public.growth_engine_config set auto_publish = false where id = 1`)
  const vis4 = (await api('GET', 'items', kA)).body.data.items.map((x) => x.id)
  check('GF16 자격 확인 + 자동 공개(대표 SQL) → 보임 · 규칙 판 0.2.0 → 예전(0.1.0) 판정은 안 보임 · 엔진 다시 계산해도 코드 판(0.1.0) ≠ 검증 판 → 안 보임 · 검토 중 · 자동 공개 끄면 0',
    conf.status === 200 && vis1.includes(auto) && !vis2.includes(auto) && !vis3.includes(auto) && cat === 'under_review' && !vis4.includes(auto), { conf: conf.body, vis1, vis2, vis3, cat })

  // ---------- GF17 예전 설치 키 · 연결 멈춤 ----------
  const rot = await api('POST', 'rotate-key', kB)
  const kB2 = rot.body?.data?.api_key
  if (kB2) userOf.set(kB2, 'rep-gf-b-0001')
  const oldRead = await api('GET', 'items', kB)
  const oldWrite = await api('POST', 'item-state', kB, { itemId: itB, state: 'acknowledged' })
  const oldSeen = await api('POST', 'seen', kB, { itemIds: [itB] })
  const newWrite = await api('POST', 'item-state', kB2, { itemId: itB, state: 'interested' })
  check('GF17 키 바꾸기 → 예전 키는 읽기만(목록 200 · 상태 · 열람 403 key_superseded) · 새 키로 쓰기',
    rot.code === 200 && oldRead.code === 200 && oldWrite.code === 403 && oldWrite.body.error.code === 'key_superseded' && oldSeen.code === 403 && newWrite.code === 200, { rot: rot.code, oldRead: oldRead.code, oldWrite: oldWrite.body, newWrite: newWrite.code })
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iB, p_status: 'paused' })
  const paused = await api('GET', 'items', kB2)
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iB, p_status: 'active' })
  const back = await api('GET', 'items', kB2)
  check('GF18 연결 멈춤 → 404 · 다시 켬 → 200', paused.code === 404 && back.code === 200, { paused: paused.code, back: back.code })

  // ---------- GF19 엔진 멈춤 · 권한 · 예약 꺼짐 ----------
  await rpc(OWNER, 'growth_engine_set', { p_workspace_id: OWNER_WS, p_action: 'pause' })
  const pz = await runEngine(OWNER, { requestId: 'gf-run-00000005', workspaceId: OWNER_WS })
  await rpc(OWNER, 'growth_engine_set', { p_workspace_id: OWNER_WS, p_action: 'resume' })
  const pilot = await runEngine(PILOT, { requestId: 'gf-run-00000006', workspaceId: OWNER_WS })
  const cronNoSecret = await cronEngine(ENV)
  const cronOff = await cronEngine({ ...ENV, GROWTH_ENGINE_SECRET: ENGINE_SECRET })
  check('GF19 엔진 멈춤 → 409 paused · 팀장 403 · 예약 — 서버 비밀값 없음 503 · DB 예약 꺼짐 503(아무것도 안 함)',
    pz.code === 409 && pz.body.error === 'paused' && pilot.code === 403 && cronNoSecret.code === 503 && cronOff.code === 503 && sql(`select count(*) from public.growth_engine_runs where trigger = 'cron'`) === '0',
    { pz: pz.body, pilot: pilot.code, cronNoSecret: cronNoSecret.body, cronOff: cronOff.body })

  // ---------- GF20b 고객사 AX 공통 연결 키트 — 진짜 연결 서버 · 진짜 DB ----------
  // 키트의 fetch 를 진짜 서버 함수(api/growth-connect.js)에 잇는다 — 브라우저 · 고객사 저장소 0
  const { createGrowthConnect, userRefFor } = await import('../examples/growth-connect-kit/growthConnect.js')
  const { resolveViewer } = await import('../examples/growth-connect-kit/viewer.js')
  let kitDown = false
  const kitCalls = []
  const kitFetch = async (url, init = {}) => {
    if (kitDown) throw new Error('ECONNREFUSED')
    const u = new URL(url)
    const res = mkRes()
    const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]))
    kitCalls.push({ op: u.searchParams.get('op'), headers })
    await connect({ method: init.method ?? 'GET', url: u.pathname + u.search, headers, body: init.body ? JSON.parse(init.body) : undefined }, res, { env: ENV, fetch: serverFetch, now: clock })
    allBodies.push(JSON.stringify(res.body))
    return new Response(JSON.stringify(res.body), { status: res.code || 200, headers: { 'content-type': 'application/json' } })
  }
  const KIT_SECRET = 'gf-ax-user-ref-secret-0123456789'
  const members = {
    'ax-u-rep': [{ companyId: 'ax-co-1', role: 'owner', active: true }],
    'ax-u-mgr': [{ companyId: 'ax-co-1', role: 'growth_manager', active: true }],
    'ax-u-staff': [{ companyId: 'ax-co-1', role: 'staff', active: true }],
  }
  const lookup = async (uid) => members[uid] ?? []
  const kitBase = { baseUrl: 'https://os.gf.local', userRefSecret: KIT_SECRET, fetch: kitFetch }
  const iC = (await rpc(OWNER, 'growth_install_create', { p_workspace_id: OWNER_WS, p_client_id: 'gf-c', p_label: '자료없음 AX', p_install_ref: 'ax-gf-c', p_env: 'LIVE', p_scopes: ['growth_items', 'consultations'] })).body.id
  const repV = await resolveViewer({ sessionUserId: 'ax-u-rep', lookupMemberships: lookup })
  const exK = await createGrowthConnect({ ...kitBase, apiKey: '' }).exchange({ linkToken: await link(iC), representative: repV })
  const kit = createGrowthConnect({ ...kitBase, apiKey: exK.apiKey ?? '' })
  const rep = kit.forViewer(repV)
  const kItems = await rep.items()
  const staffV = await resolveViewer({ sessionUserId: 'ax-u-staff', lookupMemberships: lookup })
  const forgedV = await resolveViewer({ sessionUserId: 'ax-u-staff', requestedCompanyId: 'ax-co-2', lookupMemberships: lookup })
  const n0 = kitCalls.length
  const kStaff = await kit.forViewer(staffV).items()
  const staffNoCall = kitCalls.length === n0
  // 대표가 직접 꾸민 표시로 다른 회사 사람처럼 부르는 길 — 키트에는 회사를 바꿀 칸이 없고, 중앙도 등록 안 된 표시는 막는다
  const strangerRef = userRefFor(KIT_SECRET, 'ax-co-2', 'ax-u-rep')
  const strangerRes = await kitFetch(`https://os.gf.local/api/growth-connect?op=items`, { headers: { Authorization: `Bearer ${exK.apiKey}`, 'X-Growth-User': strangerRef } })
  check('GF20b 키트 — 서버 측 권한 확인(대표 · 회사 소속) → 처음 연결(설치 키는 서버 코드에만) → 목록 200 · 직원은 중앙을 부르지 않음 · 소속 아닌 회사 고르기 null · 등록 안 된 표시 403',
    exK.ok === true && /^gxk_[0-9a-f]{64}$/.test(exK.apiKey ?? '') && kItems.ok === true && Array.isArray(kItems.data?.items) &&
      kStaff.kind === 'not_allowed' && staffNoCall && forgedV === null && strangerRes.status === 403 && kitCalls.every((c) => !c.headers['x-growth-user'] || /^u-[0-9a-f]{40}$/.test(c.headers['x-growth-user'])),
    { exK: { ok: exK.ok, kind: exK.kind }, items: kItems.kind ?? kItems.ok, staff: kStaff, staffNoCall, forgedV, stranger: strangerRes.status })

  const inv = await rep.invite('ax-u-mgr')
  const mgr = kit.forViewer(await resolveViewer({ sessionUserId: 'ax-u-mgr', lookupMemberships: lookup }))
  const mgrBeforeK = await mgr.items()
  const mgrConsent = await mgr.consent(['growth_items', 'consultations'])
  const mgrAfterK = await mgr.items()
  const cA = await rep.consult({ topics: ['grant'], message: '키트로 보낸 상담', idempotencyKey: 'ax-btn-000001' })
  const cB = await rep.consult({ topics: ['grant'], message: '키트로 보낸 상담', idempotencyKey: 'ax-btn-000001' })
  const cM = await mgr.consult({ topics: ['grant'], message: '담당자가 같은 번호로', idempotencyKey: 'ax-btn-000001' })
  const cross = await rep.setState(itB, 'interested')
  check('GF20c 키트 — 담당자 초대 → 동의 전 consent_required/user_not_allowed → 동의 → 목록 · 같은 버튼 두 번 = 상담 한 건 · 다른 사람이 같은 번호 = 따로 한 건 · 다른 회사 항목 not_found',
    inv.ok === true && mgrBeforeK.ok === false && ['consent_required', 'user_not_allowed'].includes(mgrBeforeK.kind) && mgrConsent.ok === true && mgrAfterK.ok === true &&
      cA.status === 201 && cB.status === 200 && cA.data?.id === cB.data?.id && cM.ok === true && cM.data?.id !== cA.data?.id && cross.ok === false && cross.kind === 'not_found',
    { inv: inv.kind ?? inv.ok, mgrBefore: mgrBeforeK.kind, consent: mgrConsent.kind ?? mgrConsent.ok, after: mgrAfterK.kind ?? mgrAfterK.ok, cA: cA.status, cB: cB.status, cM: cM.kind ?? cM.ok, cross: cross.kind })

  const rotK = await rep.rotateKey()
  const oldReadK = await rep.items()
  const oldWriteK = await rep.consult({ topics: ['grant'], message: '예전 키로', idempotencyKey: 'ax-btn-000002' })
  const kit2 = createGrowthConnect({ ...kitBase, apiKey: rotK.apiKey ?? '' })
  const newWriteK = await kit2.forViewer(repV).consult({ topics: ['grant'], message: '새 키로', idempotencyKey: 'ax-btn-000002' })
  kitDown = true
  const t0 = Date.now()
  const downK = await kit2.forViewer(repV).items()
  const downMs = Date.now() - t0
  kitDown = false
  const slowKit = createGrowthConnect({ ...kitBase, apiKey: rotK.apiKey ?? '', timeoutMs: 600, fetch: (_u, init) => new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(new Error('abort')))) })
  const slowK = await slowKit.forViewer(repV).items()
  check('GF20d 키트 — 키 바꾸기 → 예전 키 읽기 200 · 쓰기 key_superseded · 새 키로 쓰기 · 중앙 꺼짐/느림 → 예외 없이 unavailable(시간 한도 안)',
    rotK.ok === true && oldReadK.ok === true && oldWriteK.kind === 'key_superseded' && newWriteK.ok === true && downK.kind === 'unavailable' && downMs < 1000 && slowK.kind === 'unavailable',
    { rot: rotK.kind ?? rotK.ok, oldRead: oldReadK.kind ?? oldReadK.ok, oldWrite: oldWriteK.kind, newWrite: newWriteK.kind ?? newWriteK.ok, down: downK.kind, downMs, slow: slowK.kind })

  // ---------- GF20 응답 전부 — 내부 칸 0 ----------
  const leak = allBodies.filter((b) => /workspace_id|operations_client_id|internal_note|eligibility_|profile_hash|engine_run|"fit"|review_status|rule_version|source_ids|program_budget|amount_source|내부:|대표 개인|0e0000aa/.test(b))
  check(`GF20 고객사 AX 응답 ${allBodies.length}개 — 작업공간 · 업체 id · 내부 메모 · 판정 판 · 엔진 · 내부 적합도 · 승인 상태 · 규칙 판 · 출처 0`, leak.length === 0, leak.slice(0, 2))

  // ================= 화면 — 센터 '후보 계산' =================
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
      // 화면이 이미 넘어간(새로 고친) 요청이면 답을 줄 곳이 없다 — 시험 장치가 죽지 않게 그 요청만 버린다
      try {
        const res = await r.fetch({ url: `http://127.0.0.1:${PGRST_PORT}${p.slice('/rest/v1'.length)}${url.search}`, headers: fwd })
        return await r.fulfill({ status: res.status(), headers: { ...res.headers(), 'access-control-allow-origin': '*' }, body: await res.text() })
      } catch (cause) {
        if (/disposed|has been closed|already handled/i.test(String(cause?.message))) return undefined
        throw cause
      }
    }
    return r.fulfill(jr([]))
  }
  // 화면이 부르는 /api/growth-engine · /api/growth-collect — 진짜 서버 함수 코드 그대로
  const apiRoute = async (r) => {
    const req = r.request()
    const res = mkRes()
    const path = new URL(req.url()).pathname
    const args = [{ method: req.method(), url: path + new URL(req.url()).search, headers: req.headers(), body: req.postData() ?? undefined }, res, { env: ENV, fetch: serverFetch, now: clock, sleep: async () => {} }]
    if (path.startsWith('/api/growth-engine')) await engine(...args)
    else await collect(...args)
    return r.fulfill(jr(res.body, res.code))
  }
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
  const errors = []
  const shot = async (page, name) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
  }
  async function login(u, viewport = { width: 1440, height: 900 }) {
    const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
    await ctx.route(`https://${REF}.supabase.co/**`, supaRoute)
    await ctx.route(`${OS}/api/growth-**`, apiRoute)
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
    // 로그인 직후 앱이 스스로 옮기는 중이면 이 이동이 취소(ERR_ABORTED)된다 — 그때만 한 번 더
    await page.goto(OS + path, { waitUntil: 'networkidle' }).catch(async (e) => {
      if (!/ERR_ABORTED/.test(String(e))) throw e
      await page.waitForTimeout(800)
      await page.goto(OS + path, { waitUntil: 'networkidle' })
    })
    await page.waitForTimeout(600)
  }
  const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  try {
    const o = await login(OWNER)
    await go(o.page, '/growth-center')
    await o.page.getByTestId('gc-home').waitFor({ timeout: 15000 })
    const row = await o.page.getByTestId('gc-row-engine').innerText()
    await shot(o.page, 'gf-1-home-pc')
    await o.page.getByTestId('gc-row-engine').click()
    await o.page.getByTestId('gc-engine').waitFor()
    const cfg = await o.page.getByTestId('gc-engine-config').innerText()
    await shot(o.page, 'gf-2-engine-pc')
    check('GF21 센터 첫 화면 \'후보 계산\' 줄 → 엔진 화면 — 자동 공개 꺼짐(승인 대기열에만) · 예약 꺼짐 · 마지막 계산 · 업체 줄',
      /후보 계산/.test(row) && /자동 공개\s*꺼짐/.test(cfg) && /예약 실행.*\s*꺼짐/.test(cfg) && /마지막 계산/.test(cfg) && (await o.page.getByTestId('gc-engine-client').count()) >= 3, { row, cfg })
    const runsBefore = Number(sql('select count(*) from public.growth_engine_runs'))
    await o.page.getByTestId('gc-engine-run').click()
    await o.page.waitForFunction(() => /계산했어요|일부만|멈췄어요/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {})
    const toast = await o.page.evaluate(() => document.body.innerText.match(/계산했어요[^\n]*/)?.[0] ?? '')
    check('GF22 [전체 다시 계산] → 서버 엔진 실행 한 번 · \'계산했어요 — 업체 n곳 · 새 후보 0\'(중복 0)',
      Number(sql('select count(*) from public.growth_engine_runs')) === runsBefore + 1 && /업체 \d+곳 · 새 후보 0/.test(toast), toast)
    await o.page.getByTestId('gc-engine-client').filter({ hasText: '자료없음상회' }).click()
    await o.page.getByTestId('gc-engine-detail').waitFor()
    const det = await o.page.locator('[role="dialog"]').innerText()
    await shot(o.page, 'gf-3-engine-detail-pc')
    check('GF23 업체 눌러 보기 — 종류별 수(자료 부족) · 받을 자료 · [이 업체만 다시 계산]', /자료 부족/.test(det) && /받을 자료/.test(det) && (await o.page.getByTestId('gc-engine-one').count()) === 1, det.slice(0, 300))
    await o.page.keyboard.press('Escape')
    await o.ctx.close()

    const m = await login(OWNER, { width: 390, height: 844 })
    await go(m.page, '/growth-center?view=engine')
    await m.page.getByTestId('gc-engine').waitFor({ timeout: 15000 })
    const ox = await overflowX(m.page)
    await shot(m.page, 'gf-4-engine-390')
    check('GF24 390 — 엔진 화면 옆 넘침 0', ox <= 0, ox)
    await m.ctx.close()

    const p = await login(PILOT)
    await go(p.page, '/growth-center?view=engine')
    await p.page.waitForTimeout(1200)
    check('GF25 팀장 — 엔진 화면 0(성장관리 권한 없음)', (await p.page.getByTestId('gc-engine').count()) === 0)
    await p.ctx.close()
    check('GF26 화면 JS 오류 0', errors.length === 0, errors.slice(0, 3))
  } finally {
    await browser.close()
    stopOs()
  }
} catch (e) {
  check('예외 없이 끝남', false, String(e?.stack ?? e))
} finally {
  stop()
}

console.log(`\n중앙 성장관리 3단계 전체 흐름 — 통과 ${pass} · 실패 ${fail}`)
process.exit(fail > 0 ? 1 : 0)
