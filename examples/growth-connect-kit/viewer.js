/**
 * 서버 측 권한 확인(공통) — '누가 · 어느 회사 · 어떤 역할' 은 고객사 AX 서버가 정한다.
 *
 *  - 사람: 이 서버가 확인한 로그인(세션 · 서명한 토큰)의 사용자 번호만 쓴다. 요청 몸 · 쿼리 · 헤더의 userId 는 받지 않는다(이 함수에 그런 칸이 없다).
 *  - 회사: 화면이 회사를 골라 보낼 수는 있지만(requestedCompanyId) 이 서버 DB 의 소속 목록 안에 있고 살아 있을 때만 쓴다.
 *          고르지 않았는데 소속이 여럿이면 정하지 않는다(null) — 아무 회사나 고르지 않는다.
 *  - 역할: 이 AX 의 역할 이름을 중앙이 아는 두 가지(representative · growth_manager)로만 옮긴다. 나머지는 'other' — 중앙을 부르지 않는다.
 *  - DB 를 못 읽으면 null(중앙을 부르지 않음 · AX 의 다른 기능은 그대로).
 *
 * @param {{
 *   sessionUserId: string | null | undefined,
 *   requestedCompanyId?: string | null,
 *   lookupMemberships: (userId: string) => Promise<Array<{ companyId: string, role: string, active: boolean }>>,
 *   representativeRoles?: string[],
 *   managerRoles?: string[],
 * }} p
 * @returns {Promise<{ userId: string, companyId: string, role: 'representative' | 'growth_manager' | 'other' } | null>}
 */
export async function resolveViewer({ sessionUserId, requestedCompanyId = null, lookupMemberships, representativeRoles = ['representative', 'owner', 'ceo'], managerRoles = ['growth_manager'] }) {
  const userId = typeof sessionUserId === 'string' ? sessionUserId.trim() : ''
  if (!userId || typeof lookupMemberships !== 'function') return null
  let rows
  try {
    rows = await lookupMemberships(userId)
  } catch {
    return null
  }
  const live = (Array.isArray(rows) ? rows : []).filter((m) => m && m.active === true && typeof m.companyId === 'string' && m.companyId)
  let pick = null
  if (requestedCompanyId != null && requestedCompanyId !== '') {
    pick = live.find((m) => m.companyId === String(requestedCompanyId)) ?? null
  } else if (live.length === 1) {
    pick = live[0]
  }
  if (!pick) return null
  const r = String(pick.role ?? '')
  const role = representativeRoles.includes(r) ? 'representative' : managerRoles.includes(r) ? 'growth_manager' : 'other'
  return { userId, companyId: pick.companyId, role }
}
