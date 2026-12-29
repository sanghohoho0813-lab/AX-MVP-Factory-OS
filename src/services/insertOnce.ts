/**
 * D-1022 저장은 됐는데 '됐다' 는 답만 못 받았을 때 — 다시 눌러도 한 벌.
 *
 * 휴대폰에서는 저장이 서버에 닿은 뒤 인터넷이 끊기는 일이 있다. 예전에는 화면이 '저장하지 못했어요' 라고 하고, 다시 누르면 새 번호로 또 만들어
 * 쓴 돈 · 할 일 · 업체가 두 줄이 됐다.
 *  - 답을 못 받으면 그 번호로 정말 저장됐는지 한 번 찾아보고, 있으면 저장된 것으로 돌려준다.
 *  - 그것도 못 보면(계속 끊김) 번호를 기억해 두었다가, 같은 내용을 다시 저장할 때 그 번호를 쓴다(이미 있으면 그 줄).
 *  - 서버가 분명히 거절한 것(권한 · 읽기만 · 형식)은 저장되지 않은 것이라 기억하지 않는다.
 * D-1025 잠깐 끊긴 것은 화면이 알기 전에 여기서 푼다 — 몇 초 안에 돌아오면 들어갔는지 보고, 안 들어갔으면 같은 번호로 한 번 더 보낸다.
 * 이 탭 안에서만 기억한다 — 저장하지 않는다.
 */
const KEEP_MS = 10 * 60_000
const unsure = new Map<string, { id: string; at: number }>()
const STAMP = /\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})/g

/** 같은 내용인지 — 넣는 순간에 새로 지은 번호(id) · 시각은 뺀다 */
const plain = (input: unknown): string =>
  (JSON.stringify(input, (k, v: unknown) =>
    k === 'id' || k === 'createdAt' || k === 'updatedAt'
      ? undefined
      : v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
        : v,
  ) ?? '').replace(STAMP, '')
export const sameSig = (kind: string, workspaceId: string | null, input: unknown): string => `${kind}|${workspaceId ?? ''}|${plain(input)}`
export const sameContent = (a: unknown, b: unknown): boolean => plain(a) === plain(b)

/** 답을 못 받은 것인가 — 데이터베이스가 준 까닭(code)이 있으면 분명히 거절한 것 */
export function answerLost(cause: unknown): boolean {
  const e = cause as { code?: unknown; message?: unknown; name?: unknown } | null
  if (e && typeof e.code === 'string' && e.code) return false
  return /failed to fetch|networkerror|network request|load failed|fetch failed|timed? ?out|aborted|connection|gateway|50[234]\b/i.test(`${String(e?.name ?? '')} ${String(e?.message ?? cause ?? '')}`)
}

/** 답을 못 받은 뒤 다시 보기까지 쉬는 시간(ms) — 엘리베이터 · 지하주차장처럼 잠깐 끊긴 것은 이 사이에 돌아온다(시험은 바꿔 쓴다) */
export const lostWaits = { ms: [0, 600, 1800], /** 모두 합쳐 이만큼만 — 저장 단추를 누른 사람을 더 기다리게 하지 않는다 */ total: 6000 }
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** 브라우저가 '끊김' 이라고 하면 기다리지 않고 바로 알린다 */
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** 답을 못 받은 저장 뒤 — 지금 서버에 무엇이 있는지. 끝내 못 보면 null */
export async function lookAgain<T>(read: () => Promise<T>): Promise<{ seen: T } | null> {
  // 읽기는 저장 도구가 안에서 몇 번 더 해 보느라 길어질 수 있다 — 정한 시간이 지나면 '못 봄' 으로 친다
  const over = sleep(lostWaits.total).then(() => 'over' as const)
  for (const ms of lostWaits.ms) {
    if (offline()) return null
    if (ms) await sleep(ms)
    try {
      const got = await Promise.race([read().then((seen) => ({ seen })), over])
      return got === 'over' ? null : got
    } catch (cause) {
      if (!answerLost(cause)) return null
    }
  }
  return null
}

/** 같은 것을 다시 보내도 한 벌인 저장(번호가 정해진 줄) — 답을 못 받으면 잠깐 쉬고 다시 보낸다 */
export async function sureSave<T>(save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (cause) {
    if (!answerLost(cause)) throw cause
    const from = Date.now()
    for (const ms of lostWaits.ms) {
      if (offline() || Date.now() - from > lostWaits.total) break
      if (ms) await sleep(ms)
      try {
        return await save()
      } catch (again) {
        if (!answerLost(again)) throw again
      }
    }
    throw cause
  }
}

export async function insertOnce<T>(o: { sig: string; id: string; insert: (id: string) => Promise<T>; find?: (id: string) => Promise<T | null>; /** 찾은 줄이 그때 넣은 그대로인가 — 그 뒤에 고치거나 끝낸 줄이면 이번 것은 새로 적는 것이다 */ same?: (got: T) => boolean }): Promise<T> {
  const now = Date.now()
  for (const [k, v] of unsure) if (now - v.at > KEEP_MS) unsure.delete(k)
  const was = unsure.get(o.sig)
  let id = was?.id ?? o.id
  if (was && o.find) {
    const got = await o.find(id)
    if (got) {
      unsure.delete(o.sig)
      if (!o.same || o.same(got)) return got
      id = o.id
    }
  }
  try {
    const made = await o.insert(id)
    unsure.delete(o.sig)
    return made
  } catch (cause) {
    if (!answerLost(cause)) throw cause
    unsure.set(o.sig, { id, at: now })
    const find = o.find
    if (!find) throw cause
    const look = await lookAgain(() => find(id))
    if (!look) throw cause
    // 이제 닿는다 — 없으면 안 들어간 것이니 같은 번호로 한 번 더(그 사이 늦게 들어갔으면 겹친 번호라고 거절된다 → 그 줄)
    const got =
      look.seen ??
      (await o.insert(id).catch(async (again: unknown) => {
        if ((again as { code?: unknown } | null)?.code !== '23505') throw again
        return find(id)
      }))
    if (!got) throw cause
    unsure.delete(o.sig)
    return got
  }
}

/** 시험용 */
export const __forgetUnsure = (): void => unsure.clear()
