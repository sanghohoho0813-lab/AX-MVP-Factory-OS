/**
 * D-909 '맡긴 일 어떻게 돼 가' 한 장 — 맡긴 일마다 지금 어디까지(서류함 · 돈 탭 · 영업 단계 · 업무 탭의 값 그대로 — goalProgress).
 * 다 된 것을 맨 위에(알려 드릴 것) · 그다음 기한이 가까운 차례. 읽기만 한다(끝내기는 사람이 — 할 일 창 · '○○ 맡긴 일 끝내 줘').
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { goalDoneText, goalLabel, goalTab, goalsOf } from '../goalProgress'
import type { CommandResult, CommandRow } from './types'

const md = (iso: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

export function goalListResult(entries: readonly JournalEntry[], records: readonly ClientOpsRecord[], today: string): CommandResult {
  const list = goalsOf(entries, records, today)
  const live = records.filter((r) => !r.archivedAt)
  const sample = live[0]?.companyName.replace(/\(주\)|㈜|주식회사/g, '').trim() || '○○'
  if (!list.length) {
    return {
      kind: 'goals',
      ok: true,
      title: '맡긴 일이 아직 없어요',
      heard: ['맡긴 일 보기'],
      rows: [],
      notes: ['업체 일을 맡기면 끝날 때까지 챙기고, 다 되면 먼저 알려 드려요'],
      says: [`${sample} 서류 다 받을 때까지 챙겨 줘`, `${sample} 잔금 받을 때까지 챙겨 줘`, `${sample} 계약까지 챙겨 줘`],
      links: [],
      aiText: '',
    }
  }
  const done = list.filter((g) => g.state?.done)
  const rows: CommandRow[] = list.slice(0, 12).map((g) => {
    const name = g.record?.companyName ?? '업체'
    const due = g.entry.dueDate ? ` · 기한 ${md(g.entry.dueDate)}${g.entry.dueDate < today ? ' 지남' : ''}` : ''
    const left = g.state && !g.state.done && g.state.left.length ? ` · 남은 것: ${g.state.left.slice(0, 3).join(', ')}` : ''
    return {
      label: `${name} ${goalLabel(g.goal)}`,
      value: g.state ? (g.state.done ? `다 됐어요 — ${goalDoneText(g.goal)}` : `${g.state.line}${left}${due}`) : '업체 기록을 찾지 못했어요(보관했거나 지운 업체)',
      ...(g.state?.done ? { strong: true } : {}),
    }
  })
  const first = list.find((g) => g.record)
  return {
    kind: 'goals',
    ok: true,
    title: done.length ? `맡긴 일 ${list.length}개 — ${done.length}개는 다 됐어요` : `맡긴 일 ${list.length}개 — 모두 진행 중`,
    heard: ['맡긴 일 보기'],
    rows,
    notes: [
      ...(done.length ? [`다 된 일은 할 일에서 끝내 주세요 — '${(done[0].record?.companyName ?? sample).replace(/\(주\)|㈜|주식회사/g, '').trim()} 맡긴 일 끝내 줘' 라고 말해도 돼요`] : []),
      ...(list.length > 12 ? [`그 밖에 ${list.length - 12}개 — 할 일에서 볼 수 있어요`] : []),
      '어디까지 왔는지는 서류함 · 돈 탭 · 영업 단계 · 업무 탭에 적힌 그대로예요',
    ],
    links: [...(first?.record ? [{ label: `${first.record.companyName} 화면 열기`, path: `/ops/clients/${encodeURIComponent(first.record.id)}?tab=${goalTab(first.goal)}` }] : []), { label: '일정 열기', path: '/ops/calendar' }],
    aiText: '',
  }
}
