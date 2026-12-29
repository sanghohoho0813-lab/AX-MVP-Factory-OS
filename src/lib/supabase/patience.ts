/**
 * D-1025 답이 오지 않는 통신을 끝없이 기다리지 않는다.
 *
 * 지하주차장 · 엘리베이터에서는 '끊김' 도 '실패' 도 아닌 채 멈춰 있는 일이 있다 — 저장 단추가 몇 분씩 돌기만 했다.
 * 자료를 읽고 쓰는 요청(/rest/v1/)만 정한 시간 뒤에 접고 '답을 못 받음' 으로 알린다. 그러면 저장하는 곳이 들어갔는지 스스로 확인한다.
 * 파일 올리기 · 로그인 · AI 는 오래 걸릴 수 있어 건드리지 않는다.
 */
export const patience = { /** 기본(ms) */ ms: 30_000, /** 글이 길면 더 — 1KB 마다(ms) */ perKb: 60, /** 아무리 길어도 */ max: 180_000 }

const urlOf = (input: RequestInfo | URL): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)

export function waitFor(input: RequestInfo | URL, init?: RequestInit): number {
  if (!/\/rest\/v1\//.test(urlOf(input))) return 0
  const size = typeof init?.body === 'string' ? init.body.length : 0
  return Math.min(patience.max, patience.ms + Math.ceil(size / 1024) * patience.perKb)
}

export function withPatience(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const limit = waitFor(input, init)
    if (!limit) return base(input, init)
    const stop = new AbortController()
    const outer = init?.signal
    const pass = () => stop.abort(outer?.reason)
    if (outer?.aborted) pass()
    else outer?.addEventListener('abort', pass, { once: true })
    let late = false
    const timer = setTimeout(() => {
      late = true
      stop.abort()
    }, limit)
    try {
      return await base(input, { ...init, signal: stop.signal })
    } catch (cause) {
      // 이름은 AbortError 로 둔다 — 읽기 도구가 같은 시간을 몇 번 더 기다리지 않게. 글은 '끊김' 과 같은 말로 읽힌다
      if (late) throw new DOMException('Failed to fetch (timed out)', 'AbortError')
      throw cause
    } finally {
      clearTimeout(timer)
      outer?.removeEventListener('abort', pass)
    }
  }
}
