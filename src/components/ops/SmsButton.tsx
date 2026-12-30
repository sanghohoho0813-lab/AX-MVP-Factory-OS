/**
 * D-1044 [문자로 열기] — 휴대폰에서만. 문자 앱이 받는 분 번호 · 글이 채워진 채 열린다(복사 → 앱 찾기 → 이름 찾기 → 붙여 넣기를 줄인다).
 * PC · 유선 번호면 아무것도 그리지 않는다. 보내기는 문자 앱에서 사람이 누른다.
 */
import { MessageSquareText } from 'lucide-react'
import { smsHref } from '../../lib/smsLink'
import { useIsPhone } from '../../lib/useIsPhone'

export function SmsButton({ phone, text, name, primary = false, look = 'button', onOpen, testId = 'sms-open', label = '문자로 열기' }: { /** 글자 단추 줄 사이에 넣을 때 'link' · 작은 단추 줄이면 'sm' */ look?: 'button' | 'sm' | 'link'; label?: string; phone: string | null | undefined; text: string; name: string; primary?: boolean; onOpen?: () => void; testId?: string }) {
  const isPhone = useIsPhone()
  const href = isPhone ? smsHref(phone, text) : ''
  if (!href) return null
  return (
    <a
      href={href}
      onClick={onOpen}
      aria-label={`${name} 문자로 열기`}
      data-testid={testId}
      className={
        look === 'link'
          ? 'tap t-sub inline-flex min-h-10 items-center gap-1 font-semibold text-brand-700 hover:underline'
          : `btn-fit inline-flex shrink-0 items-center justify-center rounded-(--radius-control) border font-medium whitespace-nowrap ${look === 'sm' ? 't-sub h-10 gap-1.5 px-3' : 't-body h-11 gap-2 px-4'} ${primary ? 'border-brand-600 bg-brand-600 text-white hover:border-brand-700 hover:bg-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`
      }
    >
      <MessageSquareText aria-hidden="true" className="size-4" /> {label}
    </a>
  )
}
