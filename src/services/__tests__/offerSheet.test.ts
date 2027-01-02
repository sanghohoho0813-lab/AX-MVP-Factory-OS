/**
 * D-1012 제안서 한 장 — 들은 말 · 고를 이름 · 종이 글 · 저장(있던 제안 칸) · 계약 완료 창 · 반응 확인 할 일 · 말로 여는 길 · 구독 계정에만 보이는 안내.
 */
import { buildOfferDoc, cleanOffer, manText, offerChips, offerFeeOf, offerHeard, offerKakao, offerTotalText, savedOffer, savedOfferLine, toggleTerm, withOfferSheet, OFFER_LINES_MAX } from '../offerSheet'
import { contractCloseDraft, dropLostOptions, leftOptions, optionNoKey, withContractClose, withOption } from '../salesContract'
import { halfLines, wholeLines } from '../contractWork'
import { offerDidOf, offerFollowNames, offerFollowText } from '../pitchState'
import { withScenarioAnswer } from '../scenarioFit'
import { newDocRequest, withDocRequest } from '../docRequests'
import { normalizeClientOps } from '../clientOpsService'
import { planCommand } from '../command/router'
import { functionGuidesOf } from '../../content/functionGuide'
import { whatsNewFor } from '../../content/whatsNew'
import { brandForAi, normalizeBrand, BRAND_FIELDS } from '../brandProfile'
import type { ClientOpsRecord } from '../../types/clientOps'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log(`PASS  ${name}`)
  } else {
    failed++
    console.log(`FAIL  ${name}${detail === undefined ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 900)}`)
  }
}
const AT = '2026-12-28T03:00:00.000Z'
const TODAY = '2026-12-28'
const lead = (id: string, name: string, extra: Partial<ClientOpsRecord> = {}): ClientOpsRecord => normalizeClientOps({ id, companyName: name, status: 'lead', sales: { stage: 'm1done', interests: [], source: '', referrer: '' }, ...extra } as unknown as ClientOpsRecord)
const me = { line: '한빛컨설팅 박지원', phone: '010-1234-5678', intro: '제조업 자금 · 고용 상담 12년' }

const base = lead('c1', '한솔테크(주)')
const heardRec = withScenarioAnswer(withScenarioAnswer(withScenarioAnswer(base, 'hireYouth', 'yes'), 'loan', 'yes'), 'succession', 'no')

/* 들은 말 · 고를 이름 */
{
  const h = offerHeard({ ...heardRec, sales: { ...heardRec.sales!, concern: '대표님이 수수료에 민감함' } })
  check('H1 말씀하신 것 — 있다고 답한 것만(없다고 한 것은 빼고)', h.said.join() === '청년 채용 계획,가지급금', h)
  check('H2 내가 적은 고민은 따로(켜야 들어간다)', h.mine === '대표님이 수수료에 민감함' && !h.said.includes(h.mine))
  const chips = offerChips(heardRec, [heardRec], ['정책자금 대행', '법인설립'])
  check('H3 고를 이름 — 들은 것부터 · 내 업무 · 관심사 · 같은 이름 한 번', chips[0].name === '고용지원금' && chips[1].name === '가지급금' && chips[0].heard && chips.some((c) => c.name === '정책자금 대행') && new Set(chips.map((c) => c.name)).size === chips.length, chips.map((c) => c.name))
  check('H4 앞서 쓴 적 없으면 금액 · 하는 일은 비어 있다(지어내지 않는다)', chips.every((c) => c.fee === null && c.scope === ''))
}

/* 금액 글 */
check('F1 적은 금액 읽기 — 쉼표 · 빈칸 · 0 · 너무 큰 수', offerFeeOf('1,200') === 1200 && offerFeeOf('') === null && offerFeeOf('0') === null && offerFeeOf('99999999') === 1_000_000)
check('F2 만원 글 — 반올림하지 않는다', manText(350) === '350만원' && manText(12_350) === '1억 2,350만원' && manText(20_000) === '2억원')
check('F3 비용 조건 켜고 끄기 — 직접 적은 말은 그대로', toggleTerm('', '부가세 별도') === '부가세 별도' && toggleTerm('부가세 별도', '이 금액은 30일 동안 유효') === '부가세 별도 · 이 금액은 30일 동안 유효' && toggleTerm('부가세 별도 · 계약할 때 절반 · 마칠 때 절반 · 카드 안 됨', '계약할 때 절반 · 마칠 때 절반') === '부가세 별도 · 카드 안 됨' && toggleTerm('부가세 별도', '부가세 별도') === '')

/* 종이 */
const input = { heard: ['청년 채용 계획', ' 청년 채용  계획 '], terms: '부가세 별도', lines: [{ name: '고용지원금', scope: '대상 확인 · 신청 대행', fee: 150 }, { name: '고용 지원금', scope: '', fee: 1 }, { name: '가지급금', scope: '', fee: null }, { name: ' ', scope: 'x', fee: 3 }] }
{
  const c = cleanOffer(input)
  check('D1 다듬기 — 빈 이름 · 띄어쓰기만 다른 같은 이름은 뺀다', c.lines.map((l) => l.name).join() === '고용지원금,가지급금' && c.heard.length === 1, c)
  check('D2 한 장에 6가지까지', cleanOffer({ heard: [], terms: '', lines: Array.from({ length: 9 }, (_, i) => ({ name: `일${i}`, scope: '', fee: 10 })) }).lines.length === OFFER_LINES_MAX)
  const req = newDocRequest(heardRec, { id: 'r1', title: '상담 자료', text: '1. 사업자등록증\n2. 재무제표', today: TODAY, nowIso: AT, dueOn: '2027-01-08' })
  const d = buildOfferDoc(req ? withDocRequest(heardRec, req) : heardRec, input, TODAY, me)
  check('D7 요청해 둔 서류는 보내 주실 자료로 · 주시기로 한 날도', d.asks.length === 2 && d.asks.every((a) => a.by === '1/8'), d.asks)
  check('D3 합계 · 금액 협의 따로', d.total === 150 && d.open === 1 && offerTotalText(d) === '150만원 · 금액 협의 1건 별도' && offerTotalText({ total: 0, open: 2, each: [] }) === '금액 협의')
  const k = offerKakao(d)
  check('D4 카톡 글 — 항목 · 금액 · 조건 · 보낸 사람 · 약속하지 않는 한 줄', k.startsWith('[한솔테크(주)] 제안서') && k.includes('1. 고용지원금 — 대상 확인 · 신청 대행 (150만원)') && k.includes('2. 가지급금 (금액 협의)') && k.includes('비용 조건: 부가세 별도') && k.includes('미리 약속드리지 않습니다') && k.endsWith('한빛컨설팅 박지원\n010-1234-5678'), k)
  check('D5 고객에게 가는 글에 우리 말 0(모듈 · 판정 · 예상 · 가능성)', !/모듈|판정|예상|가능성|수수료|메모/.test(k), k)
  check('D6 보내 주실 자료 — 요청해 둔 것만', buildOfferDoc(heardRec, input, TODAY, me).asks.length === 0)
}

/* 저장 */
const saved = withOfferSheet(heardRec, input, AT)
{
  const p = saved.sales!.proposal!
  check('S1 있던 제안 칸에 — 이름 · 합계는 예전 모양 그대로 · 상태는 만든 것까지만', p.packages.join() === '고용지원금,가지급금' && p.feeManwon === 150 && p.status === '제안서 작성' && p.lines!.length === 2 && p.terms === '부가세 별도' && p.heard!.join() === '청년 채용 계획' && saved.sales!.expectedFee === 1_500_000, p)
  const back = normalizeClientOps(JSON.parse(JSON.stringify(saved))).sales!.proposal!
  check('S2 저장했다 다시 읽어도 그대로', (Object.keys({ ...p, ...back }) as (keyof typeof p)[]).every((k) => JSON.stringify(back[k]) === JSON.stringify(p[k])), [back, p])
  check('S3 바뀐 것이 없으면 기록 그대로(만든 날을 건드리지 않는다)', withOfferSheet(saved, input, '2026-12-30T03:00:00.000Z') === saved)
  const sent = { ...saved, sales: { ...saved.sales!, proposal: { ...p, status: '견적 전달' } } }
  check('S4 나간 제안을 내용 그대로 다시 저장해도 상태를 내리지 않는다', withOfferSheet(sent, input, AT) === sent)
  check('S5 내용을 고치면 다시 작성', withOfferSheet(sent, { ...input, terms: '' }, AT).sales!.proposal!.status === '제안서 작성')
  check('S6 빈 제안은 저장하지 않는다', withOfferSheet(heardRec, { heard: ['말'], terms: '', lines: [] }, AT) === heardRec)
  check('S7 한 줄 — 이름 · 금액 · 만든 날', savedOfferLine(saved) === '고용지원금 · 가지급금 · 150만원 · 12/28 만듦', savedOfferLine(saved))
  check('S8 상품표로 저장한 예전 제안은 제안서 한 장이 아니다', savedOffer(normalizeClientOps({ ...base, sales: { ...base.sales!, proposal: { packages: ['정관정비 패키지'], feeManwon: 150, status: '견적 전달', monthly: null, at: TODAY } } } as ClientOpsRecord)) === null)
  const other = { ...saved, id: 'other', companyName: '다움에너지', representativeName: '이서준', sales: { ...saved.sales!, proposal: { ...p, lines: [{ name: '연구소', scope: '다움에너지 공장 증설에 맞춘 설립', fee: 300 }, { name: '다움에너지 정관', scope: '', fee: 100 }] } } } as ClientOpsRecord
  const oc = offerChips(base, [base, other], [])
  check('S10 다른 업체 이름이 든 글은 이어 채우지 않는다(금액은 이어 채움)', oc.find((c) => c.name === '연구소')!.scope === '' && oc.find((c) => c.name === '연구소')!.fee === 300 && !oc.some((c) => c.name.includes('다움에너지')), oc.slice(0, 4))
  check('S11 서류로 0원이 확인된 가지급금은 말씀하신 것에 넣지 않는다', !offerHeard({ ...heardRec, taxProfile: { ...(heardRec.taxProfile ?? {}), loanBalance: '0원' } } as ClientOpsRecord).said.includes('가지급금') && offerHeard({ ...heardRec, taxProfile: { ...(heardRec.taxProfile ?? {}), loanBalance: '' } } as ClientOpsRecord).said.includes('가지급금'))
  const next = offerChips(base, [base, saved], [])
  const same = next.find((c) => c.name === '고용지원금')!
  check('S9 다음 업체에서 같은 이름이면 내가 앞서 쓴 하는 일 · 금액을 이어 채운다', same.fee === 150 && same.scope === '대상 확인 · 신청 대행', same)
}

/* 계약 완료 창 */
{
  const d = contractCloseDraft(saved, { today: TODAY })
  check('C1 계약 완료 창 — 제안서의 항목 · 금액 그대로(금액 협의는 빈칸)', JSON.stringify(d.lines) === JSON.stringify([{ label: '고용지원금', amount: 1_500_000 }, { label: '가지급금', amount: null }]), d.lines)
  const signed = withContractClose(saved, { ...d, lines: [{ label: '고용지원금', amount: 1_500_000 }, { label: '가지급금', amount: 2_000_000 }] }, AT)
  check('C2 계약하면 받을 돈 두 줄 · 계약 금액 350만원 · 제안은 계약 완료', signed.fees.length === 2 && signed.contract.cashAmount === 3_500_000 && signed.sales!.proposal!.status === '계약 완료' && savedOffer(signed) === null)
  check('C3 계약 뒤 다시 열면 끝난 제안의 금액을 또 넣지 않는다', contractCloseDraft(signed, { today: TODAY }).lines.every((l) => l.label !== '고용지원금'), contractCloseDraft(signed, { today: TODAY }).lines)
  const add = withOfferSheet(signed, { heard: [], terms: '', lines: [{ name: '고용지원금', scope: '', fee: 150 }, { name: '연구소', scope: '', fee: 300 }] }, '2027-02-01T03:00:00.000Z')
  const addDraft = contractCloseDraft(add, { today: '2027-02-01' })
  check('C4 추가 제안 — 앞 제안은 지난 것으로 남고 새 종이의 항목 · 합계 그대로(같은 이름의 일을 다시 맡겨도)', add.sales!.pastProposals!.length === 1 && addDraft.lines.map((l) => `${l.label}${l.amount}`).join() === '고용지원금1500000,연구소3000000' && !addDraft.skipped, addDraft)
  const twice = withContractClose(add, addDraft, '2027-02-01T03:00:00.000Z')
  check('C6 추가 계약 — 받을 돈은 따로(고용지원금 (2)) · 계약 금액은 더해짐', twice.fees.map((f) => f.label).join() === '고용지원금,가지급금,고용지원금 (2),연구소' && twice.contract.cashAmount === 8_000_000, [twice.fees.map((f) => f.label), twice.contract.cashAmount])
  check('C9 추가 계약을 두 번 눌러도 한 번', withContractClose(twice, addDraft, '2027-02-01T03:00:01.000Z').fees.length === 4)
  // 같은 이름으로 금액만 바꾼 추가 제안 — 계약했던 금액이 덮이지 않고, 새 금액이 계약 창에
  const more = withOfferSheet(signed, { heard: [], terms: '계약할 때 절반 · 마칠 때 절반', lines: [{ name: '고용지원금', scope: '', fee: 500 }, { name: '가지급금', scope: '', fee: 200 }] }, '2027-02-01T03:00:00.000Z')
  const md = contractCloseDraft(more, { today: '2027-02-01' })
  check('C10 같은 항목을 금액만 바꿔 다시 제안 — 계약했던 제안은 지난 것으로 · 계약 창에는 새 금액', more.sales!.pastProposals?.[0]?.status === '계약 완료' && md.whole?.map((l) => `${l.label}${l.amount}`).join() === '고용지원금5000000,가지급금2000000' && md.lines.reduce((n, l) => n + (l.amount ?? 0), 0) === 7_000_000, [more.sales!.pastProposals, md.lines])
  check('C11 추가 계약 알림 — 처음 계약일 그대로 · 나눠 받기로 한 조건 · 받을 날은 오늘부터', !!md.notes?.[0]?.includes('추가 계약') && !!md.notes?.[1]?.includes('계약금 · 잔금으로 나눠 두었어요') && md.dueFrom === '2027-02-01' && !contractCloseDraft(saved, { today: TODAY }).dueFrom, md)
  const sameAgain = withOfferSheet(signed, { heard: [], terms: '', lines: [{ name: '고용지원금', scope: '', fee: 150 }, { name: '가지급금', scope: '', fee: 200 }] }, '2027-02-01T03:00:00.000Z')
  check('C12 이듬해 같은 일 · 같은 금액으로 다시 계약해도 받을 돈이 들어간다', withContractClose(sameAgain, contractCloseDraft(sameAgain, { today: '2027-02-01' }), '2027-02-01T03:00:00.000Z').fees.length === 4)
  // 계약을 되돌려 '계약 전' 이 된 뒤 고쳐서 다시 계약 — 남아 있는 받을 돈을 또 넣지 않는다
  const undone = { ...signed, status: 'waiting' } as ClientOpsRecord
  const redo = withOfferSheet(undone, { heard: [], terms: '', lines: [{ name: '고용지원금', scope: '', fee: 150 }, { name: '가지급금', scope: '', fee: 200 }, { name: '취업규칙', scope: '', fee: 100 }] }, '2027-02-01T03:00:00.000Z')
  const redone = withContractClose(redo, contractCloseDraft(redo, { today: '2027-02-01' }), '2027-02-01T03:00:00.000Z')
  check('C13 계약을 되돌렸다 고쳐 다시 계약 — 같은 돈을 두 번 잡지 않는다', redone.fees.map((f) => f.label).join() === '고용지원금,가지급금,취업규칙', redone.fees.map((f) => f.label))
  // 상품표로 만든 제안(대표 · 팀장)은 예전 그대로 — 되돌렸다 다시 계약해도 같은 돈 한 줄
  const own = { ...base, status: 'waiting', fees: [{ id: 'f9', serviceKey: null, kind: 'deposit', label: '계약금', amount: 3_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '계약 완료에서' }], sales: { ...base.sales!, expectedFee: 3_000_000, proposal: { packages: ['정관정비', '벤처'], feeManwon: 300, status: '견적 전달', monthly: null, at: TODAY }, pastProposals: [{ packages: ['정관정비'], feeManwon: 300, status: '계약 완료', monthly: null, at: TODAY }] } } as ClientOpsRecord
  check('C14 대표 · 팀장의 상품표 제안은 예전 그대로(되돌렸다 다시 계약 — 한 줄)', [own, { ...own, status: 'active' } as ClientOpsRecord].every((r) => withContractClose(r, contractCloseDraft(r, { today: TODAY }), AT).fees.length === 1))
  check('C15 되돌린 계약을 금액만 바꿔 다시 — 앞서 넣은 받을 돈이 남아 있다고 알린다', (() => {
    const r = withOfferSheet(undone, { heard: [], terms: '', lines: [{ name: '고용지원금', scope: '', fee: 500 }] }, '2027-02-01T03:00:00.000Z')
    return !!contractCloseDraft(r, { today: '2027-02-01' }).notes?.[0]?.includes('고용지원금 1,500,000원')
  })())
  // 제안서 한 장이 생기기 전에 계약한 업체(지난 계약 제안 0) · 끝난 업체의 추가 계약
  const old = normalizeClientOps({ ...base, status: 'completed', contract: { ...base.contract, signedAt: '2025-01-10' } } as ClientOpsRecord)
  const oldAdd = withOfferSheet(old, { heard: [], terms: '', lines: [{ name: '연구소', scope: '', fee: 300 }] }, AT)
  const od = contractCloseDraft(oldAdd, { today: TODAY })
  const closed = withContractClose(oldAdd, { ...od, termYears: 1 }, AT)
  check('C16 예전에 계약한 업체의 추가 계약 — 받을 날은 오늘부터 · 1년이면 끝나는 날은 내년 · 계약일은 그대로 · 끝난 업체는 계약 중으로', od.dueFrom === TODAY && !!od.notes?.[0]?.includes('2025-01-10') && closed.contract.signedAt === '2025-01-10' && closed.contract.endsAt === '2027-12-27' && closed.contract.termFrom === TODAY && closed.status === 'active', [od, closed.contract, closed.status])
  // 계약 완료 창을 거치지 않고 받을 돈을 직접 적은 업체 — 같은 돈을 두 번 잡지 않는다
  const byHand = normalizeClientOps({ ...saved, status: 'active', fees: [{ id: 'f1', serviceKey: null, kind: 'deposit', label: '고용지원금', amount: 1_500_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '' }] } as ClientOpsRecord)
  const hd = contractCloseDraft(byHand, { today: TODAY })
  check('C7 이미 받을 돈에 있는 이름은 빼고 뺐다고 알린다', hd.lines.map((l) => l.label).join() === '가지급금' && hd.skipped?.join() === '고용지원금', hd)
  const all = contractCloseDraft({ ...byHand, fees: [...byHand.fees, { ...byHand.fees[0], id: 'f2', label: '가지급금' }] }, { today: TODAY })
  check('C8 다 들어 있으면 합계를 한 줄로 또 넣지 않는다', all.lines.length === 1 && all.lines[0].amount === null, all.lines)
  check('C5 상품표로 제안한 업체(대표 · 팀장)는 예전 그대로 — 예상 수임료 한 줄', contractCloseDraft(normalizeClientOps({ ...base, sales: { ...base.sales!, expectedFee: 5_000_000, proposal: { packages: ['정관정비 패키지'], feeManwon: 500, status: '견적 전달', monthly: null, at: TODAY } } } as ClientOpsRecord), { today: TODAY }).lines[0].label === '계약금')
}

/* D-1119 원하시면 더 해 드릴 일 */
{
  const won = (d: { lines: { amount: number | null }[] }) => d.lines.reduce((s, l) => s + (l.amount ?? 0), 0)
  const opt = { heard: [], terms: '', lines: [{ name: '고용지원금', scope: '', fee: 150 }, { name: '벤처인증', scope: '신청서 점검', fee: 200, opt: true as const }, { name: '월 자문', scope: '', fee: 30, monthly: true as const, opt: true as const }] }
  const r = withOfferSheet(base, opt, AT)
  const p = r.sales!.proposal!
  check('O1 제안 이름 · 합계는 꼭 해 드릴 일만', p.packages.join() === '고용지원금' && p.feeManwon === 150 && p.lines!.length === 3, p)
  const back = normalizeClientOps(JSON.parse(JSON.stringify(r))).sales!.proposal!
  check("O2 저장했다 다시 읽어도 '원하시면' 그대로", back.lines!.filter((l) => l.opt).map((l) => l.name).join() === '벤처인증,월 자문', back.lines)
  const d = buildOfferDoc(r, opt, TODAY, me)
  const k = offerKakao(d)
  check('O3 종이 · 카톡 글 — 따로 적고 합계에 안 들어 있다고 알린다', d.lines.length === 1 && d.extra.length === 2 && d.total === 150 && d.each.length === 0 && /원하시면 더 해 드릴 일 \(위 비용에는 들어 있지 않습니다\)\n- 벤처인증 — 신청서 점검 \(200만원\)\n- 월 자문 \(매달 30만원\)/.test(k), k)
  check('O4 한 줄 — 합계는 꼭 할 일만', savedOfferLine(r) === '고용지원금 · 150만원 · 원하시면 2가지 더 · 12/28 만듦', savedOfferLine(r))
  check("O5 모두 '원하시면' 이면 그냥 해 드릴 일로", cleanOffer({ ...opt, lines: opt.lines.map((l) => ({ ...l, opt: true as const })) }).lines.every((l) => !l.opt))
  // 계약 완료 창
  const c0 = contractCloseDraft(r, { today: TODAY })
  check('O6 계약 창 — 처음에는 꼭 할 일만 · 원하시면은 꺼진 채', c0.lines.length === 1 && won(c0) === 1_500_000 && c0.options?.map((o) => `${o.name}:${o.on}`).join() === '벤처인증:false,월 자문:false' && !(c0.works ?? []).some((w) => w.name === '벤처인증'), c0)
  const c1 = withOption(r, c0, '벤처인증')
  check('O7 켜면 받을 돈 · 시작할 업무에', won(c1) === 3_500_000 && !!c1.works?.some((w) => w.name === '벤처인증' && w.on && w.scope === '신청서 점검'), c1)
  check('O8 끄면 처음 그대로', JSON.stringify(withOption(r, c1, '벤처인증')) === JSON.stringify(c0), withOption(r, c1, '벤처인증'))
  const monthly = withOption(r, c0, '월 자문')
  check('O9 매달 받는 일은 매달 줄로(받는 날은 고르게)', monthly.lines[1].monthly?.day === null && monthly.lines[1].amount === 300_000, monthly.lines)
  const done = withContractClose(r, c1, AT)
  const dp = done.sales!.proposal!
  check("O10 계약하면 켠 일은 계약한 일 · 안 켠 일은 '원하시면' 으로 남는다", dp.packages.join() === '고용지원금,벤처인증' && dp.feeManwon === 350 && dp.lines!.filter((l) => l.opt).map((l) => l.name).join() === '월 자문' && done.fees.map((f) => f.label).join() === '고용지원금,벤처인증' && done.contract.cashAmount === 3_500_000, [dp, done.fees])
  check('O11 두 번 저장해도 한 번', JSON.stringify(withContractClose(done, c1, AT).fees.length) === '2')
  // 절반씩
  const half = withOfferSheet(base, { ...opt, terms: '계약할 때 절반 · 마칠 때 절반' }, AT)
  const h0 = contractCloseDraft(half, { today: TODAY })
  const h1 = withOption(half, h0, '벤처인증')
  check('O12 절반씩 나누는 계약 — 그 일도 절반씩 · 합계는 둘의 합', won(h1) === 3_500_000 && h1.lines.filter((l) => l.onDone).map((l) => l.work).join() === '고용지원금,벤처인증', h1.lines)
  check('O13 끄면 처음 그대로', JSON.stringify(withOption(half, h1, '벤처인증').lines) === JSON.stringify(h0.lines))
  const edited = { ...h1, whole: undefined }
  check('O14 나눈 뒤 줄을 고쳤어도 — 끄면 그 일의 몫만 빠진다', won(withOption(half, edited, '벤처인증')) === 1_500_000, withOption(half, edited, '벤처인증').lines)
  const late = withOption(half, { ...h0, whole: undefined }, '벤처인증')
  check('O15 줄을 고친 뒤 켜도 절반씩 두 줄 · 끄면 빠진다', won(late) === 3_500_000 && won(withOption(half, late, '벤처인증')) === 1_500_000, late.lines)
  // 같은 이름의 '원하시면' 이 둘 — 하나를 끄면 남은 것의 하는 일로(끈 일의 하는 일이 업무에 남지 않게)
  {
    const two = withOfferSheet(base, { heard: [], terms: '', lines: [{ name: '고용지원금', scope: '', fee: 100 }, { name: '벤처 인증', scope: '신청서 점검까지', fee: 200, opt: true as const }, { name: '벤처인증', scope: '현장 실사 동행까지', fee: 300, opt: true as const }] }, AT)
    const t0 = contractCloseDraft(two, { today: TODAY })
    const names = t0.options?.map((o) => o.name) ?? []
    if (names.length === 2) {
      const both = withOption(two, withOption(two, t0, names[0]), names[1])
      const left = withOption(two, both, names[0])
      check('O19 하나를 끄면 업무의 하는 일도 남은 것으로', left.works?.find((w) => w.opt)?.scope === '현장 실사 동행까지', left.works)
    }
  }
  // 독립 검토가 찾은 것 — 이름이 비슷해도 · 켠 뒤 줄을 어떻게 고쳤어도 끄면 그 일의 돈만 빠진다
  for (const [main, more] of [['벤처인증', '벤처인증 패키지'], ['SNS 운영', 'sns운영']] as const) {
    const near = withOfferSheet(base, { heard: [], terms: '', lines: [{ name: main, scope: '', fee: 300 }, { name: more, scope: '', fee: 100, opt: true as const }] }, AT)
    const n0 = contractCloseDraft(near, { today: TODAY })
    const n1 = withOption(near, n0, more)
    const n2 = withOption(near, n1, more)
    check(`O20 '${main}' · '${more}' — 켜면 더하고 끄면 꼭 할 일은 그대로`, won(n1) === 4_000_000 && won(n2) === 3_000_000 && n2.works?.length === 1 && n2.lines.length === 1, n2)
    const saved2 = withContractClose(near, n1, AT).sales!.proposal!
    check(`O21 '${more}' 를 켜고 계약 — 계약한 일이 된다`, saved2.feeManwon === 400 && !saved2.lines!.some((l) => l.opt), saved2)
  }
  {
    // 이름이 비슷한 '원하시면' 둘을 켰다 하나를 끄면 — 남은 일의 업무는 그대로 · 잔금에도 걸린 업무가 남는다
    const two = withOfferSheet(base, { heard: [], terms: '계약할 때 절반 · 마칠 때 절반', lines: [{ name: '고용지원금', scope: '', fee: 100 }, { name: '벤처인증', scope: '', fee: 300, opt: true as const }, { name: '벤처인증 패키지', scope: '', fee: 500, opt: true as const }] }, AT)
    const on = withOption(two, withOption(two, contractCloseDraft(two, { today: TODAY }), '벤처인증'), '벤처인증 패키지')
    const left = withOption(two, on, '벤처인증')
    check('O29 하나를 꺼도 남은 일의 업무는 시작할 업무에', won(left) === 6_000_000 && left.works?.filter((w) => w.on).length === 2 && left.works?.some((w) => w.opt === '벤처인증 패키지') === true, left.works)
    const none = withOption(two, left, '벤처인증 패키지')
    check('O30 둘 다 끄면 업무도 빠진다', won(none) === 1_000_000 && none.works?.length === 1, none.works)
    // 깎은 금액으로 적어 둔 예상 수임료 — 켠 일만큼만 더한다
    const cut = { ...two, sales: { ...two.sales!, expectedFee: 800_000 } }
    const c9 = withContractClose(cut, withOption(cut, contractCloseDraft(cut, { today: TODAY }), '벤처인증'), AT)
    check('O31 예상 수임료는 적어 둔 금액에 켠 일만큼', c9.sales!.expectedFee === 3_800_000, c9.sales!.expectedFee)
  }
  {
    type D = typeof h1
    const fix = (d: D, fn: (l: D['lines'][number]) => D['lines'][number] | null): D => dropLostOptions({ ...d, whole: undefined, lines: d.lines.flatMap((l) => fn({ ...l }) ?? []) })
    const pair = withOfferSheet(base, { heard: [], terms: '계약할 때 절반 · 마칠 때 절반', lines: [{ name: '벤처인증', scope: '', fee: 300 }, { name: '교육', scope: '', fee: 100, opt: true as const }] }, AT)
    const p0 = contractCloseDraft(pair, { today: TODAY })
    const p1 = withOption(pair, p0, '교육')
    const off = (d: D) => won(withOption(pair, d, '교육'))
    check('O22 켜면 그 일의 계약금 · 잔금이 따로', won(p1) === 4_000_000 && p1.lines.filter((l) => l.opt === '교육').length === 2, p1.lines)
    for (const amount of [300_000, 1_000_000, null]) check(`O23 켠 일의 잔금을 ${amount} 으로 고친 뒤 끄면 300만`, off(fix(p1, (l) => (l.opt && l.onDone ? { ...l, amount } : l))) === 3_000_000)
    check('O24 줄 이름을 고친 뒤 끄면 300만', off(fix(p1, (l) => ({ ...l, label: l.opt ? '직원 교육' : '착수금' }))) === 3_000_000)
    check('O25 켠 일의 잔금만 뺀 뒤 끄면 300만', off(fix(p1, (l) => (l.opt && l.onDone ? null : l))) === 3_000_000)
    const gone = fix(p1, (l) => (l.opt ? null : l))
    check('O26 그 일의 줄을 모두 빼면 칩도 꺼진다 · 업무도 시작하지 않는다', gone.options?.every((o) => !o.on) === true && !gone.works?.some((w) => w.name === '교육'), gone)
    const kept = withContractClose(pair, gone, AT)
    check('O27 그렇게 저장하면 그 일은 원하시면으로 남고 합계는 300만', kept.sales!.proposal!.feeManwon === 300 && kept.sales!.proposal!.lines!.some((l) => l.opt && l.name === '교육') && kept.fees.reduce((x, f) => x + (f.amount ?? 0), 0) === 3_000_000, kept.fees)
    const once = { ...fix(p1, (l) => (!l.opt && l.onDone ? { ...l, amount: 1_400_000 } : l)), half: false }
    const whole = { ...once, lines: wholeLines(once.lines) }
    check('O28 잔금을 고치고 [계약하고 한 번에] 로 바꾼 뒤 끄면 290만', won(whole) === 3_900_000 && off(whole) === 2_900_000, whole.lines)
    const back = { ...whole, half: true, lines: halfLines(whole.lines) }
    check('O29 다시 절반으로 나눠도 그 일의 줄은 따로', off(back) === 2_900_000 && won(back) === 3_900_000, back.lines)
  }
  {
    const one = withOfferSheet(base, { heard: [], terms: '', lines: [{ name: '벤처인증', scope: '', fee: 300 }, { name: '교육', scope: '', fee: 100, opt: true as const }] }, AT)
    const d1 = withOption(one, contractCloseDraft(one, { today: TODAY }), '교육')
    const renamed = { ...d1, lines: d1.lines.map((l) => (l.opt ? { ...l, label: '직원 교육' } : l)) }
    check('O30 이름을 바꾼 뒤 끄고 다시 켜도 한 번만', won(withOption(one, renamed, '교육')) === 3_000_000 && won(withOption(one, withOption(one, renamed, '교육'), '교육')) === 4_000_000)
    const empty = withOption(one, { ...d1, options: d1.options?.map((o) => ({ ...o, on: false })), lines: [{ label: '계약금', amount: null }] }, '교육')
    check('O31 빈 계약금 줄은 같이 저장되지 않는다', empty.lines.length === 1 && empty.lines[0].label === '교육', empty.lines)
    const signed1 = withContractClose(one, d1, AT)
    check('O32 예상 수임료도 켠 만큼', signed1.sales!.expectedFee === 4_000_000, signed1.sales!.expectedFee)
    check('O33 받을 돈에 꼬리표가 새지 않는다', signed1.fees.every((f) => !('opt' in f)))
    const left = withContractClose(one, contractCloseDraft(one, { today: TODAY }), AT)
    const on = (day: string, r: ClientOpsRecord = { ...left, status: 'active' } as ClientOpsRecord) => leftOptions(r, day).map((x) => x.name).join()
    check('O34 안 하신 일은 한 달 뒤부터 반년까지만 여쭌다', on('2027-02-10') === '교육' && on('2027-08-10') === '' , [on('2027-02-10'), on('2027-08-10')])
    const no = { ...left, status: 'active', decided: { [optionNoKey(left.sales!.proposal!.at, '교육')]: { a: 'no', at: AT } } } as unknown as ClientOpsRecord
    check("O35 '안 하신대요' 를 누르면 더 여쭙지 않는다", on('2027-02-10', no) === '')
  }
  {
    const rows = [{ key: 'rh:news', on: '매달', text: '매달 진행 상황을 알려 드립니다' }, { key: 'd', on: '2027-03-31', text: '정기 주주총회' }]
    const lines = (opt: boolean) => [{ name: '벤처인증', scope: '', fee: 300 }, { name: '경영자문', scope: '', fee: 30, monthly: true as const, ...(opt ? { opt: true as const } : {}) }]
    check('O36 종이에 안 나간 약속은 저장하지 않는다', cleanOffer({ heard: [], terms: '', year: rows, lines: lines(true) }).year?.map((x) => x.key).join() === 'd' && cleanOffer({ heard: [], terms: '', year: rows, lines: lines(false) }).year?.length === 2, cleanOffer({ heard: [], terms: '', year: rows, lines: lines(true) }).year)
  }
  check('O15b 절반 나누기는 예전 그대로', halfLines([{ label: 'A', amount: 1_000_000 }]).length === 2)
  // 한 달 뒤 만날 때 다시 여쭌다
  const signed = { ...done, status: 'active' } as ClientOpsRecord
  check('O16 계약 직후에는 다시 여쭙지 않는다', leftOptions(signed, '2027-01-15').length === 0)
  check('O17 한 달 뒤에는 안 하신 일만', leftOptions(signed, '2027-02-10').map((x) => x.name).join() === '월 자문', leftOptions(signed, '2027-02-10'))
  check('O18 계약 전 업체에는 없다', leftOptions(r, '2027-02-10').length === 0)
  const again = withOfferSheet(signed, { heard: [], terms: '', lines: [{ name: '월 자문', scope: '', fee: 30, monthly: true as const }] }, '2027-02-01T03:00:00.000Z')
  check('O19 이미 다시 제안한 일은 뺀다', leftOptions(again, '2027-02-10').length === 0)
}

/* 반응 확인 */
{
  const t = offerFollowText(saved.sales!.proposal!.packages)
  check('R1 3일 뒤 할 일 글 — 이름만(금액 0)', t === '영업 제안 반응 확인 — 제안: 고용지원금 · 가지급금' && offerFollowNames(t).join() === '고용지원금 · 가지급금', t)
  check('R2 반응 창의 한 일 — 만든 것까지만(드렸다고 하지 않는다)', offerDidOf({ at: '2026-12-28', status: '제안서 작성' }, '2026-12-31') === '제안서(12/28 만듦)', offerDidOf({ at: '2026-12-28', status: '제안서 작성' }, '2026-12-31'))
}

/* 말 · 안내 · 내 정보 */
{
  const ctx = { clients: [{ id: 'c1', companyName: '한솔테크(주)' }], today: TODAY }
  const b = planCommand('한솔테크 제안서 만들어 줘', { ...ctx, basic: true } as never) as { kind: string; path?: string } | null
  const o = planCommand('한솔테크 제안서 만들어 줘', ctx as never) as { kind: string; path?: string } | null
  check('V1 말로 — 구독 계정은 제안서 창 · 대표는 상품 · 제안 그대로', b?.path === '/ops/clients/c1?offer=1' && !!o?.path?.startsWith('/sales/proposal?client=c1'), [b, o])
  const c = planCommand('한솔테크 상품 제안 열어 줘', { ...ctx, basic: true } as never) as { kind: string; path?: string } | null
  check('V2 구독 계정에 닫힌 상품 · 제안은 그대로 닫힘', !c?.path?.startsWith('/sales/proposal') && !c?.path?.includes('offer=1'), c)
  check('G1 안내 글 — 구독 계정에만', functionGuidesOf('sales', { pilot: true, basic: true }).some((x) => x.key === 'fn-offer-sheet') && !functionGuidesOf('sales').some((x) => x.key === 'fn-offer-sheet') && !functionGuidesOf('sales', { pilot: true }).some((x) => x.key === 'fn-offer-sheet'))
  // '새로 생긴 것' 은 열 줄까지만 두고 오래된 것부터 내린다 — 내려간 뒤에도 '구독 계정에만 있는 줄' 이 다른 계정에 새지 않는지만 본다
  check('G2 새로 생긴 것 — 구독 계정에만', !whatsNewFor({ marketingOpen: true, basic: false }).some((x) => x.id === 'offer-sheet' || x.basicOnly))
  const brand = normalizeBrand({ name: '박지원', phone: '010-1234-5678' })
  check('B1 연락처는 저장하되 AI 에 보내지 않는다', brand.phone === '010-1234-5678' && !('phone' in brandForAi(brand)) && !!BRAND_FIELDS.find((f) => f.key === 'phone')?.local)
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
