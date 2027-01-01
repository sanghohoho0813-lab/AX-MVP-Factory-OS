/** D-1110 인증 · 확인서 · 특허가 끊기기 전에 — 날짜 · 글 · 묻기 · 일정 · 여러 특허 */
import { normalizeClientOps } from '../clientOpsService'
import { certificateValue, parseCertificateDocument } from '../certDocParser'
import { withDocFacts } from '../docFacts'
import { placeDocument } from '../docClassify'
import { allDocumentMetas } from '../clientOpsDocuments'
import { pendingFacts, withFactDecisions } from '../customerFacts'
import { autoFillFromDocs } from '../docAutoFill'
import { certHolder } from '../foreignDoc'
import { KEEP_RULES, isKeepDoc, keepAsks, keepDays, keepDues, keepLetter, keepRights, keepStage, keepTalk, keepUnknown, withKeepAdded, withKeepDate, withKeepDone, type KeepKind } from '../keepRights'
import { outboundNotices, withNoticeSent } from '../outbound'
import { normalizeNotices } from '../noticeShape'
import { buildDecisions, withDecisionAnswer } from '../decisions'
import { buildClientSchedule } from '../clientOpsSchedule'
import { buildYearPlan } from '../yearPlan'
import { policyBonus } from '../policyEvidence'
import { renewalRuleFor } from '../../certification/core/renewal'
import { planCommand } from '../command/router'
import { clientInfoResult } from '../command/clientCommand'
import { runListAsk } from '../command/listRun'
import { CERT_RULES } from '../../certification/rules/officialRules'
import type { ClientOpsRecord } from '../../types/clientOps'
import { KEEP_READ } from './keepCases'

let pass = 0
let fail = 0
const ok = (c: unknown, name: string, more?: unknown): void => {
  if (c) pass += 1
  else {
    fail += 1
    console.log(`FAIL ${name}${more === undefined ? '' : ` — ${typeof more === 'string' ? more : JSON.stringify(more)}`}`)
  }
}
const NOW = '2027-01-02T01:00:00.000Z'
let n = 0
const id = (): string => `f${(n += 1)}`
const F = (label: string, value: string) => ({ id: id(), group: 'credential' as const, label, value })
const rec = (fields: ReturnType<typeof F>[], patch: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '(주)한솔테크', representativeName: '김한솔', contactPhone: '010-1111-2222', status: 'active', sales: { stage: 'contracted' }, contract: { status: 'signed', signedAt: '2026-06-01' }, createdAt: NOW, updatedAt: NOW, customFields: fields, ...patch } as never) as ClientOpsRecord
const due = (r: ClientOpsRecord, today: string) => keepDues(r, today)[0]

/* 1. 읽기 --------------------------------------------------------------- */
const v = rec([F('벤처기업', '확인번호 20240101-01 · 확인일 2025-03-02 · 2028-03-01까지 · 벤처기업협회')])
ok(keepRights(v).length === 1 && keepRights(v)[0].kind === 'venture' && keepRights(v)[0].until === '2028-03-01', '벤처 — 회사 정보 칸에서 끝나는 날', keepRights(v))
const names: [string, string, KeepKind | null][] = [
  ['벤처기업', '2028-03-01까지', 'venture'], ['벤처기업확인서', '유효기간 2028.3.1', 'venture'], ['벤처투자 유치', '2028-03-01까지', null], ['이노비즈', '2028년 3월 1일까지', 'innobiz'], ['메인비즈', '~ 2028-03-01', 'mainbiz'],
  ['여성기업', '2028-03-01까지', 'women'], ['직접생산확인', '2028-03-01까지', 'direct'], ['ISO 9001', '2028-03-01까지', 'iso9001'], ['ISO14001', '2028-03-01까지', 'iso14001'], ['중소기업 확인', '2028-03-01까지', null],
  ['기업부설연구소', '인정일 2024-03-01', null], ['상표', '등록번호 40-1234567 · 등록일 2018-05-04', 'trademark'], ['특허', '등록번호 10-1234567 · 등록일 2024-03-05', 'patent'], ['특허 출원', '10-2024-0001234', null], ['디자인 등록', '등록일 2024-03-05', 'design'], ['디자인 업체', '한빛', null],
]
for (const [l, t, k] of names) {
  const r = keepRights(rec([F(l, t)]))
  ok((r[0]?.kind ?? null) === k, `이름 읽기 — ${l}`, r)
  if (k && !['patent', 'design'].includes(k)) ok(r[0].until === (k === 'trademark' ? '2028-05-04' : '2028-03-01'), `끝나는 날 — ${l} ${t}`, r[0].until)
}
ok(keepRights(rec([F('벤처기업', '없음')])).length === 0, "'없음' 은 가진 것이 아니다")
ok(keepRights(rec([F('특허', '10-1111111 (2024.3.5 등록), 10-2222222 (2025.6.7 등록)')])).map((r) => `${r.id}:${r.regOn}`).join() === 'patent-10-1111111:2024-03-05,patent-10-2222222:2025-06-07', '한 칸에 특허 두 건', keepRights(rec([F('특허', '10-1111111 (2024.3.5 등록), 10-2222222 (2025.6.7 등록)')])))
ok(keepRights(rec([F('특허', '출원번호 10-2024-0001234')])).length === 0, '출원번호만 있으면 등록된 권리로 세지 않는다')
const typed = rec([], { factValues: { certifications: '벤처, 이노비즈', patents: '특허 2건' } } as never)
ok(keepUnknown(typed, '2027-01-02').map((r) => r.kind).sort().join() === 'innobiz,patent,venture', '글로만 적힌 인증은 날짜를 모르는 것', keepUnknown(typed, '2027-01-02'))
ok(keepUnknown({ ...typed, customFields: v.customFields }, '2027-01-02').map((r) => r.kind).sort().join() === 'innobiz,patent', '날짜를 아는 칸이 있으면 그것으로')

for (const [l, t, want] of KEEP_READ) {
  const got = keepRights(rec([F(l, t)]), '2027-01-02').map((r) => `${r.id.replace(/-\d{4}-\d{2}-\d{2}$/, '')}${r.ask ? ' ?' : r.until || r.regOn ? ` ${r.until}${r.regOn ? `|${r.regOn}` : ''}` : ''}`).sort().join()
  ok(got === want, `읽기 표 — ${l}: ${t}`, `읽음 '${got}' · 맞는 것 '${want}'`)
}

/* 2. 날짜 — 공식 기준 -------------------------------------------------------- */
const d1 = due(v, '2027-08-01')
ok(d1.by === '2027-10-13' && d1.openOn === '2027-09-01' && d1.graceOn === '', '벤처 — 만료 140일 전까지 · 여섯 달 전부터 · 지나면 없음', d1)
const bz = due(rec([F('이노비즈', '2027-06-30까지')]), '2027-01-02')
ok(bz.by === '2027-05-26' && bz.openOn === '2027-04-01' && bz.graceOn === '2027-07-30', '이노비즈 — 35일 전 · 90일 전부터 · 30일 뒤까지', bz)
const w = due(rec([F('여성기업', '2027-03-31까지')]), '2027-01-02')
ok(w.by === '2027-03-31' && w.openOn === '2027-02-28', '여성기업 — 한 달 전부터(말일)', w)
const pat = rec([F('특허', '등록번호 10-1234567 · 등록일 2024-03-05 · 출원일 2022-02-01')])
ok(due(pat, '2027-01-02').ends === '2027-03-05' && due(pat, '2027-01-02').year === 4 && due(pat, '2027-01-02').graceOn === '2027-09-05', '특허 — 4년차분은 등록한 지 3년 되는 날까지 · 여섯 달', due(pat, '2027-01-02'))
ok(due(pat, '2027-04-10').ends === '2028-03-05', '알려 드린 적 없는 지난 몫은 안 냈다고 하지 않고 다음 해로', due(pat, '2027-04-10'))
ok(due({ ...pat, notices: { 'keep:patent-10-1234567@2027-03-05': '2027-01-10' } }, '2027-04-10').ends === '2027-03-05', '알려 드린 몫은 여섯 달 동안 챙긴다')
ok(due({ ...pat, notices: { 'keep:patent-10-1234567@2027-03-05': '2027-01-10' } }, '2027-09-06').ends === '2028-03-05', '여섯 달이 지나면 다음 해로')
ok(due(withKeepDone(pat, 'keep:patent-10-1234567@2027-03-05', NOW), '2027-02-10').ends === '2028-03-05', '냈다고 하면 다음 해 몫')
ok(!due(rec([F('특허', '등록번호 10-1234567 · 등록일 2012-03-05 · 출원일 2007-02-01')]), '2027-01-02'), '출원한 지 20년이 되면 더 없다', due(rec([F('특허', '등록번호 10-1234567 · 등록일 2012-03-05 · 출원일 2007-02-01')]), '2027-01-02'))
ok(due(rec([F('실용신안', '등록번호 20-1234567 · 등록일 2020-03-05 · 출원일 2018-02-01')]), '2027-01-02').ends === '2027-03-05' && !due(rec([F('실용신안', '등록번호 20-1234567 · 등록일 2020-03-05 · 출원일 2017-02-01')]), '2027-01-02'), '실용신안은 출원한 지 10년까지')
ok(due(rec([F('특허', '등록번호 10-1234567 · 등록일 2024-02-29')]), '2026-12-01').ends === '2027-02-28', '2월 29일 등록 — 평년은 28일')
const tm = due(rec([F('상표', '등록번호 40-1234567 · 등록일 2017-09-10')]), '2027-01-02')
ok(tm.ends === '2027-09-10' && tm.graceOn === '2028-03-10' && tm.openOn === '2026-09-10', '상표 — 10년 · 한 해 전부터 · 여섯 달 뒤까지', tm)
ok(!due(rec([F('벤처기업', '2026-10-01까지')]), '2027-01-02'), '끝난 지 오래된 것은 꺼내지 않는다')
ok(KEEP_RULES.venture.byDays === 140 && renewalRuleFor('venture', '2027-03-01')?.byDays === 140 && CERT_RULES.innobiz.renewal?.byDays === KEEP_RULES.innobiz.byDays && CERT_RULES.mainbiz.renewal?.graceDaysAfter === KEEP_RULES.mainbiz.graceDays, '기업인증 화면과 같은 날 수(한 표)')
ok(Object.values(KEEP_RULES).every((r) => r.law) && !/저희가/.test(JSON.stringify(KEEP_RULES)), '기준마다 근거가 적혀 있다')

/* 3. 고객에게 한 통 --------------------------------------------------------- */
ok(!keepLetter(v, '2027-08-20') && !!keepLetter(v, '2027-09-05'), '여섯 달 전부터 — 그 전에는 없다')
const l1 = keepLetter(v, '2027-09-05')!
ok(/2028년 3월 1일까지입니다\. 끊기지 않고 이어 가시려면 만료 140일 전인 10월 13일까지/.test(l1.lines.join('\n')) && l1.title === '벤처기업확인서 3/1까지' && !l1.urgent, '벤처 — 끝나는 날과 신청할 마지막 날', l1)
ok(/감면받고 계시면/.test(l1.lines.join('\n')) && /답장 주세요/.test(l1.lines.join('\n')), '감면이 걸린 까닭 · 이어 갈지 여쭌다')
ok(!/저희가 (?:신청|출원|대신)|만원|\d%|판정|모듈/.test([...l1.lines, ...keepLetter(pat, '2027-01-10')!.lines].join('\n')), '금액 · 판정 · 대신 신청 0')
const sent = { ...v, notices: { 'keep:venture@2028-03-01': '2027-09-05' } }
ok(!keepLetter(sent, '2027-09-20') && keepLetter(sent, '2027-10-01')?.ids[0] === 'keep:venture@2028-03-01#last' && keepLetter(sent, '2027-10-01')?.urgent, '한 번 더는 마지막 날 두 주 전에', keepLetter(sent, '2027-10-01'))
ok(/신청하셨어야 합니다\. 아직이시면 지금 바로/.test(keepLetter(sent, '2027-11-01')!.lines.join('\n')), '신청할 날이 지났으면 그렇다고')
ok(!keepLetter({ ...sent, notices: { ...sent.notices, 'keep:venture@2028-03-01#last': '2027-10-01' } }, '2027-12-01'), '두 번 알렸으면 끝날 때까지 쉰다')
ok(/3월 1일에 끝난 것으로 적혀 있습니다\. 이미 다시 받으셨으면 새 증서를/.test(keepLetter({ ...sent, notices: { ...sent.notices, 'keep:venture@2028-03-01#last': '2027-10-01' } }, '2028-03-10')!.lines.join('\n')), '끝난 뒤에는 새로 받으셨는지')
const done = withKeepDone(sent, 'keep:venture@2028-03-01', NOW)
ok(!keepLetter(done, '2027-10-05') && !keepLetter(done, '2028-03-01') && /새로 받으셨으면 한 장 보내 주세요/.test(keepLetter(done, '2028-03-10')!.lines.join('\n')) && keepLetter(done, '2028-03-10')!.ids[0].endsWith('#new'), '신청했다고 하면 조용히 — 끝난 뒤 새 증서만 부탁', keepLetter(done, '2028-03-10'))
const pl = keepLetter(pat, '2027-01-10')!
ok(/특허 제10-1234567호 — 다음 1년 치 연차료\(4년차분\)를 3월 5일 전까지/.test(pl.lines.join('\n')) && /특허사무소에 맡겨 두셨으면/.test(pl.lines.join('\n')) && pl.title === '특허 연차료 3/5까지' && /가지고 계신 특허 가운데/.test(pl.lines[0]), '특허 — 연차료', pl)
const late = keepLetter({ ...pat, notices: { 'keep:patent-10-1234567@2027-03-05': '2027-01-10' } }, '2027-04-10')!
ok(/내셨는지 확인 부탁드립니다\. 아직이시면 9월 5일까지는/.test(late.lines.join('\n')) && late.ids[0].endsWith('#late'), '지난 뒤 — 여섯 달', late)
const both = rec([F('이노비즈', '2027-04-30까지'), F('특허', '등록번호 10-1234567 · 등록일 2024-03-05'), F('특허 10-7654321', '등록번호 10-7654321 · 등록일 2023-02-20')])
const bl = keepLetter(both, '2027-01-25')!
ok(bl.ids.length === 3 && /외 2건$/.test(bl.title) && /인증과 특허/.test(bl.lines[0]), '여러 건도 한 통', bl)
ok(!keepLetter({ ...v, status: 'waiting' }, '2027-09-05') && !!keepLetter({ ...v, status: 'completed' }, '2027-09-05') && !keepLetter({ ...v, archivedAt: NOW }, '2027-09-05'), '일을 마친 고객에게도 — 계약 전 · 보관은 아니다')

// 검토에서 나온 것 — 지난 기준 · 쉬는 날 · 모르는 것
const old1 = keepLetter(rec([F('벤처기업', '2026-12-28까지')]), '2027-01-05')!
ok(/아직이시면 1월 27일까지는 다시 신청하실 수 있습니다/.test(old1.lines.join('\n')), '벤처 — 2월 20일까지는 끝난 뒤 30일 안이면 이어 갈 수 있다', old1)
const old2 = keepLetter(rec([F('벤처기업', '2027-02-10까지')]), '2027-01-05')!
ok(/이어 가시려면 2월 10일까지 다시 신청하셔야 합니다\. 2월 21일부터는/.test(old2.lines.join('\n')) && !/하셨어야/.test(old2.lines.join('\n')), '없던 기한을 탓하지 않는다', old2)
const old3 = due(rec([F('벤처기업', '2027-03-31까지')]), '2027-01-25')
ok(old3.by === '2027-02-20' && old3.openOn === '2027-01-31' && old3.graceOn === '2027-02-20' && keepStage(old3, '2027-01-25') === 'ready', '바뀐 기준이 시행되기 전 날까지', old3)
ok(renewalRuleFor('venture', '2027-01-05')?.graceDaysAfter === 30, '기업인증 화면과 같은 날 수')
const gap = keepLetter(rec([F('벤처기업', '2027-05-15까지')]), '2027-01-05')!
ok(/지금 바로 확인기관에 날짜를 확인하고/.test(gap.lines.join('\n')) && !/하셨어야/.test(gap.lines.join('\n')), '새 기준 시행 전에 지난 날은 했어야 한다고 하지 않는다', gap)
ok(keepDues(rec([F('벤처기업', '2027-03-31까지')]), '2027-02-22')[0].by === '2026-11-11' && /지금 바로 확인기관에/.test(keepLetter(rec([F('벤처기업', '2027-03-31까지')]), '2027-02-22')!.lines.join('\n')), '2월 21일부터는 새 기준으로')
const tm2 = rec([F('상표', '등록번호 40-1234567 · 등록일 2022-04-10')])
const t5 = keepLetter(tm2, '2027-02-20')!
ok(/5년씩 나눠 내기로 하셨으면 두 번째 5년 치를 4월 10일까지/.test(t5.lines.join('\n')) && /한 번에 내셨으면 하실 일이 없습니다/.test(t5.lines.join('\n')) && t5.title === '상표 등록료 4/10까지' && /가지고 계신 상표 가운데/.test(t5.lines[0]), '상표 — 나눠 낸 등록료의 두 번째 몫', t5)
ok(!keepLetter(tm2, '2027-04-20') && keepDays(tm2, '2027-02-20')[0].title === '상표 제40-1234567호 등록료 두 번째 몫 내는 날', '알린 적 없는 지난 몫은 말하지 않는다')
const tl = keepLetter(rec([F('상표', '등록번호 40-1234567 · 등록일 2017-05-10')]), '2027-01-10')!
ok(/가지고 계신 상표 가운데/.test(tl.lines[0]) && !/인증|서류를 정리해서/.test(tl.lines.join('\n')) && /맡기신 특허사무소에 먼저 확인/.test(tl.lines.join('\n')), '상표만 있으면 인증이라고 하지 않고 · 서류를 대신 챙긴다고 하지 않는다', tl)
ok(!due(rec([F('실용신안', '20-0467890 · 등록일 2013-03-05')]), '2027-01-10') && !due(rec([F('실용신안', '20-0467890 · 등록일 2020-03-05')]), '2027-01-10'), '실용신안 — 출원일을 모르면 등록한 지 여섯 해까지만(열 해가 먼저 끝난다)')
ok(!due(rec([F('디자인', '30-0467890 · 등록일 2010-03-05')]), '2027-01-10') && due(rec([F('디자인', '30-0967890 · 등록일 2019-03-05')]), '2027-01-10').year === 9, '디자인 — 2014년 7월 전에 출원한 것은 세지 않는다')
const doubt = due({ ...pat, notices: { 'keep:patent-10-1234567@2027-03-05': '2027-01-10' } }, '2028-01-10')
ok(doubt.doubt === 4 && /지난번에 알려 드린 4년차분을 내셨는지 확인하지 못했습니다\. 안 내셨으면 권리가 없어졌을 수 있으니/.test(keepLetter({ ...pat, notices: { 'keep:patent-10-1234567@2027-03-05': '2027-01-10' } }, '2028-01-10')!.lines.join('\n')), '지난 몫을 냈는지 모르면 다음 해 몫만 내라고 하지 않는다', doubt)
const shift = rec([F('이노비즈', '2027-06-30까지')], { notices: { 'keep:innobiz@2027-06-29': '2027-05-01' }, decided: { 'ask:keep:innobiz@2027-06-29': { a: 'yes', at: '2027-05-10T00:00:00.000Z' } } })
ok(due(shift, '2027-05-20').done && !keepLetter(shift, '2027-05-20'), '끝나는 날을 하루 고쳐도 보낸 것 · 답이 풀리지 않는다', due(shift, '2027-05-20'))
const justDone = withKeepDone(rec([F('이노비즈', '2026-12-20까지')]), 'keep:innobiz@2026-12-20', '2027-01-04T01:00:00.000Z')
ok(!keepLetter(justDone, '2027-01-05') && /새로 받으셨으면/.test(keepLetter(justDone, '2027-01-20')!.lines.join('\n')), '신청했다고 한 다음 날 새 증서를 부탁하지 않는다')
/** 뜨는 날 바로 보내고 답이 없다고 보고 하루씩 — 한 해에 몇 통인가 */
const walk = (r0: ClientOpsRecord, from: string, days: number): string[] => {
  let r = r0
  const out: string[] = []
  for (let i = 0; i < days; i += 1) {
    const day = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)
    const l = keepLetter(r, day)
    if (!l) continue
    out.push(day)
    r = { ...r, notices: { ...r.notices, ...Object.fromEntries(l.ids.map((x) => [x, day])) } }
  }
  return out
}
const gaps = (d: string[]): number => d.slice(1).reduce((m, x, i) => Math.min(m, (Date.parse(x) - Date.parse(d[i])) / 86_400_000), 999)
const three = walk(rec([F('특허', '10-1111111 · 등록일 2024-02-20'), F('특허 2', '10-2222222 · 등록일 2024-03-05'), F('특허 3', '10-3333333 · 등록일 2024-03-25')]), '2027-01-02', 120)
ok(three.length <= 5 && gaps(three) >= 14, '특허 셋 — 몇 통 · 며칠 사이', three)
const seven = walk(rec([F('이노비즈', '2027-08-30까지'), F('메인비즈', '2027-10-15까지'), F('특허', '10-1111111 · 등록일 2024-02-20'), F('특허 2', '10-2222222 · 등록일 2024-04-25'), F('특허 3', '10-3333333 · 등록일 2024-07-25'), F('특허 4', '10-4444444 · 등록일 2024-09-25'), F('특허 5', '10-5555555 · 등록일 2024-11-25')]), '2027-01-02', 365)
ok(seven.length <= 14 && gaps(seven) >= 7, '일곱 가지를 가진 분 — 한 해에', seven)
console.log(`  특허 셋 ${three.length}통 · 일곱 가지 한 해 ${seven.length}통`)

/* 4. 보낼 안내 · 보낸 표시 ----------------------------------------------------- */
const out = outboundNotices([both], '2027-01-25', '박준호').filter((x) => x.kind === 'keep')
ok(out.length === 1 && out[0].mark.type === 'notice' && /대표님/.test(out[0].text), '보낼 안내 한 줄', out)
const after = withNoticeSent(both, out[0], '2027-01-25', '2027-01-25T03:00:00.000Z').record
ok(Object.keys(after.notices ?? {}).filter((k) => k.startsWith('keep:')).length === 3 && !outboundNotices([after], '2027-01-26', '').some((x) => x.kind === 'keep'), '보냈으면 모두 표시되고 사라진다', after.notices)
ok(Object.keys(normalizeNotices(after.notices).notices ?? {}).length === 3, '저장해도 표시가 남는다')
ok(!outboundNotices([{ ...after, notices: { ...after.notices } }], '2027-02-05', '').some((x) => x.kind === 'keep'), '열흘 뒤에도 조용하다')

/* 5. 신청하셨는지 · 내셨는지 ------------------------------------------------------ */
ok(keepAsks(sent, '2027-09-10').length === 0 && keepAsks(sent, '2027-09-20').length === 1 && keepAsks(v, '2027-10-01').length === 0, '알려 드린 지 두 주 뒤에 — 알린 적 없으면 묻지 않는다')
const ask = buildDecisions(sent, '2027-09-20', []).find((x) => x.effect.type === 'keep')!
ok(ask && /다시 신청하셨나요/.test(ask.title) && /10\/13까지 신청해야 이어져요/.test(ask.why), '확인할 것 한 줄', ask)
const yes = withDecisionAnswer(sent, ask, 'yes', [], '2027-09-20T03:00:00.000Z')
ok(keepDues(yes, '2027-09-21')[0].done && !buildDecisions(yes, '2027-09-21', []).some((x) => x.effect.type === 'keep') && !keepLetter(yes, '2027-10-05'), '[네] → 안내 · 물음이 멈춘다')
const no = withDecisionAnswer(sent, ask, 'no', [], '2027-09-20T03:00:00.000Z')
ok(!buildDecisions(no, '2027-09-25', []).some((x) => x.effect.type === 'keep') && buildDecisions(no, '2027-10-06', []).some((x) => x.effect.type === 'keep'), '[아직] → 두 주 뒤 다시')
ok(buildDecisions({ ...sent, status: 'completed' }, '2027-09-20', []).some((x) => x.effect.type === 'keep'), '일을 마친 고객에게도 묻는다')

/* 6. 일정 · 1년 일정표 --------------------------------------------------------- */
ok(keepDays(both, '2027-01-25').map((x) => `${x.on} ${x.title}`).join('|') === '2027-02-20 특허 제10-7654321호 5년차 연차료 내는 날|2027-03-05 특허 제10-1234567호 4년차 연차료 내는 날|2027-03-26 이노비즈 확인서 다시 신청할 마지막 날', '다시 신청할 날 · 연차료 내는 날', keepDays(both, '2027-01-25'))
const ev = buildClientSchedule(both, '2027-01-25').filter((e) => e.id.includes(':keep:'))
ok(ev.length === 3 && ev.every((e) => e.hard && !e.done), '일정 달력에 세 줄')
const yp = JSON.stringify(buildYearPlan(both, [], [], '2027-01-25'))
ok(/이노비즈 확인서 다시 신청할 마지막 날/.test(yp) && /연차료 내는 날/.test(yp), '1년 일정표에도')

/* 7. 만나서 · 날짜 적기 -------------------------------------------------------- */
ok(/이노비즈 확인서가 4월 30일까지예요\. 3월 26일까지는 다시 신청하셔야/.test(keepTalk(rec([F('이노비즈', '2027-04-30까지')]), '2027-01-25')[0]), '만나서 여쭐 말', keepTalk(rec([F('이노비즈', '2027-04-30까지')]), '2027-01-25'))
ok(keepTalk(typed, '2027-01-25').length === 1 && /벤처기업확인서는 언제까지예요/.test(keepTalk(typed, '2027-01-25')[0]), '날짜를 모르면 여쭙는다', keepTalk(typed, '2027-01-25'))
const filled = withKeepDate(typed, keepUnknown(typed, '2027-01-02').find((r) => r.kind === 'venture')!, '2028-03-01', id)
ok(filled.customFields.length === 1 && filled.customFields[0].label === '벤처기업' && filled.customFields[0].value === '2028-03-01까지' && !keepUnknown(filled).some((r) => r.kind === 'venture'), '적으면 회사 정보 칸으로', filled.customFields)
const again = withKeepDate(v, keepRights(v)[0], '2031-03-01', id)
ok(again.customFields.length === 1 && /^확인번호 20240101-01 · 확인일 2025-03-02 · 2031-03-01까지 · 벤처기업협회$/.test(again.customFields[0].value), '번호 · 기관은 그대로 · 날짜만', again.customFields[0].value)
const preg = withKeepDate(rec([F('특허', '등록번호 10-1234567')]), keepRights(rec([F('특허', '등록번호 10-1234567')]))[0], '2024-03-05', id)
ok(preg.customFields[0].value === '등록번호 10-1234567 · 등록일 2024-03-05', '특허는 등록일로', preg.customFields[0].value)

const many2 = rec([F('특허', '10-1111111 (2024.3.5 등록), 10-2222222 (2025.6.7 등록)')])
ok(withKeepDate(many2, keepRights(many2)[0], '2024-03-06', id).customFields[0].value === '10-1111111 (2024-03-06 등록), 10-2222222 (2025.6.7 등록)', '한 칸에 두 건 — 그 번호의 날짜만', withKeepDate(many2, keepRights(many2)[0], '2024-03-06', id).customFields)
const noDay = rec([F('특허', '10-1111111, 10-2222222')])
ok(withKeepDate(noDay, keepRights(noDay)[1], '2025-06-07', id).customFields[0].value === '10-1111111, 10-2222222 · 등록일 2025-06-07' && keepRights(withKeepDate(noDay, keepRights(noDay)[0], '2024-03-05', id)).map((r) => r.regOn).join() === '2024-03-05,', '날짜가 없던 번호 뒤에', withKeepDate(noDay, keepRights(noDay)[0], '2024-03-05', id).customFields)
const twin = rec([F('특허', '자동포장기 등록 2024-03-05'), F('특허', '용기뚜껑 등록 2025-06-07')])
const tw = withKeepDate(twin, keepRights(twin)[1], '2025-06-08', id).customFields.map((f) => f.value)
ok(keepRights(twin).length === 2 && keepRights(twin)[1].name === '특허(2025년 6월 7일 등록)' && tw.join('|') === '자동포장기 등록 2024-03-05|용기뚜껑 등록 2025-06-08', '이름이 같은 칸 둘 — 맞는 칸에', { tw, r: keepRights(twin) })
const paren = withKeepDate(rec([F('벤처기업', '확인번호 20240101-01(혁신성장유형) · 벤처기업확인기관(서울)')]), keepRights(rec([F('벤처기업', '확인번호 20240101-01(혁신성장유형) · 벤처기업확인기관(서울)')]))[0], '2030-02-28', id)
ok(paren.customFields[0].value === '확인번호 20240101-01(혁신성장유형) · 벤처기업확인기관(서울) · 2030-02-28까지', '적혀 있던 괄호는 그대로', paren.customFields)
const range = rec([F('벤처기업', '유효기간 2024.03.01 ~ 2027.02.28')])
ok(withKeepDate(range, keepRights(range)[0], '2030-02-28', id).customFields[0].value === '유효기간 2024.03.01 ~ 2030-02-28', '기간으로 적은 것은 뒤 날짜만')
ok(withKeepAdded(rec([F('벤처기업', '준비 중')]), 'venture', '', '2030-02-28', id).record.customFields.map((f) => `${f.label}:${f.value}`).join() === '벤처기업:2030-02-28까지', "'준비 중' 이던 칸은 날짜로")
const addNo = withKeepAdded(rec([F('특허', '등록번호 10-1234567 · 등록일 2024-03-05')]), 'patent', '', '2025-06-07', id).record
ok(addNo.customFields.map((f) => `${f.label}:${f.value}`).join('|') === '특허:등록번호 10-1234567 · 등록일 2024-03-05|특허 2:등록일 2025-06-07' && keepRights(addNo).length === 2, '번호를 모르고 하나 더 적어도 있던 특허를 덮지 않는다', addNo.customFields)
ok(withKeepAdded(addNo, 'trademark', '40-1234567', '2033-01-02', id).record.customFields.at(-1)?.value === '등록번호 40-1234567 · 2033-01-02까지' && withKeepAdded(addNo, 'patent', '10-1234567', '2024-03-06', id).record.customFields.length === 2, '번호가 같으면 그 칸')

/* 7-2. 겹치지 않게 · 빠지지 않게 */
const venDoc = (validUntil: string, patch: Record<string, unknown> = {}): ClientOpsRecord => {
  const base = rec([], patch)
  const meta = allDocumentMetas(base).find((m) => /벤처/.test(m.label))
  const key = meta?.key ?? 'custom_v'
  return { ...base, ...(meta ? {} : { customDocuments: [{ key, label: '벤처기업확인서' }] }), documents: { ...base.documents, [key]: { received: true, validUntil } } } as never
}
const asksDoc = (r: ClientOpsRecord, t: string): boolean => buildDecisions(r, t, []).some((x) => x.kind === 'doc' && /새로 받기/.test(x.title) && /벤처/.test(x.title))
ok(allDocumentMetas(venDoc('2027-01-10')).some((m) => /벤처/.test(m.label)), '벤처 서류 칸')
ok(!asksDoc(venDoc('2027-01-10'), '2027-01-02') && asksDoc(venDoc('2026-11-01'), '2027-01-02') && asksDoc(venDoc('2027-01-10', { status: 'waiting' }), '2027-01-02'), '여기서 챙기는 것만 서류 물음에서 뺀다 — 끝난 지 오래된 것 · 계약 전은 그대로', [asksDoc(venDoc('2027-01-10'), '2027-01-02'), asksDoc(venDoc('2026-11-01'), '2027-01-02'), asksDoc(venDoc('2027-01-10', { status: 'waiting' }), '2027-01-02')])
ok(!isKeepDoc('특허 기술평가서') && !isKeepDoc('디자인 등록 신청서') && isKeepDoc('벤처기업확인서 (2)') && isKeepDoc('특허증') && isKeepDoc('직접생산확인증명서') && isKeepDoc('이노비즈(기술혁신형 중소기업) 확인서'), '서류 이름')
ok(keepDays(venDoc('2027-06-10'), '2027-02-22').length === 0, '서류 칸이 같은 날 만료를 말하면 한 번만', keepDays(venDoc('2027-06-10'), '2027-02-22'))
const att = (deadlines: { title: string; date: string }[]): ClientOpsRecord => ({ ...rec([F('이노비즈', '2027-06-30까지')]), toolResults: [{ id: 't', toolKey: 'cert-os', deadlines }] }) as never
ok(keepDays(att([{ title: '이노비즈 유효기간 끝', date: '2024-06-30' }]), '2027-01-02')[0]?.on === '2027-05-26' && keepDays(att([{ title: '이노비즈 유효기간 끝', date: '2027-06-30' }]), '2027-01-02')[0]?.on === '2027-05-26' && keepDays(att([{ title: '이노비즈 다시 신청할 마지막 날', date: '2027-05-26' }]), '2027-01-02').length === 0, '붙여 둔 지난 일정이 이번 마지막 날을 가리지 않는다')

/* 8. 특허증 두 장 ------------------------------------------------------------ */
const doc = (no: string, on: string): string => `특 허 증\n특허번호 제 ${no} 호\n출원번호 제 10-2021-0012345 호\n출 원 일 2021년 02월 03일\n등 록 일 ${on}\n발명의 명칭 자동 포장 장치\n특허청장`
const p1 = parseCertificateDocument(doc('10-1234567', '2024년 03월 05일'))!
ok(p1.number === '10-1234567' && p1.date === '2024-03-05' && p1.filed === '2021-02-03' && /출원일 2021-02-03/.test(certificateValue(p1)), '특허증 — 띄어 찍힌 등록일 · 출원일', p1)
ok(parseCertificateDocument('상 표 등 록 증\n상표등록번호 제 40-1234567-0000 호\n출원일 2016년 1월 2일\n등록일 2017년 9월 10일\n존속기간만료일 2027년 9월 10일\n특허청장')?.validUntil === '2027-09-10', '상표등록증 — 만료일')
for (const [t, label] of [[doc('10-1234567', '2024년 03월 05일'), '특허증'], ['상 표 등 록 증\n상표등록번호 제 40-1234567 호\n등록일 2017년 9월 10일', '상표등록증'], ['디자인등록증\n등록번호 제 30-1234567 호\n등록일 2024년 1월 2일', '디자인등록증'], ['실용신안등록증\n등록번호 제 20-0412345 호\n등록일 2024년 1월 2일', '실용신안등록증'], ['직접생산확인증명서\n업체명 (주)한솔테크\n유효기간 2026.5.1 ~ 2028.4.30', '직접생산확인증명서']]) {
  const at = placeDocument({ text: t, fileName: 'scan001.pdf' }, allDocumentMetas(rec([])))
  ok(at.label === label && at.sure, `서류 종류 — ${label}`, at)
}
const P = (t: string): string => { const c = parseCertificateDocument(t); return c ? `${c.number}|${c.date}|${c.filed ?? ''}` : 'null' }
ok(P('특허증\n특허번호 제 10-1234567-0000 호\n출원번호 제 10-2021-0012345 호\n출원일 2021년 2월 3일\n등록일 2024년 2월 10일') === '10-1234567|2024-02-10|2021-02-03', '번호 뒤에 -0000 이 붙은 특허증', P('특허증\n특허번호 제 10-1234567-0000 호\n출원번호 제 10-2021-0012345 호\n출원일 2021년 2월 3일\n등록일 2024년 2월 10일'))
ok(P('디자인등록증\n출원번호 제 30-2021-0012345 호\n등록번호 제 30-1234567 호\n등록일 2022년 5월 1일') === '30-1234567|2022-05-01|' && P('특허증\n제 10 - 1234567 호\n출원번호 10-2021-0012345\n등록일 2024년 2월 10일') === '10-1234567|2024-02-10|', '출원번호 조각을 번호로 만들지 않는다')
ok(P('특허증\n출원번호 제 10-2021-0012345 호\n등록일 2024년 2월 10일') === '|2024-02-10|' && P('특허출원서\n【발명의 명칭】 포장기\n【등록증 수령】 특허증 전자수령\n출원번호 10-2021-0012345') === 'null', '출원번호뿐이면 비운다 · 출원서는 특허가 아니다')
ok(P('특허증\n특허번호 제 10-1234567 호\n출원일 등록일\n2021.02.03 2024.02.10') === '10-1234567|2024-02-10|2021-02-03', '나란한 표', P('특허증\n특허번호 제 10-1234567 호\n출원일 등록일\n2021.02.03 2024.02.10'))
// 다른 회사 증서가 이 업체 칸을 덮지 않는다
const ven = (who: string, biz: string, until: string): string => `벤처기업확인서\n기업명 : ${who}\n사업자등록번호 : ${biz}\n확인번호 : 20270101-22\n유효기간 : 2027년 03월 01일 ~ ${until}\n벤처기업확인기관장`
const fill = (r: ClientOpsRecord, text: string): { value: string; asks: number } => {
  const out = autoFillFromDocs(r, [{ key: 'custom_v', text, fileName: 'v.pdf', method: 'pdf', docSure: true } as never], NOW, id)
  return { value: out.record.customFields.find((f) => f.label === '벤처기업')?.value ?? '', asks: pendingFacts(out.record).filter((p) => p.label === '벤처기업').length }
}
const held = (value: string): ClientOpsRecord => rec([F('벤처기업', value)], { businessNumber: '220-81-62517' })
const auto1 = '확인번호 20240101-01 · 확인일 2024-03-01 · 2027-02-28까지 · 벤처기업확인기관'
const f1 = fill(held(auto1), ven('(주)대한정밀', '124-81-00998', '2030년 02월 28일'))
ok(f1.value === auto1 && f1.asks === 1, '다른 회사 확인서 — 덮지 않고 묻는다', f1)
const f2 = fill(held(auto1), ven('(주)한솔테크', '220-81-62517', '2030년 02월 28일'))
ok(/2030-02-28까지/.test(f2.value) && f2.asks === 0, '이 업체의 새 확인서 — 새것으로', f2)
const f3 = fill(held('2027-02-28까지 · 담당 이부장(010-1234-5678) · 혁신성장유형'), ven('(주)한솔테크', '220-81-62517', '2030년 02월 28일'))
ok(/담당 이부장/.test(f3.value) && f3.asks === 1, '사람이 덧붙인 글이 있으면 묻는다', f3)
const f4 = fill(rec([], { businessNumber: '220-81-62517' }), ven('(주)대한정밀', '124-81-00998', '2030년 02월 28일'))
ok(f4.value === '' && f4.asks === 1, '빈 칸이어도 다른 회사 것이면 묻는다', f4)
ok(certHolder('특허증\n특허번호 제 10-1234567 호\n특허권자 주식회사 한솔테크(110111-1234567)', rec([])) === 'own' && certHolder('특허증\n특허권자 (주)대한정밀', rec([])) === 'other' && certHolder('특허증\n특허권자 김한솔(700101-*******)', rec([])) === 'own' && certHolder('CERTIFICATE ISO 9001 Hansol Tech', rec([])) === '', '증서의 임자')

ok(certHolder('벤처기업확인서\n기업명 : (주)한솔테크원\n유효기간 2026.1.1 ~ 2028.12.31', rec([])) === 'other' && certHolder('특허증\n특허권자 대한정밀(주)\n통상실시권자 주식회사 한솔테크', rec([])) === 'other' && certHolder('특허증\n발명의 명칭 (주)한솔테크 포장기\n특허권자 (주)대한정밀', rec([])) === 'other', '이름이 비슷한 다른 회사 · 실시권자 · 발명 이름은 임자가 아니다')
ok(certHolder('ISO 9001:2015 인증서\n주식회사 한솔테크\nIAF 상호 인정 협정에 따라', rec([])) === 'own', "'상호 인정 협정' 은 상호가 아니다", certHolder('ISO 9001:2015 인증서\n주식회사 한솔테크\nIAF 상호 인정 협정에 따라', rec([])))

let two = rec([])
for (const [no, on] of [['10-1234567', '2024년 03월 05일'], ['10-7654321', '2025년 06월 07일']]) {
  two = withDocFacts(two, `d${no}` as never, doc(no, on), NOW, id).record
  two = withFactDecisions(two, pendingFacts(two).map((p) => ({ id: p.id, action: 'accept' as const })), NOW)
}
ok(two.customFields.map((f) => f.label).join() === '특허,특허 10-7654321' && keepRights(two).length === 2, '두 번째 특허증이 앞 특허를 밀어내지 않는다', two.customFields)
two = withDocFacts(two, 'again' as never, doc('10-7654321', '2025년 06월 07일'), NOW, id).record
ok(pendingFacts(two).length === 0 && two.customFields.length === 2, '같은 특허증을 또 올려도 칸이 늘지 않는다', pendingFacts(two))
ok(policyBonus(rec([F('특허 10-7654321', '등록번호 10-7654321')]), '2027-01-02').items.includes('특허 보유'), '번호가 붙은 칸도 정책자금 가점으로')
ok(keepStage(due(v, '2027-09-05'), '2027-09-05') === 'ready', '때 가르기')

/* 9. 말로 ------------------------------------------------------------------ */
const ctx = { today: '2027-01-25', clients: [both, { ...typed, id: 'c2', companyName: '다움에너지' }] } as never
const kindOfSay = (q: string): string => {
  const p = planCommand(q, ctx) as { kind?: string; ask?: { key?: string; fields?: string[] } } | null
  return p ? `${p.kind}:${p.ask?.key ?? p.ask?.fields?.join('+') ?? ''}` : ''
}
for (const q of ['연차료 낼 업체 어디야', '특허 연차료 낼 고객 누구야', '인증 갱신할 업체 어디야', '벤처 곧 끝나는 업체 어디야', '인증 다시 신청해야 하는 업체 알려 줘']) ok(kindOfSay(q) === 'list:keep', `말 — ${q}`, kindOfSay(q))
for (const q of ['한솔테크 특허 연차료 언제까지야', '한솔테크 벤처 언제까지 다시 신청해야 돼', '한솔테크 이노비즈 갱신 언제야']) ok(kindOfSay(q) === 'client:certs', `말 — ${q}`, kindOfSay(q))
for (const q of ['벤처 인증 있는 업체 어디야', '이번 달 만료되는 서류 뭐 있어', '한솔테크 벤처인증 업무 시작해 줘', '벤처 인증 갱신하는 법 글 써 줘', '내일 특허 연차료 내기 넣어 줘']) ok(!/keep/.test(kindOfSay(q)), `가로채지 않는 말 — ${q}`, kindOfSay(q))

for (const q of ['한솔테크 공동인증서 갱신 언제야', '한솔테크 공동인증서 언제까지 갱신해야 돼', '한솔테크 벤처 갱신 잔금 언제까지 받아', '한솔테크 벤처 갱신 미팅 언제야', '한솔테크 확인서 다시 받는 미팅 언제야', '한솔테크 벤처 갱신 할 일 언제까지야', '한솔테크 인증 다시 받으면 세금 언제까지 감면돼', '한솔테크 중소기업확인서 언제 다시 받았어', '한솔테크 이노비즈 연장 신청 언제 하기로 했어', '한솔테크 벤처 갱신 업무 언제 끝났어']) {
  const p = planCommand(q, ctx) as { ask?: { heard?: string } } | null
  ok(!/챙길 날/.test(p?.ask?.heard ?? ''), `다른 답으로 — ${q}`, p?.ask?.heard)
}
for (const q of ['공동인증서 갱신할 업체 어디야', '중소기업확인서 다시 받아야 하는 업체 어디야', '벤처 이어서 연구소 할 업체 어디야', '벤처 인증 다시 받은 업체 어디야', '특허 출원 이어서 할 업체 어디야', '인증 이어서 제안할 업체 어디야', '특허 업무 끝나가는 업체 어디야', '특허 다시 신청한 업체 어디야']) ok(kindOfSay(q) !== 'list:keep', `다른 목록으로 — ${q}`, kindOfSay(q))
// 우리 표에 없는 인증 · 확인서, 지난 일 · 계약 · 미팅은 예전 길로
for (const q of ['HACCP 갱신할 업체 어디야', '소상공인확인서 갱신할 업체 어디야', '벤처 계약 연장할 업체 어디야', '한솔테크 HACCP 인증 언제까지 갱신해야 돼', '한솔테크 벤처 갱신 언제 했어', '한솔테크 벤처 확인서 언제 받기로 했어', '한솔테크 소상공인확인서 갱신 언제야']) ok(!['list:keep', 'client:certs'].includes(kindOfSay(q)), `예전 길로 — ${q}`, kindOfSay(q))
for (const q of ['인증서 갱신할 업체 어디야', '확인서 갱신할 업체 어디야']) ok(kindOfSay(q) === 'list:keep', `서류함의 다른 인증 · 확인서까지 — ${q}`, kindOfSay(q))
ok(kindOfSay('인증 특허 챙길 거 뭐 있어') === 'list:keep' && kindOfSay('한솔테크 상표 갱신 언제야') === 'client:certs', '챙길 것 · 상표 갱신', [kindOfSay('인증 특허 챙길 거 뭐 있어'), kindOfSay('한솔테크 상표 갱신 언제야')])

const list = runListAsk({ key: 'keep', heard: '곧 챙길 인증 · 특허' } as never, [both, { ...typed, id: 'c2', companyName: '다움에너지' }, { ...both, id: 'c3', companyName: '문의업체', status: 'waiting' }] as never, '2027-01-25')
ok(list.title === '여섯 달 안에 챙길 인증 · 특허 3건(1곳)' && /2\/20 전까지/.test(list.rows[0].value) && list.notes.some((x) => /못 본 업체 1곳/.test(x)), '목록 — 가까운 차례 · 날짜 모르는 곳은 그렇다고 · 계약 전은 뺌', list)
const one = planCommand('한솔테크 이노비즈 갱신 언제야', ctx) as { ask: never }
const card = clientInfoResult(one.ask, both, '2027-01-25')
ok(/3월 26일까지 다시 신청해야 이어져요/.test(JSON.stringify(card)), '업체 한 곳 — 언제까지', card)

console.log(`keep: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
