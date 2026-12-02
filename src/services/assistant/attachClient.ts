/**
 * D-719 AI 비서 문서 → 업체 기록(도구 결과 한 줄).
 * 대표(2026-11-16 · D-618) "AI 답과 모듈 결과가 따로 논다" · (2026-12-02) "고객을 등록해놨고 거길 타겟으로 쓴 것은 거기에 다 연결이 되게."
 * 업체 화면 '모듈 결과'(ToolResultsCard)에 'AI 비서 문서' 로 붙고, 활동 기록에 남고, 다른 기기 · 같이 쓰는 사람도 본다(업체 기록 그대로 · 새 표 0).
 * 판정이 아니다 — verdict 는 비우고 이름표만 'AI 비서 문서'. 고객 플랫폼에는 저절로 나가지 않는다(발행은 따로 누를 때만).
 */
import type { ToolResult } from '../../types/clientOps'

export const ASSISTANT_TOOL_KEY = 'assistant'
/** 업체 기록 한 줄이 너무 커지지 않게(업체 기록은 한 덩어리로 저장된다) */
export const ATTACH_BODY_MAX = 8000
export const ATTACH_SUMMARY_MAX = 600

/** 마크다운 표시를 걷어 낸 요약(펼쳐 보는 칸 · 고객에게 보일 수도 있는 글) */
export function plainSummary(body: string, max = ATTACH_SUMMARY_MAX): string {
  const t = String(body ?? '')
    .replace(/\r/g, '')
    .split('\n')
    .filter((l) => !/^\s*\|?\s*:?-{3,}/.test(l))
    .map((l) => l.replace(/^#{1,6}\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*[-*]\s+/, '· ').replace(/^\s*\|(.*)\|\s*$/, (_, x: string) => x.split('|').map((c) => c.trim()).filter(Boolean).join(' · ')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}

/** convId = AI 비서 대화에서 만든 문서 · actId = 다른 화면에서 AI 로 쓴 글(화면에서 한 일) — 다시 열기는 그것으로 */
export function assistantToolResult(input: { title: string; body: string; convId?: string; actId?: string; label?: string; at: string }): Pick<ToolResult, 'toolKey' | 'title' | 'verdict' | 'verdictLabel' | 'summary' | 'data' | 'createdAt' | 'openPath'> {
  const title = String(input.title ?? '').trim().slice(0, 80) || 'AI 비서 문서'
  const open = input.actId ? `/assistant?act=${encodeURIComponent(input.actId)}` : `/assistant?c=${encodeURIComponent(input.convId ?? '')}`
  return {
    toolKey: ASSISTANT_TOOL_KEY,
    title,
    verdict: null,
    verdictLabel: input.actId ? `AI 로 쓴 글${input.label ? ` · ${input.label.slice(0, 20)}` : ''}` : 'AI 비서 문서',
    summary: plainSummary(input.body),
    data: { body: String(input.body ?? '').slice(0, ATTACH_BODY_MAX), ...(input.actId ? { actId: input.actId } : { convId: input.convId ?? '' }) },
    createdAt: input.at,
    openPath: open,
  }
}
