import { SmsButton } from './SmsButton'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarCheck, Check, ClipboardCopy, Link2, Phone, X } from 'lucide-react'
import { Button } from '../ui/Button'
import { WonInput } from '../ui/WonInput'
import { wonOf } from '../../lib/format'
import { useBackToClose } from '../../lib/backToClose'
import { noteCall } from '../../lib/callBack'

/** 저장 상태 표시 — 자동 저장이 실제로 됐는지 눈으로 확인시켜 준다 */
export function SavedBadge({ savedAt }: { savedAt: number | null }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (savedAt === null) return
    setVisible(true)
    const t = setTimeout(() => setVisible(false), 2000)
    return () => clearTimeout(t)
  }, [savedAt])
  if (!visible) return null
  return (
    <span
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-success-200 bg-success-50 px-4 py-2 text-[0.9375rem] font-semibold text-success-700 shadow-(--shadow-card)"
    >
      <Check aria-hidden="true" className="mr-1 inline size-4" />
      저장했습니다
    </span>
  )
}

/** 오늘 기준 n일 뒤 날짜 문자열 */
export function shiftDays(today: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today)
  if (!m) return ''
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  d.setUTCDate(d.getUTCDate() + days)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

const QUICK = [
  { label: '오늘', days: 0 },
  { label: '내일', days: 1 },
  { label: '1주', days: 7 },
  { label: '2주', days: 14 },
  { label: '1개월', days: 30 },
]

/** 날짜 입력 + 빠른 선택 버튼 */
export function DueDateField({
  label,
  value,
  today,
  onChange,
  hint,
  ariaLabel,
  clearLabel,
  clearable = true,
}: {
  label: string
  value: string
  today: string
  onChange: (v: string) => void
  hint?: string
  /** 화면 글자와 다른 이름으로 찾을 때(시험 · 보조기기) */
  ariaLabel?: string
  /** 날짜를 비우는 단추 글자 — 같은 창에 다른 '지우기' 가 있을 때 헷갈리지 않게(D-201) */
  clearLabel?: string
  /** D-210: 날짜가 꼭 있어야 하는 칸(할 일 기한)은 비우는 단추를 두지 않는다 */
  clearable?: boolean
}) {
  return (
    <div>
      <label className="block text-[0.875rem] font-medium text-slate-600">
        {label}
        <input
          type="date"
          value={value}
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.value)}
          className="mt-1 w-full rounded-(--radius-control) border border-slate-300 px-3 py-2 text-[1rem] focus:border-brand-500 focus:outline-none"
        />
      </label>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {QUICK.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => onChange(shiftDays(today, q.days))}
            className="tap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[0.875rem] font-medium text-slate-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
          >
            {q.label}
          </button>
        ))}
        {value && clearable && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="tap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[0.875rem] font-medium text-slate-400 hover:text-danger-600"
          >
            {clearLabel ?? '지우기'}
          </button>
        )}
      </div>
      {hint && <p className="mt-1 text-[0.875rem] font-semibold">{hint}</p>}
    </div>
  )
}

/** 문구 미리보기 + 복사 모달 */
export function MessageModal({
  title,
  description,
  text,
  onClose,
  followUp,
  tool,
  to,
  extra,
}: {
  title: string
  description: string
  text: string
  onClose: () => void
  /** D-1131 글을 바꾸는 칸(세무사무소에 보낼 글 · 내가 뗄 서류) — 글 바로 아래 */
  extra?: ReactNode
  /** D-1049 받는 분 — 휴대폰이면 [문자로 열기] */
  to?: { phone: string | null | undefined; name: string }
  /** D-656 문구를 바꾸는 도구 하나(예: 올리기 링크 붙이기) — run 이 끝나면 부모가 text 를 새로 준다. 성공하면 보일 글 · 실패면 false */
  tool?: { label: string; run: () => Promise<string | false> }
  /** D-314 보낸 뒤 할 일 — 누르면 run(성공하면 보일 글 · 실패면 false). 없으면 단추를 그리지 않는다 */
  followUp?: { label: string; run: () => Promise<string | false>; /** D-512 누른 뒤 단추 글(기본 '할 일에 넣음') */ doneLabel?: string }
}) {
  useBackToClose(true, onClose)
  const [copied, setCopied] = useState(false)
  /** D-661 한 번이라도 복사했나 — 그 뒤에는 [보냈어요 …] 가 주 단추(보낼 안내 · 올리기 링크 판과 같은 차례) */
  const [copiedOnce, setCopiedOnce] = useState(false)
  const [follow, setFollow] = useState<{ busy: boolean; done: string; failed: boolean }>({ busy: false, done: '', failed: false })
  const runFollow = async () => {
    if (!followUp || follow.busy || follow.done) return
    setFollow({ busy: true, done: '', failed: false })
    const r = await followUp.run().catch(() => false as const)
    setFollow(r ? { busy: false, done: r, failed: false } : { busy: false, done: '', failed: true })
  }
  const [tooling, setTooling] = useState<{ busy: boolean; done: string; failed: boolean }>({ busy: false, done: '', failed: false })
  const runTool = async () => {
    if (!tool || tooling.busy) return
    setTooling({ busy: true, done: '', failed: false })
    const r = await tool.run().catch(() => false as const)
    setTooling(r ? { busy: false, done: r, failed: false } : { busy: false, done: '', failed: true })
  }
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    ref.current?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      ref.current?.select()
      document.execCommand?.('copy')
    }
    setCopied(true)
    setCopiedOnce(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute inset-0 cursor-default bg-navy-950/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[88vh] w-full max-w-2xl flex-col rounded-(--radius-panel) border border-slate-200 bg-white shadow-(--shadow-overlay)"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[1.2rem] font-bold text-slate-900">{title}</h2>
            <p className="mt-0.5 text-[0.9375rem] break-keep text-slate-500">{description}</p>
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="tap flex size-10 shrink-0 items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <textarea
            ref={ref}
            readOnly
            value={text}
            rows={14}
            className="w-full resize-none rounded-(--radius-control) border border-slate-200 bg-slate-50 px-3 py-3 font-mono text-[0.9375rem] leading-relaxed text-slate-800"
          />
        </div>
        {/* 보낸 뒤에는 글을 바꾸지 않는다 — 적어 둔 요청과 달라진다 */}
        {!follow.done && extra}
        {/* D-656 요청 문구에 올리기 주소 붙이기 — 붙인 뒤에는 한 줄 알림만 남는다(단추는 부모가 거둔다) */}
        {(tool || tooling.done) && (
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 px-5 py-3" data-testid="message-tool-row">
            {tool && (
              <Button variant="secondary" size="sm" disabled={tooling.busy} onClick={() => void runTool()} data-testid="message-tool">
                <Link2 aria-hidden="true" className="size-4" />
                {tooling.busy ? '만드는 중…' : tool.label}
              </Button>
            )}
            {tooling.done && (
              <span role="status" className="text-[0.875rem] break-keep text-success-700" data-testid="message-tool-done">
                {tooling.done}
              </span>
            )}
            {tooling.failed && (
              <span role="alert" className="text-[0.875rem] break-keep text-danger-700">
                붙이지 못했어요 — 다시 눌러 주세요
              </span>
            )}
          </div>
        )}
        {/* D-661 차례대로 — ① 복사 → ② 보냈어요(있을 때). 보낼 안내 · 올리기 링크 판과 같은 순서 · 복사한 뒤에는 [보냈어요 …] 가 주 단추 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3.5">
          <span className="min-w-0 flex-[1_1_12rem] text-[0.875rem] break-keep text-slate-500">복사해서 카카오톡·문자·메일에 붙여넣으세요.</span>
          <div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">
            {!followUp && (
              <Button variant="secondary" onClick={onClose}>
                닫기
              </Button>
            )}
            {to && <SmsButton phone={to.phone} text={text} name={to.name} onOpen={() => setCopiedOnce(true)} testId="message-sms" />}
            <Button variant={followUp && copiedOnce ? 'secondary' : 'primary'} onClick={() => void copy()} data-testid="message-copy">
              <ClipboardCopy aria-hidden="true" className="size-4" />
              {copied ? '복사했습니다' : '복사'}
            </Button>
          </div>
        </div>
        {/* D-191: 휴대폰에서 [복사] 가 창 밖으로 삐져나왔다 — 좁으면 안내 글 아래로 단추 줄을 내린다 */}
        {/* D-314 보냈으면 한 번에 — 3일 뒤 '받았는지 확인' 할 일(오늘 · 달력에 뜬다). 다음 약속은 덮지 않는다 */}
        {followUp && (
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 px-5 py-3" data-testid="message-followup-row">
            <Button variant={copiedOnce && !follow.done ? 'primary' : 'secondary'} size="sm" disabled={follow.busy || !!follow.done} onClick={() => void runFollow()} data-testid="message-followup">
              {follow.done ? <Check aria-hidden="true" className="size-4" /> : <CalendarCheck aria-hidden="true" className="size-4" />}
              {follow.done ? (followUp.doneLabel ?? '할 일에 넣음') : followUp.label}
            </Button>
            {follow.done && (
              <span role="status" className="text-[0.875rem] break-keep text-success-700" data-testid="message-followup-done">
                {follow.done}
              </span>
            )}
            {follow.failed && (
              <span role="alert" className="text-[0.875rem] break-keep text-danger-700">
                {followUp.doneLabel ? '저장하지 못했어요' : '할 일에 넣지 못했어요'} — 다시 눌러 주세요
              </span>
            )}
            <Button variant="secondary" size="sm" onClick={onClose} className="ml-auto">
              닫기
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

/** 전화번호 — 누르면 걸기, 길게 보이지 않게 */
export function PhoneLink({ phone, clientId }: { phone: string; /** D-1136 걸고 돌아오면 결과를 물을 업체 */ clientId?: string }) {
  if (!phone.trim()) return <span className="text-slate-400">—</span>
  return (
    <a
      href={`tel:${phone.replace(/[^0-9+]/g, '')}`}
      onClick={() => noteCall(clientId)}
      className="tap inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
    >
      <Phone aria-hidden="true" className="size-3.5" />
      {/* D-627 휴대폰은 '전화' 두 글자(누르면 바로 걸림 · 번호는 읽는 기계 · 마우스용 이름에) — PC 는 번호 그대로 */}
      <span className="max-sm:hidden">{phone}</span>
      <span className="sm:hidden">
        전화<span className="sr-only"> {phone}</span>
      </span>
    </a>
  )
}

/**
 * 전화 단추 (D-125) — 업체가 나오는 줄마다 누르면 바로 전화. 번호가 없으면 아무것도 그리지 않는다.
 * 44px 둥근 단추(휴대폰 손가락 크기).
 */
export function CallButton({ phone, name, clientId }: { phone: string; name: string; /** D-1136 걸고 돌아오면 결과를 물을 업체 */ clientId?: string }) {
  const digits = phone.replace(/[^0-9+]/g, '')
  if (digits.length < 7) return null
  return (
    <a
      href={`tel:${digits}`}
      onClick={() => noteCall(clientId)}
      aria-label={`${name} 전화 ${phone}`}
      title={`전화 ${phone}`}
      data-testid="call-button"
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-brand-700 hover:bg-brand-50"
    >
      <Phone aria-hidden="true" className="size-[18px]" />
    </a>
  )
}

/* ------------------------------------------------------------------ */
/* 금액 입력                                                            */
/* ------------------------------------------------------------------ */

/** 누를 때마다 더해지는 단위 — 실제로 자주 쓰는 금액대만 둔다 */
const AMOUNT_STEPS = [
  { label: '+10만', value: 100_000 },
  { label: '+100만', value: 1_000_000 },
  { label: '+1,000만', value: 10_000_000 },
]

/** 숫자만 남긴다 (콤마·원 표시·공백 제거) */
export function parseAmount(text: string): number {
  return wonOf(text) ?? 0
}

/**
 * 금액 칸 — 직접 입력도 되고, 버튼을 눌러 쌓아 올릴 수도 있다.
 *
 * 키보드로 0 을 여섯 번 치는 것보다 "+100만" 을 세 번 누르는 편이 빠르고
 * 자릿수를 틀리지 않는다. 값은 항상 숫자로 들고, 화면에는 콤마를 넣어 보여준다.
 */
export function AmountField({
  value,
  onChange,
  label = '금액(원)',
  id,
}: {
  value: number
  onChange: (next: number) => void
  label?: string
  id?: string
}) {
  // D-1051 '-220만' 이 말없이 220만이 되어 환불한 돈이 받을 돈으로 들어갔다
  const [minus, setMinus] = useState(false)
  return (
    <div>
      <label htmlFor={id} className="text-[0.875rem] font-medium text-slate-600">
        {label}
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <WonInput
          id={id}
          value={value}
          onMinus={setMinus}
          onValue={(n) => onChange(n ?? 0)}
          placeholder="0"
          className="w-36 rounded-(--radius-control) border border-slate-300 px-2 py-2 text-right text-[1rem] font-semibold tabular-nums"
        />
        {AMOUNT_STEPS.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => onChange(value + s.value)}
            className="tap rounded-(--radius-control) border border-slate-200 bg-white px-2.5 py-2 text-[0.875rem] font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange(0)}
          disabled={value === 0}
          className="tap rounded-(--radius-control) px-2 py-2 text-[0.875rem] text-slate-500 hover:text-slate-700 disabled:opacity-40"
        >
          <X aria-hidden="true" className="mr-0.5 inline size-3.5" />
          지우기
        </button>
      </div>
      {minus && (
        <p role="alert" className="t-sub mt-1 break-keep text-danger-700" data-testid="amount-minus">
          빼는 금액은 적지 않아요 — 받은 돈을 돌려줬으면 받은 줄의 되돌리기(화살표) 에서 [고객에게 돌려줬어요]
        </p>
      )}
    </div>
  )
}
