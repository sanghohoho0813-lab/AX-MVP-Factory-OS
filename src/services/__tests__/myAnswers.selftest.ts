/**
 * D-1127 물으시면 하던 답 — 어느 물음인지 · 맞는 답 찾기 · 그 고객 이름으로 바꾸기 · 앞 고객 이름이 새지 않기 · 카톡 대화에서 찾기.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { STARTERS, asksInTalk, emptySpots, fillAnswer, isWorkAsk, leftFacts, listAnswers, matchAnswers, removeAnswer, saveAnswer, startersLeft, strangersIn, toAnswerText, topicOf, type MyAnswer } from '../myAnswers'
import { ASK_CASES, NOT_ASKS } from './answerCases'
import { ASK_HELD, IDLE_HELD } from './answerHeldOut'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail: unknown = ''): void {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name} — ${(typeof detail === 'string' ? detail : JSON.stringify(detail))?.slice(0, 1500)}`)
  }
}
const mem = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size } }
const firm = (over: Record<string, unknown> = {}): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '(주)한솔테크', representativeName: '김한솔', contactName: '김한솔', contactPhone: '010-7777-1234', status: 'waiting', createdAt: '2026-10-01T00:00:00.000Z', ...over } as never)
const mine = (q: string, a = '답', from = ''): MyAnswer => ({ id: q, q, a, from, at: '2027-01-01' })

{
  const bad = ASK_CASES.filter(([t, w]) => topicOf(t) !== w)
  check(`물음 1 ${ASK_CASES.length}가지`, bad.length === 0, bad.map(([t, w]) => `${t} → ${topicOf(t) || '없음'}(${w || '없음'})`))
  const asked = NOT_ASKS.filter(isWorkAsk)
  check('물음 2 안부 · 약속 · 알림은 물음이 아니다', asked.length === 0, asked)
  const real = ASK_CASES.filter(([t, w]) => w && !isWorkAsk(t)).map(([t]) => t)
  check('물음 3 일 · 비용을 묻는 말은 짚는다', real.length === 0, real)
  const held = Object.entries(ASK_HELD).flatMap(([w, list]) => list.filter((t) => topicOf(t) !== w).map((t) => `${t} → ${topicOf(t) || '없음'}(${w || '없음'})`))
  check('물음 4 내가 짓지 않은 말', held.length === 0, held)
  check('물음 5 내가 짓지 않은 안부 · 약속', IDLE_HELD.every((t) => !isWorkAsk(t)), IDLE_HELD.filter(isWorkAsk))
}
{
  const list = [mine('벤처인증 꼭 해야 하나요?', '꼭은 아닙니다'), mine('비용 얼마예요', '상담 뒤 말씀드립니다'), mine('얼마나 걸려요?')]
  check('찾기 1 다르게 물어도 같은 갈래', matchAnswers('수수료는 어떻게 되나요', list)[0]?.q === '비용 얼마예요', matchAnswers('수수료는 어떻게 되나요', list))
  check('찾기 2 갈래가 없으면 글자로', matchAnswers('벤처인증 해야 해요?', list)[0]?.q === '벤처인증 꼭 해야 하나요?', matchAnswers('벤처인증 해야 해요?', list))
  check('찾기 3 안 맞으면 빈 목록 · 비우면 모두', matchAnswers('주차 되나요', list).length === 0 && matchAnswers(' ', list).length === 3)
  check('찾기 4 답 속의 낱말로도', matchAnswers('상담 뒤', list)[0]?.q === '비용 얼마예요')
  check('처음 글 1 이미 내 답이 있는 물음은 뺀다', startersLeft(list).every((s) => !['cost', 'span'].includes(s.id)) && startersLeft([]).length === STARTERS.length)
  check('처음 글 2 물음마다 제 갈래', STARTERS.every((s) => topicOf(s.q) === s.id), STARTERS.filter((s) => topicOf(s.q) !== s.id).map((s) => [s.q, topicOf(s.q)]))
}
{
  const r = firm()
  check('채우기 1 부르는 말 · 회사', fillAnswer('[대표님], [회사]는 괜찮습니다. [나] 드림', r, '김상담') === '김한솔 대표님, (주)한솔테크는 괜찮습니다. 김상담 드림', fillAnswer('[대표님], [회사]는 괜찮습니다. [나] 드림', r, '김상담'))
  check('채우기 2 조사는 들어갈 낱말에 맞춘다', fillAnswer('[회사]는 · [회사]가 · [회사]를', firm({ companyName: '다움정밀' }), '') === '다움정밀은 · 다움정밀이 · 다움정밀을', fillAnswer('[회사]는 · [회사]가 · [회사]를', firm({ companyName: '다움정밀' }), ''))
  check('채우기 3 조사가 아닌 글은 그대로', fillAnswer('[회사]이사회 · [회사] 이야기', firm({ companyName: '다움' }), '') === '다움이사회 · 다움 이야기')
  check('채우기 4 업체 없이 · 내 이름을 모르면 자리가 남는다', fillAnswer('[대표님], [회사]에 [나]', null, '') === '대표님, 귀사에 [나]' && emptySpots('[대표님 아님] [나] [ ] [x]').length === 2, emptySpots('[대표님 아님] [나] [ ] [x]'))
  const back = toAnswerText('김한솔 대표님, (주)한솔테크는 먼저 서류부터 보겠습니다. 한솔테크 직원분께도 전해 주세요.', r)
  check('되돌리기 1 그 고객의 이름이 자리로', back === '[대표님], [회사]는 먼저 서류부터 보겠습니다. [회사] 직원분께도 전해 주세요.', back)
  check('되돌리기 2 다음 고객에게는 그 이름으로', fillAnswer(back, firm({ id: 'c2', companyName: '다움에너지', representativeName: '이다움', contactName: '이다움' }), '').startsWith('이다움 대표님, 다움에너지는'), fillAnswer(back, firm({ id: 'c2', companyName: '다움에너지', representativeName: '이다움', contactName: '이다움' }), ''))
  const others = [r, firm({ id: 'c2', companyName: '다움에너지', representativeName: '이다움' })]
  check('이름 1 다른 고객의 이름이 섞이면 알린다', strangersIn('다움에너지도 그렇게 하셨습니다', r, others).join() === '다움에너지' && strangersIn('이다움 대표님도', r, others).join() === '이다움' && strangersIn('한솔테크는', r, others).length === 0)
}
{
  const bad = STARTERS.filter((s) => /%|판정|예상|가능성|모듈|메모|명의신탁|가지급금|→|★/.test(s.a)).map((s) => s.id)
  check('글 1 처음 글에 판정 · 금액 · 내부 말이 없다', bad.length === 0 && STARTERS.every((s) => !/\d/.test(s.a)), bad)
  check('글 2 대신 해 드린다는 약속 · 보장 · 환불을 적지 않는다', STARTERS.every((s) => !/보장|환불|무조건|신청해\s*드|신고해\s*드|100/.test(s.a)))
}
{
  const t = (who: string, text: string) => ({ text, mine: who === '나' })
  const a = asksInTalk([t('고객', '안녕하세요'), t('나', '네 안녕하세요'), t('고객', '비용이 얼마나 드나요?')])
  check('대화 1 아직 답하지 않은 물음', a.now?.q === '비용이 얼마나 드나요?' && a.past === null, a)
  const b = asksInTalk([t('고객', '얼마나 걸려요?'), t('나', '보통 자료를 다 받은 뒤 여섯 주 정도 보고 있습니다.'), t('나', '단계마다 알려 드리겠습니다.'), t('고객', '네 감사합니다')])
  check('대화 2 내가 한 답', b.now === null && b.past?.a === '보통 자료를 다 받은 뒤 여섯 주 정도 보고 있습니다.\n단계마다 알려 드리겠습니다.', b)
  const c = asksInTalk([t('고객', '비용이 얼마예요?'), t('나', '전화드릴게요')])
  check('대화 3 짧은 답은 내 답으로 권하지 않는다', c.now === null && c.past === null, c)
  const d = asksInTalk([t('고객', '비용이 얼마예요?'), t('고객', '그리고 얼마나 걸려요?')])
  check('대화 4 이어 물으면 모두', d.now?.q === '비용이 얼마예요? · 얼마나 걸려요?' && matchAnswers(d.now.q, [mine('얼마나 걸려요?'), mine('비용이 얼마예요?')]).map((x) => x.q).join() === '비용이 얼마예요?,얼마나 걸려요?', d)
}
{
  const t = (who: string, text: string, day = '2027-01-04') => ({ text, mine: who === '나', day })
  const wait = asksInTalk([t('고객', '비용이 얼마예요?'), t('나', '확인해 보고 내일 말씀드릴게요')])
  check('대화 5 미룬 답은 답이 아니다', wait.now?.q === '비용이 얼마예요?' && wait.past === null, wait)
  const other = asksInTalk([t('고객', '비용이 얼마예요?'), t('나', '사업자등록증이랑 재무제표 두 해 것을 먼저 보내 주시면 살펴보겠습니다.')])
  check('대화 6 딴 이야기를 한 것은 답이 아니다', other.now?.q === '비용이 얼마예요?' && other.past === null, other)
  const once = asksInTalk([t('고객', '비용이 얼마예요?'), t('나', '비용은 내일 3시에 만나 뵙고 금액까지 자세히 말씀드리겠습니다. 오후에 뵐게요.')])
  check('대화 7 그때 한 번뿐인 글은 내 답으로 권하지 않는다', once.now === null && once.past === null, once)
  const two = asksInTalk([t('고객', '비용이 얼마예요? 그리고 얼마나 걸려요?'), t('나', '비용은 착수금과 잔금으로 나누고, 기간은 자료를 받은 뒤 여섯 주쯤 봅니다.')])
  check('대화 8 두 가지를 같이 답한 글은 한 물음의 답이 아니다', two.now === null && two.past === null, two)
  const late = asksInTalk([t('고객', '비용이 얼마예요?'), t('나', '비용은 상황마다 달라서 자료를 먼저 보고 금액을 적어 드리고 있습니다.', '2027-01-06')])
  check('대화 9 다른 날 한 답은 권하지 않는다', late.now === null && late.past === null, late)
  const told = asksInTalk([t('고객', '안 되면 환불되나요?'), t('고객', '제가 요즘 정신이 없네요')])
  check('대화 10 혼잣말이 또렷한 물음을 가리지 않는다', told.now?.q === '안 되면 환불되나요?', told)
  const long = asksInTalk([t('고객', '안녕하세요 대표님. 어제 설명 잘 들었습니다. 그런데 비용이 얼마인가요?')])
  check('대화 11 물음이 든 마디만', long.now?.q === '비용이 얼마인가요?', long)
}
{
  const kim = firm({ contactName: '박미래 과장' })
  const swap = (text: string, r = kim) => toAnswerText(text, r)
  const cases: [string, string, ClientOpsRecord?][] = [
    ['김 대표님, 안녕하세요', '[대표님], 안녕하세요'],
    ['김한솔 이사님께 말씀드렸습니다', '[대표님]께 말씀드렸습니다'],
    ['한솔 대표님은 괜찮습니다', '[대표님]은 괜찮습니다'],
    ['박미래 과장님께도 전했습니다', '[대표님]께도 전했습니다'],
    ['주식회사 한솔테크는 · ㈜한솔테크 · 한솔테크(주)가 · 한솔 테크를', '[회사]는 · [회사] · [회사]가 · [회사]를'],
    ['한솔테크놀로지는 다른 회사입니다', '한솔테크놀로지는 다른 회사입니다'],
    ['대한민국 · 최대한 빨리 하겠습니다. (주)대한은', '대한민국 · 최대한 빨리 하겠습니다. [회사]는', firm({ companyName: '(주)대한', representativeName: '정대한', contactName: '' })],
    ['정도껏 · 어느 정도 걸립니다. 정도 대표님', '정도껏 · 어느 정도 걸립니다. 정도 대표님', firm({ companyName: '정도', representativeName: '', contactName: '' })],
    ['김지원님, 지원사업은 지원이 많습니다', '[대표님], 지원사업은 지원이 많습니다', firm({ companyName: '지원', representativeName: '김지원, 이공동', contactName: '' })],
    ['이공동 대표님도 같이', '[대표님]도 같이', firm({ companyName: '다움', representativeName: '김지원, 이공동', contactName: '' })],
    ['abc tech는 · ABC Tech가', '[회사]는 · [회사]가', firm({ companyName: 'ABC Tech', representativeName: '', contactName: '' })],
  ]
  const bad = cases.map(([a, b, r]) => [a, swap(a, r), b] as const).filter(([, got, want]) => got !== want && got.replace('[회사]은', '[회사]는') !== want)
  check('이름 2 쓰인 대로 자리 표시로 · 보통 낱말은 그대로', bad.length === 0, bad)
  check('이름 3 글머리의 대표님만 부르는 자리로', toAnswerText('대표님, 서류는 대표님이 직접 내셔야 합니다', null) === '[대표님], 서류는 대표님이 직접 내셔야 합니다', toAnswerText('대표님, 서류는 대표님이 직접 내셔야 합니다', null))
  const all = [kim, firm({ id: 'c3', companyName: '정도', representativeName: '최정도', contactName: '오민' }), firm({ id: 'c4', companyName: '우리', representativeName: '이우리', contactName: '' })]
  check('이름 4 담당자 · 두 글자 이름은 부르는 꼴만', strangersIn('오민 과장님이 도와주셨습니다', kim, all).join() === '오민' && strangersIn('어느 정도 · 우리 회사 · 오민감한 일', kim, all).length === 0 && strangersIn('최정도 대표님처럼', kim, all).join() === '최정도' && strangersIn('(주)우리도', kim, all).join() === '우리', [strangersIn('오민 과장님이 도와주셨습니다', kim, all), strangersIn('어느 정도 · 우리 회사 · 오민감한 일', kim, all), strangersIn('최정도 대표님처럼', kim, all), strangersIn('(주)우리도', kim, all)])
  check('남은 것 1 금액 · 날짜 · 번호', leftFacts('착수금 100만원은 1월 5일까지').join() === '금액,날짜' && leftFacts('010-1234-5678').join() === '번호' && leftFacts('자료를 먼저 보고 두 시간쯤 봅니다').length === 0, [leftFacts('착수금 100만원은 1월 5일까지'), leftFacts('자료를 먼저 보고 두 시간쯤 봅니다')])
  check('채우기 5 조사 더', fillAnswer('[회사]로 · [회사]랑 · [회사]라고 · [회사]와의 · [회사]라면', firm({ companyName: '다움정밀' }), '') === '다움정밀로 · 다움정밀이랑 · 다움정밀이라고 · 다움정밀과의 · 다움정밀이라면', fillAnswer('[회사]로 · [회사]랑 · [회사]라고 · [회사]와의 · [회사]라면', firm({ companyName: '다움정밀' }), ''))
}
{
  const ws = null
  const one = await saveAnswer(ws, { q: ' 비용이   얼마예요? ', a: '[대표님], 통화로 말씀드리겠습니다.', from: 'cost' })
  check('저장 1 적은 그대로', one.q === '비용이 얼마예요?' && (await listAnswers(ws)).length === 1)
  const two = await saveAnswer(ws, { q: one.q, a: '고친 답' }, one)
  check('저장 2 고치면 한 줄 · 처음 글 이름이 남는다', two.id === one.id && two.from === 'cost' && (await listAnswers(ws))[0].a === '고친 답', two)
  const stale = await removeAnswer(ws, one)
  check('저장 3-1 그 사이 고친 답은 지우지 않고 돌려준다', stale?.a === '고친 답' && (await listAnswers(ws)).length === 1, stale)
  await removeAnswer(ws, two)
  check('저장 3 지우기', (await listAnswers(ws)).length === 0)
  check('저장 4 비면 저장하지 않는다', await saveAnswer(ws, { q: '', a: '답' }).then(() => false, () => true))
}

console.log(`\n하던 답: 통과 ${passed} / 실패 ${failed}`)
if (failed) process.exit(1)
