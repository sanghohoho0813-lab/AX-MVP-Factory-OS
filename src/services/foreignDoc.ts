/**
 * D-476 다른 회사 서류 가려내기 — 대표 "서류는 대충 올려도 알아서".
 *
 * 폴더째 올리면 다른 고객사의 사업자등록증 · 납세증명서가 섞일 수 있다. 예전에는 비어 있던 대표자 · 주소 · 업태 칸에 그 회사 값이 말없이 들어가고,
 * 납세증명서 칸에 들어가 정책자금 '체납 없음' 근거로도 쓰였다.
 *  - 서류 주인의 번호가 적힌 서류(사업자등록증 · 사업자등록증명 · 납세증명서 · 완납증명서 · 확인서 · 인정서 · 홈택스 증명)만 본다.
 *  - 확실하게 읽힌 사업자등록번호(글 PDF 는 번호 하나 · 스캔은 두 번 읽어 같음 · 검증 숫자 맞음)가 이 업체 번호와 다르고,
 *    글 어디에도 이 업체 번호가 없을 때만 '다른 회사 서류' 로 본다(계약서처럼 두 회사가 같이 적힌 서류는 그대로).
 *  - 이 업체 번호: 업체 기록의 번호(검증 숫자 맞음) — 없으면 이번 묶음의 사업자등록증 가운데 이름이 이 업체와 맞는 것 하나.
 * 규칙 계산 — 외부 호출 없음.
 */
import { bizNoChecksumOk, formatBizNoDigits, readBusinessNumber } from './bizNoRead'
import { companyKey, nameKey } from './docOwner'
import { isBizRegCertificate, parseKoreanBusinessDocument } from './koreanDocParser'

/** 회사 이름 · 번호 · 대표자 · 주소가 같이 적힌 증명서 · 확인서(사업자등록증 · 등기부 말고) — D-475 맞춰 보기 · D-476 다른 회사 가려내기 */
export const ID_CERT_RE =
  /납\s*세\s*증\s*명|완\s*납\s*증\s*명|중\s*소\s*기\s*업\s*(?:\(\s*소\s*상\s*공\s*인\s*\)\s*)?확\s*인|소\s*상\s*공\s*인\s*확\s*인|벤\s*처\s*기\s*업\s*확\s*인|이\s*노\s*비\s*즈|메\s*인\s*비\s*즈|여\s*성\s*기\s*업\s*확\s*인|연\s*구\s*(?:소|개\s*발\s*전\s*담\s*부\s*서)\s*인\s*정|과\s*세\s*표\s*준\s*증\s*명|소\s*득\s*금\s*액\s*증\s*명|표\s*준\s*재\s*무\s*제\s*표\s*증\s*명/

const BIZ_REG_TITLE = /사\s*업\s*자\s*등\s*록\s*증/

export interface ForeignDoc {
  /** 서류에 적힌 번호(000-00-00000) */
  no: string
  /** 서류에 적힌 회사 이름(못 읽으면 '') */
  name: string
}

interface DocLike {
  key: string
  text: string
  /** 'ocr' 이면 스캔 — 번호는 두 번 읽어 같아야 확실(번호 다시 읽기 줄이 없어도) */
  method?: string
}

const digits = (v: string) => v.replace(/\D/g, '')

/** 서류 주인의 번호가 적힌 서류인가 */
function namesHolder(doc: DocLike): boolean {
  const head = doc.text.slice(0, 600)
  return doc.key === 'businessRegistration' || isBizRegCertificate(doc.text) || BIZ_REG_TITLE.test(head) || ID_CERT_RE.test(head)
}

/** 확실하게 읽힌 서류 주인의 번호(숫자 10자리) — 모르면 '' */
function holderNo(doc: DocLike): string {
  if (!namesHolder(doc)) return ''
  const r = readBusinessNumber(doc.text, doc.method === 'ocr' ? { scanned: true } : {})
  const d = digits(r.value)
  return r.sure && d.length === 10 && bizNoChecksumOk(d) ? d : ''
}

/** 이 업체 사업자등록번호(숫자 10자리) — 업체 기록 · 없으면 이번 묶음 사업자등록증 가운데 이름이 맞는 것 하나 · 모르면 '' */
export function companyNoAnchor(record: { businessNumber: string; companyName: string }, docs: readonly DocLike[]): string {
  const own = digits(record.businessNumber)
  if (own.length === 10 && bizNoChecksumOk(own)) return own
  const mine = companyKey(record.companyName)
  if (!mine) return ''
  const found = new Set<string>()
  for (const d of docs) {
    if (!(d.key === 'businessRegistration' || isBizRegCertificate(d.text) || BIZ_REG_TITLE.test(d.text.slice(0, 600)))) continue
    const no = holderNo(d)
    const name = companyKey(parseKoreanBusinessDocument(d.text).companyName ?? '')
    if (no && name && (name.includes(mine) || mine.includes(name))) found.add(no)
  }
  return found.size === 1 ? [...found][0] : ''
}

/**
 * 이 서류가 다른 회사 것인가 — 아니면 null.
 * 서류의 회사 이름이 이 업체 이름과 같으면(띄어쓰기 · (주) 빼고) 다른 회사로 보지 않는다 — 업체 번호를 잘못 적어 둔 것일 수 있어 예전처럼 '어느 쪽이 맞나요' 로 묻는다.
 */
export function foreignDocOf(doc: DocLike, anchor: string, companyName = ''): ForeignDoc | null {
  if (anchor.length !== 10) return null
  const no = holderNo(doc)
  if (!no || no === anchor) return null
  if (digits(doc.text).includes(anchor)) return null
  const name = (parseKoreanBusinessDocument(doc.text).companyName ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)
  if (name && companyName && companyKey(name) === companyKey(companyName)) return null
  return { no: formatBizNoDigits(no), name }
}

/** D-1083 회사 숫자가 들어 있는 서류 — 재무제표 · 가입자 명부 · 주주명부 · 세금 신고서(번호가 없거나 작게 적혀 있어 이름으로 가린다) */
const VALUE_DOC_KEYS = new Set(['financialStatements', 'payrollRoster', 'healthInsurance'])
const VALUE_DOC_TITLE =
  /재\s*무\s*상\s*태\s*표|대\s*차\s*대\s*조\s*표|손\s*익\s*계\s*산\s*서|가\s*입\s*자\s*명\s*부|피\s*보\s*험\s*자\s*명\s*부|주\s*주\s*명\s*부|원\s*천\s*징\s*수\s*이\s*행\s*상\s*황|부\s*가\s*가\s*치\s*세[^\n]{0,16}신\s*고\s*서|법\s*인\s*세[^\n]{0,24}신\s*고\s*서|사\s*업\s*장\s*현\s*황\s*신\s*고|세\s*무\s*조\s*정\s*계\s*산\s*서/

const OWNER_LABEL = /(?:^|[\s(（\[|])(?:회\s*사\s*명|상\s*호\s*(?:\(\s*법\s*인\s*명\s*\)|명)?|법\s*인\s*명(?:\s*\(\s*상\s*호\s*\))?|사\s*업\s*장\s*명(?:\s*칭)?|업\s*체\s*명)[ ]*(?:[:：]|[ \t])[ \t]*([^\n\t]{2,60})/gm
/** '주식회사 한솔테크 (단위 : 원)' — 재무제표 머리의 이름표 없는 줄 */
const OWNER_UNIT_LINE = /^[ \t]*((?:주식회사|㈜|\(주\))[ ]*[가-힣A-Za-z0-9&·.]{2,20}|[가-힣A-Za-z0-9&·.]{2,20}[ ]*(?:주식회사|㈜|\(주\)))[ \t]*[(（]?[ ]*단\s*위/m
const NOT_A_NAME = /^(?:성\s*명|이름|주민|자격|번호|사업|취득|상실|입사|단\s*위|과\s*목|제\s*\d|소재지|주\s*소|업태|종목|대표|구분|전화|국민연금|건강보험|고용보험|산재보험|기준|\d)/

/** 서류에 이름표('회사명 : …')와 함께 적힌 회사 이름들 — 없으면 [] */
export function writtenOwners(text: string): string[] {
  const out: string[] = []
  const add = (raw: string) => {
    const v = raw
      .split(/[(（]\s*단\s*위|\s단\s*위\s*[:：]|\s{2,}|사업자|사업장|관리\s*번호|등록\s*번호|법인\s*등록|성\s*명|대\s*표|작\s*성|기\s*준\s*일|전\s*화|주\s*소|소\s*재\s*지|\d{3,}/)[0]
      .replace(/[:：|,·\s]+$/g, '')
      .trim()
      .slice(0, 30)
    if (!v || NOT_A_NAME.test(v) || nameKey(v).length < 2) return
    out.push(v)
  }
  const head = text.slice(0, 6000)
  for (const m of head.matchAll(OWNER_LABEL)) add(m[1])
  const unit = OWNER_UNIT_LINE.exec(head)
  if (unit) add(unit[1])
  return out
}

/** 한 글자만 다른 이름인가 — 사진 · 스캔은 글자 하나를 잘못 읽기도 한다 */
function nearName(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3 || Math.abs(a.length - b.length) > 1) return false
  if (a.length === b.length) return [...a].filter((c, i) => c !== b[i]).length <= 1
  const [s, l] = a.length < b.length ? [a, b] : [b, a]
  return [...l].some((_, i) => l.slice(0, i) + l.slice(i + 1) === s)
}

/**
 * D-1083 재무제표 · 명부 · 주주명부 · 신고서에 이름표와 함께 적힌 회사 이름이 이 업체와 다르면 그 이름(아니면 '').
 * 예전에는 번호가 적힌 증명서만 가려서, 다른 회사 재무제표를 넣으면 그 회사 매출 · 직원 수 · 주주표가 말없이 이 업체 것이 됐다.
 * 가게 이름 · 줄인 이름으로 적어 둔 업체일 수도 있어 '다른 회사' 라고 단정하지 않고 묻는다. 대표자가 같은 것은 근거로 보지 않는다(한 분이 회사 둘인 경우가 바로 섞이는 경우다).
 */
function strangerOwner(doc: DocLike, record: { businessNumber: string; companyName: string; representativeName?: string; contactName?: string; docNames?: readonly string[] }): string {
  if (!(VALUE_DOC_KEYS.has(doc.key) || VALUE_DOC_TITLE.test(doc.text.slice(0, 3000)))) return ''
  const mine = nameKey(record.companyName)
  if (mine.length < 2) return ''
  // 상담 신청으로 들어와 아직 사람 이름뿐인 기록은 회사 이름을 모르는 것이다 — 견주지 않는다
  if ([record.representativeName, record.contactName].some((v) => v && nameKey(v) === mine)) return ''
  const own = digits(record.businessNumber)
  if (own.length === 10 && digits(doc.text).includes(own)) return ''
  const owners = writtenOwners(doc.text)
  if (owners.length === 0) return ''
  const known = new Set((record.docNames ?? []).map(nameKey))
  const same = (name: string) => {
    const k = nameKey(name)
    if (known.has(k)) return true
    return k.includes(mine) || mine.includes(k) || (doc.method === 'ocr' && nearName(k, mine))
  }
  if (owners.some(same) || nameKey(doc.text.slice(0, 600)).includes(mine)) return ''
  return owners[0]
}

/**
 * D-1073 업체 번호를 아직 모를 때 — 서류에 적힌 회사 이름이 이 업체 이름과 다르면 그 이름(아니면 '').
 * 다른 회사 서류일 수도 · 가게 이름으로 적어 둔 새 고객일 수도 있다. 그래서 '다른 회사' 라고 하지 않고, 그 서류의 값은 바로 넣지 않고 묻는다
 * (예전에는 번호가 빈 새 고객에게 다른 회사 사업자등록증을 넣으면 번호 · 대표자 · 주소가 말없이 그 회사 것이 됐다).
 * 대표자가 같거나 글 안에 이 업체 이름이 있으면 같은 곳으로 본다.
 */
export function otherNameOf(doc: DocLike, record: { businessNumber: string; companyName: string; representativeName?: string; contactName?: string; docNames?: readonly string[] }): string {
  const stranger = strangerOwner(doc, record)
  if (stranger) return stranger
  const own = digits(record.businessNumber)
  if (own.length === 10 && bizNoChecksumOk(own)) return ''
  if (!(namesHolder(doc) || doc.key === 'corporateRegistry')) return ''
  const mine = companyKey(record.companyName)
  if (!mine) return ''
  const p = parseKoreanBusinessDocument(doc.text)
  const name = (p.companyName ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)
  const key = companyKey(name)
  if (!key || key.includes(mine) || mine.includes(key) || companyKey(doc.text).includes(mine)) return ''
  const ceo = (record.representativeName ?? '').replace(/\s+/g, '')
  const docCeo = (p.representativeName ?? '').replace(/\s+/g, '')
  if (docCeo.length >= 2 && (docCeo === ceo || mine.includes(docCeo))) return ''
  return name
}

/** 인증서 · 확인서 · 등록증에 적힌 받은 곳 */
const CERT_OWNER = /(?:^|[\s(（\[|])(?:기\s*업\s*명|업\s*체\s*명|회\s*사\s*명|상\s*호(?!\s*인\s*정)\s*(?:\(\s*법\s*인\s*명\s*\)|명)?|법\s*인\s*명|사\s*업\s*자\s*명|(?:특\s*허|상\s*표|디\s*자\s*인|실\s*용\s*신\s*안)\s*권\s*자|권\s*리\s*자)[ ]*(?:[:：]|[ \t])[ \t]*([^\n\t]{2,60})/gm
type CertHolder = { businessNumber: string; companyName: string; representativeName?: string; contactName?: string; docNames?: readonly string[] }

/** D-1110 증서가 이 업체 것이라고 적혀 있나 — 'own' 이름 · 번호가 맞음 · 'other' 다른 이름이나 번호 · '' 모름(영문 증서처럼 이름표가 없는 것) */
export function certHolder(text: string, record: CertHolder): 'own' | 'other' | '' {
  const own = digits(record.businessNumber)
  if (own.length === 10 && digits(text).includes(own)) return 'own'
  const names = [record.companyName, record.representativeName, record.contactName, ...(record.docNames ?? [])].map((v) => nameKey(v ?? '')).filter((v) => v.length >= 2)
  const owners = [...text.slice(0, 6000).matchAll(CERT_OWNER)]
    .map((m) => m[1].split(/\s{2,}|사업자|등록\s*번호|법인|대\s*표|주\s*소|소\s*재\s*지|[(（]\s*\d|\d{3,}/)[0].trim())
    .filter((v) => /[가-힣]{2,}/.test(v) && !NOT_A_NAME.test(v) && nameKey(v).length >= 2)
  // 이름표가 붙은 이름이 먼저 — 똑같아야 이 업체 것이다('한솔테크' 는 '한솔테크원' 이 아니고, 발명 이름 · 실시권자 줄에 우리 이름이 있어도 권리자는 아니다)
  if (owners.some((v) => names.some((n) => nameKey(v) === n || v.split(/[\s,·/()（）]+/).some((x) => nameKey(x) === n)))) return 'own'
  if (owners.length) return 'other'
  // 이름표가 없는 증서 — 우리 이름이 낱말 그대로 있으면
  const mine = nameKey(record.companyName)
  if (mine.length >= 3 && text.split(/[\s,·/:：()（）[\]|「」<>"']+/).some((x) => nameKey(x) === mine)) return 'own'
  return own.length === 10 && /사\s*업\s*자\s*(?:등\s*록\s*)?번\s*호\s*[:：]?\s*\d{3}\s*-\s*\d{2}\s*-\s*\d{5}/.test(text) ? 'other' : ''
}

/** D-1083 이름이 다른 서류 — 화면 한 줄 · 서류 칸 메모 */
export function strangerDocNote(fileName: string, name: string): string {
  return `${fileName}: 서류에 적힌 회사 이름이 '${name}' 이라 바로 넣지 않았어요 — 이 업체 것이 맞으면 '확인할 정보' 에서 맞다고 하고, 아니면 서류함에서 그 업체로 옮겨 주세요.`
}
/** 화면 한 줄 */
export function foreignDocNote(fileName: string, f: ForeignDoc, anchor: string): string {
  return `${fileName}: 다른 회사(${f.name ? `${f.name} · ` : ''}${f.no}) 서류 같아 회사 정보에 쓰지 않았어요(이 업체 ${formatBizNoDigits(anchor)}). 다른 회사 것이면 서류 탭에서 지워 주세요.`
}
