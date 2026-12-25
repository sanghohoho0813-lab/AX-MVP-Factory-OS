/**
 * D-1009 '재무제표랑 주주명부 보내 주신대' → 고객이 보내 주기로 한 서류 이름.
 *
 * 미팅에서 받기로 한 서류가 메모 글로만 남아 '요청한 서류' 에 없었다 — 3일째 다시 부탁할 때도, 받았는지 볼 때도 빠졌다.
 *  - 그쪽이 준다는 말만 — '보내 달래 · 보내 드리기로'(내가 줄 것) · '보내 주셨어'(이미 받음) · '안 보내 준대' · '보내 주면'(가정)은 아니다
 *  - '보내기로 했어' 는 누가 보내는지 모르니 읽지 않는다
 *  - 이름은 서류 요청 문구가 쓰는 이름으로(서류함 칸과 이어지게) · 모르는 서류는 지어내지 않는다
 * 규칙으로 읽는다(AI 아님).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { awaitedNames, hasDocNamed, newDocRequest, withDocRequest } from './docRequests'
import { dateOfTalk } from './homeAsk/homeTalk'
import { withActivity } from './clientOpsActivity'

/** 말한 이름 → 요청 이름(위에서부터 · 한 낱말은 한 번만) */
const NAMES: readonly [RegExp, string][] = [
  [/재무\s*제표|결산서|재무\s*자료/g, '최근 재무제표'],
  [/주주\s*명부/g, '주주명부'],
  [/사업자\s*등록증/g, '사업자등록증'],
  [/(?:부동산|건물|토지)\s*등기(?:부\s*등본|부)?/g, '부동산 등기부등본'],
  [/(?:법인\s*)?등기(?:부\s*등본|부|\s*등본|사항\s*전부\s*증명서?)/g, '법인등기부등본'],
  [/(?:4대\s*보험|사대\s*보험)\s*완납\s*증명서?/g, '4대보험 완납증명서'],
  [/(?:4대\s*보험|사대\s*보험)?\s*(?:가입자|피보험자|직원)\s*명부|(?:4대\s*보험|사대\s*보험)\s*명부/g, '4대보험 가입자 명부'],
  [/지방세\s*(?:납세\s*증명서?|완납\s*증명서?)/g, '지방세 납세증명서'],
  [/(?:국세\s*)?(?:납세|완납)\s*증명서?/g, '국세 납세증명서'],
  [/급여\s*대장/g, '급여대장'],
  [/원천(?:세|징수\s*이행\s*상황)\s*신고서?/g, '원천징수이행상황신고서'],
  [/부가(?:가치)?세\s*(?:신고서?|과세\s*표준(?:\s*증명원?)?)|과세\s*표준\s*증명원?/g, '부가세 과세표준증명'],
  [/세무\s*조정\s*계산서|법인세\s*신고서?/g, '법인세 세무조정계산서'],
  [/크레탑(?:\s*보고서)?|기업\s*종합\s*보고서/g, '크레탑 기업종합보고서'],
  [/중소기업\s*확인서/g, '중소기업 확인서'],
  [/(?:건강보험\s*)?득실\s*확인서?/g, '대표자 건강보험 득실확인서'],
  [/임대차\s*계약서?/g, '임대차계약서'],
  [/(?:임원\s*)?퇴직금\s*(?:지급\s*)?규정/g, '퇴직금 규정'],
  [/취업\s*규칙/g, '취업규칙'],
  [/(?<![가-힣])정관/g, '정관'],
  [/신분증(?:\s*사본)?/g, '대표자 신분증 사본'],
  [/통장\s*사본/g, '통장 사본'],
  [/특허증|특허\s*등록증/g, '특허증'],
  [/(?:설비|기계|장비|공사|인테리어)\s*견적서?/g, '설비 견적서'],
]

const HAND = '(?:보내|넘겨|전달해|전해|올려|챙겨|준비해|떼어?|뽑아|가져다|정리해|찾아|공유해)'
/** 그쪽이 준다는 말끝 — '주면 · 준다면'(가정) · '주셨'(이미) · '달라 · 드리' 는 없다 */
const GIVES = '(?:주시기로|주기로|주신대|준대|주신다(?!면)|준다(?!면)|주신답|준답|주시겠(?:대|다)|주겠(?:대|다)|주실\\s*(?:거|예정)|줄\\s*(?:거|예정))'
const PROMISE = new RegExp(`${HAND}\\s*(?:다\\s*)?${GIVES}|(?:보내시기로|보내신대|보낸대|보내신다(?!면)|보내겠대|보내겠다고\\s*(?:했|하|함))|(?<![가-힣])${GIVES}|(?<![가-힣])받기로\\s*(?:했(?!대|다)|하(?!신|래)|함)`, 'g')
/** 마디를 끊는 말 — 앞 마디의 서류 이름을 끌고 오지 않게('이미 받았고 · 정관은 없고 · 못 주고 · 말고'). '받아서 · 뽑아서 보내 준대' 는 한 마디다 */
const CUT = /[.!?\n]|(?:는데|지만|하고\s*나서|니까|(?<!받|뽑|떼|떼어|찾|모|만들|담|써|챙겨)(?:어서|아서)|(?:받았|받아\s*뒀|있|없|말|빼|됐|되|줬|줬다|주셨|왔|보냈|않|했|봤|넘겼|아니|하시|하셨)고|(?:없|맞|됐|많)대요?|(?<![가-힣])(?:못|안)\s*[가-힣]{1,4}고|(?<!찾아)(?<!알아)\s보고)(?=\s|$)/g
/** 서류에 적힌 이야기 · 서류를 고치는 이야기 — '재무제표에 가지급금이 있대 · 주주명부상 배우자 · 정관을 바꿔야 해서 · 정관 변경 비용' */
const MENTION = /^\s*(?:에(?!게)|상(?=\s)|(?:을|를)?\s*(?:바꿔야|바꾸|고쳐야|고치|변경|개정))/
/** 서류를 가리킨 것이 아니라 그걸로 할 일('재무제표 기준으로 … · 재무제표 분석 결과 · 보고 연락 주신대') */
const ABOUT = /기준|토대|바탕|참고|가지고|결과|분석|검토|금액|한도|계산|연락|전화|답변|답장|회신|의견|피드백|설명/
/** 낱말로 '주신대 · 주기로' 만 — '해 준대 · 알려 준대 · 바꿔 주기로' 는 서류를 준다는 말이 아니다 */
const DOING = /[아어해려켜와워꿔겨쳐춰봐둬써져러혀여]\s*$/

export interface PromisedDoc {
  name: string
  /** 언제까지 주시기로 — 말한 날(모르면 '') */
  due: string
}

const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** '다음 주에 · 다음 달에 · 1월 20일에 보내 주신대' → 기다리기 시작할 날. 주 · 달만 말했으면 그 주 금요일 · 그 달 말일(말한 때가 지난 뒤부터 기다린다) · 석 달 밖은 읽지 않는다 */
function dueOf(clause: string, met: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(met)) return ''
  let d = ''
  const wk = /(다다음\s*주|다음\s*주|담주|이번\s*주)(?!\s*(?:[월화수목금토일]요일|초|말))/.exec(clause)
  if (wk) {
    const day = (new Date(`${met}T00:00:00Z`).getUTCDay() + 6) % 7
    d = addDays(met, 4 - day + (/다다음/.test(wk[1]) ? 14 : /이번/.test(wk[1]) ? 0 : 7))
  } else if (/다음\s*달(?!\s*(?:\d|초|중순|말))/.test(clause)) {
    const [y, m] = [Number(met.slice(0, 4)), Number(met.slice(5, 7))]
    d = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10)
  } else d = dateOfTalk(clause, met)
  return d > met && d <= addDays(met, 92) ? d : ''
}

export function readPromised(memo: string, met = ''): PromisedDoc[] {
  const t = String(memo ?? '')
    .replace(/[ \t]+/g, ' ')
    // '국세 · 지방세 납세증명서' — 둘 다
    .replace(/국세\s*(?:[·,/]|와|랑|이랑|하고|및)?\s*지방세\s*((?:납세|완납)\s*증명서?)/g, '국세 $1 지방세 $1')
  const out: PromisedDoc[] = []
  let from = 0
  for (const m of t.matchAll(PROMISE)) {
    const all = t.slice(from, m.index)
    from = m.index + m[0].length
    let at = 0
    for (const c of all.matchAll(CUT)) at = c.index + c[0].length
    const clause = all.slice(at)
    // '안 보내 준대 · 못 준대' · 내가 주는 말
    if (/(?<![가-힣])(?:안|못)\s*$/.test(clause) || /(?<![가-힣])(?:내가|제가|우리가|저희가)(?![가-힣])/.test(clause)) continue
    if (!/^(?:보내|넘겨|전달|전해|올려|챙겨|준비|떼|뽑|가져|정리|찾아|공유|받기)/.test(m[0]) && DOING.test(clause)) continue
    let rest = clause
    const found: { at: number; end: number; name: string }[] = []
    for (const [re, name] of NAMES)
      rest = rest.replace(re, (hit, ...a) => {
        const start = a[a.length - 2] as number
        if (!MENTION.test(clause.slice(start + hit.length))) found.push({ at: start, end: start + hit.length, name })
        return ' '.repeat(hit.length)
      })
    if (!found.length || ABOUT.test(clause.slice(Math.max(...found.map((f) => f.end))))) continue
    const due = dueOf(clause, met)
    for (const f of found.sort((x, y) => x.at - y.at)) if (!out.some((x) => x.name === f.name)) out.push({ name: f.name, due })
  }
  return out.slice(0, 8)
}

export const promisedDocs = (memo: string): string[] => readPromised(memo).map((d) => d.name)

/** 받아 둔 것이 있어도 새로 받기로 한 말 — '재무제표 새로 뽑아 준대' */
const RENEW = /새로|다시|최신|수정|바뀐|올해\s*(?:것|거|꺼)|작년\s*(?:것|거|꺼)|\d{2,4}\s*년/
/** 새로 적을 것만 — 이미 부탁해 두고 기다리는 서류 · 서류함에 쓸 수 있는 것이 있는 서류는 뺀다 */
export function newPromisedDocs(memo: string, record: ClientOpsRecord, met: string): PromisedDoc[] {
  const docs = readPromised(memo, met)
  const asked = awaitedNames(record, docs.map((d) => d.name))
  const held = (name: string) => !RENEW.test(memo) && hasDocNamed(record, name, met)
  return docs.filter((d) => !asked.includes(d.name) && !held(d.name))
}

/** '요청한 서류' 에 — 만난 날 부탁한 것으로(다시 부탁 · 받으면 저절로 줄어듦은 있던 길 그대로). 말한 날이 다르면 줄을 나눈다 */
export function withPromisedDocs(record: ClientOpsRecord, docs: readonly PromisedDoc[], a: { id: string; from: string; met: string; at: string }): ClientOpsRecord {
  let next = record
  const dues = [...new Set(docs.map((d) => d.due))]
  dues.forEach((due, i) => {
    const req = newDocRequest(next, {
      id: i ? `${a.id}-${i}` : a.id,
      title: `${a.from}에서 보내 주시기로 한 서류`,
      text: docs.filter((d) => d.due === due).map((d, n) => `${n + 1}. ${d.name}`).join('\n'),
      today: a.met,
      // 만난 날 0시부터 — 뒤늦게 적어도, 그날 먼저 올라온 파일도 '받음' 으로 읽히게
      nowIso: new Date(`${a.met}T00:00:00`).toISOString(),
      dueOn: due,
    })
    if (req) next = withDocRequest(next, req)
  })
  if (next === record) return record
  return withActivity(next, 'notice', `보내 주시기로 한 서류 — ${docs.slice(0, 3).map((d) => d.name).join(' · ')}${docs.length > 3 ? ` 외 ${docs.length - 3}가지` : ''}`, null, a.at)
}
