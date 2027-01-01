/**
 * 업체 기록 → 매칭 조건 (D-141). 계약 고객이든 잠재고객이든 같은 업체 기록 하나에서 읽는다.
 *
 *  - 주소 → 시·도 · 시·군·구, 설립일 → 만 업력, 직원 수 · 매출(사실 창고 → 영업 메모 순), 대표 생년월일 → 나이,
 *    대표 성별, 인증(사실 창고 '인증' · '연구소' 글 + 올린 인증서 — 만료는 빼고, D-308).
 *  - 후보(아직 확인 안 한 자료 속 값)는 쓰지 않는다 — 사실 창고 규칙과 같다(usableFactValue).
 *  - 없는 값은 비워 둔다 → 매칭에서 '확인 필요' 가 된다. 지어내지 않는다.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { CUSTOM_FACT_PREFIX, customFactEntries, usableFactValue, wonOf } from '../customerFacts'
import { ageFrom, yearsInBusiness } from '../clientOpsProfile'
import { certsFromText, exact, placeOf, type CertKey, type CompanyProfile } from './grantMatch'
import { profileFromQuery } from './grantText'

/**
 * D-308 인증 — 회사 정보 '보유 인증 · 연구소' 글 + 올린 인증서(사실 창고 cf:벤처기업 · cf:이노비즈 · cf:메인비즈 · cf:여성기업 ·
 * cf:기업부설연구소 · cf:연구개발전담부서). 올린 인증서에 적힌 '…까지' 가 지났으면 글에 있어도 뺀다(정책자금 가점 D-307 과 같은 규칙).
 * 예전에는 글만 읽어 벤처기업확인서를 올려도 '벤처기업 대상' 공고가 맞지 않았고, 만료된 인증도 그대로 셌다.
 */
export function credentialsOf(record: ClientOpsRecord, today: string): { certs: CertKey[]; known: boolean; expired: CertKey[] } {
  const lab = usableFactValue(record, 'researchLab').trim()
  const labText = lab && !/^(없음|아니오|아니요|미보유|해당\s*없음|-)$/.test(lab) ? (/전담/.test(lab) ? '연구개발전담' : '연구소') : ''
  const text = [usableFactValue(record, 'certifications'), labText].join(' ')
  const active: string[] = []
  const expired = new Set<CertKey>()
  // D-338 올린 인증서는 회사 정보 칸(customFields)에 — 칸 · 예전 기록(factValues 'cf:') 둘 다
  for (const [k, v] of customFactEntries(record)) {
    if (!k.startsWith(CUSTOM_FACT_PREFIX) || !String(v).trim()) continue
    const name = k.slice(CUSTOM_FACT_PREFIX.length)
    const keys = certsFromText(name)
    if (!keys.length) continue
    const until = /(\d{4}-\d{2}-\d{2})\s*까지/.exec(String(v))?.[1]
    if (until && until < today) keys.forEach((x) => expired.add(x))
    else active.push(name)
  }
  const fromActive = new Set(certsFromText(active.join(' ')))
  // 만료된 것은 글에 있어도 빼되, 같은 종류의 유효한 인증서가 따로 있으면 그대로
  const certs = [...new Set([...certsFromText(text), ...fromActive])].filter((c) => !expired.has(c) || fromActive.has(c))
  return { certs, known: text.trim() !== '' || active.length > 0 || expired.size > 0, expired: [...expired].filter((c) => !fromActive.has(c)) }
}

/**
 * D-557 아직 유효한 인증의 끝나는 날 — 올린 인증서(회사 정보 칸)에 적힌 '…까지'. 같은 인증이 여럿이면 가장 늦은 날.
 * 날짜가 없거나 이미 지난 것은 넣지 않는다(지난 것은 credentialsOf 의 expired).
 */
export function certExpiries(record: ClientOpsRecord, today: string): Partial<Record<CertKey, string>> {
  const out: Partial<Record<CertKey, string>> = {}
  for (const [k, v] of customFactEntries(record)) {
    if (!k.startsWith(CUSTOM_FACT_PREFIX) || !String(v).trim()) continue
    const keys = certsFromText(k.slice(CUSTOM_FACT_PREFIX.length))
    const until = /(\d{4}-\d{2}-\d{2})\s*까지/.exec(String(v))?.[1]
    if (!keys.length || !until || until < today) continue
    for (const c of keys) if (!out[c] || out[c]! < until) out[c] = until
  }
  return out
}

/** D-996 올린 인증서에 적힌 끝나는 날 — 지난 것까지(같은 인증이 여럿이면 가장 늦은 날). 말로 묻는 답이 '그 업무 전에 받은 예전 확인서인가' 를 가를 때 */
export function certLatestUntil(record: ClientOpsRecord): Partial<Record<CertKey, string>> {
  const out: Partial<Record<CertKey, string>> = {}
  for (const [k, v] of customFactEntries(record)) {
    if (!k.startsWith(CUSTOM_FACT_PREFIX) || !String(v).trim()) continue
    const keys = certsFromText(k.slice(CUSTOM_FACT_PREFIX.length))
    const until = /(\d{4}-\d{2}-\d{2})\s*까지/.exec(String(v))?.[1]
    if (!keys.length || !until) continue
    for (const c of keys) if (!out[c] || out[c]! < until) out[c] = until
  }
  return out
}

/** '12명' · '12' · '약 12명(대표 포함)' → 12 */
export function countOf(text: string): number | null {
  const m = /(\d[\d,]*)/.exec(text ?? '')
  if (!m) return null
  const n = Number(m[1].replace(/,/g, ''))
  return Number.isFinite(n) ? n : null
}

/** D-1003 만 업력이 full + 1 이 되는 첫날 — 설립일과 같은 달 · 날(2/29 는 평년 3/1)을 보고 같은 셈(yearsInBusiness)으로 확인 */
function nextYearOn(establishedAt: string, today: string, full: number): { yearsNextOn?: string } {
  // '2020-01-10' · '2020.01.10' · '20200110' · 앞뒤 빈칸(yearsInBusiness 가 읽는 꼴)
  const m = /^(\d{4})\D?(\d{1,2})\D?(\d{1,2})/.exec((establishedAt ?? '').trim())
  if (!m) return {}
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const guess = new Date(Date.UTC(Number(m[1]) + full + 1, Number(m[2]) - 1, Number(m[3])))
  for (let i = -2; i <= 2; i++) {
    const d = new Date(guess.getTime() + i * 86_400_000)
    const prev = new Date(d.getTime() - 86_400_000)
    if (yearsInBusiness(establishedAt, iso(d))?.fullYears === full + 1 && yearsInBusiness(establishedAt, iso(prev))?.fullYears === full) return iso(d) > today ? { yearsNextOn: iso(d) } : {}
  }
  return {}
}

export function profileOfRecord(record: ClientOpsRecord, today: string): CompanyProfile {
  const { sido, city, sidoAlt } = placeOf(record.businessAddress ?? '')
  const industry = [record.industry, record.businessCategory, record.businessItem].map((s) => (s ?? '').trim()).filter(Boolean).join(' · ')
  const yrs = record.establishedAt ? yearsInBusiness(record.establishedAt, today) : null
  const emp = countOf(record.employeeCount ?? '')
  const revWon = wonOf(usableFactValue(record, 'revenue'))
  const revM = revWon !== null ? Math.round(revWon / 1_000_000) : typeof record.sales?.revenueM === 'number' ? record.sales.revenueM : null
  const age = record.representativeBirth ? ageFrom(record.representativeBirth, today) : typeof record.sales?.ceoAge === 'number' ? record.sales.ceoAge : null
  const cred = credentialsOf(record, today)
  const out: CompanyProfile = {
    name: record.companyName,
    sido,
    ...(sidoAlt ? { sidoAlt } : {}),
    city,
    industry,
    years: yrs ? exact(yrs.fullYears) : null,
    ...(yrs ? nextYearOn(record.establishedAt, today, yrs.fullYears) : {}),
    employees: emp !== null ? exact(emp) : null,
    revenueM: revM !== null && revM >= 0 ? exact(revM) : null,
    ceoAge: age !== null ? exact(age) : null,
    female: record.representativeGender === 'female' ? true : record.representativeGender === 'male' ? false : null,
    certs: cred.certs,
    certsKnown: cred.known,
  }
  // 지원사업 찾기에서 가망고객이 고른 구간 — 업체 기록에 정확한 값이 없을 때만 쓴다
  const q = record.sales?.grantQuery
  if (q) {
    const g = profileFromQuery(q)
    if (!out.sido && g.sido) {
      out.sido = g.sido
      out.city = g.city
    }
    if (!out.industry) out.industry = g.industry
    out.years ??= g.years
    out.employees ??= g.employees
    out.revenueM ??= g.revenueM
    out.ceoAge ??= g.ceoAge
    out.female ??= g.female
    if (!out.certsKnown && g.certsKnown) {
      out.certs = g.certs
      out.certsKnown = true
    }
  }
  return out
}

/** 매칭에 쓰는 업체 정보 중 비어 있는 것 — '이것만 적으면 더 정확해요' */
export function missingForMatch(p: CompanyProfile): string[] {
  const out: string[] = []
  if (!p.sido) out.push('회사 주소')
  if (!p.industry) out.push('업종')
  if (!p.years) out.push('설립일')
  if (!p.employees) out.push('직원 수')
  if (!p.revenueM) out.push('매출')
  return out
}

/** "경기 파주시 · 제조업 · 업력 3년" — 문구 · 머리줄 */
export function profileLine(p: CompanyProfile): string {
  return [
    [p.sido, p.city].filter(Boolean).join(' '),
    p.industry.split(' · ')[0]?.slice(0, 14) ?? '',
    p.years ? (p.years.lo === p.years.hi ? `업력 ${p.years.lo}년` : '') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
