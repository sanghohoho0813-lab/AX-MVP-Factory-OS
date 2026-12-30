/**
 * D-1073 고객이 올린 서류를 칸에 넣기 직전에 '이 파일은 내가 맡는다' 고 서버에 적는다.
 *
 *  - 예전에는 두 기기(휴대폰 · PC)에서 거의 같이 [모두 칸에 넣기] 를 누르면 같은 파일이 두 칸에 들어갔다 —
 *    둘 다 '아직 안 넣은 파일' 로 읽고, 저장한 뒤에야 '넣은 것' 으로 바꿨기 때문이다.
 *  - upload_link_decide 는 한 번만 changed = true 를 준다 → 그 기기만 저장한다(서버 함수 · 표는 그대로).
 *  - 맡은 뒤 저장하기 전에 앱이 꺼지면 받은 목록에도 서류함에도 없는 파일이 된다(D-1022 가 막은 것) →
 *    맡기 전에 이 기기에 한 줄 적어 두고, 다음에 화면을 열 때 서류함에 없으면 받은 목록으로 돌려놓는다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { decideUploadedFile, type UploadedFile } from './uploadLink'

const KEY = 'axmvp.uploadClaims'
/** 다른 탭에서 지금 넣는 중일 수 있다 — 이만큼 지난 것만 살핀다 */
const SETTLE_AFTER_MS = 90_000

export interface UploadClaim {
  id: string
  ws: string
  client: string
  path: string
  at: number
}

function readClaims(): UploadClaim[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(v) ? (v as UploadClaim[]).filter((c) => c && typeof c.id === 'string' && typeof c.path === 'string' && typeof c.client === 'string') : []
  } catch {
    return []
  }
}

function writeClaims(list: UploadClaim[]): void {
  try {
    if (list.length) window.localStorage.setItem(KEY, JSON.stringify(list.slice(-200)))
    else window.localStorage.removeItem(KEY)
  } catch {
    // 저장 공간이 없어도 넣기는 된다
  }
}

const drop = (ids: readonly string[]) => {
  const now = readClaims()
  const left = now.filter((c) => !ids.includes(c.id))
  if (left.length !== now.length) writeClaims(left)
}

type Decide = typeof decideUploadedFile

export interface ClaimResult {
  /** 이 기기가 맡은 것 — 이것만 저장한다 */
  mine: UploadedFile[]
  /** 다른 화면에서 이미 넣었거나 뺀 것 */
  taken: UploadedFile[]
}

/** 저장하기 직전 — 하나라도 답을 못 받으면 맡은 것을 돌려놓고 던진다(답 없는 것은 적어 둔 줄로 나중에 살핀다) */
export async function claimUploads(files: readonly UploadedFile[], ws: string, client: string, decide: Decide = decideUploadedFile): Promise<ClaimResult> {
  const ids = files.map((f) => f.id)
  writeClaims([...readClaims().filter((c) => !ids.includes(c.id)), ...files.map((f) => ({ id: f.id, ws, client, path: f.storagePath, at: Date.now() }))])
  const res = await Promise.allSettled(files.map((f) => decide(f.id, 'accepted')))
  const mine: UploadedFile[] = []
  const taken: UploadedFile[] = []
  let failed: unknown = null
  res.forEach((r, i) => {
    if (r.status === 'rejected') failed = r.reason ?? new Error('claim')
    else if (r.value.changed) mine.push(files[i])
    else taken.push(files[i])
  })
  drop(taken.map((f) => f.id))
  if (failed) {
    await releaseUploads(mine, decide)
    throw failed
  }
  return { mine, taken }
}

/** 저장하지 못했다 — 받은 목록으로 돌려놓는다(못 돌려놓으면 적어 둔 줄이 남아 나중에 다시) */
export async function releaseUploads(files: readonly UploadedFile[], decide: Decide = decideUploadedFile): Promise<void> {
  const res = await Promise.allSettled(files.map((f) => decide(f.id, 'uploaded')))
  drop(files.filter((_, i) => res[i].status === 'fulfilled').map((f) => f.id))
}

/** 서류함에 저장됐다 */
export const claimsDone = (files: readonly UploadedFile[]): void => drop(files.map((f) => f.id))

let settling: Promise<number> | null = null

/** 맡아 두고 끝내지 못한 것이 있으면 — 서류함에 있으면 지우고, 없으면 받은 목록으로 돌려놓는다. 돌려놓은 수 */
export function settleUploadClaims(
  ws: string | null | undefined,
  readClient: (ws: string, id: string) => Promise<Pick<ClientOpsRecord, 'documents'> | null>,
  opts: { now?: number; decide?: Decide } = {},
): Promise<number> {
  const now = opts.now ?? Date.now()
  const due = readClaims().filter((c) => c.ws === ws && now - c.at >= SETTLE_AFTER_MS)
  if (!ws || due.length === 0) return Promise.resolve(0)
  if (settling) return settling
  settling = (async () => {
    let back = 0
    for (const client of new Set(due.map((c) => c.client))) {
      const mine = due.filter((c) => c.client === client)
      try {
        const rec = await readClient(ws, client)
        const paths = new Set(rec ? Object.values(rec.documents).map((d) => d?.storagePath ?? '') : [])
        for (const c of mine) {
          if (rec && !paths.has(c.path)) {
            const d = await (opts.decide ?? decideUploadedFile)(c.id, 'uploaded')
            if (d.changed) back += 1
          }
          drop([c.id])
        }
      } catch {
        // 못 읽었으면 다음에 다시
      }
    }
    return back
  })().finally(() => {
    settling = null
  })
  return settling
}
