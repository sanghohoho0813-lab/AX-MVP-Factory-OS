/**
 * D-1022 저장은 됐는데 '됐다' 는 답만 못 받았을 때 — 다시 눌러도 한 벌.
 *
 * 휴대폰에서는 저장이 서버에 닿은 뒤 인터넷이 끊기는 일이 있다. 예전에는 화면이 '저장하지 못했어요' 라고 하고, 다시 누르면 새 번호로 또 만들어
 * 쓴 돈 · 할 일 · 업체가 두 줄이 됐다.
 *  - 답을 못 받으면 그 번호로 정말 저장됐는지 한 번 찾아보고, 있으면 저장된 것으로 돌려준다.
 *  - 그것도 못 보면(계속 끊김) 번호를 기억해 두었다가, 같은 내용을 다시 저장할 때 그 번호를 쓴다(이미 있으면 그 줄).
 *  - 서버가 분명히 거절한 것(권한 · 읽기만 · 형식)은 저장되지 않은 것이라 기억하지 않는다.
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
    const got = o.find ? await o.find(id).catch(() => null) : null
    if (!got) throw cause
    unsure.delete(o.sig)
    return got
  }
}

/** 시험용 */
export const __forgetUnsure = (): void => unsure.clear()
