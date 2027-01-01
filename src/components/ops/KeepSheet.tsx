/**
 * D-1110 가지고 계신 인증 · 특허 — 언제 끝나고, 언제까지 다시 신청해야 하는지.
 *
 *  - 처음 보이는 것은 하나에 한 줄(이름 · 다음에 할 일)뿐. 누르면 날짜를 고치거나 [신청하셨어요] 를 적는다.
 *  - 날짜를 모르는 것은 그 자리에 날짜 칸 하나. 적으면 회사 정보 칸으로 들어간다(두 벌을 만들지 않는다).
 *  - 고객 안내는 때가 되면 오늘 '보낼 안내' 에 저절로 뜬다 — 여기서는 적기만 한다.
 */
import { useId, useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { nowIso } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { undoEdits } from '../../services/clientMerge'
import { editClient } from '../../services/clientOpsService'
import { KEEP_CHECKED_ON, KEEP_RULES, keepDues, keepLetter, keepReads, keepRights, keepStage, keepWhen, keepWhy, withKeepAdded, withKeepDate, withKeepDone, withKeepFiled, withKeepUndone, type KeepDue, type KeepKind, type KeepRight } from '../../services/keepRights'
import { generateId } from '../../storage/localStore'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'

const field = 't-body h-12 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 tabular-nums focus:border-brand-500 focus:outline-none'
const ADD: KeepKind[] = ['venture', 'innobiz', 'mainbiz', 'women', 'direct', 'iso9001', 'iso14001', 'iso45001', 'patent', 'trademark', 'design', 'utility']
const isYearly = (k: KeepKind): boolean => Boolean(KEEP_RULES[k].yearly)

const say = (d: string, today: string): string => `${d.slice(0, 4) === today.slice(0, 4) ? '' : `${d.slice(0, 4)}년 `}${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

/** 한 줄 — 다음에 할 일 */
function stateText(r: KeepRight, d: KeepDue | undefined, today: string): string {
  if (d) return keepWhen(d, today)
  const why = keepWhy(r, today)
  if (why === 'text') return `적힌 날짜를 확인해 주세요 — '${(r.ask ?? '').replace(/\s+/g, ' ').slice(0, 60)}'`
  if (why === 'filed') return '출원한 날을 적으면 언제까지 내는지 알 수 있어요'
  if (why === 'old') return '예전 기준의 디자인이에요 — 남은 기간을 특허사무소에 확인해 주세요'
  if (why === 'renewed') return '등록한 지 10년이 넘었어요 — 갱신했으면 끝나는 날을 적어 주세요'
  if (why === 'day') return isYearly(r.kind) ? '등록한 날을 적으면 해마다 챙겨요' : '끝나는 날을 적어 두세요'
  return isYearly(r.kind) ? '챙길 연차료가 없어요' : `${say(r.until, today)}에 끝났어요`
}
/** 이 권리에서 적을 날 — 등록한 날 · 출원한 날 · 끝나는 날 */
const dayLabel = (r: KeepRight, today: string): string => (!isYearly(r.kind) ? '끝나는 날' : keepWhy(r, today) === 'filed' ? '출원한 날' : '등록한 날')
const dayOf = (r: KeepRight, today: string): string => (!isYearly(r.kind) ? r.until : keepWhy(r, today) === 'filed' ? r.filedOn : r.regOn)
/** 적었는데 그대로 읽히지 않을 때 — '적었어요' 라고 하지 않는다 */
const NOT_READ = '적었지만 서류함에 적힌 날짜가 더 늦어 그 날로 챙겨요 — 서류함의 유효기간도 고쳐 주세요'

export function KeepSheet({ record, today, workspaceId, onSaved, onLetter, onClose }: { record: ClientOpsRecord; today: string; workspaceId: string | null; onSaved: (record: ClientOpsRecord) => void; /** 지금 보낼 안내가 있을 때 그 판으로 */ onLetter?: () => void; onClose: () => void }) {
  const { showToast } = useToast()
  const uid = useId()
  const [busy, setBusy] = useState(false)
  const rights = keepRights(record, today)
  // 한 권리에 챙길 날이 둘이면(상표 등록료 두 번째 몫 · 갱신) 이른 것
  const dues = new Map([...keepDues(record, today)].reverse().map((d) => [d.right.id, d]))
  // 급한 것 먼저 — 날짜를 모르는 것은 맨 뒤
  const order = [...rights].sort((a, b) => (dues.get(a.id)?.by ?? '9999').localeCompare(dues.get(b.id)?.by ?? '9999'))
  const [openId, setOpenId] = useState('')
  const [day, setDay] = useState('')
  const [adding, setAdding] = useState(rights.length === 0)
  // 이미 적어 둔 것 말고 첫 번째 — 특허 · 상표는 여럿일 수 있다
  const blankDraft = (): { kind: KeepKind; no: string; day: string } => ({ kind: ADD.find((k) => isYearly(k) || k === 'trademark' || !rights.some((r) => r.kind === k)) ?? 'patent', no: '', day: '' })
  const [draft, setDraft] = useState(blankDraft)
  const letter = keepLetter(record, today)

  /** 저장 — 누른 순간의 기록 위에 · 되돌리기 */
  const save = async (fn: (fresh: ClientOpsRecord) => ClientOpsRecord, done: string | ((saved: ClientOpsRecord) => string)): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    try {
      let was: ClientOpsRecord | null = null
      const saved = await editClient(workspaceId, record.id, (fresh) => {
        was = fresh
        return fn(fresh)
      })
      onSaved(saved)
      const before = was as ClientOpsRecord | null
      showToast(
        typeof done === 'string' ? done : done(saved),
        before
          ? {
              label: '되돌리기',
              onClick: () =>
                void (async () => {
                  try {
                    onSaved(await editClient(workspaceId, record.id, (now) => undoEdits(before, saved, now)))
                    showToast('되돌렸어요')
                  } catch (cause) {
                    showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요'))
                  }
                })(),
            }
          : undefined,
      )
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveDay = async (r: KeepRight, on: string): Promise<void> => {
    const label = dayLabel(r, today)
    const put = label === '출원한 날' ? withKeepFiled : withKeepDate
    if (await save((fresh) => put(fresh, keepRights(fresh, today).find((x) => x.id === r.id) ?? r, on, generateId), (saved) => (label === '출원한 날' || keepReads(saved, r.kind, on) ? `${r.name} — ${label}을 적었어요` : NOT_READ))) {
      setOpenId('')
      setDay('')
    }
  }
  const addDraft = async (): Promise<void> => {
    const no = draft.no.trim()
    const { name } = withKeepAdded(record, draft.kind, no, draft.day, generateId)
    if (await save((fresh) => withKeepAdded(fresh, draft.kind, no, draft.day, generateId).record, (saved) => (keepReads(saved, draft.kind, draft.day) ? `${name} — 적었어요. 때가 되면 알려 드려요` : NOT_READ))) setAdding(false)
  }
  const many = isYearly(draft.kind) || draft.kind === 'trademark'
  const noBad = many && draft.no.trim() !== '' && !/^\d{2}-\d{7}$/.test(draft.no.trim())

  return (
    <Modal
      open
      size="md"
      title="인증 · 특허 이어 가기"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {letter && onLetter && (
            <Button variant="primary" onClick={onLetter} data-testid="keep-letter">
              고객 안내 보기
            </Button>
          )}
          <Button variant="secondary" onClick={onClose} data-testid="keep-close">
            닫기
          </Button>
        </div>
      }
    >
      <div data-testid="keep-sheet">
        {order.length > 0 && (
          <ul className="flex flex-col gap-2">
            {order.map((r) => {
              const d = dues.get(r.id)
              const on = openId === r.id
              const blank = keepWhy(r, today) !== null
              const stage = d ? keepStage(d, today) : null
              const label = dayLabel(r, today)
              return (
                <li key={r.id} className="rounded-(--radius-card) border border-slate-200 bg-white" data-testid="keep-row" data-kind={r.kind} data-id={r.id}>
                  <button type="button" aria-expanded={on} aria-controls={`${uid}-${r.id}`} onClick={() => (setOpenId(on ? '' : r.id), setDay(dayOf(r, today)))} className="tap flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="t-body block font-semibold text-slate-900 [overflow-wrap:anywhere]">{r.name}</span>
                      <span className={`t-sub block break-keep ${!d?.done && (stage === 'last' || stage === 'late') ? 'text-danger-700' : 'text-slate-600'}`} data-testid="keep-state">
                        {stateText(r, d, today)}
                      </span>
                    </span>
                    <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-slate-400 transition-transform ${on ? 'rotate-180' : ''}`} />
                  </button>
                  {on && (
                    <div id={`${uid}-${r.id}`} className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3">
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="flex min-w-44 flex-1 flex-col gap-1">
                          <span className="t-sub font-medium text-slate-700">{label}</span>
                          <DayInput value={day} max={isYearly(r.kind) ? today : undefined} onDay={setDay} className={field} aria-label={label} data-testid="keep-day" />
                        </label>
                        <Button variant={blank ? 'primary' : 'secondary'} disabled={busy || !day || (day === dayOf(r, today) && keepWhy(r, today) !== 'renewed')} onClick={() => void saveDay(r, day)} data-testid="keep-day-save">
                          {busy ? '저장 중…' : '저장'}
                        </Button>
                      </div>
                      {d && (d.done || stage !== null) && (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          data-testid="keep-done"
                          onClick={() =>
                            void save(
                              (fresh) => (d.done ? withKeepUndone(fresh, d.id) : withKeepDone(fresh, d.id, nowIso())),
                              d.done ? '아직 신청 전으로 되돌렸어요' : d.year ? `${d.year}년차 연차료를 내신 것으로 적었어요 — 다음 해 몫을 챙길게요` : d.half ? '등록료는 더 낼 것이 없는 것으로 적었어요' : '다시 신청하신 것으로 적었어요 — 끝나는 날이 지나면 새 증서를 부탁해요',
                            )
                          }
                        >
                          {d.done ? '아직 신청 전이에요' : d.year ? '연차료를 내셨어요' : d.half ? '더 낼 등록료가 없어요' : '다시 신청하셨어요'}
                        </Button>
                      )}
                      <p className="t-sub break-keep text-slate-500" data-testid="keep-law">
                        기준 —{' '}
                        {KEEP_RULES[r.kind].url ? (
                          <a href={KEEP_RULES[r.kind].url} target="_blank" rel="noreferrer" className="underline decoration-slate-300 underline-offset-4 hover:decoration-current">
                            {KEEP_RULES[r.kind].law}
                          </a>
                        ) : (
                          KEEP_RULES[r.kind].law
                        )}{' '}
                        ({KEEP_CHECKED_ON.replace(/-/g, '.')} 확인)
                      </p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {adding ? (
          <div className={`flex flex-col gap-3 ${order.length ? 'mt-4 rounded-(--radius-card) border border-slate-200 bg-white p-4' : ''}`} data-testid="keep-add-form">
            {!order.length && <p className="t-body break-keep text-slate-700">적어 둔 인증 · 특허가 없어요. 확인서나 특허증을 서류함에 넣으면 저절로 적혀요.</p>}
            <label className="flex flex-col gap-1">
              <span className="t-sub font-medium text-slate-700">무엇인가요</span>
              <select value={draft.kind} onChange={(e) => setDraft({ kind: e.target.value as KeepKind, no: '', day: '' })} className={field} data-testid="keep-add-kind">
                {ADD.map((k) => (
                  <option key={k} value={k}>
                    {KEEP_RULES[k].label}
                  </option>
                ))}
              </select>
            </label>
            {many && (
              <label className="flex flex-col gap-1">
                <span className="t-sub font-medium text-slate-700">등록번호(모르면 비워 두세요)</span>
                <input type="text" inputMode="numeric" value={draft.no} onChange={(e) => setDraft({ ...draft, no: e.target.value.replace(/[^\d-]/g, '').slice(0, 10) })} placeholder="10-1234567" aria-invalid={noBad} className={field} data-testid="keep-add-no" />
                {noBad && <span className="t-sub break-keep text-danger-700">등록증에 적힌 10-1234567 꼴로 적어 주세요</span>}
              </label>
            )}
            <label className="flex flex-col gap-1">
              <span className="t-sub font-medium text-slate-700">{isYearly(draft.kind) ? '등록한 날' : '끝나는 날'}</span>
              <DayInput value={draft.day} max={isYearly(draft.kind) ? today : undefined} onDay={(v) => setDraft({ ...draft, day: v })} className={field} aria-label={isYearly(draft.kind) ? '등록한 날' : '끝나는 날'} data-testid="keep-add-day" />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              {order.length > 0 && (
                <Button variant="ghost" disabled={busy} onClick={() => setAdding(false)}>
                  그만두기
                </Button>
              )}
              <Button variant={letter ? 'secondary' : 'primary'} disabled={busy || !draft.day || noBad} onClick={() => void addDraft()} data-testid="keep-add-save">
                {busy ? '저장 중…' : '적기'}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" className="mt-2" onClick={() => (setDraft(blankDraft()), setAdding(true))} data-testid="keep-add">
            <Plus aria-hidden="true" className="size-4" />
            하나 더 적기
          </Button>
        )}
      </div>
    </Modal>
  )
}
