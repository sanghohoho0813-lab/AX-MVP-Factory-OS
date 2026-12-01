/**
 * Next.js(App Router) 예시 — app/api/growth/items/route.js 자리. 실제 고객사 저장소에 그대로 넣지 말고 그 AX 의 로그인 · DB 에 맞게 고친다.
 * 서버 경로(route handler)에서만 부른다 — 'use client' 파일 · 브라우저 번들에서 growthConnect.js 를 가져오지 않는다.
 */
import { createGrowthConnect, forBrowser } from './growthConnect.js'
import { resolveViewer } from './viewer.js'

const growth = createGrowthConnect({
  baseUrl: process.env.GROWTH_CONNECT_URL,
  apiKey: process.env.GROWTH_CONNECT_KEY,
  userRefSecret: process.env.GROWTH_USER_REF_SECRET,
})

/** 이 AX 의 서버 세션에서 사용자 번호(자리) — 예: auth() · getServerSession() · 서명한 쿠키. 확인 못 하면 null */
async function sessionUserId(/* request */) {
  return null
}
/** 이 AX 의 DB 에서 소속 · 역할(자리) */
async function lookupMemberships(/* userId */) {
  return []
}

export async function GET(request) {
  const v = await resolveViewer({ sessionUserId: await sessionUserId(request), requestedCompanyId: request.headers.get('x-company'), lookupMemberships })
  if (!v) return Response.json({ ok: false }, { status: 401 })
  const r = await growth.forViewer(v).items({ includeHidden: new URL(request.url).searchParams.get('hidden') === '1' })
  // 중앙이 꺼져도 200 + unavailable — 화면은 성장관리 칸만 '잠시 뒤 다시'
  return Response.json(forBrowser(r), { headers: { 'Cache-Control': 'no-store' } })
}
