/**
 * D-711 AI 비서 — 말 하나(내 말 · AI 답). AI 답은 본문 + 문서 카드(누르면 오른쪽 판) + 기억 줄([취소]) + 할 일([할 일로 넣기]) + 이어서 누를 말.
 * 말풍선은 대화창 공통 부품(D-634) — 내 말 오른쪽 파랑 · AI 답 왼쪽 보라 프로필.
 */
import { CommandResultCard } from '../command/CommandResultCard'
import { useState } from 'react'
import { Brain, CalendarPlus, Check, ChevronDown, Copy, FileText, Paperclip, Pencil, RefreshCw } from 'lucide-react'
import { BotBubble, BotRow, MeBubble } from '../chat/bubbles'
import { MiniMarkdown } from './MiniMarkdown'
import { prettyModel } from '../ai/modelLabel'
import { splitAnswer, type ChatMessage, type Memory } from '../../services/assistant/model'

export const chatTime = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getHours() < 12 ? '오전' : '오후'} ${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')}`
}

export interface AnswerActions {
  openDoc: (msgId: string, index: number) => void
  undoMemory: (msgId: string, memoryId: string) => void
  addTodo: (msgId: string, index: number) => void
  ask: (text: string) => void
  copy: (text: string) => void
  retry: (msgId: string) => void
  /** D-720 마지막 답 [다시 쓰기] — 같은 물음으로 새 답(이 답은 지움) */
  regenerate: (msgId: string) => void
  /** D-768 '이렇게 말해 보세요' 를 누르면 질문칸에 */
  say?: (text: string) => void
}

export function UserMessage({ m, onEdit }: { m: ChatMessage; /** D-720 마지막 물음만 [고치기] */ onEdit?: () => void }) {
  return (
    <div className="flex flex-col items-end gap-1.5" data-testid="as-me">
      {m.attachments?.length ? (
        <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
          {m.attachments.map((a, i) => (
            <span key={i} className="t-meta inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700" data-testid="as-me-attach">
              <Paperclip aria-hidden="true" className="size-3.5" />
              {a.name} · {a.chars.toLocaleString('ko-KR')}자
            </span>
          ))}
        </div>
      ) : null}
      {m.text.trim() ? <MeBubble time={chatTime(m.at)}>{m.text}</MeBubble> : null}
      {onEdit ? (
        <button type="button" onClick={onEdit} className="tap t-meta inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold text-slate-500 hover:bg-slate-100" data-testid="as-me-edit" data-guide="fn-assistant-edit">
          <Pencil aria-hidden="true" className="size-3.5" />
          고쳐서 다시 묻기
        </button>
      ) : null}
    </div>
  )
}

export function AssistantMessage({ m, memories, last, act, sentNote }: { m: ChatMessage; memories: readonly Memory[]; last: boolean; act: AnswerActions; sentNote?: string }) {
  const [moreOpen, setMoreOpen] = useState(false)
  // D-761 말로 시킨 모듈 결과(규칙 계산) — 회색 '도우미' 결과 한 장(AI 답은 다음 줄에 따로)
  if (m.command) return <CommandResultCard result={m.command} testId="as-cmd" onSay={act.say} />
  if (m.error) {
    return (
      <BotRow name="AI 비서" time={chatTime(m.at)} testId="as-bot-error">
        <BotBubble first>
          <p className="t-body break-keep text-slate-800">{m.error}</p>
          <button type="button" onClick={() => act.retry(m.id)} className="tap t-sub mt-2 inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50" data-testid="as-retry">
            <RefreshCw aria-hidden="true" className="size-4" />
            다시 보내기
          </button>
        </BotBubble>
      </BotRow>
    )
  }
  const s = splitAnswer(m.answer ?? null, m.text)
  const saved = new Set(m.memoryIds ?? [])
  const savedMems = memories.filter((x) => saved.has(x.id))
  const done = new Set(m.doneTodos ?? [])
  return (
    <BotRow name="AI 비서" time={chatTime(m.at)} tag={m.model ? <span className="t-meta rounded-full border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-600">{prettyModel(m.model)}</span> : undefined} testId="as-bot">
      <BotBubble first wide>
        <MiniMarkdown text={s.body} testId="as-bot-body" />
        {s.caution ? <p className="t-sub mt-2 break-keep text-red-700">확인할 점 · {s.caution}</p> : null}
      </BotBubble>
      {s.docs.map((d, i) => (
        <button
          key={i}
          type="button"
          onClick={() => act.openDoc(m.id, i)}
          className="tap group flex w-full max-w-md min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-left hover:bg-slate-50"
          data-testid="as-doc-card"
          data-guide="fn-assistant-doc"
        >
          <FileText aria-hidden="true" className="size-5 shrink-0 text-brand-600" />
          <span className="min-w-0 flex-1">
            <span className="t-body block truncate font-semibold text-slate-900">{d.title}</span>
            <span className="t-meta block text-slate-600">문서 · {(d.body ?? '').length.toLocaleString('ko-KR')}자 · 눌러서 열기</span>
          </span>
        </button>
      ))}
      {savedMems.length ? (
        <div className="flex w-full flex-col gap-1" data-testid="as-mem-saved">
          {savedMems.map((x) => (
            <p key={x.id} className="t-sub flex min-w-0 items-start gap-1.5 text-slate-700">
              <Brain aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-violet-600" />
              <span className="min-w-0 flex-1 break-keep">기억했어요 · {x.text}</span>
              <button type="button" onClick={() => act.undoMemory(m.id, x.id)} className="tap t-meta shrink-0 rounded-full px-2 py-0.5 font-semibold text-slate-600 hover:bg-slate-100" data-testid="as-mem-undo">
                취소
              </button>
            </p>
          ))}
        </div>
      ) : null}
      {s.todos.map(({ item, index }) => (
        <div key={index} className="flex w-full max-w-md min-w-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2" data-testid="as-todo">
          <span className="min-w-0 flex-1">
            <span className="t-body block break-keep text-slate-900">{item.title}</span>
            {item.when ? <span className="t-meta block text-slate-600">{item.when}</span> : null}
          </span>
          <button
            type="button"
            disabled={done.has(index)}
            onClick={() => act.addTodo(m.id, index)}
            className="tap t-sub inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-slate-200 px-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            data-testid="as-todo-add"
          >
            {done.has(index) ? <Check aria-hidden="true" className="size-4" /> : <CalendarPlus aria-hidden="true" className="size-4" />}
            {done.has(index) ? '넣었어요' : '할 일로'}
          </button>
        </div>
      ))}
      {s.others.length ? (
        <div className="w-full">
          <button type="button" onClick={() => setMoreOpen((v) => !v)} className="tap t-sub inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100" aria-expanded={moreOpen} data-testid="as-more">
            <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            근거 · 참고 {s.others.length}개
          </button>
          {moreOpen ? (
            <ul className="t-sub mt-1 flex flex-col gap-1 pl-5 text-slate-700 list-disc">
              {s.others.map((o, i) => (
                <li key={i} className="break-keep">
                  <span className="font-semibold text-slate-800">{o.title}</span>
                  {o.detail ? ` — ${o.detail}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" onClick={() => act.copy(s.body)} className="tap t-meta inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100" data-testid="as-copy">
          <Copy aria-hidden="true" className="size-3.5" />
          복사
        </button>
        {last ? (
          <button type="button" onClick={() => act.regenerate(m.id)} className="tap t-meta inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100" data-testid="as-regen" data-guide="fn-assistant-regen">
            <RefreshCw aria-hidden="true" className="size-3.5" />
            다시 쓰기
          </button>
        ) : null}
        {sentNote ? <span className="t-meta text-slate-500" data-testid="as-sent-note">{sentNote}</span> : null}
      </div>
      {last && s.next.length ? (
        <div className="flex w-full flex-wrap gap-1.5" data-testid="as-next">
          {s.next.map((n, i) => (
            <button key={i} type="button" onClick={() => act.ask(n)} className="tap t-sub min-h-10 rounded-full border border-slate-200 bg-white px-3 text-left break-keep text-slate-800 hover:bg-slate-50" data-testid="as-next-chip">
              {n}
            </button>
          ))}
        </div>
      ) : null}
    </BotRow>
  )
}
