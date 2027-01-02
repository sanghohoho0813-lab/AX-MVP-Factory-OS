/**
 * D-761 명령 실행 — planCommand 가 정한 일을 실제로 돌린다(모듈 계산 · 규칙 초안 · 기록 읽기).
 * 무거운 모듈(세금 계산기 · 절세 설계 · 콘텐츠 묶음)은 이때 불러온다. 시킨 일은 작업판(jobBus)에 한 줄로 올라간다.
 * 할 일 넣기 · 화면 열기는 부르는 화면이 판 · 이동으로 처리한다(여기서는 null).
 */
import type { Memory } from '../assistant/model'
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { Expense, FinanceSettings, Income, Subscription } from '../finance/financeCore'
import type { GrantNotice } from '../grants/grantMatch'
import { startJob, type Job } from '../jobs/jobBus'
import { nowDate } from '../../lib/appClock'
import { minutesNow } from '../apptDue'
import { runContentCommand } from './contentCommand'
import type { CommandPlan } from './router'
import { scheduleAnswer, type ScheduleClient } from './scheduleCommand'
import type { CommandResult } from './types'

export interface RunEnv {
  workspaceId: string | null
  today: string
  clients: readonly ScheduleClient[]
  loadJournal: () => Promise<JournalEntry[]>
  /** D-974 대표가 팀장 화면을 볼 때 — 담당자의 업무 일기(확인 할 일)가 안 보인다. 제안 상태를 '확인 기록 없음' 으로 말하지 않게 */
  blind?: boolean
  /** 작업판 줄의 '어디서' */
  source?: Job['source']
  /** 작업판 [보기] 로 돌아올 화면 */
  path?: string
  /** D-767 업체 묻기 — 업체 기록 전체 · 요금제 권한(맞춤 추천 카드와 같은 값) */
  records?: readonly ClientOpsRecord[]
  usable?: (key: string) => boolean
  /** D-768 돈 한 장 — 매출 · 비용 화면이 쓰는 자료 */
  loadMoney?: () => Promise<{ subscriptions: Subscription[]; expenses: Expense[]; settings: FinanceSettings; incomes: Income[] }>
  /** D-787 지원사업 공고(직접 넣은 것 + 받아 온 것 — 지원사업 화면과 같은 목록) */
  loadGrants?: () => Promise<GrantNotice[]>
  /** D-797 고객에게 가는 글의 보내는 사람 줄(보낼 안내 판과 같은 글이 되게 — useSenderLine) */
  sender?: string
  /** D-1028 내 정보의 받을 계좌 — 입금 · 계약 첫 안내 글에 한 줄 */
  bank?: string
  /** D-794 고객이 올리고 아직 서류함에 안 넣은 파일 수(업체 id → 수) — 오늘 '받은 서류' 와 같은 서버 값 */
  loadUploads?: () => Promise<Map<string, number>>
  /** 끝난 순간 그 화면을 보고 있나(보고 있으면 작업판에 '끝남' 줄을 남기지 않는다) */
  seenIf?: () => boolean
  /** D-960 AI 비서 기억 창고(대표 · 내부 팀장만 — 없으면 기억 창고가 없는 계정) */
  loadMemories?: () => Promise<Memory[]>
}

const JOB_LABEL: Record<string, string> = { salary: '급여 계산', content: '콘텐츠 뽑기', schedule: '일정 보기', client: '업체 보기', money: '돈 보기', notices: '보낼 안내 보기', help: '말로 시킬 수 있는 것', how: '하는 법 보기', 'doc-where': '서류 발급처 보기', news: '올해 달라진 것 보기', math: '셈', brief: '오늘 브리핑', calc: '세금 계산', design: '설계서 만들기', list: '고객 목록 보기', grants: '지원사업 맞춰 보기', week: '한 일 돌아보기', history: '업체 기록 보기', inbox: '받은 것 보기', goals: '맡긴 일 보기', perf: '성과 보기', reminders: '알려 달라고 한 일 보기', posted: '올린 글 보기', memory: '기억 보기', recall: '기록에서 찾기', met: '만난 업체 보기' }

type RunKind = 'salary' | 'content' | 'schedule' | 'client' | 'money' | 'notices' | 'help' | 'brief' | 'calc' | 'design' | 'list' | 'grants' | 'week' | 'history' | 'inbox' | 'now' | 'how' | 'doc-where' | 'news' | 'math' | 'goals' | 'perf' | 'reminders' | 'posted' | 'memory' | 'recall' | 'met'
const RUN_KINDS: readonly string[] = ['salary', 'content', 'schedule', 'client', 'money', 'notices', 'help', 'brief', 'calc', 'design', 'list', 'grants', 'week', 'history', 'inbox', 'now', 'how', 'doc-where', 'news', 'math', 'goals', 'perf', 'reminders', 'posted', 'memory', 'recall', 'met']

/** 이 계획이 실행할 일인가(판 · 이동이 아니라) */
export const runnable = (p: CommandPlan | null): p is Extract<CommandPlan, { kind: RunKind }> => !!p && RUN_KINDS.includes(p.kind)

/** 결과 한 장으로 끝나는 일(AI 로 이어서 설명하지 않는다) — 일정 · 업체 한 줄(사람 이름 · 전화가 들어 있다) */
export const cardOnly = (p: CommandPlan | null): boolean => !!p && (p.kind === 'goals' || p.kind === 'perf' || p.kind === 'posted' || p.kind === 'memory' || p.kind === 'recall' || p.kind === 'met' || p.kind === 'reminders' || p.kind === 'inbox' || p.kind === 'now' || p.kind === 'how' || p.kind === 'doc-where' || p.kind === 'news' || p.kind === 'math' || (p.kind === 'history' && !p.ask.digest) || (p.kind === 'week' && (p.ask.dayBack !== undefined || !!p.ask.day)) || p.kind === 'schedule' || p.kind === 'notices' || p.kind === 'help' || p.kind === 'brief' || (p.kind === 'client' && (p.ask.kind === 'info' || p.ask.kind === 'text')) || (p.kind === 'list' && (p.ask.key === 'count' || p.ask.key === 'deadline')))

export async function runCommand(plan: CommandPlan, env: RunEnv): Promise<CommandResult | null> {
  if (!runnable(plan)) return null
  // D-795 지금 — 작업판 줄을 읽는 일이라 자기 줄을 만들지 않는다
  if (plan.kind === 'now') {
    const [{ nowResult }, { jobsSnapshot }] = await Promise.all([import('./nowCommand'), import('../jobs/jobBus')])
    return nowResult(plan.ask, jobsSnapshot(), new Date())
  }
  const job = startJob({ label: plan.kind === 'content' ? `콘텐츠 뽑기 · ${plan.cmd.heard[0] ?? ''}` : plan.kind === 'client' || plan.kind === 'list' || plan.kind === 'grants' || plan.kind === 'week' || plan.kind === 'history' || plan.kind === 'inbox' || plan.kind === 'recall' || plan.kind === 'met' ? plan.ask.heard : plan.kind === 'design' ? plan.cmd.heard : JOB_LABEL[plan.kind], source: env.source ?? 'command', path: env.path, seenIf: env.seenIf, detail: plan.kind === 'content' ? '뜨는 주제 고르는 중' : plan.kind === 'salary' || plan.kind === 'calc' || plan.kind === 'design' ? '계산하는 중' : '찾는 중' })
  try {
    let result: CommandResult
    if (plan.kind === 'salary') {
      const { salaryCommand, runSalaryCommand } = await import('./salaryCommand')
      const cmd = salaryCommand(plan.text)
      result = cmd
        ? runSalaryCommand(cmd, env.today)
        : { kind: 'salary-ceo', ok: false, title: '얼마를 기준으로 계산할지 못 알아들었어요 — "대표 월급 800 · 세금 20% 안으로" 처럼 말해 주세요', heard: ['급여 계산'], rows: [], links: [{ label: '절세 설계 열기', path: '/tools/tax?m=plan' }], aiText: '' }
    } else if (plan.kind === 'calc') {
      // D-781 세금 계산기 자신의 식으로(가지급금 손실 · 퇴직소득세)
      const { runCalcCommand } = await import('./calcRun')
      result = runCalcCommand(plan.cmd, env.today)
    } else if (plan.kind === 'design') {
      // D-783 업체 화면 '상황별 한 장 설계서' 와 같은 함수로
      const record = (env.records ?? []).find((r) => r.id === plan.cmd.clientId)
      if (!record) result = { kind: 'design', ok: false, title: '그 업체 기록을 읽지 못했어요 — 고객 관리에서 열어 주세요', heard: [plan.cmd.heard], rows: [], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }
      else {
        const { runDesignCommand } = await import('./designRun')
        result = runDesignCommand(plan.cmd, record, env.today)
      }
    } else if (plan.kind === 'list') {
      // D-784 · D-785 고객 관리 '보기' · 카드 추천 띠 · 영업 보드와 같은 함수로
      const { runListAsk } = await import('./listRun')
      const journal = (plan.ask.key === 'care' || plan.ask.key === 'look' || plan.ask.key === 'near') && !env.blind ? await env.loadJournal().catch(() => null) : null
      const incomes = plan.ask.key === 'earn' ? (env.loadMoney ? await env.loadMoney().then((m) => m.incomes, () => null) : []) : []
      result = runListAsk(plan.ask, env.records ?? [], env.today, env.usable ?? (() => true), journal, incomes)
    } else if (plan.kind === 'week') {
      // D-791 AI 비서가 같이 보는 그 주 기록 칸과 같은 함수로
      const { runWeekAsk } = await import('./weekRun')
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      result = runWeekAsk(plan.ask, entries, env.records ?? [], env.today)
    } else if (plan.kind === 'met') {
      // D-966 업무 일기의 통화 · 미팅을 그 기간으로(업체 최근 기록과 같은 기록)
      const { metResult } = await import('./metCommand')
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      result = metResult(plan.ask, env.records ?? [], entries, env.today)
    } else if (plan.kind === 'recall') {
      // D-963 업무 일기 · 업체 메모 · 기억 창고(있는 계정만)에서 그 낱말이 든 줄만 — 새로 짓지 않는다
      const { recallResult } = await import('./recallCommand')
      const [entries, mems] = await Promise.all([env.loadJournal().catch(() => [] as JournalEntry[]), env.loadMemories ? env.loadMemories().catch(() => null) : Promise.resolve(null)])
      result = recallResult(plan.ask, env.records ?? [], entries, mems, env.today)
    } else if (plan.kind === 'history') {
      // D-793 업체 화면 › 업무 일기에 남긴 것 · 끝낸 할 일을 최근 것부터
      const record = (env.records ?? []).find((r) => r.id === plan.ask.clientId)
      if (!record) result = { kind: 'client-history', ok: false, title: '그 업체 기록을 읽지 못했어요 — 고객 관리에서 열어 주세요', heard: [plan.ask.heard], rows: [], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }
      else {
        const { runHistoryAsk } = await import('./historyRun')
        const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
        result = runHistoryAsk(plan.ask, record, entries, env.today)
      }
    } else if (plan.kind === 'inbox') {
      // D-794 오늘 화면 머리의 두 줄 — 첫 인사를 기다리는 상담 신청 · 고객이 올린 서류
      const { leadsResult, uploadsResult, alertsResult } = await import('./inboxCommand')
      if (plan.ask.what === 'alerts') {
        // D-809 머리줄 종과 같은 함수로 — 급한 경고(buildAllAlerts) · 첫 인사 전 상담 신청 · 올린 서류 · 안 본 끝난 작업
        const [{ buildAllAlerts }, { outboundNotices }, { jobsSnapshot, unseenFinished }] = await Promise.all([import('../clientOpsAlerts'), import('../outbound'), import('../jobs/jobBus')])
        const live = [...(env.records ?? [])]
        const waiting = env.loadUploads ? await env.loadUploads().catch(() => new Map<string, number>()) : new Map<string, number>()
        result = alertsResult({
          critical: buildAllAlerts(live, env.today).filter((x) => x.severity === 'critical'),
          hello: outboundNotices(live, env.today).filter((n) => n.kind === 'hello').length,
          uploads: [...waiting.values()].reduce((s, n) => s + n, 0),
          jobs: unseenFinished(jobsSnapshot()),
        })
      } else if (plan.ask.what === 'leads') {
        const { outboundNotices } = await import('../outbound')
        result = leadsResult(outboundNotices(env.records ?? [], env.today))
      } else {
        const waiting = env.loadUploads ? await env.loadUploads().catch(() => new Map<string, number>()) : new Map<string, number>()
        result = uploadsResult(waiting, (env.records ?? []).filter((r) => !r.archivedAt))
      }
    } else if (plan.kind === 'goals') {
      // D-909 맡긴 일 — 업무 일기의 맡긴 일 줄 + 그 화면 값 그대로(서류함 · 돈 탭 · 영업 단계 · 업무 탭)
      const { goalListResult } = await import('./goalRun')
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      result = goalListResult(entries, env.records ?? [], env.today)
    } else if (plan.kind === 'reminders') {
      // D-927 알려 달라고 한 일 — 업무 일기 할 일 + 이 기기 표시(remindAt)
      const [{ remindListResult }, { readRemindIds }] = await Promise.all([import('./remindRun'), import('../notify/remindAt')])
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      result = remindListResult(entries, readRemindIds(), env.records ?? [], env.today)
    } else if (plan.kind === 'memory') {
      const { memoryResult } = await import('./memoryAsk')
      // 못 읽었으면 '없어요' 가 아니라 '못 읽었어요'(독립 검토)
      const mems = env.loadMemories ? await env.loadMemories().catch(() => 'error' as const) : null
      result = mems === 'error' ? { kind: 'memory', ok: false, title: '기억 창고를 읽지 못했어요 — 잠시 뒤 다시 물어봐 주세요', heard: [plan.ask.heard], rows: [], links: [], aiText: '' } : memoryResult(plan.ask, mems, env.records ?? [], !!env.loadMemories)
    } else if (plan.kind === 'posted' && plan.ask.best) {
      const [{ bestPostResult }, { bestPosts }, { loadPostIndex }] = await Promise.all([import('./postedRun'), import('../marketing/postLeads'), import('../marketing/postIndexLoad')])
      const ix = await loadPostIndex(env.workspaceId).catch(() => null)
      result = bestPostResult(plan.ask, ix && bestPosts(env.records ?? [], ix), (env.records ?? []).some((r) => !!r.sales?.postCode))
    } else if (plan.kind === 'posted') {
      // D-953 올린 글 — 스레드 · 릴스 글 보관함의 [올렸어요] 표시 그대로(마케팅 첫 화면 '이번 주 n편' 과 같은 기록 · 한쪽을 못 읽어도 다른 쪽으로)
      const [{ postedResult, postedItems }, { listThreadPosts }, { listShortPosts }] = await Promise.all([import('./postedRun'), import('../marketing/threads'), import('../marketing/shorts')])
      const [th, sh] = await Promise.all([listThreadPosts(env.workspaceId).catch(() => null), listShortPosts(env.workspaceId).catch(() => null)])
      result = postedResult(plan.ask, th === null && sh === null ? null : postedItems(th ?? [], sh ?? []), env.today)
    } else if (plan.kind === 'perf') {
      // D-912 성과 한 장 — 매출 · 비용 화면의 달 요약(받은 매출) · 계약 칸 · 할 일 · 업무 일기 · 서류함 기록 그대로
      const [{ perfResult }, { monthSummary, DEFAULT_SETTINGS }] = await Promise.all([import('./perfRun'), import('../finance/financeCore')])
      const m = env.loadMoney ? await env.loadMoney().catch(() => null) : null
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      const moneyInput = { records: env.records ?? [], subscriptions: m?.subscriptions ?? [], expenses: m?.expenses ?? [], settings: m?.settings ?? DEFAULT_SETTINGS, incomes: m?.incomes ?? [] }
      result = perfResult(plan.ask, { records: env.records ?? [], journal: entries, receivedOf: m ? (ym) => monthSummary(moneyInput, ym, env.today).revenue.received : null }, env.today)
    } else if (plan.kind === 'math') {
      // D-827 간단한 셈 — 퍼센트 · 부가세 10% · 네 가지 셈(세금 계산기와는 다른 것)
      const { mathResult } = await import('./mathCommand')
      result = mathResult(plan.cmd)
    } else if (plan.kind === 'doc-where') {
      // D-825 서류 발급처 — 서류 요청 문구 · 신청 서류가 쓰는 발급처 표 그대로(새 사실을 짓지 않는다)
      const { docWhereResult } = await import('./docWhereRun')
      result = docWhereResult(plan.ask.keys)
    } else if (plan.kind === 'news') {
      // D-1079 올해 달라진 것 — 공식 문서로 확인한 표 그대로(AI 로 넘기지 않는다 — 지난해 숫자로 답하던 물음)
      const { newsResult } = await import('./newsRun')
      result = newsResult(plan.ask, env.today, plan.ask.clientId ? ((env.records ?? []).find((c) => c.id === plan.ask.clientId) ?? null) : null, env.sender ?? '')
    } else if (plan.kind === 'how') {
      // D-822 하는 법 — 기능 안내 글(functionGuide) 그대로 한 장(새 글을 짓지 않는다) · 말로 하는 길이 있으면 같이
      const [{ FUNCTION_GUIDES }, { menuGuide }, { guideResult }] = await Promise.all([import('../../content/functionGuide'), import('../../content/menuGuide'), import('./guideCommand')])
      const label = FUNCTION_GUIDES[plan.ask.key]?.label ?? plan.ask.label ?? plan.ask.heard
      const base = guideResult({ key: plan.ask.key, label, path: plan.ask.path }, menuGuide(plan.ask.key, { basic: plan.basic }))
      result = { ...base, heard: [plan.ask.heard], ...(plan.ask.says ? { says: plan.ask.says } : {}) }
    } else if (plan.kind === 'grants') {
      // D-787 지원사업 화면 · 고객 카드와 같은 판정(grantIndex)
      const { runGrantsAsk } = await import('./grantsRun')
      const notices = env.loadGrants ? await env.loadGrants().catch(() => [] as GrantNotice[]) : []
      result = runGrantsAsk(plan.ask, env.records ?? [], notices, env.today)
    } else if (plan.kind === 'content') {
      const { liveContentDeps } = await import('./contentDraft')
      result = await runContentCommand(plan.cmd, liveContentDeps(env.workspaceId, env.today))
    } else if (plan.kind === 'client') {
      const record = (env.records ?? []).find((r) => r.id === plan.ask.clientId)
      const { clientInfoResult, clientVerdictResult } = await import('./clientCommand')
      if (!record) result = { kind: 'client-info', ok: false, title: '그 업체 기록을 읽지 못했어요 — 고객 관리에서 열어 주세요', heard: [plan.ask.heard], rows: [], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }
      else if (plan.ask.kind === 'info') result = clientInfoResult(plan.ask, record, env.today)
      else if (plan.ask.kind === 'text') {
        // D-773 보낼 문구 — 보낼 안내 판과 같은 글(그 업체 것만)
        const [{ clientTextResult }, { againNoticeNow, outboundNotices, NOTICE_KIND_WORD }] = await Promise.all([import('./clientCommand'), import('../outbound')])
        const journal = env.blind ? null : await env.loadJournal().catch(() => null)
        const list = outboundNotices([record], env.today, env.sender ?? '', env.records ?? [record], journal, env.bank ?? '')
        // D-1026 '다시 연락 문구 줘' 는 아직 그럴 때가 아니어도 준다(계약 전 업체)
        const again = plan.ask.kinds.includes('again') && !list.some((n) => n.kind === 'again') ? againNoticeNow(record, env.today, env.sender ?? '', journal) : null
        result = clientTextResult(plan.ask, record, again ? [...list, again] : list, NOTICE_KIND_WORD, env.today)
      } else {
        const { buildInsights, cardRecoChips } = await import('../clientInsights')
        const usable = env.usable ?? (() => true)
        // D-971 이미 진단서를 뽑은 업체면 지금 상태 한 줄 — 오늘 '먼저 제안할 것' 과 같은 함수 · 같은 칩. 일기를 못 읽으면 줄을 붙이지 않는다(틀린 상태를 말하지 않게)
        let pitch = ''
        // D-989 마지막으로 남긴 반응(진단서 · 맞는 공고 안내) — 업체 화면과 같은 기록(pitchReplyHistory) · 들은 말은 싣지 않는다(이 한 장은 AI 에도 간다) · 팀장 화면 보기에서는 0
        let lastReply = ''
        let replySaid = false
        if (!plan.ask.modules.length) {
          const entries = await env.loadJournal().catch(() => null)
          if (entries) {
            const { pitchStateOf, pitchReplyHistory, pitchReplyShort, nowOfChips, soonOfChips } = await import('../pitchState')
            if (record.diagnosisGiven?.length) {
              const chips = cardRecoChips(record, env.today, 0, usable)
              // D-1002 오늘 줄과 같은 곧 넘는 문턱(칩의 soon) — 한 장 안에서 '새로 제안할 것 없음' 과 '곧 넘는 문턱' 이 엇갈리지 않게
              pitch = pitchStateOf(record, chips, entries, env.today, { blind: env.blind, soon: soonOfChips(chips), now: nowOfChips(chips) }).text
            }
            if (!env.blind) {
              const last = pitchReplyHistory(entries, record.id)[0]
              lastReply = pitchReplyShort(last, env.today)
              replySaid = !!last?.said
            }
          }
        }
        result = clientVerdictResult(plan.ask, record, buildInsights(record, env.today, [], usable), pitch, lastReply, replySaid)
      }
    } else if (plan.kind === 'money') {
      const [{ moneyResult }, { monthSummary, DEFAULT_SETTINGS }] = await Promise.all([import('./askCommand'), import('../finance/financeCore')])
      const m = env.loadMoney ? await env.loadMoney().catch(() => null) : null
      if (plan.ask.focus === 'subs') {
        // D-792 정기 결제 목록 — 매출 · 비용 화면의 정기 결제와 같은 목록
        const { subsResult } = await import('./subsRun')
        result = m ? subsResult(m.subscriptions, m.settings, env.today) : { kind: 'money', ok: false, title: '정기 결제 기록을 읽지 못했어요 — 매출 · 비용 화면에서 봐 주세요', heard: ['정기 결제'], rows: [], links: [{ label: '매출 · 비용 열기', path: '/money' }], aiText: '' }
        if (result.ok) job.done({ detail: result.title.slice(0, 60) })
        else job.fail(result.title)
        return result
      }
      if (plan.ask.focus === 'invoice') {
        // D-1029 세금계산서 발행할 것 — 매출 · 비용 화면의 창과 같은 목록
        const { invoiceResult } = await import('./invoiceRun')
        result = invoiceResult(m ? env.records ?? [] : null, m?.settings.invoice, env.today)
        if (result.ok) job.done({ detail: result.title.slice(0, 60) })
        else job.fail(result.title)
        return result
      }
      const moneyInput = { records: env.records ?? [], subscriptions: m?.subscriptions ?? [], expenses: m?.expenses ?? [], settings: m?.settings ?? DEFAULT_SETTINGS, incomes: m?.incomes ?? [] }
      if (plan.ask.best) {
        // D-868 가장 많이 번 · 쓴 달 — 그 해 달마다의 달 요약(매출 · 비용 화면과 같은 함수)을 줄 세우기만(올해는 이번 달까지)
        const { bestMonthResult } = await import('./moneyCompare')
        const b = plan.ask.best
        const upTo = b.year === Number(env.today.slice(0, 4)) ? Number(env.today.slice(5, 7)) : 12
        const months = Array.from({ length: upTo }, (_, i) => {
          const x = monthSummary(moneyInput, `${b.year}-${String(i + 1).padStart(2, '0')}`, env.today)
          return { received: x.revenue.received, spent: x.costSoFar, net: x.netSoFar }
        })
        result = bestMonthResult(b, months, env.today)
      } else if (plan.ask.compare) {
        // D-865 견주어 묻기 — 두 기간의 달 요약(매출 · 비용 화면과 같은 함수)을 나란히(새 계산 0 · 해는 같은 달까지 더한다)
        const [{ compareResult, compareSpendResult, monthsOf }, { costInMonth }] = await Promise.all([import('./moneyCompare'), import('../finance/financeCore')])
        const cmp = plan.ask.compare
        const upTo = cmp.b.kind === 'year' && cmp.b.key === env.today.slice(0, 4) ? Number(env.today.slice(5, 7)) : 12
        if (cmp.spend) {
          const linesOf = (yms: string[]) => yms.flatMap((ym) => costInMonth(moneyInput, ym).lines).filter((l) => l.date <= env.today)
          result = compareSpendResult(cmp, linesOf(monthsOf(cmp.a, upTo)), linesOf(monthsOf(cmp.b, upTo)), env.today, upTo)
        } else {
          const totalsOf = (yms: string[]) => {
            const ms = yms.map((ym) => monthSummary(moneyInput, ym, env.today))
            const received = ms.reduce((s, x) => s + x.revenue.received, 0)
            const spent = ms.reduce((s, x) => s + x.costSoFar, 0)
            return { received, spent, net: received - spent }
          }
          result = compareResult(cmp, totalsOf(monthsOf(cmp.a, upTo)), totalsOf(monthsOf(cmp.b, upTo)), env.today, upTo)
        }
      } else if (plan.ask.top) {
        // D-865 가장 많이 쓴 곳 — 그 기간의 줄(costInMonth lines)을 갈래별로 더해 큰 순서로(갈래 이름은 매출 · 비용 화면의 표)
        const [{ topSpendResult, monthsOf }, { costInMonth, COST_CATEGORY_LABEL }] = await Promise.all([import('./moneyCompare'), import('../finance/financeCore')])
        const tp = plan.ask.top
        const upTo = tp.period.kind === 'year' && tp.period.key === env.today.slice(0, 4) ? Number(env.today.slice(5, 7)) : 12
        result = topSpendResult(tp, monthsOf(tp.period, upTo).flatMap((ym) => costInMonth(moneyInput, ym).lines).filter((l) => l.date <= env.today), (c) => COST_CATEGORY_LABEL[c])
      } else if (plan.ask.spend) {
        // D-845 쓴 돈을 기간 · 갈래로 — 매출 · 비용 화면의 줄(costInMonth lines)을 그 기간의 달마다 모아 걸러 더한다(새 계산 0)
        const [{ spendResult }, { costInMonth }] = await Promise.all([import('./askCommand'), import('../finance/financeCore')])
        const sp = plan.ask.spend
        const yms: string[] = []
        for (let [yy, mm] = sp.from.slice(0, 7).split('-').map(Number); `${yy}-${String(mm).padStart(2, '0')}` <= sp.to.slice(0, 7) && yms.length < 24; mm === 12 ? ((yy += 1), (mm = 1)) : (mm += 1)) yms.push(`${yy}-${String(mm).padStart(2, '0')}`)
        result = spendResult(sp, yms.flatMap((ym) => costInMonth(moneyInput, ym).lines), env.today)
      } else if (plan.ask.income) {
        // D-872 짧은 기간의 들어온 · 들어올 돈 — 매출 · 비용 화면의 매출 줄(revenueInMonth lines)을 그 기간의 달마다 모아 거른다(새 계산 0)
        const [{ incomeResult }, { revenueInMonth }] = await Promise.all([import('./askCommand'), import('../finance/financeCore')])
        const inc = plan.ask.income
        // 기간에 걸친 달마다(이름으로 물은 올해 · 작년은 열두 달 — D-881)
        const yms: string[] = []
        for (let [yy, mm] = inc.from.slice(0, 7).split('-').map(Number); `${yy}-${String(mm).padStart(2, '0')}` <= inc.to.slice(0, 7) && yms.length < 24; mm === 12 ? ((yy += 1), (mm = 1)) : (mm += 1)) yms.push(`${yy}-${String(mm).padStart(2, '0')}`)
        result = incomeResult(inc, yms.flatMap((ym) => revenueInMonth(moneyInput.records, ym, env.today, moneyInput.incomes).lines))
      } else if (plan.ask.months) {
        // D-871 분기 · 반기 — 그 기간 달들의 달 요약을 더한 한 장(한 해 한 장과 같은 함수)
        const { moneyYearResult } = await import('./askCommand')
        result = moneyYearResult(plan.ask, plan.ask.months.map((ym) => monthSummary(moneyInput, ym, env.today)), env.today)
      } else if (plan.ask.year) {
        // D-832 한 해 — 그 해 열두 달의 달 요약을 더한 한 장(매출 · 비용 화면과 같은 함수)
        const { moneyYearResult } = await import('./askCommand')
        const y = plan.ask.year
        result = moneyYearResult(plan.ask, Array.from({ length: 12 }, (_, i) => monthSummary(moneyInput, `${y}-${String(i + 1).padStart(2, '0')}`, env.today)), env.today)
      } else {
        result = moneyResult(plan.ask, monthSummary(moneyInput, plan.ask.ym, env.today))
      }
      if (!m) result = { ...result, notes: [...(result.notes ?? []), '정기 결제 · 쓴 돈 기록은 읽지 못해 계약 수금만 셌어요'] }
    } else if (plan.kind === 'notices') {
      const [{ noticeResult }, { outboundNotices, NOTICE_KIND_WORD }] = await Promise.all([import('./askCommand'), import('../outbound')])
      const journal = env.blind ? null : await env.loadJournal().catch(() => null)
      result = noticeResult(outboundNotices(env.records ?? [], env.today, '', env.records ?? [], journal), NOTICE_KIND_WORD)
    } else if (plan.kind === 'brief') {
      // D-772 오늘 화면 여러 칸(할 일 · 약속 · 보낼 안내 · 지난 돈)을 한 장으로 — 그 화면들이 쓰는 함수 그대로
      //   D-906 재료는 아침 알림과 한 함수(briefInputOf)
      const [{ briefResult }, { briefInputOf }] = await Promise.all([import('./askCommand'), import('./briefInput')])
      const read = await env.loadJournal().catch(() => null)
      const entries = read ?? []
      const invoice = env.records?.length ? await import('../finance/financeStore').then((m) => m.loadSettings(env.workspaceId)).then((x) => x.invoice).catch(() => undefined) : undefined
      const brief = briefInputOf(env.today, entries, env.records ?? [], env.clients, env.blind ? null : read, invoice)
      if (plan.wrap) {
        // D-866 하루 마무리 — 오늘 한 것은 한 일 돌아보기(D-801 · weekSection)와 같은 줄에서 끝낸 할 일 · 남긴 기록만(아직 안 끝낸 할 일은 '남은 것' 쪽)
        const [{ wrapResult }, { weekSection }, { dayDealRows, dayDeals }] = await Promise.all([import('./askCommand'), import('../assistant/turn'), import('./dayDeals')])
        const rows = ((weekSection(entries, env.records ?? [], env.today, '오늘 한 일', { from: env.today, to: env.today, label: '오늘' })?.rows ?? []) as Record<string, string>[]).filter((r) => r.상태 === '끝냄' || r.상태 === '')
        const last = rows[rows.length - 1]
        const t = new Date(`${env.today}T00:00:00Z`)
        t.setUTCDate(t.getUTCDate() + 1)
        result = wrapResult({ ...brief, did: { total: rows.length, finished: rows.filter((r) => r.상태 === '끝냄').length, latest: last ? `${last.업체 && !last.내용.includes(last.업체) ? `${last.업체} · ` : ''}${last.내용}` : '' }, deals: dayDealRows(dayDeals(env.records ?? [], env.today, env.today, env.today), '오늘'), tomorrow: t.toISOString().slice(0, 10), nowMin: minutesNow(nowDate()) })
      } else result = briefResult(brief)
    } else if (plan.kind === 'help') {
      const { helpResult } = await import('./askCommand')
      result = helpResult(plan.basic, (env.records ?? []).find((r) => !r.archivedAt)?.companyName ?? '')
    } else if (plan.query.prep) {
      // D-867 그날 준비 — 일정 · 업체 한 줄(서류 · 돈) · 보낼 안내 판이 쓰는 값을 한 장에(새 계산 없음)
      const [{ prepResult }, { outboundNotices }] = await Promise.all([import('./prepRun'), import('../outbound')])
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      result = prepResult(plan.query, entries, env.records ?? [], outboundNotices(env.records ?? [], env.today), env.today)
    } else {
      const entries = await env.loadJournal().catch(() => [] as JournalEntry[])
      // D-886 중요 표시를 물었을 때만 표시 창고를 읽는다(할 일 창 · 달력과 같은 창고)
      const marks = plan.query.mark ? (await import('../todoMarks')).readMarks() : {}
      result = scheduleAnswer(plan.query, entries, env.clients, env.today, marks)
    }
    if (result.ok) job.done({ detail: result.title.slice(0, 60) })
    else job.fail(result.title)
    return result
  } catch (e) {
    job.fail('하지 못했어요 — 다시 시켜 주세요')
    throw e
  }
}

/** D-787 지원사업 공고 읽기 — 지원사업 화면(useGrantNotices)과 같은 목록: 직접 넣은 공고 + 받아 온 공고(같은 9시 칸이면 저장된 것) */
export async function loadGrantNotices(workspaceId: string | null): Promise<GrantNotice[]> {
  const [{ listNotices }, feed] = await Promise.all([import('../grants/grantStore'), import('../grants/grantFeed')])
  const manual = await listNotices(workspaceId).catch(() => [] as GrantNotice[])
  await feed.ensureFeed().catch(() => undefined)
  return feed.mergeNotices(manual, feed.feedSnapshot().notices)
}

/** D-794 고객이 올리고 아직 안 넣은 파일 수 — 오늘 '받은 서류' 가 읽는 그 서버 값(로컬 모드 · 0031 전이면 빈 목록) */
export async function loadUploadWaiting(workspaceId: string | null): Promise<Map<string, number>> {
  const { loadUploadInbox } = await import('../uploadLink')
  return loadUploadInbox(workspaceId)
}
