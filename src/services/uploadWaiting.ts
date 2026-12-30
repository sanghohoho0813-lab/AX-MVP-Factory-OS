/**
 * D-1073 고객이 올렸는데 아직 칸에 안 넣은 서류 수(업체 id → 개수) — 받은 목록을 읽을 때마다 여기 적어 둔다.
 *
 * 보낼 안내(outbound)가 읽는다: 이미 올리신 고객에게 '서류가 아직 도착하지 않아 다시 부탁드립니다' 라고 보내지 않게.
 * 저장하지 않는다(이 탭 메모리만) · 못 읽었으면 예전처럼 0.
 */
let counts: ReadonlyMap<string, number> = new Map()
let rev = 0
const listeners = new Set<() => void>()

const same = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)

export function setWaitingUploads(next: ReadonlyMap<string, number>): void {
  if (same(counts, next)) return
  counts = new Map(next)
  rev += 1
  listeners.forEach((l) => l())
}

export function setWaitingUpload(clientId: string, n: number): void {
  const next = new Map(counts)
  if (n > 0) next.set(clientId, n)
  else next.delete(clientId)
  setWaitingUploads(next)
}

export const waitingUploads = (clientId: string): number => counts.get(clientId) ?? 0

/** 화면이 듣는다(components/ops/useUploadInbox useUploadWaitingRev) — 이 파일은 서버 묶음도 읽으므로 화면 코드를 들여오지 않는다 */
export const onWaitingUploads = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const waitingUploadsRev = (): number => rev
