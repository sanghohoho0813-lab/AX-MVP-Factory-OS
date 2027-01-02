/**
 * D-1129 '무슨 일로 제일 많이 벌었어 · 업무별 매출 보여 줘' — 받은 돈을 일마다 보자는 말인가, 어느 기간인가.
 *
 * 아는 낱말을 하나씩 떼고 남는 것이 없을 때만 받는다 — '어떤 일로 벌 수 있을까'(조언) · '무슨 일로 많이 썼어'(비용) · '다움에너지는 어떤 일로'(한 업체)는 다른 길 · 대화가 받는다.
 * '일별 매출' 은 날마다 매출이라는 뜻이라 받지 않는다.
 */
import { namedSpan } from './moneyCompare'

export interface EarnWords {
  look: 'year' | 'all'
  range?: { from: string; to: string }
  label?: string
}
const NUM: Record<string, number> = { 두: 2, 세: 3, 석: 3, 넉: 4, 여섯: 6 }
const TAIL = '(?:\\s*한\\s*해)?(?:\\s*동안|간)?(?:에는|에|엔|의|은|는)?(?=\\s|$)'
const WHEN: readonly [RegExp, 'all' | 'year' | 'months' | 'plain' | 'named'][] = [
  [new RegExp(`(?:지금까지|여태까지|전체\\s*기간|전체)${TAIL}`), 'all'],
  [new RegExp(`(?:최근|지난)\\s*(?:1|일)\\s*년${TAIL}`), 'year'],
  [new RegExp(`(?:최근|지난)\\s*(\\d{1,2}|두|세|석|넉|여섯)\\s*(?:개월|달)${TAIL}`), 'months'],
  [new RegExp(`(재작년|20\\d{2}년)(?!\\s*(?:\\d|[상하]반기))${TAIL}`), 'plain'],
  [new RegExp(`(?:(?:작년|지난해|올해|금년)\\s*)?(?:\\d{1,2}월|[1-4]\\s*분기|[상하]반기)${TAIL}`), 'named'],
  [new RegExp(`(?:작년|지난해|올해|금년|이번\\s*달|지난\\s*달|저번\\s*달|이번\\s*분기|지난\\s*분기)${TAIL}`), 'named'],
]
const WORK = /(?:무슨|어떤|어느)\s*(?:일|업무|상품|컨설팅|서비스)(?:으로|로|에서|이|가|을)?(?=\s|$|벌|돈|제일|가장|많)|(?:뭐|뭘|무엇)(?:으)?로/
const EARN = /(?:벌었|버셨|받았|들어왔|됐|되었|됬|팔렸|먹고\s*살았)(?:어|지|나|니|는지|더라|죠)?(?:요)?(?=\s|$)|벌었나(?=\s|$)/
const PER = /(?:업무|상품|서비스|컨설팅|항목|(?:일\s*)?종류)\s*(?:마다|별로|별)|일\s*마다/
const MOST = /(?:돈(?:이|을)?\s*)?(?:제일|가장)\s*(?:돈(?:이|을)?\s*)?(?:많이\s*)?(?:번|된|팔린|벌어\s*준)\s*(?:일|업무|상품|서비스)(?:이|가|은|는|을|를)?/
const MAKEUP = /매출\s*(?:구성|비중)(?:이|을|은)?|매출\s*(?:중에서?|에서)\s*(?:뭐가|무엇이|어떤\s*일이)\s*(?:제일|가장)\s*(?:커|크지|많아|많지)/
const DROP: readonly RegExp[] = [
  /(?:좀|다시|한번)?\s*(?:알려|보여|말해|정리해|나눠서?|열어|뽑아|봐)\s*(?:보여\s*)?(?:줘요?|줄래|주세요|볼래)\s*$/,
  /(?:뭐야|뭐지|뭐였지|뭐였어|얼마야|얼마였어|어때|어땠어|궁금해|볼래|보자|보기)\s*$/,
  /매출(?:을|은|의|이)?(?=\s|$)/g,
  /(?:^|\s)(?:음|저|나|난|내|내가|나는|우리|우리가|우리는|회사|회사는|회사가|요즘|그럼|제일|가장|많이|돈|돈이|돈을|얼마|얼마나|얼마씩|나눠서|나눠|순위|순위를)(?=\s|$)/g,
]

export function earnWords(said: string, today: string): EarnWords | null {
  let t = String(said ?? '').replace(/[?.!~,]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t || t.length > 45) return null
  // 하나도 안 띄운 말('작년에무슨일로벌었어')
  if (!/\s/.test(t)) t = t.replace(/(작년에?|올해|지난달에?|이번달에?|지금까지|(?:무슨|어떤|어느)(?:일|업무)(?:로|으로)|제일|가장|많이|(?:업무|상품)별|매출|돈)(?=.)/g, '$1 ').trim()
  let out: EarnWords = { look: 'year' }
  for (const [re, kind] of WHEN) {
    const m = re.exec(t)
    if (!m) continue
    if (kind !== 'all' && kind !== 'year' && !today) return null
    if (kind === 'all') out = { look: 'all' }
    else if (kind === 'months') {
      const n = NUM[m[1]] ?? Number(m[1])
      const d = new Date(`${today}T00:00:00Z`)
      const at = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1))
      const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()
      at.setUTCDate(Math.min(d.getUTCDate(), last) + 1)
      out = { look: 'year', range: { from: at.toISOString().slice(0, 10), to: today }, label: `최근 ${n}개월` }
    } else if (kind === 'plain') {
      const y = m[1] === '재작년' ? Number(today.slice(0, 4)) - 2 : Number(m[1].slice(0, 4))
      out = { look: 'year', range: { from: `${y}-01-01`, to: `${y}-12-31` }, label: `${y}년` }
    } else if (kind === 'named') {
      const s = namedSpan(m[0], today)
      if (!s) return null
      out = { look: 'year', range: { from: s.from, to: s.to }, label: s.label }
    }
    t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim()
    break
  }
  const work = WORK.exec(t)
  const earn = EARN.exec(t)
  const per = PER.exec(t)
  const most = MOST.exec(t)
  const makeup = MAKEUP.exec(t)
  if (!(work && earn) && !(per && (/매출/.test(t) || earn)) && !most && !makeup) return null
  for (const m of [makeup, most, per, work, earn]) if (m) t = t.replace(m[0], ' ')
  for (let i = 0; i < 4; i += 1) for (const re of DROP) t = t.replace(re, ' ').replace(/\s+/g, ' ').trim()
  return t ? null : out
}
