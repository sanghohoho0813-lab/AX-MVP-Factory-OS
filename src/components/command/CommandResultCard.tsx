/**
 * D-761 말 한 마디로 시킨 일의 결과 한 장 — 오늘 대화창 · AI 비서 · 오른쪽 대화 판이 같은 모양으로 그린다.
 *   머리(한 줄 답) · 알아들은 것 · 숫자 줄(굵은 것이 핵심) · 글(콘텐츠 초안 — 복사) · 근거 · 단추(그 모듈 열기 · AI 로 이어서)
 * 규칙 계산 결과라 'AI' 라고 부르지 않는다(회색 '도우미'). 박스는 흰 바탕 + 회색 테두리 하나.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, Copy, MessageSquareText, Phone, X } from 'lucide-react'
import { BotRow } from '../chat/bubbles'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import type { CommandResult } from '../../services/command/types'
import { noteCall } from '../../lib/callBack'

const SAYS_FIRST = 5

export function CommandResultCard({
  result,
  onContinue,
  continueLabel = 'AI 비서에서 이어서',
  bare = false,
  testId = 'cmd-result',
  onSay,
  onUndo,
  onClose,
  busy = false,
  onAction,
  time,
}: {
  result: CommandResult
  onContinue?: () => void
  continueLabel?: string
  /** 말풍선 프로필 없이(이미 대화 줄 안일 때) */
  bare?: boolean
  testId?: string
  /** D-768 '이렇게 말해 보세요' 를 누르면 — 질문칸에 넣는다 */
  onSay?: (say: string) => void
  /** D-769 말로 쓴 것 되돌리기 · 판 닫기 */
  onUndo?: () => void
  onClose?: () => void
  busy?: boolean
  /** D-771 결과 안의 단추(입금으로 적기 · 고르기)를 눌렀을 때 */
  onAction?: (id: string) => void
  /** D-883 말한 때(이름 옆 — AI 비서 대화에서) */
  time?: string
}) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [open, setOpen] = useState<number>(0)
  /** 보기는 처음 다섯 개 — 나머지는 [n개 더 보기](첫 화면은 짧게 · D-627) */
  const [moreSays, setMoreSays] = useState(false)
  const copy = async (text: string, what: string) => showToast((await copyText(text)) ? `${what}을 복사했어요` : '복사하지 못했어요')
  const body = (
    <div className="flex w-full min-w-0 flex-col gap-2.5 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3" data-testid={testId} data-kind={result.kind} data-ok={result.ok ? '1' : '0'}>
      <p className="t-body font-semibold break-keep text-slate-900" data-testid="cmd-title">
        {result.title}
      </p>
      {result.heard.length > 0 && (
        <p className="t-meta break-keep text-slate-500" data-testid="cmd-heard">
          알아들은 것 · {result.heard.join(' · ')}
        </p>
      )}
      {result.rows.length > 0 && (
        <dl className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200" data-testid="cmd-rows">
          {result.rows.map((r, i) => {
            // D-827 긴 글(발급처 · 안내 글)은 이름 아래에 왼쪽으로 — 오른쪽 맞춤 그대로면 여러 줄이 들쭉날쭉해 읽기 어렵다(숫자 · 짧은 값은 예전처럼 오른쪽)
            const long = r.value.length > 18 || !r.label
            return (
              <div key={`${r.label}-${i}`} className={long ? 'flex flex-col gap-0.5 px-3 py-2' : 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2'} data-testid="cmd-row">
                {r.label && <dt className="t-sub min-w-0 break-keep text-slate-600">{r.label}</dt>}
                <dd className={`t-body min-w-0 break-keep tabular-nums ${long ? 'text-left' : 'text-right'} ${r.strong ? 'font-bold text-slate-900' : 'text-slate-800'}`}>{r.value}</dd>
              </div>
            )
          })}
        </dl>
      )}
      {result.texts && result.texts.length > 0 && (
        <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200" data-testid="cmd-texts">
          {result.texts.map((t, i) => (
            <li key={`${t.title}-${i}`} className="flex flex-col" data-testid="cmd-text">
              <button type="button" onClick={() => setOpen((v) => (v === i ? -1 : i))} aria-expanded={open === i} className="tap flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50">
                <span className="t-body min-w-0 flex-1 font-semibold break-keep text-slate-900">{t.title}</span>
                {t.tag && <span className="t-meta shrink-0 text-brand-700">{t.tag}</span>}
                <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-400 transition-transform ${open === i ? 'rotate-180' : ''}`} />
              </button>
              {open === i && (
                <div className="flex flex-col gap-2 px-3 pb-3">
                  <p className="t-sub max-h-80 overflow-y-auto rounded-[8px] border border-slate-200 bg-white px-3 py-2 break-keep whitespace-pre-wrap text-slate-800" data-testid="cmd-text-body">
                    {t.body}
                  </p>
                  <button type="button" onClick={() => void copy(`${t.title}\n\n${t.body}`, '이 글')} className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start rounded-full border border-slate-300 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 sm:min-h-9" data-testid="cmd-text-copy">
                    <Copy aria-hidden="true" className="size-4" /> 복사
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {result.says && result.says.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" data-testid="cmd-says">
          {(moreSays ? result.says : result.says.slice(0, SAYS_FIRST)).map((say) => (
            <li key={say} className="min-w-0">
              <button
                type="button"
                onClick={() => (onSay ? onSay(say) : void copy(say, '이 말'))}
                className="tap t-sub inline-flex min-h-10 max-w-full items-center rounded-full border border-slate-200 bg-white px-3 text-left break-keep text-slate-800 hover:border-brand-300 hover:bg-slate-50 sm:min-h-9"
                data-testid="cmd-say"
              >
                “{say}”
              </button>
            </li>
          ))}
          {!moreSays && result.says.length > SAYS_FIRST && (
            <li>
              <button type="button" onClick={() => setMoreSays(true)} className="tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full px-3 font-semibold text-slate-600 hover:bg-slate-100 sm:min-h-9" data-testid="cmd-says-more">
                {result.says.length - SAYS_FIRST}개 더 보기
                <ChevronDown aria-hidden="true" className="size-4" />
              </button>
            </li>
          )}
        </ul>
      )}
      {result.notes && result.notes.length > 0 && (
        <ul className="t-meta flex flex-col gap-0.5 text-slate-500" data-testid="cmd-notes">
          {result.notes.map((n, i) => (
            <li key={i} className="break-keep">
              · {n}
            </li>
          ))}
        </ul>
      )}
      {(result.links.length > 0 || onContinue || result.call || onUndo || onClose || (onAction && result.actions?.length)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {onAction &&
            (result.actions ?? []).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onAction(a.id)}
                disabled={busy}
                className={`tap t-sub inline-flex min-h-10 max-w-full items-center rounded-full border bg-white px-3.5 text-left font-semibold break-keep sm:min-h-9 ${a.primary ? 'border-brand-300 text-brand-800 hover:bg-brand-50' : 'border-slate-300 text-slate-800 hover:border-brand-300 hover:bg-slate-50'}`}
                data-testid="cmd-action"
              >
                {a.label}
              </button>
            ))}
          {result.call && (
            <a href={`tel:${result.call.tel}`} onClick={() => noteCall(result.call?.clientId)} className="tap t-sub inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:border-brand-300 hover:bg-slate-50 sm:min-h-9" data-testid="cmd-call">
              <Phone aria-hidden="true" className="size-4 text-slate-500" />
              {result.call.label}
            </a>
          )}
          {result.links.map((l) => (
            <button key={l.path} type="button" onClick={() => navigate(l.path, l.state === undefined ? undefined : { state: l.state })} className="tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-300 bg-white px-3 font-semibold text-slate-700 hover:border-brand-300 hover:bg-slate-50 sm:min-h-9" data-testid="cmd-link" data-path={l.path}>
              {l.label}
              <ArrowRight aria-hidden="true" className="size-3.5 text-slate-400" />
            </button>
          ))}
          {onUndo && result.ok && (
            <button type="button" onClick={onUndo} disabled={busy} className="tap t-sub inline-flex min-h-10 items-center rounded-full px-3 font-semibold text-slate-600 hover:bg-slate-100 sm:min-h-9" data-testid="cmd-undo">
              되돌리기
            </button>
          )}
          {onClose && (
            <button type="button" onClick={onClose} disabled={busy} aria-label="닫기" className="tap ml-auto inline-flex size-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 sm:size-8" data-testid="cmd-close">
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
          {onContinue && result.ok && result.aiText && (
            <button type="button" onClick={onContinue} className="tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full px-3 font-semibold text-slate-600 hover:bg-slate-100 sm:min-h-9" data-testid="cmd-continue">
              <MessageSquareText aria-hidden="true" className="size-4" />
              {continueLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
  return bare ? body : <BotRow ai={false} time={time}>{body}</BotRow>
}
