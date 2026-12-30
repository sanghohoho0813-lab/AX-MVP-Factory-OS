import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Send } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntryType } from '../../types/bridge'
import { JOURNAL_TYPES, JOURNAL_TYPE_LABEL, type CreateJournalInput } from '../../services/journalService'
import { DueDateField } from '../ops/opsControls'
import { todayLocalDate } from '../../lib/appClock'
import { useSessionDraft } from '../../lib/useSessionDraft'
import { ClientPickerOptions } from '../ops/ClientPickerOptions'
import { TalkCard } from '../home/TalkCard'
import type { TalkFound } from '../../services/homeAsk/talkApply'
import { errorText } from '../../lib/errorText'
import { isKakaoTalk } from '../../services/kakaoShape'
import { generateId } from '../../storage/localStore'

/** D-1053 메모에서 사정 · 숫자 · 약속을 읽는 규칙 — 업체를 고른 메모를 적을 때 받는다 */
const loadTalk = () => import('../../services/homeAsk/talkApply')

/**
 * 빠른 기록 — "무슨 일이 있었나요?" 한 줄이면 저장된다.
 * 유형(메모·통화·결정·할 일·막힘·성과·아이디어)과 고객 연결은 선택.
 * 할 일은 기한을 받아 홈의 "오늘 반드시"에 올라간다. Ctrl/Cmd+Enter 로 저장.
 */
export function QuickCapture({
  clients,
  defaultClientId = null,
  onCreate,
  compact = false,
  autoFocus = false,
  onTalkRecord,
  talkTestId = 'capture-talk',
  autoTalk = false,
  inject = null,
  onKakao,
}: {
  clients: ClientOpsRecord[]
  defaultClientId?: string | null
  /** false 를 돌려주면(저장 실패) 적은 글을 그대로 둔다 — D-120 */
  onCreate: (input: CreateJournalInput) => Promise<void | boolean>
  compact?: boolean
  autoFocus?: boolean
  /**
   * D-506 업체를 골라 적은 메모에서 사정 · 숫자 · 다음 약속을 읽어(오늘 대화창과 같은 규칙) [그 업체에 기록] 카드 — 성공하면 true.
   * 없으면 카드도 없다(지금처럼 메모만).
   */
  onTalkRecord?: (clientId: string, found: TalkFound) => Promise<boolean>
  talkTestId?: string
  /**
   * D-651 미팅 메모처럼 '이 업체 일' 이 분명한 곳 — [기록] 한 번이면 읽은 사정 · 숫자 · 다음 약속도 바로 그 업체에 넣는다
   * (카드는 '기록했어요' 로 남고 · 되돌리기는 onTalkRecord 쪽 알림). 실패하면 예전처럼 [업체에 기록] 단추가 남는다.
   */
  autoTalk?: boolean
  /** D-654 바깥(미팅 녹음 정리)에서 이 칸에 글을 덧붙인다 — id 가 바뀔 때마다 한 번, 적던 글은 덮지 않고 아래에 */
  inject?: { id: number; text: string } | null
  /** D-1031 카톡 대화를 붙여 넣었으면 — 약속 · 받을 서류까지 골라 적는 창으로(열었으면 true — 적던 글은 비운다) */
  onKakao?: (text: string, clientId: string | null) => boolean
}) {
  const [told, setTold] = useState<{ clientId: string; company: string; found: TalkFound; saved: boolean } | null>(null)
  const [talkBusy, setTalkBusy] = useState(false)
  const [type, setType] = useState<JournalEntryType>('note')
  // D-126: 적던 글은 탭 · 화면을 오가도 남는다(이 브라우저 탭 안에서만) — 업체 메모 칸과 같은 약속
  const [content, setContent, clearContent] = useSessionDraft(`axmvp.draft.capture.${defaultClientId ?? 'all'}`, '')
  const [clientId, setClientId] = useState<string>(defaultClientId ?? '')
  const [dueDate, setDueDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const textRef = useRef<HTMLTextAreaElement>(null)
  const injectedRef = useRef(0)
  useEffect(() => {
    if (!inject || inject.id === injectedRef.current || !inject.text.trim()) return
    injectedRef.current = inject.id
    setContent(content.trim() ? `${content.trimEnd()}\n\n${inject.text}` : inject.text)
    setOpen(true)
    // 휴대폰에서는 메모 칸이 화면 아래에 있다 — 넣은 글이 보이게 가장 적게 내린다(이미 보이면 그대로)
    // (지우는 정리 함수는 두지 않는다 — 글을 넣자마자 content 가 바뀌어 정리가 먼저 돌면 내려가지 않는다)
    window.setTimeout(() => textRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 80)
  }, [inject, content, setContent])
  // D-122: 저장 중에 Ctrl+Enter 를 또 눌러도 한 번만 — 단추는 막혀도 단축키는 막히지 않았다
  const busyRef = useRef(false)
  /** D-1025 이 글의 번호 — 저장됐는데 답만 못 받은 글을 고쳐서 다시 [기록] 해도 한 줄. 글을 지우고 새로 적으면 새 번호 */
  const draftRef = useRef('')
  if (!content.trim() && !busy) draftRef.current = ''

  const submit = async () => {
    if (busyRef.current) return
    const text = content.trim()
    if (!text) {
      setError('내용을 적어 주세요.')
      textRef.current?.focus()
      return
    }
    if (type === 'follow_up' && !dueDate) {
      setError('할 일은 언제까지 할지 날짜를 정해 주세요.')
      return
    }
    busyRef.current = true
    setBusy(true)
    setError('')
    draftRef.current ||= generateId()
    try {
      const ok = await onCreate({
        draftId: draftRef.current,
        content: text,
        entryType: type,
        clientId: clientId || null,
        dueDate: type === 'follow_up' ? dueDate : '',
      })
      if (ok === false) return
      draftRef.current = ''
      // D-506 업체를 골랐으면 그 메모에서 업체 사정 · 숫자 · 다음 약속(이미 같은 값이면 안 보임)
      const rec = onTalkRecord && clientId ? clients.find((c) => c.id === clientId) : undefined
      if (rec && onTalkRecord) {
        // D-1053 읽기는 적을 때 받는다(칸에 들어오면 미리) — 못 받았으면 메모만 남는다(예전 '읽은 것 없음' 과 같게)
        const read = await loadTalk().catch(() => null)
        const hasTalk = read?.hasTalk ?? (() => false)
        const found = read?.talkFound(text, rec, todayLocalDate()) ?? null
        if (!found || !hasTalk(found)) setTold(null)
        else if (autoTalk) {
          // D-1016 명부 · 재무제표에서 읽은 값을 바꾸는 숫자(직원 수 12명 → 32명) · 이미 적힌 약속을 바꾸는 약속은 바로 바꾸지 않고 카드로 한 번 더 묻는다
          const base = { clientId: rec.id, company: rec.companyName, found }
          const sure = { ...found, next: found.next?.was ? null : found.next, numbers: found.numbers.filter((n) => !n.ask) }
          const ask = { ...found, answers: [], next: found.next?.was ? found.next : null, numbers: found.numbers.filter((n) => n.ask) }
          setTold({ ...base, saved: false })
          setTalkBusy(true)
          const saved = hasTalk(sure) ? await onTalkRecord(rec.id, sure).catch(() => false) : true
          setTalkBusy(false)
          setTold(saved && hasTalk(ask) ? { ...base, found: ask, saved: false } : { ...base, saved })
        } else setTold({ clientId: rec.id, company: rec.companyName, found, saved: false })
      } else setTold(null)
      clearContent()
      setDueDate('')
      if (type !== 'note') setType('note')
      textRef.current?.focus()
    } catch (cause) {
      setError(errorText(cause, '저장하지 못했습니다.'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      void submit()
    }
  }

  /* 무엇이든 적기 시작하기 전에는 종류·업체 선택을 보여주지 않는다.
     처음 보이는 것이 빈 칸 하나뿐이어야 손이 먼저 나간다. */
  const expanded = open || content.trim().length > 0

  return (
    <div className={`rounded-(--radius-panel) border border-slate-200 bg-white ${compact ? 'p-3' : 'p-4'}`}>
      <textarea
        ref={textRef}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onFocus={() => {
          setOpen(true)
          if (onTalkRecord) void loadTalk().catch(() => undefined)
        }}
        onKeyDown={onKeyDown}
        autoFocus={autoFocus}
        rows={expanded ? (compact ? 3 : 4) : 2}
        placeholder={
          type === 'call'
            ? '누구와 통화했고 무엇을 정했나요?'
            : type === 'decision'
              ? '무엇을, 왜 그렇게 결정했나요?'
              : type === 'follow_up'
                ? '무엇을 언제까지 해야 하나요?'
                : type === 'blocker'
                  ? '무엇이 막혀 있고 누가 풀 수 있나요?'
                  : '무슨 일이 있었나요?'
        }
        aria-label="기록 내용"
        className="t-body w-full resize-y rounded-(--radius-control) border border-slate-300 px-3 py-3 focus:border-brand-500 focus:outline-none"
      />

      {onKakao && isKakaoTalk(content) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 rounded-(--radius-control) border border-slate-300 px-3 py-1" data-testid="capture-kakao">
          <span className="t-sub break-keep text-slate-800">카톡 대화네요 — 약속 · 받을 서류까지 골라 적을까요?</span>
          <button
            type="button"
            onClick={() => {
              if (onKakao(content, clientId || null)) clearContent()
            }}
            data-testid="capture-kakao-open"
            className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline"
          >
            골라 적기
          </button>
        </div>
      )}

      {expanded && (
        <>
          <div role="radiogroup" aria-label="기록 종류" className="mt-3 flex flex-wrap gap-1.5">
            {JOURNAL_TYPES.map((t) => {
              const on = t === type
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setType(t)}
                  className={`t-sub tap rounded-full border px-3 py-1.5 font-medium ${
                    on
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {JOURNAL_TYPE_LABEL[t]}
                </button>
              )
            })}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              aria-label="연결할 업체"
              className="t-sub h-11 min-w-0 max-w-full rounded-(--radius-control) border border-slate-300 px-2.5 text-slate-700 focus:border-brand-500 focus:outline-none sm:h-10"
            >
              <option value="">업체 연결 안 함</option>
              <ClientPickerOptions clients={clients} />
            </select>
            {type === 'follow_up' && (
              <div className="min-w-0">
                <DueDateField value={dueDate} onChange={setDueDate} label="언제까지" today={todayLocalDate()} />
              </div>
            )}
            <span className="t-meta ml-auto hidden text-slate-500 sm:inline">Ctrl+Enter 저장</span>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy}
              className="t-body tap inline-flex h-11 items-center gap-1.5 rounded-(--radius-control) bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700 disabled:opacity-50 sm:h-10"
            >
              <Send aria-hidden="true" className="size-4" />
              {busy ? '저장 중…' : '기록'}
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="t-sub mt-2 text-danger-600">
          {error}
        </p>
      )}
      {told && onTalkRecord && (
        <div className="mt-3">
          <TalkCard
            company={told.company}
            title={!told.saved && told.found.answers.length === 0 && (told.found.numbers.length > 0 || !!told.found.next) && told.found.numbers.every((n) => n.ask) && (!told.found.next || !!told.found.next.was) ? '지금 적힌 것과 달라요 — 바꿀까요?' : `이 메모에서 알게 된 ${told.company} 사정`}
            answers={told.found.answers}
            numbers={told.found.numbers}
            next={told.found.next}
            saved={told.saved}
            savedText={`${told.company}에 기록했어요 — 회사 정보 · 상황 예시 · 다음 할 일에 들어갔어요`}
            busy={talkBusy}
            testId={talkTestId}
            onRecord={async () => {
              if (talkBusy) return
              setTalkBusy(true)
              const ok = await onTalkRecord(told.clientId, told.found).catch(() => false)
              setTalkBusy(false)
              if (ok) setTold({ ...told, saved: true })
            }}
          />
        </div>
      )}
    </div>
  )
}
