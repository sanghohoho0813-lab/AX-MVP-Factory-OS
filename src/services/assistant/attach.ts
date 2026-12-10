/**
 * D-715 AI 비서에 넣는 파일 — 녹취록 · 서류 아무 형식이나.
 * 대표(2026-12-02) "외부에서 강의 들은 거 · 녹취록만 넣으면 그게 학습이 되게."
 * 글 파일(.txt · .md · 자막 .srt/.vtt)은 그대로, PDF(스캔은 글자 인식) · 한글 · 워드 · 엑셀 · 파워포인트 · 사진은
 * 서류함과 같은 읽기 부품(docTextExtract)으로 글을 뽑는다. 여기는 순수 함수(무엇을 어떻게 읽을지 · 뽑은 글 다듬기)만.
 */

/** 브라우저 파일 고르기 칸 */
export const ATTACH_ACCEPT = '.txt,.md,.csv,.srt,.vtt,.json,text/plain,text/markdown,.pdf,.hwp,.hwpx,.docx,.doc,.xlsx,.xls,.pptx,image/*'
/** 한 파일 크기 한도 — 글로 뽑은 뒤에는 MAX_ATTACH 자까지만 보낸다 */
export const ATTACH_MAX_BYTES = 20_000_000
/** PDF 는 앞에서 몇 쪽까지 글로 읽나(강의 자료 · 계획서) */
export const ATTACH_PDF_PAGES = 40

const PLAIN = /\.(txt|md|markdown|csv|srt|vtt|json|log)$/i
const AUDIO = /\.(mp3|m4a|wav|aac|ogg|webm|flac|amr|3gp)$/i

export type AttachRead = 'plain' | 'extract' | 'audio'

/** 그대로 읽을 글 파일 · 읽기 부품으로 뽑을 파일 · 소리 파일(아직 안 받음 — 미팅 메모의 녹음으로) */
export function attachReadOf(file: { name: string; type: string }): AttachRead {
  if (AUDIO.test(file.name) || file.type.startsWith('audio/') || file.type.startsWith('video/')) return 'audio'
  if (PLAIN.test(file.name)) return 'plain'
  if (file.type.startsWith('text/') && !/\.(hwp|hwpx|docx?|xlsx?|pptx|pdf)$/i.test(file.name)) return 'plain'
  return 'extract'
}

/** 서류 판정용 꼬리 줄([번호 다시 읽기] 같은 것) · 쪽 나눔 · 자막 시각 줄을 걷어 낸 글 */
export function cleanAttachText(raw: string, name = ''): string {
  let t = String(raw ?? '').replaceAll('\u0000', '').replace(/\r\n?/g, '\n').replace(/\f/g, '\n')
  t = t
    .split('\n')
    .filter((line) => !/^\[(번호|날짜|생일) 다시 읽기\]/.test(line.trim()))
    .join('\n')
  // 자막 파일 — 번호 줄 · '00:00:01,000 --> 00:00:03,000' 줄을 빼고 말만(녹취록이 짧아져 더 많이 보낸다)
  if (/\.(srt|vtt)$/i.test(name)) {
    t = t
      .split('\n')
      .filter((line) => {
        const s = line.trim()
        return !/^\d+$/.test(s) && !/-->/.test(s) && s !== 'WEBVTT'
      })
      .join('\n')
  }
  return t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** 못 읽은 까닭 한 줄(한국어로 온 까닭만 그대로 — 영어 원문은 보이지 않는다) */
export function attachFailText(name: string, cause: unknown): string {
  const msg = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : ''
  const why = msg && /[가-힣]/.test(msg) ? ` — ${msg}` : ''
  return `${name} — 글로 읽지 못했어요${why || '. 글만 복사해 붙여 넣어도 돼요.'}`
}

/**
 * D-890 글을 못 읽어도 붙여 둘 수 있는 파일인가 — 서류함이 받는 서류 꼴(PDF · 사진 · 한글 · 워드 · 엑셀 · 파워포인트).
 * 암호가 걸린 PDF(은행 거래내역 · 4대보험 명부) · 글자 인식이 안 된 스캔 · 사진은 내용으로 답할 수는 없어도 원본은 서류함에 넣을 수 있다.
 */
export function keepableUnread(file: { name: string; type: string }): boolean {
  return /\.(pdf|hwp|hwpx|docx?|xlsx?|pptx?|jpe?g|png|gif|webp|bmp|tiff?|heic|heif)$/i.test(file.name) || file.type === 'application/pdf' || file.type.startsWith('image/')
}

/** 소리 · 영상 파일을 넣었을 때 */
export const AUDIO_HINT = '녹음 파일은 아직 바로 못 넣어요 — 받아 적은 글(녹취록 .txt · 자막 .srt)이나 PDF 로 넣어 주세요.'
