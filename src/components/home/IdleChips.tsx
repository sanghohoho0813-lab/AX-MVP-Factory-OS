import type { HomeSuggestion } from '../../services/homeAsk/homeAsk'
import { SUGGEST_ICON } from './suggestIcon'

/** D-638 처음 큰 대화창 아래 질문 한 줄 — 휴대폰은 입력칸을 누른 뒤에만(옆으로 넘김). D-1053 대화창이 붙기 전 칸도 같이 쓴다 */
export function IdleChips({ suggestions, touched, disabled, onPick, testId = 'home-ask-chip' }: { suggestions: readonly HomeSuggestion[]; touched: boolean; disabled: boolean; onPick: (s: HomeSuggestion) => void; testId?: string }) {
  return (
    <ul className={`mx-auto mt-3 w-full max-w-3xl gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex sm:flex-wrap sm:justify-center sm:overflow-visible [&::-webkit-scrollbar]:hidden ${touched ? 'flex' : 'hidden'}`} data-testid={testId === 'home-ask-chip' ? 'home-ask-suggest' : undefined} data-row="1">
      {suggestions.slice(0, 3).map((s) => {
        const Icon = SUGGEST_ICON[s.icon]
        return (
          <li key={s.text} className="shrink-0">
            <button type="button" onClick={() => onPick(s)} disabled={disabled} className="tap t-sub inline-flex min-h-10 max-w-[18rem] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-left text-slate-700 hover:border-brand-300 hover:bg-slate-50 sm:min-h-9" data-testid={testId} data-icon={s.icon}>
              <Icon aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
              <span className="truncate">{s.text}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
