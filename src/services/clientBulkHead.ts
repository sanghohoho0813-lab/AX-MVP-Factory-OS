/**
 * D-1017 고객 목록 표의 뼈대 — 어느 줄이 제목 줄이고, 어느 줄이 업체가 아닌지(합계 · 구역 이름 · 안내 글).
 *
 * 실제 엑셀은 표 위에 결재 칸 · 요약 줄이 있고, 제목이 두 줄이고(병합 칸), 중간에 제목 줄이 되풀이되고, 아래에 다른 표가 붙어 있다.
 * 여기서 표 하나만 골라 돌려준다 — 뺀 줄은 몇 줄인지 화면이 알린다(말없이 버리지 않는다). 규칙 코드다(AI 아님).
 */
import { rowKindOf, unitOfHead, type RowKind, type WonUnit } from './clientBulkMore'

export type PasteField =
  | 'companyName' | 'representativeName' | 'contactName' | 'contactTitle' | 'contactPhone' | 'companyPhone' | 'contactEmail'
  | 'businessNumber' | 'corporateNumber' | 'businessAddress' | 'industry' | 'employeeCount' | 'revenue' | 'establishedAt' | 'representativeBirth'
  | 'kind' | 'signedAt' | 'endsAt' | 'term' | 'amount' | 'monthly' | 'unpaid' | 'dueDate' | 'paid' | 'work' | 'nextAction' | 'nextActionDueDate'
  | 'memo' | 'skip'

export const BIZ_RE = /^\d{3}[-\s]?\d{2}[-\s]?\d{5}$/
export const PHONE_RE = /^\(?0\d{1,2}\)?[-\s.]?\d{3,4}[-\s.]?\d{4}$/
export const CORP_RE = /\(\s*주\s*\)|㈜|주식회사|유한회사|\(\s*유\s*\)|법인|상사|산업|테크|기업|전자|건설|물산|컴퍼니|컨설팅|조합|농원|식품|상회|엔지니어링|시스템|솔루션/

/** 제목 글 견주기 — 괄호 속 단위 · 띄어쓰기 · 기호를 뺀다('계약금액(만원)' → '계약금액') */
export const headKey = (cell: string): string => cell.replace(/[(（[][^)）\]]*[)）\]]/g, '').replace(/[\s:：*·.※]/g, '')

const HEADS: ReadonlyArray<readonly [PasteField, RegExp]> = [
  ['businessNumber', /^(사업자(등록)?(번호|No)|사업자|등록번호|사업자No)$/i],
  ['corporateNumber', /^법인(등록)?(번호|No)$/i],
  // 사람에게 거는 전화 · 회사 전화 — 회사 전화만 있으면 그것을 '전화' 로 쓴다(guessColumns)
  ['contactPhone', /^((대표(자|님|이사)?|담당자?)?(휴대폰|핸드폰|휴대전화|연락처|H\.?P|모바일|Mobile)(번호)?1?|담당자?전화(번호)?|Phone)$/i],
  ['companyPhone', /^((대표|회사|사무실|유선|일반|직장)?전화(번호)?|대표번호|회사번호|회사연락처|사무실(번호|연락처)?|TEL)$/i],
  ['companyName', /^(회사(명|이름)?|업체(명|이름)?|상호(명)?|법인명|기업(명|체명)?|거래처(명)?|고객사?(명)?|사업장(명)?)$/],
  ['representativeName', /^(대표(자|이사|님)?(명|성명|이름|성함)?)$/],
  ['contactName', /^((실무)?담당자?(명|성명|이름|성함)?|실무자|성명|이름|성함)$/],
  ['contactTitle', /^(직함|직급|직책|직위)$/],
  ['industry', /^(업종|업태|종목|업태\/종목|업태종목)$/],
  ['contactEmail', /^((대표자?|담당자?)?(이메일|메일|이메일주소|메일주소)|전자우편|E-?mail)$/i],
  ['businessAddress', /^(주소|사업장주소|사업장소재지|소재지|회사주소|본점소재지|도로명주소)$/],
  ['employeeCount', /^(직원수?|종업원수?|근로자수?|상시근로자수?|상시인원|고용인원|인원수?|사원수)$/],
  ['revenue', /^((20)?\d{2}년?도?)?(연간?|전년도?|작년)?매출(액)?$/],
  ['establishedAt', /^(설립|개업|창업)(일|일자|연월일|년월일)$/],
  ['representativeBirth', /^(대표자?|대표이사)?(생년월일|생일)$/],
  ['term', /^(계약)?기간$/],
  ['endsAt', /^((계약|자문|기장|위임|용역|관리|서비스)*(종료|만료|만기)(일|일자|날짜|예정일)|(계약|자문|기장|위임|용역)(종료|만료|만기)|만기|계약끝(나는날)?|(재계약|갱신)예정일)$/],
  ['signedAt', /^((최초|최근)?계약(일|일자|날짜|시작일?|체결일|개시일)|(자문|기장|위임|용역|관리|서비스)(계약)?(시작|개시|체결|계약)일|시작일)$/],
  ['amount', /^(총?계약(금액|액|총액)|총금액|컨설팅(비|비용|금액|료)|용역(비|금액|료)|수임료)$/],
  // D-1019 매달 받는 돈 — '자문료' 만 적힌 칸은 한 번 받은 돈인지 매달인지 몰라 메모로(칸 고르개에서 바꾼다)
  ['monthly', /^((월|매월|매달)(자문|고문|기장|관리|정기)?(료|비|수수료|보수|금액|액|정액|회비|청구액?|납부액?|결제액?)|월정액료?|기장(료|비|수수료|보수))$/],
  ['unpaid', /^(총|누적|전체)?(미수(잔)?금?(액)?|잔금(액)?|미입금(액)?|미납금?(액)?|받을(돈|금액)|남은(돈|금액)|잔여(금|금액|대금)|(미수)?잔액)(합계|누계|총액)?$/],
  ['dueDate', /^((미수금?|잔금)?(입금|수금|결제|납부|납입|지급)예정일?|잔금(예정)?일|받을날|입금기한)$/],
  ['paid', /^(매월|매달|월)?(잔금|미수금?)?(입금|수금|납부|납입|결제|완납|청구|출금|이체|자동이체|CMS|CMS출금)(여부|상태|확인|유무|완료일?|일|일자|날짜)$/],
  ['work', /^((진행|계약|의뢰|자문|관리)?업무(명|내용)?|(진행|계약)?(서비스|상품)(명)?|맡은일|(컨설팅|자문)(내용|항목|분야|종류)|계약(내용|항목)|의뢰(내용|사항|건)|진행(내용|건|사업))$/],
  ['nextActionDueDate', /^(기한|(다음|차기)(할일|일정|약속|연락|미팅|방문|상담)(일|일자|날짜|기한|예정일)|(미팅|방문|상담|연락)예정일|예정일)$/],
  ['nextAction', /^((다음|차기)?(할일|일정|약속|연락)|(다음|차기)(미팅|방문|상담)|해야할일|후속(조치|관리|업무)?|팔로업|to-?do)$/i],
  ['kind', /^(고객|현재|업체|거래)?(구분|상태)$|^계약(상태|여부|구분)$|^진행(상태|상황|여부)$|^계약$|^(영업|고객|진행)?(단계|스테이지)$|^(status|stage)$/i],
  ['memo', /^(비고|메모|특이사항|참고(사항)?|상담(내용|이력|메모)|내용|기타(사항)?|이력|히스토리|노트|note|remarks?)$/i],
]

/**
 * 제목 줄의 한 칸이 어느 항목인지(아니면 null).
 * 칸 전체가 제목 말일 때만 — '대표상사' · '이름테크' 같은 회사 이름을 제목으로 잘못 보면 첫 업체가 통째로 빠진다.
 */
export function headerField(cell: string): PasteField | null {
  const c = headKey(cell)
  if (!c || c.length > 18) return null
  for (const [field, re] of HEADS) if (re.test(c)) return field
  // '회사명 / 상호' · '연락처/전화' — 빗금 양쪽이 같은 항목일 때만
  const parts = c.split('/')
  if (parts.length !== 2) return null
  const both = parts.map((p) => HEADS.find(([, re]) => re.test(p))?.[0] ?? null)
  if (both[0] && both[0] === both[1]) return both[0]
  return both.every((f) => f === 'contactPhone' || f === 'companyPhone') ? 'contactPhone' : null
}

/** 자료에도 그대로 나오는 말('계약 · 서비스 · 기타 · 이름')로는 제목 줄이라고 하지 않는다 */
const WEAK_HEADS: ReadonlySet<PasteField> = new Set(['kind', 'work', 'memo', 'nextAction', 'term', 'endsAt', 'paid', 'dueDate'])

const filled = (r: readonly string[]) => r.filter(Boolean)
const hasNumbers = (r: readonly string[]) => r.some((c) => BIZ_RE.test(c) || PHONE_RE.test(c))
const headsOf = (r: readonly string[]) => new Set(r.map(headerField).filter((h): h is PasteField => h !== null))
const strongOf = (r: readonly string[]) => [...headsOf(r)].filter((h) => !WEAK_HEADS.has(h)).length

/** 같은 제목 줄이 되풀이된 것인가 — 글이 같거나, 아는 항목이 둘 넘게 같고 어긋나는 것이 없다 */
function sameHead(a: readonly string[], b: readonly string[]): boolean {
  let hit = 0
  for (let i = 0; i < a.length; i++) {
    const [x, y] = [headKey(a[i] ?? ''), headKey(b[i] ?? '')]
    if (!x || !y) continue
    if (x !== y && (headerField(a[i]) === null || headerField(a[i]) !== headerField(b[i]))) return false
    hit++
  }
  return hit >= 2 && strongOf(a) > 0
}

/**
 * 이 줄이 제목 줄인가 — 제목 말이 있고 번호 · 전화가 없을 때.
 * 또렷한 제목 말(회사명 · 대표 · 전화 …)이 둘 넘으면 그것으로 충분하다. 하나뿐이면 같은 말이 그 아래 같은 칸에 자료로 다시 나오지 않아야 한다
 * ('가나상사 | 대표 | 계약' 은 제목이 아니다). 회사 이름 칸 하나에 '계약 · 비고' 가 붙은 표는 그 칸의 자료가 '계약 · 미계약' 이어도 제목이다.
 */
export function isHeaderRow(cells: readonly string[][], at: number, min: number): boolean {
  const row = cells[at] ?? []
  if (hasNumbers(row)) return false
  const strong = strongOf(row)
  if (strong === 0 || headsOf(row).size < min) return false
  if (strong >= 2) return true
  const below = cells.slice(at + 1).filter((r) => !sameHead(row, r))
  const again = (i: number) => below.some((r) => r[i] === row[i])
  const heads = row.map(headerField)
  const company = heads.indexOf('companyName')
  if (company >= 0 && !again(company) && !row.some((c, i) => heads[i] === null && CORP_RE.test(c))) return true
  return !heads.some((h, i) => h !== null && again(i))
}

/* ------------------------------------------------------------------ */
/* 업체가 아닌 줄                                                        */
/* ------------------------------------------------------------------ */

const bare = (c: string) => c.replace(/[(（][^)）]*[)）]/g, '').replace(/[\s[\]【】<>*]/g, '')
const TOTAL = /^(?:(?:(?:20)?\d{2}년도?)?(?:\d{1,2}월)?(?:전체|총|누적)?(?:합계|총계|소계|누계)|계|총|total|subtotal|sum)(?:금액|액|금)?[:：]?(?:\d[\d,]*(?:원|개사?|개업체|곳|건|명)?)?$/i
const TOTAL_OF = /^총(?:미수금?|매출액?|계약금액?|계약액|금액|잔금|잔액|건수|업체수?|고객사?수?|인원)[:：]?(?:\d[\d,]*(?:원|곳|건|개사?|명)?)?$/
export const isTotalWord = (c: string): boolean => !!c && (TOTAL.test(bare(c)) || TOTAL_OF.test(bare(c)))
/** 표 아래 안내 글 — '※ 잔금은 VAT 별도 · 작성자: 홍길동 · 비고) … · (단위: 원)' */
const NOTE_ROW = /^[※*★☞-]|^[(（]?(?:작성자|작성일|작성일자|출력일|기준일|비고|참고|주의|주|단위|담당자|문의)\s*(?:사항)?\s*[:：]|^(?:비고|참고|주의)\s*(?:사항)?\s*[)）]|^이하\s*(?:여백|빈\s*칸)/
/** 찾아보기 · 달 머리 — 회사 이름일 수 없는 한 낱말 */
const INDEX_WORD = /^(?:[ㄱ-ㅎ]|\d{1,2}월|(?:20)?\d{2}년도?(?:\d{1,2}월|[1-4]분기|상반기|하반기)?|[1-4]분기|[\d\s.,/-]+)$/
const WRAPPED = /^[<〈《[【(].*[>〉》\]】)]$|^[■□▶▷●○◆◇▣-]/

export type RowRole = 'company' | 'total' | 'note' | 'section'
/** 이 줄이 무엇인가 — 구역 이름이면 그 아래 업체의 구분('< 잠재 고객 >')까지 */
export function roleOfRow(row: readonly string[], name: string, memoAt: ReadonlySet<number>): { role: RowRole; kind?: RowKind } {
  const cells = filled(row)
  if (!hasNumbers(row) && (isTotalWord(name) || row.some((c, i) => !memoAt.has(i) && isTotalWord(c)))) return { role: 'total' }
  const alone = cells.length === 1
  const only = alone ? cells[0] : name
  const word = only.replace(/[\s<>〈〉《》[\]【】()（）■□▶▷●○◆◇▣*~=\-–—.:]/g, '')
  if (alone && row.length >= 3) {
    const plain = word.replace(/^\d+/, '').replace(/\d+(?:개사?|곳|건|명)?$/, '')
    const kind = rowKindOf(plain) || rowKindOf(plain.replace(/(?:업체|거래처|고객사?|회사)?(?:목록|명단|현황|리스트)?$/, ''))
    if (kind) return { role: 'section', kind }
    if (WRAPPED.test(only) && !/^[(（]\s*[주유합재사]\s*[)）]/.test(only)) return { role: 'section' }
    if (/^\S{1,8}(?:지역|권역|지부|지사)$|(?:고객|업체|거래처)(?:목록|명단|현황|리스트)$/.test(word)) return { role: 'section' }
  }
  if (NOTE_ROW.test(name || only)) return { role: 'note' }
  if (INDEX_WORD.test(word)) return { role: 'section' }
  return { role: 'company' }
}

/* ------------------------------------------------------------------ */
/* 표 하나만                                                             */
/* ------------------------------------------------------------------ */

/** 두 줄짜리 제목에서 아랫줄에 따로 적히는 말 — 윗줄 이름을 붙여야 뜻이 생긴다('계약' + '시작일') */
const PART = /^(?:시작일?|종료일?|만료일?|만기일?|개시일|체결일|일자?|날짜|금액|상태|여부|내용|구분|번호|이름|성명|성함|직함|직위|연락처|전화|전화번호|휴대폰|핸드폰|이메일|메일|예정일|입금일|입금여부)$/
const GROUP = /인증|발급|보증|보험|대출|융자|특허|기관|벤처|이노비즈|메인비즈|잔금|계약금|중도금/

/** 제목 두 줄 → 한 줄 */
function joinHeads(top: readonly string[], bottom: readonly string[]): string[] {
  const wide = filled(top).length >= 2
  let label = ''
  return bottom.map((b, i) => {
    if (top[i]) label = top[i]
    if (!b) return wide ? (top[i] ?? '') : ''
    if (!label || !wide || !PART.test(headKey(b))) return b
    const one = `${label} ${b}`
    return headerField(one) !== null || GROUP.test(label) ? one : b
  })
}
/** 제목 아랫줄인가 — 회사 이름 칸이 비어 있고 적힌 칸이 모두 제목 말이다 */
function isSubHead(top: readonly string[], next: readonly string[] | undefined): next is string[] {
  if (!next || hasNumbers(next)) return false
  const words = filled(next)
  const name = top.findIndex((c) => headerField(c) === 'companyName')
  return words.length >= 2 && name >= 0 && !next[name] && words.every((c) => headerField(c) !== null || PART.test(headKey(c)))
}

/** 표 위 '(단위: 천원)' */
const tableUnitOf = (line: string): WonUnit => {
  const m = /단위\s*[:：]?\s*(억|백만|천만|만|천|원)\s*원?/.exec(line)
  return m ? unitOfHead(`(${m[1]})`) : 0
}

/**
 * D-585 표 위에 얹힌 줄 버리기 — '거래처 목록' 같은 제목 · 결재 칸('담당 | 팀장 | 대표') · 요약 줄('총 업체 | 2곳 | 미수금 | 300만').
 * 앞 10줄 안에서 제목 말(회사명 · 대표 · 전화 …)이 **가장 많은** 줄을 제목 줄로 본다.
 * 그 위에 업체처럼 칸이 차 있는 줄이 있으면 그대로 둔다(업체를 버리지 않는다). 제목이 두 줄이면 한 줄로 합친다.
 */
export function dropTitleRows(cells: string[][]): { cells: string[][]; dropped: number; unit: WonUnit } {
  const limit = Math.min(cells.length - 1, 10)
  const found: { i: number; n: number }[] = []
  for (let i = 0; i <= limit && !hasNumbers(cells[i]); i++) if (isHeaderRow(cells, i, 2)) found.push({ i, n: headsOf(cells[i]).size })
  const at = found
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .find(({ i }) => {
      const width = filled(cells[i]).length
      return cells.slice(0, i).every((r) => filled(r).length <= Math.max(2, width / 2) || r.some((c) => headerField(c) !== null || isTotalWord(c)))
    })?.i
  if (at === undefined) return { cells, dropped: 0, unit: 0 }
  const above = cells.slice(0, at)
  const unit = above.map((r) => tableUnitOf(r.join(' '))).find((u) => u) ?? 0
  const down = isSubHead(cells[at], cells[at + 1])
  const head = down ? joinHeads(cells[at], cells[at + 1]) : at > 0 ? joinHeads(cells[at - 1], cells[at]) : cells[at]
  return { cells: [head, ...cells.slice(at + (down ? 2 : 1))], dropped: at + (down ? 1 : 0), unit }
}

export interface TableRead {
  cells: string[][]
  /** 표 위에서 뺀 줄 수 */
  dropped: number
  /** 표 전체의 단위 */
  unit: WonUnit
  /** 아래에 붙은 다른 표의 줄 수 — 칸이 달라 같이 읽지 않는다 */
  other: number
}

/** 줄 · 칸 → 표 하나 — 중간에 되풀이된 제목 줄을 빼고, 칸이 다른 표가 아래에 붙어 있으면 거기서 멈춘다 */
export function oneTable(all: string[][]): TableRead {
  const t = dropTitleRows(all)
  const head = t.cells[0]
  if (!head || t.cells.length < 2 || !isHeaderRow(t.cells, 0, 1)) return { ...t, other: 0 }
  const out = [head]
  for (let i = 1; i < t.cells.length; i++) {
    const row = t.cells[i]
    if (sameHead(head, row)) continue
    if (!hasNumbers(row) && strongOf(row) >= 2 && row.filter((c) => headerField(c) !== null).length >= filled(row).length * 0.6) return { ...t, cells: out, other: t.cells.slice(i + 1).filter((r) => filled(r).length > 1).length }
    out.push(row)
  }
  return { ...t, cells: out, other: 0 }
}
