/** D-1079 올해 달라진 것 — 숫자가 계산하는 표와 같은지 · 업체마다 해당되는 것 · 글 · 글 주제 · 묻는 말. greeting.test.ts 가 부른다 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { CHILDCARE_2027 } from '../../tools/employment/lib/childcareRules'
import { minWageOn } from '../../tools/employment/lib/constants'
import { RATES_2026, RATES_2027 } from '../../tools/employment/lib/payroll'
import { kosmeRoundOf } from '../../tools/policyFunding/kosme/judge'
import { KOSME_SOURCE } from '../../tools/policyFunding/kosme/notice2027'
import { SEMAS_FUNDS, SEMAS_SOURCE } from '../../tools/policyFunding/semas/notice2027'
import { planCommand } from '../command/router'
import { newsAsk, newsTellAsk } from '../command/newsCommand'
import { newsResult } from '../command/newsRun'
import { greetRows, newsSeason, seasonsNow } from '../greeting'
import { myTopics } from '../marketing/myTopics'
import { talkNews } from '../talkNews'
import { NEWS, newsFactLines, newsFactText, newsFor, newsInYear, newsNow, newsOf, newsOfTopic, newsTopics, tellLine, type TellId } from '../yearNews'

export function yearNewsCases(check: (name: string, ok: boolean, got?: unknown) => void, rec: (over?: Record<string, unknown>) => ClientOpsRecord): void {
  const D = '2027-01-05'
  const all = (id: Parameters<typeof newsOf>[0]) => `${newsOf(id).head} ${newsOf(id).lines.join(' ')}`
  const has = (text: string, ...parts: string[]) => parts.every((p) => text.includes(p))
  const pct = (v: number, d = 2) => `${(v * 100).toFixed(d).replace(/0$/, '')}%`

  /* ① 숫자는 계산하는 곳의 표와 같다 */
  const w = minWageOn('2027-01-01')
  const old = minWageOn('2026-12-31')
  check('최저임금 = 급여 계산 표', has(all('minwage'), `${w.hourly.toLocaleString('ko-KR')}원`, `${w.monthly.toLocaleString('ko-KR')}원`, `${old.hourly.toLocaleString('ko-KR')}원`, `${(w.hourly - old.hourly).toLocaleString('ko-KR')}원`), all('minwage'))
  check('최저임금 출처', w.doc === newsOf('minwage').source)
  for (const [k, label] of [['pensionEach', '국민연금'], ['employEach', '고용보험']] as const)
    check(`${label} 요율 = 급여 표`, has(all('insure'), pct(RATES_2027[k]), pct(RATES_2026[k])), [pct(RATES_2027[k]), pct(RATES_2026[k]), all('insure')])
  check('장기요양 = 급여 표', has(all('insure'), `${(RATES_2027.careOfHealth * 100).toFixed(2)}%`, `${(RATES_2026.careOfHealth * 100).toFixed(2)}%`))
  check('건강보험 그대로', RATES_2027.healthEach === RATES_2026.healthEach && has(all('insure'), `${(RATES_2027.healthEach * 100).toFixed(3)}%`))
  check('육아휴직 = 육아 지원금 표', CHILDCARE_2027.leave.special === null && CHILDCARE_2027.leave.maleBonus.monthly === 200_000 && has(all('childcare'), '월 20만 원', '월 30만 원'))
  check('중진공 · 소상공인 공고 번호', newsOf('kosme').source === KOSME_SOURCE.no && newsOf('semas').source === SEMAS_SOURCE.no, [KOSME_SOURCE.no, SEMAS_SOURCE.no])
  for (const f of Object.values(SEMAS_FUNDS)) {
    const line = newsOf('semas').lines.find((l) => l.includes(f.name))
    const day = f.opensOn ? `${Number(f.opensOn.slice(5, 7))}월 ${Number(f.opensOn.slice(8, 10))}일` : '3월'
    check(`소상공인 ${f.name} 여는 날`, !!line && line.includes(day), line)
  }
  check('출처 없는 사실 0 · 쓰면 안 되는 말 0', NEWS.every((n) => n.source && n.lines.length >= 3 && !/을\(를\)|D-\d|보장|무조건/.test(newsFactText(n))))

  check('AI 에 보내는 줄 — 숫자가 잘리지 않는다', NEWS.every((n) => newsFactLines(n).length < 300 && newsFactLines(n).includes(n.lines.at(-1)!)), NEWS.map((n) => newsFactLines(n).length))

  /* ② 말해도 되는 때 */
  check('확인한 해에만', newsInYear(D) && !newsInYear('2026-12-31') && !newsInYear('2028-01-02'))
  check('접수일은 3월까지만 · 사업 일정(달라진 것이 아님)은 목록에 없음', newsNow('2027-04-02').every((n) => n.id !== 'kosme' && n.id !== 'semas') && newsNow(D).length === NEWS.length - 1)

  // 지난 접수일을 '첫 신청' 이라고 글에 쓰지 않는다
  const late = newsOfTopic('2027년 중소기업 정책자금 접수', '2027-01-12')
  check('첫 접수일이 지나면 그 줄을 뺀다', !!late && !/1월 [4-7]일/.test(newsFactText(late)) && late.lines[0].includes('매월 초'), late)
  check('지나기 전에는 그대로', !!newsOfTopic('2027년 중소기업 정책자금 접수', '2027-01-07')?.lines[0].includes('1월 4일'))
  check('목록 · 주제 · 물음도 같은 글', [newsNow('2027-01-12'), newsTopics('2027-01-12', ['gov_money'])].every((l) => l.find((n) => n.id === 'kosme')?.head === late?.head) && newsResult({ ids: ['kosme'] }, '2027-01-12', null).title === late?.head)

  /* ③ 업체마다 해당되는 것 */
  const FOR: [string, Record<string, unknown>, string][] = [
    ['제조 22명', { industry: '금속가공 제조업', employeeCount: '22' }, 'minwage insure freelance kosme aijob childcare'],
    ['제조 8명 — 소상공인이지만 만드는 회사는 중진공에도 낼 수 있다', { industry: '금속가공 제조업', employeeCount: '8명(대표 포함)' }, 'minwage insure duru freelance kosme semas childcare'],
    ['음식점 3명', { industry: '음식점업', employeeCount: '3' }, 'minwage insure duru freelance semas childcare'],
    ['직원 없음', { industry: '도소매업', employeeCount: '0' }, 'freelance semas'],
    ['직원 수를 모름 — 정책자금은 뺀다', { industry: '도소매업', employeeCount: '' }, 'minwage insure freelance childcare'],
    ['소프트웨어 7명 — AI 솔루션 공급기업은 5명부터', { industry: '소프트웨어 개발업', employeeCount: '7' }, 'minwage insure duru freelance kosme aijob childcare'],
    ['소프트웨어 4명', { industry: '소프트웨어 개발업', employeeCount: '4' }, 'minwage insure duru freelance semas childcare'],
    ['공고가 빼는 업종', { industry: '부동산 임대업', employeeCount: '2' }, 'minwage insure duru freelance childcare'],
    ['약국(이름으로)', { companyName: '새봄약국', industry: '', employeeCount: '3' }, 'minwage insure duru freelance childcare'],
  ]
  for (const [name, over, want] of FOR) check(`해당 — ${name}`, newsFor(rec(over), D).join(' ') === want, newsFor(rec(over), D).join(' '))
  const big = (businessAddress: string) => rec({ industry: '제조업', employeeCount: '22', businessAddress })
  for (const [at, want] of [['경기 화성시 팔탄면 1', '1월 6일 ~ 7일'], ['경남 창원시 1', '1월 4일 ~ 5일'], ['광주시 1', '서울 · 지방 1월 4일']] as const) {
    const line = tellLine('kosme', big(at), '2027-01-04')
    const r = kosmeRoundOf(at)
    check(`중진공 첫 신청 날 — ${at}`, line.includes(want) && (!r || line.includes(`1월 ${Number(r.from.slice(8))}일`)), line)
  }
  check('첫 신청이 끝나면 매월 초', tellLine('kosme', big('경남 창원시'), '2027-01-06').includes('매월 초') && !tellLine('kosme', big('경남 창원시'), '2027-01-06').includes('첫 신청은'))

  /* ④ 창 — 누구에게 · 무슨 글 */
  const s = newsSeason(D)!
  const turn = (t: string) => seasonsNow(t).map((x) => x.kind).filter((k) => k !== 'tax' && k !== 'agm') // 세금 신고 전 확인은 보낼 곳이 있는 날에만 보인다(filingCases)
  check('1월 4일부터 · 인사가 먼저', turn('2027-01-03').join() === 'year' && turn(D).join() === 'year,law' && turn('2027-01-12').join() === 'law' && seasonsNow('2027-01-30').every((x) => x.kind !== 'law'))
  const a = rec({ id: 'a', industry: '금속가공 제조업', employeeCount: '22', businessAddress: '경남 창원시' })
  const none = rec({ id: 'z', companyName: '혼자상사', contactPhone: '010-9', industry: '', employeeCount: '0' })
  const rows = greetRows([a, none], s, D, '미래 김상담')
  const text = rows.find((r) => r.id === 'a')?.text ?? ''
  check('글 — 부르는 말 · 해당되는 것 · 꺼 둔 육아휴직은 없음', has(text, '안녕하세요', '미래 김상담입니다.', '10,700원', '2.2%', '첫 신청은 1월 4일') && !text.includes('육아휴직'), text)
  check('글 — 판정 · 예상 금액 · 상품 이야기 0', !/가능성|예상|추천|무료|할인|상담\s*받|컨설팅/.test(text), text)
  const only = (tell: TellId[], list: ClientOpsRecord[]) => greetRows(list, s, D, '', null, '', tell)
  check('켠 것만', only(['freelance'], [a])[0].text.split('\n').filter((l) => l.startsWith('·')).length === 1)
  check('보낼 것이 없는 분은 목록에서 뺀다', only(['minwage'], [none]).length === 0 && only([], [a, none]).length === 0)
  const twin = greetRows([a, { ...a, id: 'b', companyName: '한솔정밀', industry: '음식점업', employeeCount: '2' }], s, D)
  check('같은 분의 두 곳 — 한 통 · 같은 줄은 한 번', twin.length === 1 && twin[0].text.split('최저임금 —').length === 2 && has(twin[0].text, '중소기업 정책자금', '소상공인 정책자금'), twin.map((r) => r.text))
  check('직원 수를 모르면 단정하지 않는다', tellLine('minwage', rec({ employeeCount: '' }), D).includes('직원이 있으시면'))

  /* ④-2 D-1087 만나서 할 말 — 해당되는 것만 · 급한 것부터 · 보내는 글과 같은 사실 */
  const ids = (r: ClientOpsRecord, on = D) => talkNews(r, on).map((n) => n.id).join(' ')
  const corp = (over: Record<string, unknown> = {}) => rec({ companyName: '한솔테크(주)', businessNumber: '123-81-00001', industry: '금속가공 제조업', employeeCount: '22', businessAddress: '경남 창원시', establishedAt: '2011-03-02', representativeBirth: '1962-05-01', ...over })
  const say = (r: ClientOpsRecord, id: string, on = D) => talkNews(r, on).find((n) => n.id === id)?.say ?? ''
  check('만나서 — 승계 갈림길(업력 15년 · 만 64세)', ids(corp()).startsWith('succession aijob kosme minwage') && has(say(corp(), 'succession'), '6월 30일', '20년 이상', '혹시'), ids(corp()))
  check('만나서 — 20년 넘은 회사는 다른 말', has(say(corp({ establishedAt: '2001-03-02' }), 'succession'), '5년에서 10년') && !say(corp({ establishedAt: '2001-03-02' }), 'succession').includes('회사만'))
  check('만나서 — 물려줄 계획이 있다고 했으면 그렇게 연다', say(corp({ decided: { 'scn.succession': { a: 'yes', at: '' } } }), 'succession').startsWith('자녀분께 회사를 물려주실 때'))
  for (const [name, over] of [['젊은 대표', { representativeBirth: '1985-01-01' }], ['나이 모름', { representativeBirth: '' }], ['업력 짧음', { establishedAt: '2019-01-01' }], ['개인사업자', { companyName: '한솔상사', businessNumber: '123-01-00001' }], ['계획 없다고 함', { decided: { 'scn.succession': { a: 'no', at: '' } } }]] as const) check(`만나서 — ${name} 이면 승계 이야기 0`, !ids(corp(over)).includes('succession'), ids(corp(over)))
  check('만나서 — 가지급금이 있다고 들은 곳에만 자기주식', ids(corp({ decided: { 'scn.loan': { a: 'yes', at: '' } } })).includes('treasury') && ids(corp({ taxProfile: { loanBalance: '3억' } })).includes('treasury') && !ids(corp()).includes('treasury'))
  check('만나서 — 7월부터는 갈림길이라고 하지 않는다', ids(corp(), '2027-07-01') === '' && ids(corp(), '2027-05-02') === 'succession' && ids(corp(), '2028-01-05') === '')
  check('만나서 — 마감이 지난 것은 뺀다', !ids(corp(), '2027-01-22').includes('aijob') && ids(corp(), '2027-01-21').includes('aijob'))
  check('만나서 — 읽는 말(습니다 · 줄 머리 0) · 많아도 넷', talkNews(corp(), D).every((n) => !/습니다|^· | — /.test(n.say)) && talkNews(corp({ decided: { 'scn.loan': { a: 'yes', at: '' } } }), D).length === 4, talkNews(corp(), D))
  check('만나서 — 직원 수를 모르면 급여 이야기 0', !ids(rec({ employeeCount: '' })).includes('minwage'))
  const meet = newsResult({ ids: [] }, D, corp())
  check('한 장 — 만나서 할 말은 줄에만(보낼 문구에는 0)', meet.rows.some((r) => r.label === '만나서 · 가업승계') && !/승계|자기주식/.test(meet.texts?.[0].body ?? '') && !meet.aiText, meet)

  /* ⑤ 글 주제 */
  check('분야에 맞는 것 먼저', newsTopics(D, ['hr'])[0].id === 'minwage' && newsTopics(D, ['gov_money'])[0].id === 'kosme' && newsTopics(D, ['corp', 'tax'])[0].id === 'succession')
  check('4월부터는 내밀지 않는다', newsTopics('2027-04-01').length === 0)
  const list = myTopics({ news: newsTopics(D).map((n) => ({ topic: n.topic, short: n.name })) })
  check('처음 셋 안에 하나 · 있던 주제는 그대로', list[2].topic === newsOf('minwage').topic && list.slice(0, 2).every((x) => !x.topic.includes('2027')) && list.length === myTopics({}).length + NEWS.length, list.slice(0, 4))
  check('주제 → 사실', newsOfTopic('2027년 최저임금 10,700원', D)?.id === 'minwage' && newsOfTopic('올해 바뀐 4대보험', D)?.id === 'insure' && newsOfTopic('가업승계', D) === null && newsOfTopic('정관정비', D) === null)

  /* ⑥ 말 */
  const HEAR: [string, string | null][] = [
    ['올해 최저임금 얼마야', 'minwage'],
    ['최저시급 얼마야?', 'minwage'],
    ['최저임금', 'minwage'],
    ['2027년 최저임금 알려 줘', 'minwage'],
    ['국민연금 몇 프로야', 'insure'],
    ['4대보험 요율 알려 줘', 'insure'],
    ['4대보험 올해 올랐어?', 'insure'],
    ['프리랜서 3.3% 바뀌었어?', 'freelance'],
    ['프리랜서 원천징수 몇 프로 떼', 'freelance'],
    ['올해 뭐 달라졌어', ''],
    ['올해부터 바뀌는 제도 정리해 줘', ''],
    ['2027년에 달라진 거 뭐 있어', ''],
    ['창업감면 올해 뭐 바뀌었어', 'startup'],
    ['가업승계 7월부터 바뀌는 거 뭐야', 'succession'],
    ['소상공인 자금 언제 열려', 'semas'],
    ['청년 AI 첫 일자리 언제까지야', 'aijob'],
    ['청년 AI 일자리 사업 알려 줘', 'aijob'],
    ['청년 2명 뽑으면 얼마 받아', null],
    ['중진공 정책자금 언제부터 신청이야', 'kosme'],
    // 다른 길의 말
    ['4대보험 얼마 냈어', null],
    ['월급 300이면 4대보험 얼마야', null],
    ['육아휴직 쓰면 얼마 받아', null],
    ['최저임금 릴스 대본 써 줘', null],
    ['올해 달라진 거 글로 써 줘', null],
    ['소상공인 자금 되는 업체 어디야', null],
    ['가업승계 어떻게 해', null],
    ['작년 최저임금 얼마야', null],
    ['내일 4대보험 신고 일정에 넣어 줘', null],
    ['이번 달 매출 얼마나 올랐어', null],
    ['올해 매출 얼마야', null],
    ['전화번호 바뀐 업체 있어', null],
  ]
  for (const [say, want] of HEAR) {
    const got = newsAsk(say, D)
    check(`말 '${say}'`, want === null ? got === null : !!got && (got.ids.join(' ').split(' ')[0] ?? '') === want, got)
  }
  check('지난해에는 이 표로 답하지 않는다', newsAsk('올해 최저임금 얼마야', '2026-12-31') === null)
  const clients = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const plan = (say: string) => planCommand(say, { today: D, clients } as never) as { kind?: string; path?: string; ask?: { clientId?: string; ids?: string[] } } | null
  check('길잡이 — 답 한 장', plan('올해 최저임금 얼마예요?')?.kind === 'news' && plan('국민연금 요율이 몇 퍼센트야')?.kind === 'news', plan('올해 최저임금 얼마예요?'))
  check('길잡이 — 업체를 짚으면 그 업체 것', plan('한솔테크에 해당되는 올해 달라진 거 뭐야')?.ask?.clientId === 'c1', plan('한솔테크에 해당되는 올해 달라진 거 뭐야'))
  for (const say of ['고객들한테 올해 달라진 거 알려 주자', '고객들에게 최저임금 오른 거 알려 줘', '거래처에 올해 바뀐 제도 안내 보내 줘']) check(`길잡이 — 고객에게 '${say}'`, newsTellAsk(say, D) && plan(say)?.path === '/?greet=law', plan(say))
  const card = newsResult({ ids: ['minwage'] }, D, null)
  check('한 장 — 숫자 · 출처', has(`${card.title} ${card.rows.map((r) => r.value).join(' ')}`, '10,700원', '2,236,300원') && !!card.notes?.[0].includes('제2026-60호'), card)
  const mine = newsResult({ ids: [] }, D, a, '미래 김상담')
  check('한 장 — 그 업체 문구', !!mine.texts?.[0].body.includes('10,700원') && !mine.aiText, mine)
}
