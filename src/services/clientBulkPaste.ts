/**
 * D-582 여러 업체 한 번에 등록 — 엑셀(또는 메모장)에서 복사해 붙여넣은 표를 업체 목록으로 읽는다.
 *
 * 대표(2026-11-10): "거의 LLM처럼 편하게" · 출시 모드 — 새 고객(외부 컨설턴트)이 맨 먼저 하는 일이 '내 고객 목록 옮기기' 인데,
 * 지금까지는 한 곳씩 등록 창을 열어야 했다.
 *
 *  - 칸 순서는 상관없다. 첫 줄이 제목 줄(회사명 · 대표 · 전화 …)이면 제목으로, 아니면 칸 안의 모양(사업자등록번호 · 전화번호 · 사람 이름)으로 찾는다.
 *  - 찾은 칸은 화면에서 사람이 바꿀 수 있다(여기서는 '추측' 만 한다).
 *  - 이미 있는 업체(사업자등록번호 · 이름)는 새로 만들지 않는다. 이름만 같고 대표 · 전화가 다르면 다른 회사로 보고 사람에게 묻는다.
 *  - D-591 이메일 · 주소 칸도 읽는다(제목 줄 · 모양) — 고객 목록에 흔한 칸이라 버리지 않는다.
 *  - D-1017 계약일 · 끝나는 날 · 받을 돈 · 업무 · 다음 할 일 · 메모 …까지 제자리로(clientBulkMore). 제자리가 없는 칸은 메모로 —
 *    말없이 버리는 칸은 없다(넣지 않는 칸은 화면에 이름을 보여 준다). 이미 있는 업체는 빈 칸만 채운다.
 * 규칙 계산이다 — AI 가 아니다. 저장은 하지 않는다(등록은 화면이 있는 저장 길 createClient 로 한다).
 */
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { companyKey } from './clientMatch'
import { withActivity } from './clientOpsActivity'
import {
  emptyMore, guessUnit, listFillText, readPerson, rowKindOf, splitPersonTitle, splitWorks, tableBirth, tableDate, tableTerm, tableWon, withPasteRow,
  type FillResult, type PasteCtx, type PasteMore, type RowKind, type WonUnit,
  monthDayOf,
  monthlyNameOfHead,
} from './clientBulkMore'
import { isScrubbed, isSecretHead, scrubCell, withoutMarks } from './clientBulkSecrets'
import { BIZ_RE, CORP_RE, PHONE_RE, headKey, headerField, isHeaderRow, oneTable, roleOfRow, type PasteField, type TableRead } from './clientBulkHead'
import { corpNoChecksumOk } from './koreanDocParser'

export { dropTitleRows, type PasteField, type TableRead } from './clientBulkHead'

export const PASTE_FIELD_LABEL: Record<PasteField, string> = {
  companyName: '회사 이름',
  representativeName: '대표 이름',
  contactName: '대표 · 담당자',
  contactTitle: '직함',
  contactPhone: '전화',
  companyPhone: '회사 전화',
  contactEmail: '이메일',
  businessNumber: '사업자등록번호',
  corporateNumber: '법인등록번호',
  businessAddress: '주소',
  industry: '업종',
  employeeCount: '직원 수',
  revenue: '매출',
  establishedAt: '설립일',
  representativeBirth: '대표 생년월일',
  kind: '구분(계약 · 잠재)',
  signedAt: '계약일',
  endsAt: '계약 끝나는 날',
  term: '계약 기간',
  amount: '계약 금액',
  monthly: '매달 받는 돈(월 자문료 · 기장료)',
  unpaid: '받을 돈(미수 · 잔금)',
  dueDate: '받을 날',
  paid: '입금 여부 · 입금일',
  work: '업무',
  nextAction: '다음 할 일',
  nextActionDueDate: '다음 할 일 날짜',
  memo: '메모로',
  skip: '쓰지 않음',
}

/** 고르개 순서 = 이름표 순서 */
export const PASTE_FIELDS = Object.keys(PASTE_FIELD_LABEL) as readonly PasteField[]
/** 여러 칸이 함께 쓸 수 있는 것 */
export const isSharedField = (f: PasteField): boolean => f === 'memo' || f === 'skip'
/** 단위가 필요한 칸 */
export const isWonField = (f: PasteField): boolean => f === 'amount' || f === 'monthly' || f === 'unpaid' || f === 'revenue'

/** 한 번에 새로 등록하는 곳 — 넘는 곳은 이어서 넣는다(이미 있는 곳은 세지 않는다) */
export const PASTE_MAX_ROWS = 200
/** 한 번에 읽는 줄 수 — 넘는 줄은 읽지 않고 몇 줄 남았는지 알려 준다 */
export const PASTE_READ_ROWS = 2_000

export interface PasteRow {
  /** 붙여넣은 표에서 몇 번째 줄인지(1부터 · 제목 줄 포함) */
  line: number
  companyName: string
  contactName: string
  contactPhone: string
  businessNumber: string
  industry: string
  /** D-591 이메일 · 주소 — 없으면 빈 글 */
  contactEmail: string
  businessAddress: string
  /** D-1017 계약 · 돈 · 업무 · 메모까지 */
  more: PasteMore
}

const digits = (v: string) => v.replace(/\D/g, '')

function closesCell(text: string, from: number, delim: string): boolean {
  for (let i = from; i < text.length; i++) {
    if (text[i] !== '"') continue
    if (text[i + 1] === '"') i++
    else return i + 1 >= text.length || text[i + 1] === delim || text[i + 1] === '\n'
  }
  return false
}

/** 따옴표를 아는 구분자 읽기 — 엑셀은 칸 안에 줄바꿈 · 탭이 있으면 "…" 로 감싼다 */
function parseDelimited(text: string, delim: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
      continue
    }
    // 닫히는 따옴표가 칸 끝에 있을 때만 묶음으로 본다 — '"A급 고객' 처럼 여는 따옴표만 있으면 뒤 업체들이 그 칸에 삼켜졌다
    if (ch === '"' && cell === '' && closesCell(text, i + 1, delim)) {
      quoted = true
      continue
    }
    if (ch === delim) {
      row.push(cell)
      cell = ''
      continue
    }
    if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += ch
  }
  row.push(cell)
  rows.push(row)
  return rows
}

/** 붙여넣은 글 → 줄 · 칸. 탭(엑셀 복사) → 쉼표(CSV) → 한 줄에 한 곳 순서로 본다. 빈 줄은 버린다. */
export function splitPaste(text: string): string[][] {
  const src = text.replace(/\r\n?/g, '\n').replace(/ /g, ' ')
  if (!src.trim()) return []
  const lines = src.split('\n').filter((l) => l.trim() !== '')
  const withTab = lines.filter((l) => l.includes('\t')).length
  const withComma = lines.filter((l) => l.includes(',')).length
  const delim = withTab > 0 ? '\t' : withComma >= Math.max(1, Math.ceil(lines.length / 2)) ? ',' : ''
  const table = delim ? parseDelimited(src, delim) : lines.map((l) => [l])
  const clean = table.map((r) => r.map((c) => c.replace(/\s+/g, ' ').trim())).filter((r) => r.some((c) => c !== ''))
  const width = clean.reduce((m, r) => Math.max(m, r.length), 0)
  return clean.map((r) => (r.length < width ? [...r, ...Array<string>(width - r.length).fill('')] : r))
}

const PERSON_RE = /^[가-힣]{2,4}$/
const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[A-Za-z]{2,}$/
// 주소 — 시 · 도 이름으로 시작하고 띄어 쓴 뒤 시 · 군 · 구 · 읍 · 면 · 동 · 로 · 길이 이어진다('서울정밀' 같은 회사 이름과 가르려고 띄어쓰기를 본다)
const ADDRESS_RE = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청[남북]|전라[남북]|경상[남북])\S*\s+\S*(시|군|구|읍|면|동|로|길)/

/** 옮길 까닭이 없는 칸 — 줄 번호 · 등록일 */
const NO_USE = /^(no|번호|순번|연번|순서|#|등록일|등록일자|작성일|수정일|체크|선택)$/i
const share = (cells: string[], test: (c: string) => boolean) => {
  const filled = cells.filter((c) => c !== '')
  return filled.length === 0 ? 0 : filled.filter(test).length / filled.length
}

/** 돈 칸에서 단위를 물을 때 보기로 들 숫자 — 단위 없이 적힌 첫 값 */
export const wonSample = (cells: string[][], header: boolean, i: number): string =>
  (header ? cells.slice(1) : cells).map((r) => (r[i] ?? '').trim()).find((c) => /^[₩￦]?\s*[\d,]+(?:\.\d+)?원?$/.test(c) && !/^0+원?$/.test(c)) ?? ''

/** 붙여넣은 글 → 표 하나(표 위 줄 · 되풀이된 제목을 뺀 것 · 단위 · 아래 붙은 다른 표) */
export const readTable = (text: string): TableRead => oneTable(splitPaste(text))

export interface ColumnGuess {
  /** 첫 줄을 제목 줄로 봤는지 */
  header: boolean
  /** 칸마다 어느 항목인지 */
  columns: PasteField[]
  /** D-1017 돈 칸의 단위 — 없으면 제목 · 숫자 크기로 정한다(모르면 0) */
  units?: readonly (WonUnit | undefined)[]
  /** 표 위에 적힌 단위('(단위: 천원)') */
  tableUnit?: WonUnit
}

/** D-1017 그 칸의 단위 — 사람이 고른 것 → 제목 · 숫자 크기로 본 것(모르면 0) */
export function unitAt(cells: string[][], guess: ColumnGuess, i: number): WonUnit {
  return guess.units?.[i] ?? guessUnit(guess.header ? (cells[0]?.[i] ?? '') : '', (guess.header ? cells.slice(1) : cells).map((r) => r[i] ?? ''), { table: guess.tableUnit, kind: guess.columns[i] === 'revenue' ? 'revenue' : 'fee' })
}

/** D-1017 넣지 않는 칸 — 화면에 이름을 보여 준다('순번 · 주민등록번호') */
export function skippedHeads(cells: string[][], guess: ColumnGuess): { name: string; secret: boolean }[] {
  const data = guess.header ? cells.slice(1) : cells
  return guess.columns.flatMap((f, i) => {
    const name = guess.header ? (cells[0][i] ?? '') : ''
    const secret = isSecretHead(name)
    return (f === 'skip' || secret) && data.some((r) => r[i]) ? [{ name: name || `${i + 1}번째 칸`, secret }] : []
  })
}

/** '계약여부' 칸의 O · X 까지 */
const kindIn = (x: string, head: string) => rowKindOf(x, head) || (/^계약(여부)?$/.test(head) ? (/^(?:o|ㅇ|○|◯|y|yes|유|예|함|완료)$/i.test(x) ? 'contract' : /^(?:x|×|n|no|무|아니오|아님|안함)$/i.test(x) ? 'prospect' : '') : '')
/** '담당' 칸에 같은 이름이 **여러 업체에** 되풀이되면 고객사 담당자가 아니라 우리 쪽 담당이다 — 고객 이름으로 넣으면 문구가 그 이름으로 나간다 */
function isOurStaff(cells: string[], companies: string[]): boolean {
  // 한 업체가 계약마다 두 줄이면 그 업체 담당자도 두 번 나온다 — 업체 · 이름 한 쌍은 한 번만 센다
  const pairs = new Set(cells.map((c, i) => [companyKey(companies[i] ?? '') || `#${i}`, splitPersonTitle(c).name] as const).filter(([, n]) => n).map((x) => x.join('\n')))
  const names = [...pairs].map((x) => x.split('\n')[1])
  const top = Math.max(0, ...[...new Set(names)].map((n) => names.filter((x) => x === n).length))
  return (names.length >= 3 && top >= 2 && top / names.length >= 0.4) || (top >= 3 && top / names.length >= 0.1)
}
const SURNAME = '김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노하곽성차주우구민진류나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용'
/** 제목 줄이 없는 표에서 사람 이름 칸처럼 보이는가 — '법인 · 서울 · 정상 · 배송 · 제조업' 을 이름으로 보지 않게 성 + 세 글자가 절반은 되고 서로 달라야 한다 */
function looksLikePeople(cells: string[]): boolean {
  const names = cells.filter((c) => c !== '')
  const good = names.filter((c) => PERSON_RE.test(c) && SURNAME.includes(c[0]) && !/[업점품구시군도]$|서비스|소매|도매/.test(c))
  return names.length > 0 && good.length / names.length >= 0.6 && good.filter((c) => c.length === 3).length * 2 >= names.length && new Set(names).size / names.length >= 0.7
}
/** 회사 이름 칸이 여럿일 때 — '회사명 · 상호' 처럼 또렷한 제목 · 회사 같은 값이 앞서고, 코드('A001') · 사람 이름만 있는 칸은 밀린다 */
function companyScore(head: string, cells: string[]): number {
  const code = share(cells, (x) => /^[A-Za-z]{0,4}[-_]?\d+$/.test(x))
  return (/명|이름|상호|회사|업체|법인|기업|사업장/.test(head) && !/^고객/.test(head) ? 1 : 0) + share(cells, (x) => CORP_RE.test(x)) - (code > 0.5 ? 9 : 0) - share(cells, (x) => PERSON_RE.test(x)) * 0.8
}
const MOBILE = /^\(?01[016789]|^1[016789]\d{7,8}$/

/** 칸마다 어느 항목인지 추측한다 — 제목 줄이 있으면 제목 먼저, 나머지는 칸 안의 모양으로 */
/** 우리가 청구하거나 빼 가는 날 — 들어온 날이 아니다 */
const BILLING_HEAD = /청구|출금|이체|CMS|^(매월|매달|월)/i

export function guessColumns(cells: string[][], headerPick: boolean | null = null): ColumnGuess {
  const width = cells[0]?.length ?? 0
  if (width === 0) return { header: false, columns: [] }
  const first = cells[0]
  const heads = first.map(headerField)
  // 제목 말이 하나뿐이면 또렷한 것(회사명 · 전화 …)이어야 제목 줄이다 — '가나상사 | 김가나 | 계약' 의 첫 업체가 사라졌다. 사람이 켜고 끈 것이 먼저다
  const header = cells.length > 1 && (headerPick ?? isHeaderRow(cells, 0, 1))
  const data = header ? cells.slice(1) : cells
  const under = (i: number) => data.map((r) => r[i] ?? '')
  const pickOne = (f: PasteField, score: (i: number) => number, rest: (i: number) => PasteField | null) => {
    const all = heads.flatMap((h, i) => (h === f ? [i] : []))
    if (all.length < 2) return
    const top = all.reduce((x, y) => (score(y) > score(x) ? y : x))
    for (const i of all) if (i !== top) heads[i] = rest(i)
  }
  if (header) {
    // 회사 이름 칸이 여럿('고객명 | 회사명' · '거래처(코드) | 거래처명') — 회사다운 칸 하나만
    pickOne('companyName', (i) => companyScore(headKey(first[i]), under(i)), (i) => (share(under(i), (x) => PERSON_RE.test(x)) >= 0.6 && !heads.includes('contactName') && !heads.includes('representativeName') ? 'contactName' : null))
    // 코드 칸을 회사 이름으로 쓰지 않는다
    const name = heads.indexOf('companyName')
    if (name >= 0 && companyScore('', under(name)) < -5) heads[name] = null
    // 전화가 여럿 — 담당자가 있으면 담당자 것, 그다음 휴대폰이 많은 칸. 남은 유선 칸은 회사 전화로
    const person = heads.includes('contactName')
    pickOne(
      'contactPhone',
      (i) => (person && /^담당/.test(headKey(first[i])) ? 2 : 0) - (person && /^대표/.test(headKey(first[i])) ? 1 : 0) + share(under(i), (x) => MOBILE.test(x)),
      (i) => (!heads.includes('companyPhone') && share(under(i), (x) => MOBILE.test(x)) < 0.3 && !/^(대표자|대표님|대표이사|담당)/.test(headKey(first[i])) ? 'companyPhone' : null),
    )
    // 끝나는 날 · 시작한 날이 여럿이면 '계약…' 이라고 적힌 칸이 먼저 — '만료일' 만 적힌 칸은 인증 · 보증의 것일 수 있다
    const ofContract = (i: number) => (/^(최초|최근)?계약/.test(headKey(first[i])) ? 3 : /^(자문|기장|위임|용역|관리|서비스)/.test(headKey(first[i])) ? 2 : /^(재계약|갱신)/.test(headKey(first[i])) ? 1 : 0)
    pickOne('endsAt', ofContract, () => null)
    pickOne('signedAt', ofContract, () => null)
    for (const f of ['endsAt', 'signedAt'] as const) {
      const i = heads.indexOf(f)
      // 이름 없는 날짜 칸은 왼쪽 가장 가까운 칸이 무엇인지로 — '인증명 | 발급일 | 만료일' 은 계약이 아니다(메모로)
      const near = i >= 0 && ofContract(i) === 0 ? first.slice(0, i).reverse().find((h) => /계약|자문|기장|위임|인증|발급|보증|보험|대출|융자|특허|등록증|확인서|유효|벤처|이노비즈|메인비즈|ISO/i.test(headKey(h))) : undefined
      if (near && !/계약|자문|기장|위임/.test(headKey(near))) heads[i] = null
    }
    // '청구일 · 출금일 · 자동이체일' 은 입금한 날이 아니다 — 매달 받는 돈이 있는 표에서만(매달 며칠) 쓰고, 입금 칸이 따로 있으면 그 칸이 먼저다
    const billing = (i: number) => BILLING_HEAD.test(headKey(first[i]))
    if (!heads.includes('monthly')) heads.forEach((h, i) => h === 'paid' && billing(i) && (heads[i] = null))
    pickOne('paid', (i) => share(under(i), (x) => monthDayOf(x) !== null) + (billing(i) ? 0 : 0.5), () => null)
    // 매출이 두 해치면 가장 최근 해
    pickOne('revenue', (i) => Number(/(\d{2})\s*년/.exec(first[i])?.[1] ?? 0), () => null)
  }
  // 회사 전화만 있으면(휴대폰 · 연락처 칸이 없으면) 그것이 '전화' 다
  if (!heads.includes('contactPhone')) {
    const at = heads.indexOf('companyPhone')
    if (at >= 0) heads[at] = 'contactPhone'
  }
  // '다음일정 · 다음연락' 은 할 일을 적기도 날짜만 적기도 한다 — 날짜가 많은 칸이면 그날로
  if (header && !heads.includes('nextActionDueDate')) {
    const at = heads.findIndex((h, i) => h === 'nextAction' && share(data.map((r) => r[i] ?? ''), (x) => tableDate(x) !== '') >= 0.6)
    if (at >= 0) heads[at] = 'nextActionDueDate'
  }
  const columns: PasteField[] = Array<PasteField>(width).fill('skip')
  const used = new Set<PasteField>()
  const take = (i: number, f: PasteField) => {
    if (i < 0 || (used.has(f) && !isSharedField(f)) || columns[i] !== 'skip' || (header && isSecretHead(first[i]))) return
    columns[i] = f
    used.add(f)
  }
  // '구분' 은 '법인 · 개인' 처럼 다른 뜻으로도 쓴다 — 계약 · 잠재로 읽히는 줄이 절반은 돼야 그 칸으로
  const cellsOf = (i: number) => data.map((r) => r[i] ?? '')
  if (header)
    heads.forEach((h, i) => {
      if (!h || (h === 'kind' && share(cellsOf(i), (x) => kindIn(x, headKey(first[i])) !== '' || x === '완료') < 0.5)) return
      // 우리 쪽 담당 — 고객 이름으로 쓰지 않는다. 이 칸을 아래에서 다시 이름으로 집지도 않는다(메모로)
      if (h === 'contactName' && isOurStaff(cellsOf(i), cellsOf(heads.indexOf('companyName')))) take(i, 'memo')
      else take(i, h)
    })
  const col = (i: number) => data.map((r) => r[i] ?? '')
  const best = (score: (cells: string[]) => number, min: number) => {
    let at = -1
    let top = min
    for (let i = 0; i < width; i++) {
      if (columns[i] !== 'skip') continue
      const s = score(col(i))
      if (s >= top && (at < 0 || s > top)) {
        at = i
        top = s
      }
    }
    return at
  }
  if (!used.has('businessNumber')) take(best((c) => share(c, (x) => BIZ_RE.test(x)), 0.6), 'businessNumber')
  if (!used.has('contactPhone')) take(best((c) => share(c, (x) => PHONE_RE.test(x)), 0.6), 'contactPhone')
  // D-591 이메일 · 주소는 회사 이름을 찾기 전에 먼저 — 주소 칸(한글 글자)이 회사 이름으로 잘못 잡히지 않게
  if (!used.has('contactEmail')) take(best((c) => share(c, (x) => EMAIL_RE.test(x)), 0.6), 'contactEmail')
  if (!used.has('businessAddress')) take(best((c) => share(c, (x) => ADDRESS_RE.test(x)), 0.6), 'businessAddress')
  if (!used.has('companyName')) {
    let at = best((c) => share(c, (x) => CORP_RE.test(x)), 0.3)
    // 회사 말이 없는 목록(상호만 적은 가게 이름 등) — 숫자가 아니고 사람 이름 칸도 아닌 첫 글자 칸
    if (at < 0) {
      for (let i = 0; i < width; i++) {
        if (columns[i] !== 'skip') continue
        const c = col(i)
        if (share(c, (x) => /[가-힣A-Za-z]/.test(x)) >= 0.6 && share(c, (x) => PERSON_RE.test(x)) < 0.8) {
          at = i
          break
        }
      }
    }
    // 그래도 없으면(전부 두세 글자 이름처럼 보이는 한 칸짜리 목록) 남은 첫 글자 칸
    if (at < 0) at = columns.findIndex((f, i) => f === 'skip' && share(col(i), (x) => /[가-힣A-Za-z]/.test(x)) >= 0.6)
    take(at, 'companyName')
  }
  // 제목 줄이 있는데 이름 칸이라고 적힌 것이 없으면 모양만으로 집지 않는다 — '법인 대표님 · 서울 대표님' 이 됐다
  if (!header && !used.has('contactName') && !used.has('representativeName')) take(best((c) => (looksLikePeople(c) ? 1 : 0), 1), 'contactName')
  // D-1017 제목은 있는데 제자리가 없는 칸은 메모로 — 줄 번호 · 등록일 · 비밀 칸만 뺀다
  if (header) for (let i = 0; i < width; i++) if (columns[i] === 'skip' && !NO_USE.test(headKey(first[i])) && col(i).some((c) => c !== '')) take(i, 'memo')
  return { header, columns }
}

/** 사업자등록번호 — 세 자리 · 두 자리 · 다섯 자리일 때만 000-00-00000 으로. 아니면 비운다(전화번호 '010-1234-567' 을 번호로 넣지 않는다) */
export function tidyBizNo(v: string): string {
  const d = digits(v)
  return BIZ_RE.test(v.trim()) && d[0] !== '0' ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : ''
}

/** 법인등록번호 — 열세 자리(마지막 자리 검사까지)일 때만 */
const tidyCorpNo = (v: string): string => {
  const d = digits(v)
  return d.length === 13 && corpNoChecksumOk(d) ? `${d.slice(0, 6)}-${d.slice(6)}` : ''
}

/** 우리나라 전화번호 모양인가(숫자만) — 휴대폰 010 은 열한 자리 · 지역번호 · 대표번호(1588 …) */
const isPhone = (d: string) => /^(?:010\d{8}|01[16789]\d{7,8}|02\d{7,8}|0[3-6]\d\d{7,8}|0(?:70|50\d?|80)\d{7,8}|1[5-9]\d{2}\d{4})$/.test(d)
const dash = (d: string) => (d.startsWith('02') ? `02-${d.slice(2, -4)}-${d.slice(-4)}` : `${d.slice(0, 3)}-${d.slice(3, -4)}-${d.slice(-4)}`)
/** 전화 — 전화번호 모양일 때만 적힌 그대로. 엑셀이 지운 앞의 0 은 되돌린다. 아니면 비운다(깨진 번호를 넣지 않는다) */
export function tidyPhone(v: string): string {
  const t = v.trim()
  const d = digits(t)
  if (/^\+?82[\s-]/.test(t) || /^\+82/.test(t)) return isPhone(`0${d.slice(2)}`) ? dash(`0${d.slice(2)}`) : ''
  // 엑셀이 숫자로 읽어 앞의 0 을 지운 번호(1012345678 · 212345678 · 311234567) — 숫자로만 적혔을 때만
  if (/^\d+$/.test(t) && /^(?:1[016789]\d{7,8}|2\d{8}|[3-6][1-5]\d{7,8}|70\d{8})$/.test(t) && isPhone(`0${d}`)) return dash(`0${d}`)
  return isPhone(d) ? t : ''
}
/** 한 칸에 번호가 둘이면('010-… / 02-…') 앞의 것을 — 적힌 그대로는 메모에도(rest) */
function readPhone(v: string): { phone: string; rest: boolean } {
  const one = tidyPhone(v)
  if (one) return { phone: one, rest: false }
  const hit = v.split(/\s*[/,;·]\s*|\s{1,}(?=\(?0\d)/).map((x) => /[\d()\s.+-]{8,}/.exec(x)?.[0] ?? '').map(tidyPhone).find(Boolean) ?? ''
  return { phone: hit, rest: true }
}

/** 이메일 — 이메일 모양일 때만. 아니면 비운다(틀린 주소를 넣지 않는다) */
export function tidyEmail(v: string): string {
  const t = v.trim()
  return EMAIL_RE.test(t) && t.length <= 120 ? t : ''
}

export interface PasteRead {
  rows: PasteRow[]
  /** 업체가 아니라고 보고 뺀 줄 수(합계 · 구역 이름 · 안내 글 · 회사 이름이 빈 줄) */
  noName: number
  /** 그 줄에 적힌 글 — 화면에서 펼쳐 볼 수 있게 */
  left: string[]
  /** 한도(PASTE_READ_ROWS)를 넘어 읽지 않은 줄 수 */
  over: number
  /** 주민등록번호 · 비밀번호를 빼고 읽은 칸 수 */
  secrets: number
}

/** 메모로 옮길 뜻이 없는 값 */
const EMPTY_CELL = /^(?:[-–—.]*|n\/a|(?:해당|특이)?\s*(?:사항)?\s*없음)$/i
/** 한 가지를 적는 칸(이름 · 전화 · 날짜 · 금액 …)에서 비었다는 뜻 — '없음 · 메일없음 · 미정' */
const EMPTY_FIELD = /^(?:[-–—.?]*|n\/a|[가-힣\s]{0,6}없음|미정|모름|미상|x)$/i

/** 병합한 칸을 복사하면 첫 줄에만 값이 있다 — 그 업체의 둘째 줄이라는 것을 알아볼 칸 */
const WHO_FIELDS: ReadonlySet<PasteField> = new Set(['businessNumber', 'corporateNumber', 'representativeName', 'contactName', 'contactTitle', 'contactPhone', 'companyPhone', 'contactEmail'])

/** '구분' 칸을 묶음마다 병합해 둔 표 — 값마다 한 번씩만(첫 줄부터) 적혀 있고 나머지가 비어 있으면 아래로 이어 읽는다 */
function kindBlocks(cells: string[][], start: number, iKind: number, iName: number): ReadonlyMap<number, string> {
  const out = new Map<number, string>()
  if (iKind < 0) return out
  const rows = cells.flatMap((r, i) => (i >= start && (iName < 0 || r[iName]) ? [i] : []))
  const said = rows.map((i) => cells[i][iKind]).filter(Boolean)
  const blank = rows.length - said.length
  if (said.length < 2 || new Set(said).size !== said.length || blank < said.length || !cells[rows[0]]?.[iKind]) return out
  let last = ''
  for (const i of rows) {
    if (cells[i][iKind]) last = cells[i][iKind]
    else out.set(i, last)
  }
  return out
}

/** 줄 · 칸 + 칸 항목 → 업체 줄. 회사 이름이 없는 줄은 뺀다. 못 읽은 값은 버리지 않고 메모 줄로(D-1017) */
export function rowsFromTable(cells: string[][], guess: ColumnGuess, today = ''): PasteRead {
  const at = (f: PasteField) => guess.columns.indexOf(f)
  const heads = guess.header ? (cells[0] ?? []) : []
  const iName = at('companyName')
  const start = guess.header ? 1 : 0
  const units = guess.columns.map((f, i) => (isWonField(f) ? unitAt(cells, guess, i) : 1))
  const memoCols = guess.columns.filter((f) => f === 'memo').length
  const year = Number((today || new Date().toISOString()).slice(0, 4))
  // '대표 연락처 · 담당자 연락처' 가 따로 있으면 — 담당자가 비어 대표를 적는 줄에는 대표의 번호를
  const repPhone = guess.columns.findIndex((f, i) => f === 'memo' && /^대표/.test(headKey(heads[i] ?? '')) && headerField(heads[i] ?? '') === 'contactPhone')
  const rows: PasteRow[] = []
  const left: string[] = []
  const memoAt = new Set(guess.columns.flatMap((f, i) => (f === 'memo' ? [i] : [])))
  const iKind = at('kind')
  const blocks = kindBlocks(cells, start, iKind, iName)
  let noName = 0
  let over = 0
  let secrets = 0
  /** '< 잠재 고객 >' 같은 구역 이름 아래 줄의 구분 */
  let section: RowKind | '' = ''
  /** 바로 위 업체 줄 — 회사 이름 칸을 병합한 표의 둘째 줄이 이어받는다 */
  let above: string[] | null = null
  for (let i = start; i < cells.length; i++) {
    // 비밀번호 · 주민등록번호는 칸을 읽기 전에 모든 칸에서 뺀다
    const r = cells[i].map((c, j) => scrubCell(unguard(c), heads[j] ?? ''))
    let fullName = iName >= 0 ? withoutMarks(r[iName] ?? '') : ''
    const what = roleOfRow(r, fullName, memoAt)
    if (what.role === 'section' && iKind < 0) section = what.kind ?? ''
    if (what.role === 'company' && !fullName && above && guess.header) {
      // 이름 칸이 빈 줄에 사람 · 전화가 없고 업무 · 돈 · 날짜 · 메모만 있으면 위 업체의 둘째 줄이다. 사람이 적혀 있으면 다른 곳일 수 있어 뺀 줄로 알린다
      const has = (test: (f: PasteField) => boolean) => guess.columns.some((f, c) => r[c] !== '' && test(f))
      if (!has((f) => WHO_FIELDS.has(f)) && has((f) => f !== 'skip')) {
        guess.columns.forEach((f, c) => {
          if (f === 'companyName' || WHO_FIELDS.has(f) || (f === 'kind' && !r[c])) r[c] = above?.[c] ?? ''
        })
        fullName = withoutMarks(r[iName] ?? '')
      }
    }
    const companyName = fullName.slice(0, 80)
    if (!companyName || what.role !== 'company') {
      noName++
      left.push(r.filter(Boolean).join(' · ').slice(0, 80))
      continue
    }
    if (rows.length >= PASTE_READ_ROWS) {
      over++
      continue
    }
    if (blocks.has(i)) r[iKind] = blocks.get(i) ?? ''
    above = r
    secrets += r.filter(isScrubbed).length
    const more = emptyMore()
    if (fullName.length > 80) more.memo.push(`회사 이름: ${fullName}`)
    const cell = (f: PasteField): string => {
      const at0 = at(f)
      const raw = at0 >= 0 ? (r[at0] ?? '') : ''
      // '계약여부' 의 X 는 빈 칸이 아니라 답이다
      return (f === 'kind' || f === 'paid' ? EMPTY_CELL : EMPTY_FIELD).test(raw) ? '' : raw
    }
    const labelOf = (f: PasteField) => (heads[at(f)] || PASTE_FIELD_LABEL[f]).trim()
    const keep = (f: PasteField, raw = cell(f)) => more.memo.push(`${labelOf(f)}: ${raw}`)
    /** 읽은 값 · 못 읽었으면 적힌 그대로 메모 줄 */
    const take = <T,>(f: PasteField, read: (raw: string) => T, ok: (v: T) => boolean = Boolean): T => {
      const raw = cell(f)
      const v = read(raw)
      if (!EMPTY_CELL.test(raw) && !ok(v)) {
        keep(f, raw)
        more.unread.push(labelOf(f))
      }
      return v
    }
    /** 짧게 적는 칸 — 넘치는 글은 자르지 않고 메모에도 */
    const short = (f: PasteField, max: number): string => {
      const v = withoutMarks(cell(f))
      if (v.length > max) keep(f, v)
      return v.slice(0, max)
    }
    const won = (f: 'amount' | 'monthly' | 'unpaid' | 'revenue'): number | null => {
      const raw = cell(f)
      if (/^(?:0+|0원|완납|완료)$/.test(raw)) return null
      const v = take(f, (x) => tableWon(x, units[at(f)] ?? 0, f === 'revenue' ? 'revenue' : 'fee'), (n) => n !== null)
      // 금액 옆에 적은 말('300만원(VAT 별도)')은 금액과 함께 메모에도
      if (v !== null && /vat|부가세/i.test(raw)) keep(f, raw)
      return v
    }
    const person = (f: 'representativeName' | 'contactName') => {
      const p = take(f, (x) => readPerson(withoutMarks(x)), (v) => v.name !== '' || cell(f) === '')
      if (p.name && p.rest) keep(f)
      return p
    }
    const phone = (f: 'contactPhone' | 'companyPhone') => {
      const p = take(f, readPhone, (v) => v.phone !== '')
      if (p.phone && p.rest) keep(f)
      return p.phone
    }

    const rep = person('representativeName')
    const who = person('contactName')
    more.representativeName = rep.name
    more.contactTitle = short('contactTitle', 20) || (/^대표|사장/.test(who.title) ? '' : who.title)
    more.companyPhone = phone('companyPhone')
    let contactPhone = phone('contactPhone')
    let repPhoneUsed = false
    if (repPhone >= 0 && !who.name && rep.name) {
      // 담당자 이름이 없는 줄 — 부르는 사람이 대표니 번호도 대표 것
      const p = readPhone(r[repPhone] ?? '')
      if (p.phone) {
        if (contactPhone) more.memo.push(`${labelOf('contactPhone')}: ${contactPhone}`)
        contactPhone = p.phone
        repPhoneUsed = !p.rest
      }
    }
    more.corporateNumber = take('corporateNumber', tidyCorpNo)
    more.signedAt = take('signedAt', (x) => tableDate(x, 2010, year + 2))
    more.endsAt = take('endsAt', (x) => tableDate(x, 2010, year + 30))
    const term = take('term', (x) => tableTerm(x, more.signedAt))
    if (term) {
      // 따로 적힌 계약일 · 끝나는 날과 다르면 — 하나를 고르지 않고 적힌 기간도 메모에
      if ((more.signedAt && more.signedAt !== term.from) || (more.endsAt && more.endsAt !== term.to)) keep('term')
      if (!more.signedAt) more.signedAt = term.from
      if (!more.endsAt) more.endsAt = term.to
    }
    more.amount = won('amount')
    more.monthly = won('monthly')
    more.monthlyLabel = more.monthly ? monthlyNameOfHead(labelOf('monthly')) : ''
    more.unpaid = won('unpaid')
    more.unpaidLabel = more.unpaid ? (/잔금/.test(labelOf('unpaid')) && at('unpaid') >= 0 && heads.length ? '잔금' : '미수금') : ''
    // D-1019 '입금 예정일: 25일' — 매달 받는 돈이 있는 줄이면 매달 받는 날
    const every = more.monthly && at('dueDate') >= 0 ? monthDayOf(cell('dueDate')) : null
    if (every) more.payDay = every
    else more.dueDate = take('dueDate', (x) => tableDate(x, 2010, year + 10))
    readPaid(cell('paid'))
    if (more.dueDate && !more.unpaid) more.memo.push(`${labelOf('dueDate')}: ${more.dueDate}`)
    const work = cell('work')
    more.works = splitWorks(work)
    if (work && more.works.length === 0) keep('work', work)
    more.employeeCount = take('employeeCount', (x) => (/^(?:약\s*)?\d[\d,]*\s*명?(?:\s*\([^)]*\))?$/.test(x) ? x.replace(/^약\s*|\s*\(.*$/g, '').slice(0, 20) : ''))
    // '35명(정규직)' · '약 30명' 처럼 덧붙인 말은 메모에도
    if (more.employeeCount && /약|\(/.test(cell('employeeCount'))) keep('employeeCount')
    more.revenue = won('revenue')
    const asOf = /(20)?(\d{2})\s*년/.exec(heads[at('revenue')] ?? '')
    more.revenueYear = more.revenue && asOf ? `20${asOf[2]}` : ''
    more.establishedAt = take('establishedAt', (x) => tableDate(x, 2000, year))
    more.representativeBirth = take('representativeBirth', (x) => tableBirth(x, today || new Date().toISOString().slice(0, 10)))
    more.nextAction = cell('nextAction')
    more.nextActionDueDate = take('nextActionDueDate', (x) => tableDate(x, 2010, year + 5))
    const kindHead = headKey(heads[at('kind')] ?? '')
    more.kind = take('kind', (x) => kindIn(x, kindHead))
    // '완료' 한 낱말은 계약이 끝났다는 말인지 계약을 마쳤다는 말인지 모른다 — 끝나는 날로 알 수 있을 때만
    if (!more.kind && /^완료$/.test(cell('kind')) && more.endsAt && today) {
      more.kind = more.endsAt < today ? 'closed' : 'contract'
      more.memo.pop()
      more.unread.pop()
    }
    if (!more.kind && !cell('kind')) more.kind = section
    more.unpaidOnce = /총|합계|누계|누적|전체/.test(headKey(heads[at('unpaid')] ?? ''))
    guess.columns.forEach((f, c) => {
      if (f !== 'memo' || (repPhoneUsed && c === repPhone)) return
      const raw = r[c] ?? ''
      const head = (heads[c] ?? '').trim()
      const note = headerField(head) === 'memo'
      // '체납여부: 없음 · 기존대출: 없음' 은 답이다 — 메모 칸의 '없음' 만 비었다는 뜻
      if (!raw || (EMPTY_CELL.test(raw) && (!head || note || !/없음/.test(raw)))) return
      const plain = !head || (memoCols === 1 && note)
      const shown = /^\d{5,}$/.test(raw) && /(금|금액|액|비|비용|료|보수|원)$/.test(headKey(head)) ? Number(raw).toLocaleString('ko-KR') : raw
      more.memo.push(plain ? shown : `${head}: ${shown}`)
    })

    rows.push({
      line: i + 1,
      companyName,
      contactName: who.name || rep.name,
      contactPhone,
      businessNumber: take('businessNumber', tidyBizNo),
      industry: short('industry', 40),
      contactEmail: take('contactEmail', tidyEmail),
      businessAddress: short('businessAddress', 200),
      more,
    })

    /** 입금 여부 · 입금일 — 잔금을 이미 받았으면 받을 돈이 아니다(메모로). 앞날이면 그날이 받을 날 */
    function readPaid(raw: string) {
      if (!raw) return
      // D-1019 '25일 · 매월 25일 · 말일' — 그날 받았다는 말이 아니라 매달 받는 날(매달 받는 돈이 있는 줄만)
      const every = more.monthly ? monthDayOf(raw) : null
      if (every) {
        more.payDay = every
        return
      }
      // 청구 · 출금 · 이체한 날은 입금한 날이 아니다 — 받은 것으로 보지 않고 메모에
      if (BILLING_HEAD.test(headKey(labelOf('paid')))) {
        keep('paid')
        return
      }
      const day = tableDate(raw, 2010, year + 10)
      if (day && today && day > today) {
        if (more.unpaid && !more.dueDate) more.dueDate = day
        else keep('paid')
        return
      }
      const yes = !!day || /^(?:o|ㅇ|○|◯|y|yes|v|✓|유|예|완료|완납|입금|입금완료|입금됨|수금완료|납부완료|결제완료|받음)$/i.test(raw.replace(/\s/g, ''))
      const no = /^(?:x|×|n|no|무|아니오|안됨|미입금|미수|미납|미완료|대기|예정|입금전|입금예정|미결제)$/i.test(raw.replace(/\s/g, ''))
      if (yes && more.unpaid && /잔금/.test(more.unpaidLabel)) {
        more.memo.push(`${labelOf('unpaid')}: ${more.unpaid.toLocaleString('ko-KR')}원 — ${labelOf('paid')} ${raw}`)
        more.unpaid = null
        more.unpaidLabel = ''
      } else if (!no || !more.unpaid) keep('paid')
    }
  }
  return { rows, noName, left, over, secrets }
}

/** 우리가 내려준 파일의 앞 ' (= + 로 시작하는 글이 식으로 읽히지 않게 붙인 것)를 뗀다 */
const unguard = (v: string): string => v.replace(/^'(?=[=+\-@])/, '')

/** 같은 업체의 둘째 줄부터 — 'add' 는 다른 계약(받을 돈을 더한다) · 'skip' 은 같은 줄이 되풀이된 것 */
export interface PasteJoin {
  row: PasteRow
  again: 'add' | 'skip' | undefined
}

export interface BulkPlan {
  /** 새로 등록할 줄 */
  add: PasteRow[]
  /** 이미 있는 업체라 건너뛸 줄 */
  dupes: Array<{ row: PasteRow; existing: string }>
  /** 한 번에 등록하는 수를 넘어 이어서 넣을 곳 */
  later: number
  /** 붙여넣은 목록 안에서 위 줄과 같은 업체인 줄 — 새로 만들지 않고 그 업체에 합친다(joins) */
  repeats: PasteRow[]
  /** D-1017 이미 있는 업체 가운데 빈 칸을 채울 수 있는 곳 — 적혀 있는 값은 덮지 않는다 */
  fills: Array<{ row: PasteRow; id: string; existing: string; filled: string[] }>
  /** 첫 줄 번호 → 그 업체에 합칠 줄들 */
  joins: ReadonlyMap<number, readonly PasteJoin[]>
  /** 이름은 같은데 대표 · 전화 · 지역이 달라 다른 회사로 보이는 줄 — 사람이 고르기 전에는 넣지 않는다 */
  unsure: Array<{ row: PasteRow; existing: string }>
}

interface Who {
  biz: string
  names: string[]
  rep: string
  phones: string[]
  email: string
  region: string
}
const REGION = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청북|충청남|전라북|전라남|경상북|경상남)/
const regionOf = (address: string) => (REGION.exec(address.trim())?.[1] ?? '').replace(/^(충|전|경)[청라상](북|남)$/, '$1$2')
const bizOf = (v: string) => (digits(v).length === 10 ? digits(v) : '')
const rowWho = (r: PasteRow): Who => ({
  biz: bizOf(r.businessNumber),
  names: [r.contactName, r.more.representativeName].filter(Boolean),
  rep: r.more.representativeName,
  phones: [r.contactPhone, r.more.companyPhone].map(digits).filter((d) => d.length >= 8),
  email: r.contactEmail.toLowerCase(),
  region: regionOf(r.businessAddress),
})
const recordWho = (r: ClientOpsRecord): Who => ({
  biz: bizOf(r.businessNumber),
  names: [r.contactName, r.representativeName].map((n) => n.trim()).filter(Boolean),
  rep: r.representativeName.trim(),
  phones: [r.contactPhone, r.companyPhone].map(digits).filter((d) => d.length >= 8),
  email: r.contactEmail.trim().toLowerCase(),
  region: regionOf(r.businessAddress),
})
/** 이름이 같은 두 곳이 같은 회사인가 — 'same' 사람 · 전화 · 이메일이 하나라도 같다 / 'other' 서로 다르다고 적혀 있다 / 'unknown' 견줄 것이 없다 */
function sameCompany(a: Who, b: Who): 'same' | 'other' | 'unknown' {
  if (a.biz && b.biz) return a.biz === b.biz ? 'same' : 'other'
  if (a.phones.some((p) => b.phones.includes(p)) || a.names.some((n) => b.names.includes(n)) || (a.email && a.email === b.email)) return 'same'
  if ((a.rep && b.rep) || (a.region && b.region && a.region !== b.region)) return 'other'
  return a.names.length && b.names.length && a.phones.length && b.phones.length ? 'other' : 'unknown'
}
interface Seen<T> {
  x: T
  who: Who
  key: string
}
/** 같은 업체 찾기 — 사업자등록번호 → 이름(사람 · 전화가 같은 곳 먼저). 보관한 업체는 맨 뒤 */
function findTwin<T>(who: Who, key: string, seen: readonly Seen<T>[]): { hit: T; sure: boolean } | null {
  const byBiz = who.biz ? seen.find((v) => v.who.biz === who.biz) : undefined
  if (byBiz) return { hit: byBiz.x, sure: true }
  if (!key) return null
  const named = seen.filter((v) => v.key === key && !(who.biz && v.who.biz)).map((v) => ({ x: v.x, how: sameCompany(who, v.who) }))
  const hit = named.find((v) => v.how === 'same') ?? named.find((v) => v.how === 'unknown') ?? named[0]
  return hit ? { hit: hit.x, sure: hit.how !== 'other' } : null
}
const pieceOf = (r: PasteRow) => JSON.stringify([r.more.amount, r.more.monthly, r.more.unpaid, r.more.dueDate, r.more.signedAt, r.more.works])

/**
 * 등록 계획 — 이미 있는 업체 · 목록 안에서 겹치는 줄은 새로 만들지 않는다.
 * 같은 사업자등록번호면 같은 업체. 이름만 같으면 대표 · 전화 · 지역을 견줘, 다르다고 적혀 있으면 다른 회사로 본다(D-1017 — 박철수 회사의 번호 · 미수금이 이다움 회사에 들어가지 않게).
 */
export function planBulk(rows: PasteRow[], existing: ClientOpsRecord[], today = '', opt: { asNew?: boolean; max?: number } = {}): BulkPlan {
  const news: Seen<PasteRow>[] = []
  const dupes: BulkPlan['dupes'] = []
  const sameAs: { row: PasteRow; first: PasteRow }[] = []
  const fills: BulkPlan['fills'] = []
  const unsure: BulkPlan['unsure'] = []
  const joins = new Map<number, PasteJoin[]>()
  const order = [...existing.filter((r) => r.archivedAt === null), ...existing.filter((r) => r.archivedAt !== null)]
  const seen: Seen<ClientOpsRecord>[] = order.map((r) => ({ x: r, who: recordWho(r), key: companyKey(r.companyName) }))
  const firstOf = new Map<string, PasteRow>()
  const join = (first: PasteRow, row: PasteRow, hadFees: boolean) => {
    const list = joins.get(first.line) ?? []
    const all = [first, ...list.map((j) => j.row)]
    // 똑같은 줄이 되풀이됐거나, '총 미수금' 처럼 합친 금액을 계약마다 적어 둔 표 — 받을 돈을 또 더하지 않는다
    const twice = all.some((r) => pieceOf(r) === pieceOf(row)) || (row.more.unpaidOnce && all.some((r) => r.more.unpaid === row.more.unpaid))
    joins.set(first.line, [...list, { row, again: twice ? 'skip' : hadFees ? undefined : 'add' }])
  }
  for (const row of rows) {
    const who = rowWho(row)
    const key = companyKey(row.companyName)
    const found = findTwin(who, key, seen)
    if (found?.sure) {
      const rec = found.hit
      dupes.push({ row, existing: rec.companyName })
      if (!today || rec.archivedAt !== null) continue // 보관한 업체는 그대로 둔다
      const first = firstOf.get(rec.id)
      if (first) join(first, row, rec.fees.length > 0)
      else firstOf.set(rec.id, row)
      continue
    }
    const again = findTwin(who, key, news)
    if (again?.sure) {
      sameAs.push({ row, first: again.hit })
      join(again.hit, row, false)
      continue
    }
    if (found) unsure.push({ row, existing: found.hit.companyName })
    if (!found || opt.asNew) news.push({ x: row, who, key })
  }
  for (const [id, row] of firstOf) {
    const rec = order.find((r) => r.id === id) as ClientOpsRecord
    const { filled } = fillFromRows(rec, row, joins.get(row.line), { today, at: rec.updatedAt })
    if (filled.length) fills.push({ row, id, existing: rec.companyName, filled })
  }
  const all = news.map((n) => n.x)
  const add = all.slice(0, opt.max ?? PASTE_MAX_ROWS)
  const now = new Set(add)
  return { add, later: all.length - add.length, dupes, repeats: sameAs.filter((x) => now.has(x.first)).map((x) => x.row), fills, joins, unsure }
}

/** 그 업체의 줄을 모두(둘째 줄부터는 합친다) */
export function fillFromRows(record: ClientOpsRecord, row: PasteRow, more: readonly PasteJoin[] | undefined, ctx: PasteCtx): FillResult {
  const out = withPasteRow(record, row, ctx)
  for (const j of more ?? []) {
    const next = withPasteRow(out.record, j.row, { ...ctx, created: false, again: j.again ?? 'more' })
    out.record = next.record
    out.filled = [...out.filled, ...next.filled.filter((f) => !out.filled.includes(f))]
  }
  // 여러 줄에서 채웠어도 활동에는 한 줄로 — 무엇을 채웠는지 모두
  if (more?.length && !ctx.created && out.filled.length) out.record = withActivity({ ...out.record, activity: record.activity }, 'profile', listFillText(out.filled), null, ctx.at)
  return out
}

/** 새로 등록할 업체의 업무 이름 — 같은 업체의 둘째 줄에 적힌 것까지(한 업체는 한 번만 센다) */
export function planWorks(plan: BulkPlan, picked: RowKind | null): { name: string; count: number }[] {
  return worksIn(
    plan.add.map((r) => ({ ...r, more: { ...r.more, works: [...new Set([r, ...(plan.joins.get(r.line) ?? []).map((j) => j.row)].flatMap((x) => x.more.works))] } })),
    picked,
  )
}

/** 미리 보기 위 한 줄 — 몇 곳을 등록하고 무엇을 건너뛰는지 */
export function bulkSummaryLine(plan: BulkPlan, read: Pick<PasteRead, 'noName' | 'over'>): string {
  const parts = [`등록할 곳 ${plan.add.length}`]
  if (plan.dupes.length) parts.push(`이미 있는 곳 ${plan.dupes.length}`)
  if (plan.repeats.length) parts.push(`같은 업체의 다른 줄 ${plan.repeats.length}(합쳐 넣어요)`)
  if (plan.unsure.length) parts.push(`이름만 같은 곳 ${plan.unsure.length}`)
  if (read.noName) parts.push(`업체가 아닌 줄 ${read.noName}`)
  if (plan.later) parts.push(`한 번에 ${PASTE_MAX_ROWS}곳까지 — 남은 ${plan.later}곳은 이어서`)
  if (read.over) parts.push(`한 번에 ${PASTE_READ_ROWS.toLocaleString('ko-KR')}줄까지 — 남은 ${read.over}줄은 나눠서`)
  return parts.join(' · ')
}

/** 요약 아래 한 줄 — 이름 · 전화 말고 같이 넣는 칸과 곳 수(없으면 빈 글) */
export function bulkExtrasLine(rows: readonly PasteRow[], joins: BulkPlan['joins'] = new Map()): string {
  const n = (has: (r: PasteRow) => unknown) => rows.filter((r) => has(r)).length
  // 같은 업체의 둘째 줄에서 더하는 돈까지 — 미리 본 금액과 들어간 금액이 같게
  const owed = rows.map((r) => (r.more.unpaid ?? 0) + (joins.get(r.line) ?? []).reduce((sum, j) => sum + (j.again === 'add' ? (j.row.more.unpaid ?? 0) : 0), 0)).filter(Boolean)
  const parts = (
    [
      ['계약일', n((r) => r.more.signedAt)],
      ['계약 끝나는 날', n((r) => r.more.endsAt)],
      ['계약 금액', n((r) => r.more.amount)],
      ['매달 받는 돈', n((r) => r.more.monthly)],
      ['받을 돈', owed.length, owed.reduce((sum, x) => sum + x, 0)],
      ['다음 할 일', n((r) => r.more.nextAction || r.more.nextActionDueDate)],
      ['직원 수', n((r) => r.more.employeeCount)],
      ['매출', n((r) => r.more.revenue)],
      ['설립일', n((r) => r.more.establishedAt)],
      ['대표 생년월일', n((r) => r.more.representativeBirth)],
      ['이메일', n((r) => r.contactEmail)],
      ['주소', n((r) => r.businessAddress)],
      ['메모', n((r) => r.more.memo.length)],
    ] as const
  ).filter(([, c]) => c > 0)
  return parts.length ? `${parts.map(([l, c, won]) => `${l} ${c}곳${won ? `(${won.toLocaleString('ko-KR')}원)` : ''}`).join(' · ')}도 같이 넣어요` : ''
}

/** D-1017 미리 보기 한 줄 — 이 업체에 같이 넣는 것('계약 25.3.2 ~ 26.3.1 · 잔금 1,000,000원 · 메모') */
export function rowGist(r: PasteRow): string {
  const m = r.more
  const d = (x: string) => `${x.slice(2, 4)}.${Number(x.slice(5, 7))}.${Number(x.slice(8, 10))}`
  return [
    m.kind === 'prospect' ? '잠재고객' : m.kind === 'closed' ? '끝난 고객' : '',
    m.signedAt || m.endsAt ? `계약 ${m.signedAt ? d(m.signedAt) : '?'}${m.endsAt ? ` ~ ${d(m.endsAt)}` : ''}` : '',
    m.amount ? `계약 금액 ${m.amount.toLocaleString('ko-KR')}원` : '',
    m.monthly ? `${m.monthlyLabel} 매달 ${m.payDay ? `${m.payDay === 31 ? '말일' : `${m.payDay}일`} ` : ''}${m.monthly.toLocaleString('ko-KR')}원` : '',
    m.unpaid ? `${m.unpaidLabel} ${m.unpaid.toLocaleString('ko-KR')}원${m.dueDate ? `(${d(m.dueDate)})` : ''}` : '',
    m.works.join(', '),
    m.nextActionDueDate ? `${d(m.nextActionDueDate)} ${m.nextAction || '연락'}` : m.nextAction,
    m.revenue ? `매출 ${m.revenue.toLocaleString('ko-KR')}원` : '',
    m.employeeCount ? `직원 ${m.employeeCount.replace(/명$/, '')}명` : '',
    m.memo.length ? '메모' : '',
  ].filter(Boolean).join(' · ')
}

/** D-1019 매달 받는 돈이 적힌 계약 고객 — 받는 날까지 적힌 곳(day) · 날이 없어 메모로 남는 곳(noDay) */
export function monthlyIn(rows: readonly PasteRow[], picked: RowKind | null): { day: number; noDay: number; amount: number } {
  const live = rows.filter((r) => r.more.monthly && (kindOfRow(r, picked) ?? 'contract') === 'contract')
  const day = live.filter((r) => r.more.payDay)
  return { day: day.length, noDay: live.length - day.length, amount: day.reduce((n, r) => n + (r.more.monthly ?? 0), 0) }
}

/** D-1017 어느 업체인지 — 줄에 '구분' 이 있으면 그것, 없으면 사람이 고른 것 */
export const kindOfRow = (row: PasteRow, picked: RowKind | null): RowKind | null => row.more.kind || picked

/** D-1017 적힌 업무 이름과 곳 수 — 많이 나온 것부터(계약 고객 줄만 · 업무 탭에서 시작할지 사람이 고른다) */
export function worksIn(rows: readonly PasteRow[], picked: RowKind | null): { name: string; count: number }[] {
  const out = new Map<string, number>()
  for (const r of rows) if (kindOfRow(r, picked) === 'contract') for (const w of r.more.works) out.set(w, (out.get(w) ?? 0) + 1)
  return [...out].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'))
}

/* ------------------------------------------------------------------ */
/* D-584 업체 목록 엑셀 파일로 내려받기(CSV) — 붙여넣기의 짝                 */
/* ------------------------------------------------------------------ */

/** 내려받는 표의 제목 줄 — 붙여넣기(guessColumns)가 그대로 다시 읽는 말로 */
export const CLIENTS_CSV_HEADER = ['회사명', '대표자', '전화', '사업자등록번호', '업종', '구분', '다음 할 일', '기한', '등록일', '이메일', '주소', '담당자', '회사 전화', '직원 수', '설립일', '계약일', '계약 종료일', '계약금액(원)'] as const

/** 한 칸 — 쉼표 · 따옴표 · 줄바꿈이 있으면 따옴표로 감싼다. = + - @ 로 시작하면 엑셀이 식으로 읽지 않게 앞에 ' 를 붙인다. */
function csvCell(value: string): string {
  let v = value.replace(/\r\n?/g, '\n')
  if (/^[=+\-@\t]/.test(v)) v = `'${v}`
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

/** 업체 목록 → CSV(보관한 업체는 뺀다 · 이름 순). 읽기만 — 아무것도 바꾸지 않는다. */
export function clientsCsv(records: readonly ClientOpsRecord[]): { csv: string; count: number } {
  const live = records.filter((r) => r.archivedAt === null).sort((a, b) => a.companyName.localeCompare(b.companyName, 'ko'))
  const lines = [CLIENTS_CSV_HEADER.join(',')]
  for (const r of live) {
    const stage = contractStageOf(r.status)
    lines.push(
      [
        r.companyName, r.representativeName, r.contactPhone, r.businessNumber, r.industry, stage === 'pre' ? '잠재고객' : stage === 'closed' ? '계약 끝남' : '계약 고객',
        r.nextAction, r.nextActionDueDate, r.createdAt.slice(0, 10), r.contactEmail, r.businessAddress,
        r.contactName !== r.representativeName ? r.contactName : '', r.companyPhone, r.employeeCount, r.establishedAt, r.contract.signedAt, r.contract.endsAt ?? '', r.contract.cashAmount ?? '',
      ]
        .map((c) => csvCell(String(c ?? '')))
        .join(','),
    )
  }
  return { csv: lines.join('\r\n') + '\r\n', count: live.length }
}

