/**
 * 끌어다 놓은 것 → 파일 목록 (D-168). 폴더를 끌어다 놓아도 안의 파일을 다 읽는다(하위 폴더 포함).
 *
 * 브라우저는 폴더를 놓으면 dataTransfer.files 에 크기 0 짜리 '폴더 이름' 하나만 준다 —
 * webkitGetAsEntry 로 폴더 안을 직접 훑는다. 항목(entry)은 놓는 순간에만 꺼낼 수 있어 await 전에 모두 꺼낸다.
 */

/** 한 번에 읽는 파일 수 — 실수로 큰 폴더를 놓아도 화면이 멈추지 않게 */
export const DROP_FILE_LIMIT = 300
const MAX_DEPTH = 6

interface FsEntry {
  isFile: boolean
  isDirectory: boolean
  name: string
  /** '/폴더/하위/파일.pdf' — 놓은 것 기준 경로 */
  fullPath?: string
  file?: (ok: (f: File) => void, fail: (e: unknown) => void) => void
  createReader?: () => { readEntries: (ok: (list: FsEntry[]) => void, fail: (e: unknown) => void) => void }
}

function fileOf(entry: FsEntry): Promise<File | null> {
  return new Promise((resolve) => {
    if (!entry.file) return resolve(null)
    entry.file(resolve, () => resolve(null))
  })
}

async function childrenOf(entry: FsEntry): Promise<FsEntry[]> {
  const reader = entry.createReader?.()
  if (!reader) return []
  const out: FsEntry[] = []
  // readEntries 는 한 번에 100개 정도만 준다 — 빈 목록이 올 때까지 다시 부른다
  for (;;) {
    const batch = await new Promise<FsEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])))
    if (batch.length === 0) break
    out.push(...batch)
    if (out.length > DROP_FILE_LIMIT * 2) break
  }
  return out
}

/**
 * D-204: 끌어다 놓은 폴더 안 파일의 원래 경로. 폴더 고르기(input webkitdirectory)는 브라우저가 webkitRelativePath 로 주지만,
 * 끌어다 놓기는 File 에 경로가 없다 — 훑을 때 여기에 적어 둔다(File 자체는 고치지 않는다).
 */
const RELATIVE = new WeakMap<File, string>()

async function walk(entry: FsEntry, depth: number, out: File[]): Promise<void> {
  if (out.length >= DROP_FILE_LIMIT) return
  if (entry.isFile) {
    const f = await fileOf(entry)
    if (f) {
      if (entry.fullPath) RELATIVE.set(f, entry.fullPath.replace(/^\/+/, ''))
      out.push(f)
    }
    return
  }
  if (!entry.isDirectory || depth >= MAX_DEPTH) return
  for (const child of await childrenOf(entry)) await walk(child, depth + 1, out)
}

/** 놓은 것 전부(폴더 안 파일 포함). 폴더를 못 훑는 브라우저면 dataTransfer.files 그대로 */
export async function filesFromDrop(dt: DataTransfer | null): Promise<{ files: File[]; folders: number; capped: boolean }> {
  if (!dt) return { files: [], folders: 0, capped: false }
  const plain = Array.from(dt.files ?? [])
  const items = Array.from(dt.items ?? [])
  const entries = items
    .filter((it) => it.kind === 'file')
    .map((it) => (typeof (it as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry === 'function' ? (it as DataTransferItem & { webkitGetAsEntry: () => FsEntry | null }).webkitGetAsEntry() : null))
  if (entries.length === 0 || entries.some((e) => e === null)) return { files: plain, folders: 0, capped: false }
  const folders = entries.filter((e) => e?.isDirectory).length
  if (folders === 0) return { files: plain, folders: 0, capped: false }
  const out: File[] = []
  for (const e of entries) if (e) await walk(e, 0, out)
  return { files: out, folders, capped: out.length >= DROP_FILE_LIMIT }
}

/** D-266 압축을 풀어 만든 파일의 원래 경로('서류모음/정관/정관.hwp') — 압축 파일 이름이 맨 앞 폴더가 된다 */
export function setRelativePath(file: File, path: string): void {
  RELATIVE.set(file, path.replace(/\\/g, '/').replace(/^\/+/, ''))
}

/** 파일의 원래 경로('비원미래/정관 개정/정관.pdf') — 폴더째 올린 게 아니면 '' */
export function relativePathOf(file: File): string {
  const web = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? ''
  return (web || RELATIVE.get(file) || '').replace(/\\/g, '/')
}

/** 경로 → 폴더 부분만, 정리해서('a/b/c.pdf' → 'a/b'). 칸마다 40자 · 깊이 6 · 시스템 폴더(__MACOSX 등)는 뺀다 */
export function folderOfPath(path: string): string {
  const parts = path
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
  parts.pop()
  return parts
    .filter((p) => p !== '.' && p !== '..' && !/^__MACOSX$|^\./.test(p))
    .slice(0, 6)
    .map((p) => p.slice(0, 40))
    .join('/')
}

/** 파일 → 올릴 때 남길 폴더 경로('' 이면 폴더 없이 올림) */
export function folderOfFile(file: File): string {
  return folderOfPath(relativePathOf(file))
}

/**
 * D-466 같은 파일이 두 번 — 브라우저가 겹쳐 받은 '사업자등록증 (1).pdf' 처럼 이름 끝 '(숫자)' 만 다르고 크기가 같은 파일,
 * 또는 이름 · 크기가 똑같은 파일은 하나만 넣는다(이미 창에 있는 것과 같아도). 남긴 것 · 뺀 파일 이름.
 */
export function sameFileKey(file: { name: string; size: number }): string {
  const name = file.name.replace(/\s*\(\d{1,3}\)(?=\.[^.]+$)/, '').replace(/\s*\(\d{1,3}\)$/, '').trim().toLowerCase()
  return `${file.size}|${name}`
}

export function dropSameFiles<T extends { name: string; size: number }>(files: readonly T[], already: readonly { name: string; size: number }[] = []): { kept: T[]; dropped: string[] } {
  const seen = new Set(already.map(sameFileKey))
  const kept: T[] = []
  const dropped: string[] = []
  for (const f of files) {
    const k = sameFileKey(f)
    if (seen.has(k)) {
      dropped.push(f.name)
      continue
    }
    seen.add(k)
    kept.push(f)
  }
  return { kept, dropped }
}

/** 서류함 한 칸에 든 파일 */
export interface ShelfFile {
  key: string
  label: string
  fileName: string
  fileSize: number
}

/**
 * D-1069 이미 서류함에 있는 파일 — 이름과 크기가 같으면 같은 파일이다.
 * 폴더를 통째로 다시 올리면 예전에는 같은 파일이 모두 '(2)' 칸으로 한 벌 더 들어갔다. 빼 두고 어느 칸에 있는지 알린다([그래도 올리기] 는 사람이).
 */
export function splitKnownFiles<T extends { name: string; size: number }>(files: readonly T[], shelf: readonly ShelfFile[]): { fresh: T[]; known: { file: T; at: ShelfFile }[] } {
  const byKey = new Map<string, ShelfFile>()
  for (const s of shelf) {
    if (!s.fileName || !(s.fileSize > 0)) continue
    const k = sameFileKey({ name: s.fileName, size: s.fileSize })
    if (!byKey.has(k)) byKey.set(k, s)
  }
  const fresh: T[] = []
  const known: { file: T; at: ShelfFile }[] = []
  for (const f of files) {
    const at = byKey.get(sameFileKey(f))
    if (at) known.push({ file: f, at })
    else fresh.push(f)
  }
  return { fresh, known }
}
