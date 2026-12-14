/**
 * D-764 말로 할 일 끝내기 · 미루기 — 결과 판(오늘 대화창 · AI 비서 같은 모양).
 *   내 말(오른쪽) → 도우미(규칙 · 회색 프로필): ✓ '할 일 1개를 끝냈어요' · 바꾼 줄 · [일정에서 보기] [되돌리기]
 *   여럿이 비슷하면 '어느 할 일인가요?' 줄을 누르면 그 줄만 · 못 찾으면 한 줄 + 오늘 남은 할 일에서 고르기.
 * 규칙으로 찾은 것이라 'AI' 라고 부르지 않는다.
 */
import { Check, X } from 'lucide-react'
import { josa } from '../../lib/josa'
import { Button } from '../ui/Button'
import { BotRow, MeBubble } from '../chat/bubbles'
import { isDailyTodo } from '../../services/journalKind'
import { dayWord, todoEditDoneText } from '../../services/homeAsk/todoEdit'
import { todoDay } from '../../services/todoTrail'
import type { JournalEntry } from '../../types/bridge'
import type { TodoEditState } from './useTodoEdit'

export interface TodoEditCardProps {
  state: TodoEditState
  /** D-907 내 말 말풍선을 그리지 않는다(AI 비서 — 대화에 이미 있다) */
  hideQ?: boolean
  today: string
  clientName: (id: string) => string
  onPick: (e: JournalEntry) => void
  onUndo: () => void
  onClose: () => void
  onOpenCalendar: () => void
  testId?: string
}

const dayOf = (e: JournalEntry, today: string) => (isDailyTodo(e) ? '매일' : dayWord(todoDay(e), today))

export function TodoEditCard({ state, hideQ, today, clientName, onPick, onUndo, onClose, onOpenCalendar, testId = 'home-todo-edit' }: TodoEditCardProps) {
  const { cmd, phase, applied, choices, busy } = state
  const move = cmd.action === 'move'
  // D-849 다시 열기(끝낸 할 일 → 남은 할 일)
  const reopen = cmd.action === 'reopen'
  // D-850 중요 표시(꼬리표) 달기 · 빼기
  const mark = cmd.action === 'mark'
  // D-905 업체 바꾸기
  const client = cmd.action === 'client'
  // D-931 알림 달기
  const remind = cmd.action === 'remind'
  const doing = remind ? ((cmd.lead ?? 0) < 0 ? '알림을 빼요' : '알림을 걸어요') : cmd.time || cmd.shiftMin ? '시각을 바꿔요' : move ? '옮겨요' : reopen ? '다시 열어요' : mark ? (cmd.mark ? '표시를 달아요' : '표시를 빼요') : client ? (cmd.toClient ? `업체를 ${josa(clientName(cmd.toClient) || '그 업체', '으로/로')} 바꿔요` : '업체를 바꿔요') : '끝내요'
  const head =
    phase === 'finding'
      ? '할 일을 찾는 중…'
      : phase === 'done'
        ? // D-848 알림 글과 같은 함수('○시로 바꿨어요 · 내일로 옮겼어요 · 끝냈어요 · 다시 열었어요')
          todoEditDoneText(cmd, applied.length, today, applied[0]?.after.dueDate || today)
        : phase === 'choose'
          ? // D-904 가리키는 말('그거 · 거기 미팅')로 이어받아 한 줄로 정해진 것 — 그 줄이 맞는지만 묻는다
            cmd.ask && choices.length === 1
            ? `이 할 일이 맞나요? — 누르면 ${doing}`
            : `어느 할 일인가요? — 누르면 ${doing}`
          : `${reopen ? '끝낸' : remind ? '시각이 있는 남은' : '남은'} 할 일에서 ${cmd.recent ? '방금 넣은 할 일' : cmd.words.length ? `'${cmd.words.join(' ')}'` : '그 할 일'}을 찾지 못했어요`
  const meta = (e: JournalEntry) => [dayOf(e, today), e.clientId ? clientName(e.clientId) : ''].filter(Boolean).join(' · ')
  return (
    <div className="mx-auto mt-4 flex w-full max-w-3xl flex-col gap-2" data-testid={testId} data-phase={phase}>
      {/* D-907 AI 비서는 내 말이 대화에 이미 있어 되풀이하지 않는다(hideQ) */}
      {hideQ ? null : <MeBubble>{state.q}</MeBubble>}
      <BotRow ai={false}>
        <div className="flex w-full min-w-0 flex-col gap-2.5 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3">
          <p className="t-body font-semibold break-keep text-slate-900" data-testid={`${testId}-head`}>
            {phase === 'done' ? <Check aria-hidden="true" className="mr-1 inline size-4 align-[-0.15em] text-success-700" /> : null}
            {head}
          </p>
          {phase === 'done' ? (
            <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200">
              {applied.slice(0, 6).map(({ before, after }) => (
                <li key={after.id} className="flex min-w-0 flex-col gap-0.5 px-2.5 py-2" data-testid={`${testId}-row`}>
                  <span className={`t-body break-keep ${move || reopen || mark || client || remind ? 'text-slate-900' : 'text-slate-500 line-through'}`}>{after.content}</span>
                  <span className="t-meta break-keep text-slate-500">
                    {move ? ((cmd.time || cmd.shiftMin) && dayOf(before, today) === dayOf(after, today) ? `전에: ${before.content}` : `${dayOf(before, today)} → ${dayOf(after, today)}`) : client ? `${before.clientId ? clientName(before.clientId) : '업체 없음'} → ${after.clientId ? clientName(after.clientId) : '업체 없음'}` : meta(after)}
                  </span>
                </li>
              ))}
              {applied.length > 6 ? <li className="t-meta px-2.5 py-1.5 text-slate-500">그 밖에 {applied.length - 6}개</li> : null}
            </ul>
          ) : phase === 'choose' || phase === 'none' ? (
            choices.length ? (
              <>
                {phase === 'none' ? <p className="t-sub break-keep text-slate-600">{reopen ? '최근에 끝낸 할 일' : '오늘 남은 할 일'}에서 고르면 {doing}</p> : null}
                <ul className="flex flex-col gap-1.5">
                  {choices.map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onPick(e)}
                        className="tap flex min-h-11 w-full min-w-0 flex-col items-start gap-0.5 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 text-left hover:border-brand-400 hover:bg-slate-50"
                        data-testid={`${testId}-pick`}
                      >
                        <span className="t-body w-full break-keep text-slate-900">{e.content}</span>
                        <span className="t-meta text-slate-500">{meta(e)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="t-sub break-keep text-slate-600">할 일 글에 들어 있는 낱말로 말해 주세요 — 예: "잔금 청구 끝났어"</p>
            )
          ) : null}
          {phase !== 'finding' ? (
            <div className="flex flex-wrap items-center gap-2">
              {phase === 'done' ? (
                <>
                  <Button size="sm" variant="secondary" onClick={onOpenCalendar} data-testid={`${testId}-calendar`}>
                    일정에서 보기
                  </Button>
                  <Button size="sm" variant="ghost" onClick={onUndo} disabled={busy} data-testid={`${testId}-undo`}>
                    되돌리기
                  </Button>
                </>
              ) : null}
              <button type="button" aria-label="닫기" onClick={onClose} disabled={busy} className="tap ml-auto flex size-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 sm:size-8" data-testid={`${testId}-close`}>
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          ) : null}
        </div>
      </BotRow>
    </div>
  )
}
