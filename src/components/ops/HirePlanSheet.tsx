/**
 * D-1107 채용 계획 — 상담에서 들은 채용 · 정규직 전환 · 육아휴직 계획을 적고, 그때까지 챙긴다.
 *
 *  - 처음 보이는 것은 계획 목록뿐 — 계획마다 [안내 문구] · [뽑았어요] · [고치기] · [안 해요]. 하나도 없으면 바로 적는 칸.
 *  - [뽑았어요] 는 날짜를 적는다 → 청년이면 참여 신청을 언제까지 할 수 있는지 · 받을 서류를 부탁하는 글로 이어진다.
 *  - 직원 이름은 받지 않는다(몇 명 · 언제만). 보내는 것 · 신청하는 것은 사람이다 — 여기서는 적기만 한다.
 */
import { useContext, useState } from 'react'
import { Copy, Plus } from 'lucide-react'
import type { ClientOpsRecord, HirePlan, HirePlanKind } from '../../types/clientOps'
import { AuthContext } from '../../auth/authContext'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { undoEdits } from '../../services/clientMerge'
import { editClient } from '../../services/clientOpsService'
import { PLAN_KINDS, openPlans, planAfter, planDocsText, planEnd, planHeard, planInfo, planLines, planNoticeKey, planOut, planOutText, planRest, planTitle, planWhat, withPlan, withPlanApplied, withPlanDone, withPlanOff, withPlanStill } from '../../services/hirePlan'
import { planWhenText } from '../../services/hirePlanShape'
import { markNoticeSent } from '../../services/noticeSend'
import { hireNotice } from '../../services/outbound'
import { planStaffLine } from '../../services/staffSteps'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const pad = (n: number) => String(n).padStart(2, '0')
const field = 't-body h-12 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 tabular-nums focus:border-brand-500 focus:outline-none'

/** 이번 달부터 18개월 */
function monthsFrom(today: string): { value: string; label: string }[] {
  const base = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1
  return Array.from({ length: 18 }, (_, i) => {
    const t = base + i
    const value = `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`
    return { value, label: `${planWhenText(value, today)}${i === 0 ? '(이번 달)' : i === 1 ? '(다음 달)' : ''}` }
  })
}

interface Draft {
  id?: string
  kind: HirePlanKind
  count: string
  /** 'YYYY-MM' · 'YYYY-MM-DD' · '' */
  when: string
}

type View = { on: 'list' } | { on: 'form'; draft: Draft } | { on: 'done'; id: string; day: string; count: string } | { on: 'letter'; id: string }

export function HirePlanSheet({
  record,
  today,
  workspaceId,
  focus = '',
  startKind,
  start,
  onSaved,
  onAskDocs,
  onEmployment,
  onClose,
}: {
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  /** 바로 볼 계획(확인할 것에서 왔을 때) */
  focus?: string
  /** 새로 적을 갈래(상황 예시에서 '예' 라고 답했을 때) */
  startKind?: HirePlanKind
  /** 말로 '3월에 청년 2명 채용 계획 적어 줘' — 들은 것을 칸에 채워 연다(저장은 사람이) */
  start?: { kind: HirePlanKind; when: string; count: string }
  onSaved: (record: ClientOpsRecord) => void
  /** 서류 부탁 글을 문구 창으로 — [보냈어요] 가 요청한 서류로 남는다 */
  onAskDocs: (text: string) => void
  /** 고용지원금 화면으로(쓸 수 있을 때만) */
  onEmployment?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const me = auth?.session?.user.id ?? 'local'
  const sender = useSenderLine()
  const [busy, setBusy] = useState(false)
  const all = record.hirePlans ?? []
  const open = openPlans(record)
  const done = all.filter((p) => p.status === 'done').sort((a, b) => (b.doneOn ?? '').localeCompare(a.doneOn ?? ''))
  const blank = (kind?: HirePlanKind): Draft => ({ kind: kind ?? 'youth', count: '', when: '' })
  const edit = (p: HirePlan): Draft => ({ id: p.id, kind: p.kind, count: p.count ? String(p.count) : '', when: p.when })
  const doneView = (p: HirePlan): View => ({ on: 'done', id: p.id, day: p.when.length > 7 && p.when <= today ? p.when : planEnd(p) && planEnd(p) < today ? '' : today, count: p.count ? String(p.count) : '' })
  const [view, setView] = useState<View>(() => {
    const p = focus ? all.find((x) => x.id === focus) : undefined
    if (p?.status === 'planned') return p.when && planEnd(p) < today ? doneView(p) : p.when ? { on: 'list' } : { on: 'form', draft: edit(p) }
    if (start) return { on: 'form', draft: { ...start } }
    if (startKind) {
      const same = open.find((x) => x.kind === startKind)
      return { on: 'form', draft: same ? edit(same) : blank(startKind) }
    }
    return all.length ? { on: 'list' } : { on: 'form', draft: blank() }
  })

  /** 저장 — 누른 순간의 기록 위에 · 되돌리기 */
  const save = async (fn: (fresh: ClientOpsRecord) => ClientOpsRecord, say: string): Promise<ClientOpsRecord | null> => {
    if (busy) return null
    setBusy(true)
    try {
      let was: ClientOpsRecord | null = null
      const saved = await editClient(workspaceId, record.id, (fresh) => {
        was = null
        const next = fn(fresh)
        if (next === fresh) return null
        was = fresh
        return next
      })
      onSaved(saved)
      const before = was as ClientOpsRecord | null
      if (!before) {
        showToast('그 사이 바뀐 계획이에요 — 지금 상태를 봐 주세요')
        return saved
      }
      showToast(`${record.companyName || '업체'} — ${say}`, {
        label: '되돌리기',
        onClick: () => {
          void (async () => {
            try {
              onSaved(await editClient(workspaceId, record.id, (now) => undoEdits(before, saved, now)))
              showToast('되돌렸어요')
            } catch (cause) {
              showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요'))
            }
          })()
        },
      })
      return saved
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
      return null
    } finally {
      setBusy(false)
    }
  }

  const back = (
    <Button variant="ghost" disabled={busy} onClick={() => (all.length ? setView({ on: 'list' }) : onClose())} data-testid="hire-back">
      {all.length ? '뒤로' : '닫기'}
    </Button>
  )
  const title = `채용 계획 — ${record.companyName || '이름 없음'}`
  const close = () => {
    if (!busy) onClose()
  }

  if (view.on === 'form') {
    const d = view.draft
    const set = (x: Partial<Draft>) => setView({ on: 'form', draft: { ...d, ...x } })
    const byDay = d.when.length > 7
    const months = monthsFrom(today)
    const count = d.count.trim() ? Number(d.count) : null
    const kept = d.id ? all.find((p) => p.id === d.id)?.when : undefined
    // 지난 날은 계획이 아니다 — 이미 하셨으면 [뽑았어요] 로 뽑은 날을 적는다
    const past = byDay && d.when < today && d.when !== kept
    const badCount = count !== null && !(Number.isInteger(count) && count >= 1 && count <= 99)
    return (
      <Modal
        open
        size="md"
        title={d.id ? '계획 고치기' : title}
        onClose={close}
        footer={
          <div className="flex justify-end gap-2">
            {back}
            <Button
              variant="primary"
              disabled={busy || badCount || past}
              data-testid="hire-save"
              onClick={() =>
                void (async () => {
                  const saved = await save((fresh) => withPlan(fresh, { kind: d.kind, count, when: d.when }, nowIso(), d.id), d.id ? '계획을 고쳤어요' : `${planWhat({ kind: d.kind, count })} 계획을 적었어요`)
                  if (saved) setView({ on: 'list' })
                })()
              }
            >
              {busy ? '저장 중…' : '저장'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4" data-testid="hire-form">
          <fieldset className="flex flex-col gap-2">
            <legend className="t-body mb-2 font-semibold text-slate-900">어떤 계획인가요?</legend>
            <div className="flex flex-wrap gap-1.5">
              {PLAN_KINDS.map((k) => (
                <button
                  key={k.kind}
                  type="button"
                  aria-pressed={d.kind === k.kind}
                  data-testid="hire-kind"
                  data-kind={k.kind}
                  onClick={() => set({ kind: k.kind })}
                  className={`tap t-sub min-h-10 rounded-full border px-3.5 font-semibold ${d.kind === k.kind ? 'border-brand-600 bg-white text-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  {k.kind === 'hire' ? '채용 — 누구일지 몰라요' : k.chip}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="t-sub font-medium text-slate-700">{d.kind === 'leave' ? '언제부터' : '언제쯤'}</span>
              {byDay ? (
                <DayInput value={d.when} min={today} onDay={(v) => set({ when: v })} className={field} aria-label="언제" data-testid="hire-day" />
              ) : (
                <select value={d.when} onChange={(e) => set({ when: e.target.value })} className={field} data-testid="hire-month">
                  <option value="">아직 몰라요</option>
                  {d.when && !months.some((m) => m.value === d.when) && <option value={d.when}>{planWhenText(d.when, today)}</option>}
                  {months.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-sub font-medium text-slate-700">몇 명</span>
              <input type="text" inputMode="numeric" value={d.count} onChange={(e) => set({ count: e.target.value.replace(/[^\d]/g, '').slice(0, 2) })} placeholder="모르면 비워 두세요" className={field} data-testid="hire-count" />
            </label>
          </div>
          <button
            type="button"
            onClick={() => set({ when: byDay ? d.when.slice(0, 7) : d.when && `${d.when}-01` > today ? `${d.when}-01` : today })}
            className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline"
            data-testid="hire-by-day"
          >
            {byDay ? '달만 적기' : '날짜까지 알아요'}
          </button>
          {past && (
            <p className="t-sub break-keep text-danger-700" role="alert" data-testid="hire-past">
              지난 날이에요 — 이미 하셨으면 계획 목록에서 [{planInfo(d.kind).did}] 를 눌러 그날을 적어 주세요.
            </p>
          )}
        </div>
      </Modal>
    )
  }

  const current = view.on === 'list' ? undefined : all.find((p) => p.id === view.id)

  if (view.on === 'done' && current) {
    const info = planInfo(current.kind)
    const count = view.count.trim() ? Number(view.count) : null
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(view.day) && view.day <= today
    return (
      <Modal
        open
        size="md"
        title={`${planTitle(current, today)} — ${info.ask}`}
        onClose={close}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => setView({ on: 'form', draft: edit(current) })} data-testid="hire-moved">
              미뤄졌어요
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void (async () => (await save((fresh) => withPlanOff(fresh, current.id, nowIso()), '안 하기로 한 것으로 적었어요')) && setView({ on: 'list' }))()} data-testid="hire-off">
              안 하기로 했어요
            </Button>
            <Button variant="primary" disabled={busy || !ok} onClick={() => void (async () => (await save((fresh) => withPlanDone(fresh, current.id, view.day, count, nowIso()), `${planWhenText(view.day, today)} ${info.what} — 적었어요${planRest(current, count) ? ` · 남은 ${planRest(current, count)}명은 계획에 남겨 두었어요` : ''}`)) && setView({ on: 'list' }))()} data-testid="hire-done-save">
              {busy ? '저장 중…' : info.did}
            </Button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2" data-testid="hire-done-form">
          <label className="flex flex-col gap-1">
            <span className="t-sub font-medium text-slate-700">{info.dayLabel}</span>
            <DayInput value={view.day} max={today} onDay={(v) => setView({ ...view, day: v })} className={field} aria-label={info.dayLabel} data-testid="hire-done-day" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="t-sub font-medium text-slate-700">몇 명</span>
            <input type="text" inputMode="numeric" value={view.count} onChange={(e) => setView({ ...view, count: e.target.value.replace(/[^\d]/g, '').slice(0, 2) })} placeholder="모르면 비워 두세요" className={field} data-testid="hire-done-count" />
          </label>
        </div>
      </Modal>
    )
  }

  if (view.on === 'letter' && current) {
    const n = hireNotice(record, today, sender, current.id)
    const text = n?.text ?? ''
    const sentOn = record.notices?.[planNoticeKey(current)] ?? ''
    const send = async () => {
      if (busy || !n) return
      setBusy(true)
      try {
        const r = await markNoticeSent(n, { workspaceId, logOwner: me, today, known: [record] })
        onSaved(r.saved)
        showToast(`${record.companyName} — 안내를 보낸 것으로 적었어요`, {
          label: '되돌리기',
          onClick: () => {
            void r.undo().then(
              (back) => {
                onSaved(back)
                showToast('되돌렸어요')
              },
              () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'),
            )
          },
        })
        setView({ on: 'list' })
      } catch (cause) {
        showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
      } finally {
        setBusy(false)
      }
    }
    return (
      <Modal
        open
        size="md"
        title={`${planTitle(current, today)} — 안내 문구`}
        onClose={close}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            {back}
            <SmsButton phone={record.contactPhone} text={text} name={record.companyName} testId="hire-sms" />
            <Button variant="primary" disabled={busy} onClick={() => void copyText(text).then((ok) => showToast(ok ? '글을 복사했어요 — 보낸 뒤 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 다시 눌러 주세요'))} data-testid="hire-copy">
              <Copy aria-hidden="true" className="size-4" /> 문구 복사
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void send()} data-testid="hire-sent">
              보냈어요
            </Button>
          </div>
        }
      >
        {sentOn && <p className="t-sub mb-2 break-keep text-slate-600">{md(sentOn)}에 보낸 것으로 적혀 있어요</p>}
        {(current.recheck || planHeard(current)) && (
          <p className={`t-sub mb-2 break-keep [overflow-wrap:anywhere] ${current.recheck ? 'text-danger-700' : 'text-slate-600'}`} data-testid="hire-heard">
            {current.recheck ? `계획이 그대로인지 먼저 확인해 주세요 — ${md(current.recheck.on)}에 들은 말 “${current.recheck.said}”` : planHeard(current)}
          </p>
        )}
        <p className="t-body break-keep whitespace-pre-wrap text-slate-800 [overflow-wrap:anywhere]" data-testid="hire-letter">
          {text}
        </p>
      </Modal>
    )
  }

  return (
    <Modal
      open
      size="md"
      title={title}
      onClose={close}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setView({ on: 'form', draft: blank() })} data-testid="hire-add">
            <Plus aria-hidden="true" className="size-4" /> 계획 더하기
          </Button>
        </div>
      }
    >
      <ul className="flex flex-col divide-y divide-slate-200" data-testid="hire-list">
        {done.map((p) => {
          const info = planInfo(p.kind)
          const after = planAfter(record, p, today)
          const ask = planDocsText(record, p, today, sender)
          return (
            <li key={p.id} className="flex flex-col gap-1.5 py-3" data-testid="hire-row" data-status="done" data-id={p.id}>
              <p className="t-body font-semibold break-keep text-slate-900">
                {planWhenText(p.doneOn ?? '', today)} · {planWhat(p)} <span className="t-sub font-semibold text-slate-600">{info.did}</span>
              </p>
              {p.appliedOn ? (
                <p className="t-sub break-keep text-slate-600">참여 신청 {md(p.appliedOn)}</p>
              ) : after ? (
                <p className={`t-sub break-keep ${after.left <= 14 ? 'text-danger-700' : 'text-slate-700'}`} data-testid="hire-until">
                  참여 신청을 아직 안 했으면 {md(after.until)}까지예요{after.guess ? ' — 지난해 기준이라 올해 지침으로 확인하세요' : ''}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {after && (
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => void save((fresh) => withPlanApplied(fresh, p.id, today, nowIso()), '참여 신청을 낸 것으로 적었어요')} data-testid="hire-applied">
                    신청했어요
                  </Button>
                )}
                {ask && (
                  <Button size="sm" variant={after ? 'primary' : 'secondary'} disabled={busy} onClick={() => onAskDocs(ask)} data-testid="hire-docs">
                    서류 부탁하기
                  </Button>
                )}
                {onEmployment && (
                  <Button size="sm" variant="ghost" disabled={busy} onClick={onEmployment} data-testid="hire-employment">
                    고용지원금 열기
                  </Button>
                )}
              </div>
            </li>
          )
        })}
        {open.map((p, i) => {
          const info = planInfo(p.kind)
          const sentOn = record.notices?.[planNoticeKey(p)] ?? ''
          const late = !!p.toldDoneOn || (!!p.when && planEnd(p) < today)
          const ask = !!p.recheck && !p.toldDoneOn
          const lines = planLines(record, p, today)
          const out = planOut(record, p.kind)
          return (
            <li key={p.id} className="flex flex-col gap-1.5 py-3" data-testid="hire-row" data-status="planned" data-id={p.id}>
              <p className="t-body font-semibold break-keep text-slate-900">{planTitle(p, today)}</p>
              <p className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]">
                {p.recheck && !p.toldDoneOn ? `${md(p.recheck.on)}에 이렇게 들었어요: “${p.recheck.said}” — ${p.recheck.maybe ? '이 계획이 맞나요?' : '계획이 그대로인가요?'}` : p.toldDoneOn ? `이미 하셨다고 들었어요(${md(p.toldDoneOn)}) — ${info.dayLabel}을 적어 주세요` : late ? `${planWhenText(p.when, today)}이 지났어요 — 하셨으면 그 날짜를, 미뤄졌으면 [고치기] 에서 새 날짜를 적어 주세요` : out ? planOutText(p.kind) : lines[0]}
              </p>
              {!ask && !late && planStaffLine(record, [p]) && (
                <p className="t-sub break-keep text-slate-700" data-testid="hire-staff">
                  {planStaffLine(record, [p])}
                </p>
              )}
              {(p.appliedOn || sentOn) && (
                <p className="t-sub break-keep text-slate-600" data-testid="hire-state">
                  {[p.appliedOn ? `참여 신청 ${md(p.appliedOn)}` : '', sentOn ? `안내 보냄 ${md(sentOn)}` : ''].filter(Boolean).join(' · ')}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {ask && (
                  <Button size="sm" variant={i === 0 ? 'primary' : 'secondary'} disabled={busy} onClick={() => void save((fresh) => withPlanStill(fresh, p.id, nowIso()), '확인한 것으로 적었어요')} data-testid="hire-still">
                    {p.recheck?.maybe ? '네, 맞아요' : '그대로예요'}
                  </Button>
                )}
                <Button size="sm" variant={i === 0 && !ask && (late || !!sentOn) ? 'primary' : 'secondary'} disabled={busy} onClick={() => setView(doneView(p))} data-testid="hire-done">
                  {info.did}
                </Button>
                {!out && !late && !ask && (
                  <Button size="sm" variant={i === 0 && !sentOn ? 'primary' : 'secondary'} disabled={busy} onClick={() => setView({ on: 'letter', id: p.id })} data-testid="hire-letter-open">
                    안내 문구
                  </Button>
                )}
                {info.applyFirst && !out && !p.appliedOn && !ask && (
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => void save((fresh) => withPlanApplied(fresh, p.id, today, nowIso()), '참여 신청을 낸 것으로 적었어요')} data-testid="hire-applied">
                    참여 신청했어요
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setView({ on: 'form', draft: edit(p) })} data-testid="hire-edit">
                  고치기
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save((fresh) => withPlanOff(fresh, p.id, nowIso()), '안 하기로 한 것으로 적었어요')} data-testid="hire-off">
                  안 해요
                </Button>
              </div>
            </li>
          )
        })}
        {!open.length && !done.length && <li className="t-body py-3 break-keep text-slate-700">남은 계획이 없어요.</li>}
      </ul>
    </Modal>
  )
}
