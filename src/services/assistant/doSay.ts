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
import { cleanDoSay, norm } from './doSayText'

// 글자만 다루는 함수는 가벼운 모듈에 — 길잡이 · 실행기를 끌어오지 않는 화면(오른쪽 AI 도우미 · 답 그리기)은 그쪽에서 바로 들여온다
export { cleanDoSay, handDoSay, stepsLeft, withoutDoSay } from './doSayText'

export interface DoSay {
  /** 길잡이가 읽을 말(한 문장) */
  say: string
  /** 읽기만 하는 한 장이라 그 자리에서 바로 보여 줘도 되는가 */
  auto: boolean
  plan: CommandPlan | null
}

export interface DoSayOptions {
  /** 이 대화에 붙인 파일이 있나(방금 말 · 앞 말) — 있으면 '○○ 서류함에 넣어 줘' 도 시킬 말이다 */
  hasFile?: boolean
  /** 화면을 여는 말인가(화면 찾기 표 — 길잡이 밖에서 읽는 갈래) */
  opensScreen?: (say: string) => boolean
  /** D-899 붙인 파일을 넘기는 말은 받지 않는다 — 오늘 대화창 · 오른쪽 판은 올린 서류를 답 아래 단추로 넘긴다(그 길과 겹치지 않게) */
  noFiles?: boolean
}

/** 시킬 말 한 문장을 길잡이로 읽어 본다 — 못 읽으면 null(버린다) */
function readOne(raw: string, asked: string, ctx: PlanContext, o: DoSayOptions): DoSay | null {
  const say = cleanDoSay(raw)
  if (say.length < 3 || say.length > 60) return null
  if (norm(say) === asked) return null
  // 붙인 파일을 서류함 · 새 업체 등록으로 — 파일이 있는 대화에서만(없으면 '서류함' 을 분명히 말한 말만 · vault 가 그렇게 읽는다)
  if (!o.noFiles && fileAsk(say, { hasFile: false, hasEarlier: !!o.hasFile, recent: !!o.hasFile })) return { say, auto: false, plan: null }
  const plan = planCommand(say, ctx)
  if (plan) {
    // 지우기 · 보내기 안내 한 장('여기서 지우세요')은 시킬 말이 아니다 — AI 답이 이미 말로 안내한다
    if (plan.kind === 'refuse' || plan.kind === 'help') return null
    // D-899 구독 고객 계정 — 닫힌 화면 · 기능으로 가는 말('아직 열려 있지 않아요' 한 장)은 내밀지 않는다
    if (plan.kind === 'account' && plan.ask.kind === 'closed') return null
    return { say, auto: readOnly(plan) && runnable(plan), plan }
  }
  if (o.opensScreen?.(say)) return { say, auto: false, plan: null }
  return null
}

/**
 * AI 가 낸 시킬 말 가운데 길잡이가 읽는 첫 문장.
 * 사람이 한 말과 같은 문장은 버린다(그 말은 이미 길잡이가 못 읽어 AI 로 온 것이다 — 같은 말을 되돌려 주면 제자리를 돈다).
 */
export function doSayOf(dos: readonly string[], question: string, ctx: PlanContext, o: DoSayOptions = {}): DoSay | null {
  const asked = norm(question)
  for (const raw of dos.slice(0, 2)) {
    const hit = readOne(raw, asked, ctx, o)
    if (hit) return hit
  }
  return null
}

/**
 * D-901 여러 걸음 — 한꺼번에 여러 일을 시킨 말을 AI 가 차례대로 고쳐 준 것(셋까지 · 같은 말은 한 번).
 * 길잡이가 읽는 문장만 남긴다(못 읽는 걸음은 버리고 나머지는 한다).
 */
export function doSaysOf(dos: readonly string[], question: string, ctx: PlanContext, o: DoSayOptions = {}): DoSay[] {
  const asked = norm(question)
  const out: DoSay[] = []
  for (const raw of dos.slice(0, 3)) {
    const hit = readOne(raw, asked, ctx, o)
    if (hit && !out.some((x) => norm(x.say) === norm(hit.say))) out.push(hit)
  }
  return out
}

/**
 * D-901 걸음 나누기 — 차례를 지킨다.
 *   앞쪽의 읽기만 하는 걸음 → 그 자리에서 바로 보여 준다(`shown`)
 *   첫 '쓰는 일 · 화면 이동' 부터는 모두 한 번씩 누르게(`taps`) — 뒤에 오는 읽기도(쓴 뒤에 봐야 맞는 한 장이다: '일정 넣고 그날 일정 보여 줘')
 */
export function splitSteps(steps: readonly DoSay[]): { shown: DoSay[]; taps: DoSay[] } {
  const cut = steps.findIndex((x) => !x.auto)
  return cut < 0 ? { shown: [...steps], taps: [] } : { shown: steps.slice(0, cut), taps: steps.slice(cut) }
}
