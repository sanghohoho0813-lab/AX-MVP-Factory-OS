/**
 * D-883 AI 비서 — 붙인 파일을 '서류함에 넣어 줘'.
 * 말 읽기 · 어느 업체인지 고르기만(순수 함수). 실제로 넘기는 것은 화면이 한다(docHandoff — 그 업체 '서류 올리기' 가 저장 · 분류 · 회사 정보 채우기까지).
 * 규칙이다(AI 아님) — AI 는 OS 의 자료를 바꾸지 못하므로 이 말은 AI 로 보내지 않는다(전에는 AI 가 "옮겼습니다" 라고 지어냈다).
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'

/** 서류함 · 업체 기록에 넣어 달라는 말 */
const VAULT = /(서류\s*함|업체\s*(?:서류|자료|기록)|고객\s*(?:서류|자료)|해당\s*(?:회사|업체)|(?:이|그)\s*(?:회사|업체))/
const PUT = /(넣어|넣고|넣자|올려|저장|보관|옮겨|담아|등록해|추가해|정리해\s*(?:넣|둬|놔))/
/** 묻는 말 · 하지 말라는 말 · 방법을 묻는 말은 시킨 말이 아니다 */
const NOT = /(어떻게|방법|넣었(?:어|나|니|는지)\s*\?|넣어도\s*돼|넣지\s*마|넣으면\s*(?:어떻게|돼)|왜)/

export function vaultAsk(text: string): boolean {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 4 || t.length > 60 || NOT.test(t)) return false
  // '서류함에 넣어 줘' · '해당 회사 서류함에 올려 줘' · '○○ 서류로 저장해 줘'
  return (VAULT.test(t) || /서류(?:로|에)\s/.test(t)) && PUT.test(t) && /(서류|파일|자료|첨부|이거|이것)/.test(t)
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
export function vaultTarget(said: string, convClientId: string, docText: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): VaultTarget {
  const named = findClients(said, clients, aliases)
  if (named.length === 1) return { clientId: named[0], by: 'said', candidates: [] }
  if (named.length > 1) return { clientId: '', by: 'many', candidates: named.slice(0, 5) }
  // 서류 글에서는 더 조심한다 — 별명은 쓰지 않고(글 속에 우연히 든 짧은 말) · 이름 알맹이가 세 글자 이상인 업체만(짧은 이름은 아무 서류에나 들어 있다)
  const core = (name: string) => name.replace(/\(주\)|㈜|주식회사|유한회사|\(유\)|\s/g, '')
  const inDoc = findClients(docText.slice(0, 6000), clients.filter((c) => core(c.companyName).length >= 3))
  if (convClientId && clients.some((c) => c.id === convClientId)) {
    // 대화에 묶인 업체와 서류 속 회사가 다르면(서류에 등록된 다른 업체 하나만 있고 묶인 업체는 없음) 조용히 넣지 않고 묻는다
    if (inDoc.length === 1 && inDoc[0] !== convClientId) return { clientId: '', by: 'many', candidates: [convClientId, inDoc[0]] }
    return { clientId: convClientId, by: 'conversation', candidates: [] }
  }
  if (inDoc.length === 1) return { clientId: inDoc[0], by: 'document', candidates: [] }
  if (inDoc.length > 1) return { clientId: '', by: 'many', candidates: inDoc.slice(0, 5) }
  return { clientId: '', by: 'none', candidates: [] }
}

/**
 * AI 가 하지 않은 일을 했다고 말했나 — '서류함에 넣었습니다 · 옮겼습니다 · 저장했습니다 · 등록했습니다 · 보냈습니다'.
 * AI 비서는 OS 의 자료를 바꾸지 못한다. 이런 답에는 화면이 '실제로는 바뀌지 않았어요' 한 줄을 붙인다(D-883 안전망).
 */
const CLAIM = /(서류\s*함|업체\s*(?:기록|서류|자료)|고객\s*(?:기록|서류)|일정|할\s*일|캘린더|장부|회사\s*정보)[^.\n]{0,24}?(?:넣었|저장했|옮겼|이동했|등록했|올렸|추가했|반영했|처리했|보관했|(?:저장|이동|등록|처리|반영|보관)\s*(?:을\s*|를\s*)?완료(?:했|하였|됐|되었))(?:습니다|어요|음|다\b)|(?:문자|카톡|메일|이메일|알림)[^.\n]{0,16}?(?:보냈|발송했|전송했)(?:습니다|어요)/

export function claimsAction(answerText: string): boolean {
  return CLAIM.test(String(answerText ?? ''))
}
