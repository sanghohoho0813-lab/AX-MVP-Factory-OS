/**
 * D-1127 물으시면 하던 답 — 고객이 물은 것에 내가 하던 답을 골라, 그 고객 이름으로 바꿔 보낸다.
 *
 *  - 처음 보이는 것은 물음 목록(내 답 먼저 · 아직 답이 없는 물음은 처음 글). 물으신 말을 적으면 맞는 것만.
 *  - 누르면 그 고객에게 갈 글 — 그 자리에서 고치고 복사 · 문자로. 고친 글은 [내 답으로 저장] 을 눌러야 남는다.
 *  - 보내는 것은 사람이다 — 보냈다고 적지 않는다.
 *  - 적던 글은 창을 닫거나 저장이 안 돼도 이 탭에 남는다(어느 업체에서 열어도 '적던 글 이어 쓰기') · 그 고객에게 보낼 글은 그 업체 것으로 따로.
 */
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Copy, Plus } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { josa } from '../../lib/josa'
import { useSessionDraft } from '../../lib/useSessionDraft'
import { listClients } from '../../services/clientOpsService'
import { ANSWER_A_MAX, ANSWER_Q_MAX, ANSWER_SPOTS, emptySpots, fillAnswer, listAnswers, matchAnswers, removeAnswer, saveAnswer, leftFacts, newAnswerId, startersLeft, strangersIn, toAnswerText, type MyAnswer, type Starter } from '../../services/myAnswers'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const field = 't-body w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 focus:border-brand-500 focus:outline-none'
const SHOWN = 5

type View = { on: 'list' } | { on: 'letter'; mine: MyAnswer | null; start: Starter | null } | { on: 'edit'; mine: MyAnswer | null; from: string; /** 적던 글의 열쇠 */ key: string; /** 새 답의 번호 */ id: string; /** 이 글이 어느 고객에게 보낸 글에서 왔나 — 금액 · 날짜가 남았는지 알린다 */ sent?: boolean }
/** 적던 글 — 열쇠는 그 답(id) 또는 새 글('new:<처음 글>' · 이미 적던 새 글이 있으면 번호를 붙여 따로) */
interface Draft {
  q: string
  a: string
  from: string
  sent?: boolean
  /** 새 답이 저장될 번호 — 저장된 줄 모르고 다시 눌러도 한 줄 */
  id?: string
}
const draftId = (m: MyAnswer | null, from: string): string => m?.id ?? `new:${from}`
const freshId = (drafts: Record<string, Draft>, from: string): string => {
  const base = draftId(null, from)
  for (let i = 0; ; i++) if (!drafts[i ? `${base}:${i}` : base]) return i ? `${base}:${i}` : base
}
const NO_DRAFTS: Record<string, Draft> = {}
const NO_LETTERS: Record<string, string> = {}

/** 창을 열 때 아는 것 — 고객이 방금 물은 말(now) · 카톡에서 본 내 답(a) */
export interface AnswersStart {
  q?: string
  a?: string
}

export function AnswersSheet({ record, workspaceId, start, onClose }: { /** 업체 없이 열면 null — 부르는 말은 '대표님' */ record: ClientOpsRecord | null; workspaceId: string | null; start?: AnswersStart; onClose: () => void }) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const [mine, setMine] = useState<MyAnswer[] | null>(null)
  const [missed, setMissed] = useState(false)
  const [all, setAll] = useState<ClientOpsRecord[]>([])
  const [find, setFind] = useState(start?.a ? '' : (start?.q ?? ''))
  const [more, setMore] = useState(false)
  /** 그 고객에게 갈 글 — 고친 그대로 */
  const [text, setText] = useState('')
  const [q, setQ] = useState(start?.a ? (start.q ?? '') : '')
  const [a, setA] = useState(start?.a ? toAnswerText(start.a, record, sender) : '')
  const [drafts, setDrafts] = useSessionDraft<Record<string, Draft>>('axmvp.draft.answers', NO_DRAFTS)
  const [letters, setLetters] = useSessionDraft<Record<string, string>>(`axmvp.draft.answerletter.${record?.id ?? 'none'}`, NO_LETTERS)
  const [view, setView] = useState<View>(() => (start?.a ? { on: 'edit', mine: null, from: '', key: freshId(drafts, ''), id: newAnswerId(), sent: true } : { on: 'list' }))
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)

  const read = () => {
    setMissed(false)
    listAnswers(workspaceId).then(setMine, () => setMissed(true))
  }
  useEffect(() => {
    let alive = true
    listAnswers(workspaceId).then(
      (list) => alive && setMine(list),
      () => alive && setMissed(true),
    )
    // 다른 고객 이름이 섞였는지 볼 때 — 못 읽으면 그 알림만 빠진다
    listClients(workspaceId).then(
      (list) => alive && setAll(list),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [workspaceId])

  const hits = useMemo(() => matchAnswers(find, mine ?? []), [find, mine])
  const starts = useMemo(() => matchAnswers(find, startersLeft(mine ?? [])), [find, mine])
  const none = find.trim() !== '' && hits.length === 0 && starts.length === 0
  // 못 알아본 물음이면 고를 수 있게 모두 보인다 — '없어요' 로 끝내지 않는다
  const shownMine = none ? (mine ?? []) : hits
  const shownStarts = none ? startersLeft(mine ?? []) : starts
  const letterKey = (m: MyAnswer | null, s: Starter | null) => m?.id ?? s?.id ?? ''
  const plainLetter = (m: MyAnswer | null, s: Starter | null) => fillAnswer((m ?? s)!.a, record, sender)
  const openLetter = (m: MyAnswer | null, s: Starter | null) => {
    setText(letters[letterKey(m, s)] ?? plainLetter(m, s))
    setView({ on: 'letter', mine: m, start: s })
  }
  const without = <T,>(map: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key))
  const writeLetter = (next: string) => {
    if (view.on !== 'letter') return
    setText(next)
    const key = letterKey(view.mine, view.start)
    setLetters(next === plainLetter(view.mine, view.start) ? without(letters, key) : { ...letters, [key]: next })
  }
  const openEdit = (m: MyAnswer | null, from: string, nq: string, na: string, sent = false, key = m ? m.id : freshId(drafts, from), id = m?.id ?? newAnswerId()) => {
    setQ(nq)
    setA(na)
    setSure(false)
    setView({ on: 'edit', mine: m, from, key, id, sent })
  }
  /** 적는 대로 남긴다 — 닫아도 · 저장이 안 돼도 */
  const write = (nq: string, na: string) => {
    if (view.on !== 'edit') return
    setQ(nq)
    setA(na)
    const { key } = view
    const same = view.mine ? nq === view.mine.q && na === view.mine.a : !nq.trim() && !na.trim()
    setDrafts(same ? without(drafts, key) : { ...drafts, [key]: { q: nq, a: na, from: view.from, id: view.id, ...(view.sent ? { sent: true } : {}) } })
  }
  const resume = (key: string, d: Draft) => openEdit((mine ?? []).find((m) => m.id === key) ?? null, d.from, d.q, d.a, d.sent, key, d.id)
  const copy = async () => {
    const ok = await copyText(text)
    showToast(!ok ? '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요' : left.length ? `글을 복사했어요 — ${left[0]} 자리를 채워서 보내세요` : '글을 복사했어요 — 카톡이나 문자에 붙여 보내세요')
  }

  const save = async () => {
    if (view.on !== 'edit' || busy) return
    const { key } = view
    setBusy(true)
    try {
      const saved = await saveAnswer(workspaceId, { id: view.id, q, a, from: view.from }, view.mine)
      setMine((list) => [saved, ...(list ?? []).filter((x) => x.id !== saved.id)])
      setDrafts(without(drafts, key))
      setLetters(without(letters, view.mine?.id ?? view.from))
      showToast('내 답으로 저장했어요 — 다음에 물으시면 여기서 꺼내 쓰세요')
      setFind('')
      setView({ on: 'list' })
    } catch (cause) {
      setDrafts({ ...drafts, [key]: { q, a, from: view.from, id: view.id, ...(view.sent ? { sent: true } : {}) } })
      showToast(errorText(cause, '저장하지 못했어요 — 적은 글은 그대로예요. 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    if (view.on !== 'edit' || !view.mine || busy) return
    if (!sure) return setSure(true)
    const gone = view.mine
    setBusy(true)
    try {
      const changed = await removeAnswer(workspaceId, gone)
      if (changed) {
        setMine((list) => (list ?? []).map((x) => (x.id === changed.id ? changed : x)))
        openEdit(changed, changed.from, changed.q, changed.a)
        showToast('다른 기기에서 고친 답이에요 — 지금 글을 보고 다시 눌러 주세요')
        return
      }
      setDrafts(without(drafts, gone.id))
      setMine((list) => (list ?? []).filter((x) => x.id !== gone.id))
      setView({ on: 'list' })
      showToast('지웠어요', {
        label: '되돌리기',
        onClick: () => {
          void saveAnswer(workspaceId, { q: gone.q, a: gone.a, from: gone.from }).then(
            (back) => {
              setMine((list) => [back, ...(list ?? [])])
              showToast('되돌렸어요')
            },
            (cause) => showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요')),
          )
        },
      })
    } catch (cause) {
      showToast(errorText(cause, '지우지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const row = (key: string, ask: string, sub: string, on: () => void, testId: string) => (
    <li key={key}>
      <button type="button" onClick={on} data-testid={testId} className="tap flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50">
        <span className="min-w-0 flex-1">
          <span className="t-body block font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{ask}</span>
          <span className="t-sub block truncate text-slate-600">{sub}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
      </button>
    </li>
  )
  const box = 'divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white'
  const back = (
    <Button variant="ghost" onClick={() => setView({ on: 'list' })} disabled={busy} data-testid="answers-back">
      뒤로
    </Button>
  )
  const left = view.on === 'letter' ? emptySpots(text) : []
  const facts = view.on === 'edit' && view.sent ? leftFacts(a) : []
  const strangers = useMemo(() => (view.on === 'letter' ? strangersIn(text, record, all) : view.on === 'edit' ? strangersIn(a, null, all) : []), [view.on, text, a, record, all])
  const warn = (
    <>
      {left.length > 0 && (
        <p className="t-sub break-keep text-danger-700" data-testid="answers-left">
          {left.join(' · ')} 자리를 채운 뒤 보내세요.
        </p>
      )}
      {facts.length > 0 && (
        <p className="t-sub break-keep text-slate-700" data-testid="answers-facts">
          {josa(facts.join(' · '), '이/가')} 들어 있어요 — 다음 고객에게도 그대로 나가요.
        </p>
      )}
      {strangers.length > 0 && (
        <p className="t-sub break-keep text-danger-700" data-testid="answers-stranger">
          {view.on === 'letter' ? `다른 고객의 이름(${strangers.join(' · ')})이 들어 있어요 — 보내기 전에 봐 주세요.` : `고객의 이름(${strangers.join(' · ')})이 들어 있어요 — [대표님] · [회사] 로 바꾸면 다음 고객의 이름으로 나가요.`}
        </p>
      )}
    </>
  )

  return (
    <Modal
      open
      title={view.on === 'edit' ? (view.mine ? '내 답 고치기' : '내 답 적어 두기') : '물으시면 하던 답'}
      onClose={onClose}
      footer={
        view.on === 'letter' ? (
          <>
            {back}
            <SmsButton phone={record?.contactPhone} text={text} name={record?.companyName || '고객'} testId="answers-sms" />
            <Button variant="primary" disabled={!text.trim()} onClick={() => void copy()} data-testid="answers-copy">
              <Copy aria-hidden="true" className="size-4" />글 복사
            </Button>
          </>
        ) : view.on === 'edit' ? (
          <>
            {back}
            {view.mine && (
              <Button variant="danger" disabled={busy} onClick={() => void remove()} data-testid="answers-remove">
                {sure ? '정말 지우기' : '지우기'}
              </Button>
            )}
            <Button variant="primary" disabled={busy || !q.trim() || !a.trim() || a.trim().length > ANSWER_A_MAX} onClick={() => void save()} data-testid="answers-save">
              {busy ? '저장하는 중' : '저장'}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={onClose}>
            닫기
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3" data-testid="answers-sheet" data-view={view.on}>
        {view.on === 'list' && (
          <>
            <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="뭐라고 물으셨나요? 예: 얼마나 걸려요" aria-label="고객이 물은 말" data-testid="answers-find" className={`${field} h-12`} />
            {missed && (
              <p role="alert" className="t-sub break-keep text-danger-700">
                적어 둔 답을 불러오지 못했어요.{' '}
                <button type="button" onClick={read} className="tap min-h-10 font-semibold underline">
                  다시 불러오기
                </button>
              </p>
            )}
            {mine === null && !missed && <p className="t-sub text-slate-600">불러오는 중이에요…</p>}
            {none && mine !== null && (
              <p className="t-sub break-keep text-slate-700" data-testid="answers-none">
                {josa(`'${find.trim().slice(0, 30)}'`, '을/를')} 알아보지 못했어요 — 아래에서 고르거나, 한 번 적어 두면 다음부터 바로 꺼내 써요.
              </p>
            )}
            {mine !== null &&
              Object.entries(drafts)
                .slice(0, 3)
                .map(([key, d]) => (
                  <button key={key} type="button" onClick={() => resume(key, d)} data-testid="answers-draft" className="tap t-sub min-h-10 self-start text-left font-semibold break-keep text-brand-700 [overflow-wrap:anywhere] hover:underline">
                    적던 글 이어 쓰기 — {d.q.trim() || d.a.trim().slice(0, 24)}
                  </button>
                ))}
            {shownMine.length > 0 && (
              <section className="flex flex-col gap-1" data-testid="answers-mine">
                <h3 className="t-card text-slate-900">내 답</h3>
                <ul className={box}>{(more || (find && !none) ? shownMine : shownMine.slice(0, SHOWN)).map((m) => row(m.id, m.q, fillAnswer(m.a, record, sender).replace(/\s+/g, ' '), () => openLetter(m, null), 'answers-row'))}</ul>
                {!more && (!find || none) && shownMine.length > SHOWN && (
                  <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="answers-more">
                    {shownMine.length - SHOWN}개 더 보기
                  </button>
                )}
              </section>
            )}
            {mine !== null && shownStarts.length > 0 && (
              <section className="flex flex-col gap-1" data-testid="answers-starts">
                <h3 className="t-card text-slate-900">
                  {shownMine.length ? '아직 내 답이 없는 물음' : '자주 받는 물음'} <span className="t-sub font-normal text-slate-600">예시 · 내 말로 고쳐 쓰세요</span>
                </h3>
                <ul className={box}>{((find && !none) || more ? shownStarts : shownStarts.slice(0, shownMine.length ? 3 : SHOWN)).map((s) => row(s.id, s.q, fillAnswer(s.a, record, sender).replace(/\s+/g, ' '), () => openLetter(null, s), 'answers-start'))}</ul>
                {(!find || none) && !more && shownStarts.length > (shownMine.length ? 3 : SHOWN) && (
                  <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="answers-more-starts">
                    {shownStarts.length - (shownMine.length ? 3 : SHOWN)}개 더 보기
                  </button>
                )}
              </section>
            )}
            {mine !== null && (
              <Button variant={none ? 'primary' : 'secondary'} className="self-start" onClick={() => openEdit(null, '', find.trim().slice(0, ANSWER_Q_MAX), '')} data-testid="answers-new">
                <Plus aria-hidden="true" className="size-4" />
                {find.trim() ? '이 물음에 내 답 적기' : '새로 적어 두기'}
              </Button>
            )}
          </>
        )}

        {view.on === 'letter' && (
          <>
            <p className="t-body font-semibold break-keep text-slate-900">{(view.mine ?? view.start)!.q}</p>
            <textarea value={text} onChange={(e) => writeLetter(e.target.value)} rows={8} aria-label="보낼 글" data-testid="answers-text" className={`${field} py-2.5 leading-relaxed`} />
            {warn}
            {text !== plainLetter(view.mine, view.start) && (
              <button type="button" onClick={() => writeLetter(plainLetter(view.mine, view.start))} className="tap t-sub min-h-10 self-start font-semibold text-slate-700 hover:underline" data-testid="answers-reset">
                고친 것 되돌리기
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const raw = (view.mine ?? view.start)!
                const touched = text !== plainLetter(view.mine, view.start)
                const from = view.start?.id ?? view.mine?.from ?? ''
                const key = draftId(view.mine, from)
                const kept = drafts[key]
                if (!touched && kept) return openEdit(view.mine, from, kept.q, kept.a, kept.sent, key, kept.id)
                openEdit(view.mine, from, raw.q, touched ? toAnswerText(text, record, sender) : raw.a, touched, kept ? freshId(drafts, from) : key)
              }}
              className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline"
              data-testid="answers-keep"
            >
              {view.mine ? '적어 둔 내 답 고치기' : '고쳐서 내 답으로 두기'}
            </button>
          </>
        )}

        {view.on === 'edit' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">뭐라고 물으셨나요</span>
              <input value={q} maxLength={ANSWER_Q_MAX} onChange={(e) => write(e.target.value, a)} placeholder="예: 벤처인증 꼭 해야 하나요?" data-testid="answers-q" className={`${field} h-12`} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">내 답</span>
              <textarea value={a} onChange={(e) => write(q, e.target.value)} rows={8} data-testid="answers-a" className={`${field} py-2.5 leading-relaxed`} />
            </label>
            {a.trim().length > ANSWER_A_MAX && (
              <p role="alert" className="t-sub break-keep text-danger-700" data-testid="answers-long">
                {(a.trim().length - ANSWER_A_MAX).toLocaleString('ko-KR')}자를 줄여 주세요 — 한 답은 {ANSWER_A_MAX.toLocaleString('ko-KR')}자까지예요.
              </p>
            )}
            {warn}
            <div className="flex flex-wrap items-center gap-1.5">
              {ANSWER_SPOTS.map((s) => (
                <button key={s.spot} type="button" onClick={() => write(q, `${a}${a && !/\s$/.test(a) ? ' ' : ''}${s.spot}`)} data-testid="answers-spot" className="tap t-sub min-h-10 rounded-full border border-slate-300 px-3 font-semibold text-slate-700 hover:border-slate-400">
                  {s.spot}
                </button>
              ))}
              <span className="t-meta break-keep text-slate-600">보낼 때 그 고객의 이름으로 바뀌어요</span>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
