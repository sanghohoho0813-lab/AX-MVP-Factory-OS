/**
 * D-1127 물으시면 하던 답 — 어느 물음인지 · 맞는 답 찾기 · 그 고객 이름으로 바꾸기 · 앞 고객 이름이 새지 않기 · 카톡 대화에서 찾기.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { STARTERS, asksInTalk, emptySpots, fillAnswer, isWorkAsk, listAnswers, matchAnswers, removeAnswer, saveAnswer, startersLeft, strangersIn, toAnswerText, topicOf, type MyAnswer } from '../myAnswers'
import { ASK_CASES, NOT_ASKS } from './answerCases'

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
  check('대화 4 이어 물으면 마지막 것', d.now?.q === '그리고 얼마나 걸려요?', d)
}
{
  const ws = null
  const one = await saveAnswer(ws, { q: ' 비용이   얼마예요? ', a: '[대표님], 통화로 말씀드리겠습니다.', from: 'cost' })
  check('저장 1 적은 그대로', one.q === '비용이 얼마예요?' && (await listAnswers(ws)).length === 1)
  const two = await saveAnswer(ws, { q: one.q, a: '고친 답' }, one)
  check('저장 2 고치면 한 줄 · 처음 글 이름이 남는다', two.id === one.id && two.from === 'cost' && (await listAnswers(ws))[0].a === '고친 답', two)
  await removeAnswer(ws, one.id)
  check('저장 3 지우기', (await listAnswers(ws)).length === 0)
  check('저장 4 비면 저장하지 않는다', await saveAnswer(ws, { q: '', a: '답' }).then(() => false, () => true))
}

console.log(`\n하던 답: 통과 ${passed} / 실패 ${failed}`)
if (failed) process.exit(1)
