/**
 * D-1082 해마다 새 서류 받기 — greeting.test 가 부른다.
 * 업체마다 지난해 것이 없는 서류만 · 떼는 날 앞뒤 글 · 이 철에 한 번 · 받으면 줄고 · 되돌리기 · 고객 글에 금액 · 판정 0.
 */
import { normalizeClientOps } from '../clientOpsService'
import { withFactValue } from '../customerFacts'
import { greetRows, greetSeasonNext, seasonsNow } from '../greeting'
import { GREET_WORD, isGreetLog } from '../greetMark'
import { openRequests, requestProgress, requestSentText } from '../docRequests'
import { outboundNotices } from '../outbound'
import { planCommand } from '../command/router'
import { docSeason, withYearDocsAsked, withoutYearDocsAsked, yearDocRows, yearDocsOf, yearDocsText } from '../yearDocs'
import type { ClientOpsRecord } from '../../types/clientOps'

type Check = (name: string, ok: boolean, detail?: unknown) => void
const at = (d: string) => `${d}T03:00:00.000Z`
const T = '2027-01-20'
const doc = (o: object) => ({ received: true, issuedAt: '', note: '', updatedAt: at('2026-03-01'), ...o })
const rec = (o: object): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '한빛정밀(주)', representativeName: '김한빛', contactPhone: '010-1111-2222', status: 'active', services: {}, documents: {}, fees: [], activity: [], establishedAt: '2018-03-02', createdAt: at('2026-01-10'), updatedAt: at('2026-03-01'), ...o } as never)
const ids = (r: ClientOpsRecord, t: string) => yearDocsOf(r, t).map((d) => d.id).join(',')

export function runYearDocs(check: Check): void {
  // 지난해 봄에 2025년 숫자를 받아 둔 법인
  let old = rec({ documents: { payrollRoster: doc({ issuedAt: '2026-02-10', uploadedAt: at('2026-02-10') }), financialStatements: doc({ issuedAt: '2025-12-31', uploadedAt: at('2026-04-02') }) } })
  old = withFactValue(old, 'employeeCount', '12', { source: 'payrollRoster', asOf: '2026-02-10', now: at('2026-02-10') })
  old = withFactValue(old, 'revenue', '3000000000', { source: 'financialStatements', asOf: '2025', now: at('2026-04-02') })
  old = withFactValue(old, 'netIncome', '120000000', { source: 'financialStatements', asOf: '2025', now: at('2026-04-02') })
  check('YD1 1월 법인 — 명부 · 부가세 과세표준증명(재무제표는 아직)', ids(old, T) === 'roster,vat', ids(old, T))
  check('YD2 4월부터 법인은 부가세 증명 대신 재무제표', ids(old, '2027-04-10') === 'roster,fs', ids(old, '2027-04-10'))
  const solo = rec({ id: 'c2', companyName: '나래푸드', businessNumber: '123-45-67890', representativeName: '이나래' })
  check('YD3 직원이 없는 개인 — 1월은 부가세 증명만 · 7월은 소득금액증명(7월 1일부터 떼는 서류라 6월에는 아직)', ids(solo, T) === 'vat' && ids(solo, '2027-06-20') === 'vat' && ids(solo, '2027-07-10') === 'income', [ids(solo, T), ids(solo, '2027-06-20'), ids(solo, '2027-07-10')])
  check('YD4 올해 세운 회사 · 11월 뒤에는 부탁하지 않는다', ids(rec({ establishedAt: '2027-01-05' }), T) === '' && ids(old, '2027-11-20') === '')
  const clinic = withFactValue(rec({ companyName: '밝은치과', businessNumber: '123-91-67890' }), 'revenue', '800000000', { source: 'siteReport', asOf: '2025', now: at('2026-02-12') })
  check('YD5 면세사업자는 수입금액증명', ids(clinic, T) === 'exempt')
  const fresh = withFactValue(rec({ documents: { payrollRoster: doc({ issuedAt: '2027-01-15', uploadedAt: at('2027-01-15') }) } }), 'revenue', '3300000000', { source: 'vatCertificate', asOf: '2026', now: at('2027-02-12') })
  check('YD6 지난해 것이 이미 있으면 부탁할 것이 없다 · 매출을 알아도 4월에는 결산서', ids(fresh, '2027-02-20') === '' && ids(fresh, '2027-04-10') === 'fs', [ids(fresh, '2027-02-20'), ids(fresh, '2027-04-10')])
  const guess = withFactValue(rec({}), 'revenue', '3300000000', { source: 'manual', status: 'estimated', asOf: '2026', now: at('2027-01-05') })
  check('YD7 예상값은 지난해 숫자가 아니다', ids(guess, T) === 'vat')

  const text = yearDocsText(old, yearDocsOf(old, T), T, '미래컨설팅 박상담')
  check('YD8 글 — 부르는 말 · 2월 15일까지 · 무엇을 어디서 · 1월에는 아직 못 떼는 서류라고', /^안녕하세요, 김한빛 대표님\. 미래컨설팅 박상담입니다\./.test(text) && /2월 15일까지/.test(text) && /1\. 4대보험 사업장 가입자 명부 — 2026년 12월 말 기준\n {3}- 4대사회보험/.test(text) && /2\. 부가가치세 과세표준증명 — 2026년 1월 ~ 12월/.test(text) && /신고가 처리된 뒤/.test(text), text)
  check('YD9 글에 금액 · 판정 · 받을 수 있다는 말 0', !/만원|억|받을 수|가능성|후보|판정|추천/.test(text) && !/을\(를\)|이\(가\)/.test(text), text)
  const march = yearDocsText(solo, yearDocsOf(solo, '2027-03-02'), '2027-03-02')
  check('YD10 3월에는 바로 뗄 수 있다 · 일주일 뒤까지', !/신고가 처리된/.test(march) && /3월 9일까지/.test(march), march)

  // 부탁 → 기다림 → 받음
  const season = docSeason(T)
  const asked = withYearDocsAsked(old, text, season, T, '2027-01-20T01:00:00.000Z')
  const req = asked ? openRequests(asked)[0] : null
  check('YD11 [보냈어요] — 서류함 요청 한 줄(두 가지 · 2월 15일까지) · 활동 기록 한 줄', !!asked && !!req && req.id === 'ydocs:2027-a' && req.items.length === 2 && req.dueOn === '2027-02-15' && asked.activity.some((a) => a.text === requestSentText(req)), req)
  check('YD12 이 철에 두 번 적히지 않는다 · 이미 부탁한 서류는 또 고르지 않는다', !!asked && withYearDocsAsked(asked, text, season, T, '2027-01-21T01:00:00.000Z') === null && yearDocsOf(asked, '2027-01-21').length === 0)
  check('YD13 지난해에 받아 둔 명부는 받은 것으로 치지 않는다', !!asked && !!req && requestProgress(asked, req, T).got === 0)
  const cut = withYearDocsAsked(old, text.replace(/2\. 부가가치세[^\n]*\n[^\n]*\n/, ''), season, T, '2027-01-20T01:00:00.000Z')
  check('YD14 글에서 뺀 서류는 기다리지 않는다', !!cut && openRequests(cut)[0].items.length === 1)
  const came = asked ? { ...asked, documents: { ...asked.documents, payrollRoster: doc({ issuedAt: '2027-01-22', uploadedAt: '2027-01-22T02:00:00.000Z', updatedAt: '2027-01-22T02:00:00.000Z' }) } } as ClientOpsRecord : old
  const row = yearDocRows([came], season, '2027-01-23')[0]
  check('YD15 서류가 들어오면 창에 받은 것 1/2', row?.sentOn === T && row.why === '받은 것 1/2', row)
  check('YD16 되돌리기 — 요청과 그 한 줄만 빠진다', !!asked && JSON.stringify(withoutYearDocsAsked(asked, season)) === JSON.stringify({ ...old, docRequests: [] }), asked && withoutYearDocsAsked(asked, season)?.docRequests)
  const nudge = (t: string) => (asked ? outboundNotices([asked], t).filter((n) => n.kind === 'docs') : [])
  check('YD17 말씀드린 날까지는 독촉하지 않는다 · 지나면 보낼 안내에', nudge('2027-02-10').length === 0 && nudge('2027-02-19').length === 1, [nudge('2027-02-10').length, nudge('2027-02-19').map((n) => n.title)])

  // 누구에게 · 언제
  const rows = greetRows([old, { ...solo, status: 'completed' }, rec({ id: 'c3', companyName: '신규상담', status: 'waiting' }), { ...old, id: 'c4', archivedAt: at('2026-12-01') }], season, T)
  check('YD18 계약 중은 켠 채 · 끝난 고객은 그 밖에 · 상담 전 · 보관은 없음', rows.map((r) => `${r.id}:${r.group}`).join() === 'c1:client,c2:other' && /계약 끝남/.test(rows[1].why), rows.map((r) => [r.id, r.group, r.why]))
  // 세금 신고 전 확인은 결산월마다 때가 달라 늘 차례에 있다(보낼 곳이 있는 날에만 보인다 — filingCases)
  const kinds = (t: string) => seasonsNow(t).filter((s) => s.kind !== 'tax' && s.kind !== 'agm').map((s) => s.kind).join()
  check('YD19 오늘 화면의 차례 — 1/20 달라진 것 먼저 · 2/12 · 4/10 · 7/10 은 서류 · 3월 · 6월은 없음', kinds(T) === 'law,docs' && kinds('2027-02-12') === 'docs' && kinds('2027-04-10') === 'docs' && kinds('2027-07-10') === 'docs' && kinds('2027-03-20') === '' && kinds('2027-06-10') === '', ['2027-01-20', '2027-02-12', '2027-04-10', '2027-07-10', '2027-03-20', '2027-06-10'].map(kinds))
  check('YD20 말로 열면 아무 때나 · 인사 기록으로 세지 않는다', greetSeasonNext('2027-03-20', 'docs')?.id === 'ydocs:2027-a' && !isGreetLog(requestSentText({ items: [{ label: '재무제표', where: '' }] })) && GREET_WORD.docs === '지난해 서류 부탁')

  const ctx = { clients: [{ id: 'c1', companyName: '한빛정밀(주)' }], today: T } as never
  const path = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'open' ? p.path : (p?.kind ?? 'null')
  }
  const yes = ['고객들한테 작년 서류 부탁하자', '지난해 자료 요청 보내자', '작년 서류 안 받은 업체 어디야', '지난해 서류 부탁할 고객 누구야']
  const no = ['한빛정밀 작년 재무제표 부탁해 줘', '작년 서류 정리해 줘', '내일 작년 서류 부탁하기 넣어 줘', '작년 서류 받았어', '서류 덜 받은 업체 어디야', '작년 서류 부탁하지 마']
  check('YD21 말 — 여는 말 넷 · 받지 않는 말 여섯', yes.every((q) => path(q) === '/?greet=docs') && no.every((q) => path(q) !== '/?greet=docs'), [...yes, ...no].map((q) => `${q} → ${path(q)}`))
}
