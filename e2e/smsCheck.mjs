/** D-1049 [문자로 열기] — 휴대폰에서 문자 앱 주소(sms:)에 받는 분 번호와 보이는 글이 그대로 담기는지(누르지는 않는다). */
export async function smsOf(scope, testId) {
  const el = scope.getByTestId(testId).first()
  if (!(await el.count())) return null
  const href = (await el.getAttribute('href')) ?? ''
  const m = href.match(/^sms:(\d+)\?&body=(.*)$/s)
  const h = await el.evaluate((e) => Math.round(e.getBoundingClientRect().height))
  return m ? { to: m[1], text: decodeURIComponent(m[2]).replace(/\r/g, ''), h } : { bad: href.slice(0, 80), h }
}
export const smsGood = (s, text) => !!s && /^01\d{8,9}$/.test(s.to ?? '') && s.text.trim() === String(text).replace(/\r/g, '').trim() && s.h >= 40
