/**
 * D-1059 사람이 적은 이름을 고객 글에 옮길 때 지나는 한 곳.
 *
 * 업무 · 받을 돈 · 약속 · 신청 사업 · 서류 이름 칸에는 우리끼리 보는 메모가 같이 적힌다('성공보수 (김영업 20%)' ·
 * '2차 미팅 — 깎아 달라고 함' · '명의신탁 주식 회수 (세무사 연결)'). 예전에는 그 이름이 안내 · 보고서 · 세금계산서 품목에 그대로 나갔다.
 *  - 띄어 쓴 줄표(—) 뒤는 메모로 본다
 *  - 괄호는 우리끼리 하는 말이 든 것만 뗀다('벤처인증 (혁신성장유형) · 재무제표(최근 3년)' 은 그대로)
 *  - 문자 알림에 뜨면 곤란한 일(가지급금 · 명의신탁 …)은 이름 없이 말한다(publicName)
 * 화면에 보이는 이름은 바꾸지 않는다 — 고객에게 가는 글에서만.
 */

/** 우리끼리 하는 말 — 나누는 몫 · 깎는 이야기 · 금액 · 소개하고 맡긴 사람 · 고객 흉 */
const INSIDE =
  /%|퍼센트|→|->|\?|수수료|커미션|리베이트|영업(?!신고|허가|등록|장|소재|일)|소개(?!서|자료)|배분|나눔|나누기|떼\s*(?:줌|주|어)|깎|네고|할인|협의|합의|한도|선에서|까지\s*$|\d\s*(?:천|백)?\s*만|\d\s*억|\d{3,}\s*원|연결|동행|세무사|회계사|노무사|변리사|법무사|변호사|담당자?(?!\s*확인서)|대표(?:님)?(?:이|가|은|는|께|한테)|내부|비밀|대외비|메모|주의|까다|깐깐|예민|애매|보류|의견|어려|힘들|불가|가능성|부실|반려|거절|탈락|재도전|의심|몰래|미루|미룸|급하|급함|뒤로|먼저\s*받|못\s*(?:받|냄|함|해)|안\s*(?:됨|돼|될|냄|줌|낸|줘)|미수|체납|연체|압류|소송|분쟁|이혼/

/** 문자 알림에 뜨면 곤란한 일 — 고객 글에서 이름을 부르지 않는다 */
export const PRIVATE_WORK = /가지급금|가수금|승계|상속|증여|지분|주식|배당|퇴직|정관|차명|명의|세무\s*조사|경정|체납|압류|소송|분쟁|회생|파산|구조\s*조정|해고|이혼/

/** 줄표 뒤가 이름의 일부인 꼴('… 사업 - 2차 · … — 일반형') */
const KEEP_TAIL = /^(?:제?\s*\d+\s*(?:차|기|회|분기)|\S{1,8}형|(?:19|20)\d{2}년?\S{0,6})$/

/** 고객 글에 쓰는 이름 — 메모를 뗀다. 남는 것이 없으면 '' */
export function sayName(raw: string | null | undefined): string {
  let s = (raw ?? '').replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 4; i += 1) {
    const next = s.replace(/\s*[([]([^()[\]]*)[)\]]/g, (all, inside: string) => (/\s[—–-]\s|—/.test(inside) || INSIDE.test(inside) || PRIVATE_WORK.test(inside) ? '' : all))
    if (next === s) break
    s = next
  }
  const cut = /^(.*?)\s+[—–-]{1,2}\s+(.+)$/.exec(s) ?? /^(.*?)\s*[—–]\s*(.+)$/.exec(s)
  if (cut) s = KEEP_TAIL.test(cut[2].trim()) ? s : cut[1]
  // 괄호를 닫지 않은 메모('잔금 (영업자')
  s = s.replace(/\s*[([]([^()[\]]*)$/, (all, inside: string) => (INSIDE.test(inside) ? '' : all))
  // '잔금 · 영업자 20% 별도' — 뒤에 이어 적은 메모
  const parts = s.split(/\s+[·/]\s+|,\s+/)
  if (parts.length > 1) {
    const at = parts.findIndex((x, i) => i > 0 && INSIDE.test(x))
    if (at > 0) s = s.slice(0, s.indexOf(parts[at], parts[0].length)).replace(/[\s·/,]+$/, '')
  }
  return s.replace(/\s{2,}/g, ' ').trim()
}

/** 도구 결과의 이름 — '창업감면 판정 · 세액공제 예상' 은 우리 화면 말이라 '창업감면 · 세액공제' 까지만 */
export const toolSayName = (title: string): string => sayName(title).replace(/\s*(?:회차\s*일정|명부\s*진단|진단|판정|예상|계산|결과|설계|분석|현황)\s*$/, '').trim() || '자료'

/** 안내 · 부탁 글에서 부르는 일 이름 — 곤란한 일이면 ''(부르는 쪽이 '맡겨 주신 일' 로) */
export function publicName(raw: string | null | undefined): string {
  const s = sayName(raw)
  return PRIVATE_WORK.test(s) ? '' : s
}

/** 사람이 적은 조건 글('제품 인증이 나오면 — 안 주면 말하기') — 우리끼리 하는 말이 섞였으면 ''(쓰지 않는다) */
export function sayTerms(raw: string | null | undefined): string {
  const s = sayName(raw)
  return INSIDE.test(s) ? '' : s
}

/** 켠 채 넣어도 되는 이름인가 — 곤란한 일 · 우리끼리 하는 말이 섞인 이름은 꺼 둔 채 */
export const sayable = (name: string): boolean => publicName(name) !== '' && sayTerms(name) !== ''

/* ------------------------------------------------------------------ */
/* 약속                                                                 */
/* ------------------------------------------------------------------ */

const MEET = '미팅|상담|방문|만남|브리핑|설명회|회의|면담|실사|제안'
/** 고객 없이 하는 만남 — 약속 안내를 보내지 않는다(기관 실사 · 은행 상담은 고객이 함께하는 날이 많아 그대로 알린다) */
const OTHERS_MEET = new RegExp(
  `(?:내부|사내|자체|우리\\s*팀|팀|직원|세무사|회계사|노무사|변리사|법무사|변호사|관세사|감정평가사|영업자|파트너|협력사|협력\\s*업체)(?:님|들)?\\s*(?:와|과|이?랑|하고|방문\\s*)?\\s*(?:${MEET}|통화)`,
)
/** 같이 가는 사람 · 우리끼리 부르는 이름 */
const TOGETHER = /동행|동석|함께|같이|배석/

/** 고객 없이 하는 만남인가('세무사 미팅 · 팀 회의') */
export const isOthersMeet = (raw: string): boolean => {
  const s = sayName(raw)
  return !TOGETHER.test(s) && OTHERS_MEET.test(s)
}

/** 약속 이름 뒤 괄호에 남겨도 되는 것 — 어디서 · 어떻게 만나는지 · 몇 차인지. 나머지 괄호는 모두 메모로 본다('미팅 (사모님 반대)') */
const APPT_KEEP = /^(?:\d+\s*차|본사|공장|사무실|사업장|현장|매장|지점|온라인|화상|대면|비대면|줌|zoom|카페|회의실)$/i
/** 마지막 만남 말까지만 — 그 뒤에 이어 적은 것은 내 할 일이나 메모다('미팅, 계약 꼭 받기 · 방문 계약서 들고') */
const TO_MEET = new RegExp(`^(.*(?:${MEET})(?:\\s*\\d+\\s*차)?(?:\\s*[([][^()[\\]]*[)\\]])?)`)

/** 고객에게 말하는 약속 이름 — 메모 · 곤란한 일 · 길게 적은 글이면 '2차 미팅' 처럼 만남 이름만 */
export function apptSayName(raw: string): string {
  const bare = sayName(raw).replace(/\s*[([]([^()[\]]*)(?:[)\]]|$)/g, (all, inside: string) => (APPT_KEEP.test(inside.trim()) ? all : ''))
  const s = (TO_MEET.exec(bare)?.[1] ?? bare)
    // 우리끼리 부르는 약속 이름('클로징 미팅 · 제안 방문')
    .replace(/(^|[\s·])(?:클로징|제안|계약|추가|영업|세일즈|설득)\s*(?=미팅|방문|상담|면담|회의)/g, '$1')
    .trim()
  if (s && s.length <= 20 && !INSIDE.test(s) && !PRIVATE_WORK.test(s) && !TOGETHER.test(s)) return s
  const m = new RegExp(`((?:\\d+\\s*차|첫|온라인|화상|대면|현장|공장|본사|사무실)\\s*)?(${MEET})`).exec(s)
  return m ? `${(m[1] ?? '').trim()} ${m[2]}`.trim() : '약속'
}
