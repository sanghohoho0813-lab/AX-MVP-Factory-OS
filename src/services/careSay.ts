/**
 * D-1133 안부 한 통에 담을 것 하나 — 같은 글을 두 번 보내지 않게.
 *
 * 한 고객이 1년 동안 받는 글을 통째로 뽑아 읽어 보니, 맡은 일을 마친 고객에게 일곱 달 내내
 * '요즘 사업은 어떠신지 안부 여쭙니다 · 그동안 함께한 일은 정책자금입니다 · 필요하신 것 있으시면 …' 이 글자까지 똑같이 나갔다.
 * 안부는 '이번에 왜 연락했는지' 가 있어야 답이 온다 — 그래서 그 회사의 기록에서 지금 전할 것을 하나만 고른다.
 *
 *   마친 일(두 달 안) → 곧 오는 날(부가세 · 법인세 · 종합소득세 · 중간예납 — 이 회사에 해당하는 것만) → 함께 정한 올해 목표 → 연말 점검 → 여쭐 것 하나(달마다 다르게)
 *
 *  - 한 번 말한 것은 다시 말하지 않는다(여쭐 것은 다섯 달 뒤에 다시) — 기억은 업체 기록 `care.said`(새 표 0).
 *  - 날짜는 yearDates 한 표 · '확인' 인 것(결산월 · 부가세 여부를 모르는 회사)은 말하지 않는다. 얼마를 내는지 · 내야 하는지는 세무사 몫이다.
 *  - 쓰는 사람이 세무사 · 노무사일 수도 있어 '세무사무소에 보내세요' 대신 '신고를 맡으신 곳' 이라고 한다.
 *  - 금액 · 판정 · 상품 이야기 0. 대출 · 승계처럼 문자 알림에 뜨면 곤란한 말은 꺼내지 않는다.
 * 순수 함수 · 규칙(AI 아님).
 */
import { localDateOf } from '../lib/appClock'
import type { ClientOpsRecord } from '../types/clientOps'
import { serviceCallName } from '../content/clientOpsCatalog'
import { businessTypeOf } from '../tools/shared/clientPrefill'
import { usableFactValue } from './customerFacts'
import { settleMonthOf } from './fiscalMonth'
import { publicName } from './sayName'
import { filingDate, yearDatesOf, type YearDate } from './yearDates'
import { vatTraceOf } from './yearDocs'
import { goalSayable, goalShort, openGoals } from './yearGoals'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const plus = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** '7월 26일(월)' */
const dayWord = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일(${'일월화수목금토'[new Date(`${d}T00:00:00Z`).getUTCDay()]})`

/** 마친 일을 묻는 것은 두 달 반까지 */
const DONE_DAYS = 75
/** 곧 오는 날 — 너무 코앞이면 늦다 */
const DATE_FROM = 4
const DATE_UNTIL = 40
/** 여쭌 것을 다시 여쭙기까지 */
export const ASK_AGAIN_DAYS = 150

export interface CareSay {
  /** 한 번 말했는지 기억하는 이름 */
  key: string
  /** 고객 글의 한 줄 */
  text: string
  /** 나에게 보이는 짧은 말 — '7월 부가세 신고' */
  label: string
  /** 답을 듣고 싶은 글이면 끝인사가 다르다 */
  ask: boolean
}

/**
 * 고객 글에 '부가세 신고가 있습니다' 라고 써도 되는 업종 — 신고한 자취가 없으면 **부가세를 내는 것이 분명한 말** 이 있고 안 낼 수 있는 말이 없을 때만.
 * 안 내는 업종을 하나씩 적어 막는 방식은 끝없이 샜다(한우 도매 · 콩나물 제조 · 산부인과 · 국민주택 건설 …). 모르면 말하지 않는다 — 1년 일정표(내 화면)에는 그대로 있다.
 */
const SURELY_TAXED =
  /기계|금속|철강|주물|금형|사출|프레스|용접|도금|가공(?:업)?|부품|전자|전기|반도체|배터리|로봇|자동차|조선|항공|플라스틱|고무|화학|도료|페인트|화장품|섬유|의류|봉제|패션|신발|가방|가구|목재|유리|시멘트|레미콘|인쇄|포장|소프트웨어|프로그램|앱\s*개발|웹|홈페이지|정보\s*통신|IT|게임|디자인|광고|마케팅|컨설팅|경영\s*지원|인테리어|실내\s*건축|전기\s*공사|설비\s*공사|소방|창호|간판|음식|식당|카페|커피|주점|제과|베이커리|치킨|피자|분식|미용실|네일|세탁|헬스|피트니스|골프|당구|노래|숙박|호텔|모텔|펜션|세차|정비|렌탈|임대업?\s*(?:\(|·|,)?\s*(?:장비|차량|기계)|물류|창고|화물|택배|퀵|전자\s*상거래|쇼핑몰|무역|완구|문구|사무용품|철물|공구|휴대폰|컴퓨터|의료\s*기기|제약|건강\s*기능\s*식품|(?:건설|건축|토목|조경)(?:업|공사)?/
/** 안 낼 수 있는 것이 섞인 말 — 이 말이 있으면 자취가 있을 때만(먹을거리 원재료 · 병원 · 교육 · 책 · 꽃 · 집 · 보험 · 버스 …) */
const MAYBE_FREE =
  /정육|축산|한우|돼지|돈육|우육|닭|오리|계육|육류|도축|과일|청과|채소|야채|버섯|양파|마늘|고추|인삼|콩나물|두부|김치|(?:^|[^가-힣])김(?:\s|$|구이|가공)|소금|새우|젓갈|농산|농수산|농업|축산|수산|어업|생선|어류|활어|선어|패류|해조|건어물|양식|양봉|(?:^|[^가-힣])꿀|계란|달걀|미곡|양곡|곡물|곡류|잡곡|정미|(?:^|[^가-힣])쌀(?!국수|빵|과자)|우유|식자재|식료품|반찬|화훼|화원|꽃|원예|묘목|조경수|도서|서적|서점|(?:^|[^가-힣])책(?!상|장|꽂이)|신문|잡지|출판|연탄|주택|(?:토지|부동산)|병원|의원|치과|한의|산부인과|요양|재가|데이케어|간병|복지|보육|어린이집|유치원|학원|교습|교육|보험|은행(?!나무)|금융|대부|장례|장의|상조|산후|여객|버스|택시/
/** 차려 파는 곳은 과세다('정육식당 · 생선구이 전문점 · 쌀국수집') */
const EAT_IN = /음식(?!료)|식당|주점|카페|레스토랑|커피|구이|국수|횟집|치킨|분식/
const taxed = (words: string): boolean => EAT_IN.test(words) || (SURELY_TAXED.test(words) && !MAYBE_FREE.test(words))

export interface CareDate {
  id: string
  date: string
  name: string
  /** 안부 글의 한 줄 */
  text: string
  /** 월간 알림의 짧은 말 */
  short: string
  /** 꼭 있는 신고인지 모르면 그 까닭 — 월간 알림에서는 꺼 둔 채 */
  unsure: string
}

/** 이 회사의 해마다 오는 날(세무서에 내는 것) — 모르는 것 · '확인' 인 것은 뺀다 */
export function careDates(record: ClientOpsRecord, from: string, until: string): CareDate[] {
  const type = businessTypeOf(record)
  if (type !== 'individual' && type !== 'corporation') return []
  const trace = vatTraceOf(record)
  const born = usableFactValue(record, 'establishedAt')
  const settle = type === 'corporation' ? settleMonthOf(record) : null
  const workWords = `${record.industry ?? ''} ${record.businessCategory ?? ''} ${record.businessItem ?? ''}`.trim()
  const rows: YearDate[] = yearDatesOf(
    {
      type,
      companyName: record.companyName,
      industry: workWords,
      establishedAt: born,
      vatSeen: trace.seen,
      vatFreeSeen: trace.exempt,
      settle,
    },
    from,
    nextYm(until),
  ).filter((d) => d.office && !d.approx && DAY.test(d.date) && (trace.seen || !d.id.startsWith('vat') || taxed(workWords)))
  const out: CareDate[] = rows.map((d) => {
    const kind = d.id.split(':')[0]
    const pre = kind === 'vat2' || kind === 'vat4'
    const text =
      kind === 'mid'
        ? `${dayWord(d.date)}까지 ${d.title}이 있습니다(내실 것이 있는 분만). 올해 사업이 작년보다 많이 줄었으면 내시기 전에 신고를 맡으신 곳과 먼저 이야기해 보시면 좋습니다.`
        : pre
          ? `${dayWord(d.date)}까지 부가세 예정신고가 있습니다. 고지서를 받으셨으면 그대로 내시면 되고, 아니면 신고에 쓸 자료만 챙겨 주세요.`
          : `${dayWord(d.date)}까지 ${d.title}가 있습니다${kind === 'vat3' && type === 'individual' ? '(간이과세자이시면 해당되지 않을 수 있습니다)' : ''}. 신고에 쓸 자료가 빠지지 않았는지 한번 봐 주세요.`
    return {
      id: d.id,
      date: d.date,
      name: d.title,
      text,
      short: kind === 'mid' ? '내실 것이 있는지 확인' : pre ? '고지서를 받으셨으면 그대로 내시면 됩니다' : '신고에 쓸 자료 챙겨 두시기',
      unsure: kind === 'vat3' && type === 'individual' && !trace.seen ? '간이과세자이면 해당되지 않을 수 있어요 — 일반과세자이면 켜세요' : '',
    }
  })
  // 법인세는 결산월을 알 때만(모르면 12월로 보고 말하지 않는다)
  if (type === 'individual' || settle) {
    const f = filingDate(type, from, born, settle)
    // 결산월이 12월이 아니거나 지난해에 아직 없던 회사에는 '지난해' 가 신고하는 그 한 해가 아니다
    const lastYear = type === 'individual' || (settle === 12 && (!born || born.slice(0, 4) < f.date.slice(0, 4)))
    out.push({
      id: `filing:${f.date.slice(0, 4)}`,
      date: f.date,
      name: f.name,
      text: `${dayWord(f.date)}까지 ${f.name}가 있습니다${type === 'individual' ? '(성실신고확인 대상이시면 6월 30일까지)' : ''}. ${lastYear ? '지난해에' : '이번에 신고하는 한 해 동안'} 늘어난 직원이나 새로 들인 장비가 있으시면 신고를 맡으신 곳에 미리 말씀해 두시면 좋습니다.`,
      short: '신고에 쓸 자료 챙겨 두시기',
      unsure: '',
    })
  }
  return out.filter((d) => d.date >= from && d.date <= until).sort((a, b) => a.date.localeCompare(b.date))
}
const nextYm = (d: string): string => {
  const m = Number(d.slice(5, 7))
  return m === 12 ? `${Number(d.slice(0, 4)) + 1}-01` : `${d.slice(0, 4)}-${String(m + 1).padStart(2, '0')}`
}

/** 여쭐 것 — 답이 오면 다음 이야기가 열리는 물음만. 달마다 다른 것부터 */
const ASKS: readonly { id: string; label: string; text: (year: string) => string; skip?: (r: ClientOpsRecord) => boolean }[] = [
  {
    id: 'hire',
    label: '사람 뽑으실 계획',
    text: (y) => `${y} 사람을 더 뽑으실 생각이 있으시면, 뽑으시기 전에 말씀해 주세요. 미리 챙기실 것이 있는지 같이 보겠습니다.`,
    // 이미 들은 계획이 있으면 그 계획의 안내가 따로 간다
    skip: (r) => (r.hirePlans ?? []).some((p) => p.status === 'planned'),
  },
  { id: 'grow', label: '새 장비 · 이전 계획', text: () => '새로 들이실 장비나 옮기실 계획이 있으시면 계약하시기 전에 한번 말씀해 주세요. 미리 살펴볼 것이 있는지 같이 보겠습니다.' },
  { id: 'worry', label: '가장 신경 쓰이시는 일', text: () => '요즘 가장 신경 쓰이시는 일이 무엇인지 한 가지만 말씀해 주시면, 제가 도울 수 있는 일인지 살펴보겠습니다.' },
  { id: 'late', label: '미뤄 두신 일', text: () => '꼭 해야 하는데 바빠서 미뤄 두신 일이 있으시면 편하게 말씀해 주세요. 어디부터 하면 되는지 같이 정리해 드리겠습니다.' },
]

const saidOn = (record: ClientOpsRecord, key: string): string => record.care?.said?.[key] ?? ''

/** 이번 안부에 담을 것 하나 — 없으면 null(있는 경우가 거의 없다: 여쭐 것이 늘 하나는 남는다) */
export function careSay(record: ClientOpsRecord, today: string): CareSay | null {
  const fresh = (key: string) => !saidOn(record, key)

  // 1) 두 달 안에 마친 일 — 그 뒤 어떠신지
  const done = Object.entries(record.services ?? {})
    .map(([key, v]) => ({ key, on: v?.status === 'done' ? localDateOf(v.completedAt ?? null) : '' }))
    .filter((x) => DAY.test(x.on) && x.on <= today && gap(x.on, today) >= 7 && gap(x.on, today) <= DONE_DAYS)
    .sort((a, b) => b.on.localeCompare(a.on))
    .map((x) => ({ ...x, name: publicName(serviceCallName(x.key)), id: `done:${x.key}@${x.on}` }))
    .find((x) => x.name && fresh(x.id))
  if (done) {
    const month = done.on.slice(0, 7) === today.slice(0, 7) ? '이번 달' : `${Number(done.on.slice(5, 7))}월`
    return { key: done.id, label: `${month}에 마친 ${done.name} 일`, text: `${month}에 마무리한 ${done.name} 일은 그 뒤로 불편하신 점이 없으셨는지 궁금합니다.`, ask: false }
  }

  // 2) 곧 오는 날 — 같은 이야기를 이미 따로 드렸으면(신고 전 확인 글) 넘어간다
  const taxTold = Object.entries(record.notices ?? {}).some(([k, v]) => /^greet:\d{4}-tax$/.test(k) && DAY.test(v) && gap(v, today) <= 90)
  const date = careDates(record, plus(today, DATE_FROM), plus(today, DATE_UNTIL)).find((d) => fresh(`day:${d.id}`) && !(taxTold && d.id.startsWith('filing:')))
  if (date) return { key: `day:${date.id}`, label: `${Number(date.date.slice(5, 7))}월 ${date.name}`, text: date.text, ask: false }

  // 3) 함께 정한 올해 목표 — 4월부터, 석 달에 한 번
  const month = Number(today.slice(5, 7))
  const year = Number(today.slice(0, 4))
  const goals = month >= 4 && month <= 11 ? openGoals(record, year).filter(goalSayable) : []
  const goalKey = `goal:${year}-${Math.ceil(month / 3)}`
  if (goals.length && fresh(goalKey)) {
    const names = goals.slice(0, 2).map(goalShort).join(' · ')
    return { key: goalKey, label: `올해 목표(${names})`, text: `올해 함께 정한 목표(${names})는 지금 어디쯤 오셨는지도 궁금합니다.`, ask: true }
  }

  // 4) 연말 점검
  if ((month === 10 && Number(today.slice(8, 10)) >= 15) || month === 11 || (month === 12 && Number(today.slice(8, 10)) <= 10)) {
    const key = `close:${year}`
    if (fresh(key)) return { key, label: '연말 점검', text: '해가 바뀌기 전에 올해 매출과 직원 수를 한번 같이 보면 내년 준비가 한결 수월합니다. 편하신 날이 있으시면 알려 주세요.', ask: true }
  }

  // 5) 여쭐 것 하나 — 오래 안 여쭌 것부터, 같으면 달마다 다른 것부터
  const turn = (i: number) => (i - (month % ASKS.length) + ASKS.length) % ASKS.length
  const ask = ASKS.map((a, i) => ({ a, last: saidOn(record, `ask:${a.id}`), turn: turn(i) }))
    .filter((x) => !x.a.skip?.(record))
    .sort((x, y) => x.last.localeCompare(y.last) || x.turn - y.turn)[0]
  if (!ask || (ask.last && gap(ask.last, today) < 60)) return null
  return { key: `ask:${ask.a.id}`, label: ask.a.label, text: ask.a.text(month >= 11 ? '내년에' : '올해 안에'), ask: true }
}

/** 철마다 다른 첫인사 — 달이 바뀌었는데 지난달과 똑같이 시작하지 않게 */
const OPEN: Readonly<Record<number, string>> = {
  1: '새해 일은 잘 시작하셨는지 안부 여쭙니다.',
  2: '추운 날씨에 잘 지내시는지 안부 여쭙니다.',
  3: '봄이 오는데 요즘 사업은 어떠신지 안부 여쭙니다.',
  4: '요즘 사업은 어떠신지 안부 여쭙니다.',
  5: '날이 부쩍 좋아졌는데 잘 지내시는지 안부 여쭙니다.',
  6: '올해도 벌써 반이 지나가는데 사업은 어떠신지 안부 여쭙니다.',
  7: '더운 날씨에 건강은 괜찮으신지 안부 여쭙니다.',
  8: '무더위에 지치지 않으셨는지 안부 여쭙니다.',
  9: '아침저녁으로 선선해졌는데 잘 지내시는지 안부 여쭙니다.',
  10: '요즘 일은 바쁘신지 안부 여쭙니다.',
  11: '날이 추워졌는데 잘 지내시는지 안부 여쭙니다.',
  12: '한 해 마무리로 바쁘실 텐데 안부 여쭙니다.',
}
export const careOpen = (today: string): string => OPEN[Number(today.slice(5, 7))] ?? OPEN[4]

/** '그동안 함께한 일은 …' — 다섯 달 안에 이미 말씀드렸으면 되풀이하지 않는다 */
export const sumKey = 'sum'
export const sumFresh = (record: ClientOpsRecord, today: string): boolean => {
  const last = saidOn(record, sumKey)
  return !last || gap(last, today) >= ASK_AGAIN_DAYS
}

/** 같은 일로 몇 번 연락했나 — '이름#1' · '이름#2' … */
export const careTimes = (record: ClientOpsRecord, name: string): number => Object.keys(record.care?.said ?? {}).filter((k) => k.startsWith(`${name}#`)).length

/** 말한 것을 적는다 — 한 해 넘은 것은 지운다 */
export function withSaid(record: ClientOpsRecord, keys: readonly string[], today: string): ClientOpsRecord {
  if (!keys.length) return record
  const kept = Object.entries(record.care?.said ?? {}).filter(([, v]) => gap(v, today) <= 400)
  return { ...record, care: { ...(record.care ?? {}), said: Object.fromEntries([...kept, ...keys.map((k) => [k, today])].slice(-40)) } }
}
