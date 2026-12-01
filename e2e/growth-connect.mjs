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
 *   GC15 되돌리기(rollback_0037) → 연결 'not_installed'(동의 범위 오류와 다름) · 수집 '꺼짐' 아님 not_installed → 0037 · 0038 다시 → 같은 키로 됨 · 기록 그대로
 *   ── 2단계(0038) ──
 *   GC24 관문 일치 — DB growth_rule_blocks = 화면 liveGate(같은 DB 상태에서 막는 까닭 목록까지 같음 · 15경우)
 *   GC25 사용자 인증 — 사용자 없음 403 · 직원 · 그 회사 고객 계정 403 · 담당자 초대 → 동의 전 403 → 동의 → 항목만 · 상담은 403 · 열람은 계정마다 · 거둠 403
 *   GC26 서비스 전체 숨김 · 되살리기 · 법정 의무는 못 숨김(API · 진짜 DB)
 *   GC27 금액 — 검증된 공고만 회사당 최대 · 범위 · 전체 예산 0 · 검증 전 '확인 필요'
 *   GC28 키 바꾸기 — 새 키 · 예전 키는 60분 틈 · 틈이 지나면 404 · 담당자는 못 바꿈
 *   GC29 동시성 — 연결 토큰 · 교환 · 멈춤/켬 · 키 바꾸기 · 목록을 한꺼번에 30번 → 교착(deadlock) 0 · 살아 있는 키 2개 이하
 *   GC30 닫힌 공고 — 손대지 않은 추천은 고객에게서 내려가고 정리하면 끝남 · 상담 요청한 것은 남음
 *   GC31 홈페이지 계정 — 담당자가 열어 준 계정만 · 동의 · AX 와 같은 항목 · 같은 회사 상태 · 열람은 따로 · 상담 접수
 *   ── 2단계 센터 화면 ──
 *   GC32 첫 화면 새 줄 셋 · GC33 공고로 보내기(찾기 → 맞는 업체 → 글 고치기 · 빼기 → 미리보기 → 일괄 올리기 → AX 에 보임)
 *   GC34 다시 볼 항목 → 보완 과제 · GC35 업체별 진행(관심 · 항목 · 시기 일정 · 기록 · 고객 화면 = AX) · GC36 규칙 관문(읽기만) · GC37 390 · GC38 JS 오류 0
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
-- 0039: GC1~GC38 은 자동 공개 관문 자체를 잰다 — '대표가 승인 뒤 SQL 로 자동 공개를 켠' 상태(기본 꺼짐 = 안전 모드는 GC39 이후가 잰다)
update public.growth_engine_config set auto_publish = true where id = 1;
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
// 2단계: 설치 키마다 그 대표의 가린 사용자 표시(AX 서버가 로그인 · 회사 소속 · 역할을 확인한 뒤 붙이는 값) — user 를 주면 그것, null 이면 붙이지 않음
const CV = 'gc-2026-11-30'
const userOf = new Map()
async function api(method, op, key, body, query = '', user = undefined) {
  const res = mkRes()
  const ref = user === undefined ? userOf.get(key) : user
  const headers = { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(ref ? { 'x-growth-user': ref } : {}) }
  await connect({ method, url: `/api/growth-connect?op=${op}${query}`, headers, body }, res, { env: ENV, fetch: serverFetch, now: () => clock })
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
  // 0038: 켜기 전에 출처 전문 검증 + 같은 판 전문가 검증 · 법령 시행일(공고마다 회사 조건을 맞춘 뒤 만드는 항목이라 회사 필수 자격 확인은 따로 요구하지 않음)
  const due = sql(`select (public.growth_today() + 180)::text`)
  await rpc(OWNER, 'growth_source_set', { p_source_id: 'L08', p_scope: 'full', p_review_due: due, p_limits: '로컬 시험' })
  await rpc(OWNER, 'growth_rule_verify', { p_service_id: 'GOV01', p_rule_version: '0.1.0', p_source_ids: ['L08'], p_legal_from: '2026-01-01', p_legal_to: null, p_review_due: due, p_eligibility_required: false, p_note: '로컬 시험' })
  await rpc(OWNER, 'growth_rule_set_status', { p_service_id: 'GOV01', p_status: 'ACTIVE', p_publication: 'PUBLIC_AUTO', p_rule_version: '0.1.0', p_review_due: due, p_source_ids: ['L08'], p_note: '로컬 시험' })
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
  const ex = async (t, scopes = ['growth_items', 'consultations'], userRef = null) => {
    const r = await api('POST', 'exchange', '', { linkToken: t, representativeLabel: '대표', consentScopes: scopes, ...(userRef ? { userRef, consentVersion: CV } : {}) })
    if (r.body?.data?.api_key && userRef) userOf.set(r.body.data.api_key, userRef)
    return r
  }
  const eOld = await ex(lA)
  const eA = await ex(lA, undefined, 'rep-hanbit-01')
  const eA2 = await ex(lA, undefined, 'rep-hanbit-01')
  const eB = await ex(lB, undefined, 'rep-bada-0001')
  const eD = await ex(lD, undefined, 'rep-demo-0001')
  check('GC6a 사용자 표시 없는 예전 연결 → 403 user_required · 토큰은 그대로(다음 교환이 씀)', eOld.code === 403 && eOld.body.error.code === 'user_required', eOld.body)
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
  const eB2 = await ex(lB3, ['growth_items'], 'rep-bada-0002')
  const oldB = await api('GET', 'items', kB)
  const newB = await api('GET', 'items', eB2.body.data.api_key)
  const newBc = await api('GET', 'consults', eB2.body.data.api_key)
  // 독립 검토 P1 — 멈추기 전에 보낸 연결 토큰으로 상대가 다시 켜지 못함
  const iP = await inst('gc-b', 'pause-ax', 'LIVE', ['growth_items'])
  const lP = await link(iP)
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iP, p_status: 'paused' })
  const exP = await ex(lP, ['growth_items'], 'rep-pause-001')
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
  sql(execSync('cat supabase/migrations/20261130000038_growth_phase2.sql').toString())
  const back = await api('GET', 'items', newKeyB)
  check(
    'GC15 되돌리기 → 연결 503 not_installed(동의 범위 오류와 다름) · 수집 not_installed → 0037 · 0038 다시 → 같은 키 200 · 항목 · 공고 · 상담 기록 그대로',
    rb.code === 503 && rb.body.error.code === 'not_installed' && rbc.code === 503 && rbc.body.error === 'not_installed' && back.code === 200 &&
      sql('select count(*) from public.grant_notices') === '53' && sql('select count(*) from public.growth_consultations') === '2',
    { rb: rb.body, rbc: rbc.body, back: back.code },
  )

  // ================= 화면(대표 센터) — 진짜 DB · 진짜 서버 함수 · 브라우저 =================
  // 승인할 후보 하나 더(B · 담당자 확인 뒤)
  const ib2 = await up('gc-b', 'CERT01', 'cert:venture:none', '벤처 확인 준비', 'REVIEW_REQUIRED')
  execSync(`npx vite build --outDir ${OS_OUT} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon', VITE_DATA_MODE: 'supabase' } })
  const startOs = () => spawn('npx', ['vite', 'preview', '--outDir', OS_OUT, '--port', String(OS_PORT), '--strictPort'], { stdio: 'ignore', detached: true })
  let osServer = startOs()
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
  const launch = () => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
  let browser = await launch()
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
    const exUi = await ex(uiToken, ['growth_items'], 'rep-bada-ui01')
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
    // 운영 적용 준비: 기업마당이 전체 건수(totCnt)를 주면 알림에 '전체 n건 중 m건' · 수집 기록에도 같은 한 줄(첫 수집 쪽 나눔 확인)
    bizPages = [[notice('PBLN_000001', '2027 창업 사업화 지원(마감 연장)', { totCnt: 2 }), notice('PBLN_000004', '새 공고 — 디자인 바우처', { totCnt: 2 })]]
    await go(o.page, '/growth-center?view=collect')
    await o.page.getByTestId('gc-collect').waitFor()
    const server = await o.page.getByTestId('gc-collect-server').innerText()
    await o.page.getByTestId('gc-collect-now').click()
    const toast = await o.page.getByTestId('toast-stack').getByText(/받았어요/).first().innerText({ timeout: 10_000 }).catch(() => '')
    await shot(o.page, 'gc-ui-7-collect')
    const runDetail = sql(`select status || ' ' || coalesce(error_detail, '-') from public.grant_collect_runs where trigger = 'manual' order by started_at desc limit 1`)
    check(
      'GC20 공고 수집 — 서버 준비 있음 · 있음 · 있음 · [지금 새로 받기] → 수동 수집 한 번 · 새 공고 들어옴 · 알림 · 수집 기록에 "전체 2건 중 2건"',
      /있음 · 있음 · 있음/.test(server) && Number(sql(`select count(*) from public.grant_collect_runs where trigger = 'manual'`)) === Number(runsBefore) + 1 &&
        sql(`select count(*) from public.grant_notices where source_id = 'PBLN_000004'`) === '1' &&
        /전체 2건 중 2건/.test(toast) && runDetail === 'ok 기업마당 전체 2건 · 받은 2건',
      { server, runsBefore, toast, runDetail },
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

  // ================= 2단계(0038) — 진짜 DB · 진짜 서버 함수 코드(화면 시험 뒤 — 승인 대기 숫자를 흔들지 않게) =================
  __resetConnectState()
  const phase2Start = allBodies.length
  const today = sql(`select public.growth_today()::text`)
  const dayOf = (n) => sql(`select (public.growth_today() + ${n})::text`)
  const list = (q) => sql(q).split('\n').filter(Boolean)

  // ---------- GC24 관문 일치(DB growth_rule_blocks = 화면 liveGate) ----------
  execSync('npx vite build -c vite.growthparity.config.mjs', { stdio: 'ignore' })
  const { liveGate } = await import(new URL('../.growthparity-out/rules.mjs', import.meta.url).href)
  const pa = list(`select service_id from public.growth_service_registry where publication = 'PUBLIC_AUTO' and not insurance and not expert_only and not retired and service_id <> 'GOV01' order by service_id limit 9`)
  const rq = list(`select service_id from public.growth_service_registry where publication = 'REVIEW_REQUIRED' and not insurance and not expert_only and not retired order by service_id limit 2`)
  const xo = sql(`select service_id from public.growth_service_registry where expert_only and not insurance order by service_id limit 1`)
  const notFull = sql(`select source_id from public.growth_source_registry where scope <> 'full' and source_id not in ('L08', 'L09') order by source_id limit 1`)
  const l09 = JSON.parse(sql(`select row_to_json(r) from public.growth_source_registry r where source_id = 'L09'`))
  const lit = (v) => (v == null ? 'null' : `'${v}'`)
  const putRow = (sid, r) =>
    sql(`insert into public.growth_rule_status (service_id, status, publication, rule_version, source_ids, review_due, legal_from, legal_to, expert_verified_by, expert_verified_at, expert_verified_version)
         values ('${sid}', '${r.status}', '${r.pub ?? 'PUBLIC_AUTO'}', '${r.ver ?? '0.1.0'}', '${r.src ?? '{}'}', ${lit(r.due)}, ${lit(r.lf)}, ${lit(r.lt)},
                 ${r.ev === false ? 'null' : `'${OWNER.id}'`}, ${r.ev === false ? 'null' : 'now()'}, ${r.ev === false ? 'null' : `'${r.evv ?? r.ver ?? '0.1.0'}'`})
         on conflict (service_id) do update set status = excluded.status, publication = excluded.publication, rule_version = excluded.rule_version, source_ids = excluded.source_ids,
           review_due = excluded.review_due, legal_from = excluded.legal_from, legal_to = excluded.legal_to, verified_at = null, verified_by = null,
           expert_verified_by = excluded.expert_verified_by, expert_verified_at = excluded.expert_verified_at, expert_verified_version = excluded.expert_verified_version`)
  const verifyRule = (sid, ver, src = ['L08']) =>
    rpc(OWNER, 'growth_rule_verify', { p_service_id: sid, p_rule_version: ver, p_source_ids: src, p_legal_from: '2026-01-01', p_legal_to: null, p_review_due: due, p_eligibility_required: true, p_note: '로컬 시험' })
  const activate = (sid, ver, pub) => rpc(OWNER, 'growth_rule_set_status', { p_service_id: sid, p_status: 'ACTIVE', p_publication: pub, p_rule_version: ver, p_review_due: due, p_source_ids: ['L08'], p_note: '로컬 시험' })
  const rowOf = (sid) => {
    const j = sql(`select row_to_json(s) from public.growth_rule_status s where service_id = '${sid}'`)
    if (!j) return null
    const r = JSON.parse(j)
    return {
      serviceId: r.service_id, status: r.status, publication: r.publication, ruleVersion: r.rule_version, sourceIds: r.source_ids, verifiedAt: r.verified_at, verifiedBy: r.verified_by,
      reviewDue: r.review_due, expertVerifiedAt: r.expert_verified_at, expertVerifiedBy: r.expert_verified_by, expertVerifiedVersion: r.expert_verified_version, legalFrom: r.legal_from, legalTo: r.legal_to,
    }
  }
  const srcRows = () => JSON.parse(sql(`select json_agg(json_build_object('id', source_id, 'scope', scope, 'reviewDue', review_due, 'verifiedAt', verified_at, 'verifiedBy', verified_by)) from public.growth_source_registry`))
  const gates = []
  const gate = (label, sid) => {
    const db = JSON.parse(sql(`select to_json(public.growth_rule_blocks('${sid}'))`))
    const ts = liveGate(sid, rowOf(sid), today, srcRows()).blocks
    gates.push({ label, sid, db, ts, same: JSON.stringify(db) === JSON.stringify(ts) })
  }
  sql(`delete from public.growth_rule_status where service_id in (${[...pa, ...rq].map((x) => `'${x}'`).join(',')})`)
  sql(`update public.growth_source_registry set scope = 'full', verified_by = '${OWNER.id}', verified_at = now(), review_due = public.growth_today() - 1 where source_id = 'L09'`)
  putRow(pa[1], { status: 'DRAFT', src: '{L08}', due: dayOf(-1), lf: '2026-01-01' })
  putRow(pa[2], { status: 'SUSPENDED', ver: '0.2.0', evv: '0.1.0', src: '{L08}', due: dayOf(30), lf: dayOf(10) })
  putRow(pa[3], { status: 'REVIEW_REQUIRED', src: '{L99}', due: dayOf(30), lf: '2025-01-01', lt: '2025-12-31' })
  putRow(pa[4], { status: 'REVIEW_REQUIRED', src: `{${notFull}}`, due: dayOf(30), lf: '2026-01-01' })
  putRow(pa[5], { status: 'REVIEW_REQUIRED', src: '{L09}', due: dayOf(30), lf: '2026-01-01' })
  putRow(pa[6], { status: 'REVIEW_REQUIRED', pub: 'REVIEW_REQUIRED', src: '{L08}', due: dayOf(30), lf: '2026-01-01' })
  putRow(pa[7], { status: 'DRAFT', ev: false })
  await verifyRule(pa[8], '0.1.0')
  const act8 = await activate(pa[8], '0.1.0', 'PUBLIC_AUTO')
  await verifyRule(rq[0], '0.1.0')
  const actR = await activate(rq[0], '0.1.0', 'REVIEW_REQUIRED')
  gate('켜진 규칙(GOV01)', 'GOV01')
  gate('모르는 번호', 'ZZZ99')
  gate('보험', 'RISK08')
  gate('전문가 전용', xo)
  gate('승인 서비스 · 줄 없음', rq[1])
  gate('자동 서비스 · 줄 없음', pa[0])
  gate('다시 볼 날 지남', pa[1])
  gate('판 다름 · 시행 전', pa[2])
  gate('법령 끝 · 모르는 출처', pa[3])
  gate('출처 전문 검증 전', pa[4])
  gate('출처 다시 볼 날 지남', pa[5])
  gate('공개 정책 다름', pa[6])
  gate('전문가 검증 · 다시 볼 날 · 출처 없음', pa[7])
  gate('바르게 켬', pa[8])
  gate('승인 서비스를 켬', rq[0])
  await verifyRule(pa[8], '0.2.0')
  gate('새 판 검증 → 켜짐 내려감', pa[8])
  const covered = new Set(gates.flatMap((g) => g.db))
  const need = ['unknown_service', 'insurance', 'expert_only', 'not_public_auto', 'not_active', 'publication_mismatch', 'not_expert_verified', 'version_mismatch', 'no_review_due', 'review_overdue', 'legal_not_started', 'legal_ended', 'no_official_source', 'source_unknown', 'source_not_full', 'source_overdue']
  const g = (label) => gates.find((x) => x.label === label)?.db ?? null
  check(
    `GC24 관문 일치 — ${gates.length}경우 모두 DB 막는 까닭 = 화면 liveGate(차례까지) · 까닭 ${need.length}가지 모두 나옴 · 바르게 켠 것만 0 · 승인 서비스는 켜도 not_public_auto · 새 판 검증 → 켜짐 내려감`,
    gates.every((x) => x.same) && need.every((b) => covered.has(b)) && act8.status === 200 && actR.status === 200 &&
      JSON.stringify(g('켜진 규칙(GOV01)')) === '[]' && JSON.stringify(g('바르게 켬')) === '[]' && JSON.stringify(g('승인 서비스를 켬')) === '["not_public_auto"]' &&
      JSON.stringify(g('새 판 검증 → 켜짐 내려감')) === '["not_active"]',
    { diff: gates.filter((x) => !x.same), missing: need.filter((b) => !covered.has(b)), act8: act8.body, actR: actR.body },
  )
  // 모르는 번호 · 아무 출처 번호는 켜지도 · 항목이 되지도 않는다 · 그만 쓰는 서비스(DB 비상 멈춤)는 맨 앞 까닭
  const vZ = await verifyRule('ZZZ99', '0.1.0')
  const vL = await verifyRule(pa[0], '0.1.0', ['L99'])
  const sZ = await rpc(OWNER, 'growth_rule_set_status', { p_service_id: 'ZZZ99', p_status: 'ACTIVE', p_publication: 'PUBLIC_AUTO', p_rule_version: '0.1.0', p_review_due: due, p_source_ids: ['L08'], p_note: 'x' })
  const iZ = await rpc(OWNER, 'growth_item_put', { p: { workspace_id: OWNER_WS, client_id: 'gc-a', service_id: 'ZZZ99', scope_key: 'once', origin: 'auto', title: '모르는 서비스' } })
  sql(`update public.growth_service_registry set retired = true where service_id = '${pa[0]}'`)
  const retiredBlocks = JSON.parse(sql(`select to_json(public.growth_rule_blocks('${pa[0]}'))`))
  const vR = await verifyRule(pa[0], '0.1.0')
  sql(`update public.growth_service_registry set retired = false where service_id = '${pa[0]}'`)
  check(
    'GC24b 모르는 서비스 번호 · 등록 안 된 출처 번호 → 검증 · 켜기 · 항목 만들기 모두 거절 · 그만 쓰는 서비스는 retired 가 맨 앞 · 검증 거절',
    vZ.status >= 400 && vL.status >= 400 && sZ.status >= 400 && iZ.status >= 400 && retiredBlocks[0] === 'retired' && vR.status >= 400,
    { vZ: vZ.status, vL: vL.status, sZ: sZ.status, iZ: iZ.status, retiredBlocks, vR: vR.status },
  )
  sql(`delete from public.growth_rule_status where service_id in (${[...pa, ...rq].map((x) => `'${x}'`).join(',')})`)
  sql(`update public.growth_source_registry set scope = '${l09.scope}', review_due = '${l09.review_due}', verified_by = ${lit(l09.verified_by)}, verified_at = ${lit(l09.verified_at)} where source_id = 'L09'`)

  // ---------- GC25 사용자 인증(AX 서버가 붙이는 가린 사용자 표시) ----------
  sql(`insert into public.operations_clients (id, workspace_id, company_name, status, payload, created_at, updated_at) values ('gc-c', '${OWNER_WS}', '청솔기계', 'active', jsonb_build_object('notes', '내부 메모 — 청솔 대표 개인 사정'), now(), now())`)
  const nidOf = (src) => sql(`select id from public.grant_notices where source_id = '${src}'`)
  const put = async (o, client = 'gc-c') =>
    (await rpc(OWNER, 'growth_item_put', { p: { workspace_id: OWNER_WS, client_id: client, origin: 'auto', internal_note: '내부: 청솔 적합도 높음', fit: 'HIGH', reason: '업종 · 지역이 맞아요', ...o } })).body
  const onNotice = (n, title, extra = {}) => put({ service_id: 'GOV01', scope_key: `notice:${n}`, notice_id: nidOf(n), title, ...extra })
  const n1 = await onNotice('PBLN_100001', '대량 공고 1 안내', { customer_fit: 'HIGH', eligibility: 'precheck' })
  const n2 = await onNotice('PBLN_100002', '대량 공고 2 안내')
  const n3 = await onNotice('PBLN_100003', '닫힐 공고 안내')
  const n4 = await onNotice('PBLN_100004', '상담할 공고 안내')
  const n5 = await onNotice('PBLN_100005', '정정될 공고 안내')
  const oblId = sql(`select service_id from public.growth_service_registry where obligation and not expert_only and not insurance and not retired order by service_id limit 1`)
  const nObl = await put({ service_id: oblId, scope_key: 'year:2027', origin: 'manual', title: '법정 신고 챙기기', reason: '해마다 해야 해요' })
  await rpc(OWNER, 'growth_item_review', { p_item_id: nObl.id, p_decision: 'approve' })
  const iC = await inst('gc-c', 'cheong-ax', 'LIVE', ['growth_items', 'consultations'])
  const REP_C = 'rep-cheong-001'
  const MGR_C = 'mgr-cheong-001'
  const eC = await ex(await link(iC), undefined, REP_C)
  let kC = eC.body?.data?.api_key
  const asUser = (key, u) => (m, op, body, q = '') => api(m, op, key, body, q, u)
  let rep = asUser(kC, REP_C)
  const mgr = asUser(kC, MGR_C)
  const u0 = await api('GET', 'items', kC, undefined, '', null)
  const uEmp = await asUser(kC, 'emp-cheong-001')('GET', 'items')
  const uCust = await asUser(kC, 'cust-cheong-001')('GET', 'items')
  const uOther = await asUser(kC, 'rep-bada-0001')('GET', 'items')
  const uMail = await asUser(kC, 'ceo@cheong.kr')('GET', 'items')
  const uRep = await rep('GET', 'items')
  const repIds = (uRep.body?.data?.items ?? []).map((x) => x.id).sort()
  check(
    'GC25 사용자 인증 — 표시 없음 403 user_required · 직원 · 그 회사 고객 계정 · 다른 회사 대표 표시 403 user_not_allowed · 이메일 모양 400 · 대표 200(추천 5 + 법정 의무 1)',
    u0.code === 403 && u0.body.error.code === 'user_required' && [uEmp, uCust, uOther].every((r) => r.code === 403 && r.body.error.code === 'user_not_allowed') &&
      uMail.code === 400 && uRep.code === 200 && repIds.length === 6 && repIds.includes(nObl.id),
    { u0: u0.body, uEmp: uEmp.body, uMail: uMail.code, n: repIds.length },
  )
  const inv = await rep('POST', 'user', { action: 'invite', targetUserRef: MGR_C })
  const mPending = await mgr('GET', 'items')
  const mBadVer = await mgr('POST', 'user', { action: 'consent', consentVersion: 'gc-2020-01-01', scopes: ['growth_items'] })
  const mWide = await mgr('POST', 'user', { action: 'consent', consentVersion: CV, scopes: ['growth_items', 'billing'] })
  const mOk = await mgr('POST', 'user', { action: 'consent', consentVersion: CV, scopes: ['growth_items'] })
  const mItems = await mgr('GET', 'items')
  const mConsult = await mgr('POST', 'consult', { topics: ['grant'], message: '담당자 상담', idempotencyKey: 'mgr-cheong-0001' })
  const mInvite = await mgr('POST', 'user', { action: 'invite', targetUserRef: 'mgr-cheong-002' })
  const mList = await mgr('GET', 'users')
  const mRotate = await mgr('POST', 'rotate-key', {})
  const mSeen = await mgr('POST', 'seen', { itemIds: [n1.id] })
  const mItems2 = await mgr('GET', 'items')
  const rItems2 = await rep('GET', 'items')
  const seenOf = (r, id) => r.body?.data?.items?.find((x) => x.id === id)?.seen
  check(
    'GC25b 담당자 — 대표가 초대 → 동의 전 403 · 다른 동의 판 400 · 연결 밖 범위 400 · 동의 → 대표와 같은 6건 · 동의 안 한 상담 403 · 초대 · 목록 · 키 바꾸기 403 · 열람은 계정마다(담당자 봄 · 대표 아직)',
    inv.code === 200 && inv.body.data.status === 'pending' && mPending.code === 403 && mPending.body.error.code === 'user_not_allowed' &&
      mBadVer.code === 400 && mBadVer.body.error.code === 'consent_version' && mWide.code === 400 && mOk.code === 200 && mOk.body.data.status === 'active' &&
      JSON.stringify((mItems.body?.data?.items ?? []).map((x) => x.id).sort()) === JSON.stringify(repIds) &&
      mConsult.code === 403 && mConsult.body.error.code === 'not_allowed' && [mInvite, mList, mRotate].every((r) => r.code === 403 && r.body.error.code === 'user_not_allowed') &&
      mSeen.body?.data?.recorded === 1 && seenOf(mItems2, n1.id) === true && seenOf(rItems2, n1.id) === false,
    { inv: inv.body, mPending: mPending.body, mBadVer: mBadVer.body, mWide: mWide.code, mOk: mOk.body, mConsult: mConsult.body, mInvite: mInvite.body, mSeen: mSeen.body },
  )
  const rv = await rep('POST', 'user', { action: 'revoke', targetUserRef: MGR_C })
  const mAfter = await mgr('GET', 'items')
  const lst = await rep('GET', 'users')
  const auditN = sql(`select string_agg(action, ',' order by action) from (select distinct action from public.growth_audit where target_id = '${iC}' and action like 'user_%') t`)
  check(
    'GC25c 대표가 담당자 거둠 → 담당자 403 · 목록엔 대표 한 명 · 초대 · 동의 · 거둠 기록',
    rv.body?.data?.revoked === true && mAfter.code === 403 && lst.body?.data?.users?.length === 1 && lst.body.data.users[0].role === 'representative' && auditN === 'user_consent,user_invite,user_revoke',
    { rv: rv.body, mAfter: mAfter.code, lst: lst.body, auditN },
  )

  // ---------- GC26 서비스 전체 숨김 · 보류 · 되살리기(법정 의무는 못 숨김) ----------
  const spHide = await rep('POST', 'service-pref', { serviceId: 'GOV01', state: 'hidden' })
  const lsHide = await rep('GET', 'items')
  const lsHideAll = await rep('GET', 'items', undefined, '&includeHidden=1')
  const n6 = await onNotice('PBLN_100006', '숨긴 동안 새 공고')
  const spObl = await rep('POST', 'service-pref', { serviceId: oblId, state: 'hidden' })
  const spX = await rep('POST', 'service-pref', { serviceId: xo, state: 'hidden' })
  const spZ = await rep('POST', 'service-pref', { serviceId: 'ZZZ99', state: 'hidden' })
  const spBack = await rep('POST', 'service-pref', { serviceId: 'GOV01', state: 'restore' })
  const spSnooze = await rep('POST', 'service-pref', { serviceId: 'GOV01', state: 'snoozed', snoozeDays: 30 })
  const lsSnooze = await rep('GET', 'items')
  const spBack2 = await rep('POST', 'service-pref', { serviceId: 'GOV01', state: 'restore' })
  const lsBack = await rep('GET', 'items')
  const mutedOf = (r) => r.body?.data?.services_muted ?? []
  check(
    'GC26 서비스 전체 숨김 — 숨김 → 그 서비스 항목 0(법정 의무만 남음) · 숨김 목록 GOV01 · 숨긴 것 보기엔 service_hidden · 숨긴 동안 새 공고 추천 안 만듦 · 법정 의무 · 전문가 전용 · 모르는 번호 400 · 30일 보류 → 0 · 되살리기 → 다시 6건',
    spHide.code === 200 && (lsHide.body.data.items ?? []).length === 1 && lsHide.body.data.items[0].id === nObl.id && mutedOf(lsHide).some((x) => x.service_id === 'GOV01' && x.state === 'hidden') &&
      lsHideAll.body.data.items.filter((x) => x.service_hidden).length === 5 && n6.suppressed === 'service_hidden' && n6.id == null &&
      [spObl, spX, spZ].every((r) => r.code === 400) && spBack.code === 200 && spSnooze.code === 200 && spSnooze.body.data.until === dayOf(30) &&
      lsSnooze.body.data.items.length === 1 && spBack2.code === 200 && lsBack.body.data.items.length === 6 && mutedOf(lsBack).length === 0,
    { spHide: spHide.body, n: lsHide.body?.data?.items?.length, n6, spObl: spObl.code, spX: spX.code, spZ: spZ.code, spSnooze: spSnooze.body, nBack: lsBack.body?.data?.items?.length },
  )

  // ---------- GC27 금액(검증된 공고만 회사당 금액 · 사업 전체 예산 0) ----------
  const amtOf = (r, id) => r.body?.data?.items?.find((x) => x.id === id)?.amount
  const a0 = amtOf(await rep('GET', 'items'), n1.id)
  const badAmt = await rpc(OWNER, 'growth_notice_set_amount', { p_notice_id: nidOf('PBLN_100001'), p_amount: { per_company_max: 50000000, verified: true } })
  const setAmt = await rpc(OWNER, 'growth_notice_set_amount', {
    p_notice_id: nidOf('PBLN_100001'),
    p_amount: { per_company_max: 50000000, range_min: 10000000, range_max: 50000000, program_budget_total: 3000000000, support_ratio: 70, self_pay_ratio: 30, support_method: 'grant', source: '공고문 3쪽 지원 내용', source_url: 'https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_100001', verified: true },
  })
  await rpc(OWNER, 'growth_notice_set_amount', { p_notice_id: nidOf('PBLN_100002'), p_amount: { program_budget_total: 5000000000, source: '보도자료', verified: false } })
  const lsAmt = await rep('GET', 'items')
  const a1 = amtOf(lsAmt, n1.id)
  const a2 = amtOf(lsAmt, n2.id)
  const featured = lsAmt.body.data.items.filter((x) => x.featured).map((x) => x.id)
  check(
    'GC27 금액 — 검증 전 확인 필요 · 출처 없는 검증 400 · 검증 → 회사당 최대 5천만 · 범위 · 비율 · 방식 · 사업 전체 예산(30억 · 50억) 응답에 0 · 예산만 적힌 공고는 확인 필요 · 첫 화면 추천은 고객용 적합도 높음 + 자격 확인한 것만',
    a0?.verified === false && a0?.label === '확인 필요' && badAmt.status >= 400 && setAmt.status === 200 &&
      a1?.verified === true && a1.per_company_max === 50000000 && a1.range_min === 10000000 && a1.support_ratio === 70 && a1.method === 'grant' && a1.label === '회사당 최대' &&
      !('program_budget_total' in (a1 ?? {})) && !/3000000000|5000000000|program_budget|amount_source|공고문 3쪽/.test(JSON.stringify(lsAmt.body)) &&
      a2?.verified === false && a2?.label === '확인 필요' && JSON.stringify(featured) === JSON.stringify([n1.id]),
    { a0, badAmt: badAmt.status, a1, a2, featured },
  )

  // ---------- GC28 키 바꾸기(대표만 · 예전 키 60분 틈) ----------
  const rot = await rep('POST', 'rotate-key', {})
  const kC2 = rot.body?.data?.api_key
  const graceMin = Number(sql(`select round(extract(epoch from expires_at - now()) / 60) from public.growth_install_secrets where secret_hash = public.growth_hash('${kC}')`))
  const oldOk = await asUser(kC, REP_C)('GET', 'items')
  // 독립 검토 P1 — 예전 키(60분 틈)로 다시 바꾸기 · 초대 → 403 key_superseded(새 키를 빼앗지 못함)
  const oldRot = await asUser(kC, REP_C)('POST', 'rotate-key', {})
  const oldInv = await asUser(kC, REP_C)('POST', 'user', { action: 'invite', targetUserRef: 'mgr-cheong-009' })
  const newOk = await asUser(kC2, REP_C)('GET', 'items')
  const helloNew = await asUser(kC2, REP_C)('GET', 'hello')
  sql(`update public.growth_install_secrets set expires_at = now() - interval '1 second' where secret_hash = public.growth_hash('${kC}')`) // 60분이 지난 것처럼
  const oldGone = await asUser(kC, REP_C)('GET', 'items')
  const newStill = await asUser(kC2, REP_C)('GET', 'items')
  check(
    'GC28 키 바꾸기 — 새 키(gxk_ · 한 번만) · 예전 키는 60분 틈(59~60분) 동안 읽기만 200(다시 바꾸기 · 초대 403 key_superseded) · 틈 지나면 404 · 새 키는 그대로 200 · hello 에 새 키 끝나는 날(1년) · 바꾼 기록',
    /^gxk_[0-9a-f]{64}$/.test(kC2 ?? '') && kC2 !== kC && graceMin >= 59 && graceMin <= 60 && oldOk.code === 200 && newOk.code === 200 && oldGone.code === 404 && newStill.code === 200 &&
      oldRot.code === 403 && oldRot.body.error.code === 'key_superseded' && oldInv.code === 403 && oldInv.body.error.code === 'key_superseded' &&
      Number(sql(`select round(extract(epoch from '${helloNew.body?.data?.key_expires_at}'::timestamptz - now()) / 86400)`)) >= 364 &&
      sql(`select count(*) from public.growth_audit where target_id = '${iC}' and action = 'key_rotate'`) === '1',
    { rot: rot.code, graceMin, oldOk: oldOk.code, oldRot: oldRot.body, oldInv: oldInv.code, newOk: newOk.code, oldGone: oldGone.code, hello: helloNew.body },
  )
  kC = kC2
  rep = asUser(kC, REP_C)

  // ---------- GC29 동시성(교착 0) ----------
  const iX = await inst('gc-b', 'conc-ax', 'LIVE', ['growth_items'])
  const REP_X = 'rep-conc-0001'
  const exX = await ex(await link(iX), ['growth_items'], REP_X)
  const kX = exX.body?.data?.api_key
  const deadlocks = () => Number(sql(`select deadlocks from pg_stat_database where datname = current_database()`))
  const dl0 = deadlocks()
  const tasks = []
  for (let i = 0; i < 30; i += 1) {
    const k = i % 6
    if (k === 0) tasks.push(rpc(OWNER, 'growth_install_issue_link', { p_installation_id: iX, p_minutes: 30 }).then((r) => (r.body?.link_token ? ex(r.body.link_token, ['growth_items'], REP_X) : r)))
    else if (k === 1) tasks.push(rpc(OWNER, 'growth_install_set_status', { p_installation_id: iX, p_status: 'paused' }))
    else if (k === 2) tasks.push(rpc(OWNER, 'growth_install_set_status', { p_installation_id: iX, p_status: 'active' }))
    else if (k === 3) tasks.push(api('POST', 'rotate-key', kX, {}, '', REP_X))
    else if (k === 4) tasks.push(api('GET', 'items', kX, undefined, '', REP_X))
    else tasks.push(api('POST', 'user', kX, { action: 'invite', targetUserRef: `mgr-conc-${String(i).padStart(4, '0')}` }, '', REP_X))
  }
  const outs = await Promise.all(tasks.map((p) => p.catch((e) => ({ thrown: String(e) }))))
  await rpc(OWNER, 'growth_install_set_status', { p_installation_id: iX, p_status: 'active' })
  const dl1 = deadlocks()
  const bad = outs.filter((o) => o.thrown || (o.code ?? o.status) >= 500 || o.body?.code === '40P01' || o.body?.error?.code === 'unavailable')
  const liveKeys = Number(sql(`select count(*) from public.growth_install_secrets where installation_id = '${iX}' and kind = 'api' and revoked_at is null and expires_at > now()`))
  const reps = sql(`select count(*) from public.growth_install_users where installation_id = '${iX}' and role = 'representative' and status = 'active'`)
  check(
    `GC29 동시성 — 연결 토큰 · 교환 · 멈춤/켬 · 키 바꾸기 · 목록 · 초대 30번 한꺼번에 → 교착 ${dl1 - dl0} · 500대/끊김 ${bad.length} · 살아 있는 키 ${liveKeys}(2 이하) · 대표 한 명`,
    dl1 === dl0 && bad.length === 0 && liveKeys >= 1 && liveKeys <= 2 && reps === '1',
    { bad: bad.slice(0, 3), codes: outs.map((o) => o.code ?? o.status) },
  )

  // ---------- GC30 닫힌 · 정정된 공고 ----------
  const cc = await rep('POST', 'consult', { topics: ['grant'], message: '이 공고 같이 봐 주세요', idempotencyKey: 'cheong-consult-0001', itemId: n4.id })
  await rpc(OWNER, 'growth_notice_set_status', { p_notice_id: nidOf('PBLN_100003'), p_status: 'cancelled', p_note: '기관 공지로 취소' })
  await rpc(OWNER, 'growth_notice_set_status', { p_notice_id: nidOf('PBLN_100004'), p_status: 'cancelled', p_note: '기관 공지로 취소' })
  await rpc(OWNER, 'growth_notice_set_status', { p_notice_id: nidOf('PBLN_100005'), p_status: 'corrected', p_note: '마감 연장' })
  const lsClosed = await rep('GET', 'items')
  const idsClosed = lsClosed.body.data.items.map((x) => x.id)
  const rr = await rpc(OWNER, 'growth_items_rereview', { p_workspace_id: OWNER_WS })
  const rrOf = (id) => (Array.isArray(rr.body) ? rr.body.find((x) => x.id === id)?.reasons : null) ?? []
  const sw = await rpc(OWNER, 'growth_items_sweep', { p_workspace_id: OWNER_WS })
  const st = (id) => sql(`select state from public.growth_items where id = '${id}'`)
  const reAp = await rpc(OWNER, 'growth_item_review', { p_item_id: n5.id, p_decision: 'approve', p_reason: '정정 내용 확인했어요' })
  const lsAfter = await rep('GET', 'items')
  const sup = await put({ service_id: 'GOV01', scope_key: 'notice:PBLN_100003', notice_id: nidOf('PBLN_100003'), title: '닫힌 공고 새 추천' }, 'gc-a')
  check(
    'GC30 닫힌 · 정정 공고 — 취소된 공고의 손대지 않은 추천은 내려가고 정리하면 끝남(expired) · 상담 요청한 것은 남음 · 정정 공고는 다시 볼 목록(notice_changed) → 다시 승인하면 보임 · 닫힌 공고로 새 추천 안 만듦',
    cc.code === 201 && !idsClosed.includes(n3.id) && idsClosed.includes(n4.id) && !idsClosed.includes(n5.id) &&
      rrOf(n3.id).includes('notice_cancelled') && rrOf(n5.id).includes('notice_changed') &&
      Number(sw.body?.expired) >= 1 && st(n3.id) === 'expired' && st(n4.id) === 'consult_requested' &&
      reAp.body?.visible === true && lsAfter.body.data.items.some((x) => x.id === n5.id) && sup.suppressed === 'notice_closed',
    { cc: cc.code, idsClosed: idsClosed.length, rr3: rrOf(n3.id), rr5: rrOf(n5.id), sw: sw.body, n3: st(n3.id), n4: st(n4.id), reAp: reAp.body, sup },
  )

  // ---------- GC31 홈페이지(My MIRAE) 계정 길 — AX 와 같은 항목 · 같은 회사 상태 · 계정마다 열람 ----------
  const PORTAL_C = { id: '0e000000-0000-4000-8000-0000000000c1', email: 'cheong-ceo@portal.kr' }
  const PORTAL_B = { id: '0e000000-0000-4000-8000-0000000000c2', email: 'bada-ceo@portal.kr' }
  sql(`insert into auth.users (id, email) values ('${PORTAL_C.id}', '${PORTAL_C.email}'), ('${PORTAL_B.id}', '${PORTAL_B.email}') on conflict do nothing;
       insert into public.profiles (id, email) values ('${PORTAL_C.id}', '${PORTAL_C.email}'), ('${PORTAL_B.id}', '${PORTAL_B.email}') on conflict (id) do nothing;`)
  const lnkC = sql(`insert into public.portal_client_links (workspace_id, operations_client_id, profile_id) values ('${OWNER_WS}', 'gc-c', '${PORTAL_C.id}') returning id`)
  const lnkB = sql(`insert into public.portal_client_links (workspace_id, operations_client_id, profile_id) values ('${OWNER_WS}', 'gc-b', '${PORTAL_B.id}') returning id`)
  const portalBodies = []
  const prpc = async (u, fn, body) => {
    const r = await rpc(u, fn, body)
    portalBodies.push(JSON.stringify(r.body))
    return r
  }
  const pt0 = await prpc(PORTAL_C, 'portal_growth_items', { p_link_id: lnkC })
  const gr = await rpc(OWNER, 'growth_portal_grant', { p_link_id: lnkC, p_role: 'representative', p_on: true })
  const pt1 = await prpc(PORTAL_C, 'portal_growth_items', { p_link_id: lnkC })
  const pt1s = await prpc(PORTAL_C, 'portal_growth_item_state', { p_link_id: lnkC, p_item_id: n1.id, p_state: 'interested' })
  const pBad = await prpc(PORTAL_C, 'portal_growth_consent', { p_link_id: lnkC, p_consent_version: 'gc-2020-01-01' })
  const pCons = await prpc(PORTAL_C, 'portal_growth_consent', { p_link_id: lnkC, p_consent_version: CV })
  const pt2 = await prpc(PORTAL_C, 'portal_growth_items', { p_link_id: lnkC })
  const axNow = await rep('GET', 'items')
  const ptIds = (pt2.body?.items ?? []).map((x) => x.id).sort()
  const axIdsNow = (axNow.body?.data?.items ?? []).map((x) => x.id).sort()
  check(
    'GC31 홈페이지 계정 — 담당자가 열기 전 403 · 연 뒤 동의 전 항목 0 + 동의 필요 · 동의 전 상태 바꾸기 403 · 다른 판 400 · 동의 → AX 와 같은 항목',
    pt0.status === 403 && gr.status === 200 && pt1.body?.consent_required === true && pt1.body.items.length === 0 && pt1s.status === 403 && pBad.status === 400 &&
      pCons.status === 200 && pt2.body?.consent_required === false && ptIds.length > 0 && JSON.stringify(ptIds) === JSON.stringify(axIdsNow),
    { pt0: pt0.status, pt1: pt1.body, pt1s: pt1s.status, pBad: pBad.status, pt: ptIds.length, ax: axIdsNow.length },
  )
  const pInt = await prpc(PORTAL_C, 'portal_growth_item_state', { p_link_id: lnkC, p_item_id: n1.id, p_state: 'interested' })
  const axInt = await rep('GET', 'items')
  const axHide = await rep('POST', 'item-state', { itemId: n2.id, state: 'hidden' })
  const pt3 = await prpc(PORTAL_C, 'portal_growth_items', { p_link_id: lnkC })
  const pSeen = await prpc(PORTAL_C, 'portal_growth_seen', { p_link_id: lnkC, p_item_ids: [nObl.id] })
  const pt4 = await prpc(PORTAL_C, 'portal_growth_items', { p_link_id: lnkC })
  const axSeen = await rep('GET', 'items')
  const pCross = await prpc(PORTAL_B, 'portal_growth_items', { p_link_id: lnkC })
  const pOwnB = await prpc(PORTAL_B, 'portal_growth_items', { p_link_id: lnkB })
  const pCrossState = await prpc(PORTAL_C, 'portal_growth_item_state', { p_link_id: lnkC, p_item_id: ib.id, p_state: 'hidden' })
  const pCon = await prpc(PORTAL_C, 'portal_growth_consult', { p_link_id: lnkC, p_topics: ['funding'], p_message: '홈페이지에서 문의해요', p_idempotency_key: 'portal-cheong-0001' })
  const pCon2 = await prpc(PORTAL_C, 'portal_growth_consult', { p_link_id: lnkC, p_topics: ['funding'], p_message: '다시', p_idempotency_key: 'portal-cheong-0001' })
  const axCons = await rep('GET', 'consults')
  const pCons2 = await prpc(PORTAL_C, 'portal_growth_consults', { p_link_id: lnkC })
  await rpc(OWNER, 'growth_portal_grant', { p_link_id: lnkC, p_role: 'representative', p_on: false })
  const pOff = await prpc(PORTAL_C, 'portal_growth_items', { p_link_id: lnkC })
  const stateOf = (items, id) => items?.find((x) => x.id === id)
  check(
    'GC31b 같은 회사 상태 · 계정마다 열람 — 홈페이지 [관심] → AX 에서도 관심 · AX 숨김 → 홈페이지에서도 빠짐 · 홈페이지에서 본 것은 홈페이지만 seen · 다른 회사 계정 · 남의 항목은 없음(P0002 — 홈페이지가 이미 읽는 코드) · 그 회사라도 열어 주지 않은 계정 403 · 상담 한 건(같은 번호 같은 id) → AX 목록에 홈페이지 채널 · 담당자가 끄면 403',
    pInt.status === 200 && stateOf(axInt.body?.data?.items, n1.id)?.state === 'interested' && axHide.code === 200 && !(pt3.body?.items ?? []).some((x) => x.id === n2.id) &&
      pSeen.body?.recorded === 1 && stateOf(pt4.body?.items, nObl.id)?.seen === true && stateOf(axSeen.body?.data?.items, nObl.id)?.seen === false &&
      pCross.body?.code === 'P0002' && pOwnB.status === 403 && pCrossState.body?.code === 'P0002' &&
      pCon.status === 200 && pCon.body?.created === true && pCon2.body?.id === pCon.body?.id && pCon2.body?.created === false &&
      (axCons.body?.data?.consultations ?? []).some((x) => x.id === pCon.body?.id && x.channel === 'homepage' && x.mine === false) &&
      (pCons2.body?.consultations ?? []).some((x) => x.id === pCon.body?.id && x.mine === true) && pOff.status === 403,
    { pInt: pInt.status, ax: stateOf(axInt.body?.data?.items, n1.id)?.state, pSeen: pSeen.body, pCross: pCross.status, pOwnB: pOwnB.status, pCrossState: pCrossState.status, pCon: pCon.body, pCon2: pCon2.body, pOff: pOff.status, hid: (pt3.body?.items ?? []).some((x) => x.id === n2.id), ptSeen: stateOf(pt4.body?.items, nObl.id)?.seen, axSeenO: stateOf(axSeen.body?.data?.items, nObl.id)?.seen, axCons: axCons.body, pCons2: pCons2.body },
  )

  // ---------- GC14b 2단계 응답 전부 — 내부 칸 0 ----------
  const p2Bodies = [...allBodies.slice(phase2Start), ...portalBodies]
  const leak2 = p2Bodies.filter((b) => /workspace_id|operations_client_id|internal_note|secret_hash|"fit"|"eligibility"|review_status|rule_version|source_ids|program_budget|amount_source|내부:|청솔 대표 개인|0e0000aa/.test(b))
  check(`GC14b 2단계 응답 ${p2Bodies.length}개(AX · 홈페이지) — 작업공간 · 업체 id · 내부 메모 · 내부 적합도 · 자격 판정 원값 · 승인 상태 · 규칙 판 · 출처 · 사업 전체 예산 0`, leak2.length === 0, leak2.slice(0, 2))

  // ================= 2단계 화면(센터 실사용 흐름) — 진짜 DB · 브라우저 =================
  osServer = startOs()
  for (let i = 0; i < 80; i += 1) {
    try {
      if ((await fetch(OS)).ok) break
    } catch {
      /* 아직 */
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  browser = await launch()
  const errBefore = errors.length
  try {
    const o2 = await login(OWNER)
    await go(o2.page, '/growth-center')
    await o2.page.getByTestId('gc-home').waitFor({ timeout: 15000 })
    const home2 = await o2.page.getByTestId('gc-home').innerText()
    await shot(o2.page, 'gc-p2-0-home-pc')
    check('GC32 센터 첫 화면 2단계 줄 셋 — 공고로 추천 보내기(열린 공고 n건) · 다시 볼 항목 n건 · 업체별 진행(관심 n건)',
      /공고로 추천 보내기\s*열린 공고 \d+건/.test(home2) && /다시 볼 항목\s*\d+건/.test(home2) && /업체별 진행\s*관심 \d+건/.test(home2), home2)

    // 공고로 보내기 — 찾기 → 공고 → 맞는 업체(셋 다 골라 둠) → 청솔 글 고치기 · 바다 빼기 → 미리보기 → 올리기
    const nb = sql(`select count(*) from public.growth_items where notice_id = (select id from public.grant_notices where source_id = 'PBLN_100010')`)
    // 조건이 없는 공고 → 보관하지 않은 이 작업공간 업체 모두가 '확인 필요' 로 맞음(시험 DB 에는 대표 업체가 더 있다)
    const wsClients = Number(sql(`select count(*) from public.operations_clients where workspace_id = '${OWNER_WS}' and coalesce(payload->>'archivedAt', '') = ''`))
    await o2.page.getByTestId('gc-row-match').click()
    await o2.page.getByTestId('gc-match').waitFor()
    await o2.page.getByTestId('gc-notice-search').fill('대량 공고 10')
    await o2.page.getByTestId('gc-notice-find').click()
    await o2.page.waitForTimeout(600)
    const nRows = await o2.page.getByTestId('gc-notice-row').count()
    await shot(o2.page, 'gc-p2-1-notice-search')
    await o2.page.getByTestId('gc-notice-row').first().click()
    await o2.page.getByTestId('gc-match-notice').waitFor()
    const mRows = o2.page.getByTestId('gc-match-row')
    const mCount = await mRows.count()
    const preSel = await o2.page.locator('[data-testid="gc-match-row"][data-selected="1"]').count()
    await mRows.filter({ hasText: '청솔기계' }).getByTestId('gc-match-edit').click()
    await o2.page.getByTestId('gc-match-title').fill('청솔기계 맞춤 — 대량 공고 10 안내')
    await o2.page.getByTestId('gc-match-reason').fill('설비 투자 계획과 맞는지 같이 확인해요')
    await shot(o2.page, 'gc-p2-2-edit')
    await o2.page.getByTestId('gc-match-save').click()
    // 청솔 · 한빛만 남기고 나머지(바다 · 그 밖의 업체)는 뺀다
    const allIds = await mRows.evaluateAll((xs) => xs.map((x) => x.getAttribute('data-client') ?? ''))
    for (const id of allIds) if (id !== 'gc-a' && id !== 'gc-c') await o2.page.locator(`[data-testid="gc-match-row"][data-client="${id}"]`).getByTestId('gc-match-check').click()
    await o2.page.getByTestId('gc-match-preview').click()
    const cards = await o2.page.getByTestId('gc-customer-card').allInnerTexts()
    await shot(o2.page, 'gc-p2-3-preview')
    await o2.page.keyboard.press('Escape')
    const sendLabel = (await o2.page.getByTestId('gc-match-send').innerText()).trim()
    await o2.page.getByTestId('gc-match-send').click()
    await o2.page.getByTestId('gc-match-confirm').click()
    await o2.page.waitForTimeout(1200)
    const pubRows = sql(`select string_agg(c.company_name || '|' || i.origin || '|' || i.review_status || '|' || i.title, ',' order by c.company_name) from public.growth_items i join public.operations_clients c on c.id = i.operations_client_id where i.notice_id = (select id from public.grant_notices where source_id = 'PBLN_100010')`)
    const batchLog = sql(`select (detail->>'published') || ':' || (detail->>'skipped') from public.growth_audit where action = 'batch_publish' order by at desc limit 1`)
    const axSees = (await rep('GET', 'items')).body?.data?.items?.some((x) => x.title === '청솔기계 맞춤 — 대량 공고 10 안내')
    const landed = await o2.page.locator('[data-testid="growth-center"]').getAttribute('data-view')
    check(
      'GC33 공고로 보내기 — 찾기 1건 → 맞는 업체(작업공간 업체 모두 · 조건 없는 공고) 모두 골라 둠 → 청솔 글 고침 · 청솔 · 한빛만 남김 → 미리보기 2장(고친 글) → [2곳에 올리기] → 2줄 승인(직접 고름) · 고친 제목 · 일괄 기록(2:0) · 청솔 AX 에 보임 · 업체별 진행으로',
      nb === '0' && nRows === 1 && mCount === wsClients && preSel === wsClients && cards.length === 2 && cards.some((c) => c.includes('청솔기계 맞춤')) && sendLabel === '2곳에 올리기' &&
        pubRows === '청솔기계|manual|approved|청솔기계 맞춤 — 대량 공고 10 안내,한빛정밀(주)|manual|approved|대량 공고 10' && batchLog === '2:0' && axSees === true && landed === 'clients',
      { nb, nRows, mCount, wsClients, preSel, cards, sendLabel, pubRows, batchLog, axSees, landed },
    )

    // 다시 볼 항목 — 취소된 공고에 상담 중인 항목 → [보완 과제] 둘 → 고객 화면(AX)에 보완 과제
    await go(o2.page, '/growth-center?view=rereview')
    const rrRow = o2.page.getByTestId('gc-rereview-row').filter({ hasText: '상담할 공고 안내' })
    const rrText = await rrRow.innerText()
    await rrRow.click()
    await shot(o2.page, 'gc-p2-4-rereview')
    await o2.page.getByTestId('gc-rr-remedy').click()
    await o2.page.getByTestId('gc-remedy-title-0').fill('재무제표 보완 자료 준비')
    await o2.page.getByTestId('gc-remedy-title-1').fill('다음 차수 공고 미리 보기')
    await o2.page.getByTestId('gc-remedy-reason-0').fill('부채비율 설명 자료를 같이 만들어요')
    await shot(o2.page, 'gc-p2-5-remedy')
    await o2.page.getByTestId('gc-remedy-save').click()
    await o2.page.waitForTimeout(1000)
    const rem = sql(`select string_agg(item_kind || '|' || review_status || '|' || title, ',' order by title) from public.growth_items where parent_item_id = '${n4.id}'`)
    const axRem = (await rep('GET', 'items')).body?.data?.items?.filter((x) => x.kind === 'remedy').map((x) => x.title).sort()
    check('GC34 다시 볼 항목 — 취소된 공고(상담 중) 줄에 까닭 · [보완 과제] 2개 → 승인된 과제(부모 항목 아래) → 청솔 AX 에 보완 과제 2',
      /공고 취소/.test(rrText) && rem === 'remedy|approved|다음 차수 공고 미리 보기,remedy|approved|재무제표 보완 자료 준비' && JSON.stringify(axRem) === JSON.stringify(['다음 차수 공고 미리 보기', '재무제표 보완 자료 준비']),
      { rrText, rem, axRem })

    // 끝난 항목 다시 열기 — 취소로 잘못 적었던 공고(PBLN_100003)를 정상으로 되돌림 → 다시 볼 항목 '끝났던 공고가 다시 열림' → [다시 열기]
    await rpc(OWNER, 'growth_notice_set_status', { p_notice_id: nidOf('PBLN_100003'), p_status: 'normal', p_note: '취소 정정' })
    await go(o2.page, '/growth-center?view=rereview')
    const roRow = o2.page.getByTestId('gc-rereview-row').filter({ hasText: '닫힐 공고 안내' })
    const roText = await roRow.innerText()
    await roRow.click()
    await o2.page.getByTestId('gc-rr-reopen').click()
    await o2.page.waitForTimeout(900)
    await shot(o2.page, 'gc-p2-5b-reopen')
    const roState = sql(`select state from public.growth_items where id = '${n3.id}'`)
    check('GC34b 끝난 항목 다시 열기 — 공고 취소를 정정 → 다시 볼 항목에 \'다시 열림\' 줄 → [다시 열기] → 신규 · 청솔 AX 에 다시 보임',
      /다시 열림/.test(roText) && roState === 'new' && (await rep('GET', 'items')).body?.data?.items?.some((x) => x.id === n3.id) === true, { roText, roState })

    // 업체별 진행 — 청솔: 관심 · 항목 · 시기 일정 · 기록 · 고객 화면(= AX 와 같은 항목)
    await go(o2.page, '/growth-center?view=clients')
    const cRow = o2.page.getByTestId('gc-clients-row').filter({ hasText: '청솔기계' })
    const cText = await cRow.innerText()
    await cRow.click()
    await o2.page.getByTestId('gc-client').waitFor()
    const itemsN = await o2.page.getByTestId('gc-client-item').count()
    await shot(o2.page, 'gc-p2-6-client-items')
    await o2.page.getByTestId('gc-client-tab-season').click()
    const seasonText = await o2.page.getByTestId('gc-client-season').innerText()
    await o2.page.getByTestId('gc-client-tab-log').click()
    await o2.page.getByTestId('gc-log-row').first().waitFor({ timeout: 10000 })
    // 5줄씩 — [더 보기] 를 끝까지 눌러 모든 줄을 본 뒤 잰다
    for (let i = 0; i < 10 && (await o2.page.getByTestId('gc-client-log').getByTestId('gc-more').count()) > 0; i += 1) await o2.page.getByTestId('gc-client-log').getByTestId('gc-more').click()
    const logKinds = await o2.page.getByTestId('gc-log-row').evaluateAll((xs) => [...new Set(xs.map((x) => x.getAttribute('data-kind')))].sort())
    const logText = await o2.page.getByTestId('gc-client-log').innerText()
    await shot(o2.page, 'gc-p2-7-client-log')
    await o2.page.getByTestId('gc-client-preview').click()
    await o2.page.getByTestId('gc-client-preview-modal').waitFor()
    const pvN = await o2.page.getByTestId('gc-client-preview-modal').getByTestId('gc-customer-card').count()
    const axN = (await rep('GET', 'items')).body?.data?.items?.length
    await o2.page.keyboard.press('Escape')
    const viewsBefore = sql(`select count(*) from public.growth_item_views`)
    check(
      'GC35 업체별 진행 — 청솔 줄 관심 n · 누르면 항목(5줄씩) · 시기 일정 탭 · 기록 탭(5줄씩 · [더 보기] 끝까지 → 항목 · 상담 · 열람 줄 · 영어 원문 0) · [고객 화면으로 보기] = AX 목록과 같은 수 · 보기만으로 열람 기록 0',
      /관심 [1-9]/.test(cText) && itemsN >= 5 && seasonText.length > 0 && logKinds.includes('item') && logKinds.includes('consult') && logKinds.includes('view') && !/[a-z]{4,}/.test(logText) && pvN === axN && sql(`select count(*) from public.growth_item_views`) === viewsBefore,
      { cText, itemsN, seasonText: seasonText.slice(0, 120), logKinds, logText: logText.slice(0, 300), pvN, axN },
    )

    // 규칙 관문 — 승인 대기 안 한 줄 → 규칙마다 켜짐 · 막는 까닭(읽기만)
    await go(o2.page, '/growth-center?view=review')
    const gLine = await o2.page.getByTestId('gc-gates-open').innerText()
    await o2.page.getByTestId('gc-gates-open').click()
    const liveRows = await o2.page.locator('[data-testid="gc-gate-row"][data-live="1"]').count()
    const firstOff = await o2.page.locator('[data-testid="gc-gate-row"][data-live="0"]').first().innerText()
    await shot(o2.page, 'gc-p2-8-gates')
    await o2.page.keyboard.press('Escape')
    check('GC36 규칙 관문 — 승인 대기 안 \'자동 공개 규칙 켜짐 1 / n\' · 켜진 줄 1(GOV01) · 꺼진 줄은 막는 까닭 글(화면에서 켜는 단추 0)',
      /켜짐 1 \/ \d+/.test(gLine) && liveRows === 1 && firstOff.length > 0 && (await o2.page.getByRole('button', { name: /규칙 켜기/ }).count()) === 0, { gLine, liveRows, firstOff })
    await o2.ctx.close()

    // 휴대폰 390 — 첫 화면 · 공고 → 맞는 업체 · 업체 기록 넘침 0
    const m2 = await login(OWNER, { width: 390, height: 844 })
    await go(m2.page, '/growth-center')
    await m2.page.getByTestId('gc-home').waitFor({ timeout: 15000 })
    const oxA = await overflowX(m2.page)
    await shot(m2.page, 'gc-p2-9-home-390')
    await go(m2.page, '/growth-center?view=match')
    await m2.page.getByTestId('gc-notice-row').first().waitFor({ timeout: 10000 })
    await m2.page.getByTestId('gc-notice-row').first().click()
    await m2.page.getByTestId('gc-match-notice').waitFor()
    const oxB = await overflowX(m2.page)
    await shot(m2.page, 'gc-p2-10-match-390')
    await go(m2.page, `/growth-center?view=clients&client=gc-c`)
    await m2.page.getByTestId('gc-client').waitFor()
    await m2.page.getByTestId('gc-client-tab-log').click()
    await m2.page.waitForTimeout(600)
    const oxC = await overflowX(m2.page)
    await shot(m2.page, 'gc-p2-11-client-390')
    check('GC37 390 — 센터 첫 화면 · 공고 → 맞는 업체 · 업체 기록 옆 넘침 0', oxA <= 0 && oxB <= 0 && oxC <= 0, { oxA, oxB, oxC })
    await m2.ctx.close()
    check('GC38 2단계 화면 JS 오류 0', errors.length === errBefore, errors.slice(errBefore, errBefore + 3))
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
