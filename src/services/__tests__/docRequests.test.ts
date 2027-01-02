/**
 * D-512 서류 요청 → 회신 대기 → 받으면 줄어든다.
 * 요청 문구 세 가지(서류 요청 · 받을 자료 · 정책자금 신청 서류)를 줄로 읽기 · 서류함 칸 짝 · 받음(새 발급본은 보낸 뒤 올린 파일만) ·
 * 사람이 [받았어요] · 다시 보냄 · 끝내기 · 남은 것만 다시 요청 문구 · 저장 모양 다듬기 · 고객 관리 · 오늘 한 줄.
 * D-518 서류 단계 — 받음 · 요청함 · 확인할 정보(받은 서류에서 읽었지만 확인 전) · 칸마다 확인할 정보 수.
 * D-519 처음 시작 — 업체 · 서류 · 할 일 · (마케팅) 첫 콘텐츠 단계 · 다음 단계 · 언제 띄우나.
 * D-520 업무 한 줄 — 서류 n/m · 회신 대기(요청함) · 목표 · 다음 · 업체 상세와 고객 관리 카드가 같은 규칙.
 */
import { normalizeClientOps, withCustomDocument, withDocument } from '../clientOpsService'
import { buildDocumentRequestMessage } from '../clientOpsMessages'
import { requestMessage } from '../recoRequest'
import { outboundNotices } from '../outbound'
import { selfDocAt, taxOfficeDoc, withTaxOffice, withoutAsked } from '../docPaths'
import { policyApplyMessage } from '../policyApply'
import { requestFollowUpText } from '../recoFollowUp'
import {
  awaitedNames,
  closedRequests,
  DOC_REQUEST_KEEP_CLOSED,
  itemView,
  newDocRequest,
  pruneDocRequests,
  normalizeDocRequests,
  openRequests,
  pendingDocKeys,
  requestLinesOf,
  requestProgress,
  requestSentText,
  requestSummary,
  resendText,
  sameOpenRequest,
  selfTaken,
  slotsFor,
  todoRequestProgress,
  withDocRequest,
  withItemDone,
  withItemOff,
  withRequestClosed,
  withRequestResent,
} from '../docRequests'
import type { ClientOpsRecord, DocRequest } from '../../types/clientOps'
import { docReviewCounts, docShelfSummary } from '../docShelf'
import { firstUseNext, firstUseSteps, firstUseVisible, isNewAccount } from '../firstUse'
import { serviceLine } from '../serviceLine'
import { withService } from '../clientOpsService'
import { chipStateFor } from '../../components/ops/ClientBoardCard'
import type { JournalEntry } from '../../types/bridge'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed += 1
    console.log('PASS ', name)
  } else {
    failed += 1
    console.log('FAIL ', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 700))
  }
}

const today = '2026-11-03'
const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', workspaceId: null, companyName: '한솔정밀(주)', representativeName: '김한솔', status: 'active', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...over })

/* R1 문구 → 줄 */
{
  // 받을 자료(D-191)
  const t1 = requestMessage({ contactName: '', representativeName: '김한솔', companyName: '한솔정밀(주)' }, [
    { label: '4대보험 사업장 가입자 명부', where: '4대사회보험 정보연계센터 › 사업장 가입자 명부 출력(PDF)', for: ['고용지원금'] },
    { label: '대표님 생년월일', where: '날짜만 알려 주셔도 됩니다(주민등록번호는 받지 않습니다)', for: ['정책자금'] },
  ])
  const l1 = requestLinesOf(t1)
  check('R1a 받을 자료 문구 → 줄 2 · 이름에서 "— 고용지원금 확인용" 은 뺌 · 어디서 줄을 붙임', l1.length === 2 && l1[0].label === '4대보험 사업장 가입자 명부' && l1[0].where.startsWith('4대사회보험') && l1[1].label === '대표님 생년월일' && !l1[0].renew, l1)
  // 정책자금 신청 서류(D-313) — 국세 · 지방세 · 4대보험이 한 줄이면 셋으로
  const t2 = policyApplyMessage({ contactName: '', representativeName: '김한솔', companyName: '한솔정밀(주)' }, { items: [{ label: '표준재무제표증명(최근 3년)', where: '홈택스 › 표준재무제표증명(PDF)' }, { label: '국세 · 지방세 납세증명서 · 4대보험 완납증명서', where: '홈택스 · 위택스 · 4대사회보험 정보연계센터' }], ours: ['사업계획서'] }, '중진공')
  const l2 = requestLinesOf(t2)
  check('R1b 정책자금 문구 → 재무제표 + 국세 · 지방세 · 4대보험 셋으로 나눔 · 사업계획서(저희가 씀) 줄은 없음', l2.map((x) => x.label).join('|') === '표준재무제표증명(최근 3년)|국세 납세증명서|지방세 납세증명서|4대보험 완납증명서' && l2.every((x) => x.where), l2)
  // 서류 요청(clientOpsMessages) — 만료된 서류는 '(기존 서류는 …)' → 새 발급본
  let r = base()
  r = { ...r, services: { ...r.services, policyFund: { ...r.services.policyFund, status: 'in_progress' } } }
  r = withDocument(r, 'smeCertificate', { received: true, issuedAt: '2024-01-01' })
  const t3 = buildDocumentRequestMessage(r, today)
  const l3 = requestLinesOf(t3)
  check('R1c 서류 요청 문구 → 줄 여럿 · 만료된 중소기업 확인서는 새 발급본(renew)', l3.length >= 2 && l3.some((x) => /중소기업/.test(x.label) && x.renew) && l3.some((x) => !x.renew), l3)
  check('R1d 줄이 없는 문구(진행 상황 보고 · 빈 글) → []', requestLinesOf('안녕하세요. 진행 상황 공유드립니다.\n- 정책자금: 진행 중').length === 0 && requestLinesOf('').length === 0)
  check('R1e D-314 할 일 글은 그대로(요청 문구 → \'자료 받았는지 확인 — …\')', requestFollowUpText(t2).startsWith('자료 받았는지 확인 — 표준재무제표증명(최근 3년)'), requestFollowUpText(t2))
}

/* R2 줄 → 서류함 칸 */
{
  let r = base()
  check('R2a 표준재무제표증명 → 기본 칸 최근 3개년 재무제표', slotsFor(r, '표준재무제표증명(최근 3년)').includes('financialStatements'))
  check('R2b 사업자등록증 사본 → 사업자등록증 칸', slotsFor(r, '사업자등록증 사본').includes('businessRegistration'))
  check('R2c 법인 등기사항전부증명서 → 법인등기부등본 칸', slotsFor(r, '법인 등기사항전부증명서').includes('corporateRegistry'))
  check('R2d 대표님 생년월일 → 칸 없음(사람이 체크)', slotsFor(r, '대표님 생년월일').length === 0)
  check('R2e 공동인증서 전달 → 이름이 같은 기본 칸', slotsFor(r, '공동인증서 전달').includes('jointCertificate'))
  r = withCustomDocument(r, { label: '납세증명서' })
  r = withCustomDocument(r, { label: '지방세 납세증명서' })
  const tax = r.customDocuments.find((d) => d.label === '납세증명서')!.key
  const local = r.customDocuments.find((d) => d.label === '지방세 납세증명서')!.key
  const k1 = slotsFor(r, '국세 납세증명서')
  const k2 = slotsFor(r, '지방세 납세증명서')
  check('R2f 국세 납세증명서 → \'납세증명서\' 칸만(지방세 칸 아님) · 지방세 → 지방세 칸', k1.includes(tax) && !k1.includes(local) && k2.includes(local) && !k2.includes(tax), { k1, k2 })
  check('R2g 서류를 올리며 새로 생긴 칸(\'(2)\' 겹침 칸 포함)도 짝', (() => {
    const r2 = withCustomDocument(r, { label: '주주명부 (2)' })
    return slotsFor(r2, '주주명부(최근 것)').length === 1
  })())
}

/* R3~R6 기록 · 받음 · 체크 · 다시 보냄 · 끝내기 */
const text = [
  '안녕하세요, 김한솔 대표님.',
  '',
  '아래 서류를 보내 주시면 바로 검토해 드리겠습니다.',
  '',
  '1. 표준재무제표증명(최근 3년)',
  '   - 홈택스 › 표준재무제표증명(PDF)',
  '2. 중소기업 확인서 (기존 서류는 유효기간이 지나 새 발급본이 필요합니다)',
  '   - 중소기업현황정보시스템',
  '3. 대표님 생년월일',
  '   - 날짜만 알려 주셔도 됩니다',
].join('\n')
// 옛 파일은 2년 전에 올린 것 — 보낸 시각은 지금 바로 전(그 뒤 이 시험에서 올리는 파일은 '보낸 뒤')
let rec = withDocument(base(), 'smeCertificate', { received: true, issuedAt: '2024-01-01', fileName: 'old.pdf', storagePath: 'w/c1/old.pdf', uploadedAt: '2024-01-02T00:00:00.000Z' })
const sentIso = new Date(Date.now() - 1000).toISOString()
const req = newDocRequest(rec, { id: 'q1', title: '서류 요청 문구', text, today, nowIso: sentIso, todoId: 't1' }) as DocRequest
check('R3a [보냈어요] → 요청 기록 · 줄 3 · 보낸 날 · 할 일 id', !!req && req.items.length === 3 && req.sentAt === today && req.todoId === 't1' && req.title === '서류 요청 문구', req)
check('R3b 이미 받은 칸(만료 중소기업 확인서)은 had · 재무제표 · 생년월일은 had 없음', req.items[1].had === true && !req.items[0].had && !req.items[2].had, req.items)
rec = withDocRequest(rec, req)
check('R3c 업체 기록에 붙음 · 끝내지 않은 요청 1', openRequests(rec).length === 1 && rec.docRequests?.[0].id === 'q1')
{
  const p = requestProgress(rec, req, today)
  check('R4a 보낸 날 — 0/3 받음 · 오늘 보냄(0일)', p.got === 0 && p.total === 3 && p.waitingDays === 0 && !p.done, p)
  const keys = pendingDocKeys(rec, today)
  check('R4b 서류함 칸 알약 — 재무제표 · 중소기업 확인서(새 발급본) 칸이 \'요청함\'', keys.has('financialStatements') && keys.get('smeCertificate')?.renew === true && !keys.has('businessRegistration'), [...keys])
}
{
  // 재무제표 받음(새 파일)
  const r2 = withDocument(rec, 'financialStatements', { received: true, fileName: 'fs.pdf', storagePath: 'w/c1/fs.pdf' })
  const v = itemView(r2, req, req.items[0])
  check('R4c 재무제표 칸에 파일이 들어오면 그 줄은 저절로 받음(서류)', v.got && v.byDoc && v.gotAt.length === 10, v)
  // 만료 서류 칸은 메모만 고치면 받음이 아님(올린 때가 보낸 뒤가 아님)
  const r3 = withDocument(r2, 'smeCertificate', { note: '메모만' })
  check('R4d 새 발급본 줄 — 옛 파일 칸의 메모만 고치면 받음이 아님', !itemView(r3, req, req.items[1]).got)
  // 새 파일을 올리면(보낸 뒤) 받음
  const r4 = withDocument(r3, 'smeCertificate', { received: true, fileName: 'new.pdf', storagePath: 'w/c1/new.pdf', issuedAt: today })
  check('R4e 새 발급본을 올리면(보낸 뒤 올린 파일) 받음', itemView(r4, req, req.items[1]).got)
  const p4 = requestProgress(r4, req, '2026-11-06')
  check('R4f 3일 뒤 — 2/3 받음 · 3일째 · 남은 것 생년월일', p4.got === 2 && p4.waitingDays === 3 && p4.pending.length === 1 && p4.pending[0].item.label === '대표님 생년월일', p4)
  // 칸이 없는 줄은 사람이 [받았어요] · 되돌리기
  const r5 = withItemDone(r4, 'q1', '대표님 생년월일', '2026-11-06')
  const p5 = requestProgress(r5, r5.docRequests![0], '2026-11-06')
  check('R5a [받았어요] → 3/3 다 받음', p5.done && p5.got === 3 && p5.items[2].got && !p5.items[2].byDoc && p5.items[2].gotAt === '2026-11-06', p5.items[2])
  const r6 = withItemDone(r5, 'q1', '대표님 생년월일', null)
  check('R5b [되돌리기] → 다시 2/3', requestProgress(r6, r6.docRequests![0], '2026-11-06').got === 2 && !('doneAt' in r6.docRequests![0].items[2]))
  check('R5c 다 받으면 칸 알약 0 · 고객 관리 한 줄 \'다 받음\'', pendingDocKeys(r5, '2026-11-06').size === 0 && requestSummary(r5, '2026-11-06')?.done === true)
  check('R5d 오늘 할 일 줄 — 할 일 id → 3/3 다 받음', JSON.stringify(todoRequestProgress([r5], '2026-11-06').get('t1')) === JSON.stringify({ got: 3, total: 3, done: true }))
  const r7 = withRequestClosed(r5, 'q1', '2026-11-06')
  check('R6a [끝내기] → 끝낸 날 · 끝내지 않은 요청 0 · 고객 관리 한 줄 없음 · 할 일 줄 없음', r7.docRequests![0].closedAt === '2026-11-06' && openRequests(r7).length === 0 && requestSummary(r7, today) === null && todoRequestProgress([r7], today).size === 0)
}
{
  // 다시 보냄 — 기다린 날을 새로 센다 · 남은 것만 문구
  const r2 = withDocument(rec, 'financialStatements', { received: true, fileName: 'fs.pdf', storagePath: 'w/c1/fs.pdf' })
  const again = resendText(r2, req, '2026-11-07')
  const lines = requestLinesOf(again)
  check('R6b 아직 안 온 것만 다시 요청 문구 — 2가지 · 11월 3일에 부탁 · 같은 \'1. 이름 / - 어디서\' 모양(다시 읽힘)', /11월 3일에 부탁드린 자료 중 아래 2가지/.test(again) && lines.length === 2 && lines[0].label.startsWith('중소기업') && lines[0].where === '중소기업현황정보시스템' && /김한솔 대표님/.test(again), again)
  const r3 = withRequestResent(r2, 'q1', '2026-11-07')
  check('R6c [다시 보냈어요] → 다시 보낸 날부터 셈(11/9 = 2일째)', requestProgress(r3, r3.docRequests![0], '2026-11-09').waitingDays === 2 && r3.docRequests![0].resentAt === '2026-11-07')
  const all = withItemDone(withDocument(r2, 'smeCertificate', { received: true, fileName: 'n.pdf', storagePath: 'w/c1/n.pdf' }), 'q1', '대표님 생년월일', today)
  check('R6d 다 받았으면 다시 요청 문구 없음', resendText(all, all.docRequests![0], today) === '')
}

/* R7 고객 관리 한 줄 · 여러 요청 */
{
  const reqB = newDocRequest(rec, { id: 'q2', title: '받을 자료 요청 문구', text: '1. 주주명부(최근 것)\n   - 회사에 보관 중인 주주명부', today: '2026-10-28', nowIso: '2026-10-28T01:00:00.000Z' }) as DocRequest
  const r2 = withDocRequest(rec, reqB)
  const s = requestSummary(r2, today)
  check('R7a 요청 둘 — 고객 관리 한 줄은 합계(0/4) · 기다린 날은 가장 오래된 것(6일째)', s?.got === 0 && s?.total === 4 && s?.waitingDays === 6 && s?.done === false, s)
  check('R7b 최근 것이 앞 · 같은 id 는 하나로', r2.docRequests![0].id === 'q2' && withDocRequest(r2, reqB).docRequests!.length === 2)
  check('R7c 요청 줄이 없는 문구 → 기록 안 함(null)', newDocRequest(rec, { id: 'x', title: '진행 상황 보고 문구', text: '진행 상황 공유드립니다.', today, nowIso: sentIso }) === null)
}

/* R8 저장 모양 다듬기 */
{
  const n = normalizeDocRequests([
    { id: 'ok', sentAt: '2026-11-01', sentAtIso: '2026-11-01T00:00:00.000Z', title: 'T', items: [{ label: 'A', where: 'w', had: true, doneAt: '2026-11-02' }, { label: '' }, 3], todoId: 't9', resentAt: 'bad', closedAt: '2026-11-03' },
    { id: 'nodate', sentAt: '11/1', items: [{ label: 'A' }] },
    { id: 'noitems', sentAt: '2026-11-01', items: [] },
    null,
  ])
  const d = n.docRequests ?? []
  check('R8a 모양이 맞는 것만 — 날짜 · 줄 없는 기록 · 빈 이름 줄 · 틀린 다시 보낸 날은 버림', d.length === 1 && d[0].items.length === 1 && d[0].items[0].had === true && d[0].items[0].doneAt === '2026-11-02' && d[0].todoId === 't9' && !('resentAt' in d[0]) && d[0].closedAt === '2026-11-03', d)
  check('R8b 배열이 아니면 칸 없음', Object.keys(normalizeDocRequests(undefined)).length === 0 && Object.keys(normalizeDocRequests('x')).length === 0)
  const round = normalizeClientOps({ ...rec } as Partial<ClientOpsRecord>)
  check('R8c 업체 기록을 다시 읽어도(저장 → 불러오기) 요청 기록이 남음', round.docRequests?.length === 1 && round.docRequests[0].items.length === 3 && round.docRequests[0].sentAtIso === sentIso)
  const old = normalizeClientOps({ id: 'old', companyName: '옛 업체' })
  check('R8d 예전 업체 기록(요청 칸 없음)은 칸이 생기지 않음 · 화면 한 줄 없음', !('docRequests' in old) && requestSummary(old, today) === null && pendingDocKeys(old, today).size === 0)
}

/* U D-518 서류 단계 */
{
  let r = base()
  r = withDocument(r, 'businessRegistration', { received: true, fileName: '사업자등록증.pdf' })
  r = withDocument(r, 'corporateRegistry', { received: true, fileName: '등기부.pdf' })
  r = { ...r, factInbox: [
    { id: 'f1', key: 'establishedAt', value: '2019-03-02', source: 'businessRegistration', asOf: '', ref: 'doc:businessRegistration:1', foundAt: '2026-11-03T00:00:00Z', note: '사진 글자라 확인 필요' },
    { id: 'f2', key: 'representativeName', value: '김한솔2', source: 'businessRegistration', asOf: '', ref: 'doc:businessRegistration:1', foundAt: '2026-11-03T00:00:00Z' },
    { id: 'f3', key: 'employeeCount', value: '7', source: 'cretop', asOf: '', ref: 'cretop:x', foundAt: '2026-11-03T00:00:00Z' },
  ] }
  const counts = docReviewCounts(r)
  check('U1 칸마다 확인할 정보 — 사업자등록증 2 · 등기부 0 · 서류 표지 없는 후보(크레탑)는 안 셈', counts.get('businessRegistration') === 2 && !counts.has('corporateRegistry') && counts.size === 1, [...counts])
  const req = newDocRequest(r, { id: 'qU', title: '서류 요청 문구', text: '아래 서류를 보내 주시면 바로 검토해 드리겠습니다.\n\n1. 표준재무제표증명(최근 3년)\n   - 홈택스 › 표준재무제표증명(PDF)', today: '2026-10-31', nowIso: '2026-10-31T09:00:00.000Z' })
  const r2 = req ? withDocRequest(r, req) : r
  const sum = docShelfSummary(r2, today, new Set())
  check('U2 단계 한 줄 — 받음 2 · 확인할 정보 2(칸 1) · 손볼 것에 그 칸', sum.stages.received === 2 && sum.stages.review === 1 && sum.stages.reviewFacts === 2 && sum.review.join() === 'businessRegistration', sum.stages)
  check('U3 요청한 서류(아직 안 옴 · 서류함 칸이 있는 것)는 요청함으로 셈', !!req && sum.stages.requested === pendingDocKeys(r2, today).size && sum.stages.requested >= 1, { requested: sum.stages.requested, keys: [...pendingDocKeys(r2, today).keys()] })
  const none = docShelfSummary(base(), today, new Set())
  check('U4 빈 업체 — 받음 0 · 요청함 0 · 확인할 정보 0', none.stages.received === 0 && none.stages.requested === 0 && none.review.length === 0)
}

/* F D-519 처음 시작 */
{
  const fresh = base({ id: 'n1', createdAt: '2026-11-02T00:00:00Z' })
  const todo = (over: Partial<JournalEntry>): JournalEntry => ({ id: 'j', workspaceId: null, ownerId: null, entryDate: today, entryType: 'note', content: 'x', clientId: null, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: '', updatedAt: '', ...over })
  const s0 = firstUseSteps({ clients: [], journal: [], ideas: 0, marketing: true })
  check('F1 업체 0곳 — 네 단계 · 다음 = 첫 업체 등록(새 업체 창) · 오늘 한 줄은 띄우지 않음(빈 화면 안내가 대신)', s0.length === 4 && firstUseNext(s0)?.key === 'client' && firstUseNext(s0)?.href === '/ops/clients?new=1' && !firstUseVisible(s0, [], today))
  const s1 = firstUseSteps({ clients: [fresh], journal: [], ideas: 0, marketing: true })
  check('F2 첫 업체만 — 다음 = 서류 올리기 · 그 업체 서류함으로 · 띄움', firstUseNext(s1)?.key === 'doc' && firstUseNext(s1)?.href === '/ops/clients/n1?tab=docs' && firstUseVisible(s1, [fresh], today))
  const withDoc = withDocument(fresh, 'businessRegistration', { received: true })
  const s2 = firstUseSteps({ clients: [withDoc], journal: [todo({ entryType: 'call', clientId: 'n1' })], ideas: 0, marketing: true })
  check('F3 서류 하나 — 다음 = 맞춤 추천 · 할 일(통화 기록은 할 일 아님) · 맞춤 추천 탭으로', firstUseNext(s2)?.key === 'todo' && firstUseNext(s2)?.href === '/ops/clients/n1?tab=smart')
  const s3 = firstUseSteps({ clients: [withDoc], journal: [todo({ entryType: 'follow_up', clientId: 'n1', dueDate: '2026-11-05' })], ideas: 0, marketing: true })
  check('F4 할 일 하나 — 다음 = 첫 콘텐츠(마케팅) · 새 계정(30일 안)이면 띄움', firstUseNext(s3)?.key === 'content' && firstUseVisible(s3, [withDoc], today) && isNewAccount([withDoc], today))
  const old = { ...withDoc, createdAt: '2026-08-01T00:00:00Z' }
  check('F5 오래 써 온 계정 — 첫 콘텐츠만 남았으면 띄우지 않음(매일 조르지 않게)', !isNewAccount([old], today) && !firstUseVisible(s3, [old], today))
  const many = [1, 2, 3, 4].map((i) => ({ ...withDoc, id: `m${i}` }))
  check('F5b 업체가 4곳 넘으면(이미 쓰는 계정) — 첫 콘텐츠만 남았어도 띄우지 않음', !isNewAccount(many, today) && !firstUseVisible(s3, many, today))
  const s4 = firstUseSteps({ clients: [withDoc], journal: [todo({ entryType: 'follow_up', clientId: 'n1' })], ideas: 2, marketing: true })
  check('F6 다 함 — 다음 없음 · 안 띄움', firstUseNext(s4) === null && !firstUseVisible(s4, [withDoc], today))
  const s5 = firstUseSteps({ clients: [withDoc], journal: [todo({ entryType: 'follow_up', clientId: 'n1' })], ideas: 0, marketing: false })
  check('F7 마케팅이 닫힌 계정(팀장) — 세 단계 · 다 했으면 안 띄움', s5.length === 3 && firstUseNext(s5) === null && !firstUseVisible(s5, [withDoc], today))
  // 첫날 걸어 보기(2026-11-15): 날짜를 정한 다음 약속도 할 일 · 고객 계정은 맞춤 추천([할 일로] 없음) 대신 개요의 '다음 약속 정하기'로
  const dated = { ...withDoc, nextAction: '1차 미팅', nextActionDueDate: '2026-11-23' }
  const s6 = firstUseSteps({ clients: [dated], journal: [], ideas: 0, marketing: true })
  check('F8 다음 약속(무엇 · 날짜)을 정했으면 할 일 단계 끝 — 다음 = 첫 콘텐츠', s6.find((x) => x.key === 'todo')?.done === true && firstUseNext(s6)?.key === 'content', s6.map((x) => `${x.key}:${x.done}`).join(','))
  const s7 = firstUseSteps({ clients: [{ ...withDoc, nextAction: '1차 미팅', nextActionDueDate: '' }], journal: [], ideas: 0, marketing: true })
  check('F9 날짜 없는 다음 약속은 아직 할 일 아님(일정에 안 뜬다)', s7.find((x) => x.key === 'todo')?.done === false)
  const s8 = firstUseSteps({ clients: [withDoc], journal: [], ideas: 0, marketing: true, basic: true, named: true })
  const t8 = s8.find((x) => x.key === 'todo')
  check('F10 고객 계정 — 할 일 단계는 업체 개요의 "다음 약속 정하기"(누르면 개요 탭) · [할 일로] · 모듈을 약속하지 않음', !!t8 && t8.title === '다음 약속 하나 정하기' && t8.href === '/ops/clients/n1?tab=overview' && t8.action === '다음 약속 정하기' && !/할 일로|모듈/.test(`${t8.title}${t8.note}`), t8)
}

/* L D-520 업무 한 줄 */
{
  let r = withService(base(), 'businessScope', { status: 'in_progress', dueDate: '2026-11-20', nextStep: '법무사 확인' })
  r = withDocument(r, 'businessRegistration', { received: true })
  const l0 = serviceLine(r, 'businessScope', today)
  check('L1 서류 1/3 · 목표 11/20 · 다음 · 시작했는데 서류 모자람(blocked) · 회신 대기 없음', l0.parts.join(' · ') === '서류 1/3 · 목표 11/20 · 다음: 법무사 확인' && l0.blocked && l0.waiting.count === 0, l0.parts)
  const req = newDocRequest(r, { id: 'qL', title: '서류 요청 문구', text: '아래 서류를 보내 주시면 바로 검토해 드리겠습니다.\n\n1. 법인등기부등본\n   - 인터넷등기소', today: '2026-10-30', nowIso: '2026-10-30T09:00:00.000Z' })
  const r2 = req ? withDocRequest(r, req) : r
  const l1 = serviceLine(r2, 'businessScope', today)
  check('L2 이 업무 서류 중 고객에게 요청해 둔 것 → \'회신 대기 1건 4일째\'', !!req && l1.waiting.count === 1 && l1.waiting.days === 4 && l1.parts.includes('회신 대기 1건 4일째'), { parts: l1.parts, req: req?.items })
  const l2 = serviceLine(withService(r2, 'businessScope', { status: 'done' }), 'businessScope', today)
  check('L3 완료한 업무 — 목표는 빼고(열린 업무만) · 서류 n/m 은 남김', !l2.parts.some((p) => p.startsWith('목표')) && l2.parts[0] === '서류 1/3' && !l2.blocked)
  const l3 = serviceLine(withService(r2, 'businessScope', { status: 'in_progress', dueDate: '2026-11-01' }), 'businessScope', today)
  check('L4 목표일 지남 → \'목표 11/1 지남\'', l3.parts.includes('목표 11/1 지남') && !!l3.due?.overdue)
  const chip = chipStateFor(r2, 'businessScope', '업종추가', today, 7)
  check('L5 고객 관리 카드 칩도 같은 규칙 — 시작했는데 서류 모자람 → \'서류 1/3\' · 마우스를 올리면 한 줄 전부', chip.docs === '서류 1/3' && (chip.line ?? '').includes('회신 대기 1건 4일째'), chip)
  const none = chipStateFor(base(), 'businessScope', '업종추가', today, 7)
  check('L6 시작 전 업무 — 칩에 서류 글자 없음(예전 그대로)', none.docs === undefined)
}

/* ---------------- D-532 보관 ≠ 표시 — 끝내지 않은 요청은 버리지 않는다 ---------------- */
{
  const req = (i: number, closed = false): DocRequest => ({
    id: `r${i}`,
    sentAt: '2026-10-01',
    sentAtIso: '2026-10-01T00:00:00.000Z',
    title: `요청 ${i}`,
    items: [{ label: '사업자등록증', where: '홈택스' }],
    todoId: `todo-${i}`,
    ...(closed ? { closedAt: '2026-10-05' } : {}),
  })
  // 예전 사고: 끝내지 않은 요청 13개 → 12개 넘으면 가장 오래된(r0) 요청 · 할 일 연결이 사라졌다
  let rec = base()
  for (let i = 0; i < 13; i++) rec = withDocRequest(rec, req(i))
  check('P1 끝내지 않은 요청 13개 → 13개 그대로(가장 오래된 r0 · 할 일 연결 남음)', rec.docRequests?.length === 13 && rec.docRequests.some((r) => r.id === 'r0' && r.todoId === 'todo-0'), rec.docRequests?.map((r) => r.id))
  check('P1b 오늘 · 일정의 할 일 진행도 13개 모두', todoRequestProgress([rec], '2026-10-10').size === 13)
  // 끝낸 요청만 오래된 것부터 정리 — 끝내지 않은 것은 몇 개든 그대로
  let mix = base()
  for (let i = 0; i < 40; i++) mix = withDocRequest(mix, req(i, true))
  for (let i = 100; i < 105; i++) mix = withDocRequest(mix, req(i))
  const closedLeft = (mix.docRequests ?? []).filter((r) => r.closedAt)
  check(`P2 끝낸 요청 40개 → 최근 ${DOC_REQUEST_KEEP_CLOSED}개만 · 끝내지 않은 5개는 전부`, closedLeft.length === DOC_REQUEST_KEEP_CLOSED && openRequests(mix).length === 5 && closedLeft[0].id === 'r39', { closed: closedLeft.length, open: openRequests(mix).length, first: closedLeft[0]?.id })
  check('P2b 끝낸 요청 목록(지난 요청) = 최근 것 먼저', closedRequests(mix)[0].id === 'r39' && closedRequests(mix).length === DOC_REQUEST_KEEP_CLOSED)
  // 읽을 때도 자르지 않는다(예전: 12개로 잘라 다시 저장하면 사라졌다)
  const stored = Array.from({ length: 20 }, (_, i) => req(i))
  const read = normalizeDocRequests(stored).docRequests ?? []
  check('P3 저장된 끝내지 않은 요청 20개 → 읽어도 20개(예전 12개로 잘림)', read.length === 20 && read[19].id === 'r19', read.length)
  const viaClient = normalizeClientOps({ ...base(), docRequests: stored } as Partial<ClientOpsRecord>)
  check('P3b 업체 기록 다듬기(normalizeClientOps)를 거쳐도 20개', viaClient.docRequests?.length === 20)
  // 기존 기록 보존 — 예전 모양(12개 이하)은 그대로
  const old = Array.from({ length: 12 }, (_, i) => req(i, i % 2 === 0))
  check('P4 예전 기록 12개(반은 끝냄) → 12개 · 순서 그대로', JSON.stringify((normalizeDocRequests(old).docRequests ?? []).map((r) => r.id)) === JSON.stringify(old.map((r) => r.id)))
  check('P5 pruneDocRequests 는 순서를 바꾸지 않는다', JSON.stringify(pruneDocRequests([req(3), req(2, true), req(1)]).map((r) => r.id)) === JSON.stringify(['r3', 'r2', 'r1']))
}

/* ── D-1131 받는 길 바꾸기 ── */
{
  const today = '2027-01-06'
  const ask = ['안녕하세요, 김대표 대표님.', '', '아래 4가지를 부탁드립니다.', '', '1. 법인 등기사항전부증명서', '   - 인터넷등기소', '2. 표준재무제표증명(최근 3년)', '   - 홈택스', '3. 4대보험 가입자 명부', '4. 주주명부', '', '사진이나 PDF로 보내 주셔도 됩니다. 감사합니다.'].join('\n')
  check('O1 세무사무소 서류 가리기', ['표준재무제표증명(최근 3년)', '부가가치세 과세표준증명', '국세 납세증명서', '4대보험 완납증명서', '급여대장', '원천징수이행상황신고서'].every(taxOfficeDoc) && !['지방세 납세증명서', '사업자등록증', '주주명부', '대표자 신분증 사본', '법인 등기사항전부증명서', '임대차계약서'].some(taxOfficeDoc))
  check('O2 누구나 뗄 수 있는 것은 법인 등기만', selfDocAt('법인 등기사항전부증명서') === '인터넷등기소' && selfDocAt('법인등기부등본') !== '' && ['법인 인감증명서', '사업장 건물 등기사항증명서', '사업자등록증', '등기권리증'].every((l) => selfDocAt(l) === ''))
  const cut = withoutAsked(ask, ['법인 등기사항전부증명서'])
  check('O3 글에서 빼면 번호 · 가지 수가 맞고 그 밑의 발급처도 빠진다', cut.includes('아래 3가지를') && cut.includes('1. 표준재무제표증명(최근 3년)\n   - 홈택스\n2. 4대보험') && !/등기/.test(cut) && requestLinesOf(cut).length === 3, cut)
  check('O4 다 빠지면 그대로 · 모르는 이름도 그대로', withoutAsked(ask, requestLinesOf(ask).map((l) => l.label)) === ask && withoutAsked(ask, ['없는 서류']) === ask)
  const two = withTaxOffice(cut, '(주)한솔테크', requestLinesOf(cut).map((l) => l.label))
  check('O5 사무소에 보낼 글은 끝인사 앞 · 해당하는 서류만 · 요청 줄로 읽히지 않는다', /세무사무소나 노무사무소에 맡기신/.test(two) && two.includes('안녕하세요, (주)한솔테크입니다. 아래 서류를 파일로 부탁드립니다.\n· 표준재무제표증명(최근 3년)\n· 4대보험 가입자 명부\n\n사진이나') && !two.includes('· 주주명부') && requestLinesOf(two).length === 3, two)
  check('O6 두 번 붙이지 않는다 · 해당하는 서류가 없으면 그대로', withTaxOffice(two, 'x', ['재무제표']) === two && withTaxOffice(ask, 'x', ['주주명부']) === ask)

  const rec = normalizeClientOps({ id: 'o1', companyName: '(주)한솔테크', representativeName: '김대표', status: 'active' } as Partial<ClientOpsRecord>)
  const req = newDocRequest(rec, { id: 'r1', title: '서류 요청', text: cut, today: '2026-12-20', nowIso: '2026-12-20T01:00:00.000Z', self: ['법인 등기사항전부증명서'] })!
  const r1 = withDocRequest(rec, req)
  const p1 = requestProgress(r1, r1.docRequests![0], today)
  check('O7 내가 떼기로 한 것은 세지도 재촉하지도 않는다', p1.items.length === 4 && p1.total === 3 && p1.pending.length === 3 && !/등기/.test(resendText(r1, r1.docRequests![0], today)) && !requestSentText(req).includes('등기'), p1)
  check('O8 그 서류를 다른 글에서 다시 부탁하지 않는다', awaitedNames(r1, ['법인등기부등본', '정관']).join() === '법인등기부등본', awaitedNames(r1, ['법인등기부등본', '정관']))
  const back = normalizeClientOps(JSON.parse(JSON.stringify(r1)) as Partial<ClientOpsRecord>)
  check('O8b 떼기로 한 것은 다음 글에서도 빠진다 · 들어오면 아니다', selfTaken(r1).join() === '법인 등기사항전부증명서' && selfTaken(withDocument(r1, 'corporateRegistry', { received: true, uploadedAt: '2027-01-05T01:00:00.000Z' } as never)).length === 0 && sameOpenRequest(r1, requestLinesOf(cut).map((l) => l.label))?.id === 'r1')
  check('O9 저장해도 그대로', back.docRequests![0].items.filter((x) => x.off === 'self' && x.offAt === '2026-12-20').length === 1)
  const skip = ['4대보험 가입자 명부', '주주명부'].reduce((r, l) => withItemOff(r, 'r1', l, 'skip', today), r1)
  check('O10 안 받아도 되는 것을 빼면 남은 것만 · 그 서류는 나중에 다시 부탁할 수 있다', requestProgress(skip, skip.docRequests![0], today).pending.length === 1 && awaitedNames(skip, ['주주명부']).length === 0 && !/주주명부/.test(resendText(skip, skip.docRequests![0], today)))
  const none = withItemOff(skip, 'r1', '표준재무제표증명(최근 3년)', 'skip', today)
  check('O11 모두 빼면 0/0 이라고 하지 않는다', requestProgress(none, none.docRequests![0], today).done && requestSummary(none, today) === null && resendText(none, none.docRequests![0], today) === '')
  check('O12 다시 부탁하기로 되돌린다', requestProgress(withItemOff(none, 'r1', '주주명부', null, today), withItemOff(none, 'r1', '주주명부', null, today).docRequests![0], today).pending.length === 1)
  const came = withDocument(r1, 'corporateRegistry', { received: true, uploadedAt: '2027-01-05T01:00:00.000Z' } as never)
  check('O13 떼어 온 서류가 들어오면 받은 것으로 센다', requestProgress(came, came.docRequests![0], today).got === 1 && requestProgress(came, came.docRequests![0], today).total === 4)
  // 등기부를 부탁해 둔 채 나흘 — 나에게만 '부탁하지 않아도 돼요' 귀띔 · 고객 글에는 없다
  const asked = withDocRequest(rec, newDocRequest(rec, { id: 'r2', title: '서류 요청', text: ask, today: '2027-01-02', nowIso: '2027-01-02T01:00:00.000Z' })!)
  const note = outboundNotices([asked], today).find((x) => x.kind === 'docs')
  check('O15 재촉할 때 — 등기부는 내가 뗄 수 있다고 나에게만', !!note && /법인 등기사항전부증명서는 대표님께 부탁하지 않아도 돼요 — 인터넷등기소/.test(note.doubt ?? '') && note.fix === '/ops/clients/o1?tab=docs' && !/부탁하지 않아도/.test(note.text) && /보내실 글/.test(note.text) && !(note.piece?.lines ?? []).some((l) => /보내실 글/.test(l)), note)
  check('O16 떼기로 한 뒤에는 귀띔도 없다', !outboundNotices([withItemOff(asked, 'r2', '법인 등기사항전부증명서', 'self', today)], today).find((x) => x.kind === 'docs')?.doubt)
  check('O14 묶어 보낼 때는 사무소 글을 뺀다', resendText(r1, r1.docRequests![0], today, undefined, false).includes('사진이나') && !/보내실 글/.test(resendText(r1, r1.docRequests![0], today, undefined, false)) && /보내실 글/.test(resendText(r1, r1.docRequests![0], today)))
}

console.log(`\ndocRequests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
