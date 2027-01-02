/** D-1123 빈 칸 한 통으로 여쭙기 — 무엇을 묻나 · 고객 글 · 번호 기억 · 답장 읽기(틀리게 읽느니 비워 둔다) · 저장 · 밀린 세금 말씀 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { askFactsText, blankAsks, factHeld, factsMemo, factsNotice, factsWaiting, lastFactsAsked, leftAsks, readFactAnswer, readFactsReply, withFactPicks, type FactAskKey } from '../askFacts'
import { customFactValue, readFact } from '../customerFacts'
import { buildDecisions, withDecisionAnswer } from '../decisions'
import { withNoticeSent } from '../outbound'
import { settleMonthOf } from '../fiscalMonth'
import { policyEvidence } from '../policyEvidence'
import { saidArrears } from '../saidArrears'
import { clientFacts } from '../../tools/shared/clientPrefill'
import { FACT_REPLIES, FACT_SAYS } from './askFactsCases'

let passed = 0
let failed = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name} — ${(typeof detail === 'string' ? detail : JSON.stringify(detail))?.slice(0, 900)}`)
  }
}
const T = '2027-01-05'
const AT = '2027-01-05T03:00:00.000Z'
const rec = (over: object = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '한솔테크', representativeName: '김한솔', status: 'waiting', contactPhone: '010-1234-5678', createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z', ...over } as never) as ClientOpsRecord
const keys = (r: ClientOpsRecord, o = {}) => blankAsks(r, T, o).filter((a) => a.on).map((a) => a.key).join()

/* 무엇을 묻나 */
check('이름 · 전화뿐인 업체 — 일곱 가지 켜짐 · 사업자등록증으로 되는 것이 앞', keys(rec()) === 'biz,start,where,what,staff,sales,rights', keys(rec()))
const full = rec({ businessNumber: '123-81-12345', establishedAt: '2019-03-02', businessAddress: '충북 청주시 흥덕구 1', industry: '제조', employeeCount: '12명' })
check('적힌 것은 묻지 않는다', keys(full) === 'sales,rights', keys(full))
check('자금이 궁금하다고 하신 분 — 밀린 세금 · 대출도 켠다', /tax,loan/.test(keys(full, { topics: ['정책자금'] })), keys(full, { topics: ['정책자금'] }))
check('창업 5년 안이면 대표님 생년월일도 켠다 · 지났거나 개업일을 모르면 꺼 둔다', /birth/.test(keys(rec({ establishedAt: '2023-05-01' }))) && !/birth/.test(keys(full)) && !/birth/.test(keys(rec())) && !/birth/.test(keys(rec({ establishedAt: '2023-05-01' }), { basic: true })))
check('인증이 없다고 하시면 1년은 다시 묻지 않는다', (() => { const no = withFactPicks(rec(), [{ key: 'rights', value: '없음', said: '없어요' }], { today: T, at: AT }); return !keys(no).includes('rights') && blankAsks(no, '2028-02-01').some((a) => a.key === 'rights') })())
check('결산월은 법인만', blankAsks(rec({ companyName: '(주)한솔테크' }), T).some((a) => a.key === 'settle') && !blankAsks(rec(), T).some((a) => a.key === 'settle'))
check('전문 모듈이 닫힌 계정 — 까닭에 모듈 · 감면 · 지원금 이야기 0 · 채용 계획은 없음', blankAsks(rec(), T, { basic: true }).every((a) => !/판정|감면|지원금|지원사업|한도|가점/.test(a.why) && a.key !== 'hire'), blankAsks(rec(), T, { basic: true }).map((a) => a.why))

/* 고객 글 */
const asks = blankAsks(rec(), T).filter((a) => a.on)
const text = askFactsText(rec(), asks, { sender: '미래AI랩 김상호', today: T })
check('글 — 부르는 말 · 번호 · 비워 둬도 됨 · 사업자등록증 한 장', text.startsWith('안녕하세요, 김한솔 대표님. 미래AI랩 김상호입니다.') && text.includes('5. 4대보험에 가입된 직원 수') && text.includes('비워 두셔도 됩니다') && text.includes('1 ~ 4번은 안 적으셔도'), text)
check('글 — 까닭 · 판정 · 금액 0', !/판정|감면|지원금|가능성|한도|모듈|★/.test(text), text)
check('글 — 지난해 매출은 몇 년인지로', text.includes('2026년 매출'))
check('글 — 약속이 잡혀 있으면 그 전에', askFactsText(rec({ nextAction: '1차 미팅 · 오후 2시', nextActionDueDate: '2027-01-08' }), asks, { today: T }).includes('1월 8일(금)에 뵙기 전에'))
check('글 — 계약한 고객', askFactsText(rec({ status: 'active' }), asks.slice(0, 1), { today: T }).includes('챙겨 드릴 것을 빠뜨리지 않으려고 한 가지 여쭙니다'))
check('글 — 생년월일을 여쭈면 뒷자리는 적지 말라고', askFactsText(rec(), blankAsks(rec(), T).filter((a) => a.key === 'birth'), { today: T }).includes('주민등록번호 뒷자리는 적지'))

/* 보낸 것 · 번호 */
const order: FactAskKey[] = ['staff', 'sales', 'rights']
const sent = withNoticeSent(rec(), factsNotice(rec(), order, 'x', T), T, AT).record
const again = normalizeClientOps(JSON.parse(JSON.stringify(sent)) as never) as ClientOpsRecord
check('보낸 차례가 저장 뒤에도 남는다', lastFactsAsked(again)?.keys.join() === 'staff,sales,rights' && lastFactsAsked(again)?.on === T, again.notices)
const part = withFactPicks(again, [{ key: 'sales', value: '3200000000|2026', said: '32억' }], { today: T, at: AT })
check('남은 것만 다시 — 처음 번호 그대로', leftAsks(part, lastFactsAsked(part)!, T).map((x) => x.no).join() === '1,3')
check('다시 여쭐 글 — 1 · 3번', (() => { const t = askFactsText(part, leftAsks(part, lastFactsAsked(part)!, T), { today: T, again: true }); return t.includes('\n1. 4대보험') && t.includes('\n3. 갖고') && !t.includes('\n2. ') && t.includes('2가지만 더') })())
check('사흘 전에는 묻지 않고 · 사흘부터 한 달까지', !factsWaiting(again, '2027-01-07') && !!factsWaiting(again, '2027-01-08') && !factsWaiting(again, '2027-02-10'))
check('이탈 · 보관한 곳은 묻지 않는다', !factsWaiting({ ...again, sales: { stage: 'lost' } } as never, '2027-01-08') && !factsWaiting({ ...again, archivedAt: AT }, '2027-01-08'))
const dec = buildDecisions(again, '2027-01-08', []).find((d) => d.id.startsWith('ask:facts'))
check('확인할 것 한 줄 — 답장 넣기로', !!dec && dec.openPath === '/ops/clients/c1?facts=1' && dec.title === '회사 정보 3가지 — 답장이 왔나요?', dec)
if (dec) {
  const r2 = withDecisionAnswer(again, dec, 'no', [], '2027-01-08T03:00:00.000Z')
  check('아직 괜찮아요 → 2주 조용', !buildDecisions(r2, '2027-01-12', []).some((d) => d.id === dec.id) && buildDecisions(r2, '2027-01-23', []).some((d) => d.id === dec.id), r2.decided)
}
const got = withFactPicks(again, [], { today: T, at: AT, askedId: lastFactsAsked(again)!.id })
check('답장을 넣었으면 더 묻지 않는다', !factsWaiting(got, '2027-01-09') && lastFactsAsked(got)?.got === true)

/* 한 칸씩 — 틀리게 읽은 것이 켜져 있으면 실패 */
const wrong: string[] = []
const missed: string[] = []
for (const [key, said, want] of FACT_SAYS) {
  const r = readFactAnswer(key, said, rec(), T)
  const mine = r.value ? `${r.sure ? '' : '?'}${r.value}` : '-'
  if (mine === want || (want.startsWith('?') && mine === '-' ) || (want === '?' && mine.startsWith('?'))) continue
  if (r.sure && r.value) wrong.push(`${key} '${said}' → ${mine} (뜻 ${want})`)
  else missed.push(`${key} '${said}' → ${mine} (뜻 ${want})`)
}
check(`답 ${FACT_SAYS.length}가지 — 틀리게 읽고 켠 것 0`, wrong.length === 0, wrong)
check(`답 ${FACT_SAYS.length}가지 — 놓친 것 0`, missed.length === 0, missed)

/* 답장 통째로 */
for (const c of FACT_REPLIES) {
  const r = readFactsReply(c.reply, { keys: c.keys }, rec(), T)
  const mine = r.picks.map((p) => `${p.no}:${p.value ? `${p.sure ? '' : '?'}${p.value}` : '-'}`).join(' / ')
  check(`답장 · ${c.name}`, mine === c.want, mine)
}
check('주민등록번호 · 비밀번호는 메모에도 남지 않는다', (() => { const raw = '1. 800302-1234567\n2. 홈택스 비밀번호 abcd1234'; const r = readFactsReply(raw, { keys: ['birth', 'mail'] }, rec(), T); const m = factsMemo(r, raw); return !/1234567|abcd1234/.test(m) && !/1234567/.test(JSON.stringify(r)) })())

/* 저장 */
const reply = readFactsReply('1. 301-81-45678\n2. 2019년 3월 2일\n3. 청주 흥덕구\n4. 화장품 용기 만들어요\n5. 12명\n6. 32억 정도\n7. 벤처, 특허 2건', { keys: ['biz', 'start', 'where', 'what', 'staff', 'sales', 'rights'] }, rec(), T)
const saved = withFactPicks(rec(), reply.picks.filter((p) => p.value), { today: T, at: AT, askedId: `facts:${T}@biz` })
check('저장 — 칸마다', saved.establishedAt === '2019-03-02' && saved.businessAddress === '청주 흥덕구' && saved.industry === '화장품 용기 제조' && saved.employeeCount === '12명' && readFact(saved, 'revenue')?.value === '3200000000' && readFact(saved, 'revenue')?.asOf === '2026' && readFact(saved, 'certifications')?.value === '벤처기업' && readFact(saved, 'patents')?.value === '2건', { e: saved.establishedAt, i: saved.industry, r: readFact(saved, 'revenue') })
check('저장 — 나온 곳은 상담 메모', saved.factMeta?.employeeCount?.source === 'meeting')
const firm = rec({ employeeCount: '15명', factMeta: { employeeCount: { source: 'payrollRoster', status: 'confirmed', asOf: '', confirmedAt: AT, updatedAt: AT } } })
check('서류로 확인된 값은 그대로', withFactPicks(firm, [{ key: 'staff', value: '12명', said: '12명' }], { today: T, at: AT }).employeeCount === '15명' && factHeld(firm, 'staff')?.firm === true)
const more = withFactPicks(rec({ companyName: '(주)한솔테크' }), [{ key: 'settle', value: '6월', said: '6월' }, { key: 'credit', value: 'NICE 820점', said: '' }, { key: 'mail', value: 'a@b.kr', said: '' }], { today: T, at: AT })
check('결산월 · 신용점수 · 이메일', settleMonthOf(more) === 6 && customFactValue(more, '대표 신용점수') === 'NICE 820점' && more.contactEmail === 'a@b.kr')
const twice = withFactPicks(more, [{ key: 'settle', value: '12월', said: '12월' }], { today: T, at: AT })
check('같은 칸을 두 벌 만들지 않는다', twice.customFields.filter((f) => f.label === '결산월').length === 1 && settleMonthOf(twice) === 12)
const hired = withFactPicks(rec(), [{ key: 'hire', value: 'heard', said: '3월에 청년 2명' }], { today: T, at: AT })
check('채용 계획은 때 · 사람 수까지', !!hired.hirePlans?.length && hired.hirePlans[0].count === 2, hired.hirePlans)

/* 밀린 세금 말씀 → 정책자금 근거 */
const ev = (v: string) => {
  const r = withFactPicks(rec(), [{ key: 'tax', value: readFactAnswer('tax', v, rec(), T).value, said: v }], { today: T, at: AT })
  return policyEvidence(r, clientFacts(r, new Date(`${T}T09:00:00`)), T)
}
check('부가세가 밀렸다 → 세금 있음', ev('네 부가세 300만원 나눠 내고 있어요').input.taxArrears === '있음' && ev('네 부가세 300만원 나눠 내고 있어요').input.insuranceArrears === undefined)
check('건강보험료만 → 4대보험만', ev('국민연금만 두 달 밀렸어요').input.insuranceArrears === '있음' && ev('국민연금만 두 달 밀렸어요').input.taxArrears === undefined)
check('무엇인지 안 적었으면 막지 않고 알린다', ev('네 조금 있어요').input.taxArrears === undefined && ev('네 조금 있어요').notes[0]?.includes('세금인지 보험료인지부터'), ev('네 조금 있어요').notes)
check('없다는 말씀만으로 없음이라고 하지 않는다', ev('없습니다').input.taxArrears === undefined && ev('없습니다').notes.some((n) => n.includes('서류로 확인 전')) && ev('없습니다').want.length > 0)
check('칸 글 읽기', saidArrears('없다고 하심(1/5)')?.kind === 'none' && saidArrears('있다고 하심(1/5) — 부가세랑 건강보험')?.kind === 'both' && saidArrears('') === null)

console.log(`askfacts: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
