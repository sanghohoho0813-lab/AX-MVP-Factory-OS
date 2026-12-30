/**
 * D-1044 휴대폰 문자 앱을 받는 분 번호 · 글이 채워진 채로 연다(sms: 주소). 보내는 것은 사람이다 — 연 것을 '보냈다' 고 적지 않는다.
 * `?&body=` — 아이폰(&body)과 안드로이드(?body)가 함께 알아듣는 꼴. 문자를 못 받는 유선 번호면 '' (단추를 그리지 않는다).
 */
export function mobileDigits(phone: string | null | undefined): string {
  const d = String(phone ?? '').replace(/[^0-9+]/g, '').replace(/^\+?82(?=1)/, '0')
  return /^01[016789]\d{7,8}$/.test(d) ? d : ''
}

export function smsHref(phone: string | null | undefined, text: string): string {
  const to = mobileDigits(phone)
  return to ? `sms:${to}?&body=${encodeURIComponent(text)}` : ''
}
