/**
 * D-1047 어느 글을 보고 온 상담 신청인지 — 글마다 다른 상담 신청 주소(`?from=threads&p=<7자리>`)와, 신청 글에 실려 오는 표시.
 *
 * 공개 신청 화면(/ask)이 받는 양을 늘리지 않게 규칙만 둔다. 소개 표시(lib/referTag)와 같은 길 —
 *  - 서버가 받는 칸은 그대로다. 표시는 '하고 싶은 말' 맨 앞 `(글 k7qm2pa) ` 로 실려 오고, 업체 기록을 읽을 때 떼어 따로 둔다(salesPipeline.normalizeSales).
 *  - 7자리는 글의 id 로 셈한 것이라 글 제목 · 이름이 들어 있지 않다.
 */
import { isReferCode, referCode } from './referTag'

/** 글 id → 7자리(늘 같은 값) */
export const postCode = (id: string): string => referCode(id)
export const isPostCode = isReferCode

/** 주소의 ?p= — 모양이 다르면 '' */
export function postFromQuery(search: string): string {
  const v = (new URLSearchParams(search).get('p') ?? '').trim().toLowerCase()
  return isPostCode(v) ? v : ''
}

/** 상담 신청 주소에 글 표시 붙이기 — 이미 있으면 그대로(올린 글의 주소를 바꾸지 않는다) */
const ASK = /([^\s가-힣<>"'(]*\/ask\/[0-9a-z]{6,40})(\?[^\s가-힣<>"')\]]*)?/gi
export function withPost(text: string, id: string): string {
  if (!id) return text
  return text.replace(ASK, (m, url: string, query?: string) => (/[?&]p=/.test(query ?? '') ? m : `${url}${query ? `${query}&` : '?'}p=${postCode(id)}`))
}

/** 글 안에 들어 있는 표시들 */
export const postCodesIn = (text: string): string[] => [...text.matchAll(/\/ask\/[0-9a-z]{6,40}\?(?:[^\s가-힣<>"')\]]*&)?p=([2-9a-hj-km-z]{7})/gi)].map((m) => m[1].toLowerCase())

export const postTag = (code: string): string => (isPostCode(code) ? `(글 ${code}) ` : '')

/** 실려 온 글 → 표시를 뗀 글 · 어느 글인지(처음 온 것). 다시 보낸 글에 또 실려 온 표시도 뗀다 */
export function readPostTag(text: string): { text: string; code: string } {
  let code = ''
  const out = text.replace(/\(글 ([2-9a-hj-km-z]{7})\)\s*/g, (_m, c: string) => {
    code ||= c
    return ''
  })
  return { text: code ? out : text, code }
}
