/**
 * 이 서류가 누구 것인가 — 서류 칸 메모에 남긴 표시와 이름 견주기(D-476 · D-1083).
 * 서류를 읽는 규칙(foreignDoc)과 갈라 둔다 — 받았는지 세는 곳(늘 떠 있는 화면)이 가볍게 쓴다.
 */
const digits = (v: string) => v.replace(/\D/g, '')

/** 회사 이름 알맹이 — (주) · 주식회사 · 띄어쓰기를 뗀다 */
export function companyKey(name: string): string {
  return name
    .replace(/\(\s*주\s*\)|㈜|주식회사|\(\s*유\s*\)|유한회사/g, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

/** 문장부호까지 뗀 이름 */
export const nameKey = (name: string) => companyKey(name).replace(/[^가-힣a-z0-9]/g, '')

const STRANGER_MEMO = /다른 회사 이름\((.+?)\)이 적혀 있어요/
export const strangerMemo = (name: string) => `다른 회사 이름(${name})이 적혀 있어요`
const FOREIGN_MEMO = /다른 회사 서류 같아요 — 사업자등록번호 (\d{3}-\d{2}-\d{5})(?:\(([^()]*(?:\([^()]*\))?[^()]*)\))?/

/** 서류 칸 메모에 남긴 '다른 회사' 표시 읽기 — 없으면 null */
export function memoOwner(note: string): { name: string; no: string; /** 번호까지 확실히 다른가 */ sure: boolean } | null {
  const s = STRANGER_MEMO.exec(note)
  if (s) return { name: s[1], no: '', sure: false }
  const f = FOREIGN_MEMO.exec(note)
  return f ? { name: f[2] ?? '', no: f[1], sure: true } : null
}

/** 표시된 회사가 등록된 업체 가운데 딱 한 곳이면 그 업체(번호 먼저 · 다음은 이름 그대로) */
export function clientOfMemo<T extends { id: string; companyName: string; businessNumber: string; archivedAt: string | null }>(owner: { name: string; no: string }, clients: readonly T[], exceptId = ''): T | null {
  const live = clients.filter((c) => c.archivedAt === null && c.id !== exceptId)
  const no = digits(owner.no)
  const byNo = no.length === 10 ? live.filter((c) => digits(c.businessNumber) === no) : []
  if (byNo.length) return byNo.length === 1 ? byNo[0] : null
  const k = nameKey(owner.name)
  const byName = k.length >= 2 ? live.filter((c) => nameKey(c.companyName) === k && !(no.length === 10 && digits(c.businessNumber).length === 10)) : []
  return byName.length === 1 ? byName[0] : null
}

/** 다른 회사 서류로 표시해 둔 칸 — 이 업체가 '받은 서류' 로 세지 않는다(옮기거나 '이 업체 것이 맞아요' 하면 풀린다) */
export const notOurs = (note: string | undefined): boolean => !!note && memoOwner(note) !== null
