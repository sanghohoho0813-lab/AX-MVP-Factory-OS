/**
 * D-1101 세금 신고 전 확인 — greeting.test 가 부른다.
 * 근거가 있는 것만 · 그 회사의 신고일 · 지난 신고서에 있던 것은 뺌 · 고객 글에 금액 · 판정 0 · 보낸 표시는 신고서가 다루는 해 · 신고 뒤 신고서 부탁.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { planCommand } from '../command/router'
import { normalizeClientOps } from '../clientOpsService'
import { withFactValue } from '../customerFacts'
import { filingCheckOf, filingRows, filingSeason, filingText, nextFiling } from '../filingCheck'
import { clientFacts } from '../../tools/shared/clientPrefill'
import { greetNotice, greetRows, greetSeasonNext, seasonsNow } from '../greeting'
import { monthIn } from '../fiscalMonth'
import { greetWordOf, isGreetKey } from '../greetMark'
import { buildYearPlan } from '../yearPlan'
import { yearDocsOf } from '../yearDocs'

type Check = (name: string, ok: boolean, detail?: unknown) => void
const at = (d: string) => `${d}T03:00:00.000Z`
const hc = (prev: number, cur: number, year = 2026) => ({ asOf: '2027-01-15', prev: { year: year - 1, total: prev, youth: 1, actualMonths: 12 }, cur: { year, total: cur, youth: 2, actualMonths: 12 }, basis: 'history', counted: cur, excluded: { rel: 0, noEi: 0, noHire: 0, lostNoDate: 0 } })
const roster = (head: object) => ({ id: 'tr-emp', toolKey: 'employment', title: '4대보험 명부 진단', verdict: 'none', verdictLabel: '', summary: '', data: { tab: 'roster', headcountPast: head }, deadlines: [], createdAt: at('2027-01-15'), publishedUpdateId: null })
const rec = (o: object): ClientOpsRecord =>
  normalizeClientOps({ id: 'f1', companyName: '한빛정밀(주)', representativeName: '김한빛', contactPhone: '010-1111-2222', status: 'active', services: {}, documents: {}, customDocuments: [], createdAt: at('2026-01-02'), updatedAt: at('2026-01-02'), industry: '제조업', establishedAt: '2024-03-02', representativeBirth: '1992-05-05', businessAddress: '충청북도 청주시 흥덕구 1', ...o } as never)
const ids = (r: ClientOpsRecord, t: string) => (filingCheckOf(r, t)?.items ?? []).map((i) => i.id).join(',')
const relief = (year: number, value: string) => ({ customFields: [{ id: `rl${year}`, group: 'identity', label: `받은 공제 · 감면 ${year}년`, value }] })
const T = '2027-02-20'

export function runFiling(check: Check): void {
  const grown = withFactValue(rec({ toolResults: [roster(hc(6, 9))] }), 'researchLab', '기업부설연구소(2025-03-10 인정)', { source: 'meeting', status: 'entered', now: at('2026-05-01') })
  check('FC1 근거가 있는 것만 — 직원 늘어남 · 연구소 · 창업감면', ids(grown, T) === 'staff,lab,startup', filingCheckOf(grown, T))
  check('FC1b 아무 근거가 없으면 비어 있다', ids(rec({ representativeBirth: '', establishedAt: '' }), T) === '')
  const c = filingCheckOf(grown, T)!
  check('FC2 그 회사의 신고 — 2026년분 법인세 · 3/31 · 보낸 표시는 신고서가 다루는 해', c.name === '2026년분 법인세 신고' && c.date === '2027-03-31' && c.mark === 'greet:2026-tax' && greetWordOf(c.mark) === '세금 신고 전 확인' && isGreetKey(c.mark), c)
  const solo = rec({ id: 'f2', companyName: '나래푸드', businessNumber: '123-45-67890', representativeName: '이나래', industry: '음식점업' })
  const sc = nextFiling(solo, clientFacts(solo, new Date(`${T}T00:00:00`)), T)
  check('FC2b 개인은 5/31 종합소득세(5월 31일이 쉬는 날이면 다음 날)', sc?.name === '2026년분 종합소득세 신고' && /^2027-0(?:5-31|6-01)$/.test(sc.date), sc)
  const jf = rec({ id: 'f3', customFields: [{ id: 'm', group: 'identity', label: '결산월', value: '6월' }] })
  const jc = nextFiling(jf, clientFacts(jf, new Date('2027-08-20T00:00:00')), '2027-08-20')
  check('FC2c 결산월이 다르면 그 회사 날짜 — 6월 결산은 9월 30일 · 달력 해로 센 직원 수는 쓰지 않는다', jc?.date === '2027-09-30' && jc.year === 2027 && !jc.calendar && jc.name === '2027년 6월 결산 법인세 신고', jc)
  check('FC2d 법인인지 개인인지 모르면 묻지 않는다(신고일이 두 달 다르다)', filingCheckOf(rec({ companyName: '무명상사' }), T) === null)

  const text = filingText(grown, c, T, '미래컨설팅 박상담')
  check('FC3 세무사께 그대로 전할 글 — 부르는 말 · 사실 · 확인 부탁', /^안녕하세요, 김한빛 대표님\. 미래컨설팅 박상담입니다\./.test(text) && /\[세무사님께\] 한빛정밀\(주\) 2026년분 법인세 신고 때 확인 부탁드립니다\./.test(text) && /2025년 평균 6명에서 2026년 평균 9명으로 늘었습니다/.test(text) && /기업부설연구소가 있습니다\(2025년 인정\)/.test(text) && /2024년 3월에 사업을 시작했습니다/.test(text), text)
  check('FC3b 금액 · 감면율 · 된다는 말 0 — 판단은 세무사', !/만\s*원|억|%|가능성|받으실 수 있습니다|대상입니다|환급/.test(text) && /세무사님 판단이 기준입니다/.test(text), text)
  check('FC3c 우리가 센 금액은 나만 보는 줄에만', c.items.some((i) => /약 [\d,]+만원/.test(i.inner)) && !c.items.some((i) => /만원/.test(i.ask + i.short)), c.items)
  check('FC3d 2025년 뒤 창업이면 두 가지를 같은 해에 못 받을 수 있다는 것도', /어느 쪽이 나은지도/.test(filingText(rec({ establishedAt: '2025-03-02', toolResults: [roster(hc(2, 5))] }), filingCheckOf(rec({ establishedAt: '2025-03-02', toolResults: [roster(hc(2, 5))] }), T)!, T)) && !/어느 쪽이 나은지도/.test(text))

  // 지난 신고서
  const known = { ...grown, customFields: relief(2025, '통합고용세액공제 1,200만원 · 연구인력개발비 세액공제 400만원(법인세 신고서)').customFields } as ClientOpsRecord
  check('FC4 지난해 신고서에 이미 있던 공제는 뺀다(세무사가 안다) · 없던 것은 나만 보기에', ids(known, T) === 'startup' && /2025년 신고서에는 없었어요/.test(filingCheckOf(known, T)!.items[0].inner), filingCheckOf(known, T))
  check('FC4b 이번 해 신고서를 벌써 받았으면 물을 것이 없다', ids({ ...grown, customFields: relief(2026, '통합고용세액공제 1,200만원(법인세 신고서)').customFields } as ClientOpsRecord, T) === '')
  const fell = { ...rec({ representativeBirth: '', toolResults: [roster(hc(9, 6))] }), customFields: relief(2025, '통합고용세액공제 1,200만원(법인세 신고서)').customFields } as ClientOpsRecord
  check('FC5 직원이 줄었고 고용 공제를 받은 적이 있으면 — 다시 낼 것이 있는지', ids(fell, T) === 'staffDown' && /다시 낼 것이 있는지/.test(filingText(fell, filingCheckOf(fell, T)!, T)), filingCheckOf(fell, T))
  check('FC5b 공제를 받은 적이 없으면 줄어든 것만으로 묻지 않는다', ids(rec({ representativeBirth: '', toolResults: [roster(hc(9, 6))] }), T) === '')
  check('FC5c 감면을 받기 어려운 회사(대상이 아닌 업종)에는 창업감면을 묻지 않는다', !ids(rec({ industry: '음식점업 · 커피전문점' }), T).includes('startup') && ids(rec({ industry: '음식점업 · 한식' }), T).includes('startup'))
  check('FC5d 올해 세운 회사는 이번 철에 없음(첫 신고는 내년)', filingRows([rec({ establishedAt: '2027-01-20', toolResults: [roster(hc(0, 3))] })], filingSeason(T), T).length === 0)
  const late = withFactValue(rec({ representativeBirth: '' }), 'researchLab', '기업부설연구소(2027-01-08 인정)', { source: 'meeting', status: 'entered', now: at('2027-01-10') })
  check('FC5e 올해 인정받은 연구소는 지난해 신고에 넣지 않는다', ids(late, T) === '', filingCheckOf(late, T))

  // 목록 — 철 · 누구에게
  const season = filingSeason(T)
  const names = (rs: ClientOpsRecord[], s = season, t = T) => filingRows(rs, s, t).map((r) => r.id).join(',')
  check('FC6 45일 안에 신고하는 곳만 — 2월에는 법인만 · 4월 말에는 개인만', names([grown, solo]) === 'f1' && names([grown, solo], filingSeason('2027-05-03'), '2027-05-03') === 'f2', [names([grown, solo]), names([grown, solo], filingSeason('2027-05-03'), '2027-05-03')])
  check('FC6b 신고 이틀 전까지만 · 1월에는 아직', names([grown], filingSeason('2027-03-30'), '2027-03-30') === '' && names([grown], filingSeason('2027-01-20'), '2027-01-20') === '')
  check('FC6c 말로 열면 아직 멀어도 가장 가까운 신고 하나만(법인과 개인을 섞지 않는다)', names([grown, solo], filingSeason('2027-01-10', true), '2027-01-10') === 'f1')
  check('FC6d 일정표에서 열면 그 업체만', names([grown, solo], greetSeasonNext('2027-01-10', 'tax', 'f2')!, '2027-01-10') === 'f2')
  check('FC6e 끝난 고객 · 보관한 업체 · 이야기한 적 없는 잠재고객은 빼거나 꺼 둔 채', filingRows([{ ...grown, id: 'x', archivedAt: at('2027-01-02') }, { ...grown, id: 'y', status: 'waiting' }, { ...grown, id: 'z', status: 'completed' }] as ClientOpsRecord[], season, T).map((r) => `${r.id}:${r.group}`).join() === 'z:other')
  const rows = filingRows([grown], season, T)
  check('FC7 보낸 표시 — 신고서가 다루는 해 · 한 해에 한 창(넘긴 것은 회사마다)', greetNotice(rows[0], season, rows[0].text).mark.id === 'greet:2026-tax' && filingSeason('2027-03-01').id === filingSeason('2027-05-01').id && filingRows([{ ...grown, notices: { 'greet:2026-tax': '2027-02-18' } } as ClientOpsRecord], season, T)[0].sentOn === '2027-02-18')
  check('FC7b 오늘 차례 — 인사 · 제도 안내 · 주주총회 준비(D-1109) 다음 · 지난해 서류보다 먼저', seasonsNow(T).map((s) => s.kind).join() === 'agm,tax,docs', seasonsNow(T).map((s) => s.kind))

  // 신고가 끝난 뒤 — 신고서
  const told = { ...grown, notices: { 'greet:2026-tax': '2027-02-20' } } as ClientOpsRecord
  const need = (r: ClientOpsRecord, t: string) => yearDocsOf(r, t).map((d) => d.label).join('|')
  check('FC8 보낸 곳은 신고가 끝나면 신고서도 부탁한다 · 신고 전에는 아직', need(told, '2027-04-10').includes('세무조정계산서') && !need(told, '2027-03-10').includes('세무조정계산서') && !need(grown, '2027-04-10').includes('세무조정계산서'), [need(told, '2027-04-10'), need(told, '2027-03-10')])
  check('FC8b 신고서를 받아 읽었으면 부탁하지 않는다 · 지난해에 보낸 표시로 올해 부탁하지 않는다', !need({ ...told, customFields: relief(2026, '통합고용세액공제 900만원(법인세 신고서)').customFields } as ClientOpsRecord, '2027-04-10').includes('세무조정계산서') && !need({ ...grown, notices: { 'greet:2025-tax': '2026-02-20' } } as ClientOpsRecord, '2027-04-10').includes('세무조정계산서'))
  const soloTold = { ...solo, notices: { 'greet:2026-tax': '2027-05-10' } } as ClientOpsRecord
  check('FC8c 개인은 7월부터 종합소득세 신고서', need(soloTold, '2027-07-10').includes('종합소득세 신고서') && !need(soloTold, '2027-06-10').includes('종합소득세 신고서'), need(soloTold, '2027-07-10'))

  // 독립 검토에서 나온 것 — 세무사께 가는 글이 사실과 다르지 않게
  const ask = (r: ClientOpsRecord, t = T) => (filingCheckOf(r, t)?.items ?? []).map((x) => x.ask).join(' / ')
  const nowOnly = rec({ representativeBirth: '', toolResults: [roster({ ...hc(2, 3.66), basis: 'current' })] })
  const partYear = rec({ representativeBirth: '', toolResults: [roster({ ...hc(3.41, 4.75), asOf: '2026-03-10', cur: { year: 2026, total: 4.75, youth: 1, actualMonths: 2 } })] })
  check('FC11 지금 직원만 있는 명부 · 연중 명부로는 늘었습니다 라고 하지 않는다 — 확인해 달라고만', [nowOnly, partYear].every((r) => !/늘었습니다/.test(ask(r)) && /늘었는지 월별 4대보험 인원으로 확인/.test(ask(r)) && !/\d명/.test(ask(r))), [ask(nowOnly), ask(partYear)])
  const care = (r: ClientOpsRecord, t = T, wide = false) => filingRows([r], filingSeason(t, wide), t)[0]?.care?.join(' / ') ?? ''
  check('FC11b 그 숫자와 까닭은 보내기 전에 볼 것에(금액이 아니라 누구에게나)', /2025년 평균 2명 → 2026년 평균 3\.66명/.test(care(nowOnly)) && /그만둔 사람이 빠진/.test(care(nowOnly)) && /그 뒤 달은 어림/.test(care(partYear)) && !/만원/.test(care(nowOnly)), [care(nowOnly), care(partYear)])
  check('FC11c 아직 끝나지 않은 해의 직원 수는 쓰지 않는다', !ask(rec({ representativeBirth: '', toolResults: [roster({ ...hc(3, 5, 2027), asOf: '2027-06-01' })] }), '2027-06-20').includes('상시근로자'), ask(rec({ toolResults: [roster(hc(3, 5, 2027))] }), '2027-06-20'))
  const lab = (v: string, o: object = {}) => withFactValue(rec({ representativeBirth: '', ...o }), 'researchLab', v, { source: 'meeting', status: 'entered', now: at('2026-05-01') })
  const noLab = ['설립 준비 중', '2027년 9월 설립 예정', '신청 중', '미설립', '없어요', '인정 취소(2026-05-01)', '연구소 설립 검토', '인정 심사 중']
  check('FC12 준비 · 예정 · 신청 · 취소한 연구소를 있다고 하지 않는다', noLab.every((v) => ask(lab(v)) === ''), noLab.map((v) => `${v} → ${ask(lab(v))}`))
  check('FC12b 있는 연구소는 그대로', ['기업부설연구소(2025-03-10 인정)', '있음', '연구개발전담부서 2024.5.2 인정', '2024-05-02 인정 · 변경신고 예정'].every((v) => /가 있습니다/.test(ask(lab(v)))), ask(lab('있음')))
  const notYet = ['인정받을 예정', '인정서 없음', '2027년 인정 목표', '2026년 불인정', '아직 없음', '관심 있음', '검토 중', '폐지', '만료', '기업부설연구소 (설립 예정)', '신청했는데 탈락']
  check('FC12d 없거나 아직 아닌 연구소를 세무사께 있다고 하지 않는다', notYet.every((v) => ask(lab(v)) === ''), notYet.map((v) => `${v} → ${ask(lab(v))}`))
  const has = ['있음(연구원 1명 충원 예정)', '있음, 벤처 신청 중', '보유 (주소 변경 신고 준비 중)', '2025년 신청, 2026-03-02 인정', '전담부서 있음 · 연구소로 전환 준비']
  check('FC12e 있는 연구소 뒤에 붙은 다른 예정 때문에 없다고 하지 않는다', has.every((v) => /가 있습니다/.test(ask(lab(v)))), has.map((v) => `${v} → ${ask(lab(v))}`))
  const march = { customFields: [{ id: 'm', group: 'identity', label: '결산월', value: '3월' }] }
  check('FC12c 결산이 끝난 뒤 인정받은 연구소는 그 사업연도에 없던 것이다(3월 결산 · 5월 인정)', ask(lab('기업부설연구소(2027-05-10 인정)', march), '2027-06-01') === '' && /있습니다/.test(ask(lab('기업부설연구소(2027-03-10 인정)', march), '2027-06-01')), ask(lab('기업부설연구소(2027-05-10 인정)', march), '2027-06-01'))
  const said = (k: string) => rec({ decided: { [`scn.${k}`]: { a: 'yes', at: at('2026-05-01') } } })
  check('FC13 이어받은 사업 · 같은 업종 재창업이라고 답한 곳에는 창업감면을 묻지 않는다', ids(said('acquired'), T) === '' && ids(said('reopened'), T) === '', [ids(said('acquired'), T), ids(said('reopened'), T)])
  check('FC13b 법인전환이라고 답한 곳은 시작했습니다 가 아니라 바꿨습니다 · 남은 기간', /2024년 3월에 개인사업을 법인으로 바꿨습니다\. 창업중소기업 세액감면의 남은 기간을 이어받을 수 있는지/.test(ask(said('conversion'))) && /개인사업을 처음 시작한 날이 기록에 없어요/.test(care(said('conversion'))), [ask(said('conversion')), care(said('conversion'))])
  check('FC14 아직 먼 신고를 미리 열면 — 몇 년인지 적고 · 오늘 화면에서 다시 알린다고', /2028년 3월 31일까지 2027년분/.test(filingText(grown, filingCheckOf(grown, '2027-06-20')!, '2027-06-20')) && /아직 \d+일 남았어요/.test(care(grown, '2027-06-20', true)), care(grown, '2027-06-20', true))
  const early = { ...grown, notices: { 'greet:2027-tax': '2027-06-20' } } as ClientOpsRecord
  check('FC14b 미리 보낸 것은 정작 신고 앞에 사라지지 않는다 · 신고서는 신고 뒤에 부탁한다', filingRows([early], filingSeason('2028-02-20'), '2028-02-20')[0]?.sentOn === '' && filingRows([early], filingSeason('2027-06-20', true), '2027-06-20')[0]?.sentOn === '2027-06-20' && yearDocsOf(early, '2028-04-10').some((d) => d.id === 'return'), filingRows([early], filingSeason('2028-02-20'), '2028-02-20')[0])
  const sept = rec({ customFields: [{ id: 'm', group: 'identity', label: '결산월', value: '9월 30일' }] })
  const markOn = (t: string) => nextFiling(sept, clientFacts(sept, new Date(`${t}T00:00:00`)), t)
  check('FC15 신고일이 새해로 밀려도 해마다 다른 표시(9월 결산)', markOn('2028-12-01')?.mark === 'greet:2028-tax' && markOn('2029-12-01')?.mark === 'greet:2029-tax', [markOn('2028-12-01'), markOn('2029-12-01')])
  check('FC16 결산월을 모르는 법인은 12월 결산으로 봤다고 밝힌다 · 적혀 있으면 안 적는다', /\(12월 결산 기준\)/.test(text) && /결산월이 기록에 없어/.test(care(grown)) && !/12월 결산 기준/.test(filingText(sept, filingCheckOf(sept, '2028-12-01')!, '2028-12-01')), care(grown))
  const months: [string, number | null][] = [['1월 1일 ~ 12월 31일', 12], ['매년 1월 1일부터 12월 31일까지', 12], ['7월 1일 ~ 6월 30일', 6], ['4월~3월', 3], ['2026-01-01 ~ 2026-12-31', 12], ['6월 30일', 6], ['12/31', 12], ['2026-12', 12], ['12월말', 12], ['매년 3월말', 3], ['12월 결산법인', 12], ['6월 · 12월', null], ['1월 1일', null], ['모름', null]]
  check('FC18 결산월 — 기간으로 적었으면 끝나는 달 · 시작한 날이나 헷갈리는 글은 모르는 것으로', months.every(([v, want]) => monthIn(v) === want), months.map(([v]) => `${v} → ${monthIn(v)}`))
  // 신고 사흘 전에 다른 글이 갔다 — 쉬었다가는 신고가 지난다
  const told3 = { ...grown, notices: { 'fee:x': '2027-03-27' } } as ClientOpsRecord
  const restOn = (t: string) => greetRows([told3], filingSeason(t), t)[0]?.rest ?? ''
  check('FC19 신고 직전에는 쉬지 않는다 · 아직 넉넉하면 쉰다', restOn('2027-03-28') === '' && restOn('2027-03-29') === '' && /부터$/.test(greetRows([{ ...grown, notices: { 'fee:x': '2027-03-01' } } as ClientOpsRecord], filingSeason('2027-03-02'), '2027-03-02')[0]?.rest ?? ''), [restOn('2027-03-28'), restOn('2027-03-29')])
  const older = { ...grown, customFields: relief(2024, '창업중소기업 세액감면 300만원(법인세 신고서)').customFields } as ClientOpsRecord
  check('FC17 바로 앞 해가 아니어도 세무사가 이미 아는 공제는 묻지 않는다', !ids(older, T).includes('startup') && ids(older, T).includes('staff'), ids(older, T))

  // 말
  const cmd = (s: string) => {
    const r = planCommand(s, { today: T, clients: [] } as never)
    return r && r.kind === 'open' ? r.path : (r?.kind ?? '')
  }
  const yes = ['세금 신고 전에 확인할 고객 누구야', '법인세 신고 전 확인 보내자', '고객들한테 세금 신고 전에 챙길 거 보내 줘', '종합소득세 신고 전에 확인할 업체 어디야', '세금 신고 전 확인 열어 줘', '법인세 신고 전에 세무사한테 전할 글 줘', '소득세 신고 전 확인 문구 줘', '법인세 신고 전에 세무사님께 보낼 쪽지 만들어 줘']
  check('FC9 말로 연다', yes.every((s) => cmd(s) === '/?greet=tax'), yes.map((s) => `${s} → ${cmd(s)}`))
  const one = (s: string) => {
    const r = planCommand(s, { today: T, clients: [{ id: 'f1', companyName: '한빛정밀(주)', representativeName: '김한빛' }, { id: 'f2', companyName: '다움에너지', representativeName: '' }] } as never)
    return r && r.kind === 'open' ? r.path : (r?.kind ?? '')
  }
  const ones = ['한빛정밀 세금 신고 전 확인 보내 줘', '한빛정밀 법인세 신고 전에 세무사한테 전할 글 줘']
  check('FC9c 업체를 말하면 그 업체 것만', ones.every((s) => one(s) === '/?greet=tax&only=f1'), ones.map((s) => `${s} → ${one(s)}`))
  const not = ['법인세 신고 전에 뭐 확인해야 돼', '세금 신고 언제야', '법인세 신고 전에 어떻게 준비해', '내일 세금 신고 전 확인 보내기 넣어 줘', '세금 신고 안내 글 릴스 대본 써 줘']
  const topics = ['법인세 신고 전 확인 블로그 글', '세금 신고 전에 챙길 것 릴스 대본 써 줘', '법인세 신고 전에 챙길 공제 안내', '한빛정밀 법인세 신고 전에 확인할 서류 요청 문구 줘', '종합소득세 신고 전 확인 카드뉴스 만들어 줘']
  check('FC9d 글감 · 서류 부탁은 가로채지 않는다', topics.every((s) => !one(s).startsWith('/?greet=tax')), topics.map((s) => `${s} → ${one(s)}`))
  check('FC9b 방법 · 날짜 · 할 일 · 글 주제는 받지 않는다', not.every((s) => cmd(s) !== '/?greet=tax'), not.map((s) => `${s} → ${cmd(s)}`))
  const plan = (r: ClientOpsRecord) => buildYearPlan(r, [], [], T).months.flatMap((m) => m.items).find((x) => x.id === 'tx:filing' || x.id === 'yd:filing')
  check('FC10 1년 일정표의 신고 줄에서 바로 — 계약 고객이고 확인할 것이 있을 때만', plan(grown)?.path === '/?greet=tax&only=f1' && !plan({ ...grown, status: 'waiting' } as ClientOpsRecord)?.path && !plan(rec({ representativeBirth: '', establishedAt: '2024-03-02' }))?.path, plan(grown))
}
