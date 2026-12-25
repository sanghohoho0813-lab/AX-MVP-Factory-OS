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
import { awaitedNames, newDocRequest, withDocRequest } from './docRequests'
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
/** 마디를 끊는 말 — 앞 마디의 서류 이름을 끌고 오지 않게 */
const CUT = /[.!?\n]|(?:는데|지만|했고|하고\s*나서|니까|어서|아서)(?=\s|$)/g

export function promisedDocs(memo: string): string[] {
  const t = String(memo ?? '').replace(/[ \t]+/g, ' ')
  const out: string[] = []
  let from = 0
  for (const m of t.matchAll(PROMISE)) {
    const all = t.slice(from, m.index)
    from = m.index + m[0].length
    let at = 0
    for (const c of all.matchAll(CUT)) at = c.index + c[0].length
    const clause = all.slice(at)
    // '안 보내 준대 · 못 준대' · 내가 주는 말
    if (/(?<![가-힣])(?:안|못)\s*$/.test(clause) || /(?<![가-힣])(?:내가|제가|우리가|저희가)(?![가-힣])/.test(clause)) continue
    // 낱말로 '주신대 · 준대' 만 — '해 준대 · 알려 준대' 는 서류를 준다는 말이 아니다
    if (!/^(?:보내|넘겨|전달|전해|올려|챙겨|준비|떼|뽑|가져|정리|찾아|공유|받기)/.test(m[0]) && /[아어해려켜와워]\s*$/.test(clause)) continue
    let rest = clause
    const found: { at: number; name: string }[] = []
    for (const [re, name] of NAMES)
      rest = rest.replace(re, (hit, ...a) => {
        found.push({ at: a[a.length - 2] as number, name })
        return ' '.repeat(hit.length)
      })
    for (const f of found.sort((x, y) => x.at - y.at)) if (!out.includes(f.name)) out.push(f.name)
  }
  return out.slice(0, 8)
}

/** 새로 적을 것만 — 이미 부탁해 두고 기다리는 서류는 뺀다(요청이 두 줄이 되지 않게) */
export function newPromisedDocs(memo: string, record: ClientOpsRecord): string[] {
  const names = promisedDocs(memo)
  const asked = awaitedNames(record, names)
  return names.filter((n) => !asked.includes(n))
}

/** '요청한 서류' 에 — 만난 날 부탁한 것으로(3일째 다시 부탁 · 받으면 저절로 줄어듦은 있던 길 그대로) */
export function withPromisedDocs(record: ClientOpsRecord, names: readonly string[], a: { id: string; from: string; met: string; today: string; at: string }): ClientOpsRecord {
  if (!names.length) return record
  const req = newDocRequest(record, {
    id: a.id,
    title: `${a.from}에서 보내 주시기로 한 서류`,
    text: names.map((n, i) => `${i + 1}. ${n}`).join('\n'),
    today: a.met,
    // 지난 만남을 뒤늦게 적어도, 그 뒤 올라온 파일은 '받음' 으로 읽히게
    nowIso: a.met === a.today ? a.at : `${a.met}T00:00:00.000Z`,
  })
  if (!req) return record
  return withActivity(withDocRequest(record, req), 'notice', `보내 주시기로 한 서류 — ${names.slice(0, 3).join(' · ')}${names.length > 3 ? ` 외 ${names.length - 3}가지` : ''}`, null, a.at)
}
