/**
 * 배포 뒤 열려 있던 탭 살리기 (D-95).
 *
 * 화면 조각(청크)은 필요할 때 받아 온다. 새로 배포하면 조각 이름이 바뀌어, 배포 전에 열어 둔 탭이
 * 옛 이름을 찾다 실패한다("Failed to fetch dynamically imported module"). 그러면 화면이 비었다.
 * 이런 실패는 새로고침 한 번이면 풀린다 — 그래서 한 번만 자동으로 새로고침한다(무한 새로고침은 막는다).
 */

const KEY = 'axmvp.staleChunkReloadAt'
const WINDOW_MS = 30_000

/** 조각을 못 받아 생긴 오류인가 */
export function isStaleChunkError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '')
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Unable to preload CSS/i.test(msg)
}

/**
 * 30초 안에 이미 한 번 새로고침했으면 false (다시 하지 않는다). 아니면 새로고침하고 true.
 * `now`·`reload` 는 시험용으로 바꿀 수 있다.
 */
export function reloadOnceForNewVersion(
  now: number = Date.now(),
  reload: () => void = () => window.location.reload(),
  store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage === 'undefined' ? null : sessionStorage,
): boolean {
  try {
    const last = Number(store?.getItem(KEY) ?? 0)
    if (last && now - last < WINDOW_MS) return false
    store?.setItem(KEY, String(now))
  } catch {
    /* 저장소를 못 쓰면 그냥 한 번 시도 */
  }
  reload()
  return true
}

/**
 * D-743 이 신호에 실린 실패가 정말 '조각을 못 받은 것' 인가.
 * 빌드는 `import(x).then(m => m.함수())` 꼴을 통째로 감싸서, 그 함수가 실패해도(저장 실패 · 끊김) 같은 신호를 낸다.
 * 그런 실패에 화면을 새로 고치면 적던 글 · 열린 판이 사라진다 — 진짜 조각 실패일 때만 새로 고치고, 나머지는 원래 실패로 돌려준다.
 */
export function shouldReloadForPreloadError(payload: unknown): boolean {
  return isStaleChunkError(payload)
}

/* ------------------------------------------------------------------ */
/* D-1048 정말 새 버전일 때만 · 적던 글이 있으면 묻고                         */
/* ------------------------------------------------------------------ */

/**
 * 예전에는 조각을 못 받으면 까닭을 가리지 않고 화면을 새로 고쳤다.
 * 엘리베이터 · 지하주차장에서 잠깐 끊긴 채 [기록하기] 를 누르면 앱이 브라우저의 '인터넷 연결 없음' 화면으로 바뀌고 적던 글이 사라졌다.
 *  - 'gone'    서버에 닿았는데 그 조각이 없다 = 새로 배포됐다 → 새로 고친다(적던 글이 있으면 먼저 묻는다)
 *  - 'offline' 서버에 못 닿았다 → 새로 고치지 않는다. 부른 쪽이 '연결을 확인해 주세요' 를 보인다
 *  - 'there'   조각은 그대로 있다(잠깐 끊겼다 돌아옴) → 새로 고치지 않는다
 */
export type ChunkFate = 'gone' | 'offline' | 'there'

/** 오류 글에 적힌 조각 주소 — 사파리는 적지 않는다('') */
export const chunkUrlOf = (error: unknown): string => /https?:\/\/[^\s'"]+?\.(?:js|css)/.exec(error instanceof Error ? error.message : String(error ?? ''))?.[0] ?? ''

type Fetcher = (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'headers' | 'text'>>

export async function chunkFate(error: unknown, opts: { online?: boolean; fetcher?: Fetcher; mainScript?: string } = {}): Promise<ChunkFate> {
  const online = opts.online ?? (typeof navigator === 'undefined' || navigator.onLine !== false)
  if (!online) return 'offline'
  const get: Fetcher = opts.fetcher ?? ((url, init) => fetch(url, init))
  const url = chunkUrlOf(error)
  try {
    if (url) {
      // 받아 둔 것(없다는 답까지)을 새로 받게 — 다음에 같은 주소를 열 때 예전 답을 다시 쓰지 않는다
      const res = await get(url, { cache: 'reload' })
      return res.ok && !/text\/html/i.test(res.headers.get('content-type') ?? '') ? 'there' : 'gone'
    }
    const main = opts.mainScript ?? (typeof document === 'undefined' ? '' : (document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? ''))
    const res = await get('/', { cache: 'no-store' })
    if (!res.ok || !main) return 'there'
    return (await res.text()).includes(main) ? 'there' : 'gone'
  } catch {
    return 'offline'
  }
}

/** 이번에 연 화면에서 사람이 글을 적은 칸 — 화면에서 사라졌거나 비운 칸은 세지 않는다 */
const touched = new Set<HTMLTextAreaElement | HTMLInputElement>()
const TEXT_TYPES = new Set(['text', 'search', 'tel', 'email', 'url', 'number', ''])
function noteTyping(e: Event): void {
  const el = e.target
  if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TEXT_TYPES.has(el.type))) touched.add(el)
}
/** 적던 글들(다섯 글자 이상) — 비밀번호 칸은 보지 않는다 */
export function typedTexts(): string[] {
  const out: string[] = []
  for (const el of touched) {
    if (!el.isConnected) touched.delete(el)
    else if (el.value.trim().length >= 5) out.push(el.value.trim())
  }
  return out
}

/** 새 버전이 올라왔는데 적던 글이 있어 저절로 새로 고치지 않았다 — 화면 위 한 줄(NewVersionBar)이 받는다 */
export const NEW_VERSION_EVENT = 'axmvp:new-version'

/** 조각 실패를 처리한다 — 정말 새 버전일 때만 새로 고치고, 적던 글이 있으면 알리기만 한다 */
export async function recoverStaleChunk(error: unknown): Promise<ChunkFate> {
  const fate = await chunkFate(error)
  if (fate !== 'gone') return fate
  if (typedTexts().length) window.dispatchEvent(new Event(NEW_VERSION_EVENT))
  else reloadOnceForNewVersion()
  return fate
}

/** Vite 가 조각 미리 받기에 실패했을 때 알려 주는 신호 — 앱 시작 때 한 번 붙인다 */
export function installStaleChunkReload(): void {
  if (typeof window === 'undefined') return
  document.addEventListener('input', noteTyping, { capture: true, passive: true })
  window.addEventListener('vite:preloadError', (event) => {
    // 조각 실패가 아니면 그대로 둔다. 조각 실패여도 막지 않는다 — 부른 쪽 catch 가 '저장하지 못했어요' 를 보인다
    const payload = (event as Event & { payload?: unknown }).payload
    if (!shouldReloadForPreloadError(payload)) return
    void recoverStaleChunk(payload)
  })
}
