/**
 * 인증서 · 확인서 · 인정서 읽기 (D-129) — 서류에서 회사 기본 정보로.
 *
 * 연구개발전담부서 인정서를 올리면 "연구개발전담부서 — 인정번호 · 인정일 · 인정기관" 을 찾아
 * 회사 기본 정보의 '인증서' 묶음에 넣자고 **제안**한다(확정은 대표가).
 *
 * 규칙 계산이다(외부 호출 없음). 제목 · 라벨 뒤의 값만 읽고, 못 읽은 것은 비운다 — 짐작하지 않는다.
 * 순수 함수. 단위 시험으로 고정한다.
 */

import { parseKoreanDate } from './koreanDocParser'
import { keepDateOf, rightNumbers, tidyNumbers } from './keepRead'
import { fixDateNoise } from './ocrNumbers'

export interface ParsedCertificate {
  /** 인증 이름 — 회사 기본 정보 칸 이름으로 쓴다('연구개발전담부서') */
  name: string
  /** 인정 · 확인 · 인증 · 등록 번호 */
  number: string
  /** 인정일 · 확인일 · 인증일 · 등록일 (YYYY-MM-DD) */
  date: string
  /** 유효기간 끝 (YYYY-MM-DD) */
  validUntil: string
  /** 인정기관 · 발급기관 */
  issuer: string
  /** 번호 · 날짜 앞에 붙는 말('인정' · '확인' · '인증' · '등록') */
  verb: string
  /** D-181: 중소기업 확인서의 기업 규모(적혀 있을 때만) — '소기업(소상공인)' · '소기업' · '중기업' · '소상공인' */
  size?: string
  /** D-1110 등록 권리의 출원일 — 존속기간(특허 20년 · 실용신안 10년)은 출원일부터 센다 */
  filed?: string
}

/** 알아보는 인증 — 제목 글자(느슨하게) → 칸 이름 · 동사 */
const KINDS: { re: RegExp; name: string; verb: string }[] = [
  { re: /연구\s*개발\s*전담\s*부서/, name: '연구개발전담부서', verb: '인정' },
  { re: /기업\s*부설\s*연구소/, name: '기업부설연구소', verb: '인정' },
  { re: /벤처\s*기업\s*확인/, name: '벤처기업', verb: '확인' },
  { re: /이노\s*비즈|기술\s*혁신형\s*중소기업/, name: '이노비즈', verb: '확인' },
  { re: /메인\s*비즈|경영\s*혁신형\s*중소기업/, name: '메인비즈', verb: '확인' },
  { re: /여성\s*기업\s*확인/, name: '여성기업', verb: '확인' },
  { re: /뿌리\s*기업\s*확인/, name: '뿌리기업', verb: '확인' },
  { re: /소재\s*[·ㆍ.]?\s*부품\s*(?:·\s*장비\s*)?전문\s*기업/, name: '소재부품장비 전문기업', verb: '확인' },
  { re: /중소\s*기업\s*(?:\(소상공인\)\s*)?확인서/, name: '중소기업 확인', verb: '확인' },
  { re: /ISO\s*9001/i, name: 'ISO 9001', verb: '인증' },
  { re: /ISO\s*14001/i, name: 'ISO 14001', verb: '인증' },
  { re: /ISO\s*45001/i, name: 'ISO 45001', verb: '인증' },
  { re: /녹색\s*(?:기술|인증)/, name: '녹색인증', verb: '인증' },
  // D-1110 등록증 넷 — '상표등록증 … 지식재산처장' 처럼 기관 이름에도 다른 말이 들어 있어 제목으로만 가른다
  { re: /상\s*표\s*등\s*록\s*증/, name: '상표', verb: '등록' },
  { re: /디\s*자\s*인\s*등\s*록\s*증/, name: '디자인', verb: '등록' },
  { re: /실\s*용\s*신\s*안\s*등\s*록\s*증/, name: '실용신안', verb: '등록' },
  { re: /직\s*접\s*생\s*산\s*확\s*인\s*증\s*명/, name: '직접생산확인', verb: '확인' },
  { re: /특\s*허\s*증/, name: '특허', verb: '등록' },
]

/** 등록번호 앞 두 자리 — 특허 10 · 실용신안 20 · 디자인 30 · 상표 40 · 41 · 45 */
const RIGHT_PREFIX: Record<string, RegExp> = { 특허: /^10-/, 실용신안: /^20-/, 디자인: /^30-/, 상표: /^4[015]-/ }

/** 알려진 발급기관 — 라벨이 없을 때 본문에서 찾는다 */
const ISSUERS = [
  '한국산업기술진흥협회',
  '중소벤처기업부',
  '벤처기업협회',
  '기술보증기금',
  '중소기업기술정보진흥원',
  '한국여성경제인협회',
  '지식재산처',
  '특허청',
  '한국경영혁신중소기업협회',
  '한국산업기술진흥원',
  '산업통상자원부',
]

function firstDate(s: string): string {
  const m = /(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?/.exec(s)
  return m ? (parseKoreanDate(m[0]) ?? '') : ''
}

/** 한 서류에서 인증 하나 — 모르는 서류면 null */
export function parseCertificateDocument(raw: string): ParsedCertificate | null {
  const text = fixDateNoise((raw ?? '').replace(/\r/g, '')) // D-434 스캔 날짜 O · l
  if (text.replace(/\s/g, '').length < 10) return null
  const kind = KINDS.find((k) => k.re.test(text))
  if (!kind) return null

  // 번호 — '인정번호 : 2024123456' · '확인번호 제 20240101-01 호' · '특허 제 10-1234567 호' · '인증번호 KR-QMS-123'
  let number = ''
  // D-373 '사업자등록번호 · 법인등록번호' 는 인증서 번호가 아니다(중소기업 확인서의 확인번호 칸에 사업자번호가 들어갔다)
  const labeled = /(?<!사[ \t]*업[ \t]*자[ \t]*|법[ \t]*인[ \t]*|주[ \t]*민[ \t]*|\([ \t]*법[ \t]*인[ \t]*\)[ \t]*)(?:인정|확인|인증|등록|지정|관리)\s*번\s*호\s*[:：]?\s*(?:제\s*)?([A-Za-z0-9][A-Za-z0-9_/.-]{2,30})/.exec(text)
  if (labeled) number = labeled[1]
  if (!number) {
    const je = /제\s*([0-9][0-9-]{3,20})\s*호/.exec(text)
    if (je) number = je[1]
  }
  number = number.replace(/[.-]+$/, '')

  // 날짜 — 라벨 뒤 날짜 먼저
  let date = ''
  const dl = /(?:인정|확인|인증|등록|지정)\s*(?:일|일자|연월일)\s*[:：]?\s*([^\n]{6,24})/.exec(text)
  if (dl) date = firstDate(dl[1])
  let validUntil = ''
  const vl = /유\s*효\s*기\s*간\s*[:：]?\s*([^\n]{6,60})/.exec(text)
  if (vl) {
    // D-181: '2026년 4월 1일' 의 '일' 까지 잡는다 — 예전에는 '일' 이 빠져 한글 날짜 유효기간을 못 읽었다
    const dates = [...vl[1].matchAll(/(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?/g)].map((m) => parseKoreanDate(m[0]) ?? '').filter(Boolean)
    if (dates.length >= 2) {
      if (!date) date = dates[0]
      validUntil = dates[dates.length - 1]
    } else if (dates.length === 1) validUntil = dates[0]
  }

  // D-1110 등록 권리(특허 · 실용신안 · 디자인 · 상표) — 등록번호만(출원번호의 뒤쪽 조각은 번호가 아니다) · 날짜는 무슨 날인지 아는 것만
  let filed = ''
  const prefix = RIGHT_PREFIX[kind.name]
  if (prefix) {
    // 아직 출원만 한 것(출원서 · 출원번호통지서 · 출원사실증명원)은 등록된 권리가 아니다
    // 등록증에도 '출원서' 라는 말이 나올 수 있다 — 무엇의 증서인지는 먼저 나오는 이름이 말한다
    const head = text.slice(0, 400)
    const applied = head.search(/출\s*원\s*(?:서|번호\s*통지|사실\s*증명)/)
    const granted = head.search(/(?:특\s*허|등\s*록)\s*증(?!\s*수령)|등\s*록\s*원\s*부/)
    if (applied >= 0 && (granted < 0 || applied < granted)) return null
    const tidy = tidyNumbers(text)
    number = rightNumbers(tidy).find((x) => prefix.test(x.no))?.no ?? ''
    date = keepDateOf(tidy, 'reg')
    validUntil = keepDateOf(tidy, 'until')
    filed = keepDateOf(tidy, 'filed')
  }

  // 기관 — 라벨 → 알려진 기관 이름
  let issuer = ''
  const il = /(?:인정|확인|발급|인증|발행)\s*기\s*관\s*[:：]?\s*([가-힣A-Za-z()·\s]{2,30})/.exec(text)
  if (il) issuer = il[1].trim().split(/\s{2,}|\n/)[0].trim()
  // D-449 '벤처기업확인기관장' 처럼 기관 다음 '장'(서명란)만 잡힌 것은 기관 이름이 아니다
  if (issuer.replace(/\s/g, '').length < 2) issuer = ''
  if (!issuer) issuer = ISSUERS.find((n) => text.replace(/\s/g, '').includes(n)) ?? ''

  // D-181: 중소기업 확인서 — 기업 규모(소기업 · 중기업 · 소상공인). 적힌 그대로만, 못 찾으면 비운다
  const size = kind.name === '중소기업 확인' ? smeSizeOf(text) : ''

  if (!number && !date && !issuer) return { name: kind.name, number: '', date: '', validUntil: '', issuer: '', verb: kind.verb, ...(size ? { size } : {}) }
  return { name: kind.name, number, date, validUntil, issuer, verb: kind.verb, ...(size ? { size } : {}), ...(filed ? { filed } : {}) }
}

/**
 * D-181: 중소기업 확인서의 기업 규모 — '기업규모 : 소기업(소상공인)' · '구분 : 중기업' · 제목 '중소기업(소상공인) 확인서'.
 * 라벨 뒤 값을 먼저, 없으면 제목의 '(소상공인)'. 표기는 '소기업(소상공인)' · '소기업' · '중기업' · '소상공인' 넷.
 */
export function smeSizeOf(text: string): string {
  const t = text.replace(/\r/g, '')
  const labeled = /(?:기\s*업\s*규\s*모|규\s*모|구\s*분)\s*[:：]?\s*(소\s*기\s*업\s*\(?\s*소\s*상\s*공\s*인\s*\)?|소\s*상\s*공\s*인|소\s*기\s*업|중\s*기\s*업)/.exec(t)
  const raw = labeled?.[1] ?? (/중\s*소\s*기\s*업\s*\(\s*소\s*상\s*공\s*인\s*\)\s*확\s*인\s*서/.test(t) ? '소상공인' : '')
  const c = raw.replace(/\s+/g, '')
  if (/^소기업\(?소상공인\)?$/.test(c)) return '소기업(소상공인)'
  return c === '소상공인' || c === '소기업' || c === '중기업' ? c : ''
}

/** 회사 기본 정보 한 칸의 값 — '인정번호 2024-1234 · 인정일 2024-03-05 · 한국산업기술진흥협회' */
export function certificateValue(c: ParsedCertificate): string {
  const parts = [
    // D-181: 중소기업 확인서는 규모를 맨 앞에(회사 정보 · 기업인증에서 바로 보이게)
    c.size ?? '',
    c.number ? `${c.verb}번호 ${c.number}` : '',
    c.date ? `${c.verb}일 ${c.date}` : '',
    c.validUntil ? `${c.validUntil}까지` : '',
    c.filed ? `출원일 ${c.filed}` : '',
    c.issuer,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : '있음'
}

/** 증서에서 읽어 넣은 그대로의 값인가 — 사람이 덧붙인 글('담당 이부장')이 있으면 아니다 */
export const isCertificateValue = (value: string): boolean =>
  value.split(' · ').every((x) => /^(?:인정|확인|인증|등록)번호 \S+$|^(?:(?:인정|확인|인증|등록|출원)일 )?\d{4}-\d{2}-\d{2}(?:까지)?$|^(?:소기업\(소상공인\)|소기업|중기업|소상공인)$/.test(x.trim()) || ISSUERS.includes(x.trim()) || /^[가-힣A-Za-z()·]{2,30}(?:협회|기관|진흥원|공단|센터|청|처|인증원|중앙회)$/.test(x.trim()))
