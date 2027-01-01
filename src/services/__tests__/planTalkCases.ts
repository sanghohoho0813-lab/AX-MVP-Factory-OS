/** D-1097 답장 나눠 담기 · 쓰신 글의 숫자 · 두 기기 · 발표 준비 — 독립 검토에서 실제로 틀렸던 꼴을 먼저 적었다 */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { splitReply } from '../../certification/core/replySplit'
import { numberFindings } from '../grants/planNumbers'
import { askOf, EMPTY_PLAN, normalizePlan, planAskMessage, planCheck, planFormFor, planKit, planNotes, planOnto, planOrder, withOwnItems } from '../grants/planKit'
import { ownForm, readCriteria } from '../grants/planPaste'
import { planTalk, planTalkMessage } from '../grants/planTalk'

type Check = (name: string, ok: boolean, detail?: unknown) => void
const T = '2027-01-01'
const mk = (o: Record<string, unknown>): ClientOpsRecord => normalizeClientOps({ id: String(o.companyName), status: 'signed', ...o } as never)
const app = (programName: string, o: Partial<FundingApplication> = {}) => ({ programName, ...o }) as Pick<FundingApplication, 'programName' | 'fund'>
const asks9 = ['하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'].map((t, i) => ({ key: String(i + 1), text: `${t} 물음이 무엇인지 여쭙니다` }))
/** 번호=답 을 한 줄로 */
const put = (reply: string): string => splitReply(reply, asks9).picks.map((p) => `${p.key}=${p.answer}`).join(' | ')

export function runPlanTalk(check: Check): void {
  const reply: [string, string, string, boolean?][] = [
    ['답 안의 1) 2) 목록', '1. 불량 때문에요\n4. 계획\n1) 시제품 제작\n2) 시험\n5. 속도가 3배', '1=불량 때문에요 | 4=계획 1) 시제품 제작 2) 시험 | 5=속도가 3배', false],
    ['답 안의 ① ② 목록', '4. 계획\n① 시제품\n② 시험', '4=계획 ① 시제품 ② 시험', false],
    ['첫 답 안의 1) 2) 3)', '1. 세 가지예요\n1) 불량\n2) 시간\n3) 비용\n2. 손으로 해요', '1=세 가지예요 1) 불량 2) 시간 3) 비용 | 2=손으로 해요', false],
    ['답 안의 목록이 질문 번호와 같은 꼴 — 한 칸에 모으고 봐 달라고', '4. 일정\n1. 3월 시제품\n2. 6월 시험\n3. 9월 출시\n5. 두 곳이요', '4=일정 1. 3월 시제품 2. 6월 시험 3. 9월 출시 | 5=두 곳이요', true],
    ['날짜 6. 30 은 번호가 아니다', '4. 계획\n6. 30 시험', '4=계획 6. 30 시험', false],
    ['날짜 5. 30까지 — 마침 다음 번호라 봐 달라고', '4. 계획\n5. 30까지 시험', '4=계획 5. 30까지 시험', true],
    ['숫자만 적은 답은 번호로', '5. 30\n6. 12명', '5=30 | 6=12명', false],
    ['한 줄에 이어 쓴 번호', '1. 불량 때문에 2. 손으로 검사 3. 시제품', '1=불량 때문에 | 2=손으로 검사 | 3=시제품', false],
    ['한 줄 안의 날짜는 끊지 않는다', '1. 2027. 2. 28까지 해요', '1=2027. 2. 28까지 해요', false],
    ['네모 숫자 · 전각 숫자 · 1,', '1️⃣ 불량\n２. 손으로\n3, 시제품', '1=불량 | 2=손으로 | 3=시제품', false],
    ['꼴을 섞어 쓴 답장은 그대로 차례로', '1. 네\n2) 없어요\n③ 있어요', '1=네 | 2=없어요 | 3=있어요', false],
    ['뒤 번호부터 답한 답장', '3. 셋째 답\n1. 첫째 답', '1=첫째 답 | 3=셋째 답', false],
    ['날짜로 시작한 답 — 3번 답이 2번에 붙지 않는다', '1. 불량 때문에요\n2. 손으로 해요\n3. 6. 30까지 시제품을 끝내요\n4. 두 곳이요', '1=불량 때문에요 | 2=손으로 해요 | 3=6. 30까지 시제품을 끝내요 | 4=두 곳이요', false],
    ['첫 답이 날짜로 시작', '1. 12. 31까지요\n2. 없음', '1=12. 31까지요 | 2=없음', false],
    ['한 줄에 이어 쓴 번호 뒤 날짜', '1. 네 2. 없어요 3. 6. 30까지요', '1=네 | 2=없어요 | 3=6. 30까지요', false],
    ['같은 번호를 또 적으면 잇는다', '1. 하나\n2. 둘\n1. 하나 더', '1=하나 하나 더 | 2=둘', false],
  ]
  for (const [name, text, want, unsure] of reply) {
    const got = splitReply(text, asks9)
    check(`PT1 답장 — ${name}`, put(text) === want && got.unsure === unsure, `${put(text)} / ${got.unsure}`)
  }
  const nine = splitReply(['안녕하세요 김대표입니다', ...'가나다라마바사아'.split('').map((c) => `${c} 답이에요`)].join('\n'), asks9)
  check('PT1b 인사 줄은 첫째 답이 아니다 — 줄 수가 안 맞으면 나누지 않는다', nine.picks.length === 0 && nine.how === null, nine)
  const even = splitReply(['안녕하세요, 김대표입니다.', ...'가나다라마바사아자'.split('').map((c) => `${c} 답이에요`)].join('\n'), asks9)
  check('PT1c 번호 없이 차례로 나눈 것은 봐 달라고 한다', even.how === 'order' && even.unsure && even.picks[0].answer === '가 답이에요', even)

  // 번호 — 한 번 보낸 것은 바뀌지 않는다
  const rec = mk({ companyName: '한솔테크(주)', representativeName: '김한솔', establishedAt: '2022-05-10', employeeCount: '18명', factValues: { revenue: '5200000000', expectedRevenue: '7000000000' }, factMeta: { revenue: { source: 'doc', status: 'confirmed', asOf: '2025' }, establishedAt: { source: 'doc', status: 'confirmed', asOf: '' } } })
  const a = app('2027년 초기창업패키지')
  const k0 = planKit(rec, a, EMPTY_PLAN, T)
  const order = planOrder(EMPTY_PLAN, k0)
  const after = normalizePlan({ answers: { [order[0]]: '첫 답', [order[1]]: '둘째 답' }, sent: order })
  const k1 = planKit(rec, a, after, T)
  const again = planAskMessage(rec, a, k1, after)
  check('PT2 남은 것만 다시 여쭤도 번호 그대로(3번부터) · 그렇다고 알린다', again.includes(`3. ${k0.open[2].q}`) && !/^1\. /m.test(again) && /번호는 앞서 보내 드린 그대로/.test(again) && planOrder(after, k1).join() === order.join(), again)
  check('PT2b 처음 보내는 문구는 1번부터 · 그 말 없음', planAskMessage(rec, a, k0).includes(`1. ${k0.open[0].q}`) && !/앞서 보내/.test(planAskMessage(rec, a, k0)))

  // 심사 항목을 바꿔도 — 답을 잃지 않고 · 번호가 밀리지 않는다
  const own = readCriteria('평가항목\t배점\n사업의 필요성\t30\n기술의 우수성\t40\n시장 진입 전략\t30')
  const moved = withOwnItems(a, after, own)
  const k2 = planKit(rec, a, moved, T)
  check('PT3 붙여 넣은 항목으로 — 심사표가 바뀌고 · 앞서 받은 답은 그 밖에 말씀해 주신 것으로', planFormFor(a, moved).key === 'own' && k2.items.map((i) => i.title).join() === '사업의 필요성,기술의 우수성,시장 진입 전략' && k2.rest.length === 2 && k2.rest.every((x) => x.q.length > 5), k2.rest)
  check('PT3b 모은 한 장에도 · 공고에 적힌 항목이라고', /■ 그 밖에 말씀해 주신 것/.test(planNotes(rec, a, k2, moved)) && /이 사업의 공고에 적힌 것입니다/.test(planNotes(rec, a, k2, moved)) && planNotes(rec, a, k2, moved).includes('첫 답'))
  const ord2 = planOrder(moved, k2)
  check('PT3c 새 물음은 앞서 보낸 번호 다음부터 — 늦게 온 답이 새 물음 칸으로 가지 않는다', ord2.slice(0, order.length).join() === order.join() && ord2.length > order.length && askOf(a, order[0]) === k0.open[0].q)
  check('PT3d 정해 둔 항목으로 돌리면 앞서 받은 답이 제자리', planKit(rec, a, withOwnItems(a, moved, []), T).done === 2)
  check('PT3e 붙여 넣은 항목의 물음은 다른 심사표의 물음과 열쇠가 겹치지 않는다', ownForm(own)!.items.flatMap((i) => i.asks).every((q) => /^(?:x|own)-/.test(q.id)))

  // 확인된 값 · 적어 둔 값
  const notes = planNotes(rec, a, k0, EMPTY_PLAN)
  check('PT4 확인한 값만 확인된 숫자 — 직접 적은 직원 수 · 예상 매출은 적어 둔 값으로', /확인된 숫자: 매출 52억원\(2025년\)(?:$|\n)/m.test(notes) && /적어 둔 값\(맞는지 봐 주세요\): .*예상 매출/.test(notes) && !/확인된 숫자:[^\n]*(?:직원|예상)/.test(notes), notes)

  // 쓰신 글의 숫자
  const nums = (t: string) => numberFindings(t, rec).map((f) => f.text.split(' — ')[0])
  const hit: [string, string, string][] = [
    ['해마다 이어 적은 매출', '매출은 2024년 41억원, 2025년 80억원, 2026년 90억원입니다.', '80억원(2025년)'],
    ['두 해를 이어 적은 매출', '2025년 매출은 80억원이고 2026년 매출은 90억원입니다.', '80억원(2025년)'],
    ['괄호에 적은 해', '매출은 31억원(2023년), 41억원(2024년), 72억원(2025년)으로 늘었습니다.', '72억원(2025년)'],
    ['백만원 표', '매출액(백만원): 2023년 3,100 2024년 4,100 2025년 7,200', '72억원(2025년)'],
    ['해를 안 적은 매출', '당사의 매출은 80억원이며 꾸준히 거래하고 있습니다.', '80억원'],
  ]
  for (const [name, t, want] of hit) check(`PT5 다른 숫자를 짚는다 — ${name}`, nums(t).length === 1 && nums(t)[0].includes(`글에는 ${want}`) && nums(t)[0].includes('우리 기록에는 52억원(2025년)'), nums(t))
  const miss: [string, string][] = [
    ['괄호에 적은 해(맞는 글)', '매출은 31억원(2023년), 41억원(2024년), 52억원(2025년)입니다.'],
    ['백만원 표(맞는 글)', '매출액(백만원): 2023년 3,100 2024년 4,100 2025년 5,200'],
    ['단위가 윗줄에 있는 표', '(단위: 백만원)\n매출액 2023년 3,100 2024년 4,100 2025년 5,200'],
    ['고객사의 매출', '주요 고객사인 현대상사의 매출은 300억원입니다.'],
    ['제품 하나의 매출', '이 제품의 매출은 3억원입니다.'],
    ['경쟁사', '경쟁사 A사의 매출은 500억원이고 직원은 200명입니다.'],
    ['다른 회사의 매출', '미래상사의 매출은 300억원입니다.'],
    ['목표 매출', '2027년 매출 100억원을 달성하겠습니다. 매출 목표는 80억원입니다.'],
    ['늘어난 금액', '2025년 매출이 11억원 증가했습니다.'],
    ['월 매출 · 수출', '월 매출은 4억원이고 수출 매출은 7억원입니다.'],
    ['다닌 회사의 설립', '2012년에 설립한 미래상사에서 10년간 일했습니다.'],
    ['앞 회사의 창업', '2015년 창업한 첫 회사를 2020년 폐업했습니다.'],
    ['임직원은 대표님까지', '임직원 19명이 일하고 있습니다.'],
    ['새로 뽑을 사람', '직원 3명을 추가로 채용하겠습니다. 청년 직원 5명을 뽑겠습니다.'],
    ['다른 해의 직원 수', '직원은 18명이며 2028년까지 직원 40명으로 늘리겠습니다.'],
  ]
  for (const [name, t] of miss) check(`PT6 헛짚지 않는다 — ${name}`, nums(t).length === 0, nums(t))
  check('PT6b 설립한 해 · 직원 수는 그대로 짚는다', nums('당사는 2019년 3월에 설립했습니다. 직원 35명이 일합니다.').length === 2, nums('당사는 2019년 3월에 설립했습니다. 직원 35명이 일합니다.'))
  const long = '저희는 정밀 부품을 만드는 회사로 2022년에 시작해 지금까지 18명이 함께 일하고 있습니다. 우리 제품을 바로 고객에게 전하는 것이 목표입니다.'
  check('PT6c 바로 고객에게 — 회사 이름 바로고가 아니다', planCheck(long, rec, k0.form, [], [{ id: 'b', companyName: '바로고' }]).every((f) => f.kind !== 'name') && planCheck(`${long} 바로고와 함께합니다.`, rec, k0.form, [], [{ id: 'b', companyName: '바로고' }]).some((f) => f.kind === 'name'))

  for (const s of ['수도권 매출은 20억원입니다.', '매출원가는 30억원입니다.', '매출채권은 12억원입니다.', '매출총이익은 9억원입니다.', '매출 중 15억원은 부품에서 나옵니다.', '연매출 3억원 이하 소상공인을 대상으로 합니다.', '직원 2명이 하루 3시간씩 손으로 검사합니다.', '생산직 직원 12명이 일합니다.', '개발팀 직원 3명이 맡습니다.', '여성 직원이 7명입니다.', '부산 공장에는 직원 9명이 있습니다.'])
    check(`PT6d 회사 전체 숫자가 아닌 말은 짚지 않는다 — ${s}`, nums(s).length === 0, nums(s))
  // 독립 검토에서 나온 것(기록은 직원 18명 · 2025년 52억원) — 회사의 일부 · 남의 회사 · 앞으로의 이야기
  for (const s of ['당사는 직원 3명을 품질검사에 투입합니다.', '당사 직원 3명이 특허를 출원했습니다.', '우리 회사 직원 4명이 자격증을 보유하고 있습니다.', '당사는 직원 2명을 정규직으로 전환했습니다.', '2명의 직원이 근무하는 포장 라인이 있습니다.', '직원 5명을 보유한 협력사와 함께 일합니다.', '직원 50명을 고용한 A사에 납품했습니다.', '직원 5명을 고용한 음식점이 주 고객입니다.', '직원 2명을 고용하여 야간조를 운영할 계획입니다.', '3년 뒤 직원 30명을 보유한 기업이 되겠습니다.', '직원이 20명인 회사로 키우겠습니다.', '당사는 직원 3명으로 시작해 지금은 18명입니다.', '매장마다 직원 2명이 근무합니다.',
    '관급공사 매출은 2025년 12억원입니다.', '2025년 지역 내 매출 5억원입니다.', '2025년 매출의 절반인 15억원은 수출입니다.', '2025년 현대차 매출 12억원입니다.', '매출 100억원 기업으로 성장하겠습니다.', '2025년 매출에서 재료비 15억원이 나갔습니다.', '2025년 경기도 매출 12억원입니다.', '이 기술로 2025년 매출 3억원이 발생했습니다.', '창업 첫해 매출은 2억원이었습니다.'])
    check(`PT6g 전체 이야기가 아니면 짚지 않는다 — ${s}`, nums(s).length === 0, nums(s))
  for (const s of ['직원수: 30명', '직원 수는 2025년 말 기준 30명입니다.', '전 직원 30명이 참여합니다.', '직원 30명(정규직 27명, 계약직 3명)이 근무합니다.', '직원 30명이 근무하고 있으며 앞으로 50명으로 늘릴 계획입니다.', '2025년에는 80억원의 매출을 올렸습니다.', '2025년 매출은 전년 대비 20% 늘어난 80억원입니다.'])
    check(`PT6h 놓치던 꼴도 짚는다 — ${s}`, nums(s).length === 1, nums(s))
  for (const s of ['연매출은 80억원입니다.', '직원 수는 30명입니다.', '현재 직원은 총 30명입니다.', '저희는 총 30명의 직원이 일합니다.', '상시근로자 30명 규모입니다.', '당사에는 직원 30명이 있습니다.'])
    check(`PT6e 회사 전체를 말한 것은 짚는다 — ${s}`, nums(s).length === 1, nums(s))

  for (const s of ['당사는 직원 30명을 고용하고 있습니다.', '30명의 직원이 근무하고 있습니다.', '저희는 직원이 30명인 회사입니다.', '당사는 종업원 30명의 제조기업입니다.', '종업원 30명', '직원 30명을 보유하고 있습니다.', '공공기관 납품으로 2025년 매출 80억원을 올렸습니다.', '지방에 공장을 둔 당사의 2025년 매출은 80억원입니다.', '경기 지역 대표 기업으로 2025년 매출 80억원을 기록했습니다.'])
    check(`PT6f 회사 전체를 말한 다른 꼴도 짚는다 — ${s}`, nums(s).length === 1, nums(s))
  for (const s of ['공공 매출은 20억원입니다.', '지방 매출은 12억원입니다.', '국내 2025년 매출은 30억원입니다.', '상위 3개 거래처 매출은 30억원입니다.', '직원 2명이 하루 3시간씩 검사합니다.', '개발팀 직원 3명이 일합니다.', '직원 5명을 고용할 계획입니다.', '신규 직원 5명을 고용하겠습니다.', '생산 라인에 직원 4명이 근무합니다.', '5명의 직원을 추가로 뽑겠습니다.', '우리 지역 청년 5명을 뽑았습니다.', '외국인 직원 3명을 고용하고 있습니다.'])
    check(`PT6g 일부 이야기는 짚지 않는다 — ${s}`, nums(s).length === 0, nums(s))

  // 사업 이름의 해는 설립한 해가 아니다 · 다니던 회사 · 그 일을 하는 사람 · 그렇게 되면(2026 독립 검토에서)
  for (const s of ['2021년 창업도약패키지에 선정되었습니다.', '2024년 창업성장기술개발사업을 수행했습니다.', '2024년 창업기업 확인서를 받았습니다.', '2027년 법인 설립 5주년을 맞습니다.', '2025년 창업경진대회에서 대상을 받았습니다.', '매출 1,000억원대 기업에서 공장장으로 일했습니다.', '매출 세금계산서 6억원을 발행했습니다.', '직원 300명 규모의 회사에서 일했습니다.', '현재 직원 3명이 손으로 검사합니다.', '과제 참여 인력: 직원 4명', '자동화하면 직원 2명으로 운영할 수 있습니다.'])
    check(`PT6i 헛짚지 않는다 — ${s}`, nums(s).length === 0, nums(s))
  for (const s of ['2021년에 설립했습니다.', '2021년 법인 설립 이후 성장해 왔습니다.', '2021년 3월 창업 후 지금까지 왔습니다.', '설립: 2021년 창업.', '현재 직원 30명이 근무합니다.', '현재 30명의 직원이 함께하고 있습니다.'])
    check(`PT6j 다르면 짚는다 — ${s}`, nums(s).length === 1, nums(s))

  // 항목 이름을 조금 고쳐도 받은 답이 떨어지지 않는다
  const my = { programName: '경기도 사업' } as Pick<FundingApplication, 'programName' | 'fund'>
  const two = [{ title: '지역 파급력', looks: '', points: 50 }, { title: '발표 태도', looks: '', points: 50 }]
  let p0 = withOwnItems(my, EMPTY_PLAN, two)
  p0 = { ...p0, answers: Object.fromEntries(planKit(rec, my, p0, T).open.map((x, i) => [x.id, `답${i + 1}`])) }
  const renamed = withOwnItems(my, p0, p0.own.map((x) => (x.title === '발표 태도' ? { ...x, title: '발표 태도와 전달력' } : x)))
  const kr = planKit(rec, my, renamed, T)
  check('PT9 이름을 고친 항목의 답이 그대로 · 표 밖으로 밀리지 않는다', kr.done === kr.asked && kr.rest.length === 0 && normalizePlan(JSON.parse(JSON.stringify(renamed))).own[1].askId === renamed.own[1].askId, [kr.done, kr.asked, kr.rest])
  const dup = ownForm([{ title: '지역 파급력', looks: '가', points: 50 }, { title: '지역 파급력', looks: '나', points: 50 }])
  check('PT9b 이름이 같은 항목이 둘이어도 물음은 따로', new Set(dup?.items.flatMap((i) => i.asks.map((x) => x.id))).size === 2, dup?.items.map((i) => i.asks))

  // 두 기기 — 고친 칸만 얹는다
  const P = (answers: Record<string, string>, draft = '') => normalizePlan({ answers, draft })
  const m1 = planOnto(P({ aa: '옛 답' , bb: ''}, '1판'), P({ aa: '옛 답', bb: '둘째' }, '1판'), P({ aa: '새 답' }, '2판'))
  check('PT7 다른 기기에서 고친 답 · 글을 옛것으로 되돌리지 않는다 · 여기서 적은 것은 남는다', m1.plan.answers.aa === '새 답' && m1.plan.answers.bb === '둘째' && m1.plan.draft === '2판' && m1.mine === null, m1)
  const m2 = planOnto(P({ aa: '옛 답' }), P({}), P({ aa: '옛 답' }))
  check('PT7b 여기서 지운 답은 되살아나지 않는다', !('aa' in m2.plan.answers))
  const m3 = planOnto(P({ aa: '옛 답' }, '1판'), P({ aa: '여기 답' }, '여기 글'), P({ aa: '저기 답' }, '저기 글'))
  check('PT7c 같은 칸을 둘 다 고쳤으면 저장된 것을 두고 적다 만 것은 따로', m3.plan.answers.aa === '저기 답' && m3.plan.draft === '저기 글' && m3.mine?.answers.aa === '여기 답' && m3.mine.draft === '여기 글', m3)

  // 발표 준비
  const draft = '저희는 정밀 부품을 만듭니다. 2025년 매출은 80억원이고 직원 18명이 일합니다. 사업기간 안에 시제품을 완성하고 9월에 출시할 계획입니다.'
  const talk = planTalk(rec, a, k0, { ...EMPTY_PLAN, draft }, T)
  const say = planTalkMessage(rec, a, talk)
  check('PT8 발표 준비 — 심사 항목마다 · 같은 질문 두 번 0 · 숫자부터 맞추기 · 기억할 숫자는 확인된 것만', talk.name === '발표 · 현장 확인' && talk.groups.length >= 3 && new Set(talk.groups.flatMap((g) => g.asks)).size === talk.groups.flatMap((g) => g.asks).length && talk.fix.length === 1 && talk.numbers.map((f) => f.label).join() === '설립일,매출', talk)
  const start = planTalk(rec, a, planKit(rec, a, EMPTY_PLAN, T), EMPTY_PLAN, T)
  check('PT8d 질문 없이 빠지는 항목 0 — 성장전략도(차별성 · 수익모델 · 자금조달에서)', start.groups.map((g) => g.title).join() === k0.items.map((i) => i.title).join() && (start.groups.find((g) => g.title === '성장전략')?.asks.length ?? 0) >= 2, start.groups)
  check('PT8b 보낼 글 — 부르는 말 · 실제 질문은 다를 수 있다 · 선정 말 · 우리 기록이라는 말 0', say.startsWith('안녕하세요, 김한솔 대표님.') && /실제 질문은 다를 수 있습니다/.test(say) && !/선정|합격|우리 기록|★|눌러/.test(say) && /저희가 받은 자료에는 52억원/.test(say), say)
  const f = app('혁신창업사업화자금', { fund: { org: 'kosme' } as never })
  const ft = planTalk(rec, f, planKit(rec, f, EMPTY_PLAN, T), EMPTY_PLAN, T)
  check('PT8c 정책자금은 상담 · 현장 실사 질문(갚을 계획)', ft.name === '상담 · 현장 실사' && ft.groups.length === 5 && /대출은 모두 얼마/.test(JSON.stringify(ft.groups)) && ft.read === false, ft)
}
