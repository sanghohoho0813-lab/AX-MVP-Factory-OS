/**
 * D-883 AI 비서 — 붙인 파일을 '서류함에 넣어 줘'.
 * 말 읽기 · 어느 업체인지 고르기만(순수 함수). 실제로 넘기는 것은 화면이 한다(docHandoff — 그 업체 '서류 올리기' 가 저장 · 분류 · 회사 정보 채우기까지).
 * 규칙이다(AI 아님) — AI 는 OS 의 자료를 바꾸지 못하므로 이 말은 AI 로 보내지 않는다(전에는 AI 가 "옮겼습니다" 라고 지어냈다).
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { clientsInDocText } from '../docTarget'
import { askish, negated, plainSpeech, trimFillers } from '../command/spoken'

/** 서류함 · 업체 기록에 넣어 달라는 말 */
const VAULT = /(서류\s*함|업체\s*(?:서류|자료|기록)|고객\s*(?:서류|자료)|해당\s*(?:회사|업체)|(?:이|그)\s*(?:회사|업체))/
const PUT = /(넣어|넣고|넣자|넣기|올려|업로드|저장|보관|옮겨|담아|등록해|추가해|정리해\s*(?:넣|둬|놔))/
/** '서류함' 이라고 분명히 말했을 때만 받는 말끝 — '보내 줘 · 이동해 줘 · 정리해 줘' 는 서류함 밖에서는 다른 일이다(보내기 = 외부 발송) */
const PUT_BOX = /(보내|이동|정리해|으로\s*$|로\s*$|에\s*$)/
/** 묻는 말 · 하지 말라는 말 · 방법을 묻는 말은 시킨 말이 아니다 */
const NOT = /(어떻게|방법|(?:넣|올렸|저장했|들어갔)(?:었)?(?:어|나|니|는지)\s*\?|있어\s*\?|있나|있니|넣어도\s*돼|올려도\s*돼|넣지\s*마|올리지\s*마|저장하지\s*마|넣으면\s*(?:어떻게|돼)|왜)/

/*
 * D-884 파일을 이 말에 붙였을 때는 말끝만으로도 읽는다 — "올려줘 · 업로드해줘 · 저장해줘 · 하나정보통신에 넣어줘".
 * 다른 곳에 넣으라는 말(일정 · 기억 · 표 · 유튜브 …)과 먼저 손봐 달라는 말(정리해서 · 요약 · 검토 …)은 서류함이 아니다 — 대화로.
 */
const BARE_PUT = /(올려|업로드(?:\s*(?:좀\s*)?해)?|저장(?:\s*(?:좀\s*)?해)?|보관해|넣어|등록해|추가해)\s*(?:줘|놔|둬|주세요|줘요|줄래|주라|줘라|두자|놓자|부탁(?:해|해요|드려요|합니다)?)?[\s.!~]*\??$/
const OTHER_PLACE = /(일정|할\s*일|기억|메모|일기|표(?:에|로)|제안서|보고서|글|장부|비용|매출|달력|캘린더|블로그|스레드|릴스|유튜브|인스타|카페|홈페이지|사이트|노션|드라이브|카톡|메일|문자|번호|연락처|주소|가격|공고|지원사업)/
const PROCESS = /(정리해서|요약|번역|분석|검토|수정|고쳐|써\s*줘|만들어|뽑아|비교|계산|읽어|알려|설명)/
/** 이 말에는 파일이 없지만 앞서 붙인 파일을 가리키는 말 */
const FILE_REF = /(파일|첨부|방금\s*(?:올린|붙인|넣은|그)|아까\s*(?:올린|붙인|넣은|그)|위\s*(?:파일|서류|자료))/

/** 새 업체로 등록해 달라는 말(붙인 서류로) — '이 서류로 업체 등록해줘 · 새 고객으로 등록해줘 · 잠재고객으로 등록해줘 · 이 명함 등록해줘' */
const NEW_CLIENT = /((?:새|신규)\s*(?:업체|고객사?|거래처|회사)|(?:업체|회사|고객사?|거래처|잠재\s*고객|가망\s*고객)(?:으로|로)?\s*(?:신규\s*)?등록|명함.{0,6}등록|(?:서류|등록증)(?:으)?로\s*(?:업체|고객사?|회사)\s*등록)/

/*
 * D-889 대표(2026-12-10 23:45)가 다시 겪은 것 — "넣어줘" · "그래 넣어달라니까 해당 업체 서류에. 왜 입력이 안되는거야" 가 전부 AI 로 가서 "직접 저장할 수는 없습니다" 만 되풀이했다.
 * 두 번째로 말할 때 사람은 다그쳐 말한다('넣어달라니까 · 넣으라고 · 넣어 달라고 했잖아') · 투덜대는 마디('왜 안 돼')가 붙는다 · 무엇을 어디에 는 앞에서 이미 말했다고 여긴다('넣어줘').
 */
/** 다그치는 말끝 → '… 줘' */
function plainDemand(t: string): string {
  const tail = '(?:요)?(?:\\s*(?:했잖아(?:요)?|했는데(?:요)?|하잖아(?:요)?|말했잖아(?:요)?|했어(?:요)?))?'
  return t
    .replace(new RegExp(`(넣어|올려|저장해|보관해|옮겨|등록해|추가해|업로드해|담아)\\s*(?:주라|달라)(?:니까|니깐|고|구|는데)${tail}`, 'g'), '$1 줘')
    .replace(new RegExp(`넣으라(?:니까|니깐|고)${tail}`, 'g'), '넣어 줘')
    .replace(new RegExp(`올리라(?:니까|니깐|고)${tail}`, 'g'), '올려 줘')
    .replace(new RegExp(`저장하라(?:니까|니깐|고)${tail}`, 'g'), '저장해 줘')
    .replace(/(넣어|올려|저장해)\s*(?:줘야지|줘야\s*(?:지|할\s*거\s*아니야))/g, '$1 줘')
}
/** 투덜대는 마디 — 시킨 말 옆에 붙어도 시킨 말을 막지 않는다('왜 입력이 안되는거야 · 첨부해줬잖아 · 답답하네') */
const GRIPE = /^(?:아니\s*)?(?:도대체\s*|대체\s*)?(?:왜|어째서|뭐가\s*문제)|^(?:답답|짜증|심각|진짜|하\s*참)|(?:해\s*)?(?:줬|놨|뒀|했)(?:었)?잖아(?:요)?$|^(?:이게\s*)?(?:안\s*되|안\s*돼|못\s*하)/
/** 말머리 — '그래 · 아니 · 그러니까 · 얼른 · 다시' */
const LEAD = /^(?:(?:그래|그래서|아니|그러니까|그니까|그럼|됐고|자|응|네|얼른|빨리|그냥|다시|이제|제발)[\s,]+)+/
/** '서류 올리기 창 열어 줘' — AI 가 내미는 말이기도 하다(그 업체 서류 올리기 창을 그 자리에서) */
const OPEN_UPLOAD = /서류\s*(?:올리기|업로드|올리는)\s*(?:창|화면|판)?\s*(?:을|를)?\s*(?:좀\s*)?(?:열어|띄워|켜|보여)/

export interface FileAskContext {
  /** 이 말에 파일을 붙였나 */
  hasFile?: boolean
  /** 이 대화에서 앞서 붙인 파일이 있나 */
  hasEarlier?: boolean
  /** D-889 바로 앞 이야기가 그 파일 · 서류함이었나(앞 내 말에 파일을 붙였거나 넣어 달라고 했거나 · 앞 답이 서류함 안내) — 그러면 '넣어줘' 한 마디도 그 파일을 서류함에 */
  recent?: boolean
}

/** D-1071 붙인 사진이 영수증이고 적어 달라는 말인가('이 영수증 비용으로 적어 줘 · 영수증 등록해 줘') */
export const receiptSaid = (said: string): boolean => /영수증|카드\s*(?:결제\s*)?문자/.test(said) && /적어|적을|등록|넣어|올려|저장|기록|정리|처리|추가|입력/.test(said) && !/서류\s*함|업체\s*서류|세금\s*계산서/.test(said)

/**
 * 붙인 파일로 무엇을 시켰나 — 'vault' 서류함에 넣기 · 'new' 새 업체로 등록 · null 시킨 말이 아님(대화로).
 * 규칙이다(AI 아님). 파일이 없는 말은 '서류함' 을 분명히 말했을 때만 받는다(예전 그대로).
 */
export function fileAsk(text: string, ctx: FileAskContext = {}): 'vault' | 'new' | null {
  const raw0 = String(text ?? '').replace(/[ \t]+/g, ' ').trim()
  // D-889 여러 마디면 투덜대는 마디('왜 입력이 안되는거야 · 첨부해줬잖아')를 빼고 읽는다 — 남는 마디가 없으면(투덜대기만 했으면) 시킨 말이 아니다
  //   다그치는 말끝('넣어달라니까 · 넣으라고 · 넣어 달라고 했잖아')은 먼저 '넣어 줘' 로(그 마디는 투덜이 아니라 시킨 말이다)
  const parts = raw0.split(/(?<=[.!?])\s+|\n+/).map((x) => plainDemand(x.trim())).filter(Boolean)
  const asks = parts.filter((x) => !GRIPE.test(x.replace(/[.!?~\s]+$/, '')))
  if (parts.length > 1 && asks.length === 0) return null
  // 한 마디 안에서 뒤에 붙은 투덜('… 줘 왜 안 돼')도 뗀다
  const raw = (parts.length > 1 ? asks.join(' ') : (parts[0] ?? '')).replace(/\s+/g, ' ')
    .replace(/((?:줘|줘요|주세요))[\s,.]+(?:도대체\s*|대체\s*)?왜\s.*$/, '$1')
    .trim()
  // 해도 되냐 · 하지 마 · 안 했다는 말은 시킨 말이 아니다(명령 길잡이와 같은 읽기 — spoken.ts)
  if (raw.length < 2 || raw.length > 60 || askish(raw) || negated(raw)) return null
  // 존댓말 · 군말은 길잡이와 같은 한 곳에서 고쳐 읽는다('넣어 주실래요 · 좀 … · 혹시 …')
  const t = plainSpeech(trimFillers(raw)).replace(/\s+/g, ' ').trim().replace(LEAD, '').replace(/[.!~\s]+$/, '')
  // D-1071 '이 영수증 비용으로 적어 줘' — 서류함이 아니라 영수증 창으로(갈 곳은 docPut 이 정한다)
  if (ctx.hasFile && receiptSaid(t)) return 'new'
  if (t.length < 2 || NOT.test(t)) return null
  // '○○ 서류 올리기 창 열어 줘' — 파일이 있든 없든 그 업체 서류 올리기 창을(파일이 없으면 창에서 고른다)
  if (OPEN_UPLOAD.test(t)) return 'vault'
  const any = !!ctx.hasFile || !!ctx.hasEarlier
  // 새 업체로 등록 — 파일이 있을 때만(파일 없이 '새 업체 ○○ 등록해 줘' 는 명령 길잡이가 받는다 D-765)
  //   앞서 붙인 파일은 그 서류를 가리켜 말했을 때만('이 서류로 · 방금 그 파일로') — 상관없는 첨부(녹취)를 등록 창으로 들고 가지 않게
  if ((ctx.hasFile || (ctx.hasEarlier && /(서류|등록증|명함|파일|첨부|방금|아까)/.test(t))) && NEW_CLIENT.test(t) && !PROCESS.test(t)) return 'new'
  const box = /서류\s*함/.test(t)
  // '서류함에 넣어 줘' · '해당 회사 서류함에 올려 줘' · '○○ 서류로 저장해 줘'
  if ((VAULT.test(t) || /서류(?:로|에)\s/.test(t)) && (PUT.test(t) || (box && PUT_BOX.test(t))) && (box || /(서류|파일|자료|첨부|이거|이것)/.test(t))) return 'vault'
  if (box && /^(?:이거|이것|이\s*파일|이\s*서류|위\s*파일|첨부)?\s*서류\s*함\s*(?:저장|넣기|보관|등록)?$/.test(t) && any) return 'vault'
  // 파일을 붙이고 말끝만 — 또는 앞서 붙인 파일을 가리키며
  //   D-889 바로 앞 이야기가 그 파일 · 서류함이었으면 가리키는 말 없이 '넣어줘' 만으로도
  if ((ctx.hasFile || (ctx.hasEarlier && (FILE_REF.test(t) || ctx.recent))) && BARE_PUT.test(t) && !OTHER_PLACE.test(t) && !PROCESS.test(t)) return 'vault'
  // '해당 업체 서류에 넣어 줘 · 그 회사 서류로 넣어 줘'(말 차례가 뒤집혀도 — '넣어 줘 해당 업체 서류에')
  if (any && VAULT.test(t) && PUT.test(t) && /서류(?:로|에)(?:\s|$)/.test(t) && !OTHER_PLACE.test(t) && !PROCESS.test(t)) return 'vault'
  return null
}

/** 서류함에 넣어 달라는 말인가(파일 없이도 '서류함' 을 말했으면) */
export function vaultAsk(text: string, ctx: FileAskContext = {}): boolean {
  return fileAsk(text, ctx) === 'vault'
}

export interface VaultTarget {
  /** 정해진 업체 — 없으면 '' */
  clientId: string
  /** 어떻게 정했나 — 말한 이름 · 이 대화에 묶인 업체 · 서류 속 회사 이름 */
  by: 'said' | 'conversation' | 'document' | 'none' | 'many'
  /** 서류 속에서 찾은 등록된 업체가 여럿일 때 */
  candidates: string[]
}

/**
 * 어느 업체 서류함인가 — ① 말에 든 업체 이름 ② 이 대화에 묶어 둔 업체 ③ 서류 글 · 파일 이름에 든 등록된 업체(딱 하나일 때만).
 * 이름이 비슷하다고 짐작해 넣지 않는다 — 못 정하면 묻는다.
 */
export function vaultTarget(
  said: string,
  convClientId: string,
  docText: string,
  clients: readonly (NamedClient & { businessNumber?: string | null })[],
  aliases: Readonly<Record<string, string>> = {},
  /** D-884 서류에서 읽은 회사가 등록된 업체일 때 그 id(사업자등록번호 · 이름이 맞은 것 — 오늘 대화창과 같은 함수) — 글 속 이름 찾기보다 먼저 */
  docClientId = '',
): VaultTarget {
  const named = findClients(said, clients, aliases)
  if (named.length === 1) return { clientId: named[0], by: 'said', candidates: [] }
  if (named.length > 1) return { clientId: '', by: 'many', candidates: named.slice(0, 5) }
  // 서류 글에서는 더 조심한다 — 이름 조각 · 별명으로 짐작하지 않는다: 글 속 사업자등록번호가 그 업체 번호이거나, 이름 전체(알맹이 3자 이상)가 그대로 있을 때만(D-884)
  const inDoc = docClientId && clients.some((c) => c.id === docClientId) ? [docClientId] : clientsInDocText(docText, clients).ids
  if (convClientId && clients.some((c) => c.id === convClientId)) {
    // 대화에 묶인 업체와 서류 속 회사가 다르면(서류에 등록된 다른 업체 하나만 있고 묶인 업체는 없음) 조용히 넣지 않고 묻는다
    if (inDoc.length === 1 && inDoc[0] !== convClientId) return { clientId: '', by: 'many', candidates: [convClientId, inDoc[0]] }
    return { clientId: convClientId, by: 'conversation', candidates: [] }
  }
  if (inDoc.length === 1) return { clientId: inDoc[0], by: 'document', candidates: [] }
  if (inDoc.length > 1) return { clientId: '', by: 'many', candidates: inDoc.slice(0, 5) }
  return { clientId: '', by: 'none', candidates: [] }
}

// D-883 · D-888 '했다고 말한 답' 판정 · 글은 딸린 것 없는 작은 파일 하나에(오른쪽 AI 도우미처럼 어디서나 뜨는 판이 가볍게 가져다 쓰게)
export { CLAIM_NOTE, claimsAction } from './claim'
