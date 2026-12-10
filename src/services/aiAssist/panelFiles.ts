/**
 * D-743 오른쪽 AI 도우미에 파일 넣기 — 대표(2026-12-03) "9 를 목표로" · 점수표 §6 '남은 것 3'(오른쪽 판에 파일 넣기 없음).
 * AI 비서(D-715)와 같은 읽기 부품(docTextExtract)으로 글을 뽑아, 이 화면 자료와 함께 '넣은 파일' 칸으로 보낸다.
 * 사람 이름 · 연락처 · 주민번호는 줄마다 가리고(화면 자료와 같은 별칭) · 파일 하나 6,000자 · 두 개까지.
 * 파일 글은 지난 대화에 남기지 않는다(이름만) — 다른 기기 기록(D-743 panelSync)에도 이름만 간다.
 */
import type { AssistSection } from './context'
import { ATTACH_MAX_BYTES, ATTACH_PDF_PAGES, AUDIO_HINT, attachReadOf, cleanAttachText } from '../assistant/attach'

/** 서버 api/_ai/assists.js PANEL_FILE_SECTION 과 같은 이름(이 칸만 '내용' 을 길게 받는다) */
export const PANEL_FILE_SECTION = '넣은 파일'
export const PANEL_FILE_MAX = 6000
export const PANEL_FILES_MAX = 2
/** 파일 고르기 칸 — 녹음은 빼고(오른쪽 판은 받아 적기를 안 한다) */
export const PANEL_FILE_ACCEPT = '.txt,.md,.csv,.srt,.vtt,.json,text/plain,text/markdown,.pdf,.hwp,.hwpx,.docx,.doc,.xlsx,.xls,.pptx,image/*'

export interface PanelFile {
  name: string
  /** 원래 글자 수(잘리기 전) */
  chars: number
  text: string
}

/** 보낼 칸 — 줄마다 가린다(줄바꿈은 그대로 · 표 · 목록 모양이 남게) */
export function panelFileSection(files: readonly PanelFile[], mask: (line: string) => string = (l) => l): AssistSection | null {
  const rows = files.slice(0, PANEL_FILES_MAX).map((f) => {
    const body = f.text
      .slice(0, PANEL_FILE_MAX)
      .split('\n')
      .map((l) => (l.trim() ? mask(l) : ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    return { 파일: f.name.slice(0, 120), 글자수: f.chars, 내용: f.chars > PANEL_FILE_MAX ? `${body}\n…(뒤 줄임)` : body }
  })
  return rows.length ? { name: PANEL_FILE_SECTION, rows } : null
}

/** 파일 → 글. 못 읽으면 한국어 까닭이 든 오류를 던진다 */
export async function readPanelFile(f: File, onProgress?: (ratio: number, label: string) => void): Promise<PanelFile> {
  const how = attachReadOf(f)
  if (how === 'audio') throw new Error(AUDIO_HINT)
  if (f.size > ATTACH_MAX_BYTES) throw new Error('너무 커요(20MB 까지). 나눠서 넣어 주세요.')
  let raw = ''
  if (how === 'plain') raw = await f.text()
  else {
    const { extractTextFromFile } = await import('../docTextExtract')
    const r = await extractTextFromFile(f, (ratio, label) => onProgress?.(ratio, label), { pdfPages: ATTACH_PDF_PAGES })
    raw = r.text
  }
  const t = cleanAttachText(raw, f.name)
  if (!t) throw new Error('읽을 글이 없어요. 글이 든 파일인지 확인해 주세요.')
  const out: PanelFile = { name: f.name.slice(0, 120), chars: t.length, text: t.slice(0, PANEL_FILE_MAX * 2) }
  // D-893 원본은 이 탭의 메모리에만(저장 · 올리기 0) — '서류함에 넣어 줘' 라고 하면 그 업체 서류 올리기로 넘길 때 쓴다
  ORIGINALS.set(out, f)
  return out
}

const ORIGINALS = new WeakMap<PanelFile, File>()
/** 붙인 파일의 원본 — 이 탭에서 방금 붙인 것만 있다 */
export function panelOriginal(f: PanelFile): File | undefined {
  return ORIGINALS.get(f)
}
