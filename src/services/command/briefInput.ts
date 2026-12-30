/**
 * D-772 · D-906 오늘 한 장의 재료 — '오늘 브리핑해 줘'(runner) · 아침 알림(notify)이 같은 함수로 같은 숫자를 낸다.
 * 오늘 화면 · 보낼 안내 판 · 돈 탭이 쓰는 함수 그대로(새 계산 없음).
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { NOTICE_KIND_WORD, outboundNotices } from '../outbound'
import { moneyPlanOf } from '../feeStatus'
import type { InvoiceSettings } from '../finance/financeCore'
import { invoiceRows, invoiceSoon, invoiceSummary } from '../taxInvoice'
import type { BriefInput } from './askCommand'
import { goalDoneText, goalsOf } from '../goalProgress'
import { journalReview, reviewPeriod } from '../journalReview'
import { weekStart } from '../journalService'

export function briefInputOf(today: string, entries: readonly JournalEntry[], records: readonly ClientOpsRecord[], clients: BriefInput['clients'] = records, /** D-1026 업무 일기를 못 읽었거나 남의 화면이면 null — '다시 연락' 을 세지 않는다 */ journal: readonly JournalEntry[] | null = entries, /** D-1033 세금계산서 설정(켠 작업공간만 센다 · 못 읽었으면 비운다) */ invoice?: InvoiceSettings): BriefInput {
  const live = records.filter((r) => !r.archivedAt)
  const late = live.map((r) => ({ name: r.companyName, overdue: moneyPlanOf(r, today).overdue })).filter((x) => x.overdue > 0).sort((a, b) => b.overdue - a.overdue)
  // D-911 맡긴 일(D-909) — 다 된 것은 아침 한 장에도(같은 goalsOf)
  const goals = goalsOf(entries, records, today)
  const doneGoals = goals.filter((g) => g.state?.done && g.record)
  // D-965 오늘 생일인 대표님(회사 정보 '대표 생년월일' 칸 — 달 · 날만 · 계약 · 잠재 고객 모두)
  const md = today.slice(5, 10)
  const bornOn = (mmdd: string) => live.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.representativeBirth ?? '') && (r.representativeBirth ?? '').slice(5, 10) === mmdd).map((r) => r.companyName)
  const birthdays = bornOn(md)
  // D-968 내일(하루 마무리 한 장) — 12월 31일 다음은 1월 1일
  const t1 = new Date(`${today}T00:00:00Z`)
  t1.setUTCDate(t1.getUTCDate() + 1)
  const birthdaysTomorrow = bornOn(t1.toISOString().slice(5, 10))
  // D-1033 기한이 닷새 안이거나 지난 세금계산서 — 오늘 화면 칩과 같은 함수
  const bills = invoice ? invoiceSummary(invoiceSoon(invoiceRows(records, invoice, today), today)) : null
  // D-1072 월요일에만 — 지난주에 이야기했는데 다음이 비어 있는 곳(주간 돌아보기가 처음 보이는 것과 같은 수)
  const loose = journal && weekStart(today) === today ? journalReview(journal, live, today, reviewPeriod('last', today)).loose : []
  return {
    today,
    entries,
    clients,
    notices: outboundNotices(records, today, '', records, journal),
    kindWord: NOTICE_KIND_WORD,
    overdue: { count: late.length, sum: late.reduce((s, x) => s + x.overdue, 0), first: late[0]?.name ?? '' },
    ...(bills && bills.count > 0 ? { invoices: bills } : {}),
    ...(birthdays.length ? { birthdays } : {}),
    ...(birthdaysTomorrow.length ? { birthdaysTomorrow } : {}),
    ...(loose.length ? { loose: { count: loose.length, first: loose[0].record.companyName } } : {}),
    ...(goals.length ? { goals: { open: goals.length, done: doneGoals.length, firstDone: doneGoals[0] ? `${doneGoals[0].record?.companyName ?? ''} ${goalDoneText(doneGoals[0].goal)}` : '' } } : {}),
  }
}
