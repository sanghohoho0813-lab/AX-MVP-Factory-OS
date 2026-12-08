/**
 * D-792 정기 결제 한 장 — 매출 · 비용 화면이 쓰는 함수 그대로(isActiveSub · nextCharge · monthlyEquivalent).
 * 길잡이(askCommand)가 무거운 돈 계산을 끌어오지 않게 따로 둔다 — runner 가 그때 불러온다.
 */
import { isActiveSub, moneyText, monthlyEquivalent, nextCharge, type FinanceSettings, type Subscription } from '../finance/financeCore'
import type { CommandResult, CommandRow } from './types'
import { won } from './types'

/** 정기 결제 한 장 — 매출 · 비용 화면의 '정기 결제(지금 쓰는 것)' 와 같은 목록 · 다음 결제일이 가까운 순 */
export function subsResult(subs: readonly Subscription[], settings: FinanceSettings, today: string): CommandResult {
  const link = { label: '매출 · 비용 열기', path: '/money' }
  const active = subs.filter((x) => isActiveSub(x, today))
  if (!active.length) return { kind: 'money', ok: true, title: '적어 둔 정기 결제가 없어요 — 매출 · 비용에서 [적기] 로 넣을 수 있어요', heard: ['정기 결제'], rows: [], links: [link], aiText: '' }
  const md = (ymd: string) => (/^\d{4}-\d{2}-\d{2}/.test(ymd) ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}` : '')
  const list = active.map((x) => ({ x, next: nextCharge(x, today) })).sort((a, b) => (a.next || '9999').localeCompare(b.next || '9999') || a.x.name.localeCompare(b.x.name))
  const monthly = active.reduce((sum, x) => sum + monthlyEquivalent(x, settings), 0)
  const rows: CommandRow[] = list.slice(0, 8).map(({ x, next }, i) => ({ label: x.name.slice(0, 40), value: `${moneyText(x.amount, x.currency)} · ${x.cycle === 'yearly' ? '해마다' : '매달'}${next ? ` · 다음 ${md(next)}` : ''}`, strong: i === 0 }))
  const title = `정기 결제 ${active.length}개 — 한 달 약 ${won(monthly)}`
  return {
    kind: 'money',
    ok: true,
    title,
    heard: ['정기 결제'],
    rows,
    notes: [...(active.length > 8 ? [`그 밖에 ${active.length - 8}개 — [매출 · 비용 열기] 에서 모두 볼 수 있어요`] : []), '매출 · 비용 화면의 정기 결제와 같은 목록이에요(해마다 내는 것은 12로 나눠 · 달러는 정해 둔 환율로)'],
    links: [link],
    aiText: [`${title}(규칙 계산 · 그대로)`, ...rows.map((r) => `- ${r.label}: ${r.value}`)].join('\n'),
  }
}
