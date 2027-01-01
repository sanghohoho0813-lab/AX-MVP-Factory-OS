/**
 * D-1104 해마다의 결산 → 지난해와 견주기. 재무제표 글 하나에 경우 하나. customerFacts.test.ts 가 부른다.
 */
import type { ClientOpsRecord, DocumentKey } from '../../types/clientOps'
import { normalizeClientOps, withCustomField, withDocUploadLog, withDocument } from '../clientOpsService'
import { analyzeUploadedDocs, docUploadLogOf } from '../docAutoAnalyze'
import { readFact, withFactValue } from '../customerFacts'
import { withoutDocAndTrace } from '../docTransfer'
import { finLine, finSignals, finYearsOf, readFinLine, shortFin } from '../finYears'
import { freshFinYear } from '../finLight'
import { buildFinSheet, finKakao, finNotice, finSay, finShift } from '../finCompare'
import { normalizeNotices, withNoticeSent } from '../outbound'
import { policyEvidence } from '../policyEvidence'
import { clientFacts } from '../../tools/shared/clientPrefill'
import { meetingScript } from '../consultTalk'

type Check = (name: string, ok: boolean, detail?: string) => void

const AT = '2027-04-10T00:00:00.000Z'
const TODAY = '2027-04-10'
const mk = (o: object = {}): ClientOpsRecord => normalizeClientOps({ id: 'f1', companyName: '한빛정밀(주)', representativeName: '김한빛', status: 'active', createdAt: '2026-01-02T00:00:00.000Z', updatedAt: AT, establishedAt: '2018-03-02', businessCategory: '제조업', ...o } as never)

type Two = readonly [number, number]
interface Fs {
  ta: Two
  tl: Two
  rev: Two
  cos: Two
  sga: Two
  int: Two
  tax?: Two
  loan?: Two
  re?: Two
}
/** 두 해가 나란한 재무제표 글(원 단위 · 음수는 괄호) — 합계는 여기서 맞춘다 */
export function fsText(year: number, no: number, v: Fs, name = '한빛정밀(주)'): string {
  const n = (x: number) => (x < 0 ? `(${(-x).toLocaleString('en-US')})` : x.toLocaleString('en-US'))
  const row = (f: (i: 0 | 1) => number) => `${n(f(0))} ${n(f(1))}`
  const gp = (i: 0 | 1) => v.rev[i] - v.cos[i]
  const op = (i: 0 | 1) => gp(i) - v.sga[i]
  const pre = (i: 0 | 1) => op(i) - v.int[i]
  const tax = (i: 0 | 1) => v.tax?.[i] ?? 0
  return `재 무 상 태 표
제 ${no}(당)기 ${year}년 12월 31일 현재
제 ${no - 1}(전)기 ${year - 1}년 12월 31일 현재
회사명 : ${name}   (단위 : 원)
자산총계 ${row((i) => v.ta[i])}
주임종단기채권 ${row((i) => v.loan?.[i] ?? 0)}
부채총계 ${row((i) => v.tl[i])}
미처분이익잉여금 ${row((i) => v.re?.[i] ?? 0)}
자본총계 ${row((i) => v.ta[i] - v.tl[i])}
손 익 계 산 서
제 ${no}(당)기 ${year}년 1월 1일부터 ${year}년 12월 31일까지
제 ${no - 1}(전)기 ${year - 1}년 1월 1일부터 ${year - 1}년 12월 31일까지
Ⅰ. 매출액 ${row((i) => v.rev[i])}
Ⅱ. 매출원가 ${row((i) => v.cos[i])}
Ⅲ. 매출총이익 ${row(gp)}
Ⅳ. 판매비와관리비 ${row((i) => v.sga[i])}
Ⅴ. 영업이익 ${row(op)}
이자비용 ${row((i) => v.int[i])}
Ⅷ. 법인세차감전순이익 ${row(pre)}
Ⅸ. 법인세비용 ${row(tax)}
Ⅹ. 당기순이익 ${row((i) => pre(i) - tax(i))}
`
}
const E = 100_000_000
const GROW: Fs = { ta: [4_120_000_000, 3_400_000_000], loan: [180_000_000, 120_000_000], tl: [2_900_000_000, 2_180_000_000], re: [900_000_000, 820_000_000], rev: [5_234_000_000, 4_712_000_000], cos: [3_820_000_000, 3_210_000_000], sga: [1_163_000_000, 1_120_000_000], int: [96_000_000, 61_000_000], tax: [20_000_000, 50_000_000] }
const LOSS: Fs = { ta: [10 * E, 11 * E], tl: [12 * E, 10.5 * E], re: [-4 * E, -1.5 * E], rev: [15 * E, 20 * E], cos: [12 * E, 15 * E], sga: [5 * E, 5.6 * E], int: [0.4 * E, 0.35 * E] }

interface Up {
  text: string
  fileName: string
  key?: DocumentKey
  method?: string
}
let seq = 0
const up = async (r: ClientOpsRecord, ...docs: Up[]): Promise<ClientOpsRecord> => {
  const a = await analyzeUploadedDocs(r, docs.map((d) => ({ key: 'financialStatements', method: 'pdf', docSure: true, ...d })) as never, { now: AT, today: TODAY, makeId: () => `t${(seq += 1)}` } as never)
  return withDocUploadLog(a.record, { ...docUploadLogOf(a.record, a.summary, `log${(seq += 1)}`), at: AT })
}
const field = (r: ClientOpsRecord, label: string) => r.customFields.find((f) => f.label === label)?.value ?? ''

export async function finYearCases(check: Check): Promise<void> {
  /* ── 한 줄 쓰고 읽기 ── */
  const v = { revenue: 5_234_000_000, netIncome: -95_000_000, totalAssets: 10 * E }
  const back = readFinLine(finLine(v, '재무제표'))
  check('D-1104 결산 한 줄 — 쓰고 다시 읽으면 같은 숫자(손실도)', JSON.stringify(back.values) === JSON.stringify(v) && back.source === '재무제표', JSON.stringify(back))
  check("D-1104 사람이 고친 글도 — '매출 52억 / 순이익 -3천만원'", readFinLine('매출 52억 / 순이익 -3천만원').values.revenue === 52 * E && readFinLine('매출 52억 / 순이익 -3천만원').values.netIncome === -30_000_000)
  check('D-1104 올린 뒤 요약은 짧게', shortFin(finLine({ ...v, operatingProfit: 1e8 }, '재무제표')).endsWith('외 2가지'), shortFin(finLine({ ...v, operatingProfit: 1e8 }, '재무제표')))

  /* ── 재무제표 한 장 = 두 해 ── */
  const one = await up(mk(), { text: fsText(2026, 9, GROW), fileName: '재무제표2026.pdf' })
  const ys = finYearsOf(one)
  check('D-1104 재무제표 한 장에서 두 해 — 올해와 전기', ys.map((y) => y.year).join() === '2026,2025' && ys[0].values.revenue === 5_234_000_000 && ys[1].values.revenue === 4_712_000_000 && ys[0].values.operatingProfit === 251_000_000 && ys[1].values.interest === 61_000_000, JSON.stringify(ys))
  check('D-1104 회사 정보 매출은 예전처럼 최근 한 해', readFact(one, 'revenue')?.value === '5234000000' || readFact(one, 'revenue')?.display === '52억 3,400만원', JSON.stringify(readFact(one, 'revenue')))
  const again = await up(one, { text: fsText(2026, 9, GROW), fileName: '재무제표2026(1).pdf' })
  check('D-1104 같은 서류를 또 올려도 줄이 늘지 않는다', again.customFields.filter((f) => f.label.startsWith('결산 ')).length === 2)
  const three = await up(one, { text: fsText(2025, 8, { ...GROW, ta: [3_400_000_000, 30 * E], tl: [2_180_000_000, 20 * E], rev: [4_712_000_000, 41 * E], cos: [3_210_000_000, 29 * E], sga: [1_120_000_000, 10 * E], int: [61_000_000, 50_000_000], tax: [50_000_000, 30_000_000] }), fileName: '재무제표2025.pdf' })
  check('D-1104 그 앞 해 재무제표를 나중에 올리면 세 해', finYearsOf(three).map((y) => `${y.year}:${y.values.revenue}`).join() === '2026:5234000000,2025:4712000000,2024:4100000000')
  const merged = await up(mk(), { text: `${fsText(2026, 9, GROW)}\f${fsText(2025, 8, { ...GROW, ta: [3_400_000_000, 30 * E], tl: [2_180_000_000, 20 * E], rev: [4_712_000_000, 41 * E], cos: [3_210_000_000, 29 * E], sga: [1_120_000_000, 10 * E], int: [61_000_000, 50_000_000], tax: [50_000_000, 30_000_000] })}`, fileName: '3개년 재무제표.pdf' })
  check('D-1104 몇 해를 합친 PDF 한 장도 해마다', finYearsOf(merged).map((y) => `${y.year}:${y.values.revenue}`).join() === '2026:5234000000,2025:4712000000,2024:4100000000', JSON.stringify(finYearsOf(merged).map((y) => [y.year, y.values.revenue])))

  /* ── 한 해가 아닌 것 · 첫해 · 스캔 ── */
  const june = await up(mk(), { text: fsText(2026, 9, GROW).replaceAll('12월 31일', '6월 30일'), fileName: '재무제표.pdf' })
  check('D-1104 6월까지의 재무제표는 한 해로 쓰지 않는다', finYearsOf(june).length === 0 && !field(june, '결산 2026년') && june.docUploads[0].warnings.some((w) => w.includes('6월까지')), JSON.stringify(june.docUploads[0].warnings))
  check('D-1104 반년 치 매출을 회사 매출로 바로 넣지 않고 까닭과 함께 묻는다', !readFact(june, 'revenue')?.value && (june.factInbox ?? []).some((c) => c.key === 'revenue' && (c.note ?? '').includes('6월까지')), JSON.stringify(june.factInbox))
  const juneLater = await up(one, { text: fsText(2027, 10, { ...GROW, rev: [20 * E, 5_234_000_000] }).replaceAll('12월 31일', '6월 30일'), fileName: '재무제표.pdf' })
  check('D-1104 한 해 결산이 있으면 반년 치가 밀어내지 않는다', readFact(juneLater, 'revenue')?.value === readFact(one, 'revenue')?.value && !(juneLater.factInbox ?? []).some((c) => c.key === 'revenue'))
  const draft = await up(mk(), { text: fsText(2026, 9, GROW), fileName: '가결산_2026.pdf' })
  check('D-1104 가결산은 지난해 비교에 쓰지 않는다', finYearsOf(draft).length === 0 && draft.docUploads[0].warnings.some((w) => w.includes('가결산')))
  const young = await up(mk({ establishedAt: '2025-05-10' }), { text: fsText(2026, 2, { ta: [13 * E, 6 * E], tl: [7 * E, 4 * E], rev: [26 * E, 9 * E], cos: [18 * E, 6.5 * E], sga: [5.6 * E, 2.2 * E], int: [0.2 * E, 0.05 * E] }), fileName: 'a.pdf' })
  const ySheet = buildFinSheet(young)
  check('D-1104 첫해는 몇 달치인지 밝히고 금액을 견주지 않는다', ySheet?.heads[0] === '2025년(8개월)' && ySheet.rows.find((r) => r.key === 'revenue')?.diff === '' && ySheet.lines[0].includes('8개월치') && !ySheet.lines.some((l) => l.startsWith('매출이')), JSON.stringify(ySheet?.lines))
  const scan = await up(mk(), { text: fsText(2026, 9, { ...GROW, rev: [5_234_000_000, 4_712_000_000] }).replace('5,234,000,000', '5,284,000,000'), fileName: 'c.pdf', method: 'ocr' })
  check('D-1104 스캔은 검산이 맞은 칸만 — 잘못 읽은 매출은 넣지 않는다', finYearsOf(scan)[0]?.values.revenue !== 5_284_000_000 && finYearsOf(scan)[0]?.values.totalAssets === 4_120_000_000, JSON.stringify(finYearsOf(scan)[0]))
  const other = await up(mk({ businessNumber: '120-81-47521' }), { text: fsText(2026, 9, GROW, '다른회사(주)'), fileName: '다른회사 재무제표.pdf' })
  check('D-1104 이름이 다른 회사의 재무제표는 이 회사 결산이 아니다', !field(other, '결산 2026년'), field(other, '결산 2026년'))

  /* ── 사람이 고친 줄 ── */
  const cf = one.customFields.find((f) => f.label === '결산 2025년')!
  const edited = withCustomField(one, { ...cf, value: '매출 47억 2,000만원 — 세무사 확인' })
  const after = await up(edited, { text: fsText(2026, 9, GROW), fileName: '재무제표2026.pdf' })
  const y25 = finYearsOf(after).find((y) => y.year === 2025)
  check('D-1104 사람이 고친 결산 줄은 덮지 않고 빈 칸만 채운다', y25?.values.revenue === 4_720_000_000 && y25.values.netIncome === 271_000_000, JSON.stringify(y25))
  check('D-1104 회사 정보에서 직접 고친 매출이 그 해 숫자로', finYearsOf(withFactValue(one, 'revenue', '5300000000', { source: 'manual', asOf: '2026', now: AT }))[0].values.revenue === 5_300_000_000)

  /* ── 잘못 온 서류를 옮기면 ── */
  const [log] = one.docUploads
  const filed = withDocument({ ...one, docUploads: [{ ...log, placed: [{ fileName: '재무제표2026.pdf', label: '재무제표', other: false, numbered: false, key: 'financialStatements' }] }] }, 'financialStatements', { received: true, fileName: '재무제표2026.pdf', storagePath: 'x/재무제표2026.pdf', uploadedAt: AT } as never)
  const moved = withoutDocAndTrace(filed, 'financialStatements', true, AT)
  check('D-1104 잘못 온 재무제표를 다른 업체로 옮기면 결산 줄도 걷힌다', finYearsOf(moved).length === 0 && !field(moved, '결산 2026년') && !field(moved, '결산 2025년'), JSON.stringify(finYearsOf(moved)))
  const kept = withoutDocAndTrace({ ...filed, customFields: filed.customFields.map((f) => (f.label === '결산 2026년' ? { ...f, value: '매출 50억원 — 세무사 확인' } : f)) }, 'financialStatements', true, AT)
  check('D-1104 사람이 고친 결산 줄은 옮겨도 남긴다', field(kept, '결산 2026년') === '매출 50억원 — 세무사 확인')

  /* ── 견준 한 장 ── */
  const s = buildFinSheet(three)!
  const row = (k: string) => s.rows.find((r) => r.key === k)!
  check('D-1104 세 해를 나란히 · 달라진 만큼은 최근 두 해', s.heads.join() === '2024년,2025년,2026년' && row('revenue').diff === '+5억 2,200만원(+11%)' && row('debt').cells.join() === '200%,179%,238%', JSON.stringify([row('revenue'), row('debt')]))
  check('D-1104 읽어 드릴 문장 — 해를 그대로 적는다(지난해라고 하지 않는다)', s.lines.includes('1억원어치를 팔 때 남는 영업이익이 811만원에서 480만원으로 줄었습니다(영업이익률 8.1% → 4.8%).') && s.lines.includes('영업이익이 이자비용의 2.6배입니다(2025년 6.3배).') && ![...s.lines, ...s.asks, ...s.notes].some((l) => /지난해|작년/.test(l)), JSON.stringify(s.lines))
  check('D-1104 가지급금 · 잉여금은 나만 보기에만', buildFinSheet(one)!.inner.some((l) => l.startsWith('가지급금 1억 2,000만원 → 1억 8,000만원')) && ![...s.rows.map((r) => r.label), ...s.lines, ...s.asks].some((l) => /가지급금|잉여금/.test(l)))
  const loss = await up(mk(), { text: fsText(2026, 9, LOSS), fileName: 'b.pdf' })
  const l = buildFinSheet(loss)!
  check('D-1104 손실이 커지고 자본이 잠식된 회사', l.lines.includes('영업손실이 6,000만원에서 2억원으로 커졌습니다.') && l.lines.some((x) => x.startsWith('부채가 자산보다 많아')) && l.rows.find((r) => r.key === 'debt')?.cells[1] === '셀 수 없음', JSON.stringify(l.lines))
  const kakao = finKakao(s, '대표님', '담당 컨설턴트')
  check('D-1104 카톡 글 — 판정 · 가능성 · 가지급금 · 화면 말 0', kakao.startsWith('대표님, 한빛정밀(주) 2026년 결산을 2025년과 견주어 정리했습니다.') && !/가지급금|잉여금|가능성|정책자금|받을 수|모듈|판정|눌러|★|undefined|NaN/.test(kakao), kakao)
  check('D-1104 한 해만 있으면 견주지 않는다', buildFinSheet(mk({ customFields: [{ id: 'a', group: 'identity', label: '결산 2026년', value: '매출 10억원 · 순이익 1억원 — 재무제표' }] })) === null)
  check('D-1104 두 해가 잇달지 않으면 견주지 않는다', buildFinSheet(mk({ customFields: [{ id: 'a', group: 'identity', label: '결산 2026년', value: '매출 10억원 — 재무제표' }, { id: 'b', group: 'identity', label: '결산 2024년', value: '매출 9억원 — 재무제표' }] })) === null)

  /* ── 지금 할 것 · 보냈어요 ── */
  check('D-1104 새 결산이 들어오면 지금 할 것에', freshFinYear(one, TODAY) === 2026 && freshFinYear(one, '2027-05-20') === 0, `${freshFinYear(one, TODAY)}`)
  const n = finNotice(one, buildFinSheet(one)!, '글')
  const told = withNoticeSent(one, n, TODAY)
  check('D-1104 [보냈어요] 뒤에는 다시 뜨지 않고 되돌리면 다시', freshFinYear(told.record, TODAY) === 0 && freshFinYear(told.undo(told.record), TODAY) === 2026 && normalizeNotices(told.record.notices).notices?.['fin:2026'] === TODAY)
  check('D-1104 예전 결산을 뒤늦게 올린 것은 새 소식이 아니다', freshFinYear(await up(mk(), { text: fsText(2024, 7, GROW), fileName: 'old.pdf' }), TODAY) === 0)

  /* ── 대본 ── */
  const say = finSay(one, TODAY)
  check('D-1104 미팅 대본에 결산 이야기', say[0] === '대표님, 2026년 결산을 2025년과 견주어 봤습니다.' && say.length <= 6 && meetingScript(one, [], [], [], say).sections.some((x) => x.id === 'fin'), JSON.stringify(say))
  check('D-1104 묵은 결산은 대본에 넣지 않는다', finSay(one, '2028-06-01').length === 0)

  /* ── 정책자금 한계기업 ── */
  const ev = (r: ClientOpsRecord, today = TODAY) => policyEvidence(r, clientFacts(r, new Date(`${today}T09:00:00`)), today).input
  check('D-1104 두 해 재무제표로 2년 연속 적자를 안다', ev(loss).lossTwoYears === true && ev(loss).over5Years === true && ev(loss).lowCoverage3y === undefined, JSON.stringify(ev(loss)))
  check('D-1104 한 해라도 이자를 벌었으면 3년 연속이 아니다', ev(one).lossTwoYears === false && ev(one).lowCoverage3y === false)
  check('D-1104 묵은 결산이면 모르는 것으로', ev(loss, '2028-06-01').lossTwoYears === undefined)
  const sig = (op: (number | undefined)[], int: number) => finSignals(op.map((o, i) => ({ year: 2026 - i, source: '재무제표', values: { revenue: E, ...(o === undefined ? {} : { operatingProfit: o }), interest: int } })))
  check('D-1104 3년 연속 이자를 못 벌었나 — 세 해를 다 알 때만 그렇다고', sig([10, 20, 30], 50).lowCoverage3y === true && sig([10, 20], 50).lowCoverage3y === null && sig([10, 60, 30], 50).lowCoverage3y === false && sig([-1, -2, -3], 0).lowCoverage3y === true)

  /* ── 나만 보기 — 판정 견주기 ── */
  const judge = (r: ClientOpsRecord) => [{ key: 'x', label: '정책자금', tone: (Number(readFact(r, 'netIncome')?.value ?? 0) >= 2 * E ? 'good' : 'maybe') as never, headline: '…' }]
  const shift = finShift(one, judge, AT)
  check('D-1104 결산 숫자만 지난해 것으로 바꿔 같은 판정을 다시 — 달라진 것만', shift.length === 1 && shift[0].was === '가능성 높음' && shift[0].is === '검토해 볼 만함', JSON.stringify(shift))
  check('D-1104 지난해 모르는 칸이 있으면 견주지 않는다', finShift({ ...one, customFields: one.customFields.map((f) => (f.label === '결산 2025년' ? { ...f, value: '매출 47억원 — 재무제표' } : f)) }, judge, AT).length === 0)
}
