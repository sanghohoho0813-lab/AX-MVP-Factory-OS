/**
 * D-1029 세금계산서 챙기기 — 받은 돈마다 언제까지 발행하면 되는지 · 발행에 필요한 상대 정보 · 발행했다고 적기.
 *
 * 돈이 들어온 것까지는 적는데 세금계산서는 컨설턴트가 달마다 따로 외워야 했다(다음 달 10일을 넘기면 늦은 발행이 된다).
 *  - 발행은 홈택스에서 사람이 한다. 여기는 **언제까지 · 어디에 · 얼마**를 모아 주고, 했다고 적는 곳이다(보내지 않는다).
 *  - 작성일자(발행하는 날이 아니라 받은 · 마친 날)를 같이 알려 준다 — 다음 달에 오늘 날짜로 적으면 틀린 발행이 된다.
 *    2027-07-01 부터 그 칸 이름이 '공급 연월일' 로 바뀐다(부가가치세법 제22149호 제32조 ① 4호 · 부칙 제1조) — 적는 날짜는 같다.
 *  - 먼저 묻는다 — 세금계산서를 발행하지 않는 분(프리랜서 등)에게는 아무것도 띄우지 않는다. 켠 달보다 앞의 돈은 들추지 않는다.
 *  - 아직 안 들어온 돈은 일을 마쳤거나(그 업무 완료 · 조건을 채움) 매달 받기로 한 날이 지난 것만 — 계약금을 못 받았는데 발행하라고 하지 않는다.
 *  - 금액은 수금 탭에 적힌 그대로다. 부가세가 들어 있는지는 사람이 고른 대로만 나눠 보여 준다(짐작하지 않는다).
 * 규칙 계산이다(AI 아님).
 *
 * 근거(2026-12-30 국가법령정보센터 원문 확인)
 *  - 부가가치세법 [시행 2026.1.2.] 제34조 ③ — 공급일이 속하는 달의 다음 달 10일까지(그날이 공휴일 · 토요일이면 바로 다음 영업일)
 *  - 제16조 ① 역무의 제공이 완료되는 때 · 시행령 [시행 2026.2.27.] 제29조 ① 계속적 공급 등은 대가의 각 부분을 받기로 한 때
 *  - 제17조 ① 공급시기 전에 대가를 받고 그 돈에 세금계산서를 발급하면 그때가 공급시기
 * 수정 세금계산서(D-1050) — 국세청 「수정세금계산서 발급방법」 안내(2026-12-30 확인 · 법령 본문은 열지 못했다):
 *  계약을 해제한 날(금액이 바뀐 것이면 그 사유가 생긴 날)을 작성일자로 · 음(-)의 금액으로 1장 · 비고에 처음 작성일 · 다음 달 10일까지.
 *  우리는 돌려준 날만 안다 — 그날로 기한을 세되, 계약을 없앤 날이 다르면 그날로 적으라고 화면에 알린다.
 */
import { bareFeeLabel, feeRoot } from './feeParts'
import { sayName } from './sayName'
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { editClient, withFee } from './clientOpsService'
import { autoMetOn, isConditional, workDoneOn } from './feeStatus'
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'
import { keptOf, refundsOf } from './feeRefund'
import type { InvoiceSettings } from './finance/financeCore'

export const INVOICE_LAW = '부가가치세법 제34조 ③ · 2026.1.2. 시행 기준'
/** 기준만 한 줄로 — AI 에 묻는 말에 같이 보내는 글(D-1114 `ruleFacts`) */
export const INVOICE_FACT = '공급한 날(일을 마친 날 · 나눠 받기로 했으면 받기로 한 날)이 속한 달의 다음 달 10일까지 — 그날이 쉬는 날이면 다음 영업일. 일을 마치기 전에 돈을 받고 발행하면 그때가 공급한 날'
export const INVOICE_CHECKED_ON = '2026-12-30'
export const REFUND_INVOICE_SOURCE = '국세청 「수정세금계산서 발급방법」 안내 · 2026-12-30 확인'
export const HOMETAX_URL = 'https://hometax.go.kr'

const DAY = /^\d{4}-\d{2}-\d{2}$/

export function closed(date: string): boolean {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay()
  return dow === 0 || dow === 6 || (KR_PUBLIC_HOLIDAYS[Number(date.slice(0, 4))] ?? []).some((h) => h.date === date)
}

/** 이 날 공급한 것은 언제까지 발행하나 — 다음 달 10일, 쉬는 날이면 다음 영업일 */
export function invoiceDeadline(base: string): string {
  const [y, m] = base.split('-').map(Number)
  const d = new Date(Date.UTC(y, m, 10))
  while (closed(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export const invoiceOn = (s: InvoiceSettings | undefined): boolean => s?.on === true

/** 켤 때 — 지난달 것도 아직 기한 안이면 지난달부터, 지났으면 이번 달부터(그 앞은 이미 챙긴 것으로 본다) */
export function invoiceFrom(today: string): string {
  const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - 1)
  const prev = d.toISOString().slice(0, 10)
  return invoiceDeadline(prev) >= today ? prev.slice(0, 7) : today.slice(0, 7)
}

/** funded = 정책자금이 들어와 성공보수를 받을 때가 된 날(일을 마친 날이 아니다 · D-1064) */
export type InvoiceWhy = 'received' | 'done' | 'funded' | 'month' | 'refund'

export interface InvoiceRow {
  key: string
  clientId: string
  clientName: string
  feeId: string
  label: string
  amount: number
  /** 발행일을 세는 날 */
  base: string
  why: InvoiceWhy
  /** 돈이 들어왔나 */
  paid: boolean
  /** 언제까지 */
  deadline: string
  /** 기한이 지난 날 수(안 지났으면 0) */
  late: number
  /** 켜기 전에 발행할 때였던 돈 — 이미 발행했는지부터 확인 */
  check: boolean
  /** 이 돈에 부가세가 들어 있나 — 그 돈에 적은 값 · 없으면 설정 값 */
  vat: InvoiceSettings['vat']
  /** D-1050 이미 발행한 돈을 돌려줬을 때 — 수정 세금계산서(금액은 음수) */
  refundId?: string
  /** 처음 세금계산서를 발행한 날(수정 세금계산서의 비고에 적는다) */
  first?: string
}

/**
 * 이 돈의 발행일을 세는 날 — 아직 발행할 때가 아니면 null.
 *  - 일을 마친 날 · 매달 받기로 한 날 · 받은 날 가운데 **가장 이른 날**(늦게 말하는 것보다 먼저 말하는 쪽이 낫다).
 *    사람이 [조건 충족됨] 을 늦게 눌러도 일을 마친 날 · 자금이 들어온 날이 앞이면 그날이다 — 누른 날로 기한이 뒤로 가지 않는다.
 *  - 켠 달보다 앞에 이미 받은 돈은 통째로 들추지 않는다(그때 발행했을 돈을 또 발행하라고 하지 않는다).
 *  - 켠 달보다 앞에 발행할 때였는데 돈만 이번에 들어온 것은 새 기한을 지어내지 않고 '이미 발행했는지 확인' 으로(check).
 */
function baseOf(record: ClientOpsRecord, f: FeeItem, today: string, from: string): { base: string; why: InvoiceWhy; check: boolean } | null {
  const paidOn = f.receivedAt && DAY.test(f.receivedAt) && f.receivedAt <= today ? f.receivedAt : ''
  if (paidOn && paidOn.slice(0, 7) < from) return null
  const found: { base: string; why: InvoiceWhy }[] = []
  const add = (base: string | null | undefined, why: InvoiceWhy) => {
    if (base && DAY.test(base) && base <= today) found.push({ base, why })
  }
  // D-1039 일부만 받아 나눈 달도 그 달의 비용이다 — 나머지를 늦게 받아도 발행할 달은 같다
  const month = f.monthly ? f : f.partOf ? record.fees.find((x) => x.id === f.partOf && !!x.monthly) : undefined
  if (month) add(month.dueDate, 'month')
  // 계약금은 일을 시작하며 받는 돈이다 — 일이 끝난 날로 세지 않는다
  //  지원사업 신청 건의 성공보수는 일이 아니라 협약 · 입금 뒤에 받는다(그 신청 건이 따로 챙긴다)
  const done = f.kind === 'deposit' || (record.fundingApplications ?? []).some((x) => x.successFeeId === feeRoot(f)) ? '' : workDoneOn(record, f)
  if (isConditional(f)) {
    //  조건이 걸린 돈은 조건이 채워졌을 때만(일은 끝났어도 '입금되면 받기로 한' 돈은 아직이다) · '프로젝트 완료 후' 는 일을 마친 것이 조건이다
    const auto = autoMetOn(f.conditionKind, record.fundingApplications, f.conditionFrom)
    add(f.conditionMetAt, 'done')
    add(auto, 'funded')
    if (f.conditionKind === 'project_done' || (f.conditionKind === 'custom' && f.conditionMetAt)) add(done, 'done')
  } else add(done, 'done')
  add(paidOn, 'received')
  if (!found.length) return null
  const first = found.reduce((a, b) => (b.base < a.base ? b : a))
  if (first.base.slice(0, 7) >= from) return { ...first, check: false }
  return paidOn ? { ...first, check: true } : null
}

/** 발행할 것 — 기한이 이른 것부터('이미 발행했는지 확인' 할 것은 맨 뒤). 켜 두지 않았으면 빈 목록 */
export function invoiceRows(records: readonly ClientOpsRecord[], settings: InvoiceSettings | undefined, today: string): InvoiceRow[] {
  if (!settings?.on) return []
  const out: InvoiceRow[] = []
  for (const r of records) {
    for (const f of r.fees ?? []) {
      // D-1050 이미 발행한 뒤에 돌려준 돈 — 수정 세금계산서(발행 전에 돌려준 돈은 남은 금액으로 발행하면 된다)
      if (f.invoiceAt && DAY.test(f.invoiceAt)) {
        for (const x of refundsOf(f)) {
          if (x.invoiceAt || x.on < f.invoiceAt || x.on > today || x.on.slice(0, 7) < settings.from) continue
          const deadline = invoiceDeadline(x.on)
          out.push({
            key: `${r.id}:${f.id}:${x.id}`,
            clientId: r.id,
            clientName: r.companyName || '(이름 없음)',
            feeId: f.id,
            label: `${bareFeeLabel(f.label) || '대금'} 돌려준 돈`,
            amount: -x.amount,
            base: x.on,
            why: 'refund',
            paid: true,
            deadline,
            late: deadline < today ? Math.round((Date.parse(today) - Date.parse(deadline)) / 86_400_000) : 0,
            check: false,
            vat: f.invoiceVat ?? settings.vat,
            refundId: x.id,
            first: f.invoiceAt,
          })
        }
      }
      const kept = keptOf(f)
      if (f.invoiceAt || !kept || kept <= 0) continue
      // 보관한 업체도 이미 받은 돈은 발행해야 한다(매출에 세는 것과 같은 규칙) · 안 받은 돈만 빼고
      if (r.archivedAt && !f.receivedAt) continue
      const b = baseOf(r, f, today, settings.from)
      if (!b) continue
      const deadline = invoiceDeadline(b.base)
      out.push({
        key: `${r.id}:${f.id}`,
        clientId: r.id,
        clientName: r.companyName || '(이름 없음)',
        feeId: f.id,
        label: bareFeeLabel(f.label) || '대금',
        amount: kept,
        base: b.base,
        why: b.why,
        paid: !!f.receivedAt,
        deadline,
        late: !b.check && deadline < today ? Math.round((Date.parse(today) - Date.parse(deadline)) / 86_400_000) : 0,
        check: b.check,
        vat: f.invoiceVat ?? settings.vat,
      })
    }
  }
  return out.sort((a, b) => Number(a.check) - Number(b.check) || a.deadline.localeCompare(b.deadline) || a.base.localeCompare(b.base) || a.clientName.localeCompare(b.clientName, 'ko'))
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** '12/5 받음' · '12/5 일을 마침 · 아직 안 받음' */
export function invoiceWhyText(r: Pick<InvoiceRow, 'why' | 'base' | 'paid'>): string {
  if (r.why === 'refund') return `${md(r.base)} 돌려줌 · 수정 세금계산서`
  const what = r.why === 'received' ? '받음' : r.why === 'funded' ? '자금이 들어옴' : r.why === 'done' ? '일을 마침' : '받기로 한 날'
  return `${md(r.base)} ${what}${r.paid ? '' : ' · 아직 안 받음'}`
}

/** 언제까지 — '1/11까지' · '1/11까지였어요 · 9일 지남' · '이미 발행했는지 확인' */
export function invoiceWhenText(r: Pick<InvoiceRow, 'deadline' | 'late' | 'check'>): string {
  return r.check ? '이미 발행했는지 확인해 주세요' : r.late ? `${md(r.deadline)}까지였어요 · ${r.late}일 지남` : `${md(r.deadline)}까지`
}

/** 한 줄 요약 — '세금계산서 3건 · 1/11까지'. 확인만 할 것은 발행할 것이 없을 때만 센다 */
export function invoiceSummary(rows: readonly InvoiceRow[]): { count: number; when: string; late: number } {
  const main = rows.filter((r) => !r.check)
  if (!main.length) return { count: rows.length, when: rows.length ? '발행했는지 확인' : '', late: 0 }
  const late = main.filter((r) => r.late > 0).length
  const next = main.find((r) => r.late === 0)
  return { count: main.length, when: late ? `${late}건 기한 지남` : next ? `${md(next.deadline)}까지` : '', late }
}

/** 기한이 이만큼 안으로 다가왔을 때만 먼저 알린다(오늘 화면) */
const SOON_DAYS = 5
export function invoiceSoon(rows: readonly InvoiceRow[], today: string): InvoiceRow[] {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + SOON_DAYS)
  const until = d.toISOString().slice(0, 10)
  return rows.filter((r) => !r.check && r.deadline <= until)
}

/* ------------------------------------------------------------------ */
/* 발행에 필요한 것                                                       */
/* ------------------------------------------------------------------ */

export interface InvoiceBuyer {
  rows: { label: string; value: string }[]
  /** 비어 있어 발행을 못 하는 칸 */
  missing: string[]
}

export function invoiceBuyer(r: ClientOpsRecord): InvoiceBuyer {
  const need: [string, string | undefined, boolean][] = [
    ['사업자등록번호', r.businessNumber, true],
    ['회사 이름', r.companyName, true],
    ['대표자', r.representativeName, true],
    ['주소', r.businessAddress, false],
    ['업태', r.businessCategory, false],
    ['종목', r.businessItem, false],
    ['받을 이메일', r.contactEmail, true],
  ]
  return {
    rows: need.flatMap(([label, value]) => (value?.trim() ? [{ label, value: value.trim() }] : [])),
    missing: need.filter(([, value, must]) => must && !value?.trim()).map(([label]) => label),
  }
}

/** 공급가액 · 세액 — 적힌 금액에 부가세가 들어 있는지 사람이 고른 대로만 */
export function invoiceSplit(amount: number, vat: InvoiceSettings['vat']): { supply: number; tax: number; total: number } | null {
  if (!vat) return null
  if (amount < 0) {
    const s = invoiceSplit(-amount, vat)
    return s && { supply: -s.supply, tax: -s.tax, total: -s.total }
  }
  if (vat === 'excl') {
    const tax = Math.floor(amount / 10)
    return { supply: amount, tax, total: amount + tax }
  }
  const supply = Math.round(amount / 1.1)
  return { supply, tax: amount - supply, total: amount }
}

const wonText = (n: number) => `${n.toLocaleString('ko-KR')}원`

/** 그 날짜 칸의 이름 — 2027-07-01 부터 '공급 연월일'(그전은 '작성일자') */
export const invoiceDateLabel = (base: string): string => (base >= '2027-07-01' ? '공급 연월일' : '작성일자')

/** 홈택스에 옮겨 적을 글 */
export function invoiceCopyText(r: ClientOpsRecord, row: Pick<InvoiceRow, 'label' | 'amount' | 'base' | 'refundId' | 'first'>, vat: InvoiceSettings['vat']): string {
  const s = invoiceSplit(row.amount, vat)
  return [
    // 발행하는 날이 아니라 돈을 받은(일을 마친) 날 — 다음 달 10일까지 봐주는 것은 작성일자를 그 달로 적을 때다(제34조 ③)
    ...(row.refundId ? ['종류: 수정 세금계산서'] : []),
    `${invoiceDateLabel(row.base)}: ${row.base}`,
    ...invoiceBuyer(r).rows.map((x) => `${x.label}: ${x.value}`),
    // D-1059 품목은 고객이 받는 종이에 찍힌다 — 이름에 같이 적은 우리끼리 메모는 뗀다
    `품목: ${sayName(row.label) || '대금'}`,
    ...(s ? [`공급가액: ${wonText(s.supply)}`, `세액: ${wonText(s.tax)}`, `합계: ${wonText(s.total)}`] 
      : [`금액: ${wonText(row.amount)}`]),
    ...(row.refundId && row.first ? [`비고: 처음 세금계산서 ${row.first}`] : []),
  ].join('\n')
}

/** 모자란 정보를 고객에게 부탁하는 글 */
export function invoiceAskText(who: string, sender: string, missing: readonly string[]): string {
  const paper = missing.some((m) => m !== '받을 이메일')
  const mail = missing.includes('받을 이메일')
  const what = [paper ? '사업자등록증 사본' : '', mail ? '세금계산서를 받으실 이메일 주소' : ''].filter(Boolean).join('과 ')
  return [`안녕하세요, ${who}. ${sender}입니다.`, `세금계산서를 발행해 드리려고 합니다. ${what}${mail ? '를' : '을'} 보내 주시면 바로 발행해 드리겠습니다.`, '감사합니다.'].join('\n')
}

/* ------------------------------------------------------------------ */
/* 발행했어요                                                            */
/* ------------------------------------------------------------------ */

/** 이 돈에 세금계산서를 발행했다고(또는 발행하지 않는다고) 적는다 — '' 이면 지운다. refundId 를 주면 돌려준 돈의 수정 세금계산서 */
export function withInvoice(record: ClientOpsRecord, feeId: string, at: string, refundId = ''): ClientOpsRecord {
  const f = record.fees.find((x) => x.id === feeId)
  if (refundId) {
    const x = f?.refunds?.find((r) => r.id === refundId)
    if (!f || !x || (x.invoiceAt ?? '') === at) return record
    const next = withFee(record, feeId, { refunds: (f.refunds ?? []).map((r) => (r.id === refundId ? { ...r, invoiceAt: at || undefined } : r)) })
    return withActivity(next, 'fee_added', `${at === 'none' ? '수정 세금계산서 발행 안 하는 돈으로' : at ? `수정 세금계산서 발행 ${md(at)}` : '수정 세금계산서 발행 표시 지움'} — ${bareFeeLabel(f.label) || '대금'} 돌려준 돈`)
  }
  if (!f || (f.invoiceAt ?? '') === at) return record
  const next = withFee(record, feeId, { invoiceAt: at || undefined })
  const text = at === 'none' ? '세금계산서 발행 안 하는 돈으로' : at ? `세금계산서 발행 ${md(at)}` : '세금계산서 발행 표시 지움'
  return withActivity(next, 'fee_added', `${text} — ${f.label}`)
}

export interface InvoiceDone {
  records: ClientOpsRecord[]
  wrote: { clientId: string; feeId: string; refundId?: string; at: string; activityIds: string[] }[]
  /** 그 사이 이미 적혀 있던 것 */
  already: number
  failed: string[]
}

type EditFn = typeof editClient

/** 고른 것을 한 번에 — 업체마다 한 번 저장(누른 순간 저장된 기록 위에) */
export async function markInvoiced(workspaceId: string | null, picks: readonly Pick<InvoiceRow, 'clientId' | 'clientName' | 'feeId' | 'refundId'>[], at: string, edit: EditFn = editClient): Promise<InvoiceDone> {
  const done: InvoiceDone = { records: [], wrote: [], already: 0, failed: [] }
  for (const clientId of new Set(picks.map((p) => p.clientId))) {
    const mine = picks.filter((p) => p.clientId === clientId)
    let wrote: InvoiceDone['wrote'] = []
    let already = 0
    try {
      const saved = await edit(workspaceId, clientId, (fresh) => {
        wrote = []
        already = 0
        let next = fresh
        for (const p of mine) {
          const f = next.fees.find((x) => x.id === p.feeId)
          const x = p.refundId ? f?.refunds?.find((r) => r.id === p.refundId) : undefined
          if (!f || (p.refundId ? !x || x.invoiceAt : f.invoiceAt)) {
            already += 1
            continue
          }
          const had = new Set(next.activity.map((a) => a.id))
          next = withInvoice(next, p.feeId, at, p.refundId)
          wrote.push({ clientId, feeId: p.feeId, ...(p.refundId ? { refundId: p.refundId } : {}), at, activityIds: next.activity.filter((a) => !had.has(a.id)).map((a) => a.id) })
        }
        return wrote.length ? next : null
      })
      done.records.push(saved)
      done.wrote.push(...wrote)
      done.already += already
    } catch {
      done.failed.push(mine[0].clientName)
    }
  }
  return done
}

/** 이 돈에 부가세가 들어 있는지만 적는다(활동 기록 없음 — 발행한 것이 아니다) */
export async function saveFeeVat(workspaceId: string | null, row: Pick<InvoiceRow, 'clientId' | 'feeId'>, vat: 'excl' | 'incl', edit: EditFn = editClient): Promise<ClientOpsRecord> {
  return edit(workspaceId, row.clientId, (fresh) => (fresh.fees.some((f) => f.id === row.feeId && f.invoiceVat !== vat) ? withFee(fresh, row.feeId, { invoiceVat: vat }) : null))
}

/** 되돌리기 — 우리가 적은 값 그대로인 것만. 한 곳이 안 돼도 나머지는 되돌리고, 안 된 곳은 이름으로 알린다 */
export async function undoInvoiced(workspaceId: string | null, d: Pick<InvoiceDone, 'wrote'>, edit: EditFn = editClient): Promise<{ records: ClientOpsRecord[]; failed: number }> {
  const records: ClientOpsRecord[] = []
  let failed = 0
  for (const clientId of new Set(d.wrote.map((w) => w.clientId))) {
    const mine = d.wrote.filter((w) => w.clientId === clientId)
    try {
      records.push(
        await edit(workspaceId, clientId, (fresh) => {
          const back = mine.filter((w) => fresh.fees.some((f) => f.id === w.feeId && (w.refundId ? f.refunds?.some((r) => r.id === w.refundId && r.invoiceAt === w.at) : f.invoiceAt === w.at)))
          if (!back.length) return null
          const ids = new Set(back.filter((w) => !w.refundId).map((w) => w.feeId))
          const refundIds = new Set(back.flatMap((w) => w.refundId ?? []))
          const acts = new Set(back.flatMap((w) => w.activityIds))
          return { ...fresh, fees: fresh.fees.map((f) => ({ ...f, ...(ids.has(f.id) ? { invoiceAt: undefined } : {}), ...(f.refunds?.some((r) => refundIds.has(r.id)) ? { refunds: f.refunds.map((r) => (refundIds.has(r.id) ? { ...r, invoiceAt: undefined } : r)) } : {}) })), activity: fresh.activity.filter((a) => !acts.has(a.id)) }
        }),
      )
    } catch {
      failed += 1
    }
  }
  return { records, failed }
}

export const invoiceMd = md
