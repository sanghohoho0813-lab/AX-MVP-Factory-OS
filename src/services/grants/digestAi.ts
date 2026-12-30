/**
 * D-1072 [AI로 의견 쓰기] — 골라 둔 공고마다 대표님께 드릴 한 줄 의견과 맨 위 한마디 초안.
 * AI 가 쓴 글은 **빈 칸에만** 들어가고 사람이 고친 뒤 복사한다. 화면이 거르는 것(규칙):
 *  - 선정 · 지급을 장담하는 말 · 공고 글에 없는 금액 · 비율이 든 의견은 넣지 않는다(빈 채로 두고 몇 개인지 알린다).
 *  - 어느 공고 것인지 모르는 의견도 넣지 않는다.
 * 보내는 것은 공고 글(공개된 것) + 업체의 지역 · 업종 · 업력뿐 — 회사 이름 · 사람 이름 · 연락처 0.
 */
import type { AssistAnswer } from '../aiAssist/client'
import type { AssistContext } from '../aiAssist/context'
import type { GrantMatch } from './grantMatch'
import { DIGEST_COMMENT_MAX, DIGEST_NOTE_MAX } from './grantDigest'

const cut = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n)}…` : t
}

export function digestAiContext(matches: readonly GrantMatch[], profile: string, today: string): AssistContext {
  return {
    title: '지원사업 — 고객사 대표님께 보낼 공고 고르기',
    today,
    purpose: '경영컨설턴트가 고객사 대표님께 카카오톡으로 공고를 알리며 한 줄 의견을 붙인다',
    sections: [
      ...(profile ? [{ name: '업체 조건', rows: [{ 조건: profile }] }] : []),
      {
        name: '보낼 공고',
        rows: matches.map((m, i) => ({
          ref: `g${i + 1}`,
          공고: m.notice.title,
          기관: m.notice.agency || m.notice.operator,
          지원금액: m.notice.amountText,
          마감: m.notice.applyEnd,
          대상: cut(m.notice.target, 200),
          내용: cut(m.notice.summary, 300),
          확인할조건: m.reasons.filter((r) => r.state === 'unknown').map((r) => r.label).join(' · '),
        })),
      },
    ],
    rules: ['공고 글에 없는 사실 · 금액 · 비율은 쓰지 않는다', '선정 · 지급을 장담하지 않는다'],
  }
}

export const DIGEST_ASK = [
  '보낼 공고마다 항목 하나씩 — ref 에 그 공고 번호, title 에 공고 이름, detail 에 대표님께 드릴 한 줄 의견(존댓말 · 60자 안).',
  '의견은 이 업체에 왜 볼 만한지나 먼저 확인할 것 하나만. 확인할 조건이 있으면 그것을 확인하자고 써 줘.',
  'headline 에는 카톡 맨 위에 넣을 인사 한 문장(존댓말 · 80자 안 · 회사 이름 없이).',
  '된다 · 받는다고 장담하는 말, 공고 글에 없는 금액은 쓰지 마.',
].join('\n')

/** 장담하는 말 — '받을 수 있어요' 도 선정 전에는 장담이다 */
const PROMISE = /보장|확정|무조건|100\s*%|반드시|틀림없|확실(?!하지)|당연히|선정(되십|되실|됩니다|돼요|될\s*거)|(?:받으|받을|지원받으?)(?:실)?\s*수\s*있|받으십니다|받으실\s*거/
/** 돈 · 비율 꼴 — '최대 5천만원' · '70%' · '3억' */
const AMOUNT = /\d[\d,.]*\s*(?:조|억|천만|백만|만|천)?\s*원|\d[\d,.]*\s*(?:억|천만|백만)|\d[\d,.]*\s*%/g
const squash = (s: string) => s.replace(/[\s,]/g, '')

/** 고객에게 보여도 되는 의견인가 — 장담 · 공고에 없는 금액이면 아니다 */
export function safeOpinion(text: string, notice: Pick<GrantMatch['notice'], 'title' | 'amountText' | 'target' | 'summary'> | null): boolean {
  if (!text.trim() || PROMISE.test(text)) return false
  const known = notice ? squash(`${notice.title} ${notice.amountText} ${notice.target} ${notice.summary}`) : ''
  return (text.match(AMOUNT) ?? []).every((a) => known.includes(squash(a)))
}

export interface DigestAiResult {
  /** 공고 번호 → 의견 */
  comments: Record<string, string>
  note: string
  /** 골랐는데 의견을 못 넣은 공고 수(답에 없거나 거른 것) */
  left: number
}

export function readDigestAi(answer: AssistAnswer | null, matches: readonly GrantMatch[]): DigestAiResult {
  const comments: Record<string, string> = {}
  for (const it of answer?.items ?? []) {
    const byRef = /^g(\d{1,3})$/.exec((it.ref ?? '').trim())
    const m = byRef ? matches[Number(byRef[1]) - 1] : matches.find((x) => squash(x.notice.title) === squash(it.title))
    if (!m || comments[m.notice.id]) continue
    const text = (it.detail || it.body || '').replace(/\s+/g, ' ').trim()
    // 한도를 넘는 글을 말 가운데서 자르지 않는다 — 비워 두고 사람이 쓴다
    if (text.length <= DIGEST_COMMENT_MAX && safeOpinion(text, m.notice)) comments[m.notice.id] = text
  }
  const head = (answer?.headline ?? '').replace(/\s+/g, ' ').trim()
  return { comments, note: head.length <= DIGEST_NOTE_MAX && safeOpinion(head, null) ? head : '', left: matches.filter((m) => !comments[m.notice.id]).length }
}
