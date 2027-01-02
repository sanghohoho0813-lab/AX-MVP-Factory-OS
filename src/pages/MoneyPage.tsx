/**
 * 매출 · 비용 (D-142).
 *
 *  위: 달 넘기기 · 네 숫자(들어온 돈 · 들어올 예정 · 나간 돈 · 남는 돈)
 *  매출 탭    계약 수금 항목에서 자동 — 그 달 입금 · 받을 예정 · 미수금, 앞으로 6달, 시기 미정 예상 매출
 *             + D-496 계약 밖 매출은 [매출 적기]로 직접(받았어요 · 받을 예정)
 *  비용 탭    그 달 쓴 돈 + 정기 결제 + 영업자 수수료 · 분류별 · 엑셀(CSV)
 *  정기 결제  매월/해마다 며칠 · 다음 결제일 · 한 달 · 1년 합계 · 달러 환율
 */
import { LoadFailed } from '../components/ui/LoadFailed'
import { useMissedRead } from '../lib/useMissedRead'
import { errorText } from '../lib/errorText'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AiAssist } from '../components/ai/AiAssist'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Download, FileSpreadsheet, Landmark, Plus, Receipt, ReceiptText, Repeat } from 'lucide-react'
import { WorkspaceScope } from '../components/workspace/WorkspaceScope'
import { useToast } from '../components/ui/toastContext'
import { Button } from '../components/ui/Button'
import { Blank, BottomSheet, MetricTile, ScreenTitle, Section } from '../components/ui/primitives'
import { ArrangeArea, ArrangeItem } from '../components/ui/arrange'
import { ExpenseSheet, IncomeSheet, RateSheet, SubscriptionSheet } from '../components/money/MoneySheets'
import { ReceiveSheet } from '../components/money/ReceiveSheet'
import { InvoiceSheet } from '../components/money/InvoiceSheet'
import { InvoiceRowButton } from '../components/money/InvoiceLine'
import type { BankSaved } from '../components/money/BankSheet'
import { duePayments } from '../services/duePayments'
import { monthlyIncome } from '../services/monthlyFee'
import { listClients } from '../services/clientOpsService'
import { todayLocalDate } from '../lib/appClock'
import type { ClientOpsRecord } from '../types/clientOps'
import {
  COST_CATEGORY_LABEL,
  DEFAULT_SETTINGS,
  INCOME_CATEGORY_LABEL,
  PAY_METHOD_LABEL,
  addMonths,
  costCsv,
  toKrw,
  daysBetween,
  isActiveSub,
  krwShort,
  moneyText,
  monthSummary,
  monthlyEquivalent,
  nextCharge,
  outlook,
  rateFor,
  undatedRevenue,
  ymOf,
  type Expense,
  type FinanceSettings,
  type Income,
  type PayMethod,
  type Subscription,
  withRate,
} from '../services/finance/financeCore'
import { listExpenses, listIncomes, listSubscriptions, loadSettings, removeExpense, removeIncome, removeSubscription, saveExpense, saveIncome, patchSettings, saveSubscription } from '../services/finance/financeStore'
import { hintFor } from '../content/sectionHints'

const BankSheet = lazy(() => import('../components/money/BankSheet'))
const TaxPackSheet = lazy(() => import('../components/money/TaxPackSheet'))
const WorkLookSheet = lazy(() => import('../components/money/WorkLookSheet'))
const ReceiptSheet = lazy(() => import('../components/money/ReceiptSheet'))

type Tab = 'revenue' | 'cost' | 'subs'

const ymLabel = (ym: string) => `${ym.slice(0, 4)}년 ${Number(ym.slice(5, 7))}월`
const md = (d: string) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : '')
/** D-1086 줄이 많은 달은 앞부분만 먼저 — 두 줄 남짓 때문에 접지는 않는다 */
const ROWS = 8
const folds = (n: number, open: boolean) => !open && n > ROWS + 2
/** 매출은 아직 못 받은 돈(넷까지) → 방금 받은 돈부터 — 날짜순 그대로 앞을 자르면 미수금 · 방금 적은 돈이 접힌 쪽으로 들어간다 */
function revenueRows<T extends { kind: string }>(lines: readonly T[], open: boolean): readonly T[] {
  if (!folds(lines.length, open)) return lines
  const wait = lines.filter((l) => l.kind !== 'received')
  const got = lines.filter((l) => l.kind === 'received').reverse()
  const head = wait.slice(0, Math.max(4, ROWS - got.length))
  return [...head, ...got.slice(0, ROWS - head.length)]
}
/** 비용은 날짜순 — 접을 때는 오늘까지 나간 것의 끝쪽 여섯과 곧 나갈 것을 남긴다 */
function costRows<T extends { date: string }>(lines: readonly T[], open: boolean, today: string): readonly T[] {
  if (!folds(lines.length, open)) return lines
  const past = lines.filter((l) => l.date <= today).length
  const from = Math.max(0, Math.min(past - 6, lines.length - ROWS))
  return lines.slice(from, from + ROWS)
}
const payText = (p: PayMethod) => (p ? PAY_METHOD_LABEL[p as Exclude<PayMethod, ''>] : '')

/** D-692 '이 달 돈' 한 줄 — 왼쪽 이름(+ 작은 설명) · 오른쪽 숫자. 누르면 그 탭(예전 숫자 칸과 같은 일) */
function MoneyRow({
  tile,
  label,
  value,
  hint,
  tone = 'neutral',
  onClick,
  active,
}: {
  tile: 'in' | 'expected' | 'out'
  label: string
  value: string
  hint?: string
  tone?: 'neutral' | 'success' | 'warning'
  onClick: () => void
  active: boolean
}) {
  const color = tone === 'warning' ? 'text-warning-700' : tone === 'success' ? 'text-success-700' : 'text-slate-900'
  return (
    <button type="button" onClick={onClick} aria-pressed={active} data-money-tile={tile} className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 sm:px-5">
      <span className="min-w-0 flex-1">
        <span className="t-body block break-keep text-slate-700">{label}</span>
        {hint && <span className="t-meta block break-keep text-slate-500">{hint}</span>}
      </span>
      <strong className={`t-body shrink-0 font-bold whitespace-nowrap tabular-nums ${color}`}>{value}</strong>
    </button>
  )
}

function MoneyContent({ workspaceId }: { workspaceId: string | null }) {
  const today = todayLocalDate()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'cost' ? 'cost' : params.get('tab') === 'subs' ? 'subs' : 'revenue'
  const ym = /^\d{4}-\d{2}$/.test(params.get('m') ?? '') ? (params.get('m') as string) : ymOf(today)
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }

  const [records, setRecords] = useState<ClientOpsRecord[]>([])
  const [subs, setSubs] = useState<Subscription[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [incomes, setIncomes] = useState<Income[]>([])
  const [settings, setSettings] = useState<FinanceSettings>(DEFAULT_SETTINGS)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [sheet, setSheet] = useState<{ kind: 'income'; item?: Income } | { kind: 'expense'; item?: Expense } | { kind: 'sub'; item?: Subscription } | { kind: 'rate' } | null>(null)
  const [showEnded, setShowEnded] = useState(false)
  /** 펼친 목록 — 달을 옮기면 다시 접힌다 */
  const [moreOpen, setMoreOpen] = useState('')
  // D-692 머리 단추는 [적기] 하나 — 누르면 매출 · 비용 · 정기 결제 고르는 판(지금 보는 탭 것이 맨 위)
  const [chooser, setChooser] = useState(false)

  // D-1068 처음 읽기에 실패했으면 '0원' 대신 [다시 불러오기]
  const { missed, done: readDone, fail: readFail } = useMissedRead(workspaceId)
  const [reading, setReading] = useState(false)
  const load = useCallback(async () => {
    setReading(true)
    try {
      const [c, s, e, st, inc] = await Promise.all([listClients(workspaceId), listSubscriptions(workspaceId), listExpenses(workspaceId), loadSettings(workspaceId), listIncomes(workspaceId)])
      setRecords(c)
      setSubs(s)
      setExpenses(e)
      setSettings(st)
      setIncomes(inc)
      // 다 읽은 뒤에만 통장 내역과 견준다 — 이미 적은 것을 모른 채 또 적지 않게
      setLoaded(true)
      setError('')
      readDone()
    } catch (cause) {
      if (!readFail()) setError(cause instanceof Error ? cause.message : '불러오지 못했습니다.')
    } finally {
      setReading(false)
    }
  }, [workspaceId, readDone, readFail])
  useEffect(() => {
    void load()
  }, [load])

  const input = useMemo(() => ({ records, subscriptions: subs, expenses, settings, incomes }), [records, subs, expenses, settings, incomes])
  const sum = useMemo(() => monthSummary(input, ym, today), [input, ym, today])
  const ahead = useMemo(() => outlook(input, today, 6), [input, today])
  const undated = useMemo(() => undatedRevenue(records, today), [records, today])
  const assistBuild = useCallback(async () => {
    if (!loaded) throw new Error('unread')
    return (await import('../services/aiAssist/builders')).moneyBundle({ today, ym, records, subscriptions: subs, expenses, settings, incomes })
  }, [loaded, today, ym, records, subs, expenses, settings, incomes])
  const clientName = useCallback((id: string) => records.find((r) => r.id === id)?.companyName ?? '', [records])
  // D-1019 받을 날이 된 돈 한 번에 확인 · 매달 들어오는 돈
  const due = useMemo(() => duePayments(records, today), [records, today])
  const monthly = useMemo(() => monthlyIncome(records, today), [records, today])
  const receiving = params.get('receive') === '1'
  const mergeRecords = (saved: ClientOpsRecord[]) => setRecords((list) => list.map((r) => saved.find((s) => s.id === r.id) ?? r))
  const mergeBank = (s: BankSaved) => {
    if (s.records.length) mergeRecords(s.records)
    if (s.incomes.length || s.removed.incomes.length) setIncomes((l) => [...s.incomes, ...l.filter((x) => !s.removed.incomes.includes(x.id) && !s.incomes.some((y) => y.id === x.id))].sort((a, b) => b.date.localeCompare(a.date)))
    if (s.expenses.length || s.removed.expenses.length) setExpenses((l) => [...s.expenses, ...l.filter((x) => !s.removed.expenses.includes(x.id) && !s.expenses.some((y) => y.id === x.id))].sort((a, b) => b.date.localeCompare(a.date)))
  }
  // D-1071 영수증을 적었으면 닫을 때 적힌 곳(그 달 비용)을 보여 준다
  const receiptYm = useRef('')
  const closeReceipts = () => {
    const wrote = receiptYm.current
    receiptYm.current = ''
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.delete('receipt')
      if (wrote) {
        n.set('tab', 'cost')
        if (wrote === ymOf(today)) n.delete('m')
        else n.set('m', wrote)
      }
      return n
    }, { replace: true })
  }
  const isPast = ym < ymOf(today)
  const toGo = sum.cost.total - sum.costSoFar
  const isNow = ym === ymOf(today)

  const activeSubs = subs.filter((s) => isActiveSub(s, today)).sort((a, b) => nextCharge(a, today).localeCompare(nextCharge(b, today)))
  const endedSubs = subs.filter((s) => !isActiveSub(s, today))
  const subMonthly = activeSubs.reduce((s, x) => s + monthlyEquivalent(x, settings), 0)
  const recentNames = useMemo(() => {
    const seen = new Map<string, Expense>()
    for (const e of expenses) if (!seen.has(e.name)) seen.set(e.name, e)
    return [...seen.values()].slice(0, 6).map((e) => ({ name: e.name, category: e.category }))
  }, [expenses])

  const downloadCsv = () => {
    const blob = new Blob([costCsv(sum.cost, clientName)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    // 한글 파일 이름은 일부 브라우저에서 'download' 로 바뀐다 — 어디서나 같은 영문 이름
    a.download = `expenses-${ym}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    // 바로 지우면 내려받기가 시작되기 전에 주소가 사라진다
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  }

  // D-496 매출 저장 — 새로 적기 · 고치기 · '받았어요' 한 번
  const putIncome = async (v: Omit<Income, 'id' | 'createdAt' | 'updatedAt'>, prev?: Income) => {
    const saved = await saveIncome(workspaceId, { ...v, id: prev?.id, createdAt: prev?.createdAt })
    setIncomes((list) => [saved, ...list.filter((x) => x.id !== saved.id)].sort((a, b) => b.date.localeCompare(a.date)))
    return saved
  }
  const markReceived = async (it: Income) => {
    try {
      await putIncome({ ...it, received: true, date: today }, it)
      showToast(`${it.name} 받은 돈으로 바꿨습니다`)
    } catch {
      showToast('저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.')
    }
  }

  const maxBar = Math.max(1, ...ahead.map((m) => Math.max(m.revenue.received + m.revenue.expected, m.cost.total)))

  if (missed) return <LoadFailed title="매출 · 비용" busy={reading} onRetry={() => void load()} />

  return (
    <div className="flex flex-col gap-5">
      <ScreenTitle
        title="매출 · 비용"
        sub="매출은 계약 · 수금에서 저절로(그 밖 매출은 직접 적기) · 비용은 정기 결제와 쓴 돈"
        actions={
          // D-692(토스처럼 ②) 예전 [매출 적기] [비용 적기] [정기 결제] 셋이 휴대폰에서 두 줄 — 이제 [적기] 하나 → 고르는 판
          <Button variant="primary" onClick={() => setChooser(true)} data-testid="money-write">
            <Plus aria-hidden="true" className="size-4" /> 적기
          </Button>
        }
      />
      {receiving && <ReceiveSheet records={records} today={today} workspaceId={workspaceId} onSaved={mergeRecords} onClose={() => setParam('receive', '')} onBank={() => setParams((p) => { const n = new URLSearchParams(p); n.delete('receive'); n.set('bank', '1'); return n }, { replace: true })} />}
      {/* D-1029 세금계산서 챙기기 — 설정을 읽은 뒤에만(안 읽고 물으면 이미 고른 답을 덮는다) */}
      {params.get('invoice') === '1' && loaded && <InvoiceSheet records={records} settings={settings.invoice} today={today} workspaceId={workspaceId} onSettings={(invoice) => setSettings((now) => ({ ...now, invoice }))} onSaved={mergeRecords} onClose={() => setParam('invoice', '')} />}
      {/* D-1020 통장 내역 — 읽기 규칙은 이 창을 열 때만 불러온다 */}
      {params.get('bank') === '1' && loaded && (
        <Suspense fallback={null}>
          <BankSheet records={records} subscriptions={subs} expenses={expenses} incomes={incomes} settings={settings} workspaceId={workspaceId} onSaved={mergeBank} onClose={() => setParam('bank', '')} />
        </Suspense>
      )}
      {/* D-1071 영수증 사진으로 적기 — 사진 읽는 부품은 이 창을 열 때만 */}
      {params.get('receipt') === '1' && loaded && (
        <Suspense fallback={null}>
          <ReceiptSheet records={records} subscriptions={subs} expenses={expenses} settings={settings} today={today} workspaceId={workspaceId} onSaved={(x) => { mergeBank(x); if (x.expenses.length) receiptYm.current = ymOf(x.expenses.reduce((d, e) => (e.date > d ? e.date : d), '')) }} onClose={closeReceipts} />
        </Suspense>
      )}
      {/* D-1129 무슨 일로 벌었나 — 말로 짚은 기간(?look=1&from=…)이 있으면 그 기간으로 */}
      {params.get('look') !== null && loaded && (
        <Suspense fallback={null}>
          <WorkLookSheet
            records={records}
            incomes={incomes}
            today={today}
            start={params.get('look') === 'all' ? 'all' : 'recent'}
            span={/^\d{4}-\d{2}-\d{2}$/.test(params.get('from') ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('to') ?? '') ? { from: params.get('from') as string, to: params.get('to') as string, label: params.get('span') || '말한 기간' } : null}
            onClose={() => setParams((p) => { const n = new URLSearchParams(p); for (const k of ['look', 'from', 'to', 'span']) n.delete(k); return n }, { replace: true })}
          />
        </Suspense>
      )}
      {/* D-1046 세무사에게 보낼 자료 — 있는 매출 · 비용 줄을 기간으로 모아 엑셀 하나로 */}
      {params.get('tax') === '1' && loaded && (
        <Suspense fallback={null}>
          <TaxPackSheet input={input} today={today} workspaceId={workspaceId} onSettings={setSettings} onClose={() => setParam('tax', '')} />
        </Suspense>
      )}
      {chooser && (
        <BottomSheet title="무엇을 적을까요?" onClose={() => setChooser(false)}>
          <ul className="-my-2 flex flex-col divide-y divide-slate-100" data-testid="money-write-choices">
            {(
              [
                { kind: 'income', tab: 'revenue', testid: 'income-open', label: '매출 적기', desc: '계약 밖 매출 — 강의료 · 자문료 같은 것', Icon: Plus },
                { kind: 'expense', tab: 'cost', testid: 'expense-open', label: '비용 적기', desc: '그때그때 쓴 돈 — 교통 · 식대 · 수수료', Icon: Receipt },
                { kind: 'sub', tab: 'subs', testid: 'sub-open', label: '정기 결제 넣기', desc: '매달 · 해마다 나가는 것 — ChatGPT · Claude', Icon: Repeat },
                { kind: 'bank', tab: '', testid: 'bank-open', label: '통장 내역으로 한 번에', desc: '은행 엑셀을 넣으면 어느 업체 돈인지 짚어 줘요', Icon: Landmark },
                { kind: 'invoice', tab: '', testid: 'invoice-choice', label: '세금계산서 챙기기', desc: '받은 돈마다 언제까지 발행할지 알려 줘요', Icon: ReceiptText },
                { kind: 'tax', tab: '', testid: 'tax-open', label: '세무사에게 보낼 자료', desc: '부가세 신고 때 매출 · 비용을 엑셀 하나로', Icon: FileSpreadsheet },
              ] as const
            )
              .slice()
              // 지금 보는 탭의 것이 맨 위(D-496 '지금 탭 단추가 진하게' 와 같은 뜻)
              .sort((a, b) => Number(b.tab === tab) - Number(a.tab === tab))
              .map((c) => (
                <li key={c.label}>
                  <button
                    type="button"
                    data-testid={c.testid}
                    data-current={c.tab === tab ? '1' : undefined}
                    data-guide={c.kind === 'bank' ? 'fn-bank' : c.kind === 'invoice' ? 'fn-invoice' : c.kind === 'tax' ? 'fn-tax-pack' : undefined}
                    onClick={() => {
                      setChooser(false)
                      if (c.kind === 'bank' || c.kind === 'invoice' || c.kind === 'tax') setParam(c.kind, '1')
                      else setSheet({ kind: c.kind })
                    }}
                    className="tap flex w-full items-center gap-3 rounded-(--radius-control) px-1 py-3 text-left hover:bg-slate-50"
                  >
                    <span className={`flex size-11 shrink-0 items-center justify-center rounded-full border ${c.tab === tab ? 'border-brand-500 text-brand-700' : 'border-slate-200 text-slate-600'}`}>
                      <c.Icon aria-hidden="true" className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="t-body block font-semibold text-slate-900">{c.label}</span>
                      <span className="t-sub block break-keep text-slate-500">{c.desc}</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-slate-300" />
                  </button>
                </li>
              ))}
          </ul>
        </BottomSheet>
      )}
      {error && (
        <p role="alert" className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-danger-700">
          {error}
        </p>
      )}

      {/* D-287 화면 꾸미기 — 칸 순서 · 오늘만 숨기기 · 계속 숨기기(경로 줄 [화면 꾸미기]) */}
      <ArrangeArea page="money" title="매출 · 비용" className="flex flex-col gap-5">
        <ArrangeItem id="assist" label="AI 도우미" hint="가장 큰 비용 · 1년 지출 · 들어올 돈 · 직접 묻기">
          {/* D-239: 매출 · 비용 AI 도우미 — 가장 큰 비용 · 1년 예상 지출 · 줄일 비용 · 들어올 돈(예전 'AI 자리 · 준비 중' 단추를 실제로) */}
          <AiAssist page="money" title="매출 · 비용" presets={['money.top', 'money.year', 'money.cut', 'money.in']} build={assistBuild} />
        </ArrangeItem>
        <ArrangeItem id="summary" label="이 달 돈" hint="달 고르기 · 들어온 돈 · 예상 · 쓴 돈">
          {/* D-631 칸 안의 것들 사이를 띄운다 — 달 고르기와 숫자 칸이 2px 로 붙어 있었다(꾸미기 칸은 안의 간격을 주지 않는다) */}
          <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2" data-testid="money-month">
            <button type="button" aria-label="이전 달" onClick={() => setParam('m', addMonths(ym, -1))} className="tap flex size-11 items-center justify-center rounded-(--radius-control) border border-slate-200 bg-white text-slate-600 hover:bg-slate-50">
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <h2 className="t-section min-w-[8.5rem] text-center text-slate-900" data-testid="money-month-label">
              {/* 휴대폰에서 올해 달은 '12월' 만 — 지난해 · 내년이면 해까지 */}
              {ym.slice(0, 4) === today.slice(0, 4) && <span className="max-sm:sr-only">{ym.slice(0, 4)}년 </span>}
              {ym.slice(0, 4) === today.slice(0, 4) ? `${Number(ym.slice(5, 7))}월` : ymLabel(ym)}
            </h2>
            <button type="button" aria-label="다음 달" onClick={() => setParam('m', addMonths(ym, 1))} className="tap flex size-11 items-center justify-center rounded-(--radius-control) border border-slate-200 bg-white text-slate-600 hover:bg-slate-50">
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
            {!isNow && (
              <Button size="sm" variant="ghost" onClick={() => setParam('m', '')}>
                이번 달로
              </Button>
            )}
          </div>

          {/* D-692(토스처럼 ②) 같은 크기 네 칸 → '남는 돈' 하나를 크게 + 들어온 돈 · 들어올 예정 · 나간 돈은 아래 줄.
              숫자 넷은 그대로(남는 돈 = 들어온 돈 + 들어올 예정 − 나간 돈) · 줄을 누르면 그 탭으로(예전 칸과 같음) */}
          <section aria-label="이 달 돈" className="overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="money-tiles">
            <div className="px-4 pt-4 pb-3 sm:px-5" data-money-tile="net">
              <span className="t-sub block text-slate-500">
                {Number(ym.slice(5, 7))}월 {isPast ? '남은 돈' : '남는 돈'}
              </span>
              <strong className={`mt-0.5 block text-[2rem] leading-tight font-extrabold tracking-tight tabular-nums sm:text-[2.25rem] ${(isPast ? sum.netSoFar : sum.netExpected) < 0 ? 'text-danger-700' : 'text-slate-900'}`}>
                {/* D-1069 읽는 동안 '0원' 이라고 하지 않는다 */}
                {loaded ? krwShort(isPast ? sum.netSoFar : sum.netExpected) : '…'}
              </strong>
              {!isPast && sum.netSoFar !== 0 && <span className="t-meta block text-slate-500">지금까지 {krwShort(sum.netSoFar)}</span>}
            </div>
            <div className="flex flex-col divide-y divide-slate-100 border-t border-slate-100">
              <MoneyRow tile="in" label="들어온 돈" value={loaded ? krwShort(sum.revenue.received) : '…'} tone={sum.revenue.received > 0 ? 'success' : 'neutral'} onClick={() => setParam('tab', '')} active={tab === 'revenue'} />
              <MoneyRow
                tile="expected"
                label={isPast ? '못 받고 지난 돈' : '들어올 예정'}
                value={loaded ? krwShort(isPast ? sum.revenue.overdue : sum.revenue.expected) : '…'}
                hint={isPast ? '그 달에 받기로 했는데 아직 못 받은 돈' : sum.revenue.overdue > 0 ? (sum.revenue.overdue === sum.revenue.expected ? undefined : `그중 미수금 ${krwShort(sum.revenue.overdue)}`) : undefined}
                tone={sum.revenue.overdue > 0 ? 'warning' : 'neutral'}
                onClick={() => setParam('tab', '')}
                active={tab === 'revenue'}
              />
              {/* D-1042 아직 안 나간 정기 결제를 '나간 돈' 이라고 하지 않는다 — 남는 돈 셈(들어온 + 예정 − 이달 비용 전부)은 그대로 */}
              <MoneyRow tile="out" label={toGo > 0 ? '나가는 돈' : '나간 돈'} value={loaded ? krwShort(sum.cost.total) : '…'} hint={sum.cost.total > 0 ? toGo > 0 ? `지금까지 ${krwShort(sum.costSoFar)} · 앞으로 ${krwShort(toGo)}` : `정기 ${krwShort(sum.cost.subscriptions)} · 쓴 돈 ${krwShort(sum.cost.expenses)}${sum.cost.agent ? ` · 수수료 ${krwShort(sum.cost.agent)}` : ''}` : undefined} onClick={() => setParam('tab', 'cost')} active={tab === 'cost'} />
            </div>
          </section>
          </div>
        </ArrangeItem>
        <ArrangeItem id="main" label="매출 · 비용 · 정기 결제" hint="탭과 목록">
          <div className="flex flex-col gap-3">
          <div role="tablist" className="flex max-w-xl rounded-(--radius-control) border border-slate-200 bg-slate-50 p-0.5">
            {(
              [
                ['revenue', '매출'],
                ['cost', '비용'],
                ['subs', `정기 결제 ${activeSubs.length}`],
              ] as [Tab, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={`money-tab-${k}`} data-guide={`fn-money-${k}`} onClick={() => setParam('tab', k === 'revenue' ? '' : k)} className={`tap t-body flex-1 rounded-[8px] px-3 py-2 font-semibold ${tab === k ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500'}`}>
                {l}
              </button>
            ))}
          </div>

          {tab === 'revenue' && (
            <>
              {isNow && due.length > 0 && (
                <button type="button" onClick={() => setParam('receive', '1')} data-testid="receive-open" data-guide="fn-receive" className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-2.5 text-left hover:bg-slate-50 sm:px-5">
                  <Check aria-hidden="true" className="size-5 shrink-0 text-slate-500" />
                  <span className="t-body min-w-0 flex-1 font-semibold break-keep text-slate-900">
                    받을 날이 된 돈 {due.length}건
                  </span>
                  <span className="t-sub hidden shrink-0 font-semibold text-brand-700 sm:inline">한 번에 확인</span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                </button>
              )}
              {isNow && loaded && <InvoiceRowButton records={records} settings={settings.invoice} today={today} onOpen={() => setParam('invoice', '1')} />}
              <Section title={`${Number(ym.slice(5, 7))}월 매출`} hint={hintFor('매출 상세')} count={sum.revenue.lines.length}>
                {sum.revenue.lines.length === 0 ? (
                  <Blank title={!loaded ? '불러오는 중…' : isPast ? '이 달에 들어온 돈이 없어요.' : '이번 달 받을 돈이 아직 없어요. 업체 수금에 적으면 여기로 저절로 와요.'} />
                ) : (
                  <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="revenue-list">
                    {revenueRows(sum.revenue.lines, moreOpen === `rev:${ym}`).map((l) => {
                      const inc = l.source === 'manual' ? incomes.find((x) => x.id === l.incomeId) : undefined
                      const badge = (
                        <span className={`t-meta rounded-full px-2 py-0.5 font-semibold ${l.refund ? 'bg-slate-100 text-slate-700' : l.kind === 'received' ? 'bg-success-50 text-success-700' : l.kind === 'overdue' ? 'bg-danger-50 text-danger-700' : 'bg-brand-50 text-brand-700'}`}>
                          {l.refund ? '돌려줌' : l.kind === 'received' ? '입금 완료' : l.kind === 'overdue' ? '미수금' : '받을 예정'}
                        </span>
                      )
                      if (inc) {
                        // D-496 직접 적은 매출 — 누르면 고치기 · 아직이면 [받았어요] 한 번
                        return (
                          <li key={`inc:${inc.id}`} className="flex items-start gap-3 px-4 py-3 sm:px-5" data-testid="revenue-line" data-kind={l.kind} data-source="manual">
                            <button type="button" onClick={() => setSheet({ kind: 'income', item: inc })} className="tap flex min-w-0 flex-1 flex-col gap-0.5 text-left" data-testid="income-row">
                              <span className="t-body break-keep font-semibold text-slate-900 hover:text-brand-700">{inc.name}</span>
                              <span className="t-sub text-slate-500">
                                {INCOME_CATEGORY_LABEL[inc.category]} · 직접 적음
                                {l.clientName ? ` · ${l.clientName}` : ''}
                                {` · ${md(inc.date)}`}
                              </span>
                            </button>
                            <span className="flex shrink-0 flex-col items-end gap-1">
                              <strong className="t-body font-semibold text-slate-900 tabular-nums" title={`${l.amount.toLocaleString('ko-KR')}원`}>{krwShort(l.amount)}</strong>
                              {badge}
                              {!inc.received && (
                                <Button size="sm" variant="secondary" onClick={() => void markReceived(inc)} data-testid="income-mark-received">
                                  <Check aria-hidden="true" className="size-4" /> 받았어요
                                </Button>
                              )}
                            </span>
                          </li>
                        )
                      }
                      return (
                      <li key={`${l.clientId}:${l.feeId}`} className="flex items-start gap-3 px-4 py-3 sm:px-5" data-testid="revenue-line" data-kind={l.kind}>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <Link to={`/ops/clients/${l.clientId}?tab=fees`} className="tap t-body truncate font-semibold text-slate-900 hover:text-brand-700 hover:underline">
                            {l.clientName}
                          </Link>
                          <span className="t-sub text-slate-500">
                            {l.label}
                            {l.date ? ` · ${md(l.date)}` : ' · 지금 청구할 수 있음'}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-0.5">
                          <strong className="t-body font-semibold text-slate-900 tabular-nums" title={`${l.amount.toLocaleString('ko-KR')}원`}>{krwShort(l.amount)}</strong>
                          {badge}
                        </span>
                      </li>
                      )
                    })}
                  </ul>
                )}
                {folds(sum.revenue.lines.length, moreOpen === `rev:${ym}`) && (
                  <button type="button" onClick={() => setMoreOpen(`rev:${ym}`)} data-testid="money-more" className="tap t-sub min-h-11 self-center px-4 font-semibold text-brand-700 hover:underline">
                    {sum.revenue.lines.length - ROWS}건 더 보기
                  </button>
                )}
              </Section>

              {/* D-627 글자 수 한도 — 6달 예상 · 시기 미정은 접은 한 줄(누르면 펼침 · 이 기기에 기억) */}
              <Section title="6달 예상" fold={{ id: 'money.outlook' }}>
                {monthly.amount > 0 && (
                  <p className="t-body break-keep text-slate-900" data-testid="money-monthly">
                    매달 들어오는 돈 <b>{moneyText(monthly.amount, 'KRW')}</b>
                    <span className="t-sub text-slate-600"> · {monthly.clients}곳</span>
                  </p>
                )}
                <ul className="flex flex-col gap-2 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-3 sm:px-5" data-testid="money-outlook">
                  {ahead.map((m) => {
                    const inn = m.revenue.received + m.revenue.expected
                    return (
                      <li key={m.ym}>
                        <button type="button" onClick={() => setParam('m', m.ym)} className="tap grid w-full grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-1 text-left">
                          <span className={`t-sub font-semibold ${m.ym === ym ? 'text-brand-700' : 'text-slate-700'}`}>{Number(m.ym.slice(5, 7))}월</span>
                          <span className="flex flex-col gap-1">
                            <span className="flex items-center gap-2">
                              <span className="h-2.5 rounded-full bg-success-500" style={{ width: `${Math.max(2, (inn / maxBar) * 100)}%` }} aria-hidden="true" />
                              <span className="t-meta whitespace-nowrap text-slate-600 tabular-nums">들어옴 {krwShort(inn)}</span>
                            </span>
                            <span className="flex items-center gap-2">
                              <span className="h-2.5 rounded-full bg-slate-400" style={{ width: `${Math.max(2, (m.cost.total / maxBar) * 100)}%` }} aria-hidden="true" />
                              <span className="t-meta whitespace-nowrap text-slate-600 tabular-nums">나감 {krwShort(m.cost.total)}</span>
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p className="t-sub text-slate-500">미래 달의 나감은 지금 쓰는 정기 결제만 셉니다(그때그때 쓸 돈은 아직 모름).</p>
              </Section>

              {undated.total > 0 && (
                <Section title="시기 미정인 돈" hint={hintFor('받을 시기가 아직 안 정해진 돈')} count={undated.byClient.length} fold={{ id: 'money.undated', /* 휴대폰은 펼치면 맨 위에 보인다(첫 화면 글자 수) */ summary: <span className="max-sm:hidden">{krwShort(undated.total)}</span> }}>
                  <div className="rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-3 sm:px-5" data-testid="money-undated">
                    <p className="t-body font-semibold text-slate-900">{krwShort(undated.total)}</p>
                    <p className="t-sub text-slate-500">조건 대기(정책자금 조달 후 등) {krwShort(undated.waiting)} · 받을 날 미정 {krwShort(undated.undated)} · 아직 안 나눈 계약금액 {krwShort(undated.unplanned)}</p>
                    <ul className="mt-2 flex flex-col gap-1">
                      {undated.byClient.slice(0, 5).map((c) => (
                        <li key={c.clientId} className="t-sub flex items-baseline gap-2">
                          <Link to={`/ops/clients/${c.clientId}?tab=fees`} className="tap truncate font-semibold text-slate-800 hover:text-brand-700 hover:underline">
                            {c.clientName}
                          </Link>
                          <span className="truncate text-slate-500">{c.why}</span>
                          <span className="ml-auto shrink-0 tabular-nums text-slate-700">{krwShort(c.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </Section>
              )}
              {loaded && (records.some((r) => r.fees.some((f) => f.receivedAt)) || incomes.some((i) => i.received)) && (
                <button type="button" onClick={() => setParam('look', '1')} data-testid="work-look-open" data-guide="fn-work-look" className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-2.5 text-left hover:bg-slate-50 sm:px-5">
                  <span className="t-body min-w-0 flex-1 font-semibold break-keep text-slate-900">무슨 일로 벌었나</span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                </button>
              )}
            </>
          )}

          {tab === 'cost' && (
            <>
              {sum.cost.byCategory.length > 0 && (
                <Section title="어디에 썼나">
                  <ul className="flex flex-col gap-1.5 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-3 sm:px-5" data-testid="cost-categories">
                    {sum.cost.byCategory.map((c) => (
                      <li key={c.category} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3">
                        <span className="t-sub truncate text-slate-700">{COST_CATEGORY_LABEL[c.category]}</span>
                        <span className="h-2.5 rounded-full bg-brand-400" style={{ width: `${Math.max(3, (c.krw / Math.max(1, sum.cost.byCategory[0].krw)) * 100)}%` }} aria-hidden="true" />
                        <span className="t-sub text-right font-semibold text-slate-800 tabular-nums">{krwShort(c.krw)}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              <Section
                title={`${Number(ym.slice(5, 7))}월 나간 돈`}
                hint={hintFor('나간 돈 상세')}
                count={sum.cost.lines.length}
                action={
                  sum.cost.lines.length > 0 ? (
                    <Button size="sm" variant="secondary" onClick={downloadCsv} data-testid="cost-csv">
                      <Download aria-hidden="true" className="size-4" /> 엑셀(CSV)
                    </Button>
                  ) : undefined
                }
              >
                {folds(sum.cost.lines.length, moreOpen === `cost:${ym}`) && (
                  <button type="button" onClick={() => setMoreOpen(`cost:${ym}`)} data-testid="money-more" className="tap t-sub min-h-11 self-center px-4 font-semibold text-brand-700 hover:underline">
                    {sum.cost.lines.length - ROWS}건 더 보기
                  </button>
                )}
                {sum.cost.lines.length === 0 ? (
                  <Blank title="이 달에 적은 비용이 없어요. 위 [적기]로 넣어요." />
                ) : (
                  <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="cost-list">
                    {costRows(sum.cost.lines, moreOpen === `cost:${ym}`, today).map((l) => {
                      const exp = l.source === 'expense' ? expenses.find((e) => `exp:${e.id}` === l.id) : undefined
                      const sub = l.source === 'subscription' ? subs.find((s) => `sub:${s.id}` === l.id) : undefined
                      const open = exp ? () => setSheet({ kind: 'expense', item: exp }) : sub ? () => setSheet({ kind: 'sub', item: sub }) : undefined
                      return (
                        <li key={l.id} data-testid="cost-line" data-source={l.source}>
                          <button type="button" onClick={open} disabled={!open} className="tap flex w-full items-start gap-3 px-4 py-3 text-left enabled:hover:bg-slate-50 sm:px-5">
                            <span className="t-sub w-12 shrink-0 pt-0.5 text-slate-500 tabular-nums">{Number(l.date.slice(5, 7))}/{Number(l.date.slice(8, 10))}</span>
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="t-body break-keep font-semibold text-slate-900">{l.name}</span>
                              <span className="t-sub text-slate-500">
                                {COST_CATEGORY_LABEL[l.category]}
                                {l.source === 'subscription' ? ' · 정기 결제' : l.source === 'agent' ? ' · 영업자 정산' : ''}
                                {payText(l.payMethod) ? ` · ${payText(l.payMethod)}` : ''}
                                {l.clientId && l.source === 'expense' ? ` · ${clientName(l.clientId)}` : ''}
                              </span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end">
                              <strong className="t-body font-semibold text-slate-900 tabular-nums">{l.krw.toLocaleString('ko-KR')}원</strong>
                              {l.currency === 'USD' && <span className="t-meta text-slate-500">{moneyText(l.amount, 'USD')}</span>}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Section>
            </>
          )}

          {tab === 'subs' && (
            <>
              <section className="grid grid-cols-2 gap-2.5 xl:grid-cols-4" aria-label="정기 결제 합계" data-testid="subs-summary">
                <MetricTile label="매달 나가는 돈" value={krwShort(subMonthly)} hint={`쓰는 중 ${activeSubs.length}개 · 연 결제는 12로 나눔`} hintOnMobile />
                <MetricTile label="1년이면" value={krwShort(subMonthly * 12)} hint="지금 쓰는 것 그대로라면" hintOnMobile />
              </section>
              <button type="button" onClick={() => setSheet({ kind: 'rate' })} className="tap t-sub self-start text-slate-600 hover:text-brand-700" data-testid="rate-open">
                1달러 = {settings.usdKrw.toLocaleString('ko-KR')}원{settings.rateSet ? '' : ' (가정)'} · <span className="font-semibold text-brand-700 underline">환율 바꾸기</span>
              </button>
              {activeSubs.length === 0 ? (
                <Blank title="정기 결제가 없어요. 위 [적기]로 넣으면 결제일 전에 오늘 화면에서 알려 드려요." />
              ) : (
                <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="subs-list">
                  {activeSubs.map((s) => {
                    const next = nextCharge(s, today)
                    const left = next ? daysBetween(today, next) : null
                    return (
                      <li key={s.id} data-testid="sub-row">
                        <button type="button" onClick={() => setSheet({ kind: 'sub', item: s })} className="tap flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-slate-50 sm:px-5">
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="t-body truncate font-semibold text-slate-900">{s.name}</span>
                            <span className="t-sub text-slate-500">
                              {s.cycle === 'monthly' ? `매월 ${s.billingDay}일` : `해마다 ${s.billingMonth}월 ${s.billingDay}일`} · {COST_CATEGORY_LABEL[s.category]}
                              {payText(s.payMethod) ? ` · ${payText(s.payMethod)}` : ''}
                            </span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-0.5">
                            <strong className="t-body font-semibold text-slate-900 tabular-nums">{moneyText(s.amount, s.currency)}</strong>
                            {s.currency === 'USD' && <span className="t-meta text-slate-500 tabular-nums">≈ {Math.round(s.amount * settings.usdKrw).toLocaleString('ko-KR')}원</span>}
                            {next && (
                              <span className={`t-meta font-semibold ${left !== null && left <= 3 ? 'text-danger-700' : 'text-slate-500'}`} data-testid="sub-next">
                                다음 {md(next)}
                                {left === 0 ? ' · 오늘' : left !== null && left <= 7 ? ` · D-${left}` : ''}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
              {endedSubs.length > 0 && (
                <div>
                  <button type="button" onClick={() => setShowEnded((v) => !v)} className="tap t-sub font-semibold text-slate-500" aria-expanded={showEnded}>
                    해지한 것 {endedSubs.length}개 {showEnded ? '접기' : '보기'}
                  </button>
                  {showEnded && (
                    <ul className="mt-2 flex flex-col divide-y divide-slate-100 rounded-(--radius-panel) border border-slate-200 bg-white opacity-80">
                      {endedSubs.map((s) => (
                        <li key={s.id}>
                          <button type="button" onClick={() => setSheet({ kind: 'sub', item: s })} className="tap flex w-full items-center gap-3 px-4 py-3 text-left">
                            <span className="t-body flex-1 truncate text-slate-700">{s.name}</span>
                            <span className="t-sub text-slate-500">{md(s.endDate)} 해지</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
          </div>
        </ArrangeItem>
      </ArrangeArea>
      {sheet?.kind === 'income' && (
        <IncomeSheet
          initial={sheet.item}
          today={today}
          clients={records.filter((r) => !r.archivedAt).map((r) => ({ id: r.id, name: r.companyName, hasFees: r.fees.some((f) => typeof f.amount === 'number' && f.amount > 0) }))}
          onClose={() => setSheet(null)}
          onSave={async (v) => {
            const saved = await putIncome(v, sheet.item)
            setSheet(null)
            if (tab !== 'revenue') setParam('tab', '')
            if (ymOf(saved.date) !== ym) setParam('m', ymOf(saved.date))
            showToast(`${saved.name} ${saved.amount.toLocaleString('ko-KR')}원 ${saved.received ? '받은 돈으로' : '받을 돈으로'} 적었습니다`)
          }}
          onDelete={
            sheet.item
              ? async () => {
                  const it = sheet.item as Income
                  try {
                    await removeIncome(workspaceId, it.id)
                  } catch (cause) {
                    // D-1025 못 지웠으면 창을 연 채 알린다(아무 말 없이 그대로였다)
                    showToast(errorText(cause, '지우지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
                    return
                  }
                  setIncomes((prev) => prev.filter((x) => x.id !== it.id))
                  setSheet(null)
                  showToast('매출을 지웠습니다')
                }
              : undefined
          }
        />
      )}
      {sheet?.kind === 'expense' && (
        <ExpenseSheet
          initial={sheet.item}
          today={today}
          settings={settings}
          recentNames={recentNames}
          onReceipt={() => {
            setSheet(null)
            setParam('receipt', '1')
          }}
          clients={records.filter((r) => !r.archivedAt).map((r) => ({ id: r.id, name: r.companyName }))}
          onClose={() => setSheet(null)}
          onSave={async (v) => {
            // D-149: 달러 비용은 적는 순간의 환율을 함께 남긴다(고칠 때는 처음 환율 그대로 — 통화를 바꿨으면 지금 환율)
            // D-211: 새로 적는 달러 비용은 그 날짜가 속한 달의 환율로(지난 달 비용을 오늘 환율로 적지 않는다)
            const rate = v.currency === 'USD' ? (sheet.item?.currency === 'USD' && sheet.item.usdKrw ? sheet.item.usdKrw : rateFor(settings, ymOf(v.date))) : undefined
            const saved = await saveExpense(workspaceId, { ...v, ...(rate ? { usdKrw: rate } : {}), id: sheet.item?.id, createdAt: sheet.item?.createdAt })
            setExpenses((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)].sort((a, b) => b.date.localeCompare(a.date)))
            setSheet(null)
            if (ymOf(saved.date) !== ym) setParam('m', ymOf(saved.date))
            showToast(`${saved.name} ${moneyText(saved.amount, saved.currency)} 적었습니다`)
          }}
          onDelete={
            sheet.item
              ? async () => {
                  const it = sheet.item as Expense
                  try {
                    await removeExpense(workspaceId, it.id)
                  } catch (cause) {
                    // D-1025 못 지웠으면 창을 연 채 알린다(아무 말 없이 그대로였다)
                    showToast(errorText(cause, '지우지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
                    return
                  }
                  setExpenses((prev) => prev.filter((x) => x.id !== it.id))
                  setSheet(null)
                  showToast('비용을 지웠습니다')
                }
              : undefined
          }
        />
      )}
      {sheet?.kind === 'sub' && (
        <SubscriptionSheet
          initial={sheet.item}
          today={today}
          settings={settings}
          onClose={() => setSheet(null)}
          onSave={async (v) => {
            const saved = await saveSubscription(workspaceId, { ...v, id: sheet.item?.id, createdAt: sheet.item?.createdAt })
            setSubs((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)])
            setSheet(null)
            const n = nextCharge(saved, today)
            showToast(saved.endDate ? `${saved.name} 해지로 적었습니다` : `${saved.name} ${moneyText(saved.amount, saved.currency)}${saved.currency === 'USD' ? `(약 ${krwShort(toKrw(saved.amount, 'USD', settings))})` : ''} — 다음 결제 ${md(n)}`)
          }}
          onDelete={
            sheet.item
              ? async () => {
                  const it = sheet.item as Subscription
                  try {
                    await removeSubscription(workspaceId, it.id)
                  } catch (cause) {
                    // D-1025 못 지웠으면 창을 연 채 알린다(아무 말 없이 그대로였다)
                    showToast(errorText(cause, '지우지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
                    return
                  }
                  setSubs((prev) => prev.filter((x) => x.id !== it.id))
                  setSheet(null)
                  showToast('정기 결제를 지웠습니다')
                }
              : undefined
          }
        />
      )}
      {sheet?.kind === 'rate' && (
        <RateSheet
          settings={settings}
          onClose={() => setSheet(null)}
          onSave={async (s) => {
            // D-150: 환율을 바꾸면 이번 달부터 — 지난 달 달러 정기 결제는 예전 환율 그대로
            try {
              setSettings(await patchSettings(workspaceId, (now) => (s.usdKrw !== now.usdKrw ? withRate(now, s.usdKrw, ymOf(today)) : { ...now, ...s })))
            } catch {
              // D-211: 저장이 막히면 창을 그대로 두고 알린다(예전: 아무 말 없이 멈춰 있었다)
              showToast('환율을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.')
              return
            }
            setSheet(null)
            showToast(`1달러 = ${s.usdKrw.toLocaleString('ko-KR')}원으로 셉니다`)
          }}
        />
      )}
    </div>
  )
}

export default function MoneyPage() {
  return <WorkspaceScope>{(ctx) => <MoneyContent workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}
