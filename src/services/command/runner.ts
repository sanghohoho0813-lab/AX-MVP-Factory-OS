/**
 * D-761 명령 실행 — planCommand 가 정한 일을 실제로 돌린다(모듈 계산 · 규칙 초안 · 기록 읽기).
 * 무거운 모듈(세금 계산기 · 절세 설계 · 콘텐츠 묶음)은 이때 불러온다. 시킨 일은 작업판(jobBus)에 한 줄로 올라간다.
 * 할 일 넣기 · 화면 열기는 부르는 화면이 판 · 이동으로 처리한다(여기서는 null).
 */
import type { JournalEntry } from '../../types/bridge'
import { startJob, type Job } from '../jobs/jobBus'
import { runContentCommand } from './contentCommand'
import type { CommandPlan } from './router'
import { scheduleAnswer, type ScheduleClient } from './scheduleCommand'
import type { CommandResult } from './types'

export interface RunEnv {
  workspaceId: string | null
  today: string
  clients: readonly ScheduleClient[]
  loadJournal: () => Promise<JournalEntry[]>
  /** 작업판 줄의 '어디서' */
  source?: Job['source']
  /** 작업판 [보기] 로 돌아올 화면 */
  path?: string
  /** 끝난 순간 그 화면을 보고 있나(보고 있으면 작업판에 '끝남' 줄을 남기지 않는다) */
  seenIf?: () => boolean
}

const JOB_LABEL: Record<string, string> = { salary: '급여 계산', content: '콘텐츠 뽑기', schedule: '일정 보기' }

/** 이 계획이 실행할 일인가(판 · 이동이 아니라) */
export const runnable = (p: CommandPlan | null): p is Extract<CommandPlan, { kind: 'salary' | 'content' | 'schedule' }> => !!p && (p.kind === 'salary' || p.kind === 'content' || p.kind === 'schedule')

export async function runCommand(plan: CommandPlan, env: RunEnv): Promise<CommandResult | null> {
  if (!runnable(plan)) return null
  const job = startJob({ label: plan.kind === 'content' ? `콘텐츠 뽑기 · ${plan.cmd.heard[0] ?? ''}` : JOB_LABEL[plan.kind], source: env.source ?? 'command', path: env.path, seenIf: env.seenIf, detail: plan.kind === 'content' ? '뜨는 주제 고르는 중' : '계산하는 중' })
  try {
    let result: CommandResult
    if (plan.kind === 'salary') {
      const { salaryCommand, runSalaryCommand } = await import('./salaryCommand')
      const cmd = salaryCommand(plan.text)
      result = cmd
        ? runSalaryCommand(cmd, env.today)
        : { kind: 'salary-ceo', ok: false, title: '얼마를 기준으로 계산할지 못 알아들었어요 — "대표 월급 800 · 세금 20% 안으로" 처럼 말해 주세요', heard: ['급여 계산'], rows: [], links: [{ label: '절세 설계 열기', path: '/tools/tax?m=plan' }], aiText: '' }
    } else if (plan.kind === 'content') {
      const { liveContentDeps } = await import('./contentDraft')
      result = await runContentCommand(plan.cmd, liveContentDeps(env.workspaceId, env.today))
    } else {
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      result = scheduleAnswer(plan.query, entries, env.clients, env.today)
    }
    if (result.ok) job.done({ detail: result.title.slice(0, 60) })
    else job.fail(result.title)
    return result
  } catch (e) {
    job.fail('하지 못했어요 — 다시 시켜 주세요')
    throw e
  }
}
