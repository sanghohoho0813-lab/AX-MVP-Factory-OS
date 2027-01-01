/**
 * 서류 종류 판별 — 파일 하나를 읽어 "이건 어느 칸인가" 를 답한다 (D-84).
 *
 * 대표는 서류를 한꺼번에 받는다. 폴더째 넣으면 알아서 사업자등록증은 사업자등록증 칸에,
 * 등기부등본은 등기부등본 칸에 가고, 애매한 것만 사람이 본다 — 그것이 이 파일의 일이다.
 *
 * 방법은 **낱말 맞추기**다. 서류마다 제목·고정 문구가 있다("등기사항전부증명서", "자격득실확인서").
 * 제목이 맞으면 확실, 문구 몇 개가 맞으면 확인 필요, 아무것도 없으면 모름.
 * 파일 이름도 본다 — "사업자등록증.pdf" 는 그 자체로 힌트다. 규칙 계산이며 외부 호출은 없다.
 *
 * 순수 함수. 단위 시험으로 고정한다.
 */

import { readCreditScore } from './creditScoreDoc'
import type { DocumentMeta } from '../content/clientOpsCatalog'
import type { DocumentKey } from '../types/clientOps'
import { looksLikeRealEstateRegistry, parseKoreanDate } from './koreanDocParser'
import { fixDateNoise } from './ocrNumbers'
import { bizNoChecksumOk } from './docAutoFill'
import { editDistance, jamoOf } from './jamo'
import { BUILTIN_NAME_HINTS } from './docNameHints'

export type ClassifyConfidence = 'sure' | 'maybe' | 'unknown'

export interface ClassifyResult {
  /** 고른 칸. 모르면 null */
  key: DocumentKey | null
  confidence: ClassifyConfidence
  /** 사람 말로 된 근거 — 화면에 그대로 보여 준다 */
  reason: string
  /** 서류에서 읽은 발급일 (YYYY-MM-DD). 못 읽으면 null */
  issuedAt: string | null
  /** 칸은 없지만 어떤 서류인지 알 때 — 그 이름으로 칸을 만들어 올릴 수 있다 */
  suggestedLabel: string | null
  /** 칸별 점수 (시험·디버그용) */
  scores: Record<string, number>
}

export const CONFIDENCE_LABEL: Record<ClassifyConfidence, string> = {
  sure: '확실',
  maybe: '확인 필요',
  unknown: '모름',
}

interface Signal {
  re: RegExp
  weight: number
  /** 근거 문구 — 맞았을 때 화면에 보여 줄 말 */
  say: string
}

/** 기본 서류 중 파일을 받는 다섯 종의 고정 문구 */
const BUILTIN_SIGNALS: Record<string, Signal[]> = {
  businessRegistration: [
    { re: /사업자등록증/, weight: 3, say: "제목 '사업자등록증'" },
    { re: /개업\s*연월일/, weight: 2, say: "'개업연월일'" },
    { re: /사업장\s*소재지/, weight: 1, say: "'사업장 소재지'" },
    { re: /교부\s*일자/, weight: 1, say: "'교부일자'" },
    { re: /법인명\s*\(?\s*단체명/, weight: 1, say: "'법인명(단체명)'" },
    { re: /업\s*태/, weight: 1, say: "'업태'" },
  ],
  corporateRegistry: [
    { re: /등기사항\s*전부\s*증명서/, weight: 3, say: "제목 '등기사항전부증명서'" },
    { re: /회사\s*성립\s*연월일/, weight: 2, say: "'회사성립연월일'" },
    { re: /임원에\s*관한\s*사항/, weight: 2, say: "'임원에 관한 사항'" },
    { re: /등기\s*기록/, weight: 1, say: "'등기기록'" },
    { re: /1\s*주의\s*금액/, weight: 1, say: "'1주의 금액'" },
    { re: /등기\s*번호/, weight: 1, say: "'등기번호'" },
    { re: /대표\s*이사/, weight: 1, say: "'대표이사'" },
  ],
  representativeId: [
    { re: /주민\s*등록증/, weight: 3, say: "제목 '주민등록증'" },
    { re: /운전\s*면허증/, weight: 3, say: "제목 '운전면허증'" },
    { re: /여권|PASSPORT/i, weight: 2, say: "'여권'" },
    { re: /\d{6}\s*-\s*[1-4]\d{6}/, weight: 1, say: '주민등록번호 모양의 숫자' },
    { re: /발급\s*기관|시장\s*·?\s*군수|경찰청장/, weight: 1, say: "'발급기관'" },
  ],
  smeCertificate: [
    // D-371 '기술혁신형 중소기업 확인서'(이노비즈) · '경영혁신형 …'(메인비즈)는 중소기업확인서가 아니다
    { re: /(?<!혁신형\s*)중소기업\s*확인서/, weight: 3, say: "제목 '중소기업확인서'" },
    { re: /중소벤처기업부/, weight: 2, say: "'중소벤처기업부'" },
    { re: /소기업|중기업|소상공인/, weight: 1, say: "'소기업·중기업'" },
    { re: /확인서\s*번호|확인\s*번호/, weight: 1, say: "'확인서 번호'" },
    { re: /유효\s*기간/, weight: 1, say: "'유효기간'" },
  ],
  // D-144: 크레탑 보고서 · 4대보험 명부도 서류 올리기 한 번에 — 모듈이 저절로 읽는다
  cretopReport: [
    { re: /기업\s*종합\s*보고서/, weight: 3, say: "제목 '기업종합보고서'" },
    { re: /CRETOP|크레탑/i, weight: 2, say: "'CRETOP'" },
    { re: /한국평가데이터|KoDATA/i, weight: 2, say: "'한국평가데이터'" },
    { re: /신용\s*등급|재무\s*상태표|손익\s*계산서/, weight: 1, say: "'신용등급 · 재무상태표'" },
  ],
  payrollRoster: [
    { re: /가입자\s*명부|피보험자\s*명부|사업장\s*가입자|피보험자격\s*(?:이력\s*)?내역|피보험자격\s*취득자\s*(?:명단|명부)/, weight: 3, say: "제목 '가입자 명부'" },
    { re: /4대\s*(?:사회)?보험/, weight: 2, say: "'4대보험'" },
    { re: /자격\s*취득일|취득\s*일자/, weight: 1, say: "'자격취득일'" },
    { re: /고용\s*보험|산재\s*보험|국민\s*연금/, weight: 1, say: "'고용보험 · 국민연금'" },
    // D-428 제목 없는 엑셀 명부 — 머리줄에 주민번호와 취득일이 나란히(사람마다 주민번호 줄이 둘 이상)
    { re: /주민\s*(?:등록)?\s*번호[^\n]{0,30}(?:자격\s*)?취득\s*일(?:자)?[\s\S]*?\d{6}\s*-\s*[1-8][\d*]{6}[\s\S]*?\d{6}\s*-\s*[1-8][\d*]{6}/, weight: 2, say: "명부 머리줄(주민번호 · 취득일)" },
  ],
  healthInsurance: [
    { re: /자격\s*득실\s*확인서/, weight: 3, say: "제목 '자격득실확인서'" },
    { re: /국민건강보험공단/, weight: 2, say: "'국민건강보험공단'" },
    { re: /건강보험/, weight: 1, say: "'건강보험'" },
    { re: /자격\s*취득일|자격\s*상실일|가입자\s*구분/, weight: 1, say: "'자격취득일'" },
  ],
}


/**
 * 기본 10종에 없지만 자주 오는 서류.
 * 대표가 같은 이름의 칸을 만들어 두었으면 그 칸으로 가고, 없으면 "이 이름으로 칸을 만들까요" 가 된다.
 */
/**
 * D-147: validMonths — 이 서류로 새 칸을 만들 때 넣는 유효기간(발급일 기준 만료 알림).
 * 법정 기한이 아니라 기관들이 보통 요구하는 발급 기준이다: 인감 3개월 이내 · 납세 · 완납증명은 발급 후 30일 · 벤처확인 3년.
 */
export const KNOWN_EXTRA_DOCS: { label: string; signals: Signal[]; nameHint: RegExp; validMonths?: number }[] = [
  {
    // D-344 홈택스 사업자등록증명 — 사업자등록증과 같은 회사 정보를 읽는다(koreanDocParser). 기관들은 보통 발급 1개월 안을 받는다
    label: '사업자등록증명',
    validMonths: 1,
    signals: [{ re: /사업자\s*등록\s*증명/, weight: 4, say: "제목 '사업자등록증명'" }],
    nameHint: /사업자\s*등록\s*증명/,
  },
  {
    label: '법인인감증명서',
    validMonths: 3,
    signals: [
      { re: /인감\s*증명서/, weight: 3, say: "제목 '인감증명서'" },
      { re: /인감/, weight: 1, say: "'인감'" },
    ],
    nameHint: /인감/,
  },
  {
    label: '납세증명서',
    validMonths: 1,
    signals: [
      { re: /납세\s*증명서/, weight: 3, say: "제목 '납세증명서'" },
      // D-429 '국세 완납증명서' 는 납세증명서와 같은 서류
      { re: /국\s*세\s*완\s*납\s*증\s*명/, weight: 2, say: "제목 '국세 완납증명서'" },
      { re: /국세\s*완납|체납액?\s*없음|징수\s*유예/, weight: 1, say: "'체납액 없음'" },
    ],
    nameHint: /납세|국세\s*완납/,
  },
  {
    label: '지방세 납세증명서',
    validMonths: 1,
    // D-429 '지방세 완납증명서' 도 같은 서류(국세보다 이름이 길어 먼저 맞춘다)
    signals: [{ re: /지방세\s*(?:납세|완납)\s*증명/, weight: 4, say: "제목 '지방세 납세증명서'" }],
    nameHint: /지방세/,
  },
  {
    label: '4대보험 완납증명서',
    validMonths: 1,
    signals: [
      { re: /4대\s*(?:사회)?보험/, weight: 2, say: "'4대보험'" },
      { re: /완납\s*증명/, weight: 2, say: "'완납증명'" },
    ],
    nameHint: /4대\s*보험|완납/,
  },
  {
    // D-311: 정책자금 · 지원사업에 거의 늘 내는 매출 증명 — 해마다 매출을 읽는다(services/vatDoc.ts). 기관들은 보통 발급 1개월 안을 받는다
    label: '부가세 과세표준증명',
    validMonths: 1,
    signals: [
      { re: /부가가치세\s*과세표준\s*증명|부가세\s*과세표준\s*증명/, weight: 3, say: "제목 '부가가치세 과세표준증명'" },
      { re: /과세\s*표준\s*증명/, weight: 2, say: "'과세표준증명'" },
    ],
    nameHint: /과세\s*표준|부가세|부가가치세/,
  },
  {
    // D-373 개인사업자 소득금액증명(종합소득세) — 수입금액 · 사업소득금액을 읽는다(services/incomeDoc.ts). 기관들은 보통 발급 1개월 안을 받는다
    label: '소득금액증명',
    validMonths: 1,
    signals: [{ re: /소\s*득\s*금\s*액\s*증\s*명/, weight: 4, say: "제목 '소득금액증명'" }],
    nameHint: /소득\s*금액/,
  },
  {
    label: '면세사업자 수입금액증명',
    validMonths: 1,
    signals: [{ re: /면세\s*사업자\s*수입\s*금액\s*증명|수입\s*금액\s*증명/, weight: 3, say: "제목 '수입금액증명'" }],
    nameHint: /수입\s*금액/,
  },
  {
    // D-378 세무조정계산서 · 법인세 신고서 — 그해 받은 세액공제 · 감면을 읽는다(services/taxReturnDoc.ts). 표준재무제표가 같이 있어
    // '재무제표' 로 가던 것을 제목 · 공제감면 서식으로 먼저 잡는다
    label: '세무조정계산서',
    signals: [
      { re: /세\s*무\s*조\s*정\s*계\s*산\s*서/, weight: 5, say: "제목 '세무조정계산서'" },
      { re: /법\s*인\s*세\s*과\s*세\s*표\s*준\s*및\s*세\s*액\s*(?:신\s*고\s*서|조\s*정\s*계\s*산\s*서)/, weight: 5, say: "제목 '법인세 과세표준 및 세액신고서'" },
      { re: /공\s*제\s*감\s*면\s*세\s*액|세\s*액\s*공\s*제\s*조\s*정\s*명\s*세\s*서/, weight: 1, say: "'공제감면세액'" },
    ],
    nameHint: /세무\s*조정|조정\s*계산서|법인세\s*신고/,
  },
  {
    // D-378 개인사업자 종합소득세 신고서 — 받은 세액공제 · 감면 · 정책자금 재무 서류(D-373 과 같은 규칙)
    label: '종합소득세 신고서',
    signals: [
      { re: /종\s*합\s*소\s*득\s*세[\s\S]{0,40}?과\s*세\s*표\s*준\s*확\s*정\s*신\s*고/, weight: 5, say: "제목 '종합소득세 과세표준확정신고'" },
      { re: /종\s*합\s*소\s*득\s*세\s*신\s*고\s*서/, weight: 4, say: "제목 '종합소득세 신고서'" },
    ],
    nameHint: /종합\s*소득세\s*신고/,
  },
  {
    // D-381 대표 개인 신용점수 조회서(NICE 지키미 · KCB 올크레딧) — 정책자금 '대표 신용' 칸을 채운다(services/creditScoreDoc.ts). 점수는 자주 바뀌어 1개월
    label: '대표 신용점수 조회',
    validMonths: 1,
    signals: [
      { re: /신\s*용\s*(?:점\s*수|평\s*점)/, weight: 3, say: "'신용점수'" },
      { re: /NICE|나이스\s*지키미|KCB|올크레딧|코리아\s*크레딧\s*뷰로/i, weight: 2, say: "'NICE · KCB'" },
    ],
    nameHint: /신용\s*(?:점수|정보|조회|평점)|지키미|올크레딧|nice|kcb/i,
  },
  {
    label: '재무제표',
    signals: [{ re: /재무제표|재무상태표|손익계산서/, weight: 3, say: "'재무제표'" }],
    nameHint: /재무제표|재무상태표|손익/,
  },
  {
    label: '주주명부',
    signals: [{ re: /주주\s*명부/, weight: 3, say: "제목 '주주명부'" }],
    nameHint: /주주명부/,
  },
  {
    label: '정관',
    signals: [
      { re: /정\s*관/, weight: 2, say: "'정관'" },
      { re: /제\s*1\s*조|총\s*칙/, weight: 1, say: "'제1조·총칙'" },
    ],
    nameHint: /^정관|_정관|정관\./,
  },
  {
    // D-304: 임원 퇴직금 지급규정 — 절세 설계 '정관 퇴직금 지급배수' 를 읽는 서류(예전에는 '기타 · 확인 필요' 로 갔다)
    label: '임원퇴직금지급규정',
    signals: [
      { re: /임원\s*퇴직\s*금\s*(?:지급\s*)?규정/, weight: 3, say: "제목 '임원퇴직금지급규정'" },
      { re: /지급\s*배수/, weight: 1, say: "'지급배수'" },
    ],
    nameHint: /퇴직금\s*(?:지급\s*)?규정/,
  },
  {
    // D-397 면세사업자 사업장현황신고서 — 그해 수입금액(매출)을 읽는다(services/siteReportDoc.ts)
    label: '사업장현황신고서',
    signals: [{ re: /사\s*업\s*장\s*현\s*황\s*신\s*고\s*서/, weight: 5, say: "제목 '사업장현황신고서'" }],
    nameHint: /사업장\s*현황/,
  },
  {
    // D-395 부가가치세 신고서(일반 · 간이과세자 · 예정 · 확정) — 그 기간 과세표준을 읽는다(services/vatReturnDoc.ts). 과세표준증명과는 다른 칸
    label: '부가가치세 신고서',
    signals: [
      { re: /(?:일\s*반|간\s*이)\s*과\s*세\s*자\s*부\s*가\s*가\s*치\s*세/, weight: 5, say: "제목 '일반과세자 부가가치세 신고서'" },
      { re: /부\s*가\s*가\s*치\s*세[^\n]{0,60}?신\s*고\s*서/, weight: 3, say: "'부가가치세 … 신고서'" },
    ],
    nameHint: /부가\s*(?:가치)?세\s*신고/,
  },
  {
    // D-391 원천징수이행상황신고서(매월 원천세 신고) — 그달 근로자 수 · 총지급액을 읽는다(services/withholdingReport.ts)
    label: '원천징수이행상황신고서',
    signals: [
      { re: /원\s*천\s*징\s*수\s*이\s*행\s*상\s*황\s*신\s*고\s*서/, weight: 5, say: "제목 '원천징수이행상황신고서'" },
      { re: /귀\s*속\s*연\s*월/, weight: 1, say: "'귀속연월'" },
    ],
    nameHint: /원천세\s*신고|이행\s*상황\s*신고|원천징수\s*이행/,
  },
  {
    // D-342 대표 원천징수영수증 — 대표 월 급여를 읽는다(services/wageReceipt.ts). 예전에는 제목을 못 찾아 '기타 · 확인 필요' 로 갔다
    label: '근로소득 원천징수영수증',
    signals: [
      { re: /근로\s*소득\s*원천\s*징수\s*영수증/, weight: 3, say: "제목 '근로소득 원천징수영수증'" },
      { re: /근로\s*소득\s*지급\s*명세서/, weight: 3, say: "제목 '근로소득 지급명세서'" },
      { re: /징\s*수\s*의\s*무\s*자/, weight: 1, say: "'징수의무자'" },
    ],
    nameHint: /원천\s*징수\s*영수증|근로\s*소득/,
  },
  {
    // D-342 급여대장 — 대표 줄의 월 급여를 읽는다(services/wageReceipt.ts)
    label: '급여대장',
    // D-429 '임금대장' 도 같은 서류
    signals: [{ re: /급\s*여\s*대\s*장|임\s*금\s*대\s*장/, weight: 3, say: "제목 '급여대장'" }],
    nameHint: /급여\s*대장|임금\s*대장/,
  },
  {
    // D-339 취업규칙 — 정년 · 계속고용 조항을 읽는다(services/workRules.ts)
    label: '취업규칙',
    signals: [{ re: /취\s*업\s*규\s*칙/, weight: 3, say: "제목 '취업규칙'" }],
    nameHint: /취업\s*규칙/,
  },
  {
    label: '벤처기업확인서',
    validMonths: 36,
    signals: [{ re: /벤처기업\s*확인서/, weight: 3, say: "제목 '벤처기업확인서'" }],
    nameHint: /벤처기업\s*확인/,
  },
  {
    // D-371 이노비즈 · 메인비즈 확인서 — 예전에는 '… 중소기업 확인서' 라는 제목 때문에 중소기업확인서 칸으로 갔다(정책자금 가점 · 지원사업 인증). 보통 3년
    label: '이노비즈 확인서',
    validMonths: 36,
    signals: [
      { re: /(?:이노\s*비즈|INNO-?BIZ)\s*\)?\s*(?:확인서|인증서)|기술\s*혁신형\s*중소기업\s*(?:\([^)]{0,20}\)\s*)?확인서/i, weight: 5, say: "제목 '이노비즈 확인서'" },
      { re: /기술\s*혁신형\s*중소기업/, weight: 3, say: "'기술혁신형 중소기업'" },
      { re: /이노\s*비즈|INNO-?BIZ/i, weight: 1, say: "'이노비즈'" },
    ],
    nameHint: /이노\s*비즈|innobiz/i,
  },
  {
    label: '메인비즈 확인서',
    validMonths: 36,
    signals: [
      { re: /(?:메인\s*비즈|MAIN-?BIZ)\s*\)?\s*(?:확인서|인증서)|경영\s*혁신형\s*중소기업\s*(?:\([^)]{0,20}\)\s*)?확인서/i, weight: 5, say: "제목 '메인비즈 확인서'" },
      { re: /경영\s*혁신형\s*중소기업/, weight: 3, say: "'경영혁신형 중소기업'" },
      { re: /메인\s*비즈|MAIN-?BIZ/i, weight: 1, say: "'메인비즈'" },
    ],
    nameHint: /메인\s*비즈|mainbiz/i,
  },
  {
    label: '여성기업확인서',
    validMonths: 36,
    signals: [
      { re: /여성\s*기업\s*확인서/, weight: 5, say: "제목 '여성기업확인서'" },
      { re: /한국여성경제인협회/, weight: 1, say: "'한국여성경제인협회'" },
    ],
    nameHint: /여성\s*기업/,
  },
  {
    // D-371 건물 · 토지 등기부 — 제목이 법인 등기부와 같아 법인 등기부 칸으로 갔다(정책자금 '사업장 건물 등기' 준비 서류)
    label: '부동산 등기사항증명서',
    signals: [
      { re: /등기\s*사항\s*(?:전부|일부)?\s*증명서.{0,24}(?:건물|토지|집합\s*건물)|부동산\s*등기/, weight: 4, say: "제목 '등기사항증명서(건물 · 토지)'" },
      { re: /(?:건물|토지)의?\s*표시/, weight: 3, say: "'건물의 표시'" },
      { re: /표\s*제\s*부/, weight: 2, say: "'표제부'" },
      { re: /소유권에\s*관한\s*사항/, weight: 2, say: "'소유권에 관한 사항'" },
      { re: /소재\s*지번/, weight: 1, say: "'소재지번'" },
    ],
    nameHint: /(?:건물|토지|부동산|집합\s*건물)\s*등기/,
  },
  {
    // D-371 사업장 임대차계약서 — 정책자금 준비 서류(사업장 임대차계약서)
    label: '임대차계약서',
    signals: [
      { re: /(?:임대차|전세|월세)\s*계약서/, weight: 4, say: "제목 '임대차계약서'" },
      { re: /임\s*대\s*인/, weight: 1, say: "'임대인'" },
      { re: /임\s*차\s*인/, weight: 1, say: "'임차인'" },
      { re: /보\s*증\s*금/, weight: 1, say: "'보증금'" },
    ],
    nameHint: /임대차|임대\s*계약|전세\s*계약|월세\s*계약/,
  },
  {
    label: '특허증',
    // D-1110 등록증은 제목이 '특 허 증' 처럼 띄어 찍히고 안에 '출원번호' 도 있다 — 제목이 먼저
    signals: [
      { re: /특\s*허\s*증(?!\s*명)/, weight: 5, say: "제목 '특허증'" },
      { re: /특허\s*(?:번호\s*[:：]?\s*)?제\s*[\d-]+\s*호/, weight: 3, say: "'특허 제 …호'" },
    ],
    nameHint: /특허증/,
  },
  // D-1110 나머지 등록증 셋 · 직접생산확인증명서(2년) — '기타' 대신 제 이름 칸으로(다시 등록할 날 · 연차료를 챙긴다)
  { label: '상표등록증', signals: [{ re: /상\s*표\s*등\s*록\s*증/, weight: 5, say: "제목 '상표등록증'" }], nameHint: /상표\s*등록/ },
  { label: '디자인등록증', signals: [{ re: /디\s*자\s*인\s*등\s*록\s*증/, weight: 5, say: "제목 '디자인등록증'" }], nameHint: /디자인\s*등록/ },
  { label: '실용신안등록증', signals: [{ re: /실\s*용\s*신\s*안\s*등\s*록\s*증/, weight: 5, say: "제목 '실용신안등록증'" }], nameHint: /실용신안/ },
  { label: '직접생산확인증명서', validMonths: 24, signals: [{ re: /직\s*접\s*생\s*산\s*확\s*인\s*증\s*명\s*서/, weight: 5, say: "제목 '직접생산확인증명서'" }], nameHint: /직접\s*생산/ },
  {
    label: '기업부설연구소 인정서',
    signals: [{ re: /기업부설연구소|연구개발전담부서/, weight: 3, say: "'기업부설연구소'" }],
    nameHint: /연구소|전담부서/,
  },
  {
    label: '통장 사본',
    signals: [{ re: /계좌\s*번호|예금주/, weight: 2, say: "'계좌번호·예금주'" }],
    nameHint: /통장/,
  },
  // D-429 자주 받는데 '기타' 로 가던 서류 — 이름만 알아본다(읽는 값은 없음)
  { label: '이사회 의사록', signals: [{ re: /이\s*사\s*회\s*의\s*사\s*록/, weight: 4, say: "제목 '이사회 의사록'" }], nameHint: /이사회/ },
  { label: '주주총회 의사록', signals: [{ re: /주\s*주\s*총\s*회\s*의\s*사\s*록/, weight: 4, say: "제목 '주주총회 의사록'" }], nameHint: /주주\s*총회|주총/ },
  { label: '통장 거래내역', signals: [{ re: /거\s*래\s*내\s*역\s*(?:조\s*회|서)?|입\s*출\s*금\s*(?:거\s*래\s*)?내\s*역/, weight: 3, say: "제목 '거래내역'" }, { re: /계\s*좌\s*번\s*호/, weight: 1, say: "'계좌번호'" }], nameHint: /거래\s*내역|입출금/ },
  { label: '카드 매출 내역', signals: [{ re: /(?:신\s*용\s*)?카\s*드\s*매\s*출\s*(?:내\s*역|자\s*료)/, weight: 4, say: "제목 '카드 매출 내역'" }], nameHint: /카드\s*매출/ },
  { label: '특허 출원서', signals: [{ re: /특\s*허\s*출\s*원\s*서|출\s*원\s*번\s*호\s*10-/, weight: 3, say: "제목 '특허출원서'" }], nameHint: /출원/ },
  { label: '퇴직연금 규약', signals: [{ re: /퇴\s*직\s*연\s*금\s*규\s*약/, weight: 4, say: "제목 '퇴직연금 규약'" }], nameHint: /퇴직연금/ },
  // D-456 정책자금 · 벤처에서 자주 받는 기술신용평가(TCB) · 부가세 합계표 — '기타' 대신 제 이름 칸으로
  { label: '기술신용평가서', signals: [{ re: /기\s*술\s*(?:신\s*용\s*)?평\s*가\s*(?:서|보\s*고\s*서|등\s*급\s*확\s*인\s*서)|\bTCB\b/, weight: 4, say: "제목 '기술신용평가서'" }], nameHint: /기술\s*(?:신용\s*)?평가|TCB/i },
  { label: '매출처별 세금계산서 합계표', signals: [{ re: /매\s*출\s*처\s*별\s*(?:전\s*자\s*)?세\s*금\s*계\s*산\s*서\s*합\s*계\s*표/, weight: 4, say: "제목 '매출처별 세금계산서 합계표'" }], nameHint: /매출처별/ },
  { label: '매입처별 세금계산서 합계표', signals: [{ re: /매\s*입\s*처\s*별\s*(?:전\s*자\s*)?세\s*금\s*계\s*산\s*서\s*합\s*계\s*표/, weight: 4, say: "제목 '매입처별 세금계산서 합계표'" }], nameHint: /매입처별/ },
  {
    // D-420 노란우산공제 가입증명서 · 공제부금 납입증명서 — 정책자금 가점 '노란우산공제'
    label: '노란우산공제 가입증명서',
    signals: [
      { re: /노\s*란\s*우\s*산/, weight: 4, say: "'노란우산'" },
      { re: /소기업\s*[·ㆍ]?\s*소상공인\s*공제/, weight: 3, say: "'소기업 · 소상공인공제'" },
      { re: /공제\s*부금\s*(?:납입|납부)?\s*증명/, weight: 2, say: "'공제부금 납입증명'" },
    ],
    nameHint: /노란\s*우산/,
  },
]

/** D-147: 알려진 서류 이름 → 새 칸 유효기간(개월). 모르면 null */
export function knownDocValidMonths(label: string): number | null {
  const c = label.replace(/\s+/g, '').replace(/\(\d+\)$/, '')
  return KNOWN_EXTRA_DOCS.find((k) => k.label.replace(/\s+/g, '') === c)?.validMonths ?? null
}

function compact(s: string): string {
  return s.replace(/\s+/g, '')
}

const dateMatches = (s: string) => [...s.matchAll(/(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?/g)]

/** '유효기간 …' 부분(라벨 뒤 — 줄이 바뀌어도 날짜 둘까지). start · end 는 라벨부터 그 부분 끝까지의 글자 위치 */
function validityWindow(text: string): { start: number; end: number; body: string } | null {
  const m = /유\s*효\s*기\s*간/.exec(text)
  if (!m) return null
  const from = m.index + m[0].length
  const rest = text.slice(from, from + 90)
  // 라벨 바로 뒤의 ':' · 줄바꿈은 건너뛰고, 날짜가 있는 그 한 줄까지만(다음 줄의 발급일 · 서명 날짜는 넣지 않는다)
  const lead = /^[\s:：]*/.exec(rest)?.[0].length ?? 0
  const lineEnd = rest.indexOf('\n', lead)
  let body = lineEnd >= 0 ? rest.slice(0, lineEnd) : rest
  // 같은 줄에 다음 라벨(발급일 · 확인번호 · 기관 …)이 나오면 거기까지만
  const stop = /(?:발급|발행|교부|출력|확인|인정|인증|등록)\s*(?:일자?|번\s*호)|기\s*관/.exec(body)
  if (stop) body = body.slice(0, stop.index)
  return { start: m.index, end: from + body.length, body }
}

/**
 * D-181: 서류에 찍힌 유효기간의 끝 — '유효기간 : 2024.05.01 ~ 2027.04.30' · '유효기간 2027년 4월 30일까지'.
 * 범위면 '~' 뒤 날짜, 하나뿐이면 그 날짜. 없으면 null(짐작하지 않는다).
 */
export function findValidUntil(text: string): string | null {
  const w = validityWindow(fixDateNoise(text ?? ''))
  if (!w) return null
  const tilde = w.body.search(/[~∼〜]/)
  for (const m of dateMatches(tilde >= 0 ? w.body.slice(tilde) : w.body)) {
    const d = parseKoreanDate(m[0])
    if (d && plausibleUntil(d)) return d
  }
  return null
}

/**
 * 서류의 발급일 — 라벨 뒤의 날짜를 먼저, 없으면 마지막에 나오는 'YYYY년 MM월 DD일'.
 * D-181: 유효기간 부분의 날짜는 발급일로 쓰지 않는다(예전에는 '~ 2027년 4월 30일' 이 발급일이 되어 만료가 3년 늦게 잡혔다).
 * 라벨도 다른 날짜도 없으면 유효기간 범위의 시작일.
 */
export function findIssuedDate(raw: string): string | null {
  const text = fixDateNoise(raw) // D-434 '발급일 2O26. 1O. 2O'
  // D-425 인터넷등기소 '열람일시 : 2026년10월30일 11시12분' · '발행일시' 도 발급일
  const labeled = /(?:발급\s*일자?|발행\s*일(?:자|시)?|교부\s*일자?|출력\s*일(?:자|시)?|열람\s*일(?:자|시)?)\s*[:：]?\s*([0-9년월일.\-/\s]{6,24})/.exec(text)
  const fromLabel = labeled ? parseKoreanDate(labeled[1]) : undefined
  if (fromLabel && plausible(fromLabel)) return fromLabel
  // D-425 등기부는 본문에 취임 · 중임 · 성립 날짜가 가득해 '마지막 날짜' 가 발급일이 아닐 수 있다 — 그런 줄의 날짜는 건너뛰고
  //        (법원 발급본 끝 '2026년 09월 01일 서울중앙지방법원 등기국' · '서기 …' 처럼) 사건 말이 없는 줄의 마지막 날짜만. 없으면 모른다고 둔다
  //        (예전: 중임 날짜를 발급일로 읽어 '법인등기부등본 만료 · 523일 지남' 이 빨갛게 떴다)
  if (/등\s*기\s*사\s*항\s*(?:전부|일부)?\s*증\s*명\s*서|등\s*기\s*부\s*등\s*본/.test(text.slice(0, 600)) && /임\s*원\s*에\s*관\s*한\s*사\s*항|취\s*임|중\s*임/.test(text)) {
    const EVENT = /취\s*임|중\s*임|사\s*임|퇴\s*임|해\s*임|선\s*임|만\s*료|변\s*경|이\s*전|성\s*립|설\s*립|일\s*등\s*기/
    const ds = [...text.matchAll(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)]
    for (let i = ds.length - 1; i >= 0; i -= 1) {
      const at = ds[i].index ?? 0
      const lineStart = text.lastIndexOf('\n', at) + 1
      const lineEnd = text.indexOf('\n', at)
      const line = text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd)
      if (EVENT.test(line)) continue
      const d = parseKoreanDate(ds[i][0])
      if (d && plausible(d)) return d
    }
    return null
  }
  // D-558 대표: "사업자등록증 발급일이 개업연월일로 들어가는 심각한 오류" — 발급일은 맨 아래 '2024년 03월 15일 ○○세무서장' 의 날짜다.
  //   ① 세무서장 · 기관장 바로 앞(없으면 바로 뒤) 날짜를 먼저 — 점 · 줄표 날짜('2024.03.15')도 읽는다
  //   ② '개업연월일 · 설립일 · 생년월일 · 취임일' 처럼 이름표가 붙은 날짜는 발급일이 아니다 — 아래 '마지막 날짜' 에서도 건너뛴다
  //   (예전: 맨 아래 날짜를 못 읽으면 개업연월일이 마지막 날짜라 발급일이 됐다 — 이제는 모른다고 둔다)
  const signed = issuerDate(text)
  if (signed) return signed
  const w = validityWindow(text)
  const body = w ? `${text.slice(0, w.start)} ${text.slice(w.end)}` : text
  const all = [...body.matchAll(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)].filter((m) => !labeledOther(body, m.index ?? 0))
  // D-311 '2024년 01월 01일 ~ 2026년 06월 30일' 같은 기간의 앞 · 끝 날짜는 발급일이 아니다(부가세 과세표준증명의 과세기간이 발급일로 읽혀 바로 '기한 지남' 이 됐다)
  const inRange = (m: RegExpMatchArray) => {
    const at = m.index ?? 0
    const after = body.slice(at + m[0].length, at + m[0].length + 32)
    if (/^\s*[~∼〜～]/.test(after) || /[~∼〜～]\s*$/.test(body.slice(Math.max(0, at - 4), at))) return true
    // D-371 '2025년 1월 1일부터 2027년 12월 31일까지'(임대차 기간) — 끝날이 발급일로 읽혀 앞날짜가 됐다
    return /^\s*부터\s*\d{4}\s*년[^\n]{0,16}?까지/.test(after) || (/^\s*까지/.test(after) && /부터\s*$/.test(body.slice(Math.max(0, at - 6), at)))
  }
  // D-1073 재무제표는 당기 · 전기 결산일이 나란히 적힌다 — 마지막 날짜(전기)가 아니라 가장 최근 날짜로(받자마자 '만료됨' 이 되지 않게)
  if (FS_TITLE.test(text.slice(0, 1500))) {
    const days = all.filter((m) => !inRange(m)).map((m) => parseKoreanDate(m[0])).filter((d): d is string => !!d && plausible(d))
    if (days.length) return days.sort()[days.length - 1]
  }
  for (let i = all.length - 1; i >= 0; i -= 1) {
    if (inRange(all[i])) continue
    const d = parseKoreanDate(all[i][0])
    if (d && plausible(d)) return d
  }
  const tilde = w ? w.body.search(/[~∼〜]/) : -1
  if (w && tilde > 0) {
    const first = dateMatches(w.body.slice(0, tilde))[0]
    const d = first ? parseKoreanDate(first[0]) : undefined
    if (d && plausible(d)) return d
  }
  return null
}

const FS_TITLE = /재\s*무\s*상\s*태\s*표|손\s*익\s*계\s*산\s*서|재\s*무\s*제\s*표|대\s*차\s*대\s*조\s*표/

/** D-558 그 날짜 바로 앞(같은 줄)에 발급일이 아닌 이름표 — 개업연월일 · 설립일 · 생년월일 · 취임일 · 사업연도 · 과세기간 */
const OTHER_DATE_LABEL = /(?:개\s*업|설\s*립|성\s*립|창\s*업|생\s*년|생\s*일|취\s*임|개\s*시|사\s*업\s*연\s*도|과\s*세\s*기\s*간|입\s*사|퇴\s*사)\s*(?:연\s*월\s*일|년\s*월\s*일|일\s*자|일)?\s*[:：)\]]?\s*$/
function labeledOther(text: string, at: number): boolean {
  const lineStart = text.lastIndexOf('\n', at - 1) + 1
  return OTHER_DATE_LABEL.test(text.slice(Math.max(lineStart, at - 24), at))
}

/** D-558 '○○세무서장 · ○○청장 · ○○부장관 · ○○구청장' 처럼 발급 기관 이름으로 끝나는 줄(뒤에 '(인)' · '직인' 은 붙어도 됨 · '전통시장' 같은 말과 헷갈리는 '시장 · 군수' 는 뺐다) */
const ISSUER_LINE = /(?:세\s*무\s*서\s*장|국\s*세\s*청\s*장|[가-힣]{1,10}\s*(?:청|처|부)\s*장(?:\s*관)?|구\s*청\s*장)\s*(?:\(\s*인\s*\)|직\s*인|인)?\s*$/
const ANY_DATE = /(20\d{2})\s*(?:년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일|[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})(?!\d))/g
/** D-558 발급 기관 줄 바로 앞(90자 안 · 없으면 그 줄 · 바로 뒤 40자) 날짜 — 사업자등록증 · 납세증명 · 확인서의 발급일. 기간(~ · 유효기간) · 개업연월일 같은 이름표 날짜는 건너뛴다 */
function issuerDate(text: string): string | null {
  const w = validityWindow(text)
  const lines = text.split('\n')
  let offset = text.length
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    offset -= lines[i].length + (i < lines.length - 1 ? 1 : 0)
    if (!ISSUER_LINE.test(lines[i])) continue
    const lineAt = Math.max(0, offset)
    const issuerAt = lineAt + lines[i].search(ISSUER_LINE)
    const from = Math.max(0, issuerAt - 90)
    const ok = (m: RegExpMatchArray, base: number) => {
      const at = base + (m.index ?? 0)
      if (w && at >= w.start && at < w.end) return false
      const after = text.slice(at + m[0].length, at + m[0].length + 4)
      if (/^\s*[~∼〜～]/.test(after) || /[~∼〜～]\s*$/.test(text.slice(Math.max(0, at - 4), at))) return false
      return !labeledOther(text, at)
    }
    const near = [...text.slice(from, issuerAt).matchAll(ANY_DATE)].filter((m) => ok(m, from))
    const after = near.length ? [] : [...text.slice(issuerAt, issuerAt + 40).matchAll(ANY_DATE)].filter((m) => ok(m, issuerAt))
    const m = near[near.length - 1] ?? after[0]
    if (!m) continue
    const d = `${m[1]}-${String(m[2] ?? m[4]).padStart(2, '0')}-${String(m[3] ?? m[5]).padStart(2, '0')}`
    const mo = Number(d.slice(5, 7))
    const da = Number(d.slice(8, 10))
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31 && plausible(d)) return d
  }
  return null
}

function plausible(ymd: string): boolean {
  const y = Number(ymd.slice(0, 4))
  return y >= 2000 && y <= new Date().getFullYear() + 1
}

/** 유효기간 끝은 앞으로 몇 년 뒤일 수 있다 */
function plausibleUntil(ymd: string): boolean {
  const y = Number(ymd.slice(0, 4))
  return y >= 2000 && y <= new Date().getFullYear() + 12
}

/**
 * 판별.
 * `metas` 는 그 업체의 서류 전부(기본 + 직접 만든 칸). 파일을 받지 않는 칸(휴대폰번호 같은)은 뺀다.
 */
export function classifyDocument(input: { text: string; fileName: string }, metas: DocumentMeta[]): ClassifyResult {
  const text = input.text ?? ''
  const name = input.fileName ?? ''
  const hasText = compact(text).length >= 10
  const scores: Record<string, number> = {}
  const reasons: Record<string, string[]> = {}
  const bump = (key: string, w: number, say: string) => {
    scores[key] = (scores[key] ?? 0) + w
    ;(reasons[key] ??= []).push(say)
  }

  const fileMetas = metas.filter((m) => m.needsFile)
  const labelOf = new Map(fileMetas.map((m) => [m.key, m.label]))

  for (const m of fileMetas) {
    const builtin = BUILTIN_SIGNALS[m.key]
    if (builtin) {
      for (const s of builtin) if (s.re.test(text)) bump(m.key, s.weight, s.say)
      const hint = BUILTIN_NAME_HINTS[m.key]
      if (hint && hint.test(name)) bump(m.key, 2, `파일 이름에 '${m.label}'`)
      continue
    }
    // 직접 만든 칸 — 알려진 서류면 그 문구로, 아니면 칸 이름 자체로
    const known = KNOWN_EXTRA_DOCS.find((k) => compact(k.label) === compact(m.label))
    if (known) {
      for (const s of known.signals) if (s.re.test(text)) bump(m.key, s.weight, s.say)
      if (known.nameHint.test(name)) bump(m.key, 2, `파일 이름에 '${m.label}'`)
    }
    const core = compact(m.label)
    if (core.length >= 2) {
      if (compact(text).includes(core)) bump(m.key, 3, `본문에 '${m.label}'`)
      if (compact(name).includes(core)) bump(m.key, 2, `파일 이름에 '${m.label}'`)
    }
  }

  // 칸은 없는데 무엇인지는 아는 서류
  let suggested: { label: string; score: number; say: string[] } | null = null
  for (const k of KNOWN_EXTRA_DOCS) {
    if (fileMetas.some((m) => compact(m.label) === compact(k.label))) continue
    let sc = 0
    const say: string[] = []
    for (const s of k.signals) if (s.re.test(text)) { sc += s.weight; say.push(s.say) }
    if (k.nameHint.test(name)) { sc += 2; say.push(`파일 이름에 '${k.label}'`) }
    if (sc > (suggested?.score ?? 0)) suggested = { label: k.label, score: sc, say }
  }

  // D-371 건물 · 토지 등기부는 법인 등기부 칸이 아니다(제목이 같다)
  if (hasText && looksLikeRealEstateRegistry(text)) delete scores.corporateRegistry
  // 이노비즈 · 메인비즈 확인서도 '중소벤처기업부 · 중소기업 · 유효기간' 이 있다 — 중소기업확인서 제목이 없으면 그 칸으로 보지 않는다
  if (hasText && /혁신형\s*중소기업|이노\s*비즈|메인\s*비즈|INNO-?BIZ|MAIN-?BIZ/i.test(text) && !/(?<!혁신형\s*)중소기업\s*(?:\(소상공인\)\s*)?확인서/.test(text)) delete scores.smeCertificate
  // 사업자등록증과 등기부등본은 서로를 밀어낸다 — 둘 다 보이면 제목이 있는 쪽
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1])
  const top = ranked[0]
  const second = ranked[1]
  const issuedAt = hasText ? findIssuedDate(text) : null

  if (!top || top[1] === 0) {
    if (suggested && suggested.score >= 3) {
      return {
        key: null,
        confidence: 'maybe',
        reason: `'${suggested.label}' 로 보입니다 — 이 업체에 그 칸이 없습니다 (${suggested.say.join(', ')})`,
        issuedAt,
        suggestedLabel: suggested.label,
        scores,
      }
    }
    return {
      key: null,
      confidence: 'unknown',
      reason: hasText ? '아는 문구가 없습니다' : '글자를 읽지 못했습니다 — 파일 이름에도 힌트가 없습니다',
      issuedAt,
      suggestedLabel: null,
      scores,
    }
  }

  const [key, score] = top
  const margin = score - (second?.[1] ?? 0)
  const why = (reasons[key] ?? []).join(', ')
  // 칸이 없는 알려진 서류가 더 강하면 그쪽을 말한다
  if (suggested && suggested.score > score && suggested.score >= 3) {
    return {
      key: null,
      confidence: 'maybe',
      reason: `'${suggested.label}' 로 보입니다 — 이 업체에 그 칸이 없습니다 (${suggested.say.join(', ')})`,
      issuedAt,
      suggestedLabel: suggested.label,
      scores,
    }
  }
  // 글자를 못 읽고 이름만 맞으면 확인이 필요하다
  if (!hasText) {
    return { key, confidence: 'maybe', reason: `${why} — 글자는 읽지 못했습니다`, issuedAt, suggestedLabel: null, scores }
  }
  if (score >= 3 && margin >= 2) {
    return { key, confidence: 'sure', reason: why, issuedAt, suggestedLabel: null, scores }
  }
  if (score >= 2) {
    const rival = second ? ` (${labelOf.get(second[0]) ?? second[0]} 일 수도 있습니다)` : ''
    return { key, confidence: 'maybe', reason: `${why}${rival}`, issuedAt, suggestedLabel: null, scores }
  }
  return { key, confidence: 'unknown', reason: `${why} — 근거가 약합니다`, issuedAt, suggestedLabel: null, scores }
}

/* ------------------------------------------------------------------ */
/* D-146: 서류 제목으로 칸 정하기                                          */
/* ------------------------------------------------------------------ */

/**
 * 대표 지시(D-146): 서류는 맨 위에 무슨 서류인지 적혀 있다(사업자등록증 · 등기사항전부증명서 …).
 * 그 제목으로 칸을 정하고, 맞는 칸이 없으면 그 이름으로 새 칸을 만들어 올린다. 도무지 모르겠으면 '기타 · 확인 필요'.
 * 이름이 맞지 않는 칸(대표자 신분증 칸에 졸업증명서)에는 넣지 않는다 — 낱말 점수만으로 기본 칸을 고르지 않는다.
 */

export const OTHER_DOC_LABEL = '기타 · 확인 필요'

/** 기본 칸의 제목 — 이 제목이 보이면 그 칸 */
const TITLE_TO_KEY: [RegExp, DocumentKey][] = [
  [/^사업자등록증$/, 'businessRegistration'],
  [/^(?:법인)?등기사항(?:전부|일부)?증명서|^(?:법인)?등기부등본/, 'corporateRegistry'],
  [/^(?:주민등록증|운전면허증|여권)(?:사본)?$|^(?:대표자)?신분증(?:사본)?$/, 'representativeId'],
  [/^중소기업(?:\(소상공인\))?확인서/, 'smeCertificate'],
  [/자격득실확인서$|^건강보험자격득실/, 'healthInsurance'],
  // D-428 고용보험 '피보험자격 이력 내역서' · '피보험자 내역' 도 명부 칸(취득 · 상실일이 있는 직원 목록 — 고용지원금 서류)
  // D-456 고용보험 '피보험자격 취득자 명단' 도 명부 칸
  [/가입자명부$|^4대(?:사회)?보험(?:사업장)?가입자|피보험자명부$|피보험자격(?:이력)?(?:내역서?)?$|피보험자(?:내역|목록)(?:서)?$|피보험자격취득자(?:명단|명부)$/, 'payrollRoster'],
  [/기업종합보고서$|^CRETOP/i, 'cretopReport'],
  // D-429 '재무제표 확인원' · '결산서' 도 재무제표 칸
  [/^(?:표준)?재무제표(?:증명(?:원)?|확인원|확인서)?$|^재무상태표$|^손익계산서$|^결산서$|^(?:재무)?결산보고서$/, 'financialStatements'],
]

/** 제목이 끝나는 모양 — '…증명서' '…확인서' '…등본' '…명부' … */
const TITLE_END = /(증명서|증명원|증명|확인서|확인원|인정서|인증서|등록증|등본|초본|명부|보고서|계약서|신고서|신청서|명세서|내역서|결과서|계획서|통지서|사본|정관|원부|대장|면허증|허가증|자격증|증서|재무제표|계산서|상태표|등록증명|영수증|규칙|규정)$/
/** 제목이 아닌 줄(머리 · 안내 문구) */
const NOT_TITLE = /^(발급번호|문서확인번호|접수번호|확인번호|페이지|쪽|page|발행|민원|정부24|홈택스|국세청|대법원|인터넷등기소|본증명서|이증명서|위와같이|아래와같이)/i

function compactTitle(s: string): string {
  // D-342 '[ √ ]근로소득 원천징수영수증' 처럼 고른 표시(√ · ■ · □)가 붙은 제목도
  return s.replace(/[\s·ㆍ.,:：\-_()（）\[\]「」『』<>《》"'“”√✓✔☑■□]/g, '')
}

/** 서류 글 맨 위에서 제목을 찾는다(없으면 null) */
export function documentTitle(text: string): string | null {
  const lines = (text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 18)
  for (const line of lines) {
    // D-148: '1. 근로계약서' · '① 첨부 서류' 같은 목록 줄은 제목이 아니다
    if (/^(?:\d{1,2}|[①-⑳]|[가-하])\s*[.)]\s*\S/.test(line)) continue
    // '사 업 자 등 록 증' 처럼 띄어 쓴 제목도 붙여서 본다 · 괄호 안 부제(법인사업자)는 뺀다
    const c = compactTitle(line.replace(/\([^)]{0,20}\)/g, ''))
    // D-148: '정 관' 은 두 글자지만 제목이다
    if ((c.length < 3 && c !== '정관') || c.length > 22) continue
    if (NOT_TITLE.test(c)) continue
    // '본 규칙' · '관련 규정' 같은 본문 조각은 제목이 아니다
    if (/^(?:본|이|위|동|관련|해당|내부)?(?:규칙|규정|영수증)$/.test(c)) continue
    if (!/^[가-힣A-Za-z0-9]+$/.test(c)) continue
    if (!/[가-힣]{2}/.test(c)) continue
    if (TITLE_END.test(c) || TITLE_TO_KEY.some(([re]) => re.test(c))) return c
  }
  return null
}

/**
 * D-429 새 칸 이름은 서류에 적힌 띄어쓰기대로 — '고용·산재보험료 완납증명서'(예전 '고용산재보험료완납증명서').
 * 9자 이상 · 두세 낱말(낱말마다 두 글자 이상)일 때만. 한 글자씩 띄운 제목('사 업 자')이나 짧은 이름은 붙인 그대로.
 */
function spacedTitle(text: string, compactName: string): string {
  if (compactName.length < 9) return compactName
  for (const raw of (text ?? '').split(/\r?\n/).slice(0, 18)) {
    const o = raw.replace(/\([^)]{0,20}\)/g, '').replace(/\s+/g, ' ').trim()
    if (compactTitle(o) !== compactName) continue
    const words = o.split(' ')
    return words.length >= 2 && words.length <= 4 && words.every((w) => w.replace(/[·ㆍ.,]/g, '').length >= 2) ? o : compactName
  }
  return compactName
}

/** D-148: 끝말만 남은 이름 — 이것만으로는 무슨 서류인지 모른다('사업자 등록증' 을 띄어 쓰면 '등록증' 만 남았다) */
const GENERIC_TITLE = /^(등록증|확인서|확인원|증명서|증명원|증명|사본|명부|보고서|계약서|신고서|신청서|명세서|내역서|결과서|계획서|통지서|등본|초본|원부|대장|증서|계산서|인증서|인정서|영수증|규칙|규정)$/

/** 파일 이름에서 서류 이름 — '사업자등록증_샤인디자인_2026.pdf' → 사업자등록증 · '사업자 등록증.pdf' → 사업자등록증 */
export function titleFromFileName(fileName: string): string | null {
  const base = (fileName ?? '').replace(/\.[A-Za-z0-9]{1,5}$/, '')
  const parts = base.split(/[\s_\-.()\[\]]+/).filter(Boolean)
  // 띄어 쓴 이름은 붙여서 본다 — 이어진 1~4 낱말을 모두 후보로
  const cands: { c: string; n: number }[] = []
  for (let n = 1; n <= Math.min(4, parts.length); n += 1) {
    for (let i = 0; i + n <= parts.length; i += 1) {
      const c = compactTitle(parts.slice(i, i + n).join(''))
      if (c.length >= 3 && c.length <= 22 && /[가-힣]{2}/.test(c) && (TITLE_END.test(c) || TITLE_TO_KEY.some(([re]) => re.test(c)))) cands.push({ c, n })
    }
  }
  // 기본 칸 · 알려진 서류 이름이 먼저(가장 짧게), 그다음 끝말만 남지 않은 가장 짧은 이름
  const known = cands.find(({ c }) => TITLE_TO_KEY.some(([re]) => re.test(c)) || KNOWN_EXTRA_DOCS.some((k) => compactTitle(k.label) === c))
  if (known) return known.c
  return cands.find(({ c }) => !GENERIC_TITLE.test(c))?.c ?? null
}

/**
 * D-448 글자 인식이 제목 한두 글자를 잘못 읽은 것('사럼사등록증' · '남세증명서') — 알려진 서류 이름과 자모가 조금만 다르면 그 이름으로.
 * 자모(초성 · 중성 · 종성)로 풀어 고친 수를 센다 — 자모 10개 미만은 1개, 16개 미만은 2개, 그 이상은 3개까지. 가장 가까운 이름이 하나뿐일 때만.
 */
const FUZZY_TITLES = ['사업자등록증', '등기사항전부증명서', '등기사항일부증명서', '법인등기부등본', '주민등록증', '운전면허증', '중소기업확인서', '건강보험자격득실확인서', '사업장가입자명부', '4대보험가입자명부', '기업종합보고서', '표준재무제표증명', '재무상태표', '손익계산서']
export function fuzzyKnownTitle(title: string): string | null {
  if (!/^[가-힣0-9]{4,16}$/.test(title)) return null
  const names = [...new Set([...FUZZY_TITLES, ...KNOWN_EXTRA_DOCS.map((k) => compactTitle(k.label))])]
  const t = jamoOf(title)
  const scored = names.map((n) => ({ n, d: editDistance(t, jamoOf(n)), len: jamoOf(n).length })).filter((x) => Math.abs(x.n.length - title.length) <= 1 && x.d > 0).sort((a, b) => a.d - b.d)
  const best = scored[0]
  if (!best) return null
  const limit = best.len < 10 ? 1 : best.len < 16 ? 2 : 3
  if (best.d > limit || (scored[1] && scored[1].d === best.d)) return null
  return best.n
}

/**
 * D-452 스캔 글자 인식이 깬 제목 · 이름표를 읽기 전에 바로잡는다 — 맨 위 4줄의 제목('숭소기업 확인서' → 중소기업확인서)과
 * 줄 맨 앞 이름표('유흡기간' → 유효기간). 이름표는 비슷한 다른 이름표와 헷갈릴 일이 없는 것만(인정번호 ↔ 인증번호 같은 짝은 고치지 않는다).
 */
const OCR_LABELS = ['유효기간', '발급일자', '개업연월일', '사업장소재지', '기업규모', '등록번호']
export function fixOcrHeads(text: string): string {
  let seen = 0
  return String(text || '').split('\n').map((line) => {
    const t = line.trim()
    if (!t) return line
    seen += 1
    if (seen <= 4) {
      const c = compactTitle(t.replace(/\([^)]{0,20}\)/g, ''))
      if (/^[가-힣]{4,16}$/.test(c) && !TITLE_TO_KEY.some(([re]) => re.test(c)) && !knownDocForTitle(c)) {
        const fx = fuzzyKnownTitle(c)
        if (fx) return fx
      }
    }
    const m = /^([가-힣]{3,6})(?=\s*[:：]|\s)/.exec(t)
    if (m && !OCR_LABELS.includes(m[1])) {
      const w = jamoOf(m[1])
      const best = OCR_LABELS.filter((l) => l.length === m[1].length).map((l) => ({ l, d: editDistance(w, jamoOf(l)), n: jamoOf(l).length })).sort((a, b) => a.d - b.d)[0]
      if (best && best.d >= 1 && best.d <= (best.n >= 8 ? 2 : 1)) return line.replace(m[1], best.l)
    }
    return line
  }).join('\n')
}

/** D-148: 제목 → 알려진 서류. 맞는 신호 점수가 3 이상인 것 중 가장 높은 것(같으면 이름이 긴 것 — '지방세 납세증명서' 가 '납세증명서' 보다 먼저) */
function knownDocForTitle(title: string): (typeof KNOWN_EXTRA_DOCS)[number] | undefined {
  const exact = KNOWN_EXTRA_DOCS.find((k) => compactTitle(k.label) === title)
  if (exact) return exact
  let best: { k: (typeof KNOWN_EXTRA_DOCS)[number]; score: number } | null = null
  for (const k of KNOWN_EXTRA_DOCS) {
    const score = k.signals.reduce((sum, sg) => sum + (sg.re.test(title) ? sg.weight : 0), 0)
    if (score < 3) continue
    if (!best || score > best.score || (score === best.score && k.label.length > best.k.label.length)) best = { k, score }
  }
  return best?.k
}

export type DocPlacement =
  | { kind: 'existing'; key: DocumentKey; label: string; sure: boolean; reason: string; issuedAt: string | null; validUntil?: string | null }
  | { kind: 'new'; label: string; sure: boolean; reason: string; issuedAt: string | null; validUntil?: string | null }

/** 서류 하나 → 어느 칸(있는 칸 · 새 칸 · 기타). D-181: 서류에 유효기간 끝이 찍혀 있으면 함께 */
export function placeDocument(input0: { text: string; fileName: string }, metas: DocumentMeta[]): DocPlacement {
  // D-452 스캔 글자 인식이 깬 제목 · 이름표를 먼저 바로잡는다
  const input = { ...input0, text: fixOcrHeads(input0.text ?? '') }
  const p = placeDocumentBase(input, metas)
  const text = input.text ?? ''
  const validUntil = compact(text).length >= 10 ? findValidUntil(text) : null
  return validUntil ? { ...p, validUntil } : p
}

/**
 * D-378 제목이 22자보다 길어 documentTitle 이 건너뛰는 서식 — 맨 위 몇 줄에 있으면 그 서류(아래 줄의 '세액감면 신청서' 같은 부표 제목으로 가지 않게).
 */
const LONG_TITLES: [RegExp, string][] = [
  [/종\s*합\s*소\s*득\s*세[\s\S]{0,40}?과\s*세\s*표\s*준\s*확\s*정\s*신\s*고/, '종합소득세 신고서'],
  [/법\s*인\s*세\s*과\s*세\s*표\s*준\s*및\s*세\s*액\s*(?:신\s*고\s*서|조\s*정\s*계\s*산\s*서)/, '세무조정계산서'],
  // D-395 '일반과세자 부가가치세 [ ]예정 [√]확정 … 신고서' — 제목이 길어 22자 안에서 못 찾았다
  [/(?:일\s*반|간\s*이)\s*과\s*세\s*자\s*부\s*가\s*가\s*치\s*세[^\n]{0,60}?신\s*고\s*서/, '부가가치세 신고서'],
]

function longTitleOf(text: string): string | null {
  const head = (text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6).join('\n')
  const long = LONG_TITLES.find(([re]) => re.test(head))?.[1] ?? null
  if (long) return long
  // D-1110 '특 허 증' — 세 글자라 제목 찾기가 지나친다. 그 줄에 그 말만 있고 등록번호(10-1234567)가 있으면 특허증
  if (/(?:^|\n)\s*특\s*허\s*증\s*(?:\n|$)/.test(head) && /\d{2}-\d{7}(?!\d)/.test(text)) return '특허증'
  // D-381 신용점수 조회서 — 제목('…신용정보 조회서' · '나의 신용') 모양이 제각각이라 '신용점수 812점' + 기관 이름으로 알아본다
  return readCreditScore(text) ? '대표 신용점수 조회' : null
}

function placeDocumentBase(input: { text: string; fileName: string }, metas: DocumentMeta[]): DocPlacement {
  const text = input.text ?? ''
  const hasText = compact(text).length >= 10
  const issuedAt = hasText ? findIssuedDate(text) : null
  const fileMetas = metas.filter((m) => m.needsFile)
  const long = hasText ? longTitleOf(text) : null
  if (long) {
    const same = fileMetas.find((m) => compactTitle(m.label).replace(/\(\d+\)$/, '') === compactTitle(long))
    if (same) return { kind: 'existing', key: same.key, label: same.label, sure: true, reason: `서류 제목 '${long}' — 같은 이름의 칸`, issuedAt }
    return { kind: 'new', label: long, sure: true, reason: `서류 제목 '${long}' — 그 이름으로 새 칸`, issuedAt }
  }
  const fromText = hasText ? documentTitle(text) : null
  let title = fromText ?? titleFromFileName(input.fileName)
  let how = fromText ? '서류 제목' : '파일 이름'
  // D-448 알아보지 못한 제목이 알려진 서류 이름과 자모 한두 개 차이면(스캔 글자 인식) 그 이름으로
  if (fromText && title) {
    const t0 = title
    const recognized = TITLE_TO_KEY.some(([re]) => re.test(t0)) || fileMetas.some((m) => compactTitle(m.label).replace(/\(\d+\)$/, '') === t0) || !!knownDocForTitle(t0)
    const fixed = recognized ? null : fuzzyKnownTitle(t0)
    if (fixed) {
      title = fixed
      how = `서류 제목(글자 인식 '${t0}' → 비슷한 이름)`
    }
  }
  if (title) {
    // D-371 '등기사항전부증명서 - 건물' 은 법인 등기부 칸이 아니다 — 아래 '부동산 등기사항증명서' 로
    const estate = looksLikeRealEstateRegistry(hasText ? text : title)
    const builtin = TITLE_TO_KEY.find(([re, k]) => re.test(title) && !(k === 'corporateRegistry' && estate))
    const meta = builtin ? fileMetas.find((m) => m.key === builtin[1]) : null
    if (meta) {
      // D-168: 파일 이름으로 정했어도 내용 낱말 판별이 같은 칸을 가리키면 '확실'
      const agree = !fromText && hasText ? classifyDocument(input, metas) : null
      const both = Boolean(agree && agree.key === meta.key && agree.confidence !== 'unknown')
      return { kind: 'existing', key: meta.key, label: meta.label, sure: Boolean(fromText) || both, reason: `${how} '${title}'${both ? ' · 내용도 같은 서류' : ''}`, issuedAt }
    }
    // 이름이 같은 칸(직접 만든 칸 · 기본 칸 이름)
    const same = fileMetas.find((m) => compactTitle(m.label) === title || (title.length >= 4 && compactTitle(m.label).replace(/\(\d+\)$/, '') === title))
    if (same) return { kind: 'existing', key: same.key, label: same.label, sure: Boolean(fromText), reason: `${how} '${title}' — 같은 이름의 칸`, issuedAt }
    const known = estate && /등기/.test(title) ? KNOWN_EXTRA_DOCS.find((k) => k.label === '부동산 등기사항증명서') : knownDocForTitle(title)
    return { kind: 'new', label: known?.label ?? (fromText ? spacedTitle(text, title) : title), sure: Boolean(fromText), reason: `${how} '${title}' — 그 이름으로 새 칸`, issuedAt }
  }
  // 제목이 없으면 — 낱말 판별이 '확실' 할 때만 기본 칸, 아니면 기타
  const r = classifyDocument(input, metas)
  // D-168: 사업자등록번호가 검증 숫자까지 맞고 '사업자' · '등록번호' 낱말이 같이 있으면 사업자등록증으로 확실(스캔이어도)
  if ((r.key === 'businessRegistration' || r.key === null) && r.confidence !== 'sure' && /사업자|등록번호/.test(compact(text)) && !/(증명|확인서|신고|납세|부가가치세|원천|보험|재무|계약|명부|등기)/.test(compact(text)) && (text.match(/\d{3}\s*-\s*\d{2}\s*-\s*\d{5}/g) ?? []).some((v) => bizNoChecksumOk(v))) {
    const meta = fileMetas.find((m) => m.key === 'businessRegistration')
    if (meta) return { kind: 'existing', key: meta.key, label: meta.label, sure: true, reason: `${r.reason} · 사업자등록번호 검증 맞음`, issuedAt }
  }
  if (r.key && r.confidence === 'sure') return { kind: 'existing', key: r.key, label: fileMetas.find((m) => m.key === r.key)?.label ?? '', sure: true, reason: r.reason, issuedAt }
  if (r.suggestedLabel && r.confidence !== 'unknown') return { kind: 'new', label: r.suggestedLabel, sure: false, reason: r.reason, issuedAt }
  return { kind: 'new', label: OTHER_DOC_LABEL, sure: false, reason: hasText ? '제목을 찾지 못했어요 — 열어 보고 맞는 이름으로 바꿔 주세요' : '글자를 읽지 못했어요 — 열어 보고 맞는 이름으로 바꿔 주세요', issuedAt }
}
