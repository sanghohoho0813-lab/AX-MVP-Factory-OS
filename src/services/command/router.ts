/**
 * D-761 명령 길잡이 — 말(음성) · 글 한 마디 → 어떤 일을 시키는지(가볍게 · 규칙만).
 *
 * 대표(2026-12-08): "음성 하나로 OS 안에서 할 수 있는 모든 것이 컨트롤되게 — 콘텐츠 몇 개 뽑아 줘, 급여 계산해 줘 하면 알아서 모듈을 돌려 결과를."
 * 어디서 말해도(오늘 대화창 · AI 비서 · 오른쪽 대화 판 · 찾기) 이 함수 하나가 정한다. 순서:
 *   0 도움말 · 방금 거 취소 · 설정 말 · 메모 · 비용/매출 적기(D-768 · D-769) · 수금 확인(D-771) · 보낼 문구(D-773) · 오늘 브리핑(D-772 — 일정 묻기 다음)
 *   1 할 일 넣기(todoCommand) · 1′ 할 일 끝내기 · 미루기(todoEdit — D-764) · 1″ 업체 등록(D-765)  2 급여 계산  3 절세 설계(현금 · 증여 · 상속 · 가지급금 · 퇴직)  4 콘텐츠 뽑기 · 1주일치
 *   1⁗′ 상황별 설계서(D-783)  5 일정 묻기  6 업체 화면 열기(○○ 서류함 열어 줘) · 5′ 고객 목록 · 영업 현황(D-784 · D-785) · 돈 · 보낼 안내 묻기(D-768) · 6′ 업체 묻기(판정 한 장 · 업체 한 줄 — D-767)  7 세금 계산기 열기  → 없으면 null(화면 이름 열기 · AI 에게 묻기는 부르는 쪽이)
 * 무거운 계산(모듈)은 runCommand(runner.ts)가 그때 불러온다 — 이 파일은 첫 화면을 무겁게 하지 않는다.
 * 새 기능을 만들면 여기에 말로 시키는 길을 같이 둔다(CLAUDE.md '최종 목표').
 */
import { handedAsk, handedSaid } from './handedSay'
import { nearAsk } from './nearSay'
import { nowDate, todayLocalDate } from '../../lib/appClock'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { companyCore } from '../marketing/clientCase'
import { dateOfTalk, talkAnswers } from '../homeAsk/homeTalk'
import { goalCommand, goalListAsk, type GoalCmd } from './goalCommand'
import { isKakaoTalk } from '../kakaoShape'
import { answerRefAsk, debriefCommand, pasteCommand, type AnswerRef, type PasteCmd, type PasteNote } from './pasteCommand'
import { perfAsk, type PerfAsk } from './perfRun'
import { postedAsk, type PostedAsk } from './postedRun'
import { postMarkCommand, subEndCommand, type PostMark, type SubEnd } from './finishCommand'
import { memoryAsk, type MemoryAsk } from './memoryAsk'
import { recallAsk, type RecallAsk } from './recallCommand'
import { apptSaid, missedCallTodo } from './apptCommand'
import { metAsk, type MetAsk } from './metCommand'
import { remindListAsk } from './remindRun'
import type { NameFix } from './nameFix'
import { todoCommand, todoLooksSpoken, type TodoCommandItem, bareTodo, dutyTodo, meetArrange, alarmTodo, softTodoSaid, NTH_WEEKDAY } from '../homeAsk/todoCommand'
import { changedSay, todoEditCommand, type TodoEditCommand } from '../homeAsk/todoEdit'
import type { UndoNoun } from './lastUndo'
import { contentCommand, type ContentCommand } from './contentCommand'
import { prepQuery, scheduleQuery, type ScheduleQuery } from './scheduleCommand'
import { askForms, askish, negated, normalizeSpoken, lookForms, plainSpeech, plainWords, pleaseForms, rephrasings, respace, stripClientRef, trimFillers, wishForms, wordForms, yearDates } from './spoken'
import { CARD_PATH, RECEIPT_PATH } from '../cardHand'
import { cardAsk, receiptAsk, registerCommand, registerPath } from './registerCommand'
import { clientAsk, type ClientAsk } from './clientCommand'
import { briefAsk, helpAsk, invoiceAsk, moneyAsk, noticeAsk, spendAsk, subsAsk, wrapAsk, type MoneyAsk } from './askCommand'
import { bestMonthAsk, compareAsk, monthsOf, periodMoneyAsk, topSpendAsk } from './moneyCompare'
import { refundSaid, feeCommand, type FeeCommand } from './feeCommand'
import { monthlyFeeCommand } from './monthlyCommand'
import { goalWords } from './goalWords'
import { clientEditCommand, factChangedSay, stageCommand, type ClientEditCommand, type StageCommand, serviceStatusCommand, fundCommand } from './clientEdit'
import { calcCommand, type CalcCommand } from './calcCommand'
import { designCommand, type DesignCommand } from './designCommand'
import { listAsk, type ListAsk, workListAsk } from './listCommand'
import { grantsAsk, type GrantsAsk } from './grantsCommand'
import { weekAsk, weekDayWord, type WeekAsk } from './weekCommand'
import { historyAsk, type HistoryAsk } from './historyCommand'
import { inboxAsk, type InboxAsk } from './inboxCommand'
import { dateAsk, nowAsk, type NowAsk } from './nowCommand'
import { navCommand, type NavCommand } from './navCommand'
import { docTick, sentTick, type DocTick, type SentTick, docDate, docDateLike, type DocDate } from './tickCommand'
import { agmAsk, agmTellAsk, filingAsk, greetAsk, greetPath, yearDocsAsk } from './greetCommand'
import { taxPackAsk } from './taxPackCommand'
import { pastDateOf, deleteHowAsk, memoCommand, moneyFirstSay, moneyFixCommand, moneyWrite, refuseAsk, sendAsk, settingCommand, spokenWons, undoCommand, undoNoun, type MemoCommand, type MoneyFix, type MoneyWrite, type RefuseCommand, type SettingCommand } from './writeCommand'
import { chatAsk, exportAsk, guideBareAsk, passwordAsk, planAsk, teamAsk, signoutAsk, supportAsk, type AccountAsk } from './accountCommand'
import { bulkAsk, howAsk, type HowAsk } from './howCommand'
import { docWhereAsk, type DocWhereAsk } from './docWhereCommand'
import { newsAsk, newsHeard, newsTellAsk, type NewsAsk } from './newsCommand'
import { staffAsk } from './staffCommand'
import { mathCommand, type MathCommand } from './mathCommand'

export type CommandPlan =
  /** ask — 시킨 말이 아니라 말끝 없이 적은 약속(D-826) · 바로 넣지 않고 한 번 누르게 */
  | { kind: 'todo'; items: TodoCommandItem[]; ask?: boolean }
  /** D-764 할 일 끝내기 · 미루기 · 옮기기 */
  | { kind: 'todo-edit'; cmd: TodoEditCommand }
  | { kind: 'salary'; text: string }
  /** D-781 세금 계산기 돌리기 — 가지급금 손실 · 퇴직소득세(계산기 자신의 식) */
  | { kind: 'calc'; cmd: CalcCommand }
  /** D-783 상황별 한 장 설계서 — '○○ 청년 2명 뽑으면 얼마 받아?' */
  | { kind: 'design'; cmd: DesignCommand }
  /** D-784 고객 목록 묻기 · D-785 영업 현황 — '서류 덜 받은 업체 어디야' · '영업 현황 알려 줘' */
  | { kind: 'list'; ask: ListAsk }
  /** D-787 지원사업 묻기 — '○○에 맞는 지원사업 뭐 있어' · '맞는 공고 있는 업체 어디야' */
  | { kind: 'grants'; ask: GrantsAsk }
  /** D-791 한 일 돌아보기 — '이번 주 한 일 정리해 줘' */
  | { kind: 'week'; ask: WeekAsk }
  /** D-793 업체 최근 기록 — '○○ 최근에 뭐 했어' · '○○ 마지막 통화 언제였지' */
  | { kind: 'history'; ask: HistoryAsk }
  /** D-794 받은 것 묻기 — '새 상담 신청 있어' · '고객이 올린 서류 뭐 있어' */
  | { kind: 'inbox'; ask: InboxAsk }
  /** D-795 지금 — '지금 돌아가는 일 뭐 있어' · '지금 몇 시야' */
  | { kind: 'now'; ask: NowAsk }
  | { kind: 'content'; cmd: ContentCommand }
  | { kind: 'schedule'; query: ScheduleQuery }
  /** D-767 업체 묻기 — 판정 한 장 · 업체 한 줄 */
  | { kind: 'client'; ask: ClientAsk }
  /** D-768 업체 이름 없이 묻기 — 돈 한 장 · 오늘 보낼 안내 · 말로 시킬 수 있는 것 */
  | { kind: 'money'; ask: MoneyAsk }
  | { kind: 'notices' }
  | { kind: 'help'; basic: boolean }
  /** D-772 오늘 브리핑 — 할 일 · 약속 · 보낼 안내 · 지난 돈을 한 장으로 */
  /** wrap — D-866 하루 마무리 한 장('오늘 마무리해 줘') */
  | { kind: 'brief'; wrap?: boolean }
  /** D-771 말로 수금 확인 — '○○ 잔금 받았어' */
  | { kind: 'fee'; cmd: FeeCommand }
  /** D-909 맡기기 — '○○ 서류 다 받을 때까지 챙겨 줘'(맡긴 일 한 줄 · 다 되면 알림) · '맡긴 일 어떻게 돼 가'(한 장) */
  | { kind: 'goal'; cmd: GoalCmd }
  | { kind: 'goals' }
  /** D-927 알려 달라고 한 일 목록 — '알려 달라고 한 거 뭐 있어' */
  | { kind: 'reminders' }
  /** D-910 붙여 넣은 여러 줄 글 → 할 일(넣을 할 일 판 · 한 번 누르게) · 업체 기록(그 업체 기록 판 · 한 번 누르게) */
  | { kind: 'paste'; cmd: PasteCmd }
  /** D-1031 카톡 대화 — 약속 · 받을 서류 · 할 일을 골라 적는 창(text '' = 붙여 넣을 칸부터) */
  | { kind: 'kakao'; text: string; clientId: string | null }
  /** D-910 붙여 넣은 글의 업체 기록 — 판이 쓰는 꼴(길잡이는 'paste' 로 돌려준다) */
  | { kind: 'paste-note'; cmd: PasteNote }
  /** D-912 성과 한 장 — '이번 달 성과 알려 줘 · 지난달 실적 · 올해 성과' */
  | { kind: 'perf'; ask: PerfAsk }
  | { kind: 'posted'; ask: PostedAsk }
  /** D-959 남긴 일 끝내기 — 글 보관함 [올렸어요] · 정기 결제 해지(그 화면의 저장 · 늘 한 번 누르게) */
  | { kind: 'post-mark'; cmd: PostMark }
  /** D-960 기억 묻기 — '기억해 둔 거 뭐 있어 · ○○ 관련 기억 뭐 있어'(AI 비서 기억 창고 그대로 한 장) */
  | { kind: 'memory'; ask: MemoryAsk }
  /** D-963 기록에서 찾기 — 업무 일기 · 업체 메모 · 기억 창고에서 그 낱말이 든 줄만 */
  | { kind: 'recall'; ask: RecallAsk }
  /** D-966 누구를 만났는지 — 업무 일기의 통화 · 미팅을 그 기간으로 */
  | { kind: 'met'; ask: MetAsk }
  | { kind: 'sub-end'; cmd: SubEnd }
  /** D-916 업체 이름이 조금 틀리게 들어온 말 — '혹시 ○○ 말씀이세요?' 판(길잡이는 돌려주지 않는다 · 대화창이 nearClientFix 로 띄운다) */
  | { kind: 'name-fix'; cmd: NameFix }
  /** D-917 '이거 할 일로 넣어 줘 · 방금 답 한솔테크 기록에 남겨 줘' — 넣을 글은 그 대화창의 바로 앞 AI 답(대화창이 answerPaste 로 읽는다) */
  | { kind: 'answer-ref'; ref: AnswerRef }
  /** D-775 영업 단계 옮기기 · D-776 업체 정보 고치기 */
  | { kind: 'stage'; cmd: StageCommand }
  | { kind: 'client-edit'; cmd: ClientEditCommand }
  /** D-797 말로 [보냈어요] · D-798 말로 서류 받음 — 맞는 안내 · 서류가 없으면 부르는 쪽이 skip 으로 다시 읽는다 */
  | { kind: 'sent-tick'; cmd: SentTick }
  | { kind: 'doc-tick'; cmd: DocTick }
  /** D-891 말로 서류 날짜 적기 — '○○ 벤처확인서 유효기간 2029년 12월 9일로 적어 줘'(서류함 칸의 발급일 · 유효기간) */
  | { kind: 'doc-date'; cmd: DocDate }
  /** D-769 말로 쓰기 — 메모 · 비용/매출 적기 · 방금 거 취소 · 설정 */
  | { kind: 'memo'; cmd: MemoCommand }
  | { kind: 'money-write'; cmd: MoneyWrite }
  /** D-905 방금 적은 돈 고치기 — 금액 · 날짜 · 이름 · 분류(어느 줄인지는 받는 곳이 정한다) */
  | { kind: 'money-fix'; cmd: MoneyFix }
  | { kind: 'undo'; noun?: UndoNoun }
  | { kind: 'setting'; cmd: SettingCommand }
  /** D-802 화면 손짓 — '뒤로 가 줘' · '새로 고침 해 줘' · '맨 위로' · '인쇄해 줘' */
  | { kind: 'nav'; cmd: NavCommand }
  /** D-777 말로 하지 않는 일(지우기) — 어디서 하는지만 알려 준다 */
  | { kind: 'refuse'; cmd: RefuseCommand }
  /** D-819 계정 말 — 요금제 · 이용 기간 · 로그아웃(한 번 누르기) · 인사 · 이 계정에 닫힌 화면 */
  | { kind: 'account'; ask: AccountAsk }
  /** D-822 하는 법을 묻는 말 — 기능 안내 글 그대로 한 장(basic = 구독 고객용 글) */
  | { kind: 'how'; ask: HowAsk; basic: boolean }
  /** D-825 서류 발급처 묻기('사업자등록증은 어디서 떼') — 있는 발급처 표 그대로 한 장 */
  | { kind: 'doc-where'; ask: DocWhereAsk }
  | { kind: 'news'; ask: NewsAsk }
  /** D-827 간단한 셈('100만 원의 10%' · '부가세 빼면' · '곱하기 12') — 규칙 한 장 */
  | { kind: 'math'; cmd: MathCommand }
  | { kind: 'open'; path: string; label: string; heard: string; /** 열고 나서 알림 한 줄(없으면 '○○ 화면을 열었어요') */ toast?: string; /** 전문 모듈에서 나오는 화면(고객 계정에는 닫힘) */ pro?: boolean }

/** D-926 말에서 그 업체 이름 낱말(토씨 포함)을 뺀다 — '한솔테크 이번 주 일정' → '이번 주 일정' · '내일 한솔테크랑 뭐 있어' → '내일 뭐 있어' */
function withoutClientWord(text: string, companyName: string): string {
  const full = companyName.replace(/\(주\)|㈜|주식회사|\(유\)|\s/g, '')
  if (full.length < 2) return text
  const out = String(text ?? '').split(/\s+/).filter((w) => {
    const core = w.replace(/(?:\(주\)|㈜)/g, '').replace(/(?:한테|에게|랑|이랑|하고|의|은|는|이|가|을|를|도|건|거)$/, '')
    return !(core.length >= 2 && full.startsWith(core))
  })
  return out.join(' ').trim()
}

/** 이 기기 시계의 지금(하루 안의 분) — 말한 '오늘' 이 이 기기의 오늘일 때만(다른 날을 오늘로 둔 시험 · 화면은 시각으로 바꾸지 않는다) · 시험은 ctx.nowMin 으로 고정 */
const localNowMin = (today: string): number | undefined => {
  const d = nowDate()
  return todayLocalDate(d) === today ? d.getHours() * 60 + d.getMinutes() : undefined
}

export interface PlanContext {
  today: string
  /** 이 갈래는 건너뛴다 — '보냈어 · 받았어' 에 맞는 안내 · 서류가 없을 때 그 말의 다음 뜻(할 일 끝내기 · 보통 물음)으로(D-797 · D-798) */
  skip?: readonly CommandPlan['kind'][]
  clients: readonly NamedClient[]
  aliases?: Readonly<Record<string, string>>
  /** 고객 계정(기본 OS 만 · D-563) — 전문 모듈(급여 계산 · 절세 설계 · 세금 계산기)로 가는 길은 열지 않는다 */
  basic?: boolean
  /**
   * D-780 지금 고른 업체(오늘 대화창 [+] 로 고른 업체 · AI 비서 대화에 묶인 업체).
   * 말에 업체 이름이 없으면 업체 일(수금 · 영업 단계 · 정보 고치기 · 업체 묻기 · 문구 · 깊은 길 · 메모)을 그 업체 일로 읽는다 — '전화번호 뭐야' · '잔금 받았어'.
   * 업체와 상관없는 말(오늘 일정 · 이번 달 매출 · 비용 적기 · 콘텐츠)은 그대로다.
   */
  focusClientId?: string
  /**
   * D-903 가리키는 말('거기 · 그 업체')로 앞 말의 업체에 쓰는 일을 이어받았다 — 바로 하지 않고 한 번 누르게 읽는다
   * (넣을 할 일 판 · [오늘 입금으로 적기] · [받음으로 표시] — 판에 업체 이름이 보인다). 이어 묻기(followUp)가 켠다.
   */
  confirm?: boolean
  /** D-918 지금 시각(하루 안의 분) — '30분 뒤에 알려 줘' 를 그 시각으로. 없으면 이 기기 시계 */
  nowMin?: number
}

/** 전문 모듈로 가는 일인가(고객 계정에는 닫힌 곳) */
/** D-819 닫힌 화면 안내를 내는 말 — 분명히 열어 · 만들어 · 보여 달라고 한 말만 */
const CLOSED_VERB = /(열어|열기|켜\s*줘|가\s*줘|가자|이동|보여\s*줘|보여\s*주세요|띄워|만들어|뽑아|써\s*줘|써\s*주세요|작성해|인쇄|출력|보내\s*줘|계산해|초대해|초대하고)/
/** 해 없이 말한 달 · 날('12월 29일 · 12/29') */
const MONTH_DAY = /\d{1,2}\s*월\s*\d{1,2}\s*일|(?<![\d/])\d{1,2}\s*\/\s*\d{1,2}(?![\d/])/
const dayGapOf = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const isProModule = (p: CommandPlan): boolean => p.kind === 'salary' || p.kind === 'calc' || p.kind === 'design' || p.kind === 'grants' || (p.kind === 'list' && (p.ask.key === 'module' || p.ask.key === 'hire')) || (p.kind === 'open' && (p.path.startsWith('/tools/') || p.pro === true)) || (p.kind === 'client' && p.ask.kind === 'verdict')

// D-881 '성공보수 얼마 받았어' 의 '보수' 는 급여가 아니다(전에는 급여 계산으로 갔다)
const PAY = /(급여|월급|연봉|(?<!성공\s?)보수|실수령|인건비|봉급)/
const PAY_DO = /(계산|얼마|맞춰|맞추|최적|적정|세금|실수령|세후|%|퍼센트|프로|부담|떼|공제|줄이|줄여|낮춰|낮추|뽑아|구해|원하|정해|짜\s*줘)/
const OPEN = /(열어|열기|켜\s*줘|가\s*줘|가자|이동|보여\s*줘|띄워|화면)/
const TAX_GOAL = /(가지급금|증여|물려|승계|상속|자사주|이익\s*소각|퇴직금|현금\s*(?:가져|빼|인출|마련)|배당)/
const TAX_DO = /(계산|얼마|최적|줄이|줄여|아끼|절세|방법|어떻게\s*하면|설계|짜\s*줘|정리|비교|가져오|가져가|빼려|물려주|넘기|넘겨)/

/** 업체 상세 탭 — '서류함' → docs */
/** D-894 해까지 말한 날짜 — '2028년 3월 2일' · '2026-12-20' · '2027.3.2' */
const YEAR_DATE = /(?<!\d)(?:19|20)\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일|(?<![\d.\-/])(?:19|20)\d{2}\s*[-./]\s*\d{1,2}\s*[-./]\s*\d{1,2}(?!\d)/
/** 서류 이름 낱말 — 서류함 칸으로 흔히 있는 것만(계약서 · 보고서처럼 다른 화면과 겹치는 말은 뺀다) */
const DOC_NAME = /(증명서|확인서|등본|등기부|주주\s*명부|신분증|인증서|재무제표|사업자\s*등록증|특허증|정관)/
const CLIENT_TABS: readonly [RegExp, string, string][] = [
  [/서류/, 'docs', '서류함'],
  [/맞춤\s*추천|추천|판정|제안/, 'smart', '맞춤 추천'],
  [/업무\s*일기|일지|메모/, 'journal', '업무 일기'],
  [/할\s*일|업무|일정|진행/, 'work', '업무'],
  [/수수료|돈|입금|계약금|청구/, 'fees', '돈'],
  [/고객\s*(?:화면|플랫폼)|포털/, 'portal', '고객 화면'],
  // D-892 서류 이름으로 열기 — '○○ 벤처확인서 열어 줘 · 사업자등록증 보여 줘' 는 그 업체 서류함(전에는 업체 첫 화면만 열렸다 · 위 탭 낱말이 없을 때만)
  [DOC_NAME, 'docs', '서류함'],
]

const newsPath = (id: string): string => `/ops/clients/${id}?news=1`
/** '한 일' 이라는 말 — '가능한 일정 · 만나기로 한 일정 · 성공한 일' 은 아니다 */
const DID = '(?:^|[\\s,])한\\s*일(?!정|자|기|본|괄)'
/** '지난달 · 11월 한 일' — 말한 달을 연다(말하지 않았으면 챙길 달) */
const EXPERT_SAY: Record<string, string> = { tax: '세무사', labor: '노무사', patent: '변리사', law: '법무사', etc: '전문가' }
/** D-1107 '○○ 3월에 청년 2명 채용 계획 적어 줘' — 말한 때 · 사람 수를 적는 칸에 채워 연다(저장은 사람이) */
function hireAt(path: string, text: string, today: string): string {
  if (!/\?hire=1$/.test(path) || !/적어|추가|넣어|더해/.test(text)) return path
  const p = talkAnswers(text.replace(/\s*(?:좀\s*)?(?:적어|추가해?|더해)\s*(?:줘|줄래|둬|놔)?\s*\??$/, '').replace(/계획$/, '계획 있음'), today).find((a) => a.plan)?.plan
  return p ? `${path.replace('hire=1', 'hire=new')}&hk=${p.kind}${p.when ? `&hw=${p.when}` : ''}${p.count ? `&hc=${p.count}` : ''}` : path
}
function newsAt(path: string, text: string, today: string): string {
  if (!path.endsWith('?news=1')) return path
  const cur = today.slice(0, 7)
  const named = Number(/(?<!\d)(1[0-2]|[1-9])월/.exec(text)?.[1] ?? 0)
  const at = (n: number) => { const t = Number(cur.slice(0, 4)) * 12 + Number(cur.slice(5, 7)) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}` }
  if (/지난\s*달|저번\s*달|전달/.test(text)) return path.replace('news=1', `news=${at(-1)}`)
  if (/이번\s*달|이달/.test(text)) return path.replace('news=1', `news=${cur}`)
  if (!named) return path
  const back = (Number(cur.slice(5, 7)) - named + 12) % 12
  return back <= 2 ? path.replace('news=1', `news=${at(-back)}`) : path
}

/** '회사 소개 · 신제품 소개 · 서비스 소개' 의 소개는 고객을 소개받는 말이 아니다 */
const REFER_BEFORE = ['회사', '업체', '자기', '제품', '상품', '서비스', '기업', '사업', '브랜드', '채널', '기술'].map((w) => `(?<!${w}\\s?)`).join('')

/**
 * D-774 업체 화면의 깊은 길 — '○○ 말하기 대본 보여 줘' · '○○ 진단서 뽑아 줘' · '○○ 월간 보고 만들어 줘' · '○○ 사례로 스레드 글 써 줘'
 * 그 화면이 원래 받는 주소 값만 쓴다(새 길을 만들지 않는다). pro = 맞춤 추천(모듈 판정)에서 나오는 것 — 고객 계정에는 닫는다.
 */
/** D-1043 내 휴대폰 · 구글 달력에 넣어 달라는 말(이 앱의 일정에 넣는 말과 가른다 · '넣었어' 는 한 일을 말한 것) */
const PHONE_CAL = /(?:구글|아이폰|삼성|갤럭시|휴대폰|핸드폰|폰|내)\s*(?:달력|캘린더)(?:에|으로|로)?\s*(?:도\s*)?(?:좀\s*)?(?:넣(?!었)|(?:추가|저장|등록)(?!\s*했)|옮겨|담(?!았))/
/** 길찾기 · 지도로 보기 · 내 달력에 넣기 — '기술지도 보고서 · 길 안내 문자' 는 아니다 */
const GO_OUT = new RegExp(`길\\s*(?:찾기|찾아(?!오))|길\\s*안내(?!\\s*(?:문자|글|문구|카톡|메시지|메일))|(?<![가-힣])(?:카카오\\s*|네이버\\s*|티맵\\s*|구글\\s*)?(?:지도|내비|네비)(?:로|에서)?\\s*(?:좀\\s*)?(?:열|보(?!고)|띄|찾|켜)|${PHONE_CAL.source}`)
/** 만나는 약속 · 통화를 말했나 — '계약서 보내기 · 잔금 받을 날 휴대폰 달력에 넣어 줘' 는 새 할 일이다 */
const APPT_SAID = /(미팅|방문|상담|약속|회의|면담|통화|만남|내방|일정)(?!\s*(?:자료|준비|록))/
const TASK_SAID = /보내|발행|제출|작성|받을\s*날|마감|입금|서류|계약서|견적|제안서|세금\s*계산서/
/** D-1058 '○○ 후기 받았어 · 왔어' — 시키는 말끝이 없어도 받은 후기 적기 창 */
const REVIEW_GOT = /(?<!블로그\s?)(?<!체험단\s?)(?<!이용\s?)후기\s*(?:를|가|도)?\s*(?:받았|왔|들어왔|보내\s*(?:왔|줬|주셨|오셨)|남겨\s*(?:줬|주셨)|(?:기록|저장)\s*해|적어\s*(?:줘|둬|놔)|남겨\s*(?:줘|둬))/
/** D-1107 '○○ 채용 계획 있어? · 정규직 전환 계획 뭐야 · ○○ 채용 계획' */
const HIRE_PLAN_ASK = /(?:채용|정규직\s*전환|육아\s*휴직)\s*계획\s*(?:은|이|좀)?\s*(?:있어|있나|있었나|뭐야|뭐였지|언제야)?\s*\??$/
/** D-1138 고객께 만날 날을 여쭙자는 말 — 끝이 '글 · 문자 · 여쭙기' 로만 끝나도 받는다 */
const ASK_DAYS =
  /^(?!.*(?:해야|봐야|하라고|보라고|달라고|까지|넣어|적어\s*(?:줘|놔|둬)|할\s*일|알려\s*(?:줘|주)|(?:여쭤|물어)\s*봤|확인해|(?:여쭤\s*볼|물어\s*볼|물을|여쭐)\s*(?:것|거|게|질문|내용|사항|말|항목)|(?:서류|결산|자료|공고|견적서?|제안서|장부|재무제표)\s*(?:를|을)?\s*볼)).*(?:(?:만날|뵐|볼|통화할|방문할|찾아갈|찾아뵐|미팅할)\s*(?:날짜?|때[를가]|시간|일정)|언제\s*(?:만날|뵐|볼|통화할|방문할|찾아갈|찾아뵐|미팅할|시간\s*(?:되|괜찮)|가능)\S*(?:\s*수\s*있(?:는지|으신지|을지))?|(?:미팅|약속|방문|통화)\s*(?:날짜?|시간|일정|일시)|편(?:한|하신)\s*(?:날|때|시간))\s*(?:을|를|은|는|이|가|좀)?\s*(?:여쭤|여쭙|여쭐|물어볼|물어보는|물어봐|물을|고르시)/
const ASK_DAYS_TAIL = /(?:글|문자|문구|카톡|여쭙기)\s*\??$/
const CLIENT_DEEP: readonly { re: RegExp; path: (id: string) => string; label: string; pro?: boolean; /** 구독 고객 계정에서 대신 여는 곳 */ basic?: { path: (id: string) => string; label: string } }[] = [
  // D-1021 '○○ 12월 한 일 보낼 글 써 줘 · 한 일 알리기 열어 줘' — 고객에게 보낼 한 통(내가 보는 '한 일 정리해 줘' 는 예전대로 최근 기록 한 장)
  { re: new RegExp(`^(?!.*(?:오늘|어제|그저께|이번\\s*주|지난\\s*주|금주|주간)).*${DID}.{0,12}(?:알리|알려\\s*드|보내|보낼|보고|글|문구)`), path: newsPath, label: '이번 달 한 일 알리기' },
  // D-1054 '○○ 진행 상황 알릴 글 써 줘 · 어디까지 됐는지 고객에게 보낼 문구'(나에게 '진행 상황 알려 줘' 는 업체 한 줄 그대로)
  { re: /(?:진행\s*상황|경과|어디까지\s*(?:됐|했|왔|진행)\S*).{0,14}(?:알리|알릴|알려\s*드|보내|보낼|문구|글\s*(?:써|좀|만들)|카톡|문자)/, path: (id) => `/ops/clients/${id}?news=now`, label: '진행 상황 알리기' },
  // D-1058 '○○ 후기 받았어 · 후기 적어 줘' — 받은 후기 적기 / '○○ 후기 부탁 글 써 줘 · 후기 보여 줘' — 부탁 글 · 받은 후기('후기 글 써 줘 · 블로그 후기' 는 아니다)
  { re: REVIEW_GOT, path: (id) => `/ops/clients/${id}?refer=got`, label: '받은 후기 적기' },
  { re: /(?<!블로그\s?)(?<!체험단\s?)(?<!이용\s?)후기\s*(?:를|좀)?\s*(?:부탁|요청|보여|볼래|열어)(?!\s*(?:했|드렸|한|받))/, path: (id) => `/ops/clients/${id}?refer=review`, label: '후기 부탁 · 받은 후기' },
  // D-1023 '○○ 소개 부탁 글 써 줘 · 소개 부탁해 줘' — 부탁 글 + 그대로 전달할 글('회사 소개 글 · 소개한 사람' 은 아니다)
  { re: new RegExp(`${REFER_BEFORE}소개\\s*(?:(?:를|좀|해\\s*달라고|시켜\\s*달라고)?\\s*(?:부탁|요청)(?!\\s*(?:했|드렸|한|받))|(?:부탁\\s*)?(?:링크|주소))(?!.*(?:메일|발표|PPT|피피티))`), path: (id) => `/ops/clients/${id}?refer=1`, label: '소개 부탁' },
  { re: /사례.{0,8}(?:릴스|쇼츠|틱톡|짧은\s*영상)/, path: (id) => `/marketing/shorts?case=${id}`, label: '이 업체 사례로 짧은 영상 대본' },
  { re: /사례.{0,8}(?:스레드|글|콘텐츠)|사례로\s*(?:써|쓰)/, path: (id) => `/marketing/threads?case=${id}`, label: '이 업체 사례로 글 쓰기' },
  { re: /말하기\s*대본|미팅\s*대본|상담\s*대본|(?<!릴스\s?)(?<!쇼츠\s?)(?<!영상\s?)(?<!유튜브\s?)대본/, path: (id) => `/ops/clients/${id}?tab=smart&talk=1`, label: '말하기 대본', pro: true },
  { re: /진단서/, path: (id) => `/ops/clients/${id}?tab=smart&diag=1`, label: '맞춤 진단서', pro: true },
  // D-1104 지난해와 결산 비교(?fin=1) — 결산 · 재무제표를 견주자는 말만('매출 비교' 한 가지는 숫자 답 · '결산월 · 가결산' 은 아니다)
  { re: /^(?!.*(?:해야|하라고|까지|넣어|적어\s*(?:줘|놔|둬)|할\s*일|가\s*결산)).*(?:(?:결산(?!\s*월)|재무\s*제표)(?:서)?.{0,14}(?:비교|견주|견줘|대조|나란히|달라)|(?:비교|견줘).{0,8}(?:결산(?!\s*월)|재무\s*제표))/, path: (id) => `/ops/clients/${id}?fin=1`, label: '지난해와 결산 비교' },
  // D-1123 모르는 회사 정보 여쭙기(?facts=1) — '회사 정보 알려 줘'(내가 보는 것)가 아니라 고객께 여쭐 글
  { re: /^(?!.*(?:해야|하라고|까지|적어\s*(?:줘|놔|둬)|할\s*일)).*(?:(?:회사|업체|기본)\s*정보|빈\s*칸|모르는\s*(?:것|거|정보))\s*(?:은|는|을|를|좀)?\s*(?:여쭤|여쭙|여쭐|물어볼|물어보는|물어봐|물을|답장)/, path: (id) => `/ops/clients/${id}?facts=1`, label: '회사 정보 여쭙기' },
  // D-1138 만날 날 여쭙기(?slots=1) — 고객께 여쭙자는 말만('언제 만나 · 미팅 언제야' 는 일정 · '여쭤봐야 돼 · 여쭤보라고 알려 줘' 는 할 일)
  { re: ASK_DAYS, path: (id) => `/ops/clients/${id}?slots=1`, label: '만날 날 여쭙기' },
  // D-1105 재계약 제안서(?renew=1) — '재계약 언제야 · 재계약했어' 는 아니다(제안서 · 금액을 만들자는 말만)
  { re: /^(?!.*(?:해야|하라고|까지|넣어|적어\s*(?:줘|놔|둬)|할\s*일)).*재계약\s*(?:을|용|할)?\s*(?:제안서|제안\s*(?:글|문구|해\s*(?:줘|볼래)|만들|준비)|견적)/, path: (id) => `/ops/clients/${id}?renew=1`, label: '재계약 제안서' },
  // D-1107 채용 계획(?hire=1) — 적어 둔 계획을 열자는 말만('채용 계획 있대' 는 들은 말 · '청년 뽑으면 얼마' 는 설계서)
  { re: /^(?!.*(?:해야|하라고|까지|넣어|할\s*일)).*(?:채용|정규직\s*전환|육아\s*휴직)\s*계획\s*(?:은|을|를|좀)?\s*(?:(?:보여|열어|알려|적어|고쳐|정리해?)\s*(?:줘|줄래|볼래)?|볼래|적을래|뭐야|뭐였지|있어|있나|있었나|언제야)?\s*\??$/, path: (id) => `/ops/clients/${id}?hire=1`, label: '채용 계획', pro: true },
  // D-1096 신청서 준비(?plan=1 — 준비 중인 신청 건) — 심사 항목대로 여쭙기 · 쓰신 글 점검. '신청서 써 줘' 는 받지 않는다(대표님이 직접 쓰신다)
  // '…까지 준비해야 돼 · 준비하라고 알려 줘' 는 화면 열기가 아니라 할 일이다
  { re: /^(?!.*(?:해야|하라고|까지|넣어|적어\s*(?:줘|놔|둬)|할\s*일)).*?(?:신청서|사업\s*계획서)(?:에|를)?\s*(?:질문|문항|점검|심사\s*항목|여쭤\S*|여쭐|(?:쓸|들어갈|적을)\s*(?:것|거|내용))/, path: (id) => `/ops/clients/${id}?tab=funding&plan=1`, label: '신청서에 쓸 것 여쭙기 · 점검', pro: true },
  // D-1097 신청한 뒤 — 발표 · 현장 확인에서 흔히 나오는 질문(?plan=talk). '발표 자료 만들어 줘 · 결과 발표' 는 아니다
  { re: /^(?!.*(?:해야|하라고|까지|넣어|적어\s*(?:줘|놔|둬)|할\s*일)).*?(?:발표\s*(?:평가|심사)?|현장\s*(?:확인|실사|평가)|대면\s*평가|(?:정책\s*자금|기관)\s*(?:상담|실사))\s*(?:예상\s*)?(?:질문|연습|준비)(?!\s*(?:했|됐|끝|다\s*했|자료))/, path: (id) => `/ops/clients/${id}?tab=funding&plan=talk`, label: '발표 · 현장 확인 준비', pro: true },
  // D-812 1년 자금 일정표(?year=1 — 맞춤 추천 화면이 원래 받는 주소 값)
  { re: /(?:1\s*년|일\s*년|연간)\s*(?:자금\s*)?(?:일정표|일정|계획표?)|자금\s*일정표?/, path: (id) => `/ops/clients/${id}?tab=smart&year=1`, label: '1년 자금 일정표', pro: true },
  { re: /연간\s*보고/, path: (id) => `/ops/clients/${id}?tab=portal&make=annual`, label: '연간 보고 만들기', pro: true },
  { re: /월간\s*보고|이번\s*달\s*보고|지난달\s*보고/, path: (id) => `/ops/clients/${id}?tab=portal&make=monthly`, label: '월간 보고 만들기', pro: true, basic: { path: newsPath, label: '이번 달 한 일 알리기' } },
  { re: /경과\s*보고|진행\s*보고/, path: (id) => `/ops/clients/${id}?tab=portal&make=progress`, label: '경과 보고 만들기', pro: true, basic: { path: (id) => `/ops/clients/${id}?news=now`, label: '진행 상황 알리기' } },
  // D-789 그 화면이 원래 받는 주소 값 둘 더 — 성과 보고서(?report=1) · 고객이 올린 서류 넣기(?inbox=1 — 올린 것이 없으면 서류함만)
  { re: /성과\s*보고서?/, path: (id) => `/ops/clients/${id}?report=1`, label: '성과 보고서' },
  // D-814 종류를 말하지 않은 '○○ 보고서 만들어 줘' — 고객 플랫폼 탭(거기서 경과 · 월간 · 연간을 고른다)
  { re: /(?<!제안\s?)(?<!진단\s?)보고서?\s*(?:좀\s*)?(?:만들|써|작성|보내)/, path: (id) => `/ops/clients/${id}?tab=portal`, label: '고객 보고서(고객 플랫폼)', pro: true },
  // D-796 서류 올리기 링크 판(?uplink=1 — 링크가 있으면 그 주소 · 없으면 만들기부터 · 클라우드 계정만)
  { re: /(?:서류\s*)?(?:올리기|올리는|업로드)\s*링크|서류\s*(?:받는|받을)\s*링크|링크로\s*받기/, path: (id) => `/ops/clients/${id}?tab=docs&uplink=1`, label: '서류 올리기 링크' },
  // D-1043 약속 나서기(?go=1) — 만나는 곳 · 길찾기 · 내 휴대폰 달력에 넣기('일정 · 달력 화면' 을 여는 말과 가르려고 '누구의 달력' 을 말했을 때만)
  { re: GO_OUT, path: (id) => `/ops/clients/${id}?go=1`, label: '약속 나서기' },
  { re: /올린\s*서류|올려\s*준\s*서류|받은\s*서류\s*(?:넣|정리)/, path: (id) => `/ops/clients/${id}?tab=docs&inbox=1`, label: '고객이 올린 서류' },
]

/**
 * D-789 모듈 · 영업 화면을 그 업체로 열기 — '○○ 정책자금 열어 줘' · '○○ 미팅 준비 열어 줘' · '○○ 홍보 글 만들어 줘'
 * 업체로 연 모듈은 다시 묻지 않는다(D-618 — ?client=). 예전에는 업체 화면만 열려 모듈을 다시 찾아 들어가야 했다.
 */
const CLIENT_MODULES: readonly { re: RegExp; path: (id: string) => string; label: string; pro?: boolean; /** D-1012 구독 고객 계정에서 대신 여는 곳 */ basic?: { path: (id: string) => string; label: string } }[] = [
  { re: /미팅\s*준비/, path: (id) => `/sales/meeting?client=${id}`, label: '미팅 준비' },
  // D-814 상품 · 제안(그 업체로 — 고객 계정에는 닫힌 화면이라 pro)
  { re: /제안서|상품\s*제안/, path: (id) => `/sales/proposal?client=${id}`, label: '상품 · 제안', pro: true, basic: { path: (id) => `/ops/clients/${id}?offer=1`, label: '제안서 한 장' } },
  { re: /정책\s*자금/, path: (id) => `/tools/policy-funding?client=${id}`, label: '정책자금' },
  { re: /고용\s*지원금|채용\s*진단/, path: (id) => `/tools/employment?client=${id}`, label: '고용지원금' },
  { re: /연구소|전담\s*부서/, path: (id) => `/tools/labcare?client=${id}`, label: '연구소' },
  { re: /창업\s*감면/, path: (id) => `/tools/startup-tax?client=${id}`, label: '창업감면' },
  { re: /절세\s*설계|절세/, path: (id) => `/tools/tax?m=plan&client=${id}`, label: '절세 설계' },
  { re: /지원\s*사업|맞는\s*공고/, path: (id) => `/grants?view=clients&client=${id}`, label: '맞는 지원사업' },
  { re: /크레탑/, path: (id) => `/tools/cretop?client=${id}`, label: '크레탑 분석' },
  { re: /홍보\s*글|블로그\s*글|체험단/, path: (id) => `/tools/content?client=${id}`, label: '홍보 글 만들기' },
  { re: /홈페이지/, path: (id) => `/tools/homepage?client=${id}`, label: '홈페이지 만들기' },
]
/** 모듈을 열라는 말(화면 · 모듈 이름 + 열어 · 보여 · 가 줘) 또는 만드는 모듈(홍보 글 · 홈페이지)을 만들어 달라는 말 */
const MODULE_MAKE = /(홍보\s*글|블로그\s*글|체험단|홈페이지|제안서).{0,8}(만들어|써\s*줘|쓰자|만들자|시작|뽑아)/
/**
 * D-1124 견적서 · 청구서 한 장을 만들라는 말 — 낱말 앞이 업체 이름이나 받을 돈의 이름일 때만('경정 청구서 · 지원금 청구서 · 카드 청구서' 는 우리 청구서가 아니다),
 * 뒤는 만들어 · 뽑아 · 열어 · 보내 달라는 말로 끝날 때만('견적서 내용으로 글 써 줘' 는 대화로).
 */
const BILL_MAKE = /^(.*?)\s*(견적서|청구서)\s*(?:를|을)?\s*(?:좀|하나만?|한\s*장만?)?\s*(?:창|이미지|그림|사진|PDF|피디에프)?\s*(?:을|를|으로|로)?\s*(?:(?:새로|다시|바로)\s*)?(?:(?:만들어|뽑아|써|작성해|열어|보여|보내|띄워)\s*)?(?:줘|주세요|줄래|줄래요|만들자|뽑자|만들기|열기)\s*[.!?]*$/i
const BILL_LEAD = /^(?:에게|한테|께|에|의|앞으로|으로|로|보낼|드릴|줄|이번\s*달|지난\s*달|\d{1,2}월(?:분)?|계약금|착수금|선금|중도금|잔금|성공\s*보수|자문료|기장료|관리비용|컨설팅(?:비|\s*비용)?|수수료|미수금|밀린\s*돈|\d[\d,]*\s*만\s*원?(?:짜리)?|님|대표님|대표|사장님|\s)*$/
function billAsk(text: string, clientId: string, ctx: Pick<PlanContext, 'clients' | 'aliases'>): 'quote' | 'bill' | null {
  const m = BILL_MAKE.exec(text)
  if (!m) return null
  const head = m[1].trim()
  // 낱말을 앞에서부터 떼며 그 업체 이름이 아닌 말만 남긴다
  const words = head.split(' ').filter(Boolean)
  const names = (s: string) => findClients(s, ctx.clients, ctx.aliases ?? {})
  for (let n = 0; n <= words.length; n += 1) {
    const rest = words.slice(n).join(' ')
    if (names(rest).includes(clientId)) continue
    // 업체 이름 낱말에 붙은 말('한솔테크한테')은 이름을 뗀 나머지로 본다 — 남은 말이 받을 돈 이름뿐이어야 한다
    return BILL_LEAD.test(rest) ? (m[2] === '견적서' ? 'quote' : 'bill') : null
  }
  return null
}
/** D-803 백업을 받으라는 말 */
const BACKUP = /^(?:(?:자료|데이터|전체|내\s*자료)\s*)?백업\s*(?:파일\s*)?(?:좀\s*)?(?:받아|내려\s*받아|내려받아|해|떠|만들어)\s*(?:줘요?|주세요|놔|둬)?\s*[.!]*$/
/** D-799 홈으로 */
const HOME = /^(?:홈|첫\s*화면|메인\s*화면|메인)(?:으로|로)?\s*(?:화면\s*)?(?:가\s*줘|가자|이동|열어\s*줘|열어줘|열기|돌아가\s*줘|돌아가자|보여\s*줘)(?:요)?\s*[.!]*$/
/** D-799 콘텐츠를 만들어 달라는 말(여는 말과 가르는 데 쓴다) */
/** D-844 무엇을 만들라는지가 분명한 콘텐츠 낱말('영상 · 소재' 처럼 다른 뜻으로도 쓰는 말은 뺀다) */
const CONTENT_NOUN = /(릴스|쇼츠|숏츠|틱톡|스레드|쓰레드|블로그|포스팅|대본|콘텐츠|컨텐츠|카드\s*뉴스|게시물|인스타|홍보\s*글|올릴\s*글)/
const CONTENT_MAKE = /(뽑아|만들어|써\s*줘|써줘|써\s*주세요|짜\s*줘|짜줘|추천|골라|정해|기획|준비해|\d+\s*(?:개|편|가지)|하나|한\s*(?:개|편))/
/** D-796 뜨는 주제를 묻는 말 */
// D-856 '요즘 뭐가 뜨고 있어 · 요즘 유행하는 주제 알려 줘' 도(전에는 '뜨는 주제' 라는 말만)
const TREND = /(뜨는|급상승|유행(?:하는|인)?|핫한|(?:요즘\s*)?(?:잘\s*(?:나가는|터지는|먹히는)|(?<![가-힣])(?:나가는|터지는|먹히는))|인기\s*(?:있는)?)\s*(?:주제|키워드|영상|콘텐츠|소재|거|것|게)|(?:요즘|요새|이번\s*주|지금)\s*(?:뭐가|뭐|어떤\s*(?:주제|게|거))(?:가)?\s*(?:뜨고|뜨는|뜨지|떠|유행|인기|핫)/
// D-944 '이번 주 뜨는 주제'(말끝 없이)도
const TREND_ASK = /(뭐|뭘|알려|보여|열어|있어|어때|볼래|보자|^(?:이번\s*주|요즘|요새|지금|오늘)\s*(?:뜨는|핫한|인기\s*있는)\s*(?:주제|키워드)\s*\??$)/
/** D-813 주제를 골라 달라는 말(글 · 대본을 써 달라는 말은 콘텐츠 길이 먼저 받는다) */
const TOPIC_PICK = /(?:유튜브|영상|콘텐츠)\s*(?:주제|소재|아이템)\s*(?:좀\s*)?(?:추천|골라|정해|뭐가\s*좋|뭐\s*할까|뭘\s*할까)/
/** D-811 때를 가리키는 말 */
const SCHED_WHEN = /(오늘|내일|모레|글피|이번\s*주|다음\s*주|담주|금주|주간|요일|\d+\s*월|\d+\s*일)/
const DEEP_DO = /(열어|열기|보여|띄워|뽑아|만들어|써\s*줘|쓰자|줘|볼래|보자|준비해)/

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

/** D-835 '○○ 봅시다' 꼴이 받아도 되는 갈래 — 읽기만 하고 한 장으로 답하는 물음 */
const LOOK_KINDS: ReadonlySet<CommandPlan['kind']> = new Set<CommandPlan['kind']>(['schedule', 'money', 'week', 'history', 'inbox', 'notices', 'brief', 'list', 'grants', 'now'])

/** D-842 화면 · 기능이 어디 있는지 묻는 말끝 */
const WHERE_SCREEN = /(?:어디\s*(?:있어|있지|있나|야|지|서\s*(?:봐|해|하지|찾아))|어디에\s*있어|어디로\s*(?:가|들어가))\s*[?.!~]*$/
/** 어느 업체냐고 묻는 '어디야' — 화면이 어디 있냐는 말이 아니다 */
const WHICH_CLIENT = /(?:업체|고객(?:사)?|거래처|회사|곳|데|군데)\s*(?:은|는|이|가|들)?\s*어디/
/** 그 말이 일을 시작하는 갈래로 읽혔으면 받지 않는다(한 장을 내거나 무엇을 만드는 갈래 — 메뉴에 화면이 따로 없는 '보낼 안내 · 받은 것' 은 그 한 장이 답이라 그대로) */
const WHERE_DROP: ReadonlySet<CommandPlan['kind']> = new Set<CommandPlan['kind']>(['content', 'grants', 'schedule', 'list', 'money', 'week', 'brief', 'todo', 'design', 'calc', 'salary', 'history'])

/** D-943 말끝 없이 옮길 날 · 시각만 — '…목요일로 · …4시로 · …다음 주로 · …15일로' */
const BARE_MOVE = /\S\s+(?:(?:(?:이번|다음)\s*주\s*)?[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*일|다음\s*주|다음\s*달|월말|말일|주말|내일|모레|글피|(?:(?:오전|오후|아침|저녁|낮|밤)\s*)?\d{1,2}\s*시(?:\s*(?:반|\d{1,2}\s*분))?)\s*(?:으로|로)\s*[.!~]*$/

/** '카톡 대화 정리해 줘 · 한솔테크 카톡 대화 붙여 넣을게 · 카톡 내용 기록하고 싶어' */
const KAKAO_ASK = /(?:카톡|카카오톡|카카오)\s*(?:대화|내용|얘기|이야기)(?:를|을|도)?\s*(?:좀\s*)?(?:붙여\s*넣|정리|기록|옮겨|적어|남기|남겨|넣어|넣을|저장)/
export function planCommand(raw: string, ctx: PlanContext): CommandPlan | null {
  // D-1031 붙여 넣은 카톡 대화 — 고객과 나눈 말이 통째로 AI 로 가지 않게 맨 먼저. 첫 줄에 업체 이름을 적었으면 그 업체로(대화 속 이름은 다른 업체 이야기일 수 있다)
  if (isKakaoTalk(raw)) {
    const first = String(raw).trim().split(/\r?\n/)[0]
    const ids = isKakaoTalk(first) ? [] : findClients(first, ctx.clients, ctx.aliases ?? {})
    return { kind: 'kakao', text: String(raw), clientId: ids.length === 1 ? ids[0] : (ctx.focusClientId ?? null) }
  }
  if (KAKAO_ASK.test(raw) && String(raw).trim().length <= 40 && !/\?|어떻게|방법|했|됐|(?:하|지)\s*마/.test(raw)) {
    const ids = findClients(raw, ctx.clients, ctx.aliases ?? {})
    return { kind: 'kakao', text: '', clientId: ids.length === 1 ? ids[0] : (ctx.focusClientId ?? null) }
  }
  // D-910 붙여 넣은 여러 줄 글(ChatGPT · Claude 답 · 회의록) — 줄을 하나로 뭉쳐 읽기 전에(뭉치면 엉뚱한 할 일 한 줄이 된다)
  if (/\n/.test(String(raw ?? ''))) {
    // 이름을 안 말한 글은 고른 업체(그 업체 화면 · [+] 로 고른 업체)로
    const paste = pasteCommand(raw, ctx.today, ctx.clients, ctx.aliases ?? {}, ctx.focusClientId ?? null)
    if (paste) return { kind: 'paste', cmd: paste }
  }
  // D-917 '이거 할 일로 넣어 줘' — 가리키는 말로 시작하면 그 대화창의 바로 앞 AI 답(할 일 넣기가 '이거' 를 할 일로 넣지 않게 먼저)
  {
    const ref = answerRefAsk(raw, ctx.clients, ctx.aliases ?? {})
    if (ref) return { kind: 'answer-ref', ref }
  }
  // D-921 남이 바꾼 일정 소식('○○ 미팅 다음 주로 미뤄졌어 · 3시에서 4시로 바뀌었어 · 금요일로 연기됐대') — 옮기는 말로 고쳐 같은 할 일 옮기기 · 한 번 누르게
  {
    const moved = changedSay(raw)
    const mp = moved ? planRaw(moved, ctx) : null
    if (mp?.kind === 'todo-edit') return { ...mp, cmd: { ...mp.cmd, ask: true } }
    // D-928 바뀐 업체 정보 소식('○○ 담당자 김철수 과장으로 바뀌었어 · 전화번호 바뀌었어 010-…') — 고치는 말로 고쳐 같은 업체 정보 고치기 · 한 번 누르게
    const fact = factChangedSay(raw)
    const fp = fact ? planRaw(fact, ctx) : null
    if (fp?.kind === 'client-edit') return { ...fp, cmd: { ...fp.cmd, ask: true } }
    // D-929 '오늘 들어온 돈 적어 줘 한솔테크 300만 원 · 쓴 돈 적어 줘 택시비 2만 원' — 돈을 앞으로 옮긴 말로(수금 확인 · 돈 적기 — 한 번 누르게)
    const money = moneyFirstSay(raw)
    const mp2 = money ? planRaw(money, ctx) : null
    if (mp2 && (mp2.kind === 'fee' || mp2.kind === 'money-write')) return mp2.kind === 'fee' ? { ...mp2, cmd: { ...mp2.cmd, sure: false } } : { ...mp2, cmd: { ...mp2.cmd, ask: true } }
  }
  const plan = planRaw(raw, ctx)
  if (!ctx.confirm || !plan) return plan
  // D-903 이어받은 쓰는 일은 한 번 누르게
  if (plan.kind === 'todo') return { ...plan, ask: true }
  if (plan.kind === 'fee' || plan.kind === 'doc-tick' || plan.kind === 'sent-tick' || plan.kind === 'doc-date') return { ...plan, cmd: { ...plan.cmd, sure: false } } as CommandPlan
  // D-904 바로 바뀌던 일(영업 단계 · 업체 정보 · 메모 · 할 일 고치기)도 이어받았으면 한 번 누르게 — 누구 것 · 어느 줄인지 보여 준 뒤에
  if (plan.kind === 'stage' || plan.kind === 'client-edit' || plan.kind === 'memo' || plan.kind === 'todo-edit' || plan.kind === 'money-write' || plan.kind === 'money-fix' || plan.kind === 'goal') return { ...plan, cmd: { ...plan.cmd, ask: true } } as CommandPlan
  return plan
}

function planRaw(raw: string, ctx: PlanContext): CommandPlan | null {
  // D-851 띄어쓰기 없이 적은 말('택시비2만원적어줘') — 띄어 쓴 꼴로 고쳐 먼저 읽고, 안 읽히면 적은 그대로
  const spaced = respace(raw, ctx.clients.map((c) => c.companyName.replace(/\(주\)|㈜|주식회사|\s/g, '')))
  if (spaced !== String(raw ?? '').trim()) {
    const p = planSpoken(spaced, ctx)
    if (p) return p
  }
  return planSpoken(raw, ctx)
}

function planSpoken(raw: string, ctx: PlanContext): CommandPlan | null {
  // D-835 존댓말 끝말은 반말과 같게(plainSpeech) · 그래도 안 읽히면 뜻이 같은 다른 말끝으로 한 번 더(rephrasings — 처음 읽히는 것)
  // D-836 앞뒤 군말을 떼고('음 … 좀') · 때를 이르는 다른 말('금일 · 명일 · 담주')을 아는 말로 — 그다음 말끝
  // D-898 해까지 적은 날짜('2026-12-20 · 2027.3.2')는 'YYYY년 M월 D일' 한 꼴로 먼저(날짜 읽는 곳들이 그 꼴을 안다)
  const said = plainSpeech(trimFillers(plainWords(yearDates(normalizeSpoken(raw)))))
  const tryForms = (s: string): CommandPlan | null => {
    for (const alt of [...pleaseForms(s), ...wishForms(s), s, ...rephrasings(s)]) {
      const p = planAll(plainSpeech(alt), ctx)
      if (p) return p
    }
    return null
  }
  let plan: CommandPlan | null = tryForms(said)
  // D-967 '…뭐였지' 는 지난 일을 묻는 꼴('뭐였어')로 읽는다(D-963) — 그런데 예전처럼 '뭐야' 로 읽어 답이 있던 말('○○ 보유 인증 뭐였지 · 받을 돈 뭐였지')은
  //   예전 답 그대로(지난 기록 · 기록에서 찾기는 예전에 답이 없던 말에만 — 다른 길잡이를 가로채지 않게)
  if (/(?:뭐였어|뭐였더라|뭐더라)$/.test(said) && (!plan || plan.kind === 'recall' || plan.kind === 'history')) {
    const old = tryForms(said.replace(/(?:뭐였어|뭐였더라|뭐더라)$/, '뭐야'))
    if (old && old.kind !== 'recall' && old.kind !== 'history') plan = old
  }
  // D-844 메모 글은 사람이 한 말 그대로 — 말끝을 반말로 고친 것(plainSpeech '보냈습니다 → 보냈어 · 있음 → 있어')은 알아듣는 데만 쓰고 적는 글에는 쓰지 않는다
  if (plan?.kind === 'memo') {
    const kept = memoCommand(trimFillers(plainWords(normalizeSpoken(raw))), ctx.clients, ctx.aliases ?? {})
    // (날짜 꼴만 바뀐 것은 같은 글이다 — 길이는 같은 꼴로 견준다 D-898)
    if (kept && yearDates(kept.content).length >= plan.cmd.content.length - 2) plan = { kind: 'memo', cmd: { ...plan.cmd, content: kept.content } }
  }
  // D-842 '○○ 어디 있어 · 어디야' — 화면 · 기능이 어디 있는지 묻는 말이다. 그 이름으로 일을 시작하지 않는다
  //   ('블로그 홍보 글 만들기 어디 있어' 가 콘텐츠 초안을 뽑고 · '지원사업 알림 어디 있어' 가 지원사업 판정을 돌렸다) — 화면 찾기가 받게 비워 둔다.
  //   업체 · 서류 이야기('한솔테크 어디 있어 · 사업자등록증 어디 있어')는 그대로.
  //   어느 업체냐는 물음('계약한 업체 어디야 · 서류 덜 받은 곳 어디야')도 그대로.
  // D-868 순위를 묻는 말('가장 오래된 미수금 어디야 · 가장 최근 계약 어디야')의 '어디' 는 화면이 아니라 업체다
  const ranks = plan?.kind === 'list' && plan.ask.key === 'rank'
  // D-955 '내일 첫 미팅 어디야 · 다음 약속 어디야' 의 '어디' 는 약속 자리다(화면이 아니다)
  const apptWhere = plan?.kind === 'schedule' && /(?:첫|마지막|다음)\s*(?:미팅|약속|일정|방문)/.test(said)
  if (plan && !ranks && !apptWhere && WHERE_SCREEN.test(said) && !WHICH_CLIENT.test(said) && WHERE_DROP.has(plan.kind) && findClients(said, ctx.clients, ctx.aliases ?? {}).length === 0 && !ctx.focusClientId) return null
  // '○○ 봅시다 · 볼까요' 는 한 장으로 답하는 물음으로 읽힐 때만(만나자는 말일 수 있다 — 화면을 열거나 무엇을 바꾸지 않는다)
  if (!plan) {
    for (const alt of lookForms(said)) {
      const p = planAll(alt, ctx)
      if (p && LOOK_KINDS.has(p.kind)) plan = p
    }
  }
  // '○○이 어떻게 되나요 · ○○ 확인해 주세요 · ○○요' — 돌려 묻는 꼴은 읽기만 하는 답으로 읽힐 때만
  // D-836 다르게 부른 낱말('수익 · 문서 · 회의 · 사장님 · 고객사')도 읽기만 하는 답으로 읽힐 때만
  if (!plan) {
    for (const alt of [...askForms(said), ...wordForms(said)]) {
      const p = planAll(alt, ctx)
      // '○○ 확인해 주세요' 가 '○○ 보여 줘' 로 읽혀 그 화면을 여는 것까지는 받는다(읽기만 — 무엇을 바꾸지 않는다)
      if (p && (LOOK_KINDS.has(p.kind) || p.kind === 'client' || (p.kind === 'open' && /보여 줘[\s?.!~…]*$/.test(alt)))) {
        plan = p
        break
      }
    }
  }
  if (!plan || !ctx.basic || !isProModule(plan)) return plan
  // D-819 고객 계정에 닫힌 화면을 '열어 줘 · 만들어 줘' 라고 하면 — 엉뚱한 AI 답 대신 '아직 열려 있지 않아요' 한 장(묻는 말 · 계산은 예전처럼 보통 물음으로)
  // 시킨 말일 때만 — '가지급금 정리에 관심 있다고 하심' 같은 메모 · 묻는 말은 예전처럼 보통 물음으로(닫힌 화면 안내로 가로채지 않는다)
  return plan.kind === 'open' && CLOSED_VERB.test(said) ? { kind: 'account', ask: { kind: 'closed', heard: plan.heard, label: plan.label } } : null
}

/** D-903 '전체' 를 답하는 읽기 갈래 — 업체 하나를 가리켜 물었는데('거기 · 그 업체') 가리킬 업체를 모르면 이 답들로 가로채지 않는다(대화로) */
const REF_DROP = new Set<CommandPlan['kind']>(['schedule', 'list', 'money', 'week', 'brief', 'notices', 'inbox', 'grants'])

/** '전체' 답인가(그 업체 것으로 읽힌 일정 · 지원사업은 아니다) */
const answersAll = (plan: CommandPlan): boolean => REF_DROP.has(plan.kind) && !((plan.kind === 'schedule' && !!plan.query.clientId) || (plan.kind === 'grants' && !!plan.ask.clientId))

/**
 * D-903 가리키는 말('거기 · 그 업체 · 이 업체 · 해당 업체') —
 *   고른 업체가 있으면: 가리키는 말을 떼고 예전처럼 고른 업체로 읽는다(조언 거름 같은 규칙 그대로) —
 *     그런데 '전체' 답으로 읽혔으면('그 업체 할 일 뭐 있어' 가 오늘 일정 전체로) 그 업체 이름을 넣어 다시 읽는다
 *   없으면: 그대로 읽되 '전체' 답으로 읽히면 받지 않는다(앞 말의 업체는 이어 묻기 followUp 이 먼저 붙인다 · 못 붙였으면 대화가 받는다)
 */
function planAll(raw: string, ctx: PlanContext): CommandPlan | null {
  const text = normalizeSpoken(raw)
  const rest = stripClientRef(text)
  if (rest === null || rest.length < 2 || findClients(text, ctx.clients, ctx.aliases ?? {}).length > 0) return planNamed(raw, ctx)
  const focus = ctx.focusClientId ? ctx.clients.find((c) => c.id === ctx.focusClientId) : undefined
  if (focus) {
    const mine = planNamed(rest, ctx)
    if (!mine || !answersAll(mine)) return mine
    const named = planNamed(`${focus.companyName} ${rest}`, ctx)
    return named && !answersAll(named) ? named : null
  }
  const plan = planNamed(raw, ctx)
  if (!plan || answersAll(plan)) return null
  // D-904 가리킬 업체를 모르는데 쓰는 일로 새지 않게 — 가리키는 말이 이름 · 낱말로 읽혀 엉뚱한 곳에 적혔다
  //   '그 업체 매출 30억으로 적어 줘' → 내 장부에 '업체' 라는 이름의 들어온 돈 30억 · '그 업체 계약했어' → '업체 계약' 할 일 끝내기
  if (plan.kind === 'money-write') {
    // 쓴 돈은 업체 것이 아니다 — 가리키는 말만 이름에서 뺀다('거기 주차비 5천 원 썼어') · 들어온 돈 · 매출은 누구 것인지 모르면 적지 않는다(대화가 받는다)
    const bare = planNamed(rest, ctx)
    return bare?.kind === 'money-write' && bare.cmd.kind === 'expense' ? bare : null
  }
  if (plan.kind === 'todo-edit') {
    // 흔한 끝냄 말('계약했어 · 보냈어')은 그 업체에 있었던 일이다 — 낱말이 겹치는 할 일을 끝내지 않는다 · 분명히 시킨 말은 가리키는 말을 뺀 낱말로 찾는다
    if (plan.cmd.casual) return null
    const bare = planNamed(rest, ctx)
    // 가리키는 말을 떼면 할 일 고치기로 안 읽히는 말('그 업체 중요 표시해 줘')은 가리키는 말이 찾는 낱말이었다 — '업체' 가 든 할 일을 찾지 않는다
    if (bare?.kind !== 'todo-edit') return null
    // 가리키는 말을 떼면 '오늘 할 일 전부 · 아무 할 일' 이 되는 말('거기 할 일 다 내일로 · 거기 거 내일로 미뤄 줘')은 넓혀 읽지 않는다 — 그 업체 것만 하라는 말이다
    return bare.cmd.all || (bare.cmd.words.length === 0 && !bare.cmd.recent) ? null : bare
  }
  return plan
}

/**
 * D-1128 목표를 말했는데 다 못 알아들은 말이 그 회사의 지금 숫자로 적히지 않게 — '올해 목표 직원 두 명 더 …' 가 직원 수를 2명으로 바꿨다.
 * 회사 정보를 고치는 말로 읽혔으면 고치지 않고 그 업체의 올해 목표를 연다(적는 것은 사람이).
 */
function planNamed(raw: string, ctx: PlanContext): CommandPlan | null {
  const plan = planNamedAll(raw, ctx)
  if (plan?.kind !== 'client-edit' || plan.cmd.svc || plan.cmd.monthly || plan.cmd.feeWords || !/목표/.test(raw)) return plan
  const c = ctx.clients.find((x) => x.id === (plan.cmd as { clientId?: string }).clientId)
  // '목표설계사무소 직원 12명으로' — 이름 속 목표는 목표가 아니다
  const said = c ? withoutClientWord(raw, c.companyName) : raw
  if (!/목표/.test(said) || /목표\s*(?:일|날짜)/.test(said)) return plan
  return c ? { kind: 'open', path: `/ops/clients/${encodeURIComponent(c.id)}?goals=1`, label: '올해 함께 이룰 것', heard: `${c.companyName} 올해 목표`, toast: '올해 목표를 열었어요 — 말씀하신 것을 골라 적어 주세요(회사 정보는 그대로예요)' } : null
}

function planNamedAll(raw: string, ctx: PlanContext): CommandPlan | null {
  const text = normalizeSpoken(raw)
  if (text.length < 2) return null
  // D-780 말에 업체 이름이 없고 고른 업체가 있으면 — 업체 일을 읽는 길잡이에는 그 이름을 앞에 붙여 준다(scoped)
  const named = findClients(text, ctx.clients, ctx.aliases ?? {})
  // D-967 '어제 통화한 업체 어디야 · 골프 얘기한 고객 누구였지' 는 어느 업체냐는 물음 — 고른 업체에 붙이지 않는다(그 업체 주소로 답했다)
  const whichAsk = /(?:한|했던|하던|던|는|있는|없는)\s*(?:업체|고객|고객사|곳|회사|대표님?)\s*(?:은|는|이|가)?\s*(?:어디|누구|어느)/.test(text)
  const focus = named.length === 0 && ctx.focusClientId && !whichAsk ? ctx.clients.find((c) => c.id === ctx.focusClientId) : undefined
  const scoped = focus ? `${focus.companyName} ${text}` : text
  // D-857 업체 이름 없이(고른 업체로) 조언을 구한 말('이 업체 다음에 뭐 하면 돼? · 뭐 하면 좋을까')은 남은 일 한 장으로 가로채지 않는다 — 그 업체 자료로 대화가 답한다
  const adviceAsk = (a: { kind: string; heard: string }): boolean => !!focus && a.kind === 'info' && /남은 일$/.test(a.heard) && /(하면|할까|될까|좋을까)/.test(text)
  // 0 도움말 · 방금 거 취소 · 설정 말(D-768 · D-769) — 짧고 분명한 말만
  if (helpAsk(text)) return { kind: 'help', basic: ctx.basic === true }
  if (undoCommand(text)) {
    // D-849 무엇인지 말했으면('방금 넣은 할 일 지워 줘') 같이 넘긴다 — 방금 한 일이 다른 종류면 되돌리지 않는다
    const noun = undoNoun(text)
    return noun ? { kind: 'undo', noun } : { kind: 'undo' }
  }
  const setting = settingCommand(text)
  if (setting) return { kind: 'setting', cmd: setting }
  // 0⁗′ 계정 말(D-819) — 문의 · 비밀번호 · 쓰는 법 · 내 자료 내려받기는 그 화면을 열고, 로그아웃은 한 번 누르게. 요금제 · 인사는 고객 계정만(대표 · 팀장 계정에는 요금제가 없고 AI 비서가 있다)
  if (!named.length) {
    if (/^(?:좀\s*)?도와\s*(?:줘요?|주세요)$|^헬프$|^help$/i.test(text)) return { kind: 'help', basic: ctx.basic === true }
    if (supportAsk(text)) return { kind: 'open', path: '/support', label: '문의하기', heard: '문의하기 열기', toast: '문의하기를 열었어요 — 적어 보내면 운영자가 답해 드려요' }
    if (passwordAsk(text)) return { kind: 'open', path: '/settings?pw=1', label: '비밀번호 바꾸기', heard: '비밀번호 바꾸는 곳 열기', toast: '설정을 열었어요 — 새 비밀번호를 두 번 적고 [바꾸기] 를 누르세요' }
    if (guideBareAsk(text)) return { kind: 'open', path: '/guide', label: '사용법 안내', heard: '사용법 안내 열기' }
    // D-824 '내 정보 바꾸고 싶어 · 회사 이름 바꾸고 싶어 · 내 이름 바꿔 줘' — 내 정보 화면(나 · 내 회사)
    if (text.length <= 24 && !negated(text) && (/^(?:내\s*(?:정보|프로필|회사\s*(?:정보|이름)?|이름|상호|브랜드)|(?:우리\s*)?회사\s*이름|상호)\s*(?:를|을|은|는|좀)?\s*(?:어디서\s*|어떻게\s*)?(?:바꾸|바꿔|수정|변경|고치|고쳐|적어|적고|입력)/.test(text) || /^내\s*(?:채널(?:\s*분야)?|분야)\s*(?:를|을|좀)?\s*(?:바꾸고\s*싶|바꿀래|바꿔\s*줘|수정하고\s*싶|고치고\s*싶|고쳐\s*줘)/.test(text)))
      return { kind: 'open', path: '/me', label: '내 정보', heard: '내 정보 열기', toast: '내 정보를 열었어요 — 고치고 [저장] 을 누르세요' }
    // '내 계좌 등록하고 싶어 · 입금 계좌 바꿔 줘' — 받을 계좌 칸으로(고객 계좌 · 번호를 같이 말한 말은 받지 않는다 · 저장은 사람이)
    if (text.length <= 24 && !negated(text) && /^(?:(?:내|제|우리|입금\s*받을|입금|받을)\s*)?계좌(?:\s*번호)?\s*(?:를|을|은|는|좀)?\s*(?:등록|추가|바꾸|바꿔|바뀌|수정|변경|고치|고쳐|적어|적고|넣어|넣고|입력)\D*$/.test(text))
      return { kind: 'open', path: '/me?open=company&at=bank', label: '받을 계좌', heard: '받을 계좌 적는 칸 열기', toast: '받을 계좌 칸을 열었어요 — 적고 [저장] 을 누르세요' }
    if (exportAsk(text)) return { kind: 'open', path: '/settings?tab=data', label: '내 자료 내려받기', heard: '자료 내려받는 곳 열기', toast: '설정 › 데이터를 열었어요 — [전체 내려받기] 를 누르세요' }
    const out = signoutAsk(text)
    if (out) return { kind: 'account', ask: out }
    if (ctx.basic) {
      const acct = planAsk(text) ?? teamAsk(text) ?? chatAsk(text)
      if (acct) return { kind: 'account', ask: acct }
    }
  }
  // 0⁗ 화면 손짓(D-802) — '뒤로 가 줘' · '새로 고침 해 줘' · '맨 위로' · '인쇄해 줘'(그 말뿐일 때만)
  if (!named.length) {
    const nav = navCommand(text)
    if (nav) return { kind: 'nav', cmd: nav }
    // D-803 '백업 받아 줘' — 백업은 파일을 내려받는 일이라 그 단추가 있는 곳을 연다(설정 › 데이터)
    if (BACKUP.test(text) && text.length <= 24) return { kind: 'open', path: '/settings?tab=data', label: '백업 · 데이터', heard: '백업 받는 곳 열기', toast: '설정 › 데이터를 열었어요 — [백업 내려받기] 를 누르세요' }
  }
  // D-814 이름으로 부르지 않는 두 곳 — '팀장 초대해 줘'(설정 › 작업공간 — 초대는 사람이 누른다) · '상담 신청 링크 줘'(마케팅 › 기초 7가지에 그 주소 · 복사 단추)
  if (!named.length && text.length <= 24 && !negated(text) && !askish(text)) {
    if (/(팀장|구성원|직원|동료|사람)\s*(?:을|를|좀)?\s*초대\s*(?:좀\s*)?(?:해\s*줘|해줘|해\s*주세요|하자|할래|하고\s*싶어|보내\s*줘)/.test(text)) return { kind: 'open', path: '/settings?tab=workspace', label: '작업공간 · 초대', heard: '초대하는 곳 열기', toast: '설정 › 작업공간을 열었어요 — 이메일을 적고 [초대 보내기] 를 누르세요', pro: true }
    if (/(?:상담\s*신청|내\s*상담)\s*(?:링크|주소)\s*(?:가|는|이|좀|를|을|하나)?\s*(?:줘|주세요|알려|복사|보여|뭐야|뭐지|뭐였지|어디|만들어|만들고|새로\s*만들)/.test(text)) return { kind: 'open', path: '/marketing/basics', label: '고객 모으기 기초 7가지', heard: '상담 신청 링크 있는 곳 열기', toast: '기초 7가지를 열었어요 — 상담 신청 링크를 여기서 만들고 복사해요' }
  }
  // D-832 이름으로 부르지 않는 두 곳 더 — '고객 모으는 법 알려 줘 · 마케팅 뭐부터 해야 해'(기초 7가지) · '내 분야는 세무 컨설팅이야 · 내 채널 알려 주고 싶어'(내 정보 — 적어 두면 모든 AI 가 같이 쓴다)
  if (!named.length && text.length <= 30 && !negated(text)) {
    if (/^(?:고객|손님|의뢰인)\s*(?:을|를|은|는)?\s*(?:어떻게\s*)?(?:모으는\s*(?:법|방법)|모아(?:요|야\s*(?:해|돼))?|모으지|모을까|늘리는\s*(?:법|방법))|^(?:마케팅|홍보)\s*(?:은|는|을|를)?\s*(?:뭐|뭘|무엇|어디서)\s*부터\s*(?:해|하면|해야|시작|할까)|^(?:마케팅|홍보)\s*(?:(?:은|는|을|를)\s*)?(?:(?:어떻게|어디서|어디부터)\s*)?시작(?:하는\s*(?:법|방법)|해|하지|할까|하면)/.test(text))
      return { kind: 'open', path: '/marketing/basics', label: '고객 모으기 기초 7가지', heard: '고객 모으기 기초 열기', toast: '기초 7가지를 열었어요 — 위에서부터 하나씩 하면 돼요' }
    if (/^(?:내|제|나의)\s*(?:전문\s*)?(?:분야|업종|직업|하는\s*일|채널)(?:은|는)\s*\S.{0,18}(?:이야|야|예요|이에요|에요|입니다|임)$|^(?:내|제)\s*(?:분야|채널|하는\s*일)\s*(?:을|를|좀)?\s*(?:알려\s*주고\s*싶|적고\s*싶|등록하고\s*싶|바꾸고\s*싶|알려\s*줄게|알려\s*주려고)/.test(text))
      return { kind: 'open', path: '/me', label: '내 정보', heard: '내 정보 열기', toast: '내 정보를 열었어요 — 내 분야를 적어 두면 모든 AI 가 같이 써요' }
  }
  // 0‴ 지금(D-795) — 작업판에 돌아가는 일 · 날짜와 시각(업체 이름이 없는 짧은 말만)
  if (!named.length) {
    const now = nowAsk(text)
    if (now) return { kind: 'now', ask: now }
    // D-861 날짜를 묻는 말('이번 주 금요일이 며칠이야 · 설날까지 며칠 남았어') — 날짜 말 읽기 · 공휴일 표 그대로 한 장
    const date = dateAsk(text, ctx.today)
    if (date) return { kind: 'now', ask: date }
  }
  // 0‴′ 서류 발급처(D-825) — '사업자등록증은 어디서 떼 · 납세증명서 어디서 발급받아'(서류 이름 + 묻는 꼬리가 둘 다 있을 때만 · 업체 이름이 있어도 답은 같다)
  const where = docWhereAsk(text)
  if (where) return { kind: 'doc-where', ask: where }
  // D-1079 '고객들한테 올해 달라진 거 알려 줘 · 최저임금 오른 거 고객들에게 보내자' — 같은 창의 제도 안내
  if (!named.length && !negated(text) && newsTellAsk(text, ctx.today)) return { kind: 'open', path: greetPath('law'), label: '올해 달라진 것 안내', heard: '고객에게 올해 달라진 것 알리기', toast: '해당되는 것만 분마다 골라 두었어요 — 보낸 분은 [보냈어요] 로 적어요' }
  // D-1079 올해 달라진 것 — '올해 최저임금 얼마야 · 국민연금 몇 프로야 · 올해 뭐 달라졌어'(공식 문서로 확인한 표 그대로 · 계산 · 콘텐츠 · 적는 말은 아래 길)
  const news = negated(text) ? null : newsAsk(text, ctx.today, named.length || !ctx.focusClientId || !/해당|알려\s*(?:드릴|줄)/.test(text) ? named : [ctx.focusClientId])
  if (news) return { kind: 'news', ask: news }
  // D-1109 '주주총회 준비할 고객 누구야 · 한솔테크 주총 안내 써 줘'(창) · '주주총회에서 뭐 정해야 돼 · 임원 임기 언제 끝나'(한 장)
  if (!negated(text) && named.length <= 1) {
    if (agmTellAsk(text)) return { kind: 'open', path: greetPath('agm', named[0] ?? ''), label: '주주총회 준비 안내', heard: '주주총회 준비할 고객 보기', toast: '총회에서 정하실 것을 회사마다 골랐어요 — 보낸 분은 [보냈어요] 로 적어요' }
    if (agmAsk(text)) return { kind: 'news', ask: { ids: [], agm: /임기/.test(text) ? 'term' : 'meet', ...(named[0] ? { clientId: named[0] } : {}) } }
  }
  // D-1108 '직원 5명 되면 뭐 달라져 · 한솔테크 직원 늘면 뭐 챙겨야 돼' — 직원 수 문턱 표 그대로
  const staff = negated(text) ? null : staffAsk(text, named)
  if (staff) return { kind: 'news', ask: { ids: [], ...staff } }
  // D-1120 전문가에게 넘긴 일 — '세무사한테 넘긴 일 뭐 있어'(목록 · 업체를 말했으면 그 업체 창) · '○○ 특허 출원 변리사 김정훈한테 맡겼어'(칸을 채운 창 · 저장은 사람이)
  const gaveTo = named.length === 1 ? named[0] : focus && !named.length ? focus.id : ''
  const handAsk = named.length <= 1 ? handedAsk(text) : null
  const handSaid = gaveTo && !handAsk ? handedSaid(text, [ctx.clients.find((c) => c.id === gaveTo)?.companyName ?? '', ...Object.keys(ctx.aliases ?? {}).filter((a) => ctx.aliases?.[a] === gaveTo)], ctx.today) : null
  if (handAsk && !named.length) return { kind: 'list', ask: { key: 'handed', role: handAsk.role, heard: `${handAsk.role ? EXPERT_SAY[handAsk.role] : '전문가'}에게 넘긴 일` } }
  if (handAsk || handSaid) {
    const name = ctx.clients.find((c) => c.id === gaveTo)?.companyName ?? '업체'
    const q = handSaid ? `new&hr=${handSaid.role}${handSaid.name ? `&hn=${encodeURIComponent(handSaid.name)}` : ''}${handSaid.what ? `&ht=${encodeURIComponent(handSaid.what)}` : ''}${handSaid.on ? `&hd=${handSaid.on}` : handSaid.askOn ? '&hd=ask' : ''}` : '1'
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(gaveTo)}?handed=${q}`, label: `${name} · 전문가에게 넘긴 일`, heard: `${name} 전문가에게 넘긴 일${handSaid ? ' 적기' : ''}`, toast: handSaid ? `${name} — 들은 대로 채웠어요. 맞으면 [이미 넘겼어요] 를 눌러 주세요` : `${name} — 전문가에게 넘긴 일을 열었어요` }
  }
  // D-1121 가는 김에 들를 곳 — '내일 청주 가는데 들를 데 있어 · ○○ 가는 김에 들를 곳'
  //   말한 지역 이름이 업체 이름의 앞부분과 겹치면('대전' · 대전메디칼) 지역이다 — 업체는 이름을 다 말했을 때만 앞선다
  const fullNames = (id: string) => [companyCore(ctx.clients.find((c) => c.id === id)?.companyName ?? ''), ...Object.keys(ctx.aliases ?? {}).filter((a) => ctx.aliases?.[a] === id)].filter((n) => n.length >= 2 && text.includes(n))
  const near = nearAsk(text, ctx.today, named.flatMap(fullNames))
  const nearFull = near ? named.filter((id) => fullNames(id).length) : []
  if (near && nearFull.length <= 1 && (near.area || named.length <= 1)) {
    const at = nearFull[0] ?? (near.area ? '' : (named[0] ?? (near.day || near.unread ? '' : (focus?.id ?? ''))))
    return { kind: 'list', ask: { key: 'near', nearDay: near.day, ...(at ? { nearClient: at } : { nearPlace: near.place, ...(near.area ? { nearArea: near.area } : {}), ...(near.cities ? { nearCities: near.cities } : {}), ...(near.unread ? { nearUnread: near.unread } : {}) }), heard: '가는 김에 들를 곳' } }
  }
  // D-1007 약속 결과 — '○○ 방문 취소됐어 · 취소해 줘' 는 그 업체 약속 결과 창으로(창에서 사람이 저장 — 말로 지우지 않는다) · 적어 둔 약속이 없으면 아래 안내 그대로
  //   ('○○ 방문했어 · 미뤄졌어' 는 할 일 끝내기 · 옮기기 자리에서 맞는 할 일이 먼저)
  const apptAt = (moved?: { date?: string; time?: string }) => apptSaid(text, ctx.clients, ctx.aliases ?? {}, ctx.focusClientId ?? null, ctx.today, moved, ctx.nowMin ?? localNowMin(ctx.today))
  const said = apptAt()
  const apptOpen = (a: NonNullable<ReturnType<typeof apptAt>>): CommandPlan => ({ kind: 'open', path: a.path, label: `${a.name} 약속 결과`, heard: `${a.name} — 약속 결과 남기기`, toast: `${a.name} 약속 결과 — 맞으면 저장을 누르세요` })
  //   '방문했는데 못 만났어 다음 주에 다시 가기로 했어' 처럼 들은 말이 같이 있으면 창으로 가로채지 않는다(말한 것이 사라지지 않게 — 아래 기록 판이 받는다)
  if (said?.open === 'canceled' || ((said?.open === '1' || said?.open === 'missed') && !debriefCommand(text, ctx.clients, ctx.aliases ?? {}, ctx.focusClientId ?? null, ctx.today))) return apptOpen(said)
  // 0″ 지우라는 말(D-777) — 말로는 지우지 않는다('방금 … 지워 줘' 는 위에서 취소로)
  const refuse = refuseAsk(text, ctx.clients, ctx.aliases ?? {})
  if (refuse) return { kind: 'refuse', cmd: refuse }
  // 0′°° 맡기기(D-909) — '○○ 서류 다 받을 때까지 챙겨 줘 · 잔금 받을 때까지 · 계약까지 · 정책자금 끝까지' · '맡긴 일 어떻게 돼 가'
  //   (할 일 넣기 · 업체 한 줄 · 수금보다 먼저 — '잔금 받을 때까지 챙겨 줘' 가 수금 확인으로 · '서류' 가 업체 서류 한 줄로 가지 않게)
  // D-919 미팅 · 통화 뒤 한 마디('한솔테크 미팅했는데 다음 주 화요일 2차 미팅 하기로 했어') — 그 업체 기록 판(붙여 넣은 글의 기록 판과 같은 길 · 한 번 누르게)
  const debrief = debriefCommand(text, ctx.clients, ctx.aliases ?? {}, ctx.focusClientId ?? null, ctx.today)
  if (debrief) return { kind: 'paste', cmd: debrief }
  if (goalListAsk(text)) return { kind: 'goals' }
  // D-960 기억 묻기 — '기억' 이라는 말을 한 것만(업체 최근 기록 '○○ 지난번에 뭐라고 했지' 는 그대로 history)
  const mem = memoryAsk(text, ctx.clients, ctx.aliases ?? {})
  if (mem) return { kind: 'memory', ask: mem }
  if (remindListAsk(text)) return { kind: 'reminders' }
  // D-912 성과 한 장 — '이번 달 성과 알려 줘 · 지난달 실적'(업체 이름이 없을 때만 — '○○ 성과 보고서' 는 그 업체 화면)
  if (!findClients(text, ctx.clients, ctx.aliases ?? {}).length) {
    const perf = perfAsk(text, ctx.today)
    if (perf) return { kind: 'perf', ask: perf }
    // D-953 '이번 주 몇 편 올렸어 · 오늘 올린 글 뭐야' — 글 보관함의 [올렸어요] 표시로(전에는 할 일 끝내기로 읽혔다)
    const posted = postedAsk(text)
    if (posted) return { kind: 'posted', ask: posted }
  }
  const goal = goalCommand(scoped, ctx.clients, ctx.aliases ?? {}, ctx.today)
  if (goal) return { kind: 'goal', cmd: goal }
  // 0′° 방금 적은 돈 고치기(D-905) — '방금 적은 돈 3만 원으로 고쳐 줘'(이어 묻기가 '아니 3만 원 · 그거 어제 쓴 거야' 를 이 꼴로 넘긴다 · 할 일 옮기기 · 업체 정보 고치기보다 먼저)
  const mfix = moneyFixCommand(text, ctx.today)
  if (mfix) return { kind: 'money-fix', cmd: mfix }
  // D-1128 '○○ 올해 목표 …' — '올해 목표 매출 15억으로 적어 줘' 가 올해 예상 매출 칸으로 가지 않게 · 아는 낱말로만 된 말일 때만
  //   '올해컴퍼니 · 목표설계' 같은 이름과 헷갈리지 않게 그 낱말은 빼고 업체를 찾는다
  const goalNamed = /목표|이룰|이루/.test(text) ? findClients(text.replace(/올해|새해|내년|목표/g, ' '), ctx.clients, ctx.aliases ?? {}) : []
  const goalClient = (goalNamed.length === 1 ? ctx.clients.find((c) => c.id === goalNamed[0]) : undefined) ?? (goalNamed.length === 0 && ctx.focusClientId ? ctx.clients.find((c) => c.id === ctx.focusClientId) : undefined)
  const yearGoal = goalClient ? goalWords(goalNamed.length ? withoutClientWord(text, goalClient.companyName) : text, ctx.today) : null
  if (goalClient && yearGoal) {
    const q = `${yearGoal.kind ? `&gk=${yearGoal.kind}` : ''}${yearGoal.target ? `&gt=${yearGoal.target}` : ''}${yearGoal.more ? `&gm=${yearGoal.more}` : ''}${yearGoal.cert ? `&gc=${yearGoal.cert}` : ''}`
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(goalClient.id)}?goals=${yearGoal.year}${q}`, label: '올해 함께 이룰 것', heard: `${goalClient.companyName} ${yearGoal.year}년 목표`, toast: `${goalClient.companyName} ${yearGoal.year}년 목표를 열었어요` }
  }
  // 0′ 메모 · 비용/매출 적기(D-769) — '오늘 주유비 6만 원 비용으로 적어 줘' 가 할 일로 가지 않게 할 일보다 먼저
  const memo = memoCommand(scoped, ctx.clients, ctx.aliases ?? {})
  if (memo) return { kind: 'memo', cmd: memo }
  // D-959 남긴 일 끝내기 — '스레드 올렸어'(글 보관함 [올렸어요]) · '넷플릭스 해지했어'(정기 결제 해지) — 메모보다 뒤 · 할 일 끝내기보다 먼저 · 늘 한 번 누르게
  const postMark = postMarkCommand(text, ctx.clients, ctx.aliases ?? {})
  if (postMark) return { kind: 'post-mark', cmd: postMark }
  const subEnd = subEndCommand(text, ctx.clients, ctx.aliases ?? {})
  if (subEnd) return { kind: 'sub-end', cmd: subEnd }
  // D-800 골라 둔 업체가 있으면 '매출 30억으로 적어 줘' 는 그 회사의 숫자다 — 이름 없는 말이 내 장부(들어온 돈 30억)로 가기 전에
  //   ('강의료 50만 원 매출로 적어 줘' 처럼 '매출로 · 비용으로' 갈래를 말한 것은 내 장부 그대로)
  if (focus && !/(?:매출|수입|비용|지출|경비)\s*(?:으로|로)(?:\s|$)/.test(text)) {
    const fact = clientEditCommand(scoped, ctx.clients, ctx.aliases ?? {}, ctx.today)
    if (fact?.field === 'fact') return { kind: 'client-edit', cmd: fact }
  }
  // D-1019 '○○ 자문료 매달 25일 30만 원 받기로 했어' — 내 장부의 한 줄 · 매달 할 일이 아니라 그 업체의 매달 받는 돈(늘 한 번 누르게)
  const monthly = monthlyFeeCommand(scoped, ctx.clients, ctx.aliases ?? {})
  if (monthly) return { kind: 'client-edit', cmd: monthly }
  const mw = moneyWrite(text, ctx.today, ctx.clients, ctx.aliases ?? {})
  if (mw) return { kind: 'money-write', cmd: mw }
  // D-840 돈 두 가지를 이어 말한 것('택시비 2만 원 적고 점심값 만 원도 적어 줘')은 한 줄로도 · 할 일 두 줄로도 읽지 않는다 — 이어 말하기(compound)가 한 가지씩 나눠 읽는다
  if (spokenWons(text).length >= 2 && moneyWrite(text, ctx.today, ctx.clients, ctx.aliases ?? {}, true)) return null
  // 1⁻ 서류 날짜 적기(D-891) — '○○ 벤처확인서 유효기간 2029년 12월 9일로 적어 줘' 가 할 일로 가지 않게 그보다 먼저(전에는 엉뚱한 날의 할 일이 생겼다)
  if (!ctx.skip?.includes('doc-date')) {
    const dd = docDate(scoped, ctx.clients, ctx.aliases ?? {}, ctx.today)
    if (dd) return { kind: 'doc-date', cmd: dd }
    // 그 꼴인데 업체 · 날짜를 못 읽었으면(없는 날짜 · 업체 이름 없음) 할 일로 넣지 않는다 — 대화가 받는다
    if (docDateLike(scoped)) return null
  }
  // 1 할 일 넣기
  // D-940 날짜 · 시각을 하나도 안 말한 '○○ 방문 일정 잡아 줘 · 미팅 일정 잡아 줘' 는 오늘 할 일로 바로 넣지 않는다 — 약속을 잡으라는 할 일(D-911 과 같은 판 · 한 번 누르게)
  if (/(?:미팅|약속|상담|통화|방문|회의|면담)\s*(?:날짜|날|시간|일정|자리)\s*(?:을|를|좀|도)?\s*(?:한\s*번\s*)?(?:잡아|잡자|정해)/.test(scoped) && !dateOfTalk(scoped, ctx.today) && !/(?:오늘|내일|모레|글피|이번|다음|다다음|담주|요일|\d+\s*(?:일|월|시))/.test(scoped)) {
    const arrange0 = meetArrange(scoped, ctx.today, ctx.clients, ctx.aliases ?? {})
    if (arrange0) return { kind: 'todo', items: [arrange0], ask: true }
  }
  // D-948 '정기 결제 넷플릭스 17000원 추가해 줘 · 매달 나가는 돈 추가해 줘 사무실 월세 80만 원 · 구독료 등록해 줘' — 매출 · 비용 화면의 정기 결제 칸(넣는 것은 그 칸에서 — 전에는 '나가는 돈' 반복 할 일 12줄이 들어갔다)
  if (!named.length && !negated(text) && !askish(text) && /(정기\s*(?:결제|지출|구독)|구독\s*(?:료|서비스)?|(?:매달|매월|다달이)\s*(?:나가는|빠져나가는|내는)\s*(?:돈|비용)|고정\s*(?:비|비용|지출)|자동\s*이체)/.test(text) && /(추가|넣어|등록|적어|올려)/.test(text) && !/(일정|할\s*일|어떻게|방법|하는\s*법|어디서|어디에)/.test(text))
    return { kind: 'open', path: '/money?tab=subs', label: '정기 결제', heard: '정기 결제 넣는 곳 열기', toast: '매출 · 비용 › 정기 결제를 열었어요 — [추가] 로 이름 · 금액 · 결제일을 넣으세요' }
  // D-1044 '새해 인사 보내 줘 · 고객들한테 설 인사 돌리자' — 인사 창(한 분씩 사람이 보낸다)
  const wish = named.length || negated(text) ? null : greetAsk(text)
  if (wish) return { kind: 'open', path: greetPath(wish), label: '고객 인사', heard: '새해 · 명절 인사 보내기', toast: '한 분씩 넘기며 보내세요 — 보낸 분은 [보냈어요] 로 적어요' }
  // D-1101 '세금 신고 전에 확인할 고객 누구야' — 세금 신고 전 확인 창
  const taxOf = named.length === 1 && !negated(text) ? ctx.clients.find((c) => c.id === named[0]) : undefined
  if (taxOf && filingAsk(withoutClientWord(text, taxOf.companyName))) return { kind: 'open', path: greetPath('tax', taxOf.id), label: '세금 신고 전 확인', heard: `${taxOf.companyName} 세금 신고 전에 전할 글 보기`, toast: '세무사께 전할 글이에요 — 보냈으면 [보냈어요] 로 적어요' }
  if (!named.length && !negated(text) && filingAsk(text)) return { kind: 'open', path: greetPath('tax'), label: '세금 신고 전 확인', heard: '세금 신고 전에 확인할 고객 보기', toast: '고객마다 세무사께 전할 글이 있어요 — 보낸 분은 [보냈어요] 로 적어요' }
  // D-1082 '고객들한테 작년 서류 부탁하자 · 작년 서류 안 받은 업체 어디야' — 지난해 서류 부탁 창
  if (!named.length && !negated(text.replace(/(?:안|못)\s*받은/, '')) && yearDocsAsk(text)) return { kind: 'open', path: greetPath('docs'), label: '지난해 서류 부탁', heard: '고객에게 지난해 서류 부탁하기', toast: '업체마다 없는 서류만 골랐어요 — 한 분씩 넘기며 보내세요' }
  // D-1046 '세무사한테 보낼 자료 만들어 줘 · 부가세 신고 자료 뽑아 줘'
  if (!named.length && !negated(text) && taxPackAsk(text)) return { kind: 'open', path: '/money?tax=1', label: '세무사에게 보낼 자료', heard: '세무사에게 보낼 자료 만들기', toast: '기간을 고르면 매출 · 비용이 엑셀 하나로 모여요' }
  // D-1043 '○○ 미팅 휴대폰 달력에 넣어 줘' — 때를 안 말했으면 새 할 일이 아니라 이미 잡힌 약속을 내 휴대폰 달력으로('한솔테크 미팅 휴대폰' 이라는 할 일이 생겼다)
  if (named.length === 1 && PHONE_CAL.test(text) && (APPT_SAID.test(text) || !/\S\s+\S/.test(text.slice(0, PHONE_CAL.exec(text)?.index ?? 0).trim())) && !TASK_SAID.test(text) && !dateOfTalk(text, ctx.today) && !/\d\s*시|\d:\d{2}/.test(text) && !negated(text) && !askish(text)) {
    const name = ctx.clients.find((c) => c.id === named[0])?.companyName ?? '업체'
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(named[0])}?go=1`, label: `${name} · 약속 나서기`, heard: `${name} 약속 — 내 달력에 넣기`, toast: `${name} — 잡아 둔 다음 약속을 봐요` }
  }
  const todos = todoCommand(text, ctx.today, ctx.clients, ctx.aliases ?? {}, ctx.nowMin ?? localNowMin(ctx.today))
  // D-940 할 말 없이 때만 말한 알림('10분 뒤에 알려 줘 · 내일 오전 9시에 알람 맞춰 줘') — 그 시각 '알림' 한 줄(D-918 과 같은 알림 · 되돌리기)
  if (!todos) {
    const alarm = alarmTodo(text, ctx.today, ctx.nowMin ?? localNowMin(ctx.today))
    if (alarm) return { kind: 'todo', items: [alarm] }
  }
  // D-894 해까지 말한 날짜('2028년 3월 2일 · 2026-12-20 · 2027.3.2')는 날짜 읽기가 아직 해를 못 읽는다(그 달 · 그 날의 다가오는 날로 읽힌다) —
  //   틀린 날에 말없이 넣지 않게 '넣을 할 일' 판에서 한 번 누르게 한다(날짜를 고칠 수 있다)
  if (todos) {
    // D-898 해까지 말한 날짜를 이제 읽는다 — 읽은 날짜가 말한 해 그대로면 바로 넣고, 아니면(지난 날 · 못 읽은 꼴) 예전처럼 한 번 누르게(D-894 안전장치)
    const yr = YEAR_DATE.exec(text)
    const said4 = yr ? /(?:19|20)\d{2}/.exec(yr[0])?.[0] : undefined
    // D-1060 며칠 전에 지난 날('1월 2일에 "12월 29일 미팅 넣어 줘"')은 다가오는 그날(열한 달 뒤)로 읽힌다 — 말없이 넣지 않고 판에서 날짜를 보고
    const far = !said4 && !/내년|명년/.test(text) && MONTH_DAY.test(text) && todos.some((it) => dayGapOf(ctx.today, it.date) > 300)
    const yearOk = (!said4 || todos.some((it) => it.date.startsWith(said4))) && !far
    // D-907 정리하고도 받아 적힌 말 같은 줄이 남았으면 말없이 넣지 않고 판에서 한 번 누르게
    // D-942 느슨한 기한('이번 주 안에 …')으로 넣는 할 일은 읽은 날(기한의 끝)을 판에서 보여 주고 한 번 누르게
    // D-944 그 달의 n번째 요일('매달 첫째 주 월요일')로 만든 날짜도 판에서 보고 한 번 누르게
    return yearOk && !todoLooksSpoken(todos) && !(softTodoSaid(text) && !/(?:일정|할\s*일|스케줄)/.test(text)) && !NTH_WEEKDAY.test(text) ? { kind: 'todo', items: todos } : { kind: 'todo', items: todos, ask: true }
  }
  // 1°° 서류 받음(D-798) — '○○ 사업자등록증 받았어'(돈 이름 · 금액이 있는 말은 아래 수금 확인이 받는다 · '원천징수영수증' 의 '원' 이 돈으로 읽히지 않게 그보다 먼저)
  // D-950 '○○ 재무제표 안 받은 걸로 바꿔 줘' — 받음을 푸는 일은 말로 하지 않는다(거꾸로 받음으로 표시하던 것 · D-896) — 그 업체 서류함을 열어 그 칸에서
  if (named.length === 1 && DOC_NAME.test(scoped) && /(?:안|못|미)\s*받(?:은|음)\s*(?:걸로|것으로|으로|로)\s*(?:해|바꿔|돌려|처리|표시)|받음\s*(?:을|를)?\s*(?:풀어|취소|해제|빼)/.test(scoped)) {
    const nm = ctx.clients.find((c) => c.id === named[0])?.companyName ?? '업체'
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(named[0])}?tab=docs`, label: `${nm} · 서류함`, heard: `${nm} 서류함 열기`, toast: `${nm} 서류함을 열었어요 — 받음을 푸는 것은 그 칸을 펼쳐서 해요(파일이 있는 칸은 받음 그대로)` }
  }
  if (!ctx.skip?.includes('doc-tick')) {
    const doc = docTick(scoped, ctx.clients, ctx.aliases ?? {})
    if (doc) return { kind: 'doc-tick', cmd: doc }
  }
  // D-1050 돌려준 돈 — 수금 탭의 그 줄을 채워 연다(적는 것은 사람이 확인하고)
  const back = refundSaid(scoped, ctx.clients, ctx.aliases ?? {})
  if (back) {
    const nm = ctx.clients.find((c) => c.id === back.clientId)?.companyName ?? '업체'
    const q = new URLSearchParams({ tab: 'fees', refund: String(back.amount ?? 1), ...(back.word ? { refund_of: back.word } : {}) })
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(back.clientId)}?${q}`, label: `${nm} · 수금`, heard: `${nm} 돌려준 돈 적기`, toast: `${nm} 수금 탭이에요 — 돌려준 금액 · 날을 확인하고 적어 주세요` }
  }
  // 1° 수금 확인(D-771) — '○○ 잔금 받았어' · '○○ 계약금 입금 처리해 줘'(할 일 끝내기의 '입금했어' 보다 먼저 · 안 받은 돈이 없으면 부르는 쪽이 보통 물음으로)
  const fee = feeCommand(scoped, ctx.clients, ctx.aliases ?? {})
  if (fee) return { kind: 'fee', cmd: fee }
  // 1°′ 영업 단계 옮기기(D-775 — 날짜가 있는 말은 할 일 옮기기라 받지 않는다) · 업체 정보 고치기(D-776)
  // D-941 '계약 완료' 만 말한 것(업체 이름 없이 · 골라 둔 업체만)은 영업 단계가 아니라 예전처럼 '계약' 할 일 끝내기 — 이름을 말한 '○○ 계약 완료(했어)' 만 계약 완료 창
  // D-988 업무 상태 — '○○ 정책자금 업무 시작해 줘 · ○○ 벤처 끝났어 · ○○ 특허 보류해 줘'(업무 이름이 분명할 때만 · 영업 단계 '보류' 보다 먼저)
  // D-1080 '○○ 중진공 신청 준비해 줘 · ○○ 정책자금 접수했어' — 신청 건 만들기 · 접수(할 일 끝내기보다 먼저)
  const fundCmd = ctx.skip?.includes('client-edit') ? null : fundCommand(scoped, ctx.clients, ctx.aliases ?? {}, !!ctx.basic)
  if (fundCmd) return { kind: 'client-edit', cmd: fundCmd }
  const svcCmd = serviceStatusCommand(scoped, ctx.clients, ctx.aliases ?? {})
  if (svcCmd) return { kind: 'client-edit', cmd: svcCmd }
  const stage = !named.length && /^계약\s*완료\s*[.!~]*$/.test(text) ? null : stageCommand(scoped, ctx.clients, ctx.aliases ?? {})
  if (stage) return { kind: 'stage', cmd: stage }
  // D-944 업체 이름 + 단계 낱말뿐인 말('○○ 이탈 · ○○ 보류 · ○○ 드랍') — 그 칸으로 옮기되 늘 한 번 누르게(전에는 아무 일도 안 됐다)
  if (named.length === 1 && /^\S+(?:\s+\S+)?\s+(?:이탈|보류|드랍|드롭|장기\s*관리)\s*[.!~]*$/.test(text) && !negated(text)) {
    const st2 = stageCommand(`${text.replace(/[.!~]+$/, '')} 처리해 줘`, ctx.clients, ctx.aliases ?? {})
    if (st2) return { kind: 'stage', cmd: { ...st2, ask: true } }
  }
  // D-952 '○○ 1차 미팅 잡혔어 · 첫 미팅 확정됐어'(날짜 없이 — 날짜가 있으면 넣을 할 일 판 D-922) — 영업 보드 '1차 미팅 예정' 칸으로 한 번 누르게
  if (named.length === 1 && /^\S+(?:\s+\S+)?\s+(?:(?:1|일)\s*차|첫)\s*미팅(?:이|은)?\s*(?:잡혔(?:어|다|네)?|잡힘|정해졌어|확정\s*됐어)\s*[.!~]*$/.test(text) && !negated(text)) {
    const st3 = stageCommand(text.replace(/\s*(?:(?:1|일)\s*차|첫)\s*미팅.*$/, ' 1차 미팅 예정 단계로 옮겨 줘'), ctx.clients, ctx.aliases ?? {})
    if (st3) return { kind: 'stage', cmd: { ...st3, ask: true } }
  }
  const edit0 = clientEditCommand(scoped, ctx.clients, ctx.aliases ?? {}, ctx.today)
  if (edit0) return { kind: 'client-edit', cmd: edit0 }
  // 1′°° 보냈어요(D-797) — '○○ 미팅 안내 보냈어' 가 할 일 끝내기('…보냈어')로 읽히기 전에(보낼 안내가 없으면 부르는 쪽이 건너뛰고 다시 읽는다)
  if (!ctx.skip?.includes('sent-tick')) {
    const sent = sentTick(scoped, ctx.clients, ctx.aliases ?? {})
    if (sent) return { kind: 'sent-tick', cmd: sent }
  }
  // 1′° 업체 최근 기록(D-793) — '○○ 최근에 뭐 했어' 가 할 일 끝내기('…했어')로 읽히지 않게 그보다 먼저(지난 일을 묻는 말만)
  const hist = historyAsk(scoped, ctx.clients, ctx.aliases ?? {})
  if (hist) {
    // D-963 낱말을 말한 지난 이야기('○○ 공장 이전 얘기 뭐였지')는 최근 기록 전체보다 그 낱말이 든 줄 — 낱말이 없으면('○○ 어제 뭐라고 했었지') 최근 기록 그대로
    const rc = recallAsk(scoped, ctx.clients, ctx.aliases ?? {})
    if (rc && rc.clientId === hist.clientId) return { kind: 'recall', ask: rc }
    return { kind: 'history', ask: hist }
  }
  // D-791 한 일 돌아보기 — '이번 주에 뭐 했어' 도 할 일 끝내기('…했어')보다 먼저(그 주 기록 한 장 · AI 비서는 이어서 정리)
  if (!named.length) {
    const onDay = weekDayWord(text) ? pastDateOf(text, ctx.today) : null
    const week = weekDayWord(text) && !onDay ? null : weekAsk(text, onDay)
    if (week) return { kind: 'week', ask: week }
    // D-866 하루 마무리 — '오늘 마무리해 줘' 가 할 일 끝내기('마무리해 줘')로 읽혀 하나 남은 할 일을 끝내 버리던 것 · 보기만 하는 한 장으로
    if (wrapAsk(text) && !negated(text)) return { kind: 'brief', wrap: true }
  }
  // 1′ 할 일 끝내기 · 미루기(D-764) — '○○ 끝났어' · '○○ 내일로 미뤄 줘'
  const edit = todoEditCommand(text, ctx.today, ctx.clients, ctx.aliases ?? {})
  // D-894 해까지 말한 날짜로 옮기라는 말은 틀린 해로 옮기지 않는다 — 대화가 받는다(끝내기 · 표시는 그대로)
  // D-898 해까지 말한 날짜로 옮기기 — 읽은 날짜가 말한 해 그대로일 때만(아니면 옮기지 않는다 D-894)
  if (edit && edit.action === 'move' && YEAR_DATE.test(text)) {
    const y4 = /(?:19|20)\d{2}/.exec(YEAR_DATE.exec(text)?.[0] ?? '')?.[0]
    if (!y4 || !String((edit as { to?: string }).to ?? '').startsWith(y4)) return null
  }
  if (edit) {
    const appt = edit.action === 'done' ? said : edit.action === 'move' && (edit.to || edit.time) && !edit.all && !edit.recent ? apptAt({ ...(edit.to ? { date: edit.to } : {}), ...(edit.time ? { time: edit.time } : {}) }) : null
    return { kind: 'todo-edit', cmd: appt ? { ...edit, appt: { path: appt.path, name: appt.name } } : edit }
  }
  if (said) return apptOpen(said)
  // D-943 말끝 없이 옮길 때만 말한 것('세무사 미팅 목요일로 · 3시 미팅 4시로 · 대성기계 방문 다음 주로') — 옮기는 말로 읽되 늘 한 번 누르게(무엇을 옮길지 낱말이 있을 때만)
  if (!edit && text.length <= 30 && BARE_MOVE.test(text) && !askish(text) && !negated(text)) {
    const e2 = todoEditCommand(`${text.replace(/[.!~]+$/, '')} 옮겨 줘`, ctx.today, ctx.clients, ctx.aliases ?? {})
    // '맨 위에 거 · 첫 번째 거' 처럼 자리를 가리킨 말은 낱말이 아니다(찾을 수 없다 — 대화가 받는다)
    const real = e2 ? e2.words.filter((w) => !/^(?:맨|위에?|아래|밑에?|첫|첫째|번째|두|세|둘째|셋째|그|이|저|거|것|건|위|앞|뒤|끝)$/.test(w)) : []
    // D-956 '안 한 거 다 내일로 · 밀린 거 다 오늘로' — 낱말이 없어도 무엇인지(밀린 · 안 끝낸 · 오늘 것) 말했으면
    if (e2 && e2.action === 'move' && (real.length || e2.clientId || (e2.scope !== 'any' && e2.all))) {
      const appt = e2.to || e2.time ? apptAt({ ...(e2.to ? { date: e2.to } : {}), ...(e2.time ? { time: e2.time } : {}) }) : null
      return { kind: 'todo-edit', cmd: { ...e2, ask: true, ...(appt ? { appt: { path: appt.path, name: appt.name } } : {}) } }
    }
  }
  // 1″′ 여러 업체를 한 번에(D-822) — '고객 한꺼번에 등록하고 싶어' 가 이름이 '한꺼번에' 인 새 업체 창을 열던 것 · 엑셀 목록 붙여넣기 창으로
  if (!named.length && bulkAsk(text) && !negated(text)) return { kind: 'open', path: '/ops/clients?bulk=1', label: '여러 업체 한 번에 등록', heard: '여러 업체 한 번에 등록', toast: '여러 업체 등록 창을 열었어요 — 엑셀에서 목록을 복사해 붙여넣으세요' }
  // D-1037 '오늘 받은 명함 등록해 줘' — 명함으로 등록 창(업체 이름을 말하지 않았을 때 · 저장은 사람이)
  if (!named.length && cardAsk(text) && !negated(text)) return { kind: 'open', path: CARD_PATH, label: '명함으로 등록', heard: '명함으로 등록', toast: '명함 사진을 고르면 이름 · 전화 · 회사를 읽어 드려요' }
  // D-1071 '영수증 찍을게 · 영수증 3장 비용으로 적어 줘' — 영수증으로 적기 창(저장은 사람이)
  if (!named.length && receiptAsk(text) && !negated(text)) return { kind: 'open', path: RECEIPT_PATH, label: '영수증으로 적기', heard: '영수증으로 적기', toast: '영수증 사진을 고르면 금액 · 날짜 · 가게를 읽어 드려요' }
  // 1″ 업체 등록(D-765) — 등록 창이 이름 · 대표 · 전화가 채워진 채로 · 이미 있는 이름이면 그 업체 화면
  const reg = registerCommand(text, ctx.clients, ctx.aliases ?? {})
  if (reg) {
    if (reg.existingId) {
      const name = ctx.clients.find((c) => c.id === reg.existingId)?.companyName ?? reg.name
      return { kind: 'open', path: `/ops/clients/${encodeURIComponent(reg.existingId)}`, label: name, heard: `이미 있는 업체 — ${name} 열기`, toast: `${name} — 이미 있는 업체라 그 화면을 열었어요` }
    }
    const filled = [reg.name && '이름', reg.ceo && '대표', reg.phone && '전화', reg.bizNo && '사업자번호'].filter(Boolean).join(' · ')
    // D-952 유입 경로를 말한 새 손님 — 영업 관리 잠재고객 등록 창(유입 경로 칸까지 채운 채 · 저장은 사람이)
    if (reg.source) return { kind: 'open', path: registerPath(reg), label: '새 잠재고객', heard: `새 잠재고객 등록${reg.name ? ` — ${reg.name}` : ''} · 유입 경로 ${reg.source}`, toast: `새 잠재고객 창에 ${[filled, `유입 경로(${reg.source})`].filter(Boolean).join(' · ')} 칸을 채웠어요 — 확인하고 [잠재고객 등록]` }
    return { kind: 'open', path: registerPath(reg), label: '새 업체 등록', heard: `새 업체 등록${reg.name ? ` — ${reg.name}` : ''}`, toast: filled ? `새 업체 등록 창에 ${filled} 칸을 채웠어요 — 확인하고 [등록하고 열기]` : '새 업체 등록 창을 열었어요' }
  }
  const ids = focus ? [focus.id] : named
  const clientId = ids.length === 1 ? ids[0] : ''
  const wantsOpen = OPEN.test(text) && text.length <= 50
  // 1⁗ 업체 화면의 깊은 길(D-774) — 말하기 대본 · 진단서 · 보고 만들기 · 사례로 글 쓰기(할 일 · 메모 · 문구가 아닌 말만 여기까지 온다)
  // D-945 '○○ 말하기 대본 · ○○ 진단서'(업체 이름 + 그 이름뿐 — 말끝 없이)도 그 화면
  if (clientId && text.length <= 50 && (DEEP_DO.test(text) || (REVIEW_GOT.test(text) && !negated(text)) || HIRE_PLAN_ASK.test(text) || (ASK_DAYS_TAIL.test(text) && ASK_DAYS.test(text)) || /^\S+(?:\s+\S+)?\s+(?:말하기\s*대본|미팅\s*대본|상담\s*대본|맞춤\s*진단서|진단서)\s*\??$/.test(text))) {
    const found = CLIENT_DEEP.find((d) => d.re.test(text))
    const deep = found && ctx.basic && found.basic ? { ...found.basic, pro: undefined } : found
    if (deep) {
      const name = ctx.clients.find((c) => c.id === clientId)?.companyName ?? '업체'
      return { kind: 'open', path: hireAt(newsAt(deep.path(encodeURIComponent(clientId)), text, ctx.today), text, ctx.today), label: `${name} · ${deep.label}`, heard: `${name} ${deep.label}`, toast: `${name} — ${deep.label} 화면을 열었어요`, ...(deep.pro ? { pro: true } : {}) }
    }
  }
  // D-1124 '○○ 견적서 만들어 줘 · ○○ 잔금 청구서 뽑아 줘' — 그 업체의 견적서 · 청구서 창
  const bill = clientId && text.length <= 50 ? billAsk(text, clientId, ctx) : null
  if (bill) {
    const name = ctx.clients.find((c) => c.id === clientId)?.companyName ?? '업체'
    const word = bill === 'quote' ? '견적서' : '청구서'
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(clientId)}?bill=${bill}`, label: `${name} · ${word}`, heard: `${name} ${word}`, toast: `${name} — ${word} 창을 열었어요` }
  }
  // 1⁗″ 모듈 · 영업 화면을 그 업체로(D-789) — '○○ 정책자금 열어 줘' 가 업체 화면만 여는 대신 그 모듈이 그 업체로(문구 · 사례 글 말은 위에서 먼저 받는다)
  if (clientId && text.length <= 50 && (wantsOpen || MODULE_MAKE.test(text)) && !/(문구|문자|카톡|메시지|서류함|맞춤\s*추천|업체\s*화면|계산기|설계서)/.test(text)) {
    const mod = CLIENT_MODULES.find((m) => m.re.test(text))
    if (mod && ctx.basic && mod.basic && /제안서/.test(text)) {
      const name = ctx.clients.find((c) => c.id === clientId)?.companyName ?? '업체'
      return { kind: 'open', path: mod.basic.path(encodeURIComponent(clientId)), label: `${name} · ${mod.basic.label}`, heard: `${name} ${mod.basic.label} 열기`, toast: `${name} — 제안서 만드는 창을 열었어요` }
    }
    if (mod) {
      const name = ctx.clients.find((c) => c.id === clientId)?.companyName ?? '업체'
      const path = mod.path(encodeURIComponent(clientId))
      return { kind: 'open', path, label: `${name} · ${mod.label}`, heard: `${name} ${mod.label} 열기`, toast: `${mod.label} — ${name} 자료로 열었어요`, ...(path.startsWith('/tools/') ? {} : path.startsWith('/grants') || mod.pro ? { pro: true } : {}) }
    }
  }
  // 1‴ 보낼 문구(D-773) — '○○ 내일 미팅 안내 문자 보여 줘' 가 일정 묻기 · 업체 화면 열기로 가지 않게 그보다 먼저
  const textAsk = clientId ? clientAsk(scoped, ctx.clients, ctx.aliases ?? {}) : null
  if (textAsk?.kind === 'text') return { kind: 'client', ask: textAsk }
  // D-875 업무 진행('○○ 업무 뭐 하고 있어 · 끝난 업무 뭐야')이 그 업체 할 일(일정)로 읽히기 전에
  if (textAsk?.kind === 'info' && textAsk.fields.length === 1 && textAsk.fields[0] === 'work' && !wantsOpen) return { kind: 'client', ask: textAsk }
  // 1⁗′ 상황별 한 장 설계서(D-783) — '○○ 청년 2명 뽑으면 얼마 받아?'('인건비 … 얼마' 가 급여 계산으로 가지 않게 그보다 먼저)
  if (clientId && (!wantsOpen || /설계서/.test(text))) {
    const design = designCommand(scoped, ctx.clients, ctx.aliases ?? {})
    if (design) return { kind: 'design', cmd: design }
  }
  // 7′ '급여 계산기 열어 줘' 처럼 계산기를 열라는 말은 계산보다 먼저
  if (wantsOpen && /계산기/.test(text)) {
    const c = CALC_WORDS.find(([, re]) => re.test(text))
    if (c) return { kind: 'open', path: `/tools/tax?m=calc&c=${c[0]}${clientId ? `&client=${encodeURIComponent(clientId)}` : ''}`, label: c[2], heard: `${c[2]} 열기` }
  }
  // D-844 콘텐츠를 만들어 달라는 말이 세금 낱말(퇴직금 · 가지급금 · 증여 · 배당)을 **주제로** 품고 있으면 계산 · 절세 설계가 아니라 콘텐츠다
  // ('퇴직금 절세 릴스 대본 써 줘 · 가지급금 정리 방법 블로그 글 써 줘' 가 절세 설계 화면을 열던 것 — 컨설턴트가 올리는 글의 주제가 바로 이런 말이다)
  if (!wantsOpen && CONTENT_NOUN.test(text)) {
    const first = contentCommand(text)
    if (first) return { kind: 'content', cmd: first }
  }
  // 2 급여 계산
  // D-858 '급여 · 인건비 얼마 나갔어 · 월급 얼마 줬어' 는 쓴 돈을 묻는 말이다 — 급여 계산이 아니다(계산 · 실수령 · 세금 낱말이 없을 때)
  const paidOut = /(나갔|나가\s*\??$|썼어|썼지|썼나|지출했|줬어|줬지|지급했)/.test(text) && !/(계산|맞춰|맞추|실수령|세후|세금|%|퍼센트|프로|줄이|줄여|낮춰|낮추|최적|적정|공제|떼)/.test(text)
  if (PAY.test(text) && PAY_DO.test(text) && !paidOut && !(wantsOpen && !/(얼마|계산해|맞춰|%|퍼센트|프로)/.test(text))) return { kind: 'salary', text }
  // 2′ 세금 계산기 돌리기(D-781) — 말한 숫자가 그대로 칸이 되는 것만(가지급금 손실 · 퇴직소득세) · 업체 이름이 있으면 절세 설계가(업체 숫자로)
  if (!ids.length && !wantsOpen) {
    const calc = calcCommand(text)
    if (calc) return { kind: 'calc', cmd: calc }
  }
  // 3 절세 설계 — 업체 숫자가 필요한 목표는 절세 설계 화면에서(그 업체로 · 목표 글 그대로)
  if (TAX_GOAL.test(text) && TAX_DO.test(text) && !/계산기/.test(text) && !CONTENT_NOUN.test(text)) {
    const path = `/tools/tax?m=plan&goal=${encodeURIComponent(text.slice(0, 120))}${clientId ? `&client=${encodeURIComponent(clientId)}` : ''}`
    return { kind: 'open', path, label: '절세 설계', heard: '절세 설계 — 말한 목표 그대로' }
  }
  // 4 콘텐츠 — '스레드 열어 줘 · 내 콘텐츠 보여 줘' 처럼 화면을 열라는 말은 받지 않는다(D-799 — 뽑아 · 써 · 만들어 달라는 말만)
  const content = wantsOpen && !CONTENT_MAKE.test(text) ? null : contentCommand(text)
  if (content) return { kind: 'content', cmd: content }
  // 4″ 홈(D-799) — '홈으로 가 줘' 는 한 글자라 화면 찾기(두 글자부터)가 못 잡는다
  if (!named.length && HOME.test(text)) return { kind: 'open', path: '/', label: '오늘', heard: '오늘(홈) 열기', toast: '오늘 화면을 열었어요' }
  // 4′ 뜨는 주제(D-796) — '이번 주 뜨는 주제 뭐야' 는 그 화면으로(받아 온 숫자가 거기 있다 · 뽑아 달라는 말은 위 콘텐츠가 받는다)
  if (!named.length && text.length <= 30 && TREND.test(text) && TREND_ASK.test(text) && !/(남의|다른\s*(?:사람|채널)|참고)/.test(text)) return { kind: 'open', path: '/marketing/youtube', label: '이번 주 뜨는 주제', heard: '이번 주 뜨는 주제 열기', toast: '이번 주 뜨는 주제 화면을 열었어요' }
  // 5° 그날 준비(D-867) — '내일 준비해 줘 · 내일 뭐 챙겨야 돼' → 그날 약속 · 할 일 + 약속 있는 업체의 덜 받은 서류 · 지난 돈 · 안 보낸 안내(업체 이름을 말한 '○○ 미팅 준비해 줘' 는 대화가 그대로)
  if (!named.length) {
    const prep = prepQuery(text, ctx.today)
    if (prep) return { kind: 'schedule', query: ctx.basic ? { ...prep, basic: true } : prep }
  }
  // 5°′ 업무로 여러 업체 묻기(D-878) — '진행 중인 업무 뭐 있어 · 정책자금 진행 중인 업체 어디야' 가 오늘 일정 · 고객 수 전체로 읽히기 전에
  if (!named.length && !wantsOpen) {
    const work = workListAsk(text)
    if (work) return { kind: 'list', ask: work }
  }
  // 5°″ 세금계산서 발행할 것(D-1029) — '세금계산서 발행 안 한 거 있어' 가 '안 끝낸 할 일' 로 읽히기 전에
  if (!named.length) {
    const invoice = invoiceAsk(text, ctx.today)
    if (invoice) return { kind: 'money', ask: invoice }
  }
  // 5 일정 묻기
  // D-926 업체 이름을 같이 말한 일정 물음('한솔테크 이번 주 일정 · 내일 한솔테크 뭐 있어')은 이름을 빼고 읽어 본다(전에는 이름 때문에 못 읽었다) — 그 업체 것만으로
  // D-937 고른 업체가 있을 때의 '이제 · 지금 뭐 해야 돼' 는 그 업체 남은 일(D-857 그대로) — 오늘 일정으로 가로채지 않는다
  const sch = focus && /^(?:지금|이제)\s*(?:뭐|뭘)\s*해야/.test(text) ? null : scheduleQuery(text, ctx.today) ?? (named.length === 1 && SCHED_WHEN.test(text) ? scheduleQuery(withoutClientWord(text, ctx.clients.find((c) => c.id === named[0])?.companyName ?? ''), ctx.today) : null)
  if (sch) {
    // D-936 빈 시간은 내 일정 전체를 본다(업체 것만이 아니다) · 오늘이면 지금 시각부터
    if (sch.free) {
      const now = ctx.nowMin ?? localNowMin(ctx.today)
      return { kind: 'schedule', query: { ...sch, free: { ...sch.free, ...(now !== undefined && now !== null && sch.from <= ctx.today && ctx.today <= sch.to ? { now } : {}) } } }
    }
    // D-939 바로 다음 약속도 내 일정 전체에서 · 오늘이면 지금 시각부터
    if (sch.next && !named.length) {
      const now = ctx.nowMin ?? localNowMin(ctx.today)
      return { kind: 'schedule', query: { ...sch, next: sch.next.pick ? sch.next : now !== undefined && now !== null ? { now } : {} } }
    }
    // D-811 업체 이름을 말하고 때를 말하지 않은 말('○○ 할 일 뭐 있어 · ○○ 일정 뭐 있어')은 그 업체에 걸린 남은 할 일 · 다음 약속만(전체 일정이 아니라)
    if (named.length === 1 && !sch.dailyOnly) {
      // D-882 낱말로 읽힌 것이 업체 이름이면 낱말이 아니다(그 업체 것으로)
      delete sch.word
      delete sch.next
      const nm = ctx.clients.find((c) => c.id === named[0])?.companyName ?? '업체'
      // D-859 업체와 때를 같이 말했으면('내일 ○○ 할 일 뭐 있어 · 이번 주 ○○ 일정 · ○○ 밀린 일') 그 업체 것 가운데 그때 것만
      //   (전에는 업체를 잊고 그날 전체 일정 · 밀린 일 전체를 보여 줬다 — 물은 것보다 넓은 답)
      if (sch.lateOnly) return { kind: 'schedule', query: { ...sch, clientId: named[0] } }
      if (SCHED_WHEN.test(text)) return { kind: 'schedule', query: { ...sch, clientId: named[0], dated: true } }
      return { kind: 'schedule', query: { ...sch, clientId: named[0], label: nm } }
    }
    return { kind: 'schedule', query: sch }
  }
  // D-813 '유튜브 주제 추천해 줘 · 영상 소재 뭐가 좋아' — 추천 주제는 이번 주 뜨는 주제 화면에(받아 온 숫자로 고른 목록)
  if (!named.length && text.length <= 30 && TOPIC_PICK.test(text)) return { kind: 'open', path: '/marketing/youtube', label: '이번 주 뜨는 주제', heard: '이번 주 뜨는 주제 열기', toast: '이번 주 뜨는 주제를 열었어요 — 위에서부터 추천 순서예요' }
  // 5‴ 지원사업 묻기(D-787) — 업체 한 곳(이름 · 고른 업체) 또는 업체마다 · 판정 한 장 · 모듈 목록보다 먼저(공고 목록과 맞춰 봐야 한다)
  if (!wantsOpen) {
    const grants = grantsAsk(scoped, ctx.clients, ctx.aliases ?? {})
    if (grants) return { kind: 'grants', ask: grants }
  }
  // 5″ 고객 목록 · 영업 현황(D-784 · D-785) — 여러 업체를 묻는 말('미수금 있는 업체 알려 줘')이 돈 한 장 · 고른 업체 한 줄로 가지 않게 그보다 먼저
  if (!named.length) {
    const list = listAsk(text, ctx.today)
    if (list && list.key === 'look' && focus && !/(고객|업체|손님|분들|돌아보|영업|우리|달|분기|올해|작년)/.test(text)) {
      // D-1118 업체를 고른 대화에서 '왜 계약이 안 됐지 · 이탈 이유 뭐야' 는 그 업체 이야기다 — 사무실 전체 셈으로 답하지 않는다
      const one = clientAsk(scoped, ctx.clients, ctx.aliases ?? {})
      if (one?.kind === 'info' && one.fields[0] === 'why') return { kind: 'client', ask: one }
    } else if (list) {
      // D-887 고른 업체(그 업체에 묶인 대화)에서 업체를 묻지 않은 서류 · 인증 물음('만료되는 서류 뭐 있어 · 벤처 인증 있어')은 그 업체 것으로 —
      //   '… 업체 어디야 · 고객 몇 곳' 처럼 여러 업체를 물은 말은 예전처럼 목록
      if (focus && !wantsOpen && (list.key === 'docq' || list.key === 'cert') && !/(업체|고객|거래처|회사|어디|누구|몇\s*(?:곳|군데|개\s*사))/.test(text)) {
        const own = clientAsk(scoped, ctx.clients, ctx.aliases ?? {})
        if (own && own.kind === 'info' && own.fields.some((f) => f === 'docexp' || f === 'certs' || f === 'docs')) return { kind: 'client', ask: own }
      }
      return { kind: 'list', ask: list }
    }
  }
  // 5° 고른 업체가 있으면 업체 한 줄 · 판정을 먼저 본다('받을 돈 얼마야' · '브리핑해 줘' 가 그 업체 것으로 — D-780)
  if (focus && !wantsOpen) {
    const mine = clientAsk(scoped, ctx.clients, ctx.aliases ?? {})
    if (mine && !adviceAsk(mine)) return { kind: 'client', ask: mine }
  }
  // 5′ 돈 · 보낼 안내 묻기(D-768) · 오늘 브리핑(D-772) — 말에 업체 이름이 없을 때(있으면 그 업체 한 줄)
  if (!named.length) {
    // D-794 받은 것 — '새 상담 신청 있어' · '고객이 올린 서류 뭐 있어'
    const inbox = inboxAsk(text)
    if (inbox) return { kind: 'inbox', ask: inbox }
    if (briefAsk(text)) return { kind: 'brief' }
    // D-792 정기 결제 목록 — '정기 결제 뭐 있어' · '구독료 얼마 나가'
    const subs = subsAsk(text, ctx.today)
    if (subs) return { kind: 'money', ask: subs }
    // D-868 가장 많이 번 · 쓴 달('매출 제일 많은 달 언제야') — 그 해의 달 요약을 줄 세운 한 장
    const best = bestMonthAsk(text, ctx.today)
    if (best) return { kind: 'money', ask: { ym: `${best.year}-01`, label: `${best.label} 달 순위`, focus: best.focus === 'cost' ? 'cost' : best.focus === 'revenue' ? 'revenue' : 'all', best } }
    // D-865 견주어 묻기('지난달보다 매출 늘었어') · 가장 많이 쓴 곳('어디에 제일 많이 썼어') — 한 기간의 돈 한 장보다 먼저
    const cmp = compareAsk(text, ctx.today, spendAsk)
    if (cmp) return { kind: 'money', ask: { ym: cmp.b.kind === 'month' ? cmp.b.key : `${cmp.b.key}-01`, label: `${cmp.a.label} ↔ ${cmp.b.label}`, focus: cmp.focus === 'revenue' ? 'revenue' : cmp.focus === 'cost' ? 'cost' : 'all', compare: cmp } }
    const top = topSpendAsk(text, ctx.today)
    if (top) return { kind: 'money', ask: { ym: top.period.kind === 'month' ? top.period.key : `${top.period.key}-01`, label: top.period.label, focus: 'cost', top } }
    // D-871 한 기간의 돈 — 분기 · 반기(달 요약을 더한 한 장) · 작년 달('작년 12월 매출' 이 작년 전체로 읽히기 전에)
    const span = periodMoneyAsk(text, ctx.today, spendAsk)
    if (span) return { kind: 'money', ask: span.period.kind === 'month' ? { ym: span.period.key, label: span.period.label, focus: span.focus } : { ym: monthsOf(span.period)[0], label: span.period.label, focus: span.focus, months: monthsOf(span.period) } }
    const money = moneyAsk(text, ctx.today)
    if (money) return { kind: 'money', ask: money }
    // D-941 말끝 없이 때 + 돈 이름만('이번 달 매출 · 올해 매출 · 이번 달 지출 · 이번 달 남은 돈 · 지난달 매출은?') — '… 얼마야' 와 같은 한 장(D-844 '모레 일정' 과 같은 꼴)
    // D-943 '이번 주 들어올 돈 · 다음 달 나갈 돈 · 내일 들어올 돈'(말끝 없이)도
    const bareMoney = /^((?:이번|지난|저번|다음)\s*(?:달|주)|이달|올해|작년|금년|오늘|어제|내일|이번\s*분기|상반기|하반기)\s*(매출|수입|들어온\s*돈|들어올\s*돈|나갈\s*돈|지출|비용|쓴\s*돈|남은\s*돈|남는\s*돈|순이익|순수익|이익|수익)\s*(?:은|는)?\s*\??$/.exec(text)
    if (bareMoney) {
      const again = planCommand(`${bareMoney[1]} ${bareMoney[2].replace(/순수익/, '순이익')} 얼마야`, { ...ctx, skip: [...(ctx.skip ?? [])] })
      if (again?.kind === 'money') return again
    }
    // D-948 '이번 주 식비 · 이번 달 교통비 · 지난달 주유비'(때 + 쓴 돈 이름뿐) → '… 얼마 썼어'(D-845 그 줄을 걸러 더한다) · '이번 달 제일 많이 쓴 거' → 가장 많이 쓴 곳(D-865)
    const bareSpend = /^((?:이번|지난|저번)\s*(?:달|주)|이달|올해|작년|오늘|어제)\s*([가-힣]{1,6}(?:비|값|대))\s*(?:은|는)?\s*\??$/.exec(text)
    if (bareSpend) {
      const again = planCommand(`${bareSpend[1]} ${bareSpend[2]} 얼마 썼어`, ctx)
      if (again?.kind === 'money') return again
    }
    const mostSpent = /^((?:이번|지난|저번)\s*(?:달|주)|이달|올해|작년)?\s*(?:제일|가장|젤)\s*많이\s*(?:쓴|나간)\s*(?:거|것|데|곳|게)\s*(?:뭐야|뭐|어디야|어디)?\s*\??$/.exec(text)
    if (mostSpent) {
      const again = planCommand(`${mostSpent[1] ? `${mostSpent[1]} ` : ''}어디에 제일 많이 썼어`, ctx)
      if (again?.kind === 'money') return again
    }
    // D-943 '받을 돈 뭐 있어 · 받을 돈 있어? · 받을 돈 언제 들어와 · 언제 돈 들어와' — 받을 돈 한 장('받을 돈 얼마야' 와 같게 · 업체 목록은 '받을 돈 있는 업체')
    if (/^(?:지금\s*)?(?:(?:받을|못\s*받은|안\s*받은)\s*돈\s*(?:이|은)?\s*(?:뭐\s*있어|있어|있나|얼마나\s*있어|언제\s*(?:들어와|들어오지|받아|받지)|남았어|뭐야)|언제\s*돈\s*(?:들어와|들어오지|받아))\s*\??$/.test(text)) {
      const again = planCommand('받을 돈 얼마야', ctx)
      if (again?.kind === 'money') return again
    }
    // D-942 '이번 달 받은 돈 · 오늘 받은 돈 얼마야' — 들어온 돈(입금)과 같은 말('못 받은 · 안 받은 돈' 은 받을 돈이라 아님)
    if (/(?<![못안]\s?)받은\s*(?:돈|금액)/.test(text) && !/(?:못|안)\s*받은/.test(text)) {
      const again = planCommand(text.replace(/받은\s*(돈|금액)/, '들어온 $1'), ctx)
      if (again?.kind === 'money') return again
    }
    if (noticeAsk(text)) return { kind: 'notices' }
  }
  // 6⁻ 서류 파일을 내려받아 달라는 말(D-892) — 말로 내려받지는 않고 그 업체 서류함을 연다(그 칸의 [내려받기] · [원본 내려받기] 가 거기 있다)
  if (clientId && named.length === 1 && !negated(text) && !askish(text) && /(내려\s*받|다운\s*로드|다운\s*받)/.test(text) && (DOC_NAME.test(text) || /서류|원본|파일/.test(text))) {
    const name = ctx.clients.find((c) => c.id === clientId)?.companyName ?? '업체'
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(clientId)}?tab=docs`, label: `${name} · 서류함`, heard: `${name} 서류함 열기`, toast: `${name} 서류함을 열었어요 — 그 칸의 [내려받기] 를 누르세요(여러 개는 [원본 내려받기])` }
  }
  // 6 업체 화면 열기
  // 고른 업체(이름을 말하지 않음)는 그 업체 탭이 분명한 말만 — '일정 열어 줘' · '설정 열어 줘' 는 그 화면으로 가야 한다(D-780)
  const focusTab = !focus || /(서류|맞춤\s*추천|추천|판정|업무\s*일기|일지|수수료|입금|계약금|고객\s*(?:화면|플랫폼)|포털|업체\s*화면)/.test(text)
  if (clientId && focusTab && (wantsOpen || /(서류함|맞춤\s*추천|업무\s*일기)\s*(?:좀)?\s*$/.test(text))) {
    const tab = CLIENT_TABS.find(([re]) => re.test(text))
    const name = ctx.clients.find((c) => c.id === clientId)?.companyName ?? '업체'
    return { kind: 'open', path: `/ops/clients/${encodeURIComponent(clientId)}${tab ? `?tab=${tab[1]}` : ''}`, label: `${name}${tab ? ` · ${tab[2]}` : ''}`, heard: `${name}${tab ? ` ${tab[2]}` : ''} 열기` }
  }
  // 6′ 업체 묻기(D-767) — 판정 한 장 · 업체 한 줄(전화 · 서류 · 약속 · 받을 돈)
  if (!wantsOpen) {
    const ask = clientAsk(scoped, ctx.clients, ctx.aliases ?? {})
    if (ask && !adviceAsk(ask)) return { kind: 'client', ask }
  }
  // 7 세금 계산기 열기
  if (/계산기/.test(text) && (wantsOpen || /(써|쓸래|돌려)/.test(text))) {
    const c = CALC_WORDS.find(([, re]) => re.test(text))
    if (c) return { kind: 'open', path: `/tools/tax?m=calc&c=${c[0]}${clientId ? `&client=${encodeURIComponent(clientId)}` : ''}`, label: c[2], heard: `${c[2]} 열기` }
  }
  // 끝‴ — 간단한 셈(D-827 · 다른 길잡이가 받지 않은 말만 — 급여 · 세금 계산기 · 돈 적기가 먼저 본다)
  const math = mathCommand(text)
  if (math) return { kind: 'math', cmd: math }
  // D-966 '어제 누구 만났지 · 지난주에 만난 고객 누구야 · 마지막으로 통화한 고객 누구야'(업체를 말하지 않은 지난 만남 · 다른 길잡이가 받지 않은 말만 — 앞으로의 약속은 일정)
  const met = metAsk(text, named.length, ctx.today)
  if (met) return { kind: 'met', ask: met }
  // D-963 기록에서 찾기 — '○○ 대표님 골프 좋아한다고 했었나 · 기록에서 골프 찾아 줘 · 골프 얘기 나온 업체 어디였지'
  //   다른 길잡이가 받지 않은 말만(독립 검토 — 앞에 두었더니 '사업자등록번호 뭐였지 · 계약 기간 뭐였지 · 정책자금 어디까지 했었지' 를 가로챘다)
  const recall = recallAsk(scoped, ctx.clients, ctx.aliases ?? {})
  if (recall) return { kind: 'recall', ask: recall }
  // D-1027 약속 없이 건 전화를 안 받으셨다('우일산업 전화했는데 안 받아') → 다시 걸 할 일 한 줄(한 번 누르게)
  const missedCall = missedCallTodo(text, ctx.clients, ctx.aliases ?? {}, ctx.today, ctx.nowMin)
  if (missedCall) return { kind: 'todo', items: [missedCall], ask: true }
  // 끝″ — 말끝 없이 적은 약속(D-826 · '다음 주 월요일 10시에 한솔테크 방문' · 다른 길잡이가 받지 않은 말만) → 넣을지 한 번 묻는 판
  // D-911 '다음 주에 ○○ 미팅 잡아 줘 · ○○ 대표님이랑 미팅 날짜 잡아 줘' — 시각을 안 말한 '잡아 줘' 는 약속을 잡으라는 할 일(한 번 누르게)
  const arrange = meetArrange(scoped, ctx.today, ctx.clients, ctx.aliases ?? {})
  if (arrange) return { kind: 'todo', items: [arrange], ask: true }
  const bare = bareTodo(text, ctx.today, ctx.clients, ctx.aliases ?? {}, ctx.nowMin ?? localNowMin(ctx.today))
  if (bare) return { kind: 'todo', items: bare, ask: true }
  // D-922 시키지 않고 말한 할 일 · 약속('내일까지 견적서 보내야 돼 · 견적서 보내야 하는데 까먹을 것 같아 · 다음 주 화요일 2시에 세무사 미팅 잡혔어') → 넣을지 한 번 묻는 판
  const duty = dutyTodo(text, ctx.today, ctx.clients, ctx.aliases ?? {}, ctx.nowMin ?? localNowMin(ctx.today))
  if (duty) return { kind: 'todo', items: duty, ask: true }
  // 끝′ — 보내 달라는 말(D-824 · 다른 길잡이가 받지 않은 말만) → 말로는 밖으로 보내지 않는다 · 보낼 글 만드는 길 안내
  const send = sendAsk(text, ctx.clients, ctx.aliases ?? {})
  if (send) return { kind: 'refuse', cmd: send }
  // 끝 — 하는 법을 묻는 말(D-822 · 다른 길잡이가 받지 않은 말만 · 업체 이름이 없는 말만) → 기능 안내 글 그대로 한 장
  if (!named.length && !ctx.skip?.includes('how')) {
    // D-843 지우는 법을 묻는 말 — 지우라는 말(D-777)과 같은 안내 한 장(어디서 지우는지 · 말로는 지우지 않는다)
    const del = deleteHowAsk(text)
    if (del) return { kind: 'refuse', cmd: del }
    const how = howAsk(text)
    if (how) return { kind: 'how', ask: how, basic: ctx.basic === true }
  }
  return null
}

/** 화면에 보일 '알아들은 것' 한 줄 */
export function planHeard(p: CommandPlan): string {
  if (p.kind === 'todo') return `할 일 ${p.items.length}개 넣기`
  if (p.kind === 'todo-edit') return p.cmd.heard
  if (p.kind === 'salary') return '급여 계산'
  if (p.kind === 'calc') return p.cmd.calc === 'loan' ? '가지급금 손실 계산' : '퇴직소득세 계산'
  if (p.kind === 'design') return p.cmd.heard
  if (p.kind === 'list' || p.kind === 'grants' || p.kind === 'week' || p.kind === 'history' || p.kind === 'inbox') return p.ask.heard
  if (p.kind === 'now') return p.ask.what === 'clock' ? '지금 날짜 · 시각' : p.ask.what === 'date' ? `${p.ask.said} ${p.ask.rest ? '쉬는 날인지' : '날짜'}` : p.ask.what === 'holidays' ? `${p.ask.label} 공휴일` : '지금 돌아가는 일'
  if (p.kind === 'content') return p.cmd.heard.join(' · ')
  if (p.kind === 'schedule') return p.query.prep ? `${p.query.label} 준비` : `${p.query.label} 일정`
  if (p.kind === 'client') return p.ask.heard
  if (p.kind === 'money') return p.ask.focus === 'subs' ? '정기 결제' : p.ask.focus === 'invoice' ? '세금계산서 발행할 것' : `${p.ask.label} 돈`
  if (p.kind === 'notices') return '오늘 보낼 안내'
  if (p.kind === 'help') return '말로 시킬 수 있는 것'
  if (p.kind === 'brief') return p.wrap ? '하루 마무리' : '오늘 브리핑'
  if (p.kind === 'fee' || p.kind === 'stage' || p.kind === 'client-edit' || p.kind === 'sent-tick' || p.kind === 'doc-tick' || p.kind === 'doc-date') return p.cmd.heard
  if (p.kind === 'memo') return '메모 남기기'
  if (p.kind === 'money-write') return p.cmd.kind === 'expense' ? '비용 적기' : '매출 적기'
  if (p.kind === 'money-fix') return '방금 적은 돈 고치기'
  if (p.kind === 'undo') return '방금 한 일 되돌리기'
  if (p.kind === 'setting' || p.kind === 'nav') return p.cmd.heard
  if (p.kind === 'refuse') return p.cmd.target === 'send' ? '보내기(말로는 안 해요)' : '지우기(말로는 안 해요)'
  if (p.kind === 'account' || p.kind === 'how' || p.kind === 'doc-where') return p.ask.heard
  if (p.kind === 'news') return newsHeard(p.ask)
  if (p.kind === 'math') return '셈'
  if (p.kind === 'goal') return p.cmd.heard
  if (p.kind === 'goals') return '맡긴 일 보기'
  if (p.kind === 'reminders') return '알려 달라고 한 일 보기'
  if (p.kind === 'paste') return p.cmd.heard
  if (p.kind === 'kakao') return '카톡 대화 골라 적기'
  if (p.kind === 'paste-note') return p.cmd.heard ?? '붙여 넣은 글 → 업체 기록'
  if (p.kind === 'perf') return p.ask.heard
  if (p.kind === 'posted' || p.kind === 'memory' || p.kind === 'recall' || p.kind === 'met') return p.ask.heard
  if (p.kind === 'post-mark' || p.kind === 'sub-end') return p.cmd.heard
  if (p.kind === 'name-fix') return `업체 이름 확인 — ${p.cmd.name}`
  if (p.kind === 'answer-ref') return p.ref.want === 'todo' ? '방금 답을 할 일로' : '방금 답을 업체 기록으로'
  return p.heard
}
