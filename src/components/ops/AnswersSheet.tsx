/**
 * D-1127 물으시면 하던 답 — 고객이 물은 것에 내가 하던 답을 골라, 그 고객 이름으로 바꿔 보낸다.
 *
 *  - 처음 보이는 것은 물음 목록(내 답 먼저 · 아직 답이 없는 물음은 처음 글). 물으신 말을 적으면 맞는 것만.
 *  - 누르면 그 고객에게 갈 글 — 그 자리에서 고치고 복사 · 문자로. 고친 글은 [내 답으로 저장] 을 눌러야 남는다.
 *  - 보내는 것은 사람이다 — 보냈다고 적지 않는다.
 */
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Copy, Plus } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { josa } from '../../lib/josa'
import { useSessionDraft } from '../../lib/useSessionDraft'
import { listClients } from '../../services/clientOpsService'
import { ANSWER_A_MAX, ANSWER_Q_MAX, ANSWER_SPOTS, emptySpots, fillAnswer, listAnswers, matchAnswers, removeAnswer, saveAnswer, startersLeft, strangersIn, toAnswerText, type MyAnswer, type Starter } from '../../services/myAnswers'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const field = 't-body w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 focus:border-brand-500 focus:outline-none'
const SHOWN = 5

type View = { on: 'list' } | { on: 'letter'; mine: MyAnswer | null; start: Starter | null } | { on: 'edit'; mine: MyAnswer | null; from: string }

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
  const [view, setView] = useState<View>(start?.a ? { on: 'edit', mine: null, from: '' } : { on: 'list' })
  /** 그 고객에게 갈 글 — 고친 그대로 */
  const [text, setText] = useState('')
  const draftKey = `axmvp.draft.answers.${record?.id ?? 'none'}`
  const [q, setQ] = useState(start?.a ? (start.q ?? '') : '')
  const [a, setA] = useState(start?.a ? toAnswerText(start.a, record) : '')
  const [kept, setKept, forget] = useSessionDraft<{ q: string; a: string } | null>(draftKey, null)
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
  const openLetter = (m: MyAnswer | null, s: Starter | null) => {
    setText(fillAnswer((m ?? s)!.a, record, sender))
    setView({ on: 'letter', mine: m, start: s })
  }
  const openEdit = (m: MyAnswer | null, from: string, nq: string, na: string) => {
    setQ(nq)
    setA(na)
    setSure(false)
    setView({ on: 'edit', mine: m, from })
  }
  const copy = async () => showToast((await copyText(text)) ? '글을 복사했어요 — 카톡이나 문자에 붙여 보내세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')

  const save = async () => {
    if (view.on !== 'edit' || busy) return
    setBusy(true)
    try {
      const saved = await saveAnswer(workspaceId, { q, a, from: view.from }, view.mine)
      setMine((list) => [saved, ...(list ?? []).filter((x) => x.id !== saved.id)])
      forget()
      showToast('내 답으로 저장했어요 — 다음에 물으시면 여기서 꺼내 쓰세요')
      setFind('')
      setView({ on: 'list' })
    } catch (cause) {
      setKept({ q, a })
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
      await removeAnswer(workspaceId, gone.id)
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
  const strangers = useMemo(() => (view.on === 'letter' ? strangersIn(text, record, all) : view.on === 'edit' ? strangersIn(a, null, all) : []), [view.on, text, a, record, all])
  const warn = (
    <>
      {left.length > 0 && (
        <p className="t-sub break-keep text-danger-700" data-testid="answers-left">
          {left.join(' · ')} 자리를 채운 뒤 보내세요.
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
            <Button variant="primary" disabled={busy || !q.trim() || !a.trim()} onClick={() => void save()} data-testid="answers-save">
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
            {hits.length > 0 && (
              <section className="flex flex-col gap-1" data-testid="answers-mine">
                <h3 className="t-card text-slate-900">내 답</h3>
                <ul className={box}>{(more || find ? hits : hits.slice(0, SHOWN)).map((m) => row(m.id, m.q, fillAnswer(m.a, record, sender).replace(/\s+/g, ' '), () => openLetter(m, null), 'answers-row'))}</ul>
                {!more && !find && hits.length > SHOWN && (
                  <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="answers-more">
                    {hits.length - SHOWN}개 더 보기
                  </button>
                )}
              </section>
            )}
            {mine !== null && starts.length > 0 && (
              <section className="flex flex-col gap-1" data-testid="answers-starts">
                <h3 className="t-card text-slate-900">
                  {hits.length ? '아직 내 답이 없는 물음' : '자주 받는 물음'} <span className="t-sub font-normal text-slate-600">예시 · 내 말로 고쳐 쓰세요</span>
                </h3>
                <ul className={box}>{(find || more ? starts : starts.slice(0, hits.length ? 3 : SHOWN)).map((s) => row(s.id, s.q, fillAnswer(s.a, record, sender).replace(/\s+/g, ' '), () => openLetter(null, s), 'answers-start'))}</ul>
                {!find && !more && starts.length > (hits.length ? 3 : SHOWN) && (
                  <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="answers-more-starts">
                    {starts.length - (hits.length ? 3 : SHOWN)}개 더 보기
                  </button>
                )}
              </section>
            )}
            {none && mine !== null && <p className="t-sub break-keep text-slate-700" data-testid="answers-none">{josa(`'${find.trim().slice(0, 30)}'`, '은/는')} 아직 적어 둔 답이 없어요 — 한 번 적어 두면 다음부터 바로 꺼내 써요.</p>}
            {mine !== null && (
              <Button variant={none ? 'primary' : 'secondary'} className="self-start" onClick={() => openEdit(null, '', none ? find.trim().slice(0, ANSWER_Q_MAX) : (kept?.q ?? ''), none ? '' : (kept?.a ?? ''))} data-testid="answers-new">
                <Plus aria-hidden="true" className="size-4" />
                {none ? '이 물음에 내 답 적기' : '새로 적어 두기'}
              </Button>
            )}
          </>
        )}

        {view.on === 'letter' && (
          <>
            <p className="t-body font-semibold break-keep text-slate-900">{(view.mine ?? view.start)!.q}</p>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} aria-label="보낼 글" data-testid="answers-text" className={`${field} py-2.5 leading-relaxed`} />
            {warn}
            <button
              type="button"
              onClick={() => openEdit(view.mine, view.start?.id ?? view.mine?.from ?? '', (view.mine ?? view.start)!.q, text === fillAnswer((view.mine ?? view.start)!.a, record, sender) ? (view.mine ?? view.start)!.a : toAnswerText(text, record))}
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
              <input value={q} maxLength={ANSWER_Q_MAX} onChange={(e) => setQ(e.target.value)} placeholder="예: 벤처인증 꼭 해야 하나요?" data-testid="answers-q" className={`${field} h-12`} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-sub font-semibold text-slate-700">내 답</span>
              <textarea value={a} maxLength={ANSWER_A_MAX} onChange={(e) => setA(e.target.value)} rows={8} data-testid="answers-a" className={`${field} py-2.5 leading-relaxed`} />
            </label>
            {warn}
            <div className="flex flex-wrap items-center gap-1.5">
              {ANSWER_SPOTS.map((s) => (
                <button key={s.spot} type="button" onClick={() => setA(`${a}${a && !/\s$/.test(a) ? ' ' : ''}${s.spot}`)} data-testid="answers-spot" className="tap t-sub min-h-10 rounded-full border border-slate-300 px-3 font-semibold text-slate-700 hover:border-slate-400">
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
