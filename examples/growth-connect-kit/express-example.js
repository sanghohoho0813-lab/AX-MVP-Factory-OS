/**
 * Express 예시 — 고객사 AX 서버에 '성장관리' 경로를 붙이는 모양(실제 고객사 저장소에 그대로 넣지 말고, 그 AX 의 로그인 · DB 에 맞게 고친다).
 *
 *  브라우저 → (AX 로그인 쿠키) → 이 서버 /api/growth/* → (설치 키 + 가린 사용자 표시) → 미래AI랩 중앙
 *  - 브라우저는 중앙 주소 · 설치 키 · 사용자 표시를 모른다.
 *  - 누가 · 어느 회사 · 어떤 역할인지는 이 서버의 세션(sessionUserId)과 이 AX 의 DB(lookupMemberships)로만 정한다.
 *    요청 몸 · 쿼리의 userId · role 은 읽지 않는다. 회사를 고르는 칸(X-Company)은 '고르기' 일 뿐 — 소속 목록 안에 있을 때만 쓴다.
 *  - 중앙이 꺼져도 AX 화면은 그대로 — 성장관리 칸만 '잠시 뒤 다시' 를 보인다(unavailable).
 */
import express from 'express'
import { createGrowthConnect, forBrowser } from './growthConnect.js'
import { resolveViewer } from './viewer.js'

const growth = createGrowthConnect({
  baseUrl: process.env.GROWTH_CONNECT_URL, // 예: https://(미래AI랩 운영 OS 주소)
  apiKey: process.env.GROWTH_CONNECT_KEY, // gxk_… — 이 서버 환경변수에만
  userRefSecret: process.env.GROWTH_USER_REF_SECRET, // 24자 이상 임의 값 — 이 서버에만
  timeoutMs: 4000,
})

/** 이 AX 의 DB 에서 소속 · 역할 읽기(자리) — 실제 AX 의 표로 바꾼다 */
async function lookupMemberships(/* userId */) {
  // 예: select company_id as "companyId", role, (status = 'active') as active from memberships where user_id = $1
  return []
}

async function viewerOf(req) {
  return resolveViewer({
    sessionUserId: req.session?.user?.id ?? null, // 이 서버가 확인한 로그인만(express-session · 서명한 쿠키)
    requestedCompanyId: req.get('X-Company') ?? null, // 화면이 고른 회사 — 소속 목록 안에 있을 때만 쓰인다
    lookupMemberships,
  })
}

/** 이 AX 의 화면 주소(자리) — 다른 사이트에서 몰래 보낸 요청(CSRF)을 막는 데 쓴다 */
const APP_ORIGIN = process.env.AX_APP_ORIGIN // 예: https://ax.example.com

export const growthRouter = express.Router()
growthRouter.use(express.json({ limit: '8kb' }))

/**
 * 바꾸는 요청(POST)은 이 AX 화면에서 온 JSON 만 — 다른 사이트의 폼 전송 · 이미지 요청으로 동의 · 초대가 몰래 적히지 않게.
 * (쿠키 SameSite=Lax · Strict 와 함께 쓴다. CSRF 토큰을 이미 쓰는 AX 라면 그 검사로 바꿔도 된다.)
 */
growthRouter.use((req, res, next) => {
  if (req.method === 'GET') return next()
  const origin = req.get('Origin')
  if (!APP_ORIGIN || origin !== APP_ORIGIN || !req.is('application/json')) return res.status(403).json({ ok: false })
  next()
})

/** 모든 성장관리 경로 앞 — 로그인 · 소속이 확인되지 않으면 401(중앙을 부르지 않는다) · 어떤 오류도 AX 를 멈추지 않게 */
growthRouter.use(async (req, res, next) => {
  try {
    const v = await viewerOf(req)
    if (!v) return res.status(401).json({ ok: false })
    req.growth = growth.forViewer(v) // 직원 · 고객 계정이면 allowed=false → 모든 호출이 not_allowed(중앙 0)
    next()
  } catch {
    res.status(200).json({ ok: false, unavailable: true, kind: 'unavailable' })
  }
})

growthRouter.get('/items', async (req, res) => {
  res.json(forBrowser(await req.growth.items({ includeHidden: req.query.hidden === '1' })))
})
growthRouter.post('/items/:id/state', async (req, res) => {
  res.json(forBrowser(await req.growth.setState(req.params.id, String(req.body?.state ?? ''), req.body?.snoozeDays)))
})
growthRouter.post('/services/:sid', async (req, res) => {
  res.json(forBrowser(await req.growth.servicePref(req.params.sid, String(req.body?.state ?? ''), req.body?.snoozeDays)))
})
growthRouter.post('/seen', async (req, res) => {
  res.json(forBrowser(await req.growth.seen(req.body?.itemIds)))
})
growthRouter.post('/consult', async (req, res) => {
  // 같은 버튼을 두 번 눌러도 한 건 — 화면이 만든 요청 번호(requestId)를 넘기면 어댑터가 사람마다 묶은 중앙 번호로 바꾼다
  res.json(forBrowser(await req.growth.consult({ topics: req.body?.topics, message: String(req.body?.message ?? '').slice(0, 1000), itemId: req.body?.itemId, idempotencyKey: req.body?.requestId })))
})
growthRouter.get('/consults', async (req, res) => {
  res.json(forBrowser(await req.growth.consults()))
})
/** 담당자 초대 · 거두기(대표만 — 중앙도 대표만 받는다) · 대상은 이 AX 의 사용자 번호(같은 회사로 고정) */
growthRouter.post('/managers/:uid/invite', async (req, res) => {
  res.json(forBrowser(await req.growth.invite(req.params.uid)))
})
growthRouter.post('/managers/:uid/revoke', async (req, res) => {
  res.json(forBrowser(await req.growth.revokeUser(req.params.uid)))
})
/** 담당자 본인 동의(동의 화면에서 [동의] 를 누른 뒤에만) */
growthRouter.post('/consent', async (req, res) => {
  res.json(forBrowser(await req.growth.consent(Array.isArray(req.body?.scopes) ? req.body.scopes : undefined)))
})
