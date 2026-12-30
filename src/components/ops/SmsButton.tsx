/**
 * D-1044 [문자로 열기] — 휴대폰에서만. 문자 앱이 받는 분 번호 · 글이 채워진 채 열린다(복사 → 앱 찾기 → 이름 찾기 → 붙여 넣기를 줄인다).
 * PC · 유선 번호면 아무것도 그리지 않는다. 보내기는 문자 앱에서 사람이 누른다.
 */
import { MessageSquareText } from 'lucide-react'
import { smsHref } from '../../lib/smsLink'
import { useIsPhone } from '../../lib/useIsPhone'

export function SmsButton({ phone, text, name, primary = false, onOpen, testId = 'sms-open' }: { phone: string | null | undefined; text: string; name: string; primary?: boolean; onOpen?: () => void; testId?: string }) {
  const isPhone = useIsPhone()
  const href = isPhone ? smsHref(phone, text) : ''
  if (!href) return null
  return (
    <a
      href={href}
      onClick={onOpen}
      aria-label={`${name} 문자로 열기`}
      data-testid={testId}
      className={`btn-fit t-body inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-(--radius-control) border px-4 font-medium whitespace-nowrap ${primary ? 'border-brand-600 bg-brand-600 text-white hover:border-brand-700 hover:bg-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`}
    >
      <MessageSquareText aria-hidden="true" className="size-4" /> 문자로 열기
    </a>
  )
}
