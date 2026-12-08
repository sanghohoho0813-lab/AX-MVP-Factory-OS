/**
 * D-761 명령 길잡이 — 말(음성) · 글 한 마디 → 어떤 일을 시키는지(가볍게 · 규칙만).
 *
 * 대표(2026-12-08): "음성 하나로 OS 안에서 할 수 있는 모든 것이 컨트롤되게 — 콘텐츠 몇 개 뽑아 줘, 급여 계산해 줘 하면 알아서 모듈을 돌려 결과를."
 * 어디서 말해도(오늘 대화창 · AI 비서 · 오른쪽 대화 판 · 찾기) 이 함수 하나가 정한다. 순서:
 *   1 할 일 넣기(todoCommand) · 1′ 할 일 끝내기 · 미루기(todoEdit — D-764) · 1″ 업체 등록(D-765)  2 급여 계산  3 절세 설계(현금 · 증여 · 상속 · 가지급금 · 퇴직)  4 콘텐츠 뽑기 · 1주일치
 *   5 일정 묻기  6 업체 화면 열기(○○ 서류함 열어 줘)  7 세금 계산기 열기  → 없으면 null(화면 이름 열기 · AI 에게 묻기는 부르는 쪽이)
 * 무거운 계산(모듈)은 runCommand(runner.ts)가 그때 불러온다 — 이 파일은 첫 화면을 무겁게 하지 않는다.
 * 새 기능을 만들면 여기에 말로 시키는 길을 같이 둔다(CLAUDE.md '최종 목표').
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { todoCommand, type TodoCommandItem } from '../homeAsk/todoCommand'
import { todoEditCommand, type TodoEditCommand } from '../homeAsk/todoEdit'
import { contentCommand, type ContentCommand } from './contentCommand'
import { scheduleQuery, type ScheduleQuery } from './scheduleCommand'
import { normalizeSpoken } from './spoken'
import { registerCommand, registerPath } from './registerCommand'

export type CommandPlan =
  | { kind: 'todo'; items: TodoCommandItem[] }
  /** D-764 할 일 끝내기 · 미루기 · 옮기기 */
  | { kind: 'todo-edit'; cmd: TodoEditCommand }
  | { kind: 'salary'; text: string }
  | { kind: 'content'; cmd: ContentCommand }
  | { kind: 'schedule'; query: ScheduleQuery }
  | { kind: 'open'; path: string; label: string; heard: string; /** 열고 나서 알림 한 줄(없으면 '○○ 화면을 열었어요') */ toast?: string }

export interface PlanContext {
  today: string
  clients: readonly NamedClient[]
  aliases?: Readonly<Record<string, string>>
  /** 고객 계정(기본 OS 만 · D-563) — 전문 모듈(급여 계산 · 절세 설계 · 세금 계산기)로 가는 길은 열지 않는다 */
  basic?: boolean
}

/** 전문 모듈로 가는 일인가(고객 계정에는 닫힌 곳) */
const isProModule = (p: CommandPlan): boolean => p.kind === 'salary' || (p.kind === 'open' && p.path.startsWith('/tools/'))

const PAY = /(급여|월급|연봉|보수|실수령|인건비|봉급)/
const PAY_DO = /(계산|얼마|맞춰|맞추|최적|적정|세금|실수령|세후|%|퍼센트|프로|부담|떼|공제|줄이|줄여|낮춰|낮추|뽑아|구해|원하|정해|짜\s*줘)/
const OPEN = /(열어|열기|켜\s*줘|가\s*줘|가자|이동|보여\s*줘|띄워|화면)/
const TAX_GOAL = /(가지급금|증여|물려|승계|상속|자사주|이익\s*소각|퇴직금|현금\s*(?:가져|빼|인출|마련)|배당)/
const TAX_DO = /(계산|얼마|최적|줄이|줄여|아끼|절세|방법|어떻게\s*하면|설계|짜\s*줘|정리|비교|가져오|가져가|빼려|물려주|넘기|넘겨)/

/** 업체 상세 탭 — '서류함' → docs */
const CLIENT_TABS: readonly [RegExp, string, string][] = [
  [/서류/, 'docs', '서류함'],
  [/맞춤\s*추천|추천|판정|제안/, 'smart', '맞춤 추천'],
  [/업무\s*일기|일지|메모/, 'journal', '업무 일기'],
  [/할\s*일|업무|일정|진행/, 'work', '업무'],
  [/수수료|돈|입금|계약금|청구/, 'fees', '돈'],
  [/고객\s*(?:화면|플랫폼)|포털/, 'portal', '고객 화면'],
]

/** 세금 계산기 이름 → 번호(세금 계산기 화면 ?c=) — 계산식은 건드리지 않고 여는 것만 */
const CALC_WORDS: readonly [string, RegExp, string][] = [
  ['t7', /특정\s*법인/, '특정법인 증여의제 계산기'],
  ['t8', /증자|감자/, '불균등 증자 · 감자 계산기'],
  ['t1', /가지급금/, '가지급금 손실계산기'],
  ['t4', /상속/, '상속세 계산기'],
  ['t3', /비상장|주식\s*가치|가치\s*평가/, '비상장주식 가치평가'],
  ['t5', /양수도|지분\s*증여|증여세/, '주식양수도 · 증여세 비교 계산기'],
  ['t6', /퇴직/, '퇴직급여 계산'],
  ['t2', /급여|월급|연봉/, '대표이사 급여 최적화 계산기'],
  ['t9', /양도|종합\s*소득|소득세/, '소득세 계산기'],
]

export function planCommand(raw: string, ctx: PlanContext): CommandPlan | null {
  const plan = planAll(raw, ctx)
  return plan && ctx.basic && isProModule(plan) ? null : plan
}

function planAll(raw: string, ctx: PlanContext): CommandPlan | null {
  const text = normalizeSpoken(raw)
  if (text.length < 2) return null
  // 1 할 일 넣기
  const todos = todoCommand(text, ctx.today, ctx.clients, ctx.aliases ?? {})
  if (todos) return { kind: 'todo', items: todos }
  // 1′ 할 일 끝내기 · 미루기(D-764) — '○○ 끝났어' · '○○ 내일로 미뤄 줘'
  const edit = todoEditCommand(text, ctx.today, ctx.clients, ctx.aliases ?? {})
  if (edit) return { kind: 'todo-edit', cmd: edit }
  // 1″ 업체 등록(D-765) — 등록 창이 이름 · 대표 · 전화가 채워진 채로 · 이미 있는 이름이면 그 업체 화면
  const reg = registerCommand(text, ctx.clients, ctx.aliases ?? {})
  if (reg) {
    if (reg.existingId) {
      const name = ctx.clients.find((c) => c.id === reg.existingId)?.companyName ?? reg.name
      return { kind: 'open', path: `/ops/clients/${encodeURIComponent(reg.existingId)}`, label: name, heard: `이미 있는 업체 — ${name} 열기`, toast: `${name} — 이미 있는 업체라 그 화면을 열었어요` }
    }
    const filled = [reg.name && '이름', reg.ceo && '대표', reg.phone && '전화', reg.bizNo && '사업자번호'].filter(Boolean).join(' · ')
    return { kind: 'open', path: registerPath(reg), label: '새 업체 등록', heard: `새 업체 등록${reg.name ? ` — ${reg.name}` : ''}`, toast: filled ? `새 업체 등록 창에 ${filled} 칸을 채웠어요 — 확인하고 [등록하고 열기]` : '새 업체 등록 창을 열었어요' }
  }
  const ids = findClients(text, ctx.clients, ctx.aliases ?? {})
  const clientId = ids.length === 1 ? ids[0] : ''
  const wantsOpen = OPEN.test(text) && text.length <= 50
  // 7′ '급여 계산기 열어 줘' 처럼 계산기를 열라는 말은 계산보다 먼저
  if (wantsOpen && /계산기/.test(text)) {
    const c = CALC_WORDS.find(([, re]) => re.test(text))
    if (c) return { kind: 'open', path: `/tools/tax?m=calc&c=${c[0]}${clientId ? `&client=${encodeURIComponent(clientId)}` : ''}`, label: c[2], heard: `${c[2]} 열기` }
  }
  // 2 급여 계산
  if (PAY.test(text) && PAY_DO.test(text) && !(wantsOpen && !/(얼마|계산해|맞춰|%|퍼센트|프로)/.test(text))) return { kind: 'salary', text }
  // 3 절세 설계 — 업체 숫자가 필요한 목표는 절세 설계 화면에서(그 업체로 · 목표 글 그대로)
  if (TAX_GOAL.test(text) && TAX_DO.test(text) && !/계산기/.test(text)) {
    const path = `/tools/tax?m=plan&goal=${encodeURIComponent(text.slice(0, 120))}${clientId ? `&client=${encodeURIComponent(clientId)}` : ''}`
    return { kind: 'open', path, label: '절세 설계', heard: '절세 설계 — 말한 목표 그대로' }
  }
  // 4 콘텐츠
  const content = contentCommand(text)
  if (content) return { kind: 'content', cmd: content }
  // 5 일정 묻기
  const sch = scheduleQuery(text, ctx.today)
  if (sch) return { kind: 'schedule', query: sch }
  // 6 업체 화면 열기
  if (clientId && (wantsOpen || /(서류함|맞춤\s*추천|업무\s*일기)\s*(?:좀)?\s*$/.test(text))) {
    const tab = CLIENT_TABS.find(([re]) => re.test(text))
    const name = ctx.clients.find((c) => c.id === clientId)?.companyName ?? '업체'
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(clientId)}${tab ? `?tab=${tab[1]}` : ''}`, label: `${name}${tab ? ` · ${tab[2]}` : ''}`, heard: `${name}${tab ? ` ${tab[2]}` : ''} 열기` }
  }
  // 7 세금 계산기 열기
  if (/계산기/.test(text) && (wantsOpen || /(써|쓸래|돌려)/.test(text))) {
    const c = CALC_WORDS.find(([, re]) => re.test(text))
    if (c) return { kind: 'open', path: `/tools/tax?m=calc&c=${c[0]}${clientId ? `&client=${encodeURIComponent(clientId)}` : ''}`, label: c[2], heard: `${c[2]} 열기` }
  }
  return null
}

/** 화면에 보일 '알아들은 것' 한 줄 */
export function planHeard(p: CommandPlan): string {
  if (p.kind === 'todo') return `할 일 ${p.items.length}개 넣기`
  if (p.kind === 'todo-edit') return p.cmd.heard
  if (p.kind === 'salary') return '급여 계산'
  if (p.kind === 'content') return p.cmd.heard.join(' · ')
  if (p.kind === 'schedule') return `${p.query.label} 일정`
  return p.heard
}
