/**
 * D-883 AI 비서에 붙인 파일의 원본 — 이 탭의 메모리에만 둔다(저장하지 않는다 · 새로 고치면 사라진다).
 * 대표(2026-12-10): "벤처기업 확인서를 AI 비서에 올리고 '서류함에 넣어 줘' 했더니 옮겼다고 답했는데 서류함에 없더라."
 * 까닭 — 붙인 파일은 글자만 뽑아 AI 에 보내고 원본은 버렸다. 그래서 서류함에 넣을 길이 없었다.
 * 이제 원본을 여기에 들고 있다가 '서류함에 넣어 줘' 라고 하면 그 업체 '서류 올리기'(docHandoff — 오늘 대화창 [서류함에 넣기] 와 같은 길)로 넘긴다.
 */
export interface KeptFile {
  file: File
  /** 이미 읽은 글자(받는 쪽이 다시 읽지 않게) */
  text: string
}

const kept = new Map<string, KeptFile>()
/** 들고 있는 원본 수 한도(한 파일 20MB 까지라 넉넉히 잡지 않는다) */
const MAX_KEPT = 12

export function keepAttachFile(fid: string, v: KeptFile): void {
  if (!fid) return
  kept.set(fid, v)
  while (kept.size > MAX_KEPT) {
    const first = kept.keys().next().value
    if (first === undefined) break
    kept.delete(first)
  }
}

export function attachFileOf(fid: string | undefined): KeptFile | undefined {
  return fid ? kept.get(fid) : undefined
}

/** 시험용 */
export function clearAttachFiles(): void {
  kept.clear()
}
