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

/**
 * D-1062 로그인 없는 서류 올리기 화면 — 여기서는 파일 전송도 한도를 둔다(멈춘 채 단추가 잠겨 새로 고침밖에 길이 없었다).
 * 느린 휴대폰 망을 봐서 넉넉하게: 1분 + 1KB 마다 30ms(3MB 사진 약 2분 반 · 20MB 는 10분까지).
 */
export function publicWaitFor(input: RequestInfo | URL, init?: RequestInit): number {
  if (!/\/storage\/v1\//.test(urlOf(input))) return waitFor(input, init)
  let size = 0
  if (typeof FormData !== 'undefined' && init?.body instanceof FormData) init.body.forEach((v) => (size += typeof v === 'string' ? v.length : v.size))
  else if (typeof Blob !== 'undefined' && init?.body instanceof Blob) size = init.body.size
  return Math.min(600_000, 60_000 + Math.ceil(size / 1024) * 30)
}

export function withPatience(base: typeof fetch, wait: typeof waitFor = waitFor): typeof fetch {
  return async (input, init) => {
    const limit = wait(input, init)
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
