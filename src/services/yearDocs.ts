/**
 * D-1082 해마다 새 서류 받기 — 계약 고객의 '지난해 숫자' 를 한 분씩 부탁한다.
 *
 * 해가 바뀌면 적어 둔 직원 수 · 매출은 한 해 묵은 것이 된다. 새 숫자가 있어야 올해 맞는 제도가 다시 보이는데,
 * 예전에는 업체를 하나씩 열어 무엇이 오래됐는지 보고 문구를 만들어야 해서 대개 그냥 지나갔다.
 *
 *  - 무엇을: 업체마다 지난해 것이 없는 서류만 — 가입자 명부(직원이 있는 곳) · 부가세 과세표준증명 · 재무제표(법인 4월부터) · 소득금액증명(개인 7월부터)
 *    D-1101 신고 전에 세무사께 전할 글을 보낸 곳은 신고서도 — 말씀드린 공제가 들어갔는지 다시 본다
 *    이미 받은 것 · 부탁해 두고 기다리는 것은 뺀다. 올해 세운 회사에는 지난해 숫자가 없다.
 *  - 언제: 1월 18일(부가세 신고 무렵) · 4월 5일(법인세 신고 뒤) · 7월 5일(종합소득세 신고 뒤) — 오늘 화면에는 다섯 주쯤, 말로는 아무 때나
 *    떼는 날은 공식 안내를 따른다: 과세표준증명은 신고가 처리된 기간만 나오고, 종합소득세 신고자용 소득금액증명은 7월 1일부터.
 *  - 글: 서류 이름 · 어디서 떼는지 · 언제까지. 판정 · 금액 · '받을 수 있다' 는 말은 쓰지 않는다.
 *  - 남기기: 서류함 '요청한 서류'(docRequests) 그대로 — 받으면 줄어들고, 날이 지나면 오늘 '보낼 안내' 가 다시 부탁할 때를 알린다. 새 표 · 새 칸 0.
 * 규칙 글(AI 아님) · 순수 함수.
 */
import { businessTypeOf, employeeCountOf } from '../tools/shared/clientPrefill'
import { contractStageOf, type ClientOpsRecord, type DocRequest } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { documentStatus } from './clientOpsAlerts'
import { allDocumentMetas } from './clientOpsDocuments'
import { customFactEntries, customFactValue, readFact } from './customerFacts'
import { customerWho } from './customerWho'
import { awaitedNames, newDocRequest, requestProgress, requestSentText, slotsFor, withDocRequest } from './docRequests'
import { GREET_WORD } from './greetMark'
import type { GreetRow, GreetSeason } from './greeting'
import { leftAs } from './leftClient'
import { uploadHintLines } from './uploadHint'
import { settleMonthOf } from './fiscalMonth'
import { reliefYearsOf } from './taxReturnDoc'
import { looksVatFree } from './yearDates'
import { closed } from './taxInvoice'

export interface YearDoc {
  id: 'roster' | 'vat' | 'exempt' | 'fs' | 'income' | 'sme' | 'return'
  /** 서류함 칸과 짝을 맞추는 이름 */
  label: string
  /** '2026년 12월 말 기준' */
  of: string
  where: string
}

const addDays = (ymd: string, n: number): string => {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 지금 · 다음에 부탁할 때 — id 는 그 업체 요청 기록의 열쇠도 된다(한 철에 한 번) */
export function docSeason(today: string): GreetSeason {
  const y = today.slice(0, 4)
  const md = today.slice(5)
  const [part, from, until] = md < '04-01' ? ['a', '01-18', '02-26'] : md < '07-01' ? ['b', '04-05', '05-14'] : ['c', '07-05', '08-13']
  return { kind: 'docs', id: `ydocs:${y}-${part}`, word: GREET_WORD.docs, from: `${y}-${from}`, until: `${y}-${until}`, day: `${y}-${from}`, back: '' }
}

/** 이 이름의 서류가 그날 뒤에 들어왔나(발급일 · 올린 날) */
function cameSince(record: ClientOpsRecord, label: string, since: string): boolean {
  return slotsFor(record, label).some((k) => {
    const st = record.documents[k]
    return !!st?.received && ((st.issuedAt ?? '') >= since || (st.uploadedAt ?? '').slice(0, 10) >= since)
  })
}
const everHad = (record: ClientOpsRecord, label: string): boolean => slotsFor(record, label).some((k) => record.documents[k]?.received)

/** 부가세를 내는 곳인가 — 받은 서류의 자취로만(면세사업자 서류 · 부가세 증명 · 부가세 신고서). 둘 다 아니면 모른다 */
export function vatTraceOf(record: ClientOpsRecord): { exempt: boolean; seen: boolean } {
  const source = readFact(record, 'revenue')?.source
  return {
    exempt: source === 'siteReport' || everHad(record, '면세사업자 수입금액증명') || everHad(record, '사업장현황신고서'),
    seen: source === 'vatCertificate' || everHad(record, '부가가치세 과세표준증명') || !!customFactValue(record, '부가세 신고 매출'),
  }
}
const workOf = (r: ClientOpsRecord): string => [r.industry, r.businessCategory, r.businessItem].filter(Boolean).join(' ')
/** 부가세를 안 내는 곳으로 보나 — 자취가 먼저, 없으면 업종 글로(1년 일정표와 같은 읽기). 이런 곳은 부가세 과세표준증명을 뗄 수 없다 */
export function vatFreeOf(record: ClientOpsRecord): boolean {
  const trace = vatTraceOf(record)
  return !trace.seen && (trace.exempt || looksVatFree(workOf(record)))
}

/** 가장 최근에 신고를 마친 결산 — 결산월을 모르면 12월 결산으로 본다 */
function lastClosing(record: ClientOpsRecord, today: string): { /** 결산한 해 */ year: number; month: number; /** 신고한 날 다음 날 */ readyOn: string } {
  const month = settleMonthOf(record) ?? 12
  const end = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  let year = Number(today.slice(0, 4))
  while (addDays(end(year, month + 3), 1) > today) year -= 1
  return { year, month, readyOn: addDays(end(year, month + 3), 1) }
}

/** 지난해 것이 없는 서류 — 부탁해 두고 기다리는 것은 뺀다 */
export function yearDocsOf(record: ClientOpsRecord, today: string): YearDoc[] {
  const y = Number(today.slice(0, 4))
  const last = y - 1
  const md = today.slice(5)
  const founded = Number(/^\d{4}/.exec(readFact(record, 'establishedAt')?.value ?? '')?.[0] ?? 0)
  if (founded >= y) return []
  // 해가 거의 다 간 뒤에는 새로 부탁하지 않는다 — 곧 그다음 해 것을 받는다
  if (md >= '11-01') return []
  const corp = businessTypeOf(record) === 'corporation'
  const yearOf = (key: string): number => {
    const f = readFact(record, key)
    return f && f.status !== 'missing' && f.status !== 'estimated' ? Number(/^\d{4}/.exec(f.asOf)?.[0] ?? 0) : 0
  }
  const sales = yearOf('revenue')
  const profit = yearOf('netIncome')
  const out: YearDoc[] = []
  const add = (d: YearDoc) => out.push(d)

  const staff = readFact(record, 'employeeCount')
  const count = staff?.value ? employeeCountOf(staff.value) : null
  // 사람이 적은 직원 수가 새것이어도 명부는 따로다(누가 · 언제 들어왔는지)
  const rosterFresh = (staff?.source === 'payrollRoster' && staff.asOf >= `${last}-12-20`) || cameSince(record, '가입자 명부', `${last}-12-20`)
  if (!rosterFresh && ((count ?? 0) > 0 || everHad(record, '가입자 명부')))
    add({ id: 'roster', label: '4대보험 사업장 가입자 명부', of: md < '04-01' ? `${last}년 12월 말 기준` : '최근 것', where: '4대사회보험 정보연계센터(4insure.or.kr)에서 출력 · 회사 급여 담당자나 세무사 사무실에 말씀하셔도 됩니다' })

  const free = vatFreeOf(record)
  if (sales < last && (corp ? md < '04-01' : md < '07-01')) {
    const late = md < '02-15'
    // 부가세를 안 내는 법인은 이 철에 뗄 매출 서류가 없다 — 결산서로 받는다
    if (free && corp) {
      // 아무것도 부탁하지 않는다
    } else if (free) {
      if (!cameSince(record, '면세사업자 수입금액증명', `${y}-02-01`) && !cameSince(record, '사업장현황신고서', `${y}-01-02`))
        add({ id: 'exempt', label: '면세사업자 수입금액증명', of: `${last}년`, where: late ? '홈택스에서 발급 · 2월 10일 사업장현황신고를 마치신 뒤에 떼실 수 있어요' : '홈택스에서 발급' })
    } else if (!cameSince(record, '부가가치세 과세표준증명', `${y}-02-01`))
      add({ id: 'vat', label: '부가가치세 과세표준증명', of: `${last}년 1월 ~ 12월`, where: late ? '홈택스에서 발급 · 1월 부가세 신고가 처리된 뒤(보통 2월)에 떼실 수 있어요' : '홈택스에서 발급' })
  }

  // 매출은 부가세 증명으로 알아도 이익 · 자산은 결산서가 있어야 안다
  const closed = lastClosing(record, today)
  const closing = `${closed.year}년 ${closed.month === 12 ? '' : `${closed.month}월 `}결산`
  // 신고를 마친 지 일곱 달 안에만(그 뒤로는 다음 결산이 가깝다) · 그 결산 때 이미 있던 회사만
  if (corp && today <= addDays(closed.readyOn, 213) && profit < closed.year && founded <= closed.year && !cameSince(record, '재무제표', addDays(closed.readyOn, -31)))
    add({ id: 'fs', label: '재무제표', of: closing, where: `세무사 사무실에 '${closing} 재무제표' 라고 하시면 됩니다` })
  if (!corp && md >= '07-01' && profit < last && !cameSince(record, '소득금액증명', `${y}-07-01`))
    add({ id: 'income', label: '소득금액증명', of: `${last}년 귀속 · 종합소득세 신고자용`, where: '홈택스에서 발급' })

  // D-1101 신고 전에 확인 글을 보냈으면 마친 뒤 신고서를 — 결산이 끝난 날과 신고를 마친 날 사이에 보낸 것만
  const taxed = corp ? { from: addDays(closed.readyOn, -100), to: closed.readyOn, year: closed.year, label: '세무조정계산서', say: `${closing} 법인세 신고서(세무조정계산서)` } : { from: `${y}-01-01`, to: `${y}-07-01`, year: last, label: '종합소득세 신고서', say: `${last}년 귀속 종합소득세 신고서` }
  const told = Object.entries(record.notices ?? {}).some(([k, on]) => /^greet:\d{4}-tax$/.test(k) && on >= taxed.from && on < taxed.to)
  if (told && today >= taxed.to && today <= addDays(taxed.to, 213) && !reliefYearsOf(customFactEntries(record), 'cf:').some((x) => x.year === taxed.year) && !cameSince(record, taxed.label, addDays(taxed.to, -31)))
    add({ id: 'return', label: taxed.label, of: corp ? closing : `${last}년 귀속`, where: `세무사 사무실에 '${taxed.say} 사본' 이라고 하시면 됩니다` })

  if (md >= '04-01') {
    const key = slotsFor(record, '중소기업 확인서').find((k) => record.documents[k]?.received)
    if (key && documentStatus(key, record.documents[key], today, allDocumentMetas(record).find((m) => m.key === key)).expired)
      add({ id: 'sme', label: '중소기업 확인서', of: '새로 발급', where: '중소기업현황정보시스템(sminfo.mss.go.kr)에서 발급' })
  }

  const waiting = new Set(awaitedNames(record, out.map((d) => d.label)))
  return out.filter((d) => !waiting.has(d.label))
}

/** 쉬는 날이면 그다음 일하는 날 */
const openDay = (day: string): string => {
  let d = day
  while (closed(d)) d = addDays(d, 1)
  return d
}

/** 언제까지 — 2월에야 떼는 서류가 있으면 2월 15일, 아니면 일주일 뒤(주말 · 공휴일이면 그다음 일하는 날 — '1월 3일(일)까지' 라고 부탁하지 않게) */
export function yearDocsDue(docs: readonly YearDoc[], today: string): string {
  const week = addDays(today, 7)
  const feb = `${today.slice(0, 4)}-02-15`
  return openDay(docs.some((d) => d.id === 'vat' || d.id === 'exempt') && week < feb ? feb : week)
}

/** 이 철에 부탁한 요청 */
export const askedIn = (record: Pick<ClientOpsRecord, 'docRequests'>, season: Pick<GreetSeason, 'id'>): DocRequest | null => (record.docRequests ?? []).find((r) => r.id === season.id) ?? null

/** 고객에게 보낼 글 */
export function yearDocsText(record: ClientOpsRecord, docs: readonly YearDoc[], today: string, sender = '', extra = '', origin?: string): string {
  if (!docs.length) return ''
  const last = Number(today.slice(0, 4)) - 1
  const due = yearDocsDue(docs, today)
  const me = sender.trim()
  return [
    `안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`,
    `${last}년 자료로 회사 상황을 새로 정리하려고 합니다. 아래 서류를 ${Number(due.slice(5, 7))}월 ${Number(due.slice(8, 10))}일까지 보내 주시면 됩니다.`,
    '',
    ...docs.map((d, i) => `${i + 1}. ${d.label} — ${d.of}\n   - ${d.where}`),
    '',
    `${docs.some((d) => d.id === 'roster') ? '직원 수와 매출이' : '회사 숫자가'} 달라지면 올해 살펴볼 제도도 달라져서 부탁드립니다.`,
    ...(extra.trim() ? [extra.trim()] : []),
    ...uploadHintLines(record, today, origin),
    '',
    '사진이나 PDF로 보내 주셔도 됩니다. 감사합니다.',
  ].join('\n')
}

/** 부탁할 분들 — 계약 중인 고객(켠 채) → 계약이 끝난 고객(꺼 둔 채). 이 철에 부탁한 곳은 '받은 것 n/m' 으로 남는다 */
export function yearDocRows(records: readonly ClientOpsRecord[], season: GreetSeason, today: string, sender = '', extra = '', origin?: string): GreetRow[] {
  const out: GreetRow[] = []
  for (const r of records) {
    if (r.archivedAt || leftAs(r)) continue
    const stage = contractStageOf(r.status)
    if (stage === 'pre') continue
    const docs = yearDocsOf(r, today)
    const asked = askedIn(r, season)
    if (!docs.length && !asked) continue
    const p = asked ? requestProgress(r, asked, today) : null
    out.push({
      id: r.id,
      ids: [r.id],
      name: r.companyName || '(이름 없음)',
      who: customerWho(r),
      phone: r.contactPhone ?? '',
      group: stage === 'signed' ? 'client' : 'other',
      why: p ? (p.done ? '다 받음' : `받은 것 ${p.got}/${p.total}`) : [stage === 'signed' ? '' : '계약 끝남', docs.map((d) => SHORT[d.id]).join(' · ')].filter(Boolean).join(' · '),
      text: asked ? '' : yearDocsText(r, docs, today, sender, extra, origin),
      sentOn: asked?.sentAt ?? '',
    })
  }
  return out.sort((a, b) => (a.group === b.group ? a.name.localeCompare(b.name, 'ko') : a.group === 'client' ? -1 : 1))
}
const SHORT: Readonly<Record<YearDoc['id'], string>> = { roster: '명부', vat: '부가세 증명', exempt: '수입금액증명', fs: '재무제표', income: '소득금액증명', sme: '중소기업 확인서', return: '신고서' }

/** 부탁했다 — 보낸 글에 남은 서류만(고쳐 뺀 줄은 기다리지 않는다). 이 철에 이미 적었으면 그대로(null) */
export function withYearDocsAsked(record: ClientOpsRecord, text: string, season: GreetSeason, today: string, nowIso: string): ClientOpsRecord | null {
  if (askedIn(record, season)) return null
  const docs = yearDocsOf(record, today)
  const input = { id: season.id, title: season.word, today, nowIso, dueOn: yearDocsDue(docs, today) }
  const req = newDocRequest(record, { ...input, text }) ?? newDocRequest(record, { ...input, text: yearDocsText(record, docs, today) })
  return req ? withActivity(withDocRequest(record, req), 'notice', requestSentText(req), null, nowIso) : null
}

/** 되돌리기 — 그 요청과 그때 적은 한 줄만 뺀다 */
export function withoutYearDocsAsked(record: ClientOpsRecord, season: Pick<GreetSeason, 'id'>): ClientOpsRecord | null {
  const req = askedIn(record, season)
  if (!req) return null
  return { ...record, docRequests: (record.docRequests ?? []).filter((r) => r !== req), activity: record.activity.filter((a) => !(a.at === req.sentAtIso && a.text === requestSentText(req))) }
}
