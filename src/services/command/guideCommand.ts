/**
 * D-790 화면 안내를 말로 — "일정 화면은 뭐 하는 곳이야" · "영업 관리 어떻게 써" · "고객 관리 사용법 알려 줘"
 *
 * 대표(고도화 목표): "초보자가 써도 바로 — 이게 어떤 일을 해 주는 공간이고 뭘 누르면 어떻게 되는지 딱 예측되게."
 * 메뉴 안내 글(D-565 menuGuide — 무엇 · 왜 · 쓰면)을 그대로 한 장으로. 새 글을 만들지 않는다(규칙 글 · AI 아님).
 * 어느 화면인지는 찾기(D-592)와 같은 표로 부르는 쪽이 찾는다 — 이 계정에 보이는 화면만 · 맞는 화면이 없으면 보통 물음으로 넘어간다.
 */
import type { CommandResult } from './types'

const GUIDE_TAIL =
  /\s*(?:화면|메뉴|기능|모듈|탭)?\s*(?:은|는|이|가|을|를|에서)?\s*(?:뭐\s*하는\s*(?:곳|화면|데|메뉴|거|기능)|무슨\s*(?:화면|메뉴|기능)|뭐\s*하는\s*거|뭘?\s*할\s*수\s*있(?:어|나|지)|뭐\s*할\s*수\s*있(?:어|나|지)|어떻게\s*(?:써|쓰는\s*거|쓰나|쓰지|쓰는지|쓰면\s*돼|사용해|사용하는\s*거|사용하나)|사용법|쓰는\s*법|쓰는\s*방법)\s*(?:이야|야|예요|이에요|인가요|인지|요)?\s*(?:좀\s*)?(?:알려\s*줘|알려\s*주세요|설명해\s*줘|설명해\s*주세요)?\s*[.!?]*$/

/** 글 · 문서처럼 '짓는' 것(계획서 · 명세서 · 제안서 · 보고서 · 신청서 · 글 · 대본 · 문구 · 청구항 · 초안 · 메일 …) */
const WRITTEN_THING = /(?:서|글|문구|문장|대본|초안|청구항|메일|문자|카톡|답장|소개|후기|제목|요약)$/

/** '○○ 화면은 뭐 하는 곳이야' 의 ○○ — 화면 쓰는 법을 묻는 말이 아니면 null */
export function guideSubject(raw: string): string | null {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (!t || t.length > 40 || !GUIDE_TAIL.test(t)) return null
  const subject = t.replace(GUIDE_TAIL, '').trim()
  // D-816 '사업계획서 · 명세서 · 제안서 · 홍보 글 … 어떻게 써' 의 '써' 는 쓰는 법이 아니라 '짓는 법' 이다 — 화면 안내로 데려가지 않는다(그 대화창 · AI 가 답한다)
  if (/어떻게\s*(?:써|쓰)/.test(t) && WRITTEN_THING.test(subject)) return null
  return subject.length >= 2 ? subject : null
}

export interface GuideText {
  what: string
  why: string
  effect: string
}

/** 안내 한 장 — 메뉴 안내 글 그대로(무엇 · 왜 · 쓰면) + 그 화면 열기 · 사용법 안내에서 보기 */
export function guideResult(hit: { key: string; label: string; path: string }, g: GuideText): CommandResult {
  return {
    kind: 'guide',
    ok: true,
    title: `${hit.label} — ${g.what}`.slice(0, 200),
    heard: [`${hit.label} 쓰는 법`],
    rows: [
      { label: '왜 있나요', value: g.why },
      { label: '쓰면', value: g.effect },
    ],
    notes: ['사용법 안내 화면과 같은 글이에요'],
    links: [
      { label: `${hit.label} 열기`, path: hit.path },
      { label: '사용법 안내에서 보기', path: `/guide?m=${encodeURIComponent(hit.key)}` },
    ],
    aiText: '',
  }
}
