/**
 * D-897 · D-899 · D-901 '시킬 말' 의 글자만 다루는 함수 — 길잡이(router) · 실행기(runner) · 서류함 규칙을 들여오지 않는다.
 *
 * 따로 둔 까닭: 오른쪽 AI 도우미는 앱 뼈대와 함께 받는다 — 여기서 길잡이 · 실행기까지 끌어오면 어느 화면이든 받는 조각이 늘고
 * 로그인 화면이 받는 조각 수도 두 배가 됐었다(qa:pilot D-590 이 잡았다). 길잡이로 읽어 보는 함수(doSayOf · doSaysOf)는 doSay.ts 에.
 */
export const norm = (s: string): string => s.replace(/[\s.,!?~'"“”‘’·]/g, '').toLowerCase()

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

/**
 * D-901 아직 안 한 걸음(차례대로).
 *   누른 걸음(`done` — 그 답에 적어 둔다 · 쓰는 일은 판이 받아 대화에 말이 안 남는다) · 그 답 뒤에 그 말을 한 걸음은 뺀다
 *   그 답 뒤에 다른 말을 했으면 → 0(이야기가 넘어갔다 — 지난 단추를 남겨 두지 않는다 · 한 번 누르는 판의 대답 '응 · 아니' 는 다른 말이 아니다)
 */
export function stepsLeft(steps: readonly string[], done: readonly number[], later: readonly string[], isAnswer: (text: string) => boolean = () => false): string[] {
  const keys = steps.map(norm)
  const said = new Set<string>()
  for (const t of later) {
    const k = norm(t)
    if (keys.includes(k)) said.add(k)
    else if (!isAnswer(t)) return []
  }
  return steps.filter((x, i) => !done.includes(i) && !said.has(norm(x)))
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
export function withoutDoSay(next: readonly string[], say: string | readonly string[] | undefined): string[] {
  const keys = (typeof say === 'string' ? [say] : [...(say ?? [])]).filter(Boolean).map(norm)
  if (!keys.length) return [...next]
  return next.filter((n) => !keys.includes(norm(n)))
}
