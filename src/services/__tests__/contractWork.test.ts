/**
 * D-1013 계약하면 업무가 실제로 시작된다 — 제안 항목 → 업무 항목 · 절반은 마칠 때 → 그 업무를 끝내면 묻는 잔금 → 청구 문구 ·
 * 고객 글의 업무 이름(짧게 자른 이름 · 내려 둔 항목) · 다른 업체 업무가 이 업체 글 · 숫자에 섞이지 않게 · 없는 칸 읽기.
 */
import { contractWorks, halfLines, isHalfTerm, wholeLines } from '../contractWork'
import { contractCloseDraft, contractSavedText, contractedNamesOf, withContractClose, type ContractCloseDraft } from '../salesContract'
import { createCustomService, ensureCustomServiceCatalog, ensureWorkItems, listCustomServices, loadCustomServicesIntoCatalog, normalizeCustomService, toServiceMeta, archiveCustomService } from '../customServiceService'
import { SERVICES, registerCustomServices, serviceCallName, serviceFullName, serviceMeta, setBuiltinServicesHidden } from '../../content/clientOpsCatalog'
import { buildStatusReportMessage } from '../clientOpsMessages'
import { clientOpsProgress } from '../clientOpsAlerts'
import { doneClaimsOf, newDoneClaims, doneClaimText } from '../feeStatus'
import { mergeClientEdits } from '../clientMerge'
import { outboundNotices } from '../outbound'
import { buildClientReport } from '../clientReport'
import { withOfferSheet } from '../offerSheet'
import { clientNowItems } from '../../components/ops/clientNow'
import { normalizeClientOps, withFee, withService } from '../clientOpsService'
import { serviceStateOf, type ClientOpsRecord } from '../../types/clientOps'
import { todayLocalDate } from '../../lib/appClock'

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
const store = new Map<string, string>()
;(globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} }
;(globalThis as { localStorage?: unknown }).localStorage = (globalThis as unknown as { window: { localStorage: unknown } }).window.localStorage

const TODAY = todayLocalDate()
const AT = `${TODAY}T03:00:00.000Z`
const HALF = '부가세 별도 · 계약할 때 절반 · 마칠 때 절반'
const lead = (id: string, extra: Partial<ClientOpsRecord> = {}): ClientOpsRecord => normalizeClientOps({ id, companyName: '한솔테크(주)', contactName: '한도윤', status: 'waiting', sales: { stage: 'closing', interests: [], source: '', referrer: '' }, ...extra } as unknown as ClientOpsRecord)
const offer = (r: ClientOpsRecord, lines: { name: string; scope?: string; fee: number | null }[], terms = '') => withOfferSheet(r, { heard: [], terms, lines: lines.map((l) => ({ scope: '', ...l })) }, '계약 예정', AT)
/** 계약 완료 창의 저장 — 켠 일을 업무 항목으로 만들고 저장 */
const close = async (r: ClientOpsRecord, d: ContractCloseDraft): Promise<ClientOpsRecord> => {
  const fresh = (d.works ?? []).filter((w) => w.on && !w.key).map((w) => w.name)
  const keys = await ensureWorkItems(null, fresh)
  return withContractClose(r, { ...d, works: (d.works ?? []).map((w) => (w.key ? w : { ...w, key: keys.get(w.name) ?? null })) }, AT)
}

/* 절반 나누기 */
{
  check('H1 조건 글 — 절반 · 마칠 때만', isHalfTerm(HALF) && isHalfTerm('계약 시 50%, 완료 후 50%') && !isHalfTerm('부가세 별도') && !isHalfTerm('첫 달 절반 할인'))
  const yes = ['계약 50% · 완료 50%', '계약할 때 50%, 나머지는 마칠 때', '착수 반반 · 마치면 반반', '계약할 때 절반 · 끝나면 절반']
  const no = ['계약할 때 50% · 중간보고 30% · 완료 때 20%', '착수금 50만원 · 완료 후 지원금의 50%', '계약금 없음 · 마치면 정책자금 실행액의 50%', '완료 후 7일 안 · 부가세 50% 할인', '150% 완료', '계약할 때 50%', '마치면 절반', '계약 30% · 완료 70%']
  check('H1b 절반씩인 것만 나눈다 — 세 번 · 비율이 다른 것 · 성공보수 · 할인은 사람이', yes.every(isHalfTerm) && !no.some(isHalfTerm), { yes: yes.filter((t) => !isHalfTerm(t)), no: no.filter(isHalfTerm) })
  const one = halfLines([{ label: '벤처인증', amount: 3_010_000 }])
  check('H2 하나 — 계약금 · 잔금 두 줄 · 합계 그대로 · 계약금은 만원 단위', one.length === 2 && one[0].label === '벤처인증 계약금' && one[0].amount === 1_510_000 && one[1].label === '벤처인증 잔금' && one[1].amount === 1_500_000 && one[1].onDone === true && one[1].work === '벤처인증', one)
  const three = halfLines([{ label: '벤처인증', amount: 3_000_000 }, { label: '정관 정비', amount: 1_500_000 }, { label: '자문', amount: null }])
  check('H3 여럿 — 계약금은 한 줄로 · 잔금은 일마다 · 금액 없는 줄은 그대로', three.map((l) => `${l.label}:${l.amount}`).join('|') === '계약금(절반):2250000|벤처인증 잔금:1500000|정관 정비 잔금:750000|자문:null' && three.reduce((s, l) => s + (l.amount ?? 0), 0) === 4_500_000, three)
  check('H4 금액이 하나도 없으면 그대로', halfLines([{ label: '계약금', amount: null }]).length === 1)
  check('H5 이름 없는 계약금 한 줄 — 계약금 · 잔금', halfLines([{ label: '계약금', amount: 1_000_000 }]).map((l) => l.label).join() === '계약금,잔금')
  const edited = [{ label: '벤처인증 계약금', amount: 1_500_000 }, { label: '벤처인증 잔금', amount: 2_000_000, onDone: true, work: '벤처인증' }, { label: '실사 대행', amount: 500_000 }]
  const one2 = wholeLines(edited)
  const many = wholeLines([...three, { label: '덤', amount: 10_000 }])
  check('H7 나눈 뒤 고친 금액 · 더한 줄은 한 번에로 바꿔도 남는다', one2.map((l) => `${l.label}:${l.amount}`).join('|') === '벤처인증:3500000|실사 대행:500000' && !one2.some((l) => l.onDone) && many.length === three.length + 1 && !many.some((l) => l.onDone) && many.reduce((s, l) => s + (l.amount ?? 0), 0) === 4_510_000, { one2, many })
  check('H6 만원 아래 금액도 넘치지 않는다', halfLines([{ label: 'A', amount: 5_000 }]).map((l) => l.amount).join() === '5000')
}

/* 구독 계정 — 업무 항목이 하나도 없을 때 */
setBuiltinServicesHidden(true)
ensureCustomServiceCatalog(null)
await loadCustomServicesIntoCatalog(null)
{
  check('W0 구독 계정의 업무 목록은 비어 있다', SERVICES.length === 0)
  const r = offer(lead('c1'), [{ name: '벤처인증 대행', scope: '사업계획서 · 실사 준비', fee: 300 }, { name: '경영 자문 서비스', fee: null }], HALF)
  const d = contractCloseDraft(r, { today: TODAY, records: [r] })
  check('W1 창 — 제안한 일이 모두 켜진 채 새 업무로', d.works?.map((w) => `${w.name}/${w.state}/${w.on}`).join('|') === '벤처인증 대행/new/true|경영 자문 서비스/new/true', d.works)
  check('W2 종이의 비용 조건대로 나눠 둔다 · 알림 글', d.half === true && d.lines.map((l) => l.label).join('|') === '벤처인증 대행 계약금|벤처인증 대행 잔금|경영 자문 서비스' && (d.notes ?? []).some((n) => n.includes('계약금 · 잔금으로 나눠')), d)
  const next = await close(r, d)
  const items = await listCustomServices(null)
  check('W3 저장 — 업무 항목 둘이 생기고 이 업체에서 진행 중', items.length === 2 && SERVICES.length === 2 && items.every((c) => next.services[c.key]?.status === 'in_progress' && !!next.services[c.key]?.startedAt), items)
  const venture = items.find((c) => c.label === '벤처인증 대행')!
  check('W4 제안서의 하는 일은 업무 메모로 · 다음 단계도', next.services[venture.key].note === '계약한 일 — 사업계획서 · 실사 준비' && next.services[venture.key].nextStep !== '')
  const rest = next.fees.find((f) => f.label === '벤처인증 대행 잔금')!
  check('W5 잔금 — 그 업무를 마치면 · 받을 날 없음 / 계약금은 받을 날', rest.conditionKind === 'project_done' && rest.serviceKey === venture.key && rest.dueDate === '' && rest.kind === 'interim' && next.fees[0].dueDate !== '' && next.fees[0].conditionKind === undefined, next.fees)
  check('W6 활동 기록에 업무 이름 그대로(목록 맨 앞 업무 이름이 아니라)', next.activity.some((a) => a.kind === 'service_status' && a.text.startsWith('벤처인증 대행 ·')) && next.activity.some((a) => a.text.startsWith('경영 자문 서비스 ·')), next.activity.map((a) => a.text))
  check('W7 알림 — 실제로 시작한 수', contractSavedText(r, next) === '한솔테크(주) — 계약 완료. 수금 항목 · 계약 정보를 넣고 업무 2개를 시작했습니다.', contractSavedText(r, next))
  check('W8 두 번 눌러도 한 번', (() => { const again = withContractClose(next, { ...d, works: d.works?.map((w) => ({ ...w, key: items.find((c) => c.label === w.name)?.key ?? null })) }, AT); return again.fees.length === next.fees.length && again.activity.filter((a) => a.kind === 'service_status').length === 2 })())

  /* 마친 뒤 */
  const before = doneClaimsOf(next)
  const done = withService(next, venture.key, { status: 'done' })
  check('B1 업무를 끝내면 그 잔금을 받을 때인지 묻는다', before.length === 0 && newDoneClaims(next, done).map((c) => c.fee.id).join() === rest.id && doneClaimText(newDoneClaims(next, done)) === '벤처인증 대행 잔금 1,500,000원, 받을 때인지 확인해 주세요', doneClaimText(newDoneClaims(next, done)))
  const note = outboundNotices([done], TODAY).find((n) => n.kind === 'done')
  check('B2 완료 안내 — 업무 이름을 자르지 않는다', !!note && note.text.includes('맡겨 주신 벤처인증 대행 일을 마무리했습니다'), note?.text)
  const met = withFee(done, rest.id, { conditionMetAt: TODAY })
  check('B3 받을 때라고 적으면 청구 문구', outboundNotices([met], TODAY).some((n) => n.kind === 'fee' && n.title.startsWith('벤처인증 대행 잔금 150만원 · 청구할 때')), outboundNotices([met], TODAY).map((n) => n.title))
  check('B4 진행 상황 문구 — 이 업체 업무만', buildStatusReportMessage(done, TODAY).includes('- 벤처인증 대행: 완료') && buildStatusReportMessage(done, TODAY).includes('- 경영 자문 서비스: 진행 중'))
  check('B5 성과 보고서 — 끝낸 업무 이름', buildClientReport(done, TODAY, 'contract').done.some((s) => s.label === '벤처인증 대행'))

  /* 다른 업체 */
  const other = lead('c2', { companyName: '다움에너지', status: 'active' } as Partial<ClientOpsRecord>)
  check('O1 다른 업체의 진행 상황 문구에 이 업무가 안 나간다 — 알릴 것이 없으면 빈 글', buildStatusReportMessage(other, TODAY) === '')
  check('O2 다른 업체의 남은 업무 수에도 안 든다', clientOpsProgress(other, TODAY).servicesTotal === 0 && clientOpsProgress(done, TODAY).servicesTotal === 2)
  const old = { ...other, services: {} } as unknown as ClientOpsRecord
  check('O3 항목이 생기기 전에 읽은 기록(칸 없음)도 멈추지 않는다', serviceStateOf(old.services, venture.key).status === 'not_started' && buildStatusReportMessage(old, TODAY) === '' && clientOpsProgress(old, TODAY).servicesDone === 0 && withService(old, venture.key, { status: 'in_progress' }).services[venture.key].status === 'in_progress')

  /* 다음 업체 — 같은 이름을 다시 만들지 않는다 */
  const r2 = offer(lead('c3', { companyName: '다온' } as Partial<ClientOpsRecord>), [{ name: '벤처 인증 대행', fee: 200 }])
  const d2 = contractCloseDraft(r2, { today: TODAY })
  check('R1 있는 항목은 그 항목으로(띄어쓰기만 다르면 같은 것) · 조건이 없으면 나누지 않는다', d2.works?.[0].key === venture.key && d2.works?.[0].state === 'ready' && !d2.half && d2.services.length === 0, d2)
  const n2 = await close(r2, d2)
  check('R2 새 항목 0 · 그 업체만 시작', (await listCustomServices(null)).length === 2 && n2.services[venture.key].status === 'in_progress')
  const off = withContractClose(r2, { ...d2, works: d2.works?.map((w) => ({ ...w, on: false })) }, AT)
  check('R3 끈 일은 시작하지 않는다 — 알림도 업무 말 없이', off.services[venture.key]?.status !== 'in_progress' && contractSavedText(r2, off).endsWith('계약 정보를 넣었습니다.'))

  /* 다시 계약 */
  const again = offer(done, [{ name: '벤처인증 대행', scope: '유효기간 연장', fee: 100 }], HALF)
  const d3 = contractCloseDraft(again, { today: TODAY })
  check('A1 끝낸 일을 새 제안서로 다시 계약 — 켜 둔 채 다시 시작', d3.works?.[0].state === 'done' && d3.works?.[0].on === true, d3.works)
  const n3 = await close(again, d3)
  check('A2 끝낸 날은 메모에 남긴다 · 새 잔금은 다시 끝낼 때까지 묻지 않는다', n3.services[venture.key].status === 'in_progress' && n3.services[venture.key].note.includes(`지난번 끝낸 날 ${TODAY}`) && n3.services[venture.key].note.includes('유효기간 연장') && !doneClaimsOf(n3).some((c) => c.fee.label.startsWith('벤처인증 대행 잔금') && c.fee.id !== rest.id), n3.services[venture.key])
  const live = contractWorks(next, [{ name: '벤처인증 대행' }])
  check('A3 이미 하는 중이면 다시 시작하지 않고 잔금만 건다', live[0].state === 'running')

  /* 내린 항목 */
  await archiveCustomService(venture)
  await loadCustomServicesIntoCatalog(null)
  check('V1 내려 둔 항목도 고객 보고서에는 이름으로(custom_ 열쇠가 아니라)', !SERVICES.some((s) => s.key === venture.key) && buildClientReport(done, TODAY, 'contract').done.some((s) => s.label === '벤처인증 대행') && serviceFullName(venture.key) === '벤처인증 대행')
  const keys = await ensureWorkItems(null, ['벤처인증 대행', '세무 기장'])
  check('V2 같은 이름으로 다시 계약하면 내려 둔 것을 되살린다(두 벌 0)', keys.get('벤처인증 대행') === venture.key && (await listCustomServices(null)).filter((c) => c.label === '벤처인증 대행').length === 1 && SERVICES.some((s) => s.label === '세무 기장'))
  check('V3 모르는 항목을 다른 업무 이름 · 서류로 읽지 않는다', serviceMeta('custom_zzz').label === '업무' && serviceMeta('custom_zzz').requiredDocuments.length === 0 && serviceCallName('custom_zzz') === '')
}

/* 짧은 이름 */
{
  const n = (label: string, shortLabel?: string) => normalizeCustomService({ key: 'custom_a', label, shortLabel }).shortLabel
  check('S1 짧은 이름 — 낱말 가운데서 자르지 않는다', n('ISO 인증') === 'ISO 인증' && n('기업부설연구소 설립 및 사후관리') === '기업부설연구소 설립' && n('경영 컨설팅') === '경영 컨설팅')
  check('S2 앞 다섯 글자로 저장돼 있던 것은 다시 · 사람이 적은 짧은 이름은 그대로', n('경영 컨설팅', '경영 컨설') === '경영 컨설팅' && n('경영 컨설팅', '경영 컨') === '경영 컨' && n('기업부설연구소 설립', '연구소') === '연구소')
  registerCustomServices([toServiceMeta(normalizeCustomService({ key: 'custom_b', label: '가업승계 사전점검 및 실행', shortLabel: '승계' }))])
  check('S3 고객에게 가는 글은 적은 이름 그대로', serviceCallName('custom_b') === '가업승계 사전점검 및 실행' && serviceMeta('custom_b').shortLabel === '승계')
}

/* 독립 검토에서 나온 것 */
{
  store.clear()
  await loadCustomServicesIntoCatalog(null)
  const r = offer(lead('q1'), [{ name: '벤처인증', fee: 300 }], HALF)
  const d = contractCloseDraft(r, { today: TODAY })
  const first = await close(r, d)
  // 답을 못 받고 다시 누름 — 그 순간 저장된 판에 얹으면 받을 돈은 한 벌
  const keys = await ensureWorkItems(null, ['벤처인증'])
  const again = withContractClose(first, { ...d, works: d.works?.map((w) => ({ ...w, key: keys.get(w.name) ?? null })) }, AT)
  check('Q1 저장됐는데 답을 못 받아 다시 눌러도 받을 돈 · 계약 금액 한 벌', again.fees.length === 2 && again.contract.cashAmount === 3_000_000 && again.fees.map((f) => f.id).join() === first.fees.map((f) => f.id).join(), again.fees)
  const off = withContractClose(r, { ...d, works: d.works?.map((w) => ({ ...w, on: false })) }, AT)
  const rest = off.fees.find((f) => f.label === '벤처인증 잔금')
  check('Q2 시작할 업무를 모두 끄면 잔금은 날짜 없는 받을 돈 — 다른 업무가 끝나 있어도 바로 묻지 않는다', rest?.conditionKind === undefined && rest?.dueDate === '' && rest?.kind === 'interim' && doneClaimsOf(withService(off, 'patent', { status: 'done' })).length === 0, rest)
  // 지난번 잔금을 안 받은 채 같은 일을 다시 계약
  const key = keys.get('벤처인증')!
  const redo = contractCloseDraft(offer(withService(first, key, { status: 'done' }), [{ name: '벤처인증', fee: 100 }]), { today: TODAY })
  check('Q3 다시 시작할 일에 안 받은 잔금이 있으면 알려 준다', redo.works?.[0].state === 'done' && (redo.notes ?? []).some((n) => n.includes('아직 안 받은 잔금') && n.includes('벤처인증 잔금 1,500,000원')), redo.notes)
  // 계약 전으로 되돌린 업체
  const back = contractCloseDraft({ ...first, status: 'waiting' } as ClientOpsRecord, { today: TODAY })
  check('Q4 계약을 되돌린 뒤 다시 계약하면 그때 넣은 받을 돈이 남아 있다고 알린다', (back.notes ?? []).some((n) => n.includes('앞서 계약할 때 넣은 받을 돈') && n.includes('벤처인증 계약금 1,500,000원')), back.notes)
  check('Q5 알림 — 다시 눌러 저장해도 처음 계약은 계약 완료 · 추가 계약은 추가 계약', d.more === undefined && redo.more === true && contractSavedText(first, again, !!d.more).includes('— 계약 완료.') && contractSavedText(first, again, !!redo.more).includes('— 추가 계약.'))
  // 상품표 제안(팀장) — 절반씩 나눠 넣은 상품을 추가 계약에 또 넣지 않는다
  const p = lead('q2')
  const pd = contractCloseDraft(p, { today: TODAY, products: [{ name: '벤처인증 패키지', fee: 300 }] })
  const ps = withContractClose(p, { ...pd, half: true, lines: halfLines(pd.lines) }, AT)
  const more = contractCloseDraft(ps, { today: TODAY, products: [{ name: '벤처인증 패키지', fee: 300 }] })
  check('Q6 절반씩 나눠 계약한 상품은 추가 계약에서 뺀다(같은 돈 두 번 0)', contractedNamesOf(ps).has('벤처인증 패키지') && more.skipped?.join() === '벤처인증 패키지' && !more.lines.some((l) => l.amount === 3_000_000), more)
  // 기본 업무가 보이는 작업공간 — 한 가지 일이 둘로 시작되지 않게
  setBuiltinServicesHidden(false)
  const v = contractCloseDraft(offer(lead('q3'), [{ name: '벤처기업 인증 패키지', fee: 300 }]), { today: TODAY })
  check('Q7 제안한 일로 기본 업무를 또 짐작하지 않는다', v.works?.length === 1 && v.services.length === 0, v)
  setBuiltinServicesHidden(true)
  const merged = mergeClientEdits(r, again, first)
  check('Q8 같은 받을 돈은 합쳐 저장해도 한 벌', merged.merged.fees.length === 2, merged)
}

/* 팀장 · 대표 */
{
  store.clear()
  await loadCustomServicesIntoCatalog(null)
  await createCustomService(null, { label: '정책자금 컨설팅' })
  await loadCustomServicesIntoCatalog(null)
  const r = lead('p1')
  const d = contractCloseDraft(r, { today: TODAY, products: [{ name: '정책자금 컨설팅 패키지', fee: 200 }, { name: '가업승계 사전점검 패키지', fee: 300 }] })
  check('P1 팀장 상품표 제안 — 있는 항목은 그 항목 · 없는 것은 새 업무로(패키지 꼬리 없이)', d.works?.map((w) => `${w.name}/${w.state}`).join('|') === '정책자금 컨설팅/ready|가업승계 사전점검/new' && !d.half && d.services.length === 0, d.works)
  setBuiltinServicesHidden(false)
  const own = contractCloseDraft(r, { today: TODAY, products: [{ name: '벤처기업인증 패키지', fee: 200 }] })
  check('P2 대표 화면은 예전 그대로 — 새 칩 없음 · 기본 업무 짐작', own.works === undefined && own.half === undefined && own.services.join() === 'venture', own)
  const o1 = withContractClose(r, own, AT)
  check('P3 대표 저장도 예전 모양 — 조건 없는 계약금 한 줄 · 벤처 진행 중 · 메모 · 다음 단계 그대로', o1.fees.length === 1 && o1.fees[0].conditionKind === undefined && o1.fees[0].serviceKey === null && o1.services.venture.status === 'in_progress' && o1.services.venture.nextStep === '' && o1.services.venture.note === '')
  check('P4 대표의 진행 상황 문구 — 기본 업무는 예전처럼 · 손대지 않은 직접 만든 항목은 빠짐', buildStatusReportMessage(o1, TODAY).includes('시작 전') && !buildStatusReportMessage(o1, TODAY).includes('정책자금 컨설팅'))
}

/* 계약 끝 — 업체 화면 */
{
  const end = (n: number) => { const x = new Date(`${TODAY}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
  const c = (n: number, extra: Partial<ClientOpsRecord> = {}) => normalizeClientOps({ ...lead('k1', { status: 'active', ...extra } as Partial<ClientOpsRecord>), contract: { ...lead('k1').contract, signedAt: end(-340), endsAt: end(n) } } as unknown as ClientOpsRecord)
  const item = (r: ClientOpsRecord) => clientNowItems(r, TODAY, '', 0, false).find((i) => i.kind === 'renewal')
  check('K1 끝나기 30일 안이면 업체 화면 지금 할 것에', item(c(19))?.short === '계약 끝 19일' && item(c(19))?.value.includes('19일 남음') && item(c(19))?.danger === false, item(c(19)))
  check('K2 지났으면 빨간 글 · 한참 남았으면 · 다음에를 눌렀으면 없음', item(c(-3))?.danger === true && !!item(c(-3))?.value.includes('3일 지남') && !item(c(90)) && !item(c(19, { care: { snoozeUntil: end(5) } } as Partial<ClientOpsRecord>)))
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
