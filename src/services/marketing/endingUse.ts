/**
 * D-1041 적어 둔 끝인사(연락 받는 길)를 어디에 넣나 — 자리마다 다르다.
 *
 * 예전에는 '끝인사에 넣었어요 — 새로 쓰는 글 끝에 저절로 붙어요' 라고 했지만 짧은 글에는 어디에도 안 들어갔고,
 * 손으로 본문에 붙이면 점수가 90 → 50점으로 떨어졌다(본문 링크는 덜 보여 준다). 긴 영상 대본에는 주소를 소리 내어 읽게 적혔다.
 *   짧은 글(스레드)  본문이 아니라 '본인 댓글' 칸에 — 비어 있을 때만(적어 둔 글을 덮지 않는다)
 *   긴 영상 말       주소는 읽지 않는다 → '설명란에 남겨 둔 주소로'
 *   설명란 · 블로그  적은 그대로
 * 상담 신청 주소에는 어디서 보고 왔는지(?from=)를 붙인다 — 그대로 신청하면 유입 경로가 저절로 적힌다.
 * D-1047 어느 글인지(?p=)도 — 글 id 를 넘기면 글마다 다른 주소가 된다(postLeads 가 되짚는다).
 */
import { withPost } from '../../lib/postTag'

/** 주소 — 뒤에 붙여 쓴 한글('…/ask/abc로')은 주소가 아니다(한글 도메인은 앞부분에서만) */
const URL_IN = /(?:https?:\/\/|www\.)(?:localhost|\d+(?:\.\d+){3}|(?:[가-힣a-z0-9-]+\.)+(?:[a-z]{2,}|한국))(?::\d+)?(?:[/?#][^\s가-힣<>"')\]]*)?/i
const PHONE = /0\d{1,2}[-. )]?\d{3,4}[-. ]?\d{4}/
const ASK_URL = /([^\s가-힣<>"'(]*\/ask\/[0-9a-z]{6,40})(\?[^\s가-힣<>"')\]]*)?/gi

/** 끝인사에 연락할 길(주소 · 전화 · 카톡)이 있나 — '궁금한 점은 댓글로' 같은 글은 아니다 */
export function hasRoute(ending: string): boolean {
  const t = (ending ?? '').trim()
  return URL_IN.test(t) || PHONE.test(t) || /카톡|카카오|오픈\s?채팅|문자\s?(?:주|보내)|전화\s?(?:주|하)/.test(t)
}

/** 상담 신청 주소에 어디서 왔는지 붙이기 */
export function withFrom(text: string, from: 'threads' | 'youtube' | 'blog' | 'instagram', post = ''): string {
  return withPost(text.replace(ASK_URL, (_m, url: string) => `${url}?from=${from}`), post)
}

/** 짧은 글 '본인 댓글' — 비어 있고 연락 받는 길을 적어 뒀을 때만 채운다 */
export function ownReply(written: string, ending: string, post = ''): string {
  const cur = (written ?? '').trim()
  if (cur) return written
  return hasRoute(ending) ? withFrom(ending.trim(), 'threads', post) : ''
}

/** 이미 들어 있나 — [넣기] 단추를 보일지 */
export function replyHasRoute(written: string, ending: string): boolean {
  if (!hasRoute(ending)) return true
  const cur = written ?? ''
  const url = ending.match(URL_IN)?.[0]?.replace(/[?#].*$/, '').replace(/[.,!]+$/, '')
  if (url) return cur.includes(url)
  const phone = ending.match(PHONE)?.[0]?.replace(/\D/g, '')
  if (phone) return cur.replace(/\D/g, '').includes(phone)
  return cur.includes(ending.trim())
}

/** 적어 둔 댓글 뒤에 연락 받는 길을 잇는다 */
export function addRoute(written: string, ending: string, post = ''): string {
  if (replyHasRoute(written, ending)) return written
  const route = withFrom(ending.trim(), 'threads', post)
  const cur = (written ?? '').trim()
  return cur ? `${cur} ${route}` : route
}

/** 소리 내어 읽는 자리 — 주소를 빼고 '설명란에 남겨 둔 주소로' */
export function spokenEnding(ending: string): string {
  const t = (ending ?? '').trim()
  if (!URL_IN.test(t)) return t
  const rest = t
    .replace(new RegExp(`${URL_IN.source}(?:으로|로|에서|에|를|을)?`, 'gi'), '')
    .replace(/상담 신청은 여기로\s*→?/g, '')
    .replace(/\s*(?:→|:|-)\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return [rest && !/[.!?…요다]$/.test(rest) ? `${rest}.` : rest, '상담 신청은 설명란에 남겨 둔 주소로 해 주세요.'].filter(Boolean).join(' ')
}
