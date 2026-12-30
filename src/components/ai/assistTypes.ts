/** AI 도우미의 모양 — 단추(AiAssist) · 판(AiAssistPanel) · 화면이 붙이는 단추가 같이 쓴다 */
import type { ReactNode } from 'react'
import type { AssistAnswer, AssistItem } from '../../services/aiAssist/client'
import type { AssistBundle } from '../../services/aiAssist/context'
import type { AssistPage } from '../../services/aiAssist/presets'
import type { FollowMeta, HistoryEntry } from '../../services/aiAssist/store'

/** D-241 화면이 붙이는 단추가 받는 것 */
export interface AssistCtx {
  assistId: string
  entry: HistoryEntry
  /** 답의 번호(ref) → 화면 저장소의 원래 번호(업체 번호 · 후보 키 …). 없는 번호면 undefined */
  idOf: (ref: string | undefined) => string | undefined
  /** 같은 판에서 다른 질문을 이어서 — 고른 항목을 자료 맨 앞에 붙여 보낸다 */
  follow: (presetId: string, meta: FollowMeta) => void
  close: () => void
}

/** true · {to,label}(끝난 뒤 그곳으로 가는 링크) = 됨 · false = 못 함(다시 누를 수 있게) */
export type AssistActionResult = boolean | { to: string; label: string } | void

export interface AssistItemAction {
  id: string
  label: string
  /** 끝난 뒤 단추 글(없으면 '✓ ' + label) */
  doneLabel?: string
  /** 진하게(그 화면의 첫 다음 단계) */
  primary?: boolean
  /** 한 번 하면 끝인가(담기 · 저장) — 아니면 여러 번 누를 수 있다(이어 쓰기) */
  once?: boolean
  run: (item: AssistItem, ctx: AssistCtx) => Promise<AssistActionResult> | AssistActionResult
}

export interface AssistResultAction {
  id: string
  label: string
  doneLabel?: string
  run: (answer: { structured: AssistAnswer | null; raw: string }, ctx: AssistCtx) => Promise<AssistActionResult> | AssistActionResult
}

export interface AiAssistProps {
  page: AssistPage
  /** 지난 답을 묶는 열쇠(같은 화면 안에서 모듈마다 따로 · 업체마다 따로) */
  scope?: string
  /** 판 제목에 붙는 화면 이름 */
  title: string
  presets: readonly string[]
  build: () => AssistBundle | Promise<AssistBundle>
  variant?: 'bar' | 'button'
  /** 띠에 바로 보일 질문 수(휴대폰은 1개) */
  quick?: number
  label?: string
  className?: string
  /** 글 쓰기 답(본문 있는 항목)을 그 화면 보관함에 저장 — 있으면 '보관함에 저장' 단추가 붙는다 */
  onSaveItem?: (item: AssistItem, assistId: string) => Promise<boolean>
  /** D-241 답 항목마다 붙는 다음 단계 단추(질문마다 다르게 · 없으면 null) */
  itemActions?: (assistId: string) => AssistItemAction[] | null
  /** D-241 답 전체에 붙는 단추(예: 이 대본을 내 콘텐츠에 저장) */
  resultActions?: (assistId: string) => AssistResultAction[] | null
  /** D-241 [할 일로 넣기] — 기본은 일하는 화면에서 켜짐 */
  record?: boolean
  /** 할 일을 넣은 뒤(그 화면 목록 다시 읽기) */
  onRecorded?: () => void
  /** D-244 한 업체 화면 — 답 항목에 업체 번호(c#)가 없어도 [할 일로 넣기] 를 이 업체에 */
  defaultClientId?: string
  /**
   * D-618 직접 물어본 질문 위에 고정해 보여 줄 칸 — 그 화면이 규칙으로 이미 아는 답(예: 물어본 모듈의 OS 판정 · 모듈 화면과 같은 글).
   * AI 답을 기다리는 동안에도 바로 보이고, AI 답은 그 아래에 온다. 보여 줄 것이 없으면 null.
   */
  pin?: (ask: string) => ReactNode
  /** D-627 [⋯] 이 화면 도구로 보내지 않고 그 자리에(창 · 카드 안처럼 화면 머리가 아닌 곳) */
  inline?: boolean
  /** D-628 'auto' — 이 화면의 대화창으로(붙일 폭이 되면 오른쪽 판이 저절로 열리고 · 오른쪽 끝 [대화] 단추) */
  dock?: 'auto'
}

/** D-288 [직접 묻기] 로 열 때 — 단추를 누르지 않고 질문 칸에 바로 */
export const ASK_FIRST = '__ask'
