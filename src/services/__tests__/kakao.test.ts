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
import { docsToAsk, filesToPut, filesTodoText, withKakao, type KakaoInput } from '../kakaoSave'
import { isKakaoTalk } from '../kakaoShape'
import { clientsOfTalk, sureClient, customersOf, freshOf, meOf, plainTalk, readKakaoTalk, readTalk, recentTalk, savedKeys, talkMemo, withDays } from '../kakaoTalk'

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

/* 독립 검토에서 나온 것 — 틀린 약속 · 남의 말 · 받은 서류 · 비밀번호 */
const VISIT = me('다음 주 화요일 오후 2시에 방문드리겠습니다', '오후 3:00')
const kept = (raw: string) => { const r = read(raw); return r.next ? `${r.next.date.slice(5)} ${r.next.text}` : r.unsettled ? '비움' : '없음' }
for (const [n, tail] of [
  ['다른 때로 바꿈', [you('네 알겠습니다'), you('대표님 수요일 3시로 할까요?'), me('네 좋습니다')]],
  ['외근 · 다른 날', [you('제가 그날은 외근이라 목요일은 어떠세요?'), me('네 목요일 좋습니다')]],
  ['세미나', [you('앗 그날 세미나가 있어요 ㅠㅠ'), me('아 그럼 다시 말씀드릴게요')]],
  ['바빠서', [you('요즘 너무 바빠서요 제가 연락드릴게요')]],
  ['시각만 늦춤', [you('네'), you('3시로 늦춰도 될까요?'), me('네 괜찮습니다')]],
  ['취소', [you('네'), you('죄송한데 화요일 방문은 취소해 주세요')]],
] as [string, string[]][]) check(`R1 정한 뒤 바뀐 약속은 비워 둔다 — ${n}`, kept([VISIT, ...tail].join('\n')) === '비움', kept([VISIT, ...tail].join('\n')))
for (const [n, tail] of [
  ['그대로', [you('네 알겠습니다')]],
  ['같은 때를 다시', [you('네 화요일 2시에 뵙겠습니다')]],
  ['서류 이야기', [you('네 정관은 내일 보내드릴게요'), me('네 감사합니다')]],
  ['준비할 것', [you('네 그날 준비할 서류 있을까요?'), me('사업자등록증만 부탁드립니다')]],
  ['내 다른 답', [you('네'), you('한도는 얼마나 나올까요?'), me('확인하고 말씀드리겠습니다')]],
  ['주차', [you('네 좋습니다! 주차 되나요?')]],
] as [string, string[]][]) check(`R1b 그대로인 약속은 지킨다 — ${n}`, kept([VISIT, ...tail].join('\n')).startsWith('01-05 '), kept([VISIT, ...tail].join('\n')))
const ASK2 = me('다음 주 화요일 2시 방문 괜찮으세요?', '오후 3:00')
for (const a of ['네 근데 제가 확인하고 말씀드릴게요', '네? 저 그날 부산인데요', '그때는 좀 그렇네요', '확인했습니다. 일정 보고 연락드릴게요', '네이버로 검색해보고 연락드릴게요', '예정된 회의가 있어서요 ㅠ', '아마 될 거예요', '네 시간 확인하고 연락드릴게요', '네 수요일은요?']) check(`R2 그러자고 한 것이 아니다 — ${a}`, kept([ASK2, you(a)].join('\n')) === '비움', kept([ASK2, you(a)].join('\n')))
for (const a of ['네', '넵!', '네네', '네네 좋습니다', '네알겠습니다', '좋아요~ 그때 뵐게요', '네 그때 뵙겠습니다', '알겠습니다', '네 괜찮습니다', '그렇게 하시죠', '예 가능합니다', '넵 화요일 2시 좋습니다', 'ㅇㅋ', '감사합니다. 네 좋아요']) check(`R2b 그러자고 했다 — ${a}`, kept([ASK2, you(a)].join('\n')).startsWith('01-05 '), kept([ASK2, you(a)].join('\n')))
/* 세 번째 검토(700개 대화) — 확실할 때만 켜 둔 채. 끈 것 · 비움은 괜찮고, 틀린 날이 켜진 것은 안 된다 */
/** '>' 는 나 · '<' 는 고객 → 켜 둔 약속(끈 것은 '끔 …' · 없으면 '비움') */
const talk3 = (...rows: string[]) => rows.map((r, n) => (r[0] === '>' ? me : you)(r.slice(1).trim(), `오후 3:${String(10 + n)}`)).join('\n')
const on3 = (...rows: string[]) => {
  const r = read(talk3(...rows))
  return r.next ? `${r.nextSure ? '' : '끔 '}${r.next.date.slice(5)} ${r.next.text}` : '비움'
}
const V3 = '> 다음 주 화요일 오후 2시에 방문드리겠습니다'
const A3 = '> 다음 주 화요일 2시 방문 괜찮으세요?'
for (const [rows, want] of [
  [['> 다음 주에 한번 뵙고 싶은데 언제가 편하세요?', '< 목요일 오후 2시요', '> 네 그때 찾아뵙겠습니다'], '01-07'],
  [['> 다음 주 시간 어떠세요?', '< 목요일 오후 괜찮습니다', '> 그럼 목요일 오후 3시에 찾아뵙겠습니다', '< 네'], '01-07'],
  [['< 다음 주에 오시죠', '> 네 수요일 3시에 방문드릴게요', '< 네 좋습니다'], '01-06'],
  [[A3, '< 화요일은 안 되고 목요일 3시 어떠세요?', '> 네 목요일 3시에 방문드리겠습니다', '< 네'], '01-07'],
  [[V3, '< 네', '< 죄송한데 수요일로 바꿔도 될까요?', '> 네 수요일 2시에 방문드리겠습니다', '< 네 감사합니다'], '01-06'],
  [[V3, '< 네 알겠습니다'], '01-05'],
  [[A3, '< 아 네 알겠습니다'], '01-05'],
  [[A3, '< 대표님 네 좋습니다'], '01-05'],
  [[A3, '< 네 그럼 화요일에 봬요'], '01-05 방문 · 2시'],
  [[V3, '< 네 알겠습니다', '> 다음 주 월요일까지 재무제표 부탁드립니다', '< 네'], '01-05'],
  [['> 다음 주 화요일 2시30분에 방문드리겠습니다', '< 네 좋습니다'], '01-05 방문 · 2시 30분'],
] as [string[], string][]) check(`R19 그날이 켜진 채 — ${rows.join(' / ')}`, on3(...rows).startsWith(want), on3(...rows))
for (const rows of [
  ['> 1월 둘째 주에 방문드리려고 하는데 언제가 좋으세요?', '< 수요일 오후 2시요', '> 네 그때 방문드리겠습니다'],
  ['> 연휴 지나고 뵐까요?', '< 네 화요일이나 수요일이요', '> 그럼 수요일 2시에 뵙겠습니다', '< 넵'],
  [A3, '< 그 주는 휴가예요', '> 그럼 그 다음 주 화요일 2시에 방문드리겠습니다', '< 네'],
  [A3, '< 네 2시30분에 오세요'], [A3, '< 좋아요 3시30분이요'], [V3, '< 네', '< 두시30분이요', '> 네'],
  [A3, '< 네', '< 안되네요 죄송합니다'], [V3, '< 네', '< 어려울 것 같아요'], [V3, '< 네', '< 사장님이 안된대요'], [V3, '< 네', '< 이번엔 패스할게요'],
  [V3, '< 네', '< 갑자기 일이 생겨서요 죄송합니다', '> 네 괜찮습니다'], [V3, '< 네', '< 저 입원했어요'], [V3, '< 네', '< 코로나 걸렸어요 ㅠㅠ'],
  [V3, '< 네', '< 혹시 하루만 뒤로 가능할까요'], [V3, '< 네', '< 1주일 뒤로 해주세요', '> 네 알겠습니다'], [V3, '< 네', '< 설 지나고 하시죠', '> 네 그러시죠'], [V3, '< 네', '< 1.7로 해주세요', '> 네'],
  [V3, '< 네', '< 잠시만요'], [V3, '< 네', '< 와이프한테 물어볼게요'], [V3, '< 네', '< 나중에 연락드릴게요'],
  [V3, '< 네', '< 안 만나도 될 것 같아요'], [V3, '< 네', '< 방문은 됐고 카톡으로 주세요'], [V3, '< 네', '< 오지마세요'], [V3, '< 네', '< 담에 봬요'], [V3, '< 네', '< 담주 말고 다담주로 해주세요', '> 네'],
  [V3, '< 아니요'], [V3, '< 아뇨 괜찮아요'], [V3, '< 관심 없습니다'], [V3, '< 누구세요?'], [V3, '< 저 지금 해외예요'], [V3, '< 네 와이프랑 얘기해보고 답드릴게요'], [V3, '< 잘못 보내신 것 같아요'], [V3],
  [A3, '< 네 전화로 부탁드려요'], [V3, '< 네', '< 줌으로 하면 안될까요?', '> 네 줌으로 하시죠'], [V3, '< 네', '< 제가 사무실로 갈게요', '> 네 기다리겠습니다'],
  ['> 다음 주 화요일 2시에 통화 괜찮으세요?', '< 네 좋아요 근데 방문 부탁드려요'],
  ['> 담당자분께 다음 주 화요일에 전화드리라고 하겠습니다', '< 네 감사합니다'], ['> 1월 5일 수요일 오후 2시에 방문드리겠습니다', '< 네 좋습니다'],
  ['> 다음 주 화요일이나 수요일 2시에 방문드려도 될까요?', '< 네 좋아요'], ['> 다음 주 화요일 2시에 박대표님 미팅이 있어서요', '< 네'],
]) check(`R20 켜 두지 않는다 — ${rows.join(' / ')}`, /^(?:비움|끔)/.test(on3(...rows)), on3(...rows))
check('R21 정한 방문을 나중 연락이 덮지 않는다', on3(V3, '< 네 알겠습니다', '> 말씀하신 부분은 확인해서 내일 연락드리겠습니다').includes('01-05 방문 · 오후 2시'), on3(V3, '< 네 알겠습니다', '> 말씀하신 부분은 확인해서 내일 연락드리겠습니다'))
const memo3 = (...rows: string[]) => {
  const t = talkOf(talk3(...rows))
  return talkMemo(t, customersOf(t, ME, REC).customers, t.lines.map(() => true))
}
for (const [rows, secret] of [
  [['> 홈택스 부탁드려요', '< hansol2020', '< gksthf12!'], /hansol2020|gksthf12/],
  [['< 홈택스 hansol hansol12!'], /hansol12/],
  [['> 홈택스 접속 좀 할게요 대표님', '< 네 hansol2020 gksthf12! 입니다'], /hansol2020|gksthf12/],
  [['> 비번 부탁드려요', '< 네', '< 잠시만요', '< 찾는 중이에요', '> 네', '< gksthf12!'], /gksthf12/],
  [['> 공인인증서 비번 주시면 제가 할게요', '< 카톡으로 드려도 되나요?', '> 네 괜찮습니다', '< 넵', '< 잠시만요', '< gksthf12!'], /gksthf12/],
  [['> OTP 번호 불러주세요', '< 492817'], /492817/],
  [['< 카드 뒤 숫자 4자리 7788 이요'], /7788/],
] as [string[], RegExp][]) check(`R22 비밀은 남지 않는다 — ${rows.join(' / ')}`, !secret.test(memo3(...rows)) && !secret.test(read(talk3(...rows)).heard), memo3(...rows))
for (const [rows, keep] of [
  [['> 재무제표 계정과목 확인 부탁드려요', '< 가지급금 12000 이에요 가수금 3500'], /12000.*3500/],
  [['> 법인 계정에서 나간 돈 있으세요?', '< 5000 정도요'], /5000/],
  [['> 벤처인증서 번호 알려주세요', '< 20230104567 이에요'], /20230104567/],
  [['> 공동인증서 비밀번호도 확인 부탁드립니다', '< 사업자번호 1234567890 이에요'], /1234567890/],
  [['> 공동인증서 비밀번호도 확인 부탁드립니다', '< 010 1234 5678 로 전화 주세요'], /010 1234 5678/],
] as [string[], RegExp][]) check(`R23 보통 글은 남는다 — ${rows.join(' / ')}`, keep.test(memo3(...rows)), memo3(...rows))
const docs3 = (...rows: string[]) => read(talk3(...rows)).docs.filter((d) => d.sure).map((d) => d.name).join()
for (const rows of [
  ['> 재무제표 부탁드립니다', '< 파일: 재무제표.pdf', '> 재무제표 보내주셔서 감사합니다'], ['> 보내주신 재무제표 확인했습니다'], ['> 보내주신 재무제표 잘 보겠습니다 감사합니다'],
  ['> 재무제표 부탁드립니다', '< 재무제표 세무사님이 보내주셨어요'], ['> 재무제표 부탁드립니다', '< 전달했습니다'], ['> 재무제표 부탁드립니다', '< 지난번에 줬는데요'],
  ['> 정관 부탁드립니다', '< 정관은 없는데요'], ['> 주주명부 부탁드립니다', '< 네', '> 아 주주명부는 괜찮습니다 안 주셔도 돼요'],
]) check(`R24 이미 받은 · 없는 서류는 켜 두지 않는다 — ${rows.join(' / ')}`, docs3(...rows) === '', docs3(...rows))
for (const rows of [
  ['> 내일까지 도착하게 주주명부 보내주세요'], ['> 재무제표 보내주신 거 확인했습니다 주주명부도 보내주세요'], ['> 재무제표는 지난번에 주셨고 주주명부만 부탁드립니다'], ['> 재무제표 말고 주주명부 부탁드려요', '< 네'], ['> 재무제표는 필요 없고 주주명부만 부탁드려요', '< 네'],
]) check(`R25 부탁한 것만 — ${rows.join(' / ')}`, docs3(...rows) === '주주명부', docs3(...rows))
const mine3 = (...rows: string[]) => read(talk3(...rows)).mine.map((m) => `${m.text}@${m.date.slice(5)}`).join()
for (const [rows, want] of [
  [['> 재무제표 보내주시면 분석해서 말씀드릴게요'], ''], [['> 관심 있으시면 제안서 보내드리겠습니다'], ''], [['> 결과 나오면 바로 연락드리겠습니다'], ''],
  [['> 계약서 오늘 중으로 보내드리겠습니다', '< 네 잘 받았습니다'], ''],
  [['< 제안서 부탁드립니다', '> 네 금요일까지 드리겠습니다'], '제안서 보내기@01-01'], [['> 제안서 금요일까지 드리겠습니다'], '제안서 보내기@01-01'],
  [['< 세금계산서 부탁드립니다', '> 네 오늘 발행하겠습니다'], '세금계산서 발행하기@12-30'],
] as [string[], string][]) check(`R26 내가 할 일 — ${rows.join(' / ')}`, mine3(...rows) === want, mine3(...rows))
for (const after of ['< 이번 달은 자금이 빠듯해서 비용이 부담되네요', '< 공장에 불이 나서요', '< 이사 준비 중이라 어수선해요', '< 본사 감사가 나온대요'])
  check(`R26 그 뒤 '${after.slice(2)}' 는 끈 채`, on3('> 다음 주 화요일 오후 2시에 방문드리겠습니다', '< 네 알겠습니다', after) !== '01-05 방문 · 오후 2시', on3('> 다음 주 화요일 오후 2시에 방문드리겠습니다', '< 네 알겠습니다', after))
/* 물음과 답이 다른 줄인 회사 숫자 */
const EMPTY3 = normalizeClientOps({ id: 'q1', companyName: '새별', status: 'lead' } as unknown as ClientOpsRecord)
const num3 = (...rows: string[]) => apptHeard(read(talk3(...rows)).heard, EMPTY3, '2026-12-30', '2026-12-29').numbers.map((n) => `${n.asOf ? `${n.asOf} ` : ''}${n.label} ${n.display}`).join(' · ')
const say32 = (want: string, ...rows: string[]) => check(`R32 ${rows.join(' / ')} → ${want || '안 읽음'}`, num3(...rows) === want, num3(...rows))
say32('2025 매출 31억원', '> 작년 매출이 어느 정도 되실까요?', '< 31억 정도요')
say32('매출 12억원', '> 매출이 얼마나 되세요?', '< 네 한 12억이요')
say32('직원 수 14명', '> 직원분들은 몇 분이세요?', '< 14명이에요')
say32('2025 매출 31억원', '> 작년 매출이 어느 정도 되실까요?', '< 31억 정도요 재작년은 38억이었고요')
say32('2025 매출 31억원 · 직원 수 14명', '> 작년 매출이 어느 정도 되실까요?', '< 31억 정도요 재작년은 38억이었고요', '< 직원은 지금 14명이에요')
say32('', '> 매출이 얼마나 되세요?', '< 3억 대출이 있어서 걱정이에요')
say32('', '> 매출이 얼마나 되세요?', '< 10억은 안 돼요')
say32('', '> 매출이 얼마나 되세요?', '< 10억이 목표예요')
say32('', '> 직원분들은 몇 분이세요?', '< 5명 퇴사하고 지금은 잘 모르겠어요')
say32('', '> 매출 대비 인건비가 얼마나 되세요?', '< 5억이요')
say32('', '> 매출채권이 얼마나 되세요?', '< 3억이요')
say32('', '> 매출이 얼마나 떨어지셨어요?', '< 7억이요')
say32('', '> 직원 중에 4대보험 든 분은 몇 명이세요?', '< 9명이요')
say32('', '> 매출이랑 이익이 얼마나 되세요?', '< 31억에 3억이요')
say32('', '> 수출 매출은 얼마나 되세요?', '< 4억이요')
say32('2025 매출 31억원', '> 작년 매출 30억 넘으셨죠?', '< 네 31억이요')
say32('', '> 월 매출이 얼마나 되세요?', '< 2억 정도요')
say32('', '> 올해 매출은 얼마나 예상하세요?', '< 40억이요')
say32('', '> 대출은 얼마나 있으세요?', '< 5억이요')
say32('', '> 청년 직원은 몇 명이에요?', '< 3명이요')
say32('', '> 직원은 몇 명 더 뽑으실 계획이세요?', '< 2명이요')
say32('', '> 매출이랑 직원 수가 어떻게 되세요?', '< 31억이요')
say32('', '> 미팅에 몇 분 오세요?', '< 3명이요')
say32('', '> 직원 중에 육아휴직 쓰는 분은 몇 명이세요?', '< 1명이요')
say32('', '> 매출이 얼마나 되세요?', '< 네', '< 나중에 말씀드릴게요')
/* 회사 사정에 섞인 거절 · 내 말로 바꾼 것 — 켜 두지 않는다 */
const HELD = (after: string): string => on3('> 다음 주 화요일 오후 2시에 방문드리겠습니다', '< 네 알겠습니다', after)
for (const after of ['< 거래처 미팅이 그 시간에 있네요', '< 매출이 떨어져서 지금은 여유가 없네요', '< 직원들이 반대하네요', '< 이미 대출 받아서 필요 없을 것 같아요', '< 자금은 해결됐어요', '< 은행에서 대출 나와서 괜찮을 것 같아요', '< 세무사랑 하기로 했어요', '< 거래처에서 급하게 오라고 하네요', '< 현재 신용이 안 좋아서 의미가 있을까요', '< 정책자금은 됐고요', '< 직원 교육이 있는 날이네요', '< 기계가 고장나서 난리예요'])
  check(`R30 회사 이야기 속 흔들림 — '${after.slice(2)}'`, HELD(after) !== '01-05 방문 · 오후 2시', HELD(after))
for (const after of ['> 제가 착각했네요 그날은 부산입니다', '> 아 그날 제가 교육이 있네요', '> 다시 일정 잡아서 연락드리겠습니다', '> 그날은 통화로 대신하겠습니다', '> 우선 전화로 말씀드리겠습니다', '> 날짜는 다시 잡겠습니다', '> 방문 일정은 보류하겠습니다', '> 미팅은 줌으로 하시죠', '> 확정은 내일 드리겠습니다', '> 차가 고장 나서요', '> 비가 많이 온다네요 일정을 옮길까요?'])
  check(`R30 내 말로 바꿈 — '${after.slice(2)}'`, HELD(after) !== '01-05 방문 · 오후 2시', HELD(after))
for (const after of ['> 말씀하신 부분은 확인해서 내일 연락드리겠습니다', '> 출발할 때 연락드리겠습니다', '< 직원은 지금 14명이에요', '< 작년에 매출이 좀 줄어서 될까 모르겠네요', '< 저번에 말씀하신 정책자금은 어떻게 되나요?'])
  check(`R31 약속과 상관없는 말 — '${after.slice(2)}' 는 켜 둔 채`, HELD(after) === '01-05 방문 · 오후 2시', HELD(after))
/* 실제 같은 긴 대화 — 확실한 약속은 켜 둔 채 · 놓치던 서류 목록과 내 할 일 */
const LONG3 = [
  '> 정책자금 관련해서 한번 찾아뵙고 말씀 나누고 싶은데 언제가 편하실까요?', '< 이번 주는 결산 때문에 정신이 없고요 다음 주는 괜찮을 것 같아요', '> 네 그럼 다음 주 수요일이나 목요일 중에 어떠세요?', '< 목요일 오후가 좋겠네요 3시쯤?',
  '> 네 좋습니다 목요일 오후 3시에 사무실로 찾아뵙겠습니다', '< 넵 주소 보내드릴게요', '< 서울 강서구 마곡중앙로 59 1205호', '> 감사합니다. 미리 볼 수 있게 최근 3년 재무제표랑 사업자등록증, 부가세 과세표준증명 보내주실 수 있을까요?',
  '< 재무제표는 세무사한테 말해놓을게요 사업자등록증은 지금 드릴게요', '< 파일: 사업자등록증_한솔테크.pdf', '> 네 잘 받았습니다', '< 근데 저희 작년에 매출이 좀 줄어서 될까 모르겠네요', '> 작년 매출이 어느 정도 되실까요?', '< 31억 정도요 재작년은 38억이었고요', '< 직원은 지금 14명이에요',
  '> 네 그 정도면 충분히 검토해볼 수 있습니다. 가능한 자금 정리해서 목요일에 말씀드리겠습니다', '< 넵 감사합니다',
]
check('R27 긴 대화 — 다음 주 목요일 오후 3시가 켜진 채', on3(...LONG3) === '01-07 방문 · 오후 3시', on3(...LONG3))
check('R27 긴 대화 — 이미 온 사업자등록증은 빼고 나머지 둘', docs3(...LONG3) === '최근 재무제표,부가세 과세표준증명', docs3(...LONG3))
check('R28 고객이 물은 서류 목록 · 언제까지', docs3('< 필요한 서류가 뭐예요?', '> 1. 사업자등록증', '> 2. 재무제표 3개년', '> 이렇게 두 가지입니다', '< 네 월요일까지 보낼게요').split(',').length === 2, docs3('< 필요한 서류가 뭐예요?', '> 1. 사업자등록증', '> 2. 재무제표 3개년', '> 이렇게 두 가지입니다', '< 네 월요일까지 보낼게요'))
check('R28 인사 뒤에 이어 부탁한 서류', docs3('> 네 감사합니다 재무제표 보내주세요', '< 네').includes('재무제표'), docs3('> 네 감사합니다 재무제표 보내주세요', '< 네'))
check('R28 내가 보내 드리는 목록은 받을 서류가 아니다', docs3('> 저희가 보내드리는 서류 안내드립니다', '> 1. 정관', '> 2. 주주명부', '< 감사합니다') === '', docs3('> 저희가 보내드리는 서류 안내드립니다', '> 1. 정관', '> 2. 주주명부', '< 감사합니다'))
const LIST3 = ['> 필요 서류는 아래와 같습니다', '> 1. 법인등기부등본', '> 2. 주주명부', '> 3. 4대보험 가입자명부', '> 이번 주 금요일까지 부탁드립니다', '< 네 등기부는 제가 떼서 보내드릴게요', '> 네 감사합니다 견적서는 내일까지 보내드리겠습니다', '< 오늘 입금할게요', '> 넵 확인하고 연락드리겠습니다']
check('R28 한 줄씩 보낸 서류 목록', docs3(...LIST3).split(',').length === 3 && docs3(...LIST3).includes('주주명부'), docs3(...LIST3))
check("R28 인사 뒤에 이어 적은 내 할 일 · '확인하고 연락드리겠습니다' 는 할 일이 아니다", mine3(...LIST3) === '견적서 보내기@12-30', mine3(...LIST3))
check('R29 상대가 내민 날을 받으면 정해진 것', on3('> 대표님 내일 오전 10시 미팅 확인차 연락드립니다', '< 아 죄송한데 내일 갑자기 현장에 일이 생겨서요', '< 혹시 모레 같은 시간 괜찮으세요?', '> 네 괜찮습니다 모레 10시에 뵙겠습니다', '< 감사합니다') === '12-31 미팅 · 10시')
check('R3 사람 이름 속 회사 이름 — 둘 다 내밀어 고르게', clientsOfTalk(readKakaoTalk('[김한솔] [오후 3:12] 네')!, [base({ id: 'a', companyName: '한솔', representativeName: '박철수' }), base({ id: 'b', companyName: '다움에너지', representativeName: '김한솔' })], ME).length === 2)
/* 두 번째 검토 — 낱말을 더하는 대신 '그대로라고 말한 것만 지킨다' */
for (const tail of [
  [you('화요일은 선약이 있는데요')], [you('화요일은 어려운데 어쩌죠')], [you('저희 화요일은 휴무예요')], [you('아니요 화요일 말고요')], [you('안 오셔도 돼요')], [me('제가 화요일에 못 가게 됐습니다')],
  [you('2시 반도 괜찮으세요?'), me('네 2시 반에 뵙겠습니다')], [you('15:30은 어떠세요?'), me('네 좋습니다')], [you('세 시는 안 될까요?'), me('네 가능합니다')], [you('오전으로 가능할까요?'), me('네 가능합니다')], [you('수욜 어때요?'), me('네 수욜 좋습니다')],
  [you('그 다음 주는 어떠세요?'), me('네 좋습니다')], [you('네 근데 그날은 좀 애매하네요')], [you('그날 오전에 오시면 안 될까요?')], [you('혹시 시간 조금 조정될까요?')], [you('넵 확인해볼게요')], [you('네 잠시만요')], [you('네 제가 그날은 병원 예약이라')],
  [you('네'), you('아 그날 딸 졸업식이네요')], [you('네'), me('그날 제가 부산에 있을 것 같습니다')], [you('네'), you('다음 주는 정신이 없을 것 같아요')], [you('목요일로 하시죠')], [you('네'), me('1월 6일 2시로 다시 잡겠습니다')],
]) check(`R13 바뀐 · 거절한 약속은 비워 둔다 — ${tail.map((x) => x.split('] ').pop()).join(' / ')}`, kept([VISIT, ...tail].join('\n')) === '비움', kept([VISIT, ...tail].join('\n')))
for (const a of ['네 제가 그날은 병원 예약이라', '네 안녕하세요 화요일은 선약이 있습니다', '넵 확인해볼게요', '네 잠시만요', '네 대표님께 여쭤보겠습니다', '알겠습니다 남편이랑 상의해볼게요', '네 직원들한테 물어보고요', '네 그 주는 휴가예요', '네 수요일이요?', '네 3시요?', '안녕하세요', '감사합니다', '네?'])
  check(`R13b 그러자는 말이 아니다 — ${a}`, kept([ASK2, you(a)].join('\n')) === '비움', kept([ASK2, you(a)].join('\n')))
for (const tail of [
  [you('요즘 직원들이 바빠서 정신이 없네요')], [you('네'), me('작년 7월 20일에 신청하신 건도 같이 보겠습니다')], [you('네 그날 뵐게요'), you('재무제표는 금요일까지 보내드릴게요')], [you('네 좋습니다 다음 주에 뵙겠습니다')], [you('네'), me('그날 신분증 준비 부탁드립니다')],
  [you('네'), you('화요일 2시 맞으시죠?'), me('네 맞습니다')], [you('네 기다리겠습니다'), you('주소는 성수동 12-3 이에요')], [you('네'), me('감사합니다 대표님 오늘도 좋은 하루 되세요')], [you('네 알겠습니다'), you('직원 12명이고 매출 30억 정도예요')], [you('네 14:00 에 뵙겠습니다')], [you('네'), me('입금은 1월 10일까지 부탁드립니다')],
]) check(`R13c 상관없는 말은 약속을 지우지 않는다 — ${tail.map((x) => x.split('] ').pop()).join(' / ')}`, kept([VISIT, ...tail].join('\n')).startsWith('01-05 '), kept([VISIT, ...tail].join('\n')))
for (const [n, raw, want] of [
  ['오실 수 있나요', [you('목요일 2시에 오실 수 있나요?', '오후 3:00'), me('네 가능합니다 그때 뵙겠습니다')], '12-31 방문'],
  ['사무실로 오세요', [you('목요일 오후 2시에 사무실로 오세요', '오후 3:00'), me('네 알겠습니다')], '12-31 방문'],
  ['언제가 편하세요', [me('미팅은 언제가 편하세요?', '오후 3:00'), you('금요일 오후 4시요'), me('네 그때 찾아뵙겠습니다')], '01-01 미팅'],
  ['사이를 말한 날', [me('1/5~1/7 중에 방문드리겠습니다', '오후 3:00'), you('네')], '비움'],
  ['사이를 말한 시각', [me('화요일 2~3시 사이에 방문드리겠습니다', '오후 3:00'), you('네')], '비움'],
  ['기관이 나오는 날', [me('기관에서 1월 12일 2시에 현장 방문 나옵니다', '오후 3:00'), you('네')], '비움'],
  ['답이 없는 초대', [you('목요일 오후 2시에 사무실로 오세요', '오후 3:00')], '비움'],
  ['서류를 언제 주냐는 물음', [me('재무제표 언제 주실 수 있으세요?', '오후 3:00'), you('금요일 오후 4시요'), me('네 감사합니다')], '없음'],
] as [string, string[], string][]) check(`R14 ${n}`, kept(raw.join('\n')).startsWith(want), kept(raw.join('\n')))
{
  const r = read([VISIT, you('화요일은 휴무예요')].join('\n'))
  check('R14b 비워 둔 약속은 [날짜 정하기] 에 미리 적어 줄 것만 남긴다', r.next === null && r.maybe?.date === '2027-01-05', r)
}
for (const [n, lines] of [
  ['아이디 · 비밀번호를 한 줄에', [me('홈택스 아이디랑 비밀번호 좀 주세요'), you('hansol77 Hansol77!!')]], ['두 줄에', [me('홈택스 아이디랑 비밀번호 좀 주세요'), you('hansol77\nHansol77!!')]], ['말끝이 붙음', [me('비밀번호 알려주시겠어요?'), you('hansol77!! 입니다')]], ['붙여 씀', [me('비밀번호 알려주시겠어요?'), you('hansol77!!입니다')]],
  ['먼저 보내고 말함', [you('hansol77!!'), you('이게 비밀번호예요')]], ['계정을 물음', [me('홈택스 계정 좀 알려주세요'), you('hansol77 / hansol77!!')]], ['앞뒤를 나눠 적음', [you('주민번호 앞자리 800101 뒷자리 1234567 입니다')]], ['뒷자리만', [me('주민번호 뒷자리가 어떻게 되세요?'), you('1234567이에요')]], ['숫자 암호', [me('인증서 비밀번호 알려주세요'), you('네 98765432 입니다')]],
] as [string, string[]][]) {
  const t = talkOf(lines.join('\n'))
  const left = JSON.stringify(t.lines) + talkMemo(t, ['김한솔 대표'], t.lines.map(() => true))
  check(`R15 비밀번호 · 주민등록번호는 어디에도 남지 않는다 — ${n}`, !/hansol77|1234567|800101|98765432/i.test(left), t.lines.map((l) => l.text))
}
{
  const t = talkOf([me('비밀번호 알려주세요'), you('네 제 번호는 010-1234-5678 이고 사이트는 www.hansol.com 이에요'), you('잔금 3,000,000원은 1/5 10:30 에 보내고 직원은 120명이에요. 2027년 계획도 있어요'), you('사업자번호 123-45-67890 메일 kim@hansol.co.kr')].join('\n'))
  const all = t.lines.map((l) => l.text).join(' ')
  check('R15b 전화 · 주소 · 금액 · 날짜 · 사업자번호 · 메일은 그대로', ['010-1234-5678', 'www.hansol.com', '3,000,000원', '1/5 10:30', '120명', '2027년', '123-45-67890', 'kim@hansol.co.kr'].every((x) => all.includes(x)), all)
}
{
  const ASKD = me('사업자등록증이랑 주주명부 부탁드립니다', '오후 3:00')
  const on = (raw: string[]) => read(raw.join('\n')).docs.filter((d) => d.sure).map((d) => d.name).join()
  for (const [tail, want] of [
    [[you('사업자등록증은 지난번에 드렸는데요')], '주주명부'], [[you('둘 다 지난주에 메일로 드렸어요')], ''], [[you('보내놨어요')], ''], [[you('송부했습니다')], ''], [[you('메일 전송 완료했습니다')], ''], [[you('팩스 넣었습니다')], ''], [[you('네'), me('사업자등록증 도착했습니다')], '주주명부'], [[you('네 지난번에 말씀드렸듯이 다음 주에 될 것 같아요')], '사업자등록증,주주명부'],
  ] as [string[], string][]) check(`R16 이미 드린 서류는 켜 두지 않는다 — ${tail[0].split('] ').pop()}`, on([ASKD, ...tail]) === want, on([ASKD, ...tail]))
  for (const [n, raw, want] of [
    ['받은 것과 부탁한 것을 가른다', [me('사업자등록증은 받았고 재무제표만 부탁드립니다')], '최근 재무제표'], ['잘 받았습니다 …도 부탁드려요', [me('재무제표 잘 받았습니다 주주명부도 부탁드려요')], '주주명부'], ['있으신가요 → 보내드릴게요', [me('최근 재무제표 있으신가요?'), you('네 보내드릴게요')], '최근 재무제표'], ['있으신가요 → 없어요', [me('최근 재무제표 있으신가요?'), you('아직 없어요')], ''], ['받을 수 있을까요', [me('정관이랑 주주명부 좀 받을 수 있을까요')], '정관,주주명부'],
  ] as [string, string[], string][]) check(`R16b ${n}`, on(raw) === want, on(raw))
}
check('R17 언제 주냐는 물음에 날만 답한 것도 내 할 일', read([you('제안서 언제 주시나요?', '오후 3:00'), me('금요일까지 드리겠습니다')].join('\n')).mine.map((m) => `${m.text}@${m.date.slice(5)}`).join() === '제안서 보내기@01-01', read([you('제안서 언제 주시나요?', '오후 3:00'), me('금요일까지 드리겠습니다')].join('\n')).mine)
check('R17b 보냈다고 했으면 할 일이 아니다 · 초안을 자르지 않는다', read([me('견적서 내일까지 보내드리겠습니다'), me('메일 드렸어요', '오후 5:00')].join('\n')).mine.length === 0 && read(me('계약서 초안 작성해서 보내드리겠습니다')).mine[0]?.text.includes('초안'), read(me('계약서 초안 작성해서 보내드리겠습니다')).mine)
for (const [who, co, rep, want] of [['김대한', '(주)대한', '박민수', false], ['박하나', '하나', '최서준', false], ['정우성 이사', '우성(주)', '김민지', false], ['한솔 김대표', '한솔', '박철수', true], ['김한솔', '다움에너지', '김한솔', true], ['한솔테크 박과장', '한솔테크', '', true], ['우성(주) 정이사', '우성', '', true]] as [string, string, string, boolean][])
  check(`R18 업체를 바로 정해도 되는가 — ${who} / ${co}`, sureClient(readKakaoTalk(`[${who}] [오후 3:12] 네`)!, base({ id: 'a', companyName: co, representativeName: rep }), ME) === want)
const SECRET = [me('안녕하세요', '오후 2:00'), you('제 주민번호 800101-1234567 로 조회 좀 해주세요'), you('홈택스 비번 hansol77!! 인데 로그인 좀 확인해주세요'), me('공동인증서 비밀번호\nHansol77!!'), me('홈택스 비밀번호 알려주시겠어요?'), you('hansol88!!'), you('파일: 주민등록증_800101-1234567.jpg'), you('위 비밀번호로 확인해주세요')].join('\n')
{
  const t = talkOf(SECRET)
  const r = readTalk(t, ['김한솔 대표'], T)
  const all = JSON.stringify([t, r, talkMemo(t, ['김한솔 대표'], t.lines.map(() => true))])
  check('R4 비밀번호 · 주민등록번호가 할 일 · 물음 · 파일 이름 · 일기 어디에도 없다', !/hansol77|hansol88|Hansol77|1234567/.test(all) && all.includes('비밀번호는 넣지 않음'), all.slice(0, 700))
}
{
  const raw = [me('다음 주에 서류 정리해서 드리겠습니다', '오후 2:00'), '[박세무사] [오후 2:10] 재무제표는 제가 금요일까지 보내드릴게요', '[박세무사] [오후 2:11] 화요일 2시에 저희 사무실로 방문하시면 됩니다. 화요일 2시에 방문해 주세요', you('네 감사합니다', '오후 2:20')].join('\n')
  const t = talkOf(raw)
  const c = customersOf(t, ME, REC)
  const mine = meOf(t, c.customers, ME)
  const r = readTalk(t, c.customers, T, undefined, mine)
  const memo = talkMemo(t, c.customers, t.lines.map(() => true), mine)
  check('R5 셋이 있는 방 — 아는 고객만 켜고 묻는다 · 세무사 말은 내 할 일 · 약속이 아니다', !c.sure && c.customers.join() === '김한솔 대표' && mine.join() === '이상호' && !r.mine.some((m) => m.text.includes('재무제표')) && r.next === null && !r.docs.length, [c, mine, r.mine, r.next, r.docs])
  check('R5b 일기에는 그분 이름으로 · 다시 붙여도 이미 적은 말', memo.includes('다른 분(박세무사): 재무제표') && freshOf(t, c.customers, savedKeys([memo]), mine).every((v) => !v), memo)
  check('R5c 나를 모르면(이름 없음 · 둘이 남음) 사람에게 묻는다', meOf(t, ['김한솔 대표'], '').length === 0)
}
const askd = (raw: string) => read(raw).docs.map((d) => `${d.name}${d.sure ? '' : '?'}`).join(',')
for (const [n, raw, want] of [
  ['파일로 받음', [me('사업자등록증 부탁드립니다'), you('파일: 사업자등록증.pdf'), me('네 감사합니다')], ''],
  ['받았다고 말함', [me('사업자등록증 부탁드립니다'), you('사진'), me('사업자등록증 잘 받았습니다 감사합니다')], ''],
  ['사진 두 장', [me('사업자등록증 재무제표 부탁드립니다'), you('사진'), you('사진'), me('네 잘 받았습니다!')], '사업자등록증?,최근 재무제표?'],
  ['메일로 보냄', [me('사업자등록증 재무제표 부탁드립니다'), you('둘 다 메일로 보냈어요'), me('확인했습니다')], ''],
  ['보고 연락 달라', [me('재무제표 보시고 연락 주세요'), you('네')], ''],
  ['잘 봤다', [me('재무제표 잘 봤습니다. 다음 주에 시간 되시는 날 알려주세요'), you('네')], ''],
  ['수정본을 보냄', [me('정관 수정본 전달드려요. 검토 후 회신 부탁드립니다'), you('네')], ''],
  ['목록으로 부탁', [me('아래 서류 부탁드립니다\n- 사업자등록증\n- 재무제표'), you('네')], '사업자등록증,최근 재무제표'],
  ['주시면 감사', [me('정관 보내주시면 감사하겠습니다'), you('네')], '정관'],
  ['부탁드려요 감사합니다', [me('정관 부탁드려요 감사합니다'), you('네')], '정관'],
] as [string, string[], string][]) check(`R6 받을 서류 — ${n}`, askd(raw.join('\n')) === want, askd(raw.join('\n')))
check('R10 빈칸이 잔뜩 든 말도 바로 읽는다', (() => {
  const t0 = Date.now()
  read([me(`방문${' '.repeat(6000)}괜찮으세요?`), you('네')].join('\n'))
  return Date.now() - t0 < 500
})())
{
  const raw = [VISIT, you('네 알겠습니다')].join('\n')
  const t = talkOf(raw)
  const saved = savedKeys([talkMemo(t, ['김한솔 대표'], t.lines.map(() => true))])
  const more = talkOf(`${raw}\n${you('새해 복 많이 받으세요', '오후 9:00')}`)
  const f = freshOf(more, ['김한솔 대표'], saved)
  check('R12 이미 적은 약속은 인사 한마디가 늘었다고 다시 내밀지 않는다', f.filter(Boolean).length === 1 && readTalk(more, ['김한솔 대표'], T, f).next === null)
  const asked = talkOf(`${ASK2}`)
  const k2 = savedKeys([talkMemo(asked, ['김한솔 대표'], [true])])
  const yes = talkOf(`${ASK2}\n${you('네 좋습니다')}`)
  check('R12b 어제 물어본 것에 오늘 답이 왔으면 새로 정해진 것이다', readTalk(yes, ['김한솔 대표'], T, freshOf(yes, ['김한솔 대표'], k2)).next?.date === '2027-01-05')
  const dated = (d: string, x: string) => readKakaoTalk(`2026년 12월 ${d}일 월요일\n${x}`)!
  check('R12c 다른 날 같은 시각의 짧은 대답은 다른 말이다', freshOf(dated('29', you('네', '오전 9:01')), ['김한솔 대표'], savedKeys([talkMemo(dated('28', you('네', '오전 9:01')), ['김한솔 대표'], [true])]))[0] === true)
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

{
  const i = input([VISIT, you('네 알겠습니다')].join('\n'))
  const other = { ...REC, nextAction: '계약 미팅 · 오전 10시', nextActionDueDate: '2026-12-31' }
  const p = withKakao(other, { ...i, seen: { text: '', date: '' } }, { today: T, at: AT, id: 'k1' })
  check('R8 창을 연 뒤 다른 기기에서 적은 약속은 덮지 않는다', p.next.nextActionDueDate === '2026-12-31' && p.keptNext === true)
  check('R8b 본 그대로면 바꾼다', withKakao(other, { ...i, seen: { text: other.nextAction, date: other.nextActionDueDate } }, { today: T, at: AT, id: 'k1' }).next.nextActionDueDate === '2027-01-05')
  const once = withKakao(REC, i, { today: T, at: AT, id: 'k1' }).next
  const twice = withKakao(once, i, { today: T, at: AT, id: 'k1' }).next
  check('R9 다시 눌러도 활동 기록이 한 줄', twice.activity.filter((a) => a.text.startsWith('카톡으로 이야기함')).length === 1)
}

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

/* R33 카톡으로 받은 파일 → 서류함(D-1036) */
{
  const doc = (fileName: string, received = true) => ({ received, fileName }) as never
  const rec = { documents: { bizReg: doc('사업자등록증 (주)한솔.pdf'), fin: doc('재무제표.pdf', false) } } as never
  check('R33a 서류함에 있는 파일은 빼고 · 같은 이름은 한 번 · 받은 표시가 풀린 것은 다시', filesToPut(rec, ['사업자등록증  (주)한솔.PDF', '재무제표.pdf', '재무제표.pdf', '사진', '사진']).join() === '재무제표.pdf,사진,사진')
  check('R33b 할 일 글', filesTodoText(['재무제표.pdf', '사진', '사진']) === '카톡으로 받은 서류 넣기 — 재무제표.pdf 외 2개' && filesTodoText(['사진']) === '카톡으로 받은 서류 넣기 — 사진')
}

console.log(`kakao: ${pass} passed · ${fail} failed`)
if (fail) process.exit(1)
