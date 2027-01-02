/**
 * D-1128 '○○ 올해 목표 …' — 그 업체의 '올해 함께 이룰 것' 을 보자 · 적자는 말인가(업체 이름을 뺀 말을 받는다).
 *
 * 아는 낱말을 하나씩 떼고 남는 것이 없을 때만 받는다 — '업무일기에 올해 목표 적어 줘 · 수출 올해 목표 적어 줘' 처럼 모르는 말이 섞이면 다른 길 · 대화가 받는다.
 * 무엇을 얼마까지인지 말했으면 그 칸을 채운 창으로 연다(저장은 사람이).
 */
import type { YearGoalKind } from '../../types/clientOps'
import { moneyOf } from './spoken'

export interface GoalWords {
  year: number
  kind?: YearGoalKind
  target?: number
  /** '두 명 더' — 지금 수에 더할 것(지금 수는 창이 안다) */
  more?: number
  cert?: string
}

const CERTS: readonly [RegExp, string][] = [
  [/이노비즈(?:\s*(?:인증|확인서?))?/, 'innobiz'],
  [/메인비즈(?:\s*(?:인증|확인서?))?/, 'mainbiz'],
  [/벤처(?:\s*기업)?(?:\s*(?:인증|확인서?))?/, 'venture'],
  [/여성\s*기업(?:\s*(?:인증|확인서?))?/, 'women'],
  [/(?:기업\s*)?(?:부설\s*)?연구소(?:\s*(?:설립|세우기))?/, 'lab'],
]
const DO = '(?:보여|열어|띄워|알려|말해|적어|넣어|수정해?|확인해?|정리해?|만들어|뽑아|써|추가해?|고쳐|바꿔|인쇄해?|출력해?|잡아|정해|세워|설정해?)'
const TAIL: readonly RegExp[] = [
  new RegExp(`(?:한번\\s*|다시\\s*)?${DO}\\s*(?:줘요?|줄래|주세요|줄\\s*수\\s*있어|놔|놓자|두자|보자|볼래|봐)\\s*$`),
  /(?:인쇄할래|뽑을래|볼래|보자|보기|열기|적을래|적자|적기|추가|정하자|정할래|세우자|세울래|여쭤보자)\s*$/,
  /(?:뭐야|뭐지|뭐였지|뭐였어|뭐였더라|뭐라고\s*(?:했|하셨)(?:지|어|더라)|뭐로\s*(?:하기로\s*)?했(?:지|어|더라)|있어|있지|있나|있었나|있었지|뭐\s*있(?:어|지|나)|얼마야|얼마였지|얼마로\s*(?:했|정했|잡았)(?:지|어|더라)|몇\s*명(?:이야|이었지)?)\s*$/,
  /(?:지금\s*)?(?:어디까지|얼마나|얼만큼|몇\s*(?:개|가지)(?:나)?)\s*(?:왔|됐|했|이뤘|갔|달성했)(?:어|지|나)\s*$/,
  /어떻게\s*(?:돼|되어|되)\s*(?:가|가고\s*있어|고\s*있어)?\s*$|어떻게\s*(?:됐|되었)(?:어|지|나)\s*$/,
  /(?:달성|이룸)\s*(?:했|됐)?(?:어|지|나)?\s*$|이뤘(?:어|지|나)\s*$/,
]
/** 목표라는 말을 안 쓴 것 — '올해 뭐 이루기로 했지 · 이루고 싶은 거 적어 줘' */
const WISH = /(?:뭐(?:를)?|뭘|무엇을)\s*이루기로\s*했(?:어|지|더라)|이루고\s*싶(?:은|으신)\s*(?:거|것)(?:을|를)?/
const YEAR = /(올해|올\s해|이번\s*해|금년|새해|내년|지난해|작년|연간|한\s*해|20\d{2}년)(?:에|의|도|은|는)?/
const FILL = /(?:^|\s)(?:좀|우리|같이|함께|고객(?:이|과|께)?|대표님(?:이|과|께)?|정한|정했던|정해\s*둔|적어\s*둔|말씀하신|(?:세|3|몇)\s*(?:가지|개)(?:를|만)?|한\s*장(?:으로|을)?|종이로|인쇄로|표로|들은\s*(?:거|것|이야기)|하나(?:를)?|더(?:로)?|다|전부|미리|잡은\s*(?:거|것)|중에|이룬\s*(?:거|것)|다시|지금|한번|셋|둘|정한\s*(?:거|것)|정해\s*둔\s*(?:거|것)|종이(?:로|를|에)?|진행\s*상황(?:은|을|이)?|고객한테|대표님께|까지|까지로|으로|로|에|을|를|은|는|이|가|이래|래|이라고|라고|이야|야|(?:(?:거|게|걸|것)(?:야|을|로)?|달성(?:하기)?|넘기기?|돌파(?:하기)?|만들기|찍기|올리(?:기|는)|늘리(?:기|는)|늘릴|뽑(?:기|는|을)|추가(?:로)?|채용(?:하기)?|구하기|받기|받는|하기|하는)(?:로|를|을|으로|라고|이라고)?|원)(?=\s|$)/g
/** 고객께 보낼 글 · 여쭤볼 글 — 창의 [고객께 드릴 한 장] · 미팅 준비 */
const LETTER = /(?:카톡|문자)?(?:으로|로)?\s*(?:보낼|보내\s*줄|드릴|여쭤볼|물어볼)\s*(?:글|문구|카톡|문자)(?:을|를)?(?:\s*(?:좀\s*)?줘)?/

export function goalWords(said: string, today: string): GoalWords | null {
  let t = ` ${String(said ?? '').replace(/[?.!~,]+/g, ' ').replace(/\s+/g, ' ').trim()} `.replace(/^\s+/, '')
  if (t.length > 50 || !(/목표|함께\s*이룰\s*것/.test(t) || WISH.test(t))) return null
  if (/목표\s*(?:일|날짜|금액|주가)|까지\s*목표/.test(t)) return null
  const now = Number(today.slice(0, 4))
  // 11 · 12월에 말하는 '새해 목표' · 해를 안 말한 목표는 다음 해 것이다(창 · 미팅 준비와 같게)
  const coming = now + (Number(today.slice(5, 7)) >= 11 ? 1 : 0)
  const y = YEAR.exec(t)?.[1].replace(/\s/g, '') ?? ''
  const year = /^20/.test(y) ? Number(y.slice(0, 4)) : y === '내년' ? now + 1 : /지난해|작년/.test(y) ? now - 1 : !y || y === '새해' ? coming : now
  const wish = WISH.exec(t)
  const shared = /함께\s*이룰\s*것/.test(t) || !!wish
  const tail = TAIL.find((re) => re.test(t.trim()))
  // 해를 말하지 않은 '목표' 는 보자 · 적자는 말끝이 있을 때만
  if (!y && !shared && !tail) return null
  t = t.trim()
  if (wish) t = t.replace(wish[0], ' ')
  if (tail) t = t.replace(tail, ' ')
  if (y) t = t.replace(YEAR, ' ')
  t = t.replace(LETTER, ' ').replace(/함께\s*이룰\s*것|(?:매출|직원|인원|자금)?\s*목표/, (m) => ` ${m.replace(/함께\s*이룰\s*것|목표/, '')} `)
  const out: GoalWords = { year }
  const cert = CERTS.find(([re]) => re.test(t))
  if (cert) {
    out.kind = 'cert'
    out.cert = cert[1]
    // '벤처인증 올해 목표 어디까지 했어' 는 그 업무를 묻는 말이다
    if (tail && tail !== TAIL[0] && tail !== TAIL[1]) return null
    t = t.replace(cert[0], ' ').replace(/(?:^|\s)(?:확인\s*)?(?:받기|따기|세우기|따는|받는|설립|인증|확인)(?:로|를|으로|을|이라고|이래|래)?(?=\s|$)/g, ' ').replace(/^\s*(?:이라고|라고|이래|래)(?=\s|$)/, ' ')
  }
  const people = /(?<n>\d{1,4})\s*명(?:까지|으로|로)?/.exec(t)
  const staff = /(?:직원|인원|사람)(?:\s*수)?(?:을|를|은|는|이)?/.exec(t)
  const money = people ? undefined : moneyOf(t)[0]
  // '두 명 더 · 3명 늘리기 · 2명 추가 채용' 은 지금 수에 더하는 말이다(10명까지 · 10명으로 는 목표 그대로)
  const more = !!people && !/명(?:까지|으로|로)/.test(people[0]) && /(?:^|\s)(?:더|추가|늘리|뽑|채용)/.test(t.slice(people.index + people[0].length))
  if (people) t = t.replace(people[0], ' ')
  if (money) t = t.replace(money.raw, ' ')
  const fund = /(?:정책\s*자금|지원금|자금|대출)(?:을|를|은|는)?/.exec(t)
  const sales = /(?:연\s*)?(?:매출액?|수입)(?:을|를|은|는|이)?/.exec(t)
  for (const m of [staff, fund, sales]) if (m) t = t.replace(m[0], ' ')
  for (let i = 0; i < 4; i += 1) t = t.replace(FILL, ' ')
  if (t.trim()) {
    // '올해 목표 특허 2건 등록으로 적어 줘' — 무엇인지 다 못 읽어도 목표를 적으라는 말은 맞다. 지어 채우지 않고 빈 창을 연다
    const write = /목표(?:는|를|로)?\s+\S.*로\s*(?:적어|넣어|추가해?|잡아|정해)\s*(?:줘요?|주세요)\s*[?.!~]*$/.test(said)
    return y && write && !/관련|보고\s|미팅|전화|시장|고객|보증금|예상|영업|분기/.test(said) ? { year } : null
  }
  if ([!!cert, !!(people || staff), !!fund, !!sales].filter(Boolean).length > 1) return null
  if (!cert) {
    if (people || staff) Object.assign(out, { kind: 'staff' }, people ? { [more ? 'more' : 'target']: Number(people.groups?.n) } : {})
    else if (fund) Object.assign(out, { kind: 'fund' }, money ? { target: money.won } : {})
    else if (sales || money) Object.assign(out, { kind: 'sales' }, money ? { target: money.won } : {})
  }
  // 무엇인지만 말하고 얼마인지 안 말한 것('올해 매출 목표 보여 줘')은 목록으로
  if (out.kind && out.kind !== 'cert' && !out.target && !out.more) delete out.kind
  return out
}
