/**
 * D-1013 계약하면 업무가 실제로 시작된다 — 제안 항목 → 업무 항목 · 절반은 마칠 때 → 그 업무를 끝내면 묻는 잔금 → 청구 문구 ·
 * 고객 글의 업무 이름(짧게 자른 이름 · 내려 둔 항목) · 다른 업체 업무가 이 업체 글 · 숫자에 섞이지 않게 · 없는 칸 읽기.
 */
import { withContractPlan } from '../contractPlan'
import { sentChoices } from '../command/tickRun'
import { withSalesStage } from '../salesPipeline'
import { contractWorks, halfLines, isHalfTerm, wholeLines } from '../contractWork'
import { contractCloseDraft, contractSavedText, contractedNamesOf, withContractClose, type ContractCloseDraft } from '../salesContract'
import { createCustomService, ensureCustomServiceCatalog, ensureWorkItems, listCustomServices, loadCustomServicesIntoCatalog, normalizeCustomService, toServiceMeta, archiveCustomService } from '../customServiceService'
import { SERVICES, registerCustomServices, serviceCallName, serviceFullName, serviceMeta, setBuiltinServicesHidden } from '../../content/clientOpsCatalog'
import { NOW_YM, buildMonthNews, hasProgress, newsText } from '../monthNews'
import { clientOpsProgress } from '../clientOpsAlerts'
import { doneClaimsOf, newDoneClaims, doneClaimText } from '../feeStatus'
import { mergeClientEdits } from '../clientMerge'
import { NOTICE_KIND_WORD, outboundNotices, withNoticeSent } from '../outbound'
import { planCommand } from '../command/router'
import { clientTextResult } from '../command/clientCommand'
import { noticeSection } from '../assistant/turn'
import { buildClientReport } from '../clientReport'
import { withOfferSheet } from '../offerSheet'
import { clientNowItems } from '../../components/ops/clientNow'
import { normalizeClientOps, withFee, withNewFee, withService } from '../clientOpsService'
import { serviceStateOf, type ClientOpsRecord } from '../../types/clientOps'
import { todayLocalDate } from '../../lib/appClock'

/** D-1054 진행 상황 알리기 — 켠 줄로 만든 글 */
const progressText = (r: ClientOpsRecord) => newsText(r, buildMonthNews(r, [], TODAY, NOW_YM).lines.filter((l) => l.on), NOW_YM, '')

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
  check('B4 진행 상황 문구 — 이 업체 업무만', /벤처인증 대행 마무리/.test(progressText(done)) && progressText(done).includes('· 경영 자문 서비스 진행 중'), progressText(done))
  check('B5 성과 보고서 — 끝낸 업무 이름', buildClientReport(done, TODAY, 'contract').done.some((s) => s.label === '벤처인증 대행'))

  /* 다른 업체 */
  const other = lead('c2', { companyName: '다움에너지', status: 'active' } as Partial<ClientOpsRecord>)
  check('O1 다른 업체의 진행 상황 문구에 이 업무가 안 나간다 — 알릴 것이 없으면 빈 글', progressText(other) === '' && !hasProgress(other))
  check('O2 다른 업체의 남은 업무 수에도 안 든다', clientOpsProgress(other, TODAY).servicesTotal === 0 && clientOpsProgress(done, TODAY).servicesTotal === 2)
  const old = { ...other, services: {} } as unknown as ClientOpsRecord
  check('O3 항목이 생기기 전에 읽은 기록(칸 없음)도 멈추지 않는다', serviceStateOf(old.services, venture.key).status === 'not_started' && progressText(old) === '' && clientOpsProgress(old, TODAY).servicesDone === 0 && withService(old, venture.key, { status: 'in_progress' }).services[venture.key].status === 'in_progress')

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
  check('P4 대표의 진행 상황 글 — 맡긴 일만(계약하지 않은 기본 업무를 고객 글에 "시작 전" 으로 늘어놓지 않는다 · D-1054)', /벤처/.test(progressText(o1)) && !progressText(o1).includes('시작 전') && !progressText(o1).includes('정책자금'), progressText(o1))
}

/* 계약 끝 — 업체 화면 */
{
  const end = (n: number) => { const x = new Date(`${TODAY}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
  const c = (n: number, extra: Partial<ClientOpsRecord> = {}) => normalizeClientOps({ ...lead('k1', { status: 'active', ...extra } as Partial<ClientOpsRecord>), contract: { ...lead('k1').contract, signedAt: end(-340), endsAt: end(n) } } as unknown as ClientOpsRecord)
  const item = (r: ClientOpsRecord) => clientNowItems(r, TODAY, '', 0, false).find((i) => i.kind === 'renewal')
  check('K1 끝나기 30일 안이면 업체 화면 지금 할 것에', item(c(19))?.short === '계약 끝 19일' && item(c(19))?.value.includes('19일 남음') && item(c(19))?.danger === false, item(c(19)))
  check('K2 지났으면 빨간 글 · 한참 남았으면 · 다음에를 눌렀으면 없음', item(c(-3))?.danger === true && !!item(c(-3))?.value.includes('3일 지남') && !item(c(90)) && !item(c(19, { care: { snoozeUntil: end(5) } } as Partial<ClientOpsRecord>)))
}

/* D-1028 계약 첫 안내 — 맡겨 주신 일 · 비용과 내는 때 · 보내 주실 서류 · 입금 계좌 */
{
  setBuiltinServicesHidden(true)
  await loadCustomServicesIntoCatalog(null)
  const day = (n: number, from = TODAY) => { const x = new Date(`${from}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
  const BANK = '새봄은행 110-123-456789 (예금주 이준)'
  const r = offer(lead('s1', { representativeName: '한도윤', notes: '깎아 달라고 함' } as Partial<ClientOpsRecord>), [{ name: '벤처인증 대행', scope: '사업계획서 · 실사 준비', fee: 300 }, { name: '정관 정비', fee: 150 }], HALF)
  const d = contractCloseDraft(r, { today: TODAY, records: [r] })
  const signed = await close(r, { ...d, agentName: '박영업', agentRatePct: 20 })
  const of = (x: ClientOpsRecord, today = TODAY, bank = BANK) => outboundNotices([x], today, '한결컨설팅 이준', [x], null, bank)
  const start = of(signed).find((n) => n.kind === 'start')
  const text = start?.text ?? ''
  check('S1 계약을 저장하면 첫 안내 한 통 — 맡겨 주신 일(하는 일까지) · 비용 · 합계 · 부가세 · 계좌', /함께하게 되어 감사합니다/.test(text) && text.includes('- 벤처인증 대행 — 사업계획서 · 실사 준비') && text.includes('- 정관 정비') && text.includes('■ 비용 (부가세 별도)') && text.includes('합계 450만원') && text.includes(`■ 입금 계좌\n${BANK}`) && start?.title === '새 계약 · 오늘', text)
  check('S2 절반은 마칠 때 — 같은 이름을 두 번 적지 않는다 · 계약금은 날짜까지', /- 벤처인증 대행 잔금 150만원 · 일을 마치면/.test(text) && /- 계약금\(절반\) 225만원 · \d+월 \d+일\([월화수목금토일]\)까지/.test(text), text)
  check('S3 영업자 · 수수료 · 내부 메모 · 다음 할 일은 고객 글에 없다', !/박영업|수수료|20%|깎아|계약한 일|undefined|null/.test(text), text)
  check('S4 같은 돈을 말하는 입금 안내를 따로 띄우지 않는다', (() => {
    const due = signed.fees.find((f) => f.dueDate)!
    const soon = { ...signed, fees: signed.fees.map((f) => (f.id === due.id ? { ...f, dueDate: day(1) } : f)) }
    const kinds = of(soon).map((n) => n.kind)
    return kinds.filter((k) => k === 'start').length === 1 && !kinds.includes('fee')
  })())
  const sent = withNoticeSent(signed, start!, TODAY, AT)
  const round = normalizeClientOps(JSON.parse(JSON.stringify(sent.record)))
  check('S5 [보냈어요] → 다시 안 뜬다(저장했다 읽어도) · 되돌리면 다시', !of(round).some((n) => n.kind === 'start') && Object.keys(round.notices ?? {}).some((k) => k.startsWith('start:')) && of(sent.undo(sent.record)).some((n) => n.kind === 'start') && round.contract.start?.id === signed.contract.start?.id, round.notices)
  check('S6 이레까지만 · 계약일이 앞날이면 그날부터', of(signed, day(7)).some((n) => n.kind === 'start') && !of(signed, day(8)).some((n) => n.kind === 'start'))
  const old = await close(offer(lead('s2'), [{ name: '벤처인증 대행', fee: 300 }]), { ...contractCloseDraft(offer(lead('s2'), [{ name: '벤처인증 대행', fee: 300 }]), { today: TODAY }), signedAt: day(-40) })
  check('S7 한참 전에 한 계약을 이제 적은 것 · 창을 거치지 않은 계약에는 뜨지 않는다', !of(old).some((n) => n.kind === 'start') && !of(normalizeClientOps({ ...lead('s3', { status: 'active' } as Partial<ClientOpsRecord>), fees: [] })).some((n) => n.kind === 'start'), of(old).map((n) => n.kind))
  const paid = { ...signed, fees: signed.fees.map((f) => (f.dueDate ? { ...f, receivedAt: TODAY } : f)) }
  const paidText = of(paid).find((n) => n.kind === 'start')?.text ?? ''
  check('S8 이미 받은 계약금은 "입금 확인했습니다" · 남은 돈이 있으니 계좌는 그대로', /계약금\(절반\) 225만원 · .*입금 확인했습니다/.test(paidText) && paidText.includes(BANK), paidText)
  check('S9 계좌를 안 적었거나 계좌 같지 않은 글이면 넣지 않는다(지어내지 않는다)', !/입금 계좌/.test(of(signed, TODAY, '').find((n) => n.kind === 'start')?.text ?? '입금 계좌') && !/입금 계좌/.test(of(signed, TODAY, '농협').find((n) => n.kind === 'start')?.text ?? '입금 계좌'))
  const asked = { ...signed, docRequests: [{ id: 'dq', title: '서류 요청', items: [{ label: '법인등기부등본', where: '' }, { label: '주주명부', where: '' }], sentAt: day(-4), sentAtIso: `${day(-4)}T01:00:00.000Z` }] } as unknown as ClientOpsRecord
  const askedNotes = of(asked)
  const askedSent = withNoticeSent(asked, askedNotes.find((n) => n.kind === 'start')!, TODAY, AT).record
  check('S10 기다리는 서류도 한 통에 — 서류 독촉을 따로 띄우지 않고 · 보내면 다시 부탁한 날도 오늘', askedNotes.length === 1 && askedNotes[0].text.includes('■ 보내 주실 서류\n- 법인등기부등본\n- 주주명부') && askedSent.docRequests?.[0].resentAt === TODAY && of(askedSent).length === 0, [askedNotes.map((n) => n.kind), of(askedSent).map((n) => n.kind)])
  /* 추가 계약 — 새로 맡긴 것만 */
  const moreDraft = { ...contractCloseDraft(offer(sent.record, [{ name: '연구소 관리', fee: 100 }]), { today: TODAY }), more: true }
  const more = await close(offer(sent.record, [{ name: '연구소 관리', fee: 100 }]), moreDraft)
  const moreText = of(more).find((n) => n.kind === 'start')?.text ?? ''
  check('S11 추가 계약 — "이번에도 맡겨 주셔서" · 새 일 · 새 돈만', /이번에도 맡겨 주셔서 감사합니다/.test(moreText) && moreText.includes('연구소 관리') && !moreText.includes('벤처인증') && !moreText.includes('정관'), moreText)
  check('S12 같은 창을 다시 저장해도(답을 못 받음) 첫 안내는 하나', withContractClose(signed, { ...d, works: d.works?.map((w) => ({ ...w, key: SERVICES.find((x) => x.label === w.name)?.key ?? null })) }, AT).contract.start?.id === signed.contract.start?.id)
  const monthly = await close(offer(lead('s4'), [{ name: '경영 자문', fee: null }]), { ...contractCloseDraft(offer(lead('s4'), [{ name: '경영 자문', fee: null }]), { today: TODAY }), lines: [{ label: '경영 자문', amount: 500_000, monthly: { id: 'mo_s4', day: 25 } }] })
  const mText = of(monthly).find((n) => n.kind === 'start')?.text ?? ''
  check('S13 매달 받는 돈 — "매달 50만원 · 언제부터 매달 n일" 한 줄', (mText.match(/매달 50만원/g) ?? []).length === 1 && /부터 매달 (?:\d+일|말일)/.test(mText), { mText, fees: monthly.fees.length, start: monthly.contract.start })
  /* 말 · AI */
  const ask = planCommand('한솔테크 계약 첫 안내 문구 보여 줘', { today: TODAY, clients: [signed] } as never) as { kind?: string; ask?: { kind: string; kinds: string[] } } | null
  const card = clientTextResult({ kind: 'text', kinds: ['start'], heard: '', clientId: 's1' } as never, signed, of(signed), NOTICE_KIND_WORD, TODAY)
  check('S14 "○○ 계약 첫 안내 문구 보여 줘" → 같은 글 한 장 · 계약금 안내를 달라고 해도 그 글', ask?.kind === 'client' && ask.ask?.kinds.join() === 'start' && card.texts?.[0].body === text && clientTextResult({ kind: 'text', kinds: ['fee'], heard: '', clientId: 's1' } as never, signed, of(signed), NOTICE_KIND_WORD, TODAY).texts?.[0].body === text, { ask, card: card.title })
  check('S15 AI 로 가는 자료에 계좌 · 글이 없다', !JSON.stringify(noticeSection([signed], TODAY, []) ?? {}).includes('110-123') && !JSON.stringify(noticeSection([signed], TODAY, []) ?? {}).includes('함께하게') && card.aiText === '')
  const claim = withFee(withService(signed, SERVICES.find((x) => x.label === '벤처인증 대행')!.key, { status: 'done' }), signed.fees.find((f) => f.label === '벤처인증 대행 잔금')!.id, { conditionMetAt: TODAY })
  /* D-1033 같은 업체에 받을 돈 안내가 둘 넘으면 한 통으로 */
  {
    const [v, j] = ['벤처인증 대행', '정관 정비'].map((l) => SERVICES.find((x) => x.label === l)!.key)
    const both = withService(withService(signed, v, { status: 'done' }), j, { status: 'done' })
    const rest = both.fees.filter((f) => /잔금/.test(f.label)).map((f) => f.id)
    const metAll = rest.reduce((r2, id) => withFee(r2, id, { conditionMetAt: TODAY }), both)
    const feesOf = (x: ClientOpsRecord, d = TODAY) => of(x, d).filter((n) => n.kind === 'fee')
    const late3 = { ...metAll, fees: metAll.fees.map((f) => (f.dueDate ? { ...f, dueDate: day(-3) } : f)) }
    const [one] = feesOf(late3)
    check('Z1 지난 계약금 + 끝낸 두 일의 잔금 = 안내 한 통 · 돈마다 한 줄 · 합계 · 계좌 한 번', feesOf(late3).length === 1 && one.title === '받을 돈 3건 450만원 · 예정일 3일 지남' && /- 계약금\(절반\) 225만원: \d+월 \d+일\(.\) 입금 예정이었으나 아직 확인되지 않았습니다/.test(one.text) && one.text.includes('- 벤처인증 대행 잔금 150만원: 맡겨 주신 일을 마무리해 청구드립니다') && one.text.includes('- 정관 정비 잔금 75만원: ') && one.text.includes('모두 450만원입니다.') && one.text.split(BANK).length === 2 && !/undefined|null|part/.test(one.text), one)
    const sentAll = withNoticeSent(late3, one, TODAY, AT)
    check('Z2 [보냈어요] 는 세 돈 모두에 · 이레 동안 조용 · 여드레째 다시 한 통("청구드렸으나") · 되돌리면 그대로', Object.keys(sentAll.record.notices ?? {}).filter((k) => k.startsWith('fee:')).length === 3 && feesOf(sentAll.record, day(6)).length === 0 && feesOf(sentAll.record, day(7)).length === 1 && /청구드렸으나 아직 확인되지 않았습니다/.test(feesOf(sentAll.record, day(7))[0].text) && feesOf(sentAll.undo(sentAll.record))[0]?.text === one.text, feesOf(sentAll.record, day(7)))
    const single = { ...late3, fees: late3.fees.map((f) => (rest.includes(f.id) ? { ...f, receivedAt: TODAY } : f)) }
    check('Z3 남은 돈이 하나뿐이면 예전 글 그대로', feesOf(single).length === 1 && /건이 아직 확인되지 않아 연락드립니다/.test(feesOf(single)[0].text) && !('part' in feesOf(single)[0]))
    const claimsOnly = { ...metAll, fees: metAll.fees.map((f) => (f.dueDate ? { ...f, receivedAt: TODAY } : f)) }
    check('Z4 받을 때가 된 잔금만 둘이면 "청구 안내" · 하나는 금액을 모르면 합계를 말하지 않는다', feesOf(claimsOnly)[0].kindWord === '청구 안내' && feesOf(claimsOnly)[0].title === '받을 돈 2건 225만원 · 청구할 때' && (() => { const x = { ...claimsOnly, fees: claimsOnly.fees.map((f) => (f.id === rest[0] ? { ...f, amount: null } : f)) } as ClientOpsRecord; const [n] = feesOf(x); return n.title === '받을 돈 2건 · 청구할 때' && !/모두/.test(n.text) })(), feesOf(claimsOnly)[0])
    const fund = { ...claimsOnly, fees: [...claimsOnly.fees, { ...claimsOnly.fees[0], id: 'fx', label: '성공보수', amount: 3_000_000, dueDate: '', receivedAt: null, serviceKey: null, conditionKind: 'funding_executed', conditionMetAt: TODAY }] } as unknown as ClientOpsRecord
    check('Z5 정책자금 성공보수 줄도 말이 된다', feesOf(fund)[0].text.includes('- 성공보수 300만원: 정책자금이 입금되어 청구드립니다'), feesOf(fund)[0].text)
  }
  check('S17 맡은 일을 벌써 끝냈으면 첫 안내는 거둔다(마무리 인사 · 청구 안내와 두 통이 되지 않게)', !of(claim).some((n) => n.kind === 'start') && !of(withService(signed, SERVICES.find((x) => x.label === '정관 정비')!.key, { status: 'done' })).some((n) => n.kind === 'start') && of(withService(signed, SERVICES.find((x) => x.label === '정관 정비')!.key, { status: 'waiting_client' })).some((n) => n.kind === 'start'), of(claim).map((n) => n.kind))
  const late = { ...signed, fees: signed.fees.map((f) => (f.dueDate ? { ...f, dueDate: day(-1) } : f)) }
  check('S18 받을 날이 지났어도 날짜 없는 줄로 두지 않는다', /계약금\(절반\) 225만원 · 예정일 \d+월 \d+일/.test(of(late).find((n) => n.kind === 'start')?.text ?? ''), of(late).map((n) => n.text))
  check('S16 청구 · 입금 안내에도 계좌 한 줄', of(claim).filter((n) => n.kind === 'fee').every((n) => n.text.includes(`입금 계좌: ${BANK}`)) && of(claim).some((n) => n.kind === 'fee'), of(claim).map((n) => [n.kind, n.text]))

  /* 두 번째 독립 검토 — 고객에게 가는 글이 사실과 달라지던 것 */
  const go = (x: ClientOpsRecord, today = TODAY) => of(x, today).find((n) => n.kind === 'start')?.text ?? ''
  {
    const base = await close(offer(lead('t1'), [{ name: '벤처인증', fee: 500 }]), contractCloseDraft(offer(lead('t1'), [{ name: '벤처인증', fee: 500 }]), { today: TODAY }))
    const cut = withFee(base, base.fees[0].id, { amount: 2_000_000 })
    const split = withNewFee(cut, { kind: 'interim', label: '잔금', amount: 3_000_000, conditionKind: 'project_done' })
    check('T1 계약 뒤 수금 탭에서 나눈 돈도 첫 안내에(빠진 채 합계를 말하지 않는다)', go(split).includes('- 잔금 300만원 · ') && go(split).includes('합계 500만원'), go(split))
    const plan = withContractPlan(cut, [{ kind: 'interim', label: '잔금', amount: 3_000_000, when: { kind: 'project_done' } }] as never, { today: TODAY, total: 5_000_000 } as never)
    check('T2 [계약 · 수금 한 번에] 로 더한 돈도', go(plan).includes('잔금 300만원') && go(plan).includes('합계 500만원'), go(plan))
    const told = withNoticeSent(base, of(base).find((n) => n.kind === 'start')!, TODAY, AT).record
    check('T3 이미 보낸 안내의 돈 목록은 바꾸지 않는다', withNewFee(told, { label: '잔금', amount: 1 }).contract.start?.fees.length === 1)
  }
  check('T4 끝나는 날을 모르는 매달 비용에 "언제까지" 를 지어내지 않는다 · 알면 말한다', !/까지\)/.test(mText) && /\(\d+년 \d+월까지\)/.test(go({ ...monthly, contract: { ...monthly.contract, endsAt: day(360) } })), mText)
  {
    const first = await close(offer(lead('t5'), [{ name: '벤처인증 대행', scope: '실사까지', fee: 300 }], '부가세 별도'), contractCloseDraft(offer(lead('t5'), [{ name: '벤처인증 대행', scope: '실사까지', fee: 300 }], '부가세 별도'), { today: TODAY }))
    const told = withNoticeSent(first, of(first).find((n) => n.kind === 'start')!, TODAY, AT).record
    const plain = { ...contractCloseDraft(told, { today: TODAY }), lines: [{ label: '특허 등록', amount: 2_000_000 }], works: undefined, services: [], more: true }
    const again = withContractClose(told, plain as never, AT)
    check('T5 새 제안서 없이 한 추가 계약에 지난 제안의 부가세 · 어디까지를 붙이지 않는다', go(first).includes('부가세 별도') && go(again).includes('특허 등록 200만원') && !/부가세|실사까지/.test(go(again)), go(again))
    check('T6 저장했다 읽어도 같은 글', go(normalizeClientOps(JSON.parse(JSON.stringify(first)))) === go(first))
  }
  {
    const moved = withSalesStage(lead('t7'), 'contracted', AT)
    const off = offer(moved, [{ name: '벤처인증', fee: 300 }])
    const s = await close(off, { ...contractCloseDraft(off, { today: TODAY }), more: true })
    check('T7 단계만 옮겨 둔 첫 고객에게 "이번에도" 라고 하지 않는다', go(s).includes('함께하게 되어') && !go(s).includes('이번에도'), go(s))
  }
  {
    const id = signed.fees.find((f) => f.dueDate)!.id
    const at = (n: number) => ({ ...signed, fees: signed.fees.map((f) => (f.id === id ? { ...f, dueDate: day(n) } : f)) })
    const fee = (x: ClientOpsRecord, n: number) => of(x, day(n)).filter((o) => o.kind === 'fee').length
    const told = withNoticeSent(at(1), of(at(1)).find((n) => n.kind === 'start')!, TODAY, AT).record
    check('T8 첫 안내를 보냈어도 입금 당일 · 지난 돈은 제때 알린다 · 같은 날은 또 보내지 않는다', fee(told, 0) === 0 && fee(told, 1) === 1 && fee(told, 3) === 1, [0, 1, 2, 3].map((n) => fee(told, n)))
    const far = withNoticeSent(at(3), of(at(3)).find((n) => n.kind === 'start')!, TODAY, AT).record
    check('T9 며칠 뒤 입금일을 미리 알리는 글은 첫 안내 뒤 건너뛴다(당일은 알린다)', fee(far, 1) === 0 && fee(far, 2) === 0 && fee(far, 3) === 1, [0, 1, 2, 3].map((n) => fee(far, n)))
    check('T10 안 보내고 둔 채 받을 날이 지나면 지난 돈 안내가 뜬다', fee(at(1), 1) === 0 && fee(at(1), 2) === 1, [1, 2].map((n) => of(at(1), day(n)).map((o) => o.kind)))
    const heard = sentChoices({ kinds: ['fee'] }, of(at(1)))
    check('T11 "입금 안내 보냈어" 는 그 돈을 담은 첫 안내를 짚는다 · 약속 안내는 아니다', heard.length === 1 && heard[0].kind === 'start' && sentChoices({ kinds: ['meet'] }, of(at(1))).length === 0)
  }
  {
    const off = offer(lead('t12'), [{ name: '벤처인증', fee: 300 }])
    const s = await close(off, { ...contractCloseDraft(off, { today: TODAY }), signedAt: day(10) })
    check('T12 계약일이 앞날이면 그날부터 이레', !go(s) && !go(s, day(9)) && !!go(s, day(10)) && !!go(s, day(17)) && !go(s, day(18)))
  }
  {
    const off = offer(lead('t13'), [{ name: '벤처인증', fee: 100 }])
    const a = await close(off, contractCloseDraft(off, { today: TODAY }))
    const later = offer(a, [{ name: '특허 등록', fee: 200 }])
    const b = await (async () => { const dd = { ...contractCloseDraft(later, { today: day(1) }), more: true }; const m = await ensureWorkItems(null, (dd.works ?? []).filter((w) => w.on).map((w) => w.name)); return withContractClose(later, { ...dd, works: (dd.works ?? []).map((w) => ({ ...w, key: w.key ?? m.get(w.name) ?? null })) }, `${day(1)}T03:00:00.000Z`) })()
    check('T13 어제 계약의 안내를 아직 안 보냈으면 오늘 추가 계약과 한 통으로', go(b, day(1)).includes('벤처인증') && go(b, day(1)).includes('특허 등록') && go(b, day(1)).includes('함께하게'), go(b, day(1)))
    const key = SERVICES.find((x) => x.label === '벤처인증')!.key
    const doneA = withService(a, key, { status: 'done' })
    const laterDone = offer(doneA, [{ name: '특허 등록', fee: 200 }])
    const c = await close(laterDone, { ...contractCloseDraft(laterDone, { today: TODAY }), more: true })
    check('T14 앞 계약의 일을 벌써 끝냈으면 새로 맡긴 것만 · "이번에도"', go(c).includes('특허 등록') && !go(c).includes('- 벤처인증\n') && go(c).includes('이번에도'), go(c))
  }
  {
    const off = offer(lead('t15'), [{ name: '벤처인증', fee: 100 }])
    const a = await close(off, contractCloseDraft(off, { today: TODAY }))
    const mk = (n: string) => withContractClose(withNoticeSent(a, of(a).find((x) => x.kind === 'start')!, TODAY, AT).record, { ...contractCloseDraft(a, { today: TODAY }), lines: [{ label: n, amount: 1_000_000 }], works: undefined, services: [], more: true } as never, AT)
    const told = withNoticeSent(a, of(a).find((x) => x.kind === 'start')!, TODAY, AT).record
    const m = mergeClientEdits(told, mk('특허'), mk('연구소'))
    check('T15 두 기기에서 추가 계약해도 내부 번호를 고르라고 하지 않는다 · 두 돈 다 산다', !m.conflicts.some((x) => x.path.startsWith('contract.start')) && m.merged.contract.start?.fees.length === 2, m.conflicts)
  }
  {
    const fund = { ...signed, fees: [...signed.fees, { ...signed.fees[0], id: 'fx', label: '성공보수', amount: 1_000_000, dueDate: '', conditionKind: 'funding_executed' as const }], contract: { ...signed.contract, start: { ...signed.contract.start!, fees: [...signed.contract.start!.fees, 'fx'] } }, fundingApplications: [{ id: 'a1', executedAmount: 50_000_000, executedAt: day(-3) }] } as unknown as ClientOpsRecord
    check('T16 정책자금이 벌써 입금됐으면 "입금되면" 이라고 하지 않는다', go(fund).includes('- 성공보수 100만원') && !go(fund).includes('입금되면') && go({ ...fund, fundingApplications: [] }).includes('정책자금이 입금되면'), go(fund))
  }
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
