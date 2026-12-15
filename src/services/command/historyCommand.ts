/**
 * D-793 업체 최근 기록을 말로 — "○○ 최근에 뭐 했어" · "○○ 지난 미팅 메모 뭐였지" · "○○ 마지막 통화 언제였지"
 *
 * 업체 화면 › 업무 일기에 남긴 것(메모 · 통화 · 결정 · 끝낸 할 일)을 최근 것부터 한 장으로 — 화면을 열지 않고.
 * 지난 일을 묻는 말만 받는다: '○○ 통화했어'(끝냈다는 말 → 할 일 끝내기) · '○○ 미팅 언제야'(다음 약속 → 업체 한 줄) · 적는 말은 받지 않는다.
 * 줄에 메모 글이 그대로 들어가므로(사람 이름이 있을 수 있다) AI 에 넘기지 않는다.
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'

export type HistoryFocus = 'all' | 'call' | 'meet' | 'memo'
export interface HistoryAsk {
  kind: 'history'
  clientId: string
  focus: HistoryFocus
  /** 기간 말이 들어 있으면 그 기간만(이번 주 · 지난달 …) — periodOf 가 읽는다 */
  text: string
  /** '정리 · 요약해 줘' — AI 비서는 이 한 장 뒤에 이어서 정리한다 */
  digest: boolean
  heard: string
}

// D-943 '○○ 언제 봤지 · 언제 봤더라 · 마지막으로 본 게 언제야' 도 만난 기록
const WHAT = /(만났|만난\s*(?:게|지|날)|봤지|봤더라|봤었|본\s*(?:게|지|날)|뭐\s*했|뭘\s*했|뭐라고\s*(?:했|하셨|말했|그랬)|무슨\s*일|한\s*일|했던\s*(?:일|거|것)|기록|메모|일지|일기|통화|전화|미팅|상담|연락|이야기|얘기|진행\s*(?:상황|내역|경과)|이력|경과)/
const PAST_WORD = /(최근|요즘|지난\s*(?:번|주|달)?|저번\s*(?:주|달)?|마지막|그동안|지금까지|여태|이제까지|예전|이번\s*(?:주|달)|올해|작년)/
const PAST_TENSE = /(만났지|만났더라|만났었|만났나|만났어\??$|만난\s*게|봤지|봤더라|봤었|본\s*게|했지|했더라|했었|했나|했어\??$|였지|였어|였더라|였나|나눴|됐지|됐더라)/
// D-947 '○○ 미팅 몇 시였지' 도
const Q = /(뭐|뭘|무슨|언제|어땠|어떻게\s*됐|몇\s*번|몇\s*시)/
const TELL = /(알려|보여|정리|요약|있어|있나|말해|읽어)/
/** 적는 말 · 앞으로의 일 · 다른 길잡이의 말 */
// D-967 회사 정보 칸을 묻는 말('○○ 전화번호 · 연락처 · 이메일 · 주소 뭐였지')은 지난 기록이 아니라 업체 한 줄('전화' · '연락' 이 기록 낱말에 걸렸다)
const NOT = /(전화\s*번호|연락처|휴대폰|핸드폰|이메일|팩스|주소|적어|메모해|기록해|남겨|넣어|등록|미뤄|옮겨|바꿔|고쳐|지워|삭제|보내|문구|문자|카톡|써\s*줘|만들어|열어|열기|일정에|할\s*일|다음|내일|모레|예정|계획|해야|하기로|서류|입금|잔금|계약금|매출|돈|보고서?)/

export function historyAsk(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): HistoryAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 50 || !WHAT.test(t) || NOT.test(t)) return null
  // D-860 앞으로 할 말 · 할 일을 묻는 조언('이번 주에 고객한테 뭐라고 연락하면 좋을까')은 지난 기록을 묻는 말이 아니다
  if (/(하면\s*(?:좋|될|돼)|할까|좋을까|좋을지|뭐라고\s*(?:연락하면|말하면|보내면|해야|하면))/.test(t)) return null
  const past = PAST_WORD.test(t)
  // D-812 '○○ 메모 뭐 있어 · 메모 읽어 줘' — 지난 때를 말하지 않아도 적어 둔 메모를 묻는 말('메모 보여 줘' 는 예전대로 업무 일기 화면을 연다)
  const memoAsk = /메모/.test(t) && /(뭐(?:라고)?\s*(?:있|적|남|썼)|있어|있나|읽어|알려|뭐였)/.test(t) && !/보여/.test(t)
  // D-854 '○○ 연락한 지 얼마나 됐어 · 통화한 지 며칠 됐지' 도 지난 기록을 묻는 말
  const sinceAsk = /(연락|통화|전화|미팅|방문|상담)\s*한\s*지\s*(?:얼마|며칠|몇\s*(?:일|주|달))/.test(t)
  // D-924 '○○ 최근 기록 · 지난 미팅 · 마지막 통화'(말끝 없이 이름 + 지난 기록 낱말만)
  const bareAsk = /^\S+\s+(?:최근|지난|마지막|요즘)\s*(?:기록|메모|통화|미팅|상담|연락|이력)\s*(?:은|는)?\s*\??$/.test(t)
  if (!memoAsk && !sinceAsk && !bareAsk && !((past && (Q.test(t) || TELL.test(t))) || (Q.test(t) && PAST_TENSE.test(t)))) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const focus: HistoryFocus = /(통화|전화)/.test(t) ? 'call' : /(미팅|상담|방문|회의|만났|만난|봤지|봤더라|봤었|본\s*(?:게|지|날))/.test(t) ? 'meet' : /메모/.test(t) && !/(뭐\s*했|한\s*일)/.test(t) ? 'memo' : 'all'
  const word = focus === 'call' ? '통화 기록' : focus === 'meet' ? '미팅 기록' : focus === 'memo' ? '메모' : '최근 기록'
  return { kind: 'history', clientId: ids[0], focus, text: t, digest: /(정리|요약)/.test(t), heard: `${name} ${word}` }
}
