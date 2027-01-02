/**
 * D-1125 업체 화면 [더보기] — 이 업체에서 할 수 있는 일을 다섯 묶음으로.
 *
 * 스무 줄이 넘는 한 줄 목록이라 휴대폰에서는 한 화면 반을 내려야 했고, 진단서 · 제안서 · 결산처럼 다른 곳에만 단추가 있는 것은
 * 여기서 찾을 수 없었다. 묶음(탭)을 누르면 그 묶음만 — 계약 전이면 '제안 · 돈', 계약한 고객이면 '보내기' 부터 열린다.
 * 무엇을 하는지(누르면 열리는 창)는 업체 화면이 넘긴다 — 여기에는 규칙이 없다.
 */
import { useState, type ReactNode } from 'react'
import { ChevronRight, Sparkles } from 'lucide-react'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'

export type MenuTab = 'send' | 'deal' | 'care' | 'data' | 'admin'
export interface MenuItem {
  key: string
  tab: MenuTab
  label: string
  icon: ReactNode
  onSelect: () => void
  /** 화면 안 기능 안내 열쇠 */
  guide?: string
  /** 이름 뒤 옅은 글 — 몇 개 · 언제 */
  note?: string
  danger?: boolean
  on?: boolean
}

const MENU_TABS: readonly { key: MenuTab; label: string }[] = [
  { key: 'send', label: '보내기' },
  { key: 'deal', label: '제안 · 돈' },
  { key: 'care', label: '챙기기' },
  { key: 'data', label: '자료' },
  { key: 'admin', label: '관리' },
]

const ROW = 'w-full justify-start rounded-none! min-h-12! px-4! hover:bg-slate-50'

export function ClientMenuSheet({ items, first, onAi, onClose }: { items: readonly (MenuItem | null | undefined | false)[]; first: MenuTab; /** 대표 계정만 — AI 전략실(맨 위 한 줄 · D-544) */ onAi?: () => void; onClose: () => void }) {
  const list = items.filter((x): x is MenuItem => !!x)
  const tabs = MENU_TABS.filter((t) => list.some((x) => x.tab === t.key))
  const [tab, setTab] = useState<MenuTab>(tabs.some((t) => t.key === first) ? first : (tabs[0]?.key ?? 'send'))
  const go = (fn: () => void) => {
    onClose()
    fn()
  }
  return (
    <BottomSheet title="이 업체에서 할 수 있는 것" onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="client-menu" data-tab={tab}>
        {onAi && (
          <Button variant="ghost" className="min-h-12 w-full justify-start rounded-(--radius-panel) border border-slate-200 px-4!" data-testid="client-open-ai" onClick={() => go(onAi)}>
            <Sparkles aria-hidden="true" className="size-4 text-violet-600" />
            AI 전략실
            <ChevronRight aria-hidden="true" className="ml-auto size-4 text-slate-400" />
          </Button>
        )}
        <div role="tablist" aria-label="할 일 묶음" className="flex border-b border-slate-200">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`client-menu-tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls="client-menu-panel"
              onClick={() => setTab(t.key)}
              data-testid={`more-tab-${t.key}`}
              className={`tap min-h-11 min-w-0 flex-auto px-1 text-[0.9375rem] font-semibold whitespace-nowrap ${tab === t.key ? '-mb-px border-b-2 border-slate-900 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* 묶음을 바꿔도 창 높이가 출렁이지 않게 바닥을 잡아 둔다 */}
        <div id="client-menu-panel" role="tabpanel" aria-labelledby={`client-menu-tab-${tab}`} className="min-h-[22rem]">
          <div className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white">
            {list
              .filter((x) => x.tab === tab)
              .map((x) => (
                <Button key={x.key} variant={x.danger ? 'danger' : 'ghost'} className={`${ROW}${x.danger ? ' border-0!' : ''}`} data-testid={`more-${x.key}`} data-guide={x.guide} data-on={x.on === undefined ? undefined : x.on ? '1' : '0'} onClick={() => go(x.onSelect)}>
                  {x.icon}
                  <span className="min-w-0 text-left break-keep">
                    {x.label}
                    {x.note && <span className="ml-1.5 font-normal text-slate-500">{x.note}</span>}
                  </span>
                </Button>
              ))}
          </div>
        </div>
      </div>
    </BottomSheet>
  )
}
