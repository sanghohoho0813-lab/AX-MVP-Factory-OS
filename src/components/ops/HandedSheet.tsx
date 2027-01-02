/**
 * D-1120 전문가에게 넘긴 일 — 세무사 · 노무사 · 변리사 · 법무사께 무엇을 언제 넘겼고, 소식이 왔는지.
 *
 *  - 처음 보이는 것은 기다리는 일 목록뿐. 하나도 없으면 바로 적는 칸(무슨 일 · 어떤 분 · 이름).
 *  - 적으면 전할 글 — 대표님께 여쭤보기 전에는 회사 이름을 가린 첫 문의, 여쭤본 뒤에는 회사 정보를 넣은 부탁.
 *  - 보내는 것은 사람이다(복사 · 문자 열기까지만). [넘겼어요] 를 눌러야 기록이 남는다.
 */
import { useEffect, useState } from 'react'
import { ChevronDown, Copy, Plus } from 'lucide-react'
import type { ClientOpsRecord, HandedWork, ServiceKey } from '../../types/clientOps'
import { isServiceOpen, serviceFullName } from '../../content/clientOpsCatalog'
import { serviceStateOf } from '../../types/clientOps'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { undoEdits } from '../../services/clientMerge'
import { editClient, listClients } from '../../services/clientOpsService'
import { EXPERTS, NO_FEE_LINE, answeredDue, bareExpert, chaseText, docsToGive, expertCall, expertTo, expertsOf, giveText, handedState, heldDocNames, hidden, okText, openHanded, quietDays, roleOfWork, withHanded, withHandedAsked, withHandedNews, withHandedStatus, type Expert, type HandedInput } from '../../services/handed'
import { EXPERT_ROLES } from '../../services/handedShape'
import { generateId } from '../../storage/localStore'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import type { HandedStart } from './HandedLine'
import { SmsButton } from './SmsButton'

const field = 't-body h-12 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 focus:border-brand-500 focus:outline-none'
const chip = (on: boolean) => `tap t-sub min-h-10 max-w-full rounded-full border px-3 text-left font-semibold break-keep [overflow-wrap:anywhere] ${on ? 'border-slate-700 bg-slate-100 text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

type View = { on: 'list' } | { on: 'form' } | { on: 'letter' } | { on: 'news'; id: string } | { on: 'chase'; id: string }

export function HandedSheet({
  record,
  today,
  workspaceId,
  focus = '',
  start,
  onSaved,
  onWork,
  onClose,
}: {
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  /** 바로 소식을 적을 줄(확인할 것에서 왔을 때) */
  focus?: string
  /** 업무 카드 · 말에서 왔을 때 — 아는 것을 채워 연다 */
  start?: HandedStart
  onSaved: (record: ClientOpsRecord) => void
  /** 그 업무 칸으로(끝났으면 완료로 바꾸러) */
  onWork: (key: ServiceKey) => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const [busy, setBusy] = useState(false)
  const open = openHanded(record)
  const ended = (record.handed ?? []).filter((h) => h.status !== 'open')
  const blank = (s?: HandedStart): HandedInput => ({ id: generateId(), role: s?.role ?? roleOfWork(s?.what ?? '') ?? 'tax', name: s?.name ?? '', phone: '', what: s?.what ?? '', ...(s?.workKey ? { workKey: s.workKey } : {}), on: s?.on && s.on <= today ? s.on : today, due: '', ok: false })
  const [draft, setDraft] = useState<HandedInput>(() => blank(start))
  const [view, setView] = useState<View>(() => (focus && open.some((h) => h.id === focus) ? { on: 'news', id: focus } : start || !open.length ? { on: 'form' } : { on: 'list' }))
  const [people, setPeople] = useState<Expert[]>([])
  const [contact, setContact] = useState(true)
  const [bizNo, setBizNo] = useState(false)
  const [docs, setDocs] = useState<string[]>([])
  const [docsAll, setDocsAll] = useState(false)
  const [note, setNote] = useState('')
  const [news, setNews] = useState('')
  const [newDue, setNewDue] = useState('')
  const [got, setGot] = useState(false)
  const [showEnded, setShowEnded] = useState(false)
  /** 맡을 분을 직접 골랐나 */
  const [picked, setPicked] = useState(false)
  const set = (patch: Partial<HandedInput>) => setDraft((d) => ({ ...d, ...patch }))

  // 전에 맡긴 분 — 모든 업체의 기록에서(못 읽으면 칸에 직접 적는다)
  useEffect(() => {
    let alive = true
    void listClients(workspaceId)
      .then((all) => {
        if (alive) setPeople(expertsOf(all, record))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 창을 열 때 한 번
  }, [])

  /** 저장 — 누른 순간의 기록 위에 · 되돌리기 */
  const save = async (fn: (fresh: ClientOpsRecord) => ClientOpsRecord, say: string, extra?: { label: string; onClick: () => void }): Promise<boolean> => {
    if (busy) return false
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
      showToast(
        before ? say : '그대로예요 — 바뀐 것이 없어요',
        extra ??
          (before
            ? {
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
              }
            : undefined),
      )
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const copy = async (text: string, say: string) => showToast((await copyText(text)) ? say : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')

  const hit = (id: string) => (record.handed ?? []).find((h) => h.id === id)
  const known = people.filter((p) => p.role === draft.role).slice(0, 4)
  const held = heldDocNames(record, today)
  const firstDocs = docsToGive(record, draft.workKey, today)
  const what = draft.what.trim()
  const letter = giveText(record, draft, { named: draft.ok, contact, bizNo, docs: draft.ok ? docs : [], note }, today, sender)
  const openWorkKey = (h: HandedWork | undefined): ServiceKey | null => (h?.workKey && isServiceOpen(serviceStateOf(record.services, h.workKey).status) ? h.workKey : null)

  const toLetter = () => {
    if (!docs.length && firstDocs.length) setDocs(firstDocs)
    setView({ on: 'letter' })
  }
  const edit = (h: HandedWork) => {
    setDraft({ id: h.id, role: h.role, name: h.name, phone: h.phone ?? '', what: h.what, ...(h.workKey ? { workKey: h.workKey } : {}), on: h.on, due: h.due ?? '', ok: !!h.okOn })
    setDocs([])
    setNote('')
    setView({ on: 'form' })
  }
  /** already — 벌써 넘긴 일을 적기만(회사 정보도 이미 드렸다고 본다 — 전할 글을 거치지 않는다) */
  const saveDraft = async (already = false) => {
    const fresh = !hit(draft.id)
    // 글을 다시 보낸 것이면 칸이 그대로여도 오늘 이야기가 오간 것이다
    const again = !fresh && view.on === 'letter'
    const put = (r: ClientOpsRecord) => {
      const at = nowIso()
      const next = withHanded(r, already ? { ...draft, ok: true } : draft, today, at)
      const h = (next.handed ?? []).find((x) => x.id === draft.id)
      return again && h && h.okOn !== today ? withHandedAsked(next, draft.id, today, at) : next
    }
    if (!(await save(put, fresh ? `${expertTo(draft)} 넘긴 것으로 적었어요 — 소식이 없으면 알려 드려요` : '고쳤어요'))) return
    setDraft(blank())
    setPicked(false)
    setDocs([])
    setNote('')
    setView({ on: 'list' })
  }
  const finish = async (h: HandedWork) => {
    const key = openWorkKey(h)
    const ok = await save((r) => withHandedStatus(r, h.id, 'done', today, nowIso()), key ? `끝난 일로 적었어요 — '${serviceFullName(key)}' 업무도 완료로 바꿀까요?` : '끝난 일로 적었어요', key ? { label: '업무 보기', onClick: () => onWork(key) } : undefined)
    if (ok) setView({ on: 'list' })
  }

  const title = view.on === 'news' ? '소식 적기' : view.on === 'chase' ? '어디까지 됐는지 여쭙기' : view.on === 'letter' ? '전할 글' : view.on === 'form' ? (hit(draft.id) ? '넘긴 일 고치기' : '전문가에게 넘기기') : '전문가에게 넘긴 일'
  const focused = view.on === 'news' || view.on === 'chase' ? hit(view.id) : undefined
  const back = () => setView(open.length || ended.length ? { on: 'list' } : { on: 'form' })

  const footer =
    view.on === 'form' ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {(open.length > 0 || ended.length > 0) && (
          <Button variant="secondary" disabled={busy} onClick={back}>
            목록
          </Button>
        )}
        {hit(draft.id) && (
          <Button variant="secondary" disabled={busy || !what} onClick={() => void saveDraft()} data-testid="handed-save">
            저장
          </Button>
        )}
        {!hit(draft.id) && (
          <Button variant={start?.told ? 'primary' : 'secondary'} disabled={busy || !what} onClick={() => void saveDraft(true)} data-testid="handed-already">
            이미 넘겼어요
          </Button>
        )}
        <Button variant={start?.told && !hit(draft.id) ? 'secondary' : 'primary'} disabled={busy || !what} onClick={toLetter} data-testid="handed-next">
          전할 글 만들기
        </Button>
      </div>
    ) : view.on === 'letter' ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => setView({ on: 'form' })}>
          이전
        </Button>
        <SmsButton phone={draft.phone} text={letter} name={expertCall(draft)} testId="handed-sms" />
        <Button variant="secondary" onClick={() => void copy(letter, '복사했어요 — 카톡이나 문자에 붙여 보내세요')} data-testid="handed-copy">
          <Copy aria-hidden="true" className="size-4" /> 복사
        </Button>
        <Button variant="primary" disabled={busy || !what} onClick={() => void saveDraft()} data-testid="handed-done">
          {hit(draft.id) ? '보냈어요' : draft.ok ? '넘겼어요' : '물어봤어요'}
        </Button>
      </div>
    ) : view.on === 'news' && focused ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={back}>
          목록
        </Button>
        <Button
          variant="primary"
          disabled={busy || (!news.trim() && !newDue && !got)}
          data-testid="handed-news-save"
          onClick={() =>
            void (async () => {
              if (await save((r) => withHandedNews(r, focused.id, news, today, nowIso(), newDue || undefined, got), '소식을 적어 두었어요')) {
                setNews('')
                setNewDue('')
                setGot(false)
                setView({ on: 'list' })
              }
            })()
          }
        >
          적어 두기
        </Button>
      </div>
    ) : view.on === 'chase' && focused ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={back}>
          목록
        </Button>
        <SmsButton phone={focused.phone ?? ''} text={chaseText(record, focused, sender)} name={expertCall(focused)} testId="handed-chase-sms" />
        <Button variant="secondary" onClick={() => void copy(chaseText(record, focused, sender), '복사했어요 — 카톡이나 문자에 붙여 보내세요')} data-testid="handed-chase-copy">
          <Copy aria-hidden="true" className="size-4" /> 복사
        </Button>
        <Button
          variant="primary"
          disabled={busy}
          data-testid="handed-chase-done"
          onClick={() =>
            void (async () => {
              if (await save((r) => withHandedAsked(r, focused.id, today, nowIso()), '오늘 여쭌 것으로 적었어요 — 소식이 없으면 다시 알려 드려요')) setView({ on: 'list' })
            })()
          }
        >
          여쭤봤어요
        </Button>
      </div>
    ) : undefined

  return (
    <Modal open size="md" title={`${record.companyName || '업체'} — ${title}`} onClose={() => !busy && onClose()} footer={footer}>
      <div data-testid="handed-sheet" data-view={view.on} className="flex flex-col gap-3">
        {view.on === 'list' && (
          <>
            {open.length === 0 && <p className="t-body break-keep text-slate-700">지금 기다리는 일이 없어요.</p>}
            <ul className="flex flex-col divide-y divide-slate-100">
              {open.map((h) => (
                <li key={h.id} data-testid="handed-row" className="flex flex-col gap-1 py-3 first:pt-0">
                  <p className="t-card break-keep text-slate-900 [overflow-wrap:anywhere]">{h.what}</p>
                  <p className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]">{expertCall(h)}</p>
                  <p className={`t-sub break-keep [overflow-wrap:anywhere] ${quietDays(h, today) ? 'font-semibold text-danger-700' : 'text-slate-600'}`} data-testid="handed-state">
                    {handedState(h, today)}
                  </p>
                  {h.news?.[0] && <p className="t-body break-keep text-slate-800 [overflow-wrap:anywhere]">“{h.news[0].text}”</p>}
                  {!h.okOn && <p className="t-sub break-keep text-slate-600">회사 이름은 아직 알리지 않았어요 — 대표님께 여쭤본 뒤 [고치기] 에서 회사 정보를 넣어 보내세요.</p>}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => { setNews(''); setNewDue(''); setGot(false); setView({ on: 'news', id: h.id }) }} data-testid="handed-news">
                      소식 적기
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setView({ on: 'chase', id: h.id })} data-testid="handed-chase">
                      여쭤보기
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => void finish(h)} data-testid="handed-finish">
                      끝났어요
                    </Button>
                    <button type="button" onClick={() => edit(h)} className="tap t-sub min-h-10 px-2 font-semibold text-slate-600 hover:underline" data-testid="handed-edit">
                      고치기
                    </button>
                    <button type="button" disabled={busy} onClick={() => void save((r) => withHandedStatus(r, h.id, 'off', today, nowIso()), '안 하기로 한 일로 적었어요')} className="tap t-sub min-h-10 px-2 font-semibold text-slate-600 hover:underline" data-testid="handed-off">
                      안 해요
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <Button
              variant="primary"
              className="self-start"
              data-testid="handed-add"
              onClick={() => {
                setDraft(blank())
                setPicked(false)
                setDocs([])
                setNote('')
                setView({ on: 'form' })
              }}
            >
              <Plus aria-hidden="true" className="size-4" /> 넘긴 일 적기
            </Button>
            {ended.length > 0 && (
              <div>
                <button type="button" aria-expanded={showEnded} onClick={() => setShowEnded((v) => !v)} className="tap t-sub inline-flex min-h-10 items-center gap-1 font-semibold text-slate-600" data-testid="handed-ended">
                  끝난 일 {ended.length}건 <ChevronDown aria-hidden="true" className={`size-4 ${showEnded ? 'rotate-180' : ''}`} />
                </button>
                {showEnded && (
                  <ul className="flex flex-col divide-y divide-slate-100">
                    {ended.map((h) => (
                      <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5" data-testid="handed-ended-row">
                        <span className="t-sub min-w-0 break-keep text-slate-700 [overflow-wrap:anywhere]">
                          {h.what} · {expertCall(h)} · {handedState(h, today)}
                        </span>
                        <button type="button" disabled={busy} onClick={() => void save((r) => withHandedStatus(r, h.id, 'open', today, nowIso()), '다시 기다리는 일로 두었어요')} className="tap t-sub min-h-10 shrink-0 font-semibold text-slate-600 hover:underline">
                          다시 열기
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}

        {view.on === 'form' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">무슨 일인가요?</span>
              <input
                value={draft.what}
                maxLength={60}
                onChange={(e) => {
                  // 일에 맞는 분으로 — 적는 동안 맞춘다(칸을 떠날 때 바꾸면 창 높이가 움직여 바로 누른 단추가 안 눌린다). 직접 고른 뒤에는 그대로
                  const r = roleOfWork(e.target.value)
                  set({ what: e.target.value, ...(r && !picked && !draft.name.trim() && !start?.role ? { role: r } : {}) })
                }}
                placeholder="예: 특허 출원"
                className={field}
                data-testid="handed-what"
              />
            </label>
            <div className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">누가 맡나요?</span>
              <div role="group" aria-label="누가 맡나요" className="flex flex-wrap gap-1.5">
                {EXPERT_ROLES.map((r) => (
                  <button key={r} type="button" aria-pressed={draft.role === r} onClick={() => { setPicked(true); set({ role: r }) }} className={chip(draft.role === r)} data-testid="handed-role" data-role={r}>
                    {EXPERTS[r].label}
                  </button>
                ))}
              </div>
            </div>
            {!what && EXPERTS[draft.role].works.length > 0 && (
              <div className="flex flex-wrap gap-1.5" data-testid="handed-works">
                {EXPERTS[draft.role].works.map((w) => (
                  <button key={w} type="button" onClick={() => set({ what: w })} className={chip(false)}>
                    {w}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="t-sub font-semibold text-slate-700">이름(선택)</span>
                <input value={draft.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="예: 김정훈" className={field} data-testid="handed-name" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-sub font-semibold text-slate-700">연락처(선택)</span>
                <input value={draft.phone} maxLength={30} inputMode="tel" onChange={(e) => set({ phone: e.target.value })} className={`${field} tabular-nums`} data-testid="handed-phone" />
              </label>
            </div>
            {known.length > 0 && (
              <div className="flex flex-col gap-1" data-testid="handed-known">
                <span className="t-sub font-semibold text-slate-700">전에 맡긴 분</span>
                <div className="flex flex-wrap gap-1.5">
                  {known.map((p) => (
                    <button key={p.name} type="button" aria-pressed={bareExpert(draft.name) === p.name} onClick={() => set({ name: p.name, phone: p.phone })} className={chip(bareExpert(draft.name) === p.name)}>
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(hit(draft.id) || start?.askOn || (start?.on && start.on !== today)) && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="t-sub font-semibold text-slate-700">{start?.askOn && !hit(draft.id) ? '언제 넘기셨나요?' : '넘긴 날'}</span>
                  <DayInput value={draft.on} max={today} onDay={(v) => v && set({ on: v })} className={field} aria-label="넘긴 날" />
                </label>
              </div>
            )}
          </>
        )}

        {view.on === 'letter' && (
          <>
            <button type="button" aria-pressed={draft.ok} onClick={() => set({ ok: !draft.ok })} data-testid="handed-ok" className={`${chip(draft.ok)} self-start`}>
              {draft.ok ? '✓ ' : ''}대표님께 여쭤봤어요 — 회사 정보를 넣을게요
            </button>
            {!draft.ok && (
              <div className="flex flex-wrap items-center gap-x-3">
                <p className="t-sub break-keep text-slate-600">지금은 회사 이름을 가리고 물어보는 글이에요.</p>
                <button type="button" onClick={() => void copy(okText(record, draft, sender), '대표님께 여쭤볼 글을 복사했어요')} className="tap t-sub inline-flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="handed-ask-ok">
                  <Copy aria-hidden="true" className="size-4" /> 대표님께 여쭤볼 글 복사
                </button>
              </div>
            )}
            {draft.ok && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="글에 넣을 것">
                <button type="button" aria-pressed={contact} onClick={() => setContact((v) => !v)} className={chip(contact)}>
                  {contact ? '✓ ' : ''}대표님 연락처
                </button>
                {record.businessNumber.trim() && (
                  <button type="button" aria-pressed={bizNo} onClick={() => setBizNo((v) => !v)} className={chip(bizNo)} data-testid="handed-bizno">
                    {bizNo ? '✓ ' : ''}사업자등록번호
                  </button>
                )}
                {[...new Set([...firstDocs, ...docs])].map((d) => (
                  <button key={d} type="button" aria-pressed={docs.includes(d)} onClick={() => setDocs((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]))} className={chip(docs.includes(d))} data-testid="handed-doc">
                    {docs.includes(d) ? '✓ ' : ''}
                    {d}
                  </button>
                ))}
                {!docsAll && held.some((d) => !firstDocs.includes(d) && !docs.includes(d)) && (
                  <button type="button" onClick={() => setDocsAll(true)} className={chip(false)}>
                    보낼 서류 더 고르기
                  </button>
                )}
                {docsAll &&
                  held
                    .filter((d) => !firstDocs.includes(d) && !docs.includes(d))
                    .map((d) => (
                      <button key={d} type="button" aria-pressed={false} onClick={() => setDocs((l) => [...l, d])} className={chip(false)}>
                        {d}
                      </button>
                    ))}
              </div>
            )}
            <label className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">덧붙일 말(선택)</span>
              <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={draft.role === 'patent' ? '예: 시제품이 있고 아직 공개하지 않았습니다' : '예: 이달 안에 진행하고 싶어 하십니다'} className={field} data-testid="handed-note" />
            </label>
            <div className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">언제까지 답을 받기로 했나요?(선택)</span>
              <DayInput value={draft.due} min={today} clearable onDay={(v) => set({ due: v })} className={field} aria-label="언제까지" data-testid="handed-due" />
            </div>
            <pre className="t-body rounded-(--radius-control) border border-slate-200 bg-white p-3 font-sans break-keep whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere]" data-testid="handed-letter">
              {letter}
            </pre>
            {!draft.ok && (
              <p className="t-sub break-keep text-slate-600" data-testid="handed-hid">
                {hidden(record, [draft.what, note]) ? '회사를 알아볼 이름 · 번호 · 주소는 이 글에서 뺐어요. ' : ''}그래도 알아볼 만한 말이 남아 있는지 보고 보내 주세요.
              </p>
            )}
            {NO_FEE_LINE[draft.role] && (
              <p className="t-sub break-keep text-slate-600" data-testid="handed-nofee">
                {NO_FEE_LINE[draft.role]}
              </p>
            )}
          </>
        )}

        {view.on === 'news' && focused && (
          <>
            <p className="t-body break-keep text-slate-800 [overflow-wrap:anywhere]">
              {expertTo(focused)} 넘긴 <b className="font-semibold">{focused.what}</b> · {handedState(focused, today)}
            </p>
            <label className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">들은 소식</span>
              <textarea value={news} maxLength={300} rows={3} onChange={(e) => setNews(e.target.value)} placeholder="예: 출원서 초안을 다음 주에 보내 주신대요" className="t-body w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 focus:border-brand-500 focus:outline-none" data-testid="handed-news-text" />
            </label>
            {/* 받기로 한 날 전에 들은 소식은 답이 온 것인지 이야기만 들은 것인지 모른다 — 답일 때만 누르게 */}
            {focused.due && focused.due > today && !answeredDue(focused) && (
              <label className="tap t-body flex min-h-10 cursor-pointer items-center gap-2 break-keep text-slate-800">
                <input type="checkbox" checked={got} onChange={(e) => setGot(e.target.checked)} className="size-5 shrink-0" data-testid="handed-news-got" />
                {md(focused.due)}까지 받기로 한 답이 왔어요
              </label>
            )}
            <div className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">다음 답은 언제까지?(선택)</span>
              <DayInput value={newDue} min={today} clearable onDay={setNewDue} className={field} aria-label="다음 답은 언제까지" data-testid="handed-news-due" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => setView({ on: 'chase', id: focused.id })}>
                아직이면 여쭤보기
              </Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void finish(focused)} data-testid="handed-news-finish">
                끝났어요
              </Button>
            </div>
            {(focused.news?.length ?? 0) > 0 && (
              <ul className="flex flex-col gap-1" data-testid="handed-news-list">
                {focused.news!.map((n) => (
                  <li key={n.id} className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]">
                    {md(n.on)} · {n.text}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {view.on === 'chase' && focused && (
          <pre className="t-body rounded-(--radius-control) border border-slate-200 bg-white p-3 font-sans break-keep whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere]" data-testid="handed-chase-text">
            {chaseText(record, focused, sender)}
          </pre>
        )}
      </div>
    </Modal>
  )
}
