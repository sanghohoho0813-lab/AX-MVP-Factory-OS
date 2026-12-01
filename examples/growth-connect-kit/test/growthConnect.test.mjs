// Growth Connect 서버 어댑터 시험 — node --test examples/growth-connect-kit/test/ (의존성 0 · 중앙은 가짜 fetch)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ALLOWED_ROLES, CONTRACT, createGrowthConnect, createGrowthConnectForCompanies, forBrowser, userRefFor, USER_REF } from '../growthConnect.js'

const KEY = `gxk_${'a'.repeat(64)}`
const SECRET = 'ax-local-user-ref-secret-0123456789'
const base = { baseUrl: 'https://growth.example.test', apiKey: KEY, userRefSecret: SECRET }
function fake(handler) {
  const calls = []
  const f = async (url, init = {}) => {
    calls.push({ url: String(url), init })
    return handler(String(url), init, calls.length)
  }
  return { f, calls }
}
const ok = (data, status = 200) => new Response(JSON.stringify({ ok: true, api_version: CONTRACT, request_id: 'r1', data }), { status, headers: { 'content-type': 'application/json' } })
const err = (code, status) => new Response(JSON.stringify({ ok: false, api_version: CONTRACT, request_id: 'r2', error: { code, message: '원문 메시지 — 내부' } }), { status })

test('KIT1 사용자 표시 — 같은 회사 · 사람이면 같고 · 회사가 다르면 다르고 · 모양이 맞고 · 이메일 · 이름 · 원래 번호가 들어가지 않는다', () => {
  const a = userRefFor(SECRET, 'company-1', 'user-42')
  assert.equal(a, userRefFor(SECRET, 'company-1', 'user-42'))
  assert.notEqual(a, userRefFor(SECRET, 'company-2', 'user-42'))
  assert.notEqual(a, userRefFor(`${SECRET}x`, 'company-1', 'user-42'))
  assert.match(a, USER_REF)
  assert.ok(!a.includes('user-42') && !a.includes('company-1') && !a.includes('@'))
  assert.throws(() => userRefFor('short', 'c', 'u'))
  assert.throws(() => userRefFor(SECRET, '', 'u'))
})

test('KIT2 역할 — 대표 · 성장관리 담당자만 중앙을 부른다(직원 · 고객 계정 · 빈 값은 부르지 않고 not_allowed)', async () => {
  const { f, calls } = fake(() => ok({ items: [] }))
  const g = createGrowthConnect({ ...base, fetch: f })
  for (const role of ['staff', 'customer', 'admin', '', undefined]) {
    const me = g.forViewer({ companyId: 'c1', userId: 'u1', role })
    assert.equal(me.allowed, false)
    assert.deepEqual(await me.items(), { ok: false, kind: 'not_allowed' })
  }
  assert.equal(g.forViewer(null).allowed, false)
  assert.equal(calls.length, 0)
  assert.deepEqual([...ALLOWED_ROLES].sort(), ['growth_manager', 'representative'])
})

test('KIT3 부를 때 — 설치 키는 Authorization 에만 · 사용자 표시는 서버가 만든 값 · 응답(브라우저 모양)에 키 · 표시 · 요청 번호 0', async () => {
  const { f, calls } = fake(() => ok({ items: [{ id: 'i1', title: 't' }] }))
  const g = createGrowthConnect({ ...base, fetch: f })
  const me = g.forViewer({ companyId: 'c1', userId: 'u1', role: 'representative' })
  const r = await me.items({ includeHidden: true })
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /\/api\/growth-connect\?op=items&includeHidden=1$/)
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`)
  assert.equal(calls[0].init.headers['X-Growth-User'], userRefFor(SECRET, 'c1', 'u1'))
  const out = JSON.stringify(forBrowser(r))
  assert.ok(!out.includes(KEY) && !out.includes('gxk_') && !out.includes(me.userRef) && !out.includes('request_id') && !out.includes('"r1"'))
  assert.deepEqual(forBrowser(r), { ok: true, data: { items: [{ id: 'i1', title: 't' }] } })
})

test('KIT4 중앙이 느리거나 꺼짐 — 시간 한도 안에서 던지지 않고 unavailable(AX 핵심 기능은 그대로)', async () => {
  const slow = createGrowthConnect({ ...base, timeoutMs: 500, fetch: (_u, init) => new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(new Error('abort')))) })
  const t0 = Date.now()
  const r1 = await slow.forViewer({ companyId: 'c', userId: 'u', role: 'representative' }).items()
  assert.equal(r1.kind, 'unavailable')
  assert.ok(Date.now() - t0 < 2000)
  const down = createGrowthConnect({ ...base, fetch: async () => { throw new Error('ECONNREFUSED') } })
  assert.equal((await down.forViewer({ companyId: 'c', userId: 'u', role: 'representative' }).consults()).kind, 'unavailable')
  const five = createGrowthConnect({ ...base, fetch: async () => new Response('<html>bad gateway</html>', { status: 502 }) })
  const r3 = await five.forViewer({ companyId: 'c', userId: 'u', role: 'representative' }).items()
  assert.equal(r3.kind, 'unavailable')
  assert.deepEqual(forBrowser(r3), { ok: false, unavailable: true, kind: 'unavailable' })
})

test('KIT5 중앙 오류는 짧은 종류만(원문 0) — 예전 키 · 동의 · 사용자 · 범위 · 한도', async () => {
  const cases = [['key_superseded', 403], ['consent_required', 403], ['user_not_allowed', 403], ['not_found', 404], ['rate', 429], ['not_installed', 503]]
  for (const [code, status] of cases) {
    const g = createGrowthConnect({ ...base, fetch: async () => err(code, status) })
    const r = await g.forViewer({ companyId: 'c', userId: 'u', role: 'representative' }).setState('i1', 'interested')
    assert.equal(r.kind, code)
    assert.ok(!JSON.stringify(r).includes('원문'))
  }
  const odd = createGrowthConnect({ ...base, fetch: async () => err('weird_internal_code', 403) })
  assert.equal((await odd.forViewer({ companyId: 'c', userId: 'u', role: 'representative' }).items()).kind, 'not_allowed')
  for (const [code, status] of [['bad_json', 400], ['too_large', 413], ['unknown_op', 404], ['method', 405]]) {
    const g = createGrowthConnect({ ...base, fetch: async () => err(code, status) })
    assert.equal((await g.forViewer({ companyId: 'c', userId: 'u', role: 'representative' }).items()).kind, 'bad_input')
  }
})

test('KIT6 설정 없음 · 키 모양 틀림 · http 주소(로컬 밖) — 부르지 않고 not_configured', async () => {
  const { f, calls } = fake(() => ok({}))
  for (const o of [{ ...base, apiKey: '' }, { ...base, apiKey: 'sk_live_x' }, { ...base, baseUrl: 'http://growth.example.test' }, { ...base, baseUrl: '' },
                   { ...base, userRefSecret: '' }, { ...base, userRefSecret: 'short' }, { ...base, userRefSecret: undefined }]) {
    // 사람 표시 비밀값이 없거나 짧아도 예외를 던지지 않는다(AX 의 다른 기능은 그대로)
    const g = createGrowthConnect({ ...o, fetch: f })
    const r = await g.forViewer({ companyId: 'c', userId: 'u', role: 'representative' }).items()
    assert.equal(r.kind, 'not_configured')
    assert.equal(calls.length, 0)
    // 처음 연결은 설치 키 없이 부르는 길 — 주소 · 사람 표시 비밀값이 틀렸을 때만 부르지 않는다(예외 0)
    const ex = await g.exchange({ linkToken: `gxl_${'1'.repeat(40)}`, representative: { companyId: 'c', userId: 'u', role: 'representative' } })
    if (o.userRefSecret !== base.userRefSecret || o.baseUrl !== base.baseUrl) assert.equal(ex.kind, 'not_configured')
    calls.length = 0
  }
})

test('KIT7 상담 — 같은 사람 · 같은 요청 번호 = 같은 중앙 번호 · 다른 사람은 같은 번호여도 겹치지 않음 · 없으면 새 번호 · 초대 · 거두기는 같은 회사로 고정', async () => {
  const { f, calls } = fake(() => ok({ id: 'c1', status: 'received', created: true }, 201))
  const g = createGrowthConnect({ ...base, fetch: f })
  const me = g.forViewer({ companyId: 'c1', userId: 'u1', role: 'representative' })
  const other = g.forViewer({ companyId: 'c1', userId: 'u9', role: 'growth_manager' })
  await me.consult({ topics: ['grant'], message: 'm', idempotencyKey: 'fixed-000001' })
  await me.consult({ topics: ['grant'], message: 'm', idempotencyKey: 'fixed-000001' })
  await other.consult({ topics: ['grant'], message: 'm', idempotencyKey: 'fixed-000001' })
  await me.consult({ topics: ['grant'], message: 'm' })
  await me.consult({ topics: ['grant'], message: 'm', idempotencyKey: 'bad key with spaces' })
  await me.invite('u2')
  await me.revokeUser('u2')
  const bodies = calls.map((c) => JSON.parse(c.init.body))
  const CENTRAL_IDEM = /^[A-Za-z0-9:_-]{8,80}$/
  for (const b of bodies.slice(0, 5)) assert.match(b.idempotencyKey, CENTRAL_IDEM)
  assert.equal(bodies[0].idempotencyKey, bodies[1].idempotencyKey)
  assert.notEqual(bodies[0].idempotencyKey, bodies[2].idempotencyKey)
  assert.notEqual(bodies[3].idempotencyKey, bodies[0].idempotencyKey)
  assert.ok(!bodies[0].idempotencyKey.includes('fixed-000001'))
  assert.deepEqual(bodies[5], { action: 'invite', targetUserRef: userRefFor(SECRET, 'c1', 'u2') })
  assert.deepEqual(bodies[6], { action: 'revoke', targetUserRef: userRefFor(SECRET, 'c1', 'u2') })
  // 모든 요청에 요청 번호 헤더(중앙 모양 8~60 · 글자 · 숫자 · '-')
  for (const c of calls) assert.match(c.init.headers['X-Request-Id'], /^[A-Za-z0-9-]{8,60}$/)
})

test('KIT12 브라우저 모양 — 키 바꾸기 새 키 · 담당자 목록의 사람 표시 · 연결 번호가 화면으로 가지 않음 · 새 키는 서버 코드에만(apiKey)', async () => {
  const NEWKEY = `gxk_${'c'.repeat(64)}`
  const { f } = fake((url) => /op=rotate-key/.test(url)
    ? ok({ api_key: NEWKEY, expires_at: '2027-12-01', old_key_valid_until: '2026-12-01T01:00:00Z' })
    : ok({ users: [{ user_ref: 'u-' + 'd'.repeat(40), role: 'growth_manager', status: 'active' }], installation_id: 'inst-9', nested: { api_key: NEWKEY, keep: 1, other: NEWKEY } }))
  const me = createGrowthConnect({ ...base, fetch: f }).forViewer({ companyId: 'c1', userId: 'u1', role: 'representative' })
  const rot = await me.rotateKey()
  assert.equal(rot.apiKey, NEWKEY)
  assert.equal(rot.data.api_key, undefined)
  const b1 = JSON.stringify(forBrowser(rot))
  const b2 = JSON.stringify(forBrowser(await me.users()))
  for (const b of [b1, b2]) assert.ok(!b.includes('gxk_') && !b.includes('user_ref') && !b.includes('installation_id') && !b.includes('u-dddd'), b)
  assert.ok(b2.includes('growth_manager') && b2.includes('"keep":1'))
  // 빈 대상 번호 — 예외 없이 bad_input · 중앙 0
  assert.deepEqual(await me.invite(''), { ok: false, kind: 'bad_input' })
  assert.deepEqual(await me.revokeUser(null), { ok: false, kind: 'bad_input' })
})

test('KIT9 처음 연결(exchange) — 설치 키 없이 · 대표만 · 범위 거름 · 받은 키는 서버 코드에만(브라우저 모양으로 안 감)', async () => {
  const NEWKEY = `gxk_${'b'.repeat(64)}`
  const { f, calls } = fake(() => ok({ installation_id: 'inst-1', api_key: NEWKEY, env: 'live', scopes: ['growth_items'], user: { role: 'representative' } }))
  const g = createGrowthConnect({ ...base, apiKey: '', fetch: f })
  const rep = { companyId: 'c1', userId: 'u1', role: 'representative' }
  assert.deepEqual(await g.exchange({ linkToken: 'nope', representative: rep }), { ok: false, kind: 'bad_input' })
  assert.deepEqual(await g.exchange({ linkToken: `gxl_${'1'.repeat(40)}`, representative: { ...rep, role: 'growth_manager' } }), { ok: false, kind: 'not_allowed' })
  assert.deepEqual(await g.exchange({ linkToken: `gxl_${'1'.repeat(40)}`, representative: rep, consentScopes: ['admin'] }), { ok: false, kind: 'bad_input' })
  assert.equal(calls.length, 0)
  const r = await g.exchange({ linkToken: `gxl_${'1'.repeat(40)}`, representative: rep, consentScopes: ['growth_items', 'admin', 'growth_items'] })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.headers.Authorization, undefined)
  const body = JSON.parse(calls[0].init.body)
  assert.deepEqual(body.consentScopes, ['growth_items'])
  assert.equal(body.userRef, userRefFor(SECRET, 'c1', 'u1'))
  assert.equal(body.consentVersion, 'gc-2026-11-30')
  assert.deepEqual(r, { ok: true, apiKey: NEWKEY, installationId: 'inst-1', scopes: ['growth_items'] })
  assert.ok(!JSON.stringify(forBrowser({ ok: false, kind: 'x' })).includes('gxk_'))
})

test('KIT10 서버 측 권한 확인 — 로그인 없음 · 소속 아님 · 멈춘 소속 · 여러 회사인데 안 고름 · DB 오류 → null(중앙 0) / 역할은 두 가지로만', async () => {
  const { resolveViewer } = await import('../viewer.js')
  let looked = 0
  const db = async (uid) => {
    looked += 1
    if (uid === 'boom') throw new Error('db down')
    if (uid === 'multi') return [{ companyId: 'A', role: 'owner', active: true }, { companyId: 'B', role: 'staff', active: true }]
    if (uid === 'paused') return [{ companyId: 'A', role: 'owner', active: false }]
    if (uid === 'mgr') return [{ companyId: 'A', role: 'growth_manager', active: true }]
    return [{ companyId: 'A', role: 'staff', active: true }]
  }
  assert.equal(await resolveViewer({ sessionUserId: null, lookupMemberships: db }), null)
  assert.equal(await resolveViewer({ sessionUserId: '  ', lookupMemberships: db }), null)
  assert.equal(looked, 0)
  assert.equal(await resolveViewer({ sessionUserId: 'boom', lookupMemberships: db }), null)
  assert.equal(await resolveViewer({ sessionUserId: 'paused', lookupMemberships: db }), null)
  assert.equal(await resolveViewer({ sessionUserId: 'multi', lookupMemberships: db }), null)
  assert.equal(await resolveViewer({ sessionUserId: 'multi', requestedCompanyId: 'Z', lookupMemberships: db }), null)
  assert.deepEqual(await resolveViewer({ sessionUserId: 'multi', requestedCompanyId: 'A', lookupMemberships: db }), { userId: 'multi', companyId: 'A', role: 'representative' })
  assert.deepEqual(await resolveViewer({ sessionUserId: 'multi', requestedCompanyId: 'B', lookupMemberships: db }), { userId: 'multi', companyId: 'B', role: 'other' })
  assert.deepEqual(await resolveViewer({ sessionUserId: 'mgr', lookupMemberships: db }), { userId: 'mgr', companyId: 'A', role: 'growth_manager' })
  const staff = await resolveViewer({ sessionUserId: 'someone', lookupMemberships: db })
  assert.equal(staff.role, 'other')
  // 'other' 는 어댑터가 중앙을 부르지 않는다
  const { f, calls } = fake(() => ok({}))
  assert.equal(createGrowthConnect({ ...base, fetch: f }).forViewer(staff).allowed, false)
  assert.equal(calls.length, 0)
})

test('KIT11 예시 파일 — 브라우저 값(요청 몸의 userId · role)을 사람 확인에 쓰지 않음 · 문법 확인', () => {
  for (const p of ['../express-example.js', '../next-route-example.js']) {
    const src = readFileSync(new URL(p, import.meta.url), 'utf8')
    assert.ok(!/body\??\.(userId|role|companyId)/.test(src), `${p}: 요청 몸의 사람 칸을 읽음`)
    assert.ok(!/query\??\.(userId|role|companyId)/.test(src), `${p}: 쿼리의 사람 칸을 읽음`)
    assert.ok(/resolveViewer\(/.test(src), `${p}: 서버 측 권한 확인을 거치지 않음`)
    assert.ok(!/NEXT_PUBLIC_|VITE_/.test(src), `${p}: 브라우저로 새는 환경변수 이름`)
  }
  // 바꾸는 요청은 이 AX 화면에서 온 JSON 만(CSRF) — Express 예시
  const ex = readFileSync(new URL('../express-example.js', import.meta.url), 'utf8')
  assert.ok(/req\.get\('Origin'\)/.test(ex) && /req\.is\('application\/json'\)/.test(ex), 'Express 예시: Origin · JSON 확인 없음')
})

test('KIT8 공개 문서 · 예시 — 내부 기준 · 평가 · 비밀값 · 다른 고객 이름 0', () => {
  const files = ['../README.md', '../growthConnect.js', '../viewer.js', '../express-example.js', '../next-route-example.js'].map((p) => readFileSync(new URL(p, import.meta.url), 'utf8'))
  const all = files.join('\n')
  const banned = [/service_role/i, /sb_secret_/, /eyJ[A-Za-z0-9_-]{20,}/, /gxk_[0-9a-f]{64}/, /BIZINFO/i, /practice_params|kodit_general|credit_warn|적합도 점수|가능성 점수|승인 가능성/, /GROWTH_(MASTER|DATA|FIRST|OPS)/, /한별강화|비원미래|GM코리아|KPJK/i]
  for (const re of banned) assert.ok(!re.test(all), `금지 글: ${re}`)
})

test('KIT13 여러 회사가 쓰는 AX — 회사마다 자기 키로만 · 같은 사람도 회사마다 다른 표시 · 키 없는 회사는 부르지 않음 · 다른 회사 키로 대신하지 않음', async () => {
  const KA = `gxk_${'a'.repeat(64)}`
  const KB = `gxk_${'b'.repeat(64)}`
  const store = { 'co-A': KA, 'co-B': KB }
  const { f, calls } = fake(() => ok({ items: [] }))
  const multi = createGrowthConnectForCompanies({ baseUrl: base.baseUrl, userRefSecret: SECRET, fetch: f, keyFor: async (c) => store[c] ?? null })
  const a = await multi.forViewer({ companyId: 'co-A', userId: 'u1', role: 'representative' })
  const b = await multi.forViewer({ companyId: 'co-B', userId: 'u1', role: 'representative' })
  await a.items()
  await b.items()
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${KA}`)
  assert.equal(calls[1].init.headers.Authorization, `Bearer ${KB}`)
  assert.notEqual(calls[0].init.headers['X-Growth-User'], calls[1].init.headers['X-Growth-User'])
  const c = await multi.forViewer({ companyId: 'co-C', userId: 'u1', role: 'representative' })
  assert.deepEqual(await c.items(), { ok: false, kind: 'not_configured' })
  const staff = await multi.forViewer({ companyId: 'co-A', userId: 'u2', role: 'staff' })
  assert.deepEqual(await staff.items(), { ok: false, kind: 'not_allowed' })
  const broken = createGrowthConnectForCompanies({ baseUrl: base.baseUrl, userRefSecret: SECRET, fetch: f, keyFor: async () => { throw new Error('vault down') } })
  assert.deepEqual(await (await broken.forViewer({ companyId: 'co-A', userId: 'u1', role: 'representative' })).items(), { ok: false, kind: 'not_configured' })
  assert.equal(calls.length, 2)
})
