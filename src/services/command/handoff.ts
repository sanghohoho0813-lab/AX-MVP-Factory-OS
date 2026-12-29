/**
 * D-761 오른쪽 대화 판 · 모듈 대화창에서 말한 명령 — 어디서 말해도 같은 길로.
 *   화면 열기(업체 · 계산기 · 절세 설계)는 바로 그 화면으로, 일 시키기(할 일 넣기 · 끝내기 · 미루기 · 급여 · 콘텐츠 · 일정)는 AI 비서가 이어서(결과 한 장 + 설명).
 * 그 화면의 대화창이 원래 잘 답하는 것(세금 계산기 대화창의 급여 · 마케팅 화면의 글 쓰기)은 가로채지 않는다(skipTax · skipContent).
 */
import type { UndoNoun } from './lastUndo'
import type { ScreenHit } from '../../content/screenSearch'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { openCommandTarget } from '../homeAsk/homeOpen'
import { guideSubject } from './guideCommand'
import { NAV_DONE, type NavAct } from './navCommand'
import { followUp, type LastSay } from './followUp'
import { planCommand, planHeard } from './router'
import type { SettingCommand } from './writeCommand'
import { handKakao } from '../kakaoHand'

export interface Handoff {
  path: string
  /** 알림 한 줄 */
  toast: string
  /** 찾기 창 맨 위 '바로 하기' 줄 이름 */
  label: string
  /** D-802 화면 손짓(뒤로 · 새로 고침 · 맨 위로 …) — 있으면 path 대신 이것을 한다(lib/navAct followHandoff) */
  nav?: NavAct
  /** D-815 설정 말 — 그 자리에서 바꾼다(components/home/useFollowHandoff) */
  setting?: SettingCommand
  /** D-815 '방금 거 취소해 줘' — 그 자리에서 되돌린다 */
  undo?: true
  /** D-849 무엇을 되돌리라고 했는지('할 일 · 메모 · 비용 · 매출') — 방금 한 일이 다른 종류면 되돌리지 않는다 */
  undoNoun?: UndoNoun
  /** D-869 넘긴 말(이어받아 고친 온전한 말) — 따라간 뒤 앞 말로 기억해 둔다(다음 '내일은? · 아니 릴스' 가 이어받게) */
  said?: string
}

export function commandHandoff(
  text: string,
  today: string,
  opts: {
    allowAssistant: boolean
    /** 세금 계산기 대화창 — 급여 · 절세 설계 · 세금 계산기로 가는 말은 그 대화창이 답한다(가로채지 않음) */
    skipTax?: boolean
    skipContent?: boolean
    /** D-822 모듈 · 작업 대화창 — 하는 법을 묻는 말('서류는 어떻게 올려')은 그 대화창이 그 모듈 이야기로 답한다(사용법 안내로 데려가지 않음) */
    skipHow?: boolean
    /** 그 화면의 대화창이 업체 판정 줄을 스스로 붙인다(업체 화면 AI 도우미 · 모듈 대화창 — D-618 · D-745) — 판정 물음은 가로채지 않는다 */
    skipVerdict?: boolean
    clients?: readonly NamedClient[]
    /** 고객 계정(기본 OS 만) — 전문 모듈로 가는 길은 열지 않는다 */
    basic?: boolean
    /**
     * D-782 그 화면이 보고 있는 업체(업체 화면의 AI 도우미 · 업체를 고른 모듈 대화창) — 이름을 말하지 않아도 그 업체 일로.
     * 바꾸는 말(수금 처리 · 영업 단계 · 정보 고치기 · 메모)과 화면 열기만 넘긴다 — 묻는 말은 그 대화창이 그 업체 자료로 답한다.
     */
    focusClientId?: string
    /** D-829 AI 비서로 넘길 수 없는 계정에서 — 일 시키기 · 묻기(결과 한 장)를 오늘 대화창으로 넘긴다(/?ask=) */
    toToday?: boolean
    /** 화면 이름 찾기(찾기 창과 같은 표 · 이 계정에 보이는 화면만) — 있으면 '일정 열어 줘' 도 그 화면으로 */
    search?: (q: string) => readonly ScreenHit[]
    /** D-869 앞에 넘긴 말(10분 안 · followUp.lastSaid) — 있으면 '내일은? · 주소는? · 아니 다움에너지' 를 이어받아 온전한 말로 고쳐 읽는다(묻는 말 · 여는 말만) */
    last?: LastSay | null
    now?: number
  },
): Handoff | null {
  const raw = String(text ?? '').trim()
  const clients = opts.clients ?? []
  // D-869 이어 묻기 · 고쳐 말하기 — 오늘 대화창 · AI 비서와 같은 함수로(따로 만들지 않는다)
  const finds = opts.search ? (said: string) => !!openCommandTarget(said, (q) => opts.search!(q).filter((h) => !h.path.startsWith('/guide?'))) : undefined
  const follow = opts.last && raw.length >= 2 ? followUp(raw, opts.last, opts.now ?? Date.now(), { today, clients, basic: opts.basic, ...(finds ? { opensScreen: finds, findsScreen: finds } : {}) }) : null
  // D-903 가리키는 말로 이어받은 쓰는 일(confirm)은 넘기지 않는다 — 받는 대화창이 그 말을 다시 읽으면 한 번 누르는 판 없이 바로 하게 된다
  const t = follow && !follow.confirm ? follow.text : raw
  if (t.length < 4) return null
  const focus = opts.focusClientId && findClients(t, clients).length === 0 ? clients.find((c) => c.id === opts.focusClientId) : undefined
  const plan = planCommand(t, { today, clients, basic: opts.basic, focusClientId: focus?.id })
  if (!plan) {
    // D-790 화면 쓰는 법을 묻는 말 — 사용법 안내의 그 메뉴 글로(업체 이름이 있는 말 · 맞는 화면이 없는 말은 그 대화창이 답한다)
    const subject = opts.search && findClients(t, clients).length === 0 ? guideSubject(t) : null
    const guide = subject ? opts.search!(subject).find((h) => h.kind === 'screen' && !h.path.startsWith('/guide') && !h.key.startsWith('extra:')) : undefined
    if (guide) return { path: `/guide?m=${encodeURIComponent(guide.key)}`, toast: `${guide.label} 쓰는 법 — 사용법 안내를 열었어요`, label: `${guide.label} 쓰는 법 보기` }
    const hit = opts.search ? openCommandTarget(t, (q) => opts.search!(q).filter((h) => !h.path.startsWith('/guide?'))) : null
    return hit ? { path: hit.path, toast: `${hit.label} 화면을 열었어요`, label: `${hit.label} 열기`, said: t } : null
  }
  if (opts.skipTax && (plan.kind === 'salary' || plan.kind === 'calc' || (plan.kind === 'open' && plan.path.startsWith('/tools/tax')))) return null
  // D-1031 카톡 대화 — 골라 적는 창이 있는 화면으로 들고 간다(업체를 알면 그 업체 화면 · 모르면 오늘)
  if (plan.kind === 'kakao') {
    handKakao(plan.text)
    // 보고 있는 업체가 있으면 그 업체로 — 대화 속에 나온 다른 업체 이름은 상관없다
    const id = plan.clientId ?? opts.focusClientId ?? null
    return { path: id ? `/ops/clients/${encodeURIComponent(id)}?tab=journal&kakao=1` : '/?kakao=1', toast: '카톡 대화 창을 열었어요', label: '카톡 대화 골라 적기' }
  }
  if (plan.kind === 'open') return { path: plan.path, toast: plan.toast ?? `${plan.label} 화면을 열었어요`, label: `${plan.label} 열기`, said: t }
  // D-802 화면 손짓은 어느 대화창에서 말해도 그 자리에서
  if (plan.kind === 'nav') return { path: '', toast: NAV_DONE[plan.cmd.act], label: plan.cmd.heard, nav: plan.cmd.act }
  if (plan.kind === 'content' && opts.skipContent) return null
  // D-764 '통화했어' 같은 흔한 말은 그 대화창이 그대로 답한다(분명히 '완료해 줘 · 미뤄 줘' 라고 할 때만 AI 비서로)
  if (plan.kind === 'todo-edit' && plan.cmd.casual) return null
  // D-826 말끝 없이 적은 약속은 시킨 말이 아니다 — 그 대화창이 그대로 답한다(한 번 누르는 판은 오늘 대화창 · AI 비서에만)
  if (plan.kind === 'todo' && plan.ask) return null
  // D-771 '잔금 받았어' 처럼 묻는 말일 수도 있는 것은 그 대화창이 그대로 답한다(분명히 '입금 처리해 줘' 라고 할 때만 AI 비서로)
  if (plan.kind === 'fee' && !plan.cmd.sure) return null
  // D-797 · D-798 '보냈어 · 받았어' 도 같은 원칙 — 그 대화창이 그대로 답하고, 분명히 시킨 말('보낸 걸로 해 줘')만 AI 비서로
  if ((plan.kind === 'sent-tick' || plan.kind === 'doc-tick') && !plan.cmd.sure) return null
  // D-891 서류 날짜도 같다 — 해를 말하지 않은 날짜(한 번 누르는 판)는 그 대화창이 그대로
  if (plan.kind === 'doc-date' && !plan.cmd.sure) return null
  // D-917 '이거 할 일로 넣어 줘' 는 그 대화창의 바로 앞 답을 넣는 말 — 다른 곳으로 넘기지 않는다
  if (plan.kind === 'answer-ref') return null
  // D-778 '주유비 6만 원 썼어' 처럼 시킨 말이 아닌 돈 이야기도 그 대화창이 그대로
  if (plan.kind === 'money-write' && plan.cmd.ask) return null
  if (plan.kind === 'client' && plan.ask.kind === 'verdict' && opts.skipVerdict) return null
  // D-830 업체 이름만 적은 말은 찾기 · 그 대화창의 것 — 가로채지 않는다(찾기는 그 업체 화면으로 · 대화창은 그 업체 이야기로)
  if (plan.kind === 'client' && plan.ask.kind === 'info' && plan.ask.bare) return null
  // D-769 방금 거 취소 · 설정 말은 그 자리에서 하는 일 — 다른 화면으로 넘기지 않는다(D-815 받는 대화창이 그 자리에서 하게 그대로 건넨다)
  if (plan.kind === 'undo') return { path: '', toast: '', label: '방금 한 일 되돌리기', undo: true, ...(plan.noun ? { undoNoun: plan.noun } : {}) }
  // D-819 계정 말 — 요금제 · 로그아웃은 설정으로 데려간다(한 번 누르는 판은 오늘 대화창에) · 인사 · 닫힌 화면은 그 대화창이 그대로 답한다
  if (plan.kind === 'account') {
    if (plan.ask.kind === 'plan') return { path: '/settings', toast: '설정을 열었어요 — 이용 기간 · AI 사용량은 여기서 봐요', label: '요금제 · 이용 기간 보기' }
    if (plan.ask.kind === 'signout') return { path: '/settings', toast: '로그아웃은 화면 왼쪽 아래(휴대폰은 더보기)의 [로그아웃] 을 눌러요', label: '로그아웃하는 곳' }
    return null
  }
  // D-822 하는 법 — 다른 대화창에서는 사용법 안내의 그 기능 글로 데려간다(오늘 대화창 · AI 비서는 그 자리에서 한 장)
  if (plan.kind === 'how') return opts.skipHow ? null : { path: `/guide?m=${encodeURIComponent(plan.ask.key)}`, toast: `${plan.ask.heard} — 사용법 안내를 열었어요`, label: `${plan.ask.heard} 보기` }
  if (plan.kind === 'setting') return { path: '', toast: '', label: plan.cmd.heard, setting: plan.cmd }
  // D-782 보고 있는 업체로 읽은 말 — 묻는 말은 그 대화창이 답한다(바꾸는 말만 넘긴다)
  if (focus && (plan.kind === 'client' || plan.kind === 'history')) return null
  // 이름 없이 말한 업체 일은 이름을 붙여 넘긴다(AI 비서 새 대화는 그 업체를 모른다)
  const ask = focus && (plan.kind === 'fee' || plan.kind === 'stage' || plan.kind === 'client-edit' || plan.kind === 'sent-tick' || plan.kind === 'doc-tick' || plan.kind === 'doc-date' || plan.kind === 'memo' || plan.kind === 'goal' || plan.kind === 'design' || (plan.kind === 'grants' && plan.ask.clientId === focus.id)) ? `${focus.companyName} ${t}` : t
  // D-829 AI 비서가 없는 계정(구독 고객 · 대표가 팀장 화면으로 볼 때)은 오늘 대화창이 받는다 — 어디서 말해도 같은 길(같은 길잡이 · 같은 결과 한 장)
  if (!opts.allowAssistant) return opts.toToday ? { path: `/?ask=${encodeURIComponent(ask.slice(0, 500))}`, toast: '오늘 대화창에서 바로 해요', label: `오늘에서 바로 하기 — ${planHeard(plan)}`, said: ask } : null
  return { path: `/assistant?ask=${encodeURIComponent(ask.slice(0, 1000))}`, toast: 'AI 비서에서 바로 하고 있어요 — 작업판에서 진행이 보여요', label: `AI 비서가 바로 하기 — ${planHeard(plan)}`, said: ask }
}
