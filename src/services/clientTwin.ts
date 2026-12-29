/**
 * D-1018 같은 분의 다른 기록 찾기 — 읽기만(모으는 것은 clientGather). 오늘 화면 · 안내 문구가 같이 쓰는 가벼운 파일.
 */
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { companyKey } from './clientMatch'
import { cameByLink } from './leftWords'

export const phoneDigits = (v: string | undefined) => (v ?? '').replace(/\D/g, '').replace(/^82/, '0')
const bizOf = (r: Pick<ClientOpsRecord, 'businessNumber'>) => {
  const d = phoneDigits(r.businessNumber)
  return d.length === 10 ? d : ''
}
/** [다른 업체예요] 라고 답한 것 — 업체 기록 decided 에 이 이름으로 남는다 */
export const twinKey = (otherId: string) => `twin:${otherId}`
const said = (a: ClientOpsRecord, b: ClientOpsRecord) => a.decided?.[twinKey(b.id)]?.a === 'no' || b.decided?.[twinKey(a.id)]?.a === 'no'

/** 이름을 회사가 아니라 사람으로 적은 기록(신청 링크에 회사 이름을 안 적은 분) */
const byPerson = (r: ClientOpsRecord) => [r.contactName, r.representativeName].some((n) => n.trim() && n.replace(/\s+/g, '') === r.companyName.replace(/\s+/g, ''))

/**
 * 같은 분의 다른 기록 — 보관하지 않은 것만.
 * 사업자등록번호가 같거나 / 회사 이름이 같거나(번호가 서로 다르지 않을 때) / 연락처가 같고 한쪽이 사람 이름 · 신청 링크로 들어온 기록일 때.
 * 한 대표가 회사 둘을 하는 경우가 흔하다 — 이름도 번호도 다른 두 회사는 연락처가 같아도 같은 업체라고 하지 않는다.
 */
export function twinsOf(record: ClientOpsRecord, all: readonly ClientOpsRecord[]): ClientOpsRecord[] {
  if (record.archivedAt) return []
  const biz = bizOf(record)
  const key = companyKey(record.companyName)
  const phone = phoneDigits(record.contactPhone)
  const others = all.filter((c) => c.id !== record.id && !c.archivedAt && !said(record, c))
  // 또렷한 것부터 — 사업자등록번호 → 회사 이름 → 연락처. 앞에서 찾으면 뒤는 보지 않는다
  const byBiz = biz ? others.filter((c) => bizOf(c) === biz) : []
  if (byBiz.length) return byBiz
  const open = others.filter((c) => !(biz && bizOf(c) && bizOf(c) !== biz))
  const byName = key ? open.filter((c) => companyKey(c.companyName) === key) : []
  if (byName.length) return byName
  return phone.length >= 9 ? open.filter((c) => phoneDigits(c.contactPhone) === phone && [record, c].some((x) => byPerson(x) || (cameByLink(x) && contractStageOf(x.status) === 'pre'))) : []
}
/** 하나만 — 알림 한 줄에 쓴다 */
export const twinOf = (record: ClientOpsRecord, all: readonly ClientOpsRecord[]): ClientOpsRecord | null => twinsOf(record, all)[0] ?? null
