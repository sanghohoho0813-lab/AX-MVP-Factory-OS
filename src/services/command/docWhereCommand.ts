/**
 * D-825 서류 발급처 묻기 — '사업자등록증은 어디서 떼' · '납세증명서 어디서 발급받아' · '등기부등본 떼는 법'.
 *
 * 컨설턴트가 고객에게 가장 자주 받는 물음인데 규칙 답이 없어 AI 로만 넘어갔다(AI 가 꺼지면 '못 답했어요').
 * 발급처는 이미 프로그램 안에 있다 — 서류 요청 문구 · 정책자금 · 지원사업 신청 서류가 쓰는 표.
 * 여기서는 말 → 서류 열쇠만 가린다(가벼운 정규식). 글은 실행할 때 그 표에서 그대로 읽는다(`docWhereRun` — 새 사실을 짓지 않는다).
 * 규칙만(AI 아님) · 사람 이름 · 번호를 쓰지 않는다.
 */
import { dropLeadFiller } from '../homeAsk/todoCommand'

export type DocWhereKey =
  | 'bizReg'
  | 'financial'
  | 'vat'
  | 'localTax'
  | 'insurancePaid'
  | 'taxClear'
  | 'insuranceList'
  | 'healthInsurance'
  | 'ownDeed'
  | 'corpRegistry'
  | 'corpSeal'
  | 'smeCertificate'
  | 'ventureCert'
  | 'exportProof'
  | 'patentCert'
  | 'labCert'
  | 'shareholders'

export interface DocWhereAsk {
  keys: DocWhereKey[]
  /** 화면에 보일 '알아들은 것' */
  heard: string
}

/** 서류를 부르는 말 → 열쇠(앞의 것이 먼저 — 좁은 이름이 넓은 이름보다 먼저) */
const DOCS: readonly [DocWhereKey, RegExp][] = [
  ['bizReg', /사업자\s*등록증(?!명)|사업자등록\s*증명/],
  ['financial', /재무제표/],
  ['vat', /부가(?:가치)?세\s*과세\s*표준|과세\s*표준\s*증명|부가세\s*증명/],
  ['localTax', /지방세/],
  ['insurancePaid', /(?:4대|사대)\s*보험\s*완납|완납\s*증명/],
  ['taxClear', /납세\s*증명|국세\s*(?:(?:및|와|과|랑|하고|·|,)?\s*지방세\s*)?완납/],
  ['insuranceList', /(?:4대|사대)\s*보험.{0,8}명부|가입자\s*명부/],
  ['healthInsurance', /건강\s*보험.{0,8}(?:득실|자격)|득실\s*확인/],
  ['ownDeed', /(?:건물|부동산|토지)\s*등기/],
  ['corpRegistry', /등기부|등기\s*사항|법인\s*등기/],
  ['corpSeal', /인감\s*증명/],
  ['smeCertificate', /중소기업\s*확인서/],
  ['ventureCert', /벤처(?:기업)?\s*확인서/],
  ['exportProof', /수출\s*실적/],
  ['patentCert', /특허증|특허\s*등록\s*원부/],
  ['labCert', /연구소\s*인정서/],
  ['shareholders', /주주\s*명부/],
]

/** 어디서 · 어떻게 떼는지 묻는 꼬리 */
const WHERE_ASK = /(?:어디서|어디에서|어디\s*가서|어디로|어떻게|어디)\s*(?:.{0,6})?(?:떼|뗄|뗍|발급|받아|받나|받는|받을|받지|뽑|출력|구해|나와)|발급\s*(?:처|방법|받는\s*(?:법|곳|방법))|떼는\s*(?:법|곳|방법)|뽑는\s*(?:법|곳|방법)|발급\s*(?:은|는)?\s*어디/
/** 이미 했다는 말 · 시킨 말 · 우리 서류함 이야기는 아니다 */
const NOT = /(받았어|받았습니다|받음|떼었|뗐|올렸|올려\s*줘|넣어\s*줘|요청해|부탁해|보내\s*줘|서류함|폴더|올리기\s*링크|일정에|할\s*일)/

/** 이 말이 서류 발급처를 묻는가 — 서류 이름과 묻는 꼬리가 둘 다 있을 때만 */
export function docWhereAsk(text: string): DocWhereAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~?]+$/, '').trim()
  if (t.length < 6 || t.length > 50 || !WHERE_ASK.test(t) || NOT.test(t)) return null
  const keys: DocWhereKey[] = []
  for (const [key, re] of DOCS) if (re.test(t) && !keys.includes(key)) keys.push(key)
  // 좁은 이름이 잡히면 넓은 이름은 뺀다('건물 등기' ⊂ '등기' · '지방세 납세증명' ⊂ '납세증명' · '4대보험 완납증명' ⊂ '납세 · 완납')
  const drop = (narrow: DocWhereKey, wide: DocWhereKey) => {
    if (keys.includes(narrow) && keys.includes(wide)) keys.splice(keys.indexOf(wide), 1)
  }
  drop('ownDeed', 'corpRegistry')
  // D-839 '국세 완납증명서' 는 납세증명서 · '지방세 완납증명서' 는 지방세 납세증명서다 — 4대보험을 말하지 않았으면 4대보험 완납증명서가 아니다
  //   (전에는 '완납 증명' 만 보고 4대보험 발급처를 답했다 — 틀린 발급처를 알려 주던 것)
  if (/국세|지방세/.test(t) && !/(?:4대|사대|건강|연금|고용|산재)\s*보험/.test(t) && keys.includes('insurancePaid')) keys.splice(keys.indexOf('insurancePaid'), 1)
  // 국세를 따로 말했으면('국세 · 지방세 완납증명서') 둘 다 남긴다
  if (!/국세/.test(t)) drop('localTax', 'taxClear')
  drop('insurancePaid', 'taxClear')
  if (keys.length === 0) return null
  return { keys: keys.slice(0, 4), heard: '서류 발급처' }
}

export const DOC_WHERE_KEYS: readonly DocWhereKey[] = DOCS.map(([k]) => k)
