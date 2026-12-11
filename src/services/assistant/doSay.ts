/**
 * D-897 AI 가 알아들은 '시킬 말' → 규칙(명령 길잡이)이 실행.
 *
 * 대표(2026-12-11): "AI 비서가 진짜 거의 막힘없이 다 척척 해낼 수 있을 정도로".
 * AI 는 OS 의 자료를 바꾸지 못한다(D-883) — 그래서 규칙이 못 알아들은 말이 AI 로 가면 "직접 할 수 없습니다" 로 끝났다.
 * 이제 AI 는 그 말을 '길잡이가 알아듣는 한 문장'으로 고쳐 말해 주고(답의 tag "시키기"), 화면은 그 문장을 **길잡이로 읽어 본다**:
 *
 *   읽히고 · 읽기만 하는 한 장(일정 · 업체 한 줄 · 목록 · 돈 …)  → 그 자리에서 바로 보여 준다(바뀌는 것이 없다)
 *   읽히고 · 쓰는 일 · 화면을 옮기는 일                          → 답 아래 [바로 하기] 한 번(AI 가 잘못 알아들었을 수 있다)
 *   안 읽힘                                                    → 버린다(없는 일을 시키지 않는다)
 *
 * AI 가 한 일은 없다 — 실행은 언제나 같은 길잡이 · 같은 화면 함수다(지우기 · 외부 발송은 길잡이가 원래 하지 않는다).
 */
import { planCommand, type CommandPlan, type PlanContext } from '../command/router'
import { readOnly } from '../command/followUp'
import { runnable } from '../command/runner'
import { fileAsk } from './vault'

export interface DoSay {
  /** 길잡이가 읽을 말(한 문장) */
  say: string
  /** 읽기만 하는 한 장이라 그 자리에서 바로 보여 줘도 되는가 */
  auto: boolean
  plan: CommandPlan | null
}

const norm = (s: string): string => s.replace(/[\s.,!?~'"“”‘’·]/g, '').toLowerCase()

/** 따옴표 · 말끝 기호 · 앞 꾸밈('바로 하기:')을 뗀 한 문장 */
export function cleanDoSay(raw: string): string {
  const one = String(raw ?? '').split(/\n/)[0] ?? ''
  return one
    .replace(/^\s*(?:바로\s*하기|시킬\s*말|이렇게\s*말(?:하세요|해\s*보세요))\s*[:：-]\s*/, '')
    .replace(/^[\s"'“”‘’「『[(]+|[\s"'“”‘’」』\])]+$/g, '')
    .replace(/[.!~]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface DoSayOptions {
  /** 이 대화에 붙인 파일이 있나(방금 말 · 앞 말) — 있으면 '○○ 서류함에 넣어 줘' 도 시킬 말이다 */
  hasFile?: boolean
  /** 화면을 여는 말인가(화면 찾기 표 — 길잡이 밖에서 읽는 갈래) */
  opensScreen?: (say: string) => boolean
  /** D-899 붙인 파일을 넘기는 말은 받지 않는다 — 오늘 대화창 · 오른쪽 판은 올린 서류를 답 아래 단추로 넘긴다(그 길과 겹치지 않게) */
  noFiles?: boolean
}

/**
 * AI 가 낸 시킬 말 가운데 길잡이가 읽는 첫 문장.
 * 사람이 한 말과 같은 문장은 버린다(그 말은 이미 길잡이가 못 읽어 AI 로 온 것이다 — 같은 말을 되돌려 주면 제자리를 돈다).
 */
export function doSayOf(dos: readonly string[], question: string, ctx: PlanContext, o: DoSayOptions = {}): DoSay | null {
  const asked = norm(question)
  for (const raw of dos.slice(0, 2)) {
    const say = cleanDoSay(raw)
    if (say.length < 3 || say.length > 60) continue
    if (norm(say) === asked) continue
    // 붙인 파일을 서류함 · 새 업체 등록으로 — 파일이 있는 대화에서만(없으면 '서류함' 을 분명히 말한 말만 · vault 가 그렇게 읽는다)
    if (!o.noFiles && fileAsk(say, { hasFile: false, hasEarlier: !!o.hasFile, recent: !!o.hasFile })) return { say, auto: false, plan: null }
    const plan = planCommand(say, ctx)
    if (plan) {
      // 지우기 · 보내기 안내 한 장('여기서 지우세요')은 시킬 말이 아니다 — AI 답이 이미 말로 안내한다
      if (plan.kind === 'refuse' || plan.kind === 'help') continue
      // D-899 구독 고객 계정 — 닫힌 화면 · 기능으로 가는 말('아직 열려 있지 않아요' 한 장)은 내밀지 않는다
      if (plan.kind === 'account' && plan.ask.kind === 'closed') continue
      return { say, auto: readOnly(plan) && runnable(plan), plan }
    }
    if (o.opensScreen?.(say)) return { say, auto: false, plan: null }
  }
  return null
}

/**
 * D-899 일을 넘기고 닫히는 대화창(오른쪽 AI 도우미)의 시킬 말 — 그 판이 넘길 수 있는 말(`takes`)만.
 * 판은 스스로 실행하지 않는다(넘긴다) — 그래서 언제나 [바로 하기] 한 번이다.
 */
export function handDoSay(dos: readonly string[], question: string, takes: (say: string) => boolean): string {
  const asked = norm(question)
  for (const raw of dos.slice(0, 2)) {
    const say = cleanDoSay(raw)
    if (say.length < 3 || say.length > 60 || norm(say) === asked) continue
    // 지우기 · 보내기 안내 한 장은 내밀지 않는다(판이 넘길 수는 있어도 시킬 말이 아니다)
    if (/(지워|삭제|없애|보내\s*줘|발송)/.test(say)) continue
    if (takes(say)) return say
  }
  return ''
}

/** [바로 하기] 와 같은 말은 '다음에 누를 말' 에서 뺀다(같은 단추가 두 번 보이지 않게) */
export function withoutDoSay(next: readonly string[], say: string | undefined): string[] {
  if (!say) return [...next]
  const k = norm(say)
  return next.filter((n) => norm(n) !== k)
}
