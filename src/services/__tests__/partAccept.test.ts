/** D-1038 링크로 받은 서류가 정말 부탁한 서류인가 · 쓰던 글 지키기 / D-1039 일부만 받은 돈 */
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import type { UploadedFile } from '../uploadLink'
const { acceptNote, joinUploads, placeReadFile, placementForUpload } = await import('../uploadLinkAccept')
const { normalizeClientOps, createClient, editClient } = await import('../clientOpsService')
const { withUploadSummary } = await import('../docAutoAnalyze')
const { newDocRequest, requestProgress, sameOpenRequest, withDocRequest, linkDocGot, docInHand } = await import('../docRequests')
const { amountSay, canSplit, undoPartialFee, withPartialFee } = await import('../partialFee')
const { feeAskResult, feePickResult, matchFees, PART_ACTION } = await import('../command/feeCommand')
const { receivePayments, undoReceive } = await import('../duePayments')
const { DEFAULT_SETTINGS } = await import('../finance/financeCore')
const { matchIns, readBank } = await import('../bankStatement')
const { pickOpen } = await import('../../pages/marketing/openSaved')
const { leftAs, leftQuiet, leftToast, leftWorkOf } = await import('../leftClient')
const { buildDecisions, undoDecision, withDecisionAnswer } = await import('../decisions')
const { outboundNotices } = await import('../outbound')
const { withSalesStage } = await import('../salesPipeline')
const { addRoute, hasRoute, ownReply, replyHasRoute, spokenEnding, withFrom } = await import('../marketing/endingUse')
const { monthSummary } = await import('../finance/financeCore')
const { moneyResult } = await import('../command/askCommand')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 900))
  }
}

/* ── 1. 링크로 받은 서류 ── */
const TAX = '납 세 증 명 서\n상호(법인명) : (주)한솔정밀\n사업자등록번호 : 123-81-23455\n발급일 : 2026년 12월 28일\n유효기간 : 2027년 1월 27일\n국세징수법 제107조에 따라 체납액이 없음을 증명합니다'
const FIN = '표준재무제표증명\n상호 : (주)한솔정밀\n사업자등록번호 : 123-81-23455\n사업연도 : 2025.01.01 ~ 2025.12.31\n재무상태표 자산총계 1,200,000,000\n손익계산서 매출액 2,400,000,000'
const LOCAL = '지방세 납세증명서\n상호 : (주)한솔정밀\n발급일 : 2026년 12월 28일\n지방세징수법에 따라 체납액이 없음을 증명합니다'
const base = (over: Partial<ClientOpsRecord> = {}) => normalizeClientOps({ id: 'c1', workspaceId: 'w', companyName: '(주)한솔정밀', contactName: '김대표', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...over } as never)
const file = (docKey: string, docLabel: string, fileName: string, id = 'f1'): UploadedFile => ({ id, docKey, docLabel, fileName, fileSize: 1200, contentType: 'application/pdf', storagePath: `w/c1/upload-link/l/${id}.pdf`, uploadedAt: '2026-12-30T01:00:00Z' }) as UploadedFile
const r0 = base()

const p1 = placementForUpload(r0, file('financialStatements', '최근 3개년 재무제표', '재무제표2025.pdf'), { text: TAX }, 'financialStatements')
check('재무제표 칸에 올라온 납세증명서 → 납세증명서로(고객이 고른 칸은 기억)', p1.label === '납세증명서' && !!p1.askedAs && /재무제표/.test(p1.askedAs), p1)
const p2 = placementForUpload(r0, file('financialStatements', '최근 3개년 재무제표', 'IMG_01.jpg'), { text: FIN }, 'financialStatements')
check('이름이 조금 다른 같은 서류(표준재무제표증명)는 고객이 고른 칸 그대로', p2.kind === 'existing' && p2.key === 'financialStatements' && !p2.askedAs, p2)
const p3 = placementForUpload(r0, file('financialStatements', '최근 3개년 재무제표', 'IMG_01.jpg'), { text: '' }, 'financialStatements')
check('글자를 못 읽은 사진은 고객이 고른 칸', p3.kind === 'existing' && p3.key === 'financialStatements' && p3.sure, p3)
const p4 = placementForUpload(r0, file('businessRegistration', '사업자등록증', 'a.pdf'), { text: '우리 회사 이야기\n대표 인사말 …' }, 'businessRegistration')
check('처음 보는 제목이면 고객이 고른 칸을 믿는다', p4.kind === 'existing' && p4.key === 'businessRegistration' && !p4.askedAs, p4)
const withTax = base({ customDocuments: [{ key: 'customdoc_tax', label: '납세증명서(국세)', validMonths: 1 }] } as never)
const p5 = placementForUpload(withTax, file('customdoc_tax', '납세증명서(국세)', 'a.pdf'), { text: LOCAL }, 'customdoc_tax')
check('국세 납세증명서 칸에 지방세 납세증명서 → 다른 서류', !!p5.askedAs && /지방세/.test(p5.label), p5)
const p6 = placementForUpload(withTax, file('customdoc_tax', '납세증명서(국세)', 'a.pdf'), { text: TAX }, 'customdoc_tax')
check('이름만 다른 국세 납세증명서는 그 칸', p6.kind === 'existing' && p6.key === 'customdoc_tax', p6)
const p7 = placementForUpload(r0, file('financialStatements', '최근 3개년 재무제표', 'a.pdf'), { text: TAX }, 'corporateRegistry')
check('컨설턴트가 직접 바꿔 고른 칸은 그대로 · 다른 서류의 날짜는 옮기지 않는다', p7.kind === 'existing' && p7.key === 'corporateRegistry' && !p7.validUntil && !p7.issuedAt, p7)

const req = newDocRequest(r0, { id: 'q1', title: '서류 요청', text: '1. 사업자등록증\n2. 최근 3개년 재무제표', today: '2026-12-29', nowIso: '2026-12-29T01:00:00Z' })!
const asked = withDocRequest(r0, req)
const a1 = await placeReadFile(asked, file('financialStatements', '최근 3개년 재무제표', '재무제표2025.pdf'), { text: TAX, method: 'pdf' as never }, 'financialStatements')
check('잘못 올린 서류로 요청이 끝나지 않는다 — 재무제표는 아직 못 받음', !a1.record.documents.financialStatements?.received && requestProgress(a1.record, a1.record.docRequests![0], '2026-12-30').got === 0 && a1.label === '납세증명서' && a1.askedAs !== '', { label: a1.label, fin: a1.record.documents.financialStatements })
check('넣은 뒤 한 줄 — 무엇이 올라왔고 무엇을 아직 못 받았는지', /납세증명서/.test(acceptNote([a1])) && /아직 못 받은 것으로/.test(acceptNote([a1])) && !/은\(는\)/.test(acceptNote([a1])), acceptNote([a1]))
check('서류에 까닭 메모', /고객이 '.*재무제표.*' 칸에 올렸지만/.test(a1.record.documents[a1.key]?.note ?? ''), a1.record.documents[a1.key])

const own = base({ businessNumber: '123-81-23455' })
const OTHER = '사 업 자 등 록 증\n(법인사업자)\n등록번호 : 220-81-62517\n법인명(단체명) : 주식회사 다른상사\n대표자 : 박다른\n개업연월일 : 2015년 03월 02일\n사업장 소재지 : 서울특별시 강남구 테헤란로 1'
const a2 = await placeReadFile(own, file('businessRegistration', '사업자등록증', '다른회사_사업자등록증.pdf'), { text: OTHER, method: 'pdf' as never }, 'businessRegistration')
check('다른 회사 사업자등록증은 사업자등록증 칸에 넣지 않는다 — 확인 필요 칸 · 까닭', a2.foreign && !a2.record.documents.businessRegistration?.received && /다른 회사/.test(a2.label) && /220-81-62517/.test(a2.record.documents[a2.key]?.note ?? ''), { l: a2.label, n: a2.record.documents[a2.key]?.note })
check('다른 회사 서류로 회사 정보가 채워지지 않는다', a2.record.representativeName === own.representativeName && a2.entered === 0, a2.record.representativeName)
check('다른 회사 서류 한 줄', /다른 회사 서류 같은 것 1개/.test(acceptNote([a2])), acceptNote([a2]))

const BUNDLE = `${TAX}\f${FIN}`
const a3 = await placeReadFile(asked, file('financialStatements', '최근 3개년 재무제표', '묶음.pdf'), { text: BUNDLE, method: 'pdf' as never }, 'financialStatements')
check('한 파일에 여러 서류 — 고객이 고른 칸에 파일 · 함께 든 서류도 받음', !!a3.record.documents.financialStatements?.received && a3.record.documents.financialStatements?.storagePath !== '' && !a3.askedAs && a3.summary.placed?.length === 2, a3.summary.placed)
const logged = withUploadSummary(a3.record, joinUploads([a3.summary, a1.summary]), 'up_1')
check("받은 서류가 '서류 올리기 기록' 에 남는다(이번 달 받은 서류 · 회신 부탁이 읽는다)", logged.docUploads?.length === 1 && logged.docUploads[0].files === 2 && logged.docUploads[0].placed.length === 3, logged.docUploads)

/* ── 2. 받은 서류를 또 부탁하지 않기 ── */
const got = normalizeClientOps({ ...asked, documents: { ...asked.documents, businessRegistration: { received: true, issuedAt: '', note: '', fileName: 'a.pdf', storagePath: 'w/a.pdf', uploadedAt: '2026-12-30T02:00:00Z' } } } as never)
check('링크를 만든 뒤 받은 서류는 받은 것으로 · 그 전에 있던 서류를 다시 부탁한 것은 부탁할 것으로', linkDocGot(got, { createdAt: '2026-12-29T00:00:00Z' }, 'businessRegistration', '2026-12-30') && !linkDocGot(got, { createdAt: '2026-12-30T05:00:00Z' }, 'businessRegistration', '2026-12-30') && docInHand(got, 'businessRegistration', '2026-12-30') && !docInHand(got, 'financialStatements', '2026-12-30'))
check('남은 것만 다시 부탁하는 문구도 같은 요청', sameOpenRequest(got, ['최근 3개년 재무제표'])?.id === 'q1' && sameOpenRequest(got, ['최근 3개년 재무제표', '사업자등록증'])?.id === 'q1' && sameOpenRequest(got, ['법인등기부등본']) === null)

/* ── 3. 일부만 받은 돈 ── */
const fee = (id: string, label: string, amount: number | null, dueDate: string, over: Partial<FeeItem> = {}): FeeItem => ({ id, serviceKey: null, kind: 'deposit', label, amount, agentFee: null, agentName: '', agentPaidAt: null, dueDate, receivedAt: null, note: '', ...over }) as FeeItem
const T = '2026-12-30'
const money = base({ fees: [fee('d1', '계약금', 1_000_000, '2026-12-28', { agentFee: 100_000, agentName: '이영업' }), fee('z1', '잔금', 3_000_000, '2027-02-01')] } as never)
const s1 = withPartialFee(money, 'd1', 300_000, T)!
const [d1, rest] = s1.record.fees
check('받은 만큼만 입금 · 나머지는 받을 돈으로 · 합계 그대로 · 받을 날 이어짐', d1.receivedAt === T && d1.amount === 300_000 && rest.amount === 700_000 && !rest.receivedAt && rest.dueDate === '2026-12-28' && rest.label === '계약금 (나머지)' && s1.record.fees.length === 3 && s1.record.fees.reduce((n, f) => n + (f.amount ?? 0), 0) === 4_000_000, s1.record.fees)
check('영업자 몫도 같은 비율 · 합 그대로', d1.agentFee === 30_000 && rest.agentFee === 70_000, [d1.agentFee, rest.agentFee])
check('활동 기록에 받은 금액으로', /300,000원/.test(s1.record.activity[0]?.text ?? JSON.stringify(s1.record.activity[0] ?? '')), s1.record.activity[0])
const s2 = withPartialFee(s1.record, s1.restId, 200_000, T, '2027-01-15')!
check('나머지를 또 일부만 — 이름이 겹겹이 붙지 않고 새 받을 날', s2.record.fees.map((f) => f.label).join('|') === '계약금 (일부)|계약금 (일부)|계약금 (나머지)|잔금' && s2.record.fees[2].amount === 500_000 && s2.record.fees[2].dueDate === '2027-01-15' && new Set(s2.record.fees.map((f) => f.id)).size === 4, s2.record.fees.map((f) => [f.id, f.label, f.amount]))
check('전부 · 더 많이 · 0 · 이미 받은 돈 · 금액 미정은 나누지 않는다', !canSplit(money.fees[0], 1_000_000) && !canSplit(money.fees[0], 1_200_000) && !canSplit(money.fees[0], 0) && withPartialFee(s1.record, 'd1', 100_000, T) === null && !canSplit(fee('x', '성공보수', null, ''), 10))
const u1 = undoPartialFee(s1.record, money.fees[0], s1.restId)!
check('되돌리면 처음 그대로 한 줄', u1.fees.length === 2 && u1.fees[0].amount === 1_000_000 && u1.fees[0].label === '계약금' && !u1.fees[0].receivedAt && u1.fees[0].agentFee === 100_000, u1.fees[0])
check('그 사이 나머지를 받았으면 합치지 않는다', undoPartialFee({ ...s1.record, fees: s1.record.fees.map((f) => (f.id === s1.restId ? { ...f, receivedAt: T } : f)) }, money.fees[0], s1.restId) === null)
const month = base({ fees: [fee('m_x_202612', '자문료 12월분', 330_000, '2026-12-25', { monthly: 'mm1' }), fee('m_x_202701', '자문료 1월분', 330_000, '2027-01-25', { monthly: 'mm1' })] } as never)
const s3 = withPartialFee(month, 'm_x_202612', 100_000, T)!
check('매달 받는 돈의 일부 — 그 달은 받은 달로 남고 나머지는 묶음에서 빠진 한 줄', s3.record.fees[0].monthly === 'mm1' && !('monthly' in s3.record.fees[1]) && s3.record.fees[1].label === '자문료 12월분 (나머지)' && !/_\d{6}$/.test(s3.restId), s3.record.fees)
check('금액 견주기 — 같음 · 부가세 10% · 일부 · 더 많음 · 미정', amountSay({ amount: 1_000_000 }, 1_000_000) === 'same' && amountSay({ amount: 1_000_000 }, 1_100_000) === 'vat' && amountSay({ amount: 1_000_000 }, 300_000) === 'part' && amountSay({ amount: 1_000_000 }, 1_500_000) === 'over' && amountSay({ amount: null }, 300_000) === 'unknown' && amountSay({ amount: 1_000_000 }, null) === 'same')

const cmd = (amount: number | null, words = ['계약금']) => ({ clientId: 'c1', words, amount, sure: true, heard: '한솔정밀 계약금 입금 확인' })
const m1 = matchFees(cmd(300_000), money, T)
const ask = feeAskResult(cmd(300_000), money, m1.picked!, T)
check("'계약금 30만원만 들어왔어' — 바로 적지 않고 · 30만 원만 받은 것으로 단추 · 남는 돈을 알린다", !m1.exact && ask.actions?.length === 1 && ask.actions[0].id === `${PART_ACTION}d1` && /300,000원만/.test(ask.actions[0].label) && (ask.notes ?? []).some((n) => /700,000원/.test(n)), ask)
const over = feeAskResult(cmd(1_500_000), money, matchFees(cmd(1_500_000), money, T).picked!, T)
check('적어 둔 것보다 많으면 단추 없이 돈 탭으로', (over.actions ?? []).length === 0 && (over.notes ?? []).some((n) => /많아요/.test(n)), over)
const vat = feeAskResult(cmd(1_100_000), money, matchFees(cmd(1_100_000), money, T).picked!, T)
check('부가세를 더한 금액은 그 돈으로 · 그렇게 봤다고 알린다', vat.actions?.[0].id === 'd1' && (vat.notes ?? []).some((n) => /부가세 10%/.test(n)), vat)
const same = feeAskResult(cmd(1_000_000), money, money.fees[0], T)
check('금액이 같으면 예전 그대로', same.actions?.[0].id === 'd1' && same.rows.length === 1 && (same.notes ?? []).length === 1, same)
const pick = feePickResult(cmd(300_000, []), money, money.fees, T)
check('어느 돈인지 모르면 — 저마다 일부로 · 같은 금액이 없다고 알린다', pick.actions?.every((a) => a.id.startsWith(PART_ACTION)) === true && (pick.notes ?? []).some((n) => /같은 돈은 없어요/.test(n)), pick)

/* 통장 — 적게 들어온 입금 */
const row = readBank('거래일시\t입금액\t출금액\t내용\n2026-12-30 10:00\t300,000\t\t한솔정밀').rows
const bankIn = matchIns(row, { records: [{ ...money, status: 'active' } as ClientOpsRecord], subscriptions: [], expenses: [], incomes: [], settings: DEFAULT_SETTINGS, own: [], workspaceId: null })
check('통장 — 적어 둔 것보다 적게 들어오면 일부로 적을 수 있게(끈 채)', bankIn[0]?.kind === 'differ' && bankIn[0].options.length === 1 && bankIn[0].options[0].fees[0].part === true && bankIn[0].options[0].fees[0].amount === 300_000 && /700,000원/.test(bankIn[0].options[0].label), bankIn[0])
const live = await createClient(null, { companyName: '한솔정밀' } as never)
await editClient(null, live.id, (r) => ({ ...r, fees: money.fees }))
const done = await receivePayments(null, [{ clientId: live.id, clientName: '한솔정밀', feeId: 'd1', amount: 300_000, on: '2026-12-29', part: true }])
const after = done.records[0]
check('통장 일부 입금 저장 — 입금한 날 · 나머지 한 줄 · 합계는 들어온 금액', done.total === 300_000 && after.fees.length === 3 && after.fees[0].receivedAt === '2026-12-29' && after.fees[1].amount === 700_000, after.fees)
const twice = await receivePayments(null, [{ clientId: live.id, clientName: '한솔정밀', feeId: 'd1', amount: 300_000, on: '2026-12-29', part: true }])
check('두 번 눌러도 한 번', twice.already === 1 && twice.wrote.length === 0)
const [back] = await undoReceive(null, done)
check('통장 일부 입금 되돌리기 → 처음 한 줄 · 활동 기록도', back.fees.length === 2 && back.fees[0].amount === 1_000_000 && !back.fees[0].receivedAt && !back.activity.some((a) => a.type === 'fee_received'), back.fees)

/* ── 4. 쓰던 글 지키기 ── */
const no = () => false
const yes = () => true
const nx = { id: 'p1', text: '예전 글' }
check('쓰던 글이 없으면 그냥 연다', pickOpen({ draft: { text: ' ' }, draftSaved: null, next: nx, word: '글', ask: no }) === 'saved')
check('저장 안 한 글이 있으면 묻고 — 아니요면 아무것도 안 바뀜', pickOpen({ draft: { text: '새로 쓰던 글' }, draftSaved: null, next: nx, word: '글', ask: no }) === 'stay' && pickOpen({ draft: { text: '새로 쓰던 글' }, draftSaved: null, next: nx, word: '글', ask: yes }) === 'saved')
check('저장해 둔 그대로면 묻지 않는다', pickOpen({ draft: { id: 'p2', text: '글' }, draftSaved: '글', next: nx, word: '글', ask: no }) === 'saved')
check('같은 글을 고치던 중이면 고치던 것으로 이어서', pickOpen({ draft: { id: 'p1', text: '예전 글 고침' }, draftSaved: '예전 글', next: nx, word: '대본', ask: yes }) === 'draft')

/* ── 5. 떠난 고객 · 되돌린 계약 (D-1040) ── */
const signed = base({ status: 'active', contract: { signedAt: '2026-12-01' }, fees: [fee('p1', '계약금', 1_000_000, '2026-12-01', { receivedAt: '2026-12-01' }), fee('p2', '잔금', 3_000_000, '2026-12-20'), fee('p3', '자문료 1월분', 330_000, '2027-01-25')], docRequests: [{ ...req, sentAt: '2026-12-10', createdAt: '2026-12-10T01:00:00Z', todoId: 'todo-1' }] } as never)
const kinds = (r: ClientOpsRecord) => outboundNotices([r], T).map((n) => n.kind).sort().join()
check('일하는 고객은 예전 그대로 — 지난 돈 · 서류 다시 부탁', leftAs(signed) === null && /fee/.test(kinds(signed)) && /docs/.test(kinds(signed)), kinds(signed))
const undone = normalizeClientOps({ ...withSalesStage(signed, 'closing', '2026-12-29T02:00:00Z'), status: 'waiting' } as never)
check('계약 전으로 되돌리면 재촉 0 · 남은 돈은 그대로 있다', leftAs(undone) === 'undone' && !/fee|docs|reply/.test(kinds(undone)) && undone.fees.length === 3, kinds(undone))
const asks = (r: ClientOpsRecord) => buildDecisions(r, T, []).filter((d) => d.id.startsWith('left:'))
const q1 = asks(undone)[0]
check("'남은 받을 돈 3,330,000원 — 받지 않기로 했나요?' 한 번 · 입금 요청 문구는 묻지 않는다", asks(undone).length === 1 && /3,330,000원/.test(q1.title) && /잔금 3,000,000원/.test(q1.why) && !buildDecisions(undone, T, []).some((d) => d.id.startsWith('money:')), q1)
check('옮긴 바로 뒤 알림 한 줄', /남은 받을 돈 3,330,000원/.test(leftToast(undone)) && leftToast(signed) === '', leftToast(undone))
const yesR = withDecisionAnswer(undone, q1, 'yes', [], '2026-12-30T03:00:00Z')
check('[네] — 안 받은 돈만 빠지고 받은 돈은 그대로 · 서류 요청 끝 · 무엇을 뺐는지 활동 기록 · 다시 묻지 않음', yesR.fees.map((f) => f.id).join() === 'p1' && !!yesR.docRequests?.[0].closedAt && /받지 않기로 함 · 잔금 3,000,000원/.test(yesR.activity[0]?.text ?? '') && asks(yesR).length === 0, { f: yesR.fees, a: yesR.activity[0] })
const backR = undoDecision(yesR, undone, yesR, q1.id)
check('되돌리기 — 뺀 돈이 있던 자리에 그대로 · 서류 요청도', backR.fees.map((f) => f.id).join() === 'p1,p2,p3' && !backR.docRequests?.[0].closedAt && asks(backR).length === 1, backR.fees)
const noR = withDecisionAnswer(undone, q1, 'no', [], '2026-12-30T03:00:00Z')
check('[아니요, 받을 돈이에요] — 다시 묻지 않고 예전처럼 챙긴다', asks(noR).length === 0 && !leftQuiet(noR) && /fee/.test(kinds(noR)) && buildDecisions(noR, '2027-02-20', []).every((d) => !d.id.startsWith('left:')), kinds(noR))
const again = normalizeClientOps({ ...noR, ...withSalesStage(noR, 'lost', '2026-12-31T02:00:00Z') } as never)
check('그 뒤 이탈로 옮기면 새로 한 번 묻는다', leftAs(again) === 'lost' && leftQuiet(again) && asks(again).length === 1 && asks(again)[0].id !== q1.id)
const resumed = normalizeClientOps({ ...undone, status: 'active' } as never)
check('물은 뒤 다시 계약했으면 [네] 를 눌러도 돈을 빼지 않는다', withDecisionAnswer(resumed, q1, 'yes', [], '2026-12-30T03:00:00Z') === resumed)
const prospect = base({ status: 'waiting', contract: { signedAt: '2027-01-10' }, fees: [fee('x1', '진단비', 500_000, '2026-12-20')] } as never)
check('계약일을 미리 적어 둔 잠재고객은 멈춘 곳이 아니다', leftAs(prospect) === null && /fee/.test(kinds(prospect)), kinds(prospect))
const reasked = { ...undone, docRequests: [...(undone.docRequests ?? []), { ...req, id: 'q2', sentAt: '2026-12-30', createdAt: '2026-12-30T05:00:00Z' }] } as ClientOpsRecord
check('되돌린 뒤 새로 부탁한 서류는 예전처럼 챙긴다', /docs/.test(outboundNotices([reasked], '2027-01-05').map((n) => n.kind).join()) && leftWorkOf(reasked)?.requests.map((r) => r.id).join() === 'q1', outboundNotices([reasked], '2027-01-05').map((n) => n.title))

/* ── 6. 연락 받는 길 (D-1041) ── */
const ASK = '궁금하시면 편하게 물어보세요. 상담 신청은 여기로 → https://os.example.com/ask/0a1b2c3d4e5f'
check('짧은 글 — 본인 댓글이 비었으면 연락 받는 길(어디서 왔는지 표시) · 적어 둔 댓글은 덮지 않는다', ownReply('', ASK).endsWith('/ask/0a1b2c3d4e5f?from=threads') && ownReply('자료는 프로필에', ASK) === '자료는 프로필에')
check("'궁금한 점은 댓글로 남겨 주세요' 는 연락 받는 길이 아니다", !hasRoute('궁금한 점은 댓글로 남겨 주세요.') && ownReply('', '궁금한 점은 댓글로 남겨 주세요.') === '' && hasRoute('문의 010-1234-5678') && hasRoute('카톡으로 편하게 주세요'))
check('이미 들어 있으면 단추를 보이지 않고 · 없으면 뒤에 잇는다(두 번 눌러도 한 번)', !replyHasRoute('자료는 프로필에', ASK) && addRoute(addRoute('자료는 프로필에', ASK), ASK) === addRoute('자료는 프로필에', ASK) && addRoute('자료는 프로필에', ASK).startsWith('자료는 프로필에 궁금') && replyHasRoute('전화 01012345678', '문의 010-1234-5678'))
check('이미 표시가 붙은 주소는 바꿔 붙인다', withFrom(withFrom(ASK, 'threads'), 'youtube').endsWith('?from=youtube') && !/from=threads/.test(withFrom(withFrom(ASK, 'threads'), 'youtube')))
check('소리 내어 읽는 자리에는 주소를 읽지 않는다', spokenEnding(ASK) === '궁금하시면 편하게 물어보세요. 상담 신청은 설명란에 남겨 둔 주소로 해 주세요.' && spokenEnding('궁금한 점은 댓글로 남겨 주세요.') === '궁금한 점은 댓글로 남겨 주세요.', spokenEnding(ASK))

/* ── 7. 아직 안 나간 돈 (D-1042) ── */
const subsc = (name: string, day: number, amount: number) => ({ id: name, name, category: 'ai', amount, currency: 'KRW', cycle: 'monthly', billingDay: day, billingMonth: 1, startDate: '2026-01-01', endDate: '', status: 'active', payMethod: '', memo: '', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }) as never
const sumOf = (ym: string, today: string) => monthSummary({ records: [], subscriptions: [subsc('가', 5, 30_000), subsc('나', 25, 51_000)], expenses: [], settings: DEFAULT_SETTINGS, incomes: [] }, ym, today)
const mid = sumOf('2026-12', '2026-12-10')
check('이달 25일 결제는 10일에 아직 나간 돈이 아니다 · 남는 돈 예상은 예전 그대로', mid.cost.total === 81_000 && mid.costSoFar === 30_000 && mid.netSoFar === -30_000 && mid.netExpected === -81_000, [mid.cost.total, mid.costSoFar])
check('지난달은 전부 나간 돈', sumOf('2026-11', '2026-12-10').costSoFar === 81_000)
const say = moneyResult({ ym: '2026-12', label: '이번 달', focus: 'cost' } as never, mid)
check("'이번 달 얼마 썼어' — 나간 돈과 앞으로 나갈 돈을 나눈다", /나간 돈 30,000원 · 앞으로 51,000원/.test(say.title) && say.rows.some((r) => r.label === '앞으로 나갈 돈(이달)'), say.title)
const nextM = moneyResult({ ym: '2027-01', label: '다음 달', focus: 'net' } as never, sumOf('2027-01', '2026-12-10'))
check("다음 달은 '남는 돈 0원' 이 아니라 예상으로", /예상/.test(nextM.title) && /81,000원/.test(nextM.title), nextM.title)

/* ── 8. 나눠 받은 돈이 이어지는 곳 (D-1039 검토에서 나온 것) ── */
const { startParts } = await import('../startNotice')
const { monthlySeries, withMonthly, withMonthlyMore } = await import('../monthlyFee')
const { withContractClose, contractCloseDraft, contractedNamesOf } = await import('../salesContract')
const { applyAsks } = await import('../grants/applyFollow')
const { withApplyExecuted, grantYearStats } = await import('../grants/grantApply')
const { invoiceRows } = await import('../taxInvoice')
const { doneClaimsOf } = await import('../feeStatus')
const wonFull = (n: number) => `${n.toLocaleString('ko-KR')}원`
const dealt = base({ status: 'active', contract: { signedAt: T, start: { id: 'start-1', on: T, fees: ['d1', 'z1'], monthly: [], works: [] } }, fees: money.fees } as never)
const cut = withPartialFee(dealt, 'd1', 300_000, T)!.record
const sp = startParts(cut, T, wonFull)!
check('첫 안내 — 일부만 먼저 받아도 나머지가 빠지지 않고 합계 그대로', sp.total === 4_000_000 && sp.costs.length === 3 && sp.costs.some((c) => /^남은 계약금 700,000원/.test(c)) && sp.costs.some((c) => /^계약금 300,000원 · .*입금 확인했습니다/.test(c)), sp)
const feeOf = (r: ClientOpsRecord, day: string) => outboundNotices([r], day).filter((n) => n.kind === 'fee')
const lateFee = base({ status: 'active', fees: [fee('d1', '잔금', 1_000_000, '2026-12-20')], notices: { 'fee:d1': '2026-12-22' } } as never)
const lateCut = withPartialFee(lateFee, 'd1', 300_000, T)!.record
check('일부가 들어온 이레 안에는 나머지를 또 재촉하지 않는다 · 그 뒤에는 다시', feeOf(lateFee, T).length === 1 && feeOf(lateCut, T).length === 0 && feeOf(lateCut, '2027-01-05').length === 0 && feeOf(lateCut, '2027-01-07').length === 1 && /남은 잔금 70만원/.test(feeOf(lateCut, '2027-01-07')[0].text) && !/\(나머지\)/.test(feeOf(lateCut, '2027-01-07')[0].text), feeOf(lateCut, '2027-01-07'))
const newDay = withPartialFee(lateFee, 'd1', 300_000, T, '2027-01-02')!.record
check('나머지 받을 날을 새로 정했으면 그날은 알린다', feeOf(newDay, '2027-01-02').length === 1 && /오늘/.test(feeOf(newDay, '2027-01-02')[0].title), feeOf(newDay, '2027-01-02'))
const claimR = base({ status: 'active', fees: [fee('k1', '잔금', 1_000_000, '', { kind: 'interim', conditionKind: 'project_done', conditionMetAt: '2026-12-15' })], notices: { 'fee:k1': '2026-12-16' } } as never)
const claimCut = withPartialFee(claimR, 'k1', 300_000, T)!.record
check('청구한 돈의 나머지를 처음 청구하듯 또 보내지 않는다 — 받은 것을 확인하고 남은 것을', feeOf(claimCut, T).length === 0 && /보내 주신 30만원은 잘 확인했습니다\. 남은 잔금 70만원/.test(feeOf(claimCut, '2027-01-08')[0]?.text ?? ''), feeOf(claimCut, '2027-01-08'))
const condDue = normalizeClientOps(withPartialFee(claimR, 'k1', 300_000, T, '2027-01-20')!.record as never)
check('조건으로 받기로 한 돈의 나머지에 받을 날을 정하면 저장해도 그 날이 남는다', condDue.fees[1].dueDate === '2027-01-20' && condDue.fees[1].conditionKind === 'date' && condDue.fees[1].partOf === 'k1', condDue.fees[1])

const mBase = withMonthly(base({ status: 'active' } as never), { id: 'mm9', name: '자문료', amount: 330_000, day: 25, first: '2026-11', count: 2 } as never, '2026-11-01T00:00:00Z')
const mCut = withPartialFee(mBase, mBase.fees[1].id, 100_000, T)!.record
const ser = monthlySeries(mCut, T)[0]
const more = withMonthlyMore(mCut, 'mm9', 1, T)
check("매달 받는 돈 — 마지막 달을 일부만 받아도 이어 받기는 원래 금액 · 이름", ser.lastAmount === 330_000 && ser.amount === 330_000 && ser.name === '자문료' && more.fees[more.fees.length - 1].amount === 330_000 && more.fees[more.fees.length - 1].label === '자문료 1월분', [ser.lastAmount, ser.name, more.fees.map((f) => [f.label, f.amount])])
check('매달 받는 돈의 나머지도 그 달의 세금계산서로', invoiceRows([mCut], { on: true, vat: 'excl', from: '2026-12' } as never, T).filter((r) => r.base === '2026-12-25').length === 2, invoiceRows([mCut], { on: true, vat: 'excl', from: '2026-12' } as never, T))

const lead = base({ status: 'waiting', sales: { stage: 'closing' } } as never)
const draft = { ...contractCloseDraft(lead, { today: T }), lines: [{ id: 'l1', label: '계약금', amount: 1_000_000 }], signedAt: T, dueDate: T, agentName: '', agentRatePct: null } as never
const closed = withContractClose(lead, draft)
const closedCut = withPartialFee(closed, closed.fees[0].id, 300_000, T)!.record
const reClosed = withContractClose({ ...closedCut, status: 'waiting' } as ClientOpsRecord, draft)
check('계약을 되돌렸다 다시 저장해도 일부 받은 돈이 한 번 더 들어가지 않는다', closed.fees.length === 1 && reClosed.fees.length === 2 && reClosed.fees.reduce((n, f) => n + (f.amount ?? 0), 0) === 1_000_000, reClosed.fees.map((f) => [f.label, f.amount]))
check('이미 계약한 상품 이름에 (일부) · (나머지) 가 붙지 않는다', !['계약금 (일부)', '계약금 (나머지)'].some((n) => contractedNamesOf(closedCut).has(n)) && contractedNamesOf(closedCut).has('계약금'), [...contractedNamesOf(closedCut)])

const app = { id: 'a1', programName: '소상공인 지원', noticeId: 'n1', status: 'selected', resultAt: '2026-12-01', submittedAt: '2026-11-01', approvedAmount: 50_000_000, successFeeId: 'sf', updatedAt: '2026-12-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z' }
const granted = base({ status: 'active', fees: [fee('sf', '성공보수', 5_000_000, '', { kind: 'success', conditionKind: 'custom', conditionText: '지원금 입금 뒤' })], fundingApplications: [app] } as never)
const gCut = withPartialFee(granted, 'sf', 2_000_000, T)!.record
const ran = withApplyExecuted(gCut, 'a1', 50_000_000, T)
check('지원금이 들어오면 나머지 성공보수도 받을 때가 된다', ran.feeUnlocked && ran.record.fees[1].conditionMetAt === T, ran.record.fees)
const gs = grantYearStats([gCut], 2026)
check('성공보수 합계 · 받은 금액은 나눈 줄을 합쳐서', gs.feeTotal === 5_000_000 && gs.feeReceived === 2_000_000, gs)
check('신청 건에 걸린 성공보수의 나머지는 업무가 끝났다고 따로 묻지 않는다', doneClaimsOf({ ...gCut, services: { policyFund: { status: 'done', completedAt: T } } } as never).length === 0)
check('일부만 받은 성공보수로 신청 건을 끝난 일로 보지 않는다', applyAsks(gCut, T).some((q) => q.kind === 'paid'), applyAsks(gCut, T))

const touched = (over: Partial<FeeItem>) => ({ ...s1.record, fees: s1.record.fees.map((f) => (f.id === s1.restId ? { ...f, ...over } : f)) })
check('나머지의 받을 날 · 메모를 고쳤거나 계산서를 끊었으면 합치지 않는다', undoPartialFee(touched({ dueDate: '2027-02-10' }), money.fees[0], s1.restId) === null && undoPartialFee(touched({ note: '2월에 주신대요' }), money.fees[0], s1.restId) === null && undoPartialFee({ ...s1.record, fees: s1.record.fees.map((f) => (f.id === 'd1' ? { ...f, invoiceAt: T } : f)) }, money.fees[0], s1.restId) === null)

/* 말 — 3.3% 를 떼고 들어온 돈 */
const wh = feeAskResult(cmd(967_000), money, matchFees(cmd(967_000), money, T).picked!, T)
check("'계약금 96만 7천 원 들어왔어' — 3.3% 를 뗀 금액이면 다 받은 것으로 · 3만 3천 원을 미수로 남기지 않는다", wh.actions?.[0].id === 'd1' && (wh.notes ?? []).some((n) => /3\.3%/.test(n)), wh)

/* 링크 — 받아 둔 서류를 새로 부탁 */
const { withUploadHint, normalizeUploadHint } = await import('../uploadHint')
const LINK = { slug: '0123456789abcdefghij', expiresAt: '2027-01-20T14:59:59Z', createdAt: '2026-12-29T00:00:00Z' }
const reAsk = withUploadHint(got, LINK, { businessRegistration: '2026-12-30T05:00:00Z' })
check('받아 둔 서류를 새로 부탁하면 받은 것으로 치지 않는다 · 그 뒤에 들어오면 받은 것', !linkDocGot(reAsk, LINK, 'businessRegistration', T) && linkDocGot({ ...reAsk, documents: { ...reAsk.documents, businessRegistration: { ...reAsk.documents.businessRegistration!, uploadedAt: '2026-12-30T06:00:00Z' } } }, LINK, 'businessRegistration', T) && !!normalizeUploadHint(reAsk.uploadHint).uploadHint?.again?.businessRegistration && !!withUploadHint(reAsk, LINK).uploadHint?.again, reAsk.uploadHint)

/* 이름이 비슷한 다른 서류 */
const { clearlyOther } = await import('../uploadLinkAccept')
const said = (label: string) => ({ kind: 'new', label, sure: true }) as never
const slot = (label: string) => ({ key: 'customdoc_x', label }) as never
const apart: [string, string][] = [['4대보험 가입자 명부', '4대보험 완납증명서'], ['대표자 신분증', '통장 사본'], ['사업자등록증', '면세사업자 수입금액증명'], ['매입처별 세금계산서합계표', '부가세 과세표준증명'], ['법인등기부등본(등기사항전부증명서)', '부동산 등기사항증명서'], ['원천징수이행상황신고서', '근로소득 원천징수영수증']]
const alike: [string, string][] = [['4대보험료 완납증명서', '4대보험 완납증명서'], ['부동산 임대차계약서 사본', '임대차계약서'], ['사업자등록증명원', '사업자등록증명'], ['최근 3개년 재무제표', '재무제표'], ['법인통장 사본', '통장 사본'], ['부가가치세 과세표준증명원', '부가세 과세표준증명']]
check('이름이 비슷한 다른 서류를 같은 서류로 보지 않는다', apart.every(([a, b]) => clearlyOther(slot(a), said(b))), apart.filter(([a, b]) => !clearlyOther(slot(a), said(b))))
check('다르게 부른 같은 서류는 고객이 고른 칸 그대로', alike.every(([a, b]) => !clearlyOther(slot(a), said(b))), alike.filter(([a, b]) => clearlyOther(slot(a), said(b))))

/* 멈춘 곳에 새로 적은 돈 */
const { withNewFee } = await import('../clientOpsService')
const newOn = withNewFee(yesR, { label: '진단비', amount: 500_000, dueDate: '2026-12-28' })
check('[네] 라고 답한 뒤 새로 적은 돈은 예전처럼 챙긴다', /fee/.test(kinds(newOn)), kinds(newOn))
const future = { ...withNewFee(undone, { label: '재상담비', amount: 200_000, dueDate: '2026-12-28' }) }
const futureR = { ...future, fees: future.fees.map((f) => (f.label === '재상담비' ? { ...f, addedAt: '2026-12-30T00:00:00Z' } : f)) } as ClientOpsRecord
check('답하기 전이라도 되돌린 뒤 새로 적은 돈은 묻는 목록에 섞이지 않고 안내된다', leftWorkOf(futureR)?.fees.map((f) => f.id).join() === 'p2,p3' && feeOf(futureR, T).length === 1 && /재상담비/.test(feeOf(futureR, T)[0].text), [leftWorkOf(futureR)?.fees.map((f) => f.label), feeOf(futureR, T).map((n) => n.title)])
const lostYes = withDecisionAnswer(again, asks(again)[0], 'yes', [], '2026-12-31T03:00:00Z')
check('이탈한 곳은 답한 뒤에도 업무 안내(회신 부탁 · 마무리 인사)를 띄우지 않는다', !/reply|done/.test(kinds({ ...lostYes, services: { venture: { status: 'done', completedAt: T } } } as never)))

/* 붙여 쓴 주소 */
const GLUED = '궁금하시면 https://os.example.com/ask/0a1b2c3d4e5f로 남겨 주세요'
check('주소 뒤에 한글을 붙여 써도 주소만 읽는다', withFrom(GLUED, 'threads') === '궁금하시면 https://os.example.com/ask/0a1b2c3d4e5f?from=threads로 남겨 주세요' && replyHasRoute('신청은 https://os.example.com/ask/0a1b2c3d4e5f 에서', GLUED) && !/https/.test(spokenEnding(GLUED)) && hasRoute('www.한솔.com 으로 오세요') && hasRoute('http://localhost:4390/ask/0a1b2c3d4e5f'), [withFrom(GLUED, 'threads'), spokenEnding(GLUED)])

/* ── D-1045 나눠 받은 돈 — 독립 검토에서 나온 것 ── */
{
  const { invoiceRows, invoiceCopyText } = await import('../taxInvoice')
  const { monthlySeries, withMonthlyMore } = await import('../monthlyFee')
  const { buildMonthNews } = await import('../monthNews')
  const { gatheredRecord } = await import('../clientGather')
  const { spendAsk, spendResult } = await import('../command/askCommand')
  const feeText = (r: ClientOpsRecord, today: string) => outboundNotices([r], today, '김컨설', [r]).filter((n) => n.kind === 'fee')
  const f = (o: Record<string, unknown>) => ({ id: 'z1', serviceKey: null, kind: 'balance', label: '잔금', amount: 10_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', ...o }) as unknown as FeeItem
  // 조건 전에 300만을 먼저 보내셨고, 조건은 오늘 채워짐 — 나머지는 처음 청구하는 돈
  const early = withPartialFee(base({ status: 'active', fees: [f({ conditionKind: 'project_done' })] }), 'z1', 3_000_000, '2026-10-20')!.record
  const met = (r: ClientOpsRecord, day: string) => ({ ...r, fees: r.fees.map((x) => (x.receivedAt ? x : { ...x, conditionMetAt: day })) })
  const first = feeText(met(early, '2026-12-30'), '2026-12-30')[0]
  check('조건 전에 일부를 먼저 받은 돈 — 나머지는 독촉이 아니라 청구', !!first && /10월 20일\(화\) 보내 주신 300만원은 잘 확인했습니다\. 맡겨 주신 일을 마무리해 남은 잔금 700만원 청구드립니다/.test(first.text) && !/아직 확인되지/.test(first.text), first?.text)
  const justNow = withPartialFee(base({ status: 'active', fees: [f({ conditionKind: 'project_done' })] }), 'z1', 3_000_000, '2026-12-28')!.record
  check('… 일부를 받은 지 이레가 안 됐어도 조건이 새로 되면 바로 청구', feeText(met(justNow, '2026-12-30'), '2026-12-30').length === 1)
  check('… 조건이 된 뒤에 일부가 들어왔으면 이레는 기다린다', feeText(met(justNow, '2026-12-20'), '2026-12-30').length === 0 && feeText(met(justNow, '2026-12-20'), '2027-01-05').length === 1)
  const today0 = withPartialFee(base({ status: 'active', fees: [f({ dueDate: '2026-12-30' })] }), 'z1', 3_000_000, '2026-12-30')!.record
  check('받을 날에 일부가 들어왔으면 그날 나머지를 또 재촉하지 않는다 · 이레 뒤에는 알린다', feeText(today0, '2026-12-30').length === 0 && feeText(today0, '2027-01-06').length === 1, feeText(today0, '2026-12-30').map((n) => n.title))
  // 세금계산서 품목
  const inv = invoiceRows([today0], { on: true, vat: 'excl', from: '2026-12' } as never, '2026-12-30').filter((r) => r.paid)
  check('세금계산서 품목에 우리 표시(일부)가 붙지 않는다', inv.length === 1 && inv[0].label === '잔금' && !/일부|나머지/.test(invoiceCopyText(today0, inv[0], 'excl')), inv)
  // 매달 받는 돈 — 마지막 달을 깎아 주고 나머지 줄을 지웠을 때
  const months = [10, 11, 12].map((m, i) => f({ id: `mx_2026${m}`, kind: 'monthly', label: '자문료', amount: 500_000, monthly: 'mx', dueDate: `2026-${m}-25`, receivedAt: i < 2 ? `2026-${m}-25` : null }))
  const cut = withPartialFee(base({ status: 'active', fees: months }), 'mx_202612', 200_000, '2026-12-25')!
  const dropped = { ...cut.record, fees: cut.record.fees.filter((x) => x.id !== cut.restId) }
  check('나머지를 지운(깎아 준) 달의 금액으로 이어 받지 않는다', monthlySeries(cut.record, '2026-12-30')[0].lastAmount === 500_000 && monthlySeries(dropped, '2026-12-30')[0].lastAmount === 500_000, monthlySeries(dropped, '2026-12-30')[0])
  const more = withMonthlyMore(dropped, 'mx', 2, '2026-12-30')
  check('… 이어 넣은 달도 원래 금액 · 다음 달부터', more.fees.filter((x) => x.dueDate > '2026-12-31').map((x) => `${x.dueDate}:${x.amount}`).join() === '2027-01-25:500000,2027-02-25:500000', more.fees.map((x) => [x.dueDate, x.amount]))
  // 이번 달 소식 — 남은 돈
  const lines = buildMonthNews(cut.record, [], '2026-12-30', '2026-12').lines.filter((l) => l.group === 'fee')
  check('이번 달 소식 — 일부만 받은 달은 남은 돈을 말한다', lines.length === 1 && /12월분 남은 자문료 30만원/.test(lines[0].text), lines)
  // 두 기록 모으기
  const keep = base({ id: 'k1', companyName: '한솔정밀', nextAction: '', nextActionDueDate: '' })
  const from = base({ id: 'k2', companyName: '한솔정밀', nextAction: '1차 미팅 · 오후 2시', nextActionDueDate: '2027-01-05', apptGo: { date: '2027-01-05', place: '강남역 스타벅스', kind: 'visit' } })
  check('두 기록을 모으면 만나는 곳도 약속을 따라온다', gatheredRecord(keep, from, '2026-12-30T00:00:00.000Z').apptGo?.place === '강남역 스타벅스')
  // 쓴 돈 — 아직 나갈 것
  const rent = [{ date: '2026-12-25', name: '사무실 월세', krw: 1_100_000, category: 'office' }, { date: '2026-12-02', name: '주유비', krw: 50_000, category: 'car' }] as never
  const ask = (q: string, t: string) => spendResult(spendAsk(q, t)!, rent, t)
  check('이달 결제 예정인 돈을 없다고 하지 않는다', /아직 나가지 않았어요 · 12\/25에 1,100,000원 나갈 예정/.test(ask('이번 달 월세 얼마 나가', '2026-12-05').title) && /1,100,000원 — 1건/.test(ask('이번 달 월세 얼마 나갔어', '2026-12-26').title), ask('이번 달 월세 얼마 나가', '2026-12-05').title)
}

/* ── D-1073 고객이 올린 서류 — 두 기기에서 같이 넣기 · 닫히는 날 · 안내 문구 ── */
{
  const { claimUploads, claimsDone, releaseUploads, settleUploadClaims } = await import('../uploadClaim')
  const { linkUntil } = await import('../uploadLink')
  const { setWaitingUploads } = await import('../uploadWaiting')
  const KEY = 'axmvp.uploadClaims'
  // 서버 흉내 — 상태가 실제로 바뀐 쪽만 changed
  const state = new Map<string, string>()
  const decide = (async (id: string, to: string) => {
    const was = state.get(id) ?? 'uploaded'
    const changed = to === 'uploaded' ? was !== 'uploaded' : was === 'uploaded'
    if (changed) state.set(id, to)
    return { changed, status: state.get(id) ?? was }
  }) as never
  const fa = file('businessRegistration', '사업자등록증', 'a.pdf', 'ca')
  const fb = { ...file('financialStatements', '재무제표', 'b.pdf', 'cb'), storagePath: 'w/c1/uplo/b.pdf' }
  const [one, two] = await Promise.all([claimUploads([fa, fb], 'w', 'c1', decide), claimUploads([fa, fb], 'w', 'c1', decide)])
  check('두 기기에서 같이 눌러도 한 파일은 한 번만 맡는다', one.mine.length + two.mine.length === 2 && one.taken.length + two.taken.length === 2 && new Set([...one.mine, ...two.mine].map((x) => x.id)).size === 2, [one, two])
  store.delete(KEY)
  state.clear()
  const cut = (async (id: string, to: string) => {
    if (id === 'cb' && to === 'accepted') throw new TypeError('Failed to fetch')
    return (decide as unknown as (i: string, t: string) => Promise<{ changed: boolean; status: string }>)(id, to)
  }) as never
  const err = await claimUploads([fa, fb], 'w', 'c1', cut).then(() => '', (e: Error) => e.message)
  check('하나라도 답을 못 받으면 맡은 것을 받은 목록으로 돌려놓고 알린다 · 답 없는 것만 적어 둔다', /fetch/.test(err) && state.get('ca') === 'uploaded' && JSON.parse(store.get(KEY) ?? '[]').map((c: { id: string }) => c.id).join() === 'cb', [err, state.get('ca'), store.get(KEY)])
  store.delete(KEY)
  state.clear()
  await claimUploads([fa, fb], 'w', 'c1', decide)
  const early = await settleUploadClaims('w', async () => ({ documents: {} }) as never, { decide })
  check('지금 넣는 중일 수 있는 것(90초 안)은 건드리지 않는다', early === 0 && state.get('ca') === 'accepted')
  const back = await settleUploadClaims('w', async () => ({ documents: { businessRegistration: { received: true, storagePath: fa.storagePath } } }) as never, { decide, now: Date.now() + 120_000 })
  check('맡은 뒤 앱이 꺼졌으면 — 서류함에 있는 것은 두고, 없는 것만 받은 목록으로', back === 1 && state.get('ca') === 'accepted' && state.get('cb') === 'uploaded' && !store.has(KEY), [back, [...state]])
  await claimUploads([fb], 'w', 'c1', decide)
  claimsDone([fb])
  check('저장이 끝나면 적어 둔 줄이 없다', !store.has(KEY))
  await releaseUploads([fb], decide)
  check('저장하지 못했으면 돌려놓는다', state.get('cb') === 'uploaded')

  // 12/31 새벽 1시에 만든 7일 링크 — 1/7 새벽 1시에 닫힌다
  const at = (s: string) => new Date(s)
  check("링크 기한 — 하루가 온전히 열려 있는 마지막 날 · 닫히는 날에는 몇 시까지", linkUntil('2027-01-06T16:00:00Z', at('2026-12-31T03:00:00Z')).replace(/\s/g, '').includes('1월6일') && /1월 7일 오전 1시/.test(linkUntil('2027-01-06T16:00:00Z', at('2027-01-06T15:30:00Z'))), [linkUntil('2027-01-06T16:00:00Z', at('2026-12-31T03:00:00Z')), linkUntil('2027-01-06T16:00:00Z', at('2027-01-06T15:30:00Z'))])

  // 이미 칸에 있는 서류를 '아직 못 받았다' 고 하지 않는다
  const moved = [{ label: '납세증명서', askedAs: '최근 3개년 재무제표' }]
  const has = base({ documents: { ...base().documents, financialStatements: { received: true, issuedAt: '2025-12-31' } } as never })
  check('넣은 뒤 한 줄 — 그 서류가 이미 있으면 못 받았다고 하지 않는다', /못 받은/.test(acceptNote(moved as never, base())) && !/못 받은/.test(acceptNote(moved as never, has)), [acceptNote(moved as never, base()), acceptNote(moved as never, has)])

  // 올리셨는데 우리가 아직 안 넣은 서류가 있으면 다시 부탁하지 않는다
  let c = base({ status: 'active' })
  c = withDocRequest(c, newDocRequest(c, { id: 'rq1', title: '서류', text: '1. 최근 3개년 재무제표', today: '2026-12-26', nowIso: '2026-12-26T00:00:00.000Z' }) as never)
  const notices = () => outboundNotices([c], '2026-12-31', '박컨설').filter((x) => /재무제표/.test(x.text))
  const before = notices().length
  setWaitingUploads(new Map([[c.id, 1]]))
  const hushed = notices().length
  setWaitingUploads(new Map())
  check('고객이 이미 올린 서류가 넣기를 기다리면 서류를 다시 부탁하지 않는다', before === 1 && hushed === 0 && notices().length === 1, [before, hushed])
}

console.log(`partAccept: ${pass} passed · ${fail} failed`)
if (fail) process.exit(1)
