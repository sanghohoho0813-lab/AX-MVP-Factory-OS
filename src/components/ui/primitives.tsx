/**
 * 화면 공통 부품.
 *
 * 이 파일의 목적은 "모든 화면이 같은 언어로 말하게" 하는 것이다.
 * 카드마다 테두리·그림자·여백·글자 크기를 따로 정하지 않는다.
 *
 * 색 사용 규칙 (여기서 강제한다)
 *   빨강   마감 지남 · 막힘 · 되돌릴 수 없는 행동
 *   주황   임박 · 대기 · 주의
 *   초록   완료 · 확인됨
 *   브랜드 선택됨 · 주요 행동
 *   그 외는 전부 무채색
 *
 * 업무 종류(특허·벤처인증 …) 는 색으로 구분하지 않는다. 작은 점 하나로만
 * 표시한다 — 종류를 색으로 칠하기 시작하면 정작 급한 것이 묻힌다.
 */

import type { ReactNode } from 'react'
import { useEffect, useId, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChevronRight, X } from 'lucide-react'
import { screenTitleForPath } from '../../config/moduleRegistry'
import { hintFor } from '../../content/sectionHints'
import { Fold, HintTip } from './fold'
import { useBackToClose } from '../../lib/backToClose'
import { useEscToClose } from '../../lib/escStack'
import { useTitleIcon } from './titleIcon'
import { EDGE_BOX, EDGE_INSET } from './edge'

/* ------------------------------------------------------------------ */
/* 색 계약                                                              */
/* ------------------------------------------------------------------ */

export type Tone = 'neutral' | 'brand' | 'danger' | 'warning' | 'success'

const BADGE_TONE: Record<Tone, string> = {
  neutral: 'border-slate-200 bg-slate-50 text-slate-600',
  brand: 'border-brand-200 bg-brand-50 text-brand-700',
  danger: 'border-danger-200 bg-danger-50 text-danger-700',
  warning: 'border-warning-200 bg-warning-50 text-warning-700',
  success: 'border-success-200 bg-success-50 text-success-700',
}


const DOT_TONE: Record<Tone, string> = {
  neutral: 'bg-slate-300',
  brand: 'bg-brand-500',
  danger: 'bg-danger-500',
  warning: 'bg-warning-500',
  success: 'bg-success-500',
}

/* ------------------------------------------------------------------ */
/* 표면                                                                 */
/* ------------------------------------------------------------------ */

/**
 * 카드 한 장.
 *
 * 중요한 카드라고 배경 전체를 빨갛게 칠하지 않는다. D-483 테두리 네 변을 같은 색으로 —
 * 한쪽 선만 긋던 것은 눈에 잘 안 들어왔다(대표 지시: 한쪽만 칠하기 금지).
 */
export function Surface({
  children,
  edge = 'neutral',
  showEdge = false,
  as = 'div',
  className = '',
  padded = true,
}: {
  children: ReactNode
  edge?: Tone
  /** 강조 테두리(네 변) 표시 여부 */
  showEdge?: boolean
  as?: 'div' | 'section' | 'li' | 'article'
  className?: string
  padded?: boolean
}) {
  const Tag = as
  return (
    <Tag
      className={`relative overflow-hidden rounded-(--radius-panel) border ${showEdge ? EDGE_BOX[edge] : 'border-slate-200'} bg-white ${
        padded ? 'p-4 sm:p-5' : ''
      } ${className}`}
    >
      {children}
    </Tag>
  )
}

/** 상태 배지 — 한 줄에 두 개를 넘지 않게 쓴다 */
export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: Tone
  className?: string
}) {
  return (
    <span
      className={`t-meta inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${BADGE_TONE[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

/** 종류를 나타내는 작은 점 — 색을 아주 조금만 쓰기 위한 장치 */
export function Dot({ tone = 'neutral', className = '' }: { tone?: Tone; className?: string }) {
  return <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${DOT_TONE[tone]} ${className}`} />
}

/* ------------------------------------------------------------------ */
/* 제목                                                                 */
/* ------------------------------------------------------------------ */

/**
 * 화면 제목 — 한 화면에 하나. 부가 버튼은 최대 2개까지만 노출한다.
 *
 * 휴대폰에서는 위쪽 띠가 이미 화면 이름을 말한다. 그 이름과 같은 제목을 아래에
 * 큰 글자로 또 쓰면 같은 말을 두 번 하면서 화면 한 뼘을 잡아먹는다. 그래서
 * 이름이 겹칠 때만 휴대폰에서 제목을 숨긴다(읽어 주는 기계에는 남는다).
 * 겹치지 않을 때(예: 띠는 '오늘 기록', 제목은 '업무 일기')는 그대로 보인다.
 */
export function ScreenTitle({
  title,
  sub,
  actions,
  back,
  icon,
  subOnPhone = true,
  subAsHint = false,
}: {
  title: string
  sub?: string
  /** D-627 설명 줄을 처음부터 ⓘ 로(짧아도) */
  subAsHint?: boolean
  actions?: ReactNode
  back?: ReactNode
  /** D-282 기능 아이콘 칸(IconTile) — 제목 왼쪽. 휴대폰에서 제목을 숨기는 화면이면 아이콘도 함께 숨긴다 */
  icon?: ReactNode
  /**
   * U3(D-543) false 면 휴대폰(제목을 숨기는 폭)에서 설명 줄도 숨기고 단추를 한 줄에 — 휴대폰 위쪽 띠가 이미 날짜 · 화면 이름을 말할 때.
   * 설명이 날짜뿐인 화면만 쓴다(뜻이 담긴 설명은 숨기지 않는다).
   */
  subOnPhone?: boolean
}) {
  const { pathname } = useLocation()
  // D-282 아이콘을 따로 안 주면 메뉴와 같은 기능 아이콘(제목이 메뉴 이름으로 시작할 때만)
  const auto = useTitleIcon(title)
  const shownIcon = icon ?? auto
  // D-273 메뉴 이름 뒤 괄호(예: 'AI 전략실(잠재고객)')는 빼고 견준다 — 다르게 보고 휴대폰에서 제목 칸이 단추 옆으로 밀렸다
  const sameAsHeader = (screenTitleForPath(pathname) ?? '').replace(/\s*\([^)]*\)\s*$/, '') === title
  // D-627 머리는 제목 + 한 줄(30자 안) — 더 긴 설명은 저절로 ⓘ 로(PageHeader 와 같은 규칙)
  const longSub = !!sub && (subAsHint || sub.replace(/\s/g, '').length > 30)

  return (
    <div className="flex flex-col gap-2">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        {/* 제목을 숨긴 폭에서는 설명 줄이 한 줄을 다 쓰게 둔다 — 버튼과 나눠 쓰면 두 줄로 접힌다 */}
        {/* D-273 기준폭 0(flex-1)만 주면 단추 묶음 옆에서 설명이 한 줄 4~5자로 짜부라졌다 — 15rem 아래로는 줄을 바꾼다 */}
        <div className={`${sameAsHeader ? (subOnPhone ? 'w-full min-w-0 lg:w-auto lg:flex-1' : 'w-0 min-w-0 lg:w-auto lg:flex-1') : 'min-w-[min(100%,15rem)] flex-1'} ${shownIcon ? 'flex items-start gap-3' : ''}`}>
          {shownIcon && <span className={sameAsHeader ? 'hidden lg:flex' : 'flex'}>{shownIcon}</span>}
          <div className="min-w-0 flex-1">
            {longSub ? (
              <>
                {sameAsHeader && <h1 className="sr-only lg:hidden">{title}</h1>}
                <HintTip tip={sub} label={title} className={sameAsHeader ? 'hidden lg:flex' : ''}>
                  <h1 className="t-page break-keep text-slate-900">{title}</h1>
                </HintTip>
              </>
            ) : (
              <h1 className={`t-page break-keep text-slate-900 ${sameAsHeader ? 'sr-only lg:not-sr-only' : ''}`}>
                {title}
              </h1>
            )}
            {sub && !longSub && <p className={`t-sub break-keep text-slate-500 ${sameAsHeader ? 'lg:mt-1' : 'mt-1'} ${sameAsHeader && !subOnPhone ? 'hidden lg:block' : ''}`}>{sub}</p>}
          </div>
        </div>
        {/* D-124: 휴대폰 큰 글자에서 버튼이 화면 밖으로 밀리지 않게 — 좁으면 버튼끼리도 줄을 바꾼다 */}
        {actions && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  )
}

/** 구역 제목 + 오른쪽 보조 행동 (예: 모두 보기). D-192: 마우스를 올리거나 ? 를 누르면 무슨 기능인지(사전) */
export function SectionTitle({
  title,
  count,
  action,
  id,
  hint,
}: {
  title: string
  count?: number
  action?: ReactNode
  id?: string
  hint?: string
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <HintTip tip={hint ?? hintFor(title)} label={title}>
        <h2 id={id} className="t-section flex items-center gap-2 break-keep text-slate-900">
          {title}
          {typeof count === 'number' && count > 0 && (
            <span className="t-meta rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-500">{count}</span>
          )}
        </h2>
      </HintTip>
      {action}
    </div>
  )
}

/**
 * 화면 구역 — 제목과 내용 사이 간격을 한 곳에서 정한다.
 * D-192: fold 를 주면 접는 목차(▸ 제목 줄만 보이고 누르면 펼침 · 이 기기에 기억).
 */
export function Section({
  title,
  count,
  action,
  children,
  className = '',
  hint,
  fold,
  testId,
}: {
  title?: string
  count?: number
  action?: ReactNode
  children: ReactNode
  className?: string
  hint?: string
  /** 접는 목차 — id 는 기억 열쇠, open 은 처음 펼침 여부 */
  fold?: { id: string; open?: boolean; force?: boolean; panel?: boolean; /** 접혀 있을 때 제목 옆 한 줄 */ summary?: ReactNode }
  testId?: string
}) {
  if (fold && title)
    return (
      <Fold id={fold.id} title={title} hint={hint} count={count} defaultOpen={fold.open ?? false} forceOpen={fold.force} panel={fold.panel} summary={fold.summary} action={action} className={className} testId={testId}>
        <div className="flex flex-col gap-3">{children}</div>
      </Fold>
    )
  return (
    <section className={`flex flex-col gap-3 ${className}`} data-testid={testId}>
      {title && <SectionTitle title={title} count={count} action={action} hint={hint} />}
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* 목록                                                                 */
/* ------------------------------------------------------------------ */

/**
 * 목록 한 줄.
 *
 * 제목 / 보조설명 / 오른쪽 표시 세 자리만 있다. 이 이상 넣고 싶으면
 * 그건 목록이 아니라 상세 화면에 있어야 하는 정보다.
 */
export function ListRow({
  title,
  meta,
  badge,
  right,
  onClick,
  edge = 'neutral',
  showEdge = false,
  leading,
}: {
  title: ReactNode
  meta?: ReactNode
  badge?: ReactNode
  right?: ReactNode
  onClick?: () => void
  edge?: Tone
  showEdge?: boolean
  leading?: ReactNode
}) {
  const inner = (
    <>
      {leading && <span className="mt-0.5 shrink-0">{leading}</span>}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="t-card min-w-0 break-keep text-slate-900">{title}</span>
          {badge}
        </span>
        {meta && <span className="t-sub mt-0.5 block break-keep text-slate-500">{meta}</span>}
      </span>
      {right && <span className="t-sub shrink-0 text-right text-slate-500">{right}</span>}
      {onClick && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-300" />}
    </>
  )

  // D-483 강조는 안쪽 네 변(목록 상자 안의 줄이라 테두리가 없다)
  const cls = `tap relative flex w-full items-start gap-3 px-4 py-3.5 text-left sm:px-5 ${showEdge ? EDGE_INSET[edge] : ''}`

  if (!onClick) return <div className={cls}>{inner}</div>
  return (
    <button type="button" onClick={onClick} className={`${cls} hover:bg-slate-50`}>
      {inner}
    </button>
  )
}

/** 줄 사이 구분선만 있는 목록 상자 — 카드 안 카드를 만들지 않기 위한 형태 */
export function ListSurface({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white ${className}`}>
      <div className="divide-y divide-slate-100">{children}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 숫자                                                                 */
/* ------------------------------------------------------------------ */

/**
 * 요약 숫자 한 칸.
 *
 * 0 일 때는 색을 넣지 않는다 — 아무 일도 없는데 화면이 빨갛게 물드는 것을 막는다.
 */
export function MetricTile({
  label,
  value,
  hint,
  tone = 'neutral',
  onClick,
  active = false,
  hintOnMobile = false,
}: {
  label: string
  value: string
  hint?: string
  /** 휴대폰에서도 보조 설명을 보인다(돈 상태처럼 숫자만으로는 뜻이 모자랄 때 · D-140) */
  hintOnMobile?: boolean
  tone?: Tone
  onClick?: () => void
  active?: boolean
}) {
  const valueColor =
    tone === 'danger' ? 'text-danger-700' : tone === 'warning' ? 'text-warning-700' : tone === 'success' ? 'text-success-700' : tone === 'brand' ? 'text-brand-700' : 'text-slate-900'
  /*
   * 바탕은 칠하지 않는다 (화면 규칙 §2).
   * D-703 토스처럼 — 칸 테두리는 늘 옅은 회색 하나, 급한 정도는 숫자 글자색으로만(예전: 테두리 네 변까지 빨강 · 주황 · 초록).
   * 색 테두리 칸이 셋 나란하면 어느 숫자가 제일 급한지 오히려 안 보였다. 고른 칸(active)만 강조색 테두리.
   */
  const fill = 'bg-white'
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick, 'aria-pressed': active } : {})}
      className={`tap relative overflow-hidden rounded-(--radius-panel) border px-3.5 py-2.5 text-left sm:py-3 ${fill} ${
        active ? 'border-brand-500 ring-2 ring-brand-400' : 'border-slate-200'
      } ${onClick ? 'ax-lift cursor-pointer' : ''}`}
    >
      {/* 휴대폰에서는 이름과 숫자를 한 줄에 눕힌다 — 네 칸이 300px 를 먹으면 정작 볼 목록이 밀린다 */}
      {/*
        이름 줄 · 숫자 줄 두 단. 옆으로 눕히는 쪽이 더 낮지만, 글자를 크게 쓰는
        설정에서는 어떤 폭을 잡아도 이름이 짜부라진다. 대신 휴대폰에서는 보조
        설명을 감추고 여백을 줄여 높이를 벌었다(네 칸 230px → 155px).
      */}
      <span className="t-sub block break-keep text-slate-500">{label}</span>
      <strong className={`t-num t-num-wrap mt-0.5 block sm:mt-1 ${valueColor}`}>{value}</strong>
      {hint && <span className={`t-meta mt-0.5 break-keep text-slate-500 ${hintOnMobile ? 'block' : 'hidden sm:block'}`}>{hint}</span>}
    </Tag>
  )
}

/* ------------------------------------------------------------------ */
/* 펼치기                                                               */
/* ------------------------------------------------------------------ */

/**
 * 접었다 펴는 구역.
 *
 * 화면을 처음 열었을 때 보이는 정보를 줄이는 것이 이 화면 설계의 핵심이다.
 * 자세한 내용은 필요할 때 펼쳐서 본다.
 */
export function Disclosure({
  title,
  hint,
  defaultOpen = false,
  children,
  badge,
}: {
  title: string
  hint?: string
  defaultOpen?: boolean
  children: ReactNode
  badge?: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  const longHint = !!hint && hint.length > 18
  // ? 설명 — 무엇인지(사전) 먼저, 긴 현재 상황(hint)은 다음 줄에
  const meaning = hintFor(title)
  const tip = longHint ? (meaning ? `${meaning}\n${hint}` : hint) : meaning
  return (
    <div className="rounded-(--radius-panel) border border-slate-200 bg-white">
      <HintTip tip={tip} label={title} className="w-full pr-2">
      {/* D-192: 한 줄로 — ▸ 제목 · 짧은 말(건수). 긴 설명은 ? · 마우스를 올리면 */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="tap flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left sm:px-4"
      >
        <ChevronRight
          aria-hidden="true"
          className={`size-5 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-90' : ''}`}
        />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
          <span className="t-card font-bold break-keep text-slate-900">{title}</span>
          {hint && !open && !longHint && <span className="t-sub break-keep text-slate-500">{hint}</span>}
        </span>
        {badge}
      </button>
      </HintTip>
      {open && (
        <div id={id} className="border-t border-slate-100 px-4 py-4 sm:px-5">
          {children}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 바텀 시트                                                            */
/* ------------------------------------------------------------------ */

/**
 * 모바일에서 무엇을 입력·선택할 때 쓰는 창.
 *
 * 화면 아래에서 올라오고, 키보드가 올라와도 확인 버튼이 가리지 않도록
 * 내용만 스크롤한다. 데스크톱에서는 가운데 창으로 보인다.
 */
export function BottomSheet({
  title,
  onClose,
  children,
  footer,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  // D-124: 휴대폰 뒤로가기는 시트만 닫는다
  useBackToClose(true, onClose)
  // D-157: 어두운 바깥을 눌러도 닫지 않는다 — 살짝 흔들어 '닫기는 오른쪽 위' 를 알린다
  // key 로 다시 그리면 안의 적던 칸이 지워진다 — 클래스만 잠깐 붙였다 뗀다
  const [nudge, setNudge] = useState<'pop' | 'shake' | 'still'>('pop')
  useEffect(() => {
    if (nudge !== 'shake') return
    const t = window.setTimeout(() => setNudge('still'), 420)
    return () => window.clearTimeout(t)
  }, [nudge])
  // D-209: 겹친 창이면 맨 위 창만 Esc 로 닫는다(미리보기에서 Esc → 아래 파일 창까지 닫히던 것)
  useEscToClose(true, onClose)
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  return (
    <div
      className="ax-fade fixed inset-0 z-50 flex items-end justify-center bg-navy-950/40 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) setNudge('shake')
      }}
      data-testid="sheet-backdrop"
    >
      <div className={`${nudge === 'shake' ? 'ax-nudge' : nudge === 'pop' ? 'ax-pop' : ''} flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white sm:max-w-lg sm:rounded-(--radius-panel)`}>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 className="t-section min-w-0 break-keep text-slate-900 [overflow-wrap:anywhere]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="tap -mr-2 flex size-10 items-center justify-center rounded-(--radius-control) text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          // D-680 아래 여백 — 예전에는 pb-safe 가 py-3.5 의 아래쪽을 0 으로 덮어, 맨 아래 단추가 판 끝(휴대폰은 화면 끝)에 붙어 있었다.
          // 위와 같은 14px, 홈 막대가 있는 휴대폰은 그만큼 더.
          <div className="shrink-0 border-t border-slate-100 px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))]" data-testid="sheet-footer">{footer}</div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 비어 있을 때                                                         */
/* ------------------------------------------------------------------ */

/** 지금 상태 한 줄 + 다음 행동 하나. 설명문을 길게 쓰지 않는다 */
export function Blank({
  title,
  action,
  icon,
}: {
  title: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="rounded-(--radius-panel) border border-dashed border-slate-200 bg-white px-5 py-8 text-center">
      {icon && <div className="mb-2 flex justify-center text-slate-300">{icon}</div>}
      <p className="t-body break-keep text-slate-500">{title}</p>
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  )
}
