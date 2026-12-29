/** D-1031 카톡 대화 붙여넣기 — 꼴 읽기 · 누가 고객인지 · 약속 · 서류 · 할 일 · 한 번에 저장 · 되돌리기 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { apptHeard, heardWords, undoAppt } from '../apptResult'
import { planCommand } from '../command/router'
import { compoundParts } from '../command/compound'
import { followUp } from '../command/followUp'
import { commandHandoff } from '../command/handoff'
import { contactRead } from '../contactLine'
import { takeKakao } from '../kakaoHand'
import { docsToAsk, withKakao, type KakaoInput } from '../kakaoSave'
import { isKakaoTalk } from '../kakaoShape'
import { clientsOfTalk, customersOf, freshOf, plainTalk, readKakaoTalk, readTalk, recentTalk, savedKeys, talkMemo, withDays } from '../kakaoTalk'

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const T = '2026-12-30'
const ME = '이상호'
const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => ({ ...normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', status: 'active' } as never), ...over })
const REC = base()
const talkOf = (raw: string, last = '2026-12-29') => recentTalk(withDays(readKakaoTalk(raw)!, last)).talk
const read = (raw: string, last = '2026-12-29') => {
  const t = talkOf(raw, last)
  return readTalk(t, customersOf(t, ME, REC).customers, T)
}
/** 한 줄로 — 서류(기한) | 약속 | 할 일 | 또렷하지 않음 */
const say = (raw: string, last?: string) => {
  const r = read(raw, last)
  return [r.docs.map((d) => `${d.name}${d.due ? `@${d.due.slice(5)}` : ''}${d.asked ? '(부탁)' : ''}`).join(','), r.next ? `${r.next.date.slice(5)} ${r.next.text}` : '', r.mine.map((m) => `${m.text}@${m.date.slice(5)}`).join(','), r.unsettled ? '또렷하지 않음' : ''].join(' | ')
}
const me = (t: string, at = '오후 3:10') => `[이상호] [${at}] ${t}`
const you = (t: string, at = '오후 3:12') => `[김한솔 대표] [${at}] ${t}`

/* 꼴 */
check('F1 PC 에서 복사한 글', isKakaoTalk(me('안녕하세요')) && readKakaoTalk([me('안녕하세요'), you('네')].join('\n'))?.lines.length === 2)
check('F2 카톡이 아닌 글은 아니다', !['안녕하세요', '[공지] 내일 회의', '1. 견적서 보내기\n2. 전화', '2026년 12월 29일 회의록', '한솔테크 [오후 3:10] 방문'].some((t) => isKakaoTalk(t)))
const PHONE_TXT = `김한솔 대표 님과 카카오톡 대화\n저장한 날짜 : 2026-12-30 09:00:11\n\n2026년 12월 29일 화요일\n2026년 12월 29일 오후 3:12, 이상호 : 주주명부 보내주실 수 있을까요?\n2026년 12월 29일 오후 3:15, 김한솔 대표 : 네 금요일까지 챙겨드릴게요\n2026년 12월 29일 오후 3:16, 이상호 : 감사합니다`
check('F3 휴대폰에서 내보낸 글 — 상대 이름 · 날짜', readKakaoTalk(PHONE_TXT)?.partner === '김한솔 대표' && readKakaoTalk(PHONE_TXT)?.lines[0].day === '2026-12-29' && say(PHONE_TXT).startsWith('주주명부@01-01'), say(PHONE_TXT))
check('F4 아이폰 꼴', say(`2026. 12. 29. 오후 3:12, 이상호 : 1월 5일 화요일 오후 2시 사무실 방문 어떠세요?\n2026. 12. 29. 오후 3:15, 김한솔 : 좋아요~ 그때 뵐게요`).includes('01-05'), say(`2026. 12. 29. 오후 3:12, 이상호 : 1월 5일 화요일 오후 2시 사무실 방문 어떠세요?\n2026. 12. 29. 오후 3:15, 김한솔 : 좋아요~ 그때 뵐게요`))
const CSV = `Date,User,Message\n2026-12-29 15:10:00,"이상호","사업자등록증, 재무제표 부탁드립니다"\n2026-12-29 15:12:00,"김한솔 대표","네 ""내일"" 보내드릴게요"\n`
check('F5 맥에서 내보낸 표', isKakaoTalk(CSV) && readKakaoTalk(CSV)?.lines.length === 2 && read(CSV).docs.length === 2, readKakaoTalk(CSV))
check('F6 한 줄로 붙은 글도 나눈다', readKakaoTalk(`${me('사업자등록증 부탁드려요')} ${you('네 내일 보내드릴게요')}`)?.lines.length === 2)
check('F7 이모티콘 · 삭제된 말은 뺀다 · 사진은 파일로', (() => {
  const t = readKakaoTalk([me('이모티콘'), you('삭제된 메시지입니다.'), you('사진'), you('파일: 사업자등록증.pdf'), you('네')].join('\n'))
  return t?.lines.length === 3 && t.lines[0].file === '사진' && t.lines[1].file === '사업자등록증.pdf'
})())
check('F8 여러 줄로 보낸 말은 한마디', readKakaoTalk(`${me('서류 부탁드립니다\n- 사업자등록증\n- 재무제표')}\n${you('넵')}`)?.lines.length === 2)

/* 누구 */
check('W1 이름으로 업체 · 고객', clientsOfTalk(talkOf([me('a'), you('b')].join('\n')), [REC, base({ id: 'c2', companyName: '다움에너지', representativeName: '박다움' })], ME).map((r) => r.id).join() === 'c1' && customersOf(talkOf([me('a'), you('b')].join('\n')), ME, REC).customers.join() === '김한솔 대표')
check('W2 둘 다 모르는 이름이면 묻는다', (() => {
  const r = customersOf(talkOf(`[햇살] [오후 3:12] 내일 뵐게요\n[담쟁이] [오후 3:13] 넵`), ME, REC)
  return !r.sure && r.customers.length === 0
})())
check('W3 내 이름을 알면 나머지 한 분이 고객', customersOf(talkOf(`[햇살] [오후 3:12] 네\n[이상호] [오후 3:13] 넵`), ME, REC).customers.join() === '햇살')

/* 읽기 — 말한 날부터 · 상대가 그러자고 했을 때만 */
const CASES: [string, string, string][] = [
  ['부탁 → 네 내일', [me('대표님 사업자등록증이랑 최근 재무제표 부탁드립니다'), you('네 내일 보내드릴게요')].join('\n'), '사업자등록증@12-30,최근 재무제표@12-30 |  |  | '],
  ['부탁만 하고 답은 네', [me('사업자등록증 부탁드립니다'), you('넵')].join('\n'), '사업자등록증(부탁) |  |  | '],
  ['날을 묻고 네', [me('다음 주 화요일 오후 2시에 방문드려도 괜찮으실까요?'), you('네 좋습니다')].join('\n'), ' | 01-05 방문 · 오후 2시 |  | '],
  ['날을 묻고 거절', [me('다음 주 화요일 오후 2시에 방문드려도 괜찮으실까요?'), you('화요일은 어렵습니다')].join('\n'), ' |  |  | 또렷하지 않음'],
  ['묻기만 하고 답 없음', me('다음 주 화요일 오후 2시에 방문드려도 괜찮으실까요?'), ' |  |  | 또렷하지 않음'],
  ['정한 뒤 바꾸자', [me('다음 주 화요일 오후 2시에 방문드리겠습니다'), you('네'), you('죄송한데 화요일 일정이 생겨서요 다른 날로 바꿔도 될까요?', '오후 6:20')].join('\n'), ' |  |  | 또렷하지 않음'],
  ['내가 할 일', [you('견적서는 언제쯤 받을 수 있을까요?', '오후 3:00'), me('네 견적서 내일까지 보내드리겠습니다')].join('\n'), ' |  | 견적서 보내기@12-30 | '],
  ['견적서는 · 자료를', [you('네', '오후 3:00'), me('견적서는 모레까지 보내드리겠습니다')].join('\n'), ' |  | 견적서 보내기@12-31 | '],
  ['이미 보낸 것은 할 일이 아니다', [me('견적서 오늘 보내드리겠습니다'), me('파일: 한솔테크 견적서.pdf', '오후 4:22')].join('\n'), ' |  |  | '],
  ['고객이 부탁한 것', [you('계약서 사본 하나 보내주세요', '오후 3:00'), me('네 바로 보내드릴게요')].join('\n'), ' |  | 계약서 사본 하나 보내기@12-30 | '],
  ['보내면 되냐는 물음', [you('재무제표 보내드리면 될까요?', '오후 3:00'), me('네 재무제표 보내주시면 됩니다')].join('\n'), '최근 재무제표(부탁) |  |  | '],
  ['인사', [you('새해 복 많이 받으세요', '오후 3:00'), me('대표님도 새해 복 많이 받으세요!')].join('\n'), ' |  |  | '],
]
CASES.push(
  ['다른 물건을 주겠다는 말', [me('사업자등록증 부탁드립니다'), you('인감도장도 금요일에 드릴게요')].join('\n'), '사업자등록증(부탁) |  |  | '],
  ['세무사님께 받아서', [me('재무제표 부탁드립니다'), you('네 세무사님께 받아서 금요일까지 보내드릴게요')].join('\n'), '최근 재무제표@01-01 |  |  | '],
  ['말씀하신 서류', [me('주주명부랑 정관 부탁드립니다'), you('말씀하신 서류 모레 메일로 보내드리겠습니다')].join('\n'), '주주명부@12-31,정관@12-31 |  |  | '],
)
for (const [name, raw, want] of CASES) check(`R ${name}`, say(raw) === want, say(raw))
check('R 어제 한 말의 내일은 오늘 — 오늘 한 말의 내일은 내일', say([me('재무제표 부탁드립니다'), you('네 내일 보내드릴게요')].join('\n'), T).startsWith('최근 재무제표@12-31'))
check('R 아직 답하지 않은 말', read([me('자료 잘 받았습니다', '오전 10:21'), you('그런데 벤처인증은 언제쯤 나올까요?')].join('\n')).unanswered.includes('벤처인증') && read([you('언제쯤 나올까요?', '오전 10:21'), me('다음 주예요')].join('\n')).unanswered === '')
check('R 고객이 보낸 파일', read([you('파일: 사업자등록증.pdf'), you('사진')].join('\n')).files.join() === '사업자등록증.pdf,사진')
check('R 카톡 꼴이 아닌 글은 고객 말로 — 답 안 한 말이라고 하지 않는다', (() => {
  const t = withDays(plainTalk('재무제표는 금요일까지 보내드릴게요. 가능할까요?')!, '2026-12-29')
  const r = readTalk(t, ['고객'], T)
  return r.docs[0]?.due === '2027-01-01' && r.unanswered === ''
})())
check('R 두 주보다 앞 말은 읽지 않는다', recentTalk(readKakaoTalk(`2026년 11월 1일 오후 3:12, 이상호 : 주주명부 보내주세요\n${PHONE_TXT}`)!).older === 1)

/* 두 번 붙여 넣기 */
{
  const first = [me('사업자등록증 부탁드립니다'), you('네 내일 보내드릴게요')].join('\n')
  const t1 = talkOf(first)
  const memo = talkMemo(t1, ['김한솔 대표'], t1.lines.map(() => true))
  const t2 = talkOf(`${first}\n${you('인감증명서도 금요일에 드릴게요', '오후 5:00')}`)
  const fresh = freshOf(t2, ['김한솔 대표'], savedKeys([memo]))
  const r = readTalk(t2, ['김한솔 대표'], T, fresh)
  check('K1 이미 적은 말은 빼고 새 말만', fresh.join() === 'false,false,true' && r.docs.map((d) => d.name).join().includes('인감증명서') && r.docs.length === 1, [fresh, r.docs])
  check('K2 다시 붙인 글의 업무 일기는 새 말만', talkMemo(t2, ['김한솔 대표'], fresh).split('\n').length === 2)
  check('K3 업무 일기 첫 줄은 이야기한 기록으로 읽힌다 · 내가 보내기만 했으면 아니다', contactRead(memo) === 'talked' && contactRead(talkMemo(t1, [], [true, true])) !== 'talked', [memo, contactRead(memo), contactRead(talkMemo(t1, [], [true, true]))])
  check('K4 주민등록번호 · 비밀번호는 남기지 않는다', !/8\d{5}-1\d{6}|qwer1234/.test(talkMemo(talkOf(you('주민번호 800101-1234567 이고 홈택스 비밀번호: qwer1234 입니다')), ['김한솔 대표'], [true])))
}

/* 저장 */
const names = (r: { items: { label: string }[] }) => r.items.map((i) => i.label).join()
const AT = '2026-12-30T01:00:00.000Z'
const input = (raw: string, over: Partial<KakaoInput> = {}): KakaoInput => {
  const t = talkOf(raw)
  const c = customersOf(t, ME, REC).customers
  const r = readTalk(t, c, T)
  return { memo: talkMemo(t, c, t.lines.map(() => true)), day: r.day, heard: r.heard, heardOn: true, replaceOn: false, docs: r.docs, next: r.next, todos: r.mine, ...over }
}
{
  const raw = [me('사업자등록증이랑 주주명부 부탁드립니다'), you('사업자등록증은 내일 보내드릴게요'), you('직원 12명이고 내년에 청년 2명 더 뽑을 계획이에요'), me('다음 주 화요일 오후 2시에 방문드려도 괜찮으실까요?', '오후 3:20'), you('네 좋습니다', '오후 3:21')].join('\n')
  const i = input(raw)
  const { next, docs } = withKakao(REC, i, { today: T, at: AT, id: 'k1' })
  check('S1 약속 · 서류 · 사정이 한 번에', next.nextActionDueDate === '2027-01-05' && docs === 2 && next.docRequests.length === 2 && next.employeeCount.includes('12'), [next.nextAction, next.docRequests, next.employeeCount])
  check('S2 주시기로 한 것과 내가 부탁만 한 것은 다른 줄 — 약속하지 않은 것에 날을 적지 않는다', next.docRequests.some((r) => names(r) === '사업자등록증' && r.dueOn === '2026-12-30') && next.docRequests.some((r) => names(r) === '주주명부' && !r.dueOn), next.docRequests)
  const again = withKakao(next, i, { today: T, at: AT, id: 'k1' }).next
  check('S3 다시 눌러도 요청한 서류가 한 벌', again.docRequests.length === 2, again.docRequests.map(names))
  const back = undoAppt(next, REC, next)
  check('S4 되돌리면 그 전 그대로', back.nextActionDueDate === REC.nextActionDueDate && (back.docRequests ?? []).length === 0 && back.employeeCount === REC.employeeCount, back.docRequests)
  check('S5 끈 것은 적지 않는다', (() => {
    const off = withKakao(REC, { ...i, docs: [], next: null, heardOn: false }, { today: T, at: AT, id: 'k1' }).next
    return (off.docRequests ?? []).length === 0 && !off.nextActionDueDate && off.employeeCount === REC.employeeCount
  })())
  check('S6 활동 기록은 말한 날로', next.activity.some((a) => a.text.startsWith('카톡으로 이야기함') && a.at.slice(0, 10) === '2026-12-29'), next.activity.slice(0, 3))
}
{
  const asked = withKakao(REC, input([me('재무제표 부탁드립니다'), you('넵')].join('\n')), { today: T, at: AT, id: 'k1' }).next
  const later = input([me('재무제표 부탁드립니다'), you('넵'), you('재무제표 금요일까지 드릴게요', '오후 5:00')].join('\n'))
  const plan = docsToAsk(asked, later.docs, later.day)
  const next = withKakao(asked, later, { today: T, at: AT, id: 'k2' }).next
  check('S7 이미 부탁한 서류는 새 줄 대신 날만', plan.fresh.length === 0 && next.docRequests.length === 1 && next.docRequests[0].dueOn === '2027-01-01', next.docRequests)
}
check('S8 고객이 한 말만 업체 사정으로 — 내가 한 말은 아니다', (() => {
  const i = input([me('보통 직원 50명 넘는 곳은 혜택이 달라요'), you('아 네 그렇군요')].join('\n'))
  return heardWords(apptHeard(i.heard, REC, T, i.day)).length === 0
})())

/* 말 · 다른 대화창 */
const ctx = { today: T, clients: [REC, base({ id: 'c2', companyName: '다움에너지', representativeName: '박다움' })] }
const RAW = [me('견적서 보내드릴게요'), you('네 다움에너지 대표도 관심 있대요')].join('\n')
check('C1 붙여 넣으면 골라 적는 창 — 대화 속 다른 업체 이름에 붙이지 않는다', (() => {
  const p = planCommand(RAW, ctx)
  return p?.kind === 'kakao' && p.text === RAW && p.clientId === null
})())
check('C2 첫 줄에 적은 업체', (() => {
  const p = planCommand(`다움에너지 카톡이야\n${RAW}`, ctx)
  return p?.kind === 'kakao' && p.clientId === 'c2'
})())
for (const q of ['카톡 대화 붙여 넣을게', '한솔테크 카톡 대화 정리해 줘', '카카오톡 내용 기록해 줘']) check(`C3 말로 — ${q}`, planCommand(q, ctx)?.kind === 'kakao' && (planCommand(q, ctx) as { text: string }).text === '')
for (const q of ['카톡 대화 어떻게 정리해', '카톡 대화 정리했어', '한솔테크 카톡으로 견적서 보내기 할 일 넣어 줘', '카톡 문구 만들어 줘', '카톡 대화 정리하지 마']) check(`C4 다른 말 — ${q}`, planCommand(q, ctx)?.kind !== 'kakao', planCommand(q, ctx))
check('C5 이어 말하기 · 앞 말 잇기로 쪼개지 않는다', compoundParts(RAW, ctx) === null && followUp(RAW, { text: '한솔테크 할 일 뭐 있어', at: 1 } as never, 2, ctx as never) === null)
check('C6 다른 대화창에서는 창이 있는 화면으로 들고 간다 — 주소에 대화를 싣지 않는다', (() => {
  const h = commandHandoff(RAW, T, { allowAssistant: true, clients: ctx.clients, focusClientId: 'c1' })
  const got = takeKakao()
  return h?.path === '/ops/clients/c1?tab=journal&kakao=1' && got === RAW && takeKakao() === ''
})())

console.log(`kakao: ${pass} passed · ${fail} failed`)
if (fail) process.exit(1)
