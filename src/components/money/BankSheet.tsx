/**
 * D-1020 통장 내역으로 확인 — ① 은행에서 내려받은 파일(또는 붙여넣기) → ② 들어온 돈 · 나간 돈을 나눠 보고 고른 것만 적는다.
 *
 * 업체 이름과 금액이 모두 맞는 줄만 켠 채로 보여 준다. 나머지는 사람이 켠 것만 적는다.
 * 파일은 이 브라우저 안에서만 읽는다(서버 · AI 로 보내지 않음). 규칙은 services/bankStatement · 저장은 services/bankSave.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, FileSpreadsheet } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ClientOpsRecord } from '../../types/clientOps'
import { BANK_FILE_ROWS, matchIns, matchOuts, optionParts, readBank, type BankIn, type BankOption, type BankOut } from '../../services/bankStatement'
import { saveIns, saveOuts, undoBank, type BankDone } from '../../services/bankSave'
import { readTableFile } from '../../services/clientBulkFile'
import { COST_CATEGORY_LABEL, COST_CATEGORY_ORDER, INCOME_CATEGORY_LABEL, INCOME_CATEGORY_ORDER, type CostCategory, type Expense, type FinanceSettings, type Income, type IncomeCategory, type Subscription } from '../../services/finance/financeCore'
import { useBrandProfile } from '../../services/brandProfile'
import { errorText } from '../../lib/errorText'
import { formatKrw } from '../../lib/format'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const PAGE = 10
/** 화면 읽기용 줄 이름 — 같은 사람이 여러 번 보낸 줄을 날짜 · 금액으로 가른다 */
const lineName = (r: { date: string; who: string; note: string; amount: number }) => `${md(r.date)} ${r.who || r.note || '이름 없음'} ${formatKrw(r.amount)}`
const optionText = (o: BankOption) => {
  const due = o.fees[o.fees.length - 1]?.dueDate || o.income?.date || ''
  return `${o.label}${due ? ` · ${md(due)}` : ''}`
}
const selectCls = 't-sub h-10 max-w-full rounded-(--radius-control) border border-slate-300 bg-white px-2 font-semibold text-slate-900'

/** 이 줄을 켰을 때 무엇으로 적히나 */
/** D-1039 받을 돈의 일부가 아니라 따로 받은 돈으로 */
const ALONE = 'alone'
const sigOf = (x: BankIn | BankOut, option: BankOption | null) => ('options' in x ? `${x.kind}|${option?.key ?? ''}|${x.clientId}` : x.kind)

export interface BankSaved {
  records: ClientOpsRecord[]
  incomes: Income[]
  expenses: Expense[]
  /** 되돌린 것 — 목록에서 뺀다 */
  removed: { incomes: string[]; expenses: string[] }
}

const PROBLEM: Record<string, string> = {
  nohead: "'거래일시 · 입금액 · 출금액' 같은 제목 줄을 찾지 못했어요 — 제목 줄까지 같이 넣어 주세요.",
  noamount: '입금액 · 출금액 칸을 찾지 못했어요 — 금액 칸까지 같이 넣어 주세요.',
  empty: '읽을 거래가 없어요.',
}

/** 줄 묶음 — 제목 · 줄 · [더 보기] */
function Group({ title, tone, rows, testid, folded = false, all }: { title: string; tone?: 'warn'; rows: ReactNode[]; testid: string; folded?: boolean; all?: ReactNode }) {
  const [open, setOpen] = useState(!folded)
  const [shown, setShown] = useState(PAGE)
  if (rows.length === 0) return null
  return (
    <section className="flex flex-col" data-testid={testid} data-count={rows.length}>
      <div className="flex min-h-10 items-center justify-between gap-2">
        {folded ? (
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="tap t-sub flex min-h-10 flex-1 items-center gap-1 text-left font-semibold text-slate-600">
            {title} {rows.length} <ChevronDown aria-hidden="true" className={`size-4 ${open ? 'rotate-180' : ''}`} />
          </button>
        ) : (
          <h3 className={`t-card ${tone === 'warn' ? 'text-warning-800' : 'text-slate-900'}`}>
            {title} {rows.length}
          </h3>
        )}
        {open && all}
      </div>
      {open && (
        <>
          <ul className="-mx-1 flex flex-col divide-y divide-slate-100">{rows.slice(0, shown)}</ul>
          {rows.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + 30)} className="tap t-sub min-h-11 self-center px-4 font-semibold text-brand-700">
              {rows.length - shown}건 더 보기
            </button>
          )}
        </>
      )}
    </section>
  )
}

/** 한 줄 — 체크 · 누구 · 무엇 · 금액 */
function Line({ checked, onToggle, title, sub, amount, label, children }: { checked?: boolean; onToggle?: () => void; title: string; sub: ReactNode; amount: number; label: string; children?: ReactNode }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="t-body block font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{title}</span>
        <span className="t-sub block break-keep text-slate-600 [overflow-wrap:anywhere]">{sub}</span>
      </span>
      <span className="t-body shrink-0 font-bold text-slate-900 tabular-nums">{formatKrw(amount)}</span>
    </>
  )
  return (
    <li className="flex flex-col" data-testid="bank-row">
      {onToggle ? (
        <label className="tap flex min-h-14 cursor-pointer items-center gap-3 rounded-(--radius-control) px-1 py-2 hover:bg-slate-50">
          <input type="checkbox" checked={!!checked} onChange={onToggle} className="size-5 shrink-0 accent-brand-600" aria-label={label} />
          {body}
        </label>
      ) : (
        <div className="flex min-h-14 items-center gap-3 px-1 py-2">{body}</div>
      )}
      {children && <span className={`flex flex-wrap items-center gap-2 pb-2.5 ${onToggle ? 'pl-9' : 'pl-1'}`}>{children}</span>}
    </li>
  )
}

export default function BankSheet({
  records,
  subscriptions,
  expenses,
  incomes,
  settings,
  workspaceId,
  onSaved,
  onClose,
}: {
  records: readonly ClientOpsRecord[]
  subscriptions: readonly Subscription[]
  expenses: readonly Expense[]
  incomes: readonly Income[]
  settings: FinanceSettings
  workspaceId: string | null
  onSaved: (s: BankSaved) => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const { profile } = useBrandProfile()
  const pick = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [typed, setTyped] = useState('')
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'in' | 'out'>('in')
  /** 시트가 여럿이면 첫 시트만 읽었다는 말 */
  const [extra, setExtra] = useState('')
  /**
   * 사람이 바꾼 것 — 줄마다 켬/끔 · 어느 돈 · 분류.
   * 켬은 '무엇으로 적을지' 와 함께 기억한다 — 적고 난 뒤 다시 맞추면서 그 줄이 가리키는 돈이 바뀌면 끈 채로 돌아간다(고르지 않은 곳에 적히지 않게).
   */
  const [on, setOn] = useState<Record<string, { sig: string; v: boolean }>>({})
  /** 처음 읽었을 때 켠 채로 보인 줄 → 무엇으로 */
  const [base, setBase] = useState<ReadonlyMap<string, string>>(new Map())
  const [which, setWhich] = useState<Record<string, string>>({})
  const [cat, setCat] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(0)
  /** 이 창에서 방금 적은 줄 → 적은 돈 */
  const [wrote, setWrote] = useState<ReadonlyMap<string, readonly string[]>>(new Map())
  /** 화면이 막 바뀌었으면 잠깐 누름을 막는다 — [읽기] 를 두 번 눌러 확인 없이 적히지 않게 */
  const [settling, setSettling] = useState(false)
  useEffect(() => {
    if (!settling) return
    const id = window.setTimeout(() => setSettling(false), 500)
    return () => window.clearTimeout(id)
  }, [settling])

  const read = useMemo(() => (text ? readBank(text) : null), [text])
  const input = useMemo(() => ({ records, subscriptions, expenses, incomes, settings, own: [profile.name, profile.company], workspaceId, wrote }), [records, subscriptions, expenses, incomes, settings, profile.name, profile.company, workspaceId, wrote])
  const ins = useMemo(() => (read ? matchIns(read.rows, input) : []), [read, input])
  const outs = useMemo(() => (read ? matchOuts(read.rows, input) : []), [read, input])
  const problem = read?.problem ? PROBLEM[read.problem] : ''
  const ready = !!read && read.rows.length > 0

  const take = (raw: string, name: string, note = '') => {
    const r = readBank(raw)
    if (r.rows.length === 0) {
      setError(PROBLEM[r.problem || 'empty'])
      return
    }
    setError('')
    setFileName(name)
    setText(raw)
    setExtra(note)
    setOn({})
    setBase(new Map(matchIns(r.rows, { ...input, wrote: undefined }).flatMap((x) => (x.kind === 'match' ? [[x.row.key, sigOf(x, x.pick)] as const] : []))))
    setWhich({})
    setCat({})
    setWrote(new Map())
    setTab(r.rows.some((x) => x.dir === 'in') ? 'in' : 'out')
    setSettling(true)
  }
  const onFile = async (file: File | undefined) => {
    if (!file) return
    setReading(true)
    const got = await readTableFile(file, '통장 내역', BANK_FILE_ROWS)
    setReading(false)
    if (pick.current) pick.current.value = ''
    if (got.ok) take(got.raw, file.name, got.extra)
    else setError(got.reason)
  }

  const optionOf = (x: BankIn): BankOption | null => x.kind === 'differ' ? (which[x.row.key] === ALONE ? null : (x.options[0] ?? null)) : x.pick ?? (x.options.length === 1 ? x.options[0] : (x.options.find((o) => o.key === which[x.row.key]) ?? null))
  const sigNow = (x: BankIn | BankOut) => sigOf(x, 'options' in x ? optionOf(x) : null)
  const isOn = (x: BankIn | BankOut) => {
    const mine = on[x.row.key]
    return mine ? mine.v && mine.sig === sigNow(x) : x.kind === 'match' && base.get(x.row.key) === sigNow(x)
  }
  const turn = (list: readonly (BankIn | BankOut)[], v: boolean) => setOn((m) => ({ ...m, ...Object.fromEntries(list.map((x) => [x.row.key, { sig: sigNow(x), v }])) }))
  const toggle = (x: BankIn | BankOut) => turn([x], !isOn(x))
  const inOf = (k: BankIn['kind'][]) => ins.filter((x) => k.includes(x.kind))
  const outOf = (k: BankOut['kind'][]) => outs.filter((x) => k.includes(x.kind))
  // 같은 받을 돈을 두 줄이 고르지 않게 — 위에 있는 줄이 갖는다
  const takenBy = new Map<string, string>()
  for (const x of [...inOf(['match']), ...inOf(['maybe']), ...inOf(['differ'])]) {
    const o = optionOf(x)
    if (!o || !isOn(x) || optionParts(o).some((k) => takenBy.has(k))) continue
    for (const k of optionParts(o)) takenBy.set(k, x.row.key)
  }
  const clash = (x: BankIn) => {
    const o = optionOf(x)
    return !!o && isOn(x) && optionParts(o).some((k) => takenBy.get(k) !== x.row.key)
  }
  const inPicks = ins.filter((x) => x.kind !== 'done' && isOn(x) && (x.kind === 'match' || x.kind === 'maybe' ? !!optionOf(x) && !clash(x) : !clash(x)))
  const outPicks = outs.filter((x) => x.kind !== 'done' && isOn(x))
  const picks = tab === 'in' ? inPicks : outPicks
  const sum = picks.reduce((s, x) => s + x.row.amount, 0)

  const undo = async (d: BankDone) => {
    const back = await undoBank(workspaceId, d)
    onSaved({ records: back.records, incomes: back.incomes, expenses: [], removed: back.removed })
    setWrote((w) => new Map([...w].filter(([k]) => !d.keys.includes(k))))
    showToast(back.failed > 0 ? `${back.failed}건은 되돌리지 못했어요 — 매출 · 비용에서 봐 주세요` : '되돌렸어요')
  }
  const save = async () => {
    if (busy || settling || picks.length === 0) return
    setBusy(1)
    setError('')
    try {
      const d =
        tab === 'in'
          ? await saveIns(
              workspaceId,
              inPicks.map((x) => {
                const o = x.kind === 'match' || x.kind === 'maybe' || x.kind === 'differ' ? optionOf(x) : null
                return { row: x.row, fees: o?.fees ?? [], ...(o?.income ? { income: o.income } : {}), clientId: x.clientId, category: (cat[x.row.key] as IncomeCategory) ?? x.category, learn: x.kind === 'maybe' }
              }),
              setBusy,
            )
          : await saveOuts(workspaceId, outPicks.map((x) => ({ row: x.row, category: (cat[x.row.key] as CostCategory) ?? x.category })), !!read?.card, setBusy)
      setWrote((w) => new Map([...w, ...d.keys.map((k) => [k, d.parts[k] ?? []] as const)]))
      onSaved({ records: d.records, incomes: [...d.incomes, ...d.seen], expenses: d.expenses, removed: { incomes: [], expenses: [] } })
      const got = d.received?.wrote.length ?? 0
      const said = [got ? `입금 ${got}건` : '', d.incomes.length ? `매출 ${d.incomes.length}건` : '', d.expenses.length ? `비용 ${d.expenses.length}건` : ''].filter(Boolean).join(' · ')
      if (said) showToast(`${said} 적었어요`, { label: '되돌리기', onClick: () => void undo(d).catch((cause) => showToast(errorText(cause, '모두 되돌리지는 못했어요 — 매출 · 비용에서 봐 주세요'))) })
      setError(
        [
          d.failed.length > 0 ? `${d.failed.slice(0, 3).join(' · ')}${d.failed.length > 3 ? ` 등 ${d.failed.length}건` : ''} — 적지 못했어요. 켜 둔 채예요. 다시 눌러 주세요.` : '',
          d.kept > 0 ? `${d.kept}건은 그 사이 이미 적혔거나 지워진 돈이라 그대로 뒀어요.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      )
      // 적은 줄의 켬만 잊는다 — 끈 줄은 끈 채 · 못 적은 줄은 켠 채로 남는다
      const gone = new Set(d.keys)
      setOn((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !gone.has(k))))
    } catch (cause) {
      setError(errorText(cause, '적지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(0)
      // 두 번 눌러 바뀐 줄까지 적히지 않게
      setSettling(true)
    }
  }

  const from = (x: BankIn) => `${md(x.row.date)} · 통장 '${x.row.who || x.row.note || '이름 없음'}'`
  const incomeSelect = (x: BankIn) => (
    <select aria-label={`${x.row.who} 분류`} value={cat[x.row.key] ?? x.category} onChange={(e) => setCat((m) => ({ ...m, [x.row.key]: e.target.value }))} className={selectCls}>
      {INCOME_CATEGORY_ORDER.map((c) => (
        <option key={c} value={c}>
          {INCOME_CATEGORY_LABEL[c]}
        </option>
      ))}
    </select>
  )
  const allOf = (list: readonly (BankIn | BankOut)[]) => {
    if (list.length < 2) return null
    const every = list.every(isOn)
    return (
      <button type="button" onClick={() => turn(list, !every)} className="tap t-sub min-h-10 shrink-0 px-2 font-semibold text-slate-600 underline underline-offset-2">
        {every ? '모두 풀기' : '모두 고르기'}
      </button>
    )
  }

  const match = inOf(['match'])
  const maybe = inOf(['maybe'])
  const differ = inOf(['differ'])
  const other = inOf(['other', 'own']).sort((a, b) => Number(a.doubt) - Number(b.doubt))
  // 이미 적은 돈과 같은 것일 수 있는 줄은 아래로 — '모두 고르기' 에 넣지 않는다
  const cost = outOf(['cost']).sort((a, b) => Number(a.doubt) - Number(b.doubt))
  const odd = outOf(['card', 'own'])
  // 들어온 돈에서 더 적을 것이 없으면 다음은 나간 돈
  const nextOut = tab === 'in' && busy === 0 && picks.length === 0 && match.length + maybe.length + other.length === 0 && cost.length > 0
  const doneRow = (x: BankIn | BankOut) => <Line key={x.row.key} title={x.row.who || x.row.note || '이름 없음'} sub={`${md(x.row.date)} · ${x.why}`} amount={x.row.amount} label="" />

  return (
    <BottomSheet
      title="통장 내역으로 확인"
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {error && (
            <p role="alert" className="t-sub break-keep text-danger-700" data-testid="bank-error">
              {error}
            </p>
          )}
          {ready && nextOut ? (
            <Button variant="primary" className="w-full" onClick={() => { setTab('out'); setSettling(true) }} data-testid="bank-next">
              나간 돈 {cost.length}건 보기
            </Button>
          ) : ready ? (
            <Button variant="primary" className="w-full" onClick={() => void save()} disabled={busy > 0 || settling || picks.length === 0} data-testid="bank-save">
              {busy > 0 ? '적는 중…' : picks.length === 0 ? '적을 줄을 고르세요' : `${picks.length}건 ${formatKrw(sum)} 적기`}
            </Button>
          ) : typed.trim() ? (
            <Button variant="primary" className="w-full" onClick={() => take(typed, '')} disabled={reading} data-testid="bank-read">
              읽기
            </Button>
          ) : (
            <Button variant="primary" className="w-full" onClick={() => pick.current?.click()} disabled={reading} data-testid="bank-pick">
              <FileSpreadsheet aria-hidden="true" className="size-4" /> {reading ? '읽는 중…' : '엑셀 파일 고르기'}
            </Button>
          )}
        </div>
      }
    >
      {!ready ? (
        <div className="flex flex-col gap-3" data-testid="bank-start">
          <p className="t-body break-keep text-slate-700">은행에서 거래내역을 엑셀로 내려받아 넣으면, 어느 업체 돈인지 짚어 드려요.</p>
          <input ref={pick} type="file" accept=".xlsx,.xls,.csv,.txt" className="sr-only" aria-label="통장 내역 파일" onChange={(e) => void onFile(e.target.files?.[0])} data-testid="bank-file" />
          <textarea value={typed} onChange={(e) => setTyped(e.target.value)} rows={5} placeholder="파일이 없으면 여기에 붙여넣기 — 제목 줄(거래일시 · 입금액 …)부터" aria-label="통장 내역 붙여넣기" className="t-body w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-900" data-testid="bank-text" />
          {problem && <p className="t-sub break-keep text-danger-700">{problem}</p>}
          <p className="t-meta break-keep text-slate-500">파일은 이 기기 안에서만 읽고 보관하지 않아요. 카드 사용 내역도 돼요.</p>
        </div>
      ) : (
        <fieldset disabled={busy > 0} className="flex min-w-0 flex-col gap-4" data-testid="bank-result">
          <div className="flex items-center justify-between gap-2">
            <p className="t-sub min-w-0 break-keep text-slate-600 [overflow-wrap:anywhere]">
              {fileName ? `${fileName} · ` : ''}
              {md(read.from)} ~ {md(read.to)} · {read.rows.length}건
              {read.canceled > 0 && ` · 취소 ${read.canceled}건 뺌`}
              {read.skipped > 0 && ` · 못 읽은 줄 ${read.skipped}`}
            </p>
            <button type="button" onClick={() => setText('')} className="tap t-sub min-h-10 shrink-0 px-2 font-semibold text-slate-600 underline underline-offset-2" data-testid="bank-again">
              다른 내역
            </button>
          </div>
          {extra && <p className="t-sub break-keep text-warning-800" data-testid="bank-extra">{extra} 다른 시트는 따로 저장해 한 번 더 넣어 주세요.</p>}
          {read.cut > 0 && (
            <p className="t-sub break-keep text-warning-800" data-testid="bank-cut">
              너무 길어서 뒤쪽 {read.cut.toLocaleString('ko-KR')}줄은 읽지 않았어요 — 기간을 나눠 한 번 더 넣어 주세요.
            </p>
          )}
          <div role="group" aria-label="들어온 돈 · 나간 돈" className="flex gap-5 border-b border-slate-200">
            {(
              [
                ['in', '들어온 돈', ins.length],
                ['out', '나간 돈', outs.length],
              ] as const
            ).map(([k, label, n]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`tap t-body -mb-px min-h-11 border-b-2 px-1 font-semibold ${tab === k ? 'border-brand-600 text-slate-900' : 'border-transparent text-slate-500'}`} data-testid={`bank-tab-${k}`}>
                {label} {n}
              </button>
            ))}
          </div>

          {tab === 'in' ? (
            <>
              <Group
                title="받을 돈과 맞아요"
                testid="bank-match"
                rows={match.map((x) => (
                  <Line key={x.row.key} checked={isOn(x)} onToggle={() => toggle(x)} title={x.pick?.income ? x.pick.income.name : x.clientName} sub={`${x.pick?.income ? '받을 돈으로 적어 둔 매출' : (x.pick?.fees ?? []).map((f) => f.label).join(' · ')} · ${from(x)}${clash(x) ? ' · 위의 다른 줄이 고른 돈이에요' : x.why ? ` · ${x.why}` : ''}`} amount={x.row.amount} label={`${lineName(x.row)} ${x.pick?.label ?? ''} 입금`} />
                ))}
              />
              <Group
                title="맞는지 봐 주세요"
                tone="warn"
                testid="bank-maybe"
                rows={maybe.map((x) => (
                  <Line key={x.row.key} checked={isOn(x)} onToggle={() => toggle(x)} title={x.row.who || x.row.note || '이름 없음'} sub={`${md(x.row.date)} · ${clash(x) ? '위의 다른 줄이 고른 돈이에요 — 다른 곳을 골라 주세요' : isOn(x) && !optionOf(x) ? '어느 돈인지 아래에서 골라 주세요' : x.why}`} amount={x.row.amount} label={`${lineName(x.row)} 입금`}>
                    {x.options.length > 1 ? (
                      <select aria-label={`${lineName(x.row)} 어느 돈인가요`} value={optionOf(x)?.key ?? ''} onChange={(e) => { const v = e.target.value; setWhich((m) => ({ ...m, [x.row.key]: v })); setOn((m) => ({ ...m, [x.row.key]: { sig: sigOf(x, x.options.find((o) => o.key === v) ?? null), v: v !== '' } })) }} className={selectCls} data-testid="bank-which">
                        <option value="">어느 돈인가요?</option>
                        {x.options.map((o) => (
                          <option key={o.key} value={o.key}>
                            {optionText(o)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="t-sub font-semibold break-keep text-slate-900">→ {optionText(x.options[0])}</span>
                    )}
                  </Line>
                ))}
              />
              <Group
                title="받을 돈과 달라요"
                tone="warn"
                testid="bank-differ"
                rows={differ.map((x) => (
                  <Line key={x.row.key} checked={isOn(x)} onToggle={() => toggle(x)} title={x.clientName} sub={`${from(x)} · ${x.why}`} amount={x.row.amount} label={`${lineName(x.row)} 적기`}>
                    {isOn(x) && x.options[0] && (
                      <select
                        aria-label={`${lineName(x.row)} 무엇으로 적을까요`}
                        value={optionOf(x) ? 'part' : ALONE}
                        onChange={(e) => {
                          const v = e.target.value
                          setWhich((m) => ({ ...m, [x.row.key]: v }))
                          setOn((m) => ({ ...m, [x.row.key]: { sig: sigOf(x, v === ALONE ? null : x.options[0]), v: true } }))
                        }}
                        className={selectCls}
                        data-testid="bank-part"
                      >
                        <option value="part">{x.options[0].label}</option>
                        <option value={ALONE}>따로 받은 돈(매출)</option>
                      </select>
                    )}
                    {clash(x) && <span className="t-sub break-keep text-warning-800">위에서 고른 돈과 같은 돈이에요 — 적은 뒤 다시 켜 주세요</span>}
                    {isOn(x) && !optionOf(x) && <>매출로 {incomeSelect(x)}</>}
                    <Link to={`/ops/clients/${x.clientId}?tab=fees`} onClick={onClose} className="tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline">
                      업체 수금 보기
                    </Link>
                  </Line>
                ))}
              />
              <Group
                title={match.length + maybe.length + differ.length > 0 ? '그 밖에 들어온 돈' : '받을 돈에 없는 입금'}
                testid="bank-other"
                all={allOf(other.filter((x) => x.kind === 'other' && !x.doubt))}
                rows={other.map((x) => (
                  <Line key={x.row.key} checked={isOn(x)} onToggle={() => toggle(x)} title={x.row.who || x.row.note || '이름 없음'} sub={[md(x.row.date), x.row.note, x.clientName && x.clientName !== x.row.who ? x.clientName : '', x.why].filter(Boolean).join(' · ')} amount={x.row.amount} label={`${lineName(x.row)} 매출로`}>
                    {isOn(x) && <>매출로 {incomeSelect(x)}</>}
                  </Line>
                ))}
              />
              <Group title="이미 적은 것" folded testid="bank-in-done" rows={inOf(['done']).map(doneRow)} />
              {ins.length === 0 && <p className="t-body break-keep text-slate-600">들어온 돈이 없는 내역이에요.</p>}
            </>
          ) : (
            <>
              <Group
                title="비용으로 적을까요?"
                testid="bank-cost"
                all={allOf(cost.filter((x) => !x.doubt))}
                rows={[...cost, ...odd].map((x) => (
                  <Line key={x.row.key} checked={isOn(x)} onToggle={() => toggle(x)} title={x.row.who || x.row.note || '이름 없음'} sub={[md(x.row.date), x.row.note, x.why].filter(Boolean).join(' · ')} amount={x.row.amount} label={`${lineName(x.row)} 비용으로`}>
                    {isOn(x) && (
                      <select aria-label={`${x.row.who} 분류`} value={cat[x.row.key] ?? x.category} onChange={(e) => setCat((m) => ({ ...m, [x.row.key]: e.target.value }))} className={selectCls}>
                        {COST_CATEGORY_ORDER.map((c) => (
                          <option key={c} value={c}>
                            {COST_CATEGORY_LABEL[c]}
                          </option>
                        ))}
                      </select>
                    )}
                  </Line>
                ))}
              />
              <Group title="이미 적은 것" folded testid="bank-out-done" rows={outOf(['done']).map(doneRow)} />
              {outs.length === 0 && <p className="t-body break-keep text-slate-600">나간 돈이 없는 내역이에요.</p>}
            </>
          )}
        </fieldset>
      )}
    </BottomSheet>
  )
}
