/**
 * D-1128 올해 함께 이룰 것 — 고객과 한 해 목표를 셋까지 정해 한 장으로 드리고, 만날 때마다 지금 어디인지 본다.
 *
 *  - 처음 보이는 것은 그해 목표뿐(없으면 무엇을 정할지 다섯 가지). 숫자는 기록에 있는 지금 숫자에서 시작한다.
 *  - 지금 어디인지는 기록(결산 · 직원 수 · 인증 · 입금)이 말하고, 이뤘는지는 사람이 누른다.
 *  - 들은 이야기는 내 화면에만. 고객 종이 · 글에는 목표와 할 일만 — 보내는 것은 사람이다.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Copy, Printer } from 'lucide-react'
import type { ClientOpsRecord, YearGoal, YearGoalKind } from '../../types/clientOps'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { undoEdits } from '../../services/clientMerge'
import { editClient } from '../../services/clientOpsService'
import { withActivity } from '../../services/clientOpsActivity'
import { formatWon } from '../../services/customerFacts'
import { CERT_LABEL } from '../../services/grants/grantMatch'
import { GOALS_PER_YEAR, GOAL_CERTS, GOAL_KIND_LABEL, GOAL_NOTE, doneWord, goalBase, goalNow, goalPaper, goalPassed, goalSayable, goalText, goalTitle, goalYear, goalsOf, newGoalId, openGoals, pastGoals, withGoal, withGoalBack, withGoalCarried, withGoalCheck, withGoalDone, withGoalOff, withGoalOpen, type GoalPaper } from '../../services/yearGoals'
import { GOAL_KINDS } from '../../services/yearGoalShape'
import { generateId } from '../../storage/localStore'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { ShowPaperButton } from '../ui/ShowPaperButton'
import { useToast } from '../ui/toastContext'
import { DayInput } from '../ui/DayInput'
import { useSessionDraft } from '../../lib/useSessionDraft'
import { WonInput } from '../ui/WonInput'
import { SmsButton } from './SmsButton'

const field = 't-body h-12 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 focus:border-brand-500 focus:outline-none'
const chip = (on: boolean) => `tap t-sub min-h-10 rounded-full border px-3.5 font-semibold break-keep ${on ? 'border-slate-700 bg-slate-100 text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`
const link = 'tap t-sub min-h-10 px-1 font-semibold text-slate-700 hover:underline disabled:opacity-50'
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

interface Form {
  id: string
  kind: YearGoalKind
  text: string
  target: number | null
  cert: string
  how: string
  base?: number
  baseOf?: string
  /** 고치는 중이면 연 때의 값 — 그 뒤 다른 기기에서 고친 칸은 덮지 않는다 */
  was?: Pick<YearGoal, 'text' | 'target' | 'cert' | 'how' | 'base' | 'baseOf'>
}
/** 이 탭에 남겨 두는 적던 것 */
interface Kept {
  form?: { year: number; f: Form }
  checks?: Record<string, string>
  letter?: { year: number; from: string; text: string }
}
const NOTHING: Kept = {}
const formOf = (g: YearGoal): Form => ({ id: g.id, kind: g.kind, text: g.text, target: g.target ?? null, cert: g.cert ?? '', how: g.how ?? '', base: g.base, baseOf: g.baseOf, was: { text: g.text, target: g.target, cert: g.cert, how: g.how, base: g.base, baseOf: g.baseOf } })
/** '15' 처럼 억 · 만원을 빠뜨린 금액 */
const TOO_SMALL = 1_000_000
const touched = (f: Form): boolean => (f.was ? (f.was.text ?? '') !== f.text || (f.was.target ?? null) !== f.target || (f.was.cert ?? '') !== f.cert || (f.was.how ?? '') !== f.how : !!(f.text.trim() || f.target || f.cert || f.how.trim()))
type View = { on: 'list' } | { on: 'form'; f: Form } | { on: 'paper'; text: string } | { on: 'check'; g: YearGoal } | { on: 'done'; g: YearGoal; day: string }

export function GoalPaperView({ p, sender, today }: { p: GoalPaper; sender: string; today: string }) {
  return (
    <article className="px-8 py-6" data-testid="goal-paper">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-brand-700 pb-2">
        <h2 className="min-w-0 text-[1.5rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{p.year}년, 함께 이룰 것</h2>
        <p className="text-[0.875rem] text-slate-600">{`${today.slice(0, 4)}. ${Number(today.slice(5, 7))}. ${Number(today.slice(8, 10))}.`}</p>
      </header>
      <p className="mt-3 text-[1.0625rem] font-semibold break-keep text-slate-800 [overflow-wrap:anywhere]">{p.companyName}</p>
      <ol className="mt-4 flex flex-col gap-3">
        {p.rows.map((r, i) => (
          <li key={r.id} className="avoid-break flex gap-4 rounded-(--radius-panel) border border-slate-300 px-5 py-4">
            <span className="text-[1.5rem] leading-tight font-bold text-slate-500 tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[1.2rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{r.title}</span>
              {r.how && <span className="mt-1 block text-[1rem] break-keep text-slate-700 [overflow-wrap:anywhere]">{r.how}</span>}
              {r.done && <span className="mt-1 block text-[0.9375rem] font-semibold text-slate-800">{r.done}</span>}
            </span>
          </li>
        ))}
      </ol>
      <footer className="mt-6 flex flex-col gap-0.5 border-t border-slate-200 pt-2 text-[0.8125rem] text-slate-500">
        <p>만나 뵐 때마다 어디까지 왔는지 같이 보겠습니다.</p>
        <p>※ {GOAL_NOTE}</p>
        {sender && <p className="mt-1 text-[0.875rem] font-semibold text-slate-800">{sender}</p>}
      </footer>
    </article>
  )
}

export function YearGoalSheet({ record, today, workspaceId, startYear, said: heard, onSaved, onYearPlan, onClose }: { record: ClientOpsRecord; today: string; workspaceId: string | null; /** 여쭌 해(미팅 준비에서) — 없으면 지금 하는 해 */ startYear?: number; /** 말로 들은 목표 — 그 칸을 채운 채 연다(저장은 사람이) */ said?: { kind: string; target: number | null; more?: number; cert: string }; onSaved: (record: ClientOpsRecord) => void; /** 1년 일정표로(구독 고객에게는 없다) */ onYearPlan?: () => void; onClose: () => void }) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const now = Number(today.slice(0, 4))
  const years = [...new Set([...(record.yearGoals ?? []).filter((g) => g.status !== 'off').map((g) => g.year), now, goalYear(today), ...(startYear ? [startYear] : [])])].sort((a, b) => a - b).slice(-3)
  // 연말에 올해 것이 모두 끝났으면 다음 해부터
  const [year, setYear] = useState(() => startYear ?? (openGoals(record, now).length ? now : goalYear(today)))
  /** 말로 들은 목표로 연 칸 — 같은 종류를 이미 정했으면 새로 더하지 않고 그 목표를 고친다 */
  const [heardForm] = useState<Form | 'full' | null>(() => {
    const kind = GOAL_KINDS.find((k) => k === heard?.kind)
    if (!heard || !kind) return null
    const list = goalsOf(record, year)
    const base = goalBase(record, kind)
    const target = heard.target ?? (heard.more && base.base !== undefined ? base.base + heard.more : null)
    const cert = GOAL_CERTS.find((c) => c === heard.cert) ?? ''
    const same = kind === 'cert' ? undefined : list.find((g) => g.kind === kind && g.status === 'open')
    if (same) return { ...formOf(same), target: target ?? same.target ?? null }
    if (kind === 'cert' && list.some((g) => g.kind === 'cert' && g.cert === cert)) return null
    return list.length < GOALS_PER_YEAR ? { id: newGoalId(), kind, text: '', target, cert, how: '', ...base } : 'full'
  })
  const [view, setView] = useState<View>(() => (heardForm && heardForm !== 'full' ? { on: 'form', f: heardForm } : { on: 'list' }))
  const [kept, setKept] = useSessionDraft<Kept>(`axmvp.draft.goals.${record.id}`, NOTHING)
  const [folded, setFolded] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (view.on !== 'list') body.current?.querySelector<HTMLElement>('[data-first]')?.focus()
  }, [view.on])
  /** 적던 것은 남겨 두고 목록으로(Esc · 뒤로 · ✕) */
  const toList = () => {
    if (!busy) setView({ on: 'list' })
  }
  const [busy, setBusy] = useState(false)
  const list = goalsOf(record, year)
  const off = (record.yearGoals ?? []).filter((g) => g.status === 'off' && g.year === year)
  const past = year >= now ? pastGoals(record, today) : []

  /** 저장 하나 — 그 순간 저장된 기록에 얹는다. undo 를 주면 그 고침만 거꾸로 */
  const put = async (edit: (fresh: ClientOpsRecord) => ClientOpsRecord | null, said: string, undo = false): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    let was: ClientOpsRecord | null = null
    let next: ClientOpsRecord | null = null
    try {
      const saved = await editClient(workspaceId, record.id, (fresh) => {
        was = fresh
        next = edit(fresh)
        return next
      })
      if (!next) {
        onSaved(saved)
        showToast(`한 해에 ${GOALS_PER_YEAR}가지까지예요 — 하나를 접고 다시 정해 주세요`)
        return false
      }
      onSaved(saved)
      const before = was as ClientOpsRecord | null
      // 적은 것이 바로 줄로 보이는 저장은 알림을 띄우지 않는다(휴대폰에서 창 제목을 가린다)
      if (said) showToast(
        said,
        undo && before
          ? {
              label: '되돌리기',
              onClick: () => {
                void editClient(workspaceId, record.id, (fresh) => undoEdits(before, saved, fresh)).then(
                  (r) => {
                    onSaved(r)
                    showToast('되돌렸어요')
                  },
                  (cause) => showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요')),
                )
              },
            }
          : undefined,
      )
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 적은 글은 그대로예요. 다시 눌러 주세요'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const openForm = (f: Form) => setView({ on: 'form', f })
  const startForm = (kind: YearGoalKind) => {
    const was = kept.form
    openForm(was && !was.f.was && was.f.kind === kind && was.year === year ? was.f : { id: newGoalId(), kind, text: '', target: null, cert: '', how: '', ...goalBase(record, kind) })
  }
  const editForm = (g: YearGoal) => openForm(kept.form?.f.id === g.id ? kept.form.f : formOf(g))
  const small = (f: Form): boolean => (f.kind === 'sales' || f.kind === 'fund') && !!f.target && f.target < TOO_SMALL
  const ok = (f: Form): boolean => (f.kind === 'etc' ? !!f.text.trim() : f.kind === 'cert' ? !!f.cert : !!f.target && !small(f))
  const saveForm = async (f: Form) => {
    const done = await put((fresh) => withGoal(fresh, { id: f.id, year, kind: f.kind, text: f.text.trim(), target: f.target ?? undefined, base: f.base, baseOf: f.baseOf, cert: f.cert || undefined, how: f.how.trim() || undefined, ...(f.was ? { was: f.was } : {}) }), '')
    if (!done) return
    setKept({ ...kept, form: undefined })
    setView({ on: 'list' })
  }
  /** 이룬 날 — 누른 날이 이룬 날은 아니다. 지난해 목표는 비워 두고 묻는다 */
  const askDone = (g: YearGoal) => setView({ on: 'done', g, day: g.doneOn ?? (g.status === 'done' || g.year < now ? '' : today) })
  const finish = async (g: YearGoal, day: string) => {
    const ok = await put((fresh) => withActivity(withGoalDone(fresh, g.id, day), 'profile', `목표 이룸 — ${goalTitle(g)}`), goalSayable(g) ? `이룬 것으로 적었어요 — ${day ? Number(day.slice(0, 4)) : g.year}년 성과 보고서에 들어가요` : '이룬 것으로 적었어요 — 이름에 곤란한 말이 있어 보고서에는 저절로 들어가지 않아요', true)
    if (ok) setView({ on: 'list' })
  }

  const back = (
    <Button variant="ghost" onClick={toList} disabled={busy} data-testid="goal-back">
      뒤로
    </Button>
  )
  const paper = goalPaper(record, year)

  if (view.on === 'form') {
    const { f } = view
    const set = (p: Partial<Form>) => {
      const next = { ...f, ...p }
      setView({ on: 'form', f: next })
      setKept({ ...kept, form: touched(next) ? { year, f: next } : undefined })
    }
    const less = (f.kind === 'sales' || f.kind === 'staff') && !small(f) && f.base !== undefined && !!f.target && f.target <= f.base
    const held = f.kind === 'cert' ? GOAL_CERTS.filter((c) => goalNow(record, { ...({} as YearGoal), kind: 'cert', cert: c, year }, today).reached) : []
    return (
      <Modal
        open
        size="md"
        title={f.was ? '목표 고치기' : `${year}년 목표 — ${GOAL_KIND_LABEL[f.kind]}`}
        onClose={toList}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            {back}
            <Button variant="primary" disabled={busy || !ok(f)} onClick={() => void saveForm(f)} data-testid="goal-save">
              {busy ? '저장하는 중…' : '저장'}
            </Button>
          </div>
        }
      >
        <div ref={body} className="flex flex-col gap-4" data-testid="goal-sheet" data-view="form">
          {(f.kind === 'sales' || f.kind === 'staff') && (
            <p className="t-body break-keep text-slate-800" data-testid="goal-base">
              {f.base !== undefined ? `지금은 ${f.kind === 'sales' ? formatWon(f.base) : `${f.base}명`}이에요${f.baseOf ? ` (${f.baseOf})` : ''}.` : f.kind === 'sales' ? '지난 결산 매출을 아직 몰라요 — 목표만 적어도 돼요.' : '지금 직원 수를 아직 몰라요 — 목표만 적어도 돼요.'}
            </p>
          )}
          {(f.kind === 'sales' || f.kind === 'fund') && (
            <label className="t-sub flex flex-col gap-1.5 font-semibold text-slate-700">
              {f.kind === 'sales' ? '목표 매출' : '마련할 금액'}
              <WonInput value={f.target} onValue={(n) => set({ target: n })} showRead data-first className={field} placeholder="예: 15억" data-testid="goal-won" />
            </label>
          )}
          {f.kind === 'staff' && (
            <label className="t-sub flex flex-col gap-1.5 font-semibold text-slate-700">
              몇 명까지
              <input data-first inputMode="numeric" value={f.target ?? ''} onChange={(e) => set({ target: Number(e.target.value.replace(/\D/g, '').slice(0, 4)) || null })} className={field} placeholder="예: 10" data-testid="goal-count" />
            </label>
          )}
          {f === heardForm && <p className="t-sub break-keep text-slate-700" data-testid="goal-heard">{f.was ? '이미 정한 목표를 말씀하신 것으로 바꿔 두었어요 — 보고 저장하세요.' : '말씀하신 것을 채워 두었어요 — 보고 저장하세요.'}</p>}
          {small(f) && (
            <p role="alert" className="t-sub break-keep text-warning-800" data-testid="goal-small">
              {Number(f.target).toLocaleString('ko-KR')}원이 맞나요? ‘억’ 이나 ‘만원’ 을 붙여 주세요.
            </p>
          )}
          {less && (
            <p className="t-sub break-keep text-slate-700" data-testid="goal-less">
              지금 숫자보다 {f.target === f.base ? '늘지 않는' : '적은'} 목표예요 — 맞으면 그대로 저장하세요.
            </p>
          )}
          {f.kind === 'cert' && (
            <div role="group" aria-label="어떤 인증" className="flex flex-wrap gap-2">
              {GOAL_CERTS.map((c) => (
                <button key={c} type="button" {...(c === GOAL_CERTS.find((x) => !held.includes(x)) ? { 'data-first': '' } : {})} aria-pressed={f.cert === c} disabled={held.includes(c)} onClick={() => set({ cert: c })} className={`${chip(f.cert === c)} disabled:opacity-50`} data-testid="goal-cert">
                  {CERT_LABEL[c]}
                  {held.includes(c) ? ' · 있음' : ''}
                </button>
              ))}
            </div>
          )}
          {f.kind === 'etc' && (
            <label className="t-sub flex flex-col gap-1.5 font-semibold text-slate-700">
              무엇을 이룰까요
              <input data-first value={f.text} onChange={(e) => set({ text: e.target.value })} maxLength={60} className={field} placeholder="예: 새 공장으로 옮기기" data-testid="goal-text" />
            </label>
          )}
          <label className="t-sub flex flex-col gap-1.5 font-semibold text-slate-700">
            그러려면 (안 적어도 돼요)
            <input value={f.how} onChange={(e) => set({ how: e.target.value })} maxLength={120} className={field} placeholder="예: 상반기에 한 명, 하반기에 한 명" data-testid="goal-how" />
          </label>
          <p className="t-sub break-keep text-slate-600">적은 글은 고객께 드리는 종이에 그대로 들어가요.</p>
        </div>
      </Modal>
    )
  }
  if (view.on === 'done') {
    const { g, day } = view
    return (
      <Modal
        open
        size="md"
        title="언제 이루셨어요?"
        onClose={toList}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            {back}
            <Button variant="primary" disabled={busy || day > today} onClick={() => void finish(g, day)} data-testid="goal-done-save">
              {g.status === 'done' ? '저장' : '이뤘어요'}
            </Button>
          </div>
        }
      >
        <div ref={body} className="flex flex-col gap-3" data-testid="goal-sheet" data-view="done">
          <p className="t-body font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{goalTitle(g)}</p>
          <label className="t-sub flex flex-col gap-1.5 font-semibold text-slate-700">
            이룬 날
            <DayInput data-first value={day} max={today} clearable onDay={(d) => setView({ on: 'done', g, day: d })} className={field} data-testid="goal-done-day" />
          </label>
          {day ? (
            <button type="button" onClick={() => setView({ on: 'done', g, day: '' })} className={`${link} self-start`} data-testid="goal-done-unknown">
              날은 몰라요
            </button>
          ) : (
            <p className="t-sub break-keep text-slate-600">날을 비워 두면 {g.year}년에 이룬 것으로만 적어요.</p>
          )}
        </div>
      </Modal>
    )
  }
  if (view.on === 'check') {
    const { g } = view
    const said = kept.checks?.[g.id] ?? ''
    const say = (t: string) => setKept({ ...kept, checks: { ...kept.checks, [g.id]: t } })
    return (
      <Modal
        open
        size="md"
        title="지금 어디까지 왔나요"
        onClose={toList}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            {back}
            <Button
              variant="primary"
              disabled={busy || !said.trim()}
              onClick={() =>
                void put((fresh) => withGoalCheck(fresh, g.id, { id: generateId(), on: today, text: said.trim() }), '').then((done) => {
                  if (!done) return
                  say('')
                  setView({ on: 'list' })
                })
              }
              data-testid="goal-check-save"
            >
              저장
            </Button>
          </div>
        }
      >
        <div ref={body} className="flex flex-col gap-3" data-testid="goal-sheet" data-view="check">
          <p className="t-body font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{goalTitle(g)}</p>
          <label className="t-sub flex flex-col gap-1.5 font-semibold text-slate-700">
            들은 이야기 — 나만 봐요
            <textarea data-first value={said} onChange={(e) => say(e.target.value)} rows={3} maxLength={300} className={`${field} h-auto py-2.5`} placeholder="예: 한 명은 뽑았고 한 명은 9월에" data-testid="goal-check-text" />
          </label>
          {(g.checks ?? []).slice(0, 5).map((c) => (
            <p key={c.id} className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]">
              {md(c.on)} {c.text}
            </p>
          ))}
        </div>
      </Modal>
    )
  }
  if (view.on === 'paper') {
    const plain = goalText(record, paper, sender)
    const write = (t: string) => {
      setView({ on: 'paper', text: t })
      setKept({ ...kept, letter: t === plain ? undefined : { year, from: plain, text: t } })
    }
    return (
      <>
        <Modal
          open
          size="md"
          title={`${year}년, 함께 이룰 것`}
          headerAction={<ShowPaperButton company={record.companyName} title={`${year}년 함께 이룰 것`} />}
          onClose={toList}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              {back}
              <Button variant="secondary" onClick={() => window.print()} data-testid="goal-print">
                <Printer aria-hidden="true" className="size-4" /> 인쇄
              </Button>
              <SmsButton phone={record.contactPhone} text={view.text} name={record.companyName} testId="goal-sms" />
              <Button variant="primary" onClick={async () => showToast((await copyText(view.text)) ? '글을 복사했어요 — 카톡이나 문자에 붙여 보내세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')} data-testid="goal-copy">
                <Copy aria-hidden="true" className="size-4" /> 글 복사
              </Button>
            </div>
          }
        >
          <div data-testid="goal-sheet" data-view="paper">
            <label className="t-sub flex flex-col gap-1.5 font-semibold text-slate-700">
              카톡으로 보낼 글 — 고쳐도 돼요
              <textarea value={view.text} onChange={(e) => write(e.target.value)} rows={12} className={`${field} h-auto py-2.5 font-normal`} data-testid="goal-letter" />
            </label>
            {view.text !== plain && (
              <p className="t-sub mt-1 flex flex-wrap items-center gap-x-2 break-keep text-slate-600" data-testid="goal-letter-edited">
                고친 글은 카톡 · 문자에만 들어가요. 인쇄 종이는 정한 목표 그대로예요.
                <button type="button" onClick={() => write(plain)} className={link}>
                  처음 글로
                </button>
              </p>
            )}
          </div>
        </Modal>
        {createPortal(
          <div className="print-document print-solo hidden bg-white text-slate-900 print:block" aria-hidden="true">
            <GoalPaperView p={paper} sender={sender} today={today} />
          </div>,
          document.body,
        )}
      </>
    )
  }

  const kinds = (
    <div role="group" aria-label="무엇을 정할까요" className="flex flex-wrap gap-2" data-testid="goal-kinds">
      {GOAL_KINDS.map((k) => (
        <button key={k} type="button" disabled={busy} onClick={() => startForm(k)} className={chip(false)} data-testid="goal-kind" data-kind={k}>
          {GOAL_KIND_LABEL[k]}
        </button>
      ))}
    </div>
  )
  return (
    <Modal
      open
      size="md"
      title="올해 함께 이룰 것"
      onClose={() => !busy && onClose()}
      footer={
        list.length > 0 ? (
          <div className="flex justify-end">
            <Button variant="primary" disabled={busy} onClick={() => {
                const plain = goalText(record, paper, sender)
                setView({ on: 'paper', text: kept.letter?.year === year && kept.letter.from === plain ? kept.letter.text : plain })
              }} data-testid="goal-open-paper">
              고객께 드릴 한 장
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4" data-testid="goal-sheet" data-view="list" data-year={year}>
        {years.length > 1 && (
          <div role="group" aria-label="어느 해" className="flex gap-1 self-start rounded-(--radius-control) bg-slate-100 p-1">
            {years.map((y) => (
              <button key={y} type="button" aria-pressed={y === year} onClick={() => setYear(y)} className={`tap t-sub min-h-10 rounded-(--radius-control) px-3.5 font-semibold ${y === year ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`} data-testid="goal-year">
                {y}년
              </button>
            ))}
          </div>
        )}
        {past.length > 0 && (
          <section className="flex flex-col gap-2" data-testid="goal-past">
            <h3 className="t-card font-semibold text-slate-900">지난 목표, 어떻게 됐나요</h3>
            {past.map((g) => (
              <div key={g.id} className="rounded-(--radius-panel) border border-slate-200 bg-white px-3.5 pt-3 pb-1" data-testid="goal-past-row">
                <p className="t-body font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">
                  {goalTitle(g)} <span className="t-sub font-normal text-slate-600">{g.year}년</span>
                </p>
                <p className="t-sub break-keep text-slate-600">{goalNow(record, g, today).text}{goalNow(record, g, today).reached || goalPassed(record, g) ? ' — 이루신 것 같아요' : ''}</p>
                <div className="flex flex-wrap gap-x-3">
                  <button type="button" disabled={busy} onClick={() => askDone(g)} className={link} data-testid="goal-past-done">
                    이뤘어요
                  </button>
                  {!goalPassed(record, g) && <button type="button" disabled={busy} onClick={() => void put((fresh) => withGoalCarried(fresh, g.id, goalYear(today), newGoalId()), `${goalYear(today)}년 목표로 이어 적었어요`, true)} className={link} data-testid="goal-carry">
                    {goalYear(today)}년에도 이어서
                  </button>}
                  <button type="button" disabled={busy} onClick={() => void put((fresh) => withGoalOff(fresh, g.id), '접어 뒀어요', true)} className={link} data-testid="goal-past-off">
                    접기
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}
        {kept.form && kept.form.year === year && (
          <div className="flex flex-wrap items-center gap-x-3" data-testid="goal-kept">
            <button type="button" onClick={() => openForm((kept.form as NonNullable<Kept['form']>).f)} className={link}>
              적던 것 이어 쓰기 — {GOAL_KIND_LABEL[kept.form.f.kind]}
            </button>
            <button type="button" onClick={() => setKept({ ...kept, form: undefined })} className="tap t-sub min-h-10 px-1 text-slate-600 hover:underline">
              지우기
            </button>
          </div>
        )}
        {heardForm === 'full' && list.length >= GOALS_PER_YEAR && <p className="t-sub break-keep text-slate-700" data-testid="goal-full">{year}년 목표는 이미 세 가지예요 — 하나를 접거나 고쳐서 말씀하신 것을 넣으세요.</p>}
        {list.length > GOALS_PER_YEAR && <p className="t-sub break-keep text-slate-700" data-testid="goal-over">두 곳에서 적은 것이 모여 {list.length}가지예요 — 세 가지만 남기고 접어 주세요.</p>}
        {list.length === 0 && <p className="t-body break-keep text-slate-800">대표님이 {year}년에 꼭 이루고 싶으신 것 — 세 가지까지 정해요.</p>}
        {list.map((g) => {
          const at = goalNow(record, g, today)
          const done = g.status === 'done'
          return (
            <div key={g.id} className="rounded-(--radius-panel) border border-slate-200 bg-white px-3.5 pt-3 pb-1" data-testid="goal-row" data-status={g.status}>
              <p className="t-body font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{goalTitle(g)}</p>
              {g.how && <p className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]">{g.how}</p>}
              <p className={`t-sub break-keep ${done ? 'font-semibold text-slate-800' : 'text-slate-600'}`} data-testid="goal-now">
                {done ? `이뤘어요${g.doneOn ? ` · ${doneWord(g, true)}` : ' · 이룬 날은 몰라요'}` : at.reached ? `${at.text} — 이루신 것 같아요` : at.text}
              </p>
              {!!g.checks?.length && (
                <p className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="goal-last">
                  {md(g.checks[0].on)} {g.checks[0].text}
                </p>
              )}
              <div className="flex flex-wrap gap-x-3">
                {done ? (
                  <>
                    <button type="button" disabled={busy} onClick={() => askDone(g)} className={link} data-testid="goal-doneday">
                      이룬 날
                    </button>
                    <button type="button" disabled={busy} onClick={() => void put((fresh) => withGoalOpen(fresh, g.id), '다시 하는 중으로 바꿨어요', true)} className={link} data-testid="goal-reopen">
                      아직이에요
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" disabled={busy} onClick={() => askDone(g)} className={link} data-testid="goal-done">
                      이뤘어요
                    </button>
                    <button type="button" disabled={busy} onClick={() => setView({ on: 'check', g })} className={link} data-testid="goal-check">
                      들은 이야기{kept.checks?.[g.id] ? ' · 적던 것' : ''}
                    </button>
                  </>
                )}
                <button type="button" disabled={busy} onClick={() => editForm(g)} className={link} data-testid="goal-edit">
                  고치기
                </button>
                <button type="button" disabled={busy} onClick={() => void put((fresh) => withGoalOff(fresh, g.id), '접어 뒀어요', true)} className={link} data-testid="goal-off">
                  접기
                </button>
              </div>
            </div>
          )
        })}
        {list.length < GOALS_PER_YEAR && (
          <div className="flex flex-col gap-2">
            {list.length > 0 && <p className="t-sub font-semibold text-slate-700">하나 더 정하기</p>}
            {kinds}
          </div>
        )}
        {off.length > 0 && (
          <div className="flex flex-col" data-testid="goal-folded">
            <button type="button" aria-expanded={folded} onClick={() => setFolded(!folded)} className="tap t-sub min-h-10 self-start font-semibold text-slate-600 hover:underline">
              접어 둔 목표 {off.length}개 {folded ? '접기' : '보기'}
            </button>
            {folded &&
              off.map((g) => (
                <p key={g.id} className="t-sub flex items-center justify-between gap-3 text-slate-600">
                  <span className="min-w-0 break-keep [overflow-wrap:anywhere]">{goalTitle(g)}</span>
                  <button type="button" disabled={busy} onClick={() => void put((fresh) => withGoalBack(fresh, g.id), '다시 꺼냈어요', true)} className={`${link} shrink-0`} data-testid="goal-unfold">
                    다시 꺼내기
                  </button>
                </p>
              ))}
          </div>
        )}
        {onYearPlan && (
          <button type="button" onClick={onYearPlan} className="tap t-sub inline-flex min-h-10 items-center gap-1 self-start font-semibold text-brand-700 hover:underline" data-testid="goal-yearplan">
            1년 일정표 보기 <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
    </Modal>
  )
}
