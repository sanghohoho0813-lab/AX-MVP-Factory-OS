/**
 * D-1023 소개 링크 표시 — 상담 신청 주소 끝의 `?by=<7자리>` 와, 신청 글 맨 앞에 실려 오는 표시를 읽는 작은 파일.
 *
 * 공개 신청 화면(/ask)이 받는 양을 늘리지 않게 규칙만 둔다(업체 자료 · 화면 0).
 *  - 서버가 받는 칸(이름 · 회사 · 연락처 · 하고 싶은 말)은 그대로다. 소개는 '하고 싶은 말' 맨 앞에 `(소개 k7qm2pa) ` 로 실려 오고,
 *    업체 기록을 읽을 때 떼어 따로 둔다(salesPipeline.normalizeSales) — 남긴 말에는 표시가 보이지 않는다.
 *  - 주소의 7자리는 업체 id 로 셈한 것이라 이름 · 번호가 들어 있지 않고, 거꾸로 알아낼 수도 없다.
 */
const ALPHA = '23456789abcdefghjkmnopqrstuvwxyz'
const CODE = /^[2-9a-hj-km-z]{7}$/
/** 신청 글 맨 앞 표시 — '(소개 k7qm2pa) ' · '(소개: 정가람 대표) ' · '(소개) ' */
const TAG = /^\(소개(?: ([2-9a-hj-km-z]{7})|:\s*([^()]{1,30}))?\)\s*/

/** 업체 id → 7자리(늘 같은 값) */
export function referCode(clientId: string): string {
  let a = 0x811c9dc5
  let b = 0x9e3779b9
  for (let i = 0; i < clientId.length; i++) {
    const c = clientId.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = Math.imul(b ^ c, 0x85ebca6b) >>> 0
    b = ((b << 13) | (b >>> 19)) >>> 0
  }
  a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) >>> 0
  b = Math.imul(b ^ (b >>> 16), 0x297a2d39) >>> 0
  let out = ''
  for (let i = 0; i < 4; i++) out += ALPHA[(a >>> (i * 5)) & 31]
  for (let i = 0; i < 3; i++) out += ALPHA[(b >>> (i * 5)) & 31]
  return out
}

/** 주소의 ?by= — 모양이 다르면 '' */
export function byFromQuery(search: string): string {
  const v = (new URLSearchParams(search).get('by') ?? '').trim().toLowerCase()
  return CODE.test(v) ? v : ''
}

export const withBy = (url: string, clientId: string): string => `${url}${url.includes('?') ? '&' : '?'}by=${referCode(clientId)}`

/** 신청 글 맨 앞에 붙일 표시 — 소개가 아니면 '' */
export function referTag(o: { by?: string; name?: string; on?: boolean }): string {
  if (o.by && CODE.test(o.by)) return `(소개 ${o.by}) `
  // D-1062 '(주)가람정밀' 의 괄호만 지우면 '주 가람정밀' 이 되어 이미 있는 고객과 이어지지 않았다
  const name = (o.name ?? '').replace(/[(（]\s*[주유재사합]\s*[)）]|㈜/g, ' ').replace(/[()\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30).trim()
  if (name) return `(소개: ${name}) `
  return o.on ? '(소개) ' : ''
}

/** 신청 화면에서 경로를 안 고르면 서버가 적는 유입 경로 — 소개 표시는 이 경로로 온 신청에만 실려 온다 */
export const INTAKE_DEFAULT_SOURCE = '상담 링크'

/** 소개가 아닌데 하고 싶은 말이 '(소개…' 로 시작하면 — 표시로 읽히지 않게 앞에 보이지 않는 글자 하나 */
export const NOT_TAG = '\u200b'

/** 실려 온 글 → 표시를 뗀 글 · 누구 소개인지. 표시가 없으면 글 그대로 */
export function readReferTag(text: string): { text: string; referred: boolean; code: string; name: string } {
  const m = TAG.exec(text)
  if (!m) return { text, referred: false, code: '', name: '' }
  return { text: text.slice(m[0].length), referred: true, code: m[1] ?? '', name: (m[2] ?? '').trim() }
}

export const isReferCode = (v: unknown): v is string => typeof v === 'string' && CODE.test(v)
