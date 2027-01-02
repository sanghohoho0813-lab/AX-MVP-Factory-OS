/**
 * D-1120 이름을 가린 글 — 회사를 알아볼 글자(회사 이름 · 사람 이름 · 번호 · 메일 · 누리집 · 주소)를 사람이 적은 글에서 걷어 낸다.
 *
 * 사람은 이름 칸에 '대표 김한솔 · 김한솔(대표) 010-…' 처럼 적고, 글에는 '한솔이 · 박과장 · (043)222-3333' 처럼 적는다. 그 꼴을 모두 본다.
 * 규칙은 다 걸러 낸다고 말하지 못한다 — 창이 '보내기 전에 한 번 더 봐 주세요' 를 늘 같이 보인다.
 * 이름이 흔한 낱말과 같으면(디자인 · 특허 · 이동) 멀쩡한 글이 깨지므로 (주) · 직함이 붙은 것만 걷는다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { CORP_WORDS, GENERIC_NAMES, NOT_A_NAME, PERSON_TITLES, companyCore } from './marketing/clientCase'

export type BlindSource = Pick<ClientOpsRecord, 'companyName' | 'representativeName' | 'contactName'> & Partial<Pick<ClientOpsRecord, 'businessNumber' | 'corporateNumber' | 'contactPhone' | 'companyPhone' | 'businessAddress'>>

const quote = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** 이름 뒤에 붙는 조사 · 말 — 이름과 함께 걷는다('한솔에서 만든' → '만든') */
const JOSA = '(?:이라는|이라고|입니다|이에요|예요|이고요|이고|인데요|인데|이며|이신|으로부터|이한테|이가|이는|이도|이랑|라는|에서는|에서|에게서|에게|한테|께서|까지|부터|으로|이랑|하고|처럼|보다|사|측|쪽|네|의|이|가|은|는|을|를|와|과|도|만|에|께|로|랑)'
const END = '(?![가-힣A-Za-z0-9])'
const START = '(?<![가-힣A-Za-z0-9])'
/** 흔한 낱말이라 이것만으로는 이름이라고 하지 않는다 */
const COMMON = new Set([
  ...GENERIC_NAMES,
  ...'특허 상표 실용 출원 등록 인증 벤처 연구 연구소 기술 창업 절세 세무 노무 고용 고용지원 지원 정책 자금 정책자금 기업 한국 대한 서울 스마트 글로벌 플랫폼 에너지 환경 바이오 푸드 케어 헬스 인공지능 이동식 자동 자동차 기계 정밀 금속 화학 전기 소재 부품 장비 로봇 물류 운수 교육 학원 병원 의원 카페 식당 미용 패션 뷰티 농업 수산 축산 조경 인테리어 반도체 소프트 소프트웨어 네트웍스 네트워크 미디어 콘텐츠 이노베이션 파트너스 홀딩스 그룹'.split(' '),
])
/** 두 글자 이름 가운데 흔한 낱말 — 직함이 붙었을 때만 사람 이름으로 본다 */
const COMMON_TWO = new Set(
  '정수 수정 지수 기준 이미지 나무 도안 시공 주성 성분 유효 전용 겸용 결합 고정 고안 고용 고객 고지 공개 공고 공구 공급 공사 공인 공장 공정 공제 구매 구분 구상 구성 구조 구축 국내 국제 금속 금액 금형 기계 기관 기구 기능 기본 기술 기업 기타 기획 남은 노무 도면 도로 류별 마감 명의 명세 모델 모듈 모양 목적 문구 문서 문의 방법 방수 방식 방지 배관 배기 배달 배당 배송 배터 변경 보정 사용 사출 상담 상표 상품 서류 서명 서식 선행 설계 설명 설비 설정 성능 소개 소방 소재 손질 송풍 송장 신고 신규 신청 안내 안전 안정 양식 양산 여부 연결 연구 연료 연차 염색 오염 온도 용기 용접 우선 우대 원단 원료 유리 유통 유형 육성 이동 이미 이상 이송 이용 이전 이중 이후 인쇄 인증 임대 임원 자금 자동 자료 장비 장치 전기 전자 전체 정관 정기 정리 정밀 정보 정부 제도 제작 제조 제품 조건 조립 조명 조정 조합 주문 주방 주소 주식 지급 지도 지붕 지원 진공 진단 진동 진행 차단 차량 채용 천막 추가 추진 태양 포장 표시 하자 한도 한정 함께 현장 현재 현황 황동 강판 강화 강력 강도 강조'.split(' '),
)
/** 직함 — 이름 칸 · 글에 붙는 것 모두 */
const TITLE = `공동\\s*대표(?:이사)?(?:님)?|각자\\s*대표(?:이사)?(?:님)?|대표자(?:님)?|사내이사(?:님)?|전무이사(?:님)?|전무(?:님)?|상무이사(?:님)?|상무(?:님)?|본부장(?:님)?|센터장(?:님)?|공장장(?:님)?|매니저(?:님)?|선생(?:님)?|${PERSON_TITLES}`
/** 회사 이름의 뒤쪽 흔한 말 — 떼면 부르는 앞이름이 남는다('한솔테크' → '한솔') */
const TAIL_WORD = /(?:테크놀로지|엔지니어링|인터내셔널|인더스트리|솔루션즈?|시스템즈?|네트웍스|코퍼레이션|코리아|컴퍼니|홀딩스|테크|산업|정밀|기공|기계|금속|화학|전자|전기|건설|건축|개발|상사|물산|무역|유통|식품|푸드|물류|에너지|바이오|메디칼|의료기|디자인|기획|미디어|패션|어패럴|섬유|가구|주방|소프트웨어|소프트|아이앤씨|아이엔씨|씨앤씨|이앤씨|이앤지|앤컴퍼니|스튜디오|랩스|연구소|식당|카페|커피|농장|농원|영농조합|베이커리|제과|푸드시스템|뷰티|헤어|코스메틱|화장품|모터스|오토|정비|철강|스틸|포장|인쇄|광고|애드|마케팅|컨설팅|에듀|교육|시스템|통신|네트워크|로지스|트레이딩|파트너스|그룹|글로벌|렌탈|마트|펜션|투어|약국|학원|병원|의원|공업|공사|제조|환경|조경|농산|수산|축산|제지|제약|플라스틱|이엔지|이엔씨|텍)$/
/** 앞이름으로 보지 않는 말 — 흔한 낱말이라 떼면 멀쩡한 글이 깨진다 */
const STEM_COMMON = new Set('미래 우리 하나 제일 중앙 대한 한국 국제 세계 최고 으뜸 바른 참 새 큰 온 청년 친환경 스마트 글로벌 그린 에코 디지털 모던 프리미엄 종합 일반 전문 자동 산업 정밀 건강 생활 행복 나라 세상 사람 자연 커피 콘크리트 비닐 수소 산소 드론 자전거 마스크 목재 나무 두부 김치 떡 빵 만두 국수 육수 소스 간장 된장 고추장 과일 채소 정육 수제 신발 가방 의류 섬유 원단 침구 가구 주방 욕실 타일 유리 벽돌 시멘트 페인트 도료 잉크 종이 박스 포장 용기 필름 고무 실리콘 알루미늄 스테인리스 철강 구리 아연 베어링 밸브 펌프 모터 배터리 태양광 태양열 태양 풍력 조명 간판 인쇄 사진 영상 음악 게임 여행 호텔 펜션 캠핑 골프 낚시 반려 애견 유아 아동 실버 여성 화장품 비누 샴푸 향수 네일 헤어 안경 렌즈 치과 한방 약초 인삼 홍삼 버섯 딸기 사과 포도 배추 한우 돼지 닭 계란 우유 치즈 생수 음료 주류 맥주 와인 소금 설탕 농기계 비료 종자 화훼 산림 해양 선박 항공 철도 도로 교량 터널 상하수도 폐기물 재활용 방역 청소 세탁 경비 보안 통신 데이터 클라우드 모바일 웹 앱 로봇 센서 레이저 프레스 사출 금형 절삭 용접 도금 열처리 정밀 냉동 냉장 보일러 에어컨 환기 공조 소방 승강기 주차'.split(' '))
/** 앞이름과 같은 글자로 시작하는 보통 낱말 — 이름이 아니다('이음새 용접 · 금강송 가구 · 대성공 · 현대식') */
const PLAIN_WORD = /^(?:이음[새매]|오름(?:세|차)|금강(?:송|산|석)|대성(?:공|당|통곡)|현대(?:식|화|적|인)|동양(?:화|인|식|적|란)|신한(?:류)?$|하늘(?:색|소)|한빛원전|나래차기|새봄맞이|가람막|바다(?:낚시|양식)|솔잎|별도|미리내)/
/** 상호처럼 붙는 꼬리 — 이름과 함께 걷는다('다온샵 · 한솔텍 · 한솔표') */
const BRAND_TAIL = /^(?:샵|숍|몰|표|텍|테크|네|마켓|스토어|닷컴|컴퍼니|그룹|산업|기업|상사|식품|푸드)/
/** 한 글자 성 */
const SURNAME = /^[김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국은편용]/

/** 이름 칸 → 사람 이름들('대표 김한솔 · 김한솔(대표) 010-… · 김한솔 / 이영희 · 한솔(김한솔)') */
export function peopleIn(...cells: readonly (string | undefined)[]): string[] {
  const out = new Set<string>()
  const title = new RegExp(`^(?:${TITLE})\\s+|\\s*(?:${TITLE})$`, 'g')
  for (const cell of cells) {
    for (const part of String(cell ?? '').replace(/[()[\]<>]/g, ',').split(/[,/·&|:;\n]|\s외\s|\s및\s/)) {
      let v = part.replace(/[+\d][\d\s.-]{5,}/g, ' ').replace(/\s*\d+\s*명?$/, ' ').replace(/\s+/g, ' ').trim()
      for (let i = 0; i < 3; i += 1) v = v.replace(title, '').trim()
      if (/^[A-Za-z][A-Za-z .'-]{2,30}$/.test(v)) out.add(v)
      else {
        // '응우옌 티 란' 처럼 세 마디가 넘는 이름은 더 길 수 있다
        const long = v.split(' ').length >= 3
        if (long && /^[가-힣]{3,}\s/.test(v)) out.add(v.split(' ')[0])
        v = v.replace(/\s+/g, '')
        if ((long ? /^[가-힣]{3,12}$/ : /^[가-힣]{2,5}$/).test(v) && !NOT_A_NAME.has(v) && !new RegExp(`^(?:${TITLE})$`).test(v)) out.add(v)
      }
    }
  }
  return [...out]
}

/** 부르는 앞이름 — 낱말 앞에 붙어 있어도 이름만 걷고 뒤의 상품 낱말은 남긴다('다온비누 상표' → '비누 상표') */
function dropFront(text: string, front: string): string {
  return text.replace(new RegExp(`${START}${quote(front)}([가-힣A-Za-z]*)`, 'g'), (whole: string, rest: string) => {
    if (PLAIN_WORD.test(whole)) return whole
    const left = rest.replace(BRAND_TAIL, '')
    return !left || left.length < 2 || new RegExp(`^${JOSA}$`).test(left) ? ' ' : ` ${left}`
  })
}

/** 글에서 회사 이름을 걷는다 — 회사 이름을 넣은 글에서도 같은 이름이 두 번 나오지 않게 쓴다. stem = 줄여 부른 앞이름('한솔 특허 · 한솔텍')까지 */
export function dropCompany(text: string, companyName: string, stem = false): string {
  const core = companyCore(companyName)
  if (core.length < 2) return text
  const mark = `(?:${CORP_WORDS})`
  const body = [...core].map(quote).join('\\s*')
  const tail = `(?:\\s*${mark})?(?:${JOSA}${END})?`
  // (주) · 주식회사가 붙어 있으면 이름이 흔한 낱말이어도
  let t = text.replace(new RegExp(`${mark}\\s*${body}${tail}|${START}${body}\\s*${mark}(?:${JOSA}${END})?`, 'gi'), ' ')
  if (COMMON.has(core) || /^[A-Za-z]{1,2}$/.test(core)) return t
  // 두 글자는 그 낱말로 서 있을 때만 · 이름을 가릴 때는 셋이 넘으면 낱말 앞부분이어도('한솔테크표')
  t = t.replace(new RegExp(core.length === 2 || !stem ? `${START}${body}(?:${JOSA})?${END}` : `${body}(?:${JOSA}${END})?`, 'gi'), ' ')
  if (stem && core.length === 2 && /^[가-힣]+$/.test(core) && !STEM_COMMON.has(core) && !COMMON_TWO.has(core)) t = dropFront(t, core)
  const front = core.replace(TAIL_WORD, '')
  if (stem && front !== core && front.length >= 2 && /^[가-힣]+$/.test(front) && !COMMON.has(front) && !STEM_COMMON.has(front) && !COMMON_TWO.has(front)) t = dropFront(t, front)
  return t
}

/** 두 글자 성 */
const TWO_SURNAME = /^(?:남궁|황보|제갈|사공|선우|서문|독고|동방|망절|어금|무본)/
const hasJong = (w: string): boolean => (w.charCodeAt(w.length - 1) - 0xac00) % 28 > 0

function dropPeople(text: string, people: readonly string[]): string {
  let t = text
  const titled = `\\s*(?:${TITLE})(?:님)?(?:${JOSA}${END})?`
  const before = `(?:(?:${TITLE})\\s+)?`
  for (const p of people) {
    if (/[A-Za-z]/.test(p)) {
      // 'Nguyen 대표님' — 이름의 한 마디만
      for (const w of p.split(/\s+/)) if (w.length >= 2) t = t.replace(new RegExp(`(?<![A-Za-z])${quote(w)}${titled}`, 'gi'), ' ')
      t = t.replace(new RegExp(`(?<![A-Za-z])${quote(p).replace(/\\?\s+/g, '\\s*')}(?![A-Za-z])(?:${titled}|${JOSA}${END})?`, 'gi'), ' ')
      continue
    }
    const spaced = [...p].map(quote).join('\\s?')
    // '발명자김민수 · 대표김민수 · 대표자는김민수' — 앞에 붙여 적은 이름
    if (p.length >= 3) t = t.replace(new RegExp(`((?:${TITLE}|발명자|출원인|고안자|창작자|신청인|담당자?|성함|이름|성명|명의자?)(?:은|는|이|가)?)${quote(p)}(?:${titled}|${JOSA}${END})?`, 'g'), '$1 ')
    const two = TWO_SURNAME.test(p) && p.length >= 4
    t = t.replace(new RegExp(`(?<![가-힣])${before}${spaced}${titled}`, 'g'), ' ')
    // 붙여 적은 이름은 뒤에 무엇이 오든 · 띄어 적은 이름은 그 낱말로 끝날 때만('문의준' 과 '문의 준비 중')
    if (p.length >= 3) t = t.replace(new RegExp(`(?<![가-힣])${before}(?:${quote(p)}(?:${JOSA}${END})?|${spaced}(?:${JOSA})?${END})`, 'g'), ' ')
    else t = t.replace(new RegExp(`(?<![가-힣])(?:${TITLE})\\s+${spaced}(?:${JOSA})?${END}${COMMON_TWO.has(p) ? '' : `|${START}${spaced}(?:${JOSA})?${END}`}`, 'g'), ' ')
    // '박과장 · 김 대표님' · '한솔 대표님'
    if (SURNAME.test(p)) t = t.replace(new RegExp(`${START}${quote(p[0])}\\s?(?:${TITLE})(?:님)?(?:${JOSA})?${END}`, 'g'), ' ')
    const [sur, given] = two ? [p.slice(0, 2), p.slice(2)] : p.length === 3 ? [p[0], p.slice(1)] : ['', '']
    if (given) t = t.replace(new RegExp(`${START}${quote(given)}${titled}`, 'g'), ' ')
    if (two) t = t.replace(new RegExp(`${START}${quote(sur)}${titled}`, 'g'), ' ')
    // '나래가 낸 아이디어 · 한솔이가' — 이름만 부르는 꼴(흔한 낱말이면 두고)
    if (given.length === 2 && !COMMON_TWO.has(given) && !COMMON.has(given)) t = t.replace(new RegExp(`${START}${quote(given)}(?:이가|이는|이랑|이한테|이도|${hasJong(given) ? '' : '가|랑|'}한테|에게|께서|씨)${END}`, 'g'), ' ')
  }
  return t
}

/** 세는 말이 뒤따르면 길 번호가 아니다('별도로 2건') */
const COUNTER = '(?!\\s*(?:건|개|명|회|번(?!길)|년|월|일|원|만|억|천|%|장|차|종|가지|시|분|주|달|배|대|팀|곳|m|cm|mm|kg|g|L))'
const NUMBERS: readonly RegExp[] = [
  /[\w.+-]+\s*(?:@|\(at\)|\[at\])\s*[\w-]+(?:\s*\.\s*[A-Za-z]{2,})+/gi,
  /(?:https?:\/\/|www\.)\S+/gi,
  /(?<![\w@.])[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:co\.kr|or\.kr|com|kr|net|org|io|shop|store|biz|me)(?![A-Za-z])(?:\/\S*)?/gi,
  /(?:카카오\s*톡|카톡|인스타(?:그램)?|텔레그램|라인|블로그|유튜브|채널)\s*(?:아이디|ID|id)?\s*[:：]?\s*@?[A-Za-z][\w.-]{2,}/g,
  /(?<![\w.])@[A-Za-z가-힣][\w가-힣.]{2,}/g,
  // 전화 — +82 · 괄호 · 점 · 빈칸
  /(?<![\d.A-Za-z-])(?:\(?\+?\s*82\)?[-.\s)]*\(?0?|\(?0)\d{1,2}\)?[-.\s/_·~–—\u3161]*\d{3,4}[-.\s/_·~–—\u3161]*\d{4}(?!\d)/g,
  /(?<!\d)1[568]\d{2}[-.\s]\d{4}(?!\d)/g,
  // 사업자 · 법인등록번호
  /(?<![\d.])\d{3}\s*[-–·.\s]\s*\d{2}\s*[-–·.\s]\s*\d{5}(?!\d)|(?<!\d)\d{6}\s*[-–]\s*\d{7}(?!\d)|(?<!\d)\d{10}(?!\d|\s*(?:개|원|대|장|ea))|(?<!\d)\d{13}(?!\d)/g,
  // 특허 · 상표 번호(공보에서 누구 것인지 찾을 수 있다)
  /(?:제\s*)?(?<!\d)(?:10|20|30|40|41|45)\s*-\s*(?:(?:19|20)\d{2}\s*-\s*)?\d{6,7}(?:\s*호)?(?!\d)/g,
  // 계좌 · 차 번호
  /(?<![\d.-])(?=(?:[\d-]*\d){9})\d{2,6}(?:-\d{2,8}){2,}(?![\d-])/g,
  /(?<!\d)\d{2,3}\s?[가-힣]\s?\d{4}(?!\d)/g,
  // 태어난 날
  /(?:생년\s*월일|생일)\s*[:：]?\s*\d[\d.\-/년월일\s]*\d?일?/g,
  /(?<!\d)(?:(?:19|20)?\d{2}\s*[.\-/년]?\s*\d{1,2}\s*[.\-/월]?\s*\d{1,2}\s*일?\s*(?:년\s*)?생|(?:19|20)?\d{2}\s*년\s*생)(?![가-힣])/g,
  // 길 이름 + 번호 · 동네 + 번지
  new RegExp(`[가-힣0-9]{1,8}(?:대로|(?<!으)로|길)\\s*(?:\\d+번?[가나다라]?길\\s*)?\\d+(?:-\\d+)?(?:번지)?${COUNTER}(?!\\d)(?:\\s*,?\\s*\\d+\\s*(?:층|호))*`, 'g'),
  new RegExp(`(?<![가-힣])[가-힣]{1,4}(?:읍|면|동|리)\\s+(?:산\\s*)?\\d+(?:-\\d+)?(?:번지)?${COUNTER}(?!\\d)`, 'g'),
]

const digits = (s: string | undefined): string => String(s ?? '').replace(/\D/g, '')
/** 그 업체 기록에 적힌 번호와 같은 것 — 어떻게 띄어 적었든 */
function dropOwnNumbers(text: string, source: BlindSource): string {
  let t = text
  for (const n of [source.businessNumber, source.corporateNumber, source.contactPhone, source.companyPhone].map(digits)) if (n.length >= 8) t = t.replace(new RegExp([...n].join('[\\s()./_·~–—\\u3161-]*'), 'g'), ' ')
  return t
}
/** 그 업체 주소의 읍 · 면 · 동 · 길 이름(시 · 군 · 구까지는 둔다) */
function dropOwnPlace(text: string, address: string | undefined): string {
  let t = text
  for (const w of String(address ?? '').replace(/[(),]/g, ' ').split(/\s+/)) if (w.length >= 3 && /^[가-힣0-9]+(?:읍|면|동|리|로|길)$/.test(w) && !/^\d/.test(w)) t = t.replace(new RegExp(`${quote(w)}(?:\\s*\\d+(?:-\\d+)?)?(?:${JOSA}${END})?`, 'g'), ' ')
  // 번지 뒤의 건물 이름('금강펜테리움 1201호')
  for (const w of String(address ?? '').replace(/[(),]/g, ' ').split(/\s+/).reduce<{ past: boolean; out: string[] }>((s, x) => (/^\d/.test(x) ? { ...s, past: true } : s.past ? { ...s, out: [...s.out, x] } : s), { past: false, out: [] }).out) {
    const name = w.replace(/\d+(?:층|호|동|차)?$/, '')
    if (/^[가-힣A-Za-z]{4,}$/.test(name) && !/(?:읍|면|동|리|로|길)$/.test(name) && !/^(?:지식산업센터|아파트|오피스텔|제조시설|공장동|사무동|지하상가|산업단지|농공단지)$/.test(name)) t = t.replace(new RegExp(`${quote(name)}(?:\\s*\\d+(?:층|호|동|차)?)*(?:${JOSA}${END})?`, 'g'), ' ')
  }
  return t
}

/** 이름을 가린 글 한 칸 */
export function blindText(text: string, source: BlindSource): string {
  let t = text
  for (const re of NUMBERS) t = t.replace(re, ' ')
  t = dropOwnPlace(dropOwnNumbers(t, source), source.businessAddress)
  return dropPeople(dropCompany(t, source.companyName, true), peopleIn(source.representativeName, source.contactName))
}
