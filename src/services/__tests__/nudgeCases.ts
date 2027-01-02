/** D-1103 한 분께 안내가 몰리지 않게 — 다시 부탁하는 간격 · 한 업체 한 통 · 급하지 않은 안내는 쉬었다가(인사 묶음에서 돌린다) */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { greetNotice, greetRows, lastTold, seasonsNow } from '../greeting'
import { CALL_HINT, longAsked, nudgeRest } from '../nudgeRest'
import { outboundNotices, withNoticeSent, type OutboundNotice } from '../outbound'

const AT = '2026-06-01T00:00:00.000Z'
const mk = (o: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '가람정밀', representativeName: '정가람', contactPhone: '010-1111-2222', status: 'active', createdAt: AT, updatedAt: AT, contract: { signedAt: '2026-06-01' }, industry: '금속가공 제조업', employeeCount: '9', ...o })
const req = (id: string, sentAt: string, labels: string[], over: Record<string, unknown> = {}) => ({ id, sentAt, sentAtIso: `${sentAt}T01:00:00.000Z`, title: '서류 요청', items: labels.map((label) => ({ label, where: '' })), ...over })
const fee = (id: string, label: string, dueDate: string, over: Record<string, unknown> = {}) => ({ id, label, amount: 2_000_000, dueDate, status: 'pending', ...over })
const day = (from: string, n: number): string => new Date(Date.parse(`${from}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** 누르는 대로 다 보냈을 때 — 그 종류가 나간 날 */
function run(rec: ClientOpsRecord, kind: OutboundNotice['kind'], from: string, days: number): { on: string[]; seen: OutboundNotice[]; last: ClientOpsRecord } {
  let cur = rec
  const on: string[] = []
  const seen: OutboundNotice[] = []
  for (let i = 0; i < days; i++) {
    const today = day(from, i)
    for (const n of outboundNotices([cur], today).filter((x) => x.kind === kind)) {
      on.push(today)
      seen.push(n)
      cur = withNoticeSent(cur, n, today, `${today}T01:00:00.000Z`).record
    }
  }
  return { on, seen, last: cur }
}

export function runNudge(check: (name: string, ok: boolean, detail?: unknown) => void): void {
  check('ND1 쉬는 날 수 — 처음은 정해 둔 만큼 · 그 뒤는 기다린 만큼 · 돈은 두 주까지', nudgeRest(3, '2027-01-04', '2027-01-04') === 3 && nudgeRest(3, '2027-01-04', '2027-01-10') === 6 && nudgeRest(7, '2027-01-04', '2027-02-04', 14) === 14 && nudgeRest(3, '2027-01-04', '2027-01-02') === 3)
  check('ND1b 전화를 권할 때 — 두 번 넘게 · 열흘 넘게', !longAsked(3, '2027-01-04', '2027-01-07', '2027-01-20') && longAsked(3, '2027-01-04', '2027-01-10', '2027-01-16') && !longAsked(3, '2027-01-04', '2027-01-08', '2027-01-09'))

  const one = run(mk({ docRequests: [req('r1', '2027-01-04', ['부가세 증명'])] }), 'docs', '2027-01-04', 90)
  check('ND2 안 오는 서류 — 석 달에 아홉 번 안쪽(3 · 6 · 12 · 24일째 · 그 뒤로는 두 주마다)', one.on.slice(0, 5).join() === ['2027-01-07', '2027-01-10', '2027-01-16', '2027-01-28', '2027-02-11'].join() && one.on.length <= 9, one.on)
  // 사람이 오래된 요청을 다시 부탁한 뒤 — 기다린 만큼(91일) 쉬면 석 달 동안 조용했다
  const old = mk({ docRequests: [req('r1', '2027-01-04', ['부가세 증명'], { resentAt: '2027-04-05' })] })
  const next = Array.from({ length: 30 }, (_, i) => day('2027-04-05', i)).find((d) => outboundNotices([old], d).some((n) => n.kind === 'docs'))
  check('ND2c 석 달 전 요청을 오늘 다시 부탁하면 두 주 안에 다시 알려 준다', next === '2027-04-19', next)
  // 일부를 보내 주셔서 '받았어요' 를 드린 뒤에는 처음부터 다시 센다
  const part = mk({ docRequests: [req('r1', '2027-01-04', ['부가세 증명', '임대차 메모'], { resentAt: '2027-02-22' })], notices: { 'got:r1:1': '2027-02-22' } })
  const after = Array.from({ length: 30 }, (_, i) => day('2027-02-22', i)).find((d) => outboundNotices([part], d).some((n) => n.kind === 'docs')) ?? ''
  check('ND2d 일부를 보내 주신 뒤에는 사흘부터 · 전화를 권하지 않는다', after === '2027-02-25' && !outboundNotices([part], after).find((n) => n.kind === 'docs')?.doubt, after)
  check('ND2b 몇 번 부탁드린 뒤에는 전화를 권한다 — 화면에만 · 고객 글에는 없다', !one.seen[0].doubt && !one.seen[1].doubt && one.seen[2].doubt === CALL_HINT && one.seen.every((n) => !n.text.includes('전화로')), one.seen.map((n) => n.doubt))

  const two = run(mk({ docRequests: [req('r1', '2027-01-04', ['부가세 증명', '임대차 메모']), req('r2', '2027-01-06', ['대표님 생년월일', '부가세 증명'])] }), 'docs', '2027-01-04', 60)
  check('ND3 요청이 둘이어도 한 날에 한 통 — 같은 서류는 한 번', new Set(two.on).size === two.on.length && two.seen.some((n) => n.title.startsWith('서류 3가지') && (n.text.split('[세무사무소')[0].match(/부가세 증명/g) ?? []).length === 1), two.seen.map((n) => n.title))
  check('ND3b 사흘 안에 또 보내지 않는다', two.on.every((d, i) => i === 0 || Date.parse(d) - Date.parse(two.on[i - 1]) >= 3 * 86_400_000), two.on)
  const both = two.seen.find((n) => n.mark.type === 'resend' && n.mark.more?.length)
  const base = mk({ docRequests: [req('r1', '2027-01-04', ['부가세 증명']), req('r2', '2027-01-06', ['대표님 생년월일'])] })
  const joint = outboundNotices([base], '2027-01-09').find((n) => n.kind === 'docs')
  const sent = joint ? withNoticeSent(base, joint, '2027-01-09', '2027-01-09T01:00:00.000Z') : null
  check('ND4 [보냈어요] — 모은 요청 모두 다시 부탁한 날 · 되돌리면 모두 그 전으로', !!both && !!sent && sent.record.docRequests?.every((r) => r.resentAt === '2027-01-09') === true && sent.undo(sent.record).docRequests?.every((r) => r.resentAt === undefined) === true, joint?.mark)
  check('ND4b 부탁한 날이 다르면 글은 앞서 부탁드린 자료로', /앞서 부탁드린 자료 중 아래 2가지/.test(joint?.text ?? ''), joint?.text)

  const late = run(mk({ fees: [fee('f1', '계약금', '2027-01-04'), fee('f2', '중도금', '2027-01-08')] }), 'fee', '2027-01-04', 88)
  check('ND5 밀린 돈이 둘 — 이레 안에 두 통은 처음 말씀드리는 돈이 있을 때만 · 석 달에 열 번 안쪽', late.on.length <= 10 && late.on.filter((d, i) => i > 0 && Date.parse(d) - Date.parse(late.on[i - 1]) < 7 * 86_400_000).length <= 1, late.on)
  check('ND5b 같이 밀리면 한 통에 둘 다', late.seen.filter((n) => /2건 400만원/.test(n.title)).length >= 4, late.seen.map((n) => n.title))
  check('ND5c 두 주보다 더 놓아 두지는 않는다', late.on.every((d, i) => i === 0 || Date.parse(d) - Date.parse(late.on[i - 1]) <= 14 * 86_400_000), late.on)
  const fresh = mk({ fees: [fee('f1', '계약금', '2027-01-04'), fee('f3', '잔금', '2027-01-15')], notices: { 'fee:f1': '2027-01-11' } })
  check('ND5d 새로 말씀드릴 돈이 있으면 이레를 기다리지 않고 · 밀린 돈도 같이', outboundNotices([fresh], '2027-01-15').filter((n) => n.kind === 'fee').map((n) => n.title).join() === '받을 돈 2건 400만원 · 예정일 11일 지남', outboundNotices([fresh], '2027-01-15').map((n) => n.title))
  const justNow = { ...fresh, notices: { 'fee:f1': '2027-01-14' } }
  check('ND5e 어제 말씀드린 돈은 또 적지 않는다', outboundNotices([justNow], '2027-01-15').filter((n) => n.kind === 'fee').map((n) => n.title).join() === '잔금 200만원 · 오늘 입금 예정', outboundNotices([justNow], '2027-01-15').map((n) => n.title))

  const wait = run(mk({ services: { venture: { status: 'waiting_client', waitingSince: '2027-01-04T00:00:00.000Z', updatedAt: AT } } }), 'reply', '2027-01-04', 70)
  check('ND6 회신 부탁 — 7 · 14 · 28 · 56일째', wait.on.length === 4 && wait.on[0] === '2027-01-11' && wait.on[3] === '2027-03-01', wait.on)

  // 급하지 않은 안내는 다른 글이 간 지 사흘 뒤에
  const c = mk()
  const law = (r: ClientOpsRecord, today: string) => {
    const s = seasonsNow(today).find((x) => x.kind === 'law')
    return s ? greetRows([r], s, today).find((x) => x.id === 'c1') : undefined
  }
  const greeted = { ...c, notices: { 'greet:2027-year': '2027-01-04' } }
  check('ND7 새해 인사를 보낸 날 — 올해 달라진 것은 1/7부터', law(greeted, '2027-01-04')?.rest === '오늘 새해 인사 보냄 · 1/7부터' && law(greeted, '2027-01-06')?.rest === '1/4 새해 인사 보냄 · 1/7부터' && !law(greeted, '2027-01-07')?.rest && !law(c, '2027-01-04')?.rest, [law(greeted, '2027-01-04'), law(greeted, '2027-01-06')])
  check('ND7b 철이 곧 끝나면 쉬지 않는다', !law({ ...c, notices: { 'fee:x': '2027-01-28' } }, '2027-01-28')?.rest)
  check('ND7c 서류를 부탁한 날도 센다', law({ ...c, docRequests: [req('r1', '2027-01-04', ['부가세 증명'])] } as ClientOpsRecord, '2027-01-05')?.rest === '1/4 서류 부탁 보냄 · 1/7부터', law({ ...c, docRequests: [req('r1', '2027-01-04', ['부가세 증명'])] } as ClientOpsRecord, '2027-01-05'))
  const year = seasonsNow('2027-01-04').find((x) => x.kind === 'year')
  check('ND7d 인사는 쉬지 않는다', !!year && !greetRows([{ ...c, notices: { 'fee:x': '2027-01-04' } }], year, '2027-01-04')[0]?.rest)
  const row = law(c, '2027-01-04')
  const s = seasonsNow('2027-01-04').find((x) => x.kind === 'law')
  check('ND7e 보낸 줄에는 쉬는 표시가 없다 · 마지막으로 보낸 글은 이번 철 것을 빼고', !!row && !!s && !law(withNoticeSent(c, greetNotice(row, s, row.text), '2027-01-04', '2027-01-04T01:00:00.000Z').record, '2027-01-04')?.rest && lastTold([greeted], '2027-01-05', 'greet:2027-year') === null)
}
