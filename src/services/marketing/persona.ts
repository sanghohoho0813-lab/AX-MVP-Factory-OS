/**
 * SAAS-2 마케팅 · 브랜딩의 '누구 이름으로 쓰나' — 대표 계정은 지금 그대로(미래AI랩 · 김팀장의 경영노트 · 대표 사실 목록),
 * 대표가 아닌 계정(구독 고객 · 팀장)은 그 사람이 설정 › 내 브랜드에 적은 것만.
 *
 *  - 화면 자료(AI 로 가는 [자료] · 규칙 초안 · 기본 채널 기준)와 화면 글(관점 · 추천 이름)이 이 파일 하나를 본다.
 *  - 고객 쪽에서는 대표 이름 · 회사 · 경력 숫자 · 대표 고객 사례를 하나도 쓰지 않는다 — 비어 있으면 [대괄호] 로 비우게 한다
 *    (이름만 바꾸면 대표 경력이 고객 경력처럼 된다).
 *  - 서버(api/_ai/customerMarketing.js)도 한 번 더 거른다 — 옛 화면이 대표 기본값을 보내도 그 줄을 빼고 AI 에 보낸다.
 * AppShell 이 로그인 등급을 보고 setMarketingCustomer 를 정한다(팀장 등급 = 고객 쪽).
 */
import { brandForRequest, type BrandProfile } from '../brandProfile'
import type { ChannelBrief } from './radarStore'

let customer = false

export function setMarketingCustomer(on: boolean) {
  customer = on
}

/** 지금 계정이 고객 쪽인가(대표 계정이면 false) */
export function isMarketingCustomer(): boolean {
  return customer
}

const brandNow = (): BrandProfile | null => (customer ? brandForRequest() : null)

/** 회사 · 채널 이름 — 대표: 미래AI랩 · 고객: 회사 → 이름 → '우리 회사' */
export function ourName(): string {
  if (!customer) return '미래AI랩'
  const b = brandNow()
  return b?.company || b?.name || '우리 회사'
}

/**
 * D-638 단추 이름에 넣을 이 사람 이름 — 고객(팀장 · 구독 고객): 회사 이름 → 이름(14자까지) · 비었으면 빈 글(부른 쪽이 '내 채널').
 * 대표 계정은 빈 글(대표 단추 이름은 그대로 두므로 쓰지 않는다).
 */
export function brandShortName(): string {
  if (!customer) return ''
  const b = brandNow()
  const who = (b?.company || b?.name || '').replace(/\s+/g, ' ').trim()
  return who.length > 14 ? `${who.slice(0, 13)}…` : who
}

/** 화자 이름 — 대표: 김팀장 · 고객: 적은 이름(없으면 빈 글) */
export function speakerName(): string {
  if (!customer) return '김팀장'
  return brandNow()?.name || ''
}

/** 고객 브랜드에서 AI 에 줄 '나는 누구인가' 줄 — 적은 칸만(경력 · 숫자는 '확인된 사실' 칸 그대로) */
export function customerProfileLines(): string[] {
  const b = brandNow()
  const who = b?.company || b?.name || ''
  const lines = [
    who ? `${who}: ${[b?.industry, b?.specialties && `전문 ${b.specialties}`].filter(Boolean).join(' · ') || '컨설팅'}` : '',
    b?.audience ? `시청자 · 고객 = ${b.audience}` : '',
    b?.tone ? `말투: ${b.tone}` : '',
    b?.intro ? `하는 일 · 강점: ${b.intro}` : '',
    b?.facts ? `확인된 사실(이것만 사실로): ${b.facts}` : '',
  ].filter(Boolean)
  return lines.length ? lines : ['채널 주인의 브랜드 설정이 비어 있다 — 이름 · 경력 · 사례 수 · 숫자는 쓰지 말고 [대괄호] 로 비워 둔다(설정 › 내 브랜드에서 채움).']
}

/** 고객 '확인된 사실' 칸 → 줄 목록(· ; 줄바꿈으로 나눔) */
export function customerFacts(): string[] {
  const f = brandNow()?.facts ?? ''
  return f
    .split(/\s*(?:[·;\n]|\s\/\s)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 고객 기본 채널 기준 — 설정 › 내 브랜드에서(비었으면 일반 컨설턴트 채널) */
export function customerBrief(): ChannelBrief {
  const b = brandNow()
  const who = b?.company || b?.name || ''
  const field = b?.industry || '중소기업 대표를 돕는 컨설팅'
  return {
    channel: who ? `${who} 채널 — ${field} 이야기` : `내 채널 — ${field} 이야기`,
    host: b?.name ? `${b.name}${b.company ? `(${b.company})` : ''} — ${b.industry || '컨설턴트'}` : '채널 주인(컨설턴트) — 이름 · 경력은 설정 › 내 브랜드에 적은 것만',
    audience: b?.audience || '중소기업 · 소상공인 대표와 실무자',
    covers: b?.specialties || b?.industry || '정책자금 · 지원금 · 절세 같은 중소기업 대표의 돈 문제',
    avoid: [b?.avoid, '근거 없는 금액 약속 · "꿀팁 · 충격" 같은 상투어 · 남의 영상 제목 · 대사 베끼기'].filter(Boolean).join(' · '),
    tone: b?.tone || '쉬운 말, 과장 없이, 실제 상담에서 본 장면과 숫자로',
    format: '롱폼 10~15분(0~15초 증거 장면 → 결론 먼저 → 번호형 챕터) + 쇼츠 · 릴스 · 스레드로 나눠 쓰기',
    ending: b?.ending || '궁금한 점은 댓글로 남겨 주세요.',
    // D-347 고객은 그 사람 브랜드 설정에 적은 것만 — 대표의 사실 · 사례는 넣지 않는다
    services: b?.specialties || b?.intro || '',
    pains: '',
    bridge: '이번 주 뜨는 주제는 시청자를 데려오는 미끼 — 그 이야기로 끝내지 않고, 내가 실제로 하는 일과 시청자가 바로 써먹을 정보로 잇는다.',
    proof: '',
    principles: '확인된 사실만 쓴다 — 지어낸 숫자 · 후기 · 사례 · 보장 표현은 쓰지 않는다.',
  }
}

/* ------------------------------------------------------------------ */
/* D-555 AX(업무 자동화 시스템 구축)는 대표만 하는 컨설팅                       */
/*   대표가 아닌 계정(팀장 · 구독 고객)의 화면 · 점검 · 태그 · 예시에는 보이지 않는다(대표 계정은 그대로).  */
/*   서버 지시문도 같은 규칙(api/_ai/customerMarketing.js customerNoAx).               */
/* ------------------------------------------------------------------ */

/** 낱말 AX(영문 낱말 안의 AX 는 아님) */
export const AX_WORD = /(?<![A-Za-z])AX(?![A-Za-z])/

/** 이 계정 화면에 AX 를 보이는가 — 대표 계정만 */
export function axShown(): boolean {
  return !customer
}

/** 목록에서 AX 가 들어간 것을 뺀다(대표 계정은 그대로) */
export function withoutAx<T>(items: readonly T[], text: (t: T) => string): T[] {
  return customer ? items.filter((t) => !AX_WORD.test(text(t))) : [...items]
}

/** 화면 글의 AX 칸 → 쉬운 말(고객 쪽만) — 이름표 · 안내 · 예시 글. 남은 AX 는 '업무 자동화' */
const AX_TEXT_SWAPS: ReadonlyArray<[RegExp, string]> = [
  [/\s*#AX(?![A-Za-z])/g, ''],
  [/\(AX\s*—[^)]*\)/g, ''],
  [/MIRAE\s*AX\s*형/g, '실무형'],
  [/우리\s*AX\s*이야기/g, '우리 이야기'],
  [/AX\s*[·/]\s*(?:업무\s*)?자동화/g, '업무 자동화'],
  [/(?:업무\s*)?자동화\s*[·/]\s*AX/g, '업무 자동화'],
  [/AX\s*[·/]\s*AI|AI\s*[·/]\s*AX/g, 'AI'],
  [/AX\s*[·/]\s*MVP/g, 'MVP'],
  [/AX\s*\(MVP\)/g, 'MVP'],
  // 벤처 사업계획서 재료(특허 · AX → 특허 · MVP)
  [/AX\s*분석\s*·\s*MVP/g, 'MVP'],
  [/(특허(?:\s*명세서)?(?:나|\s*·)\s*)AX(?=\s*(?:와|내용))/g, '$1MVP'],
  [/(?<![A-Za-z])AX(?![A-Za-z])/g, '업무 자동화'],
]
export function noAxText(s: string): string {
  if (!customer || !AX_WORD.test(s)) return s
  return AX_TEXT_SWAPS.reduce((t, [re, rep]) => t.replace(re, rep), s).replace(/업무 자동화\s*업무 자동화/g, '업무 자동화')
}

/**
 * 화면 글(이름표 · 안내 · 추천 이유)의 대표 이름 → 고객 쪽 말. 대표 계정은 그대로.
 * 사실 · 경력 문장에는 쓰지 않는다(그런 줄은 고객 쪽에서 아예 빼거나 고객 설정으로 바꾼다).
 */
export function mkText(s: string): string
export function mkText(s: string | undefined): string | undefined
export function mkText(s: string | undefined): string | undefined {
  if (!customer || !s) return s
  const name = ourName()
  return noAxText(s)
    .replace(/김팀장의\s*경영\s*노트/g, '내 채널')
    .replace(/MIRAE\s*가\s*미리/g, '미리')
    .replace(/MIRAE\s*AI\s*LAB\s*의\s*핵심\s*차별화\s*영역/g, '업무 자동화를 회사에 들이는 방법')
    .replace(/MIRAE\s*AI\s*LAB\s*의|MIRAE\s*의|MIRAE\s*가|미래AI랩이/g, (m) => (/의$/.test(m) ? '우리의' : '내가'))
    .replace(/MIRAE\s*AI\s*LAB|MIRAE|미래AI랩/g, name === '우리 회사' ? '우리' : name)
    .replace(/김팀장/g, speakerName() || '[이름]')
    // 카드뉴스는 1차 상품에서 고객에게 보이지 않는다 — 안내 글의 '· 카드뉴스' 도 뺀다
    .replace(/\s*·\s*카드뉴스/g, '')
    .replace(/카드뉴스\s*·\s*/g, '')
}

/** 시험용 */
export function __setMarketingCustomerForTest(on: boolean) {
  customer = on
}
