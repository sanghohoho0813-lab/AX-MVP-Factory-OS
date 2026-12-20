/**
 * D-783 말로 설계서 — 업체 화면 '상황별 한 장 설계서'(D-242)와 같은 함수(buildSituationPlan)로 한 장.
 * 숫자 · 판정 · 진행 순서를 새로 만들지 않는다(받은 것을 줄로 옮기기만). 무거운 모듈을 불러오므로 runner 가 그때 import 한다.
 * AI 에는 설계서 요약(planSummary — 업체에 붙이는 글과 같음 · 사람 이름 없음)을 그대로 넘긴다.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { manwonText } from '../clientInsights'
import { buildSituationPlan, keepText, planSummary } from '../situationPlan'
import type { DesignCommand } from './designCommand'
import type { CommandResult, CommandRow } from './types'

export function runDesignCommand(cmd: DesignCommand, record: ClientOpsRecord, today: string): CommandResult {
  const name = record.companyName
  const plan = buildSituationPlan(cmd.plan, record, today, cmd.count ?? undefined)
  const id = encodeURIComponent(record.id)
  const smart = { label: '맞춤 추천 보기', path: `/ops/clients/${id}?tab=smart` }
  if (plan.fit.kind === 'no') {
    return { kind: 'design', ok: false, title: `${name} — ${plan.title}은 이 업체에 맞지 않아요(${plan.fit.why})`, heard: [cmd.heard], rows: [], links: [smart], aiText: '' }
  }
  const rows: CommandRow[] = [{ label: plan.totalLabel, value: plan.totalText ? `${plan.totalText}(1차 추정)` : '자료를 더 받으면 계산해요', strong: true }]
  if (plan.keepWon > plan.firstWon) rows.push({ label: keepText(plan), value: `약 ${manwonText(plan.keepWon)}` })
  for (const b of plan.blocks) rows.push({ label: b.label, value: b.headline })
  plan.actions.slice(0, 3).forEach((a, i) => rows.push({ label: `${i + 1}. ${a.when}`, value: a.text }))
  // '회사 주소(수도권 여부)' · '회사 주소(수도권 · 지방 단가)' 처럼 같은 자료는 한 번만
  const missing = [...new Set(plan.blocks.flatMap((b) => b.needs.filter((x) => !x.ok).map((x) => x.label.replace(/\s*\(.*\)\s*$/, ''))))]
  const notes = [
    ...(plan.fit.kind === 'ask' ? [`먼저 확인 — ${plan.fit.why}`] : plan.fit.kind === 'data' ? [plan.fit.why] : []),
    ...(cmd.guessed ? ['누구를 뽑는지 말하지 않아 청년으로 계산했어요 — "만 60세 이상" · "경력단절 여성" · "장애인" 으로도 말해 보세요'] : []),
    ...(missing.length ? [`더 받으면 정확해져요: ${missing.slice(0, 4).join(' · ')}`] : []),
    ...(plan.blocks.some((b) => b.key === 'policy') ? ['정책자금은 갚는 돈(대출)이라 합계에 넣지 않았어요'] : []),
    `업체 화면 상황별 한 장 설계서와 같은 계산이에요(규칙 계산 · 1차 추정 — 실제 금액은 ${plan.id === 'childcare' ? '지침 · 고용24' : '공고 · 세무사'} 확인)`,
  ].filter(Boolean)
  const first = plan.blocks.find((b) => b.state === 'ok')
  return {
    kind: 'design',
    ok: true,
    title: `${name} ${plan.title} — ${plan.totalText ? `${plan.totalLabel} ${plan.totalText}` : '자료를 더 받으면 금액이 나와요'}`,
    heard: [cmd.heard],
    rows,
    notes: notes.slice(0, 6),
    links: [{ label: '설계서에서 보기', path: `/ops/clients/${id}?tab=smart&plan=${cmd.plan}&n=${plan.count}` }, ...(first ? [{ label: first.openLabel, path: first.openPath }] : [])],
    aiText: planSummary(plan, name),
  }
}
