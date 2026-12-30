/** 만든 파일을 내려받게 한다 — 영문 이름만(한글 이름은 'download' 로 바뀌는 브라우저가 있다) */
export function saveFile(file: File): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 바로 지우면 내려받기가 시작되기 전에 주소가 사라진다
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** 이 기기가 파일을 다른 앱(카톡 · 메일)으로 바로 넘길 수 있나 */
export const canShareFile = (file: File): boolean => {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}
/** 넘기기 창을 연다 — 넘겼으면 true · 사람이 닫았으면 false · 못 넘기면 던진다 */
export async function shareFile(file: File, text: string): Promise<boolean> {
  try {
    await navigator.share({ files: [file], text })
    return true
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') return false
    throw cause
  }
}
