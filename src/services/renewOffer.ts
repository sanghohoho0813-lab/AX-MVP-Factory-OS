/**
 * D-1105 재계약 제안서 — 지난 계약 동안 함께한 일 · 앞으로 챙겨 드릴 일 · 새 기간과 비용을 한 장에.
 *
 * 예전에는 재계약 때 드릴 것이 문구 · 성과 보고서 · 1년 일정표로 흩어져 있었고, 새 금액을 적을 곳이 없어 재계약한 뒤 받을 돈을 따로 고쳐야 했다.
 *
 *  - 함께한 일은 성과 보고서(buildClientReport), 앞으로 챙길 날은 1년 일정표(buildYearPlan)가 읽는 그대로 — 새로 판정하지 않는다.
 *  - 금액은 사람이 적는다. 매달 받는 돈은 지금 금액에서 시작하고, 비우면 '금액 협의'.
 *  - [재계약했어요] 는 이 제안의 기간 · 금액으로 열린다(사람이 누를 때만 저장).
 * 규칙으로 만든 글이다(AI 아님).
 */
import { isGrantBookmark, type ClientOpsRecord, type FeeItem, type RenewOffer } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { careWord } from './careWord'
import { buildClientReport } from './clientReport'
import { addDay, contractEnd, endAfterYears, renewalDefaultEnd, renewalYears, termStart, withRenewal } from './contractRenewal'
import { customerWho } from './customerWho'
import { formatWon } from './customerFacts'
import { EVERY, EVERY_WORD, everyOf } from './feeEvery'
import { monthlySeries, renewalMonthly, withCash, withMonthlyAmount, withMonthlyMore } from './monthlyFee'
import type { OutboundNotice } from './outbound'
import { sayName, sayable } from './sayName'
import type { SubsidyBook } from './subsidyIncome'
import type { YearItem, YearPlan } from './yearPlan'

export const RENEW_LINES_MAX = 10
export const RENEW_ONCE_MAX = 5

/** 켜고 끄는 한 줄 — 끄면 종이 · 글에서 빠진다 */
export interface RenewLine {
  key: string
  text: string
  on: boolean
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
export const dayKo = (d: string): string => (DAY.test(d) ? `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : '')
const ymKo = (d: string): string => (DAY.test(d) ? `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월` : '')

/** 비용은 반올림하지 않는다 — 만원으로 떨어지면 '40만원', 아니면 '335,500원' */
export const priceText = (won: number | null): string => (won === null || !(won > 0) ? '금액 협의' : won % 10_000 === 0 ? formatWon(won) : `${won.toLocaleString('ko-KR')}원`)

/** 새 계약이 시작하는 날 — 지금 계약의 끝나는 날을 모르면 '' */
export const renewFrom = (record: Pick<ClientOpsRecord, 'contract'>): string => {
  const end = contractEnd(record.contract)
  return end ? addDay(end, 1) : ''
}

/** 만들어 둔 제안 — 지금 계약에 이어지는 것만(재계약했거나 끝나는 날을 고쳤으면 지난 것) */
export function savedRenew(record: Pick<ClientOpsRecord, 'contract'>): RenewOffer | null {
  const r = record.contract?.renewal
  return r && r.from === renewFrom(record) && r.end > r.from ? r : null
}

/** '1년' · '2년' — 딱 떨어질 때만, 아니면 '' */
export function termWord(from: string, end: string): string {
  for (let n = 1; n <= 5; n += 1) if (endAfterYears(from, n) === end) return `${n}년`
  return ''
}

/**
 * 처음 열 때 — 지금 계약과 같은 햇수 · 지금 받는 금액 그대로.
 * 만들어 둔 제안이 있으면 그 묶음 · 그 금액 그대로(비워 둔 '금액 협의' 는 0 — 옛 금액으로 되돌리지 않는다). 지금 없는 묶음만 뺀다.
 * 계약이 끝나기 전에 그만 받기로 한 묶음은 넣지 않고 묻는다(renewLeftOut).
 */
export function newRenew(record: ClientOpsRecord, today: string): RenewOffer {
  const from = renewFrom(record)
  const saved = savedRenew(record)
  const end = saved?.end ?? renewalDefaultEnd(record.contract, renewalYears(record.contract))
  const live = renewalMonthly(record, end, today)
  const rows = saved ? live.filter((m) => saved.monthly.some((x) => x.id === m.series.id)) : live.filter((m) => !m.stopped)
  return {
    at: '',
    from,
    end,
    monthly: rows.map((m) => renewRow(m.series, saved?.monthly.find((x) => x.id === m.series.id)?.amount)),
    once: saved?.once ?? [],
    terms: saved?.terms ?? '',
    words: saved?.words ?? '',
    done: saved?.done ?? [],
    next: saved?.next ?? [],
  }
}
const renewRow = (s: { id: string; name: string; lastAmount: number }, amount?: number): RenewOffer['monthly'][number] => ({ id: s.id, name: sayName(s.name) || '자문료', amount: amount ?? s.lastAmount })

/** 이 제안에 넣지 않은 매달 받는 돈 — 그만 받기로 했거나 뺀 것. 화면에서 [넣기] 로 */
export function renewLeftOut(record: ClientOpsRecord, o: Pick<RenewOffer, 'end' | 'monthly'>, today: string): { row: RenewOffer['monthly'][number]; stopped: boolean; lastYm: string }[] {
  return renewalMonthly(record, o.end > renewFrom(record) ? o.end : renewalDefaultEnd(record.contract), today)
    .filter((m) => !o.monthly.some((x) => x.id === m.series.id))
    .map((m) => ({ row: renewRow(m.series), stopped: m.stopped, lastYm: m.series.lastYm }))
}

/** 지금 받는 금액 — 묶음 id 마다(화면에서 '지금 33만원' 을 보이려고) */
export const nowMonthly = (record: ClientOpsRecord, today: string): Map<string, number> => new Map(monthlySeries(record, today).map((s) => [s.id, s.lastAmount]))

/** 저장해 둔 글이 있으면 그것만 켠 채 — 그 뒤 새로 생긴 줄은 꺼 둔 채 아래에 */
const GOAL_LINE = '함께 정한 목표를 이룸 — '
function withSaved(lines: RenewLine[], saved: readonly string[] | undefined): RenewLine[] {
  if (!saved) return lines
  // 함께 정한 목표 줄은 지금 기록에 없으면 되살리지 않는다(이룬 것으로 적었다가 되돌린 목표)
  const own = saved.filter((t) => !lines.some((l) => l.text === t) && !t.startsWith(GOAL_LINE)).map((t, i) => ({ key: `own:${i}:${t}`, text: t, on: true }))
  return [...lines.map((l) => ({ ...l, on: saved.includes(l.text) })), ...own]
}

export { sayable }

/** 지난 계약 동안 함께한 일 — 성과 보고서와 같은 읽기. 고객에게 이름을 부르기 곤란한 일은 꺼 둔 채 */
export function renewDone(record: ClientOpsRecord, today: string, subsidy?: SubsidyBook): RenewLine[] {
  const from = termStart(record.contract, today) || record.createdAt.slice(0, 10)
  const r = buildClientReport(record, today, 'contract', { from, to: today }, subsidy)
  const out: RenewLine[] = []
  const add = (key: string, text: string, on: boolean) => {
    if (text && !out.some((l) => l.text === text)) out.push({ key, text, on })
  }
  // 같은 사업에 여러 번 들어온 돈은 한 줄로
  const names = [...new Set(r.money.map((m) => `${m.kind}|${m.name}`))]
  for (const key of names) {
    const rows = r.money.filter((m) => `${m.kind}|${m.name}` === key)
    const last = rows[rows.length - 1]
    const sum = rows.reduce((n, m) => n + m.amount, 0)
    const tail = last.note ? ` · ${last.note}` : rows.length > 1 ? ` · ${rows.length}번` : ''
    add(`money:${key}`, last.kind === 'executed' ? `${last.name} ${priceText(sum)} 입금 (${ymKo(last.date)}${tail})` : `${last.name} 선정 — ${priceText(sum)} (${ymKo(last.date)})`, sayable(last.name))
  }
  // D-1128 함께 정한 목표를 이룬 것
  const goalSay = (g: { text: string; date: string; yearOnly?: boolean }) => `${GOAL_LINE}${g.text} (${g.yearOnly ? `${g.date.slice(0, 4)}년` : ymKo(g.date)})`
  for (const g of r.goals) add(`goal:${g.text}`, goalSay(g), true)
  // 부르기 곤란한 말이 든 것 · 이룬 날을 몰라 이번 계약 때 것인지 모르는 것은 꺼 둔 채로 보인다(말없이 빼지 않는다)
  for (const g of r.goalsHeld) add(`goal:${g.text}`, goalSay(g), false)
  for (const g of r.goalsUnsure) add(`goal:${g.text}`, `${GOAL_LINE}${g.text} (${g.year}년)`, false)
  for (const d of r.done) add(`done:${d.label}`, `${sayName(d.label)} 마무리${d.date ? ` (${ymKo(d.date)})` : ''}`, sayable(d.label))
  if (r.headline.documentsReady >= 3) add('docs', `회사 서류 ${r.headline.documentsReady}가지를 바로 쓸 수 있게 정리`, true)
  return withSaved(out, savedRenew(record)?.done)
}

export { careWord }

/**
 * 일정표 한 줄의 고객 글 — 사업 줄은 '사업 이름 + 무엇'('결과 발표 — ○○' 에서 이름을 잘라 내지 않는다).
 * text 는 '챙겨 드릴 일' · plain 은 날 이름 그대로(매달 받는 일이 아닌 제안서 — 약속이 아니라 미리 알아 두실 날).
 */
export function planTitle(record: ClientOpsRecord, x: YearItem): { text: string; plain: string; name: string } | null {
  const app = x.id.startsWith('ev:') ? record.fundingApplications.find((a) => x.id.endsWith(`:${a.id}`)) : undefined
  if (app && x.id.includes(':funding')) {
    // 담아만 둔 공고는 신청하기로 한 것이 아니다
    if (isGrantBookmark(app)) return null
    const name = sayName(app.programName) || '지원사업'
    const what = x.id.includes(':funding-') ? (/^(.+?) — /.exec(x.title)?.[1] ?? '') : app.status === 'watching' ? '신청할지 정하기' : '신청 마감'
    return what ? { text: `${name} ${careWord(what)}`, plain: `${name} ${what}`, name: app.programName } : null
  }
  // '임원 임기 만료 — 대표이사 김한솔 중임 등기' — 고객 종이에 이름은 적지 않는다
  if (x.id.includes(':officer:')) return { text: '임원 임기 만료 — 중임 등기 확인', plain: '임원 임기 만료 — 중임 등기', name: '임원 임기' }
  const title = sayName(x.title) || x.title
  return { text: careWord(title), plain: title, name: x.title }
}

/**
 * 앞으로 챙겨 드릴 일 — 이어서 하는 일 · 1년 일정표의 날(새 계약 기간 안의 것만 — end 는 창에서 고르고 있는 끝나는 날).
 * 아직 안 정한 공고(grant)는 넣지 않는다 — 신청하기로 한 것처럼 읽힌다. 많으면 종이가 길어지므로 앞의 몇 줄만 켜 둔다.
 */
export function renewNext(record: ClientOpsRecord, plan: YearPlan, today: string, endsAt?: string): RenewLine[] {
  const from = renewFrom(record)
  const end = endsAt && endsAt > from ? endsAt : (savedRenew(record)?.end ?? renewalDefaultEnd(record.contract, renewalYears(record.contract)))
  const r = buildClientReport(record, today, 'contract')
  const out: RenewLine[] = []
  const add = (key: string, text: string, on: boolean) => {
    if (text && !out.some((l) => l.text === text)) out.push({ key, text, on })
  }
  for (const s of r.inProgress) add(`go:${s.label}`, `${sayName(s.label)} 이어서 진행`, sayable(s.label))
  let dates = 0
  let picks = 0
  const inTerm = (x: YearItem) => (x.date ? x.date >= from && (!end || x.date <= end) : !end || x.month <= end.slice(0, 7))
  const items = plan.months.flatMap((m) => m.items).filter((x) => !x.late && x.kind !== 'grant' && inTerm(x))
  for (const x of items) {
    const t = planTitle(record, x)
    if (!t) continue
    const open = sayable(t.name)
    if (x.kind === 'propose') {
      if (x.date) continue
      add(`plan:${x.id}`, t.text, open && picks < 3)
      if (open) picks += 1
      continue
    }
    const when = x.date ? `${x.date.slice(0, 4) === today.slice(0, 4) ? '' : `${x.date.slice(0, 4)}년 `}${Number(x.date.slice(5, 7))}월 ${Number(x.date.slice(8, 10))}일` : `${x.month.slice(0, 4) === today.slice(0, 4) ? '' : `${x.month.slice(0, 4)}년 `}${Number(x.month.slice(5, 7))}월`
    const main = x.kind === 'deadline' || x.id === 'tx:filing' || x.id === 'yd:filing'
    add(`plan:${x.id}`, `${when} ${t.text}`, main && open && dates < 4)
    if (main && open) dates += 1
  }
  return withSaved(out, savedRenew(record)?.next)
}

/* ------------------------------------------------------------------ */
/* 종이 · 글                                                            */
/* ------------------------------------------------------------------ */

export interface RenewDoc {
  companyName: string
  who: string
  today: string
  term: string
  /** 지난 계약이 시작한 날 — '2026년 3월 10일부터' */
  since: string
  done: string[]
  next: string[]
  /** [이름, 금액 글] */
  prices: [string, string][]
  terms: string
  words: string
  note: string
  sender: string
}

export function buildRenewDoc(record: ClientOpsRecord, o: RenewOffer, today: string, sender: string): RenewDoc {
  const word = termWord(o.from, o.end)
  const since = termStart(record.contract, today)
  return {
    companyName: record.companyName,
    who: customerWho(record),
    today,
    term: `${dayKo(o.from)} ~ ${dayKo(o.end)}${word ? ` (${word})` : ''}`,
    since: since ? `${dayKo(since)}부터` : '',
    done: o.done.slice(0, RENEW_LINES_MAX),
    next: o.next.slice(0, RENEW_LINES_MAX),
    prices: [
      ...o.monthly.map((m): [string, string] => [m.name, m.amount > 0 ? `${EVERY_WORD[everyOf(m.id)]} ${priceText(m.amount)}` : '금액 협의']),
      ...o.once.filter((x) => x.name.trim()).map((x): [string, string] => [x.name.trim(), priceText(x.amount)]),
    ],
    terms: o.terms.trim(),
    words: o.words.trim(),
    // 사업은 지원금 · 인증을 다루지 않는 회사도 있다 — 약속하지 않는다는 말은 그대로 둔다
    note: '지원금 · 자금 · 인증처럼 심사가 있는 일은 결과를 미리 약속드리지 않습니다.',
    sender: sender.trim(),
  }
}

export function renewText(d: RenewDoc): string {
  const out: string[] = [`[${d.companyName}] 재계약 제안서`, '', `${d.who || '대표님'}, 그동안 믿고 맡겨 주셔서 감사합니다. 다음 계약 내용을 정리해 드립니다.`, '', '■ 새 계약 기간', d.term, '']
  if (d.done.length) out.push(`■ 함께한 일${d.since ? ` (${d.since})` : ''}`, ...d.done.map((x) => `- ${x}`), '')
  if (d.next.length) out.push('■ 앞으로 챙겨 드릴 일', ...d.next.map((x) => `- ${x}`), '')
  out.push('■ 비용', ...(d.prices.length ? d.prices.map(([n, p]) => `- ${n}: ${p}`) : ['- 금액 협의']))
  if (d.terms) out.push(`비용 조건: ${d.terms}`)
  out.push('')
  if (d.words) out.push(d.words, '')
  out.push(d.note, '')
  if (d.sender) out.push(d.sender)
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** '1년 · 매달 40만원 + 500만원' — 화면의 짧은 줄 */
export function renewShort(o: RenewOffer): string {
  const each = EVERY.map((e) => [e, o.monthly.reduce((n, m) => n + (everyOf(m.id) === e ? m.amount : 0), 0)] as const).filter(([, n]) => n > 0)
  const once = o.once.reduce((n, x) => n + (x.amount ?? 0), 0)
  return [termWord(o.from, o.end) || `${o.end}까지`, [...each.map(([e, n]) => `${EVERY_WORD[e]} ${priceText(n)}`), once > 0 ? priceText(once) : ''].filter(Boolean).join(' + ') || '금액 협의'].join(' · ')
}

/* ------------------------------------------------------------------ */
/* 저장 · 보냄 · 재계약                                                   */
/* ------------------------------------------------------------------ */

/** 제안을 업체 기록에 — 종이에 들어간 글까지 그대로(다시 열면 같은 것) */
export function withRenewOffer(record: ClientOpsRecord, o: RenewOffer, today: string): ClientOpsRecord {
  // 그 사이 재계약했거나 끝나는 날을 고쳤으면 이 제안은 지난 계약의 것 — 새 계약 칸에 얹지 않는다
  if (!o.from || o.from !== renewFrom(record) || o.end <= o.from) return record
  const next: RenewOffer = {
    ...o,
    at: today,
    once: o.once.map((x) => ({ ...x, name: x.name.trim().slice(0, 40) })).filter((x) => x.name),
    terms: o.terms.trim().slice(0, 120),
    words: o.words.trim().slice(0, 300),
    done: o.done.slice(0, RENEW_LINES_MAX),
    next: o.next.slice(0, RENEW_LINES_MAX),
  }
  const was = record.contract.renewal
  if (was && JSON.stringify({ ...was, at: '' }) === JSON.stringify({ ...next, at: '' })) return record
  return { ...record, contract: { ...record.contract, renewal: next } }
}

/** 같은 제안인가 — 저장한 날만 다른 것은 같은 것 */
export const sameRenew = (a: RenewOffer | null, b: RenewOffer | null): boolean => (a && b ? JSON.stringify({ ...a, at: '' }) === JSON.stringify({ ...b, at: '' }) : a === b)

/**
 * 창에서 저장 — 창을 연 뒤 다른 기기에서 제안을 고쳤으면(seen 과 다르면) 덮지 않고 그것을 알려 준다 · 그 사이 재계약했거나 끝나는 날이 바뀌었으면 저장하지 않는다.
 * force 는 사람이 '지금 것으로 저장' 을 고른 뒤에만.
 */
export function keepRenew(fresh: ClientOpsRecord, o: RenewOffer, seen: RenewOffer | null, today: string, force = false): { record: ClientOpsRecord; state: 'saved' | 'same' | 'gone' | 'other'; other?: RenewOffer } {
  if (!o.from || o.from !== renewFrom(fresh) || o.end <= o.from) return { record: fresh, state: 'gone' }
  const now = savedRenew(fresh)
  const next = withRenewOffer(fresh, o, today)
  if (next === fresh) return { record: fresh, state: 'same' }
  if (!force && now && !sameRenew(now, seen)) return { record: fresh, state: 'other', other: now }
  return { record: next, state: 'saved' }
}

/** [보냈어요] — 보낼 안내와 같은 저장(보낸 글 · 활동 기록 · 되돌리기) */
export const renewNoticeKey = (endsAt: string): string => `renew:${endsAt}`
export function renewNotice(record: ClientOpsRecord, text: string): OutboundNotice {
  const id = renewNoticeKey(contractEnd(record.contract))
  return { key: `${record.id}|${id}`, kind: 'renew', clientId: record.id, companyName: record.companyName || '(이름 없음)', title: '재계약 제안서', text, phone: record.contactPhone ?? '', mark: { type: 'notice', id }, rank: 6 }
}
/** 이 계약의 재계약 제안을 보낸 것으로 적은 날 — 없으면 '' */
export const renewSentOn = (record: Pick<ClientOpsRecord, 'contract' | 'notices'>): string => {
  const end = contractEnd(record.contract)
  return end ? (record.notices?.[renewNoticeKey(end)] ?? '') : ''
}

export interface RenewDeal {
  end: string
  /** 이어 받을 묶음 → 새 금액 */
  monthly: { id: string; amount: number }[]
  /** 한 번 받는 비용 — 받을 날을 고른 것만 */
  once: { id: string; name: string; amount: number; due: string }[]
}

/**
 * [재계약했어요] — 새 기간 · 매달 받는 돈 이어 넣기(새 금액은 새 계약의 첫 달부터 · 미리 넣어 둔 달도) · 한 번 받는 비용 줄 · 만들어 둔 제안은 지운다.
 * 앞 계약의 못 받은 달 · 이미 받은 달 · 그만 받았던 달은 건드리지 않는다. 두 번 눌러도 한 벌(줄 id 가 같다).
 */
export function withRenewDeal(record: ClientOpsRecord, deal: RenewDeal, today: string, at: string = new Date().toISOString()): ClientOpsRecord {
  const from = renewFrom(record)
  let next = withRenewal(record, deal.end, today, at)
  if (next === record) return record
  for (const m of renewalMonthly(record, deal.end, today)) {
    const want = deal.monthly.find((x) => x.id === m.series.id)
    if (!want || !(want.amount > 0)) continue
    next = withMonthlyMore(next, m.series.id, m.count, today, at, { first: m.first, amount: want.amount })
    next = withMonthlyAmount(next, m.series.id, m.from, want.amount, at)
  }
  const have = new Set(next.fees.map((f) => f.id))
  const rows: FeeItem[] = deal.once
    .filter((x) => x.name.trim() && x.amount > 0 && DAY.test(x.due))
    .map((x) => ({
      id: `rn_${from}_${x.id}`,
      serviceKey: null,
      kind: 'deposit' as const,
      label: x.name.trim(),
      amount: Math.round(x.amount),
      agentFee: null,
      agentName: '',
      agentPaidAt: null,
      dueDate: x.due,
      receivedAt: null,
      note: '',
      addedAt: at,
    }))
    .filter((f) => !have.has(f.id))
  if (rows.length) {
    next = withCash(next, { ...next, fees: [...next.fees, ...rows] })
    next = withActivity(next, 'fee_added', `재계약 비용 — ${rows.map((f) => `${f.label} ${(f.amount ?? 0).toLocaleString('ko-KR')}원(${Number(f.dueDate.slice(5, 7))}/${Number(f.dueDate.slice(8, 10))})`).join(' · ')}`, null, at)
  }
  const { renewal: _, ...contract } = next.contract
  return { ...next, contract }
}

