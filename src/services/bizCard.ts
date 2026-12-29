/**
 * D-1037 명함 읽기 — 명함 사진에서 읽은 글 · 메일 서명 · 휴대폰 연락처(.vcf) → 회사 · 이름 · 직함 · 휴대폰 · 이메일 · 주소.
 *
 *  - 또렷한 것만 칸에 넣는다. 자리가 모자란 번호 · 깨진 주소 · 이름인지 모를 낱말은 비워 두고 사람이 사진을 보고 적는다(틀리게 적느니 비워 둔다).
 *  - 팩스 번호는 전화 칸에 넣지 않는다 · 사업자등록번호는 검증 숫자가 맞을 때만.
 *  - 규칙으로 읽는다(AI 아님 · 밖으로 보내지 않는다). 읽기를 고치면 명함 표(__tests__/cardCases.ts)에 그 명함을 먼저 적는다.
 */
import { CORP_RE, PHONE_RE } from './clientBulkHead'
import { tidyBizNo, tidyEmail, tidyPhone } from './clientBulkPaste'
import { companyKey } from './clientMatch'
import { bizNoChecksumOk } from './bizNoRead'
import { ROLE, TITLES } from './customerWho'

export interface CardRead {
  company: string
  name: string
  title: string
  /** 휴대폰 */
  mobile: string
  /** 회사 전화 */
  tel: string
  email: string
  address: string
  bizNo: string
}
export type CardField = keyof CardRead
export const CARD_FIELDS: readonly CardField[] = ['company', 'name', 'title', 'mobile', 'tel', 'email', 'address', 'bizNo']
export const CARD_LABEL: Record<CardField, string> = { company: '회사 이름', name: '이름', title: '직함', mobile: '휴대폰', tel: '회사 전화', email: '이메일', address: '주소', bizNo: '사업자등록번호' }
export const EMPTY_CARD: CardRead = { company: '', name: '', title: '', mobile: '', tel: '', email: '', address: '', bizNo: '' }

/* ------------------------------------------------------------------ */
/* 번호 · 메일                                                           */
/* ------------------------------------------------------------------ */

const NUM_SRC = /(?:\+\s?82[\s.)-]*(?:\(0\))?\s?|\(?0)\d{1,2}\)?[\s.)\-~]{0,3}\d{3,4}[\s.\-~]{0,3}\d{4}(?!\d)|(?<![\d-])1[5-9]\d{2}[\s.-]\d{4}(?![\d-])/.source
/** 'g' 를 단 정규식을 돌려 쓰면 앞서 찾은 자리부터 찾는다 — 쓸 때마다 새로 */
const nums = () => new RegExp(NUM_SRC, 'g')
const hasNum = (l: string): boolean => new RegExp(NUM_SRC).test(l)
const FAX = /(?:^|[^A-Za-z가-힣])(?:f\s?a?\s?x?|팩\s*스|전송)\s*[.:)\]]*\s*$/i

/** 010-1234-5678 꼴로 — 전화번호 모양이 아니면(자리가 모자람) '' */
function numberOf(raw: string): string {
  const intl = /^\+/.test(raw)
  const d = raw.replace(/\D/g, '')
  const local = intl ? `0${d.replace(/^82/, '').replace(/^0/, '')}` : d
  return PHONE_RE.test(local) || /^1[5-9]\d{6}$/.test(local) ? dashed(tidyPhone(local)) : ''
}
const dashed = (v: string): string => {
  const d = v.replace(/\D/g, '')
  if (!d) return ''
  if (/^1[5-9]\d{6}$/.test(d)) return `${d.slice(0, 4)}-${d.slice(4)}`
  return d.startsWith('02') ? `02-${d.slice(2, -4)}-${d.slice(-4)}` : `${d.slice(0, 3)}-${d.slice(3, -4)}-${d.slice(-4)}`
}

export function phonesIn(text: string): { mobiles: string[]; tels: string[] } {
  const mobiles: string[] = []
  const tels: string[] = []
  for (const line of text.split('\n'))
    for (const m of line.matchAll(nums())) {
      if (FAX.test(line.slice(0, m.index))) continue
      const n = numberOf(m[0])
      if (!n) continue
      const to = /^01/.test(n) ? mobiles : tels
      if (!to.includes(n)) to.push(n)
    }
  return { mobiles, tels }
}

const MAIL = /[A-Za-z0-9][\w.+-]*\s?@\s?[A-Za-z0-9][\w-]*(?:\s?\.\s?[A-Za-z0-9-]{2,})+/g
export const mailsIn = (text: string): string[] => [...new Set([...text.matchAll(MAIL)].map((m) => tidyEmail(m[0].replace(/\s/g, ''))).filter(Boolean))]

/* ------------------------------------------------------------------ */
/* 글 한 줄씩                                                            */
/* ------------------------------------------------------------------ */

/** '김 한 솔 · 세 훈 산 업' — 글자 사이를 벌려 찍은 줄을 붙인다(한 글자씩일 때만) */
const closeUp = (line: string): string => line.replace(/(?<![가-힣])[가-힣](?:\s{1,3}[가-힣]){1,7}(?![가-힣])/g, (m) => (/^(?:[가-힣]\s+)+[가-힣]$/.test(m) ? m.replace(/\s+/g, '') : m))

const TITLE = new RegExp(TITLES)
const QUALI = '(?:공인\\s?)?(?:회계사|노무사|중개사)|세무사|법무사|변호사|변리사|관세사|행정사|건축사|기술사|감정평가사'
/** 회사 이름 뒤에 이어 적은 직함 */
const TITLE_AFTER = new RegExp(`(?<=\\S)[\\s/|·ㆍ,]+(?:${QUALI}|${ROLE})(?![가-힣])`)
const TITLE_ALL = new RegExp(`(?:${QUALI}|${TITLES})`)
const SURNAME = /^(?:남궁|황보|제갈|사공|선우|서문|독고|동방|[김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반라왕금옥육인맹제모탁국어은편용예경봉사부가복태목형피두감호음빈동온시범좌팽승간상갈단견당])/
/** 이름처럼 생겼지만 이름이 아닌 줄 — 부서 · 업종 · 주소 · 칸 이름 */
const NOT_NAME = /(?:부|팀|과|처|본부|센터|지점|지사|사업|산업|상사|건설|전자|테크|정밀|푸드|식품|기업|회사|법인|조합|협회|학회|재단|공장|본사|주소|전화|팩스|휴대폰|이메일|홈페이지|직통|대표|이사|사장|부장|과장|차장|대리|실장|팀장|소장|원장|전문|납품|시공|제조|판매|유통|도매|소매|컨설팅|디자인|에너지|시스템|솔루션|읍|면|길|층|시|군)$/
/** 혼자 적혔을 때는 동네 · 부서 이름일 수도 있는 끝 글자 — 이름으로 넣되 맞춰 보게 */
const SOFT_END = /(?:동|로|리|구|실|국)$/
/** '영업 이사 · 공인 회계사 · 공동 대표' 의 앞 낱말 */
const NOT_PERSON = /^(?:공인|공동|각자|단독|세무|법무|노무|회계|감정|기술|건축|행정|관세|변리|영업|경영|총괄|전략|기획|관리|연구|마케팅|홍보|재무|인사|총무|생산|품질|구매|물류|해외|개발|지원|사업|교육|수석|책임|선임|전임|상임|비상임|부|정|주임|대외|협력|안전|현장|시설|공무|설계|시공|감리|디자인|신규|전기|기계|통신|소방|토목|.{1,3}학)$/
const IS_TITLE = new RegExp(`^(?:${ROLE})$`)
const isName = (v: string): boolean => /^[가-힣]{2,4}$/.test(v) && !NOT_PERSON.test(v) && !IS_TITLE.test(v) && (v.length < 4 || /^(?:남궁|황보|제갈|사공|선우|서문|독고|동방)/.test(v)) && SURNAME.test(v) && !NOT_NAME.test(v) && !CORP_RE.test(v)

const REGION = /(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청?[북남]|충북|충남|전라?[북남]|전북|전남|경상?[북남]|경북|경남|제주)(?:특별자치시|특별자치도|특별시|광역시|도|시)?\s/
/** 깨진 글자가 섞인 주소는 넣지 않는다 */
const BROKEN = /[=©®{}~|\\<>[\]]|(?<![A-Za-z])[a-z]{1,2}(?![A-Za-z])/
function addressIn(lines: readonly string[]): string {
  for (let i = 0; i < lines.length; i++) {
    const at = REGION.exec(`${lines[i]} `)
    if (!at) continue
    // 주소 앞에는 칸 이름 · 우편번호만 — '서울 본사 영업부 김한솔' 같은 줄은 아니다
    if (!/^[\s(]*(?:(?:본사|공장|지사|주소|사무실|사업장|소재지|A|Add(?:ress)?|HQ|Office)\s*[.:)\]]*\s*)?(?:\(?\d{5}\)?|\(?우\)?\s?\d{5})?[\s,)]*$/i.test(lines[i].slice(0, at.index))) continue
    const cut = (l: string) => l.split(/\s[|ㅣ]\s?|\s(?:T|F|M|H\.?P|TEL|FAX|전화|팩스|대표번호|사업자)\s*[.:]?\s*(?=\(?[\d+])/i)[0].replace(nums(), '').trim()
    let one = cut(lines[i].slice(at.index))
    const next = lines[i + 1] ?? ''
    // 다음 줄로 넘어간 주소 — 번지 · 층 · 호만 이어 붙인다
    if (!/\d/.test(one) || /[,(]$/.test(one)) {
      if (next && !hasNum(next) && !/@|www|http/i.test(next) && /^[\d가-힣(]/.test(next) && /\d/.test(next)) one = `${one} ${cut(next)}`
    } else if (/^(?:\(?[가-힣0-9\s,-]{1,20}\)?\s*)?\d{1,4}\s*(?:층|호|동\s\d+호)\)?$/.test(next.trim())) one = `${one} ${next.trim()}`
    one = one.replace(/\s+/g, ' ').replace(/[\s,·(]+$/, '')
    if (/(?:로|길|동|읍|면|리|가|단지|번지)\s*\d/.test(one) && !BROKEN.test(one) && one.length <= 80) return one
  }
  return ''
}

/** 회사 이름 앞뒤의 표시 — 글자 인식은 ㈜ 를 '@ · (' 로 읽는다 */
const MARK = /^\s*(?:[@®©€¢]|\((?=[가-힣]{2,}[^)]*$))\s*/
function tidyCompany(raw: string): string {
  return raw
    .replace(MARK, '㈜')
    .replace(/\s*\(\s*주\s*\)\s*/g, (_m, at: number) => (at === 0 ? '㈜' : '㈜ '))
    .replace(/^[\s·ㆍ|:\-–—.,*•]+|[\s·ㆍ|:\-–—.,*•]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
const CORP_MARK = /\(\s*주\s*\)|㈜|주식회사|유한회사|\(\s*유\s*\)|(?:세무|회계|노무|법무|특허|영농조합|농업회사)\s?법인/
/** 회사 이름 끝에 흔한 말 — 명함은 엑셀 목록보다 가게 · 작은 회사가 많다 */
const CORP_TAIL = /(?:상사|산업|산업개발|테크|텍|기업|전자|전기|건설|건축|물산|컴퍼니|컨설팅|조합|농원|식품|푸드|상회|엔지니어링|시스템|솔루션|정밀|금속|기계|에너지|환경|디자인|디자인랩|스튜디오|미디어|에듀|학원|병원|의원|약국|한의원|치과|카페|베이커리|무역|유통|물류|운수|로지스|바이오|제약|화학|섬유|패션|광고|기획|인쇄|출판|연구소|랩|팜|팩토리|코리아|그룹|홀딩스|파트너스|사무소|공방|목재|철강|설비|조경|중공업|자동차|모터스|네트웍스|소프트|이노베이션|인터내셔널|글로벌|케어|하우징|인테리어|공업|공업사|제작소|상점|마트|은행|증권|보험|캐피탈)$/

function companyIn(lines: readonly string[], name: string, domain: string): { company: string; sure: boolean } {
  const busy = (l: string) => /@|www\.|https?:/i.test(l.replace(MARK, '')) || hasNum(l) || REGION.test(`${l} `)
  const cands: { v: string; score: number }[] = []
  lines.forEach((raw, i) => {
    if (busy(raw)) return
    // 직함 · 이름이 같은 줄에 있으면 그 앞까지만 — '한솔테크 대표이사 김한솔'
    let line = raw
    if (name && line.includes(name)) line = line.slice(0, line.indexOf(name))
    const t = TITLE_AFTER.exec(line)
    if (t) line = line.slice(0, t.index)
    const v = tidyCompany(line)
    const key = companyKey(v)
    if (key.length < 2 || v.length > 30) return
    if (isName(key) && !CORP_MARK.test(v)) return
    const many = /[·ㆍ/,|]/.test(v) || v.split(' ').length > 4
    const hangul = (v.match(/[가-힣]/g) ?? []).length
    let score = 0
    if (CORP_MARK.test(v)) score += 100
    if (CORP_TAIL.test(key)) score += 40
    if (many) score -= 45
    if (/(?:전문|납품|시공|제조업|공사업|서비스업|가공|제작|판매|도매|상담|환영|문의)$/.test(key)) score -= 50
    if (new RegExp(`^(?:${QUALI}|${TITLES})$`).test(key) || /^(?:.{0,6}(?:부|팀|과|본부|사업부))$/.test(key)) return
    // 영문 로고 — 메일 주소와 닿아 있으면 회사 이름일 수 있다(한글 이름이 없을 때만 쓴다)
    if (hangul === 0) {
      const flat = key.replace(/[^a-z0-9]/g, '')
      if (flat.length < 3 || !domain || !(domain.startsWith(flat.slice(0, 4)) || flat.startsWith(domain.slice(0, 4)))) return
      score = 10
    } else if (hangul < 2 || /[^가-힣A-Za-z0-9㈜()&.\s-]/.test(v)) return
    else if (score === 0) score = v.split(' ').length <= 2 && key.length <= 12 ? 15 : 0
    if (score > 0) cands.push({ v, score: score - i * 0.5 })
  })
  const best = cands.sort((a, b) => b.score - a.score)[0]
  return best ? { company: best.v, sure: best.score >= 30 } : { company: '', sure: false }
}

function personIn(lines: readonly string[]): { name: string; title: string; sure: boolean } {
  const titled = new RegExp(`(?<![가-힣])([가-힣]{2,4})\\s*(?:[/|,·ㆍ(]\\s*)?((?:공인\\s?)?${ROLE})(?![가-힣])`)
  const fronted = new RegExp(`(?<![가-힣])((?:공인\\s?)?${ROLE})(?:\\s*[/|]\\s*[A-Za-z0-9.& ]{2,20})?\\s*[/|:·ㆍ]?\\s*([가-힣]{2,4})(?![가-힣])`)
  const titleOf = (l: string): string => {
    if (/@|\d{4}|(?:니다|세요)[.!~\s]*$/.test(l)) return ''
    // '(주)다움솔루션 | 대표이사' — 회사 이름 뒤에 갈라 적은 직함
    if (CORP_MARK.test(l)) return /[|/·ㆍ,]\s*([가-힣]{2,8})\s*$/.exec(l)?.[1].replace(/\s/g, '').match(IS_TITLE)?.[0] ?? ''
    const m = TITLE_ALL.exec(l)
    return m && l.replace(/[^가-힣]/g, '').length <= 14 && !/담당|선생|기사|프로/.test(m[0]) ? m[0].replace(/\s/g, '') : ''
  }
  for (const l of lines) {
    if (/@|www\./i.test(l)) continue
    const a = titled.exec(l)
    if (a && isName(a[1])) return { name: a[1], title: a[2], sure: true }
    const b = fronted.exec(l)
    if (b && isName(b[2])) return { name: b[2], title: b[1], sure: true }
  }
  // 이름만 적힌 줄(뒤에 영문 이름 · 깨진 글자가 붙어도) — 세 글자 이름을 먼저
  const alone = lines
    .map((l, i) => ({ i, name: /^[\s"'·|]*([가-힣]{2,4})(?=\s*$|\s+[^가-힣]*$|\s*[/|(,]\s*[^가-힣]*$)/.exec(l)?.[1] ?? '' }))
    .filter((x) => isName(x.name) && !/@|www\.|\d{3}/.test(lines[x.i]))
  const pick = alone.find((x) => x.name.length === 3) ?? alone.find((x) => x.name.length === 4)
  if (pick) {
    const near = [lines[pick.i], lines[pick.i - 1] ?? '', lines[pick.i + 1] ?? '', lines[pick.i - 2] ?? '', lines[pick.i - 3] ?? ''].map(titleOf).find(Boolean) ?? ''
    return { name: pick.name, title: near, sure: !SOFT_END.test(pick.name) && alone.filter((x) => x.name.length === pick.name.length && x.name !== pick.name).length === 0 }
  }
  return { name: '', title: '', sure: false }
}

export interface CardGuess {
  card: CardRead
  /** 또렷하지 않은 칸 — '사진과 맞춰 봐 주세요' */
  unsure: CardField[]
  /** 휴대폰 번호가 둘 이상 — 한 장에 명함이 여러 장일 수 있다 */
  many: boolean
}

/** '이다움 드림 · 한솔테크 김한솔 대표입니다' 의 끝말 */
const SIGN_OFF = /(?:\s+(?:드림|올림|배상)|(?<=[가-힣]{2})입니다)[.!~\s]*$/
const linesOf = (text: string): string[] => text.split(/\r?\n/).map((l) => closeUp(l.replace(/[\t\u00a0]+/g, ' ').trim().replace(SIGN_OFF, ''))).filter(Boolean)

/** 명함 · 메일 서명 글 → 칸. extra = 같은 사진을 다른 방법으로 한 번 더 읽은 글(빈 칸만 채운다) */
export function readCard(text: string, extra = ''): CardGuess {
  const one = readOnce(text)
  if (!extra) return one
  const two = readOnce(extra)
  const card = { ...one.card }
  const unsure = new Set(one.unsure)
  for (const f of CARD_FIELDS) {
    const a = card[f]
    const b = two.card[f]
    if (!b || a === b) continue
    if (!a) {
      card[f] = b
      // 두 번 가운데 한 번만 읽힌 번호 · 메일은 맞춰 보게
      if (two.unsure.includes(f) || f === 'mobile' || f === 'email') unsure.add(f)
    } else if (f === 'company' && companyKey(b).endsWith(companyKey(a))) {
      // 앞 글자가 떨어져 나간 이름('개발㈜' ↔ '세훈산업개발㈜')
      card[f] = b
      if (two.unsure.includes(f)) unsure.add(f)
      else unsure.delete(f)
    } else if ((f === 'company' || f === 'name') && unsure.has(f) && !two.unsure.includes(f)) {
      // 첫 번째는 '이름 같은 낱말', 두 번째는 또렷한 이름
      card[f] = b
      unsure.delete(f)
    } else if (f === 'mobile' || f === 'email' || f === 'tel') unsure.add(f)
    else if (f === 'address') {
      // 두 번 읽은 주소가 다르면 덜 잘린 쪽 — 맞춰 보게
      if (b.length > a.length) card[f] = b
      unsure.add(f)
    } else if (f === 'name') unsure.add(f)
  }
  if (!one.card.title && two.card.title && two.card.name === card.name) card.title = two.card.title
  return { card, unsure: CARD_FIELDS.filter((f) => card[f] && unsure.has(f)), many: one.many || two.many }
}

function readOnce(text: string): CardGuess {
  const lines = linesOf(text)
  const joined = lines.join('\n')
  const { mobiles, tels } = phonesIn(joined)
  const mails = mailsIn(joined)
  const domain = (mails[0] ?? '').split('@')[1]?.replace(/^(?:naver|gmail|daum|hanmail|nate|kakao|outlook|icloud|hotmail|yahoo)\..*$/, '').split('.')[0] ?? ''
  const who = personIn(lines)
  const { company, sure } = companyIn(lines, who.name, domain)
  const bizNo = [...joined.matchAll(/(?<![\d-])\d{3}[-\s]\d{2}[-\s]\d{5}(?!\d)/g)].map((m) => tidyBizNo(m[0])).find((n) => n && bizNoChecksumOk(n)) ?? ''
  const unsure: CardField[] = []
  if (company && !sure) unsure.push('company')
  if (who.name && !who.sure) unsure.push('name')
  // '이름 kim@…' 처럼 앞에 다른 영문이 붙어 있으면 메일이 잘렸을 수 있다('garam jung@…')
  if (mails[0]) {
    const before = joined.slice(0, joined.replace(/\s?@\s?/g, '@').indexOf(mails[0])).split('\n').pop() ?? ''
    if (/(?<![A-Za-z])(?!(?:e-?mail|mail|e|m|email)\s*[.:]?\s*$)[a-z][a-z0-9]*[.\s]$/i.test(before) || mails.length > 1) unsure.push('email')
  }
  if (mobiles.length > 1) unsure.push('mobile')
  return { card: { company, name: who.name, title: who.title, mobile: mobiles[0] ?? '', tel: tels[0] ?? '', email: mails[0] ?? '', address: addressIn(lines), bizNo }, unsure, many: mobiles.length > 1 }
}

/** 붙여 넣은 글이 연락처인가 — 이름 · 번호 · 메일 · 또렷한 회사 이름 가운데 하나는 있어야 한다('안녕하세요' 는 회사 이름이 아니다) */
export const isContact = (g: CardGuess): boolean => !!(g.card.name || g.card.mobile || g.card.tel || g.card.email || (g.card.company && !g.unsure.includes('company')))

/** 아무것도 못 읽은 명함인가 */
export const isBlankCard = (c: CardRead): boolean => !c.company && !c.name && !c.mobile && !c.email

/* ------------------------------------------------------------------ */
/* 휴대폰 연락처(.vcf)                                                   */
/* ------------------------------------------------------------------ */

const qp = (v: string): string => {
  const bytes: number[] = []
  for (let i = 0; i < v.length; i++) {
    const hex = /^=([0-9A-Fa-f]{2})/.exec(v.slice(i, i + 3))
    if (hex) {
      bytes.push(parseInt(hex[1], 16))
      i += 2
    } else bytes.push(...new TextEncoder().encode(v[i]))
  }
  return new TextDecoder().decode(new Uint8Array(bytes))
}

/** 휴대폰에서 [연락처 공유] 로 받은 파일 — 한 파일에 여러 명 */
export function readVcf(text: string): CardRead[] {
  // 긴 줄은 다음 줄로 넘어간다 — 빈칸으로 시작하는 줄 · '=' 로 끝난 줄
  const flat = text.replace(/=\r?\n/g, '').replace(/\r?\n[ \t]/g, '')
  return flat
    .split(/BEGIN:VCARD/i)
    .slice(1)
    .map((block) => {
      const card = { ...EMPTY_CARD }
      let first = ''
      for (const line of block.split(/\r?\n/)) {
        const m = /^(?:[\w-]+\.)?([A-Za-z-]+)((?:;[^:]*)?):(.*)$/.exec(line)
        if (!m) continue
        const key = m[1].toUpperCase()
        const raw = /QUOTED-PRINTABLE/i.test(m[2]) ? qp(m[3]) : m[3]
        const parts = raw.split(/(?<!\\);/).map((p) => p.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').trim())
        const v = parts.filter(Boolean).join(' ').trim()
        if (!v) continue
        if (key === 'FN') card.name = v
        else if (key === 'N') first = [parts[0], parts[1]].filter(Boolean).join(/^[가-힣]/.test(v) ? '' : ' ')
        else if (key === 'ORG') card.company ||= parts[0]
        else if (key === 'TITLE') card.title ||= v
        else if (key === 'EMAIL') card.email ||= tidyEmail(v)
        else if (key === 'ADR') card.address ||= [parts[5], parts[3], parts[4]].some(Boolean) ? [parts[4], parts[3], parts[2], parts[1]].filter(Boolean).join(' ').trim() : v
        else if (key === 'TEL' && !/FAX/i.test(m[2])) {
          const n = numberOf(v.replace(/^tel:/i, ''))
          if (/^01/.test(n)) card.mobile ||= n
          else if (n) card.tel ||= n
        }
      }
      card.name ||= first
      // '한솔테크 김한솔 대표' 처럼 이름 칸에 회사까지 적은 연락처
      const who = personIn([closeUp(card.name)])
      if (who.name && who.name !== card.name.replace(/\s/g, '')) {
        const rest = tidyCompany(card.name.replace(who.name, ' ').replace(new RegExp(`(?:${TITLES})님?(?=\\s|$)`, 'g'), ' ').replace(/[()/,]/g, ' '))
        if (!card.company && companyKey(rest).length >= 2) card.company = rest
        card.title ||= who.title
        card.name = who.name
      } else if (who.name) card.name = who.name
      return card
    })
    .filter((c) => !isBlankCard(c))
}

/* ------------------------------------------------------------------ */
/* 여러 장                                                               */
/* ------------------------------------------------------------------ */

/** 같은 명함의 앞 · 뒷면(휴대폰 또는 이메일이 같다) */
export const sameCard = (a: CardRead, b: CardRead): boolean => (!!a.mobile && a.mobile === b.mobile) || (!!a.email && a.email.toLowerCase() === b.email.toLowerCase())

/** 앞면에 없는 칸만 뒷면에서 */
export function mergeCards(a: CardRead, b: CardRead): CardRead {
  const out = { ...a }
  for (const f of CARD_FIELDS) if (!out[f]) out[f] = b[f]
  // 앞면이 영문이면 뒷면의 한글 이름으로
  if (/^[A-Za-z .&-]+$/.test(a.company) && /[가-힣]/.test(b.company)) out.company = b.company
  return out
}

/** 업체 이름 — 회사 이름이 없으면 사람 이름으로 */
export const cardTitle = (c: CardRead): string => c.company.trim() || c.name.trim()
/** 대표인 명함인가 */
export const isBossCard = (c: CardRead): boolean => /^(?:대표|대표이사|대표자|사장|회장|CEO)$/i.test(c.title.trim()) && TITLE.test(c.title)
