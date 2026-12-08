/**
 * D-765 말로 업체 등록 — 고객 관리 등록 창이 주소(?new=1&name=…)에서 칸을 받는다. 가볍게(고객 관리 첫 화면 무게 0) 따로 둔다.
 */
/** 등록 창이 받을 칸(주소 값) — 모양이 맞는 것만 */
export function registerPrefill(search: string): { companyName: string; contactName: string; contactPhone: string; businessNumber: string } | null {
  const q = new URLSearchParams(search)
  if (q.get('new') !== '1') return null
  const name = (q.get('name') ?? '').slice(0, 60).trim()
  const ceo = (q.get('ceo') ?? '').slice(0, 20).trim()
  const phone = /^01\d-\d{3,4}-\d{4}$/.test(q.get('phone') ?? '') ? (q.get('phone') as string) : ''
  const bn = /^\d{3}-\d{2}-\d{5}$/.test(q.get('bn') ?? '') ? (q.get('bn') as string) : ''
  if (!name && !ceo && !phone && !bn) return null
  return { companyName: name, contactName: ceo, contactPhone: phone, businessNumber: bn }
}
