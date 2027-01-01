/** D-1110 인증 · 확인서 · 특허가 끊기기 전에 — 날짜 · 글 · 묻기 · 일정 · 여러 특허 */
import { normalizeClientOps } from '../clientOpsService'
import { certificateValue, parseCertificateDocument } from '../certDocParser'
import { withDocFacts } from '../docFacts'
import { placeDocument } from '../docClassify'
import { allDocumentMetas } from '../clientOpsDocuments'
import { pendingFacts, withFactDecisions } from '../customerFacts'
import { KEEP_RULES, keepAsks, keepDays, keepDues, keepLetter, keepRights, keepStage, keepTalk, keepUnknown, withKeepDate, withKeepDone, type KeepKind } from '../keepRights'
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
ok(keepRights(rec([F('특허', '출원번호 10-2024-0001234')]))[0]?.id === 'patent', '출원번호를 등록번호로 읽지 않는다')
const typed = rec([], { factValues: { certifications: '벤처, 이노비즈', patents: '특허 2건' } } as never)
ok(keepUnknown(typed).map((r) => r.kind).sort().join() === 'innobiz,patent,venture', '글로만 적힌 인증은 날짜를 모르는 것', keepUnknown(typed))
ok(keepUnknown({ ...typed, customFields: v.customFields }).map((r) => r.kind).sort().join() === 'innobiz,patent', '날짜를 아는 칸이 있으면 그것으로')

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
ok(/특허 제10-1234567호 — 다음 1년 치 연차료\(4년차분\)를 3월 5일 전까지/.test(pl.lines.join('\n')) && /특허사무소에 맡겨 두셨으면/.test(pl.lines.join('\n')) && pl.title === '특허 연차료 3/5까지' && /등록 권리/.test(pl.lines[0]), '특허 — 연차료', pl)
const late = keepLetter({ ...pat, notices: { 'keep:patent-10-1234567@2027-03-05': '2027-01-10' } }, '2027-03-20')!
ok(/내셨는지 확인 부탁드립니다\. 아직이시면 9월 5일까지는/.test(late.lines.join('\n')) && late.ids[0].endsWith('#late'), '지난 뒤 — 여섯 달', late)
const both = rec([F('이노비즈', '2027-04-30까지'), F('특허', '등록번호 10-1234567 · 등록일 2024-03-05'), F('특허 10-7654321', '등록번호 10-7654321 · 등록일 2023-02-20')])
const bl = keepLetter(both, '2027-01-25')!
ok(bl.ids.length === 3 && /외 2건$/.test(bl.title) && /인증과 특허/.test(bl.lines[0]), '여러 건도 한 통', bl)
ok(!keepLetter({ ...v, status: 'waiting' }, '2027-09-05') && !!keepLetter({ ...v, status: 'completed' }, '2027-09-05') && !keepLetter({ ...v, archivedAt: NOW }, '2027-09-05'), '일을 마친 고객에게도 — 계약 전 · 보관은 아니다')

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
const filled = withKeepDate(typed, keepUnknown(typed).find((r) => r.kind === 'venture')!, '2028-03-01', id)
ok(filled.customFields.length === 1 && filled.customFields[0].label === '벤처기업' && filled.customFields[0].value === '2028-03-01까지' && !keepUnknown(filled).some((r) => r.kind === 'venture'), '적으면 회사 정보 칸으로', filled.customFields)
const again = withKeepDate(v, keepRights(v)[0], '2031-03-01', id)
ok(again.customFields.length === 1 && /^확인번호 20240101-01 · 확인일 2025-03-02 · 벤처기업협회 · 2031-03-01까지$/.test(again.customFields[0].value), '번호 · 기관은 그대로 · 날짜만', again.customFields[0].value)
const preg = withKeepDate(rec([F('특허', '등록번호 10-1234567')]), keepRights(rec([F('특허', '등록번호 10-1234567')]))[0], '2024-03-05', id)
ok(preg.customFields[0].value === '등록번호 10-1234567 · 등록일 2024-03-05', '특허는 등록일로', preg.customFields[0].value)

/* 8. 특허증 두 장 ------------------------------------------------------------ */
const doc = (no: string, on: string): string => `특 허 증\n특허번호 제 ${no} 호\n출원번호 제 10-2021-0012345 호\n출 원 일 2021년 02월 03일\n등 록 일 ${on}\n발명의 명칭 자동 포장 장치\n특허청장`
const p1 = parseCertificateDocument(doc('10-1234567', '2024년 03월 05일'))!
ok(p1.number === '10-1234567' && p1.date === '2024-03-05' && p1.filed === '2021-02-03' && /출원일 2021-02-03/.test(certificateValue(p1)), '특허증 — 띄어 찍힌 등록일 · 출원일', p1)
ok(parseCertificateDocument('상 표 등 록 증\n상표등록번호 제 40-1234567-0000 호\n출원일 2016년 1월 2일\n등록일 2017년 9월 10일\n존속기간만료일 2027년 9월 10일\n특허청장')?.validUntil === '2027-09-10', '상표등록증 — 만료일')
for (const [t, label] of [[doc('10-1234567', '2024년 03월 05일'), '특허증'], ['상 표 등 록 증\n상표등록번호 제 40-1234567 호\n등록일 2017년 9월 10일', '상표등록증'], ['디자인등록증\n등록번호 제 30-1234567 호\n등록일 2024년 1월 2일', '디자인등록증'], ['실용신안등록증\n등록번호 제 20-0412345 호\n등록일 2024년 1월 2일', '실용신안등록증'], ['직접생산확인증명서\n업체명 (주)한솔테크\n유효기간 2026.5.1 ~ 2028.4.30', '직접생산확인증명서']]) {
  const at = placeDocument({ text: t, fileName: 'scan001.pdf' }, allDocumentMetas(rec([])))
  ok(at.label === label && at.sure, `서류 종류 — ${label}`, at)
}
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

const list = runListAsk({ key: 'keep', heard: '곧 챙길 인증 · 특허' } as never, [both, { ...typed, id: 'c2', companyName: '다움에너지' }, { ...both, id: 'c3', companyName: '문의업체', status: 'waiting' }] as never, '2027-01-25')
ok(list.title === '여섯 달 안에 챙길 인증 · 특허 3건(1곳)' && /2\/20 전까지/.test(list.rows[0].value) && list.notes.some((x) => /업체 1곳은 못 봤어요/.test(x)), '목록 — 가까운 차례 · 날짜 모르는 곳은 그렇다고 · 계약 전은 뺌', list)
const one = planCommand('한솔테크 이노비즈 갱신 언제야', ctx) as { ask: never }
const card = clientInfoResult(one.ask, both, '2027-01-25')
ok(/3월 26일까지 다시 신청해야 이어져요/.test(JSON.stringify(card)), '업체 한 곳 — 언제까지', card)

console.log(`keep: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
