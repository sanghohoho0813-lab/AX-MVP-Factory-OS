/**
 * D-760 말로 할 일 넣기 — '이렇게 넣을게요' 판(오늘 맨 위 대화창 안).
 *
 *   내 말(오른쪽 말풍선) → 도우미(규칙 · 회색 프로필): 할 일 n개 · 날짜 고르기 · 글 고치기 · 줄 빼기 → [n개 넣기] 하나
 *   넣은 뒤: '할 일 n개를 넣었어요' · [일정에서 보기] · [되돌리기](넣은 것 지움 → 다시 고쳐 넣을 수 있게 판이 돌아옴)
 * 규칙으로 나눈 것이라 'AI' 라고 부르지 않는다.
 */
import { Link } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import { Button } from '../ui/Button'
import { BotRow, MeBubble } from '../chat/bubbles'
import { TODO_KIND_LABEL } from '../../services/journalKind'
import { leadWord, todoCommandSummary, todoDates, todoDayLabel, type TodoCommandItem } from '../../services/homeAsk/todoCommand'
import { REPEAT_LABEL } from '../../services/repeatDates'
import { addDaysLocal } from '../../services/clientOpsNextAction'

export interface CmdItem extends TodoCommandItem {
  key: string
}

export interface TodoCommandCardProps {
  q: string
  /** D-907 내 말 말풍선을 그리지 않는다(AI 비서 — 대화에 이미 있다) */
  hideQ?: boolean
  items: readonly CmdItem[]
  today: string
  /** 넣은 줄 수(0 이면 아직) */
  savedCount: number
  /** D-1025 앞서 일부만 들어갔다 — 지금 줄들은 아직 못 넣은 줄 */
  part?: boolean
  busy: boolean
  clientName: (id: string) => string
  onChange: (items: CmdItem[]) => void
  onSave: () => void
  onCancel: () => void
  onUndo: () => void
  onOpenCalendar: () => void
  /** D-1015 넣은 미팅을 그 업체의 다음 약속으로 옮길 수 있는 줄인가 */
  canAppt?: (it: CmdItem) => boolean
  /** D-1063 업체에 이미 적어 둔 다른 다음 약속(그대로 둔다) */
  apptKept?: (it: CmdItem) => { text: string; date: string } | null
  onAppt?: (key: string) => void
  /** 다음 약속으로 옮긴 줄 */
  moved?: Readonly<Record<string, unknown>>
}

const DAILY = 'daily'
/** 긴 할 일 글은 두세 줄로(휴대폰 폭 기준 · 줄바꿈 없는 한 줄 글) */
const rowsOf = (t: string): number => Math.min(3, Math.max(1, Math.ceil(t.length / 18)))

/** D-918 · D-925 · D-930 알림 한 마디 — '30분 전에 알림' · '매일 그 시각에 알림' · '그 시각에 알림' */
const remindWord = (live: readonly CmdItem[]): string => {
  const lead = live.find((it) => it.remind && it.remindLead)?.remindLead
  const lw = lead ? leadWord(lead) : ''
  if (live.some((it) => it.remind && it.daily)) return lw ? `매일 ${lw} 전에 알림` : '매일 그 시각에 알림'
  return lw ? `${lw} 전에 알림` : '그 시각에 알림'
}
const keptText = (k: { text: string; date: string } | null): string => (k ? `${k.date ? `${Number(k.date.slice(5, 7))}/${Number(k.date.slice(8, 10))} ` : ''}${k.text}` : '')
/** 글 맨 앞 시각('오후 3시 42분 …') */
const TIMED = /^(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시/

export function TodoCommandCard({ q, hideQ, items, today, savedCount, part = false, busy, clientName, onChange, onSave, onCancel, onUndo, onOpenCalendar, canAppt, apptKept, onAppt, moved = {} }: TodoCommandCardProps) {
  const movedCount = Object.keys(moved).length
  const saved = (savedCount > 0 && !part) || movedCount > 0
  const live = items.filter((it) => it.content.trim())
  const summary = todoCommandSummary(live, today)
  const patch = (key: string, p: Partial<CmdItem>) => onChange(items.map((it) => (it.key === key ? { ...it, ...p } : it)))
  const days = [today, addDaysLocal(today, 1), addDaysLocal(today, 2)]
  // D-908 반복이 든 줄은 날짜마다 한 줄씩 들어간다 — 모두 몇 줄인지 머리에
  const lines = live.reduce((n, it) => n + (it.daily ? 1 : todoDates(it, today).length), 0)
  return (
    <div className="mx-auto mt-4 flex w-full max-w-3xl flex-col gap-2" data-testid="home-ask-cmd" data-saved={saved ? '1' : '0'}>
      {/* D-907 AI 비서는 내 말이 대화에 이미 있어 되풀이하지 않는다(hideQ) */}
      {hideQ ? null : <MeBubble testId="home-ask-cmd-q">{q}</MeBubble>}
      <BotRow ai={false}>
        <div className="flex w-full min-w-0 flex-col gap-2.5 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3">
          {/* 한 줄로 흐르게(좁은 폭에서 제목 · 요약이 따로 두 줄로 갈라지지 않게) */}
          <p className="t-body font-semibold break-keep text-slate-900" data-testid="home-ask-cmd-head">
            {saved ? <Check aria-hidden="true" className="mr-1 inline size-4 align-[-0.15em] text-success-700" /> : null}
            {saved ? (savedCount === 0 ? '다음 약속으로 적었어요' : `할 일 ${savedCount}개를 넣었어요`) : part ? `${savedCount}개는 넣었고 ${live.length}개가 남았어요` : `할 일 ${live.length}개로 넣을게요`}
            {summary ? <span className="t-sub ml-1.5 font-normal whitespace-nowrap text-slate-500">· {summary}</span> : null}
            {!saved && live.length > 1 && lines > live.length ? <span className="t-sub ml-1.5 font-normal whitespace-nowrap text-slate-500" data-testid="home-ask-cmd-lines">· 날짜마다 {lines}줄</span> : null}
            {/* D-918 알려 달라고 한 줄(시각이 있는 오늘 줄) — 그 시각에 이 기기로 */}
            {live.some((it) => it.remind && TIMED.test(it.content)) ? <span className="t-sub ml-1.5 font-normal whitespace-nowrap text-slate-500" data-testid="home-ask-cmd-remind">· {remindWord(live)}</span> : null}
          </p>
          <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200">
            {items.map((it) => {
              const meta = [it.clientId && it.kind === 'work' ? clientName(it.clientId) : '', it.kind !== 'work' ? TODO_KIND_LABEL[it.kind] : ''].filter(Boolean).join(' · ')
              const value = it.daily ? DAILY : it.date
              return (
                <li key={it.key} className="flex flex-col gap-1 px-2.5 py-2 sm:flex-row sm:items-center sm:gap-2 sm:py-1.5" data-testid="home-ask-cmd-item" data-date={it.daily ? DAILY : it.date}>
                  {/* 휴대폰은 글이 먼저 한 줄 가득(긴 글은 줄바꿈) · 아래 줄에 날짜 · 업체 · 빼기. PC 는 한 줄 */}
                  <div className="min-w-0 sm:order-2 sm:flex-1">
                    {saved ? (
                      <span className="t-body block px-1.5 break-keep text-slate-900">{it.content}</span>
                    ) : (
                      <textarea
                        aria-label="할 일"
                        rows={rowsOf(it.content)}
                        value={it.content}
                        maxLength={200}
                        onChange={(e) => patch(it.key, { content: e.target.value.replace(/\n/g, ' ') })}
                        className="t-body block min-h-10 w-full min-w-0 resize-none rounded-[8px] border border-transparent bg-transparent px-1.5 py-2 leading-snug text-slate-900 outline-none hover:border-slate-200 focus:border-slate-300 sm:min-h-9 sm:py-1.5"
                        data-testid="home-ask-cmd-text"
                      />
                    )}
                    {/* D-920 받아 적기에서 조금 틀린 업체 이름을 고친 줄 — 무엇을 어떻게 읽었는지 한 줄(아니면 글을 고친다) */}
                    {!saved && it.nameFix && it.clientId ? (
                      <p className="t-meta px-1.5 break-keep text-slate-500" data-testid="home-ask-cmd-namefix">
                        &lsquo;{it.nameFix}&rsquo; → {clientName(it.clientId)} 로 읽었어요
                      </p>
                    ) : null}
                    {/* D-1015 만나는 약속이면 업체의 다음 약속으로 — 전날 안내 · 미팅 준비 · 결과 남기기가 따라온다 */}
                    {saved && moved[it.key] ? (
                      <Link to={`/ops/clients/${it.clientId}`} className="tap t-sub flex min-h-10 items-center px-1.5 font-semibold text-brand-700 hover:underline sm:min-h-8" data-testid="home-ask-cmd-moved">
                        업체의 다음 약속으로 적었어요 · 업체 화면 ›
                      </Link>
                    ) : saved && canAppt?.(it) ? (
                      <button type="button" disabled={busy} onClick={() => onAppt?.(it.key)} className="tap t-sub flex min-h-10 items-center px-1.5 text-left font-semibold break-keep text-brand-700 hover:underline disabled:opacity-60 sm:min-h-8" data-testid="home-ask-cmd-appt">
                        업체의 다음 약속으로 적기 — 전날 안내 · 결과 남기기까지 이어져요
                      </button>
                    ) : saved && apptKept?.(it) ? (
                      <Link to={`/ops/clients/${it.clientId}`} className="tap t-sub flex min-h-10 items-center px-1.5 break-keep text-slate-600 hover:underline sm:min-h-8" data-testid="home-ask-cmd-kept">
                        업체의 다음 약속은 그대로예요 — {keptText(apptKept(it))} · 바꾸려면 업체 화면 ›
                      </Link>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 items-center gap-2 sm:contents">
                    {saved ? (
                      <span className="t-sub shrink-0 px-1.5 font-semibold text-brand-700 sm:order-1 sm:w-14 sm:px-0">{todoDayLabel(it, today)}</span>
                    ) : (
                      <select
                        aria-label="언제"
                        value={value}
                        onChange={(e) => (e.target.value === DAILY ? patch(it.key, { daily: true, date: '', repeat: undefined }) : patch(it.key, { daily: false, date: e.target.value }))}
                        className="tap t-sub min-h-10 w-auto min-w-[4.75rem] shrink-0 rounded-full border border-slate-300 bg-white py-1 pr-7 pl-2.5 font-semibold text-slate-800 sm:order-1 sm:min-h-8"
                        data-testid="home-ask-cmd-day"
                      >
                        {days.map((d) => (
                          <option key={d} value={d}>
                            {todoDayLabel({ date: d, daily: false }, today)}
                          </option>
                        ))}
                        {!it.daily && it.date && !days.includes(it.date) ? <option value={it.date}>{todoDayLabel(it, today)}</option> : null}
                        <option value={DAILY}>매일</option>
                      </select>
                    )}
                    {/* D-908 반복 — 몇 번 넣을지 고른다('한 번만' 이면 반복 빼기) · 넣은 뒤에는 글로 */}
                    {it.repeat && !it.daily ? (
                      saved ? (
                        <span className="t-sub shrink-0 font-semibold text-slate-700 sm:order-3" data-testid="home-ask-cmd-repeat">
                          {REPEAT_LABEL[it.repeat.every]} · {todoDates(it, today).length}번
                        </span>
                      ) : (
                        <select
                          aria-label="반복"
                          value={String(it.repeat.count)}
                          onChange={(e) => patch(it.key, { repeat: e.target.value === 'once' ? undefined : { every: it.repeat!.every, count: Number(e.target.value) } })}
                          className="tap t-sub min-h-10 w-auto shrink-0 rounded-full border border-slate-300 bg-white py-1 pr-7 pl-2.5 font-semibold text-slate-800 sm:order-3 sm:min-h-8"
                          data-testid="home-ask-cmd-repeat"
                        >
                          {[...new Set([4, 8, 12, 24, it.repeat.count])]
                            .sort((a, b) => a - b)
                            .map((n) => (
                              <option key={n} value={String(n)}>
                                {REPEAT_LABEL[it.repeat!.every]} {n}번
                              </option>
                            ))}
                          <option value="once">한 번만</option>
                        </select>
                      )
                    ) : null}
                    {meta ? <span className="t-meta min-w-0 flex-1 truncate text-slate-500 sm:order-3 sm:max-w-[10rem] sm:flex-none" data-testid="home-ask-cmd-meta">{meta}</span> : <span className="flex-1 sm:hidden" />}
                    {!saved && (
                      <button type="button" aria-label={`'${it.content}' 빼기`} onClick={() => onChange(items.filter((x) => x.key !== it.key))} className="tap flex size-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 sm:order-4 sm:size-8" data-testid="home-ask-cmd-remove">
                        <X aria-hidden="true" className="size-4" />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            {saved ? (
              <>
                <Button size="sm" variant="secondary" onClick={onOpenCalendar} data-testid="home-ask-cmd-calendar">
                  일정에서 보기
                </Button>
                <Button size="sm" variant="ghost" onClick={onUndo} disabled={busy} data-testid="home-ask-cmd-undo">
                  되돌리기
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="primary" onClick={onSave} disabled={busy || live.length === 0} data-testid="home-ask-cmd-save">
                  {busy ? '넣는 중…' : `${live.length}개 넣기`}
                </Button>
                <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy} data-testid="home-ask-cmd-cancel">
                  {part ? '그만두기' : '취소'}
                </Button>
                {part ? (
                  <Button size="sm" variant="ghost" onClick={onUndo} disabled={busy} data-testid="home-ask-cmd-undo">
                    넣은 것 되돌리기
                  </Button>
                ) : null}
                <span className="t-meta text-slate-500">날짜 · 글은 눌러서 고쳐요</span>
              </>
            )}
          </div>
        </div>
      </BotRow>
    </div>
  )
}
