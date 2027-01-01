/**
 * D-1084 해마다 돌아오는 날 — 회사가 세무서에 내는 날 · 총회 · 결산. 법 조문으로 확인한 것만 한 표에.
 *
 * 1년 일정표가 비어 보이던 까닭은 우리가 아는 기한(신청 마감 · 서류 만료)만 놓았기 때문이다. 1월에 계약 고객의 표를 열면 열두 달 가운데 열 달이 '—' 였다.
 * 대표님에게 1년은 부가세 · 법인세 · 중간예납으로 돈이 나가는 달과 새 재무제표가 나오는 달로 나뉜다 — 그 날에 우리가 함께 할 일을 붙인다.
 *
 * 확인한 곳(법제처 국가법령정보센터 · 2027-01-01 시행 조문을 읽음)
 *  - 부가가치세법 제5조(과세기간) · 제48조 ①(예정신고 — 끝난 뒤 25일) · 제49조 ①(확정신고 — 끝난 뒤 25일) · 제67조 ①(간이과세자 — 한 해가 끝난 뒤 25일) · 제66조 ③(1 ~ 6월에 세금계산서를 발급한 간이과세자는 7월 25일까지 신고)
 *  - 법인세법 제60조 ①(사업연도가 끝나는 달의 말일부터 3개월 · 성실신고확인서를 내면 4개월) · 제63조 ① ② ③(첫 6개월이 지난 날부터 2개월 · 새로 세운 첫해는 없음) · 제63조의2 ①(작년 세액 또는 상반기 실적)
 *  - 소득세법 제65조 ①(중간예납 11월 30일까지) · 제70조 ①(5월 1일 ~ 31일) · 제70조의2 ②(성실신고확인 대상 6월 30일) · 제78조 ①(사업장 현황신고 2월 10일)
 *  - 국세기본법 제5조 ①(기한이 토 · 일 · 공휴일 · 노동절이면 그다음 날) · 상법 제365조 ① · 제449조 ① · 제388조(정기총회 · 재무제표 승인 · 이사 보수)
 *
 * 법인은 회사 정보에 적힌 결산월로 센다 — 모르면 12월 결산으로 보고 결산월에 걸린 날(법인세 · 중간예납 · 총회)을 '확인' 으로 표시한다. 부가세는 결산월과 상관없이 정해진 날이다.
 * 얼마를 내는지 · 내야 하는지는 여기서 판단하지 않는다(세무사). 순수 함수 · 규칙(AI 아님).
 */
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'

export type BizType = '' | 'individual' | 'corporation'

/** 토 · 일 · 공휴일(표가 있는 해만) */
function restDay(date: string): boolean {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay()
  return dow === 0 || dow === 6 || (KR_PUBLIC_HOLIDAYS[Number(date.slice(0, 4))] ?? []).some((h) => h.date === date)
}

/** 법에 적힌 날 → 쉬는 날이면 그다음 날(국세기본법 제5조 ①) */
export function legalDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  while (restDay(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** 그 달의 마지막 날 'YYYY-MM-DD' — m 은 1부터(13 이면 다음 해 1월) */
const monthEnd = (y: number, m: number): string => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)

/** 신고 달 — 법인은 결산월 뒤 석 달째 말일(모르면 12월 결산 → 3월 31일) · 개인 5월 31일. from 이후 첫 번째. 올해 세운 회사는 올해 신고할 작년 몫이 없다(D-1090) */
export function filingDate(type: BizType, from: string, establishedAt = '', settle: number | null = null): { date: string; name: string } {
  if (type === 'corporation' && settle && settle !== 12) {
    for (let y = Number(from.slice(0, 4)) - 1; ; y += 1) {
      const date = legalDay(monthEnd(y, settle + 3))
      // 그 결산 때 이미 있던 회사만 — 결산일 뒤에 세웠으면 다음 결산부터
      if (date >= from && (!establishedAt || establishedAt <= monthEnd(y, settle))) return { date, name: '법인세 신고' }
    }
  }
  const md = type === 'individual' ? '05-31' : '03-31'
  const name = type === 'individual' ? '종합소득세 신고' : type === 'corporation' ? '법인세 신고' : '법인세 · 종합소득세 신고'
  const y = Number(from.slice(0, 4))
  const now = legalDay(`${y}-${md}`)
  return { date: now >= from && establishedAt.slice(0, 4) !== String(y) ? now : legalDay(`${y + 1}-${md}`), name }
}

/** 'n년분 경정청구' → 그해 분 경정청구 마감(법정신고기한 뒤 5년 · 12월 결산 기준) */
export function refundDeadline(year: number, type: BizType): string {
  return `${year + 6}-${type === 'individual' ? '05-31' : '03-31'}`
}

export interface YearDate {
  id: string
  /** 달 안 아무 때나 하면 되는 일은 '' */
  date: string
  month: string
  title: string
  detail: string
  /** 결산월에 걸린 날 — 12월 결산으로 본 것 */
  approx: boolean
  /** 세무서에 내는 날(세무사가 하는 일) — 할 일로 미리 골라 두지 않는다 */
  office: boolean
}

export interface YearDateCtx {
  type: BizType
  companyName: string
  industry: string
  establishedAt: string
  /** 부가세를 신고한 자취(과세표준증명 · 부가세 신고서)가 있다 — 업종이 면세처럼 보여도 부가세 줄을 넣는다 */
  vatSeen: boolean
  /** 면세사업자 서류(사업장 현황신고서 · 수입금액증명)가 있다 */
  vatFreeSeen: boolean
  /** 결산월(회사 정보) — 모르면 null · 12월로 보고 '확인' */
  settle?: number | null
}

/** 부가세를 안 내는 일이 많은 업종 — 자취가 없으면 부가세 줄을 넣지 않는다(틀리게 적느니 비운다) */
const VAT_FREE = /병원|의원|치과|한의|요양|학원|교습|어린이집|유치원|보험|은행(?!나무)|금융|출판|농업|축산|어업|양식(?:업|장)|장례|산후조리|사회복지/
/** 그 낱말이 들어 있어도 물건을 만들고 · 팔고 · 지어 주는 일(과세) — '병원 인테리어' · '의료기기 제조(병원 납품)' · '금융 소프트웨어 개발'. 운전학원 · 동물병원도 부가세를 신고한다 */
const VAT_PAYS = /제조|인테리어|소프트웨어|프로그램|개발|시스템|장비|기계|기기|용품|비품|가구|가공|도매|소매|유통|납품|무역|건설|공사|시공|설비|설계|청소|세탁|광고|디자인|마케팅|컨설팅|음식|식당|카페|주점|렌탈|임대|운전|동물|애견|반려/
/** 업종 글만 보고 부가세를 안 내는 곳으로 볼 수 있나 — 1년 일정표 · 지난해 서류 부탁 · 정책자금 신청 서류가 같이 쓴다 */
export const looksVatFree = (work: string): boolean => VAT_FREE.test(work) && !VAT_PAYS.test(work)
/** 주주총회가 없는 법인 */
const NO_SHARES = /유한\s*(?:책임\s*)?회사|유한\s*$|^\s*유한\s|\(유\)|합자|합명|조합|재단|사단|학교|교회|협회|(?:법무|세무|노무|특허|회계|의료)\s*법인/
/** 주주총회가 없는 법인인가 — '주식회사 유한테크 · (주)한솔재단' 은 주식회사다 */
export const noShares = (name: string | null | undefined): boolean => !/주식\s*회사|\(\s*주\s*\)|\u3231/.test(name ?? '') && NO_SHARES.test(name ?? '')

/** 이 회사의 1년 — from 이 속한 달부터 until 달 앞까지(YYYY-MM). 어떤 사업자인지 모르면 아무것도 적지 않는다 */
export function yearDatesOf(c: YearDateCtx, from: string, until: string): YearDate[] {
  if (!c.type) return []
  const corp = c.type === 'corporation'
  const out: YearDate[] = []
  const years = [Number(from.slice(0, 4)), Number(from.slice(0, 4)) + 1]
  const put = (id: string, y: number, md: string, title: string, detail: string, approx = false) => {
    const date = legalDay(`${y}-${md}`)
    if (date >= from && date.slice(0, 7) < until) out.push({ id: `${id}:${y}`, date, month: date.slice(0, 7), title, detail, approx, office: true })
  }
  const inMonth = (id: string, mm: string, title: string, detail: string, approx = false, lastYear = true) => {
    for (const y of years) {
      // D-1090 올해 세운 회사에는 작년 결산 · 작년 소득이 없다 — 결산 전 점검(11월)만
      if (lastYear && c.establishedAt.slice(0, 4) === String(y)) continue
      const month = `${y}-${mm}`
      if (month >= from.slice(0, 7) && month < until) out.push({ id: `${id}:${y}`, date: '', month, title, detail, approx, office: false })
    }
  }
  const end = c.settle ?? 12
  const guessEnd = !c.settle
  const vatFree = !c.vatSeen && (c.vatFreeSeen || looksVatFree(c.industry))
  // 업종도 신고한 자취도 모르면 부가세를 내는 곳인지 모른다 — '확인'
  const guess = !c.vatSeen && !c.industry.trim()
  /** 그 기간에 문을 연 회사인가 — 아직 세우지 않은 때의 신고는 없다 */
  const open = (until: string) => !c.establishedAt || c.establishedAt <= until
  for (const y of years) {
    if (!vatFree) {
      if (open(`${y - 1}-12-31`)) put('vat1', y, '01-25', '부가세 신고', '작년 매출이 정해져요 · 신고가 처리되면 과세표준증명을 새로 떼요', guess)
      if (corp && open(`${y}-03-31`)) put('vat2', y, '04-25', '부가세 예정신고', '1 ~ 3월 몫 · 작은 법인은 세무서 고지서로 내요', guess)
      if (open(`${y}-06-30`)) put('vat3', y, '07-25', '부가세 신고', corp ? '상반기 매출이 정해져요 · 늘었으면 자금 조건을 다시 봐요' : '상반기 매출이 정해져요 · 간이과세자는 상반기에 세금계산서를 발행했을 때만 신고해요', guess)
      if (corp && open(`${y}-09-30`)) put('vat4', y, '10-25', '부가세 예정신고', '7 ~ 9월 몫 · 작은 법인은 세무서 고지서로 내요', guess)
    } else if (!corp && open(`${y - 1}-12-31`)) put('site', y, '02-10', '사업장 현황신고', '부가세를 안 내는 사업자가 작년 매출을 알리는 신고예요', true)
    // 새로 세운 첫해에는 중간예납이 없다(법인세법 제63조 ① · 소득세법 제65조 ①)
    if (c.establishedAt.slice(0, 4) !== String(y)) {
      if (corp && end === 12) put('mid', y, '08-31', '법인세 중간예납', '작년 세금이나 상반기 실적으로 계산 · 이익이 줄었으면 세무사와 먼저', guessEnd)
      else if (!corp) put('mid', y, '11-30', '종합소득세 중간예납', '세무서가 보낸 고지서로 · 사업이 줄었으면 세무사와 먼저')
    }
  }
  if (corp && end !== 12) {
    // 결산월이 12월이 아닌 법인 — 그 회사의 결산 달에서 센다(법인세법 제60조 ① · 제63조 ③ · 상법 제365조 ①)
    for (const y of [years[0] - 1, ...years]) {
      // 그 결산 때 이미 있던 회사만
      const had = !c.establishedAt || c.establishedAt <= monthEnd(y, end)
      const at = (id: string, plus: number, title: string, detail: string) => {
        const month = monthEnd(y, end + plus).slice(0, 7)
        if (month >= from.slice(0, 7) && month < until) out.push({ id: `${id}:${month}`, date: '', month, title, detail, approx: false, office: false })
      }
      if (had && !noShares(c.companyName)) at('meet', 3, '정기주주총회 — 배당 · 임원 보수 · 정관 안건', '지난 결산 재무제표 승인과 같이 정해요')
      if (had) at('again', 4, '새 재무제표로 다시 진단', '지난 결산으로 자금 · 인증 · 세금 조건을 다시 봐요')
      at('close', -1, '결산 전 점검 — 부채 · 이익 · 연구개발비', `재무제표는 ${end}월 말일 숫자로 정해져요`)
      // 사업연도 첫 여섯 달이 끝난 날부터 두 달
      const mid = legalDay(monthEnd(y, end + 8))
      if (had && mid >= from && mid.slice(0, 7) < until) out.push({ id: `mid:${mid}`, date: mid, month: mid.slice(0, 7), title: '법인세 중간예납', detail: '지난해 세금이나 앞 여섯 달 실적으로 계산 · 이익이 줄었으면 세무사와 먼저', approx: false, office: true })
    }
  } else if (corp) {
    if (!noShares(c.companyName)) inMonth('meet', '03', '정기주주총회 — 배당 · 임원 보수 · 정관 안건', '작년 재무제표 승인과 같이 정해요', guessEnd)
    inMonth('again', '04', '새 재무제표로 다시 진단', '작년 결산으로 자금 · 인증 · 세금 조건을 다시 봐요')
    inMonth('close', '11', '결산 전 점검 — 부채 · 이익 · 연구개발비', '재무제표는 12월 31일 숫자로 정해져요', guessEnd, false)
  } else {
    inMonth('again', '07', '새 소득금액증명으로 다시 진단', '작년 소득으로 자금 · 세금 조건을 다시 봐요')
    inMonth('close', '11', '연말 전 점검 — 매출 · 이익 · 직원 수', '올해 소득은 12월 31일까지로 정해져요', false, false)
  }
  return out
}
