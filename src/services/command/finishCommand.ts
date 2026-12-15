/**
 * D-959 남긴 일 끝내기 — 말로 '했다' 고 한 일을 그 화면의 기록에 적는다(늘 한 번 누르게 · [되돌리기]).
 *
 *  - '스레드 올렸어 · 방금 쓴 릴스 올렸어 · 대본 올렸어' → 글 보관함의 가장 최근 '쓰다 둔 글' 에 [올렸어요](스레드 · 릴스 화면과 같은 저장)
 *  - '넷플릭스 해지했어 · 노션 구독 해지해 줘 · 챗GPT 정기 결제 끊었어' → 매출 · 비용의 정기 결제를 오늘 해지로(그 화면의 [해지] 와 같은 칸 endDate)
 *
 * 말한 것이 '했다' 는 소식이라 바로 적지 않는다(D-771 · D-778 과 같은 까닭) — 알아들은 것을 보여 주고 한 번 누르면 적는다.
 * 묻는 말 · 안 했다는 말 · 해야 한다는 말은 받지 않는다. 실제 서비스 해지 · 글 올리기는 하지 않는다(그 앱에서).
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { askish, negated } from './spoken'

export interface PostMark {
  /** 어느 보관함 — 스레드 · 릴스(쇼츠 · 틱톡 · 대본) · 말하지 않았으면 둘 다에서 가장 최근 것 */
  channel: 'threads' | 'shorts' | 'any'
  heard: string
  /** 미리 보여 준 글(누른 뒤 그 글만) */
  pinId?: string
}

const POST_HEAD = /(스레드|쓰레드|threads|릴스|쇼츠|숏츠|틱톡|숏폼|대본)/i
/** 채널 이름 없이 '글' 만 말한 것은 짧은 꼴만('글 올렸어 · 오늘 글 하나 올렸어' — '구글 드라이브에 올렸어 · 공지 글 올렸어' 는 아니다 · 독립 검토) */
const POST_BARE = /^(?:(?:오늘|방금|아까|어제)\s*)?(?:쓴\s*|써\s*둔\s*)?글\s*(?:하나|한\s*편|두\s*편|올린\s*거)?\s*(?:올렸|업로드\s*했|게시\s*했|발행\s*했|올림)/
const POST_DID = /(?:올렸|업로드\s*했|게시\s*했|발행\s*했|포스팅\s*했|올림)(?:어요|어|다|음|습니다|네|지)?\s*[.!~]*$|(?:올렸다고|올린\s*걸로|올림으로|올렸어요로)\s*(?:적어|표시|해|체크|바꿔)\s*(?:줘|주세요)?\s*[.!~]*$/
const POST_NOT = /(\?|몇|언제|뭐|어디|얼마|안\s*올|못\s*올|아직|올려야|올릴|올리면|올려\s*줘|올려\s*줄|어떻게|반응|조회|좋아요|댓글|블로그|인스타|유튜브|페이스북|카페|서류|자료|파일|사진|공고|홈페이지|구글|드라이브|리뷰|공지|단톡|카톡|메모|기록|적어)/

export function postMarkCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): PostMark | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 4 || t.length > 40 || !(POST_HEAD.test(t) || POST_BARE.test(t)) || !POST_DID.test(t) || POST_NOT.test(t) || negated(t) || askish(t)) return null
  // '한솔테크가 글 올렸어' — 업체 이야기는 내 글이 아니다(채널 이름은 빼고 본다 — '스레드상회' 같은 업체 이름에 걸리지 않게)
  if (findClients(t.replace(/스레드|쓰레드|threads|릴스|쇼츠|숏츠|틱톡|숏폼|대본/gi, ' '), clients, aliases).length) return null
  const channel = /스레드|쓰레드|threads/i.test(t) ? 'threads' : /릴스|쇼츠|숏츠|틱톡|숏폼|대본/.test(t) ? 'shorts' : 'any'
  return { channel, heard: channel === 'threads' ? '스레드 글 올렸어요 표시' : channel === 'shorts' ? '릴스 · 쇼츠 대본 올렸어요 표시' : '써 둔 글 올렸어요 표시' }
}

export interface SubEnd {
  /** 말한 서비스 이름(넷플릭스 · 노션 …) — 정기 결제 이름에서 찾는다 */
  name: string
  heard: string
  /** 미리 보여 준 정기 결제(누른 뒤 그것만) */
  pinId?: string
}

const SUB_WORD = '(?:구독|정기\\s*결제|정기결제|멤버십|요금제|월\\s*결제)'
const SUB_END = new RegExp(
  `^(.{2,24}?)\\s*(?:${SUB_WORD})?\\s*(?:을|를|은|는|도)?\\s*(?:해지|해약|구독\\s*취소|구독\\s*해지)\\s*(?:했어요|했어|했다|했음|했습니다|함|됐어요|됐어|됐다|됨|처리\\s*했어|해\\s*줘|해줘|해\\s*주세요|처리\\s*해\\s*줘|로\\s*(?:적어|바꿔|표시해)\\s*줘|했다고\\s*적어\\s*줘)\\s*[.!~]*$`,
)
const SUB_CUT = new RegExp(`^(.{2,24}?)\\s*${SUB_WORD}\\s*(?:을|를|은|는|도)?\\s*(?:끊었어요|끊었어|끊었다|끊음|취소했어|취소했어요|그만뒀어|그만\\s*뒀어|안\\s*쓰기로\\s*했어)\\s*[.!~]*$`)
const SUB_NOT = /(\?|계약|어떻게|방법|해야|할까|하면|되나|돼\?|언제|얼마|위약금|환불|보험|적금|예금|통장|카드\s*해지|전화|폰|휴대폰|인터넷|할\s*일|일정|메모|기록|적어|근저당|저당|질권|담보|대출|보증|공제|연금|임대|임차|약정|압류|리스|신탁|펀드|증권|주식)/
/**
 * 정기 결제라고 볼 수 있는 이름 — '구독 · 정기 결제' 라고 말하지 않았으면 이 이름일 때만 받는다(독립 검토 — '근저당 · 노란우산공제 · 퇴직연금 해지했어' 가 정기 결제로 가던 것).
 * 이 밖의 이름은 '○○ 구독 해지했어 · ○○ 정기 결제 끊었어' 처럼 말하면 된다.
 */
const KNOWN_SUBS = /(넷플릭스|netflix|유튜브|youtube|노션|notion|챗\s*gpt|chat\s*gpt|gpt|클로드|claude|제미나이|gemini|어도비|adobe|캔바|canva|피그마|figma|쿠팡|디즈니|왓챠|티빙|웨이브|멜론|지니|벅스|스포티파이|spotify|애플|apple|아이클라우드|icloud|구글\s*원|google\s*one|드롭박스|dropbox|마이크로소프트|microsoft|오피스|office|365|슬랙|slack|줌|zoom|미드저니|midjourney|네이버\s*플러스|배민|요기요|밀리의\s*서재|리디|윌라|웹플로|webflow|톡서랍|링크드인|linkedin)/i

export function subEndCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): SubEnd | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 40 || SUB_NOT.test(t) || negated(t) || askish(t)) return null
  const m = SUB_END.exec(t) ?? SUB_CUT.exec(t)
  if (!m) return null
  if (!new RegExp(SUB_WORD).test(t) && !KNOWN_SUBS.test(m[1])) return null
  // '한솔테크 해지했어' — 업체 계약 이야기는 정기 결제가 아니다
  if (findClients(t, clients, aliases).length) return null
  const name = m[1]
    .replace(new RegExp(`\\s*${SUB_WORD}\\s*$`), '')
    .replace(new RegExp(`^${SUB_WORD}\\s*`), '')
    .replace(/^(?:방금|오늘|어제|아까|이번\s*달에?|드디어)\s*/, '')
    .replace(/\s*(?:을|를|은|는|도)$/, '')
    .trim()
  // 무엇인지 말하지 않은 말('정기결제 하나 해지했어 · 그거 해지했어')은 받지 않는다
  if (name.length < 2 || /^(?:그거|이거|저거|그것|이것|다|전부|모두|하나|두\s*개|몇\s*개|구독|정기\s*결제|정기결제|멤버십)$/.test(name)) return null
  return { name, heard: `${name} 정기 결제 해지로 적기` }
}

/** 정기 결제 이름에서 찾기 — 띄어쓰기 · 대소문자 없이 서로 품으면 같은 것 */
export function matchSubs<T extends { name: string }>(subs: readonly T[], said: string): T[] {
  const sq = (v: string) => v.replace(/[\s·()[\]-]+/g, '').toLowerCase()
  const q = sq(said)
  if (q.length < 2) return []
  const exact = subs.filter((s) => sq(s.name) === q)
  if (exact.length) return exact
  return subs.filter((s) => {
    const n = sq(s.name)
    return n.length >= 2 && (n.includes(q) || q.includes(n))
  })
}
