/**
 * D-1072 주간 돌아보기를 AI 에 맡길 때 보내는 자료 — 화면이 누를 때만 받는다(평소 화면에는 0).
 * 그 기간 기록은 '이번 주 한 일' 묻기와 같은 칸(weekSection — 사람 이름 · 전화 가림 · 개인 일정 뺌), 거기에 규칙이 찾은 '다음이 빈 곳' 을 더한다.
 */
import type { JournalEntry } from '../types/bridge'
import type { ClientOpsRecord } from '../types/clientOps'
import { todayLabel } from './aiAssist/builders'
import { personNames, safeText, type AssistContext } from './aiAssist/context'
import { weekSection } from './assistant/turn'
import type { JournalReviewResult } from './journalReview'

export const REVIEW_ASK =
  '이 기간에 한 일을 업체마다 한 줄로 정리하고, 이어서 다음 주에 먼저 할 일 3가지를 까닭과 함께 알려 줘. 적힌 기록에 없는 일 · 숫자 · 결과는 짐작하지 말고, 모자라면 무엇이 안 적혀 있는지 말해 줘.'

export function reviewContext(entries: readonly JournalEntry[], clients: readonly ClientOpsRecord[], today: string, r: JournalReviewResult): AssistContext {
  const week = weekSection(entries, clients, today, '', r.period)
  return {
    title: `업무 일기 ${r.period.label} 돌아보기`,
    today: todayLabel(today),
    purpose: '혼자 일하는 컨설턴트가 한 주를 돌아보고 놓친 후속 연락을 챙긴다',
    sections: [
      ...(week ? [week] : []),
      {
        name: '이야기했는데 다음 약속 · 할 일이 비어 있는 업체(규칙으로 찾음)',
        rows: r.loose.map((x) => ({ 업체: x.record.companyName, 마지막이야기: x.date, 적은것: safeText(x.line, personNames(x.record), 120) })),
      },
    ],
  }
}
