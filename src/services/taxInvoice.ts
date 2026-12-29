/**
 * D-1029 세금계산서 챙기기 — 받은 돈마다 언제까지 발행하면 되는지 · 발행에 필요한 상대 정보 · 발행했다고 적기.
 *
 * 돈이 들어온 것까지는 적는데 세금계산서는 컨설턴트가 달마다 따로 외워야 했다(다음 달 10일을 넘기면 늦은 발행이 된다).
 *  - 발행은 홈택스에서 사람이 한다. 여기는 **언제까지 · 어디에 · 얼마**를 모아 주고, 했다고 적는 곳이다(보내지 않는다).
 *  - 먼저 묻는다 — 세금계산서를 발행하지 않는 분(프리랜서 등)에게는 아무것도 띄우지 않는다. 켠 달보다 앞의 돈은 들추지 않는다.
 *  - 아직 안 들어온 돈은 일을 마쳤거나(그 업무 완료 · 조건을 채움) 매달 받기로 한 날이 지난 것만 — 계약금을 못 받았는데 발행하라고 하지 않는다.
 *  - 금액은 수금 탭에 적힌 그대로다. 부가세가 들어 있는지는 사람이 고른 대로만 나눠 보여 준다(짐작하지 않는다).
 * 규칙 계산이다(AI 아님).
 *
 * 근거(2026-12-30 국가법령정보센터 원문 확인)
 *  - 부가가치세법 [시행 2026.1.2.] 제34조 ③ — 공급일이 속하는 달의 다음 달 10일까지(그날이 공휴일 · 토요일이면 바로 다음 영업일)
 *  - 제16조 ① 역무의 제공이 완료되는 때 · 시행령 [시행 2026.2.27.] 제29조 ① 계속적 공급 등은 대가의 각 부분을 받기로 한 때
 *  - 제17조 ① 공급시기 전에 대가를 받고 그 돈에 세금계산서를 발급하면 그때가 공급시기
 */
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { editClient, withFee } from './clientOpsService'
import { autoMetOn, isConditional } from './feeStatus'
import { localDateOf } from '../lib/appClock'
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'
import type { InvoiceSettings } from './finance/financeCore'

export const INVOICE_LAW = '부가가치세법 제34조 ③ · 2026.1.2. 시행 기준'
export const HOMETAX_URL = 'https://hometax.go.kr'

const DAY = /^\d{4}-\d{2}-\d{2}$/

function closed(date: string): boolean {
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

export type InvoiceWhy = 'received' | 'done' | 'month'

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
}

/** 이 돈의 발행일을 세는 날 — 아직 발행할 때가 아니면 null */
function baseOf(record: ClientOpsRecord, f: FeeItem, today: string, from: string): { base: string; why: InvoiceWhy } | null {
  const found: { base: string; why: InvoiceWhy }[] = []
  const add = (base: string, why: InvoiceWhy) => {
    // 켠 달보다 앞의 날은 세지 않는다 — 예전에 끝낸 일이라도 이번에 돈이 들어왔으면 들어온 날로
    if (DAY.test(base) && base <= today && base.slice(0, 7) >= from) found.push({ base, why })
  }
  if (f.monthly) add(f.dueDate, 'month')
  // 일을 마쳤다 — 그 돈을 건 업무를 끝낸 날 · 사람이 조건을 채웠다고 적은 날 · 정책자금이 실제로 들어온 날
  //  조건이 걸린 돈은 조건을 채운 날만 본다(일은 끝났어도 '입금되면 받기로 한' 돈은 아직이다)
  const work = f.serviceKey ? record.services[f.serviceKey] : undefined
  if (isConditional(f)) add(f.conditionMetAt || autoMetOn(f.conditionKind, record.fundingApplications), 'done')
  else if (work?.status === 'done' && work.completedAt) add(localDateOf(work.completedAt), 'done')
  if (f.receivedAt) add(f.receivedAt, 'received')
  if (!found.length) return null
  // 가장 이른 날 — 늦게 말하는 것보다 하루라도 먼저 말하는 쪽이 낫다
  return found.reduce((a, b) => (b.base < a.base ? b : a))
}

/** 발행할 것 — 기한이 이른 것부터. 켜 두지 않았으면 빈 목록 */
export function invoiceRows(records: readonly ClientOpsRecord[], settings: InvoiceSettings | undefined, today: string): InvoiceRow[] {
  if (!settings?.on) return []
  const out: InvoiceRow[] = []
  for (const r of records) {
    if (r.archivedAt) continue
    for (const f of r.fees ?? []) {
      if (f.invoiceAt || !f.amount || f.amount <= 0) continue
      const b = baseOf(r, f, today, settings.from)
      if (!b) continue
      const deadline = invoiceDeadline(b.base)
      out.push({
        key: `${r.id}:${f.id}`,
        clientId: r.id,
        clientName: r.companyName || '(이름 없음)',
        feeId: f.id,
        label: f.label || '대금',
        amount: f.amount,
        base: b.base,
        why: b.why,
        paid: !!f.receivedAt,
        deadline,
        late: deadline < today ? Math.round((Date.parse(today) - Date.parse(deadline)) / 86_400_000) : 0,
      })
    }
  }
  return out.sort((a, b) => a.deadline.localeCompare(b.deadline) || a.base.localeCompare(b.base) || a.clientName.localeCompare(b.clientName, 'ko'))
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** '12/5 받음' · '12/5 일을 마침 · 아직 안 받음' */
export function invoiceWhyText(r: Pick<InvoiceRow, 'why' | 'base' | 'paid'>): string {
  const what = r.why === 'received' ? '받음' : r.why === 'done' ? '일을 마침' : '받기로 한 날'
  return `${md(r.base)} ${what}${r.paid ? '' : ' · 아직 안 받음'}`
}

/** 한 줄 요약 — '세금계산서 발행할 것 3건 · 1/11까지' */
export function invoiceSummary(rows: readonly InvoiceRow[]): { count: number; when: string; late: number } {
  const late = rows.filter((r) => r.late > 0).length
  const next = rows.find((r) => r.late === 0)
  return { count: rows.length, when: late ? `${late}건 기한 지남` : next ? `${md(next.deadline)}까지` : '', late }
}

/** 기한이 이만큼 안으로 다가왔을 때만 먼저 알린다(오늘 화면 · 아침 한 장) */
const SOON_DAYS = 5
export function invoiceSoon(rows: readonly InvoiceRow[], today: string): InvoiceRow[] {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + SOON_DAYS)
  const until = d.toISOString().slice(0, 10)
  return rows.filter((r) => r.deadline <= until)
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
  if (vat === 'excl') {
    const tax = Math.floor(amount / 10)
    return { supply: amount, tax, total: amount + tax }
  }
  const supply = Math.round(amount / 1.1)
  return { supply, tax: amount - supply, total: amount }
}

const wonText = (n: number) => `${n.toLocaleString('ko-KR')}원`

/** 홈택스에 옮겨 적을 글 */
export function invoiceCopyText(r: ClientOpsRecord, row: Pick<InvoiceRow, 'label' | 'amount' | 'base'>, vat: InvoiceSettings['vat']): string {
  const s = invoiceSplit(row.amount, vat)
  return [
    ...invoiceBuyer(r).rows.map((x) => `${x.label}: ${x.value}`),
    `품목: ${row.label}`,
    ...(s ? [`공급가액: ${wonText(s.supply)}`, `세액: ${wonText(s.tax)}`, `합계: ${wonText(s.total)}`] : [`금액: ${wonText(row.amount)}`]),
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

/** 이 돈에 세금계산서를 발행했다고(또는 발행하지 않는다고) 적는다 — '' 이면 지운다 */
export function withInvoice(record: ClientOpsRecord, feeId: string, at: string): ClientOpsRecord {
  const f = record.fees.find((x) => x.id === feeId)
  if (!f || (f.invoiceAt ?? '') === at) return record
  const next = withFee(record, feeId, { invoiceAt: at || undefined })
  const text = at === 'none' ? '세금계산서 발행 안 하는 돈으로' : at ? `세금계산서 발행 ${md(at)}` : '세금계산서 발행 표시 지움'
  return withActivity(next, 'fee_added', `${text} — ${f.label}`)
}

export interface InvoiceDone {
  records: ClientOpsRecord[]
  wrote: { clientId: string; feeId: string; at: string; activityIds: string[] }[]
  /** 그 사이 이미 적혀 있던 것 */
  already: number
  failed: string[]
}

type EditFn = typeof editClient

/** 고른 것을 한 번에 — 업체마다 한 번 저장(누른 순간 저장된 기록 위에) */
export async function markInvoiced(workspaceId: string | null, picks: readonly Pick<InvoiceRow, 'clientId' | 'clientName' | 'feeId'>[], at: string, edit: EditFn = editClient): Promise<InvoiceDone> {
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
          if (!f || f.invoiceAt) {
            already += 1
            continue
          }
          const had = new Set(next.activity.map((a) => a.id))
          next = withInvoice(next, p.feeId, at)
          wrote.push({ clientId, feeId: p.feeId, at, activityIds: next.activity.filter((a) => !had.has(a.id)).map((a) => a.id) })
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

/** 되돌리기 — 우리가 적은 값 그대로인 것만 */
export async function undoInvoiced(workspaceId: string | null, d: Pick<InvoiceDone, 'wrote'>, edit: EditFn = editClient): Promise<ClientOpsRecord[]> {
  const out: ClientOpsRecord[] = []
  for (const clientId of new Set(d.wrote.map((w) => w.clientId))) {
    const mine = d.wrote.filter((w) => w.clientId === clientId)
    out.push(
      await edit(workspaceId, clientId, (fresh) => {
        const back = mine.filter((w) => fresh.fees.some((f) => f.id === w.feeId && f.invoiceAt === w.at))
        if (!back.length) return null
        const ids = new Set(back.map((w) => w.feeId))
        const acts = new Set(back.flatMap((w) => w.activityIds))
        return { ...fresh, fees: fresh.fees.map((f) => (ids.has(f.id) ? { ...f, invoiceAt: undefined } : f)), activity: fresh.activity.filter((a) => !acts.has(a.id)) }
      }),
    )
  }
  return out
}

export const invoiceMd = md
