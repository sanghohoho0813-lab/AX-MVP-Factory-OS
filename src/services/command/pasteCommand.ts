/**
 * D-910 붙여 넣은 글 → 할 일 · 업체 기록 — 대표(2026-12-13 개발 차례 ③): "ChatGPT · Claude 답을 붙여 넣으면 업체 기록 · 할 일로 바뀌는 길."
 *
 * ChatGPT · Claude · 회의록에서 받은 여러 줄 글('1. 서류 준비: 사업자등록증 …을 준비하세요 · 2. 정책자금 신청(마감 12월 20일) …')을
 * 오늘 대화창 · AI 비서에 붙여 넣고 '할 일로 넣어 줘 · 기록해 줘' 라고 하면(또는 할 일 목록 꼴이면)
 *  - 할 일 줄 → 넣을 할 일 판(늘 한 번 누르게 — 붙여 넣은 글은 시킨 말이 아니다 · 날짜 · 글은 판에서 고친다)
 *  - 업체 이름이 한 곳이면 → 그 업체 기록 판(원문은 업무 일기 메모 · 말한 숫자 · 사정 · 다음 약속은 대화창 '들은 말' 과 같은 talkFound/applyTalk — 한 번 누르게)
 * 줄 하나하나는 할 일 읽기와 같은 정리(todoLine — 날짜 · 시각 · 업체 · 종류)를 쓴다. 규칙으로 읽는다 — AI 가 아니다.
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dateOfTalk } from '../homeAsk/homeTalk'
import { talkNext } from '../homeAsk/talkAppt'
import { contractSaid } from '../contractSaid'
import { todoLine, type TodoCommandItem } from '../homeAsk/todoCommand'

export interface PasteNote {
  clientId: string
  /** 업무 일기 메모로 남길 원문(명령 줄은 빼고 · 1,500자까지) */
  memo: string
  /** 판에 보일 '알아들은 것'(없으면 '붙여 넣은 글 → 업체 기록') */
  heard?: string
  /** D-1007 만나고 온 말('방문했는데 …') — 적어 둔 약속과 맞으면 그 약속도 같이 '했어요' 로 닫는다 */
  met?: boolean
}

export interface PasteCmd {
  items: TodoCommandItem[]
  /** 업체 기록(그 업체가 한 곳일 때만) */
  note: PasteNote | null
  /** 시킨 말이 있었나(없으면 글 꼴만 보고 읽음) */
  asked: boolean
  heard: string
}

/** 할 일로 넣으라는 말 */
const ASK_TODO = /(?:할\s*일|일정|투두|todo|체크\s*리스트|해야\s*할\s*(?:일|것))\s*(?:로|으로|에|들로|목록으로)?\s*(?:좀\s*)?(?:정리해서|뽑아서|나눠서|만들어서|바꿔서)?\s*(?:넣어|적어|올려|옮겨|만들어|정리해|바꿔|뽑아|등록해|추가해)\s*(?:줘|주세요|줄래|줘요)/i
/** 업체 기록으로 남기라는 말 */
const ASK_NOTE = /(?:업체\s*)?(?:기록|메모|업무\s*일기|일지|상담\s*(?:내용|기록))\s*(?:으로|로|에)?\s*(?:좀\s*)?(?:정리해서)?\s*(?:남겨|적어|넣어|올려|저장해|기록해|추가해)\s*(?:줘|주세요|줄래|둬|줘요)|(?:^|\s)기록해\s*(?:줘|주세요|둬)/

const BULLET = /^(?:-?\s*\[\s*[xX ]?\s*\]|[-*•·▪◦‣→>]+|\(?\d{1,2}[.)]|[①-⑳]|[✅☑☐□✔️]+)\s*/
const CHECKBOX = /^\s*-?\s*\[\s*\]/
const MD = /\*\*|__|`|^#{1,6}\s*/g
const ACTIONY =
  /(하기|보내기|받기|만들기|챙기기|넣기|올리기|쓰기|내기|잡기|가기|알리기|확인|요청|준비|제출|작성|검토|정리|연락|전화|미팅|방문|신청|등록|발급|발행|납부|신고|발송|송부|회의|상담|통화|마감|예약|결제|청구|입금|이체|지급|정산|계약|점검|업데이트|수정|반영|공유|보고|안내|협의|발표|교육|면담|접수|처리|회신|답장|주문|구매|출장|촬영|업로드|배포|설치|테스트|마무리|완료)$/
const QUESTION = /(\?|어떻게|왜\s|뭐가|무엇이|인가요|일까요|나요$)/

/** 'ChatGPT 말끝' → 할 일 꼴('준비하세요' → '준비하기' · '받으세요' → '받기' · '확인할 것' → '확인하기') */
function plainEnd(t: string): string {
  return t
    .replace(/\s*[.!。]+$/, '')
    .replace(/(?:해\s*주세요|해주세요|하세요|하십시오|해야\s*(?:합니다|해요|함|한다|해)|합니다|할\s*것|하기\s*바랍니다|하시면\s*됩니다|하면\s*됩니다|하시기\s*바랍니다)$/, '하기')
    .replace(/(\S)(?:으세요|으십시오|세요|십시오)$/, '$1기')
    .trim()
}

/** 줄 정리 — 글머리표 · 꾸밈표 · 괄호 속 마감 날짜 */
function lineOf(raw: string): string {
  let t = String(raw ?? '').replace(MD, '').trim()
  t = t.replace(BULLET, '').replace(BULLET, '').replace(MD, '').trim()
  // 'A: B' → 'A — B'(A 가 짧은 이름표일 때)
  const colon = /^([^:：]{1,24})\s*[:：]\s*(.+)$/.exec(t)
  if (colon) t = `${colon[1].trim()} — ${colon[2].trim()}`
  return plainEnd(t)
}

/** 할 일 줄인가(동작 낱말로 끝나거나 날짜 · 시각을 말함 · 묻는 말 · 긴 설명 줄은 아님) */
function isAction(line: string, today: string): boolean {
  if (!line || line.length > 90 || QUESTION.test(line)) return false
  const core = line.replace(/\s*\([^)]*\)\s*$/, '').trim()
  return ACTIONY.test(core) || dateOfTalk(line, today) !== '' || /(?<!\d)\d{1,2}\s*시(?!간)/.test(line)
}
/** 머리 줄('다음 단계:' · '## 할 일') */
const isHeading = (raw: string): boolean => /^#{1,6}\s/.test(raw.trim()) || (/[:：]\s*$/.test(raw.trim()) && raw.trim().length <= 24)

/** focusId — 그 업체 화면 · [+] 로 고른 업체(이름을 말하지 않은 글은 그 업체로) */
export function pasteCommand(text: string, today: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}, focusId: string | null = null): PasteCmd | null {
  const raw = String(text ?? '')
  const lines = raw.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2 || raw.length > 6000) return null
  // 명령 줄 — 맨 앞이나 맨 끝 줄(짧은 줄)
  const isAsk = (l: string) => l.length <= 70 && (ASK_TODO.test(l) || ASK_NOTE.test(l))
  const head = isAsk(lines[0]) ? lines[0] : ''
  const tail = !head && isAsk(lines[lines.length - 1]) ? lines[lines.length - 1] : ''
  const ask = head || tail
  const body = lines.filter((_l, i) => !((head && i === 0) || (tail && i === lines.length - 1)))
  if (!body.length) return null
  const wantTodo = ASK_TODO.test(ask)
  const wantNote = ASK_NOTE.test(ask)
  // 업체 — 글 전체에서 한 곳만
  const ids = findClients(raw, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : ids.length === 0 && focusId ? focusId : null
  const fallback = (ask && dateOfTalk(ask, today)) || today
  // 첫 줄만 글머리표가 없고 나머지는 다 있으면 그 첫 줄은 제목('한솔테크 미팅 정리')
  const bodyBullets = body.map((l) => BULLET.test(l.replace(MD, '').trim()))
  const titled = body.length >= 3 && !bodyBullets[0] && bodyBullets.slice(1).every(Boolean)
  const contentLines = body.filter((l, i) => !isHeading(l) && !(titled && i === 0))
  // 이미 한 것('- [x] …')은 넣지 않는다
  const cleaned = contentLines.filter((l) => !/^\s*-?\s*\[\s*[xX]\s*\]/.test(l) && !/^[✅☑✔]/.test(l)).map((l) => ({ raw: l, line: lineOf(l), bullet: BULLET.test(l.replace(MD, '').trim()) || /^\s*-?\s*\[\s*[xX ]?\s*\]/.test(l) }))
  const actions = cleaned.filter((c) => isAction(c.line, today))
  // 시킨 말이 없으면 할 일 목록 꼴일 때만 — 할 일 줄 3개 이상 · 반이 넘게 할 일 줄 · 글머리표가 있음
  // (체크 칸 목록 '- [ ] …' 이 둘 넘으면 그것만으로 할 일 목록 꼴)
  if (!ask) {
    const boxes = contentLines.filter((l) => CHECKBOX.test(l)).length
    const listy = actions.length >= 3 && actions.length * 2 >= cleaned.length && cleaned.some((c) => c.bullet)
    if (!listy && !(boxes >= 2 && actions.length >= 2)) return null
  }
  // 할 일 — 시켰는데 동작 줄이 없으면 글머리표 줄 그대로
  let picked = actions
  if (wantTodo && !picked.length) picked = cleaned.filter((c) => c.bullet && c.line.length <= 90 && !QUESTION.test(c.line))
  const items: TodoCommandItem[] = []
  // 업체 기록이면 다음 약속 줄('다음 주 화요일 2시 2차 미팅')은 업체 '다음 할 일' 로 간다(기록 판) — 할 일로 두 번 넣지 않게
  const noteLike = !!clientId && (wantNote || (!!ask && !wantTodo))
  {
    for (const c of picked) {
      if (noteLike && talkNext(c.line, today)) continue
      // 괄호 속 마감 날짜는 읽은 뒤 글에서 뗀다('(마감 12월 20일)')
      const date = dateOfTalk(c.line, today)
      const line = c.line.replace(/\s*\((?=[^)]*(?:마감|기한|까지|\d{1,2}\s*월|\d{1,2}\s*일|요일))[^)]*\)\s*/g, ' ').trim()
      const it = todoLine(line, today, date || fallback, clients, aliases, clientId)
      if (!it) continue
      if (!items.some((x) => x.content === it.content && x.date === it.date)) items.push(it)
      if (items.length >= 12) break
    }
  }
  const note = noteLike && clientId ? { clientId, memo: body.join('\n').slice(0, 1500) } : null
  if (!items.length && !note) return null
  const heard = items.length && note ? `붙여 넣은 글 → 할 일 ${items.length}개 · 업체 기록` : items.length ? `붙여 넣은 글 → 할 일 ${items.length}개` : '붙여 넣은 글 → 업체 기록'
  return { items, note, asked: !!ask, heard }
}

/* ------------------------------------------------------------------ */
/* D-917 방금 AI 답을 할 일 · 업체 기록으로 — '이거 할 일로 넣어 줘'          */
/* ------------------------------------------------------------------ */

export interface AnswerRef {
  want: 'todo' | 'note'
  /** 기록할 업체(말에 이름이 있으면) */
  clientId: string | null
}

/** 가리키는 말(이거 · 방금 답 · 위 내용)로 시작해 할 일 · 기록으로 넣으라는 말 — 넣을 글은 그 대화창의 바로 앞 AI 답 */
const REF_HEAD = /^(?:(?:이거|그거|저거|이것|그것|이걸|그걸|요거)(?:들)?|(?:방금|아까|위|위에|이|그|저)\s*(?:답|대답|답변|내용|목록|단계|단계들|정리한\s*거|말한\s*거|알려\s*준\s*거|거)|(?:방금|아까)\s*(?:거|것)|(?:답|답변|대답)(?:을|를)?)/
const REF_TODO = /(?:을|를|은|는|도)?\s*(?:다|전부|모두)?\s*(?:할\s*일|일정|투두|체크\s*리스트)\s*(?:로|으로|에|들로)\s*(?:다|전부)?\s*(?:좀\s*)?(?:넣어|만들어|옮겨|추가해|적어|등록해|정리해)\s*(?:줘요|줘|주세요|줄래)\s*[.!~]*$/
const REF_NOTE = /(?:을|를|은|는|도)?\s*(?:\S+\s*)?(?:업체\s*)?(?:기록|메모|업무\s*일기|일지)\s*(?:으로|로|에)\s*(?:좀\s*)?(?:남겨|적어|넣어|저장해|기록해)\s*(?:줘요|줘|주세요|줄래)\s*[.!~]*$/
export function answerRefAsk(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): AnswerRef | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 6 || t.length > 50 || /\n/.test(String(text ?? ''))) return null
  const head = REF_HEAD.exec(t)
  if (!head) return null
  const rest = t.slice(head[0].length)
  const ids = findClients(t, clients, aliases)
  if (REF_TODO.test(rest) && rest.replace(REF_TODO, '').replace(/\s/g, '').length <= 4) return { want: 'todo', clientId: ids.length === 1 ? ids[0] : null }
  if (REF_NOTE.test(rest)) return { want: 'note', clientId: ids.length === 1 ? ids[0] : null }
  return null
}

/** AI 답(머리 · 항목 · 다음 할 일)을 붙여 넣은 글처럼 읽는다 — 할 일은 '다음 할 일' 이 있으면 그것, 없으면 항목 제목 */
export function answerPaste(
  answer: { headline: string; items: readonly { title: string; detail?: string; when?: string }[]; next?: readonly string[] },
  ref: AnswerRef,
  today: string,
  clients: readonly NamedClient[],
  aliases: Readonly<Record<string, string>> = {},
  focusId: string | null = null,
): PasteCmd | null {
  const lines = (answer.next?.length ? [...answer.next] : answer.items.map((i) => `${i.title}${i.when ? ` (${i.when})` : ''}`)).map((l) => l.trim()).filter(Boolean).slice(0, 12)
  if (!lines.length) return null
  const client = ref.clientId ?? focusId
  if (ref.want === 'note') {
    if (!client) return null
    const memo = [answer.headline, ...answer.items.map((i) => `- ${i.title}${i.detail ? `: ${i.detail}` : ''}`), ...(answer.next ?? []).map((n) => `- ${n}`)].join('\n').slice(0, 1500)
    return { items: [], note: { clientId: client, memo, heard: '방금 답 → 업체 기록' }, asked: true, heard: '방금 답 → 업체 기록' }
  }
  const got = pasteCommand(`할 일로 넣어 줘\n${lines.map((l) => `- ${l}`).join('\n')}`, today, clients, aliases, client)
  return got && got.items.length ? { ...got, note: null, heard: `방금 답 → 할 일 ${got.items.length}개` } : null
}

/* ------------------------------------------------------------------ */
/* D-919 미팅 · 통화 뒤 한 마디 → 그 업체 기록 판                         */
/* ------------------------------------------------------------------ */

/** 만나고 · 통화하고 온 말('미팅 끝났어 · 미팅했는데 · 통화했는데 · 방문했어 · 만났는데 · 다녀왔어') */
const MET =
  /(?:미팅|회의|상담|통화|방문|면담|전화|얘기|이야기|대화|만남)\s*(?:을|를|은|는|도)?\s*(?:했|하고\s*왔|하고\s*옴|끝났|끝냈|마쳤|나눴|다녀왔)|(?:만났|다녀왔|갔다\s*왔|들렀|뵀|뵈었|만나고\s*왔)/
/** 들은 것 · 정한 것(전해 들은 말끝 · 약속) — 이게 있어야 기록할 말이다('○○ 통화했어' 만은 할 일 끝내기) */
const HEARD =
  /(?:[하]재|자고\s*(?:했|하셨|함)|(?:[는준한된간온있없겠였았었했랬낸든란던]|이)대(?:요)?(?=[\s,.!~]|$)|이래|(?:이|가|하|있|없|되|된)?래(?:요)?(?:\s|$|[,.!~])|기로\s*(?:했|함|하셨|됐)|예정이|계획이|생각이래|생각이시래|원하|원한대|명이래|억이래|만\s*원이래|달라고\s*(?:했|하셨|함)|달래(?:요)?(?=[\s,.!~]|$)|싶대(?:요)?(?=[\s,.!~]|$)|싶다고\s*(?:했|하셨|함)|보내\s*주기로|받기로|주기로|하신대|하셨대|하겠대|한다고\s*(?:했|함|하셨))/
/** 묻는 말 · 조언 구하는 말 · 시키는 말은 아니다(대화 · 다른 길잡이가 받는다) */
const DEBRIEF_NOT = /(\?|어떻게|뭐라고|뭘|무엇|왜\s|할까|좋을까|해야\s*(?:돼|해|하나|할까|될까)|어때|맞아|맞나|(?:줘|주세요|줄래|해\s*줘)\s*[.!~]*$|않았|안\s*했|못\s*했|(?:메모|기록|적어|남겨|넣어|저장)\s*(?:해\s*)?(?:줘|주세요|둬|놔))/

/**
 * D-919 '방금 한솔테크 미팅 끝났어 다음 주 화요일 2차 미팅 하기로 했어 · 다움에너지 대표님이랑 통화했는데 다음 달에 계약하재 · 선한식품 방문했어 직원 25명이래'
 * — 업체 한 곳 · 만나고/통화하고 온 말 · 들은 것 · 정한 것이 같이 있으면 그 업체 기록 판(붙여 넣은 글의 기록 판과 같은 길 — 원문은 업무 일기 메모 ·
 * 숫자 · 사정 · 다음 약속은 talkFound/applyTalk · 한 번 누르게). 예전에는 AI 로 가서 답만 받았다.
 */
/**
 * D-923 만나고 온 말 속 약속 → 할 일 — '재무제표는 금요일까지 보내 주기로 했어'(그쪽이 줌 → '재무제표 받기') · '견적서 내일까지 보내 드리기로 했어'(내가 줌 → '견적서 보내기').
 * 무엇은 약속 바로 앞 낱말(때 말 · 토씨는 뗀다) · 날짜는 그 마디의 때 말. 누가 주는지 모르는 '보내기로 했어' 는 내가 보내는 것으로 읽는다.
 */
const PROMISE = /(?:(보내\s*주|넘겨\s*주|전달해\s*주|올려\s*주|챙겨\s*주|(?<![가-힣])주|보내\s*드리|전달해\s*드리|만들어\s*드리|작성해\s*드리|준비해\s*드리|(?<![가-힣])드리|보내|전달하|넘기)기로\s*(?:했|함|하셨|했다|됐)|(보내\s*준|넘겨\s*준|(?<![가-힣])준)대(?:요)?(?=[\s,.!~]|$)|(보내|넘겨|전달해)\s*(?:달래(?:요)?|달라고\s*(?:했|하셨|함)[가-힣]{0,3})(?=[\s,.!~]|$))/g
const PROMISE_CUT = /(?:했는데|하는데|는데|했고|하고|었고|았고|이고|고(?=\s)|,|·|[가-힣]*(?:했|났|왔|봤|었|았)어(?:요)?(?=\s))/
const WHEN_WORD = /(?:^|\s)(?:오늘|내일|모레|글피|이번\s*주|다음\s*주|다다음\s*주|이번\s*달|다음\s*달|월말|주말|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2})(?:까지|에|안에|중에|중으로)?(?=\s|$)/g
function debriefPromises(t: string, today: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>>, clientId: string): TodoCommandItem[] {
  const out: TodoCommandItem[] = []
  const name = (clients.find((c) => c.id === clientId)?.companyName ?? '').replace(/\(주\)|㈜|주식회사/g, '').trim()
  for (const m of t.matchAll(PROMISE)) {
    const before = t.slice(0, m.index)
    const clause = before.split(PROMISE_CUT).pop() ?? ''
    const date = dateOfTalk(clause, today)
    const noun = clause.replace(WHEN_WORD, ' ').replace(/(?:^|\s)(?:대표님|대표|담당자|담당|그쪽|저쪽|우리|제가|내가|저희가|우리가)(?:이|가|께서|님이)?(?=\s|$)/g, ' ').trim().split(/\s+/).slice(-2).join(' ').replace(/(?:은|는|이|가|을|를|도|만|부터)$/, '').trim()
    if (noun.replace(/\s/g, '').length < 2 || noun.length > 20 || /(?:미팅|통화|방문|회의|만남|상담)$/.test(noun)) continue
    // '…준대' 는 그쪽이 준다는 들은 말
    // '보내 달래 · 보내 달라고 했어' 는 그쪽이 부탁한 것 — 내가 보낸다
    const verb = m[1] ?? m[2] ?? m[3] ?? ''
    const theyGive = !m[3] && (!!m[2] || (/주$/.test(verb.replace(/\s/g, '')) && !/드리$/.test(verb)))
    const act = theyGive ? '받기' : /만들어/.test(verb) ? '만들어 보내기' : /작성해/.test(verb) ? '작성해 보내기' : /준비해/.test(verb) ? '준비하기' : '보내기'
    const line = `${name && !noun.includes(name) ? `${name} ` : ''}${noun} ${act}`
    const it = todoLine(line, today, date || today, clients, aliases, clientId)
    if (it && !out.some((x) => x.content === it.content)) out.push({ ...it, date: date || it.date })
    if (out.length >= 3) break
  }
  return out
}

export function debriefCommand(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}, focusId: string | null = null, today = ''): PasteCmd | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 10 || t.length > 400 || /\n/.test(String(text ?? ''))) return null
  const ids = findClients(t, clients, aliases)
  // D-949 만남 낱말 없이 업체 이름 + 들은 약속 한 마디('○○ 재무제표 다음 주까지 보내 준대 · 견적서 금요일까지 보내 달래') — 같은 기록 판 + 할 일
  //   (이름을 말한 업체 하나 · 들은 말끝으로 끝날 때만 · 서류 · 돈을 이미 받았다는 말은 받음 · 입금 판 D-841 · 80자 안)
  const heardOnly = !MET.test(t) && ids.length === 1 && t.length <= 80 && HEARD.test(t) && /(?:대|래|재|기로\s*했(?:어|어요|음)?|예정이래|생각이래)(?:요)?\s*[.!~]*$/.test(t) &&
    !(/(서류|등록증|증명서|재무제표|등본|확인서|명부|입금|잔금|계약금|송금|돈)/.test(t) && /(보냈|줬|넣었|올렸|입금했|들어왔|냈)/.test(t)) &&
    // 돈 약속('잔금 다음 주에 준대 · 돈 언제 준대')은 대화 · 수금이 받는다(D-767) · 묻는 말은 아니다
    !/(잔금|계약금|중도금|성공\s*보수|수수료|대금|돈|입금|송금|결제|언제|얼마|뭐|무슨|몇)/.test(t)
  // D-1063 '○○ 300만 원에 계약하기로 했어' — 만났다는 말이 없어도 그 업체 기록 판으로(판에 [계약 완료 창 열기] 가 같이 뜬다)
  //   금액 없이 앞날만 말한 것('다음 주에 계약하기로 했어')은 예전처럼 대화가 답하고 그 아래 '들은 말' 에서 약속 · 메모로 남긴다
  const deal = !MET.test(t) && ids.length === 1 && t.length <= 120 && !DEBRIEF_NOT.test(t) ? contractSaid(t) : null
  const contract = deal && !(deal.later && !deal.amount) ? deal : null
  if ((!MET.test(t) && !heardOnly && !contract) || (!contract && !HEARD.test(t)) || DEBRIEF_NOT.test(t)) return null
  const clientId = ids.length === 1 ? ids[0] : ids.length === 0 && focusId ? focusId : null
  if (!clientId) return null
  const items = today ? debriefPromises(t, today, clients, aliases, clientId) : []
  //   만남 없이 들은 말은 그 속에 약속('재무제표 다음 주까지 보내 준대 → 받기')이 있을 때만 — 숫자 · 사정만 들은 말('직원 30명이래')은 예전처럼 대화가 답하고 답 아래 '들은 말' 판(D-502)
  if (heardOnly && !items.length && !contract) return null
  const said = heardOnly || contract ? '들은 말' : '만나고 온 말'
  const heard = items.length ? `${said} → 업체 기록 · 할 일 ${items.length}개` : `${said} → 업체 기록`
  return { items, note: { clientId, memo: t.slice(0, 1500), heard, ...(heardOnly || contract ? {} : { met: true }) }, asked: true, heard }
}
