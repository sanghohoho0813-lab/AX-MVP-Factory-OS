/** D-1096 신청서 준비 — 심사 항목 표 · 여쭐 문구 · 모은 한 장 · 대표님이 쓰신 글 점검 */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { splitReply } from '../../certification/core/replySplit'
import { SEASON_PROGRAMS } from '../grants/season'
import { ALL_PLAN_FORMS, formDocLine, planFormByKey, planFormOf, selfRuleOf } from '../grants/planForm'
import { EMPTY_PLAN, normalizePlan, planAskMessage, planCheck, planFixMessage, planKit, planNotes, planReviewAsk } from '../grants/planKit'
import { talkCard, talkText } from '../consultTalk'
import type { Insight } from '../clientInsights'
import { policyApplyMessage } from '../policyApply'

type Check = (name: string, ok: boolean, detail?: unknown) => void
const T = '2027-01-01'
const mk = (o: Record<string, unknown>): ClientOpsRecord => normalizeClientOps({ id: String(o.companyName), status: 'signed', ...o } as never)
const app = (programName: string, o: Partial<FundingApplication> = {}) => ({ programName, ...o }) as Pick<FundingApplication, 'programName' | 'fund'>

export function runPlan(check: Check): void {
  const ids = ALL_PLAN_FORMS.map((f) => f.items.flatMap((i) => i.asks.map((a) => a.id)))
  check('PL1 표 — 한 사업 안에서 물음 열쇠가 겹치지 않고 · 항목마다 공고가 보는 것 · 출처가 있다', ids.every((l) => new Set(l).size === l.length && l.every((x) => /^[a-z-]{2,40}$/.test(x))) && ALL_PLAN_FORMS.every((f) => f.doc && f.items.length >= 3 && f.items.every((i) => i.title && i.looks)))
  const sum = (k: string) => planFormByKey(k)!.items.reduce((n, i) => n + Number(/^(\d+)점$/.exec(i.points ?? '')?.[1] ?? 0), 0)
  check('PL2 배점이 있는 표는 더하면 100점이다(옮겨 적다 틀리지 않게)', ['automation', 'robot', 'micro-make', 'rnd', 'hundred'].every((k) => sum(k) === 100), ['automation', 'robot', 'micro-make', 'rnd', 'hundred'].map((k) => `${k} ${sum(k)}`))
  const again = planFormByKey('again')!.items.map((i) => (i.points ?? '').match(/\d+/g)!.map(Number))
  check('PL2b 재도전성공패키지는 서류 100 · 발표 100', again.reduce((n, x) => n + x[0], 0) === 100 && again.reduce((n, x) => n + x[1], 0) === 100)

  const map = SEASON_PROGRAMS.map((x) => `${planFormOf({ programName: x.title }).key}:${x.title}`)
  const of = (re: RegExp) => [...new Set(map.filter((m) => re.test(m)).map((m) => m.split(':')[0]))]
  check(
    'PL3 사업 이름 → 그 사업의 심사표',
    of(/초기창업패키지|창업중심대학/).join() === 'startup' && of(/도약패키지/).join() === 'jump' && of(/재도전성공/).join() === 'again' && of(/공정\s?자동화/).join() === 'automation' && of(/로봇/).join() === 'robot' && of(/기술개발/).join() === 'rnd' && of(/5극/).join() === 'region' && of(/500/).join() === 'export-star',
    map,
  )
  check('PL3b 모르는 사업은 공고의 항목이라고 하지 않는다', planFormOf(app('경기도 디자인 지원사업')).key === 'common' && /아직 확인하지 못해/.test(formDocLine(planFormOf(app('경기도 디자인 지원사업')), app('경기도 디자인 지원사업'))))
  check('PL3c 정책자금은 정책자금 물음으로', planFormOf(app('혁신창업사업화자금', { fund: { org: 'kosme' } as never })).key === 'fund')
  check('PL3d 작년 공고의 항목은 작년이라고 밝힌다 · 올해 공고로 확인한 것은 그대로', /^2026년 .*올해 공고가 나오면/.test(formDocLine(planFormOf(app('2027년 초기창업패키지')), app('2027년 초기창업패키지'))) && /^2027년 .*에서 확인했어요$/.test(formDocLine(planFormOf(app('로봇활용 제조혁신 지원사업')), app('로봇활용 제조혁신 지원사업'))) && /이 사업의 공고가 나오면/.test(formDocLine(planFormOf(app('창업성장기술개발사업')), app('창업성장기술개발사업'))))
  check('PL3e 글 끝 — 평가지표예요 · 평가항목이에요 · 평가 기준이에요 · 지표(안)이에요', ALL_PLAN_FORMS.filter((f) => f.lastYear).every((f) => !/[목준안]\)?예요/.test(formDocLine(f, app(''))) && !/지표이에요/.test(formDocLine(f, app('')))), ALL_PLAN_FORMS.filter((f) => f.lastYear).map((f) => formDocLine(f, app(''))))
  check('PL4 직접 쓰고 직접 내야 하는 까닭 — 공고에 적힌 만큼만', /처벌될 수 있어요/.test(selfRuleOf(planFormByKey('again')!).text) && !/처벌/.test(selfRuleOf(planFormByKey('startup')!).text) && ALL_PLAN_FORMS.every((f) => selfRuleOf(f).doc))

  const rec = mk({ companyName: '한솔테크(주)', representativeName: '김한솔', establishedAt: '2022-05-10', employeeCount: '18명', businessItem: '정밀 부품', factValues: { revenue: '5200000000' }, factMeta: { revenue: { source: 'doc', status: 'confirmed', asOf: '2025', confirmedAt: '', updatedAt: '' } } })
  const a = app('2027년 초기창업패키지')
  const kit = planKit(rec, a, EMPTY_PLAN, T)
  const msg = planAskMessage(rec, a, kit)
  check('PL5 여쭐 문구 — 부르는 말 · 사업 이름 · 직접 쓰신다는 까닭 · 번호 차례', msg.startsWith('안녕하세요, 김한솔 대표님.') && msg.includes("'2027년 초기창업패키지' 신청서는 대표님께서 직접 쓰셔야 하는 글이라") && kit.open.every((q, i) => msg.includes(`${i + 1}. ${q.q}`)) && kit.asked === kit.open.length, msg)
  check('PL5b 문구에 선정 · 금액 약속 · 화면 말 · AI 0', !/선정되|받을 수 있|AI|눌러|★|모듈/.test(msg))
  check('PL6 우리 기록 — 업력 · 매출(몇 년 것) · 직원 수를 그 항목에', kit.items[0].known.some((f) => f.value === '2022-05-10(만 4년)') && kit.items[2].known.some((f) => f.label === '매출' && f.value === '52억원(2025년)') && kit.items[3].known.some((f) => f.value === '18명'), kit.items.map((i) => i.known))
  const bare = planKit(mk({ companyName: '빈칸상사' }), a, EMPTY_PLAN, T)
  check('PL6b 적힌 것이 없으면 지어내지 않는다', bare.items.every((i) => i.known.length === 0) && planAskMessage(mk({ companyName: '빈칸상사' }), a, bare).startsWith('안녕하세요, 대표님.'))

  const asks = kit.open.map((q) => ({ key: q.id, text: q.q }))
  const reply = splitReply('안녕하세요\n1. 납품하던 공장에서 불량 때문에 밤새 고치는 걸 보고요\n2. 손으로 검사합니다. 하루 4시간\n3) 시제품까지', asks)
  check('PL7 답장의 번호 → 그 물음의 답', reply.picks.filter((p) => p.answer).map((p) => p.key).join() === 'why-start,why-now,do-now', reply)
  const half = normalizePlan({ answers: { 'why-start': '불량 때문에', 'do-now': '시제품까지', bad_key: 'x', 'grow-diff': '   ' }, draft: 3, sent: ['why-start', 5], sentOn: '어제' })
  const kit2 = planKit(rec, a, half, T)
  check('PL8 저장된 것 읽기 — 모르는 열쇠 · 빈 답 · 이상한 값은 버린다', Object.keys(half.answers).join() === 'do-now,why-start' && half.draft === '' && half.sent.join() === 'why-start' && half.sentOn === '' && kit2.done === 2)
  const notes = planNotes(rec, a, kit2, half)
  check('PL9 모은 한 장 — 항목 · 심사에서 보는 것 · 대표님 말씀 그대로 · 없는 것은 (아직)', notes.includes('■ 문제인식') && notes.includes('→ 불량 때문에') && notes.includes('→ (아직)') && notes.includes('확인된 숫자: 매출 52억원(2025년)') && /직접 쓰시고 직접 내셔야/.test(notes) && /2026년 초기창업패키지/.test(notes), notes)
  check('PL9b 여쭐 것은 답이 없는 것만', !planAskMessage(rec, a, kit2).includes(kit.open[0].q) && planAskMessage(rec, a, planKit(rec, a, normalizePlan({ answers: Object.fromEntries(kit.open.map((q) => [q.id, '네'])) }), T)) === '')

  const good =
    '저희는 정밀 부품을 만듭니다. 납품처에서 불량이 나면 하루 4시간씩 손으로 검사해야 하는 불편이 있어 개발을 시작했습니다. 사업기간 안에 시제품을 완성하고 9월에 출시할 계획입니다. 시장의 경쟁 제품보다 검사 시간이 3배 빠르고 2025년 매출은 52억원입니다. 대표는 20년 경력이고 직원은 18명입니다.'
  const form = kit.form
  const c0 = planCheck(good, rec, form, T)
  check('PL10 맞게 쓴 글에는 짚을 것이 없다', c0.length === 0, c0)
  const c1 = planCheck(good.replace('52억원', '80억원').replace('18명', '35명'), rec, form, T)
  check('PL11 기록과 다른 숫자 — 매출 · 직원 수', c1.filter((f) => f.kind === 'number').length === 2 && /글에는 80억원, 우리 기록에는 52억원\(2025년\)이에요/.test(c1.map((f) => f.text).join('\n')), c1)
  check('PL11b 다른 해 매출은 다르다고 하지 않는다', planCheck(good.replace('2025년 매출은 52억원', '2023년 매출은 31억원'), rec, form, T).every((f) => f.kind !== 'number'))
  check('PL11c 설립한 해', planCheck(`${good} 2019년 설립했습니다.`, rec, form, T).some((f) => f.kind === 'number' && /2019년/.test(f.text)))
  const c2 = planCheck(`${good} 주요 고객은 [직접 적기: 거래처]입니다. 국내 최초이며 100% 성공합니다.`, rec, form, T)
  check('PL12 안 채운 자리 · 근거가 있어야 하는 말', c2.some((f) => f.kind === 'blank') && c2.some((f) => f.kind === 'claim' && /국내 최초/.test(f.text)), c2)
  const c3 = planCheck('저희 회사는 좋은 회사이고 좋은 것을 좋은 마음으로 만들고 있으며 앞으로도 좋은 것을 만들겠습니다. 정말 좋습니다. 잘 부탁드립니다.', rec, form, T)
  check('PL13 빠진 항목을 공고의 이름으로 · 숫자가 없는 글', c3.filter((f) => f.kind === 'missing').length >= 4 && c3.some((f) => /'문제인식'/.test(f.text)), c3)
  const peers = [{ clientId: 'b', companyName: '다움에너지', draft: `${good.split('.')[1]}. 다른 이야기입니다.` }]
  const c4 = planCheck(good, rec, form, T, peers, [{ id: 'b', companyName: '다움에너지' }])
  check('PL14 다른 업체 글과 똑같은 문장 — 맨 위에', c4[0]?.kind === 'same' && /'다움에너지' 글과 똑같은 문장이 1개/.test(c4[0].text), c4)
  const c5 = planCheck(`${good} 다움에너지와 함께합니다.`, rec, form, T, [], [{ id: 'b', companyName: '다움에너지(주)' }, { id: rec.id, companyName: rec.companyName }])
  check('PL14b 다른 업체 이름이 섞인 글 · 우리 회사 이름은 아니다', c5.filter((f) => f.kind === 'name').length === 1 && /다움에너지/.test(c5[0].text), c5)
  const fix = planFixMessage(rec, a, [...c4, ...c5, ...c1])
  check('PL15 대표님께 알릴 글 — 다른 업체 이름 0 · 우리 기록이라는 말 0 · 번호', !/다움에너지|우리 기록/.test(fix) && /1\. 매출이 글에는 80억원/.test(fix) && /저희가 받은 자료에는 52억원/.test(fix), fix)
  check('PL15b 보낼 것이 없으면 빈 글 · 너무 짧은 글은 보지 않는다', planFixMessage(rec, a, c4) === '' && planCheck('짧은 글', rec, form, T).length === 0)
  const ask = planReviewAsk(a, kit)
  check('PL16 AI 에게는 대신 쓰지 말라고 · 선정 가능성 말하지 말라고', /대신 쓰거나 고쳐 쓰지 마/.test(ask) && /선정 가능성도 말하지 마/.test(ask) && /성장전략/.test(ask))

  // 고객 글 — 우리가 쓴다고 말하지 않는다
  const card = (key: string) => talkText(talkCard({ key, label: '지원사업', tone: 'good', detail: '', headline: '맞는 공고가 있어요', facts: [], missing: [] } as unknown as Insight)!)
  const talk = `${card('grants')}\n${card('policy-funding')}`
  check('PL17 말하기 대본 — 사업계획서는 대표님이 직접 · 대신 써 드린다고 하지 않는다 · 부당개입 조심', /대표님이 직접 쓰셔야 해요/.test(talk) && !/저희가 함께 써요|함께 준비해 드려요/.test(talk) && /제3자 부당개입/.test(talk))
  check('PL18 정책자금 서류 부탁 글도', /사업계획서는 대표님께서 직접 쓰시는 글이라/.test(policyApplyMessage({ representativeName: '', contactName: '', companyName: '미래상사' }, { items: [{ key: 'x', label: '재무제표', where: '' } as never], ours: ['사업계획서'] }, '')))
}
