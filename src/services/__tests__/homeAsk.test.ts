/**
 * D-497 오늘 대화창 — 업체 찾기 · 질문 종류 · 질문 세 줄 · 자료 묶기 · 규칙 답 · 쓰면서 배우기.
 *   npm run test:homeask
 */
import { runYearTurn } from './yearTurnCases'
import { ASSIST_PRESETS } from '../aiAssist/presets'
import { RefBook, type AssistBundle } from '../aiAssist/context'
import { DOWN_REASONS, EMPTY_FEEDBACK, docRequestText, isDocListItem, findClients, homeSuggestions, intentsOf, learnAliases, mergeBundles, nearNames, normName, parseFeedback, planChips, planSection, preferenceRules, priorTurnsSection, ruleAnswer, withFeedback, type PlanRunLite } from '../homeAsk/homeAsk'
import { runScenarios } from '../scenarios'
import { dateOfTalk, newFacts, newNumbers, talkAnswers, talkNumbers, wonOfTalk } from '../homeAsk/homeTalk'
import { talkNext } from '../homeAsk/talkAppt'
import { openedBy, verdictsForAsk } from '../homeAsk/homeAsk'
import { scenarioAnswer, withScenarioAnswer } from '../scenarioFit'
import { readFact, withFactValue } from '../customerFacts'
import { navCommand } from '../command/navCommand'
import { applyTalk, hasTalk, talkFound } from '../homeAsk/talkApply'
import { buildInsights, cardRecoChips, insightChanges } from '../clientInsights'
import { parseTurns } from '../homeAsk/homeAskStore'
import { commandSubject, openCommandTarget } from '../homeAsk/homeOpen'
import { ASSISTS } from '../../../api/_ai/assists.js'
import { aiFactLines, defaultDocQuestion, docCompanyOf, previewWithDocs, readFactsLines, type ChatDoc } from '../homeAsk/homeDocs'
import { NEW_DOCS_TTL_MS, clearNewClientDocs, handNewClientDocs, peekNewClientDocs } from '../docHandoff'
import { normalizeClientOps } from '../clientOpsService'
import { DIAG_REQUEST_TTL_MS, clearDiagnosisRequest, diagnosisRequested, requestDiagnosis } from '../openDiagnosis'
import { guessNewClientFromDocs } from '../newClientFromDocs'
import { findClientForCretop } from '../salesCretop'
import { isTodoCommand, spokenTodoCore, todoCommand, todoCommandSummary, todoCore, todoDates } from '../homeAsk/todoCommand'
import { readVoiceTodoMode, writeVoiceTodoMode } from '../../lib/voiceTodoPref'
import { DICTATION_GRACE_MS, DICTATION_MAX_MS, DICTATION_QUICK_END_LIMIT, clockOf, dictationErrorText, joinSpoken, mergeFinals, shouldRestart } from '../../lib/dictation'
import { planCommand, planHeard } from '../command/router'
import { compoundParts } from '../command/compound'
import { followUp } from '../command/followUp'
import { fixTodoNames, nearClientFix } from '../command/nameFix'
import { remindListAsk, remindListResult } from '../command/remindRun'
import { answerPaste, answerRefAsk, debriefCommand } from '../command/pasteCommand'
import { salaryCommand, runSalaryCommand } from '../command/salaryCommand'
import { contentCommand, runContentCommand, type ContentPick } from '../command/contentCommand'
import { draftFromSource } from '../command/contentDraft'
import { customSource } from '../marketing/contentPack'
import { scheduleAnswer, scheduleQuery } from '../command/scheduleCommand'
import { askish, countOf, forbids, moneyOf, negated, normalizeSpoken, percentOf } from '../command/spoken'
import { commandOf, commandSection } from '../command/types'
import { pitchReplyHistory, pitchReplyShort, pitchReplyText } from '../pitchState'
import { commandHandoff } from '../command/handoff'
import { __resetJobs, hydrateJobs, jobsSnapshot, markJobSeen, runningJobs, startJob, stopJob, unseenFinished } from '../jobs/jobBus'
import type { JournalEntry } from '../../types/bridge'
import { splitLate } from '../tidyTodos'
import { firstAppts } from '../apptDue'
import { matchTodoEdit, todoEditCommand, todoEditDoneText, todoEditPatch } from '../homeAsk/todoEdit'
import { registerCommand, registerPath, registerPrefill } from '../command/registerCommand'
import { clientAsk, clientInfoResult, clientTextResult, clientVerdictResult } from '../command/clientCommand'
import { feeAskResult, feeCommand, feeDoneResult, feeNoneResult, feePickResult, matchFees } from '../command/feeCommand'
import { briefAsk, briefResult, wrapResult } from '../command/askCommand'
import { clientEditCommand, serviceStatusCommand, stageCommand } from '../command/clientEdit'
import { askBeforeWrite, editOutcome, stageOutcome } from '../command/clientEditResult'
import { matchSubs } from '../command/finishCommand'
import { memoryResult } from '../command/memoryAsk'
import { recallAsk, recallResult } from '../command/recallCommand'
import { metResult } from '../command/metCommand'
import { undoNoun, refuseAsk, refuseResult } from '../command/writeCommand'
import { calcCommand } from '../command/calcCommand'
import { runCalcCommand } from '../command/calcRun'
import { calculatorOf, defaultValues } from '../taxCalc'
import { withFee, withToolResult } from '../clientOpsService'
import { SAY_GROUPS, helpAsk, helpResult, moneyAsk, moneyResult, noticeAsk, noticeResult } from '../command/askCommand'
import { closedResult, helloResult, planResult, signoutResult } from '../command/accountCommand'
import { historyAsk } from '../command/historyCommand'
import { runHistoryAsk } from '../command/historyRun'
import { alertsResult, inboxAsk, leadsResult, uploadsResult } from '../command/inboxCommand'
import { nowAsk, nowResult } from '../command/nowCommand'
import { docTick, sentTick } from '../command/tickCommand'
import { applyDocTargets, DOC_ALL_ACTION, docAlreadyResult, docAskResult, docDoneResult, docNoneResult, docTargets, docTokens, revertDocTargets, sentActionId, sentAskResult, sentChoices, sentDoneResult, sentNoneResult, sentPickResult } from '../command/tickRun'
import { openRequests, requestProgress } from '../docRequests'
import { outboundNotices as obNotices, withNoticeSent } from '../outbound'
import { withDocument as withDoc } from '../clientOpsService'
import type { Job } from '../jobs/jobBus'
import { memoCommand, moneyWrite, settingCommand, spokenWon, undoCommand } from '../command/writeCommand'
import { forgetUndo, peekUndo, rememberUndo, runLastUndo } from '../command/lastUndo'
import { cardOnly, runnable } from '../command/runner'
import { answerSpeech, speakable } from '../../lib/speakPref'
import { grantsAsk } from '../command/grantsCommand'
import { guideResult, guideSubject } from '../command/guideCommand'
import { weekAsk } from '../command/weekCommand'
import { runWeekAsk } from '../command/weekRun'
import { subsResult } from '../command/subsRun'
import { subsAsk } from '../command/askCommand'
import { menuGuide } from '../../content/menuGuide'
import { normalizeSubscription, DEFAULT_SETTINGS as FIN_DEFAULTS } from '../finance/financeCore'
import { weekSection } from '../assistant/turn'
import { runGrantsAsk } from '../command/grantsRun'
import { careList } from '../clientCare'
import { fitSummary, grantClients, grantIndex } from '../grants/grantView'
import { normalizeNotice } from '../grants/grantMatch'
import { contractEndText } from '../contractRenewal'
import { designCommand } from '../command/designCommand'
import { runDesignCommand } from '../command/designRun'
import { listAsk } from '../command/listCommand'
import { runListAsk } from '../command/listRun'
import { postedAsk, postedItems, postedResult } from '../command/postedRun'
import { buildSituationPlan, planSummary } from '../situationPlan'
import { filterClients } from '../clientOpsFilter'
import { newDocRequest, withDocRequest } from '../docRequests'
import { withSalesStage } from '../salesPipeline'
import { monthSummary, DEFAULT_SETTINGS } from '../finance/financeCore'
import type { ClientOpsRecord } from '../../types/clientOps'
import { GOALS_URL, MORNING_URL, badgeCountOf, lockSafe, clockLabel, clockOf as noteClockOf, meetClock, planNotices, todoClock, withoutClock } from '../notify/notifyPlan'
import { goalKey, goalOfKey, goalState, goalsOf } from '../goalProgress'
import { goalListResult } from '../command/goalRun'
import { perfAsk, perfResult } from '../command/perfRun'
import { NOTIFY_DEFAULT } from '../../lib/notifyPref'
import { briefInputOf } from '../command/briefInput'
import { howAsk } from '../command/howCommand'

let passed = 0
let failed = 0
function check(name: string, cond: boolean, detail?: unknown): void {
  if (cond) passed += 1
  else failed += 1
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 300)}`)
}

const C = [
  { id: 'a', companyName: '㈜한솔테크' },
  { id: 'b', companyName: '한솔테크솔루션 주식회사' },
  { id: 'c', companyName: '다움에너지' },
  { id: 'd', companyName: '(주)선한식품' },
  { id: 'e', companyName: '선한물산' },
  { id: 'f', companyName: '미래정밀', archivedAt: '2026-01-01' },
]

// 1. 업체 찾기
check('이름 견주기: ㈜ · (주) · 주식회사 · 띄어쓰기 무시', normName('㈜ 한솔 테크') === '한솔테크' && normName('한솔테크솔루션 주식회사') === '한솔테크솔루션' && normName('(주)선한식품') === '선한식품')
check('전체 이름 — "오늘 다움에너지 1차 미팅" → 다움에너지', JSON.stringify(findClients('오늘 다움에너지 1차 미팅 가는데 정책자금 어떻게 제안할까', C)) === '["c"]')
check('긴 이름 안의 짧은 이름은 빼기 — "한솔테크솔루션" 은 b 만', JSON.stringify(findClients('한솔테크솔루션 서류 정리', C)) === '["b"]')
check('두 업체 — 나온 순서대로', JSON.stringify(findClients('선한식품이랑 다움에너지 비교', C)) === '["d","c"]')
check('앞부분만 쓴 이름 — "다움" 으로 시작하는 업체가 하나뿐이면 그 업체', JSON.stringify(findClients('다움 미팅 준비', C)) === '["c"]')
check('앞부분이 두 업체에 걸리면(선한식품 · 선한물산) 고르지 않음', findClients('선한 미팅 준비해 줘', C).length === 0)
check('흔한 말(오늘 · 미팅 · 정책자금)은 업체 이름으로 읽지 않음', findClients('오늘 미팅 정책자금 정리', C).length === 0)
check('조사 떼기 — "다움에게" 도 다움에너지', JSON.stringify(findClients('다움에게 뭐라고 말할까', C)) === '["c"]')
check('배운 별명 — "솔루션" → b', JSON.stringify(findClients('솔루션 쪽 서류', C, { 솔루션: 'b' })) === '["b"]')
check('없는 업체를 가리키는 별명은 버림', findClients('없는곳 미팅', C, { 없는곳: 'zz' }).length === 0)
check('보관한 업체도 이름으로 찾음(예전 업체를 물을 수 있게)', JSON.stringify(findClients('미래정밀 예전 계약', C)) === '["f"]')
check('최대 3곳', findClients('한솔테크 다움에너지 선한식품 선한물산', C).length === 3)
check('별명 배우기 — 질문 속 그 업체 이름의 일부만', JSON.stringify(learnAliases('솔루션 쪽 미팅 준비', '한솔테크솔루션 주식회사')) === '["솔루션"]' && learnAliases('오늘 미팅', '다움에너지').length === 0)
check('비슷한 이름 — "다음에너지" → 다움에너지', nearNames('다음에너지 미팅', C).includes('다움에너지'))

// 2. 질문 종류
const it = intentsOf('오늘 다움에너지 1차 미팅 가는데 사업자등록증 받았어, 정책자금 어떻게 제안할까')
check('질문 종류: 미팅 · 정책자금 · 서류 · 오늘', it.includes('meeting') && it.includes('policy') && it.includes('docs') && it.includes('today'), it)
check('질문 종류: 연구소 · 절세 · 돈', intentsOf('연구소 세우면 세액공제').includes('lab') && intentsOf('가지급금 정리 절세').includes('tax') && intentsOf('받을 돈 미수 정리').includes('money'))

// 3. 질문 세 줄
const s1 = homeSuggestions({
  appointments: [{ clientId: 'c', clientName: '다움에너지', daysLeft: 0 }],
  freshDocs: [{ clientId: 'c', clientName: '다움에너지' }, { clientId: 'd', clientName: '선한식품' }],
  recos: [{ clientId: 'a', clientName: '한솔테크', labels: ['정책자금', '고용지원금', '연구소'] }],
  overdueMoney: 2,
  hasTodos: true,
})
check('질문 세 줄: 오늘 약속 → 새 서류(다른 업체) → 추천 많은 업체', s1.length === 3 && s1[0].icon === 'meeting' && /오늘 다움에너지 미팅/.test(s1[0].text) && s1[1].icon === 'docs' && /선한식품/.test(s1[1].text) && s1[2].icon === 'reco' && /정책자금 · 고용지원금/.test(s1[2].text), s1)
const s2 = homeSuggestions({ appointments: [], freshDocs: [], recos: [], overdueMoney: 3, hasTodos: false })
check('자료가 없으면 오늘 · 돈 · 연락으로 채움(늘 세 줄)', s2.length === 3 && s2.map((x) => x.icon).join() === 'today,money,call', s2)
check('지난 약속(어제)은 미팅 질문으로 안 씀', homeSuggestions({ appointments: [{ clientId: 'c', clientName: '다움에너지', daysLeft: -1 }], freshDocs: [], recos: [], overdueMoney: 0, hasTodos: true })[0].icon !== 'meeting')

// 4. 자료 묶기 — ref 다시 붙이기 · 같은 이름 칸 합치기 · 12칸
function bundle(name: string, ids: string[]): AssistBundle {
  const book = new RefBook()
  return { links: book.links, ids: book.ids, context: { title: name, today: '11/2', sections: [{ name: '회사', rows: ids.map((id) => ({ ref: book.client({ id }), 업체: id })) }, { name: '서류함', rows: [{ 서류: `${name} 서류` }] }], facts: [`${name} 사실`] } }
}
const merged = mergeBundles(
  [
    { bundle: bundle('A', ['a']), rename: (n) => `물어본 업체 · ${n}` },
    { bundle: bundle('B', ['b']), rename: (n) => `물어본 업체 · ${n}` },
    { bundle: bundle('T', ['b', 'c']), take: (n) => n === '회사', rename: (n) => `오늘 · ${n}` },
  ],
  { title: '오늘 대화창', today: '11/2', purpose: '시험' },
)
const sec = merged.context.sections
check('같은 이름 칸은 합침(물어본 업체가 둘이어도 칸 수 그대로)', sec.length === 3 && sec[0].name === '물어본 업체 · 회사' && sec[0].rows.length === 2 && sec[1].name === '물어본 업체 · 서류함' && sec[1].rows.length === 2, sec.map((x) => `${x.name}:${x.rows.length}`))
check('ref 다시 붙이기 — 같은 업체는 같은 번호 · 주소도 따라옴', sec[0].rows[0].ref === 'c1' && sec[0].rows[1].ref === 'c2' && sec[2].rows[0].ref === 'c2' && sec[2].rows[1].ref === 'c3' && merged.links.c2 === '/ops/clients/b', merged.links)
check('take 로 고른 칸만(오늘 · 서류함 빠짐) · 사실은 겹치지 않게', !sec.some((x) => x.name === '오늘 · 서류함') && merged.context.facts?.length === 3)
const many = mergeBundles([{ bundle: { links: {}, context: { title: 'x', today: '', sections: Array.from({ length: 15 }, (_, i) => ({ name: `칸${i}`, rows: [{ a: i }] })) } } }], { title: 'x', today: '', purpose: '' })
check('서버가 읽는 12칸까지만(앞 칸이 먼저)', many.context.sections.length === 12 && many.context.sections[0].name === '칸0')
check('앞선 대화 — 답이 있는 것만 최근 3번', priorTurnsSection([{ q: '1', headline: 'a' }, { q: '2' }, { q: '3', headline: 'c' }, { q: '4', headline: 'd' }, { q: '5', headline: 'e' }])?.rows.length === 3 && priorTurnsSection([{ q: 'x' }]) === null)

// 5. 규칙 답 — 판정 그대로 · 질문 모듈 먼저 · AI 라고 안 씀
const pick = (key: string, label: string, tone = 'good', missing: string[] = []) => ({ key, label, tone, toneLabel: tone === 'good' ? '가능성 높음' : '검토해 볼 만함', headline: `${label} 맞음`, amount: key === 'employment' ? '1,440만원' : '', missing, openPath: '/x' })
const r1 = ruleAnswer({
  question: '다움에너지 미팅 정책자금 어떻게',
  intents: ['meeting', 'policy'],
  focus: [{ id: 'c', name: '다움에너지', picks: [pick('employment', '고용지원금'), pick('policy-funding', '정책자금', 'maybe', ['매출', '재무제표']), pick('labcare', '연구소')], missingDocs: ['재무제표', '4대보험 명부'] }],
  today: { overdue: 0, todos: [], hardDue: [], appointments: [] },
  nearNames: [],
})
check('규칙 답: 질문에 나온 정책자금이 맨 앞 · OS 금액 그대로', r1.items[0].tag === '정책자금' && r1.items.find((x) => x.tag === '고용지원금')?.amount === '1,440만원', r1.items.map((x) => x.title))
check('규칙 답: 미팅이면 확인할 것(모자란 것) · 받아 올 서류', r1.items.some((x) => /미팅에서 확인할 것/.test(x.title) && (x.outline ?? []).includes('매출')) && r1.items.some((x) => /받아 올 서류/.test(x.title) && (x.outline ?? []).includes('4대보험 명부')))
check('규칙 답: 업체 링크(맞춤 추천) · AI 라는 말 없음', r1.links.c1 === '/ops/clients/c?tab=smart' && !/AI/.test(JSON.stringify(r1)))
const r2 = ruleAnswer({ question: '다음에너지 미팅', intents: ['meeting'], focus: [], today: { overdue: 2, todos: ['전화'], hardDue: [], appointments: [] }, nearNames: ['다움에너지'] })
check('규칙 답: 못 찾은 이름 → 비슷한 업체를 되물음', /혹시 다움에너지/.test(r2.headline), r2.headline)
const r3 = ruleAnswer({ question: '오늘 뭐부터', intents: ['today'], focus: [], today: { overdue: 2, todos: ['한솔 전화'], hardDue: ['선한식품 · 신청 마감'], appointments: ['다움에너지 — 2차 미팅 (오늘)'] }, nearNames: [] })
check('규칙 답: 업체가 없으면 약속 · 기한 · 할 일 · 밀린 할 일 수', r3.items.length === 3 && r3.items[0].tag === '약속' && /밀린 할 일 2건/.test(r3.headline), r3)
// D-670 오늘 머리 줄 [받은 서류] · [보낼 안내] 와 같은 목록을 대화로 물어도 같이 답한다
const r3b = ruleAnswer({
  question: '오늘 뭐부터', intents: ['today'], focus: [],
  today: { overdue: 0, todos: ['한솔 전화'], hardDue: [], appointments: ['다움에너지 — 2차 미팅 (오늘)'], notices: ['홍길동 — 첫 인사 · 새 상담 신청 · 오늘 들어옴', '다움에너지 — 약속 안내 · 내일 2차 미팅', '선한식품 — 받았다고 알리기 · 서류 1가지 받음 · 남은 1가지', '넷째 — 입금 안내 · 잔금'], uploads: ['선한식품 — 올린 서류 2개'] },
  nearNames: [],
})
check(
  "규칙 답(D-670): 약속 → 받은 서류 → 연락(세 줄까지) → 할 일 순서 · 다음에 할 것에 '오늘 맨 위 [받은 서류] · [보낼 안내]' · 없으면 예전 그대로",
  r3b.items.map((x) => x.tag).join(',') === '약속,받은 서류,연락,연락,연락,할 일' && r3b.items[1].title === '선한식품 — 올린 서류 2개' && /첫 인사/.test(r3b.items[2].title) && /챙길 것 6가지/.test(r3b.headline) &&
    /\[받은 서류\]/.test(r3b.next?.[0] ?? '') && /\[보낼 안내\]/.test(r3b.next?.[1] ?? '') && r3.next?.length === 1 && !/보낼 안내/.test(r3.next?.[0] ?? ''),
  r3b,
)

// 6. 쓰면서 배우기
let fb = EMPTY_FEEDBACK
fb = withFeedback(fb, { up: false, reason: 'tooLong' })
fb = withFeedback(fb, { up: true, q: '다움에너지 미팅', headline: '정책자금부터' })
const rules = preferenceRules(fb)
check('👎 너무 길어요 → 짧게 규칙 · 👍 → 예시', rules.some((r) => /너무 길다/.test(r)) && rules.some((r) => /좋다고 한 답의 예/.test(r) && /정책자금부터/.test(r)) && !rules.some((r) => /구체적으로/.test(r)))
check('평가 저장 · 다시 읽기(모르는 값 버림 · 예시 최근 5개)', JSON.stringify(parseFeedback(JSON.stringify(fb))) === JSON.stringify(fb) && parseFeedback('{"down":{"tooLong":"x","hack":3},"liked":[1,{"q":"a","headline":"b"}]}').liked.length === 1 && parseFeedback('깨진').up === 0)
check('까닭 네 가지', DOWN_REASONS.map((r) => r.key).join() === 'wrongClient,wrongFact,tooLong,vague')

// 7. 저장된 대화 — 묻는 중에 닫은 것은 다시 묻기로
const turns = parseTurns(JSON.stringify([{ id: 'h1', at: 'x', q: '질문', clientIds: [], status: 'pending' }, { id: 'h2', at: 'x', q: '둘', clientIds: [], status: 'ai', answer: { headline: 'a', items: [] } }, { bad: 1 }]))
check('저장된 대화: 묻는 중이던 것은 "다시 물어봐 주세요" · 깨진 줄은 버림', turns.length === 2 && turns[0].status === 'rule' && /다시 물어봐/.test(turns[0].why ?? '') && turns[1].status === 'ai')
// D-638 요청 번호가 있는 '묻는 중' 줄(30분 안) → 다시 받아 오는 중 · 30분 지난 것 · 번호 없는 것은 다시 묻기
const nowIso = new Date().toISOString()
const oldIso = new Date(Date.now() - 40 * 60_000).toISOString()
const rt = parseTurns(JSON.stringify([{ id: 'r1', at: nowIso, q: '방금', clientIds: [], status: 'pending', rid: 'as_abcdefgh12' }, { id: 'r2', at: oldIso, q: '오래전', clientIds: [], status: 'pending', rid: 'as_abcdefgh34' }, { id: 'r3', at: nowIso, q: '번호 없음', clientIds: [], status: 'pending' }]))
check('저장된 대화(D-638): 번호 있는 30분 안 줄은 "받아 오는 중"(resume) · 40분 지난 줄 · 번호 없는 줄은 "다시 물어봐 주세요"', rt[0].resume === true && /받아 오는 중/.test(rt[0].why ?? '') && !rt[1].resume && /다시 물어봐/.test(rt[1].why ?? '') && !rt[2].resume && rt.every((t) => t.status === 'rule'), rt.map((t) => [t.resume, t.why]))

// D-638 '○○ 열어 줘' — 화면을 여는 말이면 묻지 않고 그 화면(맞는 화면이 있을 때만 · 규칙)
const H = [{ key: 'threads', kind: 'screen' as const, label: '스레드', sublabel: '', path: '/marketing/threads' }, { key: 'fn-x', kind: 'function' as const, label: '스레드 글 점수', sublabel: '', path: '/marketing/threads' }]
// 찾기 흉내 — 받은 말에 화면 이름이 들어 있을 때만 맞음(진짜 찾기도 '열어 줘' 가 붙으면 못 찾는다 — 그래서 떼고 찾는다)
const asked: string[] = []
const S = (list: typeof H) => (q: string) => (asked.push(q), list.filter((h) => q.includes(h.label) && !/열어|화면|줘/.test(q)))
check('바로 가기(D-638): "스레드 열어 줘" · "스레드 화면" · "스레드 화면을 열어 주세요" → 스레드 화면(찾기에는 \'열어 줘\' 를 뗀 말) · 물음("스레드 글 어떻게 써?") · 기능만 맞음 · 아주 긴 글 · 빈 말은 묻기로', openCommandTarget('스레드 열어 줘', S(H))?.path === '/marketing/threads' && asked.at(-1) === '스레드' && openCommandTarget('스레드 화면', S(H))?.label === '스레드' && openCommandTarget('스레드 화면을 열어 주세요', S(H))?.label === '스레드' && asked.at(-1) === '스레드' && openCommandTarget('스레드 글 어떻게 써?', S(H)) === null && openCommandTarget('스레드 열어 줘', S([H[1]])) === null && openCommandTarget('스레드 '.repeat(10) + '열어 줘', S(H)) === null && openCommandTarget('열어 줘', S([])) === null && commandSubject('일정 열어 줘') === '일정', asked)

// 8. 화면 이름표 = 서버 지시문(같은 id · page · label)
const p = ASSIST_PRESETS.find((x) => x.id === 'home.chat')
const sv = (ASSISTS as Record<string, { page: string; label: string; instruction: string[] }>)['home.chat']
check('home.chat — 화면 · 서버 같은 page · label', !!p && !!sv && p.page === sv.page && p.label === sv.label && p.page === 'today', { p, sv: sv && { page: sv.page, label: sv.label } })
check('home.chat 지시문 — OS 판정 그대로 · 미팅 준비 순서 · 지어내지 않기', !!sv && /그대로 옮기고/.test(sv.instruction.join(' ')) && /먼저 제안할 것/.test(sv.instruction.join(' ')) && /추측하지 말고/.test(sv.instruction.join(' ')))

// 9. D-498 대화창 서류 — 회사 찾기 · 보낼 칸 거르기 · 새 업체 넘기기 · 임시 판정(저장 안 함)
{
  const recs = [normalizeClientOps({ id: 'm', companyName: '미래바이오랩', businessNumber: '124-81-00998' } as never), normalizeClientOps({ id: 'h', companyName: '한솔테크(주)' } as never)]
  const bizText = ['사업자등록증', '(법인사업자)', '등록번호 : 124-81-00998', '법인명(단체명) : 미래바이오랩', '대표자 : 이대표', '개업연월일 : 2023 년 01 월 10 일', '업태 : 제조업', '종목 : 바이오 시약'].join('\n')
  const g = guessNewClientFromDocs([{ fileName: '사업자등록증.txt', text: bizText, method: 'text' }]).guess
  const c1 = docCompanyOf(g, recs, findClientForCretop)
  check('D-498 서류의 회사 — 번호로 등록된 업체(미래바이오랩)', c1?.clientId === 'm' && c1.name === '미래바이오랩', c1)
  const g2 = guessNewClientFromDocs([{ fileName: '새봄.txt', text: bizText.replace('124-81-00998', '214-86-12303').replace('미래바이오랩', '새봄식품'), method: 'text' }]).guess
  const c2 = docCompanyOf(g2, recs, findClientForCretop)
  check('D-498 등록 안 된 회사 → clientId 없음 · 서류의 이름', c2?.clientId === null && c2.name === '새봄식품', c2)
  check('D-498 회사를 못 찾은 서류 → null', docCompanyOf({}, recs, findClientForCretop) === null)
  check('D-498 서류만 보낼 때 묻는 말', /사업자등록증 · 재무제표 받았어/.test(defaultDocQuestion(['사업자등록증', '재무제표', '사업자등록증', ''])) && /이 서류로/.test(defaultDocQuestion([''])))
  const summary = { entered: [{ key: 'representativeName', label: '대표자', display: '이대표', fileName: 'a' }, { key: 'businessNumber', label: '사업자등록번호', display: '124-81-00998', fileName: 'a' }, { key: 'establishedAt', label: '설립일', display: '2023-01-10', fileName: 'a' }, { key: 'businessCategory', label: '업태', display: '제조업', fileName: 'a' }, { key: 'businessAddress', label: '주소', display: '경기도 파주시', fileName: 'a' }], flagged: [{ key: 'representativeBirth', label: '대표 생년월일', display: '1980-01-01', fileName: 'a', note: '' }] }
  const ai = aiFactLines(summary)
  check('D-498 AI 에 보내는 읽은 것 — 이름 · 번호 · 주소 · 생년월일 빼고(설립일 · 업태만)', ai.length === 2 && ai.some((l) => l.includes('설립일')) && ai.some((l) => l.includes('업태')) && !ai.join().includes('이대표') && !ai.join().includes('124-81'), ai)
  check('D-498 화면에 보이는 읽은 것(이 기기 안) — 전부 · 확인 필요 표시', readFactsLines(summary).length === 6 && readFactsLines(summary).some((l) => /확인 필요/.test(l)))
  const f = { file: new File(['x'], 'a.txt'), text: 'x', method: 'text' as const }
  handNewClientDocs([f])
  check('D-498 새 업체 넘기기 — 등록 창이 봐도 남아 있음(두 번 그려져도)', peekNewClientDocs().length === 1 && peekNewClientDocs().length === 1)
  check('D-498 넘긴 지 2분 넘으면 안 받음(다른 길로 연 등록 창에 옛 서류가 끼지 않게)', peekNewClientDocs(Date.now() + NEW_DOCS_TTL_MS + 1000).length === 0)
  clearNewClientDocs()
  check('D-498 등록하면 지움', peekNewClientDocs().length === 0)
  const base = normalizeClientOps({ id: 'chat_new', companyName: '미래바이오랩' } as never)
  const doc: ChatDoc = { id: 'd1', file: new File([bizText], '사업자등록증.txt', { type: 'text/plain' }), status: 'done', text: bizText, method: 'text', label: '사업자등록증' }
  const prev = await previewWithDocs(base, [doc], { now: '2026-11-02T00:00:00Z', today: '2026-11-02', makeId: () => Math.random().toString(36).slice(2) })
  check('D-498 임시 판정 — 서류 칸 받음 · 읽은 값(설립일 · 업태) · 원래 기록은 그대로', prev.record.documents.businessRegistration?.received === true && prev.summary.entered.some((e) => e.key === 'establishedAt') && base.documents.businessRegistration?.received !== true, prev.summary.entered.map((e) => e.key))
}

// 10. D-499 서류 요청 문구 · 서류 목록 항목 알아보기
{
  const t = docRequestText('한솔테크(주)', ['재무제표 3년', '재무제표 3년', '국세 납세증명서 — 확인', ''])
  check('D-499 요청 문구 — 업체 이름 · 서류 줄(겹치면 한 번 · 끝의 "— 확인" 뺌)', /한솔테크\(주\) 상담 준비/.test(t) && (t.match(/- 재무제표 3년/g) ?? []).length === 1 && /- 국세 납세증명서$/m.test(t), t)
  check('D-499 서류가 없으면 빈 글', docRequestText('x', []) === '')
  check('D-499 받아 올 서류 항목만(목록이 있을 때)', isDocListItem('받아 올 서류', ['a']) && isDocListItem('한솔 · 받아 올 서류', ['a']) && !isDocListItem('받아 올 서류', []) && !isDocListItem('첫마디', ['a']))
}

// 11. D-499 [맞춤 진단서] 한 번 — 그 업체만 · 30초 · 닫으면 지움
{
  requestDiagnosis('cli_a')
  check('D-499 진단서 열기 요청 — 그 업체에만', diagnosisRequested('cli_a') && !diagnosisRequested('cli_b'))
  check('D-499 30초 지나면 안 염(나중에 그 업체를 열어도 진단서가 저절로 뜨지 않게)', !diagnosisRequested('cli_a', Date.now() + DIAG_REQUEST_TTL_MS + 1000))
  clearDiagnosisRequest()
  check('D-499 닫으면 지움', !diagnosisRequested('cli_a'))
}

// 12. D-501 답 아래 '상황 예시로 바로 설계' — 맞는 상황 · 결과 나온 것만 · 질문에 나온 모듈 먼저 · 최대 3 · 임시 업체 뺌
{
  const run = (id: string, module: string, kind: PlanRunLite['fit']['kind'], state: PlanRunLite['state'], path = `/tools/${module}?client=cli_a&preset=${id}`): PlanRunLite => ({ id, module, moduleLabel: module, title: `상황 ${id}`, amount: id === 'e1' ? '연 1,550만 원' : '', headline: `결과 ${id}`, openPath: path, state, fit: { kind } })
  const runs = [run('t1', 'tax', 'fit', 'ready'), run('e1', 'employment', 'fit', 'partial'), run('l1', 'labcare', 'ask', 'ready'), run('p1', 'policy-funding', 'fit', 'need'), run('s1', 'startup-tax', 'no', 'ready'), run('p2', 'policy-funding', 'fit', 'ready'), run('x1', 'tax', 'fit', 'ready', '/tools/tax?client=chat_new&preset=x1')]
  const plain = planChips(runs, [])
  check('D-501 맞는 상황 · 결과 나온 것만(물어볼 것 · 안 맞음 · 받으면 설계 · 임시 업체 뺌) · 최대 3', plain.map((p) => p.id).join(',') === 't1,e1,p2', plain.map((p) => p.id))
  const pol = planChips(runs, ['policy'])
  check('D-501 정책자금을 물으면 정책자금 상황이 먼저', pol[0]?.id === 'p2' && pol.length === 3, pol.map((p) => p.id))
  check('D-501 단추 주소는 모듈 화면 그대로 · 금액은 엔진 값 그대로', plain[1].path === '/tools/employment?client=cli_a&preset=e1' && plain[1].amount === '연 1,550만 원')
  const sec = planSection(plain, '한솔테크(주)')
  check('D-501 AI 자료 칸 — 상황 · 모듈 · 결과 · 금액(없으면 금액 없음)', !!sec && sec.rows.length === 3 && sec.rows[0].금액 === '금액 없음' && sec.rows[1].금액 === '연 1,550만 원' && sec.name.includes('한솔테크(주)'))
  check('D-501 맞는 상황이 없으면 칸도 없음', planSection([], 'x') === null && planChips([run('a', 'tax', 'no', 'ready')], []).length === 0)
  // 실제 엔진 — 매출 · 직원 · 업력이 있는 업체는 맞는 상황이 하나 이상 · 모듈 주소에 업체 id
  const rec = normalizeClientOps({ id: 'cli_plan', companyName: '플랜테크', businessNumber: '123-45-67890', establishedAt: '2019-03-02', employeeCount: '12명', industry: '소프트웨어 개발', businessCategory: '정보통신업', address: '서울특별시 강남구 테헤란로 1', annualRevenue: '3500000000' } as Parameters<typeof normalizeClientOps>[0])
  const real = planChips(runScenarios(rec, '2026-11-02', () => true, true) as unknown as PlanRunLite[], ['meeting'])
  check('D-501 실제 엔진 — 맞는 상황이 나오고 주소에 그 업체', real.length > 0 && real.every((p) => p.path.includes('cli_plan')), real.map((p) => `${p.module}:${p.title}`))
}

// 13. D-502 말한 업체 사정 → 상황 질문의 답(규칙) — 사실 · 없음 · 가정 · 안 읽을 말
{
  const ans = (t: string) => talkAnswers(t).map((a) => `${a.key}:${a.a}:${a.mode}`).sort().join(',')
  check('D-502 "청년 2명 뽑는대, 설비도 살 계획이래" → 청년 채용 있음 · 설비 있음(사실)', ans('한솔테크 대표님이 내년에 청년 2명 뽑는대, 설비도 살 계획이래') === 'facility:yes:fact,hireYouth:yes:fact', ans('한솔테크 대표님이 내년에 청년 2명 뽑는대, 설비도 살 계획이래'))
  check('D-502 "청년 채용 계획은 없대" → 없음', ans('청년 채용 계획은 없대') === 'hireYouth:no:fact')
  check('D-502 "청년 2명 채용하면 얼마 받아?" → 가정(기록하자고 안 함)', ans('청년 2명 채용하면 얼마 받아?') === 'hireYouth:yes:if')
  check('D-502 가지급금 있어 / 없어', ans('가지급금이 2억 정도 있어') === 'loan:yes:fact' && ans('가지급금은 없어요') === 'loan:no:fact')
  check('D-502 "청년 안 뽑고 경력직만 뽑는대" → 청년 없음(마디 나누기)', ans('청년 안 뽑고 경력직만 뽑는대').split(',').includes('hireYouth:no:fact') && !ans('청년 안 뽑고 경력직만 뽑는대').includes('hireYouth:yes') /* D-1107 경력직을 뽑는다는 말은 '직원 채용 계획' 으로 같이 읽는다 */, ans('청년 안 뽑고 경력직만 뽑는대'))
  check('D-502 연구원 · 자녀 지분 · 정년 앞둔 직원 · 매출 급감 · 재택', ans('연구원 3명 있어') === 'researchStaff:yes:fact' && ans('아들에게 지분 넘길 생각이래') === 'succession:yes:fact' && ans('정년 앞둔 직원이 2명이야') === 'retireKeep:yes:fact' && ans('올해 매출이 반토막 났어') === 'salesDrop:yes:fact' && ans('재택 근무 도입한대') === 'flexWork:yes:fact')
  check('D-502 안 읽을 말 — 매출 늘었어 · 청년 직원이 3명 있어(지금 직원 ≠ 채용 계획) · 법인 전환 검토 중 · 미팅 잘 했어', ans('매출이 작년보다 많이 늘었어') === '' && ans('청년 직원이 3명 있어') === '' && ans('법인 전환 검토 중이야') === '' && ans('오늘 미팅 잘 했어') === '' && ans('한솔테크 1차 미팅 가는데 정책자금 어떻게 제안할까?') === '')
  check('D-502 고쳐 말하면 마지막 말 — "청년 뽑는대. 아 아니다 청년은 안 뽑는대"', ans('청년 뽑는대. 아 아니다 청년은 안 뽑는대') === 'hireYouth:no:fact')
  const rec0 = normalizeClientOps({ id: 'cli_talk', companyName: '말테크', establishedAt: '2019-03-02', employeeCount: '12명', industry: '소프트웨어 개발', address: '서울특별시 강남구 테헤란로 1', annualRevenue: '3500000000' } as Parameters<typeof normalizeClientOps>[0])
  const stored = withScenarioAnswer(rec0, 'hireYouth', 'yes', '2026-11-02T00:00:00Z')
  // D-1009 독립 검토 — 끝난 일 · 안 한다 · 모른다를 '있음' 으로 읽지 않는다(고객에게 '지난번에 … 하셨죠' 로 나간다)
  // D-1107 keep — 상황 질문의 답으로 적지 않는 말(적어 둔 계획만 '이미 함' 으로 바꾼다)
  const one = (t: string, k: string) => talkAnswers(t).find((a) => a.key === k && !a.keep)?.a ?? '-'
  const talk: [string, string, string][] = [
    ['가지급금은 작년에 다 정리했대', 'loan', 'no'], ['가지급금 다 갚았대', 'loan', 'no'], ['가지급금이 뭐냐고 물어보심', 'loan', '-'], ['가지급금 있는지 모르겠대', 'loan', '-'],
    ['가지급금 2억 정도 있대', 'loan', 'yes'], ['가지급금 정리하고 싶대', 'loan', 'yes'],
    ['청년 채용은 안 한대', 'hireYouth', 'no'], ['지난달에 청년 한 명 뽑았대', 'hireYouth', '-'], ['청년 채용은 포기했대', 'hireYouth', 'no'], ['청년 두 명 뽑을 거래', 'hireYouth', 'yes'], ['작년에 청년 뽑았고 올해 청년 더 뽑는대', 'hireYouth', 'yes'],
    ['계약직은 다 정규직으로 바꿨대', 'contract', 'no'], ['계약직은 안 쓴대', 'contract', 'no'], ['계약직 세 명 있대', 'contract', 'yes'], ['계약직을 정규직으로 바꿀 생각이래', 'contract', 'yes'],
    ['아버지가 은퇴하시고 대표님이 물려받았대', 'retire', '-'], ['내년쯤 은퇴 생각하신대', 'retire', 'yes'],
    ['기계 부품 회사래', 'facility', '-'], ['기계 하나 사려고 한대', 'facility', 'yes'], ['설비 견적 받아 봤대', 'facility', 'yes'], ['작년에 설비 교체했대', 'facility', '-'], ['장비 사장님이 소개해 줬대', 'facility', '-'],
    ['인테리어 업체래', 'interior', '-'], ['매장 인테리어 하려고 한대', 'interior', 'yes'], ['인테리어는 작년에 끝냈대', 'interior', '-'],
    ['저축은행 대출은 다 갚았대', 'highRateLoan', 'no'], ['저축은행 대출이 있대', 'highRateLoan', 'yes'],
    ['아들한테 지분 이미 증여했대', 'succession', '-'], ['아들한테 지분 넘기고 싶대', 'succession', 'yes'], ['육아휴직 갔던 직원 복직했대', 'childcare', 'no'],
    ['청년 채용은 어렵대', 'hireYouth', '-'], ['신입보다 경력자 뽑는대', 'hireYouth', '-'], ['퇴직금 중간정산은 작년에 했대', 'retire', '-'], ['딸이 주식 투자한대', 'succession', '-'],
    // 다섯 번째 검토 — 일부만 끝났거나 이어서 더 하는 말은 '끝났다' 가 아니다 · 끝난 뒤 다른 이야기는 그대로 끝난 것
    ['가지급금 일부 상환했대', 'loan', 'yes'], ['가지급금 절반은 갚았대', 'loan', 'yes'], ['가지급금 다 갚은 줄 알았는데 1억 남았대', 'loan', 'yes'], ['가지급금 처리 완료 못 했대', 'loan', 'yes'], ['가지급금 정리된 게 하나도 없대', 'loan', 'yes'],
    ['가지급금 다 정리했고 아직 배당은 안 했대', 'loan', 'no'], ['가지급금 다 갚았고 다시 연락 주신대', 'loan', 'no'], ['가지급금 다 정리했고 대출 1억 남았대', 'loan', 'no'],
    ['계약직 1명 정규직으로 바꿨고 2명 남았대', 'contract', 'yes'], ['계약직 2명 정규직으로 바꿨대', 'contract', 'no'], ['육아휴직 끝났고 또 한 명 들어간대', 'childcare', 'yes'], ['육아휴직 갔던 직원 한 명 복직했대', 'childcare', 'no'],
    ['올해 청년 3명 채용했고 내년에도 뽑는대', 'hireYouth', 'yes'], ['신입 뽑는 게 부담스럽지만 올해 두 명은 뽑는대', 'hireYouth', 'yes'], ['신입 뽑는 거 부담스럽대', 'hireYouth', '-'], ['청년 채용했고 또 연락 주신대', 'hireYouth', '-'],
    ['아들이 회사 물려받을 거래', 'succession', 'yes'], ['아들이 회사 물려받기로 했대', 'succession', 'yes'], ['아들이 회사 물려받았대', 'succession', '-'],
    ['인테리어 했는데 다시 한대', 'interior', 'yes'], ['기계 투자 끝났고 추가로 또 산대', 'facility', 'yes'], ['장비 살펴보고 왔어', 'facility', '-'], ['설비가 낡아서 살리기 힘들대', 'facility', '-'], ['기계 하나 살 거래', 'facility', 'yes'],
    ['가지급금 반 정도 정리했고 나머지는 내년에 하신대', 'loan', 'yes'], ['가지급금 거의 다 갚았대', 'loan', 'yes'], ['가지급금 다 털었는데 가수금이 좀 있대', 'loan', 'no'], ['계약직 세 명 중에 한 명은 정규직으로 바꿨대', 'contract', 'yes'],
    ['대표님이 회사에 빌려준 돈 다 받았대', 'lendToCorp', 'no'], ['인테리어 새로 했대', 'interior', '-'], ['인테리어 새로 하신대', 'interior', 'yes'],
  ]
  const off = talk.filter(([t, k, w]) => one(t, k) !== w).map(([t, k, w]) => `${t} → ${one(t, k)}(바른 값 ${w})`)
  check('D-1009 끝난 일 · 안 한다는 말 · 모른다는 말은 있음으로 읽지 않는다 · 지금 있는 것 · 계획은 그대로', off.length === 0, off.join(' / '))
  // 이 답 하나로 창업감면이 '어려움' 이 되고 세무사께 드리는 글에서도 빠진다 — 그렇게 시작한 것이 또렷한 말만
  for (const s of ['담당 직원이 바뀌어서 인수인계 중이래', '중고 프레스 한 대 인수했대', '인수증 받았대', '내년에 협력사 인수 검토 중이래', '재창업자금 받고 싶대', '2호점 다시 창업했대', '권리금 주고 들어왔대', '공장 인수했대', '폐업했다가 다시 창업했대', '카페 2호점을 인수했대', '사업을 인수할 예정이래'])
    check(`D-1104 넘겨받음 · 같은 업종 재창업이라고 읽지 않는다 — ${s}`, !talkAnswers(s).some((a) => a.key === 'acquired' || a.key === 'reopened'), talkAnswers(s))
  for (const [s, k] of [['전 사장님한테 가게를 넘겨받아 시작했대', 'acquired'], ['남이 하던 사업을 인수했대', 'acquired'], ['식당을 통째로 인수했대', 'acquired'], ['아는 형이 하던 공장을 인수해서 시작하셨대', 'acquired'], ['기존 사업체를 포괄 양수했대', 'acquired'], ['같은 업종을 접었다가 다시 시작했대', 'reopened'], ['폐업하고 같은 일을 다시 시작했대', 'reopened']] as const)
    check(`D-1104 또렷한 말은 읽는다 — ${s}`, one(s, k) === 'yes', talkAnswers(s))
  const facts = newFacts(talkAnswers('청년 뽑는대, 가지급금도 있어'), (k) => scenarioAnswer(stored, k))
  check('D-502 이미 같은 답이 적힌 사정은 다시 기록하자고 안 함 · 가정은 기록 대상 아님', facts.map((f) => f.key).join(',') === 'loan' && newFacts(talkAnswers('청년 뽑으면 얼마?'), () => null).length === 0)
  // 실제 엔진 — 청년 채용 '예' 를 넣으면 전에 물어보던 상황이 맞음으로 열린다
  const before = runScenarios(rec0, '2026-11-02', () => true, true) as unknown as PlanRunLite[]
  const after = runScenarios(withScenarioAnswer(rec0, 'hireYouth', 'yes', '2026-11-02T00:00:00Z'), '2026-11-02', () => true, true) as unknown as PlanRunLite[]
  const opened = openedBy(before, after, 'talk')
  const chips = planChips(after, [], 3, 'chat_new', opened)
  check('D-502 실제 엔진 — 청년 채용 있음 → 새로 맞는 상황이 생기고 단추 맨 앞(방금 말한 것)', opened.size > 0 && chips[0]?.tag === 'talk' && chips[0].module === 'employment', { opened: [...opened.keys()], chips: chips.map((c) => `${c.module}:${c.tag ?? ''}`) })
}

// 14. D-503 말한 숫자 → 회사 정보(매출 · 영업이익 · 순이익 · 자산 · 부채 · 올해 예상 매출 · 직원 수)
{
  const nums = (t: string) => talkNumbers(t, 2026).map((n) => `${n.key}=${n.value}${n.asOf ? `@${n.asOf}` : ''}`).sort().join(',')
  check('D-503 "작년 매출 52억이고 직원 18명이래" → 매출 52억(2025) · 직원 18명', nums('한솔테크 작년 매출 52억이고 직원 18명이래') === 'employeeCount=18명,revenue=5200000000@2025', nums('한솔테크 작년 매출 52억이고 직원 18명이래'))
  check('D-503 한 마디에 두 숫자 — "매출 35억에 영업이익 3억"', nums('매출 35억에 영업이익 3억') === 'operatingProfit=300000000,revenue=3500000000', nums('매출 35억에 영업이익 3억'))
  check('D-503 숫자 없는 주제는 앞 숫자를 가져오지 않음 — "매출 35억에 영업이익은 아직 몰라"', nums('매출 35억에 영업이익은 아직 몰라') === 'revenue=3500000000', nums('매출 35억에 영업이익은 아직 몰라'))
  check('D-503 "올해 매출 60억 정도 될 것 같대" → 올해 예상 매출', nums('올해 매출 60억 정도 될 것 같대') === 'expectedRevenue=6000000000@2026', nums('올해 매출 60억 정도 될 것 같대'))
  check('D-503 안 읽을 말 — 매출 반토막 · 부채비율 · 매출총이익 · 청년 2명 뽑는대 · 매출 50억이면?', nums('매출이 반토막 났어') === '' && nums('부채비율 200%래') === '' && nums('매출총이익 10억') === '' && nums('청년 2명 뽑는대') === '' && nums('매출 50억이면 정책자금 얼마?') === '')
  check('D-503 "직원은 12명이고 청년 2명 더 뽑는대" → 직원 12명(채용 2명은 직원 수 아님)', nums('직원은 12명이고 청년 2명 더 뽑는대') === 'employeeCount=12명', nums('직원은 12명이고 청년 2명 더 뽑는대'))
  check('D-503 돈 글자 — 12억 5천만 · 1.5억 · 8천만 · 1,200만', wonOfTalk('12억 5천만') === 1_250_000_000 && wonOfTalk('1.5억') === 150_000_000 && wonOfTalk('8천만') === 80_000_000 && wonOfTalk('1,200만') === 12_000_000 && wonOfTalk('많이') === null)
  const stored: Record<string, string> = { revenue: '5200000000', employeeCount: '18명(대표 포함)' }
  const fresh = newNumbers(talkNumbers('작년 매출 52억, 직원 18명, 영업이익 4억', 2026), (k) => stored[k] ?? '')
  check('D-503 이미 같은 숫자는 다시 기록하자고 안 함(직원 18명 = 18명(대표 포함))', fresh.map((n) => n.key).join(',') === 'operatingProfit', fresh.map((n) => n.key))
  // 실제 엔진 — 매출 · 직원 수가 없던 업체에 말한 숫자를 넣으면 '정보 필요' 이던 판정이 판정으로 바뀐다(대화창 '이 말로 달라지는 판정')
  const bare = normalizeClientOps({ id: 'cli_num', companyName: '숫자테크', establishedAt: '2020-05-01', industry: '소프트웨어 개발', businessCategory: '정보통신업', businessAddress: '경기도 성남시 분당구 판교로 1' } as Parameters<typeof normalizeClientOps>[0])
  const told = talkNumbers('작년 매출 20억, 직원 9명', 2026).reduce((r, n) => withFactValue(r, n.key, n.value, { source: 'meeting', asOf: n.asOf, now: '2026-11-02T00:00:00Z' }), bare)
  const changed = insightChanges(buildInsights(bare, '2026-11-02', [], () => true), buildInsights(told, '2026-11-02', [], () => true))
  check('D-503 실제 엔진 — 말한 매출 · 직원 수로 판정이 달라짐(하나 이상) · 출처 상담 메모', changed.length > 0 && told.factMeta?.revenue?.source === 'meeting' && told.employeeCount === '9명', changed.map((c) => `${c.label}:${c.tone}`))
}

// 15. D-504 말한 다음 약속 → 다음 할 일(2026-11-02 월요일 기준)
{
  const nx = (t: string) => {
    const n = talkNext(t, '2026-11-02')
    return n ? `${n.date} ${n.text}` : ''
  }
  check('D-504 "다음 주 화요일 오후 2시에 2차 미팅 하기로 했어" → 11/10 2차 미팅 · 오후 2시', nx('다음 주 화요일 오후 2시에 2차 미팅 하기로 했어') === '2026-11-10 2차 미팅 · 오후 2시', nx('다음 주 화요일 오후 2시에 2차 미팅 하기로 했어'))
  check('D-504 내일 전화 · 11월 20일 방문 · 금요일 만나기 · 이번 주 수요일 10시 반 · 3일 뒤 통화', nx('내일 전화 드리기로 했어') === '2026-11-03 통화' && nx('11월 20일에 방문하기로') === '2026-11-20 방문' && nx('금요일에 다시 만나기로') === '2026-11-06 미팅' && nx('이번 주 수요일 10시 반 미팅') === '2026-11-04 미팅 · 10시 반' && nx('3일 뒤에 통화하기로') === '2026-11-05 통화', [nx('내일 전화 드리기로 했어'), nx('11월 20일에 방문하기로'), nx('금요일에 다시 만나기로'), nx('이번 주 수요일 10시 반 미팅'), nx('3일 뒤에 통화하기로')])
  check('D-504 안 읽을 말 — 어제 만났어 · 다음 미팅 언제 잡을까? · 다음 주에 자료 보내준대(약속 낱말 없음) · 월요일 미팅 어때?', nx('어제 만났어') === '' && nx('다음 미팅 언제 잡을까?') === '' && nx('다음 주에 매출 자료 보내준대') === '' && nx('월요일 미팅 어때?') === '')
  check('D-504 날짜 말 — 오늘이 월요일이면 "월요일"은 다음 주 · 다다음 주 · 다음 달 · 지난 날짜는 내년 · 없는 날짜 버림', dateOfTalk('월요일', '2026-11-02') === '2026-11-09' && dateOfTalk('다다음 주 금요일', '2026-11-02') === '2026-11-20' && dateOfTalk('다음 달 5일', '2026-11-02') === '2026-12-05' && dateOfTalk('1월 10일', '2026-11-02') === '2027-01-10' && dateOfTalk('2월 30일', '2026-11-02') === '')
}

// 16. D-505 업무 일기 메모 · 대화창 같은 길 — 아직 없는 것만 찾고(talkFound) 한 번에 넣기(applyTalk)
{
  const base = normalizeClientOps({ id: 'cli_memo', companyName: '메모테크', employeeCount: '10명', establishedAt: '2020-01-02', industry: '소프트웨어 개발' } as Parameters<typeof normalizeClientOps>[0])
  const memo = '대표님이 청년 1명 뽑는대, 작년 매출 30억, 직원 10명, 다음 주 수요일에 통화하기로 했어'
  const f = talkFound(memo, base, '2026-11-02')
  check('D-505 메모에서 아직 없는 것만 — 청년 채용 · 매출 30억 · 다음 약속(직원 10명은 이미 같아서 뺌)', f.answers.map((a) => a.key).join(',') === 'hireYouth' && f.numbers.map((n) => `${n.key}=${n.value}`).join(',') === 'revenue=3000000000' && f.next?.date === '2026-11-11' && f.next.text === '통화', { a: f.answers.map((a) => a.key), n: f.numbers.map((n) => n.key), next: f.next })
  const r = applyTalk(base, f, '2026-11-02T01:00:00Z')
  check('D-505 한 번에 넣기 — 상황 답 · 사실 창고(상담 메모 · 2025) · 다음 할 일', r.decided?.['scn.hireYouth']?.a === 'yes' && r.factValues?.revenue === '3000000000' && r.factMeta?.revenue?.source === 'meeting' && r.factMeta?.revenue?.asOf === '2025' && r.nextAction === '통화' && r.nextActionDueDate === '2026-11-11')
  check('D-505 넣은 뒤 같은 메모를 다시 적으면 카드 없음', !hasTalk(talkFound(memo, r, '2026-11-02')))
}

// 17. D-618 물어본 모듈의 판정 줄만 고른다(판정 글은 그대로) · 서버 지시문은 업체 화면 직접 질문에만 '판정 줄 그대로 · 짧게'
{
  const rows = [{ key: 'policy-funding', headline: 'P' }, { key: 'labcare', headline: 'L' }, { key: 'employment', headline: 'E' }, { key: 'tax', headline: 'T' }]
  const pick = (q: string) => verdictsForAsk(q, rows).map((r) => r.headline).join(',')
  check('D-618 "연구소 3년 내 법인인데 설립 가능한지" → 연구소 판정 줄만', pick('연구소 3년 내 법인인데 설립 가능한지') === 'L', pick('연구소 3년 내 법인인데 설립 가능한지'))
  check('D-618 정책자금 · 고용 질문 → 그 모듈 줄(받은 순서 · 최대 2) · 모듈 없는 질문 → 없음', pick('정책자금 받을 수 있어?') === 'P' && pick('청년 채용하면 정책자금도 돼?') === 'P,E' && pick('이 업체 지난달에 뭐 했어?') === '' && pick('') === '')
  const instr = (id: string) => ((ASSISTS as unknown as Record<string, { instruction: string[] }>)[id]?.instruction ?? []).join('\n')
  check('D-618 업체 화면 직접 질문 지시문 — 모듈 판정 "한줄" 을 그대로 · 2문장 안 · 다른 화면 직접 질문에는 없음', instr('client.ask').includes('글자 그대로 옮긴다') && instr('client.ask').includes('headline 은 2문장 안') && instr('today.ask') !== '' && !instr('clients.ask').includes('글자 그대로 옮긴다'), instr('client.ask').slice(-200))
}

// 18. D-760 말로 할 일 넣기 — '일정 · 할 일에 … 넣어 줘' → 할 일 줄(날짜 · 시각 · 업체 · 종류 · 매일) · 묻는 말은 아님
{
  const T = '2026-12-08' // 화요일
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }]
  const run = (q: string) => todoCommand(q, T, cs)
  const line = (q: string) => (run(q) ?? []).map((i) => `${i.daily ? '매일' : i.date}|${i.content}|${i.kind}|${i.clientId ?? ''}`).join(' / ')
  check('D-760 "오늘 일정에 한빛푸드 미팅 추가해 줘" → 오늘 · 한빛푸드에 붙음', line('오늘 일정에 한빛푸드 미팅 추가해 줘') === '2026-12-08|한빛푸드 미팅|work|c1', line('오늘 일정에 한빛푸드 미팅 추가해 줘'))
  check('D-760 여러 개 — 이랑 · 쉼표 · 그리고 · 추가하고 … 넣어 줘', line('오늘 일정에 한빛푸드 미팅이랑 세무서 서류 제출 추가해 줘') === '2026-12-08|한빛푸드 미팅|work|c1 / 2026-12-08|세무서 서류 제출|work|' && run('오늘 일정에 한빛푸드 미팅 추가하고 대성정밀 통화도 넣어 줘')?.map((i) => i.content).join(',') === '한빛푸드 미팅,대성정밀 통화' && run('어 오늘 일정에 음 한빛푸드 대표님 통화 그리고 대성정밀 견적서 보내기 추가해 줘')?.map((i) => i.content).join(',') === '한빛푸드 대표님 통화,대성정밀 견적서 보내기', line('오늘 일정에 한빛푸드 미팅이랑 세무서 서류 제출 추가해 줘'))
  check('D-760 "A 는 B 내용으로 올려 줘" → "A — B" · "그거는 B 내용으로 해 줘" → 앞 줄에', line('한빛푸드 미팅은 정책자금 서류 확인하는 내용으로 올려 줘') === '2026-12-08|한빛푸드 미팅 — 정책자금 서류 확인|work|c1' && line('내일 한빛푸드 미팅 일정에 추가해 주고 그거는 2차 제안서 설명하는 내용으로 해 줘') === '2026-12-09|한빛푸드 미팅 — 2차 제안서 설명|work|c1', line('내일 한빛푸드 미팅 일정에 추가해 주고 그거는 2차 제안서 설명하는 내용으로 해 줘'))
  check('D-760 시각은 글 앞에 · 날짜 말(내일 · 다음 주 화요일 · 12월 10일)', line('내일 오후 3시에 대성정밀 미팅 잡아 줘') === '2026-12-09|오후 3시 대성정밀 미팅|work|c2' && line('다음 주 화요일 오후 2시 반 한빛푸드 2차 미팅 일정에 넣어 줘') === '2026-12-15|오후 2시 반 한빛푸드 2차 미팅|work|c1' && line('12월 10일에 부가세 신고 할 일 추가해 줘') === '2026-12-10|부가세 신고|work|', line('다음 주 화요일 오후 2시 반 한빛푸드 2차 미팅 일정에 넣어 줘'))
  check('D-760 날짜 이어받기 — 마디마다 · 한 덩어리 날짜 하나면 전부 · 여럿이면 앞에서', line('오늘 할 일에 세무서 서류 제출 넣어 주고 내일은 한빛푸드 미팅 넣어 줘') === '2026-12-08|세무서 서류 제출|work| / 2026-12-09|한빛푸드 미팅|work|c1' && run('세무서 서류 제출, 은행 방문 내일 일정에 넣어 줘')?.every((i) => i.date === '2026-12-09') === true && run('오늘 일정에 세무서 서류 제출, 은행 방문, 그리고 내일 한빛푸드 미팅 추가해 줘')?.map((i) => i.date).join(',') === '2026-12-08,2026-12-08,2026-12-09', run('오늘 일정에 세무서 서류 제출, 은행 방문, 그리고 내일 한빛푸드 미팅 추가해 줘'))
  check('D-760 종류 — 개인 일정 · 내 회사 일(업체 안 붙음) · 매일 → 매일 고정(D-763 운동은 개인 일정)', line('개인 일정에 치과 예약 넣어 줘') === '2026-12-08|치과 예약|personal|' && line('내 회사 일로 세금계산서 발행 할 일에 넣어 줘') === '2026-12-08|세금계산서 발행|company|' && line('매일 할 일에 운동 30분 넣어 줘') === '매일|운동 30분|personal|', line('매일 할 일에 운동 30분 넣어 줘'))
  check('D-760 이름 속 낱말은 동사 아님(사업자등록증 · 추가 서류) · 동사가 앞에 와도', line('사업자등록증 받기 할 일에 넣어 줘') === '2026-12-08|사업자등록증 받기|work|' && line('추가 서류 받기 할 일에 넣어 줘') === '2026-12-08|추가 서류 받기|work|' && run('오늘 일정에 추가해 줘 한빛푸드 미팅이랑 은행 방문')?.map((i) => i.content).join(',') === '한빛푸드 미팅,은행 방문')
  check('D-760 묻는 말 · 동사 없는 말 · 일정 말 없는 등록은 넣지 않음(대화창이 보통 질문으로)', ['할 일에 어떻게 추가해?', '일정 추가하는 방법 알려 줘', '한빛푸드 정책자금 받을 수 있어?', '내일 한빛푸드 미팅이야', '새 업체 등록해 줘', '내일 새 업체 등록해 줘', '오늘 할 일 몇 개야', '', '기억해 줘: 한빛푸드는 내년 확장'].every((q) => run(q) === null && !isTodoCommand(q) || q === ''))
  const items = run('오늘 일정에 세무서 서류 제출, 은행 방문, 그리고 내일 한빛푸드 미팅 추가해 줘') ?? []
  check('D-760 판 머리 한 줄 — 오늘 2 · 내일 1 · 매일', todoCommandSummary(items, T) === '오늘 2 · 내일 1' && todoCommandSummary(run('매일 할 일에 운동 넣어 줘') ?? [], T) === '매일 1', todoCommandSummary(items, T))
}

// 19. D-759 말로 적기 — 조용해도 3분 · 최대 10분 · 마이크 문제면 멈춤 · 안드로이드 되풀이 글 합치기 · 오류 말
{
  const base = { stopped: false, now: 1_000_000, startedAt: 1_000_000 - 30_000, lastHeard: 1_000_000 - 5_000, quickEnds: 0 }
  check('D-759 스스로 끝나면 다시 켬(조용한 지 5초 · 2분 59초)', shouldRestart(base) && shouldRestart({ ...base, lastHeard: base.now - (DICTATION_GRACE_MS - 1000) }))
  check('D-759 3분 조용 · 10분 · 사람이 멈춤 · 마이크 오류 · 너무 빨리 계속 끝남 → 안 켬', !shouldRestart({ ...base, lastHeard: base.now - DICTATION_GRACE_MS }) && !shouldRestart({ ...base, startedAt: base.now - DICTATION_MAX_MS }) && !shouldRestart({ ...base, stopped: true }) && !shouldRestart({ ...base, fatal: true }) && !shouldRestart({ ...base, quickEnds: DICTATION_QUICK_END_LIMIT }))
  check('D-759 3분 = 180초 · 10분', DICTATION_GRACE_MS === 180_000 && DICTATION_MAX_MS === 600_000)
  check('D-759 안드로이드 되풀이 글 → 하나로 · 데스크톱 조각은 이어 붙임', mergeFinals(['오늘 일정에', '오늘 일정에 한빛푸드', '오늘 일정에 한빛푸드 미팅 추가해 줘']) === '오늘 일정에 한빛푸드 미팅 추가해 줘' && mergeFinals(['오늘 일정에', ' 한빛푸드 미팅', '']) === '오늘 일정에 한빛푸드 미팅' && joinSpoken('적던 글', '', '말한 것') === '적던 글 말한 것', mergeFinals(['오늘 일정에', ' 한빛푸드 미팅']))
  check('D-759 조용함 · 멈춤은 오류 아님 · 마이크 허락은 사람 말로', dictationErrorText('no-speech').text === '' && !dictationErrorText('aborted').fatal && dictationErrorText('not-allowed').fatal && dictationErrorText('not-allowed').text.includes('마이크') && !/[A-Za-z]{4,}/.test(dictationErrorText('network').text))
  check('D-759 시계 0:12 · 2:41', clockOf(12_000) === '0:12' && clockOf(161_000) === '2:41' && clockOf(-5) === '0:00')
}

// 20. D-761 말 한 마디로 일 시키기(명령 길잡이) · D-762 작업판
{
  const T = '2026-12-08' // 화요일
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }]
  const kind = (q: string) => planCommand(q, { today: T, clients: cs })?.kind ?? null
  // 말 → 숫자
  check('D-761 말한 숫자 — 한글 숫자는 단위 앞에서만 · 세 개 → 3 개', normalizeSpoken('월급 팔백만 원') .includes('800') && /3\s*개/.test(normalizeSpoken('콘텐츠 세 개 뽑아 줘')) && normalizeSpoken('세금 계산') === '세금 계산', normalizeSpoken('콘텐츠 세 개 뽑아 줘'))
  check("D-761 홀로 쓴 한글 숫자 — '월급 팔백 정도' → 800 · '천사 같은' · '일이 많아' 는 그대로", normalizeSpoken('월급 팔백 정도인데').includes('800 정도') && normalizeSpoken('천사 같은 분') === '천사 같은 분' && normalizeSpoken('일이 많아') === '일이 많아' && salaryCommand('대표님 월급 팔백 정도인데 세금은 이십 퍼센트 안으로 맞춰 줘')?.kind === 'ceo' && (salaryCommand('대표님 월급 팔백 정도인데 세금은 이십 퍼센트 안으로 맞춰 줘') as { currentMonthly?: number } | null)?.currentMonthly === 8_000_000, normalizeSpoken('월급 팔백 정도인데'))
  check('D-761 돈 · % · 개수', moneyOf('월급 800만원')[0]?.won === 8_000_000 && moneyOf('연봉 1억 2천')[0]?.won === 120_000_000 && percentOf('세금 20% 안으로') === 20 && percentOf('세금 이십 퍼센트') === 20 && countOf('5개 뽑아 줘') === 5, { m: moneyOf('연봉 1억 2천'), p: percentOf('세금 이십 퍼센트') })
  // 길잡이 — 어떤 일인가
  const cases: [string, string | null][] = [
    ['오늘 콘텐츠 3개 뽑아 줘 제일 잘 터지는 걸로', 'content'],
    ['릴스 대본 2개 만들어 줘', 'content'],
    ['정책자금 주제로 스레드 글 써 줘', 'content'],
    ['1주일치 콘텐츠 한 번에 만들어 줘', 'content'],
    ['대표님 월급 800 정도인데 세금은 20% 안으로 맞춰 줘', 'salary'],
    ['급여 계산해 줘 월 600', 'salary'],
    ['직원 월급 300이면 실수령 얼마야', 'salary'],
    ['연봉 1억 2천이면 세후 얼마야', 'salary'],
    ['가지급금 3억 어떻게 줄여', 'open'],
    ['급여 계산기 열어 줘', 'open'],
    ['상속세 계산기 열어 줘', 'open'],
    ['오늘 일정 뭐 있어', 'schedule'],
    ['이번 주 할 일 알려 줘', 'schedule'],
    ['한빛푸드 서류함 열어 줘', 'open'],
    ['내일 오후 3시 대성정밀 미팅 일정에 넣어 줘', 'todo'],
    // D-767 업체 판정을 묻는 말은 판정 한 장(오늘 대화창은 원래 하던 답으로 — HomeAsk 가 넘긴다)
    ['한빛푸드 정책자금 받을 수 있어?', 'client'],
    ['한빛푸드 정책자금 어떻게 제안할까?', null],
    ['에너지 회사 미팅 뭐 준비해?', null],
    ['내 할 일 가운데 늦은 것 · 오늘 것을 무엇부터 하면 좋을지 순서를 정해 줘', null],
    ['오늘 뭐부터 할까?', null],
    ['내일 미팅 뭐 있어', 'schedule'],
    ['콘텐츠는 어떻게 만들어?', null],
    ['안녕', null],
  ]
  const wrong = cases.filter(([q, k]) => kind(q) !== k).map(([q, k]) => `${q} → ${kind(q)} (기대 ${k})`)
  check('D-761 길잡이 22가지 말 — 콘텐츠 · 급여 · 절세 설계 · 계산기 · 일정 · 업체 화면 · 할 일 · 물음은 null', wrong.length === 0, wrong)
  const goal = planCommand('가지급금 3억 어떻게 줄여', { today: T, clients: cs })
  const tab = planCommand('한빛푸드 서류함 열어 줘', { today: T, clients: cs })
  check('D-761 절세 목표 → 절세 설계(말한 목표 그대로) · 업체 이름 → 그 업체 서류함', goal?.kind === 'open' && goal.path.startsWith('/tools/tax?m=plan&goal=') && decodeURIComponent(goal.path).includes('가지급금 3억') && tab?.kind === 'open' && tab.path === '/ops/clients/c1?tab=docs', { goal, tab })
  const calc = planCommand('급여 계산기 열어 줘', { today: T, clients: cs })
  check('D-761 계산기 여는 말은 계산보다 먼저(대표이사 급여 계산기 · 식은 그대로)', calc?.kind === 'open' && calc.path === '/tools/tax?m=calc&c=t2', calc)
  // 급여 — 세금 계산기 01 식 그대로
  const ceo = salaryCommand('대표님 월급 800 정도인데 세금은 20% 안으로 맞춰 줘')
  const ceoR = ceo ? runSalaryCommand(ceo, T) : null
  check('D-761 대표 월급 800 · 세금 20% 안 → 절세 설계 식으로 추천 월급(지금 20.5% → 추천 7,467,000원)', ceo?.kind === 'ceo' && !!ceoR?.ok && ceoR.rows.some((r) => r.value.includes('7,467,000')) && ceoR.links.some((l) => l.path.startsWith('/tools/tax?m=plan&goal=')), ceoR?.rows)
  const ok600 = salaryCommand('대표 월급 600 세금 20% 안으로')
  const ok600R = ok600 ? runSalaryCommand(ok600, T) : null
  check('D-761 월급 600 이면 이미 20% 안(17.7%)', !!ok600R?.ok && /안|이미/.test(ok600R.title) && ok600R.rows.some((r) => r.value.includes('17.7%')), ok600R?.title)
  const staff = salaryCommand('직원 월급 300이면 실수령 얼마야')
  const staffR = staff ? runSalaryCommand(staff, T) : null
  check('D-761 직원 월급 300 → 실수령 2,626,699원 · 회사 부담 3,341,921원(급여 계산)', staff?.kind === 'staff' && !!staffR?.rows.some((r) => r.value.includes('2,626,699')) && !!staffR?.rows.some((r) => r.value.includes('3,341,921')), staffR?.rows)
  const net = salaryCommand('연봉 1억 2천이면 세후 얼마야')
  const netR = net ? runSalaryCommand(net, T) : null
  check('D-761 연봉 1억 2천 세후 → 지금 월급만 계산(월 7,714,617원 · 22.9%)', net?.kind === 'ceo' && net.onlyCurrent === true && !!netR?.rows.some((r) => r.value.includes('7,714,617')) && !!netR?.rows.some((r) => r.value.includes('22.9%')), netR?.rows)
  check("D-761 숫자 없는 급여 말은 계산하지 않고 한 가지만 묻기 · '최적 급여' 는 가장 적은 부담으로", salaryCommand('급여 계산해 줘') === null && salaryCommand('대표 최적 급여 계산해 줘')?.kind === 'ceo')
  // 콘텐츠 — 뜨는 주제 순 · 가짜 재료
  const cc = contentCommand('오늘 콘텐츠 3개 뽑아 줘 제일 잘 터지는 걸로')
  check('D-761 "콘텐츠 3개 · 잘 터지는" → 3개 · 뜨는 주제 · 형식 섞어', cc?.kind === 'make' && cc.count === 3 && cc.hot && cc.platform === 'mix' && cc.topic === '', cc)
  const tp = contentCommand('정책자금 주제로 스레드 글 2개 써 줘')
  check('D-761 주제 · 형식 · 개수 — 정책자금 · 스레드 · 2', tp?.topic === '정책자금' && tp.platform === 'threads' && tp.count === 2, tp)
  check('D-761 1주일치 → 1주일치 화면', contentCommand('1주일치 콘텐츠 한 번에 만들어 줘')?.kind === 'week')
  const picks: ContentPick[] = ['AI 바우처', '고용지원금 바뀐 점', '가업승계 세금', '노란우산'].map((t, i) => ({ key: `k${i}`, topic: t, strength: i === 0 ? '신호 강함' : '신호 보통', why: '이번 주 조회수가 올라요' }))
  const deps = { now: Date.parse('2026-12-08T10:00:00Z'), picks: async () => ({ picks, sample: false, fetchedAt: Date.parse('2026-12-08T07:00:00Z') }), draft: (p: ContentPick, _pl: string, v: number) => ({ title: `${p.topic} ${v}`, body: `${p.topic} 본문` }) }
  const cr = cc ? await runContentCommand(cc, deps) : null
  check('D-761 콘텐츠 3개 = 신호 강한 순 1~3위 · 초안 3개 · 3시간 전 자료 표시', !!cr?.ok && cr.texts?.length === 3 && cr.texts[0].title.startsWith('1. AI 바우처') && cr.texts[2].title.includes('가업승계') && (cr.notes ?? []).some((n) => n.includes('3시간 전')), { t: cr?.texts?.map((x) => x.title), n: cr?.notes })
  const tr = tp ? await runContentCommand(tp, deps) : null
  check('D-761 주제를 말하면 그 주제로 n개(서로 다른 틀)', !!tr?.ok && tr.texts?.length === 2 && tr.texts.every((x) => x.title.includes('정책자금')) && tr.texts[0].title !== tr.texts[1].title, tr?.texts?.map((x) => x.title))
  const empty = cc ? await runContentCommand(cc, { ...deps, picks: async () => ({ picks: [], sample: true, fetchedAt: 0 }) }) : null
  check('D-761 뜨는 주제가 없으면 실패로(빈 결과로 성공이라 하지 않음)', empty?.ok === false)
  const src = customSource('정책자금 바뀐 점')
  const forms = src ? (['mix', 'threads', 'shorts', 'long', 'blog'] as const).map((pl) => draftFromSource(src, null, pl, 0, T)) : []
  check('D-761 초안은 마케팅 모듈 그대로(형식 다섯 가지 모두 글이 있음)', forms.length === 5 && forms.every((f) => f.title.length > 0 && f.body.length > 20), forms.map((f) => f.body.length))
  // 일정
  const sq = scheduleQuery('오늘 일정 뭐 있어', T)
  const entries = [
    { id: 'j1', entryType: 'follow_up', content: '세무서 서류 제출', dueDate: T, completed: false, clientId: null },
    { id: 'j2', entryType: 'follow_up', content: '견적서 보내기', dueDate: '2026-12-05', completed: false, clientId: 'c2' },
    { id: 'j3', entryType: 'follow_up', content: '은행 방문', dueDate: '2026-12-10', completed: false, clientId: null },
  ] as unknown as JournalEntry[]
  const sr = sq ? scheduleAnswer(sq, entries, [{ id: 'c1', companyName: '㈜한빛푸드', nextAction: '2차 미팅', nextActionDueDate: T }, { id: 'c2', companyName: '대성정밀' }], T) : null
  check('D-761 "오늘 일정" → 늦은 것 먼저 · 오늘 할 일 · 업체 약속(다른 날은 안 셈)', !!sr && sr.rows[0].label.startsWith('늦음') && sr.rows[0].value.includes('대성정밀') && sr.rows.some((r) => r.value === '세무서 서류 제출') && sr.rows.some((r) => r.value.includes('2차 미팅')) && !sr.rows.some((r) => r.value.includes('은행')) && sr.title.includes('할 일 1개') && sr.title.includes('업체 약속 1개'), sr?.rows)
  const wk = scheduleQuery('이번 주 할 일 알려 줘', T)
  check('D-761 "이번 주" → 오늘부터 일요일까지(12/8~12/13 · 늦은 것도 같이)', wk?.from === T && wk.to === '2026-12-13', wk)
  // 저장 · AI 에 같이 보내는 모양
  const back = ceoR ? commandOf(JSON.parse(JSON.stringify(ceoR))) : null
  check('D-761 결과 한 장은 저장했다 꺼내도 그대로 · 망가진 값은 버림', !!back && back.title === ceoR?.title && back.rows.length === ceoR?.rows.length && commandOf({ title: 1 }) === null && commandOf(null) === null)
  const sec = ceoR ? commandSection(ceoR) : null
  check("D-761 AI 에 보내는 칸 이름 '모듈 계산 결과(규칙 계산 · 숫자 그대로)'", !!sec && sec.name.includes('모듈 계산 결과') && sec.rows.length > 0)
  check('D-761 알아들은 것 한 줄', planHeard(planCommand('오늘 콘텐츠 3개 뽑아 줘', { today: T, clients: cs })!).includes('3개'))
  // 어디서 말해도 같은 길(오른쪽 대화 판 · 모듈 대화창 · 찾기)
  const screen = (q: string) => (q.includes('일정') ? [{ kind: 'screen', label: '일정', path: '/ops/calendar', sublabel: '' }] : []) as never
  const h1 = commandHandoff('급여 계산기 열어 줘', T, { allowAssistant: true })
  const h2 = commandHandoff('오늘 콘텐츠 3개 뽑아 줘', T, { allowAssistant: true })
  const h3 = commandHandoff('오늘 콘텐츠 3개 뽑아 줘', T, { allowAssistant: false })
  const h4 = commandHandoff('대표 월급 800 세금 20% 안으로', T, { allowAssistant: true, skipTax: true })
  const h4b = commandHandoff('퇴직금 3억 받으면 세금 얼마야?', T, { allowAssistant: true, skipTax: true })
  const h5 = commandHandoff('일정 열어 줘', T, { allowAssistant: true, search: screen })
  const h6 = commandHandoff('정책자금 받을 수 있어?', T, { allowAssistant: true, search: screen })
  check('D-761 넘기기 — 화면은 바로 · 일은 AI 비서(?ask) · 고객 계정은 넘기지 않음 · 세금 대화창 급여는 가로채지 않음 · 화면 이름도 · 물음은 그대로', h1?.path === '/tools/tax?m=calc&c=t2' && !!h2?.path.startsWith('/assistant?ask=') && h2.label.includes('AI 비서') && h3 === null && h4 === null && h4b === null && h5?.path === '/ops/calendar' && h6 === null, { h1, h2, h3, h4, h4b, h5, h6 })
  // 작업판
  __resetJobs()
  let stopped = false
  const a = startJob({ label: 'AI 비서 · 첫 일', source: 'assistant', path: '/assistant?c=1', stop: () => { stopped = true } })
  const b = startJob({ label: '급여 계산', source: 'command', path: '/' })
  const c = startJob({ label: '오늘 대화', source: 'home', path: '/', seenIf: () => true })
  check('D-762 동시에 셋 — 돌아가는 일 3', runningJobs().length === 3)
  b.done({ detail: '다 했어요' })
  c.done()
  check("D-762 끝나면 '끝남' 줄로 남음 · 그 화면을 보고 있었으면(seenIf) 줄 안 남김", jobsSnapshot().find((j) => j.id === b.id)?.state === 'done' && jobsSnapshot().find((j) => j.id === b.id)?.seen === false && jobsSnapshot().find((j) => j.id === c.id)?.seen === true)
  stopJob(a.id)
  a.done()
  check('D-762 [멈추기] → 멈춤 · 늦게 온 끝 알림은 무시', stopped && jobsSnapshot().find((j) => j.id === a.id)?.state === 'stopped')
  markJobSeen(b.id)
  check('D-762 [닫기] → 본 줄', jobsSnapshot().find((j) => j.id === b.id)?.seen === true && runningJobs().length === 0)
  const f = startJob({ label: '실패', source: 'command', seenIf: () => true })
  f.fail('못 했어요')
  check('D-762 실패는 보고 있어도 줄을 남김', jobsSnapshot().find((j) => j.id === f.id)?.seen === false)
  __resetJobs()
}

// 21. D-763 말에서 핵심만 · 바로 넣기 설정
{
  const T = '2026-12-08'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }]
  const line = (q: string) => (todoCommand(q, T, cs) ?? []).map((i) => `${i.daily ? '매일' : i.date}|${i.content}|${i.kind}|${i.clientId ?? ''}`).join(' / ')
  check("D-763 대표가 실제로 한 말 — '듣고 있어 저녁에 등록 해 줘 저녁에 운동도 하라고 저녁 운동 이렇게' → '저녁 운동' 한 줄 · 개인 일정", line('듣고 있어 저녁에 등록 해 줘 저녁에 운동도 하라고 저녁 운동 이렇게') === '2026-12-08|저녁 운동|personal|' && line('듣고 있어? 저녁에 등록해 줘 저녁에 운동도 하라고 저녁 운동 이렇게') === '2026-12-08|저녁 운동|personal|', line('듣고 있어 저녁에 등록 해 줘 저녁에 운동도 하라고 저녁 운동 이렇게'))
  check("D-763 군말 · '하는 거' 뗌 — '어 오늘 일정에 음 그 한빛푸드 대표님한테 전화하는 거 그거 좀 넣어 줘' → '한빛푸드 대표님한테 전화'", line('어 오늘 일정에 음 그 한빛푸드 대표님한테 전화하는 거 그거 좀 넣어 줘') === '2026-12-08|한빛푸드 대표님한테 전화|work|c1', line('어 오늘 일정에 음 그 한빛푸드 대표님한테 전화하는 거 그거 좀 넣어 줘'))
  check("D-763 '그냥 X 이렇게' 로 다시 말하면 앞 줄 이름이 바뀜(두 줄 아님)", line('오늘 할 일에 은행 가서 통장 정리하기 넣어 줘 그냥 은행 통장 정리 이렇게') === '2026-12-08|은행 통장 정리|work|', line('오늘 할 일에 은행 가서 통장 정리하기 넣어 줘 그냥 은행 통장 정리 이렇게'))
  check("D-763 '…하라고 알려 줘' · '…라고 적어 줘' — '아침 약 먹기' · '은행 가기' · '부가세 신고'", line('내일 아침에 약 먹으라고 알려 줘') === '2026-12-09|아침 약 먹기|personal|' && line('오늘 일정에 은행 가라고 넣어 줘') === '2026-12-08|은행 가기|work|' && line("내일 일정에 '부가세 신고'라고 적어 줘") === '2026-12-09|부가세 신고|work|', line('내일 아침에 약 먹으라고 알려 줘'))
  check("D-763 때 말만 있는 마디는 다음 할 일 앞에 — '저녁에 등록해 줘 산책' → '저녁 산책'", line('저녁에 등록해 줘 산책') === '2026-12-08|저녁 산책|personal|', line('저녁에 등록해 줘 산책'))
  check('D-763 업체 등록 · 묻는 말은 여전히 할 일 아님', !isTodoCommand('내일 새 업체 등록해 줘') && !isTodoCommand('저녁에 새 업체 등록해 줘') && !isTodoCommand('일정 추가하는 방법 알려 줘') && !isTodoCommand('한빛푸드 정책자금 받을 수 있어?'))
  check("D-763 되풀이 합치기 · 이름 속 낱말 지킴('1차 미팅 2차 미팅' · '포도' · '마을')", todoCore('저녁 운동 저녁 운동') === '저녁 운동' && todoCore('1차 미팅 2차 미팅') === '1차 미팅 2차 미팅' && todoCore('포도 사기') === '포도 사기' && todoCore('마을 회관 가기') === '마을 회관 가기')
  check('D-763 할 일 적기 칸 — 말로 받아 적은 글만 핵심으로 · 손으로 쓴 글은 그대로', spokenTodoCore('듣고 있어 저녁에 등록 해 줘 저녁에 운동도 하라고 저녁 운동 이렇게') === '저녁 운동' && spokenTodoCore('부가세 신고 넣어 줘') === '부가세 신고' && spokenTodoCore('세무서 서류 제출') === '세무서 서류 제출' && spokenTodoCore('일정 조율 전화') === '일정 조율 전화', spokenTodoCore('듣고 있어 저녁에 등록 해 줘 저녁에 운동도 하라고 저녁 운동 이렇게'))
  check('D-763 지켜야 할 예전 말투(D-760) 그대로', line('오후 3시에 대성정밀 미팅 잡아 줘') === '2026-12-08|오후 3시 대성정밀 미팅|work|c2' && line('한빛푸드 미팅은 정책자금 서류 확인하는 내용으로 올려 줘') === '2026-12-08|한빛푸드 미팅 — 정책자금 서류 확인|work|c1')
  // 바로 넣기 설정(기본 바로 · 이 브라우저)
  const mem = new Map<string, string>()
  const g = globalThis as unknown as { localStorage?: Storage; window?: unknown }
  const hadLs = g.localStorage
  g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } as Storage
  const first = readVoiceTodoMode()
  writeVoiceTodoMode('confirm')
  const second = readVoiceTodoMode()
  writeVoiceTodoMode('auto')
  check("D-763 말로 할 일 넣기 — 기본은 '바로 넣기' · '확인하고 넣기' 로 바꾸면 기억", first === 'auto' && second === 'confirm' && readVoiceTodoMode() === 'auto' && !mem.has('axmvp.voiceTodo.mode'), { first, second })
  g.localStorage = hadLs
}

// 22. D-764 말로 할 일 끝내기 · 미루기 · D-765 말로 업체 등록
{
  const T = '2026-12-08'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }]
  const ed = (q: string) => todoEditCommand(q, T, cs)
  const sh = (q: string) => {
    const c = ed(q)
    return c ? `${c.action}|${c.words.join(' ')}|${c.to}|${c.clientId ?? ''}|${c.all ? 'all' : ''}|${c.scope}|${c.casual ? 'casual' : ''}` : 'null'
  }
  check("D-764 끝내기 — '한빛푸드 통화 완료해 줘' · '김대표 통화 완료 처리해 줘'(앞 군말) · '신청서 초안 쓰기 체크해 줘'", sh('한빛푸드 통화 완료해 줘') === 'done|한빛푸드 통화||c1||any|' && sh('듣고 있어? 김대표 통화 완료 처리해 줘') === 'done|김대표 통화||||any|' && sh('신청서 초안 쓰기 체크해 줘') === 'done|신청서 초안 쓰기||||any|', sh('한빛푸드 통화 완료해 줘'))
  check("D-764 흔한 끝냄 말 — '저녁 운동했어' · '서류 요청 문자 보냈어' · '계약서 보내기 끝' 은 casual(맞는 할 일이 있을 때만)", sh('저녁 운동했어') === 'done|저녁 운동||||any|casual' && sh('서류 요청 문자 보냈어') === 'done|서류 요청 문자||||any|casual' && sh('계약서 보내기 끝') === 'done|계약서 보내기||||any|casual', sh('저녁 운동했어'))
  check("D-764 옮기기 — '잔금 청구 다음 주 화요일로 미뤄 줘' → 12/15 · '대성정밀 미팅 금요일로 옮겨 줘' → 12/11 · '접수 12월 15일로 변경해 줘' · '운동 내일로 미뤄'", sh('잔금 청구 다음 주 화요일로 미뤄 줘') === 'move|잔금 청구|2026-12-15|||any|' && sh('대성정밀 미팅 금요일로 옮겨 줘') === 'move|대성정밀 미팅|2026-12-11|c2||any|' && sh('접수 12월 15일로 변경해 줘') === 'move|접수|2026-12-15|||any|' && sh('운동 내일로 미뤄') === 'move|운동|2026-12-09|||any|', sh('대성정밀 미팅 금요일로 옮겨 줘'))
  check("D-764 '다' — '오늘 할 일 다 내일로 미뤄 줘' · '밀린 할 일 다 오늘로 옮겨 줘' · '오늘 할 일 다 했어'", sh('오늘 할 일 다 내일로 미뤄 줘') === 'move||2026-12-09||all|today|' && sh('밀린 할 일 다 오늘로 옮겨 줘') === 'move||2026-12-08||all|overdue|' && sh('오늘 할 일 다 했어') === 'done||||all|today|casual', sh('오늘 할 일 다 했어'))
  check("D-764 아닌 말 — 상담 메모('미팅 끝났는데 직원 18명이래') · 물음 · 일정 묻기 · 무엇인지 모르는 '다 했어' · 받은 서류('받았어')", ['한빛푸드 미팅 끝났는데 직원 18명이래', '미팅 끝났어 어떻게 해야 돼?', '오늘 일정 뭐 있어', '다 했어', '사업자등록증 받았어', '내일 3시 미팅 잡아 줘'].every((q) => ed(q) === null))
  // 찾기
  const mk = (id: string, content: string, due: string, extra: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, ownerId: null, entryDate: '2026-12-01', entryType: 'follow_up', content, clientId: null, projectId: null, serviceKey: null, dueDate: due, pinned: false, completed: false, completedAt: null, createdAt: `2026-12-01T00:00:0${id.length}Z`, updatedAt: '', ...extra })
  const list = [
    mk('a', '한빛푸드 대표님 통화', T, { clientId: 'c1' }),
    mk('b', '잔금 청구 — 대성정밀', '2026-12-05', { clientId: 'c2' }),
    mk('c', '저녁 운동', T, { serviceKey: 'personal' }),
    mk('d', '서류 요청 문자 보내기', T),
    mk('e', '서류 요청 문자 보내기', '2026-12-10'),
    mk('f', '물 마시기', '', { pinned: true }),
    mk('g', '끝난 일', T, { completed: true, completedAt: '2026-12-08T01:00:00Z' }),
    mk('h', '대성정밀 미팅 준비', '2026-12-09', { clientId: 'c2' }),
  ]
  const nm = (id: string) => cs.find((c) => c.id === id)?.companyName ?? ''
  const ids = (q: string) => {
    const c = ed(q)
    if (!c) return 'null'
    const m = matchTodoEdit(c, list, T, nm)
    return `${m.picked.map((e) => e.id).join(',')}|${m.choices.map((e) => e.id).join(',')}`
  }
  check("D-764 찾기 — 업체 이름 · 글 낱말로 한 줄(바로) · '대표님' 처럼 할 일 글에 없는 낱말이 섞여도", ids('한빛푸드 대표님 통화 끝났어') === 'a|' && ids('한빛푸드 통화했어요') === 'a|' && ids('잔금 청구 다음 주 화요일로 미뤄 줘') === 'b|' && ids('저녁 운동했어') === 'c|', ids('한빛푸드 통화했어요'))
  check("D-764 같은 글이 둘이면 가까운 날(오늘) 하나 · 끝난 일은 안 찾음 · 매일 고정은 끝내기만(옮기기 0)", ids('서류 요청 문자 보냈어') === 'd|' && ids('끝난 일 완료해 줘') === '|' && ids('물 마시기 했어') === 'f|' && ids('물 마시기 내일로 미뤄 줘') === '|', ids('서류 요청 문자 보냈어'))
  check("D-764 '다' — 오늘 할 일 모두(매일 고정 '오늘 함' 포함) · 밀린 할 일 모두(오늘 것 · 앞으로 것 빼고)", ids('오늘 할 일 다 내일로 미뤄 줘') === 'a,c,d|' && ids('밀린 할 일 다 오늘로 옮겨 줘') === 'b|' && ids('오늘 할 일 다 했어') === 'a,c,d,f|', ids('오늘 할 일 다 했어'))
  check("D-764 여럿이면 고르기(가까운 날 먼저) · 없으면 빈 것(흔한 말은 보통 물음으로)", ids('대성정밀 완료해 줘') === '|h,b' && ids('세금계산서 발행 완료해 줘') === '|' && ids('대표님한테 얘기했어') === '|', ids('대성정밀 완료해 줘'))
  // D-817
  check("D-817 무엇 · 어느 날인지 말하지 않은 '할 일 다 끝냈어 · 할 일 다 내일로 미뤄 줘' 는 오늘 것만(앞날 · 밀린 할 일은 그대로) / 업체를 말하면 그 업체 것 모두", sh('할 일 다 끝냈어') === 'done||||all|today|casual' && sh('할 일 다 내일로 미뤄 줘') === 'move||2026-12-09||all|today|' && ids('할 일 다 끝냈어') === 'a,c,d,f|' && ids('할 일 다 내일로 미뤄 줘') === 'a,c,d|' && sh('대성정밀 할 일 다 완료해 줘').endsWith('|c2|all|any|') && ed('할 일 다 끝냈어')?.heard === '오늘 할 일 모두 끝내기', [sh('할 일 다 끝냈어'), ids('할 일 다 끝냈어'), sh('대성정밀 할 일 다 완료해 줘'), ed('할 일 다 끝냈어')?.heard])
  check("D-817 묻는 말은 끝내기가 아니다 — '방금 뭐 했어 · 누구한테 보냈어 · 어디 다녀왔어 · 견적 얼마 보냈어 · 아까 뭘 넣었어 · 무슨 서류 보냈어' / '얼마 전 통화 끝났어 · ○○ 통화 끝났어' 는 그대로", ['방금 뭐 했어', '누구한테 보냈어', '어디 다녀왔어', '견적 얼마 보냈어', '아까 뭘 넣었어', '무슨 서류 보냈어'].every((q) => ed(q) === null) && ed('한빛푸드 통화 끝났어') !== null && ed('얼마 전 통화 끝났어') !== null, ['방금 뭐 했어', '누구한테 보냈어', '어디 다녀왔어', '견적 얼마 보냈어', '아까 뭘 넣었어', '무슨 서류 보냈어'].filter((q) => ed(q) !== null))
  const mv = ed('잔금 청구 미뤄 줘')!
  const cur = list[1]
  check("D-764 고친 칸 — 끝내기 = 완료 · 옮기기 = 그날 · 날 없이 '미뤄' = 내일(기한이 더 뒤면 그 다음 날) · 알림 글", JSON.stringify(todoEditPatch(ed('잔금 청구 완료해 줘')!, cur, T)) === '{"completed":true}' && todoEditPatch(mv, cur, T).dueDate === '2026-12-09' && todoEditPatch(mv, list[4], T).dueDate === '2026-12-11' && todoEditDoneText(mv, 1, T, '2026-12-09') === '할 일 1개를 내일로 옮겼어요' && todoEditDoneText(ed('잔금 청구 완료해 줘')!, 2, T) === '할 일 2개를 끝냈어요')
  const pc = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p ? `${p.kind}${p.kind === 'open' ? `:${p.path}` : ''}` : 'null'
  }
  check("D-764 길잡이 — 끝내기 · 미루기는 todo-edit(넣기보다 뒤 · 다른 일보다 앞) · 넣기 말은 그대로 todo · AI 비서로 넘김은 분명한 말만", pc('잔금 청구 내일로 미뤄 줘') === 'todo-edit' && pc('한빛푸드 통화 완료해 줘') === 'todo-edit' && pc('내일 잔금 청구 일정에 넣어 줘') === 'todo' && planHeard(planCommand('오늘 할 일 다 내일로 미뤄 줘', { today: T, clients: cs })!) === '오늘 할 일 모두 내일로 옮기기' && commandHandoff('잔금 청구 내일로 미뤄 줘', T, { allowAssistant: true, clients: cs })?.path.startsWith('/assistant?ask=') === true && commandHandoff('저녁 운동했어', T, { allowAssistant: true, clients: cs }) === null)
  // D-765 업체 등록
  const rg = (q: string) => {
    const r = registerCommand(q, cs)
    return r ? `${r.name}|${r.ceo}|${r.phone}|${r.bizNo}|${r.existingId ?? ''}` : 'null'
  }
  check("D-765 업체 등록 말 — 이름 · 대표 · 전화 · 사업자번호(앞 군말 · '라는' · '이름은' · '상호는' · 띄어 말한 번호)", rg('새 업체 미래상사 등록해 줘') === '미래상사||||' && rg('미래상사라는 업체 등록해 줘 대표는 김민수 전화 010-1234-5678') === '미래상사|김민수|010-1234-5678||' && rg('업체 등록해 줘 이름은 그린테크 대표 박지훈') === '그린테크|박지훈|||' && rg('고객 하나 추가해 줘 상호는 동해수산 사업자번호 123-45-67890') === '동해수산|||123-45-67890|' && rg('듣고 있어? 새 고객 서울컨설팅 추가해 줘 대표님은 이영희 010 9876 5432') === '서울컨설팅|이영희|010-9876-5432||', rg('미래상사라는 업체 등록해 줘 대표는 김민수 전화 010-1234-5678'))
  check("D-765 이미 있는 이름이면 그 업체(두 벌 0) · 이름 없이 '새 거래처 등록' 은 빈 창 · 물음 · 일정 말은 아님", rg('한빛푸드 업체 등록해 줘') === '한빛푸드||||c1' && rg('새 거래처 등록') === '||||' && rg('업체 등록 어떻게 해?') === 'null' && rg('내일 업체 서류 받고 일정에 넣어 줘') === 'null')
  check("D-765 길잡이 — 새 업체 → 등록 창 주소(값이 채워진 채) · 있는 업체 → 그 업체 화면 · 고객 계정도 됨", pc('새 업체 미래상사 등록해 줘 대표 김민수') === `open:/ops/clients?new=1&name=${encodeURIComponent('미래상사')}&ceo=${encodeURIComponent('김민수')}` && pc('한빛푸드 업체 등록해 줘') === 'open:/ops/clients/c1' && planCommand('새 업체 미래상사 등록해 줘', { today: T, clients: cs, basic: true })?.kind === 'open')
  const pf = registerPrefill(registerPath({ name: '미래상사', ceo: '김민수', phone: '010-1234-5678', bizNo: '123-45-67890', existingId: null }).split('?')[1])
  check("D-765 등록 창이 받는 칸 — 모양이 맞는 값만(이상한 번호는 버림) · new=1 이 없으면 안 받음", JSON.stringify(pf) === JSON.stringify({ companyName: '미래상사', contactName: '김민수', contactPhone: '010-1234-5678', businessNumber: '123-45-67890' }) && registerPrefill('new=1&name=A상사&phone=12345')?.contactPhone === '' && registerPrefill('name=A상사') === null, pf)
  // D-766 끝난 작업 → 종
  const now = Date.parse('2026-12-08T10:00:00Z')
  const raw = JSON.stringify([
    { id: 'j1', label: 'AI 비서 · 정책자금', detail: '다 했어요', state: 'done', startedAt: now - 9000, endedAt: now - 5000, path: '/assistant?c=1', source: 'assistant' },
    { id: 'j2', label: '콘텐츠 뽑기', detail: '못 했어요', state: 'failed', endedAt: now - 1000, path: 'https://evil.example', source: 'x' },
    { id: 'j3', label: '어제 일', detail: '', state: 'done', endedAt: now - 25 * 3600 * 1000 },
    { id: 'j4', label: '멈춘 일', state: 'stopped', endedAt: now - 100 },
    { id: 'j5', label: '돌던 일', state: 'running', endedAt: now - 100 },
    'x',
  ])
  const hy = hydrateJobs(raw, now)
  check('D-766 안 본 끝난 줄 다시 올리기 — 끝남 · 실패만 · 하루 지난 것 · 멈춤 · 돌던 일 · 이상한 주소는 버림', hy.map((j) => `${j.id}:${j.state}:${j.path ?? '-'}:${j.source}`).join(',') === 'j1:done:/assistant?c=1:assistant,j2:failed:-:command' && hydrateJobs('{', now).length === 0 && hydrateJobs(null, now).length === 0, hy)
  __resetJobs()
  const ja = startJob({ label: '끝날 일', source: 'command' })
  const jb = startJob({ label: '실패할 일', source: 'command' })
  const jc = startJob({ label: '멈출 일', source: 'command', stop: () => undefined })
  const jd = startJob({ label: '보고 있던 일', source: 'command', seenIf: () => true })
  ja.done()
  jb.fail()
  stopJob(jc.id)
  jd.done()
  const bell1 = unseenFinished(jobsSnapshot()).map((j) => j.label).sort().join(',')
  markJobSeen(ja.id)
  const bell2 = unseenFinished(jobsSnapshot()).map((j) => j.label).join(',')
  check('D-766 종에 보일 끝난 작업 — 끝남 · 실패(보고 있던 일 · 내가 멈춘 일은 빼고) · 본 줄은 빠짐', bell1 === '끝날 일,실패할 일' && bell2 === '실패할 일', { bell1, bell2 })
  __resetJobs()
}

// 23. D-767 ~ D-770 말로 묻기(업체 판정 · 업체 한 줄 · 돈 · 보낼 안내 · 도움말) · 말로 쓰기(메모 · 비용 · 취소 · 설정) · 소리로
{
  const T = '2026-12-08'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string, basic = false) => {
    const p = planCommand(q, { today: T, clients: cs, basic })
    if (!p) return 'null'
    if (p.kind === 'client') return `client:${p.ask.kind}:${p.ask.kind === 'info' ? p.ask.fields.join('+') : p.ask.modules.join('+')}:${p.ask.clientId}`
    if (p.kind === 'money') return `money:${p.ask.ym}:${p.ask.focus}`
    if (p.kind === 'setting') return `setting:${p.cmd.key}=${p.cmd.value}`
    return p.kind
  }
  // D-767 업체 묻기
  check("D-767 업체 한 줄 — 전화 · 대표 · 서류 · 다음 약속 · 받을 돈 · 사업자번호('번호 알려' 를 전화로 읽지 않음) · 한눈에", pk('한빛푸드 전화번호 뭐야') === 'client:info:phone:c1' && pk('한빛푸드 대표님 성함이 뭐였지') === 'client:info:person:c1' && pk('대성정밀 서류 뭐 남았어') === 'client:info:docs:c2' && pk('대성정밀 다음 미팅 언제야') === 'client:info:next:c2' && pk('한빛푸드 받을 돈 얼마야') === 'client:info:money:c1' && pk('한빛푸드 사업자번호 알려 줘') === 'client:info:biz:c1' && pk('한빛푸드 현황 알려 줘') === 'client:info:person+phone+next+docs+money:c1', pk('한빛푸드 사업자번호 알려 줘'))
  check("D-767 판정 한 장 — '정책자금 돼?' · '연구소 만들 수 있어?' · '창업감면 받을 수 있어?' · '뭐부터 제안해?'(모듈 가리지 않음)", pk('한빛푸드 정책자금 돼?') === 'client:verdict:policy-funding:c1' && pk('대성정밀 연구소 만들 수 있어?') === 'client:verdict:labcare:c2' && pk('한빛푸드 창업감면 받을 수 있어?') === 'client:verdict:startup-tax:c1' && pk('한빛푸드 뭐부터 제안해?') === 'client:verdict::c1', pk('대성정밀 연구소 만들 수 있어?'))
  check('D-767 풀어 써야 하는 물음 · 모듈 서류 · 숫자 가정 · 들은 말 · 열기 말은 그대로(대화 · 다른 길잡이)', ['한솔테크 정책자금 어떻게 진행하면 좋을까?', '한솔테크 정책자금 한 번 더 정리해 줘', '한솔테크 정책자금 서류 뭐 받아야 해?', '한솔테크 1차 미팅 가는데 정책자금 어떻게 제안할까?', '한솔테크 청년 채용하면 뭐부터 챙겨야 해?', '한솔테크 미팅 준비', '한솔테크 작년 매출 52억이고 직원 18명이래'].every((q) => pk(q) === 'null') && pk('한솔테크') === 'client:info:person+phone+next+docs+money:c3' && pk('한빛푸드 서류함 열어 줘') === 'open' && pk('한솔테크 가지급금 3억 어떻게 줄여') === 'open')
  check('D-767 고객 계정(기본 OS) — 판정은 닫힘 · 업체 한 줄은 열림 / 오른쪽 판 · 모듈 대화창은 판정을 가로채지 않음', pk('한빛푸드 정책자금 돼?', true) === 'null' && pk('한빛푸드 전화번호 뭐야', true) === 'client:info:phone:c1' && commandHandoff('한빛푸드 정책자금 돼?', T, { allowAssistant: true, clients: cs, skipVerdict: true }) === null && commandHandoff('한빛푸드 정책자금 돼?', T, { allowAssistant: true, clients: cs })?.path.startsWith('/assistant?ask=') === true)
  check("D-764 고침 — 앞날 약속('다음 주 화요일에 2차 미팅 하기로 했어')은 끝낸 일이 아님", pk('한솔테크 다음 주 화요일 오후 2시에 2차 미팅 하기로 했어') === 'null' && pk('내일 방문하기로 했어') === 'null' && pk('한빛푸드 통화했어') === 'todo-edit')
  const rec = normalizeClientOps({
    id: 'c1',
    companyName: '㈜한빛푸드',
    contactName: '이과장',
    representativeName: '김대표',
    contactPhone: '010-1234-5678',
    businessNumber: '123-45-67890',
    nextAction: '2차 미팅',
    nextActionDueDate: '2026-12-11',
    fees: [
      { id: 'f1', serviceKey: null, kind: 'deposit', label: '착수금', amount: 3_300_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-12-01', receivedAt: null, note: '' },
      { id: 'f2', serviceKey: null, kind: 'deposit', label: '계약금', amount: 1_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-11-01', receivedAt: '2026-11-02', note: '' },
    ],
    docRequests: [{ id: 'r1', sentAt: '2026-12-05', sentAtIso: '2026-12-05T01:00:00Z', title: '서류 요청', items: [{ id: 'i1', label: '재무제표' }, { id: 'i2', label: '4대보험 가입자 명부' }] }],
  } as never)
  const info = (q: string) => {
    const a = clientAsk(q, cs)
    return a && a.kind === 'info' ? clientInfoResult(a, rec, T) : null
  }
  const phone = info('한빛푸드 전화번호 뭐야')!
  check('D-767 전화 — 값은 줄에만 · 머리 글에는 번호 · 사람 이름 0 · [전화 걸기](숫자만) · AI 로 안 감(aiText 없음)', phone.rows.some((r) => r.label === '전화' && r.value === '010-1234-5678') && !/\d{3}/.test(phone.title) && !phone.title.includes('김대표') && phone.call?.tel === '01012345678' && phone.aiText === '' && commandOf(JSON.parse(JSON.stringify(phone)))?.call?.tel === '01012345678', phone)
  const person = info('한빛푸드 대표님 성함이 뭐였지')!
  check('D-767 대표 · 담당 — 대표 이름 · 담당(다르면 따로) · 머리 글에 이름 0', person.rows.map((r) => `${r.label}=${r.value}`).join('|') === '대표=김대표|담당=이과장' && !person.title.includes('김대표') && !person.title.includes('이과장'), person)
  const docs = info('한빛푸드 서류 뭐 남았어')!
  check("D-767 서류 — 요청한 서류 '받은 0/2 · 3일째' · 아직 안 받은 서류 2개(이름) · [서류함 열기]", docs.rows.some((r) => r.label === '요청한 서류' && r.value === '받은 0/2 · 3일째') && docs.rows.some((r) => r.value === '재무제표') && docs.title.includes('안 받은 서류 2개') && docs.links[0].path === '/ops/clients/c1?tab=docs', docs.rows)
  const money = info('한빛푸드 받을 돈 얼마야')!
  check('D-767 받을 돈 — 수금 탭과 같은 계산(지금 받을 돈 330만 · 지난 돈 · 받은 돈 100만)', money.rows.some((r) => r.label === '지금 받을 돈' && r.value === '3,300,000원') && money.rows.some((r) => r.label === '받은 돈' && r.value === '1,000,000원') && money.title.includes('3,300,000원'), money.rows)
  const next = info('한빛푸드 다음 미팅 언제야')!
  check("D-767 다음 할 일 — '12/11 · 2차 미팅'", next.rows[0].value === '12/11 · 2차 미팅', next.rows)
  const ins = (key: string, label: string, tone: 'good' | 'maybe' | 'need', headline: string, extra: Record<string, unknown> = {}) => ({ key, label, tone, headline, detail: '', missing: [] as string[], openPath: `/tools/${key}?client=c1`, openLabel: `${label} 열기`, action: null, ...extra })
  const insights = [ins('policy-funding', '정책자금', 'good', '운전자금 1억 안팎 — 중진공 먼저', { amount: '최대 1억원', missing: ['재무제표'] }), ins('employment', '고용지원금', 'maybe', '청년 채용 계획이 있으면 검토'), ins('labcare', '연구소', 'need', '연구 전담 인력 정보가 필요해요')]
  const vAsk = (q: string) => clientAsk(q, cs) as Extract<NonNullable<ReturnType<typeof clientAsk>>, { kind: 'verdict' }>
  const v1 = clientVerdictResult(vAsk('한빛푸드 정책자금 돼?'), rec, insights as never)
  check('D-767 판정 한 장 — 받은 판정 줄 그대로(이름표 · 한 줄 · 금액 · 더 필요한 것) · 모듈 열기 · 맞춤 추천', v1.ok && v1.rows[0].label === '정책자금 · 가능성 높음' && v1.rows[0].value === '운전자금 1억 안팎 — 중진공 먼저' && v1.rows[1].value === '최대 1억원' && (v1.notes ?? []).some((n) => n.includes('재무제표')) && v1.links[0].path === '/tools/policy-funding?client=c1' && v1.links.some((l) => l.path === '/ops/clients/c1?tab=smart') && v1.aiText.includes('운전자금 1억 안팎'), v1)
  const v2 = clientVerdictResult(vAsk('한빛푸드 뭐부터 제안해?'), rec, insights as never)
  const v3 = clientVerdictResult(vAsk('한빛푸드 창업감면 받을 수 있어?'), rec, insights as never)
  {
    // D-999 곧 넘는 문턱 — 카드의 soon 그대로 한 줄(모듈을 짚은 물음에도) · AI 글에도 · 없으면 예전 그대로
    const withSoon = [ins('policy-funding', '정책자금', 'good', '운전자금 1억 안팎 — 중진공 먼저', { soon: { on: '2027-02-15', why: '2027.2.15 업력 7년 — 그 전에 창업기반지원자금 볼 때' } }), insights[1], insights[2]]
    const vs = clientVerdictResult(vAsk('한빛푸드 뭐부터 제안해?'), rec, withSoon as never)
    const vs1 = clientVerdictResult(vAsk('한빛푸드 정책자금 돼?'), rec, withSoon as never)
    check("D-999 판정 한 장에 '정책자금 — 2027.2.15 업력 7년 — 그 전에 창업기반지원자금 볼 때' · AI 글 '곧 넘는 문턱' · 모듈을 짚어도",
      (vs.notes ?? []).includes('정책자금 — 2027.2.15 업력 7년 — 그 전에 창업기반지원자금 볼 때') && vs.aiText.includes('곧 넘는 문턱: 2027.2.15 업력 7년') && (vs1.notes ?? []).some((n) => n.includes('업력 7년')), vs.notes)
  }
  check("D-767 '뭐부터 제안해?' = 가능성 있는 것만(자료 부족은 빼고) · 판정 없는 모듈은 지어내지 않음(ok 아님)", v2.rows.filter((r) => r.label.includes(' · ')).length === 2 && !v2.rows.some((r) => r.label.startsWith('연구소')) && !v3.ok && v3.rows.length === 0, { v2: v2.rows, v3: v3.title })
  // D-971 이미 제안한 업체 — '뭐부터 제안해?' 한 장에 지금 상태 한 줄(모듈을 짚은 물음 · 드린 적 없는 업체는 예전 그대로)
  {
    const v2p = clientVerdictResult(vAsk('한빛푸드 뭐부터 제안해?'), rec, insights as never, '12/12 진단서 인쇄 — 12/15 에 전달 · 반응 확인')
    const v1p = clientVerdictResult(vAsk('한빛푸드 정책자금 돼?'), rec, insights as never, '12/12 진단서 인쇄 — 12/15 에 전달 · 반응 확인')
    check("D-971 '뭐부터 제안해?' — 드린 업체면 '제안 상태 — …' 가 맨 앞 줄 · AI 에 가는 글에도 한 줄 · 판정 줄 · 제목은 그대로", v2p.notes?.[0] === '제안 상태 — 12/12 진단서 인쇄 — 12/15 에 전달 · 반응 확인' && v2p.aiText.includes('- 제안 상태(진단서를 인쇄 · 복사한 기록과 전달 · 반응 확인 할 일 — 고객이 받았는지는 확인 전): 12/12 진단서 인쇄 — 12/15 에 전달 · 반응 확인') && JSON.stringify(v2p.rows) === JSON.stringify(v2.rows) && v2p.title === v2.title, v2p.notes)
    check('D-971 모듈을 짚은 물음 · 상태를 안 넘긴 부름은 예전 한 장 그대로', JSON.stringify(v1p) === JSON.stringify(v1) && !(v2.notes ?? []).some((n) => n.startsWith('제안 상태')) && !v2.aiText.includes('제안 상태'))
    // D-989 마지막으로 남긴 반응 — 업체 화면과 같은 기록에서 반응 이름 · 날만(들은 말은 화면 · AI 모두 0)
    const hist = pitchReplyHistory([
      { id: 'r1', entryType: 'note', serviceKey: 'pitch:reply', clientId: 'c1', dueDate: '', completed: false, content: pitchReplyText('later', ['정책자금'], '내년 예산 나오면 다시 보자고 하심 010-1234-5678'), entryDate: '2026-12-16', createdAt: '2026-12-16T05:00:00.000Z' },
      { id: 'r0', entryType: 'note', serviceKey: 'pitch:reply', clientId: 'c1', dueDate: '', completed: false, content: pitchReplyText('yes', ['연구소']), entryDate: '2026-12-02', createdAt: '2026-12-02T05:00:00.000Z' },
    ], 'c1')
    const short = pitchReplyShort(hist[0], T)
    const v2r = clientVerdictResult(vAsk('한빛푸드 뭐부터 제안해?'), rec, insights as never, '12/12 진단서 인쇄 — 12/15 에 전달 · 반응 확인', short, !!hist[0]?.said)
    const v2n = clientVerdictResult(vAsk('한빛푸드 뭐부터 제안해?'), rec, insights as never, '', pitchReplyShort(hist[1], T), !!hist[1]?.said)
    const v1r = clientVerdictResult(vAsk('한빛푸드 정책자금 돼?'), rec, insights as never, '', short)
    check("D-989 '뭐부터 제안해?' — 제안 상태 다음 줄 '지난 반응 12/16 보류(진단서) — 들은 말은 업체 화면에서 봐요' · AI 글에도 반응 이름 · 날만 · 들은 말 · 번호 0 · 판정 줄 · 제목 그대로",
      short === '지난 반응 12/16 보류(진단서)' && v2r.notes?.[0]?.startsWith('제안 상태 — ') && v2r.notes?.[1] === '지난 반응 12/16 보류(진단서) — 들은 말은 업체 화면에서 봐요' && v2r.aiText.includes('- 지난 반응 12/16 보류(진단서)(담당자가 남긴 고객 반응 — 반응 이름 · 날만)') && !JSON.stringify(v2r).includes('내년 예산') && !JSON.stringify(v2r).includes('010-') && JSON.stringify(v2r.rows) === JSON.stringify(v2.rows) && v2r.title === v2.title,
      { notes: v2r.notes, short })
    check("D-989 들은 말을 안 적은 반응은 '지난 반응 12/2 관심 있음(진단서)' 한 줄만(업체 화면 안내 없음)", v2n.notes?.[0] === '지난 반응 12/2 관심 있음(진단서)', v2n.notes)
    check("D-989 모듈을 짚은 물음('정책자금 돼?')에는 반응 줄 없음 · 반응을 남긴 적 없으면('') 예전 한 장 그대로 · 오늘 남긴 반응은 '오늘'",
      JSON.stringify(v1r) === JSON.stringify(v1) && JSON.stringify(clientVerdictResult(vAsk('한빛푸드 뭐부터 제안해?'), rec, insights as never, '', pitchReplyShort(undefined, T))) === JSON.stringify(v2) && pitchReplyShort(hist[0], '2026-12-16') === '지난 반응 오늘 보류(진단서)')
  }
  // D-768 돈 · 보낼 안내 · 도움말
  check("D-768 돈 묻기 — 이번 달 · 지난달 · 매출/비용/남는 돈/받을 돈 · '어떻게 늘리지' · 급여 · 적기 말은 아님", pk('이번 달 매출 얼마야') === 'money:2026-12:revenue' && pk('지난달 얼마 벌었어') === 'money:2026-11:revenue' && pk('이번 달 남는 돈 얼마야') === 'money:2026-12:all' && pk('이번 달 비용 얼마 나갔어') === 'money:2026-12:cost' && pk('받을 돈 얼마 남았어') === 'money:2026-12:receivable' && pk('이번 달 매출 어떻게 늘리지') === 'null' && moneyAsk('대표 월급 얼마가 좋아', T) === null && moneyAsk('주유비 6만 원 비용으로 적어 줘', T) === null && moneyAsk('1월에 매출 얼마야', '2026-01-15')?.ym === '2026-01' && moneyAsk('지난달 매출 얼마야', '2026-01-15')?.ym === '2025-12')
  check("D-817 돈 묻기 — 한 해 · 분기를 묻는 말은 이번 달 숫자로 답하지 않는다(올해 · 작년 · 3분기 · 상반기) · '11월 매출 얼마야' 는 그 달로(아직 안 온 달은 지난해) · '이번 달 얼마 썼어' 는 쓴 돈 / 'AI 얼마 썼어 · 글 얼마 썼어' 는 돈이 아님", moneyAsk('올해 매출 얼마야', T)?.year === 2026 && moneyAsk('작년 매출 얼마였어', T)?.year === 2025 && moneyAsk('3분기 매출 얼마야', T) === null && moneyAsk('상반기 비용 얼마야', T) === null && moneyAsk('11월 매출 얼마야', T)?.ym === '2026-11' && moneyAsk('11월 매출 얼마야', T)?.label === '11월' && moneyAsk('3월 비용 얼마야', T)?.ym === '2026-03' && moneyAsk('12월 매출 얼마야', T)?.label === '이번 달(12월)' && moneyAsk('이번 달 얼마 썼어', T)?.focus === 'cost' && moneyAsk('지난달 얼마 썼어', T)?.ym === '2026-11' && moneyAsk('AI 얼마 썼어', T) === null && moneyAsk('글 얼마 썼어', T) === null && moneyAsk('이번 달 매출 얼마야', T)?.label === '이번 달(12월)', [moneyAsk('올해 매출 얼마야', T), moneyAsk('11월 매출 얼마야', T), moneyAsk('이번 달 얼마 썼어', T), moneyAsk('AI 얼마 썼어', T)])
  check("D-817 아직 안 온 달 — 1월에 '12월 매출 얼마야' 는 지난해 12월", moneyAsk('12월 매출 얼마야', '2027-01-05')?.ym === '2026-12' && moneyAsk('12월 매출 얼마야', '2027-01-05')?.label === '지난해 12월', moneyAsk('12월 매출 얼마야', '2027-01-05'))
  const sum = monthSummary({ records: [rec], subscriptions: [], expenses: [{ id: 'e1', date: '2026-12-03', name: '주유비', category: 'travel', amount: 60_000, currency: 'KRW', payMethod: '', memo: '', clientId: '', createdAt: '', updatedAt: '' }], settings: DEFAULT_SETTINGS, incomes: [] }, '2026-12', T)
  const mr = moneyResult(moneyAsk('이번 달 남는 돈 얼마야', T)!, sum)
  check('D-768 돈 한 장 — 매출 · 비용 화면의 그 달 요약 그대로(들어온 돈 · 들어올 예정 · 나간 돈 6만 · 남는 돈) · [매출 · 비용 열기]', mr.rows.some((r) => r.label === '나간 돈' && r.value === '60,000원') && mr.rows.some((r) => r.label.startsWith('남는 돈') && r.value === `${sum.netSoFar.toLocaleString('ko-KR')}원`) && mr.rows.some((r) => r.label === '들어올 예정' && r.value.startsWith(`${sum.revenue.expected.toLocaleString('ko-KR')}원`)) && mr.links[0].path === '/money', mr.rows)
  check("D-768 보낼 안내 묻기 — '오늘 보낼 안내 뭐 있어' · '누구한테 연락해야 돼' / 문구를 만들라는 말은 아님", pk('오늘 보낼 안내 뭐 있어') === 'notices' && pk('누구한테 연락해야 돼') === 'notices' && !noticeAsk('서류 요청 안내 문구 만들어 줘'))
  const nr = noticeResult([{ key: 'k1', kind: 'meet', clientId: 'c1', companyName: '㈜한빛푸드', title: '내일 2차 미팅 · 오후 2시', text: '안녕하세요 김대표님', phone: '010-1234-5678', mark: { type: 'notice', id: 'x' }, rank: 1 }], { meet: '약속 안내' })
  check('D-768 보낼 안내 한 장 — 업체 · 종류 · 한 줄(문구 · 전화는 싣지 않음) · [보낼 안내 판 열기] · 없으면 없다고', nr.rows[0].label === '㈜한빛푸드 · 약속 안내' && nr.rows[0].value === '내일 2차 미팅 · 오후 2시' && !JSON.stringify(nr).includes('010-1234') && !JSON.stringify(nr).includes('김대표님') && nr.links[0].path === '/?notices=1' && noticeResult([], {}).title.includes('없어요'), nr)
  check("D-768 도움말 — '뭐라고 말하면 돼?' · '말로 뭘 시킬 수 있어' · '도움말' / '할 일에 어떻게 추가해?' 는 아님", pk('뭐라고 말하면 돼?') === 'help' && pk('말로 뭘 시킬 수 있어') === 'help' && pk('도움말') === 'help' && !helpAsk('할 일에 어떻게 추가해?') && !helpAsk('한솔테크 정책자금 어떻게 진행하면 좋을까?'))
  const hp = helpResult(false, '한솔테크(주)')
  const hb = helpResult(true, '한솔테크(주)')
  const notHeard = [...SAY_GROUPS.filter((g) => !g.basicOnly).flatMap((g) => g.says), ...(hp.says ?? [])].filter((say) => planCommand(say, { today: T, clients: cs }) === null && commandHandoff(say, T, { allowAssistant: true, clients: cs, search: (q) => (/일정/.test(q) ? [{ key: 'calendar', kind: 'screen', label: '일정', sublabel: '', path: '/ops/calendar' }] : []) }) === null)
  check('D-768 도움말에 적은 말은 길잡이가 전부 알아듣는다(하나라도 못 알아들으면 실패) · 업체 이름을 넣은 보기 · 고객 계정엔 전문 모듈 보기 0', notHeard.length === 0 && (hp.says ?? []).some((x) => x === '한솔테크 전화번호 뭐야') && !(hb.says ?? []).some((x) => /월급|계산기|정책자금/.test(x)) && (hp.says ?? []).length <= 40 && (hp.says ?? []).includes('한솔테크 미팅 안내 보냈어') && (hp.says ?? []).includes('한솔테크 사업자등록증 받았어') && (hp.says ?? []).includes('한솔테크 메모해 줘 다음 주에 다시 통화하기로 함') && (hp.says ?? []).includes('한솔테크 최근에 뭐 했어') && (hp.says ?? []).includes('한솔테크에 맞는 지원사업 뭐 있어') && (hp.says ?? []).includes('한솔테크 청년 2명 뽑으면 얼마 받아') && (hp.says ?? []).includes('한솔테크 보낼 문구 줘') && (hp.says ?? []).includes('한솔테크 잔금 받았어') && (hp.says ?? [])[0] === '오늘 브리핑해 줘', { notHeard, says: hp.says })
  // D-819 계정 말 · 닫힌 화면
  {
    const ak = (q: string, basic = true) => {
      const p = planCommand(q, { today: T, clients: cs, basic })
      if (!p) return 'null'
      if (p.kind === 'account') return `account:${p.ask.kind}${p.ask.label ? ':' + p.ask.label : ''}`
      if (p.kind === 'open') return `open:${p.path}`
      return p.kind
    }
    const basicNotHeard = [...SAY_GROUPS.filter((g) => !g.pro).flatMap((g) => g.says), ...(hb.says ?? [])].filter((say) => planCommand(say, { today: T, clients: cs, basic: true }) === null && commandHandoff(say, T, { allowAssistant: false, basic: true, clients: cs, search: (q) => (/일정/.test(q) ? [{ key: 'calendar', kind: 'screen', label: '일정', sublabel: '', path: '/ops/calendar' }] : []) }) === null)
    check('D-819 고객 계정 도움말에 적은 말은 고객 계정 길잡이가 전부 알아듣는다 · 계정 보기(이용 기간 · 문의)가 들어 있다 · AI 비서를 말하지 않는다(고객에게 닫힌 화면) / 대표 도움말에는 계정 보기 없음', basicNotHeard.length === 0 && (hb.says ?? []).includes('이용 기간 언제까지야') && (hb.says ?? []).includes('문의하고 싶어') && !(hb.notes ?? []).join(' ').includes('AI 비서') && (hp.notes ?? []).join(' ').includes('AI 비서') && !(hp.says ?? []).includes('이용 기간 언제까지야'), basicNotHeard)
    check("D-819 요금제 · 이용 기간(고객 계정만) — '요금제 얼마야 · 결제는 어떻게 해 · 무료 기간 언제까지야 · 이용 기간 언제까지야 · AI 사용량 얼마나 남았어' / 대표 계정은 아님 · '정기 결제 뭐 있어' 는 내 구독 목록 · 업체 돈 이야기는 아님", ['요금제 얼마야', '결제는 어떻게 해', '무료 기간 언제까지야', '이용 기간 언제까지야', 'AI 사용량 얼마나 남았어', '해지하고 싶어', '카드 바꾸고 싶어'].every((q) => ak(q) === 'account:plan') && ak('요금제 얼마야', false) === 'null' && ak('정기 결제 뭐 있어') === 'money' && ak('한솔테크 결제 언제 해') !== 'account:plan' && ak('이번 달 매출 얼마야') === 'money', ['요금제 얼마야', '결제는 어떻게 해', '무료 기간 언제까지야', '이용 기간 언제까지야', 'AI 사용량 얼마나 남았어', '해지하고 싶어', '카드 바꾸고 싶어'].map((q) => ak(q)))
    check("D-819 문의 · 비밀번호 · 쓰는 법 · 내 자료 — '문의하고 싶어 · 고객센터 어디야 · 오류 신고할래' → 문의하기 · '비밀번호 바꾸고 싶어 · 비번 변경' → 설정(그 칸 펼친 채) · '사용법 알려 줘' → 사용법 안내 · '내 자료 내려받고 싶어' → 설정 › 데이터 / '새 상담 신청 있어 · 받은 문의 있어' 는 받은 것 묻기 · '도와줘' 는 도움말(대표 계정도 같음)", ak('문의하고 싶어') === 'open:/support' && ak('고객센터 어디야') === 'open:/support' && ak('오류 신고할래') === 'open:/support' && ak('문의하고 싶어', false) === 'open:/support' && ak('비밀번호 바꾸고 싶어') === 'open:/settings?pw=1' && ak('비번 변경하고 싶어') === 'open:/settings?pw=1' && ak('사용법 알려 줘') === 'open:/guide' && ak('내 자료 내려받고 싶어') === 'open:/settings?tab=data' && ak('새 상담 신청 있어') === 'inbox' && ak('도와줘') === 'help' && ak('도와줘', false) === 'help' && ak('백업 받아 줘') === 'open:/settings?tab=data', [ak('문의하고 싶어'), ak('고객센터 어디야'), ak('오류 신고할래'), ak('비밀번호 바꾸고 싶어'), ak('사용법 알려 줘'), ak('내 자료 내려받고 싶어'), ak('새 상담 신청 있어'), ak('도와줘')])
    check("D-819 로그아웃은 한 번 누르게(바로 안 함) · '로그아웃 하지 마 · 로그아웃 해도 돼' 는 아님 / 인사 · 고맙다는 말은 고객 계정에서 AI 를 부르지 않는다(대표 계정은 예전처럼 보통 물음)", ak('로그아웃 해 줘') === 'account:signout' && ak('로그아웃', false) === 'account:signout' && ak('로그아웃 하지 마') === 'null' && ak('로그아웃 해도 돼') === 'null' && ak('안녕') === 'account:hello' && ak('안녕하세요') === 'account:hello' && ak('고마워') === 'account:thanks' && ak('안녕', false) === 'null' && ak('안녕하세요 한솔테크 미팅 뭐 준비해') !== 'account:hello', [ak('로그아웃 해 줘'), ak('로그아웃 하지 마'), ak('안녕'), ak('고마워'), ak('안녕', false)])
    check("D-819 고객 계정에 닫힌 화면을 열어 달라는 말 — '○○ 정책자금 열어 줘 · ○○ 진단서 뽑아 줘 · 퇴직금 계산기 열어 줘' → '아직 열려 있지 않아요' 한 장(AI 로 넘기지 않음 · 메뉴 이름만 부른 말은 화면 찾기 표가 같은 한 장으로) / 묻는 말 · 계산('가지급금 3억이면 손실 얼마야 · ○○ 정책자금 돼')은 예전처럼 보통 물음 · 대표 계정은 그대로 열림", ak('한솔테크 정책자금 열어 줘').startsWith('account:closed') && ak('한솔테크 진단서 뽑아 줘').startsWith('account:closed') && ak('퇴직금 계산기 열어 줘').startsWith('account:closed') && ak('가지급금 3억이면 손실 얼마야') === 'null' && ak('한솔테크 정책자금 돼') === 'null' && ak('한솔테크 정책자금 열어 줘', false).startsWith('open:') && ak('퇴직금 계산기 열어 줘', false).startsWith('open:/tools/tax'), [ak('한솔테크 정책자금 열어 줘'), ak('한솔테크 진단서 뽑아 줘'), ak('한솔테크 제안서 만들어 줘'), ak('퇴직금 계산기 열어 줘'), ak('가지급금 3억이면 손실 얼마야'), ak('한솔테크 정책자금 열어 줘', false), ak('퇴직금 계산기 열어 줘', false)])
    {
      const NOW = Date.parse('2026-12-09T03:00:00Z')
      const acc = { kind: 'customer' as const, active: true, marketing: true, used: 120, limit: 600, month: '2026-12', activeUntil: '2026-12-23T15:00:00Z' }
      const r1 = planResult(null, acc, NOW)
      const r2 = planResult(null, { ...acc, active: false, activeUntil: '2026-12-01T00:00:00Z' }, NOW)
      const r3 = planResult(null, null, NOW)
      check('D-819 요금제 한 장 — 결제 칸이 없는 계정: 설정 칸과 같은 이용 기한 글 · 이번 달 AI 사용량(20% · 남은 480) · 금액은 말하지 않는다 · [설정에서 보기] [문의하기] / 기간이 끝났으면 끝났다고 / 아무것도 모르면 설정으로', r1.title.includes('12월 24일까지') && r1.title.includes('남음') && r1.rows.some((x) => x.label === '이번 달 AI 사용량' && x.value.includes('20%') && x.value.includes('480')) && !/원|₩/.test(JSON.stringify(r1)) && r1.links.some((l) => l.path === '/settings') && r1.links.some((l) => l.path === '/support') && r2.title.startsWith('이용 기간이 끝났어요') && r3.title.includes('설정에서'), { t1: r1.title, rows: r1.rows, t2: r2.title, t3: r3.title })
      const cl = closedResult('정책자금 화면')
      check("D-819 닫힌 화면 한 장 — 이름 그대로 · 지금 쓸 수 있는 것 · [문의하기] · 판정 · 금액 말 없음 / 인사 한 줄은 등록된 업체가 없으면 '새 업체 … 등록해 줘' 부터 / 로그아웃은 단추 하나", cl.title === "'정책자금' 화면은 이 계정에 아직 열려 있지 않아요" && cl.links[0].path === '/support' && !/판정|예상|지원금/.test(JSON.stringify(cl)) && (helloResult('hello', false).says ?? [])[0].includes('등록해 줘') && (helloResult('hello', true).says ?? [])[0] === '오늘 브리핑해 줘' && signoutResult().actions?.length === 1 && helloResult('hello', false).says!.every((say) => planCommand(say, { today: T, clients: [], basic: true }) !== null), { cl: cl.title, hello: helloResult('hello', false).says })
    }
  }
  // D-769 말로 쓰기
  const mm = (q: string) => {
    const m = memoCommand(q, cs)
    return m ? `${m.clientId ?? ''}|${m.content}` : 'null'
  }
  check("D-769 메모 — 동사 뒤 글 · 동사 앞 글(업체 이름 뗌) · '…라고 기록해 줘' · 업체 없는 메모 / 물음 · 일정 말은 아님", mm('한솔테크 메모해 줘 대표님이 내년에 공장 옮긴대') === 'c3|대표님이 내년에 공장 옮긴대' && mm('한솔테크 대표님이 내년에 공장 옮긴대 메모해 줘') === 'c3|대표님이 내년에 공장 옮긴대' && mm('대성정밀 다음 주에 다시 통화하기로 함이라고 기록해 줘') === 'c2|다음 주에 다시 통화하기로 함' && mm('메모해 줘 은행 서류 챙기기') === '|은행 서류 챙기기' && mm('메모 어떻게 해?') === 'null' && mm('내일 일정에 메모해 줘 은행 가기') === 'null' && pk('한솔테크 메모해 줘 대표님이 내년에 공장 옮긴대') === 'memo', mm('한솔테크 대표님이 내년에 공장 옮긴대 메모해 줘'))
  const mw = (q: string) => {
    const w = moneyWrite(normalizeSpoken(q), T, cs)
    return w ? `${w.kind}|${w.name}|${w.amount}|${w.date}|${w.category}|${w.clientId ?? ''}` : 'null'
  }
  check("D-769 비용 · 매출 적기 — 금액('6만 원' · '만 이천 원' · '23,000원' · '9천 원' · '12만 5천 원') · 어제 · 분류 짐작 · 업체 · 매출", mw('주유비 6만 원 비용으로 적어 줘') === 'expense|주유비|60000|2026-12-08|travel|' && mw('어제 점심 만 이천 원 비용 처리해 줘') === 'expense|점심|12000|2026-12-07|meal|' && mw('택시비 23,000원 비용') === 'expense|택시비|23000|2026-12-08|travel|' && mw('한솔테크 미팅 커피값 9천 원 비용으로 넣어 줘') === 'expense|한솔테크 미팅 커피값|9000|2026-12-08|meal|c3' && mw('회식 12만 5천 원 비용으로 넣어 줘') === 'expense|회식|125000|2026-12-08|meal|' && mw('강의료 50만 원 매출로 적어 줘') === 'income|강의료|500000|2026-12-08|lecture|', mw('어제 점심 만 이천 원 비용 처리해 줘'))
  check("D-769 '오늘 주유비 6만 원 비용으로 적어 줘' 는 할 일이 아니라 비용 · 묻는 말('이번 달 비용 얼마야') · 금액 없는 말은 아님 · 낱말에 붙은 '만' 은 단위 아님", pk('오늘 주유비 6만 원 비용으로 적어 줘') === 'money-write' && pk('이번 달 비용 얼마야') === 'money:2026-12:cost' && mw('비용으로 적어 줘') === 'null' && spokenWon('점심만 2000원')?.won === 2000 && spokenWon('점심 만 2000 원')?.won === 12000 && spokenWon('1억 2천')?.won === 120_000_000 && normalizeSpoken('커피값 9천 원') === '커피값 9천 원')
  check("D-769 방금 거 취소 — '방금 거 취소해 줘' · '되돌려 줘' · '취소' / 긴 말 · 다른 취소는 아님", undoCommand('방금 거 취소해 줘') && undoCommand('되돌려 줘') && undoCommand('취소') && undoCommand('아까 넣은 거 취소해 줘') && !undoCommand('한솔테크 미팅 취소됐다고 메모해 줘') && !undoCommand('계약 취소하면 위약금이 얼마야') && pk('방금 거 취소해 줘') === 'undo')
  {
    forgetUndo()
    let ran = 0
    const none = await runLastUndo(1000)
    rememberUndo('할 일 2개 넣기', async () => void (ran += 1), 1000)
    const kept = peekUndo(1000 + 4 * 60_000)?.label
    const label = await runLastUndo(1000 + 4 * 60_000)
    const again = await runLastUndo(1000 + 4 * 60_000)
    rememberUndo('옛일', async () => void (ran += 10), 1000)
    const old = await runLastUndo(1000 + 6 * 60_000)
    check('D-769 되돌리기 기억 — 마지막 하나 · 한 번만 · 5분 지나면 없음', none === null && kept === '할 일 2개 넣기' && label === '할 일 2개 넣기' && again === null && old === null && ran === 1, { none, kept, label, again, old, ran })
  }
  const st = (q: string) => {
    const c = settingCommand(q)
    return c ? `${c.key}=${c.value}` : 'null'
  }
  check("D-769 설정 말 — 글자 크게/작게/매우 크게/기본 · 할 일 확인 후/바로 · 답 소리 켜기/끄기 / 묻는 말은 아님", st('글자 크게 해 줘') === 'text-scale=up' && st('글자 좀 작게') === 'text-scale=down' && st('글씨 매우 크게 해 줘') === 'text-scale=extra_large' && st('글자 기본으로 바꿔 줘') === 'text-scale=default' && st('할 일은 확인하고 넣어 줘') === 'voice-todo=confirm' && st('할 일은 묻지 말고 바로 넣어 줘') === 'voice-todo=auto' && st('답은 소리로 읽어 줘') === 'speak=on' && st('답 소리 꺼 줘') === 'speak=off' && st('글자 크기 어떻게 바꿔?') === 'null' && st('오늘 할 일 넣어 줘') === 'null')
  const pl = (q: string) => planCommand(q, { today: T, clients: cs })
  check('D-767 ~ D-769 실행 갈래 — 묻기는 결과 한 장(runnable) · 업체 한 줄 · 보낼 안내 · 도움말은 AI 로 안 이어짐(cardOnly) · 쓰기 · 취소 · 설정은 그 자리에서(넘기지 않음)', runnable(pl('한빛푸드 전화번호 뭐야')) && cardOnly(pl('한빛푸드 전화번호 뭐야')) && runnable(pl('한빛푸드 정책자금 돼?')) && !cardOnly(pl('한빛푸드 정책자금 돼?')) && cardOnly(pl('오늘 보낼 안내 뭐 있어')) && cardOnly(pl('도움말')) && !cardOnly(pl('이번 달 매출 얼마야')) && !runnable(pl('주유비 6만 원 비용으로 적어 줘')) && commandHandoff('글자 크게 해 줘', T, { allowAssistant: true, clients: cs })?.path === '' && commandHandoff('글자 크게 해 줘', T, { allowAssistant: true, clients: cs })?.setting?.key === 'text-scale' && commandHandoff('방금 거 취소해 줘', T, { allowAssistant: true, clients: cs })?.undo === true && commandHandoff('방금 거 취소해 줘', T, { allowAssistant: true, clients: cs })?.path === '' && commandHandoff('주유비 6만 원 비용으로 적어 줘', T, { allowAssistant: true, clients: cs })?.label.includes('비용 적기') === true)
  check("D-770 소리로 읽을 글 — 기호는 쉼으로 · 200자까지", speakable('㈜한빛푸드 — 정책자금 가능성 높음 · 외 1개') === '㈜한빛푸드, 정책자금 가능성 높음, 외 1개' && speakable('x'.repeat(300)).length === 200 && speakable("글자 크기를 '크게' 로 바꿨어요") === '글자 크기를 크게 로 바꿨어요', speakable('㈜한빛푸드 — 정책자금 가능성 높음 · 외 1개'))
}

// 24. D-771 말로 수금 확인 · D-772 오늘 브리핑
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    if (!p) return 'null'
    if (p.kind === 'fee') return `fee:${p.cmd.clientId}:${p.cmd.words.join('+')}:${p.cmd.amount ?? ''}:${p.cmd.sure ? 'sure' : 'ask'}`
    return p.kind
  }
  check("D-771 수금 확인 — '잔금 받았어'(한 번 묻기) · '계약금 입금 처리해 줘'(바로) · '300만 원 들어왔어' · '받았다고 적어 줘' · '입금 확인해 줘'(한 번 묻기)", pk('한솔테크 잔금 받았어') === 'fee:c3:잔금::ask' && pk('한빛푸드 계약금 입금 처리해 줘') === 'fee:c1:계약금::sure' && pk('대성정밀 300만 원 들어왔어') === 'fee:c2::3000000:ask' && pk('한솔테크 성공보수 받았다고 적어 줘') === 'fee:c3:성공보수::sure' && pk('한빛푸드 착수금 입금 확인해 줘') === 'fee:c1:계약금::ask' && pk('한솔테크 잔금 입금됐어요') === 'fee:c3:잔금::ask', [pk('한솔테크 잔금 받았어'), pk('한빛푸드 계약금 입금 처리해 줘'), pk('대성정밀 300만 원 들어왔어'), pk('한솔테크 성공보수 받았다고 적어 줘'), pk('한빛푸드 착수금 입금 확인해 줘'), pk('한솔테크 잔금 입금됐어요')])
  check("D-771 묻는 말 · 아직 안 받은 말 · 청구하라는 말 · 업체 없는 말 · 돈 말이 없는 말은 수금 확인이 아님", ['한솔테크 잔금 받았나?', '한솔테크 잔금 언제 들어와', '한솔테크 잔금 아직 안 받았어', '한솔테크 잔금 청구해 줘', '잔금 받았어', '한솔테크 서류 받았어', '한솔테크 잔금 받으면 알려 줘', '한솔테크 잔금 다음 주에 받기로 했어', '한솔테크 잔금 받았다고 메모해 줘'].every((q) => !pk(q).startsWith('fee')) && pk('한솔테크 잔금 받았다고 메모해 줘') === 'memo' && pk('한솔테크 받을 돈 얼마야') === 'client', ['한솔테크 잔금 받았나?', '한솔테크 잔금 언제 들어와', '한솔테크 잔금 아직 안 받았어', '한솔테크 잔금 청구해 줘', '잔금 받았어', '한솔테크 서류 받았어', '한솔테크 잔금 받으면 알려 줘', '한솔테크 잔금 다음 주에 받기로 했어', '한솔테크 잔금 받았다고 메모해 줘'].map((q) => `${q} → ${pk(q)}`))
  const fee = (id: string, kind: string, label: string, amount: number | null, dueDate: string, receivedAt: string | null = null) => ({ id, serviceKey: null, kind, label, amount, agentFee: 500_000, agentName: '박영업', agentPaidAt: null, dueDate, receivedAt, note: '' })
  const rec = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', fees: [fee('f1', 'deposit', '계약금', 1_000_000, '2026-11-01', '2026-11-02'), fee('f2', 'interim', '잔금', 3_000_000, '2026-12-01'), fee('f3', 'success', '정책자금 성공보수', 5_000_000, '')] } as never)
  const fc = (q: string) => feeCommand(q, cs)!
  const m1 = matchFees(fc('한솔테크 잔금 받았어'), rec, '2026-12-08')
  const m2 = matchFees(fc('한솔테크 돈 들어왔어'), rec, '2026-12-08')
  const m3 = matchFees(fc('한솔테크 500만 원 들어왔어'), rec, '2026-12-08')
  const m4 = matchFees(fc('한솔테크 계약금 받았어'), rec, '2026-12-08')
  const m5 = matchFees(fc('한솔테크 성공보수 입금 처리해 줘'), rec, '2026-12-08')
  check('D-771 어느 돈인지 — 이름으로 하나 · 이름 없이 여럿이면 고르기 · 금액으로 하나 · 이미 받은 이름이면 남은 것 가운데 고르기(딱 맞지 않음) · 이름이 글자 그대로 없으면 종류로', m1.picked?.id === 'f2' && m1.exact && m2.picked === null && m2.choices.map((f) => f.id).join() === 'f2,f3' && m3.picked?.id === 'f3' && m3.exact && m4.picked === null && !m4.exact && m4.choices.length === 2 && m5.picked?.id === 'f3' && m5.exact, { m1: m1.picked?.id, m2: m2.choices.map((f) => f.id), m3: m3.picked?.id, m4: [m4.picked?.id, m4.exact, m4.choices.length], m5: m5.picked?.id })
  const ask = feeAskResult(fc('한솔테크 잔금 받았어'), rec, m1.picked!, T)
  const pick = feePickResult(fc('한솔테크 돈 들어왔어'), rec, m2.choices, T)
  const saved = withFee(rec, 'f2', { receivedAt: T })
  const done = feeDoneResult(saved, m1.picked!, T, '한솔테크(주) 잔금 입금 확인')
  const allPaid = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', fees: [fee('f1', 'deposit', '계약금', 1_000_000, '2026-11-01', '2026-11-02')] } as never)
  const none = feeNoneResult(fc('한솔테크 잔금 입금 처리해 줘'), allPaid)
  const flat = (r: { title: string; rows: { label: string; value: string }[]; notes?: string[]; actions?: { label: string }[] }) => [r.title, ...r.rows.map((x) => `${x.label} ${x.value}`), ...(r.notes ?? []), ...(r.actions ?? []).map((a) => a.label)].join(' / ')
  check("D-771 한 번 묻기 판 — 지금 상태(받을 날 지남) · [오늘(12/9) 입금으로 적기] 하나 · 영업자 이름 · 수수료 0", ask.rows[0].value === '3,000,000원 · 받을 날 12/1 지남' && ask.actions?.length === 1 && ask.actions[0].id === 'f2' && ask.actions[0].label === '오늘(12/9) 입금으로 적기' && ask.actions[0].primary === true && !/박영업|500,000/.test(flat(ask)), flat(ask))
  check('D-771 고르기 판 — 안 받은 돈마다 단추(이름 · 금액) · 받을 날 미정 · 영업자 이름 0', pick.actions?.map((a) => a.label).join(' | ') === '잔금 3,000,000원 | 정책자금 성공보수 5,000,000원' && pick.rows[1].value === '5,000,000원 · 받을 날 미정' && !/박영업/.test(flat(pick)), flat(pick))
  check("D-771 적은 뒤 — 업체 기록에 입금 확인 한 줄(돈 탭과 같은 길) · 결과 '오늘 입금으로 적었어요' · 아직 받을 돈 n건 · 합계 / 안 받은 돈이 없으면 그렇게 말함(ok 아님) · 저장된 대화에는 단추가 안 남음", saved.fees.find((f) => f.id === 'f2')?.receivedAt === T && saved.activity.some((a) => a.kind === 'fee_received') && done.title === '한솔테크(주) 잔금 3,000,000원 — 오늘 입금으로 적었어요' && done.rows[1].value === '1건 · 5,000,000원' && none.ok === false && /안 받은 돈이 없어요/.test(none.title) && commandOf(JSON.parse(JSON.stringify(ask)))?.actions === undefined, { done: flat(done), none: none.title })
  check("D-771 넘기기 — 분명히 시킨 말만 AI 비서로 · '받았어' 는 그 대화창이 그대로(가로채지 않음) · 알아들은 것 한 줄", commandHandoff('한솔테크 잔금 입금 처리해 줘', T, { allowAssistant: true, clients: cs })?.label.includes('입금 확인') === true && commandHandoff('한솔테크 잔금 받았어', T, { allowAssistant: true, clients: cs }) === null && planHeard(planCommand('한솔테크 잔금 받았어', { today: T, clients: cs })!) === '한솔테크(주) 잔금 입금 확인' && !runnable(planCommand('한솔테크 잔금 받았어', { today: T, clients: cs })))
  check("D-767 고침 — 들은 말('잔금 다음 주에 준대' · '공장 옮긴대' · '미수금 있대')은 업체 물음이 아님(대화가 받아 적음) · 되묻는 말('연락처 뭐더라' · '알려 줄래')은 물음 그대로", pk('한솔테크 대표님이 잔금 다음 주에 준대') === 'null' && pk('한솔테크 미수금 있대') === 'null' && pk('한솔테크 잔금 다음 주에 준다고 했어') === 'null' && pk('한솔테크 연락처 뭐더라') === 'client' && pk('한솔테크 전화번호 알려 줄래요') === 'client' && pk('한솔테크 잔금 들어왔대') === 'fee:c3:잔금::ask', [pk('한솔테크 대표님이 잔금 다음 주에 준대'), pk('한솔테크 미수금 있대'), pk('한솔테크 연락처 뭐더라'), pk('한솔테크 전화번호 알려 줄래요'), pk('한솔테크 잔금 들어왔대')])
  // D-773 보낼 문구
  const tk = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'client' && p.ask.kind === 'text' ? `text:${p.ask.clientId}:${p.ask.kinds.join('+')}` : p ? p.kind : 'null'
  }
  check("D-773 보낼 문구 말 — 약속 · 서류 · 입금 · 첫 인사 · 종류 없이 / '보여 줘' 가 업체 화면 열기로 안 감 · 새로 써야 하는 글(감사 · 견적 · 새해)과 업체 없는 말 · 보냈다는 말 · 메모는 아님", tk('한솔테크 약속 안내 문구 줘') === 'text:c3:meet' && tk('한솔테크 서류 요청 문구 만들어 줘') === 'text:c3:docs+got' && tk('한솔테크 입금 안내 문자 보여 줘') === 'text:c3:fee' && tk('한솔테크 첫 인사 문구') === 'text:c3:hello' && tk('대성정밀 보낼 문구 줘') === 'text:c2:' && tk('대성정밀 카톡 문구 뭐 보내면 돼') === 'text:c2:' && tk('한솔테크 미팅 후 감사 문자 써 줘') === 'null' && tk('한솔테크 견적 안내 문자 써 줘') === 'null' && tk('한솔테크 대표님께 보낼 새해 인사 문자 써 줘') === 'null' && tk('카톡 문구 써 줘') === 'null' && tk('한솔테크 문자 보냈다고 메모해 줘') === 'memo' && !tk('한솔테크 서류 독촉 문자 보냈어').startsWith('text'), [tk('한솔테크 약속 안내 문구 줘'), tk('한솔테크 서류 요청 문구 만들어 줘'), tk('한솔테크 입금 안내 문자 보여 줘'), tk('한솔테크 첫 인사 문구'), tk('대성정밀 보낼 문구 줘'), tk('대성정밀 카톡 문구 뭐 보내면 돼'), tk('한솔테크 미팅 후 감사 문자 써 줘'), tk('한솔테크 문자 보냈다고 메모해 줘')])
  {
    const ta = (q: string) => {
      const a = clientAsk(q, cs)
      if (a?.kind !== 'text') throw new Error(`문구 물음이 아님: ${q}`)
      return a
    }
    const ns = [
      { key: 'n1', kind: 'fee', clientId: 'c3', companyName: '한솔테크(주)', title: '잔금 300만원 · 예정일 8일 지남', text: '안녕하세요 김대표님, 잔금 3,000,000원 입금 부탁드립니다.', phone: '010-2345-6789', mark: { type: 'notice', id: 'x' }, rank: 2 },
      { key: 'n2', kind: 'meet', clientId: 'c3', companyName: '한솔테크(주)', title: '내일 2차 미팅 · 오후 2시', text: '내일 오후 2시에 뵙겠습니다.', phone: '', mark: { type: 'notice', id: 'y' }, rank: 1 },
      { key: 'n3', kind: 'fee', clientId: 'c1', companyName: '㈜한빛푸드', title: '다른 업체', text: '다른 업체 글', phone: '', mark: { type: 'notice', id: 'z' }, rank: 2 },
    ] as never[]
    const KW = { fee: '입금 안내', meet: '약속 안내', docs: '서류 다시 부탁', got: '받았다고 알리기', hello: '첫 인사' }
    const all = clientTextResult(ta('한솔테크 보낼 문구 줘'), rec, ns, KW, T)
    const feeOnly = clientTextResult(ta('한솔테크 입금 안내 문자 보여 줘'), rec, ns, KW, T)
    const noneR = clientTextResult(ta('한솔테크 첫 인사 문구'), rec, ns, KW, T)
    const docRec = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', docRequests: [{ id: 'r1', sentAt: '2026-12-08', sentAtIso: '2026-12-08T01:00:00Z', title: '서류 요청', items: [{ id: 'i1', label: '재무제표' }, { id: 'i2', label: '4대보험 가입자 명부' }] }] } as never)
    const docsR = clientTextResult(ta('한솔테크 서류 요청 문구 만들어 줘'), docRec, [], KW, T)
    const noDocs = clientTextResult(ta('한솔테크 서류 요청 문구 만들어 줘'), rec, [], KW, T)
    check('D-773 보낼 문구 한 장 — 그 업체 것만(다른 업체 글 0) · 종류로 거름 · 글은 보낼 안내 판 그대로 · 머리 글 · AI 에 사람 이름 · 전화 0 · [보낼 안내 판 열기]', all.texts?.length === 2 && feeOnly.texts?.length === 1 && feeOnly.texts[0].body === '안녕하세요 김대표님, 잔금 3,000,000원 입금 부탁드립니다.' && feeOnly.texts[0].tag === '입금 안내' && !/김대표|010/.test(all.title) && all.aiText === '' && all.links[0].path === '/?notices=1' && !JSON.stringify(all).includes('다른 업체 글') && cardOnly(planCommand('한솔테크 보낼 문구 줘', { today: T, clients: cs })), { title: all.title, texts: all.texts?.map((t) => t.title) })
    check("D-773 보낼 것이 없으면 그렇게 말함(지어내지 않음) · 서류를 물었는데 다시 부탁할 때가 아니면 아직 안 받은 서류로 요청 문구(서류 이름만) · 부탁할 서류도 없으면 없다고", noneR.ok === false && /보낼 안내가 없어요/.test(noneR.title) && docsR.ok && docsR.texts?.length === 1 && /재무제표/.test(docsR.texts[0].body) && /4대보험 가입자 명부/.test(docsR.texts[0].body) && docsR.links[0].label === '서류함 열기' && noDocs.ok === false && /부탁할 서류가 없어요/.test(noDocs.title), { none: noneR.title, docs: docsR.texts?.[0]?.body, noDocs: noDocs.title })
  }
  // D-774 업체 화면의 깊은 길
  const op = (q: string, basic = false) => {
    const p = planCommand(q, { today: T, clients: cs, basic })
    return p?.kind === 'open' ? p.path : p ? p.kind : 'null'
  }
  check("D-774 깊은 길 — 말하기 대본 · 진단서 · 월간/연간 보고 · 사례로 글/짧은 영상(그 화면이 받는 주소 값 그대로) / 풀어 쓸 물음 · 끝낸 말 · 메모 · 업체 없는 말은 아님 · 고객 계정엔 전문 길 닫힘(사례 글은 열림)", op('한솔테크 말하기 대본 보여 줘') === '/ops/clients/c3?tab=smart&talk=1' && op('한솔테크 진단서 뽑아 줘') === '/ops/clients/c3?tab=smart&diag=1' && op('대성정밀 월간 보고 만들어 줘') === '/ops/clients/c2?tab=portal&make=monthly' && op('대성정밀 연간 보고 만들어 줘') === '/ops/clients/c2?tab=portal&make=annual' && op('한솔테크 사례로 스레드 글 써 줘') === '/marketing/threads?case=c3' && op('한솔테크 사례로 릴스 대본 써 줘') === '/marketing/shorts?case=c3' && op('한솔테크 미팅 대본 어떻게 쓰면 좋을까') === 'null' && op('한솔테크 대본 연습했어') === 'todo-edit' && op('한솔테크 말하기 대본 보여 줘라고 메모해 줘') === 'memo' && op('릴스 대본 써 줘') === 'content' && op('한솔테크 맞춤 추천 열어 줘') === '/ops/clients/c3?tab=smart' && op('한솔테크 진단서 뽑아 줘', true) === 'account' && op('한솔테크 사례로 스레드 글 써 줘', true) === '/marketing/threads?case=c3', [op('한솔테크 말하기 대본 보여 줘'), op('한솔테크 진단서 뽑아 줘'), op('대성정밀 월간 보고 만들어 줘'), op('한솔테크 사례로 릴스 대본 써 줘'), op('한솔테크 미팅 대본 어떻게 쓰면 좋을까'), op('한솔테크 진단서 뽑아 줘', true)])
  check("D-1096 신청서 준비 — '신청서 질문 · 쓸 것 여쭤볼 것 · 사업계획서 점검' 은 신청 탭의 그 창 / '신청서 써 줘' · '신청 준비해 줘' 는 아니다 · 고객 계정엔 닫힘", ['한솔테크 신청서 질문 보여 줘', '한솔테크 사업계획서 점검해 줘', '한솔테크 신청서에 쓸 것 보여 줘'].every((t) => op(t) === '/ops/clients/c3?tab=funding&plan=1') && op('한솔테크 신청서 써 줘') !== '/ops/clients/c3?tab=funding&plan=1' && op('한솔테크 신청서 질문 보여 줘', true) !== '/ops/clients/c3?tab=funding&plan=1', ['한솔테크 신청서 질문 보여 줘', '한솔테크 사업계획서 점검해 줘', '한솔테크 신청서에 쓸 것 보여 줘', '한솔테크 신청서 써 줘'].map((t) => op(t)))
  check("D-1097 발표 · 현장 확인 준비 — '발표 질문 보여 줘 · 현장 실사 준비해 줘' 는 그 창의 발표 준비 / '발표 자료 만들어 줘 · 발표 준비했어 · 결과 발표' 는 아니다 · 고객 계정엔 닫힘", ['한솔테크 발표 질문 보여 줘', '한솔테크 발표 평가 준비해 줘', '한솔테크 현장 실사 준비 보여 줘', '한솔테크 현장 확인 예상 질문 보여 줘'].every((t) => op(t) === '/ops/clients/c3?tab=funding&plan=talk') && ['한솔테크 발표 자료 만들어 줘', '한솔테크 발표 준비했어', '한솔테크 결과 발표 언제야', '한솔테크 미팅 준비해 줘'].every((t) => !op(t).includes('plan=talk')) && !op('한솔테크 발표 질문 보여 줘', true).includes('plan=talk'), ['한솔테크 발표 질문 보여 줘', '한솔테크 발표 평가 준비해 줘', '한솔테크 현장 실사 준비 보여 줘', '한솔테크 현장 확인 예상 질문 보여 줘', '한솔테크 발표 자료 만들어 줘', '한솔테크 발표 준비했어', '한솔테크 결과 발표 언제야', '한솔테크 미팅 준비해 줘'].map((t) => op(t)))
  check("D-1097b '발표 준비해야 돼 · 하라고 알려 줘 · …까지 준비' 는 화면이 아니라 할 일", ['한솔테크 발표 준비하라고 알려 줘', '다음 주 월요일까지 한솔테크 발표 준비해야 돼', '매주 월요일 한솔테크 발표 연습하라고 알려 줘', '내일까지 한솔테크 신청서 점검해야 돼'].every((t) => !op(t).includes('plan=')), ['한솔테크 발표 준비하라고 알려 줘', '다음 주 월요일까지 한솔테크 발표 준비해야 돼', '매주 월요일 한솔테크 발표 연습하라고 알려 줘', '내일까지 한솔테크 신청서 점검해야 돼'].map((t) => op(t)))
  // D-772 오늘 브리핑
  check("D-772 브리핑 말 — '오늘 브리핑해 줘' · '아침 보고' · '오늘 뭐 있어' · '오늘 현황 알려 줘' / 일정 묻기 · 미팅 준비 · 순서 묻기 · 업체 이름이 있으면 아님", pk('오늘 브리핑해 줘') === 'brief' && pk('아침 보고 해 줘') === 'brief' && pk('오늘 뭐 있어') === 'brief' && pk('오늘 현황 알려 줘') === 'brief' && pk('오늘 일정 브리핑해 줘') === 'schedule' && pk('오늘 일정 뭐 있어') === 'schedule' && pk('오늘 뭐부터 해야 돼') !== 'brief' && pk('한솔테크 미팅 브리핑해 줘') !== 'brief' && pk('한솔테크 브리핑해 줘') !== 'brief' && pk('이번 주 브리핑해 줘') !== 'brief' && pk('오늘 한 일 정리해 줘') !== 'brief' && !briefAsk('오늘 콘텐츠 뭐 있어 만들어 줘') && runnable(planCommand('오늘 브리핑해 줘', { today: T, clients: cs })) && cardOnly(planCommand('오늘 브리핑해 줘', { today: T, clients: cs })), [pk('오늘 브리핑해 줘'), pk('아침 보고 해 줘'), pk('오늘 뭐 있어'), pk('오늘 현황 알려 줘'), pk('오늘 일정 브리핑해 줘'), pk('오늘 뭐부터 해야 돼'), pk('한솔테크 미팅 브리핑해 줘'), pk('한솔테크 브리핑해 줘')])
  const je = (id: string, content: string, dueDate: string, extra: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, userId: null, entryType: 'follow_up', entryDate: '2026-12-01', content, clientId: null, serviceKey: null, dueDate, completed: false, completedAt: null, pinned: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...extra }) as JournalEntry
  const entries = [je('a', '견적서 보내기', '2026-12-05', { clientId: 'c2' }), je('b', '잔금 청구', '2026-12-09'), je('c', '세무사 통화', '2026-12-09', { completed: true }), je('d', '블로그 글 올리기', '', { pinned: true }), je('e', '다음 주 미팅 준비', '2026-12-15')]
  const br = briefResult({ today: T, entries, clients: [{ id: 'c1', companyName: '㈜한빛푸드', nextAction: '2차 미팅', nextActionDueDate: T }, { id: 'c2', companyName: '대성정밀' }], notices: [{ key: 'n1', kind: 'meet', companyName: '㈜한빛푸드', title: '약속 안내', rank: 1 } as never, { key: 'n2', kind: 'docs', companyName: '대성정밀', title: '서류', rank: 2 } as never], kindWord: { meet: '약속 안내', docs: '서류 다시 부탁' }, overdue: { count: 1, sum: 3_000_000, first: '한솔테크(주)' } })
  const quiet = briefResult({ today: T, entries: [], clients: [], notices: [], kindWord: {}, overdue: { count: 0, sum: 0, first: '' } })
  const doneAll = briefResult({ today: T, entries: [je('c', '세무사 통화', '2026-12-09', { completed: true })], clients: [], notices: [], kindWord: {}, overdue: { count: 0, sum: 0, first: '' } })
  const onlyLate = briefResult({ today: T, entries: [je('a', '견적서 보내기', '2026-12-05')], clients: [], notices: [], kindWord: {}, overdue: { count: 0, sum: 0, first: '' } })
  check("D-772 머리 글 — 0개인 것은 말하지 않음('할 일 0개' 없음) · 오늘 것을 다 끝냈으면 그렇게", onlyLate.title === '오늘 — 늦은 것 1개' && doneAll.title === '오늘 할 일은 다 끝냈어요' && doneAll.rows[0].value === '1개 모두 끝냈어요', { onlyLate: onlyLate.title, doneAll: doneAll.title })
  check('D-772 브리핑 한 장 — 머리 한 줄(할 일 · 늦은 것 · 약속 · 보낼 안내 · 지난 돈) · 줄마다 첫 것 + 외 n · 링크 셋 · AI 로 안 넘김 / 아무것도 없으면 그렇게 말함', br.title === '오늘 — 할 일 1개 · 늦은 것 1개 · 약속 1건 · 보낼 안내 2건 · 받을 날 지난 돈 1곳' && br.rows.map((r) => `${r.label}=${r.value}`).join(' | ') === '늦은 할 일 1개=견적서 보내기 · 대성정밀 | 오늘 할 일 1개 남음=잔금 청구 | 매일 하는 일=1개 남음 — 블로그 글 올리기 | 업체 약속 1건=㈜한빛푸드 · 2차 미팅 | 보낼 안내 2건=㈜한빛푸드 · 약속 안내 외 1건 | 받을 날 지난 돈 1곳=3,000,000원 — 한솔테크(주)' && br.links.length === 3 && br.aiText === '' && quiet.title === '오늘은 잡힌 일이 없어요 — 급한 것도 없어요' && quiet.rows.length === 0 && quiet.links.length === 1, { title: br.title, rows: br.rows.map((r) => `${r.label}=${r.value}`) })
}

// 25. D-775 영업 단계 · D-776 업체 정보 고치기 · D-777 지우기 안내 · D-778 '썼어 · 들어왔어' 한 번 누르기
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs })
    if (!p) return 'null'
    if (p.kind === 'stage') return `stage:${p.cmd.clientId}:${p.cmd.stage}`
    if (p.kind === 'client-edit') return `edit:${p.cmd.clientId}:${p.cmd.field}=${p.cmd.value}`
    if (p.kind === 'refuse') return `refuse:${p.cmd.target}:${p.cmd.clientId ?? ''}`
    if (p.kind === 'money-write') return `money-write:${p.cmd.kind}:${p.cmd.name}:${p.cmd.amount}:${p.cmd.ask ? 'ask' : 'do'}`
    if (p.kind === 'todo') return `todo:${p.items.map((i) => `${i.content}${i.daily ? '(매일)' : ''}`).join('|')}`
    return p.kind
  }
  // D-775
  check("D-775 영업 단계 말 — '2차 미팅으로 옮겨 줘' · '단계로 바꿔 줘' · '1차 미팅 완료로' · '클로징 단계로' · '보류로 해 줘' · '이탈 처리해 줘' · '잠재 고객으로 되돌려 줘' · '계약 완료로'", pk('한솔테크 2차 미팅으로 옮겨 줘') === 'stage:c3:m2' && pk('한솔테크 2차 미팅 단계로 바꿔 줘') === 'stage:c3:m2' && pk('대성정밀 1차 미팅 완료로 옮겨 줘') === 'stage:c2:m1done' && pk('대성정밀 3차 클로징 단계로') === 'stage:c2:closing' && pk('한빛푸드 보류로 해 줘') === 'stage:c1:hold' && pk('한빛푸드 이탈 처리해 줘') === 'stage:c1:lost' && pk('한솔테크 잠재 고객으로 되돌려 줘') === 'stage:c3:lead' && pk('한솔테크 계약 완료로 옮겨 줘') === 'stage:c3:contracted', [pk('한솔테크 2차 미팅으로 옮겨 줘'), pk('대성정밀 1차 미팅 완료로 옮겨 줘'), pk('대성정밀 3차 클로징 단계로'), pk('한빛푸드 보류로 해 줘'), pk('한솔테크 잠재 고객으로 되돌려 줘')])
  check("D-775 날짜가 있는 말은 할 일 옮기기 · '1차 미팅 완료 처리해 줘' 는 할 일 끝내기 · 묻는 말 · 업체 없는 말 · 일정 말은 아님", pk('한솔테크 2차 미팅 금요일로 옮겨 줘') === 'todo-edit' && pk('한솔테크 1차 미팅 완료 처리해 줘') === 'todo-edit' && !pk('한솔테크 영업 단계 뭐야').startsWith('stage') && pk('2차 미팅으로 옮겨 줘') !== 'stage' && !pk('한솔테크 미팅 일정 2차로 바꿔 줘').startsWith('stage') && stageCommand('한솔테크 2차 미팅 어떻게 옮겨', cs) === null, [pk('한솔테크 2차 미팅 금요일로 옮겨 줘'), pk('한솔테크 1차 미팅 완료 처리해 줘'), pk('한솔테크 영업 단계 뭐야'), pk('한솔테크 미팅 일정 2차로 바꿔 줘')])
  const lead = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'waiting', nextAction: '1차 미팅', nextActionDueDate: '2026-12-01', contactPhone: '010-2345-6789', contactName: '이과장', representativeName: '김대표', employeeCount: '12명(대표 포함)' } as never)
  const sc = (q: string) => stageCommand(q, cs)!
  const mv = stageOutcome(sc('한솔테크 2차 미팅으로 옮겨 줘'), lead, '2026-12-09T01:00:00Z')
  const same = stageOutcome(sc('한솔테크 잠재 고객으로 되돌려 줘'), lead)
  const contract = stageOutcome(sc('한솔테크 계약 완료로 옮겨 줘'), lead)
  const lostOut = stageOutcome(sc('한솔테크 이탈 처리해 줘'), lead, '2026-12-09T01:00:00Z')
  const signed = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'active' } as never)
  const blocked = stageOutcome(sc('한솔테크 2차 미팅으로 옮겨 줘'), signed)
  check("D-775 옮기기 — 보드와 같은 함수(영업 칸 · 이력 · 활동 기록 한 줄) · 머리 글 '…(으)로 옮겼어요' · 전 → 지금 한 줄 / 같은 단계 · 계약한 업체(막힘)는 저장 없이 한 장 · 계약 완료는 저장하지 않고 영업 보드의 계약 완료 창으로(D-779 · 이미 계약한 곳은 '이미' 한 장)", mv.type === 'write' && mv.next.sales?.stage === 'm2' && mv.next.activity[0].kind === 'sales' && mv.result.title === "한솔테크(주) — 영업 단계를 '2차 미팅'으로 옮겼어요" && mv.result.rows[0].value === '잠재 고객 → 2차 미팅' && same.type === 'info' && /이미/.test(same.result.title) && contract.type === 'go' && contract.path === '/sales/board?close=c3' && /계약 완료 창/.test(contract.toast) && blocked.type === 'info' && blocked.result.ok === false && /계약 완료 업체/.test(blocked.result.title) && stageOutcome(sc('한솔테크 계약 완료로 옮겨 줘'), signed).type === 'info', { mv: mv.type === 'write' ? mv.result.title : mv.type, same: same.type, contract: contract.type, blocked: blocked.type })
  if (mv.type === 'write' && lostOut.type === 'write') {
    const later = { ...mv.next, notes: '그 사이 고친 메모' }
    const back = mv.revert(later)
    const lostBack = lostOut.revert(lostOut.next)
    check('D-775 되돌리기 — 영업 칸 · 계약 상태 · 다음 약속만 그때로(그 사이 고친 다른 칸은 그대로) · 활동 기록에 되돌림 한 줄 / 이탈로 닫힌 다음 약속도 되살림', back.sales === lead.sales && back.status === 'waiting' && back.notes === '그 사이 고친 메모' && back.activity[0].text.includes('되돌림') && lostOut.next.nextAction === '' && lostOut.result.notes?.[0].includes('다음 약속은 닫았어요') === true && lostBack.nextAction === '1차 미팅' && lostBack.nextActionDueDate === '2026-12-01', { back: back.activity[0].text, lost: lostOut.next.nextAction, lostBack: lostBack.nextAction })
  } else check('D-775 되돌리기', false, { mv: mv.type, lost: lostOut.type })
  // D-776
  check("D-776 업체 정보 말 — 전화 · 담당자(직함 포함) · 대표 · 직원 수 · 이메일 · 사업자등록번호(D-839 — 회사 정보 칸) / 묻는 말 · 들은 말은 아님(물음 카드로도 안 감)", pk('한솔테크 전화번호 010-1111-2222로 바꿔 줘') === 'edit:c3:contactPhone=010-1111-2222' && pk('한솔테크 연락처 02-123-4567로 변경해 줘') === 'edit:c3:contactPhone=02-123-4567' && pk('한솔테크 담당자 이과장으로 바꿔 줘') === 'edit:c3:contactName=이과장' && pk('한솔테크 담당자 김민수 대리로 바꿔 줘') === 'edit:c3:contactName=김민수 대리' && pk('대성정밀 대표 이름 박영희로 고쳐 줘') === 'edit:c2:representativeName=박영희' && pk('대성정밀 직원 수 12명으로 고쳐 줘') === 'edit:c2:employeeCount=12명' && pk('한솔테크 이메일 ceo@hansol.co.kr로 바꿔 줘') === 'edit:c3:contactEmail=ceo@hansol.co.kr' && pk('한솔테크 사업자번호 123-45-67890으로 바꿔 줘') === 'edit:c3:fact=123-45-67890' && pk('한솔테크 전화번호 어떻게 바꿔') === 'null' && pk('한솔테크 담당자 바뀌었대') === 'null' && pk('글자 크기 크게 바꿔 줘') === 'setting', [pk('한솔테크 전화번호 010-1111-2222로 바꿔 줘'), pk('한솔테크 담당자 이과장으로 바꿔 줘'), pk('한솔테크 담당자 김민수 대리로 바꿔 줘'), pk('대성정밀 대표 이름 박영희로 고쳐 줘'), pk('한솔테크 사업자번호 123-45-67890으로 바꿔 줘'), pk('한솔테크 전화번호 어떻게 바꿔')])
  const ed = editOutcome(clientEditCommand('한솔테크 전화번호 010-1111-2222로 바꿔 줘', cs)!, lead)
  const edSame = editOutcome(clientEditCommand('한솔테크 전화번호 010-2345-6789로 바꿔 줘', cs)!, lead)
  const edName = editOutcome(clientEditCommand('한솔테크 담당자 김민수 대리로 바꿔 줘', cs)!, lead)
  check('D-776 고치기 — 그 칸만 · 활동 기록 한 줄 · 전에/지금 두 줄 · 머리 글 · AI 에 번호 · 이름 0 · 되돌리기는 그 칸만 그때로 · 같은 값이면 저장 없이', ed.type === 'write' && ed.next.contactPhone === '010-1111-2222' && ed.next.contactName === '이과장' && ed.next.activity[0].kind === 'profile' && ed.result.title === '한솔테크(주) 전화를 바꿨어요' && ed.result.rows.map((r) => r.value).join('|') === '010-2345-6789|010-1111-2222' && !/010|이과장/.test(ed.result.title + ed.result.aiText) && ed.revert({ ...ed.next, notes: 'x' }).contactPhone === '010-2345-6789' && ed.revert({ ...ed.next, notes: 'x' }).notes === 'x' && edSame.type === 'info' && edName.type === 'write' && edName.result.title === '한솔테크(주) 담당자를 바꿨어요' && !/김민수/.test(edName.result.title), { ed: ed.type === 'write' ? ed.result.title : ed.type, rows: ed.result.rows })
  // D-777
  check("D-777 지우라는 말 — 말로는 안 지움(업체 · 할 일 · 돈 · 그 밖에) · '방금 넣은 거 지워 줘' 는 취소 · 묻는 말 · 메모로 남기는 말은 아님", pk('한솔테크 삭제해 줘') === 'refuse:client:c3' && pk('오늘 할 일 다 지워 줘') === 'refuse:todo:' && pk('주유비 비용 지워 줘') === 'refuse:money:' && pk('잔금 청구 지워 줘') === 'refuse:other:' && pk('방금 넣은 거 지워 줘') === 'undo' && pk('아까 적은 메모 삭제해 줘') === 'undo' && refuseAsk('할 일 어떻게 지워?', cs) === null && pk('한솔테크 지워 달라고 메모해 줘') === 'memo', [pk('한솔테크 삭제해 줘'), pk('오늘 할 일 다 지워 줘'), pk('주유비 비용 지워 줘'), pk('방금 넣은 거 지워 줘'), pk('아까 적은 메모 삭제해 줘'), pk('한솔테크 지워 달라고 메모해 줘')])
  check("D-817 '마지막 할 일 지워 줘 · 마지막 메모 삭제해 줘' 는 방금 한 일 되돌리기가 아니다(지우는 곳 안내) / '마지막에 넣은 할 일 지워 줘 · 마지막 거 지워 줘 · 방금 할 일 지워 줘' 는 그대로 취소", pk('마지막 할 일 지워 줘') === 'refuse:todo:' && pk('마지막 메모 삭제해 줘').startsWith('refuse:') && pk('마지막에 넣은 할 일 지워 줘') === 'undo' && pk('마지막 거 지워 줘') === 'undo' && pk('방금 할 일 지워 줘') === 'undo' && pk('방금 거 취소해 줘') === 'undo', [pk('마지막 할 일 지워 줘'), pk('마지막 메모 삭제해 줘'), pk('마지막에 넣은 할 일 지워 줘'), pk('마지막 거 지워 줘'), pk('방금 할 일 지워 줘')])
  check("D-818 '택시비 2만 원 적어 줘' — '비용으로' 를 안 붙여도 이름이 쓴 돈 꼴(…비 · …값 · 요금 · 주차료)이면 쓴 돈으로 알아듣고 한 번 누르게(바로 적지 않음) / 앞날 · '…하기'(할 일) · 일정에 · 메모 · 적지 마 · 적어도 돼 · 금액 없는 말 · 업체 이름 · 들어온 돈 꼴(강의료)은 아님", pk('택시비 2만 원 적어 줘') === 'money-write:expense:택시비:20000:ask' && pk('커피값 5천 원 적어 줘') === 'money-write:expense:커피값:5000:ask' && pk('주차 요금 3천 원 적어 줘') === 'money-write:expense:주차 요금:3000:ask' && pk('어제 회식비 30만 원 적어 줘') === 'money-write:expense:회식비:300000:ask' && pk('주유비 6만 원 비용으로 적어 줘') === 'money-write:expense:주유비:60000:do' && pk('내일 택시비 2만 원 챙기기 넣어 줘').startsWith('todo') && pk('택시비 2만 원 일정에 적어 줘').startsWith('todo') && pk('택시비 2만 원 메모해 줘') === 'memo' && pk('택시비 2만 원 적지 마') === 'null' && pk('택시비 2만 원 적어도 돼') === 'null' && pk('택시비 적어 줘') === 'null' && pk('미팅 준비 5만 원 적어 줘') === 'null' && pk('강의료 50만 원 적어 줘') === 'null' && pk('한솔테크 출장비 5만 원 적어 줘') === 'null', [pk('택시비 2만 원 적어 줘'), pk('주차 요금 3천 원 적어 줘'), pk('주유비 6만 원 비용으로 적어 줘'), pk('내일 택시비 2만 원 챙기기 넣어 줘'), pk('택시비 2만 원 메모해 줘'), pk('강의료 50만 원 적어 줘')])
  const rf = refuseResult({ target: 'client', clientId: 'c3' }, '한솔테크(주)')
  const rt = refuseResult({ target: 'todo', clientId: null })
  check("D-777 안내 한 장 — '지우기는 말로 하지 않아요' · 어디서 지우는지 · 그 화면 링크 · 할 일은 '끝났어 · 미뤄 줘' 를 알려 줌", rf.ok === false && /말로 하지 않아요/.test(rf.title) && rf.rows[0].value === '한솔테크(주) 화면의 [더보기]' && rf.links[0].path === '/ops/clients/c3' && rt.links[0].path === '/ops/calendar' && /끝났어/.test(rt.notes?.[0] ?? ''), { rf: rf.rows, rt: rt.notes })
  // D-778
  check("D-778 '썼어 · 들어왔어'(시킨 말 아님 · 업체 없이) → 한 번 누르기(ask) · 시킨 말은 예전처럼 바로 · 무엇에 쓴 돈인지 없으면 · 업체 이야기 · 묻는 말은 아님", pk('강의료 50만 원 들어왔어') === 'money-write:income:강의료:500000:ask' && pk('어제 택시비 2만 원 썼어') === 'money-write:expense:택시비:20000:ask' && pk('점심 만 이천 원 결제했어') === 'money-write:expense:점심:12000:ask' && pk('주유비 6만 원 비용으로 적어 줘') === 'money-write:expense:주유비:60000:do' && pk('5만 원 썼어') === 'null' && !pk('한솔테크가 설비에 3억 썼어').startsWith('money-write') && pk('한솔테크 300만 원 들어왔어').startsWith('fee') && !pk('이번 달 얼마 썼어').startsWith('money-write') && commandHandoff('어제 택시비 2만 원 썼어', T, { allowAssistant: true, clients: cs }) === null && commandHandoff('한솔테크 삭제해 줘', T, { allowAssistant: true, clients: cs })?.label.includes('지우기') === true, [pk('강의료 50만 원 들어왔어'), pk('어제 택시비 2만 원 썼어'), pk('점심 만 이천 원 결제했어'), pk('5만 원 썼어'), pk('한솔테크가 설비에 3억 썼어'), pk('한솔테크 300만 원 들어왔어')])
  // D-780 고른 업체(이름을 말하지 않아도)
  const fk = (q: string, focus = 'c3') => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, focusClientId: focus })
    if (!p) return 'null'
    if (p.kind === 'client') return `client:${p.ask.kind}:${p.ask.clientId}`
    if (p.kind === 'fee' || p.kind === 'stage' || p.kind === 'client-edit') return `${p.kind}:${p.cmd.clientId}`
    if (p.kind === 'memo') return `memo:${p.cmd.clientId ?? ''}:${p.cmd.content}`
    if (p.kind === 'open') return `open:${p.path}`
    if (p.kind === 'money') return `money:${p.ask.focus}`
    return p.kind
  }
  check("D-780 업체를 골라 두면 이름 없이 — '전화번호 뭐야' · '잔금 받았어' · '2차 미팅으로 옮겨 줘' · '전화번호 …로 바꿔 줘' · '보낼 문구 줘' · '말하기 대본 보여 줘' · '메모해 줘 …' · '서류함 열어 줘' · '받을 돈 얼마야' · '브리핑해 줘' 가 그 업체 일", fk('전화번호 뭐야') === 'client:info:c3' && fk('잔금 받았어') === 'fee:c3' && fk('2차 미팅으로 옮겨 줘') === 'stage:c3' && fk('전화번호 010-1111-2222로 바꿔 줘') === 'client-edit:c3' && fk('보낼 문구 줘') === 'client:text:c3' && fk('말하기 대본 보여 줘') === 'open:/ops/clients/c3?tab=smart&talk=1' && fk('메모해 줘 다음 주에 다시 통화') === 'memo:c3:다음 주에 다시 통화' && fk('서류함 열어 줘') === 'open:/ops/clients/c3?tab=docs' && fk('받을 돈 얼마야') === 'client:info:c3' && fk('브리핑해 줘') === 'client:info:c3' && fk('정책자금 돼?') === 'client:verdict:c3', [fk('전화번호 뭐야'), fk('잔금 받았어'), fk('2차 미팅으로 옮겨 줘'), fk('보낼 문구 줘'), fk('말하기 대본 보여 줘'), fk('메모해 줘 다음 주에 다시 통화'), fk('서류함 열어 줘'), fk('받을 돈 얼마야'), fk('브리핑해 줘')])
  check("D-780 골라 둔 업체가 있어도 업체와 상관없는 말은 그대로 — 일정 · 이번 달 매출 · 보낼 안내 · 비용 · 콘텐츠 · 급여 · '일정 열어 줘'(그 화면으로) · 다른 업체 이름을 말하면 그 업체", fk('오늘 일정 뭐 있어') === 'schedule' && fk('이번 달 매출 얼마야') === 'money:revenue' && fk('오늘 보낼 안내 뭐 있어') === 'notices' && fk('주유비 6만 원 비용으로 적어 줘') === 'money-write' && fk('어제 택시비 2만 원 썼어') === 'money-write' && fk('오늘 콘텐츠 3개 뽑아 줘') === 'content' && fk('대표 월급 800 세금 20% 안으로 맞춰 줘') === 'salary' && fk('일정 열어 줘') === 'null' && fk('설정 열어 줘') === 'null' && fk('대성정밀 전화번호 뭐야') === 'client:info:c2' && fk('뭐라고 말하면 돼?') === 'help' && fk('방금 거 취소해 줘') === 'undo', [fk('오늘 일정 뭐 있어'), fk('이번 달 매출 얼마야'), fk('오늘 보낼 안내 뭐 있어'), fk('어제 택시비 2만 원 썼어'), fk('일정 열어 줘'), fk('설정 열어 줘'), fk('대성정밀 전화번호 뭐야')])
  // D-781 말로 세금 계산기 돌리기
  const ck = (q: string, basic = false, focus?: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, basic, focusClientId: focus })
    return !p ? 'null' : p.kind === 'calc' ? `calc:${p.cmd.calc}:${p.cmd.calc === 'loan' ? p.cmd.principal : p.cmd.amount}:${p.cmd.years ?? ''}` : p.kind === 'open' ? `open:${p.path.split('&goal=')[0]}` : p.kind
  }
  check("D-781 계산기 말 — '가지급금 3억이면 손실 얼마야' · '가지급금 5억 3년이면 세금 얼마' · '퇴직금 5억 근속 20년이면 세금 얼마야' / 줄이는 방법 · 숫자 없는 말 · 업체가 있는 말은 절세 설계로 · 열라는 말 · 고객 계정은 아님", ck('가지급금 3억이면 손실 얼마야') === 'calc:loan:300000000:' && ck('가지급금 5억 3년이면 세금 얼마나 나와') === 'calc:loan:500000000:3' && ck('퇴직금 5억 근속 20년이면 세금 얼마야') === 'calc:retire:500000000:20' && ck('퇴직금 3억 받으면 세금 얼마 떼') === 'calc:retire:300000000:' && ck('가지급금 3억 어떻게 줄여') === 'open:/tools/tax?m=plan' && ck('가지급금 얼마야') !== 'calc:loan::' && !ck('가지급금 얼마야').startsWith('calc') && ck('한솔테크 가지급금 3억이면 손실 얼마야') === 'open:/tools/tax?m=plan' && ck('가지급금 3억이면 손실 얼마야', false, 'c3') === 'open:/tools/tax?m=plan' && ck('가지급금 3억이면 손실 얼마야', true) === 'null' && !ck('가지급금 계산기 열어 줘').startsWith('calc') && !ck('퇴직금 얼마까지 받을 수 있어').startsWith('calc'), [ck('가지급금 3억이면 손실 얼마야'), ck('가지급금 5억 3년이면 세금 얼마나 나와'), ck('퇴직금 5억 근속 20년이면 세금 얼마야'), ck('퇴직금 3억 받으면 세금 얼마 떼'), ck('가지급금 3억 어떻게 줄여'), ck('가지급금 얼마야'), ck('한솔테크 가지급금 3억이면 손실 얼마야'), ck('가지급금 계산기 열어 줘'), ck('퇴직금 얼마까지 받을 수 있어')])
  {
    const loan = runCalcCommand(calcCommand('가지급금 3억이면 손실 얼마야')!, T)
    const c1 = calculatorOf('t1')!
    const own = c1.subs[0].compute({ ...defaultValues(c1), g_principal: '300000000' }).blocks[0].lines
    const loan3 = runCalcCommand(calcCommand('가지급금 5억 3년이면 세금 얼마나 나와')!, T)
    const ret = runCalcCommand(calcCommand('퇴직금 5억 근속 20년이면 세금 얼마야')!, T)
    const c6 = calculatorOf('t6')!
    const ownRet = c6.subs.find((x) => x.key === 'p3')!.compute({ ...defaultValues(c6), t_start: '2006-12-09', t_end: T, t_amount: '500000000' }).blocks[0].lines
    const noYears = runCalcCommand(calcCommand('퇴직금 3억 받으면 세금 얼마 떼')!, T)
    check('D-781 결과 = 계산기 화면 글 그대로(식을 따로 쓰지 않음) — 가지급금: 말한 원금만 넣고 나머지 기본값 · 줄마다 같은 글 · 기본 가정 한 줄 · [계산기에서 보기] 가 같은 값을 실음', loan.ok && loan.rows.map((r) => `${r.label}=${r.value}`).join('|') === own.map((l) => `${l.k}=${l.v}`).join('|') && loan.title.startsWith('가지급금 3억원 — ') && /인정이자율 4\.6%/.test(loan.notes?.[0] ?? '') && JSON.stringify(loan.links[0].state) === JSON.stringify({ calcKey: 't1', calcValues: { g_principal: '300000000' } }) && loan3.rows.some((r) => r.label.includes('분석기간(3년)')) && commandOf(JSON.parse(JSON.stringify(loan)))?.links[0].path === '/tools/tax?m=calc&c=t1', { title: loan.title, rows: loan.rows.length, link: loan.links[0] })
    check("D-781 퇴직소득세 — 오늘 퇴직으로 보고 근속 연수만큼 거꾸로 · 계산기 글 그대로 · 근속 연수를 안 말하면 그것 한 가지만 되물음(지어내지 않음)", ret.ok && ret.rows.map((r) => `${r.label}=${r.value}`).join('|') === ownRet.map((l) => `${l.k}=${l.v}`).join('|') && /근속 20년/.test(ret.title) && /실세율/.test(ret.title) && noYears.ok === false && /근속 연수를 같이 말해 주세요/.test(noYears.title) && noYears.rows.length === 0 && runnable(planCommand('가지급금 3억이면 손실 얼마야', { today: T, clients: cs })) && !cardOnly(planCommand('가지급금 3억이면 손실 얼마야', { today: T, clients: cs })) && commandHandoff('가지급금 3억이면 손실 얼마야', T, { allowAssistant: true, skipTax: true }) === null, { title: ret.title, noYears: noYears.title })
  }
  {
    const ho = (q: string, o: Record<string, unknown> = {}) => commandHandoff(q, T, { allowAssistant: true, clients: cs, focusClientId: 'c3', skipVerdict: true, ...o })
    const askOf = (h: ReturnType<typeof ho>) => (h ? decodeURIComponent(h.path.split('?ask=')[1] ?? h.path) : 'null')
    check("D-782 업체 화면의 AI 도우미 · 업체를 고른 모듈 대화창 — 이름 없이 바꾸는 말은 이름을 붙여 AI 비서로('2차 미팅으로 옮겨 줘' · '전화번호 …로 바꿔 줘' · '메모해 줘 …' · '잔금 입금 처리해 줘') · 깊은 길은 바로 · 묻는 말('전화번호 뭐야' · '서류 뭐 남았어' · '정책자금 돼?')과 '잔금 받았어' 는 그 대화창이 그대로", askOf(ho('2차 미팅으로 옮겨 줘')) === '한솔테크(주) 2차 미팅으로 옮겨 줘' && askOf(ho('전화번호 010-1111-2222로 바꿔 줘')) === '한솔테크(주) 전화번호 010-1111-2222로 바꿔 줘' && askOf(ho('메모해 줘 다음 주에 다시 통화')) === '한솔테크(주) 메모해 줘 다음 주에 다시 통화' && askOf(ho('잔금 입금 처리해 줘')) === '한솔테크(주) 잔금 입금 처리해 줘' && ho('말하기 대본 보여 줘')?.path === '/ops/clients/c3?tab=smart&talk=1' && ho('전화번호 뭐야') === null && ho('서류 뭐 남았어') === null && ho('정책자금 돼?') === null && ho('잔금 받았어') === null && askOf(ho('대성정밀 전화번호 뭐야')) === '대성정밀 전화번호 뭐야' && askOf(ho('오늘 일정 뭐 있어')) === '오늘 일정 뭐 있어', [askOf(ho('2차 미팅으로 옮겨 줘')), askOf(ho('메모해 줘 다음 주에 다시 통화')), askOf(ho('잔금 입금 처리해 줘')), ho('말하기 대본 보여 줘')?.path, askOf(ho('전화번호 뭐야')), askOf(ho('대성정밀 전화번호 뭐야'))])
  }
  check("D-752 말로 매일 고정 — '매일 아침 9시 블로그 올리기 고정해 줘' 는 콘텐츠 뽑기가 아니라 매일 할 일 · '고정' 만 있고 '매일' 이 없으면 아님", pk('매일 아침 9시 블로그 올리기 고정해 줘') === 'todo:아침 9시 블로그 올리기(매일)' && pk('매일 스트레칭 고정해 줘') === 'todo:스트레칭(매일)' && !pk('이 글 상단에 고정해 줘').startsWith('todo'), [pk('매일 아침 9시 블로그 올리기 고정해 줘'), pk('매일 스트레칭 고정해 줘'), pk('이 글 상단에 고정해 줘')])
}

// 26. D-783 말로 설계서 · D-784 고객 목록 묻기 · D-785 영업 현황
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string, basic = false, focus?: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, basic, focusClientId: focus })
    if (!p) return 'null'
    if (p.kind === 'design') return `design:${p.cmd.clientId}:${p.cmd.plan}:${p.cmd.count ?? ''}${p.cmd.guessed ? ':guess' : ''}`
    if (p.kind === 'list') return `list:${p.ask.key}:${p.ask.modules?.join('+') ?? p.ask.stage ?? ''}`
    if (p.kind === 'client') return `client:${p.ask.kind}`
    if (p.kind === 'money') return `money:${p.ask.focus}`
    return p.kind
  }
  // D-783
  check("D-783 설계서 말 — '청년 2명 뽑으면 얼마 받아' · '두 명 채용하면 지원금 얼마야' · 만 60세 · 경력단절 · 장애인 · 창업 5년 안 · 연구소 · 법인전환 · '설계서 보여 줘' · '인건비 지원 얼마야'(급여 계산 아님)", pk('한솔테크 청년 2명 뽑으면 얼마 받아') === 'design:c3:hire-youth:2' && pk('한솔테크 청년 두 명 채용하면 지원금 얼마야') === 'design:c3:hire-youth:2' && pk('한솔테크 60세 이상 한 명 채용하면 얼마 받을 수 있어') === 'design:c3:hire-senior:1' && pk('대성정밀 경력단절 여성 채용하면 혜택 뭐야') === 'design:c2:hire-woman:' && pk('대성정밀 장애인 1명 고용하면 얼마 받아') === 'design:c2:hire-disabled:1' && pk('한솔테크 창업 5년 안인데 청년 1명 뽑으면 얼마 받아') === 'design:c3:startup-hire:1' && pk('한솔테크 연구소 만들면 세액공제 얼마야') === 'design:c3:lab-start:' && pk('한빛푸드 법인전환하면 세금 얼마나 아껴') === 'design:c1:corp-convert:' && pk('한솔테크 청년 채용 설계서 보여 줘') === 'design:c3:hire-youth:' && pk('한솔테크 청년 2명 뽑으면 인건비 지원 얼마야') === 'design:c3:hire-youth:2', [pk('한솔테크 청년 채용 설계서 보여 줘'), pk('한빛푸드 법인전환하면 세금 얼마나 아껴'), pk('대성정밀 경력단절 여성 채용하면 혜택 뭐야')])
  check("D-783 누구를 뽑는지 말하지 않으면 청년으로(그렇게 적음) · 사람 수를 말하고 되는지 물어도 설계서 · 이름 없이도 고른 업체로", pk('한솔테크 직원 3명 뽑으면 지원금 얼마 나와') === 'design:c3:hire-youth:3:guess' && pk('한솔테크 청년 2명 뽑으면 지원금 받을 수 있어?') === 'design:c3:hire-youth:2' && pk('청년 2명 뽑으면 얼마 받아', false, 'c3') === 'design:c3:hire-youth:2', pk('청년 2명 뽑으면 얼마 받아', false, 'c3'))
  check("D-783 판정만 묻는 말은 판정 한 장 · 업체 없는 말 · 할 일 · 풀어 쓸 물음은 설계서가 아님 · 고객 계정에는 닫힘", pk('한솔테크 연구소 만들 수 있어?') === 'client:verdict' && pk('한솔테크 고용지원금 돼?') === 'client:verdict' && pk('청년 2명 뽑으면 얼마 받아') === 'null' && pk('한솔테크 청년 2명 채용 일정에 넣어 줘') === 'todo' && pk('한솔테크 청년 채용하면 뭐부터 챙겨야 해?') === 'null' && pk('한솔테크 청년 2명 뽑으면 얼마 받아', true) === 'null' && designCommand('한솔테크 청년 채용 공고 문구 써 줘', cs) === null, [pk('한솔테크 청년 채용하면 뭐부터 챙겨야 해?'), pk('한솔테크 청년 2명 채용 일정에 넣어 줘')])
  const corp = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', businessNumber: '123-81-67890', establishedAt: '2019-03-02', employeeCount: '12명', industry: '소프트웨어 개발', businessCategory: '정보통신업', businessAddress: '서울특별시 강남구 테헤란로 1', annualRevenue: '3500000000' } as never)
  const dz = runDesignCommand(designCommand('한솔테크 청년 2명 뽑으면 얼마 받아', cs)!, corp, T)
  const own = buildSituationPlan('hire-youth', corp, T, 2)
  check('D-783 한 장 = 업체 화면 설계서와 같은 숫자 — 머리 금액 · 3년 합계 · 블록 머리글 그대로 · 진행 순서 · AI 에는 설계서 요약 그대로 · [설계서에서 보기] 가 그 상황 · 사람 수로', dz.ok && own.totalText !== '' && dz.title === `한솔테크(주) 청년 2명 채용 — ${own.totalLabel} ${own.totalText}` && dz.rows[0].value === `${own.totalText}(1차 추정)` && dz.rows[0].strong === true && own.blocks.every((b) => dz.rows.some((r) => r.label === b.label && r.value === b.headline)) && dz.rows.some((r) => r.label.startsWith('1. ')) && dz.aiText === planSummary(own, '한솔테크(주)') && dz.links[0].path === '/ops/clients/c3?tab=smart&plan=hire-youth&n=2' && (dz.notes ?? []).some((n) => /정책자금은 갚는 돈/.test(n)) && (dz.notes ?? []).some((n) => /같은 계산/.test(n)), { title: dz.title, rows: dz.rows.slice(0, 3), link: dz.links[0] })
  const guess = runDesignCommand(designCommand('한솔테크 직원 3명 뽑으면 지원금 얼마 나와', cs)!, corp, T)
  const conv = runDesignCommand({ clientId: 'c3', plan: 'corp-convert', count: null, guessed: false, heard: '한솔테크(주) 법인전환 설계서' }, corp, T)
  check("D-783 청년으로 본 것은 한 줄로 알림 · 맞지 않는 상황(법인인데 법인전환)은 까닭과 함께 '맞지 않아요'(금액을 지어내지 않음)", (guess.notes ?? []).some((n) => /청년으로 계산/.test(n)) && guess.title.includes('청년 3명 채용') && conv.ok === false && /맞지 않아요/.test(conv.title) && conv.rows.length === 0 && conv.aiText === '', { conv: conv.title, guess: guess.notes })
  // D-784 · D-785
  check("D-784 목록 말 — 서류 덜 받은 · 미수금 · 받을 날 지난 · 약속 지난 · 회신 기다리는 · 모듈 되는 · 영업 단계", pk('서류 덜 받은 업체 어디야') === 'list:docs:' && pk('서류 안 낸 업체 알려 줘') === 'list:docs:' && pk('미수금 있는 업체 알려 줘') === 'list:unpaid:' && pk('받을 돈 있는 곳 어디야') === 'list:unpaid:' && pk('받을 날 지난 업체 어디야') === 'list:overdue:' && pk('잔금 밀린 업체 있어?') === 'list:overdue:' && pk('약속 지난 업체 어디야') === 'list:late:' && pk('회신 기다리는 업체 어디야') === 'list:waiting:' && pk('연구소 되는 업체 어디야') === 'list:module:labcare' && pk('어느 업체가 정책자금 돼?') === 'list:module:policy-funding' && pk('2차 미팅 단계 업체 어디야') === 'list:stage:m2' && pk('보류한 업체 알려 줘') === 'list:stage:hold', [pk('어느 업체가 정책자금 돼?'), pk('잔금 밀린 업체 있어?'), pk('보류한 업체 알려 줘')])
  check("D-785 영업 현황 · 고객 수 — '영업 현황 알려 줘' · '파이프라인 어때' · '잠재고객 몇 곳이야' · '우리 고객 몇 곳이야'", pk('영업 현황 알려 줘') === 'list:sales:' && pk('파이프라인 어때') === 'list:sales:' && pk('잠재고객 몇 곳이야') === 'list:count:' && pk('우리 고객 몇 곳이야') === 'list:count:')
  check("D-784 돈 한 장 · 업체 한 줄 · 판단을 묻는 말 · 쓰는 말은 그대로 · 보내라는 말은 목록이 아니라 보내기 안내(D-824) / 고객 계정은 모듈 목록만 닫힘", pk('미수금 얼마야') === 'money:receivable' && pk('이번 달 매출 얼마야') === 'money:revenue' && pk('한솔테크 미수금 있어?') === 'client:info' && pk('우리 고객 중 어디부터 연락할까') === 'null' && pk('영업 전략 어떻게 짜면 좋을까') === 'null' && pk('서류 덜 받은 업체에 문자 보내 줘') === 'refuse' && pk('연구소 되는 업체 어디야', true) === 'null' && pk('서류 덜 받은 업체 어디야', true) === 'list:docs:' && listAsk('영업 관리 화면 열어 줘') === null, [pk('미수금 얼마야'), pk('한솔테크 미수금 있어?'), pk('서류 덜 받은 업체에 문자 보내 줘')])
  const fee = (id: string, label: string, amount: number, dueDate: string, receivedAt: string | null = null) => ({ id, serviceKey: null, kind: 'interim', label, amount, agentFee: 0, agentName: '', agentPaidAt: null, dueDate, receivedAt, note: '' })
  const a0 = normalizeClientOps({ id: 'c1', companyName: '㈜한빛푸드', representativeName: '김대표', contactPhone: '010-1111-2222', fees: [fee('f1', '잔금', 3_000_000, '2026-12-01')], nextAction: '서류 독촉', nextActionDueDate: '2026-12-05' } as never)
  const req = newDocRequest(a0, { id: 'rq1', title: '서류 2가지', text: '1. 사업자등록증\n2. 재무제표', today: '2026-12-05', nowIso: '2026-12-05T01:00:00Z' })
  const a = req ? withDocRequest(a0, req) : a0
  const b = withSalesStage(normalizeClientOps({ id: 'c2', companyName: '대성정밀', status: 'waiting', fees: [fee('f2', '계약금', 1_000_000, '2026-12-20')] } as never), 'm2', '2026-12-07T01:00:00Z')
  const c = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'waiting' } as never)
  const gone = { ...normalizeClientOps({ id: 'c9', companyName: '보관업체', fees: [fee('f9', '잔금', 9_000_000, '2026-11-01')] } as never), archivedAt: '2026-12-01T00:00:00Z' }
  const recs = [a, b, c, gone]
  const run = (q: string) => runListAsk(listAsk(q)!, recs, T)
  const docs = run('서류 덜 받은 업체 어디야')
  const unpaid = run('미수금 있는 업체 알려 줘')
  const over = run('받을 날 지난 업체 어디야')
  const late = run('약속 지난 업체 어디야')
  check('D-784 목록 = 고객 관리 보기와 같은 업체(보관한 곳은 뺌) · [고객 관리에서 보기] 는 그 보기로 · 서류는 받은 수 · n일째', req !== null && docs.rows.map((r) => r.label).join() === filterClients([a, b, c], 'docs', T).map((r) => r.companyName).join() && docs.rows.length === 1 && docs.rows[0].value === '받은 0/2 · 4일째' && docs.links[0].path === '/ops/clients?filter=docs' && docs.title === '서류를 덜 받은 업체 1곳', { rows: docs.rows, title: docs.title, req: !!req })
  check('D-784 받을 돈 — 큰 곳부터 · 합계 · 받을 날 지난 곳만 따로 · 약속 지난 곳은 그 약속', unpaid.rows.map((r) => `${r.label}=${r.value}`).join('|') === '㈜한빛푸드=3,000,000원|대성정밀=1,000,000원' && unpaid.title === '받을 돈이 있는 업체 2곳 · 모두 4,000,000원' && unpaid.links[0].path === '/ops/clients?filter=unpaid' && over.rows.map((r) => r.label).join() === '㈜한빛푸드' && over.rows[0].value === '3,000,000원' && late.rows[0].value === '12/5 · 서류 독촉', { unpaid: unpaid.rows, over: over.rows, late: late.rows })
  check('D-784 줄 · 머리 글 · AI 에 가는 글에 사람 이름 · 전화 0(회사 이름과 그 화면 값만)', [docs, unpaid, over, late].every((r) => !/김대표|010-1111/.test(JSON.stringify(r))))
  const stage = run('2차 미팅 단계 업체 어디야')
  const none = run('회신 기다리는 업체 어디야')
  const count = run('우리 고객 몇 곳이야')
  const sales = run('영업 현황 알려 줘')
  check("D-784 영업 단계 — 보드 그 칸의 업체 · 머문 날 / 없으면 '없어요' 한 줄(빈 목록을 지어내지 않음) / 고객 수 = 계약 고객 · 잠재고객", stage.rows.map((r) => `${r.label}=${r.value}`).join() === '대성정밀=2일째' && stage.links[0].path === '/sales/board' && none.ok && none.rows.length === 0 && /없어요/.test(none.title) && count.title === '계약 고객 1곳 · 잠재고객 2곳' && count.rows[2].value === '3곳', { stage: stage.rows, none: none.title, count: count.title })
  check('D-785 영업 현황 — 진행 중 n곳 · 칸마다 몇 곳(업체 이름) · 이번 달 계약 · 영업 보드로', sales.title === '진행 중인 영업 2곳 · 이번 달 계약 0곳' && sales.rows.some((r) => r.label === '2차 미팅' && r.value.startsWith('1곳 — 대성정밀')) && sales.rows.some((r) => r.label === '잠재 고객' && r.value.startsWith('1곳 — 한솔테크')) && sales.links[0].path === '/sales/board', { title: sales.title, rows: sales.rows })
  const many = Array.from({ length: 11 }, (_, i) => normalizeClientOps({ id: `m${i}`, companyName: `많은업체${i}`, fees: [fee(`mf${i}`, '잔금', (i + 1) * 100_000, '2026-12-30')] } as never))
  {
    // D-1075 올해 중진공 공고에 대어 본 내 업체 — [중진공 공고] › 내 업체와 같은 목록
    const say: [string, string | undefined][] = [['중진공 신청할 수 있는 업체 어디야', 'open'], ['중진공 되는 업체 알려 줘', 'open'], ['중진공 신청할 업체 어디야', 'open'], ['중진공 공고에 맞는 업체 어디야', 'open'], ['올해 중진공 다시 낼 수 있는 업체 어디야', 'again'], ['작년에 중진공 떨어진 업체 어디야', 'again'], ['정책자금 되는 업체 어디야', undefined]]
    const bad = say.filter(([q, want]) => { const a = listAsk(q); return a?.key !== 'module' || a.kosme !== want })
    check('D-1075 중진공을 말한 여러 업체 묻기 — 올해 공고 목록 · 다시 낼 곳 · 그냥 정책자금은 예전 그대로', bad.length === 0, JSON.stringify(bad.map(([q]) => [q, listAsk(q)])))
    const mk = (id: string, name: string, over: object = {}) => normalizeClientOps({ id, companyName: name, establishedAt: '2022-03-02', employeeCount: '12명', industry: '금속가공 제조업', businessCategory: '제조업', businessAddress: '경기도 화성시 동탄대로 1', ...over } as never)
    const all = [mk('k1', '한솔금속'), mk('k2', '가람기계', { fundingApplications: [{ id: 'a', programName: '중진공 창업기업자금', institution: '', status: 'rejected', submittedAt: '2026-09-01', resultAt: '2026-10-20', updatedAt: '2026-10-20T00:00:00.000Z' }] }), mk('k3', '나래유통', { industry: '생활용품 도매업', businessCategory: '도소매업', employeeCount: '2명' })]
    const r = runListAsk(listAsk('중진공 신청할 수 있는 업체 어디야')!, all, '2027-01-04')
    check('D-1075 지난해 떨어진 곳 먼저 · 자금 · 맡는 지부 · 안 되는 곳 수 · 통과를 뜻하지 않는다고', r.title.includes('2곳') && r.rows[0].label === '가람기계' && /올해 다시 · 경기남부지부/.test(r.rows[0].value) && (r.notes ?? []).some((n) => n.includes('안 되는 곳 1')) && (r.notes ?? []).some((n) => n.includes('뜻하지 않아요')), JSON.stringify([r.title, r.rows, r.notes]))
    check('D-1075 다시 낼 곳만 · 닫힌 계정은 목록 0 · 2028년에는 예전 목록', runListAsk(listAsk('작년에 중진공 떨어진 업체 어디야')!, all, '2027-01-04').rows.length === 1 && runListAsk(listAsk('중진공 신청할 수 있는 업체 어디야')!, all, '2027-01-04', () => false).rows.length === 0 && !(runListAsk(listAsk('중진공 신청할 수 있는 업체 어디야')!, all, '2028-01-04').notes ?? []).some((n) => n.includes('2027년')))
    // D-1078 소상공인 자금은 소상공인 공고 목록으로 — 나래유통(직원 2명 도매)은 중진공이 아니라 여기
    const semas: [string, string | undefined][] = [['소진공 신청할 수 있는 업체 어디야', 'semas'], ['소상공인 정책자금 되는 업체 알려 줘', 'semas'], ['소상공인 자금 신청할 업체 어디야', 'semas'], ['성장촉진자금 받을 수 있는 업체 어디야', 'semas'], ['소상공인 업체 몇 곳이야', undefined]]
    const off = semas.filter(([q, want]) => { const a = listAsk(q); return (a?.key === 'module' ? a.kosme : undefined) !== want })
    check('D-1078 소상공인 자금을 말한 여러 업체 묻기', off.length === 0, JSON.stringify(off.map(([q]) => [q, listAsk(q)])))
    const low = mk('k4', '두리분식', { industry: '분식점', businessCategory: '음식점업', employeeCount: '2명', customFacts: {} })
    const sr = runListAsk(listAsk('소진공 신청할 수 있는 업체 어디야')!, [...all, low], '2027-01-04')
    check('D-1078 소상공인이 아닌 곳 · 확인할 곳 수를 같이 · 통과를 뜻하지 않는다고', (sr.notes ?? []).some((n) => /소상공인이 아닌 곳 2/.test(n)) && (sr.notes ?? []).some((n) => /확인할 곳 2/.test(n)) && (sr.notes ?? []).some((n) => n.includes('뜻하지 않아요')), JSON.stringify([sr.title, sr.rows, sr.notes]))
  }
  const big = runListAsk(listAsk('미수금 있는 업체 알려 줘')!, many, T)
  check("D-784 많으면 8곳까지 · '그 밖에 n곳' 한 줄 · 머리 글의 수 · 합계는 전체", big.rows.length === 8 && big.rows[0].label === '많은업체10' && (big.notes ?? []).some((n) => /그 밖에 3곳/.test(n)) && big.title === '받을 돈이 있는 업체 11곳 · 모두 6,600,000원', { n: big.rows.length, title: big.title })
  {
    const mod = runListAsk(listAsk('연구소 되는 업체 어디야')!, [normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', businessNumber: '123-81-67890', establishedAt: '2019-03-02', employeeCount: '12명', industry: '소프트웨어 개발', businessCategory: '정보통신업', businessAddress: '서울특별시 강남구 테헤란로 1', annualRevenue: '3500000000' } as never), c], T)
    const chips = cardRecoChips(corp, T, 0).filter((x) => x.key === 'labcare')
    check('D-784 모듈이 되는 업체 = 고객 관리 카드 추천 띠(같은 판정 · 따로 판정하지 않음)', (chips.length > 0 ? mod.rows.length === 1 && mod.rows[0].label === '한솔테크(주)' && mod.rows[0].value.startsWith(chips[0].label) : mod.rows.length === 0) && mod.ok, { rows: mod.rows, chips })
  }
  check('D-784 결과 한 장 뒤 — 고객 수는 한 장으로 끝 · 목록 · 설계서는 AI 가 이어서 설명 · 둘 다 실행하는 일', cardOnly(planCommand('우리 고객 몇 곳이야', { today: T, clients: cs })) && !cardOnly(planCommand('서류 덜 받은 업체 어디야', { today: T, clients: cs })) && !cardOnly(planCommand('한솔테크 청년 2명 뽑으면 얼마 받아', { today: T, clients: cs })) && runnable(planCommand('영업 현황 알려 줘', { today: T, clients: cs })) && runnable(planCommand('한솔테크 청년 2명 뽑으면 얼마 받아', { today: T, clients: cs })))
  {
    const ho = (q: string, o: Record<string, unknown> = {}) => commandHandoff(q, T, { allowAssistant: true, clients: cs, ...o })
    const askOf = (h: ReturnType<typeof ho>) => (h ? decodeURIComponent(h.path.split('?ask=')[1] ?? h.path) : 'null')
    check('D-783 · D-784 오른쪽 판 · 모듈 대화창 · 찾기 — 설계서 · 목록은 AI 비서가 이어서(이름 없이 말한 설계서는 보고 있는 업체 이름을 붙여)', askOf(ho('청년 2명 뽑으면 얼마 받아', { focusClientId: 'c3', skipVerdict: true })) === '한솔테크(주) 청년 2명 뽑으면 얼마 받아' && askOf(ho('서류 덜 받은 업체 어디야', { focusClientId: 'c3', skipVerdict: true })) === '서류 덜 받은 업체 어디야' && ho('한솔테크 청년 2명 뽑으면 얼마 받아')?.label.includes('설계서') === true && ho('한솔테크 청년 2명 뽑으면 얼마 받아', { basic: true }) === null, [askOf(ho('청년 2명 뽑으면 얼마 받아', { focusClientId: 'c3', skipVerdict: true }))])
  }
}

// 27. D-786 말로 기한 · 챙길 고객 · 계약 기간 · D-787 지원사업 · D-788 답도 소리로
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string, basic = false, focus?: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, basic, focusClientId: focus })
    if (!p) return 'null'
    if (p.kind === 'list') return `list:${p.ask.key}:${p.ask.care ?? p.ask.modules?.join('+') ?? p.ask.stage ?? ''}`
    if (p.kind === 'grants') return `grants:${p.ask.clientId ?? 'all'}`
    if (p.kind === 'client') return `client:${p.ask.kind}:${p.ask.kind === 'info' ? p.ask.fields.join('+') : ''}`
    return p.kind
  }
  // D-786
  check("D-786 기한 말 — '놓치면 끝나는 기한 뭐 있어' · '이번 주 마감 뭐 있어' · '마감 임박한 거 알려 줘' · '서류 만료되는 업체 어디야' / 할 일 · 일정을 묻는 말은 일정 묻기 · '정책자금 마감 언제야' 는 아님", pk('놓치면 끝나는 기한 뭐 있어') === 'list:deadline:' && pk('이번 주 마감 뭐 있어') === 'list:deadline:' && pk('마감 임박한 거 알려 줘') === 'list:deadline:' && pk('서류 만료되는 업체 어디야') === 'list:docq:' && pk('오늘 마감인 할 일 뭐 있어') === 'schedule' && pk('이번 주 일정 뭐 있어') === 'schedule' && pk('정책자금 마감 언제야') === 'null', [pk('서류 만료되는 업체 어디야'), pk('오늘 마감인 할 일 뭐 있어')])
  check("D-786 챙길 고객 말 — '챙길 고객 누구야' · '오래 연락 안 한 고객 어디야' · '재계약 챙길 업체 어디야' · '계약 끝나가는 업체 있어?' · '1주년 다가오는 고객' / '누구부터 연락할까'(판단)는 아님", pk('챙길 고객 누구야') === 'list:care:' && pk('오래 연락 안 한 고객 어디야') === 'list:care:quiet' && pk('조용한 고객 어디야') === 'list:care:quiet' && pk('재계약 챙길 업체 어디야') === 'list:care:renewal' && pk('계약 끝나가는 업체 있어?') === 'list:care:renewal' && pk('1주년 다가오는 고객 알려 줘') === 'list:care:anniversary' && pk('누구부터 연락할까') === 'null' && pk('계약 고객 몇 곳이야') === 'list:count:')
  check("D-786 업체 한 줄 — '○○ 계약 언제 끝나' · '재계약 언제야' · '계약 기간 알려 줘' / '계약 완료로 옮겨 줘' 는 그대로 영업 단계", pk('한솔테크 계약 언제 끝나') === 'client:info:contract' && pk('한솔테크 재계약 언제야') === 'client:info:contract' && pk('한솔테크 계약 기간 알려 줘') === 'client:info:contract' && pk('한솔테크 계약 완료로 옮겨 줘') === 'stage', pk('한솔테크 계약 언제 끝나'))
  const base = normalizeClientOps({ id: 'c1', companyName: '㈜한빛푸드', representativeName: '김대표', contactPhone: '010-1111-2222', nextAction: '미팅', nextActionDueDate: '2026-12-10' } as never)
  const withTask = { ...base, services: { ...base.services, patent: { ...base.services.patent, status: 'in_progress' as const, dueDate: '2026-12-15' } } }
  const hardRec = withToolResult(normalizeClientOps({ id: 'c2', companyName: '대성정밀' } as never), { toolKey: 'employment', title: '청년도약 참여신청', verdict: null, verdictLabel: '', summary: '', data: null, deadlines: [{ date: '2026-12-12', title: '청년일자리도약장려금 참여신청 기한 — 박신입', note: '', hard: true }, { date: '2027-03-01', title: '1회차 신청', note: '' }] })
  const dl = runListAsk(listAsk('놓치면 끝나는 기한 뭐 있어')!, [withTask, hardRec], T)
  check('D-786 기한 한 장 — 14일 안 업무 마감 · 도구 기한만(약속 · 먼 기한은 뺌) · 지나면 못 하는 기한(★)이 맨 위 · 머리 글에 수 · [일정 열기]', dl.ok && dl.rows.length === 2 && dl.rows[0].label === '대성정밀 · 12/12(D-3)' && dl.rows[0].value.startsWith('★ 청년일자리도약장려금 참여신청 기한') && dl.rows[1].label === '㈜한빛푸드 · 12/15(D-6)' && dl.title === '14일 안 마감 · 기한 2건 · 놓치면 끝나는 기한 1건' && dl.links[0].path === '/ops/calendar', { rows: dl.rows, title: dl.title })
  check('D-786 기한 이름에는 사람 이름이 들어갈 수 있어 — AI 에 넘기지 않고(aiText 빈 글) 한 장으로 끝', dl.aiText === '' && cardOnly(planCommand('놓치면 끝나는 기한 뭐 있어', { today: T, clients: cs })) && runListAsk(listAsk('이번 주 마감 뭐 있어')!, [base], T).rows.length === 0 && /없어요/.test(runListAsk(listAsk('이번 주 마감 뭐 있어')!, [base], T).title))
  const quiet = { ...normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', contract: { signedAt: '2026-03-01' } } as never), updatedAt: '2026-09-01T00:00:00Z', createdAt: '2026-03-01T00:00:00Z' }
  const renew = normalizeClientOps({ id: 'c2', companyName: '대성정밀', contract: { signedAt: '2025-12-20', endsAt: '2026-12-19' } } as never)
  const own = careList([quiet, renew], T)
  const care = runListAsk(listAsk('챙길 고객 누구야')!, [quiet, renew], T)
  const careRenew = runListAsk(listAsk('재계약 챙길 업체 어디야')!, [quiet, renew], T)
  check("D-786 챙길 고객 한 장 = 오늘 화면 '안부 챙길 계약 고객' 목록(같은 업체 · 같은 순서 · 같은 글) · 재계약만 물으면 재계약만", own.length >= 1 && care.rows.map((r) => `${r.label}=${r.value}`).join('|') === own.map((i) => `${i.companyName}=${i.text.slice(0, 70)}`).join('|') && careRenew.rows.length === own.filter((i) => i.reason === 'renewal').length && careRenew.rows.every((r) => /계약 끝/.test(r.value)) && careRenew.title === `재계약을 챙길 업체 ${careRenew.rows.length}곳`, { own: own.map((i) => `${i.companyName}:${i.reason}`), care: care.rows, renew: careRenew.title })
  const ci = clientInfoResult(clientAsk('대성정밀 계약 언제 끝나', cs) as never, renew, T)
  check("D-786 '○○ 계약 언제 끝나' → 계약 칸과 같은 글(끝나는 날 · 남은 날) · 안 적었으면 그렇게", ci.rows[0].label === '계약 끝나는 날' && ci.rows[0].value === contractEndText(renew.contract, T)!.text && /10일 남음/.test(ci.rows[0].value) && clientInfoResult(clientAsk('한빛푸드 계약 언제 끝나', cs) as never, base, T).rows[0].value === '끝나는 날을 안 적었어요', ci.rows)
  // D-787
  check("D-787 지원사업 말 — '○○에 맞는 지원사업 뭐 있어' · '지원사업 추천해 줘' · '맞는 공고 있는 업체 어디야' · '지원사업 뭐 있어' · 고른 업체로 / 신청 방법 · 서류 · 문구 · 열기 · 채용 공고 · 받아 오기는 아님 · 고객 계정에는 닫힘", pk('한솔테크에 맞는 지원사업 뭐 있어') === 'grants:c3' && pk('한솔테크 지원사업 추천해 줘') === 'grants:c3' && pk('맞는 공고 있는 업체 어디야') === 'grants:all' && pk('지원사업 되는 업체 어디야') === 'grants:all' && pk('지원사업 뭐 있어') === 'grants:all' && pk('맞는 지원사업 뭐 있어', false, 'c3') === 'grants:c3' && pk('지원사업 신청 방법 알려 줘') === 'null' && pk('한솔테크 지원사업 신청 서류 뭐야') === 'null' && pk('채용 공고 써 줘') === 'null' && pk('공고 받아 와 줘') === 'null' && pk('지원사업 열어 줘') === 'null' && pk('한솔테크에 맞는 지원사업 뭐 있어', true) === 'null' && grantsAsk('한솔테크 대성정밀 지원사업 뭐 있어', cs) === null, [pk('맞는 지원사업 뭐 있어', false, 'c3'), pk('지원사업 열어 줘'), pk('한솔테크 지원사업 신청 서류 뭐야')])
  const seoul = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', businessNumber: '123-81-67890', establishedAt: '2022-03-02', employeeCount: '12명', industry: '소프트웨어 개발', businessCategory: '정보통신업', businessAddress: '서울특별시 강남구 테헤란로 1' } as never)
  const busan = normalizeClientOps({ id: 'c2', companyName: '대성정밀', establishedAt: '2015-03-02', businessCategory: '제조업', businessAddress: '부산광역시 사상구 1' } as never)
  const notice = (id: string, title: string, regions: string[], applyEnd: string) => normalizeNotice({ title, org: '서울시', applyStart: '2026-12-01', applyEnd, deadlineKind: 'date', rules: { regions }, source: 'manual', url: '', summary: '' }, id, '2026-12-01T00:00:00Z')!
  const notices = [notice('n1', '서울 창업기업 성장 지원', ['서울'], '2026-12-12'), notice('n2', '서울 수출 바우처', ['서울'], '2026-12-30'), notice('n3', '부산 제조 혁신 지원', ['부산'], '2026-12-20')]
  const idx = grantIndex(notices, grantClients([seoul, busan], T), T)
  const ownFit = fitSummary((idx.byClient.get('c3') ?? []).filter((m) => m.verdict === 'fit' || m.verdict === 'check'))
  const g1 = runGrantsAsk(grantsAsk('한솔테크에 맞는 지원사업 뭐 있어', cs)!, [seoul, busan], notices, T)
  const gAll = runGrantsAsk(grantsAsk('맞는 공고 있는 업체 어디야', cs)!, [seoul, busan], notices, T)
  check('D-787 업체 한 곳 — 지원사업 화면과 같은 판정(같은 수) · 다른 지역 공고는 안 나옴 · 마감 급한 순 · [이 업체에 맞는 공고 보기] · 금액 · 가능성 숫자 0', g1.ok && notices.every((n) => n !== null) && g1.rows.length === ownFit.fit + ownFit.check && g1.rows.length === 2 && g1.rows[0].value === '서울 창업기업 성장 지원' && !g1.rows.some((r) => r.value.includes('부산')) && g1.title.startsWith(`한솔테크(주)에 맞는 공고 — 조건 맞음 ${ownFit.fit}건`) && g1.links[0].path === '/grants?view=clients&client=c3' && !/만원|억원|%/.test(JSON.stringify(g1.rows)), { title: g1.title, rows: g1.rows, ownFit })
  check('D-787 업체마다 — 조건이 맞는 공고가 있는 업체와 그 수 · 7일 안 마감이 있는 곳 먼저 · [업체별로 보기]', gAll.ok && gAll.rows.length === 2 && gAll.rows[0].label === '한솔테크(주)' && /조건 맞음 2건 · 7일 안 마감 1건/.test(gAll.rows[0].value) && gAll.rows[1].label === '대성정밀' && gAll.title === '맞는 공고가 있는 업체 2곳' && gAll.links[0].path === '/grants?view=clients', { rows: gAll.rows, title: gAll.title })
  const gNone = runGrantsAsk(grantsAsk('맞는 공고 있는 업체 어디야', cs)!, [seoul], [], T)
  check("D-787 받아 둔 공고가 없으면 지어내지 않고 '공고가 아직 없어요' · 지원사업 화면으로", gNone.ok === false && /공고가 아직 없어요/.test(gNone.title) && gNone.rows.length === 0 && gNone.links[0].path === '/grants')
  {
    const ho = (q: string, o: Record<string, unknown> = {}) => commandHandoff(q, T, { allowAssistant: true, clients: cs, ...o })
    const askOf = (h: ReturnType<typeof ho>) => (h ? decodeURIComponent(h.path.split('?ask=')[1] ?? h.path) : 'null')
    check('D-787 오른쪽 판 · 모듈 대화창 — 이름 없이 물은 지원사업은 보고 있는 업체 이름을 붙여 AI 비서로 · 기한 · 챙길 고객은 그대로', askOf(ho('맞는 지원사업 뭐 있어', { focusClientId: 'c3', skipVerdict: true })) === '한솔테크(주) 맞는 지원사업 뭐 있어' && askOf(ho('놓치면 끝나는 기한 뭐 있어', { focusClientId: 'c3', skipVerdict: true })) === '놓치면 끝나는 기한 뭐 있어' && askOf(ho('챙길 고객 누구야')) === '챙길 고객 누구야', [askOf(ho('맞는 지원사업 뭐 있어', { focusClientId: 'c3', skipVerdict: true }))])
  }
  // D-788
  check('D-788 답 앞머리 — 꾸밈 기호 · 목록 표시를 빼고 첫 두 문장 · 160자까지 · 전화처럼 보이는 줄은 읽지 않음 · 빈 글은 빈 글', answerSpeech('## 결론\n**한솔테크**는 정책자금부터 제안하세요. 재무제표를 먼저 받으면 좋아요. 세 번째 문장은 읽지 않아요.') === '결론 한솔테크는 정책자금부터 제안하세요. 재무제표를 먼저 받으면 좋아요.' && answerSpeech('- 담당 연락처 010-1234-5678\n- 서류 두 가지를 받으세요.') === '서류 두 가지를 받으세요.' && answerSpeech('가'.repeat(300)).length === 160 && answerSpeech('') === '' && answerSpeech('1. 첫째 할 일입니다.\n2. 둘째 할 일입니다.') === '첫째 할 일입니다. 둘째 할 일입니다.', [answerSpeech('## 결론\n**한솔테크**는 정책자금부터 제안하세요. 재무제표를 먼저 받으면 좋아요. 세 번째 문장은 읽지 않아요.'), answerSpeech('- 담당 연락처 010-1234-5678\n- 서류 두 가지를 받으세요.')])
}

// 28. D-789 모듈을 그 업체로 · D-790 화면 안내를 말로 · D-791 한 일 돌아보기 · D-792 회사 정보 · 정기 결제
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string, basic = false, focus?: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, basic, focusClientId: focus })
    if (!p) return 'null'
    if (p.kind === 'open') return `open:${p.path}`
    if (p.kind === 'client') return `client:${p.ask.kind}:${p.ask.kind === 'info' ? p.ask.fields.join('+') : ''}`
    if (p.kind === 'money') return `money:${p.ask.focus}`
    return p.kind
  }
  // D-789
  check("D-789 '○○ 정책자금 열어 줘' → 그 모듈이 그 업체로(업체 화면이 아니라) — 정책자금 · 고용지원금 · 연구소 · 창업감면 · 지원사업 · 크레탑 · 미팅 준비 · 홍보 글 · 홈페이지", pk('한솔테크 정책자금 열어 줘') === 'open:/tools/policy-funding?client=c3' && pk('한솔테크 고용지원금 화면 열어 줘') === 'open:/tools/employment?client=c3' && pk('한솔테크 연구소 화면 열어 줘') === 'open:/tools/labcare?client=c3' && pk('한솔테크 창업감면 판정기 열어 줘') === 'open:/tools/startup-tax?client=c3' && pk('한솔테크 지원사업 열어 줘') === 'open:/grants?view=clients&client=c3' && pk('한솔테크 크레탑 열어 줘') === 'open:/tools/cretop?client=c3' && pk('대성정밀 미팅 준비 열어 줘') === 'open:/sales/meeting?client=c2' && pk('한솔테크 홍보 글 만들어 줘') === 'open:/tools/content?client=c3' && pk('한솔테크 홈페이지 만들어 줘') === 'open:/tools/homepage?client=c3', [pk('한솔테크 지원사업 열어 줘'), pk('한솔테크 홍보 글 만들어 줘')])
  check("D-789 예전 길은 그대로 — 서류함 · 맞춤 추천 · 업체 화면 · 계산기 · 말하기 대본 · 판정 물음 · 문구 / 깊은 길 둘 더(성과 보고서 · 올린 서류) / 골라 둔 업체는 이름 없이", pk('한솔테크 서류함 열어 줘') === 'open:/ops/clients/c3?tab=docs' && pk('한솔테크 맞춤 추천 열어 줘') === 'open:/ops/clients/c3?tab=smart' && pk('한솔테크 열어 줘') === 'open:/ops/clients/c3' && pk('한솔테크 말하기 대본 보여 줘') === 'open:/ops/clients/c3?tab=smart&talk=1' && pk('한솔테크 정책자금 돼?') === 'client:verdict:' && pk('한솔테크 성과 보고서 보여 줘') === 'open:/ops/clients/c3?report=1' && pk('한솔테크 올린 서류 넣어 줘') === 'open:/ops/clients/c3?tab=docs&inbox=1' && pk('정책자금 열어 줘', false, 'c3') === 'open:/tools/policy-funding?client=c3' && pk('정책자금 열어 줘') === 'null' && pk('일정 열어 줘', false, 'c3') === 'null', [pk('한솔테크 열어 줘'), pk('한솔테크 성과 보고서 보여 줘'), pk('한솔테크 올린 서류 넣어 줘'), pk('정책자금 열어 줘', false, 'c3')])
  check('D-789 고객 계정(기본 OS) — 전문 모듈 · 지원사업은 닫힘(D-819 열려 있지 않다는 한 장) · 미팅 준비는 열림', pk('한솔테크 정책자금 열어 줘', true) === 'account' && pk('한솔테크 지원사업 열어 줘', true) === 'account' && pk('대성정밀 미팅 준비 열어 줘', true) === 'open:/sales/meeting?client=c2')
  // D-790
  check("D-790 화면 쓰는 법을 묻는 말 — '일정 화면은 뭐 하는 곳이야' · '영업 관리 어떻게 써' · '고객 관리는 뭐 하는 화면이야' · '정책자금 모듈 어떻게 쓰는 거야' · '매출 비용 사용법 알려 줘' / 다른 물음은 아님", guideSubject('일정 화면은 뭐 하는 곳이야') === '일정' && guideSubject('영업 관리 어떻게 써') === '영업 관리' && guideSubject('고객 관리는 뭐 하는 화면이야') === '고객 관리' && guideSubject('정책자금 모듈 어떻게 쓰는 거야') === '정책자금' && guideSubject('매출 비용 사용법 알려 줘') === '매출 비용' && guideSubject('오늘 일정 뭐 있어') === null && guideSubject('가지급금 어떻게 줄여') === null && guideSubject('어떻게 써') === null && guideSubject('한솔테크 정책자금 어떻게 진행하면 좋을까') === null, [guideSubject('정책자금 모듈 어떻게 쓰는 거야'), guideSubject('매출 비용 사용법 알려 줘')])
  check("D-790 그 말이 일정 묻기 · 다른 길잡이로 새지 않음('일정 화면은 뭐 하는 곳이야' 가 일정 목록이 아님)", pk('일정 화면은 뭐 하는 곳이야') === 'null' && pk('영업 관리 어떻게 써') === 'null' && pk('일정 사용법 알려 줘') === 'null' && pk('오늘 일정 뭐 있어') === 'schedule')
  const gd = guideResult({ key: 'calendar', label: '일정', path: '/ops/calendar' }, menuGuide('calendar'))
  check('D-790 안내 한 장 = 메뉴 안내 글 그대로(무엇 · 왜 · 쓰면) · [일정 열기] · [사용법 안내에서 보기]', gd.title.startsWith('일정 — ') && gd.title.includes(menuGuide('calendar').what.slice(0, 20)) && gd.rows[0].value === menuGuide('calendar').why && gd.rows[1].value === menuGuide('calendar').effect && gd.links[0].path === '/ops/calendar' && gd.links[1].path === '/guide?m=calendar' && gd.aiText === '', gd)
  {
    const search = (q: string) => (/일정/.test(q) ? [{ key: 'calendar', kind: 'screen' as const, label: '일정', sublabel: '', path: '/ops/calendar' }] : [])
    const h1 = commandHandoff('일정 화면은 뭐 하는 곳이야', T, { allowAssistant: true, clients: cs, search })
    check('D-790 오른쪽 판 · 모듈 대화창 · 찾기 — 사용법 안내의 그 메뉴 글로 · 맞는 화면이 없으면 넘기지 않음(그 대화창이 답)', h1?.path === '/guide?m=calendar' && /쓰는 법/.test(h1.toast) && commandHandoff('가지급금 화면은 뭐 하는 곳이야', T, { allowAssistant: true, clients: cs, search }) === null && commandHandoff('일정 열어 줘', T, { allowAssistant: true, clients: cs, search })?.path === '/ops/calendar', h1)
  }
  // D-791
  check("D-791 한 일 말 — '이번 주 한 일 정리해 줘' · '이번 주 뭐 했지' · '지난주 한 일 알려 줘' · '이번 달 한 일 정리해 줘' / 할 일 · 일정 · 돈 · 보고서 · 업체 이름이 있는 말은 아님", pk('이번 주 한 일 정리해 줘') === 'week' && pk('이번 주 뭐 했지') === 'week' && pk('지난주 한 일 알려 줘') === 'week' && pk('이번 달 한 일 정리해 줘') === 'week' && pk('이번 주 할 일 뭐 있어') === 'schedule' && pk('이번 주 일정 정리해 줘') === 'schedule' && pk('이번 달 매출 얼마야') === 'money:revenue' && weekAsk('한솔테크 월간 보고 만들어 줘') === null && pk('한솔테크 이번 주 한 일 정리해 줘') !== 'week', [pk('이번 주 뭐 했지'), pk('한솔테크 이번 주 한 일 정리해 줘')])
  const wj = (id: string, entryType: JournalEntry['entryType'], content: string, entryDate: string, extra: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, userId: null, entryType, entryDate, content, clientId: null, serviceKey: null, dueDate: null, completed: false, completedAt: null, pinned: false, createdAt: `${entryDate}T01:00:00Z`, updatedAt: `${entryDate}T01:00:00Z`, ...extra }) as JournalEntry
  const person = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', representativeName: '김민수' } as never)
  const journal = [wj('w1', 'note', '한솔테크 김민수 대표 통화 — 서류 금요일까지', '2026-12-07', { clientId: 'c3' }), wj('w2', 'follow_up', '견적서 보내기', '2026-11-20', { completed: true, completedAt: '2026-12-08T03:00:00Z', dueDate: '2026-12-08' }), wj('w3', 'note', '지난달 메모', '2026-11-10'), wj('w4', 'follow_up', '헬스장', '2026-12-08', { serviceKey: 'personal' as never, completed: true, completedAt: '2026-12-08T10:00:00Z' })]
  const wk = runWeekAsk(weekAsk('이번 주 한 일 정리해 줘')!, journal, [person], T)
  const sec = weekSection(journal, [person], T, '이번 주 한 일 정리해 줘')
  check('D-791 한 일 한 장 = AI 비서가 같이 보는 그 주 기록 칸과 같은 기록(같은 수 · 사람 이름 가림 · 개인 일정 · 기간 밖은 뺌) · 최근 것부터 · 끝낸 할 일 수', wk.ok && sec !== null && wk.rows.length === sec.rows.length && wk.rows.length === 2 && wk.rows[0].label.startsWith('12/8 · 끝낸 할 일') && wk.rows[0].value === '견적서 보내기' && wk.rows[1].label === '12/7 · 메모 · 한솔테크(주)' && !JSON.stringify(wk).includes('김민수') && wk.title === '이번 주 기록 2건 — 끝낸 할 일 1건 · 업체 1곳' && wk.links[0].path === '/ops/calendar' && wk.aiText === '', { title: wk.title, rows: wk.rows })
  const wkNone = runWeekAsk(weekAsk('지난주 한 일 알려 줘')!, [wj('w9', 'note', '오늘 메모', '2026-12-09')], [], T)
  check("D-791 그 기간에 기록이 없으면 지어내지 않고 '아직 없어요'", wkNone.ok && wkNone.rows.length === 0 && /지난 주에 남긴 기록이 아직 없어요/.test(wkNone.title), wkNone.title)
  // D-879 그 기간의 통화 · 미팅 횟수
  {
    const wkCall = runWeekAsk(weekAsk('이번 주 통화 몇 번 했어')!, [...journal, wj('w7', 'call', '다움에너지 대표와 일정 확인', '2026-12-08'), wj('w8', 'follow_up', '선한식품 미팅', '2026-12-05', { completed: true, completedAt: '2026-12-07T03:00:00Z' }), wj('w10', 'follow_up', '한솔테크 통화하기', '2026-12-08')], [person], T)
    const wkMeet = runWeekAsk(weekAsk('이번 주 미팅 몇 번 했어')!, [...journal, wj('w8', 'follow_up', '선한식품 미팅', '2026-12-05', { completed: true, completedAt: '2026-12-07T03:00:00Z' })], [person], T)
    const wkNoCall = runWeekAsk(weekAsk('지난주 통화 몇 번 했어')!, [wj('w9', 'note', '오늘 메모', '2026-12-08')], [], T)
    check(
      "D-879 통화 · 미팅 횟수 — '이번 주 통화 몇 번 했어 · 이번 달 미팅 몇 번 했어 · 오늘 통화 몇 건 했어' → 그 기간 기록 가운데 통화(종류 · 낱말) · 미팅(낱말)만 센 한 장(아직 안 끝낸 할 일은 빼고) · 없으면 없다고 / 때를 안 말한 말 · 업체를 말한 말 · 까닭은 아님",
      pk('이번 주 통화 몇 번 했어') === 'week' && pk('이번 달 미팅 몇 번 했어') === 'week' && pk('오늘 통화 몇 건 했어') === 'week' && pk('어제 전화 몇 통 했어') === 'week' && pk('통화 몇 번 했어') !== 'week' && pk('이번 주 통화 왜 이렇게 많이 했어') !== 'week' && pk('이번 주 고객 미팅 몇 번 했어') !== 'week' &&
        weekAsk('이번 주 통화 몇 번 했어')?.word === 'call' && weekAsk('이번 주 상담 몇 번 했어')?.word === 'meet' && weekAsk('이번 주 한 일 정리해 줘')?.word === undefined &&
        wkCall.title === '이번 주 통화 기록 2건 · 업체 1곳' && !wkCall.rows.some((r) => /통화하기/.test(r.value)) && wkMeet.title === '이번 주 미팅 기록 1건' && /선한식품 미팅/.test(wkMeet.rows[0]?.value ?? '') && wkNoCall.title === '지난 주 통화 기록이 없어요' && wkCall.aiText === '',
      [wkCall.title, wkCall.rows, wkMeet.title, wkMeet.rows, wkNoCall.title],
    )
  }
  // D-792
  check("D-792 업체 한 줄 — 직원 수 · 매출 · 설립일 · 업종 / 들은 말 · 바꾸라는 말은 아님", pk('한솔테크 직원 몇 명이야') === 'client:info:staff' && pk('한솔테크 직원 수 알려 줘') === 'client:info:staff' && pk('한솔테크 매출 얼마야') === 'client:info:revenue' && pk('한솔테크 설립일 언제야') === 'client:info:founded' && pk('한솔테크 몇 년 차야') === 'client:info:founded' && pk('한솔테크 업종 뭐야') === 'client:info:industry' && pk('한솔테크 뭐 하는 회사야') === 'client:info:industry' && pk('한솔테크 작년 매출 52억이고 직원 18명이래') === 'null' && pk('한솔테크 직원 수 15명으로 바꿔 줘') !== 'client:info:staff', [pk('한솔테크 몇 년 차야'), pk('한솔테크 뭐 하는 회사야'), pk('한솔테크 직원 수 15명으로 바꿔 줘')])
  const full = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', establishedAt: '2019-03-02', employeeCount: '12명', industry: '소프트웨어 개발', annualRevenue: '3500000000' } as never)
  const bare = normalizeClientOps({ id: 'c1', companyName: '㈜한빛푸드' } as never)
  const fi = (q: string, r: typeof full) => clientInfoResult(clientAsk(q, cs) as never, r, T)
  check('D-792 회사 정보 = 모듈이 쓰는 값 그대로 — 직원 12명 · 설립 2019-03-02 · 8년 차 · 업종 / 모르면 모른다고(지어내지 않음)', fi('한솔테크 직원 몇 명이야', full).rows[0].value === '12명' && fi('한솔테크 설립일 언제야', full).rows[0].value === '2019-03-02 · 8년 차' && fi('한솔테크 업종 뭐야', full).rows[0].value === '소프트웨어 개발' && fi('한빛푸드 직원 몇 명이야', bare).rows[0].value === '아직 안 적었어요' && /아직 몰라요/.test(fi('한빛푸드 매출 얼마야', bare).rows[0].value) && fi('한빛푸드 설립일 언제야', bare).title === '㈜한빛푸드 — 설립일 모름', { staff: fi('한솔테크 직원 몇 명이야', full).rows, founded: fi('한솔테크 설립일 언제야', full).rows, rev: fi('한솔테크 매출 얼마야', full).rows })
  check("D-792 정기 결제 말 — '정기 결제 뭐 있어' · '구독료 얼마 나가' · '매달 나가는 돈 뭐 있어' / 해지 · 적는 말은 아님 · '이번 달 비용 얼마야' 는 그대로 돈 한 장", pk('정기 결제 뭐 있어') === 'money:subs' && pk('구독료 얼마 나가') === 'money:subs' && pk('매달 나가는 돈 뭐 있어') === 'money:subs' && pk('이번 달 비용 얼마야') === 'money:cost' && subsAsk('정기 결제 해지해 줘', T) === null && subsAsk('구독 고객 있어?', T) === null, [pk('매달 나가는 돈 뭐 있어'), pk('구독료 얼마 나가')])
  const subA = normalizeSubscription({ name: 'ChatGPT', category: 'ai', amount: 30000, currency: 'KRW', cycle: 'monthly', billingDay: 15, startDate: '2026-01-15' }, 's1', '2026-01-01T00:00:00Z')!
  const subB = normalizeSubscription({ name: '도메인', category: 'software', amount: 120000, currency: 'KRW', cycle: 'yearly', billingDay: 3, billingMonth: 3, startDate: '2025-03-03' }, 's2', '2025-03-01T00:00:00Z')!
  const subEnded = normalizeSubscription({ name: '끊은 것', category: 'software', amount: 9900, currency: 'KRW', cycle: 'monthly', billingDay: 1, startDate: '2026-01-01', endDate: '2026-06-01' }, 's3', '2026-01-01T00:00:00Z')!
  const sr = subsResult([subB, subA, subEnded], FIN_DEFAULTS, T)
  check('D-792 정기 결제 한 장 — 지금 쓰는 것만 · 다음 결제일이 가까운 순 · 한 달 합계(해마다는 12로 나눠) · [매출 · 비용 열기] · 없으면 없다고', sr.rows.length === 2 && sr.rows[0].label === 'ChatGPT' && /매달 · 다음 12\/15/.test(sr.rows[0].value) && sr.rows[1].label === '도메인' && /해마다/.test(sr.rows[1].value) && sr.title === '정기 결제 2개 — 한 달 약 40,000원' && sr.links[0].path === '/money' && /없어요/.test(subsResult([subEnded], FIN_DEFAULTS, T).title), { rows: sr.rows, title: sr.title })
}

// 29. D-793 업체 최근 기록 · D-794 받은 것 묻기 · D-795 지금 · D-796 말투 넓히기 · 뜨는 주제 · 올리기 링크
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string, basic = false, focus?: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, basic, focusClientId: focus })
    if (!p) return 'null'
    if (p.kind === 'open') return `open:${p.path}`
    if (p.kind === 'client') return `client:${p.ask.kind}:${p.ask.kind === 'info' ? p.ask.fields.join('+') : ''}`
    if (p.kind === 'history') return `history:${p.ask.focus}${p.ask.digest ? ':digest' : ''}`
    if (p.kind === 'inbox' || p.kind === 'now') return `${p.kind}:${p.ask.what}`
    if (p.kind === 'list') return `list:${p.ask.key}`
    return p.kind
  }
  // D-793
  check("D-793 지난 일을 묻는 말 — '○○ 최근에 뭐 했어' · '○○ 지난 미팅 메모 뭐였지' · '○○ 마지막 통화 언제였지' · '○○랑 무슨 얘기 했지' · '○○ 그동안 한 일 정리해 줘'", pk('한솔테크 최근에 뭐 했어') === 'history:all' && pk('한솔테크 지난 미팅 메모 뭐였지') === 'history:meet' && pk('한솔테크 마지막 통화 언제였지') === 'history:call' && pk('한솔테크랑 무슨 얘기 했지') === 'history:all' && pk('한솔테크 그동안 한 일 정리해 줘') === 'history:all:digest' && pk('한솔테크 최근 메모 알려 줘') === 'history:memo', [pk('한솔테크 최근에 뭐 했어'), pk('한솔테크 지난 미팅 메모 뭐였지'), pk('한솔테크 마지막 통화 언제였지'), pk('한솔테크랑 무슨 얘기 했지'), pk('한솔테크 그동안 한 일 정리해 줘'), pk('한솔테크 최근 메모 알려 줘')])
  check("D-793 끝냈다는 말 · 앞으로의 일 · 적는 말 · 돈은 예전 길 그대로('○○ 통화했어' · '○○ 미팅 언제야' · '○○ 메모해 줘 …' · '○○ 마지막 입금 언제였지' · '○○ 메모 보여 줘')", pk('한솔테크 통화했어') === 'todo-edit' && pk('한솔테크 미팅 언제야') === 'client:info:next' && pk('한솔테크 메모해 줘 최근에 통화함') === 'memo' && pk('한솔테크 마지막 입금 언제였지') === 'client:info:money' && pk('한솔테크 메모 보여 줘') === 'open:/ops/clients/c3?tab=journal' && pk('한솔테크 다음 약속 언제야') === 'client:info:next', [pk('한솔테크 통화했어'), pk('한솔테크 미팅 언제야'), pk('한솔테크 메모해 줘 최근에 통화함'), pk('한솔테크 마지막 입금 언제였지'), pk('한솔테크 메모 보여 줘')])
  check("D-793 골라 둔 업체는 이름 없이 · 이름이 없고 고른 업체도 없으면 그 주 기록(D-791)", pk('최근에 뭐 했어', false, 'c3') === 'history:all' && pk('지난달에 뭐 했어', false, 'c3') === 'history:all' && pk('지난달에 뭐 했어') === 'week' && pk('이번 주에 뭐 했어') === 'week', [pk('최근에 뭐 했어', false, 'c3'), pk('지난달에 뭐 했어', false, 'c3'), pk('지난달에 뭐 했어'), pk('이번 주에 뭐 했어')])
  const hj = (id: string, entryType: JournalEntry['entryType'], content: string, entryDate: string, extra: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, ownerId: null, entryType, entryDate, content, clientId: 'c3', projectId: null, serviceKey: null, dueDate: '', completed: false, completedAt: null, pinned: false, createdAt: `${entryDate}T01:00:00Z`, updatedAt: `${entryDate}T01:00:00Z`, ...extra })
  const rec = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', representativeName: '김민수' } as never)
  const hjournal = [
    hj('h1', 'note', '1차 미팅 — 청년 2명 채용 예정 · 재무제표 받기로', '2026-12-01'),
    hj('h2', 'call', '김민수 대표 통화 — 서류는 금요일까지 보내기로', '2026-12-07'),
    hj('h3', 'follow_up', '견적서 보내기', '2026-11-20', { completed: true, completedAt: '2026-12-08T03:00:00Z', dueDate: '2026-12-08' }),
    hj('h4', 'follow_up', '재무제표 받았는지 확인', '2026-12-05', { dueDate: '2026-12-12' }),
    hj('h5', 'note', '개인 메모', '2026-12-08', { serviceKey: 'personal' }),
    hj('h6', 'note', '다른 업체 메모', '2026-12-08', { clientId: 'c1' }),
    hj('h7', 'note', '지난달 상담 메모', '2026-11-10'),
  ]
  const hAll = runHistoryAsk(historyAsk('한솔테크 최근에 뭐 했어', cs)!, rec, hjournal, T)
  check('D-793 한 장 — 그 업체 것만 · 최근 것부터 · 끝낸 할 일은 끝낸 날로 · 안 끝낸 할 일 · 개인 일정은 뺌 · 마지막 날과 며칠 전 · [업무 일기 열기] · AI 에 안 넘김', hAll.ok && hAll.kind === 'client-history' && hAll.rows.length === 4 && hAll.rows[0].label === '12/8 · 끝낸 할 일' && hAll.rows[0].value === '견적서 보내기' && hAll.rows[1].label === '12/7 · 통화' && hAll.rows[3].label === '11/10 · 메모' && hAll.title === '한솔테크(주) 기록 4건 — 마지막은 12/8(어제)' && hAll.links[0].path === '/ops/clients/c3?tab=journal' && hAll.aiText === '' && !hAll.rows.some((r) => /개인 메모|다른 업체|재무제표 받았는지/.test(r.value)), { title: hAll.title, rows: hAll.rows })
  const hCall = runHistoryAsk(historyAsk('한솔테크 마지막 통화 언제였지', cs)!, rec, hjournal, T)
  const hMeet = runHistoryAsk(historyAsk('한솔테크 지난 미팅 메모 뭐였지', cs)!, rec, hjournal, T)
  const hMonth = runHistoryAsk(historyAsk('한솔테크 지난달에 뭐 했어', cs)!, rec, hjournal, T)
  check("D-793 통화 · 미팅만 물으면 그것만 · 기간 말(지난달)은 그 기간만 · 맞는 것이 없으면 남긴 기록을 보여 주고 그렇게 말함 · 기록이 없으면 '아직 없어요'", hCall.rows.length === 1 && /12\/7 · 통화/.test(hCall.rows[0].label) && hCall.title === '한솔테크(주) 통화 기록 1건 — 마지막은 12/7(2일 전)' && hMeet.rows.length === 2 && /1차 미팅/.test(hMeet.rows[0].value) && /상담/.test(hMeet.rows[1].value) && hMonth.rows.length === 1 && /지난달 상담 메모/.test(hMonth.rows[0].value) && /지난달 기록 1건/.test(hMonth.title) && /적힌 것은 없어/.test((runHistoryAsk(historyAsk('한솔테크 마지막 통화 언제였지', cs)!, rec, [hjournal[0]], T).notes ?? []).join(' ')) && /아직 없어요/.test(runHistoryAsk(historyAsk('한솔테크 최근에 뭐 했어', cs)!, rec, [], T).title), { call: hCall.title, meet: hMeet.rows, month: hMonth.title })
  check('D-793 메모 글이 그대로 들어가는 한 장 — 결과 한 장으로 끝(정리해 달라는 말만 AI 비서가 이어서) · 보고 있는 업체의 물음은 그 대화창이 답한다', cardOnly(planCommand('한솔테크 최근에 뭐 했어', { today: T, clients: cs })) && !cardOnly(planCommand('한솔테크 그동안 한 일 정리해 줘', { today: T, clients: cs })) && commandHandoff('최근에 뭐 했어', T, { allowAssistant: true, clients: cs, focusClientId: 'c3' }) === null && /assistant\?ask=/.test(commandHandoff('한솔테크 최근에 뭐 했어', T, { allowAssistant: true, clients: cs })?.path ?? ''))
  // D-794
  check("D-794 받은 것을 묻는 말 — '새 상담 신청 있어' · '상담 신청 몇 건이야' · '새 문의 왔어' / '고객이 올린 서류 뭐 있어' · '받은 서류 있어' · '서류 올라왔어'", pk('새 상담 신청 있어') === 'inbox:leads' && pk('상담 신청 몇 건이야') === 'inbox:leads' && pk('새 문의 왔어') === 'inbox:leads' && pk('고객이 올린 서류 뭐 있어') === 'inbox:uploads' && pk('받은 서류 있어') === 'inbox:uploads' && pk('서류 올라왔어') === 'inbox:uploads', [pk('새 상담 신청 있어'), pk('상담 신청 몇 건이야'), pk('새 문의 왔어'), pk('고객이 올린 서류 뭐 있어'), pk('받은 서류 있어'), pk('서류 올라왔어')])
  check("D-794 링크 · 문구 · 화면을 달라는 말 · 업체 이름이 있는 말 · 덜 받은 서류는 예전 길('상담 신청 링크 줘' · '○○ 받은 서류 뭐야' · '서류 덜 받은 업체 어디야' · '○○ 올린 서류 넣어 줘')", pk('상담 신청 링크 줘') === 'open:/marketing/basics' && inboxAsk('상담 신청 링크 줘') === null && inboxAsk('상담신청함 열어 줘') === null && pk('한솔테크 받은 서류 뭐야') === 'client:info:docs' && pk('서류 덜 받은 업체 어디야') === 'list:docs' && pk('한솔테크 올린 서류 넣어 줘') === 'open:/ops/clients/c3?tab=docs&inbox=1' && inboxAsk('서류 요청 문구 보내 줘') === null, [pk('상담 신청 링크 줘'), pk('한솔테크 받은 서류 뭐야'), pk('서류 덜 받은 업체 어디야'), pk('한솔테크 올린 서류 넣어 줘')])
  const lr = leadsResult([
    { kind: 'hello', companyName: '새봄상사', title: '상담 신청 · 오늘' },
    { kind: 'docs', companyName: '대성정밀', title: '서류 3가지 · 5일째' },
    { kind: 'hello', companyName: '두리식품', title: '상담 신청 · 어제' },
  ])
  check("D-794 새 상담 신청 한 장 = 보낼 안내 판의 '첫 인사' 줄만 · 수 · [보낼 안내 판 열기] · [상담신청함 열기] · 없으면 없다고", lr.kind === 'inbox' && lr.title === '새 상담 신청 2건 — 첫 인사를 아직 안 보냈어요' && lr.rows.length === 2 && lr.rows[0].label === '새봄상사' && lr.links[0].path === '/?notices=1' && lr.links[1].path === '/ops/inbox' && lr.aiText === '' && /없어요/.test(leadsResult([{ kind: 'docs', companyName: '대성정밀', title: 'x' }]).title), { title: lr.title, rows: lr.rows })
  const ur = uploadsResult(new Map([['c1', 1], ['c3', 4], ['gone', 2]]), cs)
  check('D-794 고객이 올린 서류 한 장 — 업체마다 아직 안 넣은 수(많은 곳부터) · 합계 · 모르는 업체는 뺌 · [○○ 받은 서류 넣기] 는 그 판으로 · 없으면 없다고', ur.title === '고객이 올린 서류 5개 — 2곳' && ur.rows[0].label === '한솔테크(주)' && /4개/.test(ur.rows[0].value) && ur.rows[1].label === '㈜한빛푸드' && ur.links[0].path === '/ops/clients/c3?tab=docs&inbox=1' && /없어요/.test(uploadsResult(new Map(), cs).title), { title: ur.title, rows: ur.rows })
  // D-795
  check("D-795 지금을 묻는 말 — '지금 돌아가는 일 뭐 있어' · '작업판 보여 줘' · '아까 시킨 거 끝났어' / '지금 몇 시야' · '오늘 며칠이야' · '오늘 무슨 요일이야' / 취소 · 할 일 · 업체 이름이 있는 말은 아님", pk('지금 돌아가는 일 뭐 있어') === 'now:jobs' && pk('작업판 보여 줘') === 'now:jobs' && pk('아까 시킨 거 끝났어') === 'now:jobs' && pk('지금 몇 시야') === 'now:clock' && pk('몇 시야') === 'now:clock' && pk('오늘 며칠이야') === 'now:clock' && pk('오늘 무슨 요일이야') === 'now:clock' && pk('방금 시킨 거 취소해 줘') === 'undo' && pk('오늘 미팅 몇 시야') === 'schedule' && nowAsk('내일 몇 시에 만나') === null, [pk('지금 돌아가는 일 뭐 있어'), pk('작업판 보여 줘'), pk('아까 시킨 거 끝났어'), pk('지금 몇 시야'), pk('오늘 며칠이야'), pk('방금 시킨 거 취소해 줘'), pk('오늘 미팅 몇 시야')])
  const at = new Date(2026, 11, 9, 14, 5, 0)
  const jb = (id: string, label: string, state: Job['state'], startedAgo: number, endedAgo?: number, extra: Partial<Job> = {}): Job => ({ id, label, detail: '', state, startedAt: at.getTime() - startedAgo, ...(endedAgo !== undefined ? { endedAt: at.getTime() - endedAgo } : {}), source: 'command', seen: false, ...extra })
  const nr = nowResult({ what: 'jobs' }, [jb('j1', 'AI 비서 · 한솔테크 정리', 'running', 75_000, undefined, { detail: '답 쓰는 중', path: '/assistant?c=x' }), jb('j2', '콘텐츠 뽑기', 'done', 300_000, 120_000, { detail: '초안 3개' }), jb('j3', '어제 일', 'done', 90_000_000, 86_000_000)], at)
  check("D-795 지금 돌아가는 일 한 장 = 작업판 줄 — 하는 중(지난 시간 · 하는 것) 먼저 · 방금 끝난 일(30분 안) · 오래된 줄은 뺌 · 머리 글에는 수만 · [결과 보기]", nr.kind === 'now' && nr.title === '지금 하는 일 1개 · 방금 끝난 일 1개' && nr.rows.length === 2 && nr.rows[0].label === 'AI 비서 · 한솔테크 정리' && nr.rows[0].value === '하는 중 · 1분 15초 · 답 쓰는 중' && nr.rows[1].value === '끝남 · 초안 3개' && nr.links[0].path === '/assistant?c=x' && !/한솔테크/.test(nr.title) && /없어요/.test(nowResult({ what: 'jobs' }, [], at).title), { title: nr.title, rows: nr.rows })
  check("D-795 날짜 · 시각 한 장 — 이 기기 시계 그대로('12월 9일 수요일 · 오후 2시 5분') · 정각은 분 없이 · 자정은 오전 12시", nowResult({ what: 'clock' }, [], at).title === '12월 9일 수요일 · 오후 2시 5분' && nowResult({ what: 'clock' }, [], new Date(2026, 11, 9, 9, 0)).title === '12월 9일 수요일 · 오전 9시' && nowResult({ what: 'clock' }, [], new Date(2026, 11, 10, 0, 30)).title === '12월 10일 목요일 · 오전 12시 30분', nowResult({ what: 'clock' }, [], at).title)
  // D-796
  check("D-796 말투 넓히기 — '○○한테 전화해 줘' · '○○ 이메일 뭐야' · '○○ 계약 금액 얼마야' · 끝말 없는 '창업감면 되는 업체' · '받을 돈 있는 업체' · '오늘 미팅 몇 시야' · '이번 주 미팅 몇 건이야'", pk('한솔테크한테 전화해 줘') === 'client:info:phone' && pk('한솔테크에 전화해 줘') === 'client:info:phone' && pk('한솔테크 이메일 뭐야') === 'client:info:email' && pk('한솔테크 계약 금액 얼마야') === 'client:info:money' && pk('한솔테크 수수료 얼마야') === 'client:info:money' && pk('창업감면 되는 업체') === 'list:module' && pk('받을 돈 있는 업체') === 'list:unpaid' && pk('오늘 미팅 몇 시야') === 'schedule' && pk('이번 주 미팅 몇 건이야') === 'schedule' && pk('한솔테크 수수료 열어 줘') === 'open:/ops/clients/c3?tab=fees', [pk('한솔테크한테 전화해 줘'), pk('한솔테크 이메일 뭐야'), pk('한솔테크 계약 금액 얼마야'), pk('창업감면 되는 업체'), pk('받을 돈 있는 업체'), pk('오늘 미팅 몇 시야'), pk('이번 주 미팅 몇 건이야')])
  const em = clientInfoResult(clientAsk('한솔테크 이메일 뭐야', cs) as never, normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', contactEmail: 'ceo@hansol.example' } as never), T)
  check("D-796 이메일 한 줄 — 업체 기록 그대로 · 안 적었으면 '아직 안 적었어요'", em.rows[0].label === '이메일' && em.rows[0].value === 'ceo@hansol.example' && clientInfoResult(clientAsk('한솔테크 이메일 뭐야', cs) as never, rec, T).rows[0].value === '아직 안 적었어요', em.rows)
  check("D-796 뜨는 주제는 그 화면으로('이번 주 뜨는 주제 뭐야' · '요즘 인기 있는 주제 알려 줘') — 뽑아 달라는 말은 그대로 콘텐츠 / '○○ 서류 올리기 링크 줘' → 서류함의 링크 판(?uplink=1)", pk('이번 주 뜨는 주제 뭐야') === 'open:/marketing/youtube' && pk('요즘 인기 있는 주제 알려 줘') === 'open:/marketing/youtube' && pk('뜨는 주제로 콘텐츠 3개 뽑아 줘') === 'content' && pk('한솔테크 서류 올리기 링크 줘') === 'open:/ops/clients/c3?tab=docs&uplink=1' && pk('한솔테크 서류 올리기 링크 만들어 줘') === 'open:/ops/clients/c3?tab=docs&uplink=1' && pk('한솔테크 서류 요청 문구 줘') === 'client:text:', [pk('이번 주 뜨는 주제 뭐야'), pk('요즘 인기 있는 주제 알려 줘'), pk('뜨는 주제로 콘텐츠 3개 뽑아 줘'), pk('한솔테크 서류 올리기 링크 줘'), pk('한솔테크 서류 요청 문구 줘')])
}

// 30. D-797 말로 [보냈어요] · D-798 말로 서류 받음
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string, skip?: ('sent-tick' | 'doc-tick')[], focus?: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, skip, focusClientId: focus })
    if (!p) return 'null'
    if (p.kind === 'sent-tick') return `sent:${p.cmd.kinds.join('+')}${p.cmd.sure ? ':sure' : ''}`
    if (p.kind === 'doc-tick') return `doc${p.cmd.all ? ':all' : ''}${p.cmd.sure ? ':sure' : ''}`
    if (p.kind === 'client') return `client:${p.ask.kind}`
    return p.kind
  }
  // D-797 말 읽기
  check("D-797 보냈다는 말 — '○○ 미팅 안내 보냈어' · '○○ 서류 요청 보냈어' · '○○ 입금 안내 카톡 보낸 걸로 해 줘'(분명히 시킨 말) · '○○ 안내 보냈어' · '○○한테 첫 인사 문자 보냈어요'", pk('한솔테크 미팅 안내 보냈어') === 'sent:meet' && pk('한솔테크 서류 요청 보냈어') === 'sent:docs+got' && pk('한솔테크 입금 안내 카톡 보낸 걸로 해 줘') === 'sent:fee:sure' && pk('한솔테크 안내 보냈어') === 'sent:' && pk('한솔테크한테 첫 인사 문자 보냈어요') === 'sent:hello' && pk('한솔테크 안내 문자 보냈다고 적어 줘') === 'sent::sure', [pk('한솔테크 미팅 안내 보냈어'), pk('한솔테크 서류 요청 보냈어'), pk('한솔테크 입금 안내 카톡 보낸 걸로 해 줘'), pk('한솔테크 안내 보냈어'), pk('한솔테크한테 첫 인사 문자 보냈어요'), pk('한솔테크 안내 문자 보냈다고 적어 줘')])
  const tkd = (q: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs })
    return p?.kind === 'client' && p.ask.kind === 'text' ? `text:${p.ask.clientId}:${p.ask.kinds.join('+')}` : (p?.kind ?? 'null')
  }
  check("D-994 완료 안내 말 — '○○ 완료 안내 문구 줘 · 마무리 안내 문자 보여 줘' = 그 업체 완료 안내 문구 · '○○ 완료 안내 보냈어' = [보냈어요] · 업무 상태를 바꾸지 않음",
    tkd('한솔테크 완료 안내 문구 줘') === 'text:c3:done' && tkd('한솔테크 마무리 안내 문자 보여 줘') === 'text:c3:done' && pk('한솔테크 완료 안내 보냈어') === 'sent:done' && serviceStatusCommand(normalizeSpoken('한솔테크 완료 안내 보냈어'), cs) === null,
    [tkd('한솔테크 완료 안내 문구 줘'), tkd('한솔테크 마무리 안내 문자 보여 줘'), pk('한솔테크 완료 안내 보냈어')])
  check("D-997 회신 부탁 말 — '○○ 회신 부탁 문구 줘 · 회신 요청 문자 보여 줘' = 그 업체 회신 부탁 문구 · '○○ 회신 부탁 보냈어' = [보냈어요] · 업무 상태를 바꾸지 않음",
    tkd('한솔테크 회신 부탁 문구 줘') === 'text:c3:reply' && tkd('한솔테크 회신 요청 문자 보여 줘') === 'text:c3:reply' && pk('한솔테크 회신 부탁 보냈어') === 'sent:reply' && serviceStatusCommand(normalizeSpoken('한솔테크 회신 부탁 보냈어'), cs) === null,
    [tkd('한솔테크 회신 부탁 문구 줘'), tkd('한솔테크 회신 요청 문자 보여 줘'), pk('한솔테크 회신 부탁 보냈어')])
  check("D-797 아닌 말 — 묻는 말 · 보내 달라는 말 · 문구 달라는 말 · 견적서 · 자료 · 메일을 보냈다는 말은 예전 길 그대로", sentTick('한솔테크 미팅 안내 보냈나', cs) === null && pk('한솔테크 미팅 안내 문자 보내 줘') === 'client:text' && pk('한솔테크 미팅 안내 문구 줘') === 'client:text' && sentTick('한솔테크 견적서 보냈어', cs) === null && sentTick('한솔테크에 자료 보냈어', cs) === null && sentTick('한솔테크 메일 보냈어', cs) === null && sentTick('한솔테크 안내 아직 안 보냈어', cs) === null && sentTick('미팅 안내 보냈어', cs) === null, [pk('한솔테크 미팅 안내 문자 보내 줘'), pk('한솔테크 견적서 보냈어')])
  check("D-797 맞는 안내가 없을 때는 그 말의 다음 뜻으로(건너뛰고 다시 읽기 — 할 일 끝내기) · 골라 둔 업체는 이름 없이", pk('한솔테크 미팅 안내 보냈어', ['sent-tick', 'doc-tick']) === 'todo-edit' && pk('미팅 안내 보냈어', undefined, 'c3') === 'sent:meet', [pk('한솔테크 미팅 안내 보냈어', ['sent-tick', 'doc-tick']), pk('미팅 안내 보냈어', undefined, 'c3')])
  // D-797 고르기 · 결과 한 장
  const rec = normalizeClientOps({
    id: 'c3', workspaceId: 'w', companyName: '한솔테크(주)', representativeName: '김민수', contactPhone: '010-1234-5678',
    nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2026-12-10',
    fees: [{ id: 'over', serviceKey: null, kind: 'success', label: '착수금', amount: 3_300_000, agentFee: 0, agentName: '', agentPaidAt: null, dueDate: '2026-12-05', receivedAt: null, note: '' }],
    createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
  } as never)
  const ns = obNotices([rec], T, '미래AI랩 김상호 대표')
  const sMeet = sentTick('한솔테크 미팅 안내 보냈어', cs)!
  const sAny = sentTick('한솔테크 안내 보냈어', cs)!
  const meetOnly = sentChoices(sMeet, ns)
  check('D-797 어느 안내인지 — 그 업체의 보낼 안내(오늘 [보낼 안내] 판과 같은 목록)에서 말한 종류만 · 종류를 말하지 않으면 전부 · 없는 종류는 0', ns.length === 2 && meetOnly.length === 1 && meetOnly[0].kind === 'meet' && sentChoices(sAny, ns).length === 2 && sentChoices({ kinds: ['hello'] }, ns).length === 0, ns.map((n) => n.kind))
  const sAsk = sentAskResult(sMeet, rec, meetOnly[0])
  const sPick = sentPickResult(sAny, rec, ns)
  const flatS = JSON.stringify([sAsk, sPick])
  check("D-797 한 번 묻기 = 안내 한 줄 + [보냈어요](그 안내의 열쇠) · 여럿이면 고르기 · 문구 · 전화 · 대표 이름은 싣지 않음 · AI 에 안 넘김", sAsk.kind === 'tick' && sAsk.rows[0].label === '약속 안내' && /2차 미팅/.test(sAsk.rows[0].value) && sAsk.actions?.[0].id === sentActionId(meetOnly[0]) && sAsk.actions?.[0].primary === true && sAsk.actions?.[0].label === '보냈어요' && sPick.actions?.length === 2 && sPick.actions[1].label === '입금 안내 보냈어요' && !flatS.includes('010-') && !flatS.includes('김민수') && !flatS.includes('안녕하세요') && sAsk.aiText === '', { ask: sAsk.title, pick: sPick.actions })
  const marked = withNoticeSent(rec, meetOnly[0], T)
  const sDone = sentDoneResult(marked.record, meetOnly[0], sMeet.heard, { closedRequest: false, todoDone: false, left: obNotices([marked.record], T).length })
  check("D-797 적은 뒤 = 판의 [보냈어요] 와 같은 기록(그 안내가 목록에서 빠짐 · 활동 기록 한 줄) · 남은 안내 수 · 되돌리면 다시 보임 / 보낼 것이 없으면(분명히 시킨 말) 없다고", obNotices([marked.record], T).length === 1 && marked.record.activity[0].text.startsWith('고객에게 안내 보냄') && sDone.title === '한솔테크(주) 약속 안내 — 보낸 것으로 적었어요' && sDone.rows[1].value === '1건' && obNotices([marked.undo(marked.record)], T).length === 2 && /서류 요청을 끝냈어요\(할 일도 완료\)/.test(sentDoneResult(rec, meetOnly[0], 'h', { closedRequest: true, todoDone: true, left: 0 }).title) && sentNoneResult(sMeet, rec).ok === false && /보낼 안내가 없어요/.test(sentNoneResult(sMeet, rec).title), { done: sDone.title, rows: sDone.rows })
  // D-798 말 읽기
  check("D-798 받았다는 말 — '○○ 사업자등록증 받았어' · '○○ 재무제표 받았어요' · '○○ 서류 다 받았어' · '○○ 등기부등본 받음으로 해 줘'(분명히 시킨 말) · '○○ 신분증 사본 왔어'", pk('한솔테크 사업자등록증 받았어') === 'doc' && pk('한솔테크 재무제표 받았어요') === 'doc' && pk('한솔테크 서류 다 받았어') === 'doc:all' && pk('한솔테크 등기부등본 받음으로 해 줘') === 'doc:sure' && pk('한솔테크 4대보험 명부 받았다고 적어 줘') === 'doc:sure' && pk('한솔테크 신분증 사본 왔어') === 'doc', [pk('한솔테크 사업자등록증 받았어'), pk('한솔테크 서류 다 받았어'), pk('한솔테크 등기부등본 받음으로 해 줘'), pk('한솔테크 신분증 사본 왔어')])
  check("D-798 돈은 수금 확인 그대로('○○ 잔금 받았어' · '○○ 300만 원 받았어') · '원천징수영수증' 의 '원' 은 돈이 아님 / 묻는 말 · 아직 · 받아야 · 고객이 올린 파일은 예전 길", pk('한솔테크 잔금 받았어') === 'fee' && pk('한솔테크 300만 원 받았어') === 'fee' && pk('한솔테크 원천징수영수증 받았어') === 'doc' && pk('한솔테크 원천징수영수증 받았어', ['doc-tick']) !== 'fee' && pk('한솔테크 서류 받았나') === 'client:info' && pk('한솔테크 서류 아직 안 받았어') === 'client:info' && docTick('한솔테크 사업자등록증 받아야 해', cs) === null && docTick('한솔테크 고객이 서류 올렸어', cs) === null && docTick('사업자등록증 받았어', cs) === null && pk('사업자등록증 받았어', undefined, 'c3') === 'doc', [pk('한솔테크 잔금 받았어'), pk('한솔테크 300만 원 받았어'), pk('한솔테크 원천징수영수증 받았어'), pk('한솔테크 원천징수영수증 받았어', ['doc-tick']), pk('한솔테크 서류 받았나')])
  // D-798 어느 서류인지
  const reqText = ['안녕하세요', '', '1. 표준재무제표증명(최근 3년)', '   - 홈택스', '2. 사업자등록증 사본', '   - 가지고 계신 것', '3. 대표님 생년월일', '   - 날짜만'].join('\n')
  const asked = withDocRequest(rec, newDocRequest(rec, { id: 'q1', title: '서류 요청 문구', text: reqText, today: '2026-12-06', nowIso: '2026-12-06T01:00:00.000Z' })!)
  const dt = (q: string, all = false) => docTargets({ spoken: q, all }, asked, T)
  const tBiz = dt('한솔테크 사업자등록증 받았어')
  const tFin = dt('한솔테크 재무제표 받았어요')
  const tReg = dt('한솔테크 등기부등본 받았어')
  check("D-798 말한 서류 → 부탁해 둔 서류 줄이 먼저(이름이 들어 있으면 · 기다린 날) · 부탁하지 않은 것은 서류함 칸(파일 이름 표 · 칸 이름) · 회사 이름 · 흔한 말은 서류 이름이 아님", docTokens('한솔테크 사업자등록증 받았어', '한솔테크(주)').join() === '사업자등록증' && tBiz.targets.length === 1 && tBiz.targets[0].label === '사업자등록증 사본' && !!tBiz.targets[0].req && tBiz.targets[0].days === 3 && tFin.targets[0]?.label === '표준재무제표증명(최근 3년)' && tReg.targets.length === 1 && tReg.targets[0].key === 'corporateRegistry' && !tReg.targets[0].req && dt('한솔테크 4대보험 명부 받았어').targets[0]?.key === 'payrollRoster' && dt('한솔테크 신분증 사본 왔어').targets[0]?.key === 'representativeId' && dt('한솔테크 주주명부 받았어').targets.length === 0, { biz: tBiz.targets, reg: tReg.targets })
  const tAll = dt('한솔테크 서류 다 받았어', true)
  const tGuess = dt('한솔테크 서류 받았어')
  check("D-798 '서류 다 받았어' = 부탁해 둔 서류 전부(서류함의 다른 칸은 건드리지 않음) · 이름 없이 '서류 받았어' 는 부탁한 서류를 보여 주고 고르게(guessed) · 부탁한 것이 없으면 0", tAll.targets.length === 3 && tAll.targets.every((t) => !!t.req) && !tAll.guessed && tGuess.targets.length === 3 && tGuess.guessed && docTargets({ spoken: '한솔테크 서류 다 받았어', all: true }, rec, T).targets.length === 0 && docTargets({ spoken: '한솔테크 서류 받았어', all: false }, rec, T).targets.length === 0, { all: tAll.targets.length, guess: tGuess.guessed })
  const afterBiz = applyDocTargets(asked, tBiz.targets, T, withDoc)
  const afterReg = applyDocTargets(asked, tReg.targets, T, withDoc)
  const prog = (r: typeof asked) => requestProgress(r, openRequests(r)[0], T)
  check("D-798 적기 = 그 화면과 같은 기록 — 부탁한 줄은 [받았어요](요청 진행 1/3) · 칸은 받음 체크(활동 기록 한 줄) · 되돌리면 그 표시만 거꾸로 · 이미 받은 서류를 또 말하면 '이미 받음'", prog(afterBiz).got === 1 && prog(revertDocTargets(afterBiz, tBiz.targets, withDoc)).got === 0 && afterReg.documents.corporateRegistry.received === true && afterReg.activity[0].kind === 'document' && revertDocTargets(afterReg, tReg.targets, withDoc).documents.corporateRegistry.received === false && docTargets({ spoken: '한솔테크 등기부등본 받았어', all: false }, afterReg, T).already.join() === '법인등기부등본' && docTargets({ spoken: '한솔테크 사업자등록증 받았어', all: false }, afterBiz, T).already.join() === '사업자등록증 사본', { got: prog(afterBiz).got, already: docTargets({ spoken: '한솔테크 등기부등본 받았어', all: false }, afterReg, T).already })
  const dCmd = docTick('한솔테크 사업자등록증 받았어', cs)!
  const dAsk1 = docAskResult(dCmd, asked, tBiz.targets)
  const dAskN = docAskResult(docTick('한솔테크 서류 다 받았어', cs)!, asked, tAll.targets)
  const dDone = docDoneResult(afterBiz, tBiz.targets, dCmd.heard, T)
  const dDoneAll = docDoneResult(applyDocTargets(asked, tAll.targets, T, withDoc), tAll.targets, 'h', T)
  check("D-798 결과 한 장 — 하나면 [받음으로 표시] · 여럿이면 [n가지 모두 받음] + 하나씩 · 적은 뒤 남은 부탁 서류 · 다 받았으면 '받았다고 알리기' 안내 + [보낼 안내 판 열기] · 못 찾으면(분명히 시킨 말) 서류함으로", dAsk1.actions?.length === 1 && dAsk1.actions[0].id === 'doc:0' && dAsk1.actions[0].label === '받음으로 표시' && /3일째/.test(dAsk1.rows[0].value) && dAskN.actions?.[0].id === DOC_ALL_ACTION && dAskN.actions[0].label === '3가지 모두 받음' && dAskN.actions.length === 4 && dDone.title === '한솔테크(주) 사업자등록증 사본 — 받음으로 표시했어요' && /아직 2가지/.test(dDone.rows[1].value) && dDoneAll.title === '한솔테크(주) 서류 3가지 — 받음으로 표시했어요' && dDoneAll.rows.at(-1)?.value === '다 받았어요' && dDoneAll.links.some((l) => l.path === '/?notices=1') && docNoneResult(dCmd, rec).ok === false && docAlreadyResult(dCmd, rec, ['법인등기부등본']).title.includes('이미 받음'), { ask1: dAsk1.actions, askN: dAskN.actions, done: dDone.rows })
  check("D-797 · D-798 다른 대화창 — '보냈어 · 받았어' 는 그 대화창이 그대로 답하고, 분명히 시킨 말만 AI 비서로(보고 있는 업체는 이름을 붙여)", commandHandoff('한솔테크 미팅 안내 보냈어', T, { allowAssistant: true, clients: cs }) === null && commandHandoff('한솔테크 사업자등록증 받았어', T, { allowAssistant: true, clients: cs }) === null && /assistant\?ask=/.test(commandHandoff('한솔테크 미팅 안내 보낸 걸로 해 줘', T, { allowAssistant: true, clients: cs })?.path ?? '') && decodeURIComponent(commandHandoff('사업자등록증 받음으로 해 줘', T, { allowAssistant: true, clients: cs, focusClientId: 'c3' })?.path.split('?ask=')[1] ?? '') === '한솔테크(주) 사업자등록증 받음으로 해 줘')
}

// 31. D-799 말로 여는 화면 넓히기 — 여는 말은 콘텐츠 초안이 아니다 · 홈으로 · '(으)로 가 줘'
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs })
    return !p ? 'null' : p.kind === 'open' ? `open:${p.path}` : p.kind
  }
  check("D-799 화면을 열라는 말은 콘텐츠 초안으로 받지 않는다('스레드 열어 줘' · '릴스 화면 열어 줘' · '내 콘텐츠 보여 줘' → 화면 찾기로) · 만들어 달라는 말은 그대로 콘텐츠", pk('스레드 열어 줘') === 'null' && pk('릴스 화면 열어 줘') === 'null' && pk('내 콘텐츠 보여 줘') === 'null' && pk('블로그 열어 줘') === 'null' && pk('스레드 글 써 줘 주제는 가지급금') === 'content' && pk('릴스 3개 뽑아 줘') === 'content' && pk('오늘 콘텐츠 3개 뽑아 줘') === 'content' && pk('스레드 글 하나 보여 줘') === 'content', [pk('스레드 열어 줘'), pk('릴스 화면 열어 줘'), pk('내 콘텐츠 보여 줘'), pk('스레드 글 써 줘 주제는 가지급금'), pk('릴스 3개 뽑아 줘'), pk('스레드 글 하나 보여 줘')])
  check("D-799 '홈으로 가 줘' · '첫 화면 열어 줘' → 오늘(한 글자라 화면 찾기가 못 잡는다) · 다른 말에 섞인 '홈' 은 아님 / '남의 인기 영상 열어 줘' 는 뜨는 주제 화면이 아니라 화면 찾기로", pk('홈으로 가 줘') === 'open:/' && pk('홈 열어 줘') === 'open:/' && pk('첫 화면으로 돌아가 줘') === 'open:/' && pk('홈페이지 열어 줘') === 'null' && pk('홈택스 서류 뭐야') === 'null' && pk('남의 인기 영상 열어 줘') === 'null' && pk('이번 주 뜨는 주제 뭐야') === 'open:/marketing/youtube', [pk('홈으로 가 줘'), pk('홈 열어 줘'), pk('첫 화면으로 돌아가 줘'), pk('홈페이지 열어 줘'), pk('남의 인기 영상 열어 줘')])
  check("D-799 '○○로 가 줘 · ○○으로 이동' — 가자는 말 앞의 '(으)로' 는 화면 이름이 아니다 · 여는 말이 아니면 그대로", commandSubject('스레드로 가 줘') === '스레드' && commandSubject('일정으로 이동') === '일정' && commandSubject('고객 관리로 가자') === '고객 관리' && commandSubject('상담신청함 열어 줘') === '상담신청함' && commandSubject('서류 열어 줘') === '서류', [commandSubject('스레드로 가 줘'), commandSubject('일정으로 이동'), commandSubject('고객 관리로 가자')])
  {
    const hits = [
      { key: 'help', kind: 'screen' as const, label: '사용법 안내', sublabel: '', path: '/guide' },
      { key: 'fn-search', kind: 'function' as const, label: '찾기', sublabel: '', path: '/guide?m=fn-search' },
      { key: 'extra:/me', kind: 'screen' as const, label: '내 정보', sublabel: '', path: '/me' },
    ]
    const search = (q: string) => hits.filter((h) => h.label.replace(/\s/g, '').includes(q.replace(/\s/g, '')))
    const ho = (q: string) => commandHandoff(q, T, { allowAssistant: true, clients: cs, search })
    check("D-799 다른 대화창 — '사용법 안내 열어 줘' 는 그 화면으로(기능 안내 글 주소만 뺀다) · '내 정보 열어 줘' · 딸린 화면은 '뭐 하는 곳이야' 안내 한 장의 대상이 아님", ho('사용법 안내 열어 줘')?.path === '/guide' && ho('내 정보 열어 줘')?.path === '/me' && ho('찾기 열어 줘') === null && ho('내 정보는 뭐 하는 곳이야') === null, [ho('사용법 안내 열어 줘')?.path, ho('내 정보 열어 줘')?.path, ho('찾기 열어 줘'), ho('내 정보는 뭐 하는 곳이야')])
  }
}

// 32. D-800 말로 회사 숫자 고치기 · D-801 하루 돌아보기 · D-802 화면 손짓 · D-803 말투 넓히기
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs })
    if (!p) return 'null'
    if (p.kind === 'client-edit') return `edit:${p.cmd.field}:${p.cmd.fact?.key ?? ''}=${p.cmd.fact?.value ?? p.cmd.value}@${p.cmd.fact?.asOf ?? ''}`
    if (p.kind === 'money-write') return `money-write:${p.cmd.kind}:${p.cmd.name}:${p.cmd.amount}:${p.cmd.ask ? 'ask' : 'do'}`
    if (p.kind === 'nav') return `nav:${p.cmd.act}`
    if (p.kind === 'week') return `week:${p.ask.dayBack ?? ''}`
    if (p.kind === 'open') return `open:${p.path}`
    if (p.kind === 'client') return `client:${p.ask.kind}:${p.ask.kind === 'info' ? p.ask.fields.join('+') : ''}`
    return p.kind
  }
  // D-800
  check("D-800 '○○ 매출 30억으로 적어 줘' 는 내 장부에 들어온 돈 30억이 아니다 — 그 회사의 매출(회사 숫자 고치기) · 영업이익도 · 내 매출('강의료 50만 원 매출로' · '○○ 컨설팅 매출 300만 원')은 그대로 장부로", pk('한솔테크 매출 30억으로 적어 줘') === 'edit:fact:revenue=3000000000@' && pk('한솔테크 작년 매출 30억으로 바꿔 줘') === 'edit:fact:revenue=3000000000@2025' && pk('한솔테크 영업이익 3억으로 고쳐 줘').startsWith('edit:fact:operatingProfit=300000000') && pk('강의료 50만 원 매출로 적어 줘') === 'money-write:income:강의료:500000:do' && pk('한솔테크 컨설팅 매출 300만 원 적어 줘') === 'money-write:income:한솔테크 컨설팅:3000000:do', [pk('한솔테크 매출 30억으로 적어 줘'), pk('한솔테크 영업이익 3억으로 고쳐 줘'), pk('한솔테크 컨설팅 매출 300만 원 적어 줘')])
  check("D-800 들은 말 · 숫자 둘 · 묻는 말은 고치기가 아니다(상담 메모 카드 · 업체 한 줄이 받는다) — 그리고 어느 것도 내 장부로 가지 않는다", pk('한솔테크 작년 매출 30억이래 적어 줘') === 'null' && pk('한솔테크 작년 매출 52억이고 직원 18명이래') === 'null' && pk('한솔테크 매출 30억 영업이익 3억으로 바꿔 줘') === 'null' && pk('한솔테크 매출 얼마야') === 'client:info:revenue' && pk('한솔테크 직원 수 15명으로 바꿔 줘') === 'edit:employeeCount:=15명@', [pk('한솔테크 작년 매출 30억이래 적어 줘'), pk('한솔테크 매출 30억 영업이익 3억으로 바꿔 줘'), pk('한솔테크 직원 수 15명으로 바꿔 줘')])
  {
    const base = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', contactPhone: '010-2345-6789' } as never)
    const had = withFactValue(base, 'revenue', '5200000000', { source: 'cretop', status: 'confirmed', asOf: '2024', now: '2026-11-01T00:00:00Z' })
    const cmd = clientEditCommand('한솔테크 작년 매출 30억으로 바꿔 줘', cs, {}, T)!
    const o = editOutcome(cmd, had, '2026-12-09T01:00:00Z')
    const fresh = editOutcome(cmd, base, '2026-12-09T01:00:00Z')
    const same = o.type === 'write' ? editOutcome(cmd, o.next, '2026-12-09T02:00:00Z') : null
    const back = o.type === 'write' ? o.revert({ ...o.next, notes: 'x' }) : null
    const freshBack = fresh.type === 'write' ? fresh.revert(fresh.next) : null
    check('D-800 고치기 — 사실 창고에 상담 메모 출처 · 해 · 활동 기록 한 줄 · 전에/지금 두 줄 · 같은 값이면 저장 없이', o.type === 'write' && readFact(o.next, 'revenue')?.value === '3000000000' && readFact(o.next, 'revenue')?.source === 'meeting' && readFact(o.next, 'revenue')?.asOf === '2025' && o.next.activity[0].kind === 'profile' && o.result.title === '한솔테크(주) 매출을 바꿨어요' && /52억/.test(o.result.rows[0].value) && /30억.*2025.*상담 메모/.test(o.result.rows[1].value) && same?.type === 'info' && /이미 그렇게/.test(same.result.title), o.type === 'write' ? { title: o.result.title, rows: o.result.rows } : o)
    check('D-800 되돌리기 — 그 칸의 값 · 출처 · 확인 상태가 고치기 전 그대로(그 사이 고친 다른 칸은 그대로) · 비어 있던 칸은 다시 비움', back !== null && readFact(back, 'revenue')?.value === '5200000000' && readFact(back, 'revenue')?.source === 'cretop' && readFact(back, 'revenue')?.status === 'confirmed' && readFact(back, 'revenue')?.asOf === '2024' && back.notes === 'x' && back.contactPhone === '010-2345-6789' && fresh.type === 'write' && /비어 있었어요/.test(fresh.result.rows[0].value) && freshBack !== null && readFact(freshBack, 'revenue')?.status === 'missing' && !freshBack.factMeta?.revenue, back ? readFact(back, 'revenue') : null)
  }
  {
    const fk = (q: string) => { const p = planCommand(normalizeSpoken(q), { today: T, clients: cs, focusClientId: 'c3' }); return !p ? 'null' : p.kind === 'client-edit' ? `edit:${p.cmd.clientId}:${p.cmd.fact?.key ?? p.cmd.field}` : p.kind }
    check("D-800 골라 둔 업체가 있으면 이름 없이 '매출 30억으로 적어 줘' 도 그 회사 숫자(내 장부 아님) · 업체와 상관없는 돈 말('주유비 6만 원 비용으로 적어 줘' · '강의료 50만 원 매출로 적어 줘')은 그대로 장부", fk('매출 30억으로 적어 줘') === 'edit:c3:revenue' && fk('영업이익 3억으로 바꿔 줘') === 'edit:c3:operatingProfit' && fk('주유비 6만 원 비용으로 적어 줘') === 'money-write' && fk('강의료 50만 원 매출로 적어 줘') === 'money-write' && fk('이번 달 매출 얼마야') === 'money', [fk('매출 30억으로 적어 줘'), fk('영업이익 3억으로 바꿔 줘'), fk('강의료 50만 원 매출로 적어 줘'), fk('이번 달 매출 얼마야')])
  }
  // D-801
  check("D-801 하루 돌아보기 — '오늘 뭐 했지' · '어제 뭐 했어'(할 일 끝내기가 아니다) · '그저께 한 일 알려 줘' / 할 일 끝내기 · 적으라는 말 · 브리핑 · 돈 · 업체 이름이 있는 말은 그대로", pk('오늘 뭐 했지') === 'week:0' && pk('어제 뭐 했어') === 'week:1' && pk('어제 한 일 알려 줘') === 'week:1' && pk('그저께 한 일 알려 줘') === 'week:2' && pk('오늘 한 일 정리해 줘') === 'week:0' && pk('이번 주 뭐 했지') === 'week:' && pk('오늘 할 일 다 했어') === 'todo-edit' && pk('오늘 통화 기록해 줘') === 'memo' && pk('오늘 뭐 있어') === 'brief' && pk('어제 택시비 2만 원 썼어') === 'money-write:expense:택시비:20000:ask' && pk('한솔테크 어제 뭐 했어') === 'history', [pk('오늘 뭐 했지'), pk('어제 뭐 했어'), pk('그저께 한 일 알려 줘'), pk('오늘 할 일 다 했어'), pk('한솔테크 어제 뭐 했어')])
  {
    const wj = (id: string, entryType: JournalEntry['entryType'], content: string, entryDate: string, extra: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, userId: null, entryType, entryDate, content, clientId: null, serviceKey: null, dueDate: null, completed: false, completedAt: null, pinned: false, createdAt: `${entryDate}T01:00:00Z`, updatedAt: `${entryDate}T01:00:00Z`, ...extra }) as JournalEntry
    const journal = [wj('d1', 'note', '오늘 메모', '2026-12-09'), wj('d2', 'note', '어제 통화 메모', '2026-12-08', { clientId: 'c3' }), wj('d3', 'follow_up', '견적서 보내기', '2026-12-01', { completed: true, completedAt: '2026-12-08T03:00:00Z' }), wj('d4', 'note', '지난주 메모', '2026-12-03'), wj('d5', 'follow_up', '헬스장', '2026-12-08', { serviceKey: 'personal' as never, completed: true, completedAt: '2026-12-08T10:00:00Z' })]
    const person = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)' } as never)
    const y = runWeekAsk(weekAsk('어제 뭐 했어')!, journal, [person], T)
    const t = runWeekAsk(weekAsk('오늘 뭐 했지')!, journal, [person], T)
    const none = runWeekAsk(weekAsk('그저께 뭐 했지')!, journal, [person], T)
    check("D-801 하루 한 장 — 그 하루의 업무 일기 + 그날 끝낸 할 일만(다른 날 · 개인 일정은 뺌) · 한 주 기록과 같은 함수 · 없으면 '아직 없어요' · 결과 한 장으로 끝(AI 로 안 이어짐)", y.ok && y.rows.length === 2 && /^어제 기록 2건 — 끝낸 할 일 1건 · 업체 1곳/.test(y.title) && y.rows.every((r) => r.label.startsWith('12/8')) && t.rows.length === 1 && t.rows[0].value === '오늘 메모' && /12\/9 하루/.test((t.notes ?? []).join(' ')) && none.rows.length === 0 && /그저께 남긴 기록이 아직 없어요/.test(none.title) && cardOnly(planCommand('어제 뭐 했어', { today: T, clients: cs })) && !cardOnly(planCommand('이번 주 한 일 정리해 줘', { today: T, clients: cs })), { y: y.title, t: t.title, none: none.title })
  }
  // D-802
  check("D-802 화면 손짓 — 뒤로 · 앞으로 · 새로 고침 · 인쇄 · 맨 위 · 맨 아래(그 말뿐일 때만 · 군말 '좀' 은 괜찮다)", pk('뒤로 가 줘') === 'nav:back' && pk('이전 화면으로 가 줘') === 'nav:back' && pk('좀 뒤로 가 줘') === 'nav:back' && pk('앞으로 가 줘') === 'nav:forward' && pk('새로 고침 해 줘') === 'nav:reload' && pk('새로고침') === 'nav:reload' && pk('인쇄해 줘') === 'nav:print' && pk('이 화면 인쇄해 줘') === 'nav:print' && pk('맨 위로') === 'nav:top' && pk('맨 위로 가 줘') === 'nav:top' && pk('맨 아래로 내려 줘') === 'nav:bottom', [pk('뒤로 가 줘'), pk('좀 뒤로 가 줘'), pk('새로고침'), pk('맨 위로'), pk('맨 아래로 내려 줘')])
  check("D-802 다른 낱말이 섞인 말은 손짓이 아니다 — '○○ 진단서 인쇄해 줘'(그 진단서를 연다) · '앞으로 할 일 뭐야' · '뒤로 미뤄 줘' · '맨 위에 있는 할 일 끝냈어' · '새로 고침이 안 돼'", pk('한솔테크 진단서 인쇄해 줘') === 'open:/ops/clients/c3?tab=smart&diag=1' && pk('앞으로 할 일 뭐야') === 'schedule' && navCommand('뒤로 미뤄 줘') === null && navCommand('맨 위에 있는 할 일 끝냈어') === null && navCommand('새로 고침이 안 돼') === null && navCommand('뒤로')?.act === 'back' && navCommand('앞으로') === null && navCommand('인쇄') === null, [pk('한솔테크 진단서 인쇄해 줘'), pk('앞으로 할 일 뭐야'), navCommand('맨 위에 있는 할 일 끝냈어')])
  {
    const h = commandHandoff('뒤로 가 줘', T, { allowAssistant: false, clients: cs, basic: true })
    check('D-802 다른 대화창(오른쪽 판 · 모듈 대화창 · 찾기) — 손짓은 그 자리에서(AI 비서로 넘기지 않음 · 고객 계정 · AI 가 꺼져 있어도) · 오늘 대화창 · AI 비서는 quick 갈래', h?.nav === 'back' && h.path === '' && /돌아갔어요/.test(h.toast) && commandHandoff('맨 위로', T, { allowAssistant: true, clients: cs })?.nav === 'top' && !runnable(planCommand('뒤로 가 줘', { today: T, clients: cs })), h)
  }
  // D-804
  check("D-804 하지 말라는 말은 하지 않는다 — '○○ 2차 미팅으로 옮기지 마'(영업 단계 그대로) · '보류로 하지 마' · '끝내지 마' · '미루지 마' · '적지 마' · '바꾸지 마' · '가지 마' · '취소하지 마'", pk('한솔테크 2차 미팅으로 옮기지 마') === 'null' && pk('한솔테크 보류로 하지 마') === 'null' && pk('세무사 통화 끝내지 마') === 'null' && pk('잔금 청구 내일로 미루지 마') === 'null' && pk('주유비 6만 원 비용으로 적지 마') === 'null' && pk('한솔테크 직원 수 15명으로 바꾸지 마') === 'null' && pk('한솔테크 매출 30억으로 적지 마') === 'null' && pk('뒤로 가지 마') === 'null' && pk('방금 거 취소하지 마') === 'null' && pk('한솔테크 2차 미팅으로 옮겨 줘') === 'stage', [pk('한솔테크 2차 미팅으로 옮기지 마'), pk('세무사 통화 끝내지 마'), pk('잔금 청구 내일로 미루지 마'), pk('한솔테크 2차 미팅으로 옮겨 줘')])
  check("D-804 안 했다는 말은 끝낸 것이 아니다 — '세무사 통화 안 끝났어 · 아직 안 했어 · 못 했어 · 못했어 · 끝내지 않았어' · '오늘 할 일 다 못 했어'(전부 끝내지 않는다) · '○○ 미팅 안내 안 보냈어' · '주유비 6만 원 안 썼어'", pk('세무사 통화 안 끝났어') === 'null' && pk('세무사 통화 아직 안 했어') === 'null' && pk('세무사 통화 못 했어') === 'null' && pk('세무사 통화 못했어') === 'null' && pk('세무사 통화 끝내지 않았어') === 'null' && pk('오늘 할 일 다 못 했어') === 'null' && pk('한솔테크 미팅 안내 안 보냈어') === 'null' && pk('한솔테크 미팅 안 끝났어') === 'null' && pk('주유비 6만 원 안 썼어') === 'null' && pk('강의료 50만 원 안 들어왔어') === 'null', [pk('세무사 통화 안 끝났어'), pk('오늘 할 일 다 못 했어'), pk('한솔테크 미팅 안내 안 보냈어'), pk('주유비 6만 원 안 썼어')])
  check("D-804 부정이 아닌 말은 그대로 — '안내'(○○ 미팅 안내 보냈어) · 꾸미는 말(못 한 할 일 다 오늘로 · 안 끝난 할 일 내일로) · '편지 마무리했어' · 내용에 들어 있는 부정(…하지 말라고 메모해 줘 · …하지 말기 일정에 넣어 줘) · 끝났어 · 썼어", pk('한솔테크 미팅 안내 보냈어') === 'sent-tick' && pk('못 한 할 일 다 오늘로 옮겨 줘') === 'todo-edit' && pk('안 끝난 할 일 내일로 미뤄 줘') === 'todo-edit' && pk('편지 마무리했어') === 'todo-edit' && pk('한솔테크 연락하지 말라고 메모해 줘') === 'memo' && pk('내일 한솔테크 전화하지 말기 일정에 넣어 줘') === 'todo' && pk('세무사 통화 끝났어') === 'todo-edit' && pk('어제 택시비 2만 원 썼어') === 'money-write:expense:택시비:20000:ask' && negated('미팅 안내 문자 보냈어') === false && negated('아직 안 했어') === true && forbids('옮기지 마') === true && forbids('편지 마무리') === false, [pk('한솔테크 미팅 안내 보냈어'), pk('못 한 할 일 다 오늘로 옮겨 줘'), pk('편지 마무리했어'), pk('한솔테크 연락하지 말라고 메모해 줘')])
  // D-805
  {
    const st = (q: string) => { const p = planCommand(normalizeSpoken(q), { today: T, clients: cs }); return p?.kind === 'setting' ? `${p.cmd.key}=${p.cmd.value}` : p ? p.kind : 'null' }
    check("D-805 읽는 중에 짧게 끄기 — '그만 읽어' · '읽지 마' · '소리 꺼 줘' · '조용히 해 줘' → 답 소리 끔 · '소리 켜 줘' → 켬 / 다른 말에 섞이면 아님 · 내용 없는 '○○ 메모해 줘' 는 메모가 아님 · '새 업체 등록하지 마' 는 등록 창을 열지 않음", st('그만 읽어') === 'speak=off' && st('읽지 마') === 'speak=off' && st('소리 꺼 줘') === 'speak=off' && st('조용히 해 줘') === 'speak=off' && st('소리 켜 줘') === 'speak=on' && st('답은 소리로 읽어 줘') === 'speak=on' && st('이 글 그만 읽어도 될까') === 'null' && st('한솔테크 메모해 줘') === 'null' && st('한솔테크 메모해 줘 대표님이 내년에 공장 옮긴대') === 'memo' && st('새 업체 등록하지 마') === 'null' && st('새 업체 미래상사 등록해 줘') === 'open' && st('뭐 할 수 있어') === 'help' && st('넌 뭐 할 수 있어?') === 'help' && st('한솔테크 뭐 할 수 있어') !== 'help' && st('작업판 열어 줘') === 'now', [st('그만 읽어'), st('읽지 마'), st('소리 꺼 줘'), st('한솔테크 메모해 줘'), st('새 업체 등록하지 마')])
  }
  // D-806
  {
    const td = (q: string) => (todoCommand(q, T, cs) ?? []).map((i) => `${i.date}|${i.content}`).join(' / ')
    check("D-806 시킨 말이 아닌 것은 할 일로 넣지 않는다 — 이미 했다는 말(할 일 추가했어 · 일정에 넣어 놨어) · 해도 되냐 · 해야 하나 · 하는 법 · 넣지 마", pk('할 일 추가했어') !== 'todo' && pk('내일 미팅 일정에 넣어 놨어') !== 'todo' && pk('내일 미팅 일정에 넣어도 돼') !== 'todo' && pk('내일 미팅 일정에 넣어야 하나') !== 'todo' && pk('할 일 추가하는 법') !== 'todo' && pk('내일 미팅 일정에 넣지 마') !== 'todo' && pk('내일 미팅 일정에 넣지 말고 메모만 해 줘') !== 'todo', [pk('할 일 추가했어'), pk('내일 미팅 일정에 넣어 놨어'), pk('내일 미팅 일정에 넣어도 돼'), pk('할 일 추가하는 법')])
    check("D-806 시킨 말은 그대로 · 부탁하는 말투도 내용이 깨끗하게 — '넣어 줘' · '넣어 둬' · '넣어 줄래' · '넣어 줄 수 있어' · '넣어 주면 좋겠어'(한 줄) · 내용에 든 부정('…하지 말기')은 그대로", td('내일 미팅 일정에 넣어 줘') === '2026-12-10|미팅' && td('내일 미팅 일정에 넣어 둬') === '2026-12-10|미팅' && td('내일 미팅 일정에 넣어 줄래') === '2026-12-10|미팅' && td('내일 미팅 일정에 넣어 줄 수 있어') === '2026-12-10|미팅' && td('내일 미팅 일정에 넣어 주면 좋겠어') === '2026-12-10|미팅' && /전화하지 말기/.test(td('내일 한솔테크 전화하지 말기 일정에 넣어 줘')), [td('내일 미팅 일정에 넣어 줄래'), td('내일 미팅 일정에 넣어 줄 수 있어'), td('내일 미팅 일정에 넣어 주면 좋겠어'), td('내일 한솔테크 전화하지 말기 일정에 넣어 줘')])
    check("D-806 콘텐츠 — '뽑지 마' · 이미 했다는 말('콘텐츠 3개 뽑았어' · '릴스 대본 만들었어')은 뽑지 않는다 · 시킨 말은 그대로", pk('오늘 콘텐츠 뽑지 마') !== 'content' && pk('콘텐츠 3개 뽑았어') !== 'content' && pk('릴스 대본 만들었어') !== 'content' && pk('오늘 콘텐츠 3개 뽑아 줘') === 'content' && pk('가지급금 주제로 릴스 대본 써 줘') === 'content', [pk('오늘 콘텐츠 뽑지 마'), pk('콘텐츠 3개 뽑았어'), pk('릴스 대본 만들었어')])
  }
  // D-807
  {
    const sk = (q: string) => { const p = planCommand(normalizeSpoken(q), { today: T, clients: cs }); return !p ? 'null' : p.kind === 'fee' || p.kind === 'doc-tick' || p.kind === 'sent-tick' ? `${p.kind}:${p.cmd.sure ? 'sure' : 'ask'}` : p.kind }
    check("D-807 해도 되냐 · 해야 한다는 말은 바로 하지 않는다 — 영업 단계 · 업체 정보 · 회사 숫자 · 할 일 끝내기 · 돈 적기는 받지 않고(대화로), 수금 · 서류 · 보냈어요는 한 번 누르는 판으로", sk('한솔테크 2차 미팅으로 옮겨도 돼') === 'null' && sk('한솔테크 2차 미팅으로 옮겨야 해') === 'null' && sk('한솔테크 전화번호 010-1111-2222로 바꿔도 돼') !== 'client-edit' && sk('한솔테크 전화번호 010-1111-2222로 바꿔야 해') !== 'client-edit' && sk('한솔테크 매출 30억으로 적어도 돼') !== 'client-edit' && sk('세무사 통화 완료해도 돼') === 'null' && sk('세무사 통화 완료해야 해') === 'null' && sk('주유비 6만 원 비용으로 적어도 돼') === 'null' && sk('주유비 6만 원 비용으로 적어야 해') === 'null' && sk('한솔테크 계약금 입금 처리해도 돼') === 'fee:ask' && sk('한솔테크 계약금 입금 처리해야 해') === 'fee:ask' && sk('한솔테크 사업자등록증 받은 걸로 해도 돼') === 'doc-tick:ask' && sk('한솔테크 미팅 안내 보낸 걸로 해도 돼') === 'sent-tick:ask', [sk('한솔테크 2차 미팅으로 옮겨도 돼'), sk('한솔테크 전화번호 010-1111-2222로 바꿔도 돼'), sk('세무사 통화 완료해도 돼'), sk('주유비 6만 원 비용으로 적어도 돼'), sk('한솔테크 계약금 입금 처리해도 돼'), sk('한솔테크 사업자등록증 받은 걸로 해도 돼')])
    check("D-807 분명히 시킨 말은 그대로 바로 — '옮겨 줘' · '바꿔 줘' · '완료해 줘' · '적어 줘' · '입금 처리해 줘' · '받은 걸로 해 줘' / 말 끝이 아닌 '…도 돼' 는 상관없음", sk('한솔테크 2차 미팅으로 옮겨 줘') === 'stage' && sk('한솔테크 전화번호 010-1111-2222로 바꿔 줘') === 'client-edit' && sk('세무사 통화 완료해 줘') === 'todo-edit' && sk('주유비 6만 원 비용으로 적어 줘') === 'money-write' && sk('한솔테크 계약금 입금 처리해 줘') === 'fee:sure' && sk('한솔테크 사업자등록증 받은 걸로 해 줘') === 'doc-tick:sure' && askish('옮겨도 돼?') && askish('바꿔야 하나') && !askish('와도 돼서 내일로 미뤄 줘') && !askish('옮겨 줘'), [sk('한솔테크 계약금 입금 처리해 줘'), sk('한솔테크 사업자등록증 받은 걸로 해 줘'), sk('세무사 통화 완료해 줘')])
  }
  // D-808 · D-809
  {
    const sk = (q: string) => { const p = planCommand(normalizeSpoken(q), { today: T, clients: cs }); return !p ? 'null' : p.kind === 'stage' ? `stage:${p.cmd.clientId}:${p.cmd.stage}` : p.kind === 'inbox' ? `inbox:${p.ask.what}` : p.kind }
    check("D-808 '○○ 계약했어 · 오늘 계약했어요 · 계약 따냈어' → 계약 완료(창을 연다) / 들은 말 · 앞일 · 부정 · 묻는 말 · 계약서 · 계약금 · 재계약은 아님", sk('한솔테크 계약했어') === 'stage:c3:contracted' && sk('한솔테크 오늘 계약했어요') === 'stage:c3:contracted' && sk('한솔테크랑 계약 따냈어') === 'stage:c3:contracted' && sk('한솔테크 계약 됐어') === 'stage:c3:contracted' && sk('한솔테크 계약했대') !== 'stage:c3:contracted' && sk('한솔테크 계약하기로 했어') !== 'stage:c3:contracted' && sk('한솔테크 계약 안 했어') === 'null' && sk('한솔테크 계약했어?') !== 'stage:c3:contracted' && sk('한솔테크 계약서 보냈어') !== 'stage:c3:contracted' && sk('한솔테크 계약금 받았어').startsWith('fee') && sk('한솔테크 재계약했어') !== 'stage:c3:contracted' && sk('한솔테크 언제 계약했어') === 'client' && !sk('계약했어').startsWith('stage'), [sk('한솔테크 계약했어'), sk('한솔테크 오늘 계약했어요'), sk('한솔테크 계약했대'), sk('한솔테크 계약서 보냈어'), sk('한솔테크 재계약했어')])
    {
      const lead = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'waiting' } as never)
      const o = stageOutcome(stageCommand('한솔테크 계약했어', cs)!, lead)
      check('D-808 계약 전 업체 → 저장하지 않고 영업 보드의 계약 완료 창으로(금액 · 받을 돈은 사람이 확인)', o.type === 'go' && o.path === '/sales/board?close=c3' && /계약 완료 창/.test(o.toast), o.type === 'go' ? o.path : o.type)
    }
    check("D-809 '알림 뭐 있어 · 알림 읽어 줘 · 새 알림 있어 · 알림 몇 개야' → 지금 챙길 알림 / 켜고 끄는 말 · 안 온다는 말 · 업체 이름이 있는 말은 아님", sk('알림 뭐 있어') === 'inbox:alerts' && sk('알림 읽어 줘') === 'inbox:alerts' && sk('새 알림 있어') === 'inbox:alerts' && sk('알림 몇 개야') === 'inbox:alerts' && sk('알림 보여 줘') === 'inbox:alerts' && sk('알림 꺼 줘') !== 'inbox:alerts' && sk('알림이 안 와') !== 'inbox:alerts' && sk('알림 어떻게 켜') !== 'inbox:alerts' && sk('한솔테크 알림 뭐 있어') !== 'inbox:alerts' && sk('새 상담 신청 있어') === 'inbox:leads', [sk('알림 뭐 있어'), sk('알림 읽어 줘'), sk('알림 꺼 줘'), sk('한솔테크 알림 뭐 있어')])
    {
      const none = alertsResult({ critical: [], hello: 0, uploads: 0, jobs: [] })
      const some = alertsResult({ critical: Array.from({ length: 7 }, (_, i) => ({ clientName: `업체${i + 1}`, title: `업무 마감 지남 ${i + 1}` })), hello: 2, uploads: 3, jobs: [{ label: '콘텐츠 뽑기', state: 'done' }] })
      check("D-809 알림 한 장 — 종과 같은 셈(급한 경고 수 + 상담 신청 1 + 올린 서류 1 + 끝난 작업) · 머리 글에는 수만(업체 이름 0) · 끝난 작업 → 상담 신청 → 올린 서류 → 급한 경고 5줄 + '그 밖에' · 없으면 없다고 · AI 로 안 넘김", none.rows.length === 0 && /없어요/.test(none.title) && some.title === '지금 챙길 것 10건 — 급한 경고 7건' && !/업체\d/.test(some.title) && some.rows.length === 8 && some.rows[0].label === '끝난 작업' && some.rows[1].value === '2건 — 첫 인사 전' && some.rows[2].value === '3개 — 서류함에 넣기 전' && some.rows[3].label === '업체1' && (some.notes ?? []).some((n) => /그 밖에 급한 경고 2건/.test(n)) && some.aiText === '' && some.links[0].path === '/?notices=1' && cardOnly(planCommand('알림 뭐 있어', { today: T, clients: cs })), { title: some.title, rows: some.rows.length })
    }
  }
  // D-810 ~ D-813
  {
    const sk = (q: string) => {
      const p = planCommand(normalizeSpoken(q), { today: T, clients: cs })
      if (!p) return 'null'
      if (p.kind === 'setting') return `setting:${p.cmd.key}:${'value' in p.cmd ? p.cmd.value : p.cmd.what}`
      if (p.kind === 'schedule') return `schedule:${p.query.lateOnly ? 'late' : p.query.clientId ? `client:${p.query.clientId}` : p.query.label}`
      if (p.kind === 'client') return `client:${p.ask.kind}:${p.ask.kind === 'info' ? p.ask.fields.join('+') : ''}`
      if (p.kind === 'open') return `open:${p.path}`
      return p.kind
    }
    check("D-810 테마 말 — 이름 · 색 말로 아홉 가지 · '바꿔 줘' 는 다음 것 · '원래대로' 는 기본 / 콘텐츠 '테마' 는 아님 · 어두운 화면은 없다고 안내", sk('테마 초록으로 바꿔 줘') === 'setting:theme:emerald-gold' && sk('테마 남색으로') === 'setting:theme:navy-blue' && sk('테마 네이비 골드로 바꿔 줘') === 'setting:theme:navy-gold' && sk('화면 색 보라로 바꿔 줘') === 'setting:theme:plum-indigo' && sk('테마 와인색으로 해 줘') === 'setting:theme:burgundy' && sk('테마 청록으로 바꿔 줘') === 'setting:theme:deep-teal' && sk('테마 회색으로 바꿔 줘') === 'setting:theme:steel' && sk('테마 숲색으로 바꿔 줘') === 'setting:theme:forest-sage' && sk('테마 원래대로') === 'setting:theme:onyx-gold' && sk('테마 바꿔 줘') === 'setting:theme:next' && sk('이번 주 콘텐츠 테마 바꿔 줘') !== 'setting:theme:next' && sk('테마 뭐 있어') === 'null' && sk('다크 모드로 바꿔 줘') === 'setting:none:dark' && sk('화면 어둡게 해 줘') === 'setting:none:dark' && sk('테마 어둡게 바꿔 줘') === 'setting:none:dark', [sk('테마 초록으로 바꿔 줘'), sk('테마 네이비 골드로 바꿔 줘'), sk('테마 바꿔 줘'), sk('이번 주 콘텐츠 테마 바꿔 줘'), sk('테마 어둡게 바꿔 줘')])
    check("D-810 보기 설정 말 — 본문 폭 넓게 · 좁게 · 보통 · 마우스 안내 카드 켜고 끄기 · 왼쪽 메뉴 접기 · 펼치기 / 글자 크기는 예전 그대로 · 묻는 말은 아님", sk('화면 넓게 해 줘') === 'setting:width:wide' && sk('본문 폭 좁게 해 줘') === 'setting:width:narrow' && sk('화면 폭 보통으로') === 'setting:width:normal' && sk('안내 카드 꺼 줘') === 'setting:guide-hover:off' && sk('마우스 설명 켜 줘') === 'setting:guide-hover:on' && sk('메뉴 접어 줘') === 'setting:nav:fold' && sk('사이드바 펼쳐 줘') === 'setting:nav:open' && sk('글자 크게 해 줘') === 'setting:text-scale:up' && sk('메뉴 어떻게 접어') === 'how' && sk('메뉴 뭐 있어') !== 'setting:nav:fold', [sk('화면 넓게 해 줘'), sk('안내 카드 꺼 줘'), sk('메뉴 접어 줘'), sk('사이드바 펼쳐 줘')])
    check("D-811 일정 묻기 넓히기 — '금요일에 뭐 있어 · 내일 뭐 있지 · 다음 주 화요일에 뭐 있어' 는 그날 일정 · '오늘 뭐 있어' 는 오늘 브리핑 그대로 · 달 없는 '15일에 뭐 있어' 는 이번 달 15일(D-837) · '오늘 뭐 했지 · 뭐부터 해' 는 아님", sk('금요일에 뭐 있어') === 'schedule:12/11' && sk('내일 뭐 있지') === 'schedule:내일' && sk('다음 주 화요일에 뭐 있어') === 'schedule:12/15' && sk('12월 20일에 뭐 있어') === 'schedule:12/20' && sk('오늘 뭐 있어') === 'brief' && sk('15일에 뭐 있어') === 'schedule:12/15' && sk('오늘 뭐 했지') === 'week' && sk('내일 뭐부터 해') === 'null' && sk('내일 뭐 먹지') === 'null', [sk('금요일에 뭐 있어'), sk('내일 뭐 있지'), sk('다음 주 화요일에 뭐 있어'), sk('오늘 뭐 있어'), sk('15일에 뭐 있어')])
    check("D-811 밀린 일만 — '밀린 일 뭐야 · 밀린 거 있어 · 못 끝낸 일 뭐 있어 · 늦은 할 일 알려 줘' / 적는 말 · 순서 물음은 아님", sk('밀린 일 뭐야') === 'schedule:late' && sk('밀린 거 있어') === 'schedule:late' && sk('못 끝낸 일 뭐 있어') === 'schedule:late' && sk('늦은 할 일 알려 줘') === 'schedule:late' && sk('밀린 일부터 뭐 하면 좋을까') !== 'schedule:late' && sk('밀린 일 정리 할 일에 넣어 줘') !== 'schedule:late', [sk('밀린 일 뭐야'), sk('못 끝낸 일 뭐 있어'), sk('밀린 일부터 뭐 하면 좋을까')])
    {
      const je = (id: string, content: string, dueDate: string, extra: Partial<JournalEntry> = {}) => ({ id, entryType: 'follow_up', content, dueDate, completed: false, clientId: null, ...extra }) as unknown as JournalEntry
      const entries = [je('a', '견적서 보내기', '2026-12-05', { clientId: 'c3' }), je('b', '세무사 통화', '2026-12-01'), je('c', '끝낸 일', '2026-12-02', { completed: true }), je('d', '은행 방문', '2026-12-12', { clientId: 'c3' }), je('e', '계약서 초안', '', { clientId: 'c3' }), je('f', '남의 일', '2026-12-10', { clientId: 'c1' })]
      const clients = [{ id: 'c1', companyName: '㈜한빛푸드', nextAction: '방문', nextActionDueDate: '2026-12-03' }, { id: 'c3', companyName: '한솔테크(주)', nextAction: '2차 미팅', nextActionDueDate: '2026-12-15' }]
      const late = scheduleAnswer({ from: T, to: T, label: '밀린', lateOnly: true }, entries, clients, T)
      check('D-811 밀린 일 한 장 — 기한 지난 안 끝낸 할 일만(오래된 것부터 · 끝낸 것 · 앞날 것은 안 셈) + 날짜가 지난 업체 약속 · 없으면 없다고', late.title === '밀린 할 일 2개 · 날짜가 지난 업체 약속 1개' && late.rows.length === 3 && late.rows[0].value === '세무사 통화' && late.rows[1].value.startsWith('견적서 보내기') && late.rows[2].value.includes('한빛푸드') && !late.rows.some((r) => /끝낸 일|은행 방문/.test(r.value)) && scheduleAnswer({ from: T, to: T, label: '밀린', lateOnly: true }, [], [], T).title === '밀린 일이 없어요', { title: late.title, rows: late.rows })
      const mine = scheduleAnswer({ from: T, to: T, label: '한솔테크(주)', clientId: 'c3' }, entries, clients, T)
      check("D-811 '○○ 할 일 뭐 있어' — 그 업체에 걸린 남은 할 일만(늦은 것 먼저 · 기한 없는 것은 뒤 · 다른 업체 것 0) + 다음 약속 · [업체 화면 열기]", sk('한솔테크 할 일 뭐 있어') === 'schedule:client:c3' && sk('한솔테크 일정 뭐 있어') === 'schedule:client:c3' && sk('한솔테크 다음 할 일 뭐야') === 'schedule:client:c3' && sk('한솔테크 내일 일정 뭐 있어') === 'schedule:client:c3' && sk('한솔테크 다음 약속 언제야') === 'client:info:next' && mine.title === '한솔테크(주) — 남은 할 일 3개 · 다음 약속 있음' && mine.rows.length === 4 && mine.rows[0].label.startsWith('늦음') && mine.rows[0].value === '견적서 보내기' && mine.rows[2].value === '계약서 초안' && mine.rows[3].label === '12/15 다음 약속' && !mine.rows.some((r) => /남의 일|세무사/.test(r.value)) && mine.links[0].path === '/ops/clients/c3', { a: sk('한솔테크 할 일 뭐 있어'), b: sk('한솔테크 내일 일정 뭐 있어'), title: mine.title, rows: mine.rows })
      // D-859 업체와 때를 같이 말한 말 — 그 업체 것 가운데 그때 것만(전에는 업체를 잊고 그날 전체 · 밀린 전체)
      const qOf = (q: string) => { const p = planCommand(normalizeSpoken(q), { today: T, clients: cs }); return p?.kind === 'schedule' ? p.query : null }
      const week = scheduleAnswer({ from: '2026-12-09', to: '2026-12-13', label: '이번 주', clientId: 'c3', dated: true }, entries, clients, T)
      const tomorrow = scheduleAnswer({ from: '2026-12-10', to: '2026-12-10', label: '내일', clientId: 'c3', dated: true }, entries, clients, T)
      const lateMine = scheduleAnswer({ from: T, to: T, label: '밀린', lateOnly: true, clientId: 'c3' }, entries, clients, T)
      check(
        "D-859 '내일 ○○ 할 일 뭐 있어 · 이번 주 ○○ 일정 · ○○ 밀린 일 뭐야' — 그 업체 것 가운데 그때 것만 · 없으면 없다고(다른 업체 것 · 다른 날 것 0)",
        qOf('내일 한솔테크 할 일 뭐 있어')?.clientId === 'c3' && qOf('내일 한솔테크 할 일 뭐 있어')?.dated === true && qOf('내일 한솔테크 할 일 뭐 있어')?.from === '2026-12-10' && qOf('한솔테크 이번 주 일정 뭐 있어')?.clientId === 'c3' && qOf('한솔테크 밀린 일 뭐야')?.clientId === 'c3' && qOf('한솔테크 밀린 일 뭐야')?.lateOnly === true && qOf('한솔테크 할 일 뭐 있어')?.dated !== true && qOf('내일 일정 뭐 있어')?.clientId === undefined &&
          week.title === '한솔테크(주) — 이번 주 할 일 1개' && week.rows.length === 1 && week.rows[0].value === '은행 방문' && tomorrow.title === '한솔테크(주) — 내일 잡힌 일이 없어요' && tomorrow.rows.length === 0 && lateMine.title === '한솔테크(주) — 밀린 일 1개' && lateMine.rows.length === 1 && lateMine.rows[0].value === '견적서 보내기',
        { week: week.title, tomorrow: tomorrow.title, late: lateMine.title, q: qOf('내일 한솔테크 할 일 뭐 있어') },
      )
    }
    {
      const rec = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'waiting', sales: { stage: 'm2done' } } as never)
      const ask = clientAsk('한솔테크 영업 단계 뭐야', cs)
      const r = ask?.kind === 'info' ? clientInfoResult(ask, rec, T) : null
      check("D-812 업체 묻기 넓히기 — '○○ 영업 단계 뭐야 · 어느 단계야' → 영업 보드의 그 칸 이름 한 줄 · '○○ 메모 뭐 있어 · 읽어 줘' → 그 업체 기록 한 장('메모 보여 줘' 는 예전대로 화면) · '○○ 1년 일정표 보여 줘 · 자금 일정표 뽑아 줘' → 맞춤 추천의 1년 자금 일정표", sk('한솔테크 영업 단계 뭐야') === 'client:info:stage' && sk('한솔테크 지금 어느 단계야') === 'client:info:stage' && !!r && r.rows[0].label === '영업 단계' && r.rows[0].value.length > 1 && r.title.includes('영업 단계') && sk('한솔테크 메모 뭐 있어') === 'history' && sk('한솔테크 메모 읽어 줘') === 'history' && sk('한솔테크 메모 보여 줘').startsWith('open:/ops/clients/c3') && sk('한솔테크 메모해 줘 내일 방문') !== 'history' && sk('한솔테크 1년 일정표 보여 줘') === 'open:/ops/clients/c3?tab=smart&year=1' && sk('한솔테크 자금 일정표 뽑아 줘') === 'open:/ops/clients/c3?tab=smart&year=1' && planCommand('한솔테크 1년 일정표 보여 줘', { today: T, clients: cs, basic: true })?.kind !== 'open', { stage: r?.rows[0], a: sk('한솔테크 메모 뭐 있어'), b: sk('한솔테크 메모 보여 줘'), c: sk('한솔테크 1년 일정표 보여 줘') })
    }
    check("D-813 '유튜브 주제 추천해 줘 · 영상 소재 뭐가 좋아' → 이번 주 뜨는 주제 화면 / 글 · 대본을 써 달라는 말은 콘텐츠 그대로", sk('유튜브 주제 추천해 줘') === 'open:/marketing/youtube' && sk('영상 소재 뭐가 좋아') === 'open:/marketing/youtube' && sk('스레드 글 하나 써 줘') === 'content' && sk('오늘 콘텐츠 3개 뽑아 줘') === 'content', [sk('유튜브 주제 추천해 줘'), sk('영상 소재 뭐가 좋아'), sk('스레드 글 하나 써 줘')])
    check("D-814 없냐고 묻는 말 · 메모 물음 — '밀린 일 없지' → 밀린 일 · '내일 일정 없지' → 내일 일정 · '○○ 메모 뭐라고 적었지' → 그 업체 기록 / '밀린 일 없어'(없다는 말)는 아님", sk('밀린 일 없지') === 'schedule:late' && sk('내일 일정 없지') === 'schedule:내일' && sk('한솔테크 메모 뭐라고 적었지') === 'history' && sk('밀린 일 없어') === 'null', [sk('밀린 일 없지'), sk('내일 일정 없지'), sk('한솔테크 메모 뭐라고 적었지'), sk('밀린 일 없어')])
    {
      const h = (q: string, o: Partial<Parameters<typeof commandHandoff>[2]> = {}) => commandHandoff(q, T, { allowAssistant: true, clients: cs, ...o })
      check("D-815 설정 말 · '방금 거 취소' 는 어느 대화창에서든 그 자리에서 — 다른 화면으로 넘기지 않고(path '') 무엇을 할지만 건넨다(AI 비서를 못 쓰는 계정 · 세금 대화창에서도) / 하지 말라는 말은 건네지 않음", h('테마 초록으로 바꿔 줘')?.setting?.key === 'theme' && h('테마 초록으로 바꿔 줘')?.path === '' && h('화면 넓게 해 줘', { allowAssistant: false })?.setting?.key === 'width' && h('글자 크게 해 줘', { skipTax: true })?.setting?.key === 'text-scale' && h('방금 거 취소해 줘', { allowAssistant: false })?.undo === true && h('그만 읽어')?.setting?.key === 'speak' && h('테마 바꾸지 마') === null && h('뒤로 가 줘')?.nav === 'back' && !h('뒤로 가 줘')?.setting, [h('테마 초록으로 바꿔 줘')?.label, h('방금 거 취소해 줘')?.label, h('테마 바꾸지 마')])
    }
    check("D-816 '사업계획서 · 명세서 · 홍보 글 어떻게 써' 는 짓는 법을 묻는 말 — 화면 안내로 데려가지 않는다(그 대화창이 답함) / 화면 쓰는 법('영업 관리 어떻게 써 · 일정 화면은 뭐 하는 곳이야 · 스레드 어떻게 써')은 그대로", guideSubject('벤처 사업계획서 어떻게 써?') === null && guideSubject('특허 명세서 어떻게 써') === null && guideSubject('제안서 어떻게 쓰는 거야') === null && guideSubject('홍보 글 어떻게 써') === null && guideSubject('영업 관리 어떻게 써') === '영업 관리' && guideSubject('일정 화면은 뭐 하는 곳이야') === '일정' && guideSubject('스레드 어떻게 써') === '스레드' && commandHandoff('벤처 사업계획서 어떻게 써?', T, { allowAssistant: true, clients: cs, search: () => [{ key: 'patent-venture', kind: 'screen', label: '특허 · 벤처', sublabel: '', path: '/patent-venture' }] }) === null, [guideSubject('벤처 사업계획서 어떻게 써?'), guideSubject('영업 관리 어떻게 써'), guideSubject('스레드 어떻게 써')])
    check("D-817 '다음 주 월요일에 뭐 해야 해 · 내일 뭐 해야 돼' → 그날 일정 · '○○ 돈 들어왔나' → 그 업체 받을 돈 한 줄 / '뭘 해야 할까' 같은 순서 물음은 그대로", sk('다음 주 월요일에 뭐 해야 해').startsWith('schedule') && sk('내일 뭐 해야 돼').startsWith('schedule') && sk('한솔테크 돈 들어왔나') === 'client:info:money' && sk('방금 뭐 했어') !== 'todo-edit', [sk('다음 주 월요일에 뭐 해야 해'), sk('내일 뭐 해야 돼'), sk('한솔테크 돈 들어왔나'), sk('방금 뭐 했어')])
    // D-814
    const tk = (q: string) => { const p = planCommand(normalizeSpoken(q), { today: T, clients: cs }); return p?.kind === 'client' && p.ask.kind === 'text' ? `text:${p.ask.kinds.join('+')}` : sk(q) }
    check("D-814 보기 설정 말도 거꾸로 하지 않는다 — '테마 바꾸지 마 · 메뉴 접지 마 · 화면 넓게 하지 마 · 안내 카드 끄지 마' · '바꿔도 돼 · 접어도 돼' 는 바꾸지 않음 / 소리 끄는 말 '읽지 마 · 그만 읽어' 는 그대로", sk('테마 바꾸지 마') === 'null' && sk('테마 초록으로 바꾸지 마') === 'null' && sk('테마 초록으로 바꿔도 돼') === 'null' && sk('메뉴 접지 마') === 'null' && sk('메뉴 접어도 돼') === 'null' && sk('화면 넓게 하지 마') === 'null' && sk('화면 넓게 해도 돼') === 'null' && sk('안내 카드 끄지 마') === 'null' && sk('읽지 마') === 'setting:speak:off' && sk('그만 읽어') === 'setting:speak:off' && sk('테마 초록으로 바꿔 줘') === 'setting:theme:emerald-gold' && sk('메뉴 접어 줘') === 'setting:nav:fold', [sk('테마 바꾸지 마'), sk('테마 초록으로 바꿔도 돼'), sk('메뉴 접어도 돼'), sk('안내 카드 끄지 마'), sk('읽지 마')])
    check("D-814 '○○ 서류 요청해 줘 · 서류 좀 달라고 해 줘' → 서류 요청 문구 한 장(보내는 것은 사람이) / 할 일로 넣으라는 말 · 모듈 서류 이야기는 아님", tk('한솔테크 서류 요청해 줘') === 'text:docs+got' && tk('한솔테크 서류 좀 달라고 해 줘') === 'text:docs+got' && tk('한솔테크 서류 요청 할 일에 넣어 줘') === 'todo' && tk('한솔테크 정책자금 서류 요청해 줘') !== 'text:docs+got', [tk('한솔테크 서류 요청해 줘'), tk('한솔테크 서류 요청 할 일에 넣어 줘'), tk('한솔테크 정책자금 서류 요청해 줘')])
    check("D-814 여는 길 — '○○ 제안서 만들어 줘' → 상품 · 제안이 그 업체로(고객 계정은 그 업체의 제안서 한 장 — D-1012) · '○○ 보고서 만들어 줘' → 고객 플랫폼 탭(성과 · 월간은 예전 그대로) · '팀장 초대해 줘' → 설정 › 작업공간 · '상담 신청 링크 줘' → 기초 7가지 / 하지 말라는 말 · 받은 것을 묻는 말은 아님", sk('한솔테크 제안서 만들어 줘') === 'open:/sales/proposal?client=c3' && sk('한솔테크 제안서 열어 줘') === 'open:/sales/proposal?client=c3' && (planCommand('한솔테크 제안서 만들어 줘', { today: T, clients: cs, basic: true }) as { path?: string } | null)?.path === '/ops/clients/c3?offer=1' && sk('한솔테크 보고서 만들어 줘') === 'open:/ops/clients/c3?tab=portal' && sk('한솔테크 성과 보고서 만들어 줘') === 'open:/ops/clients/c3?report=1' && sk('한솔테크 월간 보고 써 줘') === 'open:/ops/clients/c3?tab=portal&make=monthly' && sk('팀장 초대해 줘') === 'open:/settings?tab=workspace' && sk('직원 초대하고 싶어') === 'open:/settings?tab=workspace' && sk('팀장 초대하지 마') === 'null' && planCommand('팀장 초대해 줘', { today: T, clients: cs, basic: true })?.kind === 'account' && sk('상담 신청 링크 줘') === 'open:/marketing/basics' && sk('상담 신청 링크 복사해 줘') === 'open:/marketing/basics' && sk('새 상담 신청 있어') === 'inbox', [sk('한솔테크 제안서 만들어 줘'), sk('한솔테크 보고서 만들어 줘'), sk('팀장 초대해 줘'), sk('상담 신청 링크 줘'), sk('새 상담 신청 있어')])
    {
      const je = (id: string, content: string, extra: Partial<JournalEntry> = {}) => ({ id, entryType: 'follow_up', content, dueDate: '', completed: false, completedAt: null, pinned: true, clientId: null, ...extra }) as unknown as JournalEntry
      const es = [je('a', '아침 메일 확인', { completed: true, completedAt: `${T}T01:00:00.000Z` }), je('b', '블로그 글 하나'), je('c', '기한 있는 일', { pinned: false, dueDate: T })]
      const r = scheduleAnswer({ from: T, to: T, label: '매일', dailyOnly: true }, es, [], T)
      check("D-814 '매일 하는 일 뭐야 · 매일 고정 할 일 뭐 있어' → 매일 고정 할 일만(오늘 안 한 것 먼저 · 했는지 같이) · 없으면 넣는 법 한 줄 / 넣으라는 말 · 순서 물음은 아님", sk('매일 하는 일 뭐야') === 'schedule:매일' && sk('매일 고정 할 일 뭐 있어') === 'schedule:매일' && sk('매일 아침 운동 할 일에 넣어 줘') === 'todo' && sk('매일 하는 일 뭐부터 하면 좋을까') === 'null' && r.title === '매일 하는 일 2개 — 오늘 1개 남았어요' && r.rows.length === 2 && r.rows[0].value === '블로그 글 하나' && r.rows[0].label === '오늘 아직' && r.rows[1].label === '오늘 함' && /없어요/.test(scheduleAnswer({ from: T, to: T, label: '매일', dailyOnly: true }, [], [], T).title), { title: r.title, rows: r.rows, a: sk('매일 하는 일 뭐야') })
    }
  }
  // D-803
  check("D-803 말투 넓히기 — '○○ 언제 계약했어 · 계약일 언제야' → 계약 한 줄 · '백업 받아 줘' → 설정 › 데이터(묻는 말은 아님) · '새 할 일 …' · '할 일: …' → 할 일 넣기(묻는 말 · 한 낱말은 아님)", pk('한솔테크 언제 계약했어') === 'client:info:contract' && pk('한솔테크 계약일 언제야') === 'client:info:contract' && pk('한솔테크 계약 언제 끝나') === 'client:info:contract' && pk('백업 받아 줘') === 'open:/settings?tab=data' && pk('자료 백업 좀 받아 줘') === 'open:/settings?tab=data' && pk('백업 어떻게 해') === 'how' && pk('새 할 일 내일 세무사 통화') === 'todo' && pk('할 일: 금요일 견적서 보내기') === 'todo' && pk('새 일정 뭐 있어') === 'schedule' && pk('새 일정 잡혔어') === 'null' && pk('새 업체 미래상사 등록해 줘').startsWith('open:/ops/clients?new=1'), [pk('한솔테크 언제 계약했어'), pk('백업 받아 줘'), pk('새 할 일 내일 세무사 통화'), pk('할 일: 금요일 견적서 보내기'), pk('새 일정 잡혔어')])
  {
    const items = todoCommand('새 할 일 내일 세무사 통화', T, cs) ?? []
    const items2 = todoCommand('할 일: 금요일 견적서 보내기', T, cs) ?? []
    check("D-803 '새 할 일 내일 세무사 통화' → 내일 · '세무사 통화'('새 · 할 일' 은 내용에 안 남음) · '할 일: 금요일 견적서 보내기' → 금요일", items.length === 1 && items[0].date === '2026-12-10' && items[0].content === '세무사 통화' && items2.length === 1 && items2[0].date === '2026-12-11' && /견적서 보내기/.test(items2[0].content), { items, items2 })
  }
}

// ---------- D-820 못 답한 것을 답인 척하지 않기 · 빈 계정 보기 · 내 분야를 안 알려 준 계정의 콘텐츠 ----------
{
  const day = { overdue: 1, todos: ['한솔 전화'], hardDue: [], appointments: [] }
  const off = ruleAnswer({ question: '사업자등록증은 어디서 떼', intents: ['docs'], focus: [], today: day, nearNames: [] })
  const on = ruleAnswer({ question: '뭐부터 해야 돼', intents: [], focus: [], today: day, nearNames: [] })
  const none = ruleAnswer({ question: '부가세 신고 언제야', intents: [], focus: [], today: { overdue: 0, todos: [], hardDue: [], appointments: [] }, nearNames: [] })
  const quiet = ruleAnswer({ question: '오늘 뭐 있어', intents: ['today'], focus: [], today: { overdue: 0, todos: [], hardDue: [], appointments: [] }, nearNames: [], basic: true })
  check("D-820 규칙 답: 오늘 이야기가 아닌 물음 → '이 물음은 지금 답하지 못했어요 — 대신 오늘 챙길 것 n가지' · 다음 걸음에 '뭐라고 말하면 돼?' · 오늘을 묻는 말('뭐부터 해야 돼')은 예전처럼 '오늘 챙길 것 n가지'", off.headline.startsWith('이 물음은 지금 답하지 못했어요 — 대신 오늘 챙길 것 1가지') && off.items.length === 1 && (off.next ?? []).some((n) => n.includes('뭐라고 말하면 돼')) && on.headline.startsWith('오늘 챙길 것 1가지') && !(on.next ?? []).some((n) => n.includes('뭐라고 말하면 돼')), [off.headline, on.headline])
  check("D-820 규칙 답: 줄 것이 없으면 '이 물음은 지금 답하지 못했어요. 잠시 뒤 다시 …' · 고객 계정의 '오늘은 급한 일이 없어요' 에는 '판정' 을 쓰지 않음", none.headline.startsWith('이 물음은 지금 답하지 못했어요.') && quiet.headline.startsWith('오늘은 급한 일이 없어요') && !quiet.headline.includes('판정'), [none.headline, quiet.headline])
  const emptyTips = homeSuggestions({ appointments: [], freshDocs: [], recos: [], overdueMoney: 0, hasTodos: false, basic: true, noClients: true })
  const fullTips = homeSuggestions({ appointments: [], freshDocs: [], recos: [], overdueMoney: 0, hasTodos: false, basic: true })
  check("D-820 보기 칩: 업체가 없는 계정은 '먼저 연락할 업체' 대신 '뭐라고 말하면 돼?'(말로 시키는 길 · say) · 업체가 있으면 예전 그대로", !emptyTips.some((t) => t.text.includes('연락할 업체')) && emptyTips.some((t) => t.text === '뭐라고 말하면 돼?' && t.say === true) && fullTips.some((t) => t.text.includes('연락할 업체')) && !fullTips.some((t) => t.say), [emptyTips.map((t) => t.text).join(' | '), fullTips.map((t) => t.text).join(' | ')])
  check("D-820 보기 칩의 '뭐라고 말하면 돼?' 는 길잡이가 도움말로 받는다(AI 로 안 감)", planCommand('뭐라고 말하면 돼?', { today: '2026-12-08', clients: [], basic: true })?.kind === 'help')
  const cc = contentCommand('콘텐츠 3개 뽑아 줘')
  const picks: ContentPick[] = [{ key: 'a', topic: '가업승계', strength: '신호 강함', why: '' }]
  const draft = () => ({ title: '제목', body: '본문' })
  const start = cc ? await runContentCommand(cc, { now: 0, draft, picks: async () => ({ picks, sample: true, fetchedAt: 0, needsStart: true }) }) : null
  const known = cc ? await runContentCommand(cc, { now: 0, draft, picks: async () => ({ picks, sample: true, fetchedAt: 0, needsStart: false }) }) : null
  check("D-820 콘텐츠 말: 내 분야를 아직 안 알려 준 계정 → 맨 위 '누구에게나 같은 주제예요' 한 줄 + 맨 앞 [내 분야 알려 주기](/marketing) · 알려 준 계정은 예전 그대로", !!start && (start.notes ?? [])[0]?.includes('누구에게나 같은 주제') === true && start.links?.[0]?.label === '내 분야 알려 주기' && start.links?.[0]?.path === '/marketing' && !!known && !(known.notes ?? []).some((n) => n.includes('누구에게나')) && known.links?.[0]?.label !== '내 분야 알려 주기', [start?.notes, known?.links])
}

// ---------- D-822 하는 법을 묻는 말 — 기능 안내 글 그대로 한 장 · 여러 업체 등록 · 닫힌 화면 안내는 시킨 말만 ----------
{
  const { howAsk, bulkAsk, HOW_KEYS } = await import('../command/howCommand')
  const { FUNCTION_GUIDES } = await import('../../content/functionGuide')
  const { menuGuide } = await import('../../content/menuGuide')
  const { guideResult } = await import('../command/guideCommand')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const kindOf = (q: string, basic = false) => {
    const p = planCommand(q, { today: D, clients: cs, basic })
    return !p ? 'null' : p.kind === 'how' ? `how:${p.ask.key}` : p.kind === 'open' ? `open:${p.path}` : p.kind === 'account' ? `account:${p.ask.kind}` : p.kind
  }
  const hows: [string, string][] = [
    ['업체 등록은 어떻게 해', 'fn-clients-add'],
    ['서류는 어떻게 받아', 'fn-docs-uplink'],
    ['고객한테 서류 받는 법', 'fn-docs-uplink'],
    ['서류 요청은 어떻게 해', 'fn-docs-request'],
    ['서류 어디서 올려', 'fn-docs-upload'],
    ['상담 신청은 어떻게 받아', 'fn-mk-intake'],
    ['할 일은 어떻게 적어', 'fn-today-capture'],
    ['받을 돈은 어디에 적어', 'fn-client-fees'],
    ['잠재고객 등록은 어떻게 해', 'fn-sales-add'],
    ['휴대폰에서도 돼?', 'fn-home-howto'],
    ['앱 있어?', 'fn-home-howto'],
    ['말로도 돼?', 'fn-ask-voice'],
    ['업체가 두 번 등록됐어', 'fn-gather'],
    ['잘못 올린 서류 어떻게 옮겨', 'fn-doc-transfer'],
    ['다른 회사 서류를 넣었어 어떻게 해', 'fn-doc-transfer'],
    ['서류를 다른 업체로 옮기려면 어떻게 해', 'fn-doc-transfer'],
    ['같은 업체 합치려면 어떻게 해', 'fn-gather'],
    ['중복된 업체 어떻게 정리해', 'fn-gather'],
  ]
  const badHow = hows.filter(([q, k]) => kindOf(q) !== `how:${k}` || kindOf(q, true) !== `how:${k}`)
  check("D-822 하는 법: '업체 등록은 어떻게 해 · 서류는 어떻게 받아 · 상담 신청은 어떻게 받아 · 휴대폰에서도 돼?' … → 그 기능 안내(대표 · 고객 계정 같은 길)", badHow.length === 0, badHow.map(([q]) => `${q} → ${kindOf(q)} / ${kindOf(q, true)}`))
  const keepNull = ['정책자금 서류는 어떻게 받아', '일정 화면 어떻게 써', '서류함 어떻게 써', '스레드 글 어떻게 써', '사업계획서 어떻게 써', '부가세 신고 언제야', '내일 미팅 일정에 넣어도 돼']
  const keepCmd: [string, string][] = [['새 업체 한솔 등록해 줘', 'open:/ops/clients?new=1'], ['내일 3시 미팅 일정에 넣어 줘', 'todo'], ['한솔테크 서류 올리기 링크 줘', 'open:'], ['상담 신청 링크 줘', 'open:/marketing/basics']]
  const stolen = [...keepNull.filter((q) => kindOf(q).startsWith('how')), ...keepCmd.filter(([q, k]) => !kindOf(q).startsWith(k)).map(([q]) => q)]
  check("D-822 하는 법이 가로채지 않는 말: 제도 · 모듈 물음('정책자금 서류는 어떻게 받아') · 화면 쓰는 법('일정 화면 어떻게 써') · 글 짓는 법 · 구체적인 일 하나('내일 미팅 일정에 넣어도 돼') · 시킨 말은 예전 길 그대로", stolen.length === 0, stolen.map((q) => `${q} → ${kindOf(q)}`))
  // D-843 메뉴 안내 글도 쓴다 — 구독 고객에게 열린 화면 둘(마케팅 · 설정)만
  const OPEN_MENUS = ['marketing', 'settings']
  const guideBad = HOW_KEYS.filter((k) => {
    const g = FUNCTION_GUIDES[k]
    if (!g) return !OPEN_MENUS.includes(k) || !menuGuide(k, { basic: true }).what
    return g.basicHidden || g.onlyOwner || g.hiddenForPilot || !menuGuide(k, { basic: true }).what
  })
  const card = guideResult({ key: 'fn-docs-uplink', label: FUNCTION_GUIDES['fn-docs-uplink'].label, path: '/ops/clients' }, menuGuide('fn-docs-uplink', { basic: true }))
  check('D-822 하는 법이 쓰는 안내 글은 모두 있고 구독 고객에게도 열린 기능뿐(닫힌 화면을 권하지 않는다) · 한 장 = 기능 안내 글 그대로(새 글 0)', guideBad.length === 0 && card.title.includes(FUNCTION_GUIDES['fn-docs-uplink'].what.slice(0, 20)) && card.links?.[0]?.path === '/ops/clients' && card.links?.[1]?.path === '/guide?m=fn-docs-uplink', { guideBad, title: card.title })
  check(
    "D-822 여러 업체 한 번에: '고객 한꺼번에 등록하고 싶어 · 엑셀로 고객 올리고 싶어 · 업체 한꺼번에 등록할 수 있어' → 엑셀 목록 붙여넣기 창(?bulk=1 — 이름이 '한꺼번에' 인 새 업체 창이 아님) · '업체 목록 엑셀로 받고 싶어'(내려받기)는 아님",
    ['고객 한꺼번에 등록하고 싶어', '엑셀로 고객 올리고 싶어', '업체 한꺼번에 등록할 수 있어', '엑셀 목록 올리고 싶어'].every((q) => kindOf(q) === 'open:/ops/clients?bulk=1' && kindOf(q, true) === 'open:/ops/clients?bulk=1') && !bulkAsk('업체 목록 엑셀로 받고 싶어') && !bulkAsk('새 업체 한솔 등록해 줘') && howAsk('새 업체 한솔 등록해 줘') === null,
    ['고객 한꺼번에 등록하고 싶어', '엑셀로 고객 올리고 싶어'].map((q) => kindOf(q)),
  )
  check(
    "D-822 닫힌 화면 안내는 시킨 말만: 고객 계정의 '가지급금 정리에 관심 있다고 하심 · 가지급금 3억 정리 · 퇴직금 절세'(메모 · 묻는 말)는 예전처럼 보통 물음 · '세금 계산기 열어 줘 · 한솔테크 진단서 뽑아 줘 · 팀장 초대해 줘' 는 안내 한 장",
    ['가지급금 정리에 관심 있고 재무제표 보내 주기로 함', '가지급금 3억 정리', '퇴직금 절세', '퇴직금 얼마까지 되나'].every((q) => kindOf(q, true) === 'null') && ['퇴직금 계산기 열어 줘', '한솔테크 진단서 뽑아 줘', '팀장 초대해 줘'].every((q) => kindOf(q, true) === 'account:closed'),
    ['가지급금 3억 정리', '퇴직금 절세', '퇴직금 계산기 열어 줘', '팀장 초대해 줘'].map((q) => `${q} → ${kindOf(q, true)}`),
  )
  check(
    "D-822 계정 말 넓히기(고객 계정만): '가격 얼마야 · 한 달 요금 얼마야' → 이용 기간 한 장('컨설팅 가격 얼마로 할까' 는 아님) · '직원 초대하고 싶어 · 다른 사람도 같이 쓸 수 있어' → 아직 열려 있지 않아요",
    ['가격 얼마야', '이거 가격 얼마야', '한 달 요금 얼마야'].every((q) => kindOf(q, true) === 'account:plan' && kindOf(q) === 'null') && kindOf('컨설팅 가격 얼마로 할까', true) === 'null' && ['직원 초대하고 싶어', '다른 사람도 같이 쓸 수 있어', '팀원 추가하고 싶어'].every((q) => kindOf(q, true) === 'account:closed'),
    ['가격 얼마야', '컨설팅 가격 얼마로 할까', '직원 초대하고 싶어', '팀원 추가하고 싶어'].map((q) => `${q} → ${kindOf(q, true)}`),
  )
}

// ---------- D-824 구독 고객이 흔히 하는 말 — 빈칸 메우기(문의 · 요금제 · 보내 달라는 말 · 불편하다는 말 · 인스타 · 내 정보) ----------
{
  const { sendAsk, refuseResult, settingCommand } = await import('../command/writeCommand')
  const { helloResult, supportAsk } = await import('../command/accountCommand')
  const { contentCommand } = await import('../command/contentCommand')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const kindOf = (q: string, basic = false) => {
    const p = planCommand(q, { today: D, clients: cs, basic })
    return !p ? 'null' : p.kind === 'how' ? `how:${p.ask.key}` : p.kind === 'open' ? `open:${p.path}` : p.kind === 'account' ? `account:${p.ask.kind}` : p.kind === 'refuse' ? `refuse:${p.cmd.target}` : p.kind === 'setting' ? `setting:${p.cmd.key}:${'value' in p.cmd ? p.cmd.value : ''}` : p.kind
  }
  const both = (q: string, want: string) => kindOf(q) === want && kindOf(q, true) === want
  check(
    "D-824 사람을 찾는 말 · 고쳐 달라는 말 · 안 된다는 말 → 문의하기: '상담원 연결해 줘 · 사람이랑 연결해 줘 · 기능 제안하고 싶어 · 화면이 이상해 · 앱이 자꾸 멈춰 · 로그인이 안 돼 · 저장이 안 돼'",
    ['상담원 연결해 줘', '사람이랑 연결해 줘', '기능 제안하고 싶어', '의견 보내고 싶어', '화면이 이상해', '앱이 자꾸 멈춰', '로그인이 안 돼', '저장이 안 돼'].every((q) => both(q, 'open:/support')),
    ['상담원 연결해 줘', '기능 제안하고 싶어', '화면이 이상해', '저장이 안 돼'].map((q) => `${q} → ${kindOf(q, true)}`),
  )
  check(
    "D-824 문의로 가로채지 않는 말: 되는지 묻는 말('이거 저장 안 돼?') · 업체 일('한솔테크 사람이랑 통화했어') · 받은 것 묻기('받은 피드백 뭐 있어' · '상담 신청 들어왔어?')",
    !supportAsk('이거 저장 안 돼?') && !supportAsk('휴대폰에서 로그인 안 돼?') && !supportAsk('받은 피드백 뭐 있어') && !supportAsk('거래처 사람이랑 연결해 줘') && kindOf('한솔테크 사람이랑 통화했어') !== 'open:/support' && kindOf('상담 신청 들어왔어?') !== 'open:/support',
    ['이거 저장 안 돼?', '받은 피드백 뭐 있어', '한솔테크 사람이랑 통화했어'].map((q) => `${q} → ${kindOf(q, true)}`),
  )
  check(
    "D-824 요금제 말 넓히기(고객 계정만): '요금제 뭐 있어 · 무료 체험 있어? · 영수증 받고 싶어' → 이용 기간 한 장 · 내 장부 말('택시비 영수증 2만 원 적어 줘' · '정기 결제 뭐 있어')은 예전 길",
    ['요금제 뭐 있어', '무료 체험 있어?', '영수증 받고 싶어', '결제 영수증 어디서 받아'].every((q) => kindOf(q, true) === 'account:plan' && kindOf(q) !== 'account:plan') && kindOf('택시비 영수증 2만 원 적어 줘', true) === 'money-write' && kindOf('정기 결제 뭐 있어', true) !== 'account:plan' && kindOf('영수증 적어 줘', true) !== 'account:plan',
    ['요금제 뭐 있어', '영수증 받고 싶어', '택시비 영수증 2만 원 적어 줘', '정기 결제 뭐 있어'].map((q) => `${q} → ${kindOf(q, true)}`),
  )
  const who = helloResult('who', true)
  check(
    "D-824 '너 누구야 · 넌 뭐야 · 네 이름이 뭐야'(고객 계정) → 자기소개 한 줄 + 해 볼 말(AI 0) · 그냥 '누구야 · 이름이 뭐야'(앞 말을 가리킬 수 있다)는 받지 않음",
    ['너 누구야', '넌 누구야', '넌 뭐야', '네 이름이 뭐야', '누구세요'].every((q) => kindOf(q, true) === 'account:who') && kindOf('누구야', true) === 'null' && kindOf('이름이 뭐야', true) === 'null' && who.title.includes('도우미') && (who.says?.length ?? 0) >= 2 && who.aiText === '',
    { who: who.title, k: ['너 누구야', '누구야', '이름이 뭐야'].map((q) => kindOf(q, true)) },
  )
  const sendCard = refuseResult({ target: 'send', clientId: null })
  check(
    "D-824 보내 달라는 말: '고객한테 문자 보내 줘 · 카톡으로 보내 줘 · 메일 보내 줘' → 보내지 않고 안내 한 장(보낼 글 만드는 말 3개) · 업체를 말하면 예전처럼 보낼 글 한 장 · '문자 어떻게 보내 · 문자 보냈어 · 보내지 마' 는 아님",
    ['고객한테 문자 보내 줘', '카톡으로 보내 줘', '메일 보내 줘', '모든 업체에 문자 보내 줘'].every((q) => both(q, 'refuse:send')) && kindOf('한솔테크한테 문자 보내 줘') === 'client' && !sendAsk('문자 어떻게 보내') && !sendAsk('고객한테 문자 보냈어') && !sendAsk('문자 보내지 마') && !sendAsk('문자 문구 써 줘') &&
      sendCard.ok === false && sendCard.title.includes('직접 보내지 않아요') && sendCard.says?.length === 3 && sendCard.aiText === '',
    { k: ['고객한테 문자 보내 줘', '한솔테크한테 문자 보내 줘', '문자 어떻게 보내'].map((q) => kindOf(q)), title: sendCard.title },
  )
  check(
    "D-824 불편하다는 말도 시킨 말로: '글자가 너무 작아 · 글씨가 안 보여' → 한 단계 크게 · '글자가 너무 커' → 한 단계 작게 · 묻는 말('글자 왜 이렇게 작아?')은 아님",
    ['글자가 너무 작아', '글씨가 안 보여', '글자 좀 작네요', '글씨가 잘 안 보여요'].every((q) => both(q, 'setting:text-scale:up')) && both('글자가 너무 커', 'setting:text-scale:down') && settingCommand('글자 왜 이렇게 작아?') === null && settingCommand('글자가 작아서 고객이 못 읽는대') === null,
    ['글자가 너무 작아', '글씨가 안 보여', '글자가 너무 커'].map((q) => `${q} → ${kindOf(q)}`),
  )
  const insta = contentCommand('인스타 글 하나 써 줘')
  check(
    "D-824 콘텐츠 말 넓히기: '인스타 글 하나 써 줘'(짧은 글 틀 1개 · 알아들은 것에 '인스타') · '인스타 릴스 대본 써 줘'(릴스) · '홍보 글 · SNS 글 · 마케팅 글 써 줘' · '이번 주에 뭐 올릴까 · 오늘 뭐 찍을까' → 초안 · '블로그 어떻게 써 · 인스타 글 올렸어' 는 아님",
    insta?.platform === 'threads' && insta.count === 1 && insta.heard[0].includes('인스타') && contentCommand('인스타 릴스 대본 써 줘')?.platform === 'shorts' && ['홍보 글 써 줘', 'SNS 글 써 줘', '마케팅 글 3개 써 줘', '이번 주에 뭐 올릴까', '오늘 뭐 찍을까'].every((q) => both(q, 'content')) && contentCommand('블로그 어떻게 써') === null && contentCommand('인스타 글 올렸어') === null && contentCommand('뭐 올릴지 일정에 넣어 줘') === null,
    { insta, k: ['홍보 글 써 줘', '이번 주에 뭐 올릴까', '블로그 어떻게 써'].map((q) => kindOf(q)) },
  )
  check(
    "D-824 짧은 말 · 이름 없이 시킨 말: '고객 추가 · 업체 등록' → 등록 창 · '내 정보 바꾸고 싶어 · 회사 이름 바꾸고 싶어 · 상호 바꾸고 싶어' → 내 정보 · '엑셀로 내보내고 싶어' → 설정 › 데이터 · '서류 올리기 링크 만들어 줘 · 프로필 소개 글 만들어 줘 · 고객 사례로 글 써 줘 · 홈 화면에 추가하는 법' → 그 기능 안내 한 장",
    both('고객 추가', 'open:/ops/clients?new=1') && both('업체 등록', 'open:/ops/clients?new=1') && ['내 정보 바꾸고 싶어', '회사 이름 바꾸고 싶어', '상호 바꾸고 싶어'].every((q) => both(q, 'open:/me')) && both('엑셀로 내보내고 싶어', 'open:/settings?tab=data') &&
      both('서류 올리기 링크 만들어 줘', 'how:fn-docs-uplink') && both('프로필 소개 글 만들어 줘', 'how:fn-mk-bio') && both('내 소개 글 써 줘', 'how:fn-mk-bio') && both('고객 사례로 글 써 줘', 'how:fn-mk-case') && both('홈 화면에 추가하는 법', 'how:fn-home-howto') &&
      kindOf('한솔테크 서류 올리기 링크 만들어 줘').startsWith('open:/ops/clients/c1') && kindOf('한솔테크 사례로 글 써 줘') === 'open:/marketing/threads?case=c1' && kindOf('한솔테크 회사 이름 바꿔 줘') !== 'open:/me',
    ['고객 추가', '내 정보 바꾸고 싶어', '엑셀로 내보내고 싶어', '서류 올리기 링크 만들어 줘', '프로필 소개 글 만들어 줘', '고객 사례로 글 써 줘', '홈 화면에 추가하는 법', '한솔테크 회사 이름 바꿔 줘'].map((q) => `${q} → ${kindOf(q)}`),
  )
}

// ---------- D-825 서류 발급처 묻기 — 있는 발급처 표 그대로 한 장(AI 0 · 새 사실 0) ----------
{
  const { docWhereAsk, DOC_WHERE_KEYS } = await import('../command/docWhereCommand')
  const { docWhereResult, docWhereOf } = await import('../command/docWhereRun')
  const { policyDocWhere } = await import('../policyApply')
  const { GRANT_DOC_WHERE } = await import('../grants/grantApply')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const kindOf = (q: string, basic = false) => {
    const p = planCommand(q, { today: D, clients: cs, basic })
    return !p ? 'null' : p.kind === 'doc-where' ? `where:${p.ask.keys.join('+')}` : p.kind === 'how' ? `how:${p.ask.key}` : p.kind
  }
  const asks: [string, string][] = [
    ['사업자등록증은 어디서 떼', 'bizReg'],
    ['사업자등록증 어디서 발급받아', 'bizReg'],
    ['납세증명서 어디서 떼', 'taxClear'],
    ['지방세 납세증명서 어디서 발급해', 'localTax'],
    ['4대보험 완납증명서는 어디서 받아', 'insurancePaid'],
    ['4대보험 가입자 명부 어디서 뽑아', 'insuranceList'],
    ['법인 등기부등본 어떻게 떼', 'corpRegistry'],
    ['등기부등본 떼는 법', 'corpRegistry'],
    ['건물 등기부등본 어디서 떼', 'ownDeed'],
    ['재무제표 증명 어디서 받아', 'financial'],
    ['부가세 과세표준증명 발급 방법', 'vat'],
    ['중소기업확인서 발급처 알려 줘', 'smeCertificate'],
    ['벤처기업확인서 어디서 발급받아', 'ventureCert'],
    ['주주명부 어디서 구해', 'shareholders'],
    ['건강보험 자격득실확인서 어디서 떼', 'healthInsurance'],
    ['한솔테크 사업자등록증 어디서 떼', 'bizReg'],
    ['사업자등록증이랑 납세증명서 어디서 떼', 'bizReg+taxClear'],
  ]
  const badAsk = asks.filter(([q, k]) => kindOf(q) !== `where:${k}` || kindOf(q, true) !== `where:${k}`)
  check("D-825 발급처 묻기: '사업자등록증은 어디서 떼 · 납세증명서 어디서 떼 · 등기부등본 떼는 법 · 중소기업확인서 발급처 알려 줘' … → 그 서류(대표 · 고객 계정 같은 길 · 업체 이름이 있어도 같은 답 · 두 가지를 물으면 둘 다)", badAsk.length === 0, badAsk.map(([q]) => `${q} → ${kindOf(q)}`))
  const keep: [string, string][] = [
    ['서류 어디서 올려', 'how:fn-docs-upload'],
    ['서류는 어떻게 받아', 'how:fn-docs-uplink'],
    ['한솔테크 사업자등록증 받았어', 'doc-tick'],
  ]
  const keepNull = ['가족관계증명서 어디서 떼', '사업자등록증 어디에 올려', '정책자금 어디서 받아', '사업자등록증 발급일이 언제야', '사업자등록증 올려 줘', '한솔테크 등기부등본 서류함에 어디 있어', '납세증명서 받았어 어디서 올려']
  check(
    "D-825 발급처가 가로채지 않는 말: 표에 없는 서류('가족관계증명서 어디서 떼' — 지어내지 않는다) · 우리 서류함 이야기('어디에 올려') · 받았다는 말 · 시킨 말 · 하는 법은 예전 길",
    keep.every(([q, k]) => kindOf(q) === k) && keepNull.every((q) => !kindOf(q).startsWith('where')) && docWhereAsk('서류 어디서 떼') === null,
    [...keep.map(([q]) => `${q} → ${kindOf(q)}`), ...keepNull.map((q) => `${q} → ${kindOf(q)}`)],
  )
  // 업체 서류를 이름으로 묻고 시키는 말 — 예전에는 '사업자등록증' 의 '등록' 이 쓰는 말로 읽혀 받지 못했고, '어디 있어' 는 주소로 읽혔다
  const cOf = (q: string) => {
    const p = planCommand(q, { today: D, clients: cs })
    return !p ? 'null' : p.kind === 'client' ? `client:${p.ask.kind}:${p.ask.kind === 'info' ? p.ask.fields.join('+') : ''}` : p.kind
  }
  check(
    "D-825 업체 서류를 이름으로: '한솔테크 사업자등록증 요청해 줘 · 등기부등본 달라고 해 줘' → 서류 요청 문구 한 장 · '사업자등록증 있어? · 등기부등본 서류함에 어디 있어 · 재무제표 들어왔어?' → 서류 한 줄(주소 아님) · '사업자등록번호 뭐야' → 번호 · 주소 · 등록 · 할 일 · 모듈 서류는 예전 길",
    cOf('한솔테크 사업자등록증 요청해 줘') === 'client:text:' && cOf('한솔테크 등기부등본 달라고 해 줘') === 'client:text:' && cOf('한솔테크 사업자등록증 있어?') === 'client:info:docs' && cOf('한솔테크 등기부등본 서류함에 어디 있어') === 'client:info:docs' && cOf('한솔테크 재무제표 들어왔어?') === 'client:info:docs' &&
      cOf('한솔테크 사업자등록번호 뭐야') === 'client:info:biz' && cOf('한솔테크 어디 있어') === 'client:info:address' && cOf('한솔테크 주소 뭐야') === 'client:info:address' && cOf('한솔테크 사업자등록증 받았어') === 'doc-tick' && cOf('한솔테크 사업자등록증 요청하는 거 할 일에 넣어 줘') === 'todo' && cOf('한솔테크 정책자금 서류 요청해 줘') === 'null' && cOf('한솔테크 새로 등록해 줘') === 'null',
    ['한솔테크 사업자등록증 요청해 줘', '한솔테크 사업자등록증 있어?', '한솔테크 등기부등본 서류함에 어디 있어', '한솔테크 사업자등록번호 뭐야', '한솔테크 어디 있어', '한솔테크 정책자금 서류 요청해 줘'].map((q) => `${q} → ${cOf(q)}`),
  )
  const one = docWhereResult(['bizReg'])
  const two = docWhereResult(['bizReg', 'taxClear'])
  const missing = DOC_WHERE_KEYS.filter((k) => !docWhereOf(k))
  check(
    'D-825 한 장 = 있는 발급처 표 그대로(정책자금 · 지원사업 신청 서류 · 서류 요청 문구가 쓰는 글 · 새 글 0): 하나면 머리 글에 · 여럿이면 줄마다 · 열쇠마다 글이 있다 · AI 에 넘기지 않는다 · 요청 문구로 이어지는 말',
    one.ok && one.title === `${policyDocWhere('bizReg')!.label} — ${policyDocWhere('bizReg')!.where}` && one.rows.length === 0 && two.rows.length === 2 && two.rows[1].value === policyDocWhere('taxClear')!.where && missing.length === 0 &&
      docWhereOf('localTax')!.where === GRANT_DOC_WHERE['지방세납세증명서'] && one.aiText === '' && two.aiText === '' && (one.says ?? []).some((x) => /서류 요청해 줘/.test(x)),
    { one: one.title, two: two.rows, missing },
  )
}

// ---------- D-826 말끝 없이 적은 약속 — 넣을지 한 번 묻는 판(시킨 말이 아니라 바로 넣지 않는다) ----------
{
  const { bareTodo } = await import('../homeAsk/todoCommand')
  const { commandHandoff } = await import('../command/handoff')
  const D = '2026-12-09' // 수요일
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const p = (q: string) => planCommand(q, { today: D, clients: cs })
  const show = (q: string) => {
    const x = p(q)
    return !x ? 'null' : x.kind === 'todo' ? `todo${x.ask ? '(ask)' : ''}:${x.items.map((i) => `${i.date}|${i.content}|${i.clientId ?? ''}`).join(';')}` : x.kind
  }
  const bare: [string, string][] = [
    ['다음 주 월요일 10시에 한솔테크 방문', 'todo(ask):2026-12-14|10시 한솔테크 방문|c1'],
    ['내일 3시 미팅', 'todo(ask):2026-12-10|3시 미팅|'],
    ['금요일 세무사 통화', 'todo(ask):2026-12-11|세무사 통화|'],
    ['이번 주 금요일까지 제안서 보내기', 'todo(ask):2026-12-11|제안서 보내기|'],
    ['12월 15일 부가세 신고', 'todo(ask):2026-12-15|부가세 신고|'],
    ['내일 병원 가기', 'todo(ask):2026-12-10|병원 가기|'],
    ['내일 한솔테크 서류 받기', 'todo(ask):2026-12-10|한솔테크 서류 받기|c1'],
  ]
  const badBare = bare.filter(([q, want]) => show(q) !== want)
  check("D-826 말끝 없이 적은 약속: '다음 주 월요일 10시에 한솔테크 방문 · 내일 3시 미팅 · 금요일 세무사 통화 · 금요일까지 제안서 보내기 · 내일 병원 가기' → 그날 할 일(업체 붙음 · '까지' 는 내용에 안 남음) · 시킨 말이 아니라는 표시(ask)", badBare.length === 0, badBare.map(([q]) => `${q} → ${show(q)}`))
  const keep: [string, string][] = [
    ['내일 3시 미팅 잡아 줘', 'todo:2026-12-10|3시 미팅|'],
    ['내일 미팅 있어', 'schedule'],
    ['내일 한솔테크 미팅 언제야', 'client'],
    ['오늘 한솔테크 통화했어', 'todo-edit'],
    ['오늘 브리핑', 'brief'],
    // D-844 때 + '일정' 뿐인 말은 넣을 약속이 아니라 일정을 묻는 말(전에는 답 없음)
    ['오늘 일정', 'schedule'],
  ]
  const keepNull = ['어제 한솔테크 방문', '한솔테크 대표님이 다음 주 화요일에 미팅 하자고 하셨어', '내일 미팅 준비 뭐 해야 해', '오늘 분위기', '내일 경기', '금요일 이야기', '한솔테크 미팅', '3시 미팅', '내일 미팅 할까']
  check(
    "D-826 가로채지 않는 말: 시킨 말(바로 넣기 그대로) · 묻는 말 · 이미 한 일 · 들은 말('…하자고 하셨어') · 날짜 없는 말('한솔테크 미팅') · 약속이 아닌 낱말('오늘 분위기 · 금요일 이야기') · 취소",
    keep.every(([q, want]) => show(q) === want) && keepNull.every((q) => show(q) === 'null') && bareTodo('어제 통화', D, cs) === null && ['오늘 미팅 취소됐어', '금요일 미팅 취소'].every((q) => show(q) === 'refuse' && bareTodo(q, D, cs) === null),
    [...keep.filter(([q, want]) => show(q) !== want).map(([q]) => `${q} → ${show(q)}`), ...keepNull.filter((q) => show(q) !== 'null').map((q) => `${q} → ${show(q)}`)],
  )
  check(
    "D-826 다른 대화창(오른쪽 판 · 모듈 대화창 · 찾기)은 말끝 없는 약속을 AI 비서로 넘기지 않는다(그 대화창이 그대로 답한다) · 시킨 말('… 잡아 줘')은 예전처럼 넘긴다",
    commandHandoff('금요일 세무사 통화', D, { allowAssistant: true }) === null && commandHandoff('금요일 세무사 통화 일정에 넣어 줘', D, { allowAssistant: true })?.path.startsWith('/assistant?ask=') === true,
    [commandHandoff('금요일 세무사 통화', D, { allowAssistant: true }), commandHandoff('금요일 세무사 통화 일정에 넣어 줘', D, { allowAssistant: true })?.path],
  )
}

// ---------- D-827 간단한 셈 — 퍼센트 · 부가세 10% · 네 가지 셈(규칙 한 장 · AI 0 · 세금 계산기와는 다른 것) ----------
{
  const { mathCommand, mathResult } = await import('../command/mathCommand')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const k = (q: string, basic = false) => planCommand(q, { today: D, clients: cs, basic })?.kind ?? 'null'
  const title = (q: string) => {
    const c = mathCommand(q)
    return c ? mathResult(c).title : 'null'
  }
  const sums: [string, string][] = [
    ['100만 원의 10%는 얼마야', '1,000,000원의 10%는 100,000원'],
    ['250만 원의 3.3%', '2,500,000원의 3.3%는 82,500원'],
    ['300만 원에서 3.3% 떼면 얼마야', '3.3%를 빼면 2,901,000원'],
    ['500만 원에 15% 더하면', '15%를 더하면 5,750,000원'],
    ['3000의 15%', '3,000의 15%는 450'],
    ['30만 원은 200만 원의 몇 퍼센트야', '15%'],
    ['100만 원에 부가세 포함하면 얼마야', '부가세를 더하면 1,100,000원'],
    ['110만 원에서 부가세 빼면 얼마야', '부가세를 빼면 1,000,000원'],
    ['330만 원 부가세 포함인데 공급가 얼마야', '부가세를 빼면 3,000,000원'],
    ['100만 원 부가세 얼마야', '부가세는 100,000원'],
    ['250만 원 곱하기 12', '30,000,000원'],
    ['1억 2천 나누기 12', '10,000,000원'],
    ['300만 원 더하기 150만 원', '4,500,000원'],
    ['500만 원 빼기 120만 원은 얼마야', '3,800,000원'],
    ['1200만 원을 12개월로 나누면', '1,000,000원'],
    ['12 곱하기 30', '360'],
    ['100 - 30', '70'],
  ]
  const badSum = sums.filter(([q, want]) => title(q) !== want || k(q) !== 'math' || k(q, true) !== 'math')
  check("D-827 셈: '100만 원의 10% · 300만 원에서 3.3% 떼면 · 30만 원은 200만 원의 몇 % · 부가세 포함하면/빼면 · 곱하기 12 · 12개월로 나누면' → 답이 머리 글에(대표 · 고객 계정 같은 길)", badSum.length === 0, badSum.map(([q, want]) => `${q} → ${title(q)} (기대 ${want}) ${k(q)}`))
  const split = mathResult(mathCommand('110만 원에서 부가세 빼면 얼마야')!)
  check(
    'D-827 부가세 한 장: 합계 · 공급가액 · 부가세 세 줄(더하면 다시 합계) · 10% 기준이라고 밝힘 · AI 에 넘기지 않음',
    split.rows.length === 3 && split.rows[1].value === '1,000,000원' && split.rows[2].value === '100,000원' && (split.notes ?? []).some((n) => n.includes('10%')) && split.aiText === '' && split.kind === 'math',
    split,
  )
  const keep: [string, string][] = [
    ['월급 600인데 세금 20% 안으로', 'salary'],
    ['가지급금 3억이면 손실 얼마야', 'calc'],
    ['택시비 2만 원 적어 줘', 'money-write'],
    ['이번 달 매출 얼마야', 'money'],
    ['한솔테크 계약금 30% 받았어', 'fee'],
  ]
  const keepNull = ['수수료 10% 받기로 했어', '법인세 10%면 얼마야 2억에서', '20% 할인 이벤트 글 써 줘', '매출 10% 올리는 방법', '3.3% 떼는 거 뭐야', '100만 원', '부가세 신고 언제야', '퇴직금 5억의 10%는 얼마야', '20261001-0001', '260315-00123', '010-1234-5678', '12/15', '100-30', '2026-12-15']
  check(
    "D-827 셈이 가로채지 않는 말: 급여 · 세금 계산기 · 돈 적기 · 수금은 예전 길 · 세법 판단이 드는 말('법인세 10%면' · '퇴직금 …의 10%')은 받지 않음 · 번호 · 전화 · 날짜('20261001-0001' · '12/15')는 셈이 아님 · 들은 말 · 글 쓰기 · 방법 물음",
    keep.every(([q, want]) => k(q) === want) && keepNull.every((q) => mathCommand(q) === null && k(q) !== 'math'),
    [...keep.filter(([q, want]) => k(q) !== want).map(([q]) => `${q} → ${k(q)}`), ...keepNull.filter((q) => mathCommand(q) !== null).map((q) => `${q} → ${JSON.stringify(mathCommand(q))}`)],
  )
}

// ---------- D-828 일정 · 돈 묻는 말 넓히기 — 남은 일 · 끝낸 일 · 주말 · 오후 · 들어올 돈 ----------
{
  const { scheduleQuery } = await import('../command/scheduleCommand')
  const { weekAsk } = await import('../command/weekCommand')
  const D = '2026-12-09' // 수요일
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const k = (q: string) => {
    const p = planCommand(q, { today: D, clients: cs })
    return !p ? 'null' : p.kind === 'client' ? `client:${p.ask.kind}` : p.kind
  }
  const left = ['오늘 뭐 남았어', '남은 일 뭐야', '오늘 할 거 뭐 남았지', '뭐 남았어', '오후에 뭐 있어', '저녁에 뭐 있어'].map((q) => [q, scheduleQuery(q, D)] as const)
  check(
    "D-828 남은 일 · 오늘 안의 때: '오늘 뭐 남았어 · 남은 일 뭐야 · 할 거 뭐 남았지 · 오후에 뭐 있어' → 오늘 일정 한 장 · '○○ 서류 뭐 남았어 · 잔금 얼마 남았어' 는 그 업체 한 줄 그대로",
    left.every(([, x]) => x?.from === D && x.to === D && x.label === '오늘') && k('오늘 뭐 남았어') === 'schedule' && k('한솔테크 서류 뭐 남았어') === 'client:info' && k('한솔테크 잔금 얼마 남았어') === 'client:info',
    left.filter(([, x]) => x?.label !== '오늘').map(([q]) => q),
  )
  const wk = scheduleQuery('주말에 뭐 있어', D)
  const nwk = scheduleQuery('다음 주말 약속 있어?', D)
  const sun = scheduleQuery('주말에 뭐 있어', '2026-12-13')
  const next = scheduleQuery('다음 미팅 언제야', D)
  check(
    "D-828 주말 · 다음 약속: '주말에 뭐 있어'(토 · 일 이틀 — 일요일에 물으면 오늘) · '다음 주말 약속 있어?' · '다음 미팅 언제야'(앞으로 2주) · 시킨 말('주말에 … 미팅 잡아 줘') · 순서 물음('주말에 뭐 하면 좋을까')은 아님",
    wk?.from === '2026-12-12' && wk.to === '2026-12-13' && nwk?.from === '2026-12-19' && nwk.to === '2026-12-20' && sun?.from === '2026-12-13' && sun.to === '2026-12-13' && next?.from === D && next.to === '2026-12-23' &&
      scheduleQuery('주말에 한솔테크 미팅 잡아 줘', D) === null && scheduleQuery('주말에 뭐 하면 좋을까', D) === null,
    { wk, nwk, sun, next },
  )
  check(
    "D-828 끝낸 일: '끝난 일 보여 줘 · 오늘 끝낸 일 뭐야 · 오늘 몇 개 했어 · 어제 끝낸 거 알려 줘' → 그날 한 일 한 장 · '끝난 일 지워 줘' 는 지우기 안내 그대로",
    weekAsk('끝난 일 보여 줘')?.dayBack === 0 && weekAsk('오늘 끝낸 일 뭐야')?.dayBack === 0 && weekAsk('오늘 몇 개 했어')?.dayBack === 0 && weekAsk('어제 끝낸 거 알려 줘')?.dayBack === 1 && k('끝난 일 지워 줘') === 'refuse' && weekAsk('몇 개 했어') === null,
    ['끝난 일 보여 줘', '오늘 몇 개 했어', '어제 끝낸 거 알려 줘', '끝난 일 지워 줘'].map((q) => `${q} → ${k(q)}`),
  )
  check(
    "D-828 돈: '이번 달 들어올 돈 얼마야 · 이번 달 나갈 돈 얼마야 · 다음 주 들어올 돈 얼마야' → 돈 한 장",
    ['이번 달 들어올 돈 얼마야', '이번 달 나갈 돈 얼마야', '다음 주 들어올 돈 얼마야'].every((q) => k(q) === 'money'),
    ['이번 달 들어올 돈 얼마야', '이번 달 나갈 돈 얼마야'].map((q) => `${q} → ${k(q)}`),
  )
}

// ---------- D-829 AI 비서가 없는 계정도 어디서 말해도 같은 길 — 찾기 · 오른쪽 판의 말을 오늘 대화창이 받는다 ----------
{
  const { commandHandoff } = await import('../command/handoff')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const cust = (q: string) => commandHandoff(q, D, { allowAssistant: false, basic: true, toToday: true, clients: cs })
  const says = ['오늘 일정 뭐 있어', '이번 달 매출 얼마야', '한솔테크 전화번호 뭐야', '내일 오후 3시 한솔테크 미팅 일정에 넣어 줘', '사업자등록증은 어디서 떼', '100만 원의 10%는 얼마야', '뭐라고 말하면 돼?', '서류 덜 받은 업체 어디야', '택시비 2만 원 비용으로 적어 줘']
  const bad = says.filter((q) => {
    const h = cust(q)
    return !h || !h.path.startsWith('/?ask=') || decodeURIComponent(h.path.slice('/?ask='.length)) !== q || !h.label.startsWith('오늘에서 바로 하기')
  })
  check("D-829 구독 고객이 찾기 · 오른쪽 판에서 한 말(일정 · 돈 · 업체 한 줄 · 할 일 넣기 · 발급처 · 셈 · 도움말 · 목록 · 비용 적기) → 오늘 대화창으로 넘김(/?ask=말 그대로 · '오늘에서 바로 하기')", bad.length === 0, bad.map((q) => `${q} → ${JSON.stringify(cust(q))}`))
  check(
    "D-829 넘기지 않는 것은 예전 그대로: 넘길 곳을 안 준 대화창(toToday 없음)은 그 자리에서 답 · 화면 열기는 그 화면으로 · 인사 · 말끝 없는 약속 · 묻는 꼴의 수금은 그 대화창이 · 대표 계정은 AI 비서로",
    commandHandoff('오늘 일정 뭐 있어', D, { allowAssistant: false, basic: true, clients: cs }) === null && cust('문의하고 싶어')?.path === '/support' && cust('안녕') === null && cust('금요일 세무사 통화') === null && cust('한솔테크 잔금 받았어') === null &&
      commandHandoff('오늘 일정 뭐 있어', D, { allowAssistant: true, toToday: false, clients: cs })?.path.startsWith('/assistant?ask=') === true && cust('글자 크게 해 줘')?.setting?.key === 'text-scale',
    [cust('문의하고 싶어')?.path, cust('안녕'), cust('금요일 세무사 통화'), cust('한솔테크 잔금 받았어')],
  )
}

// ---------- D-830 음성 말투 빈칸 — 한글로 말한 금액 · 시각 · 업체 이름만 · 약속 취소 · 말끝 없는 메모 · 지출 ----------
{
  const { normalizeSpoken, moneyOf } = await import('../command/spoken')
  const { commandHandoff } = await import('../command/handoff')
  const D = '2026-12-09' // 수요일
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const p = (q: string, basic = false) => planCommand(q, { today: D, clients: cs, basic })
  const k = (q: string, basic = false) => {
    const x = p(q, basic)
    return !x ? 'null' : x.kind === 'client' ? `client:${x.ask.kind}` : x.kind === 'open' ? `open:${x.path}` : x.kind === 'account' ? `account:${x.ask.kind}` : x.kind
  }
  const won = (q: string) => moneyOf(normalizeSpoken(q)).map((m) => m.won)
  const mw = (q: string) => {
    const x = p(q)
    return x?.kind === 'money-write' ? x.cmd : null
  }
  check(
    "D-830 한글로 말한 금액: '만 오천 원' = 15,000 · '만오천원' · '삼만 오천 원' = 35,000(예전에는 3만 · 5천 두 조각) · '만 원' = 10,000 · '이것만 원해' 는 그대로 · '2만 5천 원' 그대로",
    won('택시비 만 오천 원 썼어').join() === '15000' && won('만오천원').join() === '15000' && won('택시비 삼만 오천 원 썼어').join() === '35000' && won('커피 만 원 썼어').join() === '10000' && won('이것만 원해').length === 0 && won('2만 5천 원').join() === '25000' && won('주유비 육만 원').join() === '60000',
    ['택시비 만 오천 원 썼어', '만오천원', '택시비 삼만 오천 원 썼어', '커피 만 원 썼어', '이것만 원해'].map((q) => `${q} → ${won(q).join('+')}`),
  )
  check(
    "D-830 쓴 돈: '택시비 만오천원 썼어' → 15,000원 한 번 누르게 · 말끝 없는 '점심값 2만 원 · 회비 3만원' 도 한 번 누르게(바로 적지 않음) · '컨설팅비 300만 원 · 월급 600만 원' 은 쓴 돈으로 읽지 않음",
    mw('택시비 만오천원 썼어')?.amount === 15000 && mw('택시비 만오천원 썼어')?.ask === true && mw('점심값 2만 원')?.amount === 20000 && mw('점심값 2만 원')?.ask === true && mw('점심값 2만 원')?.kind === 'expense' && mw('회비 3만원')?.ask === true && mw('컨설팅비 300만 원') === null && mw('월급 600만 원') === null &&
      commandHandoff('점심값 2만 원', D, { allowAssistant: true, clients: cs }) === null,
    [mw('택시비 만오천원 썼어'), mw('점심값 2만 원'), mw('컨설팅비 300만 원')],
  )
  const t3 = p('음 내일 세 시에 한솔테크 미팅 잡아 줘')
  const t12 = p('내일 열두 시 점심 약속')
  const tc = p('3시에 다움에너지 통화 넣어 줘')
  check(
    "D-830 시각: '세 시에 · 열두 시 · 두 시 반' → 3시 · 12시 · 2시 반(한시도 · 임시는 그대로) · 날짜 없이 시각만 말한 '3시에 ○○ 통화 넣어 줘' 는 오늘 할 일 · '…다고 적어 줘' 는 아님",
    normalizeSpoken('내일 세 시에 미팅') === '내일 3시에 미팅' && normalizeSpoken('두 시 반에 통화') === '2시 반에 통화' && normalizeSpoken('열두 시 점심') === '12시 점심' && normalizeSpoken('한시도 못 쉬었어') === '한시도 못 쉬었어' && normalizeSpoken('임시 저장') === '임시 저장' &&
      t3?.kind === 'todo' && t3.items[0].content === '3시 한솔테크 미팅' && t3.items[0].date === '2026-12-10' && t12?.kind === 'todo' && t12.ask === true && t12.items[0].content.startsWith('12시') &&
      tc?.kind === 'todo' && !tc.ask && tc.items[0].date === D && tc.items[0].content === '3시 다움에너지 통화' && k('한솔테크 대표님이 3시에 전화 달라고 하셨다고 적어 줘') !== 'todo',
    [t3, t12, tc],
  )
  const bare = p('한솔테크')
  const what = p('한솔테크 어떤 회사야')
  check(
    "D-830 업체 이름만: '한솔테크 · 한솔테크는? · 다움에너지요' → 그 업체 한눈에 한 장(전화 · 다음 할 일 · 서류 · 돈) · 두 글자 앞부분('한솔')은 받지 않음 · 찾기 · 다른 대화창은 가로채지 않음 · '○○ 어떤 회사야' → 업종 · 직원 수 · 설립일 · 영업 단계",
    bare?.kind === 'client' && bare.ask.kind === 'info' && bare.ask.bare === true && bare.ask.fields.includes('phone') && k('한솔테크는?') === 'client:info' && k('다움에너지요') === 'client:info' && k('한솔') === 'null' &&
      commandHandoff('한솔테크', D, { allowAssistant: true, clients: cs }) === null && commandHandoff('한솔테크', D, { allowAssistant: false, basic: true, toToday: true, clients: cs }) === null &&
      what?.kind === 'client' && what.ask.kind === 'info' && what.ask.fields.join() === 'industry,staff,founded,stage' && !what.ask.bare,
    [bare, what],
  )
  const c1 = p('내일 미팅 취소해 줘')
  const c2 = p('한솔테크 미팅 취소됐어')
  check(
    "D-830 약속 취소: '내일 미팅 취소해 줘 · ○○ 미팅 취소됐어' → 지우지 않고 지우는 곳 안내(일정) · '방금 거 취소해 줘' 는 되돌리기 그대로 · '미팅 취소해도 돼?' · '취소됐다고 메모해 줘' 는 아님",
    c1?.kind === 'refuse' && c1.cmd.cancel === true && c1.cmd.target === 'todo' && c2?.kind === 'refuse' && c2.cmd.clientId === 'c1' && k('방금 거 취소해 줘') === 'undo' && k('미팅 취소해도 돼?') === 'null' && k('한솔테크 미팅 취소됐다고 메모해 줘') === 'memo',
    [c1, c2, k('미팅 취소해도 돼?')],
  )
  const m1 = p('한솔테크 메모 대표님이 다음 달에 다시 연락 달라고 하심')
  const m2 = p('메모: 견적서 금요일까지 보내기')
  check(
    "D-830 말끝 없는 메모: '○○ 메모 …' · '메모: …' → 메모('메모' 앞은 업체 이름뿐일 때만) · '○○ 메모 뭐 있어 · 메모 보여 줘 · 메모 기능 있어 · 오늘 회의 메모 정리해 줘' 는 아님",
    m1?.kind === 'memo' && m1.cmd.clientId === 'c1' && m1.cmd.content === '대표님이 다음 달에 다시 연락 달라고 하심' && m2?.kind === 'memo' && m2.cmd.clientId === null && m2.cmd.content === '견적서 금요일까지 보내기' &&
      k('한솔테크 메모 뭐 있어') !== 'memo' && k('한솔테크 메모 보여 줘') !== 'memo' && k('메모 기능 있어') !== 'memo' && k('오늘 회의 메모 정리해 줘') !== 'memo',
    [m1, m2, k('한솔테크 메모 뭐 있어'), k('오늘 회의 메모 정리해 줘')],
  )
  check(
    "D-830 그 밖의 흔한 말: '내일 오전에 뭐 있어 · 금요일 오후에 뭐 있지' → 그날 일정 · '뒤로' → 뒤로 가기 · '화면이 너무 좁아 / 넓어' → 본문 폭 · '무슨 기능 있어' → 도움말 · '시작하는 법 알려 줘' → 사용법 안내 · '내 상담 링크 뭐야' → 기초 7가지 · 고객 계정 '언제까지 쓸 수 있어' → 이용 기간(대표 계정은 보통 물음)",
    k('내일 오전에 뭐 있어') === 'schedule' && k('금요일 오후에 뭐 있지') === 'schedule' && k('뒤로') === 'nav' && k('화면이 너무 좁아') === 'setting' && k('화면이 너무 넓어') === 'setting' && k('무슨 기능 있어') === 'help' && k('시작하는 법 알려 줘') === 'open:/guide' &&
      k('내 상담 링크 뭐야') === 'open:/marketing/basics' && k('언제까지 쓸 수 있어', true) === 'account:plan' && k('언제까지 쓸 수 있어') === 'null' && k('앞으로') === 'null',
    ['내일 오전에 뭐 있어', '뒤로', '화면이 너무 좁아', '무슨 기능 있어', '시작하는 법 알려 줘', '내 상담 링크 뭐야'].map((q) => `${q} → ${k(q)}`),
  )
}

// ---------- D-831 한 마디에 두 가지 일 — 마디로 나눠 같은 길잡이가 차례로 읽는다 ----------
{
  const { compoundParts } = await import('../command/compound')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const cp = (q: string, basic = false) => compoundParts(q, { today: D, clients: cs, basic })
  const show = (q: string, basic = false) => {
    const x = cp(q, basic)
    return x ? x.map((y) => `${y.plan.kind}:${y.text}`).join(' | ') : 'null'
  }
  const want: [string, string][] = [
    ['택시비 2만 원 비용으로 적고 내일 오전 10시 세무사 통화 일정에 넣어 줘', 'money-write:택시비 2만 원 비용으로 적어 줘 | todo:내일 오전 10시 세무사 통화 일정에 넣어 줘'],
    ['오늘 일정 알려 주고 한솔테크 전화번호도 알려 줘', 'schedule:오늘 일정 알려 줘 | client:한솔테크 전화번호도 알려 줘'],
    ['한솔테크 통화했어 그리고 다움에너지 서류 뭐 남았는지 알려 줘', 'todo-edit:한솔테크 통화했어 | client:다움에너지 서류 뭐 남았는지 알려 줘'],
    ['이번 달 매출 얼마야 그리고 미수금 있는 업체도 알려 줘', 'money:이번 달 매출 얼마야 | list:미수금 있는 업체도 알려 줘'],
    ['한솔테크는 2차 미팅으로 옮기고 다움에너지는 보류로 해 줘', 'stage:한솔테크는 2차 미팅으로 옮겨 줘 | stage:다움에너지는 보류로 해 줘'],
    ['글자 크게 하고 테마 초록으로 바꿔 줘', 'setting:글자 크게 해 줘 | setting:테마 초록으로 바꿔 줘'],
    ['내일 3시에 한솔테크 미팅 잡고 다움에너지 서류 요청 문자 보여 주고 이번 달 매출도 알려 줘', 'todo:내일 3시에 한솔테크 미팅 잡아 줘 | client:다움에너지 서류 요청 문자 보여 줘 | money:이번 달 매출도 알려 줘'],
  ]
  check(
    "D-831 이어 말한 일은 마디로: '…적고 …넣어 줘' · '…알려 주고 …도 알려 줘' · '… 그리고 …' · 세 마디까지 — 마디마다 같은 길잡이가 읽고, '…고' 말끝은 시키는 말끝으로 되돌린다",
    want.every(([q, w]) => show(q) === w),
    want.filter(([q, w]) => show(q) !== w).map(([q]) => `${q} → ${show(q)}`),
  )
  const carry = cp('한솔테크 미팅 내일 3시로 잡고 서류 요청 문자도 보여 줘')
  const fact = cp('한솔테크 직원 수 15명으로 바꾸고 매출 30억으로 적어 줘')
  const memo = cp('한솔테크 전화번호 알려 줘 그리고 메모해 줘 내일 다시 연락하기로 함')
  const free = cp('한솔테크 통화했어 그리고 오늘 일정 알려 줘')
  check(
    "D-831 업체 이어받기: 뒤 마디에 이름이 없으면 앞 마디의 업체로('서류 요청 문자도 보여 줘' · '메모해 줘 …') — '매출 30억으로 적어 줘' 는 내 장부가 아니라 그 회사 칸(D-800) · 업체와 상관없는 말('오늘 일정')은 그대로",
    carry?.[1].plan.kind === 'client' && carry[1].text.startsWith('한솔테크(주) ') && fact?.[1].plan.kind === 'client-edit' && fact[1].text === '한솔테크(주) 매출 30억으로 적어 줘' && memo?.[1].plan.kind === 'memo' && memo[1].plan.cmd.clientId === 'c1' &&
      free?.[1].plan.kind === 'schedule' && free[1].text === '오늘 일정 알려 줘',
    [carry?.[1], fact?.[1], memo?.[1], free?.[1]],
  )
  const keepOne = [
    '내일 3시 한솔테크 미팅 넣고 금요일 다움에너지 방문도 넣어 줘', // 할 일만 이어 말한 것 — 할 일 길잡이가 한 판으로
    '한솔테크 메모해 줘 대표님이 서류 보내 주고 다음 주에 보기로 함', // 메모 글 안의 '…주고'
    '한솔테크 메모해 줘 대표님이 자료 정리해 주고 내일 3시에 미팅 넣어 달라고 하심', // 들은 말
    '한솔테크 대표님이 계약서 보내 주고 다음 주에 미팅 잡자고 하셨어',
    '내일 한솔테크에 서류 보내 주고 계약서 받기 일정에 넣어 줘', // 할 일 한 줄 안의 '…주고'
    '오늘 일정 알려 주고 싶은데 어떻게 해',
    '오늘 일정 알려 주고 한솔테크 열어 줘', // 화면을 옮기는 말이 끼면 나누지 않는다
    '한솔테크 열어 주고 전화번호 알려 줘',
    '콘텐츠 3개 뽑아 주고 그중에 제일 좋은 걸로 스레드 글 써 줘', // 앞 결과를 가리키는 말
    '한솔테크 전화번호랑 주소 알려 줘',
    '오늘 일정 뭐 있어',
    '한솔테크 계약금 받았어 그리고 다움에너지는 아직이야', // 한쪽이 안 읽히면 한 말로
  ]
  check(
    "D-831 나누지 않는 말: 할 일만 이어 말한 것(한 판 여러 줄) · 메모 글 · 들은 말 속의 '…주고' · 할 일 한 줄 안의 '…주고' · 화면을 옮기는 말 · 앞 결과를 가리키는 말('그중에') · 한쪽이 안 읽히는 말 · 한 가지만 시킨 말",
    keepOne.every((q) => cp(q) === null),
    keepOne.filter((q) => cp(q) !== null).map((q) => `${q} → ${show(q)}`),
  )
  check(
    "D-831 메모가 낀 말: '…옮기고 …알려 주고 메모해 줘 <적을 글>' 은 '메모해 줘' 앞에서만 나눈다(적을 글 안의 '…주고' · '…하셨어' 는 그대로 메모에) · '<글>이라고 메모해 줘' 꼴은 통째로 메모",
    show('한솔테크 2차 미팅으로 옮기고 전화번호 알려 주고 메모해 줘 다음 주에 견적서 보내기로 함') === 'stage:한솔테크 2차 미팅으로 옮겨 줘 | client:한솔테크(주) 전화번호 알려 줘 | memo:한솔테크(주) 메모해 줘 다음 주에 견적서 보내기로 함' &&
      show('한솔테크 2차 미팅으로 옮기고 메모해 줘 대표님이 다음 주에 보자고 하셨어') === 'stage:한솔테크 2차 미팅으로 옮겨 줘 | memo:한솔테크(주) 메모해 줘 대표님이 다음 주에 보자고 하셨어' &&
      show('택시비 2만 원 비용으로 적고 한솔테크 메모해 줘 미팅 다녀옴 서류 받아 주고 다음 주 재방문') === 'money-write:택시비 2만 원 비용으로 적어 줘 | memo:한솔테크 메모해 줘 미팅 다녀옴 서류 받아 주고 다음 주 재방문' &&
      cp('한솔테크 서류 요청해 주고 기다리는 중이라고 메모해 줘') === null && cp('한솔테크 대표님이 자료 정리해 주고 연락 준다고 메모해 줘') === null,
    [show('한솔테크 2차 미팅으로 옮기고 전화번호 알려 주고 메모해 줘 다음 주에 견적서 보내기로 함'), show('한솔테크 서류 요청해 주고 기다리는 중이라고 메모해 줘')],
  )
  check(
    "D-831 고객 계정도 같은 길(닫힌 모듈로 가는 마디가 끼면 나누지 않는다) · 메모 뒤에 '그리고' 로 이은 일은 나눈다",
    show('오늘 일정 알려 주고 한솔테크 전화번호도 알려 줘', true) === 'schedule:오늘 일정 알려 줘 | client:한솔테크 전화번호도 알려 줘' && cp('오늘 일정 알려 주고 급여 계산기 열어 줘', true) === null &&
      show('한솔테크 메모해 줘 대표님 부재중 그리고 내일 다시 전화하기 일정에 넣어 줘') === 'memo:한솔테크 메모해 줘 대표님 부재중 | todo:내일 한솔테크(주) 다시 전화하기 일정에 넣어 줘', // D-956 뒤 마디의 '다시 …' 에 앞 마디의 업체
    [show('오늘 일정 알려 주고 한솔테크 전화번호도 알려 줘', true), show('한솔테크 메모해 줘 대표님 부재중 그리고 내일 다시 전화하기 일정에 넣어 줘')],
  )
}

// ---------- D-832 한 해 돈 한 장 · 마케팅 · 영업 · 서류 말 빈칸 ----------
{
  const { moneyYearResult } = await import('../command/askCommand')
  const { commandSubject } = await import('../homeAsk/homeOpen')
  const { searchScreens, SCREEN_ALIASES } = await import('../../content/screenSearch')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const p = (q: string, basic = false) => planCommand(q, { today: D, clients: cs, basic })
  const k = (q: string, basic = false) => {
    const x = p(q, basic)
    return !x ? 'null' : x.kind === 'client' ? `client:${x.ask.kind}` : x.kind === 'open' ? `open:${x.path}` : x.kind === 'list' ? `list:${x.ask.key}` : x.kind
  }
  const exp = (date: string, amount: number) => ({ id: `e${date}`, date, name: '쓴 돈', category: 'etc' as const, amount, currency: 'KRW' as const, payMethod: '', memo: '', clientId: '', createdAt: '', updatedAt: '' })
  const inc = (date: string, amount: number) => ({ id: `i${date}`, date, name: '강의료', category: 'lecture' as const, amount, received: true, memo: '', clientId: '', createdAt: '', updatedAt: '' })
  const input = { records: [], subscriptions: [], expenses: [exp('2026-03-05', 100_000), exp('2026-11-20', 50_000), exp('2025-07-01', 70_000)], settings: DEFAULT_SETTINGS, incomes: [inc('2026-03-10', 1_000_000), inc('2026-12-01', 500_000), inc('2025-08-08', 300_000)] }
  const months = (y: number) => Array.from({ length: 12 }, (_, i) => monthSummary(input, `${y}-${String(i + 1).padStart(2, '0')}`, D))
  const a26 = moneyAsk('올해 얼마 벌었어', D)
  const a25 = moneyAsk('작년 매출 얼마였어', D)
  const r26 = a26 ? moneyYearResult(a26, months(2026), D) : null
  const r25 = a25 ? moneyYearResult(a25, months(2025), D) : null
  const rAll = moneyYearResult(moneyAsk('올해 남는 돈 얼마야', D)!, months(2026), D)
  const sumRecv = months(2026).reduce((s, m) => s + m.revenue.received, 0)
  check(
    "D-832 한 해 돈 한 장: '올해 얼마 벌었어' → 올해(2026년) · 12월까지 · 들어온 돈 = 달 요약을 더한 값(150만) · 숫자 있는 달만 한 줄씩 · '작년 매출 얼마였어' → 작년(2025년) 30만 · '올해 남는 돈' = 들어온 돈 − 나간 돈",
    a26?.year === 2026 && a26.focus === 'revenue' && r26?.title === '올해(2026년) · 12월까지 — 들어온 돈 1,500,000원' && sumRecv === 1_500_000 && r26.rows.filter((r) => /^\d+월$/.test(r.label)).map((r) => r.label).join() === '12월,3월' &&
      a25?.year === 2025 && r25?.title === '작년(2025년) — 들어온 돈 300,000원' && rAll.rows.some((r) => r.label.startsWith('남는 돈') && r.value === '1,350,000원') && rAll.links[0].path === '/money' && /달마다 숫자를 더했어요/.test((rAll.notes ?? []).join(' ')),
    [r26?.title, r25?.title, rAll.rows],
  )
  check(
    "D-832 한 해로 답하지 않는 말은 예전 그대로(대화가): 분기 · 반기 · 내년 · 견주는 말('작년보다 늘었어') · 업체 이름이 있으면 그 회사 매출('○○ 올해 매출 얼마야')",
    moneyAsk('3분기 매출 얼마야', D) === null && moneyAsk('상반기 비용 얼마야', D) === null && moneyAsk('내년 매출 얼마야', D) === null && moneyAsk('작년보다 매출 얼마나 늘었어', D) === null && k('한솔테크 올해 매출 얼마야') === 'client:info' && moneyAsk('2025년 매출 얼마야', D)?.year === 2025 && moneyAsk('2031년 매출 얼마야', D) === null && moneyAsk('이번 달 매출 얼마야', D)?.year === undefined,
    [moneyAsk('3분기 매출 얼마야', D), k('한솔테크 올해 매출 얼마야')],
  )
  check(
    "D-832 잘못 알아듣던 말: '오늘 한 일 적어 줘 · 써 줘' 는 '한 일' 이라는 할 일을 만들지 않고 오늘 한 일 한 장 · '오늘 할 일 적어 줘' 는 예전 그대로 · '○○ 서류 다시 요청해 줘' → 요청 문구 · '올린 서류 넣어 줘' → 고객이 올린 서류 한 장",
    k('오늘 한 일 적어 줘') === 'week' && k('어제 한 일 써 줘') === 'week' && k('오늘 한 일 정리해서 적어 줘') === 'week' && k('오늘 할 일 적어 줘') !== 'week' && k('오늘 통화한 일 적어 줘') !== 'week' && k('한솔테크 서류 다시 요청해 줘') === 'client:text' && k('한솔테크 서류 한 번 더 요청해 줘') === 'client:text' &&
      k('올린 서류 넣어 줘') === 'inbox' && k('받은 서류 서류함에 넣어 줘') === 'inbox' && k('한솔테크 서류 넣어 줘') !== 'inbox',
    ['오늘 한 일 적어 줘', '오늘 할 일 적어 줘', '한솔테크 서류 다시 요청해 줘', '올린 서류 넣어 줘'].map((q) => `${q} → ${k(q)}`),
  )
  check(
    "D-832 이름으로 부르지 않는 곳: '고객 모으는 법 알려 줘 · 마케팅 뭐부터 해야 해' → 기초 7가지 · '내 분야는 세무 컨설팅이야 · 내 채널 알려 주고 싶어' → 내 정보('○○ 분야는 …' 는 아님) · '잘 터지는 주제 뭐야' → 뜨는 주제 화면 · '계약한 업체 어디야' → 계약 고객 목록 · '비용 뭐가 제일 많아' → 돈 한 장",
    k('고객 모으는 법 알려 줘') === 'open:/marketing/basics' && k('마케팅 뭐부터 해야 해') === 'open:/marketing/basics' && k('내 분야는 세무 컨설팅이야') === 'open:/me' && k('내 채널 알려 주고 싶어') === 'open:/me' && k('한솔테크 분야는 제조업이야') === 'null' &&
      k('잘 터지는 주제 뭐야') === 'open:/marketing/youtube' && k('계약한 업체 어디야') === 'list:stage' && k('계약한 고객 보여 줘') === 'list:stage' && k('비용 뭐가 제일 많아') === 'money' && k('고객 모으는 법 알려 줘', true) === 'open:/marketing/basics',
    ['고객 모으는 법 알려 줘', '내 분야는 세무 컨설팅이야', '잘 터지는 주제 뭐야', '계약한 업체 어디야'].map((q) => `${q} → ${k(q)}`),
  )
  {
    const { normalizeSpoken } = await import('../command/spoken')
    const edit = p('한솔테크 직원 수 열다섯 명으로 바꿔 줘')
    check(
      "D-832 우리말 수: '열다섯 명 · 스무 명 · 스물두 명 · 열두 명' → 15명 · 20명 · 22명 · 12명('세 명 · 다섯 개' 는 예전 그대로 · 세는 말이 없으면 그대로) · '○○ 직원 수 열다섯 명으로 바꿔 줘' → 15명",
      normalizeSpoken('직원 열다섯 명') === '직원 15명' && normalizeSpoken('스무 명 뽑으면') === '20명 뽑으면' && normalizeSpoken('직원 스물두 명으로 바꿔 줘') === '직원 22명으로 바꿔 줘' && normalizeSpoken('열두 명') === '12명' && normalizeSpoken('청년 세 명 뽑으면') === '청년 3명 뽑으면' &&
        normalizeSpoken('콘텐츠 다섯 개 뽑아 줘') === '콘텐츠 5개 뽑아 줘' && normalizeSpoken('서른 즈음에') === '서른 즈음에' && normalizeSpoken('열심히 한 명') === '열심히 1명' && edit?.kind === 'client-edit' && JSON.stringify(edit.cmd).includes('15'),
      [normalizeSpoken('직원 열다섯 명'), normalizeSpoken('열심히 한 명'), edit],
    )
  }
  check(
    "D-832 화면 찾기: '내가 쓴 글 어디 있어 · 써 둔 대본 보여 줘' → 내 콘텐츠(다르게 부르는 말 · '어디 있어' 도 여는 말)",
    commandSubject('내가 쓴 글 어디 있어') === '내가 쓴 글' && commandSubject('써 둔 대본 보여 줘') === '써 둔 대본' && commandSubject('상담신청함 어디 있어') === '상담신청함' && commandSubject('이 서류 어디서 떼') === null && (SCREEN_ALIASES['mk-make'] ?? []).includes('내가 쓴 글') && typeof searchScreens === 'function',
    [commandSubject('내가 쓴 글 어디 있어'), commandSubject('써 둔 대본 보여 줘')],
  )
}

// ---------- D-833 이어 묻기 — 앞 말의 업체 · 때를 이어받아 온전한 말로 ----------
{
  const { followUp } = await import('../command/followUp')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }, { id: 'c3', companyName: '선한식품' }]
  const ctx = { today: D, clients: cs }
  const fu = (prev: string, now: string, gap = 1000, c: typeof ctx & { basic?: boolean; focusClientId?: string } = ctx) => followUp(now, { q: prev, at: 0 }, gap, c)?.text ?? null
  const carry: [string, string, string | null][] = [
    ['한솔테크 전화번호 뭐야', '주소는?', '한솔테크(주) 주소는?'],
    ['한솔테크 전화번호 뭐야', '서류는 뭐 남았어?', '한솔테크(주) 서류는 뭐 남았어?'],
    ['한솔테크 전화번호 뭐야', '거기 대표 이름 뭐야', '한솔테크(주) 대표 이름 뭐야'],
    ['한솔테크 전화번호 뭐야', '최근에 뭐 했어', '한솔테크(주) 최근에 뭐 했어'],
    ['한솔테크 전화번호 뭐야', '입금 안내 문자 보여 줘', '한솔테크(주) 입금 안내 문자 보여 줘'],
    ['한솔테크 전화번호 뭐야', '정책자금 돼?', '한솔테크(주) 정책자금 돼?'],
  ]
  check(
    "D-833 업체 이어받기: '○○ 전화번호 뭐야' 다음 '주소는? · 서류는 뭐 남았어? · 거기 대표 이름 뭐야 · 최근에 뭐 했어 · 입금 안내 문자 보여 줘 · 정책자금 돼?' → 그 업체 이름을 붙인 온전한 말",
    carry.every(([a, b, w]) => fu(a, b) === w),
    carry.filter(([a, b, w]) => fu(a, b) !== w).map(([a, b]) => `${a} ▶ ${b} → ${fu(a, b)}`),
  )
  const notCarry: [string, string][] = [
    ['한솔테크 전화번호 뭐야', '잔금 받았어'], // 바꾸는 말은 이어받지 않는다
    ['한솔테크 전화번호 뭐야', '메모해 줘 내일 은행 가기'],
    ['한솔테크 전화번호 뭐야', '2차 미팅으로 옮겨 줘'],
    ['한솔테크 전화번호 뭐야', '직원 수 15명으로 바꿔 줘'],
    ['한솔테크 전화번호 뭐야', '오늘 일정 뭐 있어'], // 그 말만으로 읽히는 말
    ['한솔테크 전화번호 뭐야', '고마워'],
    ['한솔테크 전화번호 뭐야', '몇 시야'],
    ['한솔테크 전화번호 뭐야', '다움에너지'], // 업체 이름만 — 한눈에 한 장 그대로
    ['오늘 일정 뭐 있어', '주소는?'], // 앞 말에 업체가 없다
  ]
  check(
    "D-833 이어받지 않는 말: 바꾸는 말(수금 · 메모 · 영업 단계 · 정보 고치기 — 말한 적 없는 업체에 적지 않는다) · 그 말만으로 읽히는 말 · 업체 이름만 · 앞 말에 업체가 없을 때 · 10분이 지난 앞 말 · [+] 로 업체를 골라 둔 때(길잡이가 스스로 그 업체로)",
    notCarry.every(([a, b]) => fu(a, b) === null) && fu('한솔테크 전화번호 뭐야', '주소는?', 11 * 60 * 1000) === null && fu('한솔테크 전화번호 뭐야', '주소는?', 1000, { ...ctx, focusClientId: 'c2' }) === null,
    notCarry.filter(([a, b]) => fu(a, b) !== null).map(([a, b]) => `${a} ▶ ${b} → ${fu(a, b)}`),
  )
  const swap: [string, string, string | null][] = [
    ['오늘 일정 뭐 있어', '내일은?', '내일 일정 뭐 있어'],
    ['오늘 일정 뭐 있어', '그럼 다음 주는?', '다음 주 일정 뭐 있어'],
    ['이번 달 매출 얼마야', '지난달은?', '지난달 매출 얼마야'],
    ['이번 달 매출 얼마야', '11월은?', '11월 매출 얼마야'],
    ['올해 얼마 벌었어', '작년은?', '작년 얼마 벌었어'],
    ['이번 주 한 일 정리해 줘', '지난주는?', '지난주 한 일 정리해 줘'],
    ['한솔테크 전화번호 뭐야', '다움에너지는?', '다움에너지 전화번호 뭐야'],
    ['한솔테크 전화번호 뭐야', '다움에너지도', '다움에너지 전화번호 뭐야'],
    ['한솔테크 서류 뭐 남았어', '선한식품은?', '선한식품 서류 뭐 남았어'],
    // 앞 말이 바꾸는 말이면 때 · 업체를 바꿔 다시 하지 않는다
    ['한솔테크 2차 미팅으로 옮겨 줘', '다움에너지도', null],
    ['내일 3시 한솔테크 미팅 일정에 넣어 줘', '모레는?', null],
    ['택시비 2만 원 비용으로 적어 줘', '어제는?', null],
    ['서류 덜 받은 업체 어디야', '내일은?', null],
  ]
  check(
    "D-833 때 · 업체만 바꿔 묻기: '오늘 일정 뭐 있어' ▶ '내일은?' · '이번 달 매출 얼마야' ▶ '지난달은? · 11월은?' · '올해 얼마 벌었어' ▶ '작년은?' · '○○ 전화번호 뭐야' ▶ '△△는? · △△도' — 앞 말이 바꾸는 말(영업 단계 · 할 일 · 비용 적기)이면 하지 않는다",
    swap.every(([a, b, w]) => fu(a, b) === w),
    swap.filter(([a, b, w]) => fu(a, b) !== w).map(([a, b]) => `${a} ▶ ${b} → ${fu(a, b)}`),
  )
  check(
    "D-833 고객 계정도 같은 길 · 닫힌 판정 물음은 이어받지 않는다",
    fu('한솔테크 전화번호 뭐야', '주소는?', 1000, { ...ctx, basic: true }) === '한솔테크(주) 주소는?' && fu('한솔테크 전화번호 뭐야', '정책자금 돼?', 1000, { ...ctx, basic: true }) === null && fu('오늘 일정 뭐 있어', '내일은?', 1000, { ...ctx, basic: true }) === '내일 일정 뭐 있어',
    [fu('한솔테크 전화번호 뭐야', '정책자금 돼?', 1000, { ...ctx, basic: true })],
  )
}

// ---------- D-857 이어 묻기 넓히기 — 갈래 · 숫자만 바꿔 묻기 · 때 말 없는 앞 물음 · 낱말만 물은 업체 일 ----------
{
  const { followUp } = await import('../command/followUp')
  const { planCommand } = await import('../command/router')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }, { id: 'c3', companyName: '선한식품' }]
  const ctx = { today: D, clients: cs }
  const fu = (prev: string, now: string, c: typeof ctx & { opensScreen?: (s: string) => boolean } = ctx) => followUp(now, { q: prev, at: 0 }, 1000, c)?.text ?? null
  const bad = (rows: [string, string, string | null][]) => rows.filter(([a, b, w]) => fu(a, b) !== w).map(([a, b]) => `${a} ▶ ${b} → ${fu(a, b)}`)
  const topic: [string, string, string | null][] = [
    ['이번 달 식비 얼마 썼어', '교통비는?', '이번 달 교통비 얼마 썼어'],
    ['이번 달 매출 얼마야', '비용은?', '이번 달 비용 얼마야'],
    ['이번 달 매출 얼마야', '남는 돈은?', '이번 달 남는 돈 얼마야'],
    ['이번 달 얼마 썼어', '식비는?', '이번 달 식비 얼마 썼어'],
    ['이번 주 택시비 얼마 썼어', '커피값은?', '이번 주 커피값 얼마 썼어'],
    ['이번 달 식비 얼마 썼어', '매출은?', '이번 달 매출 얼마야'],
    // 갈래로 읽히지 않는 말 · 맞장구는 이어받지 않는다
    ['이번 달 매출 얼마야', '날씨는?', null],
    ['이번 달 매출 얼마야', '그건?', null],
    ['이번 달 매출 얼마야', '15일은?', null],
  ]
  check(
    "D-857 갈래만 바꿔 묻기: '이번 달 식비 얼마 썼어' ▶ '교통비는?' · '이번 달 매출 얼마야' ▶ '비용은? · 남는 돈은?' · '택시비 얼마 썼어' ▶ '커피값은?' — 앞 물음의 때 그대로 · 갈래가 아닌 말('날씨는? · 그건?')은 이어받지 않는다",
    bad(topic).length === 0,
    bad(topic),
  )
  const amount: [string, string, string | null][] = [
    ['한솔테크 청년 2명 뽑으면 얼마 받아', '3명은?', '한솔테크 청년 3명 뽑으면 얼마 받아'],
    ['한솔테크 청년 2명 뽑으면 얼마 받아', '세 명은?', '한솔테크 청년 3명 뽑으면 얼마 받아'],
    ['가지급금 3억이면 손실 얼마야', '5억이면?', '가지급금 5억이면 손실 얼마야'],
    ['퇴직금 5억 근속 20년 세금 얼마야', '10억이면?', '퇴직금 10억 근속 20년 세금 얼마야'],
    ['퇴직금 5억 근속 20년 세금 얼마야', '30년은?', '퇴직금 5억 근속 30년 세금 얼마야'],
    ['한솔테크 청년 2명 뽑으면 얼마 받아', '다움에너지는?', '다움에너지 청년 2명 뽑으면 얼마 받아'],
    // 단위가 다른 숫자 · 적는 말 뒤의 숫자는 이어받지 않는다(적은 것을 다시 적지 않는다)
    ['한솔테크 청년 2명 뽑으면 얼마 받아', '5억은?', null],
    ['택시비 2만 원 비용으로 적어 줘', '3만 원은?', null],
    ['한솔테크 매출 30억으로 적어 줘', '50억은?', null],
  ]
  check(
    "D-857 숫자만 바꿔 묻기: 설계서 · 계산을 물은 뒤 '3명은? · 세 명은? · 5억이면? · 30년은?' → 그 숫자만 바꾼 말 · 업체만 바꿔 묻기도 · 단위가 다르거나 앞 말이 적는 말이면 이어받지 않는다",
    bad(amount).length === 0,
    bad(amount),
  )
  const when: [string, string, string | null][] = [
    ['이따 뭐 있어', '내일은?', '내일 뭐 있어'],
    ['일정 뭐 있어', '내일은?', '내일 일정 뭐 있어'],
    ['할 일 뭐 있어', '모레는?', '모레 할 일 뭐 있어'],
    ['매출 얼마야', '지난달은?', '지난달 매출 얼마야'],
    ['급한 거 뭐야', '내일은?', '내일 일정 뭐 있어'],
    ['오늘 브리핑해 줘', '내일은?', '내일 일정 뭐 있어'],
    ['밀린 일 뭐야', '내일은?', '내일 일정 뭐 있어'],
    ['오늘 일정 뭐 있어', '다음 주 월요일은?', '다음 주 월요일 일정 뭐 있어'],
    ['오늘 일정 뭐 있어', '15일은?', '15일 일정 뭐 있어'],
    ['오늘 일정 뭐 있어', '주말은?', '주말 일정 뭐 있어'],
    // 날 수('3일 동안')는 날짜가 아니다 · 여러 업체 목록 · 바꾸는 말은 때를 바꿔 다시 하지 않는다
    ['오늘 일정 뭐 있어', '3일 동안은?', null],
    ['서류 덜 받은 업체 어디야', '내일은?', null],
    ['세무사 통화 내일로 미뤄 줘', '15일은?', null],
  ]
  const schedOf = (q: string | null) => {
    const p = q ? planCommand(q, ctx) : null
    return p?.kind === 'schedule' ? `${p.query.from}~${p.query.to}` : ''
  }
  check(
    "D-857 때 말 없이 물은 뒤 '내일은?' · 날짜로만 읽히는 때 말('다음 주 월요일은? · 15일은? · 주말은?') · 브리핑 뒤 '내일은?' 은 그날 일정 — 고친 말이 그 날짜로 읽힌다",
    bad(when).length === 0 && schedOf(fu('이따 뭐 있어', '내일은?')) === '2026-12-10~2026-12-10' && schedOf(fu('오늘 일정 뭐 있어', '다음 주 월요일은?')) === '2026-12-14~2026-12-14' && schedOf(fu('오늘 일정 뭐 있어', '15일은?')) === '2026-12-15~2026-12-15' && schedOf(fu('오늘 일정 뭐 있어', '주말은?')) === '2026-12-12~2026-12-13',
    [...bad(when), schedOf(fu('이따 뭐 있어', '내일은?')), schedOf(fu('오늘 일정 뭐 있어', '주말은?'))],
  )
  const carry: [string, string, string | null][] = [
    ['한솔테크 전화번호 뭐야', '서류는?', '한솔테크(주) 서류 뭐 있어'],
    ['한솔테크 전화번호 뭐야', '돈은?', '한솔테크(주) 받을 돈 알려 줘'],
    ['한솔테크 전화번호 뭐야', '매출은?', '한솔테크(주) 매출 알려 줘'],
    ['한솔테크 전화번호 뭐야', '일정은?', '한솔테크(주) 할 일 알려 줘'],
    ['한솔테크 전화번호 뭐야', '대표는?', '한솔테크(주) 대표 이름 알려 줘'],
    ['한솔테크 전화번호 뭐야', '영업 단계는?', '한솔테크(주) 영업 단계는?'],
    ['한솔테크 전화번호 뭐야', '맞는 지원사업은?', '한솔테크(주) 맞는 지원사업은?'],
    ['한솔테크 전화번호 뭐야', '청년 2명 뽑으면 얼마 받아', '한솔테크(주) 청년 2명 뽑으면 얼마 받아'],
    ['한솔테크 전화번호 뭐야', '열어 줘', '한솔테크(주) 열어 줘'],
    ['한솔테크 전화번호 뭐야', '말하기 대본 보여 줘', '한솔테크(주) 말하기 대본 보여 줘'],
    ['한솔테크 전화번호 뭐야', '서류 올리기 링크 줘', '한솔테크(주) 서류 올리기 링크 줘'],
    ['한솔테크 열어 줘', '다움에너지도', '다움에너지 열어 줘'],
    // 여러 업체를 묻는 말 · 메뉴 화면을 여는 말 · 내가 쓴 글 · 적는 말은 앞 말의 업체로 끌고 가지 않는다
    ['한솔테크 전화번호 뭐야', '서류 덜 받은 업체는?', null],
    ['한솔테크 전화번호 뭐야', '설정 열어 줘', null],
    ['한솔테크 전화번호 뭐야', 'AI 비서 열어 줘', null],
    ['한솔테크 전화번호 뭐야', '화면 넓게 해 줘', null],
    ['한솔테크 전화번호 뭐야', '써 둔 대본 보여 줘', null],
    ['한솔테크 전화번호 뭐야', '계약 완료로 옮겨 줘', null],
    ['한솔테크 전화번호 뭐야', '그건?', null],
    ['한솔테크 전화번호 뭐야', '주말은?', null],
  ]
  check(
    "D-857 낱말만 물은 업체 일: '○○ 전화번호 뭐야' ▶ '서류는? · 돈은? · 매출은? · 일정은? · 영업 단계는? · 맞는 지원사업은?' · 그 업체 화면 열기('열어 줘 · 말하기 대본 보여 줘 · 서류 올리기 링크 줘') — 여러 업체 물음 · 메뉴 화면 · 내가 쓴 글 · 적는 말은 끌고 가지 않는다",
    bad(carry).length === 0,
    bad(carry),
  )
  // 이어받은 말은 읽는 답 · 화면 열기로만 읽힌다 — 쓰는 갈래가 되지 않는다
  const WRITE = new Set(['todo', 'todo-edit', 'fee', 'stage', 'client-edit', 'sent-tick', 'doc-tick', 'memo', 'money-write', 'undo', 'setting', 'refuse'])
  const prevs = ['한솔테크 전화번호 뭐야', '한솔테크 잔금 받았어', '한솔테크 2차 미팅으로 옮겨 줘', '택시비 2만 원 비용으로 적어 줘', '세무사 통화 내일로 미뤄 줘', '이번 달 매출 얼마야', '오늘 일정 뭐 있어', '한솔테크 청년 2명 뽑으면 얼마 받아']
  const says = ['내일은?', '3만 원은?', '5명은?', '다움에너지도', '서류는?', '돈은?', '적어 줘', '옮겨 줘', '받았어', '보냈어', '끝냈어', '미뤄 줘', '지워 줘', '2차 미팅으로', '계약했어', '메모는?', '열어 줘', '교통비는?']
  const wrote = prevs.flatMap((a) => says.filter((b) => WRITE.has(planCommand(fu(a, b) ?? '', ctx)?.kind ?? '')).map((b) => `${a} ▶ ${b} → ${fu(a, b)}`))
  // 고른 업체(AI 비서에 묶인 업체 · [+])가 있을 때 이름 없이 조언을 구한 말은 남은 일 한 장으로 가로채지 않는다(그 업체 자료로 대화가 답한다) — 이름을 말했으면 그대로 한 장
  const focusCtx = { ...ctx, focusClientId: 'c1' }
  check(
    "D-857 고른 업체가 있을 때 '이 업체 다음에 뭐 하면 돼? · 뭐 하면 좋을까' 는 규칙 한 장이 가로채지 않는다(대화로) · '이제 뭐 해야 돼 · 받을 돈 얼마야' 와 이름을 말한 '한솔테크 지금 뭐 하면 돼' 는 그대로 한 장",
    planCommand('이 업체 다음에 뭐 하면 돼?', focusCtx) === null && planCommand('뭐 하면 좋을까', focusCtx) === null && planCommand('이제 뭐 해야 돼', focusCtx)?.kind === 'client' && planCommand('받을 돈 얼마야', focusCtx)?.kind === 'client' && planCommand('한솔테크 지금 뭐 하면 돼', ctx)?.kind === 'client',
    [planCommand('이 업체 다음에 뭐 하면 돼?', focusCtx)?.kind, planCommand('이제 뭐 해야 돼', focusCtx)?.kind],
  )
  check("D-857 이어받은 말이 쓰는 일이 되지 않는다(앞 말 8 × 뒷말 18) · 그 말만으로 열리는 메뉴 화면이 있으면 업체 화면으로 이어받지 않는다(opensScreen)", wrote.length === 0 && fu('한솔테크 전화번호 뭐야', '메모 보여 줘') === '한솔테크(주) 메모 보여 줘' && fu('한솔테크 전화번호 뭐야', '메모 보여 줘', { ...ctx, opensScreen: () => true }) === null, [...wrote, fu('한솔테크 전화번호 뭐야', '메모 보여 줘')])
}

// ---------- D-858 쓴 돈 이름 넓히기 — '보험료 · 임대료 · 월세 · 접대비 · 급여 얼마 나갔어' 가 이번 달 전체 · 급여 계산으로 답하지 않게 ----------
{
  const { planCommand } = await import('../command/router')
  const ctx = { today: '2026-12-09', clients: [{ id: 'c1', companyName: '한솔테크(주)' }] }
  const wordOf = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'money' ? (p.ask.spend?.word ?? p.ask.spend?.category ?? '(전체)') : (p?.kind ?? 'null')
  }
  const named: [string, string][] = [
    ['이번 달 보험료 얼마 썼어', '보험'], ['월세 얼마 나갔어', '월세'], ['이번 달 임대료 얼마 썼어', '임대'], ['카드 수수료 얼마 나갔어', '수수'],
    ['접대비 얼마 썼어', '접대'], ['이번 달 인건비 얼마 썼어', '인건'], ['이번 달 급여 얼마 나갔어', '급여'], ['지난달 월급 얼마 줬어', '월급'], ['이번 주 보험료 얼마 나갔어', '보험'],
  ]
  const kept: [string, string][] = [
    ['월급 600인데 세금 얼마 나가', 'salary'], ['급여 얼마 줘야 해', 'salary'], ['대표 급여 얼마가 좋아', 'salary'], ['이번 달 월급 얼마야', 'salary'],
    ['수수료 얼마야', 'null'], ['이번 달 비용 얼마야', '(전체)'], ['이번 달 얼마 썼어', '(전체)'], /* D-882 '음료' 는 쓴 돈 이름으로 읽지 않지만, 조건이 붙은 말이라 전체 비용으로도 답하지 않는다(대화로) */ ['음료 얼마 썼어', 'null'], ['월급 300만 원 줬어', 'money-write'], ['급여 300만 원 비용으로 적어 줘', 'money-write'],
  ]
  // 없을 때의 글 — 조사는 받침을 보고('커피값으로 · 월급으로 · 택시비로 · 월세로') · 따옴표 낱말 뒤 '이/가'
  const { spendAsk, spendResult, helpResult } = await import('../command/askCommand')
  const none = (q: string) => spendResult(spendAsk(q, '2026-12-09')!, [])
  check(
    "D-858 쓴 돈이 없을 때의 글: '커피값으로 · 월급으로 · 택시비로 · 월세로 적힌 것이 없어요'(전에는 '커피값로') · \"이름에 '보험'이 든 줄만\" · 도움말에 이어 묻기 한 줄",
    /커피값으로 적힌/.test(none('커피값 얼마 썼어').title) && /월급으로 적힌/.test(none('지난달 월급 얼마 줬어').title) && /택시비로 적힌/.test(none('택시비 얼마 썼어').title) && /월세로 적힌/.test(none('월세 얼마 나갔어').title) && none('보험료 얼마 썼어').notes?.some((n) => n.includes("'보험'이 든 줄만")) === true && none('택시비 얼마 썼어').notes?.some((n) => n.includes("'택시'가 든 줄만")) === true && helpResult(true).notes?.some((n) => n.includes('이어서 짧게')) === true,
    [none('커피값 얼마 썼어').title, none('지난달 월급 얼마 줬어').title, none('보험료 얼마 썼어').notes],
  )
  check(
    "D-858 쓴 돈 이름: '보험료 · 임대료 · 수수료 얼마 썼어' · '월세 얼마 나갔어' · '접대비 얼마 썼어'(대비 ≠ 견주는 말) · '급여 · 인건비 · 월급 얼마 나갔어' → 그 이름의 줄만(전에는 이번 달 전체 · 급여 계산) · 급여 계산('월급 600인데 세금') · 받을 돈일 수 있는 '수수료 얼마야' · 돈 적기는 그대로",
    named.every(([q, w]) => wordOf(q) === w) && kept.every(([q, w]) => wordOf(q) === w),
    [...named, ...kept].filter(([q, w]) => wordOf(q) !== w).map(([q]) => `${q} → ${wordOf(q)}`),
  )
}

// ---------- D-860 조언을 구하는 말은 규칙 한 장이 가로채지 않는다(대화로) ----------
{
  const { planCommand } = await import('../command/router')
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const k = (q: string, extra: Record<string, unknown> = {}) => planCommand(q, { today: '2026-12-09', clients: cs, ...extra })?.kind ?? 'null'
  const advice = ['고객이 계약 망설이면 뭐라고 해야 돼', '대표님한테 뭐라고 말하면 좋을까', '컨설팅 비용 얼마로 하는 게 좋아', '수수료는 보통 얼마 받아', '직원 10명인데 받을 수 있는 지원금 뭐 있어', '견적 얼마로 낼까', '미수금 어떻게 받아']
  // 이름을 말한 조언 · 까닭 물음도 업체 한 줄이 아니다
  const adviceNamed = ['한솔테크 잔금 독촉해도 될까', '한솔테크 직원 수가 왜 줄었지', '한솔테크 매출 얼마나 올려야 해', '한솔테크 주소로 뭐 보내면 좋을까', '한솔테크 다음 약속 언제로 잡을까', '한솔테크 다음 미팅 때 뭐 가져가야 해', '한솔테크 대표 성격 어때', '한솔테크 영업 단계 어떻게 올려', '한솔테크 잔금 언제 달라고 해야 해']
  const keptNamed: [string, string][] = [['한솔테크 전화번호 맞아?', 'client'], ['한솔테크 잔금 얼마 남았어', 'client'], ['한솔테크 직원 몇 명이야', 'client'], ['한솔테크 다음 약속 언제야', 'client'], ['한솔테크 뭐 해야 돼', 'client'], ['한솔테크 서류 뭐 남았어', 'client'], ['한솔테크 어때', 'client']]
  const adviceFocus = ['이번 주에 고객한테 뭐라고 연락하면 좋을까', '수수료는 보통 얼마 받아', '미수금 어떻게 받아', '오늘 회의 내용 요약해 줘', '이 업체 다음에 뭐 하면 돼?']
  // 그대로 규칙이 받아야 하는 말(가까운 꼴)
  const kept: [string, string, Record<string, unknown>?][] = [
    ['뭐라고 말하면 돼?', 'help'], ['여기서 뭐라고 시키면 돼', 'help'], ['이번 달 비용 얼마야', 'money'], ['고용지원금 되는 업체 어디야', 'list'], ['정책자금 받을 수 있는 곳 어디야', 'list'],
    ['한솔테크 대표가 지난번에 뭐라고 말했어', 'history'], ['한솔테크 최근에 뭐 했어', 'history'], ['한솔테크 미수금 얼마야', 'client'], ['한솔테크 상황 요약해 줘', 'client'], ['받을 돈 얼마야', 'client', { focusClientId: 'c1' }],
  ]
  check(
    "D-860 조언을 구하는 말('고객이 망설이면 뭐라고 해야 돼 · 비용 얼마로 하는 게 좋아 · 수수료는 보통 얼마 받아 · 미수금 어떻게 받아 · 직원 10명인데 받을 수 있는 지원금')은 도움말 · 돈 · 목록 · 지난 기록 · 업체 한 줄이 가로채지 않는다(고른 업체가 있어도 · 구독 고객도) — 가까운 꼴의 진짜 물음은 그대로",
    advice.every((q) => k(q) === 'null' && k(q, { basic: true }) === 'null') && adviceNamed.every((q) => k(q) === 'null') && keptNamed.every(([q, w]) => k(q) === w) && adviceFocus.every((q) => k(q, { focusClientId: 'c1' }) === 'null') && kept.every(([q, w, x]) => k(q, x ?? {}) === w),
    [...advice.filter((q) => k(q) !== 'null').map((q) => `${q} → ${k(q)}`), ...adviceNamed.filter((q) => k(q) !== 'null').map((q) => `${q} → ${k(q)}`), ...keptNamed.filter(([q, w]) => k(q) !== w).map(([q]) => `${q} → ${k(q)}`), ...adviceFocus.filter((q) => k(q, { focusClientId: 'c1' }) !== 'null').map((q) => `[고른 업체] ${q} → ${k(q, { focusClientId: 'c1' })}`), ...kept.filter(([q, w, x]) => k(q, x ?? {}) !== w).map(([q, w, x]) => `${q} → ${k(q, x ?? {})}(바라는 것 ${w})`)],
  )
}

// ---------- D-861 날짜를 묻는 말 — 날짜 말 읽기 · 공휴일 표 그대로 한 장 ----------
{
  const { planCommand } = await import('../command/router')
  const { nowResult } = await import('../command/nowCommand')
  const ctx = { today: '2026-12-09', clients: [{ id: 'c1', companyName: '한솔테크(주)' }] }
  const d = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'now' && p.ask.what === 'date' ? `${p.ask.iso}${p.ask.until ? ' until' : ''}${p.ask.name ? ` ${p.ask.name}` : ''}` : (p?.kind ?? 'null')
  }
  const title = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'now' ? nowResult(p.ask, [], new Date(2026, 11, 9, 10, 0)).title : ''
  }
  const asks: [string, string][] = [
    ['이번 주 금요일이 며칠이야', '2026-12-11'], ['다음 주 월요일 며칠이야', '2026-12-14'], ['내일 무슨 요일이지', '2026-12-10'], ['15일이 무슨 요일이야', '2026-12-15'],
    ['크리스마스가 무슨 요일이야', '2026-12-25 성탄절'], ['12월 25일 무슨 요일이야', '2026-12-25 성탄절'], ['설날 언제야', '2027-02-07 설날'], ['올해 설날 언제야', '2026-02-17 설날'],
    ['다음 공휴일 언제야', '2026-12-25 성탄절'], ['월말까지 며칠 남았어', '2026-12-31 until'], ['올해 며칠 남았어', '2026-12-31 until'], ['설날까지 며칠 남았어', '2027-02-07 until 설날'],
  ]
  // 날짜가 아니라 일을 묻는 말 · 시계 · 업체 일은 그대로
  const kept: [string, string][] = [['오늘 며칠이야', 'now'], ['지금 몇 시야', 'now'], ['부가세 신고 언제까지야', 'null'], ['미팅 언제야', 'null'], ['월급날 언제야', 'null'], ['다음 약속 언제야', 'schedule'], ['한솔테크 계약 언제 끝나', 'client'], ['언제야', 'null'], ['그게 언제야', 'null'], ['금요일 회식 언제야', 'null'], ['내일 병원 언제야', 'null'], ['크리스마스 파티 언제야', 'null'], ['금요일 세미나가 며칠이야', 'null'], ['이번 달 얼마나 남았어', 'null'], ['올해 얼마나 남았어', 'null']]
  check(
    "D-861 날짜를 묻는 말: '이번 주 금요일이 며칠이야 · 크리스마스가 무슨 요일이야 · 설날 언제야 · 다음 공휴일 언제야 · 월말까지 며칠 남았어' → 날짜 한 장(전에는 규칙 답 없음) · 일을 묻는 말('부가세 신고 언제까지야 · 미팅 언제야')과 시계 · 업체 물음은 그대로",
    asks.every(([q, w]) => d(q) === w) && kept.every(([q, w]) => d(q) === w),
    [...asks, ...kept].filter(([q, w]) => d(q) !== w).map(([q]) => `${q} → ${d(q)}`),
  )
  check(
    "D-861 날짜 한 장의 글: '12월 11일 금요일 — 모레' · '12월 25일 금요일 · 성탄절 — 16일 뒤' · '2027년 2월 7일 일요일 · 설날 — 60일 뒤' · '월말까지 22일 남았어요 — 12월 31일 목요일' · 지난 날은 'n일 전'",
    title('이번 주 금요일이 며칠이야') === '12월 11일 금요일 — 모레' && title('크리스마스가 무슨 요일이야') === '12월 25일 금요일 · 성탄절 — 16일 뒤' && title('설날 언제야') === '2027년 2월 7일 일요일 · 설날 — 60일 뒤' && title('월말까지 며칠 남았어') === '월말까지 22일 남았어요 — 12월 31일 목요일' && /전$/.test(title('올해 설날 언제야')),
    [title('이번 주 금요일이 며칠이야'), title('크리스마스가 무슨 요일이야'), title('설날 언제야'), title('월말까지 며칠 남았어'), title('올해 설날 언제야')],
  )
}

// ---------- D-862 쉬는 날 묻기 · '…원 나왔어' · '이번 달 얼마 남았어' ----------
{
  const { planCommand } = await import('../command/router')
  const { nowResult } = await import('../command/nowCommand')
  const ctx = { today: '2026-12-09', clients: [{ id: 'c1', companyName: '한솔테크(주)' }] }
  const k = (q: string) => {
    const p = planCommand(q, ctx)
    if (!p) return 'null'
    if (p.kind === 'now') return p.ask.what === 'date' ? `date:${p.ask.iso}${p.ask.rest ? ':rest' : ''}` : p.ask.what === 'holidays' ? `hol:${p.ask.from}~${p.ask.to}` : p.ask.what
    if (p.kind === 'money-write') return `write:${p.cmd.kind}:${p.cmd.name}:${p.cmd.amount}:${p.cmd.date}:${p.cmd.ask ? 'ask' : 'now'}`
    if (p.kind === 'money') return `money:${p.ask.ym}:${p.ask.focus}`
    return p.kind
  }
  const title = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'now' ? nowResult(p.ask, [], new Date(2026, 11, 9, 10, 0)).title : ''
  }
  const rest: [string, string][] = [
    ['내일 쉬는 날이야', 'date:2026-12-10:rest'], ['내일 공휴일이야', 'date:2026-12-10:rest'], ['25일 빨간 날이야', 'date:2026-12-25:rest'], ['크리스마스 쉬어', 'date:2026-12-25:rest'],
    ['토요일 쉬나', 'date:2026-12-12:rest'], ['오늘 무슨 날이야', 'date:2026-12-09:rest'], ['내일 쉬어?', 'date:2026-12-10:rest'],
    ['이번 주에 쉬는 날 있어', 'hol:2026-12-07~2026-12-13'], ['이번 달 공휴일 뭐 있어', 'hol:2026-12-01~2026-12-31'], ['다음 달 공휴일 뭐 있어', 'hol:2027-01-01~2027-01-31'], ['내년 공휴일 뭐 있어', 'hol:2027-01-01~2027-12-31'],
  ]
  // 쉰다는 말 · 업체 · 일을 묻는 말 · 앞서 있던 날짜 물음은 그대로
  const restKept: [string, string][] = [['내일 쉬어', 'null'], ['한솔테크 쉬는 날이야', 'null'], ['내일 휴가야', 'todo'], ['내일 미팅 쉬어', 'null'], ['다음 공휴일 언제야', 'date:2026-12-25'], ['이번 주 금요일이 며칠이야', 'date:2026-12-11']]
  check(
    "D-862 쉬는 날 묻기: '내일 쉬는 날이야 · 25일 빨간 날이야 · 크리스마스 쉬어 · 토요일 쉬나 · 오늘 무슨 날이야' → 그 날 한 장 · '이번 주에 쉬는 날 있어 · 이번 달 공휴일 뭐 있어 · 내년 공휴일' → 그 기간 공휴일 · '내일 쉬어'(쉰다는 말) · 업체 · 휴가는 받지 않음(D-955 '내일 휴가야' 는 쉬는 날 한 장이 아니라 넣을 할 일 판 — 한 번 누르게)",
    rest.every(([q, w]) => k(q) === w) && restKept.every(([q, w]) => k(q) === w),
    [...rest, ...restKept].filter(([q, w]) => k(q) !== w).map(([q]) => `${q} → ${k(q)}`),
  )
  check(
    "D-862 쉬는 날 답 글: '12월 10일 목요일 — 평일이에요(공휴일 아님)' · '12월 25일 금요일 · 성탄절 — 공휴일이에요(쉬는 날)' · '12월 12일 토요일 — 주말이에요' · '이번 달 공휴일 1일 — …성탄절' · '이번 주 공휴일은 없어요 — 다음은 …'",
    title('내일 쉬는 날이야') === '12월 10일 목요일 — 평일이에요(공휴일 아님)' &&
      title('크리스마스 쉬어') === '12월 25일 금요일 · 성탄절 — 공휴일이에요(쉬는 날)' &&
      title('토요일 쉬나') === '12월 12일 토요일 — 주말이에요' &&
      title('이번 달 공휴일 뭐 있어') === '이번 달 공휴일 1일 — 12월 25일 금요일 · 성탄절' &&
      title('이번 주에 쉬는 날 있어') === '이번 주 공휴일은 없어요 — 다음은 12월 25일 금요일 · 성탄절',
    [title('내일 쉬는 날이야'), title('크리스마스 쉬어'), title('토요일 쉬나'), title('이번 달 공휴일 뭐 있어'), title('이번 주에 쉬는 날 있어')],
  )
  const bill: [string, string][] = [
    ['택시비 2만 원 나왔어', 'write:expense:택시비:20000:2026-12-09:ask'], ['어제 택시비 2만 원 나왔어', 'write:expense:택시비:20000:2026-12-08:ask'],
    ['수리비 30만 원 들었어', 'write:expense:수리비:300000:2026-12-09:ask'], ['점심값 만 원 나왔어', 'write:expense:점심값:10000:2026-12-09:ask'],
  ]
  const billKept: [string, string][] = [['견적 300만 원 나왔어', 'null'], ['세금 300만 원 나왔어', 'null'], ['매출 500만 원 나왔어', 'null'], ['결과 나왔어', 'null'], ['내일 택시비 2만 원 나왔어', 'null']]
  check(
    "D-862 '택시비 2만 원 나왔어 · 수리비 30만 원 들었어' → [쓴 돈으로 적기] 한 번(바로 적지 않음) · 견적 · 세금 · 매출 · 결과가 '나왔다' 는 말은 쓴 돈이 아님",
    bill.every(([q, w]) => k(q) === w) && billKept.every(([q, w]) => k(q) === w),
    [...bill, ...billKept].filter(([q, w]) => k(q) !== w).map(([q]) => `${q} → ${k(q)}`),
  )
  const left: [string, string][] = [
    ['이번 달 얼마 남았어', 'money:2026-12:all'], ['지난달 얼마 남았지', 'money:2026-11:all'], ['이번 달 돈 얼마 남았어', 'money:2026-12:all'], ['이번 달 남는 게 얼마야', 'money:2026-12:all'], ['11월 얼마 남았어', 'money:2026-11:all'],
    ['받을 돈 얼마 남았어', 'money:2026-12:receivable'],
  ]
  // 고맙다는 인사는 끝낸 할 일이 아니다(전에는 '수고했어' 가 '수고' 가 든 할 일 끝내기로 읽혔다) · 한 일을 말한 것은 그대로
  const thanks: [string, string][] = [['수고했어', 'null'], ['오늘도 수고했어', 'null'], ['고생했어', 'null'], ['수고 많았어', 'null'], ['애썼어', 'null'], ['퇴근했어', 'null'], ['피곤했어', 'null'], ['도착했어', 'null'], ['깜빡했어', 'null'], ['세무사 통화했어', 'todo-edit'], ['신고했어', 'todo-edit'], ['서류 제출했어', 'todo-edit']]
  check("D-862 '수고했어 · 고생했어 · 애썼어 · 퇴근했어 · 피곤했어 · 도착했어' 는 할 일 끝내기가 아니다 · '세무사 통화했어 · 신고했어 · 서류 제출했어' 는 그대로 끝내기", thanks.every(([q, w]) => k(q) === w), thanks.filter(([q, w]) => k(q) !== w).map(([q]) => `${q} → ${k(q)}`))
  const leftKept: [string, string][] = [['이번 달 얼마나 남았어', 'null'], ['이번 달 서류 얼마 남았어', 'null'], ['무료 기간 얼마 남았어', 'null'], ['얼마 남았어', 'null'], ['올해 얼마 남았어', 'null'], ['이번 달 할 일 얼마 남았어', 'null']]
  check(
    "D-862 '이번 달 얼마 남았어 · 지난달 얼마 남았지 · 이번 달 남는 게 얼마야' → 남는 돈 한 장 · 무엇이 남았는지 다른 이름이 있거나('서류 · 무료 기간 · 할 일') '얼마나 남았어' 는 받지 않음",
    left.every(([q, w]) => k(q) === w) && leftKept.every(([q, w]) => k(q) === w),
    [...left, ...leftKept].filter(([q, w]) => k(q) !== w).map(([q]) => `${q} → ${k(q)}`),
  )
}

// ---------- D-863 고쳐 말하기 — '아니 다움에너지 · 오늘 말고 내일 · 식비 말고 교통비' ----------
{
  const { followUp } = await import('../command/followUp')
  const { planCommand } = await import('../command/router')
  const { commandSubject } = await import('../homeAsk/homeOpen')
  const D = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }, { id: 'c3', companyName: '선한식품' }]
  const SCREENS = new Set(['스레드', '릴스', '일정', '설정', '고객 관리'])
  const findsScreen = (said: string) => SCREENS.has(commandSubject(said) ?? '')
  const ctx = { today: D, clients: cs, findsScreen, opensScreen: findsScreen }
  const fu = (prev: string, now: string) => followUp(now, { q: prev, at: 0 }, 1000, ctx)
  const tx = (prev: string, now: string) => fu(prev, now)?.text ?? null
  const bad = (rows: [string, string, string | null][]) => rows.filter(([a, b, w]) => tx(a, b) !== w).map(([a, b]) => `${a} ▶ ${b} → ${tx(a, b)}`)
  // 업체 · 때 · 갈래 · 숫자를 고쳐 말한 것 — 앞 물음에서 그것만 바꾼 말로
  const fixed: [string, string, string | null][] = [
    ['한솔테크 전화번호 뭐야', '아니 다움에너지', '다움에너지 전화번호 뭐야'],
    ['한솔테크 전화번호 뭐야', '아니야 다움에너지 거', '다움에너지 전화번호 뭐야'],
    ['한솔테크 전화번호 뭐야', '아니요 다움에너지요', '다움에너지 전화번호 뭐야'],
    ['한솔테크 전화번호 뭐야', '한솔테크 말고 다움에너지', '다움에너지 전화번호 뭐야'],
    ['한솔테크 전화번호 뭐야', '한솔테크가 아니라 선한식품', '선한식품 전화번호 뭐야'],
    ['한솔테크 서류 뭐 남았어', '다움에너지 말이야', '다움에너지 서류 뭐 남았어'],
    ['오늘 일정 뭐 있어', '아니 내일', '내일 일정 뭐 있어'],
    ['오늘 일정 뭐 있어', '아니 내일 거 말이야', '내일 일정 뭐 있어'],
    ['오늘 일정 뭐 있어', '오늘 말고 내일', '내일 일정 뭐 있어'],
    ['이번 주 일정 뭐 있어', '이번 주 말고 다음 주', '다음 주 일정 뭐 있어'],
    ['이번 달 매출 얼마야', '아니 지난달', '지난달 매출 얼마야'],
    ['이번 달 식비 얼마 썼어', '아니 교통비', '이번 달 교통비 얼마 썼어'],
    ['이번 달 식비 얼마 썼어', '식비 말고 교통비', '이번 달 교통비 얼마 썼어'],
    ['이번 달 식비 얼마 썼어', '아니 지난달 거', '지난달 식비 얼마 썼어'],
    ['한솔테크 청년 2명 뽑으면 얼마 받아', '아니 3명', '한솔테크 청년 3명 뽑으면 얼마 받아'],
    ['한솔테크 청년 2명 뽑으면 얼마 받아', '2명 말고 5명', '한솔테크 청년 5명 뽑으면 얼마 받아'],
    ['가지급금 3억이면 손실 얼마야', '아니 5억으로', '가지급금 5억이면 손실 얼마야'],
    ['내일 쉬는 날이야', '아니 모레', '모레 쉬는 날이야'],
    // 낱말이 받침으로 끝나면 '…은?'(고친 말이 내 말풍선에 그대로 보인다)
    ['한솔테크 전화번호 뭐야', '아니 이메일', '한솔테크(주) 이메일은?'],
    ['한솔테크 전화번호 뭐야', '번호 말고 주소', '한솔테크(주) 주소는?'],
    // 온전한 물음으로 고쳐 말한 것은 그 말로(앞 물음의 때는 이어받는다)
    ['한솔테크 전화번호 뭐야', '아니 다움에너지 주소', '다움에너지 주소'],
    ['이번 달 식비 얼마 썼어', '식비 말고 교통비 얼마 썼어', '이번 달 교통비 얼마 썼어'],
    // 화면 · 모듈을 열어 달라던 말을 고친 것(여는 것은 아무것도 바꾸지 않는다)
    ['스레드 열어 줘', '아니 릴스', '릴스 열어 줘'],
    ['일정 열어 줘', '일정 말고 고객 관리', '고객 관리 열어 줘'],
    ['한솔테크 정책자금 열어 줘', '아니 고용지원금', '한솔테크(주) 고용지원금 열어 줘'],
    ['한솔테크 정책자금 열어 줘', '아니 다움에너지', '다움에너지 정책자금 열어 줘'],
  ]
  check(`D-863 고쳐 말하기 ${fixed.length}쌍 — '아니 다움에너지 · 한솔테크 말고 다움에너지 · …가 아니라 …'(업체) · '아니 내일 · 오늘 말고 내일'(때) · '식비 말고 교통비'(갈래) · '아니 3명 · 5억으로'(숫자) · '아니 릴스'(화면) → 앞 물음에서 그것만 고친 말`, bad(fixed).length === 0, bad(fixed))
  check("D-863 고쳐 말한 것은 why 가 'fix' · 그냥 이어 물은 '내일은?' 은 그대로 'period'", fu('오늘 일정 뭐 있어', '아니 내일')?.why === 'fix' && fu('오늘 일정 뭐 있어', '내일은?')?.why === 'period', [fu('오늘 일정 뭐 있어', '아니 내일')?.why, fu('오늘 일정 뭐 있어', '내일은?')?.why])
  // 이어받지 않는 것 — 그만두는 말 · 따지는 말 · 인사 · 하지 말라는 말 · 화면 표에 없는 이름
  const kept: [string, string, string | null][] = [
    ['오늘 일정 뭐 있어', '아니', null], ['오늘 일정 뭐 있어', '아니야', null], ['오늘 일정 뭐 있어', '아니 됐어', null], ['오늘 일정 뭐 있어', '아니 괜찮아', null], ['오늘 일정 뭐 있어', '아니 그만', null],
    ['오늘 일정 뭐 있어', '아니 그게 아니라', null], ['한솔테크 전화번호 뭐야', '아니 그 번호가 아니야', null], ['한솔테크 전화번호 뭐야', '아니 왜 안 나와', null], ['한솔테크 전화번호 뭐야', '아니 틀렸어', null],
    ['한솔테크 전화번호 뭐야', '아니 고마워', null], ['한솔테크 전화번호 뭐야', '아니 진짜?', null], ['한솔테크 전화번호 뭐야', '아니 잠깐만', null],
    ['오늘 일정 뭐 있어', '내일 미팅 일정에 넣지 말고 메모만 해 줘', null], ['오늘 일정 뭐 있어', '보내지 말고 기다려', null],
    ['스레드 열어 줘', '아니 뭐더라', null], ['스레드 열어 줘', '아니 고마워', null], ['한솔테크 열어 줘', '아니야 그거 말고', null], ['한솔테크 열어 줘', '아니 뭐더라', null],
  ]
  check(`D-863 이어받지 않는 말 ${kept.length}쌍 — '아니 됐어 · 아니 그게 아니라 · 아니 왜 안 나와 · 아니 고마워'(전에는 '아니 그 번호가 아니야' 가 앞 업체에 붙어 업체 한 줄을 다시 냈다) · '…지 말고'(하지 말라는 말) · 화면 표에 없는 이름`, bad(kept).length === 0, bad(kept))
  // 앞 말이 쓰는 일이면 고쳐 말해도 다시 하지 않는다 · 고쳐 말한 것이 쓰는 말이면 이어받지 않는다(그 말은 길잡이가 그대로 읽는다)
  const writes = ['한솔테크 2차 미팅으로 옮겨 줘', '택시비 2만 원 적어 줘', '한솔테크 잔금 받았어', '한솔테크 메모해 줘 대표님 출장', '내일 3시 한솔테크 미팅 넣어 줘', '한솔테크 전화번호 010-1111-2222로 바꿔 줘', '한솔테크 사업자등록증 받았어', '글자 크게 해 줘']
  const fixes = ['아니 다움에너지', '아니 3만 원', '2만 원 말고 3만 원', '아니 4시', '내일 말고 모레', '아니 등기부', '아니 작게', '아니 선한식품 거 말이야']
  // D-904 앞 말이 할 일 넣기이고 때를 고쳐 말한 것('아니 4시 · 내일 말고 모레')은 방금 넣은 할 일의 때를 고치는 말로 읽는다(한 번 누르게) — 같은 일을 다시 하는 것은 여전히 0
  // D-905 돈 적기 뒤의 '아니 3만 원 · 2만 원 말고 3만 원' 도 방금 적은 돈을 고치는 말(한 번 누르게 · 다시 적지 않는다) · 할 일 뒤의 '아니 다움에너지' 는 방금 넣은 할 일의 업체
  const fixesRecent = (w: string, f: string) => {
    const r = fu(w, f)
    return !!r && r.confirm === true && ((/^방금 넣은 할 일 /.test(r.text) && planCommand(w, ctx)?.kind === 'todo') || (/^방금 적은 돈 /.test(r.text) && planCommand(w, ctx)?.kind === 'money-write'))
  }
  const redone = writes.flatMap((w) => fixes.map((f) => [w, f] as const)).filter(([w, f]) => tx(w, f) !== null && !fixesRecent(w, f)).map(([w, f]) => `${w} ▶ ${f} → ${tx(w, f)}`)
  const READ = new Set(['schedule', 'money', 'week', 'history', 'inbox', 'notices', 'brief', 'list', 'grants', 'design', 'calc', 'now', 'client', 'open'])
  const asks = ['한솔테크 전화번호 뭐야', '오늘 일정 뭐 있어', '이번 달 식비 얼마 썼어', '한솔테크 청년 2명 뽑으면 얼마 받아', '한솔테크 열어 줘', '스레드 열어 줘']
  const says = ['아니 다움에너지 2차 미팅으로 옮겨 줘', '아니 내일 3시 한솔테크 미팅 넣어 줘', '전화 말고 문자 보내 줘', '아니 택시비 2만 원 적어 줘', '아니 지워 줘', '아니 다움에너지 메모해 줘 출장', '식비 말고 교통비 3만 원 적어 줘']
  const wrote = asks.flatMap((a) => says.map((b) => [a, b] as const)).filter(([a, b]) => {
    const t = tx(a, b)
    if (t === null) return false
    const plan = planCommand(t, ctx)
    return plan ? !READ.has(plan.kind) || (plan.kind === 'client' && plan.ask.kind !== 'info' && plan.ask.kind !== 'text') : !findsScreen(t)
  }).map(([a, b]) => `${a} ▶ ${b} → ${tx(a, b)}`)
  check(`D-863 쓰는 일은 고쳐 말해도 다시 하지 않는다(앞 말 ${writes.length} × 고친 말 ${fixes.length} — 이어받음 0) · 고쳐 말한 것이 쓰는 말이면 이어받은 말이 쓰는 일이 되지 않는다(물음 ${asks.length} × 말 ${says.length})`, redone.length === 0 && wrote.length === 0, [...redone, ...wrote])
  check("D-863 10분이 지난 앞 말은 고쳐 말해도 이어받지 않는다 · 앞 말이 없으면 그대로", followUp('아니 다움에너지', { q: '한솔테크 전화번호 뭐야', at: 0 }, 11 * 60 * 1000, ctx) === null && followUp('아니 다움에너지', null, 1000, ctx) === null, [])
  // 고른 업체([+])로 이름 없이 물은 뒤 다른 업체를 말한 것 — 그 이름을 붙여 같은 물음으로 · 쓰는 말은 그대로 이어받지 않는다
  const fctx = { ...ctx, focusClientId: 'c1' }
  const ff = (prev: string, now: string) => followUp(now, { q: prev, at: 0 }, 1000, fctx)?.text ?? null
  check(
    "D-863 고른 업체가 있을 때 — '전화번호 뭐야' ▶ '아니 다움에너지 · 다움에너지는?' → '다움에너지 전화번호 뭐야' · '정책자금 열어 줘' ▶ '아니 고용지원금 · 아니 다움에너지' · 쓰는 말('…로 바꿔 줘 · 옮겨 줘') 뒤에는 이어받지 않음",
    ff('전화번호 뭐야', '아니 다움에너지') === '다움에너지 전화번호 뭐야' && ff('전화번호 뭐야', '다움에너지는?') === '다움에너지 전화번호 뭐야' && ff('서류 뭐 남았어', '아니 다움에너지 거') === '다움에너지 서류 뭐 남았어' &&
      ff('정책자금 열어 줘', '아니 고용지원금') === '고용지원금 열어 줘' && ff('정책자금 열어 줘', '아니 다움에너지') === '다움에너지 정책자금 열어 줘' &&
      ff('전화번호 010-1111-2222로 바꿔 줘', '아니 다움에너지') === null && ff('2차 미팅으로 옮겨 줘', '아니 다움에너지') === null && ff('메모해 줘 출장', '다움에너지는?') === null,
    [ff('전화번호 뭐야', '아니 다움에너지'), ff('전화번호 뭐야', '다움에너지는?'), ff('정책자금 열어 줘', '아니 고용지원금'), ff('정책자금 열어 줘', '아니 다움에너지'), ff('2차 미팅으로 옮겨 줘', '아니 다움에너지')],
  )
  check("D-863 쉬는 날 · 날짜 물음도 때만 바꿔 이어 묻는다 — '내일 쉬는 날이야' ▶ '모레는?' · '이번 달 공휴일 뭐 있어' ▶ '다음 달은?'", tx('내일 쉬는 날이야', '모레는?') === '모레 쉬는 날이야' && tx('이번 달 공휴일 뭐 있어', '다음 달은?') === '다음 달 공휴일 뭐 있어', [tx('내일 쉬는 날이야', '모레는?'), tx('이번 달 공휴일 뭐 있어', '다음 달은?')])
}

// ---------- D-865 견주어 묻기 · 가장 많이 쓴 곳 — 내 장부가 있어야 답할 수 있는 물음 ----------
{
  const { planCommand } = await import('../command/router')
  const { compareResult, compareSpendResult, topSpendResult, monthsOf } = await import('../command/moneyCompare')
  const { costInMonth, COST_CATEGORY_LABEL } = await import('../finance/financeCore')
  const D = '2026-12-10'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const p = (q: string) => planCommand(q, { today: D, clients: cs })
  // 무엇으로 읽었나 — 견주기는 '앞 기간>뒤 기간:갈래(:쓴 돈 이름)' · 많이 쓴 곳은 'top:기간'
  const rd = (q: string) => {
    const x = p(q)
    if (!x) return 'null'
    if (x.kind !== 'money') return x.kind
    const c = x.ask.compare
    if (c) return `${c.a.key}>${c.b.key}:${c.focus}${c.spend ? `:${c.spend.what}` : ''}`
    if (x.ask.top) return `top:${x.ask.top.period.key}`
    return `money:${x.ask.ym}:${x.ask.focus}${x.ask.year ? ':year' : ''}${x.ask.spend ? ':spend' : ''}`
  }
  const table: [string, string][] = [
    // 한 기간만 말하면 짝은 이번 달 · 올해
    ['지난달보다 매출 늘었어', '2026-11>2026-12:revenue'], ['지난달보다 매출 얼마나 늘었어', '2026-11>2026-12:revenue'], ['이번 달 매출 지난달보다 어때', '2026-11>2026-12:revenue'], ['지난달 대비 매출 어때', '2026-11>2026-12:revenue'],
    ['전달보다 많이 벌었어?', '2026-11>2026-12:revenue'], ['지난달보다 매출 늘었나요', '2026-11>2026-12:revenue'], ['매출 지난달이랑 비교해 줘', '2026-11>2026-12:revenue'],
    ['지난달보다 얼마나 더 썼어', '2026-11>2026-12:cost'], ['지난달보다 비용 줄었어', '2026-11>2026-12:cost'], ['지난달보다 지출 늘었어?', '2026-11>2026-12:cost'],
    ['지난달보다 남는 돈 늘었어?', '2026-11>2026-12:net'], ['지난달이랑 이번 달 남는 돈 비교해 줘', '2026-11>2026-12:net'],
    ['작년보다 매출 얼마나 늘었어', '2025>2026:revenue'], ['작년이랑 올해 매출 비교해 줘', '2025>2026:revenue'], ['전년 대비 매출 어때', '2025>2026:revenue'], ['올해 비용 작년보다 늘었어?', '2025>2026:cost'],
    // 두 기간을 말하면 그 둘(앞선 기간이 기준)
    ['지난달이랑 이번 달 매출 비교해 줘', '2026-11>2026-12:revenue'], ['11월이랑 12월 매출 비교해 줘', '2026-11>2026-12:revenue'], ['10월보다 11월 매출 늘었어?', '2026-10>2026-11:revenue'],
    // 쓴 돈 갈래 · 이름을 짚으면 그 줄만
    ['지난달보다 식비 많이 썼어?', '2026-11>2026-12:cost:식비'], ['지난달이랑 이번 달 교통비 비교해 줘', '2026-11>2026-12:cost:교통비'], ['지난달보다 접대비 많이 썼어?', '2026-11>2026-12:cost:접대비'],
    // 가장 많이 쓴 곳
    ['이번 달 제일 많이 쓴 게 뭐야', 'top:2026-12'], ['어디에 제일 많이 썼어', 'top:2026-12'], ['이번 달 어디에 돈 제일 많이 썼어', 'top:2026-12'], ['뭐에 돈이 제일 많이 나갔어', 'top:2026-12'], ['가장 큰 비용이 뭐야', 'top:2026-12'],
    ['이번 달 비용 뭐가 제일 커', 'top:2026-12'], ['지출 순위 알려 줘', 'top:2026-12'], ['지난달 지출 제일 큰 게 뭐야', 'top:2026-11'], ['올해 어디에 제일 많이 썼어', 'top:2026'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-865 견주어 묻기 · 가장 많이 쓴 곳 ${table.length}문장 — '지난달보다 매출 늘었어 · 작년이랑 올해 비교'(두 기간 · 한 기간만 말하면 짝은 이번 달 · 올해) · '지난달보다 식비 많이 썼어?'(그 줄만) · '어디에 제일 많이 썼어 · 지출 순위'(전에는 규칙 답이 없거나 '지난달보다 매출 얼마나 늘었어' 에 지난달 숫자 한 장만 냈다)`, bad.length === 0, bad)
  // 받지 않는 말 — 까닭 · 방법 · 바라는 것 · 돈 이야기가 아닌 것 · 달 요약으로 못 더하는 기간 · 업체 이름이 든 말 / 한 기간을 묻는 말은 그대로
  const kept: [string, string][] = [
    ['지난달보다 매출이 왜 줄었어', 'null'], ['매출 어떻게 늘려', 'null'], ['지난달보다 매출 늘리고 싶어', 'null'], ['매출 목표 지난달보다 올려 줘', 'null'], ['지난달보다 일이 늘었어', 'null'], ['작년보다 직원 늘었어', 'null'], ['지난달보다 고객 늘었어?', 'null'],
    ['지난달이랑 비교해 줘', 'null'], ['재작년보다 매출 늘었어', 'null'], ['내년 매출 올해보다 늘까', 'null'], ['한솔테크 작년보다 매출 늘었어', 'null'],
    ['제일 많이 쓴 기능이 뭐야', 'null'], ['제일 많이 쓴 AI 가 뭐야', 'null'], ['지난달보다 글 많이 썼어?', 'null'], ['지난달보다 AI 많이 썼어?', 'null'], ['가장 큰 비용은 정기 결제입니다', 'null'],
    ['이번 달 매출 얼마야', 'money:2026-12:revenue'], ['지난달 비용 얼마야', 'money:2026-11:cost'], ['이번 달 남는 돈 얼마야', 'money:2026-12:all'], ['올해 매출 얼마야', 'money:2026-01:revenue:year'], ['이번 달 식비 얼마 썼어', 'money:2026-12:cost:spend'], ['접대비 얼마 썼어', 'money:2026-12:cost:spend'],
    ['제일 급한 게 뭐야', 'brief'], ['가장 오래 연락 안 한 업체 어디야', 'list'],
  ]
  const kbad = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-865 받지 않는 말 ${kept.length}문장 — '왜 줄었어 · 어떻게 늘려 · 늘리고 싶어'(대화로) · 돈 이야기가 아닌 '일이 · 직원 · 고객 늘었어' · 분기 · 재작년 · 내년 · 업체 이름이 든 말 · '제일 많이 쓴 기능' / 한 기간을 묻는 말 · 브리핑 · 목록은 그대로`, kbad.length === 0, kbad)
  // 결과 한 장 — 매출 · 비용 화면의 달 요약(monthSummary) · 줄(costInMonth lines)을 읽어 빼기만 한다
  const exp = (date: string, amount: number, name: string, category: 'meal' | 'travel' | 'marketing' | 'office' | 'etc') => ({ id: `e${date}${name}`, date, name, category, amount, currency: 'KRW' as const, payMethod: '' as const, memo: '', clientId: '', createdAt: '', updatedAt: '' })
  const inc = (date: string, amount: number) => ({ id: `i${date}`, date, name: '강의료', category: 'lecture' as const, amount, received: true, memo: '', clientId: '', createdAt: '', updatedAt: '' })
  const input = {
    records: [],
    subscriptions: [],
    expenses: [exp('2026-12-03', 120_000, '점심 식비', 'meal'), exp('2026-12-05', 30_000, '택시비', 'travel'), exp('2026-12-08', 800_000, '블로그 광고', 'marketing'), exp('2026-11-11', 60_000, '회식 식비', 'meal'), exp('2026-11-20', 50_000, '택시비', 'travel'), exp('2025-07-01', 70_000, '사무용품', 'office'), exp('2026-03-05', 100_000, '세미나', 'etc')],
    settings: DEFAULT_SETTINGS,
    incomes: [inc('2026-12-01', 500_000), inc('2026-11-10', 2_000_000), inc('2026-03-10', 1_000_000), inc('2025-08-08', 300_000), inc('2025-11-08', 900_000)],
  }
  const totals = (yms: string[]) => {
    const ms = yms.map((ym) => monthSummary(input, ym, D))
    const received = ms.reduce((acc, x) => acc + x.revenue.received, 0)
    const spent = ms.reduce((acc, x) => acc + x.cost.total, 0)
    return { received, spent, net: received - spent }
  }
  const lines = (yms: string[]) => yms.flatMap((ym) => costInMonth(input, ym).lines)
  const run = (q: string) => {
    const x = p(q)
    if (x?.kind !== 'money') return null
    const c = x.ask.compare
    if (c) return c.spend ? compareSpendResult(c, lines(monthsOf(c.a)), lines(monthsOf(c.b)), D) : compareResult(c, totals(monthsOf(c.a)), totals(monthsOf(c.b)), D)
    return x.ask.top ? topSpendResult(x.ask.top, lines(monthsOf(x.ask.top.period)), (k) => COST_CATEGORY_LABEL[k]) : null
  }
  const m1 = run('지난달보다 매출 늘었어')
  const m2 = run('지난달보다 남는 돈 늘었어?')
  const y1 = run('작년보다 매출 얼마나 늘었어')
  check(
    "D-865 견준 한 장 — '지난달보다 매출 늘었어' = 달 요약의 들어온 돈 둘을 빼기만(200만 → 50만 · 150만 줄었어요 −75.0%) · 줄은 물은 것 먼저(★) + 나간 돈 · 남는 돈 · 이번 달이면 '아직 10일까지' 한 줄 · 남는 돈이 마이너스로 넘어가면 퍼센트를 붙이지 않는다 · 작년 ↔ 올해는 달 요약을 달마다 더한 값",
    m1?.title === '들어온 돈 — 지난달(11월) 2,000,000원 → 이번 달(12월) 500,000원 · 1,500,000원 줄었어요 (−75.0%)' && m1.rows.length === 3 && m1.rows[0].strong === true && m1.rows[0].label === '들어온 돈' && m1.rows[1].value === '110,000원 → 950,000원 · 840,000원 늘었어요 (+763.6%)' &&
      (m1.notes ?? []).some((n) => /아직 10일까지/.test(n)) && m1.links[0].path === '/money' && m2?.title === '남는 돈 — 지난달(11월) 1,890,000원 → 이번 달(12월) -450,000원 · 2,340,000원 줄었어요' &&
      y1?.title === '들어온 돈 — 작년(2025년) 1,200,000원 → 올해(2026년) 3,500,000원 · 2,300,000원 늘었어요 (+191.7%)',
    [m1?.title, m1?.rows, m2?.title, y1?.title],
  )
  const s1 = run('지난달보다 식비 많이 썼어?')
  const t1 = run('이번 달 어디에 돈 제일 많이 썼어')
  const t0 = run('9월 어디에 제일 많이 썼어')
  const e0 = (() => { const x = p('지난달보다 매출 늘었어'); return x?.kind === 'money' && x.ask.compare ? compareResult(x.ask.compare, { received: 0, spent: 0, net: 0 }, { received: 0, spent: 0, net: 0 }, D) : null })()
  check(
    "D-865 쓴 돈 갈래 견주기('지난달보다 식비 많이 썼어?' → 식비 6만 → 12만 · 그 줄만) · 가장 많이 쓴 곳(갈래를 큰 순서로 · 몫 % · 가장 큰 한 건 · 갈래 이름은 매출 · 비용 화면의 표) · 적힌 것이 없으면 없다고 · 두 기간 모두 0 이면 '같아요' 가 아니라 견줄 숫자가 없다고 · AI 에는 줄 이름을 보내지 않는다(갈래 합계만)",
    s1?.title === '식비 — 지난달(11월) 60,000원 → 이번 달(12월) 120,000원 · 60,000원 늘었어요 (+100.0%)' && s1.rows[1].value === '120,000원 · 1건' &&
      t1?.title === '이번 달(12월) 가장 많이 쓴 곳 — 광고 · 마케팅 800,000원(나간 돈 950,000원의 84%)' && t1.rows[0].label === '1. 광고 · 마케팅' && t1.rows[1].value === '120,000원 · 13%' && t1.rows.some((r) => r.label === '큰 한 건 · 12/8' && r.value === '블로그 광고 800,000원') &&
      !/블로그 광고|점심 식비|택시비/.test(t1.aiText) && /광고 · 마케팅: 800,000원/.test(t1.aiText) && t0?.title === '9월에 나간 돈으로 적힌 것이 없어요' && t0.rows.length === 0 &&
      /아직 견줄 숫자가 없어요/.test(e0?.title ?? '') && e0?.rows.length === 0,
    [s1?.title, t1?.title, t1?.rows, t0?.title, e0?.title],
  )
}

// ---------- D-866 하루 마무리 한 장 — 무엇인지 안 말한 '마무리' 는 할 일 끝내기가 아니다 ----------
{
  const { planCommand } = await import('../command/router')
  const { wrapResult } = await import('../command/askCommand')
  const { matchTodoEdit, todoEditCommand } = await import('../homeAsk/todoEdit')
  const D = '2026-12-10'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients: cs })
    return x?.kind === 'brief' ? (x.wrap ? 'wrap' : 'brief') : x?.kind === 'todo-edit' ? `edit:${x.cmd.action}:${x.cmd.words.join(' ')}` : (x?.kind ?? 'null')
  }
  const wraps = [
    '오늘 마무리해 줘', '하루 마무리해 줘', '오늘 하루 마무리해 줘', '오늘 하루 마무리', '하루 마무리', '오늘 업무 마무리해 줘', '오늘 일 마무리해 줘', '오늘 일과 마무리해 줘', '이제 마무리해 줘', '슬슬 마무리해 줘', '마무리해 줘',
    '퇴근 전에 정리해 줘', '퇴근 전에 뭐 남았어', '퇴근 전 정리', '퇴근해도 돼?', '오늘 마감해 줘', '하루 정리해 줘', '오늘 다 했어?', '오늘 일 다 끝났어?', '마무리 브리핑해 줘', '저녁 브리핑해 줘', '퇴근 브리핑',
    '오늘 마무리 좀 해 줄래', '오늘 마무리 부탁해요', '오늘 마무리해 주세요', '오늘은 여기까지 마무리하자', '오늘은 여기까지', '오늘 하루 어땠어',
  ]
  const badWrap = wraps.filter((q) => rd(q) !== 'wrap').map((q) => `${q} → ${rd(q)}`)
  check(`D-866 하루 마무리 ${wraps.length}문장 — '오늘 마무리해 줘 · 하루 마무리 · 퇴근 전에 정리해 줘 · 퇴근해도 돼?' 는 보기만 하는 한 장(전에는 할 일 끝내기로 읽혀 하나 남은 할 일을 끝냈다)`, badWrap.length === 0, badWrap)
  // 그대로 — 무엇을 마무리하는지 말한 것은 그 할 일 끝내기 · 글 쓰기 · 브리핑 · 일정 · 기한 목록 · 안 했다는 말
  const kept: [string, string][] = [
    ['세무사 통화 마무리해 줘', 'edit:done:세무사 통화'], ['한솔테크 견적 마무리해 줘', 'edit:done:한솔테크 견적'], ['글 마무리해 줘', 'edit:done:글'], ['회의 마무리했어', 'edit:done:회의'],
    ['오늘 할 일 다 끝내 줘', 'edit:done:'], ['오늘 할 일 다 내일로 미뤄 줘', 'edit:move:'], ['마무리 작업 내일로 미뤄 줘', 'edit:move:마무리 작업'],
    ['오늘 정리해 줘', 'brief'], ['오늘 하루 정리해 줘', 'brief'], ['오늘 브리핑해 줘', 'brief'], ['오늘 뭐 했지', 'week'], ['오늘 남은 일 뭐야', 'schedule'], ['오늘 마감 정리해 줘', 'list'],
    ['마무리 인사 써 줘', 'null'], ['보고서 마무리 언제야', 'null'], ['오늘 마무리 못 했어', 'null'], ['마무리하지 마', 'null'], ['퇴근했어', 'null'], ['수고했어', 'null'], ['연말 마무리 어떻게 해', 'null'], ['프로젝트 마무리 보고서 써 줘', 'null'],
  ]
  const badKept = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-866 그대로 ${kept.length}문장 — '세무사 통화 마무리해 줘'(그 할 일 끝내기) · '오늘 정리해 줘'(브리핑) · '마무리 인사 써 줘 · 오늘 마무리 못 했어'(받지 않음)`, badKept.length === 0, badKept)
  // 무엇인지 하나도 안 말한 끝내기 — 하나 남아 있어도 바로 끝내지 않고 고르게 · 무엇인지 말했으면 예전대로 바로
  const mk = (id: string, content: string, due: string, o: Partial<JournalEntry> = {}): JournalEntry => ({ id, entryType: 'follow_up', content, dueDate: due, entryDate: due, clientId: '', createdAt: `${due}T01:00:00.000Z`, completed: false, completedAt: null, ...o }) as JournalEntry
  const one = [mk('a', '세무사 통화', D)]
  const m = (q: string, list: JournalEntry[]) => {
    const c = todoEditCommand(q, D, cs, {})
    if (!c) return 'null'
    const r = matchTodoEdit(c, list, D, (id) => cs.find((x) => x.id === id)?.companyName ?? '')
    return `${r.picked.map((e) => e.id).join(',')}|${r.choices.map((e) => e.id).join(',')}`
  }
  check(
    "D-866 무엇인지 안 말한 '완료해 줘 · 끝내 줘 · 체크해 줘' — 남은 할 일이 하나뿐이어도 바로 끝내지 않고 한 번 누르게(전에는 그 하나를 끝냄) · 무엇인지 말한 것 · 오늘 것 · 옮기기는 그대로 바로",
    m('완료해 줘', one) === '|a' && m('끝내 줘', one) === '|a' && m('체크해 줘', one) === '|a' && m('이제 끝내 줘', one) === '|a' &&
      m('세무사 통화 완료해 줘', one) === 'a|' && m('오늘 할 일 완료해 줘', one) === 'a|' && m('오늘 할 일 다 끝내 줘', one) === 'a|' && m('내일로 미뤄 줘', one) === 'a|',
    [m('완료해 줘', one), m('끝내 줘', one), m('체크해 줘', one), m('이제 끝내 줘', one), m('세무사 통화 완료해 줘', one), m('오늘 할 일 완료해 줘', one), m('오늘 할 일 다 끝내 줘', one), m('내일로 미뤄 줘', one)],
  )
  // 한 장 — 오늘 브리핑 · 일정과 같은 값(남은 것 · 늦은 것 · 안 보낸 안내 · 오늘 한 것 · 내일) · 쓰는 일 0 · 옮기는 것은 말 한 번
  const T = '2026-12-11'
  const base = { today: D, tomorrow: T, kindWord: { money: '입금 안내' }, overdue: { count: 0, sum: 0, first: '' } }
  const full = wrapResult({
    ...base,
    clients: [{ id: 'c1', companyName: '한솔테크(주)', nextAction: '2차 미팅', nextActionDueDate: T }],
    entries: [mk('a', '세무사 통화', D), mk('b', '견적 보내기', D, { clientId: 'c1' }), mk('c', '블로그 글', D, { completed: true, completedAt: `${D}T05:00:00.000Z` }), mk('d', '잔금 청구', '2026-12-08'), mk('e', '계약서 검토', T)],
    notices: [{ companyName: '다움에너지', kind: 'money' }] as never,
    did: { total: 3, finished: 1, latest: '블로그 글' },
  })
  const clean = wrapResult({ ...base, clients: [], entries: [mk('c', '블로그 글', D, { completed: true, completedAt: `${D}T05:00:00.000Z` })], notices: [], did: { total: 1, finished: 1, latest: '블로그 글' } })
  const empty = wrapResult({ ...base, clients: [], entries: [], notices: [], did: { total: 0, finished: 0, latest: '' } })
  check(
    "D-866 하루 마무리 한 장 — 머리 '오늘 마무리 — 남은 할 일 2개 · 늦은 것 1개 · 안 보낸 안내 1건' · 줄(남은 것 ★ · 늦은 것 · 안내 · 오늘 한 것 · 내일) · '오늘 할 일 다 내일로 미뤄 줘' 는 누르는 말로만(바로 옮기지 않음) · 다 끝냈으면 그렇게 · 빈 계정",
    full.kind === 'wrap' && full.title === '오늘 마무리 — 남은 할 일 2개 · 늦은 것 1개 · 안 보낸 안내 1건' &&
      full.rows.map((r) => r.label).join('|') === '오늘 남은 할 일 2개|늦은 할 일 1개|아직 안 보낸 안내 1건|오늘 한 것 3건|내일 할 일 1개 · 약속 1건' && full.rows[0].strong === true && full.rows[0].value === '세무사 통화 외 1개' &&
      full.rows[3].value === '끝낸 할 일 1건 — 블로그 글' && full.says?.[0] === '오늘 할 일 다 내일로 미뤄 줘' && full.says?.[1] === '밀린 할 일 다 내일로 미뤄 줘' && !full.actions && full.aiText === '' &&
      clean.title === '오늘 할 일은 다 끝냈어요 — 오늘 한 것 1건' && !clean.says?.includes('오늘 할 일 다 내일로 미뤄 줘') &&
      empty.title === '오늘은 남은 일도 남긴 기록도 없어요 — 편히 마무리하세요' && empty.rows.length === 0,
    [full.title, full.rows, full.says, clean.title, empty.title],
  )
  // 한 장이 내미는 말은 길잡이가 그대로 읽는다(누르면 그 일이 된다)
  const saysOk = (full.says ?? []).every((q) => planCommand(q, { today: D, clients: cs }) !== null)
  check("D-866 한 장이 내미는 말('오늘 할 일 다 내일로 미뤄 줘 · 오늘 뭐 했지 · 내일 일정 뭐 있어')은 길잡이가 그대로 읽는다", saysOk && rd('오늘 할 일 다 내일로 미뤄 줘') === 'edit:move:', full.says)
}

// ---------- D-867 그날 준비 한 장 — '내일 준비해 줘 · 내일 뭐 챙겨야 돼' ----------
{
  const { planCommand } = await import('../command/router')
  const { prepResult } = await import('../command/prepRun')
  const { outboundNotices } = await import('../outbound')
  const { followUp } = await import('../command/followUp')
  const D = '2026-12-10'
  const T = '2026-12-11'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const rd = (q: string, basic = false) => {
    const x = planCommand(q, { today: D, clients: cs, ...(basic ? { basic: true } : {}) })
    return x?.kind === 'schedule' ? (x.query.prep ? `prep:${x.query.from}:${x.query.label}${x.query.basic ? ':basic' : ''}` : `schedule:${x.query.from}`) : (x?.kind ?? 'null')
  }
  const table: [string, string][] = [
    ['내일 준비해 줘', `prep:${T}:내일`], ['내일 뭐 준비해야 돼', `prep:${T}:내일`], ['내일 뭐 준비해야 해', `prep:${T}:내일`], ['내일 준비할 거 뭐야', `prep:${T}:내일`], ['내일 준비할 것 알려 줘', `prep:${T}:내일`],
    ['내일 미팅 준비해 줘', `prep:${T}:내일`], ['내일 미팅 뭐 준비해야 돼', `prep:${T}:내일`], ['내일 챙길 거 뭐야', `prep:${T}:내일`], ['내일 뭐 챙겨야 돼', `prep:${T}:내일`], ['내일 가져갈 거 뭐야', `prep:${T}:내일`],
    ['내일 필요한 거 뭐야', `prep:${T}:내일`], ['내일 준비물 뭐야', `prep:${T}:내일`], ['내일 일정 준비해 줘', `prep:${T}:내일`], ['내일 약속 준비해 줘', `prep:${T}:내일`], ['내일 브리핑해 줘', `prep:${T}:내일`],
    ['내일 미리 알려 줘', `prep:${T}:내일`], ['내일 거 미리 챙겨 줘', `prep:${T}:내일`], ['내일 대비해 줘', `prep:${T}:내일`], ['모레 준비해 줘', 'prep:2026-12-12:모레'], ['모레 뭐 준비해야 돼', 'prep:2026-12-12:모레'],
    ['금요일 준비해 줘', `prep:${T}:내일`], ['다음 주 월요일 미팅 준비해 줘', 'prep:2026-12-14:12/14'], ['오늘 미팅 준비해 줘', `prep:${D}:오늘`], ['내일 미팅 준비해 주세요', `prep:${T}:내일`],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-867 그날 준비 ${table.length}문장 — '내일 준비해 줘 · 내일 뭐 준비해야 돼 · 내일 챙길 거 뭐야 · 금요일 준비해 줘' → 그날 준비 한 장(전에는 규칙 답 없음) · 구독 고객은 닫힌 길을 안 내밀게 표시`, bad.length === 0 && rd('내일 준비해 줘', true) === `prep:${T}:내일:basic`, bad)
  // 그대로 — 업체를 말한 미팅 준비(대화가 판정과 함께 답한다) · 일정 묻기 · 할 일 넣기 · 방법 · 했다는 말 · 알림 이름과 겹치는 '오늘 챙길 것'
  const kept: [string, string][] = [
    ['한솔테크 미팅 준비해 줘', 'null'], ['내일 한솔테크 미팅 준비해 줘', 'null'], ['내일 일정 뭐 있어', `schedule:${T}`], ['내일 뭐 있어', `schedule:${T}`], ['내일 뭐 해야 돼', `schedule:${T}`],
    ['내일 뭐부터 하지', 'null'], ['내일 미팅 준비 할 일로 넣어 줘', 'todo'], ['내일 준비 다 했어', 'null'], ['내일 발표 준비 어떻게 해', 'null'], ['내일 미팅 자료 만들어 줘', 'null'],
    ['오늘 챙길 것', 'null'], ['오늘 챙길 거 뭐야', 'null'], ['오늘 브리핑해 줘', 'brief'], ['미팅 준비해 줘', 'null'], ['어제 준비해 줘', 'null'],
  ]
  const badKept = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-867 그대로 ${kept.length}문장 — '○○ 미팅 준비해 줘'(대화) · '내일 일정 뭐 있어'(일정) · '준비 할 일로 넣어 줘'(할 일 넣기) · '준비 어떻게 해 · 자료 만들어 줘 · 준비 다 했어'(받지 않음) · '오늘 챙길 것'(알림 이름)`, badKept.length === 0, badKept)
  // 한 장 — 그날 약속(챙길 것이 있는 업체 먼저) · 할 일 · 업체 한 줄 · 돈 탭 · 보낼 안내 판과 같은 값
  const fee = (id: string, label: string, amount: number, dueDate: string) => ({ id, serviceKey: null, kind: 'interim', label, amount, agentFee: 0, agentName: '', agentPaidAt: null, dueDate, receivedAt: null, note: '' })
  const a = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', nextAction: '오후 2시 2차 미팅', nextActionDueDate: T, fees: [fee('f2', '잔금', 3_000_000, '2026-12-01')] } as never)
  const b = normalizeClientOps({ id: 'c2', companyName: '다움에너지', nextAction: '서류 확인 통화', nextActionDueDate: T } as never)
  const mk = (id: string, content: string, due: string, o: Partial<JournalEntry> = {}): JournalEntry => ({ id, entryType: 'follow_up', content, dueDate: due, entryDate: due, clientId: '', createdAt: `${due}T01:00:00.000Z`, completed: false, completedAt: null, ...o }) as JournalEntry
  const entries = [mk('a', '세무사 통화', T), mk('b', '견적 보내기', T, { clientId: 'c1' }), mk('x', '오늘 것', D), mk('y', '끝낸 것', T, { completed: true })]
  const q = { from: T, to: T, label: '내일', prep: true }
  const ns = outboundNotices([a, b], D)
  const full = prepResult(q, entries, [a, b], ns, D)
  const basic = prepResult({ ...q, basic: true }, entries, [a, b], ns, D)
  const none = prepResult({ from: '2026-12-12', to: '2026-12-12', label: '모레', prep: true }, entries, [a, b], ns, D)
  check(
    "D-867 그날 준비 한 장 — 머리 '내일 준비 — 약속 2건 · 할 일 2개 · 챙길 것 2가지' · 챙길 것이 있는 업체 먼저(받을 날 지난 돈 · 약속 안내 아직 안 보냄) · 그날 남은 할 일만 · 말하기 대본은 만나는 약속 + 대표 계정에만 · 없으면 없다고 · AI 에 안 넘김",
    full.kind === 'prep' && full.title === '내일 준비 — 약속 2건 · 할 일 2개 · 챙길 것 2가지' && full.rows[0].label === '약속 · 한솔테크(주)' && full.rows[0].value === '오후 2시 2차 미팅 — 받을 날 지난 돈 300만원 · 약속 안내 아직 안 보냄' && full.rows[0].strong === true &&
      full.rows[1].label === '약속 · 다움에너지' && full.rows[1].value === '서류 확인 통화' && full.rows.filter((r) => r.label === '할 일').map((r) => r.value).join('|') === '세무사 통화|견적 보내기 · 한솔테크(주)' &&
      full.says?.join('|') === '한솔테크 말하기 대본 보여 줘|오늘 보낼 안내 뭐 있어' && basic.says?.join('|') === '오늘 보낼 안내 뭐 있어' && full.aiText === '' && !full.actions &&
      none.title === '모레는 잡힌 약속 · 할 일이 없어요 — 준비할 것이 없어요' && none.rows.length === 0,
    [full.title, full.rows, full.says, basic.says, none.title],
  )
  // 한 장이 내미는 말은 길잡이가 그대로 읽고 · 이어 묻기('모레는?')도 준비 장으로
  const saysOk = (full.says ?? []).every((x) => planCommand(x, { today: D, clients: cs }) !== null)
  const fu = followUp('모레는?', { q: '내일 준비해 줘', at: 1000 }, 2000, { today: D, clients: cs })
  check("D-867 한 장이 내미는 말은 길잡이가 읽는다 · '내일 준비해 줘' 다음 '모레는?' → '모레 준비해 줘'(이어 묻기)", saysOk && fu?.text === '모레 준비해 줘' && rd(fu?.text ?? '') === 'prep:2026-12-12:모레', [full.says, fu])
}

// ---------- D-868 순위 · 최고 묻기 — 있는 숫자를 줄 세우기만 ----------
{
  const { planCommand } = await import('../command/router')
  const { runListAsk } = await import('../command/listRun')
  const { bestMonthResult } = await import('../command/moneyCompare')
  const D = '2026-12-10'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients: cs })
    if (x?.kind === 'list') return x.ask.key === 'rank' ? `rank:${x.ask.by}` : `list:${x.ask.key}`
    if (x?.kind === 'money') return x.ask.best ? `best:${x.ask.best.year}:${x.ask.best.focus}${x.ask.best.worst ? ':worst' : ''}` : x.ask.top ? 'top' : x.ask.compare ? 'compare' : 'money'
    return x?.kind ?? 'null'
  }
  const table: [string, string][] = [
    ['제일 큰 고객 누구야', 'rank:contract'], ['가장 큰 고객 어디야', 'rank:contract'], ['계약 금액 제일 큰 업체 어디야', 'rank:contract'], ['우리 고객 순위 알려 줘', 'rank:contract'], ['고객 매출 순위 알려 줘', 'rank:contract'],
    ['제일 많이 받은 업체 어디야', 'rank:received'], ['돈 제일 많이 준 고객 어디야', 'rank:received'], ['매출 제일 큰 업체 어디야', 'rank:revenue'], ['매출 제일 큰 회사 어디야', 'rank:revenue'], ['직원 제일 많은 업체 어디야', 'rank:staff'],
    ['가장 오래된 고객 누구야', 'rank:oldest'], ['제일 오래된 고객 어디야', 'rank:oldest'], ['제일 최근에 계약한 업체 어디야', 'rank:newest'], ['가장 최근 계약 어디야', 'rank:newest'],
    ['가장 오래된 미수금 뭐야', 'rank:overdueAge'], ['제일 오래 밀린 돈 어디야', 'rank:overdueAge'],
    ['매출 제일 많은 달 언제야', 'best:2026:revenue'], ['올해 매출 제일 많았던 달 언제야', 'best:2026:revenue'], ['가장 많이 번 달 언제야', 'best:2026:revenue'], ['제일 잘 번 달이 언제야', 'best:2026:revenue'],
    ['올해 제일 많이 쓴 달 언제야', 'best:2026:cost'], ['지출 제일 많았던 달 언제야', 'best:2026:cost'], ['작년에 제일 많이 번 달 언제야', 'best:2025:revenue'], ['올해 매출 제일 적은 달 언제야', 'best:2026:revenue:worst'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-868 순위 · 최고 ${table.length}문장 — '제일 큰 고객 · 계약 금액 제일 큰 업체 · 매출 제일 큰 회사 · 직원 제일 많은 업체 · 가장 오래된 고객 · 가장 오래된 미수금'(줄 세운 한 장) · '매출 제일 많은 달 언제야 · 제일 많이 쓴 달'(그 해 달 순위) — 전에는 규칙 답 없음`, bad.length === 0, bad)
  // 그대로 — 받을 돈 목록(큰 순서로 나옴) · 판단('급한 · 중요한 · 좋은') · 쓴 돈 갈래 · 견주기 · 한 기간 돈 · 업체 한 줄 · 순위를 올리는 법 · 적는 말
  const kept: [string, string][] = [
    ['미수금 제일 많은 업체 어디야', 'list:unpaid'], ['미수금 제일 큰 곳 어디야', 'list:unpaid'], ['받을 돈 제일 많은 업체 어디야', 'list:unpaid'], ['제일 오래 연락 안 한 고객 누구야', 'list:care'], ['서류 제일 많이 밀린 업체 어디야', 'list:docs'],
    ['제일 급한 업체 어디야', 'null'], ['제일 중요한 고객 누구야', 'null'], ['제일 좋은 고객 누구야', 'null'], ['할 일 제일 많은 업체 어디야', 'null'], ['제일 많이 쓴 기능 뭐야', 'null'],
    ['이번 달 어디에 제일 많이 썼어', 'top'], ['가장 큰 비용이 뭐야', 'top'], ['지난달보다 매출 늘었어', 'compare'], ['올해 얼마 벌었어', 'money'], ['한솔테크 매출 얼마야', 'client'],
    ['고객 순위 어떻게 올려', 'null'], ['매출 제일 많은 달 왜 그래', 'null'], ['제일 큰 고객한테 문자 써 줘', 'null'], ['우리 회사 매출 순위 몇 등이야', 'null'], ['제일 먼저 뭐 해야 돼', 'null'],
  ]
  const badKept = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-868 그대로 ${kept.length}문장 — '미수금 제일 많은 업체'(받을 돈 목록) · '제일 급한 · 중요한 고객'(판단 — 대화로) · '어디에 제일 많이 썼어'(쓴 돈 갈래) · '매출 순위 몇 등'(전에는 이번 달 매출 한 장 — 이제 받지 않음)`, badKept.length === 0, badKept)
  // 고객 순위 한 장 — 돈 탭 · 계약 칸 · 수금 항목의 값을 줄 세우기만
  const fee = (id: string, label: string, amount: number, dueDate: string, receivedAt: string | null = null) => ({ id, serviceKey: null, kind: 'interim', label, amount, agentFee: 0, agentName: '', agentPaidAt: null, dueDate, receivedAt, note: '' })
  const a = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', status: 'active', employeeCount: '18명', contract: { signedAt: '2025-03-02' }, fees: [fee('f1', '계약금', 2_000_000, '2026-10-01', '2026-10-02'), fee('f2', '잔금', 3_000_000, '2026-11-20')] } as never)
  const b = normalizeClientOps({ id: 'c2', companyName: '다움에너지', status: 'active', employeeCount: '42명', contract: { signedAt: '2026-09-15' }, fees: [fee('f1', '착수금', 8_000_000, '2026-09-20', '2026-09-21'), fee('f2', '중도금', 4_000_000, '2026-12-01')] } as never)
  const c = normalizeClientOps({ id: 'c3', companyName: '선한식품', status: 'lead' } as never)
  const run = (by: string, heard: string, recs = [a, b, c]) => runListAsk({ key: 'rank', by, heard } as never, recs, D)
  const r1 = run('contract', '계약 금액이 큰 업체')
  const r2 = run('received', '받은 돈이 많은 업체')
  const r3 = run('staff', '직원이 많은 업체')
  const r4 = run('oldest', '가장 오래된 계약 고객')
  const r5 = run('overdueAge', '받을 날이 가장 오래 지난 돈')
  const r0 = run('contract', '계약 금액이 큰 업체', [c])
  check(
    "D-868 고객 순위 한 장 — 계약 금액(다움에너지 1,200만 → 한솔테크 500만) · 받은 돈 · 직원 수 · 계약일 오래된 순서 · 받을 날이 오래 지난 돈(한솔테크 20일 → 다움에너지 9일) · 번호 붙은 줄 · 없으면 무엇을 적으면 되는지",
    r1.title === '계약 금액이 큰 업체 — 다움에너지(계약 12,000,000원) · 모두 2곳' && r1.rows.map((r) => r.label).join('|') === '1. 다움에너지|2. 한솔테크(주)' && r1.rows[0].value === '계약 12,000,000원 · 받은 돈 8,000,000원' &&
      r2.rows[0].value === '받은 돈 8,000,000원 · 계약 12,000,000원' && r3.rows.map((r) => r.value).join('|') === '직원 42명|직원 18명' && r4.rows[0].label === '1. 한솔테크(주)' && r4.rows[0].value === '계약일 2025-03-02' &&
      r5.rows.map((r) => r.value).join('|') === '잔금 3,000,000원 · 받을 날 11/20 · 20일 지남|중도금 4,000,000원 · 받을 날 12/1 · 9일 지남' && r5.links[0].path === '/ops/clients?filter=overdue' &&
      /돈 탭에 적으면/.test(r0.title) && r0.rows.length === 0,
    [r1.title, r1.rows, r2.rows[0], r3.rows, r4.rows[0], r5.rows, r0.title],
  )
  // 달 순위 한 장 — 그 해 달마다의 달 요약을 줄 세우기만
  const months = Array.from({ length: 12 }, (_, i) => ({ received: [0, 0, 12, 5, 0, 7, 0, 3, 20, 8, 2, 1][i] * 1_000_000, spent: (i + 1) * 100_000, net: 0 }))
  const m1 = bestMonthResult({ year: 2026, label: '올해', focus: 'revenue' }, months, D)
  const m2 = bestMonthResult({ year: 2025, label: '작년', focus: 'cost' }, months, D)
  const m0 = bestMonthResult({ year: 2026, label: '올해', focus: 'revenue' }, months.map(() => ({ received: 0, spent: 0, net: 0 })), D)
  check(
    "D-868 달 순위 한 장 — '올해 들어온 돈이 가장 많은 달 — 9월 20,000,000원' · 큰 순서 다섯 달 · 올해면 '아직 10일까지' 한 줄 · 작년 나간 돈 · 적힌 돈이 없으면 없다고",
    m1.title === '올해 들어온 돈이 가장 많은 달 — 9월 20,000,000원' && m1.rows.map((r) => r.label).join('|') === '1. 9월|2. 3월|3. 10월|4. 6월|5. 4월' && m1.rows[0].strong === true && /아직 10일까지/.test((m1.notes ?? []).join(' ')) &&
      m2.title === '작년 나간 돈이 가장 많은 달 — 12월 1,200,000원' && !/아직/.test((m2.notes ?? []).join(' ')) && /아직 적힌 돈이 없어요/.test(m0.title) && m0.rows.length === 0,
    [m1.title, m1.rows, m1.notes, m2.title, m0.title],
  )
}

// ---------- D-869 찾기 · 오른쪽 판 · 모듈 대화창에서도 이어 묻기 · 고쳐 말하기 ----------
{
  const { commandHandoff } = await import('../command/handoff')
  const { rememberSaid, lastSaid, forgetSaid } = await import('../command/followUp')
  const D = '2026-12-10'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const now = 1_000_000
  const ask = (said: string, last: string | null, o: Record<string, unknown> = {}, ago = 1000) => {
    const h = commandHandoff(said, D, { allowAssistant: true, clients: cs, last: last ? { q: last, at: now - ago } : null, now, ...o })
    return h ? `${h.path.startsWith('/assistant?ask=') ? 'ai' : h.path.startsWith('/?ask=') ? 'today' : h.path}:${h.said ?? ''}` : 'null'
  }
  const table: [string, string | null, string][] = [
    ['내일은?', '오늘 일정 뭐 있어', 'ai:내일 일정 뭐 있어'], ['모레는?', '오늘 일정 뭐 있어', 'ai:모레 일정 뭐 있어'], ['지난달은?', '이번 달 매출 얼마야', 'ai:지난달 매출 얼마야'],
    ['주소는?', '한솔테크 전화번호 뭐야', 'ai:한솔테크(주) 주소는?'], ['다움에너지는?', '한솔테크 전화번호 뭐야', 'ai:다움에너지 전화번호 뭐야'], ['아니 다움에너지', '한솔테크 전화번호 뭐야', 'ai:다움에너지 전화번호 뭐야'],
    ['아니 내일', '오늘 일정 뭐 있어', 'ai:내일 일정 뭐 있어'], ['교통비는?', '이번 달 식비 얼마 썼어', 'ai:이번 달 교통비 얼마 썼어'], ['모레는?', '내일 준비해 줘', 'ai:모레 준비해 줘'],
  ]
  const bad = table.filter(([said, last, want]) => ask(said, last) !== want).map(([said, last, want]) => `${last} ▶ ${said} → ${ask(said, last)}(바라는 것 ${want})`)
  check(`D-869 다른 대화창의 이어 묻기 ${table.length}쌍 — '오늘 일정' 다음 '내일은?' · '○○ 전화번호' 다음 '주소는? · 아니 다움에너지' · '식비 얼마 썼어' 다음 '교통비는?' 이 온전한 말로 넘어간다(오늘 대화창 · AI 비서와 같은 함수)`, bad.length === 0, bad)
  check(
    "D-869 이어받지 않는 것 — 앞 말이 없으면 그대로 · 10분이 지났으면 그대로 · 앞 말이 쓰는 일이면 다시 하지 않음 · 구독 고객은 오늘 대화창으로",
    ask('내일은?', null) === 'null' && ask('내일은?', '오늘 일정 뭐 있어', {}, 11 * 60 * 1000) === 'null' && !/적어|넣어/.test(ask('3만 원은?', '택시비 2만 원 적어 줘')) &&
      ask('내일은?', '오늘 일정 뭐 있어', { allowAssistant: false, toToday: true, basic: true }) === 'today:내일 일정 뭐 있어' && ask('오늘 일정 뭐 있어', null) === 'ai:오늘 일정 뭐 있어',
    [ask('내일은?', null), ask('내일은?', '오늘 일정 뭐 있어', {}, 11 * 60 * 1000), ask('3만 원은?', '택시비 2만 원 적어 줘'), ask('내일은?', '오늘 일정 뭐 있어', { allowAssistant: false, toToday: true, basic: true })],
  )
  forgetSaid()
  const empty = lastSaid()
  rememberSaid('  오늘 일정 뭐 있어 ', 5)
  const kept = lastSaid()
  rememberSaid('')
  const same = lastSaid()
  forgetSaid()
  check("D-869 앞 말 기억 — 넘긴 말만 기억(빈 말은 안 덮음) · 잊으면 비움 · 이 탭 안에서만(저장하지 않음)", empty === null && kept?.q === '오늘 일정 뭐 있어' && kept.at === 5 && same?.q === '오늘 일정 뭐 있어' && lastSaid() === null, [empty, kept, same])
}

// ---------- D-870 견주기 넓히기 — 분기 · 반기 · 작년 같은 달 ----------
{
  const { planCommand } = await import('../command/router')
  const { compareResult, monthsOf } = await import('../command/moneyCompare')
  const D = '2026-12-10'
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients: [] })
    return x?.kind === 'money' && x.ask.compare ? `${x.ask.compare.a.key}>${x.ask.compare.b.key}:${x.ask.compare.focus}${x.ask.compare.spend ? `:${x.ask.compare.spend.what}` : ''}` : x?.kind === 'money' ? 'money' : (x?.kind ?? 'null')
  }
  const table: [string, string][] = [
    ['지난 분기보다 매출 늘었어', '2026-Q3>2026-Q4:revenue'], ['이번 분기 매출 지난 분기랑 비교해 줘', '2026-Q3>2026-Q4:revenue'], ['3분기 대비 4분기 매출 어때', '2026-Q3>2026-Q4:revenue'], ['전 분기 대비 매출 늘었어', '2026-Q3>2026-Q4:revenue'],
    ['작년 4분기보다 매출 늘었어', '2025-Q4>2026-Q4:revenue'], ['작년 같은 분기보다 매출 늘었어', '2025-Q4>2026-Q4:revenue'], ['지난 분기보다 비용 줄었어', '2026-Q3>2026-Q4:cost'], ['지난 분기보다 남는 돈 늘었어', '2026-Q3>2026-Q4:net'],
    ['상반기보다 하반기 매출 늘었어', '2026-H1>2026-H2:revenue'], ['상반기랑 하반기 비교해 줘 매출', '2026-H1>2026-H2:revenue'], ['작년 하반기보다 매출 늘었어', '2025-H2>2026-H2:revenue'],
    // 전에는 '작년 같은 달보다' 가 작년 전체 ↔ 올해 전체로 읽혔다(조용히 다른 답)
    ['작년 같은 달보다 매출 늘었어', '2025-12>2026-12:revenue'], ['작년 이맘때보다 매출 늘었어', '2025-12>2026-12:revenue'], ['전년 동월 대비 매출 어때', '2025-12>2026-12:revenue'], ['작년 이맘때랑 비교하면 매출 어때', '2025-12>2026-12:revenue'],
    ['작년 같은 달보다 비용 늘었어', '2025-12>2026-12:cost'], ['작년 12월보다 매출 늘었어', '2025-12>2026-12:revenue'], ['작년 12월이랑 올해 12월 매출 비교해 줘', '2025-12>2026-12:revenue'],
    ['작년 11월보다 지난달 매출 늘었어', '2025-11>2026-11:revenue'], ['작년 3월보다 올해 3월 매출 늘었어', '2025-03>2026-03:revenue'], ['작년 같은 달보다 식비 많이 썼어?', '2025-12>2026-12:cost:식비'], ['지난 분기보다 식비 많이 썼어?', '2026-Q3>2026-Q4:cost:식비'],
      // D-865 때는 받지 않던 두 문장(분기 · 작년 같은 달)
    ['3분기랑 4분기 매출 비교해 줘', '2026-Q3>2026-Q4:revenue'], ['이번 달 매출 작년 같은 달보다 늘었어?', '2025-12>2026-12:revenue'],
  // 그대로
    ['지난달보다 매출 늘었어', '2026-11>2026-12:revenue'], ['작년보다 매출 늘었어', '2025>2026:revenue'], ['10월보다 매출 늘었어', '2026-10>2026-12:revenue'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-870 견주기 ${table.length}문장 — 분기('지난 분기보다 · 3분기 대비 4분기 · 작년 같은 분기') · 반기('상반기보다 하반기') · '작년 같은 달 · 작년 이맘때 · 전년 동월 · 작년 12월'(전에는 작년 전체 ↔ 올해로 읽히거나 규칙 답 없음) · 있던 달 · 해 견주기는 그대로`, bad.length === 0, bad)
  const kept = ['지난 분기 매출 왜 줄었어', '다음 분기 매출 예상해 줘', '분기별 매출 알려 줘', '이번 분기 목표 얼마야', '지난주보다 매출 늘었어', '재작년보다 매출 늘었어', '지난 분기 부가세 얼마야', '3분기 부가세 신고 언제야']
  const badKept = kept.filter((q) => rd(q) !== 'null').map((q) => `${q} → ${rd(q)}`)
  check(`D-870 받지 않는 말 ${kept.length}문장 — 까닭 · 예상 · 목표 · '분기별' · 주 · 재작년 · 한 일 · 세금 신고(대화 · 다른 길잡이가 그대로)`, badKept.length === 0, badKept)
  const x = planCommand('작년 3월보다 올해 3월 매출 늘었어', { today: D, clients: [] })
  const cmp = x?.kind === 'money' ? x.ask.compare : undefined
  const q4 = planCommand('지난 분기보다 매출 늘었어', { today: D, clients: [] })
  const qc = q4?.kind === 'money' ? q4.ask.compare : undefined
  const res = qc ? compareResult(qc, { received: 9_000_000, spent: 1_000_000, net: 8_000_000 }, { received: 12_000_000, spent: 2_000_000, net: 10_000_000 }, D, 12) : null
  check(
    "D-870 기간 읽기 — 분기 = 석 달 · 반기 = 여섯 달(달 요약을 더하기만) · 해가 다른 두 달은 '작년 3월 ↔ 올해 3월' · 이번 분기가 안 끝났으면 한 줄 · 견준 한 장은 같은 모양",
    !!qc && monthsOf(qc.a).join(',') === '2026-07,2026-08,2026-09' && monthsOf(qc.b).join(',') === '2026-10,2026-11,2026-12' && monthsOf({ kind: 'half', key: '2026-H1', label: '상반기' }).length === 6 &&
      cmp?.a.label === '작년 3월' && cmp?.b.label === '올해 3월' && qc.a.label === '지난 분기(3분기)' && qc.b.label === '이번 분기(4분기)' &&
      res?.title === '들어온 돈 — 지난 분기(3분기) 9,000,000원 → 이번 분기(4분기) 12,000,000원 · 3,000,000원 늘었어요 (+33.3%)' && /이번 분기는 아직 12월 10일까지예요/.test((res.notes ?? []).join(' ')),
    [qc && monthsOf(qc.a), cmp?.a.label, cmp?.b.label, res?.title, res?.notes],
  )
}

// ---------- D-871 표로 검사 한 바퀴 — 분기 · 반기 돈 한 장 · 그 기간 계약 · 새 고객 · 누구 만나 · 끝낸 일 ----------
{
  const { planCommand } = await import('../command/router')
  const { runListAsk } = await import('../command/listRun')
  const { moneyYearResult } = await import('../command/askCommand')
  const D = '2026-12-10'
  const clients = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients })
    if (!x) return 'null'
    if (x.kind === 'money') return x.ask.spend ? `spend:${x.ask.spend.from}~${x.ask.spend.to}` : x.ask.months ? `months:${x.ask.months[0]}+${x.ask.months.length}:${x.ask.focus}` : x.ask.year ? `year:${x.ask.year}:${x.ask.focus}` : `month:${x.ask.ym}:${x.ask.focus}`
    if (x.kind === 'list') return `list:${x.ask.by ?? x.ask.key}${x.ask.span ? `:${x.ask.span}` : ''}`
    if (x.kind === 'schedule') return `schedule:${x.query.label}`
    if (x.kind === 'client') return x.ask.kind === 'info' ? `info:${x.ask.fields.join('+')}` : x.ask.kind
    if (x.kind === 'history') return `history:${x.ask.focus}`
    if (x.kind === 'week') return `week:${x.ask.heard}`
    return x.kind
  }
  const table: [string, string][] = [
    // 한 기간의 돈 — 분기 · 반기(전에는 규칙 답 없음) · 작년 달(전에는 작년 전체로 답했다)
    ['이번 분기 매출 얼마야', 'months:2026-10+3:revenue'], ['3분기 매출 알려 줘', 'months:2026-07+3:revenue'], ['지난 분기 얼마 벌었어', 'months:2026-07+3:revenue'], ['이번 분기 얼마 썼어', 'months:2026-10+3:cost'],
    ['상반기 매출 얼마야', 'months:2026-01+6:revenue'], ['하반기 얼마 벌었어', 'months:2026-07+6:revenue'], ['작년 상반기 매출 알려 줘', 'months:2025-01+6:revenue'], ['작년 4분기 비용 얼마야', 'months:2025-10+3:cost'], ['이번 분기 남는 돈 얼마야', 'months:2026-10+3:all'],
    ['작년 12월 매출 얼마야', 'month:2025-12:revenue'], ['작년 같은 달 매출 얼마였어', 'month:2025-12:revenue'], ['작년 이맘때 매출 얼마였어', 'month:2025-12:revenue'], ['작년 11월 얼마 썼어', 'month:2025-11:cost'],
    // 갈래 · 이름으로 물은 쓴 돈도 그 기간으로(전에는 이번 달로 답했다)
    ['3분기 식비 얼마 썼어', 'spend:2026-07-01~2026-09-30'], ['상반기 교통비 얼마 썼어', 'spend:2026-01-01~2026-06-30'], ['작년 11월 택시비 얼마 썼어', 'spend:2025-11-01~2025-11-30'],
    // 누적 = 올해 1월부터(전에는 이번 달 숫자)
    ['누적 매출 얼마야', 'year:2026:revenue'], ['지금까지 얼마 벌었어', 'year:2026:revenue'], ['이번 달 지금까지 매출 얼마야', 'month:2026-12:revenue'],
    // 그 기간에 계약한 · 새로 등록한 업체
    ['이번 달 계약 몇 건 했어', 'list:signedIn:month'], ['올해 계약 몇 건이야', 'list:signedIn:year'], ['이번 달 계약한 업체 어디야', 'list:signedIn:month'], ['지난달 계약한 곳 알려 줘', 'list:signedIn:lastMonth'], ['올해 몇 곳 계약했어', 'list:signedIn:year'],
    ['이번 달 새 고객 몇 곳이야', 'list:addedIn:month'], ['이번 주 새로 들어온 고객 있어', 'list:addedIn:week'], ['최근에 등록한 업체 어디야', 'list:addedIn:recent'], ['지난주 새로 등록한 업체 어디야', 'list:addedIn:lastWeek'],
    // 누구 만나 · 가장 오래된 할 일 · 끝낸 일
    ['오늘 누구 만나', 'schedule:오늘'], ['내일 누구 만나', 'schedule:내일'], ['이번 주 약속 누구누구야', 'schedule:이번 주'], ['금요일 누구 만나기로 했지', 'schedule:내일'], ['다음 주 약속 누구야', 'schedule:다음 주'],
    ['제일 오래된 할 일 뭐야', 'schedule:밀린'], ['가장 오래 밀린 일 뭐야', 'schedule:밀린'],
    ['오늘 끝낸 일 몇 개야', 'week:오늘 한 일'], ['이번 주에 끝낸 일 뭐야', 'week:이번 주 한 일'], ['지난주에 끝낸 일 몇 개야', 'week:지난 주 한 일'], ['이번 달 완료한 일 알려 줘', 'week:이번 달 한 일'],
    // 업체 한 줄 — 묻는 말이 쓰는 일 · 답 없음이 되지 않게
    ['한솔테크 무슨 서류 받았어', 'info:docs'], ['한솔테크 어떤 서류 받았어', 'info:docs'], ['한솔테크가 준 돈 얼마야', 'info:money'], ['한솔테크 언제 돈 준대', 'info:money'], ['한솔테크 잔금 언제 준대', 'info:money'],
    ['한솔테크 계약 며칠 남았어', 'info:contract'], ['한솔테크 계약 몇 달 남았지', 'info:contract'], ['한솔테크랑 언제 만났지', 'history:meet'], ['한솔테크 마지막으로 만난 게 언제야', 'history:meet'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-871 새로 읽는 말 ${table.length}문장 — 분기 · 반기 돈 한 장 · 작년 달 · 그 기간 쓴 돈 · 누적 · 그 기간 계약 · 새 고객 · 누구 만나 · 가장 오래된 할 일 · 끝낸 일 · 업체 한 줄('무슨 서류 받았어' 는 받음 표시가 아니라 묻는 말)`, bad.length === 0, bad)
  // 그대로여야 하는 말 — 평균 · 까닭 · 목표 · 다음 분기 · 시키는 말 · 들은 말
  const kept: [string, string][] = [
    ['이번 달 평균 매출 얼마야', 'null'], ['월평균 지출 얼마야', 'null'], ['다음 분기 매출 얼마야', 'null'], ['분기별 매출 알려 줘', 'null'], ['이번 분기 매출 왜 줄었어', 'null'], ['이번 분기 목표 매출 얼마로 잡을까', 'null'], ['다음 분기 식비 얼마야', 'null'],
    ['이번 달 매출 얼마야', 'month:2026-12:revenue'], ['올해 매출 얼마야', 'year:2026:revenue'], ['11월 매출 얼마야', 'month:2026-11:revenue'], ['이번 달 식비 얼마 썼어', 'spend:2026-12-01~2026-12-31'],
    ['이번 달 계약 끝나는 업체 어디야', 'list:care'], ['제일 최근에 계약한 업체 어디야', 'list:newest'], ['이번 달 새 상담 신청 있어', 'inbox'], ['새 업체 등록해 줘', 'open'], ['이번 달 새 고객 어떻게 늘려', 'null'], ['우리 고객 몇 곳이야', 'list:count'],
    ['내일 누구 만나면 좋을까', 'null'], ['제일 오래된 할 일 내일로 미뤄 줘', 'todo-edit'], ['제일 오래된 고객 누구야', 'list:oldest'], ['끝낸 일 지워 줘', 'refuse'],
    ['한솔테크 사업자등록증 받았어', 'doc-tick'], ['한솔테크 내일 돈 준대', 'null'], ['한솔테크 언제 만나', 'info:next'],
  ]
  const badKept = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-871 그대로인 말 ${kept.length}문장 — 평균 · 다음 분기 · 분기별 · 까닭 · 목표는 대화로 · 있던 돈 한 장 · 목록 · 시키는 말 · 들은 말('○○ 내일 돈 준대')은 예전 그대로`, badKept.length === 0, badKept)
  // 실행 — 계약일 · 등록한 날로 거르기만
  const mk = (id: string, name: string, status: string, createdAt: string, signedAt: string) => normalizeClientOps({ id, companyName: name, status, createdAt, contract: { signedAt } } as never)
  const recs = [mk('c1', '한솔테크(주)', 'active', '2025-03-01T03:00:00.000Z', '2025-03-02'), mk('c2', '다움에너지', 'active', '2026-12-01T03:00:00.000Z', '2026-12-03'), mk('c3', '선한식품', 'waiting', '2026-12-08T03:00:00.000Z', '')]
  const signedMonth = runListAsk({ key: 'rank', by: 'signedIn', span: 'month', heard: '이번 달 계약한 업체' }, recs, D)
  const signedLast = runListAsk({ key: 'rank', by: 'signedIn', span: 'lastMonth', heard: '지난달 계약한 업체' }, recs, D)
  const addedWeek = runListAsk({ key: 'rank', by: 'addedIn', span: 'week', heard: '이번 주 새로 등록한 업체' }, recs, D)
  const addedRecent = runListAsk({ key: 'rank', by: 'addedIn', span: 'recent', heard: '최근 30일 새로 등록한 업체' }, recs, D)
  check(
    "D-871 그 기간 계약 · 새 고객 한 장 — 계약 칸의 계약일 · 등록한 날로 거르기만(이번 달 1곳 · 지난달 0곳 '없어요 (11/1 ~ 11/30)' · 이번 주 새 업체 1곳(잠재고객) · 최근 30일 2곳 최근 것부터)",
    signedMonth.title === '이번 달 계약한 업체 1곳' && signedMonth.rows[0]?.label === '다움에너지' && signedMonth.rows[0]?.value === '계약일 12/3' &&
      signedLast.title === '지난달 계약한 업체가 없어요 (11/1 ~ 11/30)' && signedLast.rows.length === 0 &&
      addedWeek.title === '이번 주 새로 등록한 업체 1곳' && /선한식품/.test(addedWeek.rows[0]?.label ?? '') && /잠재고객/.test(addedWeek.rows[0]?.value ?? '') &&
      addedRecent.rows.map((r) => r.label).join(',') === '선한식품,다움에너지',
    [signedMonth.title, signedMonth.rows, signedLast.title, addedWeek.title, addedWeek.rows, addedRecent.rows],
  )
  // 분기 한 장 — 한 해 한 장과 같은 함수에 그 기간 달 요약만
  const ms = (ym: string, received: number, total: number) => ({ ym, revenue: { received, expected: 0, overdue: 0 }, cost: { total, subscriptions: 0, expenses: total, agent: 0 }, costSoFar: total, netSoFar: received - total, netExpected: received - total }) as never
  const q = moneyYearResult({ ym: '2026-10', label: '이번 분기(4분기)', focus: 'revenue', months: ['2026-10', '2026-11', '2026-12'] }, [ms('2026-10', 2_000_000, 100_000), ms('2026-11', 3_000_000, 0), ms('2026-12', 5_000_000, 0)], D)
  const q3 = moneyYearResult({ ym: '2026-07', label: '지난 분기(3분기)', focus: 'all', months: ['2026-07', '2026-08', '2026-09'] }, [ms('2026-07', 0, 0), ms('2026-08', 8_000_000, 500_000), ms('2026-09', 0, 0)], D)
  check(
    "D-871 분기 돈 한 장 — 달 요약을 석 달 더하기만(이번 분기는 '· 12월 10일까지' · 끝난 분기는 없음 · 달마다 줄)",
    q.title === '이번 분기(4분기) · 12월 10일까지 — 들어온 돈 10,000,000원' && q.rows.map((r) => r.label).join(',') === '들어온 돈,12월,11월,10월' &&
      q3.title === '지난 분기(3분기) — 남는 돈 7,500,000원 (들어온 돈 8,000,000원 − 나간 돈 500,000원)',
    [q.title, q.rows, q3.title],
  )
}

// ---------- D-872 짧은 기간에 들어온 · 들어올 돈 — '오늘 얼마 들어왔어 · 이번 주 매출 · 다음 주 들어올 돈' ----------
{
  const { planCommand } = await import('../command/router')
  const { incomeResult } = await import('../command/askCommand')
  const { followUp } = await import('../command/followUp')
  const D = '2026-12-10'
  const clients = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients })
    if (!x) return 'null'
    if (x.kind !== 'money') return x.kind
    const i = x.ask.income
    return i ? `${i.due ? 'due' : 'in'}:${i.from}~${i.to}` : x.ask.spend ? 'spend' : `month:${x.ask.ym}:${x.ask.focus}`
  }
  const table: [string, string][] = [
    ['오늘 얼마 들어왔어', 'in:2026-12-10~2026-12-10'], ['오늘 들어온 돈 얼마야', 'in:2026-12-10~2026-12-10'], ['오늘 매출 얼마야', 'in:2026-12-10~2026-12-10'], ['오늘 얼마 벌었어', 'in:2026-12-10~2026-12-10'],
    ['오늘 입금된 거 있어', 'in:2026-12-10~2026-12-10'], ['오늘 입금 뭐 있어', 'in:2026-12-10~2026-12-10'],
    ['어제 얼마 들어왔어', 'in:2026-12-09~2026-12-09'], ['어제 얼마 벌었어', 'in:2026-12-09~2026-12-09'], ['어제 매출 얼마였어', 'in:2026-12-09~2026-12-09'], ['어제 입금된 돈 얼마야', 'in:2026-12-09~2026-12-09'],
    ['이번 주 매출 얼마야', 'in:2026-12-07~2026-12-10'], ['이번 주 얼마 벌었어', 'in:2026-12-07~2026-12-10'], ['이번 주 들어온 돈 얼마야', 'in:2026-12-07~2026-12-10'], ['이번 주 얼마 들어왔어', 'in:2026-12-07~2026-12-10'],
    ['이번 주 수금 얼마 했어', 'in:2026-12-07~2026-12-10'], ['이번 주 입금 내역 알려 줘', 'in:2026-12-07~2026-12-10'],
    ['지난주 매출 얼마야', 'in:2026-11-30~2026-12-06'], ['지난주 얼마 벌었어', 'in:2026-11-30~2026-12-06'], ['지난주 들어온 돈 알려 줘', 'in:2026-11-30~2026-12-06'],
    // 들어올 돈 — 받기로 한 날로(전에는 이번 달 숫자로 답하거나 규칙 답 없음)
    ['이번 주 들어올 돈 얼마야', 'due:2026-12-10~2026-12-13'], ['이번 주 받을 돈 얼마야', 'due:2026-12-10~2026-12-13'], ['이번 주 입금 예정 뭐 있어', 'due:2026-12-10~2026-12-13'],
    ['다음 주 들어올 돈 얼마야', 'due:2026-12-14~2026-12-20'], ['다음 주 받을 돈 얼마야', 'due:2026-12-14~2026-12-20'], ['다음 주 수금 예정 알려 줘', 'due:2026-12-14~2026-12-20'], ['내일 들어올 돈 있어', 'due:2026-12-11~2026-12-11'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-872 짧은 기간의 들어온 · 들어올 돈 ${table.length}문장 — 오늘 · 어제 · 이번 주(월 ~ 오늘) · 지난주는 입금한 날로 · '들어올 돈 · 받을 돈 · 예정' 과 내일 · 다음 주는 받기로 한 날로(이번 주 = 오늘 ~ 일요일)`, bad.length === 0, bad)
  const kept: [string, string][] = [
    ['이번 주 매출 왜 줄었어', 'null'], ['이번 주 매출 어떻게 늘려', 'null'], ['이번 주 매출 목표 얼마야', 'null'], ['지난주보다 매출 늘었어', 'null'], ['이번 주 뭐 들어와', 'null'], ['오늘 서류 들어온 거 있어', 'null'], ['오늘 새 상담 들어왔어', 'null'],
    ['오늘 매출 100만 원 적어 줘', 'money-write'], ['오늘 한솔테크 잔금 들어왔어', 'fee'], ['한솔테크 오늘 입금됐어?', 'client'], ['이번 주 얼마 썼어', 'spend'], ['오늘 쓴 돈 얼마야', 'spend'],
    ['이번 달 매출 얼마야', 'month:2026-12:revenue'], ['못 받은 돈 얼마야', 'month:2026-12:receivable'], ['다음 달 들어올 돈 얼마야', 'month:2027-01:all'], ['이번 주 일정 뭐 있어', 'schedule'], ['받을 돈 있는 업체 어디야', 'list'],
  ]
  const badKept = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-872 그대로인 말 ${kept.length}문장 — 까닭 · 방법 · 목표 · 견주기는 대화로 · 적는 말 · 업체를 말한 입금 · 쓴 돈 · 한 달 돈 · 못 받은 돈은 예전 그대로`, badKept.length === 0, badKept)
  // 한 장 — 매출 줄을 그 기간 · 종류로 거르기만
  const line = (kind: 'received' | 'expected' | 'overdue', date: string, clientName: string, label: string, amount: number) => ({ kind, date, clientName, label, amount })
  const lines = [line('received', '2026-12-10', '한솔테크(주)', '잔금', 3_000_000), line('received', '2026-12-10', '', '강의료', 500_000), line('received', '2026-12-08', '다움에너지', '착수금', 8_000_000), line('received', '2026-12-02', '한솔테크(주)', '계약금', 2_000_000), line('expected', '2026-12-12', '한솔테크(주)', '성공보수', 5_000_000), line('overdue', '2026-12-05', '다움에너지', '중도금', 4_000_000)]
  const todayIn = incomeResult({ from: D, to: D, label: '오늘' }, lines)
  // 두 달에 걸친 기간은 같은 줄이 두 번 읽힐 수 있다 — 한 번만 센다
  const weekIn = incomeResult({ from: '2026-12-07', to: D, label: '이번 주' }, [...lines, ...lines])
  const weekDue = incomeResult({ from: D, to: '2026-12-13', label: '이번 주', due: true }, lines)
  const none = incomeResult({ from: '2026-12-09', to: '2026-12-09', label: '어제' }, lines)
  check(
    "D-872 한 장 — 오늘 들어온 돈 2건 · 이번 주 3건(같은 줄 두 번 읽혀도 한 번) · 들어올 돈은 받기로 한 날이 그 기간인 것만(받을 날 지난 돈은 빼고 한 줄 안내) · 없으면 없다고 · AI 에는 합계만(업체 이름 0)",
    todayIn.title === '오늘 들어온 돈 3,500,000원 — 2건' && weekIn.title === '이번 주 들어온 돈 11,500,000원 — 3건' && weekIn.rows[0]?.label === '12/10' && /다움에너지 착수금 8,000,000원/.test(weekIn.rows[2]?.value ?? '') &&
      weekDue.title === '이번 주 들어올 돈 5,000,000원 — 1건' && /못 받은 돈 얼마야/.test((weekDue.notes ?? []).join(' ')) && none.title === '어제 들어온 돈이 없어요' && none.rows.length === 0 &&
      !/한솔테크|다움에너지/.test(weekIn.aiText ?? '') && /11,500,000원 · 3건/.test(weekIn.aiText ?? ''),
    [todayIn.title, weekIn.title, weekIn.rows, weekDue.title, weekDue.notes, none.title, weekIn.aiText],
  )
  // 이어 묻기 — 기간만 바꿔 물어도
  const f1 = followUp('어제는?', { q: '오늘 얼마 들어왔어', at: 0 }, 1000, { today: D, clients })
  const f2 = followUp('매출은?', { q: '이번 주 얼마 썼어', at: 0 }, 1000, { today: D, clients })
  check("D-872 이어 묻기 — '오늘 얼마 들어왔어' ▶ '어제는?' · '이번 주 얼마 썼어' ▶ '매출은?' 이 그 기간의 들어온 돈으로", !!f1 && rd(f1.text) === 'in:2026-12-09~2026-12-09' && !!f2 && rd(f2.text) === 'in:2026-12-07~2026-12-10', [f1?.text, f2?.text])
}

// ---------- D-873 조건으로 업체 찾기 — '제조업 고객 몇 곳 · 서울에 있는 업체 · 직원 10명 넘는 업체 · 전화번호 없는 업체' ----------
{
  const { planCommand } = await import('../command/router')
  const { runListAsk } = await import('../command/listRun')
  const { listAsk } = await import('../command/listCommand')
  const D = '2026-12-10'
  const clients = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients })
    if (!x) return 'null'
    if (x.kind === 'list') {
      const g = x.ask.seg
      if (!g) return `list:${x.ask.by ?? x.ask.key}`
      return `seg:${[g.region, g.industry, g.biz, g.staff && `staff${g.staff.op}${g.staff.n}`, g.revenue && `rev${g.revenue.op}${g.revenue.won / 100_000_000}억`, g.missing && `no-${g.missing}`].filter(Boolean).join('+')}`
    }
    if (x.kind === 'client') return x.ask.kind === 'info' ? `info:${x.ask.fields.join('+')}` : x.ask.kind
    if (x.kind === 'week') return `week:${x.ask.heard}`
    return x.kind
  }
  const table: [string, string][] = [
    // 전에는 조건을 버리고 고객 수 전체를 내거나(몇 곳) 규칙 답이 없었다
    ['제조업 고객 몇 곳이야', 'seg:제조'], ['제조업 업체 어디야', 'seg:제조'], ['건설업 고객 알려 줘', 'seg:건설'], ['IT 회사 몇 곳이야', 'seg:IT'], ['음식점 하는 고객 있어', 'seg:음식'],
    ['서울에 있는 업체 어디야', 'seg:서울'], ['서울 고객 몇 곳이야', 'seg:서울'], ['경기도 업체 알려 줘', 'seg:경기'], ['부산 지역 고객 있어', 'seg:부산'], ['충청권 업체 어디야', 'seg:충청'], ['서울 제조업 업체 어디야', 'seg:서울+제조'],
    ['법인 고객 몇 곳이야', 'seg:corporation'], ['개인사업자 고객 몇 곳이야', 'seg:individual'],
    ['직원 10명 넘는 업체 어디야', 'seg:staffgt10'], ['직원 5명 이상 업체 알려 줘', 'seg:staffgte5'], ['직원 5인 미만 고객 몇 곳이야', 'seg:stafflt5'],
    ['매출 10억 넘는 업체 어디야', 'seg:revgt10억'], ['매출 5억 이하 고객 알려 줘', 'seg:revlte5억'], ['매출 100억 이상 업체 있어', 'seg:revgte100억'],
    // 빈 칸 목록
    ['전화번호 없는 업체 어디야', 'seg:no-phone'], ['연락처 안 적은 업체 있어', 'seg:no-phone'], ['이메일 없는 업체 알려 줘', 'seg:no-email'], ['사업자번호 없는 업체 어디야', 'seg:no-biz'], ['다음 할 일 없는 업체 어디야', 'seg:no-next'],
    ['할 일 없는 업체 있어', 'seg:no-next'], ['계약일 안 적은 업체 있어', 'seg:no-signed'], ['주소 없는 업체 어디야', 'seg:no-address'], ['업종 안 적은 고객 어디야', 'seg:no-industry'], ['직원 수 모르는 업체 알려 줘', 'seg:no-staff'],
    // 같이 고친 것 — 끝낸 수 · 법인번호
    ['이번 주 할 일 몇 개 끝냈어', 'week:이번 주 한 일'], ['오늘 몇 건 끝냈어', 'week:오늘 한 일'], ['한솔테크 법인번호 뭐야', 'info:corp'], ['한솔테크 법인등록번호 알려 줘', 'info:corp'],
    // 다른 답을 내던 것은 대화로(전: 할 일 끝내기 · 전화번호 · 사업장 주소)
    ['지난주에 뭐 올렸어', 'null'], ['한솔테크 팩스 번호 뭐야', 'null'], ['한솔테크 홈페이지 주소 뭐야', 'null'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-873 조건으로 업체 찾기 ${table.length}문장 — 업종 · 지역 · 법인/개인 · 직원 수 · 매출 · 빈 칸(전에는 조건을 버리고 고객 수 전체 · 오늘 일정 · 이번 달 매출을 냈다) · 끝낸 수 · 법인번호 · 팩스 · 홈페이지 주소는 전화번호 · 사업장 주소로 답하지 않음`, bad.length === 0, bad)
  const kept: [string, string][] = [
    ['우리 고객 몇 곳이야', 'list:count'], ['계약 고객 몇 곳이야', 'list:count'], ['서류 덜 받은 업체 어디야', 'list:docs'], ['미수금 있는 업체 알려 줘', 'list:unpaid'], ['제조업 고객 제일 큰 곳 어디야', 'list:contract'],
    ['제조업 고객 어떻게 늘려', 'null'], ['제조업 지원사업 뭐 있어', 'grants'], ['서울 날씨 어때', 'null'], ['서울 가는 길 알려 줘', 'null'], ['직원 10명인데 받을 수 있는 지원금 뭐 있어', 'null'], ['직원 10명 넘으면 어떻게 돼', 'null'], ['매출 10억 넘으면 세금 얼마야', 'null'],
    ['제조업 업체 등록해 줘', 'open'], ['광고 업체 추천해 줘', 'null'], ['전화번호 없는 업체에 뭐라고 해', 'null'], ['할 일 없는 날 언제야', 'null'], ['오늘 할 일 뭐 있어', 'schedule'],
    ['한솔테크 전화번호 뭐야', 'info:phone'], ['한솔테크 주소 뭐야', 'info:address'], ['한솔테크 사업자번호 뭐야', 'info:biz'], ['한솔테크 메일 주소 뭐야', 'info:email'],
  ]
  const badKept = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-873 그대로인 말 ${kept.length}문장 — 조건 없는 고객 수 · 있던 목록 · 순위 · 방법 · 지원사업 · 사정을 말한 물음 · 등록 · 추천 · 업체 한 줄은 예전 그대로`, badKept.length === 0, badKept)
  // 실행 — 회사 정보에 적힌 값으로 거르기만
  const a = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', status: 'active', industry: '제조업(전자부품)', businessAddress: '서울특별시 금천구 가산디지털1로 1', employeeCount: '18명', contactPhone: '010-1111-2222', corporateNumber: '110111-1234567', nextAction: '잔금 청구', contract: { signedAt: '2025-03-02' } } as never)
  const b = normalizeClientOps({ id: 'c2', companyName: '다움에너지', status: 'active', industry: '건설업', businessAddress: '경기도 성남시 분당구 판교로 1', employeeCount: '42명', contactPhone: '', contract: { signedAt: '' } } as never)
  const c = normalizeClientOps({ id: 'c3', companyName: '선한식품', status: 'waiting', industry: '식품 제조', businessAddress: '충청북도 청주시 흥덕구', employeeCount: '4명', contactPhone: '010-3333-4444' } as never)
  const d = normalizeClientOps({ id: 'c4', companyName: '미래상사', status: 'waiting' } as never)
  const run = (q: string) => runListAsk(listAsk(q)!, [a, b, c, d], D)
  const mfg = run('제조업 고객 몇 곳이야')
  const seoul = run('서울 제조업 업체 어디야')
  const cc = run('충청권 업체 어디야')
  const staff = run('직원 10명 넘는 업체 어디야')
  const noPhone = run('전화번호 없는 업체 어디야')
  const noSigned = run('계약일 안 적은 업체 있어')
  const busan = run('부산 지역 고객 있어')
  check(
    "D-873 한 장 — 업종 글 · 주소 시도 · 직원 수로 거르기만(제조 2곳 · 서울 + 제조 1곳 · 충청권 = 충북 · 직원 많은 순) · 그 칸이 빈 업체는 빼고 몇 곳인지 한 줄 · 빈 칸 목록(전화번호 2곳 · 계약일은 계약 고객만) · 없으면 없다고",
    mfg.title === '제조업 업체 2곳' && mfg.rows.map((r) => r.label).join(',') === '선한식품,한솔테크(주)' && /볼 수 없는 업체 1곳/.test((mfg.notes ?? []).join(' ')) &&
      seoul.title === '서울 · 제조업 업체 1곳' && seoul.rows[0]?.value === '서울 · 제조업(전자부품) · 계약 고객' && cc.rows[0]?.label === '선한식품' && /충북/.test(cc.rows[0]?.value ?? '') &&
      staff.rows.map((r) => r.label).join(',') === '다움에너지,한솔테크(주)' && staff.rows[0]?.value === '직원 42명 · 계약 고객' &&
      noPhone.title === '전화번호가 없는 업체 2곳' && noPhone.rows.map((r) => r.label).join(',') === '다움에너지,미래상사' && noSigned.title === '계약일이 없는 업체 1곳' && noSigned.rows[0]?.label === '다움에너지' &&
      busan.title === '부산 업체가 없어요' && busan.rows.length === 0,
    [mfg.title, mfg.rows, mfg.notes, seoul.title, seoul.rows, cc.rows, staff.rows, noPhone.title, noPhone.rows, noSigned.title, busan.title],
  )
}

// ---------- D-874 조건 더하기 — 업력('설립 3년 안 된 업체') · 대표 생일('이번 달 생일인 대표님') ----------
{
  const { planCommand } = await import('../command/router')
  const { runListAsk } = await import('../command/listRun')
  const { listAsk } = await import('../command/listCommand')
  const D = '2026-12-10'
  const clients = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients })
    if (!x) return 'null'
    if (x.kind !== 'list' || !x.ask.seg) return x.kind
    const g = x.ask.seg
    return `seg:${[g.region, g.years && `years${g.years.op}${g.years.n}`, g.birthday && `bday-${g.birthday}`].filter(Boolean).join('+')}`
  }
  const table: [string, string][] = [
    ['설립 3년 안 된 업체 어디야', 'seg:yearslt3'], ['설립한 지 3년 안 된 업체 어디야', 'seg:yearslt3'], ['업력 7년 넘은 업체 알려 줘', 'seg:yearsgt7'], ['창업 5년 이내 고객 몇 곳이야', 'seg:yearslte5'], ['업력 10년 이상 업체 있어', 'seg:yearsgte10'], ['서울 업력 3년 미만 업체 어디야', 'seg:서울+yearslt3'],
    ['이번 달 생일인 대표님 있어', 'seg:bday-month'], ['이번 달 생일인 고객 알려 줘', 'seg:bday-month'], ['다음 달 생일인 대표 누구야', 'seg:bday-nextMonth'], ['이번 주 생일인 고객 있어', 'seg:bday-week'],
    // 사정을 말한 물음 · 글 써 달라는 말 · 내 생일은 받지 않는다
    ['설립 3년 안 됐는데 창업감면 돼?', 'null'], ['업력 7년 넘으면 어떻게 돼', 'null'], ['창업 5년 이내면 받을 수 있는 지원금 뭐 있어', 'null'], ['내 생일 언제야', 'null'], ['이번 달 생일 선물 뭐가 좋아', 'null'], ['생일 축하 문자 써 줘', 'null'], ['한솔테크 설립일 언제야', 'client'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-874 업력 · 대표 생일 ${table.length}문장 — '설립 3년 안 된 · 업력 7년 넘은 · 창업 5년 이내' · '이번 달 · 다음 달 · 이번 주 생일인 대표님'(사정을 말한 물음 · 선물 · 축하 글은 대화로)`, bad.length === 0, bad)
  const mk = (id: string, name: string, establishedAt: string, representativeBirth: string) => normalizeClientOps({ id, companyName: name, status: 'active', establishedAt, representativeBirth, representativeName: '홍길동' } as never)
  const recs = [mk('c1', '한솔테크(주)', '2015-03-02', '1970-12-24'), mk('c2', '다움에너지', '2024-06-01', '1982-01-05'), mk('c3', '선한식품', '2025-11-20', '1975-12-11'), mk('c4', '미래상사', '', '')]
  const run = (q: string) => runListAsk(listAsk(q)!, recs, D)
  const young = run('설립 3년 안 된 업체 어디야')
  const old = run('업력 7년 넘은 업체 알려 줘')
  const month = run('이번 달 생일인 대표님 있어')
  const next = run('다음 달 생일인 대표 누구야')
  const week = run('이번 주 생일인 고객 있어')
  check(
    "D-874 한 장 — 업력은 설립일로 센 꽉 찬 해(3년 안 된 2곳 · 7년 넘은 1곳 · 설립일 없는 1곳은 빼고 한 줄) · 생일은 달 · 날만(해 · 나이 · 사람 이름 0 · 이른 날부터 · 12월 다음 달은 1월) · AI 에는 안 넘김",
    young.rows.map((r) => r.label).sort().join(',') === '다움에너지,선한식품' && /볼 수 없는 업체 1곳/.test((young.notes ?? []).join(' ')) && old.rows.length === 1 && old.rows[0]?.label === '한솔테크(주)' && /업력 11년/.test(old.rows[0]?.value ?? '') &&
      month.title === '이번 달 대표 생일인 업체 2곳' && month.rows.map((r) => r.label).join(',') === '선한식품,한솔테크(주)' && month.rows[0]?.value === '대표 생일 12월 11일 · 계약 고객' &&
      !/19\d\d|홍길동|살/.test(JSON.stringify(month.rows)) && month.aiText === '' && next.rows[0]?.label === '다움에너지' && week.rows.map((r) => r.label).join(',') === '선한식품',
    [young.rows, young.notes, old.rows, month.title, month.rows, month.aiText, next.rows, week.rows],
  )
}

// ---------- D-875 업체 한 줄 넓히기 — 업무 진행 · 재무 숫자 · 법인/개인 · 대표 생년월일 ----------
{
  const { planCommand } = await import('../command/router')
  const { clientAsk, clientInfoResult } = await import('../command/clientCommand')
  const { SERVICES } = await import('../../content/clientOpsCatalog')
  const D = '2026-12-10'
  const clients = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients })
    if (!x) return 'null'
    if (x.kind === 'client') return x.ask.kind === 'info' ? (x.ask.fields.length > 4 ? 'info:all' : `info:${x.ask.fields.join('+')}`) : x.ask.kind
    if (x.kind === 'schedule') return 'schedule'
    return x.kind
  }
  const table: [string, string][] = [
    // 업무 진행 — 전에는 그 업체 할 일(일정)로 읽히거나 규칙 답 없음
    ['한솔테크 업무 뭐 하고 있어', 'info:work'], ['한솔테크 무슨 일 맡았지', 'info:work'], ['한솔테크 진행 중인 거 뭐야', 'info:work'], ['한솔테크 업무 몇 개야', 'info:work'], ['한솔테크 끝난 업무 뭐야', 'info:work'],
    ['한솔테크 정책자금 어디까지 했어', 'info:work'], ['한솔테크 정책자금 진행 상황 알려 줘', 'info:work'], ['한솔테크 연구소 어디까지 됐어', 'info:work'],
    // 재무 숫자 · 법인/개인 · 대표 생년월일
    ['한솔테크 영업이익 얼마야', 'info:finance'], ['한솔테크 순이익 얼마야', 'info:finance'], ['한솔테크 자산 얼마야', 'info:finance'], ['한솔테크 법인이야 개인이야', 'info:biztype'], ['한솔테크 법인이야?', 'info:biztype'],
    ['한솔테크 대표님 생일 언제야', 'info:birth'], ['한솔테크 대표 나이 몇 살이야', 'info:birth'], ['한솔테크 대표님 몇 년생이야', 'info:birth'],
    // 돈 · 계약 · 서류 낱말 넓히기 · 먼저 제안할 것
    ['한솔테크 총 얼마 계약했어', 'info:money'], ['한솔테크 남은 돈 얼마야', 'info:money'], ['한솔테크 계약한 지 얼마나 됐어', 'info:contract'], ['한솔테크 계약서 있어?', 'info:docs'], ['한솔테크 재무제표 받았어?', 'info:docs'],
    ['한솔테크 서류 언제 요청했지', 'info:docs'], ['한솔테크 서류 요청한 지 며칠 됐어', 'info:docs'], ['한솔테크 맞춤 추천 뭐야', 'verdict'], ['한솔테크 뭐 추천해', 'verdict'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-875 업체 한 줄 ${table.length}문장 — 업무 진행('업무 뭐 하고 있어 · 정책자금 어디까지 했어' — 전에는 그 업체 할 일 · 답 없음) · 재무 숫자 · 법인/개인 · 대표 생년월일 · 총 계약 · 남은 돈 · 계약한 지 · 서류 요청한 지 · 맞춤 추천`, bad.length === 0, bad)
  const kept: [string, string][] = [
    ['한솔테크 정책자금 돼?', 'verdict'], ['한솔테크 정책자금 받을 수 있어?', 'verdict'], ['한솔테크 업무 추가해 줘', 'null'], ['한솔테크 어디까지 했어', 'info:all'], ['한솔테크 진행 상황 알려 줘', 'info:all'], ['한솔테크 할 일 뭐 있어', 'schedule'],
    ['한솔테크 순이익 늘리려면 어떻게 해', 'null'], ['한솔테크 자산 관리 어떻게 해', 'null'], ['한솔테크 부채비율 얼마야', 'null'], ['한솔테크 대표님 생일 선물 뭐가 좋아', 'null'], ['한솔테크 대표님 생일 축하 문자 써 줘', 'null'],
    ['한솔테크 영업이익 왜 줄었어', 'null'], ['한솔테크 선물 뭐 추천해', 'null'], ['한솔테크 대표 이름 뭐야', 'info:person'], ['한솔테크 남은 일 뭐야', 'info:next+docs+money'], ['한솔테크 계약 언제 끝나', 'info:contract'], ['한솔테크 매출 얼마야', 'info:revenue'],
  ]
  const badKept = kept.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-875 그대로인 말 ${kept.length}문장 — 판정 · 시키는 말 · 한눈에 · 그 업체 할 일 · 방법 · 까닭 · 비율 · 선물 · 축하 글은 예전 그대로`, badKept.length === 0, badKept)
  // 한 장 — 업무 탭의 칸 그대로
  const keys = SERVICES.map((m) => m.key)
  const st = (status: string, dueDate = '', nextStep = '') => ({ status, dueDate, nextStep, note: '', startedAt: null, completedAt: null, waitingSince: null })
  const rec = normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', status: 'active', corporateNumber: '110111-1234567', representativeBirth: '1970-12-24', services: { policyFund: st('in_progress', '2026-12-20', '사업계획서 초안 보내기'), patent: st('done'), venture: st('waiting_client', '', '확인서 사본 받기') } } as never)
  const empty = normalizeClientOps({ id: 'c2', companyName: '다움에너지', status: 'active' } as never)
  const run = (q: string, r = rec) => {
    const a = clientAsk(q, [{ id: r.id, companyName: r.companyName }])
    return a?.kind === 'info' ? clientInfoResult(a, r, D) : null
  }
  const work = run('한솔테크 정책자금 어디까지 했어')
  const done = run('한솔테크 끝난 업무 뭐야')
  const none = run('다움에너지 업무 뭐 하고 있어', empty)
  const biz = run('한솔테크 법인이야?')
  const birth = run('한솔테크 대표님 생일 언제야')
  const fin = run('한솔테크 영업이익 얼마야')
  check(
    "D-875 한 장 — 업무 탭의 상태 · 목표일 · 다음 할 일 그대로(물은 업무가 맨 위 굵게 · '끝난 업무' 는 완료한 줄이 위) · 적어 둔 업무가 없으면 없다고 · 법인/개인 · 생년월일 값은 줄에만(머리 글에 0) · 재무 숫자를 모르면 모른다고 · AI 에 안 넘김",
    keys.includes('policyFund') && work?.title === '한솔테크(주) — 업무 3개 · 진행 2 · 완료 1' && /^정책자금/.test(work.rows[0]?.label ?? '') && work.rows[0]?.value === '진행 중 · 목표 12/20 · 다음: 사업계획서 초안 보내기' && work.rows[0]?.strong === true &&
      /특허/.test(done?.rows[0]?.label ?? '') && done?.rows[0]?.value === '완료' && none?.title === '다움에너지 — 적어 둔 업무 없음' && none.rows.length === 0 && /업무 탭/.test((none.notes ?? []).join(' ')) &&
      biz?.title === '한솔테크(주) — 법인' && birth?.title === '한솔테크(주) — 대표 생년월일' && /1970-12-24 · 만 55세/.test(birth.rows[0]?.value ?? '') && !/1970/.test(birth.title) &&
      fin?.title === '한솔테크(주) — 재무 숫자 모름' && work.aiText === '' && birth.aiText === '' && work.links?.[0]?.path === '/ops/clients/cli_hansol?tab=work',
    [work?.title, work?.rows, done?.rows, none?.title, none?.notes, biz?.title, birth?.title, birth?.rows, fin?.title],
  )
}

// ---------- D-876 이어 묻기 — 분기 · 반기 · 작년 달 · 견준 말 뒤에는 견준 답으로 ----------
{
  const { planCommand } = await import('../command/router')
  const { followUp } = await import('../command/followUp')
  const D = '2026-12-10'
  const ctx = { today: D, clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }] }
  const fu = (prev: string, now: string) => {
    const f = followUp(now, { q: prev, at: 0 }, 1000, ctx)
    if (!f) return '(이어받지 않음)'
    const p = planCommand(f.text, ctx)
    const tail = p?.kind === 'money' ? `${p.ask.compare ? `cmp:${p.ask.compare.a.key}>${p.ask.compare.b.key}:${p.ask.compare.focus}${p.ask.compare.spend ? `:${p.ask.compare.spend.what}` : ''}` : p.ask.months ? `months:${p.ask.months[0]}:${p.ask.focus}` : p.ask.spend ? `spend:${p.ask.spend.from}` : p.ask.income ? `in:${p.ask.income.from}` : `${p.ask.ym}:${p.ask.focus}`}` : p?.kind === 'client' && p.ask.kind === 'info' ? `${p.ask.clientId}:${p.ask.fields.join('+')}` : p?.kind === 'list' ? `list:${p.ask.span ?? p.ask.key}` : (p?.kind ?? 'null')
    return `${f.text} → ${tail}`
  }
  const table: [string, string, string][] = [
    // 분기 · 반기 · 작년 달 — 전에는 이어받지 못했다
    ['이번 분기 매출 얼마야', '지난 분기는?', '지난 분기 매출 얼마야 → months:2026-07:revenue'], ['이번 분기 매출 얼마야', '상반기는?', '상반기 매출 얼마야 → months:2026-01:revenue'], ['이번 분기 매출 얼마야', '작년 4분기는?', '작년 4분기 매출 얼마야 → months:2025-10:revenue'],
    ['상반기 매출 얼마야', '하반기는?', '하반기 매출 얼마야 → months:2026-07:revenue'], ['작년 12월 매출 얼마야', '작년 11월은?', '작년 11월 매출 얼마야 → 2025-11:revenue'], ['이번 달 매출 얼마야', '이번 분기는?', '이번 분기 매출 얼마야 → months:2026-10:revenue'],
    // 갈래만 바꿔 물어도 그 기간 그대로(전에는 '비용은?' 이 이번 달로 답했다)
    ['이번 분기 매출 얼마야', '비용은?', '이번 분기 비용 얼마야 → months:2026-10:cost'], ['이번 분기 매출 얼마야', '남는 돈은?', '이번 분기 남는 돈 얼마야 → months:2026-10:all'], ['3분기 식비 얼마 썼어', '4분기는?', '4분기 식비 얼마 썼어 → spend:2026-10-01'],
    // 견준 말 뒤에는 견준 답으로(전에는 '지난달 비용 얼마야' 한 기간 숫자)
    ['지난달보다 매출 늘었어', '비용은?', '지난달보다 비용 늘었어 → cmp:2026-11>2026-12:cost'], ['지난달보다 매출 늘었어', '남는 돈은?', '지난달보다 남는 돈 늘었어 → cmp:2026-11>2026-12:net'], ['지난달보다 매출 늘었어', '식비는?', '지난달보다 식비 늘었어 → cmp:2026-11>2026-12:cost:식비'],
    ['지난 분기보다 매출 늘었어', '비용은?', '지난 분기보다 비용 늘었어 → cmp:2026-Q3>2026-Q4:cost'], ['작년이랑 올해 매출 비교해 줘', '비용은?', '작년이랑 올해 비용 비교해 줘 → cmp:2025>2026:cost'], ['지난달보다 매출 늘었어', '지난 분기는?', '지난 분기보다 매출 늘었어 → cmp:2026-Q3>2026-Q4:revenue'],
    // 오늘 넣은 다른 말들 — 기간 · 업체만 바꿔 물어도
    ['오늘 얼마 들어왔어', '이번 주는?', '이번 주 얼마 들어왔어 → in:2026-12-07'], ['이번 달 계약 몇 건이야', '올해는?', '올해 계약 몇 건이야 → list:year'], ['한솔테크 업무 뭐 하고 있어', '다움에너지는?', '다움에너지 업무 뭐 하고 있어 → cli_daum:work'], ['한솔테크 영업이익 얼마야', '다움에너지는?', '다움에너지 영업이익 얼마야 → cli_daum:finance'],
    // 그대로 — 한 달 물음 뒤의 갈래 · 견준 말 뒤의 업체 이름
    ['이번 달 매출 얼마야', '비용은?', '이번 달 비용 얼마야 → 2026-12:cost'], ['이번 달 식비 얼마 썼어', '교통비는?', '이번 달 교통비 얼마 썼어 → spend:2026-12-01'],
  ]
  const bad = table.filter(([a, b, w]) => fu(a, b) !== w).map(([a, b, w]) => `${a} ▶ ${b} ⇒ ${fu(a, b)}(바라는 것 ${w})`)
  check(`D-876 이어 묻기 ${table.length}쌍 — 분기 · 반기 · 작년 달도 때 말('지난 분기는? · 상반기는?') · 갈래만 바꿔도 그 기간 그대로('비용은?' 이 이번 달로 답하지 않음) · 견준 말 뒤에는 견준 답('지난달보다 매출 늘었어' ▶ '비용은?' → 지난달 ↔ 이번 달 비용)`, bad.length === 0, bad)
}

// ---------- D-877 조건만 바꿔 묻기 — '제조업 고객 몇 곳이야' ▶ '건설업은? · 서울은?' ----------
{
  const { planCommand } = await import('../command/router')
  const { followUp } = await import('../command/followUp')
  const ctx = { today: '2026-12-10', clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }] }
  const fu = (prev: string, now: string) => {
    const f = followUp(now, { q: prev, at: 0 }, 1000, ctx)
    if (!f) return '(이어받지 않음)'
    const p = planCommand(f.text, ctx)
    return p?.kind === 'list' && p.ask.seg ? JSON.stringify(p.ask.seg) : (p?.kind ?? 'null')
  }
  const table: [string, string, string][] = [
    ['제조업 고객 몇 곳이야', '건설업은?', '{"industry":"건설"}'], ['제조업 고객 몇 곳이야', 'IT는?', '{"industry":"IT"}'], ['제조업 고객 몇 곳이야', '서울은?', '{"region":"서울"}'],
    ['서울에 있는 업체 어디야', '경기는?', '{"region":"경기"}'], ['서울 제조업 업체 어디야', '경기는?', '{"region":"경기","industry":"제조"}'], ['서울 제조업 업체 어디야', '건설업은?', '{"region":"서울","industry":"건설"}'],
    ['직원 10명 넘는 업체 어디야', '20명은?', '{"staff":{"op":"gt","n":20}}'], ['매출 10억 넘는 업체 어디야', '50억은?', '{"revenue":{"op":"gt","won":5000000000}}'], ['설립 3년 안 된 업체 어디야', '5년은?', '{"years":{"op":"lt","n":5}}'],
    ['전화번호 없는 업체 어디야', '이메일은?', '{"missing":"email"}'], ['전화번호 없는 업체 어디야', '주소는?', '{"missing":"address"}'], ['법인 고객 몇 곳이야', '개인사업자는?', '{"biz":"individual"}'],
    // 이어받지 않는 것 — 업체 이름 · 까닭 · 다른 이야기 · 앞 말이 조건 목록이 아닐 때
    ['제조업 고객 몇 곳이야', '한솔테크는?', '(이어받지 않음)'], ['제조업 고객 몇 곳이야', '왜?', '(이어받지 않음)'], ['제조업 고객 몇 곳이야', '매출은?', '(이어받지 않음)'], ['서울에 있는 업체 어디야', '날씨는?', '(이어받지 않음)'], ['오늘 일정 뭐 있어', '서울은?', '(이어받지 않음)'],
  ]
  const bad = table.filter(([a, b, w]) => fu(a, b) !== w).map(([a, b, w]) => `${a} ▶ ${b} ⇒ ${fu(a, b)}(바라는 것 ${w})`)
  check(`D-877 조건만 바꿔 묻기 ${table.length}쌍 — 업종 · 지역 · 직원 수 · 매출 · 업력 · 빈 칸 · 법인/개인을 같은 갈래끼리 바꿔 끼움('서울 제조업' ▶ '경기는?' → 경기 + 제조업) · 업체 이름 · 까닭 · 다른 이야기는 이어받지 않음`, bad.length === 0, bad)
}

// ---------- D-878 업무로 여러 업체 묻기 — '정책자금 진행 중인 업체 어디야 · 진행 중인 업무 뭐 있어' ----------
{
  const { planCommand } = await import('../command/router')
  const { runListAsk } = await import('../command/listRun')
  const { workListAsk } = await import('../command/listCommand')
  const { followUp } = await import('../command/followUp')
  const D = '2026-12-10'
  const ctx = { today: D, clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }] }
  const rd = (q: string) => {
    const x = planCommand(q, ctx)
    if (!x) return 'null'
    if (x.kind === 'list') return x.ask.work ? `work:${x.ask.work.service ?? ''}:${x.ask.work.status}` : `list:${x.ask.key}`
    if (x.kind === 'client') return x.ask.kind === 'info' ? `info:${x.ask.fields.join('+')}` : x.ask.kind
    if (x.kind === 'now') return `now:${x.ask.what}`
    return x.kind
  }
  const table: [string, string][] = [
    // 전에는 규칙 답 없음 · 고객 수 전체 · 오늘 일정 · 밀린 일 · 영업 단계 보류로 읽혔다
    ['정책자금 진행 중인 업체 어디야', 'work:정책자금:doing'], ['정책자금 하고 있는 업체 몇 곳이야', 'work:정책자금:doing'], ['특허 진행 중인 업체 알려 줘', 'work:특허:doing'], ['벤처인증 끝난 업체 어디야', 'work:벤처인증:done'], ['정책자금 완료한 업체 어디야', 'work:정책자금:done'],
    ['업무 진행 중인 업체 어디야', 'work::doing'], ['진행 중인 업무 뭐 있어', 'work::doing'], ['업무 몇 개 진행 중이야', 'work::doing'], ['진행 중인 업무 몇 개야', 'work::doing'], ['회신 대기 중인 업무 뭐 있어', 'work::waiting'],
    ['보류한 업무 있는 업체 어디야', 'work::hold'], ['아직 시작 안 한 업무 뭐 있어', 'work::not_started'], ['정책자금 어디까지 했어', 'work:정책자금:any'], ['법인설립 하는 업체 어디야', 'work:법인설립:any'],
    // 그대로 — 판정 목록 · 회신 기다리는 업체 · 마감 · 한 일 돌아보기 · 작업판 · 업체 한 줄 · 시키는 말 · 방법
    ['정책자금 되는 업체 어디야', 'list:module'], ['고객 회신 기다리는 업체 어디야', 'list:waiting'], ['업무 마감 지난 업체 어디야', 'list:deadline'], ['이번 주 마감인 업무 뭐 있어', 'list:deadline'], ['이번 달 끝낸 업무 뭐야', 'week'],
    ['지금 진행 중인 일 뭐야', 'now:jobs'], ['오늘 할 일 뭐 있어', 'schedule'], ['한솔테크 업무 뭐 하고 있어', 'info:work'], ['한솔테크 정책자금 어디까지 했어', 'info:work'], ['업무 추가해 줘', 'null'], ['정책자금 진행 방법 알려 줘', 'null'], ['특허 출원 어떻게 해', 'null'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-878 업무로 여러 업체 ${table.length}문장 — 업무 이름 · 상태(진행 중 · 완료 · 회신 대기 · 보류 · 시작 전)로 · 판정 목록 · 마감 · 한 일 돌아보기 · 업체 한 줄은 예전 그대로`, bad.length === 0, bad)
  const st = (status: string, dueDate = '', nextStep = '') => ({ status, dueDate, nextStep, note: '', startedAt: null, completedAt: null, waitingSince: null })
  const a = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', status: 'active', services: { policyFund: st('in_progress', '2026-12-20', '김대표에게 초안 보내기'), patent: st('done'), venture: st('waiting_client', '', '확인서 사본 받기') } } as never)
  const b = normalizeClientOps({ id: 'c2', companyName: '다움에너지', status: 'active', services: { policyFund: st('in_progress', '2026-12-15') } } as never)
  const c = normalizeClientOps({ id: 'c3', companyName: '선한식품', status: 'active' } as never)
  const run = (q: string) => runListAsk(workListAsk(q)!, [a, b, c], D)
  const doing = run('정책자금 진행 중인 업체 어디야')
  const all = run('진행 중인 업무 뭐 있어')
  const done = run('특허 끝난 업체 어디야')
  const none = run('보류한 업무 있는 업체 어디야')
  check(
    "D-878 한 장 — 업무 탭의 상태 · 목표일 · 다음 할 일 그대로(목표일 이른 것부터 · 'n건 · 업체 n곳') · 적어 둔 업무만 · 없으면 없다고 · AI 에는 업체 · 업무 · 상태만(다음 할 일 글 0)",
    doing.title === '정책자금 진행 중인 업무 2건 · 업체 2곳' && doing.rows.map((r) => r.label).join(',') === '다움에너지,한솔테크(주)' && doing.rows[1]?.value === '정책자금 진행 중 · 목표 12/20 · 다음: 김대표에게 초안 보내기' &&
      all.title === '진행 중인 업무 3건 · 업체 2곳' && done.title === '특허 완료한 업무 1건 · 업체 1곳' && none.rows.length === 0 && /없어요/.test(none.title) &&
      !/김대표/.test(doing.aiText ?? '') && /한솔테크\(주\): 정책자금 진행 중 · 목표 12\/20/.test(doing.aiText ?? ''),
    [doing.title, doing.rows, all.title, done.title, none.title, doing.aiText],
  )
  // 앞에서 업체를 말했으면 업무 물음은 그 업체 것이 먼저(업체들을 물은 말은 그대로 목록)
  const fu = (prev: string, now: string) => followUp(now, { q: prev, at: 0 }, 1000, ctx)?.text ?? '(이어받지 않음)'
  check(
    "D-878 이어 묻기 — '한솔테크 전화번호 뭐야' ▶ '정책자금 어디까지 했어 · 진행 중인 업무 뭐 있어' 는 그 업체 업무로 · '정책자금 진행 중인 업체 어디야' 는 여러 업체 목록 그대로",
    fu('한솔테크 전화번호 뭐야', '정책자금 어디까지 했어') === '한솔테크(주) 정책자금 어디까지 했어' && fu('한솔테크 전화번호 뭐야', '진행 중인 업무 뭐 있어') === '한솔테크(주) 진행 중인 업무 뭐 있어' &&
      fu('한솔테크 전화번호 뭐야', '정책자금 진행 중인 업체 어디야') === '(이어받지 않음)' && fu('오늘 일정 뭐 있어', '진행 중인 업무 뭐 있어') === '(이어받지 않음)',
    [fu('한솔테크 전화번호 뭐야', '정책자금 어디까지 했어'), fu('한솔테크 전화번호 뭐야', '진행 중인 업무 뭐 있어'), fu('한솔테크 전화번호 뭐야', '정책자금 진행 중인 업체 어디야')],
  )
}

// ---------- D-880 조건이 붙은 '… 업체 몇 곳이야' 는 고객 수 전체가 아니다 ----------
{
  const { planCommand } = await import('../command/router')
  const rd = (q: string) => {
    const x = planCommand(q, { today: '2026-12-10', clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }] })
    return !x ? 'null' : x.kind === 'list' ? `list:${x.ask.care ?? x.ask.span ?? (x.ask.seg ? 'seg' : x.ask.key)}` : x.kind
  }
  const table: [string, string][] = [
    // 전에는 모두 조건을 버리고 고객 수 전체(계약 고객 n곳 · 잠재고객 n곳)를 냈다
    ['서류 덜 받은 업체 몇 곳이야', 'list:docs'], ['미수금 있는 업체 몇 곳이야', 'list:unpaid'], ['받을 돈 있는 업체 몇 군데야', 'list:unpaid'], ['재계약 챙길 업체 몇 곳이야', 'list:renewal'], ['오래 연락 안 한 고객 몇 명이야', 'list:quiet'],
    ['연구소 되는 업체 몇 곳이야', 'list:module'], ['정책자금 되는 고객 몇 곳이야', 'list:module'], ['고객 회신 기다리는 업체 몇 곳이야', 'list:waiting'],
    // 모르는 조건은 받지 않는다(대화로 — 전체 수를 그 답처럼 내지 않는다)
    // D-885 서류 · 인증 조건은 이제 그 조건의 목록으로(전에는 모르는 조건이라 받지 않았다) · 특허는 적는 칸이 없어 그대로 받지 않는다
    ['주주명부 있는 업체 몇 곳이야', 'list:docq'], ['벤처 인증 있는 업체 몇 곳이야', 'list:cert'], ['특허 있는 고객 몇 곳이야', 'null'],
    // 조건이 없으면 그대로 고객 수 · 다른 길잡이가 받는 조건은 그쪽
    ['우리 고객 몇 곳이야', 'list:count'], ['계약 고객 몇 곳이야', 'list:count'], ['잠재고객 몇 곳이야', 'list:count'], ['고객 몇 명이야', 'list:count'], ['전체 업체 몇 곳이야', 'list:count'], ['지금 고객 몇 곳이야', 'list:count'], ['거래처 몇 군데야', 'list:count'], ['우리 고객 총 몇 곳이야', 'list:count'],
    ['2차 미팅 단계 업체 몇 곳이야', 'list:stage'], ['이번 달 계약한 업체 몇 곳이야', 'list:month'], ['연락처 없는 업체 몇 곳이야', 'list:seg'], ['제조업 고객 몇 곳이야', 'list:seg'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-880 조건이 붙은 '몇 곳' ${table.length}문장 — '서류 덜 받은 · 미수금 있는 · 재계약 챙길 · 연구소 되는 업체 몇 곳이야' 는 그 조건의 목록으로(전에는 고객 수 전체) · 모르는 조건('주주명부 있는 업체 몇 곳')은 받지 않음 · 조건 없는 '고객 몇 곳' 은 그대로`, bad.length === 0, bad)
}

// ---------- D-881 조건이 붙은 매출은 전체 숫자로 답하지 않는다 · 이름으로 물은 받은 돈 ----------
{
  const { planCommand } = await import('../command/router')
  const { incomeResult } = await import('../command/askCommand')
  const D = '2026-12-10'
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }] })
    if (!x) return 'null'
    if (x.kind !== 'money') return x.kind
    const i = x.ask.income
    return i ? `in:${i.word ?? ''}:${i.from}~${i.to}` : x.ask.spend ? 'spend' : x.ask.months ? 'months' : x.ask.year ? `year:${x.ask.focus}` : `month:${x.ask.ym}:${x.ask.focus}`
  }
  const table: [string, string][] = [
    // 전에는 조건을 버리고 이번 달 전체 매출을 냈다 → 받지 않는다(대화로)
    ['강의 매출 얼마야', 'null'], ['컨설팅 매출 얼마야', 'null'], ['정책자금 매출 얼마야', 'null'], ['정책자금으로 번 돈 얼마야', 'null'], ['제조업 고객 매출 얼마야', 'null'], ['신규 고객 매출 얼마야', 'null'], ['카드 매출 얼마야', 'null'], ['현금 매출 얼마야', 'null'],
    // 전에는 한솔테크 매출로(거꾸로) · 급여 계산으로 갔다
    ['한솔테크 빼고 매출 얼마야', 'null'], ['이번 달 성공보수 얼마야', 'null'],
    // 이름으로 물은 받은 돈 — 매출 줄의 이름으로 거른다(전에는 규칙 답 없음 · '성공보수' 는 급여 계산)
    ['성공보수 얼마 받았어', 'in:성공보수:2026-12-01~2026-12-10'], ['계약금 얼마 들어왔어', 'in:계약금:2026-12-01~2026-12-10'], ['이번 달 강의료 얼마 들어왔어', 'in:강의료:2026-12-01~2026-12-10'], ['지난달 잔금 얼마 들어왔어', 'in:잔금:2026-11-01~2026-11-30'],
    ['올해 성공보수 얼마 받았어', 'in:성공보수:2026-01-01~2026-12-10'], ['이번 주 계약금 얼마 들어왔어', 'in:계약금:2026-12-07~2026-12-10'],
    // 조건 없는 매출 물음은 그대로
    ['이번 달 매출 얼마야', 'month:2026-12:revenue'], ['우리 매출 얼마야', 'month:2026-12:revenue'], ['총 매출 얼마야', 'month:2026-12:revenue'], ['11월 매출 얼마야', 'month:2026-11:revenue'], ['다음 달 예상 매출 얼마야', 'month:2027-01:revenue'], ['올해 매출 얼마야', 'year:revenue'],
    ['지금까지 얼마 벌었어', 'year:revenue'], ['이번 분기 매출 얼마야', 'months'], ['오늘 얼마 벌었어', 'in::2026-12-10~2026-12-10'], ['택시비 얼마 썼어', 'spend'], ['월급 600이면 세금 얼마야', 'salary'], ['대표 보수 얼마가 적정해', 'salary'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-881 돈 물음의 조건 ${table.length}문장 — '강의 매출 · 정책자금 매출 · 제조업 고객 매출 · 카드 매출' 은 전체 매출로 답하지 않음 · '○○ 빼고 매출' 은 그 업체 매출이 아님 · '성공보수 · 계약금 · 강의료 얼마 받았어' 는 그 이름의 받은 돈(급여 계산 아님) · 조건 없는 물음 · 급여 말은 그대로`, bad.length === 0, bad)
  const line = (date: string, clientName: string, label: string, amount: number) => ({ kind: 'received' as const, date, clientName, label, amount })
  const lines = [line('2026-12-02', '한솔테크(주)', '계약금', 3_000_000), line('2026-12-08', '다움에너지', '성공 보수', 5_000_000), line('2026-12-09', '', '강의료', 500_000), line('2026-11-20', '한솔테크(주)', '성공보수', 2_000_000)]
  const succ = incomeResult({ from: '2026-12-01', to: D, label: '이번 달(12월)', word: '성공보수' }, lines)
  const none = incomeResult({ from: '2026-12-01', to: D, label: '이번 달(12월)', word: '잔금' }, lines)
  check(
    "D-881 한 장 — 매출 줄의 이름에 그 낱말이 든 것만(띄어 쓴 '성공 보수' 도 · 다른 달 것은 빼고) · 없으면 없다고 · 세는 기준 한 줄",
    succ.title === '이번 달(12월) 들어온 성공보수 5,000,000원 — 1건' && /다움에너지 성공 보수 5,000,000원/.test(succ.rows[0]?.value ?? '') && /'성공보수'가 든 줄만/.test((succ.notes ?? []).join(' ')) && none.title === '이번 달(12월) 들어온 잔금이 없어요' && !/다움에너지/.test(succ.aiText ?? ''),
    [succ.title, succ.rows, succ.notes, none.title],
  )
}

// ---------- D-882 낱말로 묻는 일정 · 조건이 붙은 쓴 돈 ----------
{
  const { planCommand } = await import('../command/router')
  const { scheduleAnswer, scheduleQuery } = await import('../command/scheduleCommand')
  const D = '2026-12-10'
  const clients = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const x = planCommand(q, { today: D, clients })
    if (!x) return 'null'
    if (x.kind === 'schedule') return `schedule:${x.query.word ? `'${x.query.word}'${x.query.dated ? `:${x.query.from}~${x.query.to}` : ''}` : x.query.clientId ? 'client' : x.query.label}`
    if (x.kind === 'money') return x.ask.spend ? 'spend' : `money:${x.ask.focus}`
    return x.kind
  }
  const table: [string, string][] = [
    // 전에는 낱말을 버리고 오늘 일정 전체를 냈다
    ['세무사 일정 뭐 있어', "schedule:'세무사'"], ['은행 일정 뭐 있어', "schedule:'은행'"], ['미팅 일정만 알려 줘', "schedule:'미팅'"], ['회의 일정 알려 줘', "schedule:'회의'"], ['정책자금 관련 할 일 뭐 있어', "schedule:'정책자금'"], ['서류 관련 할 일 뭐 있어', "schedule:'서류'"],
    ['이번 주 세무사 일정 뭐 있어', "schedule:'세무사':2026-12-10~2026-12-13"], ['내일 미팅 일정 뭐 있어', "schedule:'미팅':2026-12-11~2026-12-11"],
    // 그대로 — 때 · 꾸미는 말 · 업체 이름 · 넣으라는 말 · 준비 물음
    ['오늘 일정 뭐 있어', 'schedule:오늘'], ['남은 일정 뭐 있어', 'schedule:오늘'], ['미룬 할 일 뭐 있어', 'schedule:오늘'], ['이번 주 일정 뭐 있어', 'schedule:이번 주'], ['12월 일정 뭐 있어', 'schedule:12월'], ['개인 일정 뭐 있어', 'schedule:오늘'], ['중요한 일정 뭐 있어', 'schedule:오늘'],
    ['한솔테크 일정 뭐 있어', 'schedule:client'], ['한솔테크 할 일 뭐 있어', 'schedule:client'], ['세무사 일정 넣어 줘', 'todo'], ['세무사 미팅 준비 뭐 해야 돼', 'null'],
    // 조건이 붙은 쓴 돈은 전체 비용으로 답하지 않는다(전에는 이번 달 전체)
    ['카드로 얼마 썼어', 'null'], ['현금으로 얼마 썼어', 'null'], ['마케팅에 얼마 썼어', 'null'], ['고객 접대에 얼마 썼어', 'null'], ['음료 얼마 썼어', 'null'],
    ['이번 달 얼마 썼어', 'money:cost'], ['이번 달 비용 얼마야', 'money:cost'], ['이 달 비용 정리해 보기', 'money:cost'], ['지난달 비용 얼마 썼어', 'money:cost'], ['올해 비용 얼마야', 'money:cost'], ['우리 회사 비용 얼마야', 'money:cost'], ['식비 얼마 썼어', 'spend'], ['광고비 얼마 썼어', 'spend'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-882 ${table.length}문장 — '세무사 일정 · 은행 관련 할 일 · 이번 주 미팅 일정' 은 글에 그 낱말이 든 것만(전에는 오늘 일정 전체) · 때 · 꾸미는 말 · 업체 이름은 낱말이 아님 · '카드로 · 마케팅에 얼마 썼어' 는 전체 비용으로 답하지 않음 · 조건 없는 비용 물음은 그대로`, bad.length === 0, bad)
  const e = (id: string, content: string, dueDate: string | null, extra: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, userId: null, entryType: 'follow_up', entryDate: '2026-12-01', content, clientId: null, serviceKey: null, dueDate, completed: false, completedAt: null, pinned: false, createdAt: '', updatedAt: '', ...extra }) as JournalEntry
  const entries = [e('a', '세무사 통화', '2026-12-08'), e('b', '세무사 미팅 3시', '2026-12-12'), e('c', '은행 서류 내기', '2026-12-11'), e('d', '세무사 자료 정리', null), e('z', '세무사 인사', '2026-12-09', { completed: true })]
  const sc = [{ id: 'c1', companyName: '다움에너지', nextAction: '세무사 소개하기', nextActionDueDate: '2026-12-20', archivedAt: null }]
  const all = scheduleAnswer(scheduleQuery('세무사 일정 뭐 있어', D)!, entries, sc, D)
  const week = scheduleAnswer(scheduleQuery('이번 주 세무사 일정 뭐 있어', D)!, entries, sc, D)
  const none = scheduleAnswer(scheduleQuery('변호사 일정 뭐 있어', D)!, entries, sc, D)
  check(
    "D-882 한 장 — 글에 '세무사' 가 든 남은 할 일(늦은 것 먼저 · 기한 없는 것 뒤 · 끝낸 것은 빼고) + 다음 약속 · 때를 말하면 그 기간 것만 · 없으면 없다고 · AI 에 안 넘김",
    all.title === "'세무사' 일정 · 할 일 4개 · 늦은 것 1개" && all.rows.map((r) => r.value).join('|') === '세무사 통화|세무사 미팅 3시|세무사 자료 정리|세무사 소개하기 · 다움에너지' && all.rows[0]?.strong === true &&
      week.title === "이번 주 '세무사' 일정 · 할 일 1개" && week.rows[0]?.value === '세무사 미팅 3시' && none.title === "'변호사'가 든 일정 · 할 일이 없어요" && all.aiText === '',
    [all.title, all.rows, week.title, week.rows, none.title],
  )
}

// ---------- D-834 말로 끝까지 — 한 번 누르는 판에 '응 · 아니' ----------
{
  const { confirmSay } = await import('../command/confirmSay')
  const yes = ['응', '네', '그래', '좋아', '응 적어 줘', '적어 줘', '넣어 줘', '그렇게 해 줘', '네 해 주세요', '확인', '오케이', '부탁해', '응.']
  const no = ['아니', '아니야', '됐어', '취소', '그만', '하지 마', '적지 마', '괜찮아']
  const neither = ['', '?', '응 근데 3만 원이야', '택시비 2만 원 썼어', '오늘 일정 뭐 있어', '아니 내일로 옮겨 줘', '한솔테크', '주소는?', '적어 줘 주차비 3천 원', '네이버']
  check(
    "D-834 대답으로 읽는 말: '응 · 네 · 그래 · 적어 줘 · 그렇게 해 줘' → 예 · '아니 · 됐어 · 취소 · 하지 마' → 아니요 · 다른 말이 섞인 말('응 근데 3만 원이야' · '아니 내일로 옮겨 줘')은 대답이 아니다",
    yes.every((q) => confirmSay(q) === 'yes') && no.every((q) => confirmSay(q) === 'no') && neither.every((q) => confirmSay(q) === null),
    [...yes.filter((q) => confirmSay(q) !== 'yes'), ...no.filter((q) => confirmSay(q) !== 'no'), ...neither.filter((q) => confirmSay(q) !== null)],
  )
}

// ---------- D-835 존댓말도 반말과 똑같이 — 말끝만 반말로(plainSpeech) · 묻는 말끝은 그대로 ----------
{
  const { plainSpeech } = await import('../command/spoken')
  const { confirmSay } = await import('../command/confirmSay')
  const { followUp } = await import('../command/followUp')
  const { compoundParts } = await import('../command/compound')
  const clients = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const ctx = { today: '2026-12-09', clients }
  const kind = (q: string, basic = false) => planCommand(q, { ...ctx, basic })?.kind ?? null
  const ends: [string, string][] = [
    ['오늘 일정 알려 주세요', '오늘 일정 알려 줘'],
    // D-853 묻는 꼴의 시키는 말('보여 주시겠어요?')은 물음표를 뗀다 — 남기면 쓰는 일('넣어 줄 수 있어?')이 물음으로 읽혀 아무 일도 안 한다
    ['보여 주시겠어요?', '보여 줘'],
    ['알려 주실래요', '알려 줘'],
    ['넣어 주십시오.', '넣어 줘.'],
    ['이번 달 매출이 얼마입니까', '이번 달 매출이 얼마야'],
    ['한솔테크 전화번호가 뭔가요', '한솔테크 전화번호가 뭐야'],
    ['몇 시예요', '몇 시야'],
    ['며칠이죠', '며칠이야'],
    ['직원이 몇 명인가요', '직원이 몇 명이야'],
    ['새 상담 신청 있나요', '새 상담 신청 있어'],
    ['한솔테크 통화했습니다', '한솔테크 통화했어'],
    ['옮겨도 되나요', '옮겨도 돼'],
    ['옮기지 마세요', '옮기지 마'],
    ['택시비 2만 원 기록해 주세요', '택시비 2만 원 적어 줘'],
    ['택시비 2만 원 적어 놔 주세요', '택시비 2만 원 적어 줘'],
    ['일정 가르쳐 주세요', '일정 알려 줘'],
  ]
  const keep = ['세무사 통화 끝났나요?', '한솔테크 잔금 받았습니까', '오늘 할 일 다 했나', '방금 뭐 했죠', '한솔테크 메모해 주세요 대표님이 내일 전화 주세요 하심', '안녕하세요', '좋아요', '한솔테크 통화 내용 기록해 줘']
  check(
    "D-835 말끝만 반말로: '알려 주세요 · 주시겠어요 · 주실래요 · 주십시오' → 줘 · '얼마입니까 · 뭔가요 · 몇 시예요' → 야 · '있나요' → 있어 · '했습니다' → 했어 · '되나요' → 돼 · '마세요' → 마 — 묻는 말끝('끝났나요 · 받았습니까 · 했나')과 가운데 글은 그대로",
    ends.every(([a, b]) => plainSpeech(a) === b) && keep.every((q) => plainSpeech(q) === q),
    [...ends.filter(([a, b]) => plainSpeech(a) !== b).map(([a]) => `${a} → ${plainSpeech(a)}`), ...keep.filter((q) => plainSpeech(q) !== q).map((q) => `${q} → ${plainSpeech(q)}`)],
  )
  const pairs: [string, string][] = [
    ['오늘 일정 알려 주세요', '오늘 일정 알려 줘'],
    ['오늘 일정 좀 알려 주시겠어요?', '오늘 일정 좀 알려 줘'],
    ['한솔테크 전화번호 뭐예요', '한솔테크 전화번호 뭐야'],
    ['한솔테크 주소가 어디인가요', '한솔테크 주소 어디야'],
    ['이번 달 매출이 얼마인가요', '이번 달 매출 얼마야'],
    ['우리 고객 몇 곳인가요', '우리 고객 몇 곳이야'],
    ['택시비 2만 원 적어 주세요', '택시비 2만 원 적어 줘'],
    ['택시비 2만 원 기록해 주세요', '택시비 2만 원 적어 줘'],
    ['주유비 6만 원 썼습니다', '주유비 6만 원 썼어'],
    ['내일 오후 3시 한솔테크 미팅 일정에 넣어 주시겠어요', '내일 오후 3시 한솔테크 미팅 일정에 넣어 줘'],
    ['한솔테크 직원 20명으로 수정해 주세요', '한솔테크 직원 20명으로 바꿔 줘'],
    ['한솔테크 전화번호 010-1111-2222로 변경해 주세요', '한솔테크 전화번호 010-1111-2222로 바꿔 줘'],
    ['글자 크게 해 주십시오', '글자 크게 해 줘'],
    ['글자 크게 해요', '글자 크게 해 줘'],
    ['방금 거 취소 부탁해요', '방금 거 취소해 줘'],
    ['오늘 브리핑 부탁드립니다', '오늘 브리핑해 줘'],
    ['오늘 일정 부탁해요', '오늘 일정 알려 줘'],
    ['이번 달 매출 궁금해요', '이번 달 매출 알려 줘'],
    ['다음 주 일정 봅시다', '다음 주 일정 보여 줘'],
    ['한솔테크 통화했습니다', '한솔테크 통화했어'],
    ['한솔테크 사업자등록증 받았습니다', '한솔테크 사업자등록증 받았어'],
    ['새 상담 신청 있습니까', '새 상담 신청 있어'],
    ['블로그 글 내일로 연기해 주세요', '블로그 글 내일로 미뤄 줘'],
    ['소리 켜 주세요', '소리 켜 줘'],
    ['뭐라고 말하면 되나요', '뭐라고 말하면 돼'],
    ['사업자등록증은 어디서 떼나요', '사업자등록증은 어디서 떼'],
    ['업체 등록은 어떻게 하나요', '업체 등록은 어떻게 해'],
    ['한솔테크 서류 요청해 주세요', '한솔테크 서류 요청해 줘'],
    ['콘텐츠 3개 뽑아 주세요', '콘텐츠 3개 뽑아 줘'],
  ]
  const off = pairs.filter(([a, b]) => kind(b) === null || kind(a) !== kind(b) || kind(a, true) !== kind(b, true))
  check('D-835 존댓말 = 반말(같은 갈래 · 대표 · 구독 고객): 주세요 · 주시겠어요 · 인가요 · 했습니다 · 부탁해요 · 궁금해요 · 봅시다 · 수정해 주세요 · 연기해 주세요 · …해요', off.length === 0, off.map(([a, b]) => `${a} → ${kind(a)} / ${b} → ${kind(b)}`))
  check(
    "D-835 묻는 말 · 하지 말라는 말은 존댓말이어도 바꾸지 않는다: '통화 끝났나요? · 다 했습니까' 는 끝내기가 아니고 · '잔금 받았나요' 는 입금 적기가 아니고 · '옮기지 마세요 · 옮기지 말아 주세요 · 옮기지 마십시오 · 옮겨도 될까요 · 적지 마세요' 는 안 함 · '삭제해 주세요 · 문자 보내 주세요' 는 안내 한 장",
    kind('세무사 통화 끝났나요?') !== 'todo-edit' &&
      kind('오늘 할 일 다 했습니까') !== 'todo-edit' &&
      kind('한솔테크 잔금 받았나요') !== 'fee' &&
      ['한솔테크 2차 미팅으로 옮기지 마세요', '한솔테크 2차 미팅으로 옮기지 말아 주세요', '한솔테크 2차 미팅으로 옮기지 마십시오', '한솔테크 2차 미팅으로 옮겨도 될까요', '한솔테크 2차 미팅으로 옮겨도 되나요', '택시비 2만 원 적지 마세요'].every((q) => kind(q) === null) &&
      kind('한솔테크 삭제해 주세요') === 'refuse' &&
      kind('고객한테 문자 보내 주세요') === 'refuse',
    ['세무사 통화 끝났나요?', '오늘 할 일 다 했습니까', '한솔테크 잔금 받았나요', '한솔테크 2차 미팅으로 옮기지 마십시오', '택시비 2만 원 적지 마세요', '한솔테크 삭제해 주세요'].map((q) => `${q} → ${kind(q)}`),
  )
  check(
    "D-835 돌려 말한 말: '한솔테크 메모 보고 싶어요' 는 '보고 싶어요' 라는 메모가 아니다 · '대표님 내일 봅시다'(만나자는 말)는 화면을 열지 않는다 · '한솔테크 서류함 보고 싶어요' → 그 서류함",
    kind('한솔테크 메모 보고 싶어요') !== 'memo' && kind('한솔테크 메모 궁금해요') !== 'memo' && kind('한솔테크 대표님 내일 봅시다') === null && kind('내일 영화 볼래요') === null && kind('한솔테크 서류함 보고 싶어요') === 'open',
    ['한솔테크 메모 보고 싶어요', '한솔테크 대표님 내일 봅시다', '한솔테크 서류함 보고 싶어요'].map((q) => `${q} → ${kind(q)}`),
  )
  // 돌려 묻는 꼴은 읽기만 하는 답으로 읽힐 때만 — '글자 크게 하면 어떻게 돼' 가 글자를 키우지 않는다
  const round: [string, string | null][] = [
    ['오늘 일정이 어떻게 되나요', 'schedule'],
    ['오늘 일정이요', 'schedule'],
    ['이번 달 매출 확인해 주세요', 'money'],
    ['이번 달 매출 좀 볼 수 있을까요', 'money'],
    ['한솔테크 전화번호요', 'client'],
    ['한솔테크 미팅이 언제인가요', 'client'],
    ['한솔테크 서류 확인해 주세요', 'open'],
    ['글자 크게 하면 어떻게 돼', null],
    ['한솔테크 2차 미팅으로 옮기면 어떻게 돼', null],
    ['한솔테크 삭제하면 어떻게 되나요', null],
    ['내일요', null],
    ['무엇을 도와줄 수 있나요', 'help'],
    ['어떻게 사용하나요', 'open'],
    ['택시비 2만 원 나갔어요', 'money-write'],
    ['한솔테크 메모 좀 남겨 줘 대표님 다음 주 출장', 'memo'],
    ['잘못 적었어요 취소해 주세요', 'undo'],
    ['문의드립니다', 'open'],
    ['담당자와 통화하고 싶습니다', 'open'],
    ['오류가 났어요', 'open'],
    ['로그아웃 하고 싶어요', 'account'],
  ]
  check(
    "D-835 돌려 묻는 말 · 흔한 존댓말: '오늘 일정이 어떻게 되나요 · 오늘 일정이요 · 매출 확인해 주세요 · 전화번호요' → 그 한 장 · '글자 크게 하면 어떻게 돼 · 옮기면 어떻게 돼' 는 바꾸지 않음 · '무엇을 도와줄 수 있나요' → 도움말 · '택시비 2만 원 나갔어요 · 메모 좀 남겨 줘 · 잘못 적었어요 취소해 주세요 · 문의드립니다 · 오류가 났어요'",
    round.every(([q, k]) => kind(q) === k) && kind('한 달에 얼마예요', true) === 'account' && kind('오류 나도 괜찮아?') === null && kind('오류 나면 어떻게 해') === null,
    [...round.filter(([q, k]) => kind(q) !== k).map(([q]) => `${q} → ${kind(q)}`), `한 달에 얼마예요(고객) → ${kind('한 달에 얼마예요', true)}`],
  )
  const yes = ['네', '네 적어 주세요', '예 그렇게 해 주세요', '네 맞습니다', '좋습니다', '적어 주세요', '부탁드립니다', '그래요']
  const no = ['아니요', '아닙니다', '됐습니다', '괜찮습니다', '하지 마세요', '취소해 주세요', '적지 마세요']
  check(
    "D-835 존댓말 대답: '네 적어 주세요 · 네 맞습니다 · 좋습니다 · 부탁드립니다' → 예 · '아닙니다 · 됐습니다 · 괜찮습니다 · 하지 마세요' → 아니요 · '네 근데 3만 원이에요' 는 대답이 아니다",
    yes.every((q) => confirmSay(q) === 'yes') && no.every((q) => confirmSay(q) === 'no') && confirmSay('네 근데 3만 원이에요') === null,
    [...yes.filter((q) => confirmSay(q) !== 'yes'), ...no.filter((q) => confirmSay(q) !== 'no')],
  )
  const fu = (a: string, b: string) => followUp(b, { q: a, at: 1000 }, 2000, ctx)?.text ?? null
  const parts = (q: string) => (compoundParts(q, ctx) ?? []).map((x) => x.plan.kind).join('+')
  check(
    "D-835 존댓말로 열기 · 이어 묻기 · 이어 말하기: '고객 관리 열어 주세요 · 일정 화면 좀 열어 주실래요 · 서류함 어디예요' · '주소는요? · 다움에너지는요? · 내일은요?' · '일정 알려 주시고 매출도 알려 주세요'",
    commandSubject('고객 관리 열어 주세요') === '고객 관리' &&
      commandSubject('일정 화면 좀 열어 주실래요') === '일정' &&
      commandSubject('스레드 열어 주시겠어요?') === '스레드' &&
      commandSubject('서류함 어디예요') === '서류함' &&
      fu('한솔테크 전화번호 뭐예요', '주소는요?') === '한솔테크(주) 주소는요?' &&
      fu('한솔테크 전화번호 알려 주세요', '다움에너지는요?') === '다움에너지 전화번호 알려 주세요' &&
      fu('오늘 일정 알려 주세요', '내일은요?') === '내일 일정 알려 주세요' &&
      kind('한솔테크(주) 주소는요?') === 'client' &&
      parts('오늘 일정 알려 주시고 이번 달 매출도 알려 주세요') === 'schedule+money' &&
      parts('택시비 2만 원 적어 주시고 내일 3시 한솔테크 미팅 넣어 주세요') === 'money-write+todo',
    [commandSubject('일정 화면 좀 열어 주실래요'), fu('한솔테크 전화번호 뭐예요', '주소는요?'), fu('오늘 일정 알려 주세요', '내일은요?'), parts('오늘 일정 알려 주시고 이번 달 매출도 알려 주세요'), parts('택시비 2만 원 적어 주시고 내일 3시 한솔테크 미팅 넣어 주세요')],
  )
}

// ---------- D-836 군말 · 다르게 부른 낱말도 똑같이 — 앞뒤 군말 떼기 · 때를 이르는 다른 말 · 낱말 바꿔 읽기는 읽기만 하는 답일 때만 ----------
{
  const { trimFillers, plainWords } = await import('../command/spoken')
  const clients = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const ctx = { today: '2026-12-09', clients }
  const plan = (q: string) => planCommand(q, ctx)
  const kind = (q: string) => plan(q)?.kind ?? null
  const trims: [string, string][] = [
    ['음 오늘 일정 알려 줘', '오늘 일정 알려 줘'],
    ['어 금요일에 뭐 있어', '금요일에 뭐 있어'],
    ['저기 혹시 내일 뭐 있어', '내일 뭐 있어'],
    ['아 맞다 내일 3시 미팅 넣어 줘', '내일 3시 미팅 넣어 줘'],
    ['오늘 일정 알려 줘 좀', '오늘 일정 알려 줘'],
    ['내일 3시 미팅 넣어 줘 지금', '내일 3시 미팅 넣어 줘'],
    ['오늘 일정 알려 주세요 부탁드립니다', '오늘 일정 알려 주세요'],
    ['한솔테크 전화번호 뭐야 좀?', '한솔테크 전화번호 뭐야?'],
  ]
  const keeps = ['그 업체 전화번호 뭐야', '저 회사 주소 어디야', '음', '아 맞다', '택시비 2만 원 지금', '글자 좀 크게']
  check(
    "D-836 군말 떼기: '음 · 어 · 저기 · 혹시 · 아 맞다' 로 시작한 말 · 말끝 뒤의 '좀 · 지금 · 부탁드립니다' — '그 업체 · 저 회사' 와 말끝이 아닌 곳의 '지금 · 좀' 은 그대로",
    trims.every(([a, b]) => trimFillers(a) === b) && keeps.every((q) => trimFillers(q) === q),
    [...trims.filter(([a, b]) => trimFillers(a) !== b).map(([a]) => `${a} → ${trimFillers(a)}`), ...keeps.filter((q) => trimFillers(q) !== q).map((q) => `${q} → ${trimFillers(q)}`)],
  )
  const days: [string, string][] = [
    ['금일 일정', '오늘 일정'],
    ['명일 3시 미팅', '내일 3시 미팅'],
    ['낼 뭐 있어', '내일 뭐 있어'],
    ['담주 일정', '다음 주 일정'],
    ['차주 화요일 2시 방문', '다음 주 화요일 2시 방문'],
    ['금주 일정', '이번 주 일정'],
    ['내달 예상 매출', '다음 달 예상 매출'],
    ['전월 매출', '지난달 매출'],
    ['금년 매출', '올해 매출'],
    ['오늘 스케줄', '오늘 일정'],
  ]
  const dayKeep = ['입금일 언제야', '설명일 뿐이야', '한솔테크 차주가 누구야', '차주 신용등급']
  check(
    "D-836 때를 이르는 다른 말: '금일 · 명일 · 낼 · 담주 · 차주 화요일 · 금주 · 내달 · 전월 · 금년 · 스케줄' → 아는 말 · '입금일 · 차주(빌린 사람)' 는 그대로",
    days.every(([a, b]) => plainWords(a) === b) && dayKeep.every((q) => plainWords(q) === q),
    [...days.filter(([a, b]) => plainWords(a) !== b).map(([a]) => `${a} → ${plainWords(a)}`), ...dayKeep.filter((q) => plainWords(q) !== q).map((q) => `${q} → ${plainWords(q)}`)],
  )
  const same: [string, string][] = [
    ['음 오늘 일정 알려 줘', '오늘 일정 알려 줘'],
    ['혹시 한솔테크 전화번호 뭐야', '한솔테크 전화번호 뭐야'],
    ['일단 택시비 2만 원 적어 줘', '택시비 2만 원 적어 줘'],
    ['참 한솔테크 잔금 받았어', '한솔테크 잔금 받았어'],
    ['오늘 일정 좀 알려 주세요 부탁드립니다', '오늘 일정 알려 줘'],
    ['금일 일정 알려 줘', '오늘 일정 알려 줘'],
    ['낼 뭐 있어', '내일 뭐 있어'],
    ['전월 매출 얼마야', '지난달 매출 얼마야'],
    ['이번 달 수익 얼마야', '이번 달 매출 얼마야'],
    ['이번 달 경비 얼마야', '이번 달 비용 얼마야'],
    ['다움에너지 문서 뭐 남았지', '다움에너지 서류 뭐 남았지'],
    ['내일 투두 뭐야', '내일 할 일 뭐야'],
    ['한솔테크 사장님 이름 뭐야', '한솔테크 대표 이름 뭐야'],
    ['받을 돈 있는 고객사', '받을 돈 있는 업체'],
    ['한솔테크 연락처 알려 줘', '한솔테크 전화번호 알려 줘'],
    ['내일 3시 회의 있어', '내일 3시 미팅 있어'],
  ]
  const off = same.filter(([a, b]) => kind(b) === null || kind(a) !== kind(b))
  check('D-836 군말 · 다른 낱말 = 원래 말(같은 갈래): 음 … · 혹시 … · 금일 · 낼 · 전월 · 수익 · 경비 · 문서 · 투두 · 사장님 · 고객사 · 연락처 · 회의', off.length === 0, off.map(([a, b]) => `${a} → ${kind(a)} / ${b} → ${kind(b)}`))
  const myung = plan('명일 3시 한솔테크 미팅 넣어 줘')
  const meet = plan('내일 3시 팀 회의 넣어 줘')
  const now2 = plan('내일 3시 한솔테크 미팅 넣어 줘 지금')
  check(
    "D-836 적는 말은 뜻만 바로잡고 적은 말은 그대로: '명일 3시 … 넣어 줘' → 내일로(오늘로 들어가지 않는다) · '팀 회의' 는 '팀 회의' 그대로 · '넣어 줘 지금' 은 할 일 하나 · '○○ 수입 30억으로 적어 줘' 는 내 장부에 적지 않는다 · '오늘 회의 메모 정리해 줘' 는 일정 목록이 아니다",
    myung?.kind === 'todo' && myung.items.length === 1 && myung.items[0].date === '2026-12-10' &&
      meet?.kind === 'todo' && /팀 회의/.test(meet.items[0].content) &&
      now2?.kind === 'todo' && now2.items.length === 1 &&
      kind('한솔테크 수입 30억으로 적어 줘') !== 'money-write' && kind('한솔테크 수익 30억으로 적어 줘') !== 'money-write' && kind('한솔테크 수입 300만 원 적어 줘') === 'money-write' &&
      kind('오늘 회의 메모 정리해 줘') === null && kind('오늘 미팅 메모 정리해 줘') === null && kind('오늘 미팅 정리해 줘') === 'schedule',
    [myung?.kind === 'todo' ? myung.items.map((i) => `${i.date} ${i.content}`).join(';') : String(myung?.kind), meet?.kind === 'todo' ? meet.items[0].content : String(meet?.kind), kind('한솔테크 수입 30억으로 적어 줘'), kind('오늘 회의 메모 정리해 줘')],
  )
}

// ---------- D-837 말로 넣은 할 일이 맞는 날짜로 — '20일 · 월말 · 주말 · 한 달 뒤 · 사흘 뒤 · 금욜' ----------
{
  const T = '2026-12-09' // 수요일
  const ctx = { today: T, clients: [{ id: 'c1', companyName: '한솔테크(주)' }] }
  const day = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'todo' ? p.items.map((i) => i.date).join(';') : `(${p?.kind ?? 'null'})`
  }
  const text = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'todo' ? p.items.map((i) => i.content).join(';') : ''
  }
  const when: [string, string][] = [
    ['내일', '2026-12-10'], ['모레', '2026-12-11'], ['내일모레', '2026-12-11'], ['글피', '2026-12-12'],
    ['금요일', '2026-12-11'], ['금욜', '2026-12-11'], ['월욜', '2026-12-14'], ['다음 주 금요일', '2026-12-18'], ['다다음 주 월요일', '2026-12-21'], ['담주 화요일', '2026-12-15'],
    ['3일 뒤', '2026-12-12'], ['이틀 뒤', '2026-12-11'], ['사흘 뒤', '2026-12-12'], ['나흘 뒤', '2026-12-13'], ['열흘 뒤', '2026-12-19'], ['보름 뒤', '2026-12-24'], ['일주일 뒤', '2026-12-16'], ['2주 뒤', '2026-12-23'], ['한 달 뒤', '2027-01-09'], ['석 달 뒤', '2027-03-09'],
    ['12월 20일', '2026-12-20'], ['20일', '2026-12-20'], ['20일날', '2026-12-20'], ['이번 달 20일', '2026-12-20'], ['5일', '2027-01-05'], ['1월 5일', '2027-01-05'], ['다음 달 5일', '2027-01-05'],
    ['월말', '2026-12-31'], ['이달 말', '2026-12-31'], ['연말', '2026-12-31'], ['다음 달 초', '2027-01-01'], ['다음 주 초', '2026-12-14'], ['주말', '2026-12-12'], ['다음 주말', '2026-12-19'],
    ['명일', '2026-12-10'], ['금일', '2026-12-09'],
  ]
  const wrong = when.flatMap(([w, want]) => [`${w} 3시에 세무사 통화 넣어 줘`, `${w} 한솔테크 미팅 일정에 넣어 줘`].filter((q) => day(q) !== want).map((q) => `${q} → ${day(q)}(바라는 날 ${want})`))
  check(`D-837 날짜 말 ${when.length}가지 × 두 꼴 — '20일 · 월말 · 주말 · 사흘 뒤 · 일주일 뒤 · 한 달 뒤 · 금욜' 이 오늘이 아니라 그날로 들어간다`, wrong.length === 0, wrong)
  // 날 수 · 기간은 날짜가 아니다(오늘 그대로 · 내용에 남는다)
  const spans = ['2일 차 교육 일정에 넣어 줘', '3일 동안 출장 일정에 넣어 줘', '5일 연속 야근 일정에 넣어 줘', '30일 이내 보완 서류 내기 일정에 넣어 줘', '주 5일 근무표 만들기 일정에 넣어 줘', '10일 치 영수증 정리 일정에 넣어 줘', '7일 안에 답장하기 일정에 넣어 줘']
  check(
    "D-837 날 수 · 기간('3일 동안 · 5일 연속 · 30일 이내 · 주 5일 · 10일 치')은 날짜로 읽지 않는다 · 분명한 날짜 말이 있으면 그 말이 날짜('내일 20일 치 자료 준비' → 내일 · '20일 치' 는 내용) · '연말정산' 은 날짜가 아니다",
    spans.every((q) => day(q) === T && /\d+일/.test(text(q))) && day('내일 20일 치 자료 준비 넣어 줘') === '2026-12-10' && /20일 치/.test(text('내일 20일 치 자료 준비 넣어 줘')) && day('연말 정산 서류 챙기기 일정에 넣어 줘') === T && /연말 정산/.test(text('연말 정산 서류 챙기기 일정에 넣어 줘')) && text('20일까지 제안서 보내기 넣어 줘') === '제안서 보내기',
    [...spans.filter((q) => day(q) !== T).map((q) => `${q} → ${day(q)}`), day('내일 20일 치 자료 준비 넣어 줘'), text('연말 정산 서류 챙기기 일정에 넣어 줘')],
  )
  const sched = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'schedule' ? `${p.query.from}~${p.query.to}` : `(${p?.kind ?? 'null'})`
  }
  const edit = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'todo-edit' ? p.cmd.to : `(${p?.kind ?? 'null'})`
  }
  const bare = planCommand('20일 한솔테크 미팅', ctx)
  check(
    "D-837 같은 날짜 읽기를 쓰는 다른 길: '20일에 뭐 있어 · 월말 일정 알려 줘 · 사흘 뒤 일정' → 그날 일정 · '잔금 청구 20일로 옮겨 줘 · 월말로 미뤄 줘 · 일주일 뒤로' → 그날로 · 말끝 없는 '20일 한솔테크 미팅' → 한 번 누르는 판(그날) · 들은 약속('20일에 2차 미팅 하자고 하심')",
    sched('20일에 뭐 있어') === '2026-12-20~2026-12-20' && sched('월말 일정 알려 줘') === '2026-12-31~2026-12-31' && sched('사흘 뒤 일정 뭐 있어') === '2026-12-12~2026-12-12' &&
      edit('잔금 청구 20일로 옮겨 줘') === '2026-12-20' && edit('잔금 청구 월말로 미뤄 줘') === '2026-12-31' && edit('잔금 청구 일주일 뒤로 미뤄 줘') === '2026-12-16' &&
      bare?.kind === 'todo' && bare.ask === true && bare.items[0].date === '2026-12-20' &&
      talkNext('대표님이 20일에 2차 미팅 하자고 하셨어', T)?.date === '2026-12-20' && talkNext('주 5일 근무하는 직원 상담했어', T) === null && talkNext('대표님이 3일 만에 연락 주심', T) === null,
    [sched('20일에 뭐 있어'), sched('월말 일정 알려 줘'), edit('잔금 청구 20일로 옮겨 줘'), edit('잔금 청구 월말로 미뤄 줘'), String(bare?.kind)],
  )
}

// ---------- D-838 말한 금액이 맞는 숫자로 — '3천만 원' 이 3억 1천만 원으로 읽히던 것 ----------
{
  const ctx = { today: '2026-12-09', clients: [{ id: 'c1', companyName: '한솔테크(주)' }] }
  const amt = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'money-write' ? p.cmd.amount : null
  }
  const says: [string, number][] = [
    ['2만 원', 20000], ['만 원', 10000], ['만 오천 원', 15000], ['삼만 오천 원', 35000], ['3만 5천 원', 35000], ['오천 원', 5000], ['천오백 원', 1500], ['9,900원', 9900], ['만 이천 원', 12000],
    ['십만 원', 100000], ['삼십오만 원', 350000], ['백만 원', 1000000], ['백이십만 원', 1200000], ['이백오십만 원', 2500000],
    ['천만 원', 10000000], ['1천만 원', 10000000], ['3천만 원', 30000000], ['5천만 원', 50000000], ['천이백만 원', 12000000], ['1천2백만 원', 12000000], ['이천오백만 원', 25000000], ['2천5백만 원', 25000000], ['2천 5백만 원', 25000000], ['2500만 원', 25000000],
    ['1억 원', 100000000], ['일억 원', 100000000], ['1억 2천만 원', 120000000], ['1억2천만원', 120000000], ['일억 이천만 원', 120000000], ['1억 2천 5백만 원', 125000000], ['2억 3천만 원', 230000000], ['12억 5천만 원', 1250000000],
    ['2만 3천5백 원', 23500], ['이만 삼천오백 원', 23500], ['1만 5천5백 원', 15500],
  ]
  const wrong = says.flatMap(([say, want]) => [`택시비 ${say} 비용으로 적어 줘`, `점심값 ${say} 썼어`].filter((q) => amt(q) !== want).map((q) => `${q} → ${amt(q)}(바라는 값 ${want})`))
  check(`D-838 말한 금액 ${says.length}가지 × 두 꼴 — '3천만 원 · 1천만 원 · 2천5백만 원 · 1억 2천만 원 · 12억 5천만 원' 이 맞는 숫자로('3천만' 의 '천만' 을 또 바꿔 3억 1천만이 되지 않는다)`, wrong.length === 0, wrong)
  const of = (t: string) => moneyOf(normalizeSpoken(t)).map((x) => x.won)
  check(
    "D-838 금액 조각 읽기: '2천5백만 원' 은 한 덩어리(5백만만 읽지 않는다) · '매출 30억 직원 20명' 의 20 은 돈이 아니다 · '3천 명 · 20% · 3시' 는 돈이 아니다 · '월급 1천2백만 원인데 세금 20% 안으로' · '가지급금 3천만 원이면'",
    JSON.stringify(of('2천5백만 원')) === '[25000000]' && JSON.stringify(of('매출 30억 직원 20명')) === '[3000000000]' && of('직원 3천 명 20% 3시').length === 0 && JSON.stringify(of('월급 1천2백만 원인데 세금 20% 안으로')) === '[12000000]' && JSON.stringify(of('가지급금 3천만 원이면 손실 얼마야')) === '[30000000]' && JSON.stringify(of('1억 2천 5백만 원')) === '[125000000]' && JSON.stringify(of('3만 5천 원이랑 2만 원')) === '[35000,20000]',
    [of('2천5백만 원'), of('매출 30억 직원 20명'), of('직원 3천 명 20% 3시'), of('월급 1천2백만 원인데 세금 20% 안으로'), of('3만 5천 원이랑 2만 원')].map((x) => JSON.stringify(x)),
  )
}

// ---------- D-839 업체 기본 정보도 말로 · 틀리게 읽히던 것(완납증명서 발급처 · 설립일 · '주식회사') ----------
{
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const ctx = { today: '2026-12-09', clients: cs }
  const where = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'doc-where' ? p.ask.keys.join('+') : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-839 완납증명서 발급처 — '국세 완납증명서' 는 납세증명서 · '지방세 완납증명서' 는 지방세만 · 둘 다 말하면 둘 다 · 4대보험을 말했을 때(또는 그냥 '완납증명서')만 4대보험 완납증명서(전에는 국세 · 지방세에도 4대보험 발급처를 답했다)",
    where('국세 완납증명서는 어디서 발급받아') === 'taxClear' && where('지방세 완납증명서 어디서 떼') === 'localTax' && where('국세 지방세 완납증명서 어디서 떼') === 'localTax+taxClear' &&
      where('4대보험 완납증명서 어디서 떼') === 'insurancePaid' && where('완납증명서 어디서 떼') === 'insurancePaid' && where('건강보험 완납증명서 어디서 발급해') === 'insurancePaid' && where('납세증명서 어디서 발급해') === 'taxClear',
    [where('국세 완납증명서는 어디서 발급받아'), where('지방세 완납증명서 어디서 떼'), where('국세 지방세 완납증명서 어디서 떼'), where('완납증명서 어디서 떼')],
  )
  const ed = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'client-edit' ? `${p.cmd.fact ? p.cmd.fact.key : p.cmd.field}=${p.cmd.value}` : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-839 업체 기본 정보 말 — 주소('판교로 12로' 의 주소는 '판교로 12') · 업종('제조업에서 도소매로' 는 도소매) · 설립일(해 · 달 · 날 — 없는 날은 안 받음) · 사업자등록번호",
    ed('한솔테크 주소 서울시 강남구 테헤란로 123으로 바꿔 줘') === 'businessAddress=서울시 강남구 테헤란로 123' && ed('한솔테크 주소를 경기도 성남시 분당구 판교로 12로 바꿔 줘') === 'businessAddress=경기도 성남시 분당구 판교로 12' &&
      ed('한솔테크 업종 금속 가공으로 바꿔 줘') === 'industry=금속 가공' && ed('한솔테크 업종을 제조업에서 도소매로 바꿔 줘') === 'industry=도소매' &&
      ed('한솔테크 설립일 2018년 3월 5일로 바꿔 줘') === 'establishedAt=2018-03-05' && ed('한솔테크 개업일 2020.1.15로 고쳐 줘') === 'establishedAt=2020-01-15' && ed('한솔테크 설립일 2019년 2월 30일로 바꿔 줘') === '(null)' &&
      ed('한솔테크 사업자번호 123-45-67890으로 바꿔 줘') === 'businessNumber=123-45-67890' && ed('한솔테크 사업자등록번호 1234567890으로 바꿔 줘') === 'businessNumber=123-45-67890',
    [ed('한솔테크 주소를 경기도 성남시 분당구 판교로 12로 바꿔 줘'), ed('한솔테크 업종을 제조업에서 도소매로 바꿔 줘'), ed('한솔테크 설립일 2018년 3월 5일로 바꿔 줘'), ed('한솔테크 사업자등록번호 1234567890으로 바꿔 줘')],
  )
  const kind = (q: string) => planCommand(q, ctx)?.kind ?? 'null'
  check(
    "D-839 고치라는 말이 아닌 것 — 묻는 말('주소 알려 줘 · 업종 뭐야 · 설립일 언제야')은 업체 한 줄 그대로 · '주소 그걸로 바꿔 줘'(주소가 아님) · 해 없는 '설립일 3월 5일로 바꿔 줘' 는 할 일 옮기기가 아니다 · '주소 변경 신고 내일로 미뤄 줘' 는 할 일 옮기기 그대로",
    kind('한솔테크 주소 알려 줘') === 'client' && kind('한솔테크 업종 뭐야') === 'client' && kind('한솔테크 설립일 언제야') === 'client' && kind('한솔테크 주소 그걸로 바꿔 줘') === 'null' &&
      kind('한솔테크 설립일 3월 5일로 바꿔 줘') === 'null' && kind('주소 변경 신고 내일로 미뤄 줘') === 'todo-edit' && kind('한솔테크 주소 바뀌었대') === 'null',
    ['한솔테크 주소 알려 줘', '한솔테크 주소 그걸로 바꿔 줘', '한솔테크 설립일 3월 5일로 바꿔 줘', '주소 변경 신고 내일로 미뤄 줘'].map(kind),
  )
  // 저장 — 주소 · 설립일은 사실 창고 칸(출처 '상담 메모') · 업종은 업체 칸 · 되돌리기는 그 칸만
  const rec = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', businessAddress: '서울시 중구 세종대로 1', industry: '제조업', notes: '메모' } as never)
  const addr = editOutcome(clientEditCommand('한솔테크 주소 서울시 강남구 테헤란로 123으로 바꿔 줘', cs)!, rec, '2026-12-09T01:00:00Z')
  const addrSame = editOutcome(clientEditCommand('한솔테크 주소 서울시 중구 세종대로 1로 바꿔 줘', cs)!, rec, '2026-12-09T01:00:00Z')
  const indu = editOutcome(clientEditCommand('한솔테크 업종 금속 가공으로 바꿔 줘', cs)!, rec, '2026-12-09T01:00:00Z')
  const okAddr = addr.type === 'write' && addr.next.businessAddress === '서울시 강남구 테헤란로 123' && readFact(addr.next, 'businessAddress')?.source === 'meeting' && addr.next.notes === '메모' &&
    addr.result.title === '한솔테크(주) 주소를 바꿨어요' && addr.result.rows[0].value === '서울시 중구 세종대로 1' && !addr.result.title.includes('테헤란') && (addr.result.notes?.[0] ?? '').startsWith('회사 정보 칸에')
  const backAddr = addr.type === 'write' ? addr.revert({ ...addr.next, notes: '그 사이 고친 메모' }) : null
  check(
    "D-839 고치기 — 주소는 회사 정보 칸에(출처 상담 메모) · 머리 글에 주소를 쓰지 않는다 · 전에/지금 두 줄 · 되돌리면 그 칸만 그때로(그 사이 고친 메모는 그대로) · 같은 주소면 저장 없이 '이미 그렇게' · 업종은 업체 칸",
    okAddr && backAddr?.businessAddress === '서울시 중구 세종대로 1' && backAddr?.notes === '그 사이 고친 메모' && addrSame.type === 'info' && indu.type === 'write' && indu.next.industry === '금속 가공' && indu.result.title === '한솔테크(주) 업종을 바꿨어요',
    { addr: addr.type, title: addr.type === 'write' ? addr.result.title : '', same: addrSame.type, indu: indu.type },
  )
  const st = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'stage' ? p.cmd.stage : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-839 영업 단계 말 — '1차 미팅으로 옮겨 줘 · 미팅 잡힘으로 바꿔 줘' 는 '1차 미팅 예정' · '실패로 옮겨 줘 · 드랍 처리해 줘' 는 '이탈' / 날짜가 있으면 할 일 옮기기 · 하지 말라는 말 · 됐다는 말('무산됐어')은 아님 · 목록 묻기('1차 미팅 한 업체 어디야')는 예정 칸으로 읽지 않는다",
    st('한솔테크 1차 미팅으로 옮겨 줘') === 'm1sched' && st('한솔테크 미팅 잡힘으로 바꿔 줘') === 'm1sched' && st('한솔테크 실패로 옮겨 줘') === 'lost' && st('한솔테크 드랍 처리해 줘') === 'lost' && st('한솔테크 2차 미팅으로 옮겨 줘') === 'm2' &&
      st('한솔테크 1차 미팅 내일로 옮겨 줘') === '(todo-edit)' && st('한솔테크 1차 미팅으로 옮기지 마') === '(null)' && ['(null)', '(refuse)'].includes(st('한솔테크 미팅 무산됐어')) && st('한솔테크 실패 원인 정리해 줘') === '(null)' &&
      listAsk('1차 미팅 한 업체 어디야')?.key !== 'stage',
    [st('한솔테크 1차 미팅으로 옮겨 줘'), st('한솔테크 드랍 처리해 줘'), st('한솔테크 1차 미팅 내일로 옮겨 줘'), st('한솔테크 미팅 무산됐어'), String(listAsk('1차 미팅 한 업체 어디야')?.key)],
  )
  const open = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'open' ? p.path : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-839 회사 이름의 '주식회사' 는 '새 회사' 가 아니다 — '주식회사 한솔테크 제안서 만들어 줘' 는 그 업체 제안서(새 업체 등록 창이 아님) · '회사 소개서 만들어 줘' 는 등록이 아님 · '주식회사 미래상사 등록해 줘 · 새 업체 미래상사 등록해 줘' 는 등록 창",
    open('주식회사 한솔테크 제안서 만들어 줘') === '/sales/proposal?client=c1' && !open('회사 소개서 만들어 줘').includes('new=1') && open('주식회사 미래상사 등록해 줘').startsWith('/ops/clients?new=1') && open('새 업체 미래상사 등록해 줘').startsWith('/ops/clients?new=1') && !open('우리 회사 등록해 줘').includes('new=1'),
    [open('주식회사 한솔테크 제안서 만들어 줘'), open('회사 소개서 만들어 줘'), open('주식회사 미래상사 등록해 줘'), open('우리 회사 등록해 줘')],
  )
}

// ---------- D-840 돈 적기 · 업체 묻기 · 수금 말을 표로 — 지난 날짜 · 이름 군말 · 돈 두 가지 · 빈칸 ----------
{
  const T = '2026-12-09' // 수요일
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cs }
  const { compoundParts } = await import('../command/compound')
  const mw = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'money-write' ? `${p.cmd.kind}|${p.cmd.name}|${p.cmd.amount}|${p.cmd.category}|${p.cmd.date}|${p.cmd.ask ? 'ask' : 'sure'}` : `(${p?.kind ?? 'null'})`
  }
  // 지난 날 — 말 × 세 꼴(썼어 · 비용으로 적어 줘 · 들어왔어)
  const when: [string, string][] = [
    ['', T], ['오늘', T], ['어제', '2026-12-08'], ['어젯밤', '2026-12-08'], ['그저께', '2026-12-07'], ['엊그제', '2026-12-07'],
    ['3일 전', '2026-12-06'], ['사흘 전', '2026-12-06'], ['이틀 전', '2026-12-07'], ['열흘 전', '2026-11-29'], ['일주일 전에', '2026-12-02'], ['2주 전', '2026-11-25'],
    ['지난주 금요일', '2026-12-04'], ['저번 주 월요일', '2026-11-30'], ['지지난주 금요일', '2026-11-27'], ['이번 주 월요일에', '2026-12-07'],
    ['금요일에', '2026-12-04'], ['화요일', '2026-12-08'], ['수요일에', '2026-12-02'], ['토요일날', '2026-12-05'], ['금욜에', '2026-12-04'],
    ['12월 1일', '2026-12-01'], ['11월 28일에', '2026-11-28'], ['12/1', '2026-12-01'], ['12월 25일', '2025-12-25'], ['작년 12월 25일', '2025-12-25'],
    ['지난달 25일', '2026-11-25'], ['5일에', '2026-12-05'], ['1일날', '2026-12-01'], ['이번 달 3일', '2026-12-03'], ['25일에', '2026-11-25'],
  ]
  const wrong = when.flatMap(([w, want]) =>
    ([[`${w} 택시비 2만 원 썼어`, `expense|택시비|20000|travel|${want}|ask`], [`${w} 주유비 6만 원 비용으로 적어 줘`, `expense|주유비|60000|travel|${want}|sure`], [`${w} 강의료 50만 원 들어왔어`, `income|강의료|500000|lecture|${want}|ask`]] as [string, string][])
      .map(([q, exp]) => [q.trim(), exp])
      .filter(([q, exp]) => mw(q) !== exp)
      .map(([q, exp]) => `${q} → ${mw(q)}(바라는 것 ${exp})`),
  )
  check(`D-840 쓴 · 받은 날 ${when.length}가지 × 세 꼴 — '지난주 금요일 · 금요일에 · 사흘 전 · 12월 1일 · 지난달 25일 · 5일에' 가 그날로(전에는 어제 · 그저께만 읽고 나머지는 오늘로 적었다) · 날짜 말이 이름에 남지 않는다 · 올해 아직 안 온 날은 작년`, wrong.length === 0, wrong.slice(0, 6))
  check(
    "D-840 말끝 넓히기 — '나갔어 · 빠져나갔어 · 납부했어 · 이체했어 · 충전했어 · 구매했어 · 끊었어 · 먹었어' · 말끝 없는 '커피 5천 원 · 도메인 2만 2천 원 결제' · 돈 나가는 이름일 때만 '줬어 · 보냈어 · 했어'('직원 월급 250만 원 줬어 · 축의금 10만 원 보냈어 · 주유 7만 원 했어') · 이름에 말끝 · 낸 수단이 남지 않는다",
    mw('보험료 18만 원 빠져나갔어') === `expense|보험료|180000|etc|${T}|ask` && mw('4대보험 87만 원 납부했어') === `expense|4대보험|870000|tax|${T}|ask` && mw('세무사 기장료 15만 원 이체했어') === `expense|세무사 기장료|150000|fee|${T}|ask` &&
      mw('네이버 광고 20만 원 충전했어') === `expense|네이버 광고|200000|marketing|${T}|ask` && mw('기차표 5만 9천 원 끊었어') === `expense|기차표|59000|travel|${T}|ask` && mw('오늘 점심 9천 원 먹었어') === `expense|점심|9000|meal|${T}|ask` &&
      mw('커피 5천 원') === `expense|커피|5000|meal|${T}|ask` && mw('도메인 2만 2천 원 결제') === `expense|도메인|22000|software|${T}|ask` && mw('직원 월급 250만 원 줬어') === `expense|직원 월급|2500000|etc|${T}|ask` &&
      mw('축의금 10만 원 보냈어') === `expense|축의금|100000|etc|${T}|ask` && mw('그저께 주유 7만 원 했어') === 'expense|주유|70000|travel|2026-12-07|ask' && mw('회식비 20만 원 법인카드로 긁었어') === `expense|회식비|200000|meal|${T}|ask` &&
      mw('책 2만 원어치 샀어') === `expense|책|20000|etc|${T}|ask` && mw('카드값 150만 원 나갔어') === `expense|카드값|1500000|etc|${T}|ask`,
    [mw('보험료 18만 원 빠져나갔어'), mw('축의금 10만 원 보냈어'), mw('그저께 주유 7만 원 했어'), mw('회식비 20만 원 법인카드로 긁었어'), mw('책 2만 원어치 샀어')],
  )
  check(
    "D-840 분류 — 전기세 · 소득세 · 4대보험은 '세금 · 공과금' · 월세 · 노트북은 '사무실 · 비품' · 접대비는 '식대 · 접대' · 기장료는 '수수료'",
    mw('전기세 12만 원 냈어').includes('|tax|') && mw('소득세 45만 원 냈어').includes('|tax|') && mw('12월 1일 월세 80만 원 냈어') === 'expense|월세|800000|office|2026-12-01|ask' && mw('노트북 180만 원 샀어').includes('|office|') && mw('접대비 25만 원 썼어').includes('|meal|'),
    [mw('전기세 12만 원 냈어'), mw('12월 1일 월세 80만 원 냈어'), mw('접대비 25만 원 썼어')],
  )
  const kind = (q: string) => planCommand(q, ctx)?.kind ?? 'null'
  check(
    "D-840 돈 적기가 아닌 것 — '세금계산서 330만 원 보냈어'('보냈어' 의 '냈어' 를 돈을 냈다로 읽던 것) · '직원한테 100만 원 보냈어' · 약 · 점심 먹었어(금액 없음) · 안 썼어 · 내야 해 · 언제 나가 · 3만 원 썼어(무엇인지 없음) · 앞날은 할 일",
    kind('세금계산서 330만 원 보냈어') !== 'money-write' && kind('직원한테 100만 원 보냈어') !== 'money-write' && kind('약 먹었어') !== 'money-write' && kind('점심 먹었어') !== 'money-write' && kind('택시비 2만 원 안 썼어') === 'null' &&
      kind('월세 80만 원 내야 해') === 'null' && kind('월세 80만 원 언제 나가') === 'null' && kind('3만 원 썼어') === 'null' && kind('내일 택시비 2만 원 챙기기 넣어 줘') === 'todo' && kind('견적서 300만 원으로 보냈어') !== 'money-write',
    ['세금계산서 330만 원 보냈어', '직원한테 100만 원 보냈어', '약 먹었어', '월세 80만 원 내야 해', '3만 원 썼어'].map(kind),
  )
  // 돈 두 가지를 이어 말한 것 — 한 줄로 뒤섞지 않고 한 가지씩
  const parts = (q: string) => (compoundParts(q, ctx) ?? []).map((p) => (p.plan.kind === 'money-write' ? `${p.plan.cmd.name}|${p.plan.cmd.amount}|${p.plan.cmd.date}|${p.plan.cmd.ask ? 'ask' : 'sure'}` : p.plan.kind)).join(' + ')
  check(
    "D-840 돈 두 가지 — '택시비 2만 원이랑 점심값 만 원 썼어' 는 한 가지씩 둘(전에는 첫 금액만 읽고 이름이 '택시비 이랑 점심값 1만 원') · 맨 앞 날짜 말은 뒤 마디에도 · '…썼고 …썼어' · 세 가지 · 시킨 말도 · 한 말로는 읽지 않는다(할 일 두 줄로도 아님)",
    parts('택시비 2만 원이랑 점심값 만 원 썼어') === `택시비|20000|${T}|ask + 점심값|10000|${T}|ask` && parts('어제 택시비 2만 원, 점심값 만 이천 원 썼어') === '택시비|20000|2026-12-08|ask + 점심값|12000|2026-12-08|ask' &&
      parts('주유비 6만 원하고 주차비 3천 원 비용으로 적어 줘') === `주유비|60000|${T}|sure + 주차비|3000|${T}|sure` && parts('택시비 2만 원 썼고 점심값 만 원 썼어') === `택시비|20000|${T}|ask + 점심값|10000|${T}|ask` &&
      parts('택시비 2만 원이랑 점심값 만 원이랑 커피 5천 원 썼어').split(' + ').length === 3 && planCommand('택시비 2만 원이랑 점심값 만 원 썼어', ctx) === null && planCommand('택시비 2만 원 적고 점심값 만 원도 적어 줘', ctx) === null &&
      parts('월급 600만 원인데 세금 20만 원 안으로') === '',
    [parts('택시비 2만 원이랑 점심값 만 원 썼어'), parts('어제 택시비 2만 원, 점심값 만 이천 원 썼어'), parts('택시비 2만 원 썼고 점심값 만 원 썼어'), String(planCommand('택시비 2만 원이랑 점심값 만 원 썼어', ctx)?.kind)],
  )
  // 업체 묻는 말
  const ca = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'client' && p.ask.kind === 'info' ? p.ask.fields.join('+') : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-840 업체 묻는 말 빈칸 — '전화 몇 번이야' · '메일 주소'(주소가 아님) · '언제 만들어진 회사야 · 창업한 지 얼마나 됐어' · '뭐 만드는 회사야' · '언제 만나기로 했지'(들은 말이 아니라 묻는 말) · '등기부등본 받았나' · '규모가 어떻게 돼' / 들은 말('만나기로 했대')은 그대로 대화로",
    ca('한솔테크 전화 몇 번이야') === 'phone' && ca('한솔테크 메일 주소 알려 줘') === 'email' && ca('한솔테크 언제 만들어진 회사야') === 'founded' && ca('한솔테크 창업한 지 얼마나 됐어') === 'founded' && ca('한솔테크 뭐 만드는 회사야') === 'industry' &&
      ca('한솔테크 언제 만나기로 했지') === 'next' && ca('한솔테크 등기부등본 받았나') === 'docs' && ca('한솔테크 규모가 어떻게 돼') === 'staff+revenue' && ca('한솔테크 매출 규모 어때') === 'revenue' && ca('한솔테크 다음 주에 만나기로 했대') === '(null)',
    [ca('한솔테크 전화 몇 번이야'), ca('한솔테크 메일 주소 알려 줘'), ca('한솔테크 언제 만들어진 회사야'), ca('한솔테크 언제 만나기로 했지'), ca('한솔테크 등기부등본 받았나'), ca('한솔테크 다음 주에 만나기로 했대')],
  )
  const fe = (q: string) => {
    const p = planCommand(q, ctx)
    return p?.kind === 'fee' ? `${p.cmd.words.join('+')}:${p.cmd.sure ? 'sure' : 'ask'}` : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-840 수금 말 — '잔금 수금했어' 가 할 일 끝내기로 읽히던 것 → 한 번 누르는 판 · '잔금 입금으로 체크해 줘'(할 일 끝내기로 읽힘) · '완납 처리해 줘' → 바로 · '결제됐어' → 한 번 / 묻는 말 · 아직 · 청구는 아님",
    fe('한솔테크 잔금 수금했어') === '잔금:ask' && fe('한솔테크 잔금 입금으로 체크해 줘') === '잔금:sure' && fe('한솔테크 잔금 완납 처리해 줘') === '잔금:sure' && fe('한솔테크 잔금 결제됐어') === '잔금:ask' && fe('한솔테크 잔금 받았어') === '잔금:ask' &&
      !fe('한솔테크 잔금 받았나').includes(':') && !fe('한솔테크 잔금 아직 안 들어왔어').includes(':') && !fe('한솔테크 잔금 청구해 줘').includes(':'),
    [fe('한솔테크 잔금 수금했어'), fe('한솔테크 잔금 입금으로 체크해 줘'), fe('한솔테크 잔금 완납 처리해 줘'), fe('한솔테크 잔금 받았나')],
  )
}

// ---------- D-841 할 일 끝내기 말 넓히기 · 남이 한 일은 끝내지 않는다 · 업체가 보냈다는 말 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cs }
  const E = (id: string, content: string, due: string, clientId = ''): JournalEntry =>
    ({ id, entryType: 'follow_up', content, dueDate: due, entryDate: due || T, clientId, status: 'open', createdAt: `2026-12-01T00:00:0${id.length}Z`, kind: 'work', pinned: false }) as never
  const todos = [E('a', '세무사 통화', T), E('b', '견적서 보내기', T, 'c1'), E('d', '블로그 글 올리기', T), E('f', '운동', T), E('g', '사업계획서 초안 쓰기', '2026-12-10'), E('h', '은행 방문', T), E('j', '세금계산서 발행', '2026-12-07', 'c1')]
  const nameOf = (id: string) => cs.find((c) => c.id === id)?.companyName ?? ''
  const pick = (q: string) => {
    const p = planCommand(q, ctx)
    if (p?.kind !== 'todo-edit') return `(${p?.kind ?? 'null'})`
    const m = matchTodoEdit(p.cmd, todos, T, nameOf)
    return `${p.cmd.action}${p.cmd.all ? ':all' : ''}[${m.picked.map((e) => e.content).join('|')}]`
  }
  check(
    "D-841 끝냈다는 말 넓히기 — '블로그 글 올렸어 · 사업계획서 초안 썼어 · 세금계산서 끊었어' 가 그 할 일 끝내기(전에는 못 알아들음) · '오늘 거 다 했어' 는 오늘 것 전부 · 있던 말('세무사 통화했어 · 은행 다녀왔어 · 한솔테크 견적서 보냈어')은 그대로",
    pick('블로그 글 올렸어') === 'done[블로그 글 올리기]' && pick('사업계획서 초안 썼어') === 'done[사업계획서 초안 쓰기]' && pick('세금계산서 끊었어') === 'done[세금계산서 발행]' && pick('오늘 거 다 했어').startsWith('done:all[') &&
      pick('세무사 통화했어') === 'done[세무사 통화]' && pick('은행 다녀왔어') === 'done[은행 방문]' && pick('한솔테크 견적서 보냈어') === 'done[견적서 보내기]' && pick('운동했어') === 'done[운동]',
    [pick('블로그 글 올렸어'), pick('사업계획서 초안 썼어'), pick('세금계산서 끊었어'), pick('오늘 거 다 했어')],
  )
  const kind = (q: string) => planCommand(q, ctx)?.kind ?? 'null'
  check(
    "D-841 남이 한 일은 내가 끝낸 할 일이 아니다 — '고객이 서류 올렸어 · 직원이 보고서 올렸어 · 대표님이 전화했어' 는 할 일 끝내기가 아님 · '한솔테크가 사업자등록증 보냈어 · 한솔테크에서 등기부등본 보냈어 · 한솔테크 대표님이 계약서 보냈어' 는 서류 받음 판(전에는 할 일 끝내기) · '한솔테크가 잔금 보냈어 · 한솔테크에서 3천만 원 보냈어' 는 입금 판 / 내가 보낸 말('한솔테크에 견적서 보냈어 · 내가 한솔테크에 견적서 보냈어')은 그대로 할 일 끝내기",
    kind('고객이 서류 올렸어') !== 'todo-edit' && kind('직원이 보고서 올렸어') !== 'todo-edit' && kind('대표님이 전화했어') !== 'todo-edit' &&
      kind('한솔테크가 사업자등록증 보냈어') === 'doc-tick' && kind('한솔테크에서 등기부등본 보냈어') === 'doc-tick' && kind('한솔테크 대표님이 계약서 보냈어') === 'doc-tick' &&
      kind('한솔테크가 잔금 보냈어') === 'fee' && kind('한솔테크에서 3천만 원 보냈어') === 'fee' && kind('한솔테크에 견적서 보냈어') === 'todo-edit' && kind('내가 한솔테크에 견적서 보냈어') === 'todo-edit' && kind('한솔테크 사업자등록증 받았어') === 'doc-tick',
    ['고객이 서류 올렸어', '한솔테크가 사업자등록증 보냈어', '한솔테크 대표님이 계약서 보냈어', '한솔테크가 잔금 보냈어', '한솔테크에서 3천만 원 보냈어', '한솔테크에 견적서 보냈어'].map(kind),
  )
  const feeP = planCommand('한솔테크에서 3천만 원 보냈어', ctx)
  check("D-841 업체가 보냈다는 돈 — 금액을 읽고 바로 적지 않는다(한 번 누르게)", feeP?.kind === 'fee' && feeP.cmd.amount === 30_000_000 && feeP.cmd.sure === false, feeP?.kind === 'fee' ? feeP.cmd : null)
}

// ---------- D-842 화면 여는 말 — 메뉴의 모든 화면 × 말투 · '어디 있어' 는 일을 시작하지 않는다 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const ctx = { today: T, clients: cs }
  check(
    "D-842 여는 말끝 — '설정 화면으로 가 줘 · 고객 관리 들어가 줘 · 영업 보드 띄워 줘 · 일정 열어 볼래 · 매출 열어 봐' 에서 화면 이름을 읽는다(전에는 화면 찾기 표로만 열리는 화면이 이 말끝으로는 안 열렸다) · 있던 말끝은 그대로",
    commandSubject('설정 화면으로 가 줘') === '설정' && commandSubject('고객 관리 들어가 줘') === '고객 관리' && commandSubject('영업 보드 띄워 줘') === '영업 보드' && commandSubject('일정 열어 볼래') === '일정' && commandSubject('매출 열어 봐') === '매출' &&
      commandSubject('일정 열어 줘') === '일정' && commandSubject('스레드로 이동') === '스레드' && commandSubject('홈으로 가 줘') === '홈' && commandSubject('일정 좀 열어 주세요') === '일정' && commandSubject('오늘 뭐 해야 해') === null,
    ['설정 화면으로 가 줘', '고객 관리 들어가 줘', '영업 보드 띄워 줘', '일정 열어 볼래', '스레드로 이동'].map((q) => String(commandSubject(q))),
  )
  const kind = (q: string) => planCommand(q, ctx)?.kind ?? 'null'
  check(
    "D-842 '○○ 어디 있어' 는 그 이름으로 일을 시작하지 않는다 — '블로그 홍보 글 만들기 어디 있어' 가 콘텐츠 초안을 뽑고 '지원사업 알림 어디 있어' 가 판정을 돌리던 것(화면 찾기가 받게 비워 둔다) · '일정 열어 볼래' 는 일정 한 장이 아니라 화면 / 어느 업체냐는 '어디야' · 업체 · 서류 이야기 · '다음 주 일정 볼래' 는 그대로",
    kind('블로그 · 플레이스 홍보 글 만들기 어디 있어') === 'null' && kind('지원사업 알림 어디 있어') === 'null' && kind('일정 어디 있어') === 'null' && kind('일정 열어 볼래') === 'null' && kind('매출 · 비용 열어 볼래') === 'null' &&
      kind('계약한 업체 어디야') === 'list' && kind('서류 덜 받은 업체 어디야') === 'list' && kind('한솔테크 어디 있어') === 'client' && kind('한솔테크 사업자등록증 어디 있어') === 'client' && kind('다음 주 일정 볼래') === 'schedule' && kind('오늘 일정 뭐 있어') === 'schedule',
    ['블로그 · 플레이스 홍보 글 만들기 어디 있어', '지원사업 알림 어디 있어', '일정 열어 볼래', '계약한 업체 어디야', '한솔테크 어디 있어', '다음 주 일정 볼래'].map(kind),
  )
  // 메뉴에 보이는 모든 화면 × 여는 말 아홉 꼴 — 계정마다(대표 · 구독 고객). 새 화면이 생기면 저절로 들어온다.
  //   길: 길잡이(planCommand)가 열면 그 화면 · 비워 두면 화면 찾기(openCommandTarget — Ctrl K 와 같은 표). 다른 갈래로 읽히면 틀린 것.
  const { guideGroupsFor } = await import('../../content/guideGroups')
  const { searchScreens } = await import('../../content/screenSearch')
  const everyCap = new Set<string>()
  everyCap.has = () => true
  const forms = [(n: string) => `${n} 열어 줘`, (n: string) => `${n} 화면`, (n: string) => `${n} 화면으로 가 줘`, (n: string) => `${n} 켜 줘`, (n: string) => `${n} 좀 열어 주세요`, (n: string) => `${n} 어디 있어`, (n: string) => `${n} 열어 볼래`, (n: string) => `${n} 들어가 줘`, (n: string) => `${n} 띄워 줘`]
  const { setCustomerAudience } = await import('../../config/customerAudience')
  const { setPilotMarketingScreens } = await import('../../config/pilotMarketing')
  const walk = (basic: boolean) => {
    const opts = basic ? { advanced: false, pilot: true, caps: new Set<string>(), basic: true, pilotMarketing: true } : { advanced: true, pilot: false, caps: everyCap, basic: false, pilotMarketing: true }
    // 구독 고객의 메뉴는 화면이 쓰는 스위치 그대로(전문 모듈 묶음 없음 · 마케팅 화면 열림 — D-562 · D-564)
    setCustomerAudience(basic)
    setPilotMarketingScreens(basic)
    const groups = guideGroupsFor(opts)
    const search = (q: string) => searchScreens(q, groups, { pilot: opts.pilot, basic: opts.basic })
    const wrong: string[] = []
    const seen = new Set<string>()
    let n = 0
    for (const g of groups) {
      for (const r of g.rows) {
        if (!r.path || r.noLink || r.soon || seen.has(r.label)) continue
        seen.add(r.label)
        for (const f of forms) {
          const q = f(r.label)
          n += 1
          const p = planCommand(q, { today: T, clients: cs, basic })
          const got = p?.kind === 'open' ? p.path : p ? `(${p.kind})` : (openCommandTarget(q, search)?.path ?? 'null')
          if (got.split('?')[0] !== r.path.split('?')[0]) wrong.push(`${q} → ${got}(바라는 화면 ${r.path})`)
        }
      }
    }
    return { n, screens: seen.size, wrong, labels: [...seen] }
  }
  const owner = walk(false)
  const guest = walk(true)
  setCustomerAudience(false)
  setPilotMarketingScreens(false)
  check(`D-842 대표 화면 ${owner.screens}곳 × 여는 말 ${forms.length}꼴 = ${owner.n}번 — 모두 그 화면으로(다른 갈래로 읽히거나 안 열리는 말 0)`, owner.screens >= 40 && owner.wrong.length === 0, owner.wrong.slice(0, 8))
  check(`D-842 구독 고객 화면 ${guest.screens}곳 × 여는 말 ${forms.length}꼴 = ${guest.n}번 — 모두 그 화면으로(전문 모듈 묶음은 표에 없다)`, guest.screens >= 12 && guest.wrong.length === 0 && !guest.labels.some((l) => /정책자금|세금 계산기|AI 비서/.test(l)) && guest.labels.some((l) => /스레드|마케팅/.test(l)), [...guest.wrong.slice(0, 8), guest.labels.join(' · ')])
}

// ---------- D-843 '어떻게 해 · 어디서 해' — 있는 기능 안내 글에 잇기 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const how = (q: string, basic = true) => {
    const p = planCommand(q, { today: T, clients: cs, basic })
    return p?.kind === 'how' ? p.ask.key : p?.kind === 'refuse' ? `refuse:${p.cmd.target}` : `(${p?.kind ?? 'null'})`
  }
  const want: [string, string][] = [
    ['업체 정보는 어떻게 고쳐', 'fn-client-overview'], ['업체 이름 바꾸려면 어떻게 해', 'fn-client-overview'], ['서류는 어디서 봐', 'fn-client-docs'], ['서류 원본은 어떻게 내려받아', 'fn-client-docs'], ['사진으로 서류 올릴 수 있어', 'fn-docs-upload'],
    ['반복 일정은 어떻게 만들어', 'fn-calendar-add'], ['매일 하는 일은 어떻게 등록해', 'fn-calendar-add'], ['할 일 미루려면 어떻게 해', 'fn-today-capture'], ['끝낸 일은 어디서 봐', 'fn-today-wrap'],
    ['매출은 어떻게 적어', 'fn-money-revenue'], ['비용은 어디서 적어', 'fn-money-cost'], ['쓴 돈은 어떻게 기록해', 'fn-money-cost'], ['정기 결제는 어떻게 등록해', 'fn-money-subs'],
    ['글은 어디서 써', 'fn-mk-write'], ['스레드 글은 어디서 만들어', 'fn-mk-write'], ['릴스 대본은 어디서 만들어', 'fn-mk-script'], ['콘텐츠는 어떻게 뽑아', 'marketing'], ['콘텐츠는 어디서 만들어', 'marketing'], ['내 채널은 어디서 정해', 'fn-mk-start'], ['내 분야는 어디서 바꿔', 'fn-mk-start'],
    ['영업 단계는 어떻게 바꿔', 'fn-sales-tab-board'], ['계약하면 어떻게 해야 해', 'fn-sales-tab-board'], ['글자 크기는 어떻게 바꿔', 'fn-textscale'], ['테마는 어떻게 바꿔', 'settings'], ['화면 꾸미기는 어떻게 해', 'fn-arrange'], ['메뉴는 어떻게 접어', 'settings'],
    ['내 자료는 어떻게 내려받아', 'fn-export'], ['백업은 어떻게 해', 'fn-export'], ['휴대폰에서는 어떻게 써', 'fn-home-howto'], ['홈 화면에 어떻게 넣어', 'fn-home-howto'], ['찾기는 어떻게 해', 'fn-search'], ['알림은 어디서 봐', 'fn-bell'],
    ['고객한테 문자는 어떻게 보내', 'fn-today-notices'], ['소리로 듣는 건 어떻게 켜', 'fn-ask-voice'], ['되돌리기는 어떻게 해', 'fn-ask-voice'], ['AI 는 어떻게 써', 'fn-ai-assist'],
    ['업체 삭제는 어떻게 해', 'refuse:client'], ['할 일은 어떻게 지워', 'refuse:todo'],
    // 있던 것 그대로
    ['업체 등록은 어떻게 해', 'fn-clients-add'], ['서류는 어떻게 올려', 'fn-docs-upload'], ['고객한테 서류 어떻게 받아', 'fn-docs-uplink'], ['할 일은 어떻게 적어', 'fn-today-capture'], ['상담 신청 링크는 어떻게 만들어', 'fn-mk-intake'], ['말로 어떻게 시켜', 'fn-ask-voice'],
  ]
  const wrong = want.filter(([q, k]) => how(q) !== k).map(([q, k]) => `${q} → ${how(q)}(바라는 것 ${k})`)
  check(`D-843 하는 법을 묻는 말 ${want.length}가지(구독 고객) — 있는 기능 안내 글 한 장으로(전에는 37가지가 규칙 답 없이 AI 로 넘어갔다 — AI 가 꺼지면 '못 답했어요') · 지우는 법은 지우는 곳 안내`, wrong.length === 0, wrong.slice(0, 8))
  const kindOf = (q: string) => planCommand(q, { today: T, clients: cs, basic: true })?.kind ?? 'null'
  check(
    "D-843 하는 법 한 장이 가로채지 않는 것 — 시킨 말('글자 크게 해 줘 · 백업 받아 줘 · 주유비 6만 원 비용으로 적어 줘 · 테마 초록으로 바꿔 줘 · 새 업체 미래상사 등록해 줘')은 그 일 그대로 · 업체 이름이 있는 말 · 제도 이야기('정책자금은 어떻게 받아')는 받지 않음 · '보낼 안내는 어디서 봐' 는 보낼 안내 한 장",
    kindOf('글자 크게 해 줘') === 'setting' && kindOf('백업 받아 줘') !== 'how' && kindOf('주유비 6만 원 비용으로 적어 줘') === 'money-write' && kindOf('테마 초록으로 바꿔 줘') === 'setting' && kindOf('새 업체 미래상사 등록해 줘') === 'open' &&
      kindOf('한솔테크 전화번호 010-1111-2222로 바꿔 줘') === 'client-edit' && kindOf('정책자금은 어떻게 받아') !== 'how' && kindOf('보낼 안내는 어디서 봐') === 'notices' && kindOf('오늘 할 일 다 내일로 미뤄 줘') === 'todo-edit' && kindOf('끝난 일 보여 줘') !== 'how',
    ['글자 크게 해 줘', '백업 받아 줘', '주유비 6만 원 비용으로 적어 줘', '정책자금은 어떻게 받아', '보낼 안내는 어디서 봐', '끝난 일 보여 줘'].map(kindOf),
  )
  // 예전 결정 그대로 — 짓는 법('글 어떻게 써') · 해도 되냐 · 하면 어떻게 되냐는 하는 법 한 장이 아니다(대화로)
  const keep = ['스레드 글 어떻게 써', '글은 어떻게 써', '릴스 대본은 어떻게 만들어', '콘텐츠는 어떻게 만들어', '글자 크게 해도 돼', '글자 크게 하면 어떻게 돼', '메뉴 접어도 돼', '메뉴 접으면 어떻게 돼', '테마 초록으로 바꿔도 돼', '주유비 6만 원 비용으로 적어도 돼', '백업 받아도 돼', '할 일 미뤄도 돼']
  const stolen = keep.filter((q) => kindOf(q) === 'how')
  check("D-843 예전 결정 그대로 — 짓는 법을 묻는 말('스레드 글 어떻게 써 · 콘텐츠는 어떻게 만들어') · 해도 되냐('바꿔도 돼 · 접어도 돼 · 적어도 돼') · 하면 어떻게 되냐는 하는 법 한 장이 가로채지 않는다(대화로)", stolen.length === 0, stolen)
}

// ---------- D-844 날짜 말 2차 · 달 일정 · 세금 주제 콘텐츠 · 메모 말 ----------
{
  const T = '2026-12-09' // 수요일
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const todo = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'todo' ? p.items.map((i) => `${i.date}|${i.content}`).join(' / ') : `(${p?.kind ?? 'null'})`
  }
  const dates: [string, string][] = [
    ['크리스마스에 가족 모임 일정에 넣어 줘', '2026-12-25|가족 모임'],
    ['크리스마스 이브에 저녁 약속 일정에 넣어 줘', '2026-12-24|저녁 약속'],
    ['설날에 부모님 댁 방문 일정에 넣어 줘', '2027-02-07|부모님 댁 방문'],
    ['새해 첫날 등산 일정에 넣어 줘', '2027-01-01|등산'],
    ['1월 말에 결산 일정에 넣어 줘', '2027-01-31|결산'],
    ['1월 초에 신년 인사 일정에 넣어 줘', '2027-01-01|신년 인사'],
    ['3월 중순에 주총 준비 일정에 넣어 줘', '2027-03-15|주총 준비'],
    ['이번 달 중순에 중간 점검 일정에 넣어 줘', '2026-12-15|중간 점검'],
    ['다음 달 중순에 워크숍 일정에 넣어 줘', '2027-01-15|워크숍'],
    ['이번 주 안에 견적 보내기 일정에 넣어 줘', '2026-12-11|견적 보내기'],
    ['이번 주에 견적 보내기 일정에 넣어 줘', '2026-12-11|견적 보내기'],
    ['다음 주에 한솔테크 방문 일정에 넣어 줘', '2026-12-14|한솔테크 방문'],
    ['이번 달 안에 홈페이지 수정 할 일에 넣어 줘', '2026-12-31|홈페이지 수정'],
    ['다음 달에 워크숍 일정에 넣어 줘', '2027-01-01|워크숍'],
    ['올해 안에 사무실 이전 할 일에 넣어 줘', '2026-12-31|사무실 이전'],
    // D-908 '매달' 은 이제 반복(매월 12번) — 글에서 떼고 첫 날은 그대로 25일
    ['매달 25일 급여 이체 일정에 넣어 줘', '2026-12-25|급여 이체'],
    ['내년 1월 2일 시무식 일정에 넣어 줘', '2027-01-02|시무식'],
    ['내일부터 3일 동안 출장 일정에 넣어 줘', '2026-12-10|3일 동안 출장'],
    ['다음 주 수요일쯤 세무사 미팅 일정에 넣어 줘', '2026-12-16|세무사 미팅'],
    ['오늘 중으로 견적서 보내기 할 일에 넣어 줘', '2026-12-09|견적서 보내기'],
    ['내일 중으로 서류 제출 할 일에 넣어 줘', '2026-12-10|서류 제출'],
    ['이번 주말에 대청소 일정에 넣어 줘', '2026-12-12|대청소'],
    // 날짜가 아닌 것 — 명절 이름이 내용인 말 · 달만 말하고 토씨가 없는 말은 예전대로(오늘 · 내용 그대로)
    ['추석 선물 보내기 일정에 넣어 줘', '2026-12-09|추석 선물 보내기'],
    ['내년 3월 법인세 신고 일정에 넣어 줘', '2026-12-09|내년 3월 법인세 신고'],
    // 있던 것 그대로
    ['내일 3시 한솔테크 미팅 일정에 넣어 줘', '2026-12-10|3시 한솔테크 미팅'],
    ['금요일까지 견적서 보내기 할 일에 넣어 줘', '2026-12-11|견적서 보내기'],
    ['월말에 정산 일정에 넣어 줘', '2026-12-31|정산'],
  ]
  const badDates = dates.filter(([q, w]) => todo(q) !== w).map(([q, w]) => `${q} → ${todo(q)}(바라는 것 ${w})`)
  check(`D-844 날짜 말 2차 ${dates.length}가지 — '크리스마스에 · 설날에 · 1월 말에 · 다음 달 중순에 · 이번 주 안에 · 다음 달에 · 올해 안에 · 매달 25일' 이 그날로(전에는 모두 **오늘**로 들어가고 날짜 말이 내용에 남았다) · '수요일쯤 · 내일부터 · 오늘 중으로 · 내년 …' 조각이 내용에 안 남음`, badDates.length === 0, badDates.slice(0, 8))

  const sch = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'schedule' ? `${p.query.from}~${p.query.to}` : `(${p?.kind ?? 'null'})`
  }
  const asks: [string, string][] = [
    ['이번 달 일정 보여 줘', '2026-12-09~2026-12-31'], ['다음 달 일정 뭐 있어', '2027-01-01~2027-01-31'], ['1월 일정 보여 줘', '2027-01-01~2027-01-31'], ['다음 달 일정', '2027-01-01~2027-01-31'],
    ['연말까지 일정 뭐 남았어', '2026-12-09~2026-12-31'], ['금요일까지 할 일 뭐 있어', '2026-12-09~2026-12-11'],
    ['모레 일정', '2026-12-11~2026-12-11'], ['12월 15일 일정', '2026-12-15~2026-12-15'], ['3일 뒤 일정', '2026-12-12~2026-12-12'],
    ['크리스마스에 뭐 있어', '2026-12-25~2026-12-25'], ['금요일 오후 비어 있어', '2026-12-11~2026-12-11'], ['내일 시간 돼', '2026-12-10~2026-12-10'],
    // 못 읽은 때는 오늘로 답하지 않는다 · 내 일정이 아닌 물음은 받지 않는다
    ['지난주 일정 보여 줘', '(null)'], ['올해 일정 알려 줘', '(null)'], ['이번 달 세금 일정', '(null)'],
    // 있던 것 그대로
    ['오늘 일정 뭐 있어', '2026-12-09~2026-12-09'], ['이번 주 일정 알려 줘', '2026-12-09~2026-12-13'], ['12월 20일 일정 뭐 있어', '2026-12-20~2026-12-20'], ['이번 달 말 일정 뭐 있어', '2026-12-31~2026-12-31'],
  ]
  const badAsks = asks.filter(([q, w]) => sch(q) !== w).map(([q, w]) => `${q} → ${sch(q)}(바라는 것 ${w})`)
  check(`D-844 일정 묻기 ${asks.length}가지 — '이번 달 · 다음 달 · 1월 일정' 은 그 달(전에는 **오늘** 일정) · '연말까지' 는 오늘부터 그날까지 · 말끝 없는 '모레 일정' · '크리스마스에 뭐 있어' · '금요일 오후 비어 있어' / 못 읽은 때('지난주 · 올해')는 오늘로 답하지 않음`, badAsks.length === 0, badAsks.slice(0, 8))

  const mv = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'todo-edit' ? `${p.cmd.to}|${p.cmd.words.join(' ')}` : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-844 할 일 옮기기 — '잔금 청구 다음 주로 · 다음 달로 · 1월 말로 · 크리스마스로 · 다음 달 중순으로 · 내년 1월 5일로' 가 그날로(전에는 옮길 날을 못 읽어 **내일**로 · 날짜 말이 찾는 낱말에 섞임)",
    mv('잔금 청구 다음 주로 미뤄 줘') === '2026-12-14|잔금 청구' && mv('잔금 청구 다음 달로 미뤄 줘') === '2027-01-01|잔금 청구' && mv('잔금 청구 1월 말로 미뤄 줘') === '2027-01-31|잔금 청구' && mv('잔금 청구 크리스마스로 옮겨 줘') === '2026-12-25|잔금 청구' &&
      mv('잔금 청구 다음 달 중순으로 미뤄 줘') === '2027-01-15|잔금 청구' && mv('잔금 청구 내년 1월 5일로 옮겨 줘') === '2027-01-05|잔금 청구' && mv('잔금 청구 내일로 미뤄 줘') === '2026-12-10|잔금 청구' && mv('잔금 청구 금요일로 옮겨 줘') === '2026-12-11|잔금 청구',
    ['잔금 청구 다음 주로 미뤄 줘', '잔금 청구 다음 달로 미뤄 줘', '잔금 청구 1월 말로 미뤄 줘', '잔금 청구 크리스마스로 옮겨 줘', '잔금 청구 내년 1월 5일로 옮겨 줘'].map(mv),
  )

  const ct = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'content' ? `${p.cmd.platform}:${p.cmd.count}:${p.cmd.topic}` : p?.kind === 'open' ? `open:${p.path.split('?')[0]}` : `(${p?.kind ?? 'null'})`
  }
  const contents: [string, string][] = [
    ['퇴직금 절세 릴스 대본 써 줘', 'shorts:3:퇴직금 절세'], ['퇴직금 절세 주제로 릴스 대본 써 줘', 'shorts:3:퇴직금 절세'], ['가지급금 정리 방법 블로그 글 써 줘', 'blog:3:가지급금 정리 방법'],
    ['증여 절세 스레드 글 써 줘', 'threads:3:증여 절세'], ['배당 절세 콘텐츠 3개 뽑아 줘', 'mix:3:배당 절세'], ['퇴직금 절세 릴스 대본', 'shorts:3:퇴직금 절세'],
    ['청년 채용 지원금 스레드 글 하나', 'threads:1:청년 채용 지원금'], ['릴스 대본 5개', 'shorts:5:'], ['정책자금에 대한 글 써 줘', 'mix:3:정책자금'], ['가지급금으로 글 써 줘', 'mix:3:가지급금'],
    ['뜨는 주제로 콘텐츠 3개 뽑아 줘', 'mix:3:'], ['제일 잘 터질 주제로 릴스 하나', 'shorts:1:'],
    // 있던 것 그대로 — 주제 없는 말 · 세금 일을 시킨 말 · 보낼 글
    ['오늘 콘텐츠 3개 뽑아 줘', 'mix:3:'], ['인스타 글 하나 써 줘', 'threads:1:'], ['유튜브 영상 기획해 줘', 'long:3:'], ['네이버 블로그 글 써 줘 주제는 법인 전환', 'blog:3:법인 전환'], ['이번 주 콘텐츠 다 만들어 줘', 'mix:3:'],
    ['퇴직금 절세 방법 알려 줘', 'open:/tools/tax'], ['한솔테크 가지급금 정리 설계해 줘', 'open:/tools/tax'], ['퇴직금 5억 근속 20년 세금', '(calc)'], ['월급 600인데 세금 20% 안으로', '(salary)'],
    ['한솔테크에 보낼 글 써 줘', '(null)'], ['감사 문자 써 줘', '(null)'], ['스레드 글 어떻게 써', '(null)'], ['콘텐츠는 어떻게 만들어', '(null)'],
  ]
  const badCt = contents.filter(([q, w]) => ct(q) !== w).map(([q, w]) => `${q} → ${ct(q)}(바라는 것 ${w})`)
  check(`D-844 세금 낱말이 주제인 콘텐츠 ${contents.length}가지 — '퇴직금 절세 릴스 대본 써 줘 · 가지급금 정리 방법 블로그 글 써 줘' 가 그 주제의 초안으로(전에는 **절세 설계 화면**이 열렸다) · 앞에 놓인 주제 · 말끝 없는 '주제 + 릴스 대본' · '…으로 글 써 줘' / 세금 일을 시킨 말 · 보낼 글 · 짓는 법은 그대로`, badCt.length === 0, badCt.slice(0, 8))

  const mm = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'memo' ? `${p.cmd.clientId ?? '-'}|${p.cmd.content}` : `(${p?.kind ?? 'null'})`
  }
  check(
    "D-844 메모 말 — '○○ 메모 추가해 줘 …'('추가해 줘' 가 메모 글에 섞이던 것) · '○○ 특이사항 적어 줘 … · 상담 내용 적어 줘 …'(못 알아듣던 것) · 메모 글은 한 말 그대로('보냈습니다 · 관심 있음' 이 '보냈어 · 있어' 로 바뀌어 적히던 것)",
    mm('한솔테크 메모 추가해 줘 법인카드 한도 상향 요청') === 'c3|법인카드 한도 상향 요청' && mm('한솔테크 특이사항 적어 줘 결제는 매달 25일') === 'c3|결제는 매달 25일' && mm('한솔테크 상담 내용 적어 줘 고용지원금 관심 있음') === 'c3|고용지원금 관심 있음' &&
      mm('한솔테크 메모: 견적서 보냈습니다') === 'c3|견적서 보냈습니다' && mm('메모해 줘 오늘 미팅 좋았음') === '-|오늘 미팅 좋았음' && mm('한솔테크 메모해 줘 대표님 다음 주 출장') === 'c3|대표님 다음 주 출장' && mm('한솔테크 메모 추가해 줘') === '(null)' && mm('한솔테크 메모 뭐 있어') === '(history)',
    ['한솔테크 메모 추가해 줘 법인카드 한도 상향 요청', '한솔테크 특이사항 적어 줘 결제는 매달 25일', '한솔테크 상담 내용 적어 줘 고용지원금 관심 있음', '한솔테크 메모: 견적서 보냈습니다', '메모해 줘 오늘 미팅 좋았음'].map(mm),
  )
  // 공휴일 표는 한 곳 — 쉬는 날(daysOff)과 날짜 말 읽기가 같은 표를 쓴다
  const { KR_PUBLIC_HOLIDAYS: table } = await import('../krHolidays')
  const { dateOfTalk: dot } = await import('../homeAsk/homeTalk')
  const seol = (table[2027] ?? []).find((h) => h.name === '설날')?.date
  const chu = (table[2027] ?? []).find((h) => h.name === '추석')?.date
  check('D-844 명절 날짜는 공휴일 표 그대로(새 사실을 짓지 않는다) — 설날 · 추석 · 표에 없는 해는 읽지 않음', dot('설날에', T) === seol && dot('추석에', T) === chu && dot('설날에', '2028-01-05') === '' && dot('광복절에', T) === '2027-08-15' && dot('어린이날에', '2026-03-01') === '2026-05-05', [dot('설날에', T), seol, dot('추석에', T), chu, dot('설날에', '2028-01-05')])
}

// ---------- D-845 쓴 돈을 기간 · 갈래로 묻기 · 못 받은 돈 · 다음 달 ----------
{
  const T = '2026-12-09' // 수요일
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const { spendResult } = await import('../command/askCommand')
  const mk = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    if (p?.kind !== 'money') return `(${p?.kind ?? 'null'})`
    const sp = p.ask.spend
    return sp ? `spend:${sp.from}~${sp.to}:${sp.category ?? ''}:${sp.word ?? ''}` : `${p.ask.ym}:${p.ask.focus}${p.ask.year ? `:y${p.ask.year}` : ''}`
  }
  const table: [string, string][] = [
    ['오늘 쓴 돈 얼마야', 'spend:2026-12-09~2026-12-09::'], ['어제 얼마 썼어', 'spend:2026-12-08~2026-12-08::'], ['이번 주 쓴 돈 얼마야', 'spend:2026-12-07~2026-12-09::'], ['지난주 지출 얼마야', 'spend:2026-11-30~2026-12-06::'],
    ['이번 달 식비 얼마 썼어', 'spend:2026-12-01~2026-12-31:meal:'], ['이번 달 교통비 얼마야', 'spend:2026-12-01~2026-12-31:travel:'], ['택시비 얼마 썼어', 'spend:2026-12-01~2026-12-31::택시'], ['커피값 얼마 썼어', 'spend:2026-12-01~2026-12-31::커피'],
    ['주유비 이번 달 얼마야', 'spend:2026-12-01~2026-12-31::주유'], ['11월 택시비 얼마 썼어', 'spend:2026-11-01~2026-11-30::택시'], ['올해 식비 얼마 썼어', 'spend:2026-01-01~2026-12-09:meal:'], ['지난달 식비 얼마야', 'spend:2026-11-01~2026-11-30:meal:'],
    ['못 받은 돈 얼마야', '2026-12:receivable'], ['다음 달 들어올 돈 얼마야', '2027-01:all'], ['다음 달 예상 매출 얼마야', '2027-01:revenue'],
    // 한 달 숫자로 답하지 않는 것 — 짧은 기간의 매출 · 숫자 없는 분기
    // D-872 짧은 기간의 매출은 매출 줄(입금한 날)을 그 기간으로 거른 한 장으로(한 달 숫자로 답하지 않는 것은 그대로 — 아래 D-872 시험이 기간을 잰다)
    ['이번 주 매출 얼마야', '2026-12:revenue'], ['오늘 얼마 벌었어', '2026-12:revenue'],
    // D-871 분기는 달 요약 석 달을 더한 한 장으로(이번 달 숫자로 답하지 않는 것은 그대로)
    ['지난 분기 매출 얼마야', '2026-07:revenue'],
    // 있던 것 그대로
    ['이번 달 비용 얼마야', '2026-12:cost'], ['이번 달 매출 얼마야', '2026-12:revenue'], ['지난달 비용 얼마 썼어', '2026-11:cost'], ['올해 매출 얼마야', '2026-01:revenue:y2026'], ['받을 돈 얼마야', '2026-12:receivable'],
    ['한솔테크 계약금 얼마야', '(client)'], ['월급 600이면 세금 얼마야', '(salary)'], ['택시비 2만 원 적어 줘', '(money-write)'], ['회식비 20만 원 썼어', '(money-write)'], ['준비 얼마나 됐어', '(null)'], ['AI 얼마 썼어', '(null)'],
  ]
  const bad = table.filter(([q, w]) => mk(q) !== w).map(([q, w]) => `${q} → ${mk(q)}(바라는 것 ${w})`)
  check(`D-845 돈 묻기 ${table.length}가지 — '오늘 · 어제 · 이번 주 · 지난주 쓴 돈' · '식비 · 교통비 · 택시비 · 커피값 얼마 썼어' 가 그 기간 · 갈래로(전에는 모두 **이번 달 전체** 나간 돈) · '못 받은 돈' · '다음 달 들어올 돈'(전에는 이번 달) / 짧은 기간의 매출 · 숫자 없는 분기는 한 달 숫자로 답하지 않음`, bad.length === 0, bad.slice(0, 8))
  const line = (date: string, name: string, category: string, krw: number) => ({ id: `${date}${name}`, source: 'expense', date, name, category, krw, amount: krw, currency: 'KRW', payMethod: '', memo: '', clientId: '' }) as never
  const lines = [line('2026-12-01', '점심', 'meal', 12000), line('2026-12-07', '택시비', 'travel', 20000), line('2026-12-08', '커피', 'meal', 5000), line('2026-12-09', '주유비', 'travel', 60000), line('2026-12-09', '택시', 'travel', 8000), line('2026-12-20', 'AI 구독', 'ai', 30000)]
  const ask = (q: string) => { const p = planCommand(q, { today: T, clients: cs }); return p?.kind === 'money' && p.ask.spend ? spendResult(p.ask.spend, lines) : null }
  const week = ask('이번 주 쓴 돈 얼마야')
  const taxi = ask('택시비 얼마 썼어')
  const meal = ask('이번 달 식비 얼마 썼어')
  const none = ask('어제 통신비 얼마 썼어')
  check(
    'D-845 쓴 돈 한 장 — 매출 · 비용 화면의 줄을 걸러 더한 것(새 계산 0): 이번 주 93,000원 4건 · 택시비 28,000원 2건(이름에 든 낱말) · 식비 17,000원 2건(갈래) · 없으면 없다고 · AI 에 가는 글에 줄 이름 0',
    !!week && week.title.startsWith('이번 주 쓴 돈 93,000원 — 4건') && week.rows.length === 4 && !!taxi && taxi.title.startsWith('이번 달(12월) 택시비 28,000원 — 2건') && !!meal && meal.title.startsWith('이번 달(12월) 식비 17,000원 — 2건') &&
      !!none && /적힌 것이 없어요/.test(none.title) && none.rows.length === 0 && !/(택시|주유|점심|커피)/.test(week.aiText) && week.links?.[0]?.path === '/money',
    [week?.title, taxi?.title, meal?.title, none?.title, week?.aiText],
  )
}

// ---------- D-846 설정 말 빈칸 — 넣는 방식 · 소리 끄기 · 화면 폭 · 메뉴 ----------
{
  const T = '2026-12-09'
  const st = (q: string) => {
    const p = planCommand(q, { today: T, clients: [{ id: 'c3', companyName: '한솔테크(주)' }] })
    return p?.kind === 'setting' ? `${p.cmd.key}=${'value' in p.cmd ? p.cmd.value : p.cmd.what}` : `(${p?.kind ?? 'null'})`
  }
  const table: [string, string][] = [
    ['할 일 넣기 전에 확인해 줘', 'voice-todo=confirm'], ['할 일 넣을 때 물어봐 줘', 'voice-todo=confirm'], ['일정 넣기 전에 꼭 물어봐', 'voice-todo=confirm'],
    ['할 일 넣을 때 물어보지 마', 'voice-todo=auto'], ['할 일 넣기 전에 확인하지 마', 'voice-todo=auto'],
    ['읽어 주지 마', 'speak=off'], ['말하지 마', 'speak=off'], ['읽어 주지 마세요', 'speak=off'], ['화면 좁게', 'width=narrow'], ['화면 넓게', 'width=wide'], ['메뉴 다시 보여 줘', 'nav=open'],
    // 있던 것 그대로 · 다른 말에 섞이면 아님
    ['할 일 확인해 줘', '(schedule)'], ['오늘 할 일 확인해 줘', '(schedule)'], ['한솔테크에 말하지 마', '(null)'], ['글자 크게 해 줘', 'text-scale=up'], ['소리 꺼 줘', 'speak=off'], ['메뉴 접어 줘', 'nav=fold'], ['화면 넓게 하지 마', '(null)'],
  ]
  const bad = table.filter(([q, w]) => st(q) !== w).map(([q, w]) => `${q} → ${st(q)}(바라는 것 ${w})`)
  check(`D-846 설정 말 ${table.length}가지 — '할 일 넣기 전에 확인해 줘'(전에는 **오늘 일정 한 장**으로 읽혔다) · '넣을 때 물어보지 마' · '읽어 주지 마 · 말하지 마' · '화면 좁게' · '메뉴 다시 보여 줘' / '할 일 확인해 줘' 는 일정 그대로`, bad.length === 0, bad)
}

// ---------- D-847 시각 말 — '3시부터 5시까지' · '2시간 뒤' ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const todo = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'todo' ? p.items.map((i) => `${i.date}|${i.content}`).join(' / ') : `(${p?.kind ?? 'null'})`
  }
  const table: [string, string][] = [
    ['내일 3시부터 5시까지 세미나 일정에 넣어 줘', '2026-12-10|3시~5시 세미나'], ['내일 3~5시 세미나 일정에 넣어 줘', '2026-12-10|3시~5시 세미나'], ['내일 오후 2시에서 4시 사이 은행 일정에 넣어 줘', '2026-12-10|오후 2시~4시 은행'],
    ['내일 오후 1시 반부터 3시까지 워크숍 일정에 넣어 줘', '2026-12-10|오후 1시 반~3시 워크숍'], ['내일 10시-11시 줌 미팅 일정에 넣어 줘', '2026-12-10|10시~11시 줌 미팅'],
    ['2시간 뒤 은행 가기 할 일에 넣어 줘', '2026-12-09|2시간 뒤 은행 가기'], ['내일 한솔테크 미팅 1시간 일정에 넣어 줘', '2026-12-10|한솔테크 미팅 1시간'], ['3시간짜리 교육 내일 일정에 넣어 줘', '2026-12-10|3시간짜리 교육'],
    ['내일 3시 정각에 한솔테크 미팅 일정에 넣어 줘', '2026-12-10|3시 한솔테크 미팅'],
    // 있던 것 그대로
    ['내일 3시 반 한솔테크 미팅 일정에 넣어 줘', '2026-12-10|3시 반 한솔테크 미팅'], ['내일 오후 세 시에 한솔테크 미팅 일정에 넣어 줘', '2026-12-10|오후 3시 한솔테크 미팅'], ['내일 3시 미팅이랑 5시 통화 일정에 넣어 줘', '2026-12-10|3시 미팅 / 2026-12-10|5시 통화'], ['내일 아침 9시 30분 주간 회의 일정에 넣어 줘', '2026-12-10|아침 9시 30분 주간 회의'],
  ]
  const bad = table.filter(([q, w]) => todo(q) !== w).map(([q, w]) => `${q} → ${todo(q)}(바라는 것 ${w})`)
  check(`D-847 시각 말 ${table.length}가지 — '3시부터 5시까지 · 3~5시 · 2시에서 4시 사이' 가 '3시~5시' 한 덩어리로(전에는 '3시 5시까지 세미나 · 5시 3~ 세미나' 로 깨짐) · '2시간 뒤 · 미팅 1시간' 의 시간은 시각이 아님(전에는 '2시 간 뒤')`, bad.length === 0, bad)
  const nx = talkNext('한솔테크 대표님이랑 다음 주 화요일에 1시간 정도 미팅하기로 했어', T)
  check("D-847 들은 약속 — '다음 주 화요일에 1시간 정도 미팅하기로' 의 1시간은 시각이 아니다(다음 할 일이 '미팅 · 1시' 로 읽히던 것)", !!nx && nx.date === '2026-12-15' && !/1시/.test(nx.text), nx)
}

// ---------- D-848 말로 약속 시각 바꾸기 · 날 수로 미루기 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const { todoEditPatch: patch, withTodoTime, todoEditDoneText: doneText } = await import('../homeAsk/todoEdit')
  const mv = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'todo-edit' ? `${p.cmd.action}|${p.cmd.to}|${p.cmd.time ?? ''}|${p.cmd.shift ?? ''}|${p.cmd.words.join(' ')}` : `(${p?.kind ?? 'null'})`
  }
  const table: [string, string][] = [
    ['한솔테크 미팅 3시로 바꿔 줘', 'move||3시||한솔테크 미팅'], ['한솔테크 미팅 시간 4시로 바꿔 줘', 'move||4시||한솔테크 미팅'], ['한솔테크 미팅 오후 3시 반으로 바꿔 줘', 'move||오후 3시 반||한솔테크 미팅'],
    ['한솔테크 미팅 내일 오후 2시로 옮겨 줘', 'move|2026-12-10|오후 2시||한솔테크 미팅'], ['잔금 청구 금요일 3시로 옮겨 줘', 'move|2026-12-11|3시||잔금 청구'],
    ['한솔테크 미팅 하루 미뤄 줘', 'move|||1|한솔테크 미팅'], ['세무사 통화 이틀 미뤄 줘', 'move|||2|세무사 통화'], ['한솔테크 미팅 일주일 미뤄 줘', 'move|||7|한솔테크 미팅'], ['세무사 통화 2주 미뤄 줘', 'move|||14|세무사 통화'],
    // 하루보다 짧게 미루라는 말은 날짜 옮기기가 아니다(전에는 내일로 옮겼다)
    // D-940 몇 분 · 몇 시간 미루기는 이제 시각만 그만큼(날짜 · 날 수는 그대로 — to · shift 비어 있음 · shiftMin 은 D-940 시험이 잰다)
    ['세무사 통화 30분 미뤄 줘', 'move||||세무사 통화'], ['한솔테크 미팅 한 시간 뒤로 미뤄 줘', 'move||||한솔테크 미팅'], ['세무사 통화 오후로 미뤄 줘', '(null)'],
    // 있던 것 그대로 — 날짜로 옮기기 · 다른 '○○로 바꿔 줘'
    ['세무사 통화 미뤄 줘', 'move||||세무사 통화'], ['잔금 청구 내일로 미뤄 줘', 'move|2026-12-10|||잔금 청구'], ['한솔테크 미팅 이틀 뒤로 미뤄 줘', 'move|2026-12-11|||한솔테크 미팅'],
    ['한솔테크 전화번호 010-1111-2222로 바꿔 줘', '(client-edit)'], ['한솔테크 2차 미팅으로 옮겨 줘', '(stage)'], ['테마 초록으로 바꿔 줘', '(setting)'], ['한솔테크 직원 수 3명으로 바꿔 줘', '(client-edit)'],
  ]
  const bad = table.filter(([q, w]) => mv(q) !== w).map(([q, w]) => `${q} → ${mv(q)}(바라는 것 ${w})`)
  check(`D-848 말로 약속 시각 바꾸기 · 날 수로 미루기 ${table.length}가지 — '미팅 4시로 바꿔 줘 · 내일 오후 2시로 옮겨 줘'(전에는 못 알아들음) · '하루 · 이틀 · 일주일 · 2주 미뤄 줘' 는 그만큼(전에는 '일주일' 도 **내일**) · '30분 · 한 시간 · 오후로 미뤄 줘' 는 날짜를 옮기지 않음(전에는 내일로)`, bad.length === 0, bad)
  const e = { id: 't1', entryType: 'follow_up', content: '오후 3시 한솔테크 미팅', dueDate: '2026-12-12', completed: false } as unknown as JournalEntry
  const late = { id: 't2', entryType: 'follow_up', content: '세무사 통화', dueDate: '2026-12-05', completed: false } as unknown as JournalEntry
  const p1 = patch({ action: 'move', to: '', time: '4시' }, e, T)
  const p2 = patch({ action: 'move', to: '2026-12-10', time: '오후 2시' }, e, T)
  const p3 = patch({ action: 'move', to: '', shift: 7 }, e, T)
  const p4 = patch({ action: 'move', to: '', shift: 2 }, late, T)
  const p5 = patch({ action: 'move', to: '' }, e, T)
  check(
    'D-848 바꾸는 칸 — 시각만 바꾸면 글 맨 앞 시각만(날짜 그대로) · 날짜도 말했으면 그날로 · 날 수는 놓인 날에서(지난 할 일은 오늘에서) · 그냥 미루기는 예전 규칙(놓인 날 다음 날) · 시각이 없던 글에는 붙임 · 동안(10시~12시)도 통째로 바꿈',
    p1.content === '4시 한솔테크 미팅' && p1.dueDate === undefined && p2.content === '오후 2시 한솔테크 미팅' && p2.dueDate === '2026-12-10' && p3.dueDate === '2026-12-19' && p3.content === undefined && p4.dueDate === '2026-12-11' && p5.dueDate === '2026-12-13' &&
      withTodoTime('세무사 통화', '오후 5시') === '오후 5시 세무사 통화' && withTodoTime('10시~12시 교육', '2시') === '2시 교육' && withTodoTime('아침 9시 30분 주간 회의', '10시') === '10시 주간 회의' &&
      doneText({ action: 'move', to: '', time: '4시' }, 1, T) === '할 일 1개를 4시로 바꿨어요' && doneText({ action: 'move', to: '2026-12-10', time: '3시 반' }, 1, T) === '할 일 1개를 내일 3시 반으로 바꿨어요',
    [p1, p2, p3, p4, p5, withTodoTime('10시~12시 교육', '2시'), doneText({ action: 'move', to: '2026-12-10', time: '3시 반' }, 1, T)],
  )
}

// ---------- D-849 방금 넣은 할 일 고치기 · 당기기 · 끝낸 할 일 다시 열기 · 다른 것을 되돌리지 않기 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const { matchTodoEdit: match, todoEditPatch: patch, todoEditDoneText: doneText } = await import('../homeAsk/todoEdit')
  const { rememberUndo: remember, undoOther, runLastUndo: runUndo } = await import('../command/lastUndo')
  const rd = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    if (p?.kind === 'undo') return `undo:${p.noun ?? ''}`
    return p?.kind === 'todo-edit' ? `${p.cmd.action}|${p.cmd.to}|${p.cmd.shift ?? ''}|${p.cmd.recent ? 'recent' : p.cmd.scope === 'any' ? '' : p.cmd.scope}|${p.cmd.words.join(' ')}` : `(${p?.kind ?? 'null'})`
  }
  const table: [string, string][] = [
    // 방금 넣은 것 — 낱말 대신 가장 최근에 넣은 할 일
    ['방금 넣은 거 내일로 옮겨 줘', 'move|2026-12-10||recent|'], ['방금 넣은 할 일 금요일로 옮겨 줘', 'move|2026-12-11||recent|'], ['마지막에 넣은 할 일 내일로 미뤄 줘', 'move|2026-12-10||recent|'], ['방금 거 내일로 미뤄 줘', 'move|2026-12-10||recent|'],
    ['방금 넣은 세무사 통화 내일로 옮겨 줘', 'move|2026-12-10|||세무사 통화'], ['마지막 할 일 내일로 옮겨 줘', 'move|2026-12-10|||마지막'],
    // 당기기 — 어디로(날짜 · 날 수)를 말했을 때만
    ['세무사 통화 오늘로 당겨 줘', 'move|2026-12-09|||세무사 통화'], ['세무사 통화 하루 당겨 줘', 'move||-1||세무사 통화'], ['세무사 통화 이틀 앞당겨 줘', 'move||-2||세무사 통화'], ['세무사 통화 금요일로 앞당겨 줘', 'move|2026-12-11|||세무사 통화'],
    ['세무사 통화 앞당겨 줘', '(null)'], ['내일 할 일 오늘로 당겨 줘', 'move|2026-12-09||tomorrow|'], ['내일 할 일 다 모레로 미뤄 줘', 'move|2026-12-11||tomorrow|'],
    // 끝낸 할 일 다시 열기 — 계약 · 입금을 되돌리라는 말은 아니다
    ['세무사 통화 완료 취소해 줘', 'reopen||||세무사 통화'], ['세무사 통화 체크 풀어 줘', 'reopen||||세무사 통화'], ['세무사 통화 다시 살려 줘', 'reopen||||세무사 통화'], ['세무사 통화 안 끝났어 다시 살려 줘', 'reopen||||세무사 통화'],
    ['세무사 통화 미완료로 바꿔 줘', 'reopen||||세무사 통화'], ['세무사 통화 안 끝난 걸로 해 줘', 'reopen||||세무사 통화'], ['완료 취소해 줘', '(null)'], ['한솔테크 계약 완료 취소해 줘', '(null)'], ['세무사 통화 완료 취소해도 돼?', '(null)'], ['세무사 통화 안 끝났어', '(null)'],
    // 끝내라는 말 — '끝내 줘 · 마무리해 줘'(전에는 못 알아들음) · '계약 끝내 줘' 는 할 일이 아니다
    ['세무사 통화 끝내 줘', 'done||||세무사 통화'], ['세무사 통화 마무리해 줘', 'done||||세무사 통화'], ['세무사 통화 마무리했어', 'done||||세무사 통화'], ['한솔테크 계약서 검토 끝내 줘', 'done||||한솔테크 계약서 검토'],
    // 되돌리기 — 무엇인지 말했으면 같이 넘긴다
    ['방금 넣은 할 일 지워 줘', 'undo:todo'], ['방금 메모 지워 줘', 'undo:memo'], ['아까 비용 삭제해 줘', 'undo:cost'], ['방금 거 취소해 줘', 'undo:'], ['방금 넣은 거 취소해 줘', 'undo:'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  const notTodo = planCommand('한솔테크 계약 끝내 줘', { today: T, clients: cs })
  check(`D-849 할 일 고치는 말 ${table.length}가지 — '방금 넣은 거 내일로'(가장 최근에 넣은 할 일) · '오늘로 당겨 줘 · 하루 당겨 줘' · '완료 취소해 줘 · 다시 살려 줘'(끝낸 할 일 다시 열기) · '끝내 줘 · 마무리해 줘' · '방금 넣은 할 일 지워 줘' 는 종류를 같이 · '계약 끝내 줘' 는 할 일 끝내기가 아님`, bad.length === 0 && notTodo?.kind !== 'todo-edit', [bad, notTodo?.kind])

  const je = (id: string, content: string, dueDate: string, extra: Partial<JournalEntry> = {}) => ({ id, entryType: 'follow_up', content, dueDate, entryDate: '2026-12-01', completed: false, completedAt: null, pinned: false, clientId: null, createdAt: '2026-12-01T00:00:00.000Z', ...extra }) as unknown as JournalEntry
  const NOW = Date.parse('2026-12-09T03:00:00.000Z')
  const list = [
    je('a', '세무사 통화', T),
    je('b', '잔금 청구', '2026-12-10', { createdAt: '2026-12-09T02:50:00.000Z' }),
    je('c', '견적서 보내기', T, { completed: true, completedAt: '2026-12-09T01:00:00.000Z' }),
    je('d', '견적서 검토', '2026-12-01', { completed: true, completedAt: '2026-10-01T01:00:00.000Z' }),
    je('e', '블로그 글', '2026-12-10'),
  ]
  const cmdOf = (q: string) => (planCommand(q, { today: T, clients: cs }) as { cmd: Parameters<typeof match>[0] }).cmd
  const recent = match(cmdOf('방금 넣은 거 금요일로 옮겨 줘'), list, T, () => '', NOW)
  const stale = match(cmdOf('방금 넣은 거 금요일로 옮겨 줘'), list.map((e) => ({ ...e, createdAt: '2026-12-01T00:00:00.000Z' })), T, () => '', NOW)
  const re1 = match(cmdOf('견적서 완료 취소해 줘'), list, T, () => '', NOW)
  const re2 = match(cmdOf('세무사 통화 완료 취소해 줘'), list, T, () => '', NOW)
  const tm = match(cmdOf('내일 할 일 다 모레로 미뤄 줘'), list, T, () => '', NOW)
  const back = patch({ action: 'move', to: '', shift: -1 }, list[1], T)
  const backToday = patch({ action: 'move', to: '', shift: -3 }, list[1], T)
  check(
    "D-849 찾기 · 바꾸는 칸 — '방금 넣은 거' 는 가장 최근에 넣은 할 일 하나(하루 넘게 지났으면 고르게) · 다시 열기는 끝낸 할 일에서만(30일 넘은 것 · 안 끝낸 것은 안 찾음) · '내일 할 일 다' 는 내일 것만 · 당기기는 오늘보다 앞으로 안 감 · '다시 열었어요'",
    recent.picked.map((e) => e.id).join() === 'b' && stale.picked.length === 0 && re1.picked.map((e) => e.id).join() === 'c' && re2.picked.length === 0 && re2.choices.length === 0 && tm.picked.map((e) => e.id).sort().join() === 'b,e' &&
      back.dueDate === T && backToday.dueDate === T && patch({ action: 'reopen', to: '' }, list[2], T).completed === false && doneText({ action: 'reopen', to: '' }, 1, T) === '할 일 1개를 다시 열었어요',
    [recent.picked.map((e) => e.id), stale.picked.length, re1.picked.map((e) => e.id), re2, tm.picked.map((e) => e.id), back, backToday],
  )
  // 되돌리기 — 말한 종류와 방금 한 일이 다르면 되돌리지 않는다
  let ran = 0
  remember('비용 적기 — 할 일 관리 앱', async () => void (ran += 1))
  const other = undoOther('todo')
  const same = undoOther('cost')
  const none = undoOther('')
  remember('할 일 1개 넣기', async () => void (ran += 10))
  const todoOk = undoOther('todo')
  await runUndo()
  check("D-849 '방금 넣은 할 일 지워 줘' — 방금 한 일이 비용 적기면 되돌리지 않고 무엇인지 알려 준다(전에는 그 비용을 되돌렸다) · 종류가 같거나 말하지 않았으면 그대로 되돌린다", other === '비용 적기 — 할 일 관리 앱' && same === '' && none === '' && todoOk === '' && ran === 10, [other, same, none, todoOk, ran])
}

// ---------- D-850 말로 할 일 중요 표시(꼬리표) 달기 · 빼기 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const { TODO_MARK_WORD, todoEditPatch: patch, todoEditDoneText: doneText, matchTodoEdit: match } = await import('../homeAsk/todoEdit')
  const { MARK_LABEL } = await import('../todoMarks')
  const rd = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'todo-edit' ? `${p.cmd.action}|${p.cmd.action === 'mark' ? String(p.cmd.mark) : ''}|${p.cmd.words.join(' ')}` : `(${p?.kind ?? 'null'})`
  }
  const table: [string, string][] = [
    ['세무사 통화 중요 표시해 줘', 'mark|red|세무사 통화'], ['세무사 통화 중요로 표시해 줘', 'mark|red|세무사 통화'], ['세무사 통화 급한 걸로 표시해 줘', 'mark|red|세무사 통화'], ['세무사 통화 별표 해 줘', 'mark|red|세무사 통화'], ['세무사 통화에 별표 쳐 줘', 'mark|red|세무사 통화'],
    ['세무사 통화 빨간색으로 표시해 줘', 'mark|red|세무사 통화'], ['세무사 통화 주황색 표시해 줘', 'mark|orange|세무사 통화'], ['세무사 통화 파란색으로 표시해 줘', 'mark|blue|세무사 통화'], ['세무사 통화 초록색 꼬리표 달아 줘', 'mark|green|세무사 통화'],
    ['세무사 통화 중요 표시 빼 줘', 'mark|null|세무사 통화'], ['세무사 통화 별표 빼 줘', 'mark|null|세무사 통화'], ['세무사 통화 표시 풀어 줘', 'mark|null|세무사 통화'], ['세무사 통화 중요 표시 해제해 줘', 'mark|null|세무사 통화'],
    // 받지 않는 것 — 무엇에 달지 안 말함 · 해도 되냐 · 하지 마 · 표시라는 말이 없음
    ['중요 표시해 줘', '(null)'], ['세무사 통화 중요 표시해도 돼?', '(null)'], ['세무사 통화 중요 표시하지 마', '(null)'], ['테마 초록으로 바꿔 줘', '(setting)'],
    // 있던 것 그대로 — '체크 표시 · 했다고 표시' 는 끝내기
    ['세무사 통화 체크 표시해 줘', 'done||세무사 통화'], ['세무사 통화 했다고 표시해 줘', 'done||세무사 통화'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  const notMark = ['중요한 할 일 뭐 있어', '세무사 통화 중요해', '한솔테크 중요 고객으로 표시해 줘', '테마 초록색으로 해 줘'].filter((q) => { const p = planCommand(q, { today: T, clients: cs }); return p?.kind === 'todo-edit' && p.cmd.action === 'mark' })
  const je = (id: string, content: string) => ({ id, entryType: 'follow_up', content, dueDate: T, entryDate: T, completed: false, completedAt: null, pinned: false, clientId: null, createdAt: '2026-12-01T00:00:00.000Z' }) as unknown as JournalEntry
  const list = [je('a', '세무사 통화'), je('b', '잔금 청구')]
  const cmd = (planCommand('세무사 통화 중요 표시해 줘', { today: T, clients: cs }) as { cmd: Parameters<typeof match>[0] }).cmd
  check(
    `D-850 말로 중요 표시 ${table.length}가지 — '○○ 중요 표시해 줘 · 별표 해 줘'(빨강) · '파란색으로 표시해 줘'(그 색) · '표시 빼 줘'(지움) · 무엇인지 안 말했거나 '표시' 가 없으면 받지 않음 · '체크 표시 · 했다고 표시' 는 끝내기 그대로 · 색 이름은 할 일 창과 같은 말 · 고칠 칸 없음(표시 창고에)`,
    bad.length === 0 && notMark.length === 0 && JSON.stringify(TODO_MARK_WORD) === JSON.stringify(MARK_LABEL) && match(cmd, list, T).picked.map((e) => e.id).join() === 'a' && Object.keys(patch({ action: 'mark', to: '', mark: 'red' }, list[0], T)).length === 0 &&
      doneText({ action: 'mark', to: '', mark: 'red' }, 1, T) === '할 일 1개에 빨강 표시를 달았어요' && doneText({ action: 'mark', to: '', mark: null }, 2, T) === '할 일 2개의 표시를 뺐어요',
    [bad, notMark, TODO_MARK_WORD],
  )
}

// ---------- D-851 띄어쓰기 없이 적은 말 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c1', companyName: '㈜한빛푸드' }]
  const { respace } = await import('../command/spoken')
  const names = ['한솔테크', '한빛푸드']
  const kindOf = (q: string) => planCommand(q, { today: T, clients: cs })?.kind ?? 'null'
  // 띄어 쓴 말과 붙여 쓴 말이 같은 갈래로 읽힌다
  const pairs = [
    '택시비 2만 원 적어 줘', '어제 택시비 2만 원 썼어', '점심값 만 이천 원 썼어', '강의료 50만 원 받았어', '3시에 한빛푸드 통화 넣어 줘', '두 시 반에 한솔테크 통화 넣어 줘', '오늘 한 일 정리해 줘', '몇 시야', '소리 꺼', '읽지 마', '업체 등록', '좀 뒤로 가 줘',
    '한솔테크 미팅 취소됐다고 메모해 줘', '메모: 견적서 금요일까지 보내기', '오늘 일정 알려 줘', '한솔테크 전화번호 뭐야', '이번 달 매출 얼마야', '내일 오후 3시 미팅 일정에 넣어 줘', '한솔테크 2차 미팅으로 옮겨 줘', '세무사 통화 4시로 바꿔 줘', '할 일 다 끝냈어', '오늘 할 일 다 끝냈어', '세무사 통화 내일로 미뤄 줘',
    '음 내일 세 시에 한솔테크 미팅 잡아 줘', '한솔테크 매출 300만 원 적어 줘', '주차비 3천 원 적어 줘', '세무사 통화 중요 표시해 줘', '글자 크게 해 줘', '도움말',
  ]
  const badKind = pairs.filter((q) => kindOf(q.replace(/\s+/g, '')) !== kindOf(q) || kindOf(q) === 'null').map((q) => `${q.replace(/\s+/g, '')} → ${kindOf(q.replace(/\s+/g, ''))}(띄어 쓰면 ${kindOf(q)})`)
  const m1 = planCommand('어제택시비2만원썼어', { today: T, clients: cs })
  const m2 = planCommand('점심값만이천원썼어', { today: T, clients: cs })
  const t1 = planCommand('내일오후3시미팅일정에넣어줘', { today: T, clients: cs })
  const d1 = planCommand('오늘할일다끝냈어', { today: T, clients: cs })
  const d2 = planCommand('할일다끝냈어', { today: T, clients: cs })
  const memo = planCommand('한솔테크미팅취소됐다고메모해줘', { today: T, clients: cs })
  check(
    `D-851 띄어쓰기 없이 적은 말 ${pairs.length}가지 — 띄어 쓴 말과 같은 갈래로 읽힘(전에는 '택시비2만원적어줘 · 3시에한빛푸드통화넣어줘 · 몇시야 · 소리꺼' 를 못 알아들음) · 금액 · 날짜 · 업체도 같게 · '할일다끝냈어' 의 '다' 가 찾는 낱말이 되지 않음(글에 '다' 가 든 할 일을 끝내지 않게)`,
    badKind.length === 0 &&
      m1?.kind === 'money-write' && m1.cmd.amount === 20000 && m1.cmd.date === '2026-12-08' && m1.cmd.name === '택시비' && m2?.kind === 'money-write' && m2.cmd.amount === 12000 && m2.cmd.name === '점심값' &&
      t1?.kind === 'todo' && t1.items[0].date === '2026-12-10' && t1.items[0].content === '오후 3시 미팅' &&
      d1?.kind === 'todo-edit' && d1.cmd.all && d1.cmd.words.length === 0 && d1.cmd.scope === 'today' && d2?.kind === 'todo-edit' && d2.cmd.all && d2.cmd.words.length === 0 && memo?.kind === 'memo' && memo.cmd.clientId === 'c3',
    [badKind, m1, m2, t1, d1, d2, memo],
  )
  check(
    "D-851 고치는 범위 — 조금이라도 띄어 쓴 말 · 짧은 말(2자) · 업체 이름만 적은 말은 그대로(이미 같게 읽힌다) · 맨 앞 업체 이름 · 때 말 · 숫자 · 금액 · 시각 뒤 · 시키는 말끝 앞만 띄운다",
    respace('택시비 2만원 적어줘', names) === '택시비 2만원 적어줘' && respace('일정', names) === '일정' && respace('한솔테크', names) === '한솔테크' && respace('택시비2만원적어줘', names) === '택시비 2만 원 적어줘' && respace('한솔테크매출300만원적어줘', names) === '한솔테크 매출 300만 원 적어줘' &&
      respace('3시에한빛푸드통화넣어줘', names) === '3시에 한빛푸드통화 넣어줘' && respace('내일오후3시미팅일정에넣어줘', names) === '내일 오후 3시 미팅일정에 넣어줘' && respace('몇시야', names) === '몇 시야' && respace('읽지마', names) === '읽지 마' && respace('오늘할일다끝냈어', names) === '오늘 할 일 다 끝냈어',
    [respace('택시비2만원적어줘', names), respace('한솔테크매출300만원적어줘', names), respace('3시에한빛푸드통화넣어줘', names), respace('내일오후3시미팅일정에넣어줘', names), respace('오늘할일다끝냈어', names)],
  )
}

// ---------- D-852 시킨 말 뒤에 붙인 주제 ----------
{
  const T = '2026-12-09'
  const tp = (q: string) => {
    const p = planCommand(q, { today: T, clients: [] })
    return p?.kind === 'content' && p.cmd.kind === 'make' ? `${p.cmd.topic}|${p.cmd.hot ? 'hot' : ''}` : `(${p?.kind ?? 'null'})`
  }
  const table: [string, string][] = [
    // 전에는 시킨 말까지 주제로 읽거나('릴스 대본 써 줘 정책자금') 주제를 못 읽어 이번 주 뜨는 주제로 뽑았다
    ['릴스 대본 써 줘 정책자금 주제로', '정책자금|'], ['콘텐츠 뽑아 줘 정책자금 관련으로', '정책자금|'], ['스레드 글 하나 써 줘 고용지원금으로', '고용지원금|'], ['릴스 써 줘 주제는 퇴직금 절세야', '퇴직금 절세|'],
    ['인스타 글 써 줘 우리 회사 소개', '우리 회사 소개|'], ['블로그 글 써 줘 정책자금 받는 법', '정책자금 받는 법|'],
    // 주제가 아닌 뒷말 — 재촉 · 부탁 · 개수 · 잘 터지는 것
    ['릴스 대본 써 줘 빨리', '|hot'], ['블로그 글 써 줘 부탁해', '|hot'], ['스레드 글 써 줘 고마워', '|hot'], ['릴스 대본 써 줘 하나만', '|hot'], ['콘텐츠 3개 뽑아 줘 제일 잘 터지는 걸로', '|hot'], ['콘텐츠 뽑아 줘 오늘', '|hot'],
    // 있던 것 그대로
    ['정책자금 주제로 릴스 대본 써 줘', '정책자금|'], ['블로그 글 써 줘 주제는 정책자금', '정책자금|'], ['퇴직금 절세 릴스 대본 써 줘', '퇴직금 절세|'], ['릴스 대본 써 줘', '|hot'],
  ]
  const bad = table.filter(([q, w]) => tp(q) !== w).map(([q, w]) => `${q} → ${tp(q)}(바라는 것 ${w})`)
  check(`D-852 시킨 말 뒤에 붙인 주제 ${table.length}가지 — '릴스 대본 써 줘 정책자금 주제로' 의 주제는 '정책자금'(전에는 '릴스 대본 써 줘 정책자금') · '… 써 줘 고용지원금으로 · … 써 줘 우리 회사 소개' 도 주제로(전에는 말한 주제가 사라지고 이번 주 뜨는 주제) · 재촉 · 부탁 · 개수는 주제가 아님`, bad.length === 0, bad)
}

// ---------- D-853 채팅체 · 반말 · 바라는 말끝 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const kindOf = (q: string) => planCommand(q, { today: T, clients: cs })?.kind ?? 'null'
  const bases = ['오늘 일정 알려 줘', '내일 오후 3시 미팅 일정에 넣어 줘', '세무사 통화 내일로 미뤄 줘', '한솔테크 전화번호 알려 줘', '택시비 2만 원 적어 줘', '한솔테크 메모해 줘 대표님 부재중이라고 적어 줘', '이번 달 매출 알려 줘', '콘텐츠 3개 뽑아 줘', '글자 크게 해 줘', '세무사 통화 중요 표시해 줘']
  const ends = ['줘여', '줘용', '주삼', '주셈', '주세용', '주세여', '주겠니', '줬으면 해', '줬으면 좋겠어', '주길 바라', '주기 바랍니다', '주라고', '달라고', '줄 수 있어?', '줄래?', '주실래요?', '줘ㅎㅎ', '줘ㅠㅠ', '줘~', '줘!!', '줘^^', '주세요~', '줘 고마워', '줘 감사합니다', ' 죠']
  const bad: string[] = []
  for (const b of bases) for (const e of ends) { const v = b.replace(/\s?줘$/, e.startsWith(' ') ? e : ` ${e}`).replace(/\s+/g, ' '); if (kindOf(v) !== kindOf(b) || kindOf(b) === 'null') bad.push(`${v} → ${kindOf(v)}(${kindOf(b)})`) }
  // 그대로 두는 것 — 진짜 물음 · '~죠'(맞죠 · 하죠) · 스스로 하는 말('줘야지')
  // 묻는 말 · 말한 것의 채팅체 말끝 — '뭔데 · 머야 · 얼만데 · 있냐 · 있슴? · 있는지 알려 줘 · 했슴 · 했당 · 했어여'
  const askPairs: [string, string][] = [
    ['오늘 일정 뭔데', '오늘 일정 뭐야'], ['오늘 일정 머야', '오늘 일정 뭐야'], ['이번 달 매출 얼만데', '이번 달 매출 얼마야'], ['한솔테크 전화번호 뭔데', '한솔테크 전화번호 뭐야'],
    ['내일 일정 있냐', '내일 일정 있어'], ['내일 일정 있슴?', '내일 일정 있어'], ['내일 일정 있어여', '내일 일정 있어'], ['내일 일정 있는지 알려 줘', '내일 일정 있어'], ['내일 일정 있어??', '내일 일정 있어'],
    ['택시비 2만 원 썼슴', '택시비 2만 원 썼어'], ['택시비 2만 원 썼당', '택시비 2만 원 썼어'], ['택시비 2만 원 썼어여', '택시비 2만 원 썼어'], ['강의료 50만 원 받았어용', '강의료 50만 원 받았어'],
  ]
  for (const [v, b] of askPairs) if (kindOf(v) !== kindOf(b) || kindOf(b) === 'null') bad.push(`${v} → ${kindOf(v)}(${b} 는 ${kindOf(b)})`)
  const keep = [['세무사 통화 끝났죠', 'null'], ['이거 맞죠', 'null'], ['세무사 통화 미뤄도 돼?', 'null'], ['뭘 도와줄 수 있어?', kindOf('뭘 도와줄 수 있어?')], ['세무사 통화 끝났지', 'null'], ['다음 계획의 마감일을 조금 미룰 수 있을까요?', 'null']] as const
  const keepBad = keep.filter(([q, w]) => kindOf(q) !== w).map(([q, w]) => `${q} → ${kindOf(q)}(바라는 것 ${w})`)
  check(`D-853 채팅체 · 반말 · 바라는 말끝 ${bases.length}문장 × ${ends.length}가지 — '줘여 · 주삼 · 주셈 · 주세용 · 주겠니 · 줬으면 해 · 주길 바라 · 달라고 · 줄 수 있어? · 줘ㅎㅎ · 줘~ · 줘 고마워 · 죠' 도 '줘' 와 같게(전에는 대부분 못 알아들음) · 진짜 물음('끝났죠 · 미뤄도 돼?')은 그대로`, bad.length === 0 && keepBad.length === 0, [bad.slice(0, 12), keepBad])
}

// ---------- D-854 업체에 대해 묻는 말 넓히기 ----------
{
  const T = '2026-12-09'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const rd = (q: string) => {
    const p = planCommand(q, { today: T, clients: cs })
    return p?.kind === 'client' && p.ask.kind === 'info' ? `info:${p.ask.fields.join(',')}` : p?.kind === 'client' ? `client:${p.ask.kind}` : (p?.kind ?? 'null')
  }
  const ALL = 'info:person,phone,next,docs,money'
  const LEFT = 'info:next,docs,money'
  const table: [string, string][] = [
    // 한눈에 — '상황 · 진행 상황 · 근황 · 어떻게 돼 가 · 어디까지 했지'(전에는 규칙 답 없음)
    ['한솔테크 상황 알려 줘', ALL], ['한솔테크 진행 상황', ALL], ['한솔테크 요즘 어떻게 돼 가', ALL], ['한솔테크 어디까지 했지', ALL], ['한솔테크 어때', ALL], ['한솔테크 현황', ALL],
    // 남은 것 — 다음 할 일 · 남은 서류 · 받을 돈
    ['한솔테크 뭐 해야 돼', LEFT], ['한솔테크 다음에 뭐 해야 해', LEFT], ['한솔테크 지금 뭐 하면 돼', LEFT], ['한솔테크 뭐부터 해야 해', LEFT], ['한솔테크 뭐 남았어', LEFT], ['한솔테크 남은 일 뭐야', LEFT],
    // 무엇을 제안할지는 판정 한 장 그대로 · 모듈을 말하면 대화가
    ['한솔테크 뭐부터 제안해?', 'client:verdict'],
    // 묻는 말 — '계약했어?' 는 영업 단계(말한 '계약했어' 는 계약 완료 창) · '얼마 받기로 했지' 는 받을 돈 · '연락한 지 얼마나 됐어 · 지난번에 뭐라고 했지' 는 기록
    ['한솔테크 계약했어?', 'info:stage'], ['한솔테크 계약한 업체야?', 'info:stage'], ['한솔테크 얼마 받기로 했지', 'info:money'], ['한솔테크 연락한 지 얼마나 됐어', 'history'], ['한솔테크 지난번에 뭐라고 했지', 'history'],
    // 들은 말 · 정한 일은 물음이 아니다(그대로)
    ['한솔테크 다음 주에 계약하기로 했어', 'null'], ['한솔테크 잔금 다음 주에 준대', 'null'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  const said = planCommand('한솔테크 계약했어', { today: T, clients: cs })
  check(`D-854 업체에 대해 묻는 말 ${table.length}가지 — '○○ 상황 알려 줘 · 어떻게 돼 가' 는 한눈에 · '뭐 해야 돼 · 뭐 남았어' 는 남은 것(다음 할 일 · 서류 · 받을 돈) · '계약했어?' 는 영업 단계(말한 '계약했어' 는 그대로 계약 완료 창) · '얼마 받기로 했지' 는 받을 돈 · 들은 말은 그대로 대화로`, bad.length === 0 && said?.kind !== 'client', [bad, said?.kind])
}

// ---------- D-855 일정 묻는 말 넓히기 ----------
{
  const T = '2026-12-09' // 수요일
  const rd = (q: string) => {
    const p = planCommand(q, { today: T, clients: [] })
    return p?.kind === 'schedule' ? `${p.query.from}~${p.query.to}${p.query.lateOnly ? ':late' : ''}` : (p?.kind ?? 'null')
  }
  const TODAY = '2026-12-09~2026-12-09'
  const table: [string, string][] = [
    ['이따 뭐 있어', TODAY], ['3시에 뭐 있어', TODAY], ['오늘 뭐 해야 돼', TODAY], ['오늘 뭐 해야 하지', TODAY], ['할 일 얼마나 남았어', TODAY], ['오늘 바빠?', TODAY], ['오늘 한가해?', TODAY],
    ['이번 주 뭐 있어', '2026-12-09~2026-12-13'], ['이번 주 바빠?', '2026-12-09~2026-12-13'], ['다음 주에 뭐 있지', '2026-12-14~2026-12-20'], ['금요일 비어?', '2026-12-11~2026-12-11'], ['내일 한가해?', '2026-12-10~2026-12-10'],
    ['빠뜨린 거 있어', `${TODAY}:late`], ['놓친 거 있어', `${TODAY}:late`], ['급한 거 뭐야', 'brief'], ['제일 급한 게 뭐야', 'brief'],
    // 그대로 — 순서를 묻는 말은 대화가 · 오늘 뭐 있어는 브리핑 · 기한 목록은 다른 길잡이
    ['오늘 뭐부터 하지', 'null'], ['오늘 뭐부터 해야 돼', 'null'], ['오늘 뭐 있어', 'brief'], ['내일 뭐 해야 돼', '2026-12-10~2026-12-10'], ['놓치면 끝나는 기한 뭐 있어', 'list'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-855 일정 묻는 말 ${table.length}가지 — '이따 뭐 있어 · 3시에 뭐 있어 · 오늘 뭐 해야 돼'(오늘) · '이번 주 뭐 있어 · 이번 주 바빠?'(그 주) · '금요일 비어? · 내일 한가해?'(그날) · '빠뜨린 거 있어'(밀린 일) · '급한 거 뭐야'(오늘 브리핑) — 전에는 규칙 답 없음 · 순서를 묻는 '뭐부터' 는 그대로 대화로`, bad.length === 0, bad)
}

// ---------- D-856 마케팅 말 빈칸 ----------
{
  const T = '2026-12-09'
  const rd = (q: string) => {
    const p = planCommand(q, { today: T, clients: [] })
    return p?.kind === 'content' && p.cmd.kind === 'make' ? `make:${p.cmd.topic}|${p.cmd.hot ? 'hot' : ''}` : p?.kind === 'open' ? `open:${p.path}` : (p?.kind ?? 'null')
  }
  const table: [string, string][] = [
    ['요즘 뭐가 뜨고 있어', 'open:/marketing/youtube'], ['요즘 유행하는 주제 알려 줘', 'open:/marketing/youtube'], ['이번 주 뜨는 주제 뭐야', 'open:/marketing/youtube'],
    // 기간 말은 주제가 아니다(전에는 주제가 '한 달')
    ['한 달 콘텐츠 계획 짜 줘', 'make:|hot'], ['이번 주 콘텐츠 계획 짜 줘', 'make:|hot'],
    // 그대로
    ['오늘 뭐 올리지', 'make:|hot'], ['정책자금으로 글 써 줘', 'make:정책자금|'], ['퇴직금 절세 릴스 대본 써 줘', 'make:퇴직금 절세|'],
  ]
  const bad = table.filter(([q, w]) => rd(q) !== w).map(([q, w]) => `${q} → ${rd(q)}(바라는 것 ${w})`)
  check(`D-856 마케팅 말 ${table.length}가지 — '요즘 뭐가 뜨고 있어 · 요즘 유행하는 주제 알려 줘' → 이번 주 뜨는 주제 화면(전에는 규칙 답 없음) · '한 달 콘텐츠 계획 짜 줘' 의 '한 달' 은 주제가 아님`, bad.length === 0, bad)
}

// ---------- D-885 서류 · 인증으로 묻는 말 — 유효기간 · 만료 · 그 서류를 받은/없는 업체 · 서류 다 받은 업체 · 보유 인증 ----------
{
  const { planCommand } = await import('../command/router')
  const { runListAsk } = await import('../command/listRun')
  const { docListAsk, certListAsk } = await import('../command/listCommand')
  const { clientAsk, clientInfoResult } = await import('../command/clientCommand')
  const { withDocument } = await import('../clientOpsService')
  const D = '2026-12-10'
  const names = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ctx = { today: D, clients: names }
  const rd = (q: string) => {
    const x = planCommand(q, ctx)
    if (!x) return 'null'
    if (x.kind === 'list') return x.ask.doc ? `docq:${x.ask.doc.q}:${x.ask.doc.word ?? ''}` : x.ask.cert ? `cert:${x.ask.cert.certs.join('+')}:${x.ask.cert.have ? 'have' : 'lack'}` : `list:${x.ask.key}`
    if (x.kind === 'client') return x.ask.kind === 'info' ? `info:${x.ask.fields.join('+')}` : x.ask.kind
    return x.kind
  }
  const table: [string, string][] = [
    // 업체 한 곳 — 전에는 규칙 답 없음(유효기간 · 인증) · 서류 한 줄에 물은 서류가 안 나옴
    ['한솔테크 벤처확인서 언제 만료돼', 'info:docexp'],
    ['한솔테크 벤처기업확인서 유효기간 언제까지야', 'info:docexp'],
    ['한솔테크 납세증명서 유효기간 얼마나 남았어', 'info:docexp'],
    ['한솔테크 서류 중에 만료된 거 있어', 'info:docexp'],
    ['한솔테크 만료되는 서류 뭐 있어', 'info:docexp'],
    ['한솔테크 사업자등록증 있어', 'info:docs'],
    ['한솔테크 재무제표 받았어?', 'info:docs'],
    ['한솔테크 벤처 인증 있어?', 'info:certs'],
    ['한솔테크 연구소 있어?', 'info:certs'],
    ['한솔테크 이노비즈 인증 받았어?', 'info:certs'],
    ['한솔테크 인증 뭐 있어', 'info:certs'],
    // 여러 업체 — 전에는 규칙 답 없음 · '다가오는 마감'(14일 안 · 지난 서류는 빠짐)
    ['유효기간 지난 서류 있는 업체 어디야', 'docq:expired:'],
    ['서류 만료된 업체 어디야', 'docq:expired:'],
    ['곧 만료되는 서류 뭐 있어', 'docq:soon:'],
    ['만료 임박한 서류 있어?', 'docq:soon:'],
    ['이번 달 만료되는 서류 뭐 있어', 'docq:month:'],
    ['다음 달 만료되는 서류 있는 업체', 'docq:nextMonth:'],
    ['벤처 인증 만료되는 업체 어디야', 'docq:soon:벤처'],
    ['납세증명서 다시 받아야 하는 업체 어디야', 'docq:renew:납세증명서'],
    ['서류 다 받은 업체 어디야', 'docq:allIn:'],
    ['서류 다 들어온 업체 몇 곳이야', 'docq:allIn:'],
    ['사업자등록증 없는 업체 어디야', 'docq:lack:사업자등록증'],
    ['재무제표 안 받은 업체 어디야', 'docq:lack:재무제표'],
    ['재무제표 받은 업체 몇 곳이야', 'docq:have:재무제표'],
    ['주주명부 없는 업체 어디야', 'docq:lack:주주명부'],
    ['벤처 인증 있는 업체 어디야', 'cert:venture:have'],
    ['벤처기업 몇 곳이야', 'cert:venture:have'],
    ['연구소 있는 업체 어디야', 'cert:lab:have'],
    ['기업부설연구소 있는 업체 몇 곳이야', 'cert:lab:have'],
    ['이노비즈 인증 받은 업체 어디야', 'cert:innobiz:have'],
    ['메인비즈 있는 업체 알려 줘', 'cert:mainbiz:have'],
    ['인증 하나도 없는 업체 어디야', 'cert::lack'],
    ['벤처 인증 없는 업체 어디야', 'cert:venture:lack'],
  ]
  const off = table.filter(([q, want]) => rd(q) !== want)
  check(`D-885 서류 · 인증으로 묻는 말 ${table.length}문장 — 그 서류의 유효기간 · 받았는지 · 보유 인증(업체 한 곳) · 만료 · 그 서류를 받은/없는 · 다 받은 · 인증 있는/없는 업체(여럿)`, off.length === 0, off.map(([q, want]) => `${q} → ${rd(q)} (≠ ${want})`))
  // 그대로인 말 — 될 곳(모듈 목록) · 계약 만료(챙길 고객) · 다가오는 마감 · 서류 덜 받은 업체 · 발급처 · 방법 · 옮겨 적은 줄 · 조건 없는 고객 수
  const kept: [string, string][] = [
    ['연구소 되는 업체 어디야', 'list:module'],
    ['벤처 인증 받을 수 있는 업체 어디야', 'null'],
    ['계약 만료되는 업체 어디야', 'list:care'],
    ['놓치면 끝나는 기한 뭐 있어', 'list:deadline'],
    ['이번 주 마감 뭐 있어', 'list:deadline'],
    ['서류 덜 받은 업체 어디야', 'list:docs'],
    ['서류 안 받은 업체 어디야', 'list:docs'],
    ['우리 고객 몇 곳이야', 'list:count'],
    ['한솔테크 연구소 만들 수 있어?', 'verdict'],
    ['한솔테크 벤처 돼?', 'null'],
    ['한솔테크 계약 언제 만료돼', 'info:contract'],
    ['한솔테크 서류 뭐 남았어', 'info:docs'],
  ]
  const moved = kept.filter(([q, want]) => rd(q) !== want)
  const notAsk = ['유효기간 : 2026-12-31', '한솔테크 벤처기업확인서 유효기간 2029-12-09 로 적어 줘', '사업자등록증은 어디서 떼', '납세증명서 어떻게 발급받아', '벤처 인증 어떻게 받아', '한솔테크 특허 있어?', '특허 있는 업체 어디야'].filter((q) => /^(info:(docexp|certs)|docq|cert)/.test(rd(q)))
  check(`D-885 그대로인 말 ${kept.length}문장 · 받지 않는 말 — 될 곳은 모듈 목록 · 계약 만료는 계약 · 마감은 다가오는 마감 · 옮겨 적은 줄 · 발급처 · 방법 · 특허(적는 칸이 없다)는 받지 않는다`, moved.length === 0 && notAsk.length === 0, { moved: moved.map(([q, want]) => `${q} → ${rd(q)} (≠ ${want})`), notAsk })
  // 한 장 — 서류함 · 달력과 같은 계산(서류에 찍힌 끝 날 · 발급일 + 유효 개월) · 보유 인증은 지원사업 맞추기와 같은 함수
  const custom = (id: string, label: string, validMonths: number | null = null) => ({ id, key: `customdoc_${id}`, label, validMonths, sensitive: false })
  let a = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', status: 'active', customDocuments: [custom('v', '벤처기업확인서'), custom('t', '납세증명서', 1)], customFields: [{ id: 'f1', label: '벤처기업', value: '확인일 2026-12-10 · 2029-12-09까지' }], services: { policyFund: { status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null } } } as never)
  a = withDocument(a, 'customdoc_v', { received: true, issuedAt: '2026-12-10', validUntil: '2029-12-09', fileName: '벤처기업확인서_261210.pdf' })
  a = withDocument(a, 'customdoc_t', { received: true, issuedAt: '2026-10-20', fileName: '납세증명서.pdf' })
  a = withDocument(a, 'businessRegistration', { received: true, issuedAt: '2026-12-01', fileName: '사업자등록증.pdf' })
  let b = normalizeClientOps({ id: 'c2', companyName: '다움에너지', status: 'active', customDocuments: [custom('t', '납세증명서', 1)], factValues: { certifications: '이노비즈', researchLab: '기업부설연구소' } } as never)
  b = withDocument(b, 'customdoc_t', { received: true, issuedAt: '2026-11-25', fileName: '납세.pdf' })
  const c = normalizeClientOps({ id: 'c3', companyName: '선한식품', status: 'active' } as never)
  const info = (q: string) => clientInfoResult(clientAsk(q, [{ id: 'c1', companyName: '한솔테크(주)' }]) as never, a, D)
  const v1 = info('한솔테크 벤처확인서 언제 만료돼')
  const v2 = info('한솔테크 납세증명서 유효기간 얼마나 남았어')
  const v3 = info('한솔테크 만료된 서류 있어')
  const v4 = info('한솔테크 사업자등록증 있어')
  const v5 = info('한솔테크 재무제표 받았어?')
  const c1 = info('한솔테크 벤처 인증 있어?')
  const c2 = info('한솔테크 이노비즈 인증 받았어?')
  check(
    "D-885 업체 한 장 — 벤처기업확인서 '2029-12-09까지 · n일 남음' · 납세증명서(발급 + 1개월)는 지남 · 만료된 서류만 굵게 · '사업자등록증 받았어요 · 발급일' · 안 받은 서류는 '아직 받지 않았어요' · 벤처 '있어요 · …까지' · 이노비즈 '적혀 있지 않아요'",
    v1.rows[0]?.label === '벤처기업확인서' && /^2029-12-09까지 · \d+일 남음$/.test(v1.rows[0]?.value ?? '') && /벤처기업확인서 2029-12-09까지/.test(v1.title) &&
      v2.rows[0]?.label === '납세증명서' && /^2026-11-20까지 · 20일 지남$/.test(v2.rows[0]?.value ?? '') &&
      /만료된 서류 1개/.test(v3.title) && v3.rows.some((r) => r.label === '납세증명서' && r.strong) &&
      v4.rows[0]?.label === '사업자등록증' && /^받았어요 · 2026-12-01 발급/.test(v4.rows[0]?.value ?? '') && v5.rows[0]?.value === '아직 받지 않았어요' &&
      c1.rows[0]?.label === '벤처기업' && c1.rows[0]?.value === '있어요 · 2029-12-09까지' && /적혀 있지 않아요/.test(c2.rows[0]?.value ?? '') && v1.aiText === '' && c1.aiText === '',
    { v1: [v1.title, v1.rows], v2: v2.rows, v3: [v3.title, v3.rows], v4: v4.rows, v5: v5.rows, c1: c1.rows, c2: c2.rows },
  )
  {
    // D-996 벤처인증 업무를 끝냈는데 확인서가 아직 없으면 — '없음' 만 말하지 않고 확인서를 넣으라고
    const vd = normalizeClientOps({ id: 'c4', companyName: '새벽정밀', status: 'active', factValues: { certifications: '이노비즈' }, services: { venture: { status: 'done', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: '2026-11-02T03:00:00.000Z', waitingSince: null } } } as never)
    const ask = (q: string) => clientInfoResult(clientAsk(q, [{ id: 'c4', companyName: '새벽정밀' }]) as never, vd, D)
    const r1 = ask('새벽정밀 벤처 인증 있어?')
    const r2 = ask('새벽정밀 이노비즈 인증 있어?')
    check("D-996 벤처 업무를 끝낸 업체 '벤처 인증 있어?' → 적혀 있지 않아요 + '벤처인증 업무는 11/2에 끝냈어요 — 받은 확인서를 서류함에 …' · 이노비즈를 물으면 그 줄 없음",
      /적혀 있지 않아요/.test(r1.rows[0]?.value ?? '') && (r1.notes ?? []).some((n: string) => n.startsWith('벤처인증 업무는 11/2에 끝냈어요')) && !(r2.notes ?? []).some((n: string) => n.includes('벤처인증 업무')),
      { r1: [r1.rows, r1.notes], r2: r2.notes })
    // 예전 확인서가 끝난 뒤 다시 한 업무 → '다시 받아야' 가 아니라 '그 뒤 다시 한 업무의 새 확인서를 기다려요'(기업인증 판정과 같은 규칙)
    const re = normalizeClientOps({ id: 'c5', companyName: '다시벤처', status: 'active', customFields: [{ id: 'f9', label: '벤처기업', value: '확인일 2022-01-11 · 2025-01-10까지' }], services: { venture: { status: 'done', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: '2026-11-02T03:00:00.000Z', waitingSince: null } } } as never)
    const r3 = clientInfoResult(clientAsk('다시벤처 벤처 인증 있어?', [{ id: 'c5', companyName: '다시벤처' }]) as never, re, D)
    check("D-996 예전 확인서가 끝난 뒤 다시 한 벤처 업무 — 줄 '만료됐어요 — 그 뒤 다시 한 업무의 새 확인서를 기다려요' · '다시 받아야' 0 · 한 줄 '받은 새 확인서를'",
      r3.rows[0]?.value === '만료됐어요 — 그 뒤 다시 한 업무의 새 확인서를 기다려요' && (r3.notes ?? []).some((n: string) => n.includes('받은 새 확인서를')), [r3.rows, r3.notes])
  }
  // 이어 묻기 — 같은 갈래 낱말만 바꿔 끼운다(업체는 있던 이어받기 그대로)
  const { followUp } = await import('../command/followUp')
  const fu = (q0: string, q1: string) => followUp(q1, { q: q0, at: 1_000 }, 2_000, ctx)?.text ?? ''
  const fus: [string, string, string][] = [
    ['벤처 인증 있는 업체 어디야', '연구소는?', '연구소 인증 있는 업체 어디야'],
    ['벤처 인증 있는 업체 어디야', '이노비즈는?', '이노비즈 인증 있는 업체 어디야'],
    ['재무제표 안 받은 업체 어디야', '사업자등록증은?', '사업자등록증 안 받은 업체 어디야'],
    ['곧 만료되는 서류 뭐 있어', '다음 달은?', '다음 달 만료되는 서류 뭐 있어'],
    ['곧 만료되는 서류 뭐 있어', '지난 건?', '유효기간 지난 서류 있는 업체 어디야'],
    ['한솔테크 벤처 인증 있어?', '다움에너지는?', '다움에너지 벤처 인증 있어?'],
    ['한솔테크 벤처확인서 언제 만료돼', '다움에너지는?', '다움에너지 벤처확인서 언제 만료돼'],
  ]
  const fuOff = fus.filter(([q0, q1, want]) => fu(q0, q1) !== want)
  check(`D-885 이어 묻기 ${fus.length}쌍 — '벤처 인증 있는 업체' ▶ '연구소는?' · '재무제표 안 받은 업체' ▶ '사업자등록증은?' · '곧 만료되는 서류' ▶ '다음 달은? · 지난 건?' · 업체만 바꿔 묻기`, fuOff.length === 0, fuOff.map(([q0, q1, want]) => `${q0} ▶ ${q1} ⇒ ${fu(q0, q1)} (≠ ${want})`))
  const all = [a, b, c]
  const runD = (q: string) => runListAsk(docListAsk(q)!, all, D)
  const runC = (q: string) => runListAsk(certListAsk(q)!, all, D)
  const gone = runD('유효기간 지난 서류 있는 업체 어디야')
  const soon = runD('곧 만료되는 서류 뭐 있어')
  const renew = runD('납세증명서 다시 받아야 하는 업체 어디야')
  const month = runD('이번 달 만료되는 서류 뭐 있어')
  const lack = runD('사업자등록증 없는 업체 어디야')
  const have = runD('납세증명서 받은 업체 몇 곳이야')
  const allIn = runD('서류 다 받은 업체 어디야')
  const ven = runC('벤처 인증 있는 업체 어디야')
  const lab = runC('연구소 있는 업체 어디야')
  const noCert = runC('인증 하나도 없는 업체 어디야')
  check(
    "D-885 여러 업체 한 장 — 지난 서류 1건(한솔테크 납세증명서 · 20일 지남) · 곧 만료 1건(다움에너지 납세증명서 · 15일 남음) · 다시 받아야 2건 · 이번 달 1건 · 사업자등록증 없는 2곳 · 납세증명서 받은 2곳 · 벤처 1곳 · 연구소 1곳 · 인증을 안 적은 업체는 '못 본 업체' 로 따로",
    gone.title === '유효기간이 지난 서류 1건 · 업체 1곳' && gone.rows[0]?.label === '한솔테크(주) · 납세증명서' && gone.rows[0]?.value === '2026-11-20까지 · 20일 지남' &&
      soon.title === '곧 만료되는 서류 1건 · 업체 1곳' && soon.rows[0]?.label === '다움에너지 · 납세증명서' && soon.rows[0]?.value === '2026-12-25까지 · 15일 남음' &&
      renew.title === '다시 받아야 하는 납세증명서 2건 · 업체 2곳' && month.title === '이번 달 만료되는 서류 1건 · 업체 1곳' &&
      lack.title === '사업자등록증 없는 업체 2곳(모두 3곳 가운데)' && lack.rows.map((r) => r.label).join() === '다움에너지,선한식품' && have.title === '납세증명서 받은 업체 2곳(모두 3곳 가운데)' &&
      ven.title === '벤처기업 있는 업체 1곳(모두 3곳 가운데)' && ven.rows[0]?.label === '한솔테크(주)' && lab.rows[0]?.label === '다움에너지' &&
      noCert.rows.length === 0 && (noCert.notes ?? []).some((n) => /못 본 업체 1곳/.test(n)) && /서류를 다 받은 업체/.test(allIn.title),
    { gone: [gone.title, gone.rows], soon: [soon.title, soon.rows], renew: renew.title, month: month.title, lack: [lack.title, lack.rows], have: have.title, ven: [ven.title, ven.rows], lab: lab.rows, noCert: [noCert.title, noCert.notes], allIn: [allIn.title, allIn.rows] },
  )
}

// ---------- D-886 중요 표시한 할 일만 묻기 — '중요한 할 일 뭐 있어 · 표시해 둔 일 · 빨간색 표시한 할 일 · 이번 주 중요한 일' ----------
{
  const { planCommand } = await import('../command/router')
  const { scheduleAnswer, scheduleQuery } = await import('../command/scheduleCommand')
  const D = '2026-12-10'
  const ctx = { today: D, clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }] }
  const rd = (q: string) => {
    const x = planCommand(q, ctx)
    if (!x) return 'null'
    if (x.kind === 'schedule') return `schedule:${x.query.mark ?? '-'}${x.query.dated ? ':dated' : ''}${x.query.clientId ? ':client' : ''}${x.query.word ? `:word=${x.query.word}` : ''}${x.query.lateOnly ? ':late' : ''}`
    return x.kind === 'todo-edit' ? `todo-edit:${x.cmd.action}` : x.kind
  }
  const table: [string, string][] = [
    // 전에는 표시를 버리고 오늘 일정 전체(4) · 규칙 답 없음(6)
    ['중요한 할 일 뭐 있어', 'schedule:any'], ['중요 표시한 일 뭐 있어', 'schedule:any'], ['중요 표시한 할 일 보여 줘', 'schedule:any'], ['표시해 둔 일 뭐 있어', 'schedule:any'],
    ['빨간 표시한 일 뭐 있어', 'schedule:red'], ['빨간색 할 일 뭐야', 'schedule:red'], ['파란색 표시한 할 일 뭐 있어', 'schedule:blue'], ['초록색 표시한 일정 알려 줘', 'schedule:green'],
    ['이번 주 중요한 할 일 뭐야', 'schedule:any:dated'], ['오늘 중요 표시한 일 뭐 있어', 'schedule:any:dated'], ['중요한 일 몇 개 남았어', 'schedule:any'], ['한솔테크 중요한 할 일 뭐 있어', 'schedule:any:client'],
  ]
  const kept: [string, string][] = [
    // 판단을 묻는 말 · 표시를 다는 말 · 있던 일정 물음은 그대로
    ['뭐가 제일 중요해', 'null'], ['중요한 일부터 정해 줘', 'null'], ['제일 중요한 일 뭐야', 'null'], ['중요한 고객 누구야', 'null'], ['중요한 거 뭐야', 'null'],
    // 무엇이 중요한지 묻는 말일 수 있는 것은 대화로('할 일 · 일정' 이라고 하지 않았고 표시 · 색 · 개수도 말하지 않았다)
    ['중요한 일 뭐야', 'null'], ['오늘 중요한 일 뭐 있어', 'null'], ['이번 주 중요한 일 뭐야', 'null'],
    ['한솔테크 미팅 중요 표시해 줘', 'todo-edit:mark'], ['세무사 통화 빨간색으로 표시해 줘', 'todo-edit:mark'], ['빨간색 테마로 바꿔 줘', 'setting'],
    ['오늘 일정 뭐 있어', 'schedule:-'], ['세무사 일정 뭐 있어', 'schedule:-:word=세무사'], ['밀린 일 뭐야', 'schedule:-:late'],
  ]
  const off = [...table, ...kept].filter(([q, want]) => rd(q) !== want)
  check(`D-886 중요 표시한 할 일 묻기 ${table.length}문장 · 그대로인 말 ${kept.length}문장 — 표시(색)로 거른 한 장(전에는 오늘 일정 전체) · 무엇이 중요한지 판단을 묻는 말 · 표시를 다는 말은 그대로`, off.length === 0, off.map(([q, want]) => `${q} → ${rd(q)} (≠ ${want})`))
  const todo = (id: string, content: string, dueDate: string | null, extra: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, ownerId: null, entryDate: '2026-12-01', entryType: 'follow_up', content, clientId: null, dueDate, completed: false, completedAt: null, pinned: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...extra } as JournalEntry)
  const entries = [todo('a', '세무사 통화', '2026-12-08'), todo('b', '한솔테크 제안서 보내기', '2026-12-12', { clientId: 'cli_hansol' }), todo('c', '은행 서류 챙기기', null), todo('d', '끝낸 일', '2026-12-09', { completed: true }), todo('e', '표시 없는 일', '2026-12-10')]
  const marks = { a: { color: 'red' }, b: { color: 'blue' }, c: { color: 'red' }, d: { color: 'red' } }
  const run = (q: string) => scheduleAnswer(scheduleQuery(q, D)!, entries, ctx.clients, D, marks)
  const any = run('중요한 할 일 뭐 있어')
  const red = run('빨간색 표시한 일 뭐 있어')
  const week = run('이번 주 중요한 할 일 뭐야')
  const none = scheduleAnswer(scheduleQuery('중요한 할 일 뭐 있어', D)!, entries, ctx.clients, D, {})
  check(
    "D-886 한 장 — 표시를 단 남은 할 일만(늦은 것 먼저 · 기한 없는 것은 뒤 · 끝낸 것 · 표시 없는 것은 뺌) · 색을 말하면 그 색만 · 때를 말하면 그 기간만 · 없으면 표시하는 법과 '오늘 뭐부터 하면 좋을까' · AI 에는 안 넘김",
    any.title === '중요 표시한 할 일 3개 · 늦은 것 1개' && any.rows.map((r) => r.value).join('|') === '세무사 통화|한솔테크 제안서 보내기 · 한솔테크(주)|은행 서류 챙기기' && any.rows[0]?.label === '늦음 · 12/8 · 빨강' && any.rows[0]?.strong === true &&
      red.title === '빨강 표시한 할 일 2개 · 늦은 것 1개' && week.title === '이번 주 중요 표시한 할 일 1개' && week.rows[0]?.value === '한솔테크 제안서 보내기 · 한솔테크(주)' &&
      none.title === '중요 표시한 할 일이 없어요' && (none.says ?? []).includes('오늘 뭐부터 하면 좋을까') && any.aiText === '',
    { any: [any.title, any.rows], red: red.title, week: [week.title, week.rows], none: [none.title, none.says] },
  )
}

// ---------- D-887 받은 날로 서류 묻기 — '이번 주에 받은 서류 뭐야 · 어제 받은 서류 · 최근에 올린 서류 · ○○ 마지막으로 받은 서류' ----------
{
  const { planCommand } = await import('../command/router')
  const { runListAsk } = await import('../command/listRun')
  const { docListAsk } = await import('../command/listCommand')
  const { clientAsk, clientInfoResult } = await import('../command/clientCommand')
  const prevTz = process.env.TZ
  process.env.TZ = 'Asia/Seoul'
  const D = '2026-12-10'
  const ctx = { today: D, clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }] }
  const rd = (q: string) => {
    const x = planCommand(q, ctx)
    if (!x) return 'null'
    if (x.kind === 'list') return x.ask.doc ? `docq:${x.ask.doc.q}:${x.ask.doc.span ?? ''}` : `list:${x.ask.key}`
    if (x.kind === 'inbox') return `inbox:${x.ask.what}`
    if (x.kind === 'client') return x.ask.kind === 'info' ? `info:${x.ask.fields.join('+')}` : x.ask.kind
    return x.kind
  }
  const table: [string, string][] = [
    // 전에는 '고객이 올린 서류'(넣기 전 대기 목록)로 답함(4) · 규칙 답 없음(1)
    ['이번 주에 받은 서류 뭐야', 'docq:recent:week'], ['어제 받은 서류 뭐야', 'docq:recent:yesterday'], ['오늘 받은 서류 뭐 있어', 'docq:recent:today'], ['이번 달 받은 서류 몇 개야', 'docq:recent:month'],
    ['최근에 올린 서류 뭐야', 'docq:recent:recent'], ['지난주에 받은 서류 알려 줘', 'docq:recent:lastWeek'], ['지난달 받은 서류 보여 줘', 'docq:recent:lastMonth'],
    ['한솔테크 최근에 받은 서류 뭐야', 'info:docs'], ['한솔테크 마지막으로 받은 서류 뭐야', 'info:docs'],
    // 때를 말하지 않은 말 · 고객이 올린 것 · 넣어 달라는 말은 그대로
    ['받은 서류 뭐 있어', 'inbox:uploads'], ['고객이 올린 서류 뭐 있어', 'inbox:uploads'], ['올라온 서류 있어?', 'inbox:uploads'], ['오늘 올라온 서류 있어?', 'inbox:uploads'],
  ]
  const off = table.filter(([q, want]) => rd(q) !== want)
  check(`D-887 받은 날로 서류 묻기 ${table.length}문장 — 때를 말한 '받은 · 올린 서류' 는 서류함에 넣은 기록으로(전에는 넣기 전 대기 목록) · 때 없는 말 · '올라온 서류' 는 그대로`, off.length === 0, off.map(([q, want]) => `${q} → ${rd(q)} (≠ ${want})`))
  const log = (id: string, at: string, fileName: string, label: string) => ({ id, at, files: 1, placed: [{ fileName, label, other: false, numbered: false }], entered: [], flagged: [], warnings: [] })
  const a = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', status: 'active', docUploads: [log('u1', '2026-12-10T01:00:00Z', '벤처기업확인서_261210.pdf', '벤처기업확인서'), log('u2', '2026-12-02T02:00:00Z', '재무제표.pdf', '재무제표')] } as never)
  const b = normalizeClientOps({ id: 'c2', companyName: '다움에너지', status: 'active', docUploads: [log('u3', '2026-12-09T05:00:00Z', '납세.pdf', '납세증명서'), log('u4', '2026-11-20T05:00:00Z', '등기.pdf', '등기부등본')] } as never)
  const run = (q: string) => runListAsk(docListAsk(q)!, [a, b], D)
  const week = run('이번 주에 받은 서류 뭐야')
  const yday = run('어제 받은 서류 뭐야')
  const month = run('이번 달 받은 서류 몇 개야')
  const lastM = run('지난달 받은 서류 보여 줘')
  const one = clientInfoResult(clientAsk('한솔테크 마지막으로 받은 서류 뭐야', [{ id: 'c1', companyName: '한솔테크(주)' }]) as never, a, D)
  check(
    "D-887 한 장 — 서류함에 넣은 기록을 날짜로 거르기만(이번 주 2건 · 어제 1건 · 이번 달 3건 · 지난달 1건 · 최근 것부터) · 업체 한 곳은 가장 최근에 넣은 것부터 · '고객이 올린 서류' 로 가는 말",
    week.title === '이번 주 받은 서류 2건 · 업체 2곳' && week.rows[0]?.label === '12/10 · 한솔테크(주)' && /^벤처기업확인서 — /.test(week.rows[0]?.value ?? '') &&
      yday.title === '어제 받은 서류 1건 · 업체 1곳' && yday.rows[0]?.label === '12/9 · 다움에너지' && month.title === '이번 달 받은 서류 3건 · 업체 2곳' && lastM.title === '지난달 받은 서류 1건 · 업체 1곳' &&
      (week.says ?? []).includes('고객이 올린 서류 뭐 있어') && one.rows[0]?.label === '12/10 넣음' && /^벤처기업확인서 — /.test(one.rows[0]?.value ?? '') && /최근에 넣은 서류 2개/.test(one.title),
    { week: [week.title, week.rows], yday: [yday.title, yday.rows], month: month.title, lastM: lastM.title, one: [one.title, one.rows.slice(0, 3)] },
  )
  if (prevTz === undefined) delete process.env.TZ
  else process.env.TZ = prevTz
}

// ---------- D-887 고른 업체(그 업체에 묶인 대화)에서 이름 없이 서류 · 인증을 물으면 그 업체 것 — 여러 업체를 물은 말은 그대로 목록 ----------
{
  const { planCommand: plan } = await import('../command/router')
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const k = (q: string, focus: boolean) => {
    const p = plan(q, { today: '2026-12-10', clients: cs, ...(focus ? { focusClientId: 'c1' } : {}) }) as { kind: string; ask?: { key?: string; fields?: string[]; clientId?: string } } | null
    return !p ? 'null' : p.kind === 'client' ? `client:${(p.ask?.fields ?? []).join('+')}:${p.ask?.clientId}` : p.kind === 'list' ? `list:${p.ask?.key}` : p.kind
  }
  const table: [string, string, string][] = [
    // 말 · 고른 업체가 있을 때 · 없을 때
    ['만료되는 서류 뭐 있어', 'client:docexp:c1', 'list:docq'],
    ['곧 만료되는 서류 있어', 'client:docexp:c1', 'list:docq'],
    ['유효기간 지난 서류 있어', 'client:docexp:c1', 'list:docq'],
    ['서류 만료되는 업체 어디야', 'list:docq', 'list:docq'],
    ['주주명부 없는 업체 어디야', 'list:docq', 'list:docq'],
    ['서류 다 받은 업체 어디야', 'list:docq', 'list:docq'],
    ['벤처 인증 있는 업체 몇 곳이야', 'list:cert', 'list:cert'],
    ['벤처 인증 있어?', 'client:certs:c1', 'null'],
  ]
  const bad = table.filter(([q, withFocus, without]) => k(q, true) !== withFocus || k(q, false) !== without).map(([q]) => `${q} → ${k(q, true)} / ${k(q, false)}`)
  check(`D-887 고른 업체에서 이름 없이 물은 서류 · 인증 ${table.length}문장 — 그 업체 한 장으로(전에는 전체 목록) · '… 업체 어디야 · 몇 곳' 은 그대로 목록 · 고른 업체가 없으면 예전 그대로`, bad.length === 0, bad)
}

// ---------- D-888 안 한 일을 했다고 말하지 않기 — AI 비서 밖의 대화창(오늘 대화창 · 오른쪽 AI 대화 · 화면마다 직접 물어본 것)에도 ----------
{
  const { claimsAction, CLAIM_NOTE } = await import('../assistant/claim')
  const instr = (id: string) => ((ASSISTS as unknown as Record<string, { instruction: string[] }>)[id]?.instruction ?? []).join('\n')
  const withLine = ['home.chat', 'side.chat', 'today.ask', 'client.ask', 'calendar.ask', 'assistant.chat']
  const missing = withLine.filter((id) => !/직접 바꾸지 못한다/.test(instr(id)) || !/절대 말하지 않는다/.test(instr(id)))
  check('D-888 지시문 — 대화로 답하는 단추마다 \'자료를 직접 바꾸지 못한다 · 했다고 말하지 않는다\' 한 줄(글 쓰는 단추에는 넣지 않는다)', missing.length === 0 && !/직접 바꾸지 못한다/.test(instr('radar.top5')), missing)
  check(
    "D-888 화면 안전망 — '서류함에 넣었습니다 · 일정에 등록했어요 · 문자를 보냈습니다' 는 잡고 · 하는 법 · 못 한다는 말 · 일반 설명은 잡지 않는다 · 붙는 글은 한 곳",
    ['한솔테크 서류함에 벤처기업확인서를 넣었습니다.', '내일 3시 미팅을 일정에 등록했어요.', '대표님께 안내 문자를 보냈습니다.'].every(claimsAction) &&
      ['서류함에는 제가 직접 넣지 못해요 — 파일을 올리고 "서류함에 넣어 줘" 라고 하세요.', '서류함에서 [올리기] 를 누르면 넣을 수 있어요.', '한솔테크는 정책자금부터 제안하세요.'].every((t) => !claimsAction(t)) &&
      /^실제로는 바뀌지 않았어요/.test(CLAIM_NOTE),
  )
}

// ---------- D-891 말로 서류 날짜 적기 — '○○ 벤처확인서 유효기간 2029년 12월 9일로 적어 줘'(전에는 엉뚱한 날의 할 일이 생겼다) ----------
{
  const { planCommand: plan } = await import('../command/router')
  const { applyDocDate, revertDocDate, docDateTargets, docDateAskResult, docDateDoneResult, docDateNoneResult } = await import('../command/tickRun')
  const { withDocument } = await import('../clientOpsService')
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const k = (q: string, focus = false) => {
    const p = plan(q, { today: '2026-12-10', clients: cs, ...(focus ? { focusClientId: 'c1' } : {}) }) as { kind: string; cmd?: { field?: string; date?: string; sure?: boolean } } | null
    return !p ? 'null' : p.kind === 'doc-date' ? `doc-date:${p.cmd?.field}:${p.cmd?.date}:${p.cmd?.sure ? 'sure' : 'ask'}` : p.kind
  }
  const table: [string, string][] = [
    ['한솔테크 벤처확인서 유효기간 2029년 12월 9일로 적어 줘', 'doc-date:validUntil:2029-12-09:sure'],
    ['한솔테크 벤처확인서 만료일 2029-12-09로 바꿔 줘', 'doc-date:validUntil:2029-12-09:sure'],
    ['한솔테크 벤처기업확인서 유효기간 2029.12.9까지로 수정해 줘', 'doc-date:validUntil:2029-12-09:sure'],
    ['한솔테크 납세증명서 발급일 2026년 12월 1일로 고쳐 줘', 'doc-date:issuedAt:2026-12-01:sure'],
    // 해를 말하지 않으면 짐작 — 유효기간은 다가오는 그날 · 발급일은 지난 그날 · 한 번 누르게
    ['한솔테크 납세증명서 유효기간 12월 31일로 해 줘', 'doc-date:validUntil:2026-12-31:ask'],
    ['한솔테크 납세증명서 유효기간 3월 31일로 해 줘', 'doc-date:validUntil:2027-03-31:ask'],
    ['한솔테크 사업자등록증 발급일 12월 1일로 적어 줘', 'doc-date:issuedAt:2026-12-01:ask'],
    ['한솔테크 사업자등록증 발급일 12월 20일로 적어 줘', 'doc-date:issuedAt:2025-12-20:ask'],
    // 그 꼴인데 못 읽은 말(없는 날짜 · 업체 이름 없음)은 할 일로 넣지 않는다 — 대화로
    ['한솔테크 벤처확인서 유효기간 2029년 2월 30일로 적어 줘', 'null'],
    ['벤처확인서 유효기간 2029년 12월 9일로 적어 줘', 'null'],
    // 묻는 말 · 하지 말라는 말 · 서류가 아닌 것 · 진짜 할 일은 예전 그대로
    ['한솔테크 벤처확인서 유효기간 언제야', 'client'],
    ['한솔테크 벤처확인서 유효기간 2029년 12월 9일로 바꾸지 마', 'null'],
    ['한솔테크 미팅 12월 15일로 옮겨 줘', 'todo-edit'],
    ['12월 9일에 한솔테크 벤처확인서 갱신 신청하기 할 일로 넣어 줘', 'todo'],
    // '발급' 만 말한 것은 떼러 갈 날(할 일)일 수 있다 — 서류 날짜로 읽지 않는다
    ['한솔테크 납세증명서 발급 2026년 12월 15일로 넣어 줘', 'todo'],
    ['한솔테크 벤처확인서 갱신 12월 20일에 하기로 했어 일정에 넣어 줘', 'todo'],
  ]
  const bad = table.filter(([q, want]) => k(q) !== want).map(([q, want]) => `${q} → ${k(q)} (기대 ${want})`)
  check(`D-891 서류 날짜 적기 ${table.length}문장 — 유효기간 · 발급일을 서류함 칸으로(전에는 할 일 넣기 · 옮기기로 읽힘) · 해 없는 날짜는 한 번 누르게 · 못 읽으면 할 일로 넣지 않음 · 진짜 할 일은 그대로`, bad.length === 0, bad)
  check("D-891 고른 업체(묶인 대화)에서는 이름 없이 '벤처확인서 유효기간 2029년 12월 9일로 적어 줘' 도 그 업체 것", k('벤처확인서 유효기간 2029년 12월 9일로 적어 줘', true) === 'doc-date:validUntil:2029-12-09:sure', k('벤처확인서 유효기간 2029년 12월 9일로 적어 줘', true))

  const rec = normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', documents: { businessRegistration: { received: true, issuedAt: '2026-11-01', validUntil: '2027-01-31', fileName: '사업자등록증.pdf' } } })
  const cmdV = { clientId: 'c1', spoken: '한솔테크 사업자등록증 유효기간 2029년 12월 9일로 적어 줘', field: 'validUntil' as const, date: '2029-12-09', sure: true, heard: '한솔테크(주) 서류 유효기간 적기' }
  const cmdI = { ...cmdV, spoken: '한솔테크 사업자등록증 발급일 2026년 12월 1일로 적어 줘', field: 'issuedAt' as const, date: '2026-12-01', heard: '한솔테크(주) 서류 발급일 적기' }
  const targets = docDateTargets(cmdV, rec)
  const before = { issuedAt: rec.documents.businessRegistration.issuedAt, validUntil: rec.documents.businessRegistration.validUntil }
  const v = applyDocDate(rec, 'businessRegistration', cmdV, withDocument)
  const i = applyDocDate(rec, 'businessRegistration', cmdI, withDocument)
  const back = revertDocDate(i, 'businessRegistration', before, withDocument)
  const done = docDateDoneResult(i, targets[0], cmdI, before)
  const ask = docDateAskResult({ ...cmdI, sure: false }, rec, targets)
  const none = docDateNoneResult({ ...cmdV, spoken: '한솔테크 수출실적증명서 유효기간 2029년 12월 9일로 적어 줘' }, rec)
  check(
    'D-891 적기 — 서류함 칸에서 손으로 고칠 때와 같다: 유효기간만 바뀌고(받음 · 발급일 · 파일 그대로) · 발급일을 고치면 읽어 둔 유효기간은 지움 · 되돌리면 두 날짜 다 예전 값',
    targets.length === 1 && targets[0].key === 'businessRegistration' &&
      v.documents.businessRegistration.validUntil === '2029-12-09' && v.documents.businessRegistration.issuedAt === '2026-11-01' && v.documents.businessRegistration.received === true && v.documents.businessRegistration.fileName === '사업자등록증.pdf' &&
      i.documents.businessRegistration.issuedAt === '2026-12-01' && i.documents.businessRegistration.validUntil === undefined &&
      back.documents.businessRegistration.issuedAt === '2026-11-01' && back.documents.businessRegistration.validUntil === '2027-01-31',
    { targets, v: v.documents.businessRegistration, i: i.documents.businessRegistration, back: back.documents.businessRegistration },
  )
  check(
    "D-891 한 장 — 적은 뒤 '○○ 사업자등록증 발급일 — 2026년 12월 1일로 적었어요 · 전에는 …' + 유효기간을 지웠다는 한 줄 · 해 없는 날짜는 '…로 적을까요?' + 단추 하나 · 칸을 못 찾으면 '찾지 못했어요'(적지 않음)",
    /사업자등록증 발급일 — 2026년 12월 1일로 적었어요/.test(done.title) && done.rows[1]?.value === '2026년 11월 1일' && (done.notes ?? []).some((n) => /유효기간은 지웠어요/.test(n)) &&
      /발급일 — 2026년 12월 1일로 적을까요/.test(ask.title) && ask.actions?.length === 1 && ask.actions[0].id === 'docdate:businessRegistration' && /짐작한 날짜/.test((ask.notes ?? []).join(' ')) &&
      /찾지 못했어요/.test(none.title) && !none.actions,
    { done: [done.title, done.rows, done.notes], ask: [ask.title, ask.actions, ask.notes], none: none.title },
  )
}

// ---------- D-892 서류 이름으로 그 업체 서류함 열기 · 내려받아 달라는 말 ----------
{
  const { planCommand: plan } = await import('../command/router')
  const cs = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
  const k = (q: string) => {
    const p = plan(q, { today: '2026-12-10', clients: cs }) as { kind: string; path?: string } | null
    return !p ? 'null' : p.kind === 'open' ? `open:${p.path}` : p.kind
  }
  const table: [string, string][] = [
    ['한솔테크 벤처확인서 열어 줘', 'open:/ops/clients/c1?tab=docs'],
    ['한솔테크 사업자등록증 보여 줘', 'open:/ops/clients/c1?tab=docs'],
    ['한솔테크 사업자등록증 내려받아 줘', 'open:/ops/clients/c1?tab=docs'],
    ['한솔테크 서류 원본 내려받아 줘', 'open:/ops/clients/c1?tab=docs'],
    ['한솔테크 재무제표 다운로드해 줘', 'open:/ops/clients/c1?tab=docs'],
    // 예전 그대로 — 다른 탭 낱말이 먼저 · 이름만 · 묻는 말 · 받았다는 말 · 해도 되냐
    ['한솔테크 서류함 열어 줘', 'open:/ops/clients/c1?tab=docs'],
    ['한솔테크 열어 줘', 'open:/ops/clients/c1'],
    ['한솔테크 맞춤 추천 열어 줘', 'open:/ops/clients/c1?tab=smart'],
    ['한솔테크 벤처확인서 판정 보여 줘', 'open:/ops/clients/c1?tab=smart'],
    ['한솔테크 벤처확인서 언제 만료돼', 'client'],
    ['한솔테크 사업자등록증 받았어', 'doc-tick'],
    ['한솔테크 사업자등록증 내려받아도 돼?', 'null'],
  ]
  const bad = table.filter(([q, want]) => k(q) !== want).map(([q, want]) => `${q} → ${k(q)} (기대 ${want})`)
  check(`D-892 서류 이름으로 열기 · 내려받기 말 ${table.length}문장 — 그 업체 서류함으로(전에는 업체 첫 화면 · 규칙 답 없음) · 다른 탭 낱말 · 묻는 말 · 받았다는 말은 예전 그대로`, bad.length === 0, bad)
}

// ---------- D-894 → D-898 해까지 말한 날짜 — 이제 말한 해 그대로 읽는다(전에는 해를 버려 틀린 해 · 오늘로 들어가서 한 번 누르게만 막아 두었다) ----------
{
  const { planCommand: plan } = await import('../command/router')
  const { yearDates } = await import('../command/spoken')
  type P = { kind: string; ask?: boolean; items?: { content: string; date: string }[]; cmd?: { action?: string; to?: string; date?: string; name?: string; content?: string; value?: string }; query?: { from?: string }; ask2?: unknown } | null
  const k = (q: string) => {
    const p = plan(q, { today: '2026-12-10', clients: [] }) as P
    if (!p) return 'null'
    if (p.kind === 'todo') return `todo:${p.ask ? 'ask' : 'now'}:${(p.items ?? []).map((x) => `${x.date} ${x.content}`).join(' | ')}`
    if (p.kind === 'todo-edit') return `todo-edit:${p.cmd?.action}${p.cmd?.to ? `:${p.cmd.to}` : ''}`
    if (p.kind === 'schedule') return `schedule:${p.query?.from}`
    if (p.kind === 'money-write') return `money:${p.cmd?.date} ${p.cmd?.name}`
    if (p.kind === 'memo') return `memo:${p.cmd?.content}`
    if (p.kind === 'client-edit') return `edit:${p.cmd?.value}`
    return p.kind
  }
  const table: [string, string][] = [
    // 해까지 말한 날짜 — 말한 해 그날로 · 글에는 해가 남지 않는다 · 바로 넣는다(읽은 날짜가 말한 해 그대로)
    ['2028년 3월 2일 세무사 미팅 일정에 넣어 줘', 'todo:now:2028-03-02 세무사 미팅'],
    ['2027년 1월 5일 세무사 미팅 일정에 넣어 줘', 'todo:now:2027-01-05 세무사 미팅'],
    ['2026-12-20 세무사 미팅 일정에 넣어 줘', 'todo:now:2026-12-20 세무사 미팅'],
    ['2027.3.2 세무사 미팅 일정에 넣어 줘', 'todo:now:2027-03-02 세무사 미팅'],
    ['2027/3/2 세무사 미팅 일정에 넣어 줘', 'todo:now:2027-03-02 세무사 미팅'],
    // 옮기기 · 일정 묻기 · 돈 적기(지난 날)도 같은 읽기
    ['세무사 미팅 2028년 3월 2일로 옮겨 줘', 'todo-edit:move:2028-03-02'],
    ['세무사 미팅 2026-12-20로 옮겨 줘', 'todo-edit:move:2026-12-20'],
    ['2027년 1월 5일에 뭐 있어', 'schedule:2027-01-05'],
    ['2026년 12월 1일 택시비 2만 원 비용으로 적어 줘', 'money:2026-12-01 택시비'],
    ['2026-12-01 택시비 2만 원 비용으로 적어 줘', 'money:2026-12-01 택시비'],
    // 지난 해의 날짜로 넣으라는 말 — 날짜를 못 정하니 바로 넣지 않고 한 번 누르게(D-894 안전장치 그대로)
    ['2025년 3월 2일 세무사 미팅 일정에 넣어 줘', 'todo:ask:2026-12-10 세무사 미팅'],
    // 예전 그대로 — 해를 말하지 않은 날짜 · '내년' · 날짜가 아닌 '2026년' · 끝내기 · 전화번호 · 메모 글
    ['12월 20일 세무사 미팅 일정에 넣어 줘', 'todo:now:2026-12-20 세무사 미팅'],
    ['내년 3월 2일 세무사 미팅 일정에 넣어 줘', 'todo:now:2027-03-02 세무사 미팅'],
    ['2026년 매출 정리하기 내일 할 일로 넣어 줘', 'todo:now:2026-12-11 2026년 매출 정리하기'],
    ['12월 20일로 세무사 미팅 옮겨 줘', 'todo-edit:move:2026-12-20'],
    ['세무사 미팅 끝났어', 'todo-edit:done'],
    ['메모해 줘 2026-12-20 계약 예정', 'memo:2026-12-20 계약 예정'],
  ]
  const bad = table.filter(([q, want]) => k(q) !== want).map(([q, want]) => `${q} → ${k(q)} (기대 ${want})`)
  check(`D-898 해까지 말한 날짜 ${table.length}문장 — 말한 해 그날로(넣기 · 옮기기 · 일정 묻기 · 돈 적기) · 글에 해가 남지 않음 · 지난 해는 한 번 누르게 · 해 없는 날짜 · '내년' · 메모 글은 그대로`, bad.length === 0, bad)
  check(
    "D-898 날짜 꼴 고치기 — '2026-12-20 · 2027.3.2 · 2027/3/2' 만 'YYYY년 M월 D일' 로 · 전화번호 · 없는 달 · 긴 숫자 줄은 그대로",
    yearDates('2026-12-20 미팅') === '2026년 12월 20일 미팅' && yearDates('2027.3.2. 계약') === '2027년 3월 2일 계약' && yearDates('2027/03/02') === '2027년 3월 2일' && yearDates('010-2026-1234') === '010-2026-1234' && yearDates('2026-13-40') === '2026-13-40' && yearDates('2026.12.345') === '2026.12.345' && yearDates('02-2026-1234') === '02-2026-1234',
    [yearDates('2026-12-20 미팅'), yearDates('2027.3.2. 계약'), yearDates('2027/03/02'), yearDates('010-2026-1234'), yearDates('2026-13-40'), yearDates('2026.12.345')],
  )
}

// ---------- D-900 보유 인증 말로 적기 — 있던 인증에 보탠다(전에는 AI 로 넘어가 '직접 못 합니다') ----------
{
  const { planCommand: plan } = await import('../command/router')
  const { editOutcome } = await import('../command/clientEditResult')
  const { normalizeClientOps } = await import('../clientOpsService')
  const { readFact, withFactValue } = await import('../customerFacts')
  const { credentialsOf } = await import('../grants/grantProfile')
  const base = normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)' })
  const ctx = { today: '2026-12-11', clients: [base, normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지' })], aliases: {} }
  type P = { kind: string; cmd?: { field?: string; value?: string; fact?: { key?: string; append?: boolean } } } | null
  const k = (q: string) => {
    const p = plan(q, ctx) as P
    return !p ? 'null' : p.kind === 'client-edit' && p.cmd?.fact?.key === 'certifications' ? `cert:${p.cmd.value}` : p.kind
  }
  const table: [string, string][] = [
    ['한솔테크 벤처 인증 있다고 적어 줘', 'cert:벤처기업'],
    ['한솔테크 벤처기업 인증 받았대 적어 줘', 'cert:벤처기업'],
    ['한솔테크 보유 인증에 이노비즈 추가해 줘', 'cert:이노비즈'],
    ['한솔테크 보유 인증 벤처기업으로 적어 줘', 'cert:벤처기업'],
    ['한솔테크 이노비즈 인증 땄어 적어 줘', 'cert:이노비즈'],
    ['한솔테크 메인비즈랑 여성기업 인증 보유로 적어 줘', 'cert:메인비즈, 여성기업'],
    // 받지 않는 말 — 빼기 · 묻는 말 · 받는 법 · 할 일 · 업체를 안 말함 · 연구소(다른 칸) · 서류 받음(서류함)
    ['한솔테크 벤처 인증 없다고 적어 줘', 'null'],
    ['한솔테크 벤처 인증 있어?', 'client'],
    ['한솔테크 벤처 인증 받으려면 어떻게 해', 'null'],
    ['한솔테크 벤처 인증 준비하기 할 일에 넣어 줘', 'todo'],
    ['벤처 인증 있다고 적어 줘', 'null'],
    ['한솔테크 연구소 있다고 적어 줘', 'null'],
    ['한솔테크 벤처확인서 받았어', 'doc-tick'],
    ['한솔테크 벤처확인서 유효기간 2029년 12월 9일로 적어 줘', 'doc-date'],
  ]
  const bad = table.filter(([q, want]) => k(q) !== want).map(([q, want]) => `${q} → ${k(q)} (기대 ${want})`)
  check(`D-900 보유 인증 적기 ${table.length}문장 — 인증 이름 + '있다고 · 받았대 · 보유로 · 추가' → 보유 인증 칸 · 빼기 · 묻는 말 · 받는 법 · 할 일 · 연구소 · 서류 받음 · 서류 날짜는 예전 그대로`, bad.length === 0, bad)
  // 실행 — 있던 값에 보탠다 · 이미 있으면 그대로 · 되돌리기
  const cmdOf = (q: string) => (plan(q, ctx) as { cmd: Parameters<typeof editOutcome>[0] }).cmd
  const o1 = editOutcome(cmdOf('한솔테크 벤처 인증 있다고 적어 줘'), base, '2026-12-11T05:00:00.000Z')
  const r1 = o1.type === 'write' ? o1.next : base
  check('D-900 빈 칸에 적기 — 보유 인증 = 벤처기업 · 지원사업 맞추기 · "벤처 인증 있어?" 가 읽는 값에 들어감 · 활동 기록 한 줄', o1.type === 'write' && readFact(r1, 'certifications')?.value === '벤처기업' && credentialsOf(r1, '2026-12-11').certs.includes('venture') && r1.activity.length === base.activity.length + 1)
  const had = withFactValue(base, 'certifications', 'ISO 9001, 벤처기업', { source: 'manual', asOf: '', now: '2026-12-01T00:00:00.000Z' })
  const o2 = editOutcome(cmdOf('한솔테크 보유 인증에 이노비즈 추가해 줘'), had, '2026-12-11T05:00:00.000Z')
  const r2 = o2.type === 'write' ? o2.next : had
  check('D-900 있던 인증에 보탠다 — "ISO 9001, 벤처기업" + 이노비즈(있던 것은 지우지 않는다)', o2.type === 'write' && readFact(r2, 'certifications')?.value === 'ISO 9001, 벤처기업, 이노비즈', readFact(r2, 'certifications')?.value)
  const o3 = editOutcome(cmdOf('한솔테크 벤처 인증 있다고 적어 줘'), had, '2026-12-11T05:00:00.000Z')
  check("D-900 이미 적혀 있으면 바꾸지 않는다('이미 그렇게 적혀 있어요')", o3.type === 'info' && /이미 그렇게 적혀 있어요/.test(o3.result.title))
  const back = o2.type === 'write' ? o2.revert(r2) : r2
  check('D-900 [되돌리기] → 보태기 전 글 그대로', readFact(back, 'certifications')?.value === 'ISO 9001, 벤처기업', readFact(back, 'certifications')?.value)
  // 구독 고객 화면의 결과 글 — 닫힌 기능(모듈 · 판정)을 말하지 않는다(회사 숫자 · 주소 고치기도 같은 글)
  const ob = editOutcome(cmdOf('한솔테크 벤처 인증 있다고 적어 줘'), base, '2026-12-11T05:00:00.000Z', true)
  const on = o1.type === 'write' ? (o1.result.notes ?? []).join(' ') : ''
  const bn = ob.type === 'write' ? (ob.result.notes ?? []).join(' ') : '모듈'
  check('D-900 구독 고객 화면의 결과 글에는 모듈 · 판정 0(대표 화면 글은 그대로)', !/모듈|판정|추천/.test(bn) && /회사 정보 칸/.test(bn) && /모듈/.test(on), { bn, on })
}

// ---------- D-903 가리키는 말('거기 · 그 업체 · 이 업체 · 해당 업체') — 업체 하나를 가리켰는데 전체로 답하거나 엉뚱한 창을 열던 것 ----------
{
  const { planCommand: plan } = await import('../command/router')
  const { followUp } = await import('../command/followUp')
  const { commandHandoff: handoff } = await import('../command/handoff')
  const { stripClientRef } = await import('../command/spoken')
  const { normalizeClientOps } = await import('../clientOpsService')
  const cl = [normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)' }), normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지' })]
  const T0 = '2026-12-12'
  const ctx = { today: T0, clients: cl, aliases: {} }
  const fctx = { ...ctx, focusClientId: 'cli_hansol' }
  type P = { kind: string; ask?: { kind?: string; clientId?: string; fields?: string[]; key?: string }; query?: { clientId?: string; lateOnly?: boolean }; cmd?: { clientId?: string; sure?: boolean; field?: string }; items?: { clientId: string | null; content: string }[]; path?: string } | null
  const k = (p: P): string =>
    !p ? 'null'
    : p.kind === 'client' ? `client:${p.ask?.clientId}:${(p.ask?.fields ?? []).join(',') || p.ask?.kind}`
    : p.kind === 'schedule' ? `schedule:${p.query?.clientId ?? '전체'}`
    : p.kind === 'todo' ? `todo:${p.items?.map((i) => i.clientId ?? '없음').join(',')}`
    : p.cmd?.clientId ? `${p.kind}:${p.cmd.clientId}` : p.kind
  // ① 떼기 — 가리키는 말만 뗀다(자리를 이르는 말은 아니다)
  check("D-903 가리키는 말 떼기 — '거기 · 그 업체 · 그 회사 · 해당 업체 · 이 업체 · 여기' · '는 · 은 · 의' 같이 · '한테' 는 남김 · '거기서 · 여기에' 는 아님 · '거기에 맞는' 은 받음",
    stripClientRef('거기 할 일 뭐 있어') === '할 일 뭐 있어' && stripClientRef('그 업체는 서류 뭐 남았어') === '서류 뭐 남았어' && stripClientRef('내일 그 회사 할 일 뭐 있어') === '내일 할 일 뭐 있어' && stripClientRef('해당 업체 전화번호 뭐야') === '전화번호 뭐야'
    && stripClientRef('거기한테 전화해 줘') === '한테 전화해 줘' && stripClientRef('거기에 맞는 지원사업 뭐 있어') === '에 맞는 지원사업 뭐 있어' && stripClientRef('거기서 뭐 먹지') === null && stripClientRef('여기에 오늘 일정 보여 줘') === null && stripClientRef('오늘 일정 뭐 있어') === null)
  // ② 가리킬 업체를 모를 때 — '전체' 답(오늘 일정 · 영업 현황)으로 가로채지 않는다 · 새 업체 등록 창을 열지 않는다
  const none: [string, string][] = [
    ['그 업체 할 일 뭐 있어', 'null'], ['거기 할 일 뭐 있어', 'null'], ['그 회사 일정 뭐 있어', 'null'], ['거기 밀린 일 뭐야', 'null'], ['이 업체 할 일 뭐 있어', 'null'], ['그 업체 영업 단계 뭐야', 'null'],
    ['그 업체 사업자등록증 받았어', 'null'], ['업체 사업자등록증 받았어', 'null'], ['이 업체 법인등록번호 뭐야', 'null'],
    // 가리키는 말이 없는 말은 예전 그대로
    ['오늘 일정 뭐 있어', 'schedule:전체'], ['밀린 일 뭐야', 'schedule:전체'], ['영업 현황 알려 줘', 'list'], ['한솔테크 할 일 뭐 있어', 'schedule:cli_hansol'], ['한솔테크 사업자등록증 받았어', 'doc-tick:cli_hansol'],
  ]
  const badNone = none.filter(([q, w]) => k(plan(q, ctx) as P) !== w).map(([q, w]) => `${q} → ${k(plan(q, ctx) as P)} (기대 ${w})`)
  check(`D-903 가리킬 업체를 모를 때 ${none.length}문장 — 오늘 일정 · 영업 현황 전체로 답하지 않고(대화로) · '그 업체 사업자등록증 받았어' 가 새 업체 등록 창을 열지 않는다 · 가리키는 말 없는 말은 그대로`, badNone.length === 0, badNone)
  check("D-903 새 업체 등록은 그대로 — '새 업체 미래상사 등록해 줘 · 업체 등록 · 사업자등록증으로 업체 등록해 줘'", (plan('새 업체 미래상사 등록해 줘', ctx) as P)?.kind === 'open' && /new=1/.test((plan('새 업체 미래상사 등록해 줘', ctx) as P)?.path ?? '') && (plan('업체 등록해 줘', ctx) as P)?.kind === 'open' && (plan('이 사업자등록증으로 새 업체 등록해 줘', ctx) as P)?.kind === 'open')
  // ③ 고른 업체가 있을 때 — 그 업체 것으로
  const foc: [string, string][] = [
    ['그 업체 할 일 뭐 있어', 'schedule:cli_hansol'], ['거기 밀린 일 뭐야', 'schedule:cli_hansol'], ['이 업체 할 일 뭐 있어', 'schedule:cli_hansol'], ['내일 그 업체 할 일 뭐 있어', 'schedule:cli_hansol'],
    ['그 업체 영업 단계 뭐야', 'client:cli_hansol:stage'], ['거기 매출 얼마야', 'client:cli_hansol:revenue'], ['해당 업체 전화번호 뭐야', 'client:cli_hansol:phone'],
    ['그 업체 사업자등록증 받았어', 'doc-tick:cli_hansol'], ['거기 잔금 받았어', 'fee:cli_hansol'],
    // 업체와 상관없는 말 · 조언은 예전 그대로
    ['오늘 일정 뭐 있어', 'schedule:전체'], ['이 업체 다음에 뭐 하면 돼?', 'null'],
  ]
  const badFoc = foc.filter(([q, w]) => k(plan(q, fctx) as P) !== w).map(([q, w]) => `${q} → ${k(plan(q, fctx) as P)} (기대 ${w})`)
  check(`D-903 고른 업체가 있을 때 ${foc.length}문장 — '그 업체 할 일 · 거기 밀린 일 · 그 업체 영업 단계' 가 그 업체 것으로(전에는 오늘 일정 전체 · 영업 현황 전체) · 조언 물음은 가로채지 않는다`, badFoc.length === 0, badFoc)
  // ④ 앞 말의 업체 — 묻는 말은 이어받고 · 쓰는 일은 한 번 누르는 판이 있는 것만(confirm)
  const last = { q: '한솔테크 전화번호 뭐야', at: 0 }
  const fu = (b: string, l = last) => {
    const f = followUp(b, l, 1000, ctx)
    const p = plan(f ? f.text : b, f?.confirm ? { ...ctx, confirm: true } : ctx) as (P & { ask?: unknown }) | null
    return `${f ? (f.confirm ? '확인' : '이어') : '그대로'}|${k(p as P)}${p?.kind === 'todo' && (p as { ask?: boolean }).ask ? '|ask' : ''}${p?.cmd && 'sure' in p.cmd ? `|sure=${p.cmd.sure}` : ''}`
  }
  const pairs: [string, string][] = [
    ['그 업체 할 일 뭐 있어', '이어|schedule:cli_hansol'], ['거기 밀린 일 뭐야', '이어|schedule:cli_hansol'], ['내일 그 업체 할 일 뭐 있어', '이어|schedule:cli_hansol'],
    ['그 업체 영업 단계 뭐야', '이어|client:cli_hansol:stage'], ['거기 매출 얼마야', '이어|client:cli_hansol:revenue'], ['이 업체 서류 뭐 남았어', '이어|client:cli_hansol:docs'],
    // 쓰는 일 — 한 번 누르게(판에 업체 이름이 보인다)
    ['거기 미팅 내일 3시로 잡아 줘', '확인|todo:cli_hansol|ask'], ['거기 가서 서류 받아 오기 내일 할 일에 넣어 줘', '확인|todo:cli_hansol|ask'],
    ['거기 잔금 받았어', '확인|fee:cli_hansol|sure=false'], ['그 업체 계약금 입금 처리해 줘', '확인|fee:cli_hansol|sure=false'], ['그 업체 사업자등록증 받았어', '확인|doc-tick:cli_hansol|sure=false'],
    // 바로 바뀌던 일(영업 단계 · 정보 고치기)도 D-904 부터는 이어받는다 — 한 번 누르는 판으로(자세한 것은 아래 D-904 시험)
    ['그 업체 2차 미팅으로 옮겨 줘', '확인|stage:cli_hansol'], ['거기 전화번호 010-1111-2222로 바꿔 줘', '확인|client-edit:cli_hansol'], ['그 업체 벤처 인증 있다고 적어 줘', '확인|client-edit:cli_hansol'],
    // 가리키는 말이 없는 쓰는 말은 예전 그대로(말한 적 없는 업체에 하지 않는다)
    ['내일 3시 미팅 일정에 넣어 줘', '그대로|todo:없음'], ['잔금 받았어', '그대로|null'],
    // 자리를 이르는 말 · 다른 이야기
    ['거기서 뭐 먹지', '그대로|null'], ['오늘 일정 뭐 있어', '그대로|schedule:전체'],
  ]
  const badPairs = pairs.filter(([b, w]) => fu(b) !== w).map(([b, w]) => `${b} → ${fu(b)} (기대 ${w})`)
  check(`D-903 앞 말의 업체 ${pairs.length}쌍 — 묻는 말은 그 업체로 · '거기 잔금 받았어 · 그 업체 사업자등록증 받았어 · 거기 미팅 내일 3시로 잡아 줘' 는 한 번 누르게 · 영업 단계 · 정보 고치기는 이어받지 않음 · 가리키는 말 없는 쓰는 말은 그대로`, badPairs.length === 0, badPairs)
  check('D-903 앞 말이 업체 이야기가 아니면 이어받지 않는다(가리킬 업체가 없다) · 10분이 지나면 이어받지 않는다', fu('거기 잔금 받았어', { q: '오늘 일정 뭐 있어', at: 0 }) === '그대로|null' && fu('그 업체 할 일 뭐 있어', { q: '오늘 일정 뭐 있어', at: 0 }) === '그대로|null' && followUp('거기 잔금 받았어', last, 11 * 60_000, ctx) === null)
  // ⑤ 일을 넘기고 닫히는 곳(찾기 · 오른쪽 판)은 쓰는 일을 이어받지 않는다 — 받는 대화창이 다시 읽으면 한 번 누르는 판 없이 하게 된다
  const h = handoff('거기 잔금 받았어', T0, { allowAssistant: true, clients: cl, last: { q: '한솔테크 전화번호 뭐야', at: Date.now() } })
  const hText = JSON.stringify(h ?? {})
  check('D-903 일을 넘기는 곳은 가리키는 말로 쓰는 일을 넘기지 않는다(묻는 말은 넘긴다)', !/잔금/.test(hText) || !/한솔테크/.test(hText), hText.slice(0, 200))
  const h2 = handoff('그 업체 서류 뭐 남았어', T0, { allowAssistant: true, clients: cl, last: { q: '한솔테크 전화번호 뭐야', at: Date.now() } })
  check('D-903 일을 넘기는 곳도 묻는 말은 그 업체로 넘긴다', /%ED%95%9C%EC%86%94%ED%85%8C%ED%81%AC|한솔테크/.test(JSON.stringify(h2 ?? {})), JSON.stringify(h2 ?? {}).slice(0, 200))
}

// ---------- D-904 가리킨 뒤 적는 말 — 업체 숫자가 내 장부로 가던 것 · 가리킨 업체의 메모 · 영업 단계 · 정보는 한 번 누르는 판 · '그거' 는 방금 넣은 할 일 ----------
{
  const { planCommand: plan } = await import('../command/router')
  const { followUp } = await import('../command/followUp')
  const { commandHandoff: handoff } = await import('../command/handoff')
  const { matchTodoEdit: match, todoEditCommand: editCmd } = await import('../homeAsk/todoEdit')
  const { askBeforeWrite, editOutcome, stageOutcome, APPLY_ACTION } = await import('../command/clientEditResult')
  const { normalizeClientOps } = await import('../clientOpsService')
  const cl = [normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)' }), normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지' })]
  const T0 = '2026-12-12'
  const ctx = { today: T0, clients: cl, aliases: {} }
  type C = { clientId?: string | null; ask?: boolean; sure?: boolean; kind?: string; name?: string; amount?: number; words?: string[]; recent?: boolean; all?: boolean; time?: string; to?: string; action?: string; stage?: string; field?: string; content?: string; mark?: string | null; casual?: boolean }
  type P = { kind: string; cmd?: C; items?: { clientId: string | null }[]; ask?: unknown } | null
  const k = (p: P): string => {
    if (!p) return 'null'
    const c = p.cmd
    if (p.kind === 'todo-edit' && c) return `todo-edit:${c.action}:${c.recent ? '방금' : (c.words ?? []).join('+') || '-'}${c.clientId ? `@${c.clientId}` : ''}${c.time ? `:${c.time}` : ''}${c.to ? `:${c.to}` : ''}${c.all ? ':다' : ''}${c.ask ? '|ask' : ''}`
    if (p.kind === 'money-write' && c) return `money:${c.kind}:${c.name}:${c.amount}${c.clientId ? `@${c.clientId}` : ''}${c.ask ? '|ask' : ''}`
    if (p.kind === 'memo' && c) return `memo${c.clientId ? `@${c.clientId}` : ''}${c.ask ? '|ask' : ''}`
    if (p.kind === 'stage' && c) return `stage:${c.stage}@${c.clientId}${c.ask ? '|ask' : ''}`
    if (p.kind === 'client-edit' && c) return `edit:${c.field}@${c.clientId}${c.ask ? '|ask' : ''}`
    if (c && 'sure' in c) return `${p.kind}@${c.clientId}|sure=${c.sure}`
    return c?.clientId ? `${p.kind}@${c.clientId}` : p.kind
  }
  // ① 가리킬 업체를 모를 때 — 가리키는 말이 이름 · 낱말로 읽혀 엉뚱한 곳에 적히지 않는다
  const none: [string, string][] = [
    // 전에는 내 장부에 '업체' 라는 이름의 들어온 돈 30억으로 적혔다
    ['그 업체 매출 30억으로 적어 줘', 'null'], ['그 업체 300만 원 들어왔어', 'null'], ['그 업체 강의료 50만 원 매출로 적어 줘', 'null'],
    // 전에는 '업체 계약' 이 든 할 일을 끝냈다
    ['그 업체 계약했어', 'null'], ['거기 미팅 안내 보냈어', 'null'], ['그 업체 견적서 보냈어', 'null'], ['거기 다녀왔어', 'null'],
    // 가리키는 말이 찾는 낱말이던 것 · 떼면 '전부' 가 되는 것
    ['그 업체 중요 표시해 줘', 'null'], ['거기 할 일 다 내일로 미뤄 줘', 'null'], ['거기 거 내일로 미뤄 줘', 'null'],
    // 쓴 돈은 업체 것이 아니다 — 이름에서 가리키는 말만 뺀다 · 분명히 시킨 할 일 고치기는 가리키는 말을 뺀 낱말로
    ['거기 주차비 5천 원 썼어', 'money:expense:주차비:5000|ask'], ['거기 식대 3만 원 비용으로 적어 줘', 'money:expense:식대:30000'],
    ['거기 미팅 내일로 미뤄 줘', 'todo-edit:move:미팅:2026-12-13'], ['거기 미팅 완료해 줘', 'todo-edit:done:미팅'],
    // 가리키는 말이 없는 말은 예전 그대로
    ['매출 300만 원 적어 줘', 'money:income:들어온 돈:3000000'], ['택시비 2만 원 비용으로 적어 줘', 'money:expense:택시비:20000'], ['한솔테크 매출 30억으로 적어 줘', 'edit:fact@cli_hansol'], ['한솔테크 계약했어', 'stage:contracted@cli_hansol'],
  ]
  const badNone = none.filter(([q, w]) => k(plan(q, ctx) as P) !== w).map(([q, w]) => `${q} → ${k(plan(q, ctx) as P)} (기대 ${w})`)
  check(`D-904 가리킬 업체를 모를 때 ${none.length}문장 — '그 업체 매출 30억으로 적어 줘' 가 내 장부에 적히지 않고 · '그 업체 계약했어' 가 할 일을 끝내지 않고 · '거기 할 일 다 내일로' 가 오늘 할 일 전부를 옮기지 않는다(대화로)`, badNone.length === 0, badNone.join(' / '))
  // ② 앞 말의 업체 — 바로 바뀌던 일도 그 업체 것으로 읽되 한 번 누르게
  const fu = (b: string, a = '한솔테크 전화번호 뭐야') => {
    const f = followUp(b, { q: a, at: 0 }, 1000, ctx)
    const p = plan(f ? f.text : b, f?.confirm ? { ...ctx, confirm: true } : ctx) as P
    return `${f ? (f.confirm ? '확인' : '이어') : '그대로'}|${k(p)}`
  }
  const pairs: [string, string][] = [
    ['그 업체 매출 30억으로 적어 줘', '확인|edit:fact@cli_hansol|ask'], ['거기 전화번호 010-1111-2222로 바꿔 줘', '확인|edit:contactPhone@cli_hansol|ask'], ['거기 직원 12명으로 고쳐 줘', '확인|edit:employeeCount@cli_hansol|ask'],
    ['그 업체 벤처 인증 있다고 적어 줘', '확인|edit:fact@cli_hansol|ask'], ['거기 2차 미팅으로 옮겨 줘', '확인|stage:m2@cli_hansol|ask'], ['그 업체 계약했어', '확인|stage:contracted@cli_hansol|ask'],
    ['그 업체 메모해 줘 대표님이 다음 주에 연락 준다고 함', '확인|memo@cli_hansol|ask'], ['거기 메모 남겨 줘 견적서 다시 보내기로 함', '확인|memo@cli_hansol|ask'],
    ['그 업체 벤처확인서 유효기간 2029년 12월 9일로 적어 줘', '확인|doc-date@cli_hansol|sure=false'], ['그 업체 300만 원 들어왔어', '확인|fee@cli_hansol|sure=false'],
    ['그 업체 강의료 50만 원 매출로 적어 줘', '확인|money:income:한솔테크(주) 강의료:500000@cli_hansol|ask'],
    ['거기 미팅 내일로 미뤄 줘', '확인|todo-edit:move:한솔테크(주)+미팅@cli_hansol:2026-12-13|ask'], ['거기 미팅 완료해 줘', '확인|todo-edit:done:한솔테크(주)+미팅@cli_hansol|ask'],
    // '다 · 전부' 는 이어받지 않는다(한 줄을 보여 주고 누르게 할 수 없다 — 대화로) · 쓴 돈은 업체 것이 아니다
    ['거기 할 일 다 내일로 미뤄 줘', '그대로|null'], ['거기 주차비 5천 원 썼어', '그대로|money:expense:주차비:5000|ask'],
    // 지우기 · 보내기는 하지 않고 그 업체의 어디서 하는지만(읽기)
    ['거기 삭제해 줘', '이어|refuse@cli_hansol'],
  ]
  const badPairs = pairs.filter(([b, w]) => fu(b) !== w).map(([b, w]) => `${b} → ${fu(b)} (기대 ${w})`)
  check(`D-904 앞 말의 업체 ${pairs.length}쌍 — 회사 숫자 · 업체 정보 · 영업 단계 · 메모 · 서류 날짜 · 그 업체 할 일 고치기가 그 업체 것으로 · 모두 한 번 누르게(ask · sure=false) · '다' 는 이어받지 않는다`, badPairs.length === 0, badPairs.join(' / '))
  // ③ 방금 넣은 할 일 — 할 일을 넣은 바로 뒤의 '그거 …' · 무엇인지 안 말한 옮기는 말
  const A = '한솔테크 미팅 내일 3시로 잡아 줘'
  const recent: [string, string][] = [
    ['그거 4시로 바꿔 줘', '확인|todo-edit:move:방금:4시|ask'], ['그거 모레로 옮겨 줘', '확인|todo-edit:move:방금:2026-12-14|ask'], ['그 일정 금요일로 미뤄 줘', '확인|todo-edit:move:방금:2026-12-18|ask'],
    ['그 미팅 4시로 바꿔 줘', '확인|todo-edit:move:방금:4시|ask'], ['그 약속 모레로 옮겨 줘', '확인|todo-edit:move:방금:2026-12-14|ask'], ['방금 그거 4시로 바꿔 줘', '확인|todo-edit:move:방금:4시|ask'],
    ['그거 중요 표시해 줘', '확인|todo-edit:mark:방금|ask'], ['그것도 중요 표시해 줘', '확인|todo-edit:mark:방금|ask'], ['그거 완료해 줘', '확인|todo-edit:done:방금|ask'],
    ['4시로 바꿔 줘', '확인|todo-edit:move:방금:4시|ask'], ['시간 4시로 바꿔 줘', '확인|todo-edit:move:방금:4시|ask'], ['모레로 옮겨 줘', '확인|todo-edit:move:방금:2026-12-14|ask'],
    // 방금 넣은 할 일 글에 없는 낱말 · 다른 할 일을 말한 것은 그 말 그대로
    ['그 통화 4시로 바꿔 줘', '그대로|todo-edit:move:통화:4시'], ['세무사 통화 금요일로 옮겨 줘', '그대로|todo-edit:move:세무사+통화:2026-12-18'],
    // 무엇인지 안 말한 끝내기 · 흔한 끝냄 말 · '다' 는 방금 넣은 할 일로 읽지 않는다
    ['완료해 줘', '그대로|todo-edit:done:-'], ['그거 했어', '그대로|null'], ['오늘 할 일 다 내일로 미뤄 줘', '그대로|todo-edit:move:-:2026-12-13:다'],
    // 취소는 되돌리기 · 업체를 가리킨 말은 업체로
    ['그거 취소해 줘', '그대로|undo'], ['그 업체 전화번호 뭐야', '이어|client'],
  ]
  const badRecent = recent.filter(([b, w]) => fu(b, A) !== w).map(([b, w]) => `${b} → ${fu(b, A)} (기대 ${w})`)
  check(`D-904 방금 넣은 할 일 ${recent.length}쌍 — '그거 4시로 바꿔 줘 · 그 미팅 … · 모레로 옮겨 줘' 는 방금 넣은 할 일(한 번 누르게) · 글에 없는 낱말 · 끝내기 · '다' 는 그 말 그대로`, badRecent.length === 0, badRecent.join(' / '))
  check('D-904 앞 말이 할 일 넣기가 아니면 방금 넣은 할 일로 읽지 않는다', fu('그거 4시로 바꿔 줘', '오늘 일정 뭐 있어') === '그대로|todo-edit:move:-:4시' && fu('모레로 옮겨 줘', '한솔테크 전화번호 뭐야') === '그대로|todo-edit:move:-:2026-12-14', `${fu('그거 4시로 바꿔 줘', '오늘 일정 뭐 있어')} / ${fu('모레로 옮겨 줘', '한솔테크 전화번호 뭐야')}`)
  // ④ 고쳐 말하기 — 방금 넣은 할 일의 때
  const fix: [string, string][] = [
    ['아니 4시로', '확인|todo-edit:move:방금:4시|ask'], ['아 3시 말고 4시', '확인|todo-edit:move:방금:4시|ask'], ['아니 오후 4시 반', '확인|todo-edit:move:방금:오후 4시 반|ask'],
    ['아니 모레', '확인|todo-edit:move:방금:2026-12-14|ask'], ['내일 말고 금요일', '확인|todo-edit:move:방금:2026-12-18|ask'],
    // 그만두는 말은 다시 하지 않는다 · 업체를 고친 말은 D-905 부터 방금 넣은 할 일의 업체를 바꾼다(한 번 누르게 — 다시 넣지 않는다)
    ['아니 다움에너지', '확인|todo-edit:client:방금|ask'], ['아니 됐어', '그대로|null'],
  ]
  const badFix = fix.filter(([b, w]) => fu(b, A) !== w).map(([b, w]) => `${b} → ${fu(b, A)} (기대 ${w})`)
  check(`D-904 고쳐 말한 때 ${fix.length}쌍 — 할 일을 넣은 뒤 '아니 4시로 · 3시 말고 4시 · 아니 모레' 는 방금 넣은 할 일의 시각 · 날짜(한 번 누르게) · 업체를 고친 말은 다시 넣지 않는다`, badFix.length === 0, badFix.join(' / '))
  // ④-2 아직 넣지 않은 할 일(넣을 할 일 판이 떠 있음) — 넣은 것이 없으니 '방금 넣은 할 일' 을 찾지 않고, 앞 말의 때를 바꿔 그 판을 다시 띄운다
  const pctx = { ...ctx, todoPending: true }
  const fp = (b: string, a = '내일 3시 한솔테크 미팅') => {
    const f = followUp(b, { q: a, at: 0 }, 1000, pctx)
    const p = plan(f ? f.text : b, f?.confirm ? { ...pctx, confirm: true } : pctx) as (P & { items?: { content?: string; date?: string; clientId: string | null }[]; ask?: boolean }) | null
    return `${f ? (f.confirm ? '확인' : '이어') : '그대로'}|${p?.kind === 'todo' ? `todo:${p.items?.map((i) => `${i.date} ${i.content}`).join(';')}${p.ask ? '|ask' : ''}` : k(p as P)}`
  }
  const pend: [string, string][] = [
    ['아니 4시로', '확인|todo:2026-12-13 4시 한솔테크 미팅|ask'], ['3시 말고 4시', '확인|todo:2026-12-13 4시 한솔테크 미팅|ask'], ['아니 오후 4시 반', '확인|todo:2026-12-13 오후 4시 반 한솔테크 미팅|ask'],
    ['아니 모레', '확인|todo:2026-12-14 3시 한솔테크 미팅|ask'], ['내일 말고 금요일', '확인|todo:2026-12-18 3시 한솔테크 미팅|ask'], ['아니 모레 4시', '확인|todo:2026-12-14 4시 한솔테크 미팅|ask'],
    ['그거 4시로 바꿔 줘', '확인|todo:2026-12-13 4시 한솔테크 미팅|ask'], ['모레로 옮겨 줘', '확인|todo:2026-12-14 3시 한솔테크 미팅|ask'], ['그거 다음 주 화요일로 옮겨 줘', '확인|todo:2026-12-15 3시 한솔테크 미팅|ask'],
    // 표시 · 끝내기는 넣은 뒤의 일 · 때가 아닌 것을 고친 말은 받지 않는다(방금 넣은 할 일로도 읽지 않는다)
    ['그거 중요 표시해 줘', '그대로|null'], ['아니 됐어', '그대로|null'],
    // D-905 업체를 고친 말은 그 판의 업체를 바꿔 다시
    ['아니 다움에너지', '확인|todo:2026-12-13 3시 다움에너지 미팅|ask'],
  ]
  const badPend = pend.filter(([b, w]) => fp(b) !== w).map(([b, w]) => `${b} → ${fp(b)} (기대 ${w})`)
  check(`D-904 아직 넣지 않은 할 일 ${pend.length}쌍 — 넣을 할 일 판이 떠 있을 때 '아니 4시로 · 모레로 옮겨 줘' 는 그 판의 때를 고쳐 다시(넣은 할 일을 찾지 않는다) · 표시 · 다른 것을 고친 말은 받지 않는다`, badPend.length === 0, badPend.join(' / '))
  // ⑤ 찾기 — ask 는 한 줄로 정해져도 바로 바꾸지 않는다
  const je = (id: string, content: string, createdAt: string, extra: Partial<JournalEntry> = {}) => ({ id, entryType: 'follow_up', content, dueDate: '2026-12-13', entryDate: T0, completed: false, completedAt: null, pinned: false, clientId: null, createdAt, ...extra }) as unknown as JournalEntry
  const list = [je('a', '세무사 통화', '2026-12-12T00:00:00.000Z'), je('b', '3시 한솔테크(주) 미팅', '2026-12-12T03:00:00.000Z', { clientId: 'cli_hansol' })]
  const now = Date.parse('2026-12-12T03:05:00.000Z')
  const rc = editCmd('방금 넣은 할 일 4시로 바꿔 줘', T0, cl)!
  const direct = match(rc, list, T0, () => '', now)
  const asked = match({ ...rc, ask: true }, list, T0, () => '', now)
  check('D-904 가리키는 말로 이어받은 할 일 고치기 — 한 줄로 정해져도 바로 바꾸지 않고 그 줄을 고르게(ask) · 분명히 말한 것은 예전처럼 바로', direct.picked.map((e) => e.id).join() === 'b' && asked.picked.length === 0 && asked.choices.map((e) => e.id).join() === 'b', JSON.stringify([direct.picked.map((e) => e.id), asked.picked.map((e) => e.id), asked.choices.map((e) => e.id)]))
  const later = Date.parse('2026-12-12T04:00:00.000Z')
  check("D-904 '그거' 로 이어받은 것은 10분 안에 넣은 할 일만(넣으려다 그만둔 뒤 한참 전에 넣은 다른 할 일을 가리키지 않는다) · 분명히 '방금 넣은 거' 라고 한 말은 예전처럼 하루 안", match({ ...rc, ask: true }, list, T0, () => '', later).choices.length === 0 && match(rc, list, T0, () => '', later).picked[0]?.id === 'b')
  const mk = editCmd('방금 넣은 거 중요 표시해 줘', T0, cl)
  const mk2 = editCmd('방금 넣은 세무사 통화 중요 표시해 줘', T0, cl)
  check("D-904 '방금 넣은 거 중요 표시해 줘' — 가장 최근에 넣은 할 일에 · '방금 넣은 세무사 통화 중요 표시해 줘' 는 낱말로(꾸미는 말은 낱말이 아니다 — 전에는 못 찾았다)", mk?.action === 'mark' && mk.recent === true && match(mk, list, T0, () => '', now).picked[0]?.id === 'b' && mk2?.action === 'mark' && mk2.words.join('+') === '세무사+통화' && match(mk2, list, T0, () => '', now).picked[0]?.id === 'a', JSON.stringify([mk, mk2?.words]))
  // ⑥ 한 번 누르는 판 — 바꾸기 전의 한 장('바꿨어요' 라고 쓰지 않는다 · 단추 하나)
  const rec = normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', contactPhone: '02-111-2222', status: 'waiting' } as never)
  const ed = editOutcome({ clientId: 'cli_hansol', field: 'contactPhone', value: '010-1111-2222', heard: '한솔테크(주) 전화 고치기' }, rec)
  const st = stageOutcome({ clientId: 'cli_hansol', stage: 'm2', heard: '한솔테크(주) 영업 단계 → 2차 미팅' }, rec)
  const edAsk = ed.type === 'write' ? askBeforeWrite(ed, rec.companyName) : null
  const stAsk = st.type === 'write' ? askBeforeWrite(st, rec.companyName) : null
  check('D-904 한 번 누르는 판 — 누구 것이 무엇에서 무엇으로 바뀌는지(전에 · 바꾼 뒤) · 단추 하나 · 아직 안 바꿨으니 "바꿨어요 · 옮겼어요" 라고 쓰지 않는다',
    !!edAsk && edAsk.title === '한솔테크(주) — 이렇게 바꿀까요?' && edAsk.rows.map((r) => r.label).join() === '전에,바꾼 뒤' && edAsk.rows[1].value === '010-1111-2222' && edAsk.actions?.length === 1 && edAsk.actions[0].id === APPLY_ACTION
    && !!stAsk && /옮길까요/.test(stAsk.title) && stAsk.actions?.[0].label === '이렇게 옮기기' && ![edAsk, stAsk].some((r) => /바꿨어요|옮겼어요|닫았어요/.test(JSON.stringify(r))),
    JSON.stringify([edAsk?.title, edAsk?.rows, stAsk?.title, stAsk?.notes]))
  // ⑦ 일을 넘기고 닫히는 곳은 이어받지 않는다(받는 대화창이 다시 읽으면 한 번 누르는 판 없이 하게 된다)
  const h = JSON.stringify(handoff('그거 4시로 바꿔 줘', T0, { allowAssistant: true, clients: cl, last: { q: A, at: Date.now() } }) ?? {})
  const h2 = JSON.stringify(handoff('그 업체 매출 30억으로 적어 줘', T0, { allowAssistant: true, clients: cl, last: { q: '한솔테크 전화번호 뭐야', at: Date.now() } }) ?? {})
  const dec = (x: string) => { try { return decodeURIComponent(x) } catch { return x } }
  check('D-904 일을 넘기는 곳은 방금 넣은 할 일 · 가리킨 업체의 적는 말로 고쳐 넘기지 않는다', !/방금 넣은/.test(dec(h)) && !/한솔테크\(주\) 매출/.test(dec(h2)), `${dec(h).slice(0, 160)} / ${dec(h2).slice(0, 160)}`)
}

// ---------- D-905 방금 적은 돈 · 방금 넣은 할 일의 업체를 고쳐 말하기 ----------
{
  const { planCommand: plan } = await import('../command/router')
  const { followUp } = await import('../command/followUp')
  const { commandHandoff: handoff } = await import('../command/handoff')
  const { moneyFixCommand, moneyFixCategory } = await import('../command/writeCommand')
  const { matchTodoEdit: match, todoEditCommand: editCmd, todoEditPatch: editPatch, todoEditDoneText: doneText } = await import('../homeAsk/todoEdit')
  const { undoOther, rememberUndo, forgetUndo } = await import('../command/lastUndo')
  const { normalizeClientOps } = await import('../clientOpsService')
  const cl = [normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)' }), normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지' })]
  const T0 = '2026-12-12'
  const ctx = { today: T0, clients: cl, aliases: {} }
  type C = { amount?: number; date?: string; name?: string; catWord?: string; noun?: string; ask?: boolean; action?: string; toClient?: string; recent?: boolean; time?: string; to?: string }
  type P = { kind: string; cmd?: C; items?: { content: string; date: string; clientId: string | null }[]; ask?: boolean } | null
  const k = (p: P): string => {
    if (!p) return 'null'
    const c = p.cmd
    if (p.kind === 'money-fix' && c) return `fix:${[c.amount !== undefined ? `금액 ${c.amount}` : '', c.date ? `날 ${c.date}` : '', c.name ? `이름 ${c.name}` : '', c.catWord && c.catWord !== c.name ? `분류 ${c.catWord}` : ''].filter(Boolean).join(',')}${c.noun ? `(${c.noun})` : ''}${c.ask ? '|ask' : ''}`
    if (p.kind === 'todo-edit' && c) return `todo-edit:${c.action}${c.recent ? ':방금' : ''}${c.toClient ? `→${c.toClient}` : ''}${c.time ? `:${c.time}` : ''}${c.to ? `:${c.to}` : ''}${c.ask ? '|ask' : ''}`
    if (p.kind === 'todo') return `todo:${p.items?.map((i) => `${i.date} ${i.content}@${i.clientId ?? '없음'}`).join(';')}${p.ask ? '|ask' : ''}`
    return p.kind
  }
  // ① 길잡이 — '방금 적은 돈 …으로 고쳐 줘'(이어 묻기가 넘기는 꼴 · 분명히 말한 것도)
  const direct: [string, string][] = [
    ['방금 적은 돈 3만 원으로 고쳐 줘', 'fix:금액 30000'], ['방금 적은 비용 3만 원으로 바꿔 줘', 'fix:금액 30000(expense)'], ['방금 적은 매출 60만 원으로 고쳐 줘', 'fix:금액 600000(income)'],
    ['방금 적은 거 3만 원으로 고쳐 줘', 'fix:금액 30000'], ['방금 적은 돈 어제로 고쳐 줘', 'fix:날 2026-12-11'], ['방금 적은 돈 지난주 금요일로 고쳐 줘', 'fix:날 2026-12-04'],
    ['방금 적은 돈 식비로 바꿔 줘', 'fix:분류 식비'], ['방금 적은 돈 주차비로 고쳐 줘', 'fix:이름 주차비'], ['방금 적은 돈 금액 3만 원으로 바꿔 줘', 'fix:금액 30000'],
    // 할 일 · 묻는 말 · 하지 말라는 말 · 모르는 낱말은 받지 않는다
    ['방금 넣은 거 내일로 바꿔 줘', 'todo-edit:move:방금:2026-12-13'], ['방금 적은 돈 얼마야', 'null'], ['방금 적은 돈 3만 원으로 고치지 마', 'null'], ['방금 적은 돈 3만 원으로 고쳐도 돼?', 'null'], ['방금 적은 돈 바나나로 바꿔 줘', 'null'],
    ['방금 넣은 할 일 다움에너지로 바꿔 줘', 'todo-edit:client:방금→cli_daum'], ['방금 넣은 할 일 업체 다움에너지로 바꿔 줘', 'todo-edit:client:방금→cli_daum'],
    // 업체를 바꾸는 말이 아닌 것은 그대로
    ['방금 넣은 할 일 내일로 옮겨 줘', 'todo-edit:move:방금:2026-12-13'], ['방금 넣은 할 일 4시로 바꿔 줘', 'todo-edit:move:방금:4시'],
  ]
  const badDirect = direct.filter(([q, w]) => k(plan(q, ctx) as P).replace(/^(todo-edit:move:방금)(:4시|:2026-12-13).*$/, '$1$2') !== w).map(([q, w]) => `${q} → ${k(plan(q, ctx) as P)} (기대 ${w})`)
  check(`D-905 길잡이 ${direct.length}문장 — '방금 적은 돈 …으로 고쳐 줘' 금액 · 날짜(지난 날) · 이름 · 분류 · 종류 · '방금 넣은 할 일 다움에너지로 바꿔 줘' 업체 · 할 일 · 묻는 말 · 하지 말라는 말은 받지 않는다`, badDirect.length === 0, badDirect.join(' / '))
  check('D-905 분류 정하기 — 고칠 줄의 종류(비용 · 매출)로(그 종류에 없는 분류는 못 정함)', moneyFixCategory('식비', 'expense') === 'meal' && moneyFixCategory('교통', 'expense') === 'travel' && moneyFixCategory('기타', 'income') === 'etc' && moneyFixCategory('강의', 'income') === 'lecture' && moneyFixCategory('식비', 'income') === null && moneyFixCommand('방금 적은 돈 3만 원으로 고쳐 줘', T0)?.amount === 30000)
  // ② 이어 묻기 — 돈을 적은 바로 뒤
  const fu = (b: string, a: string, extra: Record<string, unknown> = {}) => {
    const c = { ...ctx, ...extra }
    const f = followUp(b, { q: a, at: 0 }, 1000, c)
    const p = plan(f ? f.text : b, f?.confirm ? { ...c, confirm: true } : c) as P
    return `${f ? (f.confirm ? '확인' : '이어') : '그대로'}|${k(p)}`
  }
  const A = '택시비 2만 원 적어 줘'
  const money: [string, string][] = [
    ['아니 3만 원', '확인|fix:금액 30000|ask'], ['2만 원 말고 3만 원', '확인|fix:금액 30000|ask'], ['아니 3만 원이야', '확인|fix:금액 30000|ask'], ['그거 3만 원으로 고쳐 줘', '확인|fix:금액 30000|ask'],
    ['3만 원으로 고쳐 줘', '확인|fix:금액 30000|ask'], ['금액 3만 원으로 바꿔 줘', '확인|fix:금액 30000|ask'], ['3만 원이야', '확인|fix:금액 30000|ask'], ['3만 원이었어', '확인|fix:금액 30000|ask'],
    ['아니 어제', '확인|fix:날 2026-12-11|ask'], ['그거 어제 쓴 거야', '확인|fix:날 2026-12-11|ask'], ['날짜 어제로 바꿔 줘', '확인|fix:날 2026-12-11|ask'], ['어제 쓴 거야', '확인|fix:날 2026-12-11|ask'],
    ['그거 식비로 바꿔 줘', '확인|fix:분류 식비|ask'], ['분류 식대로 바꿔 줘', '확인|fix:분류 식대|ask'], ['아니 주차비', '확인|fix:이름 주차비|ask'],
    // 그만두는 말 · 되돌리기 · 다른 이야기는 그대로
    ['아니 됐어', '그대로|null'], ['그거 취소해 줘', '그대로|undo'], ['그거 뭐야', '그대로|null'],
  ]
  const badMoney = money.filter(([b, w]) => fu(b, A) !== w).map(([b, w]) => `${b} → ${fu(b, A)} (기대 ${w})`)
  check(`D-905 돈을 적은 바로 뒤 ${money.length}쌍 — '아니 3만 원 · 그거 어제 쓴 거야 · 그거 식비로 바꿔 줘 · 아니 주차비' 는 방금 적은 돈을 고치는 말(한 번 누르게 · 다시 적지 않는다) · '아니 됐어 · 취소' 는 그대로`, badMoney.length === 0, badMoney.join(' / '))
  check("D-905 매출 · '썼어' 뒤에도 · 앞 말이 돈 적기가 아니면 이어받지 않는다", fu('아니 60만 원', '강의료 50만 원 매출로 적어 줘') === '확인|fix:금액 600000|ask' && fu('그거 지난주 금요일에 받은 거야', '강의료 50만 원 매출로 적어 줘') === '확인|fix:날 2026-12-04|ask' && fu('아니 3만 원', '택시비 2만 원 썼어') === '확인|fix:금액 30000|ask' && fu('아니 3만 원', '오늘 일정 뭐 있어') === '그대로|null' && fu('아니 3만 원', '한솔테크 전화번호 뭐야') === '그대로|null' && fu('3만 원으로 고쳐 줘', '한솔테크 미팅 내일 3시로 잡아 줘') === '그대로|null',
    [fu('아니 60만 원', '강의료 50만 원 매출로 적어 줘'), fu('아니 3만 원', '오늘 일정 뭐 있어'), fu('3만 원으로 고쳐 줘', '한솔테크 미팅 내일 3시로 잡아 줘')].join(' / '))
  // ③ 할 일의 업체 — 넣은 뒤면 방금 넣은 할 일 · 아직 판이면 그 판
  const B = '한솔테크 미팅 내일 3시로 잡아 줘'
  const todoC: [string, string, Record<string, unknown>?][] = [
    ['아니 다움에너지', '확인|todo-edit:client:방금→cli_daum|ask'], ['그거 다움에너지로 바꿔 줘', '확인|todo-edit:client:방금→cli_daum|ask'], ['업체 다움에너지로 바꿔 줘', '확인|todo-edit:client:방금→cli_daum|ask'],
    ['아니 됐어', '그대로|null'],
  ]
  const badTodoC = todoC.filter(([b, w]) => fu(b, B) !== w).map(([b, w]) => `${b} → ${fu(b, B)} (기대 ${w})`)
  const P0 = '내일 3시 한솔테크 미팅'
  const pend = (b: string, a = P0) => fu(b, a, { todoPending: true })
  check(`D-905 할 일을 넣은 바로 뒤 업체 ${todoC.length}쌍 — '아니 다움에너지 · 그거 다움에너지로 바꿔 줘' 는 방금 넣은 할 일의 업체(한 번 누르게)`, badTodoC.length === 0, badTodoC.join(' / '))
  check("D-905 아직 안 넣은 판 — '아니 다움에너지' 는 그 판의 업체를 바꿔 다시(넣은 할 일을 찾지 않는다) · 업체 없이 적은 약속이면 그 업체를 붙인다",
    pend('아니 다움에너지') === '확인|todo:2026-12-13 3시 다움에너지 미팅@cli_daum|ask' && pend('그거 다움에너지로 바꿔 줘') === '확인|todo:2026-12-13 3시 다움에너지 미팅@cli_daum|ask' && pend('아니 다움에너지', '내일 3시 미팅') === '확인|todo:2026-12-13 3시 다움에너지 미팅@cli_daum|ask',
    [pend('아니 다움에너지'), pend('그거 다움에너지로 바꿔 줘'), pend('아니 다움에너지', '내일 3시 미팅')].join(' / '))
  // ④ 업체 바꾸기 고친 칸 — 업체 칸 + 글 속의 옛 이름 · 되돌리기 글
  const je = { id: 'b', entryType: 'follow_up', content: '3시 한솔테크(주) 미팅', dueDate: '2026-12-13', entryDate: T0, completed: false, completedAt: null, pinned: false, clientId: 'cli_hansol', createdAt: '2026-12-12T03:00:00.000Z' } as unknown as JournalEntry
  const cc = editCmd('방금 넣은 할 일 다움에너지로 바꿔 줘', T0, cl)!
  const names = (id: string) => cl.find((c) => c.id === id)?.companyName ?? ''
  const pt = editPatch(cc, je, T0, names)
  const now = Date.parse('2026-12-12T03:05:00.000Z')
  check("D-905 업체 바꾸기 — 그 할 일의 업체 칸과 글 속의 옛 업체 이름('3시 한솔테크(주) 미팅' → '3시 다움에너지 미팅') · 날짜 · 끝냄은 그대로 · 방금 넣은 할 일 하나 · 알림 글",
    pt.clientId === 'cli_daum' && pt.content === '3시 다움에너지 미팅' && pt.dueDate === undefined && pt.completed === undefined && match(cc, [je], T0, names, now).picked[0]?.id === 'b' && doneText(cc, 1, T0) === '할 일 1개의 업체를 바꿨어요',
    JSON.stringify([pt, doneText(cc, 1, T0)]))
  // ⑤ 되돌리기 이름표 — '방금 적은 비용 지워 줘' 가 고친 비용을 되돌린다(다른 종류라고 막지 않는다)
  const r0 = async () => undefined
  rememberUndo('비용 고치기 — 택시비', r0)
  const sameKind = undoOther('cost') === '' && undoOther('todo') === '비용 고치기 — 택시비'
  forgetUndo(r0)
  check("D-905 되돌리기 이름표 '비용 고치기' 는 비용 — '방금 적은 비용 지워 줘' 가 되돌리고 · '방금 넣은 할 일 지워 줘' 는 막는다", sameKind)
  // ⑥ 일을 넘기는 곳은 고쳐 말한 것을 넘기지 않는다(받는 대화창이 판 없이 하게 된다)
  const dec = (x: string) => { try { return decodeURIComponent(x) } catch { return x } }
  const h = dec(JSON.stringify(handoff('아니 3만 원', T0, { allowAssistant: true, clients: cl, last: { q: A, at: Date.now() } }) ?? {}))
  check('D-905 일을 넘기는 곳은 고쳐 말한 돈을 넘기지 않는다', !/방금 적은 돈/.test(h), h.slice(0, 160))
}

// ---------------------------------------------------------------- D-906 먼저 알려 주기
{
  // ① 시각 읽기 — 할 일 글 맨 앞 · 업체 약속 글 끝
  const clocks: [string, number | null][] = [
    ['오후 3시 한솔테크 미팅', 900], ['3시 한솔테크 미팅', 900], ['3시 반 통화', 930], ['오전 10시 30분 은행', 630], ['10시 은행', 600], ['낮 12시 점심', 720], ['낮 1시 점심', 780],
    ['저녁 7시 모임', 1140], ['7시 모임', 1140], ['8시 출근 전 정리', 480], ['오후 3시~5시 교육', 900], ['15:00 회의', 900], ['09:30 회의', 570], ['14시 30분 미팅', 870],
    ['오전 12시 마감', 0], ['한솔테크 미팅', null], ['2시간 회의', null], ['3일 동안 출장', null],
  ]
  const badClock = clocks.filter(([t, w]) => todoClock(t) !== w).map(([t, w]) => `${t} → ${todoClock(t)} (기대 ${w})`)
  check(`D-906 할 일 글 맨 앞 시각 ${clocks.length}개 — 때 말 없는 1~7시는 오후 · 동안은 앞 시각 · '2시간 · 3일 동안' 은 시각이 아니다`, badClock.length === 0, badClock.join(' / '))
  check('D-906 시각 뗀 글 · 약속 글 끝 시각 · 시각 이름',
    withoutClock('오후 3시~5시 교육') === '교육' && withoutClock('15:00 회의') === '회의' && withoutClock('3시 반 한솔테크 통화') === '한솔테크 통화' &&
      meetClock('2차 미팅 · 오후 2시')?.clock === 840 && meetClock('2차 미팅 · 오후 2시')?.base === '2차 미팅' && meetClock('2차 미팅') === null &&
      clockLabel(900) === '오후 3시' && clockLabel(630) === '오전 10시 30분' && clockLabel(720) === '낮 12시' && noteClockOf('밤', 12, 0) === null,
    [withoutClock('오후 3시~5시 교육'), JSON.stringify(meetClock('2차 미팅 · 오후 2시')), clockLabel(630)].join(' / '))

  // ② 무엇을 알리나
  const D = '2026-12-13'
  const at = (h: number, m: number) => new Date(2026, 11, 13, h, m)
  const iso = (h: number, m: number) => at(h, m).toISOString()
  const ent = (id: string, content: string, extra: Record<string, unknown> = {}) => ({ id, workspaceId: null, ownerId: null, entryDate: D, entryType: 'follow_up', content, clientId: null, projectId: null, serviceKey: null, dueDate: D, pinned: false, completed: false, completedAt: null, createdAt: iso(7, 0), updatedAt: iso(7, 0), ...extra }) as unknown as JournalEntry
  const entries = [
    ent('a', '오후 3시 한솔테크 미팅', { clientId: 'cli_hansol' }),
    ent('b', '3시 반 다움에너지 통화', { clientId: 'cli_daum' }),
    ent('c', '10시 은행'),
    ent('d', '2시 50분 방금 적은 약속', { createdAt: iso(14, 40), updatedAt: iso(14, 40) }),
    ent('e', '오후 3시 끝낸 일', { completed: true }),
    ent('f', '오후 3시 내일 일', { dueDate: '2026-12-14' }),
    ent('g', '시각 없는 일'),
    ent('h', '오후 3시 매일 하는 일', { pinned: true, dueDate: '' }),
    ent('i', '어제 못 한 일', { dueDate: '2026-12-12' }),
  ]
  const clients = [
    { id: 'cli_hansol', companyName: '한솔테크(주)', nextAction: '2차 미팅 · 오후 3시', nextActionDueDate: D, updatedAt: iso(7, 0) },
    { id: 'cli_seon', companyName: '선한식품', nextAction: '계약서 설명 · 오후 3시 10분', nextActionDueDate: D, updatedAt: iso(7, 0) },
    { id: 'cli_old', companyName: '옛 업체', nextAction: '정리 · 오후 3시', nextActionDueDate: D, archivedAt: '2026-11-01', updatedAt: iso(7, 0) },
  ]
  const on = { ...NOTIFY_DEFAULT, on: true }
  const brief = { title: '오늘 — 할 일 5개 · 늦은 것 1개', quiet: false }
  const ids = (now: Date, sent: string[] = [], pref = on, b: { title: string; quiet: boolean } | null = brief) => planNotices({ now, today: D, entries, clients, pref, sent: new Set(sent), brief: b }).map((x) => x.id.split(':').slice(0, 2).join(':'))
  const at245 = planNotices({ now: at(14, 45), today: D, entries, clients, pref: on, sent: new Set(), brief })
  const at305 = planNotices({ now: at(15, 5), today: D, entries, clients, pref: on, sent: new Set(['todo:a:2026-12-13:900', 'meet:cli_seon:2026-12-13:910']), brief })
  check("D-906 2시 45분(30분 전) — 3시 한솔테크 미팅 · 3시 10분 선한식품 약속만(같은 업체 · 같은 시각의 약속은 할 일 하나로 · 업체 이름이 글에 있으면 다시 안 붙임 · 끝낸 일 · 내일 일 · 매일 하는 일 · 보관한 업체 · 알릴 때가 된 뒤에 적은 일 0) · 이른 것부터 · 아침 한 장은 지난 뒤라 0 · 3시 반 통화는 3시부터",
    JSON.stringify(at245.map((x) => x.id.split(':').slice(0, 2).join(':'))) === JSON.stringify(['todo:a', 'meet:cli_seon']) &&
      at245[0].title === '15분 뒤 · 오후 3시' && at245[0].body === '한솔테크 미팅' && at245[0].url === '/' && at245[1].body === '선한식품 · 계약서 설명' && at245[1].url === '/ops/clients/cli_seon' &&
      at305.length === 1 && at305[0].id === 'todo:b:2026-12-13:930' && at305[0].title === '25분 뒤 · 오후 3시 30분' && at305[0].body === '다움에너지 통화',
    JSON.stringify([at245, at305]))
  check('D-906 이미 보낸 것은 다시 0 · 시각이 지나면 0 · 아직 이르면 0 · 끈 설정 · 약속 알림 끔(0분)',
    ids(at(14, 45), ['todo:a:2026-12-13:900', 'meet:cli_seon:2026-12-13:910', 'todo:b:2026-12-13:930']).length === 0 && ids(at(15, 31)).length === 0 && ids(at(14, 29)).length === 0 &&
      ids(at(14, 45), [], { ...on, on: false }).length === 0 && ids(at(14, 45), [], { ...on, ahead: 0 }).length === 0 && JSON.stringify(ids(at(14, 30), [], { ...on, ahead: 30 })) === JSON.stringify(['todo:a']),
    [ids(at(15, 31)), ids(at(14, 29)), ids(at(14, 30))].map((x) => JSON.stringify(x)).join(' / '))
  const m = planNotices({ now: at(8, 30), today: D, entries, clients, pref: on, sent: new Set(), brief })
  check("D-906 아침 한 장 — 8시 30분부터 네 시간 안 하루 한 번 · 글은 브리핑 머리 글 그대로 · 누르면 '오늘 브리핑해 줘' · 잡힌 일 없는 날 · 아침 끔 · 이른 때 · 점심 넘으면 0",
    m.length === 1 && m[0].id === 'morning:2026-12-13' && m[0].title === '오늘 아침 한 장' && m[0].body === brief.title && m[0].url === MORNING_URL && decodeURIComponent(MORNING_URL) === '/?ask=오늘 브리핑해 줘' &&
      ids(at(8, 29)).length === 0 && ids(at(12, 29))[0] === 'morning:2026-12-13' && ids(at(12, 31)).filter((x) => x.startsWith('morning')).length === 0 &&
      ids(at(9, 0), ['morning:2026-12-13']).length === 0 && ids(at(9, 0), [], on, { title: '오늘은 잡힌 일이 없어요', quiet: true }).length === 0 && ids(at(9, 0), [], { ...on, morning: '' }).length === 0,
    JSON.stringify(m))
  const many = Array.from({ length: 6 }, (_, i) => ent(`m${i}`, `오후 3시 일 ${i}`))
  const phone = planNotices({ now: at(14, 45), today: D, entries: [ent('p', '오후 3시 김민수 010-1234-5678 통화')], clients: [], pref: on, sent: new Set(), brief: null })
  check('D-906 잠금 화면 글에 전화번호 0(가림)', phone.length === 1 && phone[0].body === '김민수 (번호) 통화' && lockSafe('02-123-4567 · +82 10 1234 5678') === '(번호) · (번호)', JSON.stringify(phone))
  check('D-906 한 번에 셋까지(처음 켰을 때 줄줄이 뜨지 않게)', planNotices({ now: at(14, 45), today: D, entries: many, clients: [], pref: on, sent: new Set(), brief: null }).length === 3)
  check('D-906 앱 아이콘 숫자 = 늦은 할 일 + 오늘 남은 할 일(끝낸 일 · 내일 일 · 매일 하는 일 빼고)', badgeCountOf(entries, D) === 6, badgeCountOf(entries, D))
  // ③ 아침 한 장의 글 = '오늘 브리핑해 줘' 한 장의 머리 글(같은 함수 · 같은 재료)
  const rec = [normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', nextAction: '2차 미팅 · 오후 3시', nextActionDueDate: D } as Partial<ClientOpsRecord>)]
  const bt = briefResult(briefInputOf(D, entries, rec)).title
  check("D-906 아침 한 장 머리 글은 브리핑과 한 함수 — 숫자만(업체 · 사람 이름 0)", /^오늘 — 할 일 \d+개/.test(bt) && !/한솔/.test(bt), bt)

  // ④ 말
  const sctx = { today: '2026-12-12', clients: [{ id: 'cli_hansol', companyName: '한솔테크(주)' }] }
  const kind = (q: string) => {
    const p = planCommand(q, sctx) as { kind: string; cmd?: { key?: string; value?: string } } | null
    return p ? (p.kind === 'setting' ? `setting:${p.cmd?.key}:${p.cmd?.value}` : p.kind) : 'null'
  }
  const says: [string, string][] = [
    ['알림 켜 줘', 'setting:notify:on'], ['알림 좀 켜 주세요', 'setting:notify:on'], ['푸시 알림 받을래', 'setting:notify:on'], ['아침마다 알려 줘', 'setting:notify:on'], ['매일 아침 브리핑 보내 줘', 'setting:notify:on'],
    ['약속 있으면 미리 알려 줘', 'setting:notify:on'], ['먼저 알려 줘', 'setting:notify:on'],
    ['알림 꺼 줘', 'setting:notify:off'], ['알림 그만 보내', 'setting:notify:off'], ['먼저 알려 주지 마', 'setting:notify:off'], ['아침 브리핑 그만 보내 줘', 'setting:notify:off'],
    // 하지 말라는 말 · 해도 되냐 · 묻는 말 · 지금 한 장
    ['알림 켜지 마', 'null'], ['알림 켜도 돼?', 'null'], ['알림 뭐 있어', 'inbox'], ['오늘 브리핑해 줘', 'brief'], ['아침 브리핑해 줘', 'brief'], ['오늘 할 일 알려 줘', 'schedule'],
  ]
  const badSay = says.filter(([q, w]) => kind(q) !== w).map(([q, w]) => `${q} → ${kind(q)} (기대 ${w})`)
  check(`D-906 말 ${says.length}개 — '알림 켜 줘 · 아침마다 알려 줘' 켬 · '알림 꺼 줘' 끔 · 하지 말라는 말 · 묻는 말 · '오늘 브리핑해 줘'(지금 한 장)는 예전 그대로`, badSay.length === 0, badSay.join(' / '))
  check("D-906 '알림 어떻게 켜' 는 하는 법 한 장(설정 줄로) · '알림 어디서 봐' 는 예전 그대로(알림 보는 곳)", howAsk('알림 어떻게 켜')?.key === 'fn-notify' && howAsk('알림 어떻게 켜')?.path === '/settings?focus=notify' && howAsk('알림 어디서 봐')?.key === 'fn-bell')
  check('D-906 설정 말 — settingCommand 가 직접 읽는다', settingCommand('알림 켜 줘')?.key === 'notify' && settingCommand('알림 꺼 줘')?.key === 'notify')
}

// ---------------------------------------------------------------- D-907 말로 여러 일정을 한꺼번에(대표가 겪은 것)
{
  const T = '2026-12-12'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cl }
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; items?: { content: string; date: string; kind: string; clientId: string | null }[]; ask?: boolean } | null
    if (!p || p.kind !== 'todo' || !p.items) return p ? p.kind : 'null'
    return p.items.map((i) => `${i.date.slice(5)} ${i.kind}${i.clientId ? ` ${i.clientId}` : ''} ${i.content}`).join(' | ') + (p.ask ? ' (ask)' : '')
  }
  const three = '12-12 personal 오후 5시 반 회사 전체 회의 | 12-12 personal 오후 7시 교육 | 12-12 personal 오후 9시 운동'
  const said: [string, string][] = [
    // 대표가 실제로 한 말(받아 적힌 꼴 · 쉼표 · 물음표가 있는 꼴)
    ['오늘 일정 좀 넣어줘. 일단 오후 5시 반에 회사 전체 회의 갈 거고, 그다음에 뭐였더라? 오후 7시에 교육이고, 9시에는 그 저걸로 갈 거야. 저 운동하러 갈 거야. 이거 3개 다 개인 일정이니까 개인 일정 넣어줘', three],
    ['오늘 일정 좀 넣어 줘 일단 오후 5시 반이고 회사 전체 회의 가야 되는 거고 그다음에 뭐 있고 있지 저녁 7시부터 교육 있고 9시 운동 갈 거야 3개 다 개인 일정이야 한번 넣어 볼래', '12-12 personal 오후 5시 반 회사 전체 회의 | 12-12 personal 저녁 7시 교육 | 12-12 personal 저녁 9시 운동'],
    ['오늘 일정 넣어 줘 오후 5시 반 회사 전체 회의 오후 7시 교육 9시 운동 다 개인 일정으로', three],
    // 시각마다 한 줄 · 업체 · 날짜 · 군말
    ['내일 일정 넣어 줘 10시에 한솔테크 미팅 있고 2시에 다움에너지 통화 4시에 세무사 미팅', '12-13 work cli_hansol 10시 한솔테크 미팅 | 12-13 work cli_daum 2시 다움에너지 통화 | 12-13 work 4시 세무사 미팅'],
    ['오늘 오후에 3시 반 은행 가고 5시에 서류 정리 7시 저녁 약속 넣어 줘', '12-12 work 오후 3시 반 은행 가기 | 12-12 work 5시 서류 정리 | 12-12 work 7시 저녁 약속'],
    ['음 내일 일정 좀 잡아 줘 2시 한솔테크 미팅이고 그다음에 4시에 다움에너지 대표님이랑 통화할 거야', '12-13 work cli_hansol 2시 한솔테크 미팅 | 12-13 work cli_daum 4시 다움에너지 대표님이랑 통화'],
    ['오늘 저녁 7시 헬스 9시 영어 공부 개인 일정으로 넣어 줘', '12-12 personal 저녁 7시 헬스 | 12-12 personal 저녁 9시 영어 공부'],
    ['회의 3시 교육 5시 넣어 줘', '12-12 work 3시 회의 | 12-12 work 5시 교육'],
    ['3시부터 5시까지 회의 그리고 6시 저녁 약속 넣어 줘', '12-12 work 3시~5시 회의 | 12-12 work 6시 저녁 약속'],
    ['오늘 일정 넣어 줘 일단 1시에 점심 먹고 3시에 한솔테크 가고 6시에 운동', '12-12 work 1시 점심 | 12-12 work cli_hansol 3시 한솔테크 가기 | 12-12 personal 6시 운동'],
    ['오늘 3시 한솔테크 미팅 5시 다움에너지 미팅 둘 다 업무로 넣어 줘', '12-12 work cli_hansol 3시 한솔테크 미팅 | 12-12 work cli_daum 5시 다움에너지 미팅'],
    ['오늘 일정 좀 넣어 줄래 오후 2시에 세무사 사무실 들러야 되고 4시에는 은행 가야 돼', '12-12 work 오후 2시 세무사 사무실 | 12-12 work 4시 은행'],
    ['내일 일정 추가해 줘 아침 8시 운동 10시 한솔테크 미팅 그리고 저녁 7시 가족 식사 운동이랑 식사는 개인 일정이야', '12-13 personal 아침 8시 운동 | 12-13 work cli_hansol 10시 한솔테크 미팅 | 12-13 personal 저녁 7시 가족 식사'],
    ['일정 넣어 줘 다음 주 월요일 10시 주간 회의 화요일 2시 한솔테크 방문', '12-14 work 10시 주간 회의 | 12-15 work cli_hansol 2시 한솔테크 방문'],
    // 예전 그대로(시각 하나 · '다음 약속' 의 다음 · 말끝 '있다')
    ['내일 오전 10시 한솔테크 미팅 넣어 줘', '12-13 work cli_hansol 오전 10시 한솔테크 미팅'],
    ['한솔테크 다음 약속 금요일 오후 2시로 잡아 줘', '12-18 work cli_hansol 오후 2시 한솔테크 다음 약속'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q.slice(0, 30)}… → ${show(q)} (기대 ${w})`)
  check(`D-907 말로 여러 일정 ${said.length}문장 — 시각마다 한 줄 · 군말('가야 되는 거고 · 있고 있지 · 한번 넣어 볼래') · 혼잣말 물음('뭐였더라?') · '그 저걸로' 는 다음 말 · 앞 시각의 오후 · '3개 다 개인 일정' 은 모두에 · '운동이랑 식사는' 은 그 둘만 · 시각 앞 요일은 그 줄로`, bad.length === 0, bad.join(' / '))
  // '볼래' 같은 꼬리만 남은 줄은 넣지 않는다 · 정리하고도 말 같은 줄이 남으면 판에서 한 번 누르게
  check("D-907 꼬리만 남은 줄('볼래') 0 · 정리하고도 받아 적힌 말 같은 줄이 남으면 한 번 누르게(ask)",
    !/볼래/.test(show('오늘 오후 3시 회의 넣어 줘 볼래')) && /\(ask\)$/.test(show('오늘 3시 회의 넣어 줘 그게 사실 좀 애매한데 일단 그렇게 해서 넣어 보는 거야 다들 그렇게 하잖아')) && !/\(ask\)/.test(show('오늘 일정 넣어 줘 오후 5시 반 회사 전체 회의 오후 7시 교육 9시 운동 다 개인 일정으로')),
    [show('오늘 오후 3시 회의 넣어 줘 볼래'), show('오늘 3시 회의 넣어 줘 그게 사실 좀 애매한데 일단 그렇게 해서 넣어 보는 거야 다들 그렇게 하잖아')])
  // 묻는 말 · 하지 말라는 말은 예전 그대로(혼잣말 물음표를 떼도 진짜 물음은 물음)
  check("D-907 진짜 물음 · 하지 말라는 말은 그대로 — '오늘 일정 뭐 있어?' · '오늘 3시 회의 넣어야 해?' · '5시 회의 7시 교육 넣지 마'",
    show('오늘 일정 뭐 있어?') !== 'todo' && !/회의/.test(show('오늘 3시 회의 넣어야 해?')) && !/교육/.test(show('5시 회의 7시 교육 넣지 마')),
    [show('오늘 일정 뭐 있어?'), show('오늘 3시 회의 넣어야 해?'), show('5시 회의 7시 교육 넣지 마')])
}

// ---------------------------------------------------------------- D-908 반복 할 일 말 · 길잡이 버그 둘
{
  const T = '2026-12-14' // 월요일
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cl }
  type It = { content: string; date: string; kind: string; clientId: string | null; daily: boolean; repeat?: { every: 'weekly' | 'biweekly' | 'monthly'; count: number } }
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; items?: It[]; ask?: boolean } | null
    if (!p || p.kind !== 'todo' || !p.items) return p ? p.kind : 'null'
    return p.items.map((i) => `${i.date.slice(5)}${i.repeat ? ` ${i.repeat.every}×${i.repeat.count}` : ''} ${i.kind}${i.clientId ? ` ${i.clientId}` : ''} ${i.content}`).join(' | ')
  }
  const said: [string, string][] = [
    ['매주 월요일 아침에 미수금 정리하라고 알려 줘', '12-14 weekly×12 work 아침 미수금 정리'],
    ['월요일마다 한솔테크 전화하라고 알려 줘', '12-14 weekly×12 work cli_hansol 한솔테크 전화'],
    ['매달 25일에 급여 이체하라고 알려 줘', '12-25 monthly×12 work 급여 이체'],
    ['매월 말일에 부가세 자료 정리 알려 줘', '12-31 monthly×12 work 부가세 자료 정리'],
    ['2주마다 금요일에 주간 보고 쓰라고 알려 줘', '12-18 biweekly×6 work 주간 보고 쓰기'],
    ['격주로 목요일 한솔테크 점검 방문 넣어 줘', '12-17 biweekly×6 work cli_hansol 한솔테크 점검 방문'],
    ['매주 수요일 3시 팀 회의 8번만 넣어 줘', '12-16 weekly×8 work 3시 팀 회의'],
    ['매주 금요일 운동 개인 일정으로 3달 동안 넣어 줘', '12-18 weekly×13 personal 운동'],
    ['매주 토요일 등산 연말까지 넣어 줘', '12-19 weekly×2 personal 등산'],
    ['다음 주부터 매주 화요일 2시 한솔테크 정기 미팅 넣어 줘', '12-22 weekly×12 work cli_hansol 2시 한솔테크 정기 미팅'],
    ['다음 달부터 매달 20일 4대보험 신고 알려 줘', '01-20 monthly×12 work 4대보험 신고'],
    ['일주일에 한 번 한솔테크 연락 넣어 줘', '12-14 weekly×12 work cli_hansol 한솔테크 연락'],
    ['주 1회 블로그 글 쓰기 넣어 줘', '12-14 weekly×12 work 블로그 글 쓰기'],
    ['매주 월요일하고 목요일 운동 넣어 줘', '12-14 weekly×12 personal 운동 | 12-17 weekly×12 personal 운동'],
    ['매주 월, 수, 금 아침 7시 수영 넣어 줘', '12-14 weekly×12 personal 아침 7시 수영 | 12-16 weekly×12 personal 아침 7시 수영 | 12-18 weekly×12 personal 아침 7시 수영'],
    ['매주 월요일 10시 주간 회의, 매주 금요일 4시 주간 보고 넣어 줘', '12-14 weekly×12 work 10시 주간 회의 | 12-18 weekly×12 work 4시 주간 보고'],
    // 때를 먼저 말하고 '알려 줘' 뒤에 할 일
    ['내일 3시에 알려 줘 한솔테크 전화', '12-15 work cli_hansol 3시 한솔테크 전화'],
    // 예전 그대로 — 매일 · 한 번
    ['매일 아침 9시에 메일 확인하라고 알려 줘', ' work 아침 9시 메일 확인'],
    ['금요일에 세금계산서 발행하라고 알려 줘', '12-18 work 세금계산서 발행'],
    ['월요일이랑 목요일 한솔테크 미팅 넣어 줘', '12-21 work cli_hansol 한솔테크 미팅 | 12-17 work cli_hansol 한솔테크 미팅'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-908 반복 할 일 말 ${said.length}문장 — 매주 · 요일마다 · 2주마다 · 격주 · 매달 · 매월 말일 · 몇 번 · 몇 달 동안 · 연말까지 · 다음 주(달)부터 · 요일 여럿 · 때 먼저 '알려 줘' 뒤에 할 일`, bad.length === 0, bad.join(' / '))
  // 날짜마다 한 줄 — 일정 화면의 반복(repeatDates)과 같은 날짜 · 매월 업무 마감은 주말 · 공휴일이면 그 전 평일 · 개인 일정 · 매주는 그대로
  const items = (q: string) => ((planCommand(q, ctx) as { items?: It[] } | null)?.items ?? []) as It[]
  const salary = todoDates(items('매달 25일에 급여 이체하라고 알려 줘')[0], T)
  const rent = todoDates(items('매월 25일 월세 내기 개인 일정으로 넣어 줘')[0], T)
  const gym = todoDates(items('매주 금요일 운동 개인 일정으로 넣어 줘')[0], T)
  check("D-908 날짜마다 한 줄 — 매달 25일 급여(업무)는 성탄절 12/25 → 12/24 · 일요일 4/25 → 4/23 · 개인 일정 월세는 그대로 25일 · 매주 금요일 운동은 성탄절에도 그대로",
    salary.length === 12 && salary[0] === '2026-12-24' && salary.includes('2027-04-23') && rent[0] === '2026-12-25' && rent.every((d) => d.endsWith('-25')) && gym.length === 12 && gym[1] === '2026-12-25',
    [salary.slice(0, 5), rent.slice(0, 3), gym.slice(0, 3)])
  check("D-908 판 요약 — 반복 줄은 '매주 12번 · 매월 12번'(넣을 날 하나로 세면 '매주 1' 로 읽혀 헷갈린다)",
    todoCommandSummary(items('매주 월요일 10시 주간 회의, 매달 25일 급여 이체 넣어 줘'), T) === '매주 12번 · 매월 12번', todoCommandSummary(items('매주 월요일 10시 주간 회의, 매달 25일 급여 이체 넣어 줘'), T))
  // 묻는 말 · 하지 말라는 말 · 다른 갈래는 그대로
  check("D-908 반복 낱말이 있어도 묻는 말 · 하지 말라는 말은 넣지 않는다 — '매주 월요일에 뭐 있어' · '매주 회의 넣지 마' · '매주 몇 번 운동해야 돼?' · '매달 25일 급여 얼마야'",
    show('매주 월요일에 뭐 있어') !== show('매주 월요일 회의 넣어 줘') && !/회의/.test(show('매주 회의 넣지 마')) && !/운동/.test(show('매주 몇 번 운동해야 돼?')) && show('매달 25일 급여 얼마야') === 'salary',
    [show('매주 월요일에 뭐 있어'), show('매주 회의 넣지 마'), show('매주 몇 번 운동해야 돼?'), show('매달 25일 급여 얼마야')])
  // 길잡이 버그 둘 — '끝나가는 거' 가 '잘 나가는 주제' 로 · 일정 + 준비를 이어 말한 것
  const kindOf = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; path?: string; ask?: { key?: string; doc?: { q?: string } }; query?: { prep?: boolean; from?: string } } | null
    return p ? `${p.kind}${p.path ? ` ${p.path}` : ''}${p.ask?.doc?.q ? ` ${p.ask.doc.q}` : ''}${p.query?.prep ? ` prep ${p.query.from}` : ''}` : 'null'
  }
  const routes: [string, string][] = [
    ['서류 유효기간 끝나가는 거 알려 줘', 'list soon'],
    ['서류 끝나가는 거 뭐 있어', 'list soon'],
    ['요즘 잘 나가는 주제 뭐야', 'open /marketing/youtube'],
    ['요즘 터지는 영상 보여 줘', 'open /marketing/youtube'],
    ['내일 일정 알려 주고 준비할 거 챙겨 줘', 'schedule prep 2026-12-15'],
    ['내일 일정 보여 주고 챙길 거 정리해 줘', 'schedule prep 2026-12-15'],
    ['내일 준비해 줘', 'schedule prep 2026-12-15'],
  ]
  const wrong = routes.filter(([q, w]) => kindOf(q) !== w).map(([q, w]) => `${q} → ${kindOf(q)} (기대 ${w})`)
  check(`D-908 길잡이 버그 둘 — '서류 유효기간 끝나가는 거' 는 곧 만료되는 서류(마케팅 화면 아님) · '내일 일정 알려 주고 준비할 거 챙겨 줘' 는 내일 준비 한 장 · 예전 '잘 나가는 주제' 그대로`, wrong.length === 0, wrong.join(' / '))
}

// ---------------------------------------------------------------- D-909 맡기기 — 끝까지 챙겨 줘 · 맡긴 일 어떻게 돼 가 · 다 되면 알림
{
  const T = '2026-12-14'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cl }
  const show = (q: string, c: Record<string, unknown> = ctx) => {
    const p = planCommand(q, c as never) as { kind: string; cmd?: { what?: string; svc?: string; clientId?: string; due?: string; ask?: boolean } } | null
    if (!p) return 'null'
    if (p.kind !== 'goal') return p.kind
    return `${p.cmd?.what}${p.cmd?.svc ? `:${p.cmd.svc}` : ''} ${p.cmd?.clientId}${p.cmd?.due ? ` ${p.cmd.due}` : ''}${p.cmd?.ask ? ' (ask)' : ''}`
  }
  const said: [string, string][] = [
    ['한솔테크 서류 다 받을 때까지 챙겨 줘', 'docs cli_hansol'],
    ['한솔테크 잔금 받을 때까지 챙겨 줘', 'money cli_hansol'],
    ['다움에너지 돈 다 들어올 때까지 챙겨 줘', 'money cli_daum'],
    ['한솔테크 성공보수 입금될 때까지 챙겨 줘', 'money cli_hansol'],
    ['한솔테크 계약까지 챙겨 줘', 'contract cli_hansol'],
    ['한솔테크 계약할 때까지 챙겨 줘', 'contract cli_hansol'],
    ['한솔테크 정책자금 끝까지 챙겨 줘', 'svc:policyFund cli_hansol'],
    ['한솔테크 벤처 인증 끝날 때까지 챙겨 줘', 'svc:venture cli_hansol'],
    ['한솔테크 끝까지 챙겨 줘', 'all cli_hansol'],
    ['금요일까지 한솔테크 서류 다 받게 챙겨 줘', 'docs cli_hansol 2026-12-18'],
    ['한솔테크 서류 받는 거 맡길게', 'docs cli_hansol'],
    // 받지 않는 것 — 업체를 모름 · 업무 칸에 없는 일 · 묻는 말 · 그냥 '챙겨 줘'
    ['서류 다 받을 때까지 챙겨 줘', 'null'],
    ['한솔테크 연구소 끝까지 챙겨 줘', 'null'],
    ['한솔테크 서류 어떻게 챙겨야 돼', 'null'],
    ['한솔테크 서류 챙겨 줘', 'null'],
    ['내일 준비할 거 챙겨 줘', 'null'],
    ['한솔테크 잔금 받았어', 'fee'],
    // 맡긴 일 보기
    ['맡긴 일 어떻게 돼 가', 'goals'],
    ['맡긴 일 뭐 있어', 'goals'],
    ['내가 맡긴 거 어디까지 왔어', 'goals'],
    ['챙기라고 한 거 어떻게 됐어', 'goals'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-909 맡기기 말 ${said.length}문장 — 서류 · 돈 · 계약 · 업무(정책자금 · 벤처) · 끝까지 · 기한 · 맡길게 · 맡긴 일 보기 / 업체를 모르거나 업무 칸에 없는 일 · 묻는 말 · 그냥 '챙겨 줘' 는 받지 않음`, bad.length === 0, bad.join(' / '))
  check("D-909 고른 업체에서 '서류 다 받을 때까지 챙겨 줘' 는 그 업체로 · 가리킨 말을 이어받은 것은 한 번 누르게(ask)",
    show('서류 다 받을 때까지 챙겨 줘', { ...ctx, focusClientId: 'cli_daum' }) === 'docs cli_daum' && show('한솔테크 서류 다 받을 때까지 챙겨 줘', { ...ctx, confirm: true }) === 'docs cli_hansol (ask)',
    [show('서류 다 받을 때까지 챙겨 줘', { ...ctx, focusClientId: 'cli_daum' }), show('한솔테크 서류 다 받을 때까지 챙겨 줘', { ...ctx, confirm: true })])
  check("D-909 맡긴 일 열쇠 — 'goal:docs · goal:svc:policyFund' 를 오가고, 모르는 업무 · 다른 값('personal')은 맡긴 일이 아니다",
    goalOfKey(goalKey({ what: 'svc', svc: 'policyFund' }))?.svc === 'policyFund' && goalOfKey('goal:docs')?.what === 'docs' && goalOfKey('goal:svc:nope') === null && goalOfKey('personal') === null && goalOfKey(null) === null)

  // 어디까지 왔나 — 그 화면의 값 그대로
  const req = { id: 'rq1', sentAt: '2026-12-10', sentAtIso: '2026-12-10T01:00:00.000Z', title: '서류 요청', items: [{ label: '대표님 생년월일', where: '', doneAt: '2026-12-11' }, { label: '임대차 계약 사본', where: '' }] }
  const docsRec = normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', docRequests: [req] } as never)
  const docs1 = goalState({ what: 'docs' }, docsRec, T)
  const docsRec2 = normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', docRequests: [{ ...req, items: req.items.map((x) => ({ ...x, doneAt: '2026-12-12' })) }] } as never)
  const docs2 = goalState({ what: 'docs' }, docsRec2, T)
  check("D-909 서류 — 요청한 서류 1/2 받음 · 4일째 · 남은 것 '임대차 계약 사본' → 다 받으면 다 됨(서류함 '요청한 서류' 와 같은 셈)",
    !docs1.done && /요청한 서류 1\/2 받음 · 4일째/.test(docs1.line) && docs1.left.join() === '임대차 계약 사본' && docs2.done, [docs1, docs2])
  const fee = (id: string, amount: number, due: string, got: string | null) => ({ id, serviceKey: null, kind: 'balance', label: id, amount, agentFee: null, agentName: '', agentPaidAt: null, dueDate: due, receivedAt: got, note: '' })
  const moneyRec = normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지', fees: [fee('계약금', 1000000, '2026-12-01', '2026-12-01'), fee('잔금', 2000000, '2026-12-10', null)] } as never)
  const money1 = goalState({ what: 'money' }, moneyRec, T)
  const money2 = goalState({ what: 'money' }, normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지', fees: [fee('계약금', 1000000, '2026-12-01', '2026-12-01'), fee('잔금', 2000000, '2026-12-10', '2026-12-13')] } as never), T)
  const money0 = goalState({ what: 'money' }, normalizeClientOps({ id: 'x', companyName: '빈곳' } as never), T)
  check("D-909 돈 — 받은 돈 100만원 · 남은 돈 200만원(받을 날 지난 돈) → 다 받으면 다 됨 · 받을 돈이 하나도 안 적힌 업체는 '다 됨' 이 아니라 적힌 것 없음(돈 탭과 같은 셈)",
    !money1.done && /받은 돈 100만원 · 남은 돈 200만원/.test(money1.line) && money1.left.some((x) => /받을 날 지난 돈 200만원/.test(x)) && money2.done && !money0.done && money0.empty === true, [money1, money2, money0])
  const svcBase = normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)' } as never)
  const svcRec = { ...svcBase, services: { ...svcBase.services, policyFund: { ...svcBase.services.policyFund, status: 'in_progress' as const, nextStep: '신청서 접수' } } }
  const svcDone = { ...svcBase, services: { ...svcBase.services, policyFund: { ...svcBase.services.policyFund, status: 'done' as const } } }
  const s1 = goalState({ what: 'svc', svc: 'policyFund' }, svcRec, T)
  const s2 = goalState({ what: 'svc', svc: 'policyFund' }, svcDone, T)
  const c1 = goalState({ what: 'contract' }, normalizeClientOps({ id: 'l', companyName: '잠재', status: 'waiting' } as never), T)
  const c2 = goalState({ what: 'contract' }, normalizeClientOps({ id: 'k', companyName: '계약', status: 'active' } as never), T)
  check("D-909 업무 · 계약 — 정책자금 '진행 중 · 다음: 신청서 접수' → 완료면 다 됨(업무 탭 그대로) · 잠재고객은 영업 단계 · 계약한 업체는 다 됨",
    !s1.done && /정책자금 — 진행 중/.test(s1.line) && s1.left.some((x) => /신청서 접수/.test(x)) && s2.done && !c1.done && /영업 단계/.test(c1.line) && c2.done, [s1, s2, c1, c2])

  // 맡긴 일 목록 · 알림
  const entry = (id: string, key: string, clientId: string, extra: Record<string, unknown> = {}) => ({ id, entryType: 'follow_up', content: `맡긴 일 · ${id}`, clientId, serviceKey: key, dueDate: '2026-12-28', completed: false, createdAt: '2026-12-14T01:00:00.000Z', entryDate: T, ...extra })
  const ents = [entry('g1', 'goal:docs', 'cli_hansol'), entry('g2', 'goal:money', 'cli_daum'), entry('g3', 'goal:money', 'cli_daum', { completed: true }), entry('t1', 'personal', 'cli_hansol')] as never[]
  const recs = [docsRec, { ...moneyRec, fees: moneyRec.fees.map((f) => ({ ...f, receivedAt: f.receivedAt ?? '2026-12-13' })) }]
  const rows = goalsOf(ents, recs, T)
  const card = goalListResult(ents, recs, T)
  const none = goalListResult([], recs, T)
  check("D-909 맡긴 일 목록 — 끝낸 할 일 · 다른 할 일은 빼고 2개 · 다 된 것(다움에너지 받을 돈) 맨 위 · 한 장 '맡긴 일 2개 — 1개는 다 됐어요' · 없으면 맡기는 말 보기",
    rows.length === 2 && rows[0].entry.id === 'g2' && rows[0].state?.done === true && rows[1].state?.done === false && card.title === '맡긴 일 2개 — 1개는 다 됐어요' && /다 됐어요/.test(card.rows[0].value) && none.title === '맡긴 일이 아직 없어요' && (none.says ?? []).length === 3,
    [rows.map((r) => [r.entry.id, r.state?.done]), card.title, card.rows, none.title])
  const pref = { on: true, morning: '08:30', ahead: 30 }
  const base = { now: new Date('2026-12-14T15:00:00+09:00'), today: T, entries: [], clients: [], pref, brief: null }
  const n1 = planNotices({ ...base, sent: new Set<string>(), goalsDone: [{ entryId: 'g2', name: '다움에너지', text: '받을 돈을 다 받았어요' }] } as never)
  const n2 = planNotices({ ...base, sent: new Set<string>(['goal:g2:2026-12-14']), goalsDone: [{ entryId: 'g2', name: '다움에너지', text: '받을 돈을 다 받았어요' }] } as never)
  check("D-909 다 된 맡긴 일 알림 — '맡긴 일이 끝났어요 · 다움에너지 — 받을 돈을 다 받았어요' → 누르면 오늘 대화창 '맡긴 일 어떻게 돼 가' · 오늘 보냈으면 다시 안 보냄",
    n1.length === 1 && n1[0].title === '맡긴 일이 끝났어요' && n1[0].body === '다움에너지 — 받을 돈을 다 받았어요' && n1[0].url === GOALS_URL && n2.length === 0, [n1, n2])
}

// ---------------------------------------------------------------- D-910 붙여 넣은 글 → 할 일 · 업체 기록
{
  const T = '2026-12-14'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cl }
  const show = (q: string, c: Record<string, unknown> = ctx) => {
    const p = planCommand(q, c as never) as { kind: string; cmd?: { items: { content: string; date: string; clientId: string | null }[]; note: { clientId: string } | null } } | null
    if (!p) return 'null'
    if (p.kind !== 'paste' || !p.cmd) return p.kind
    return `${p.cmd.items.map((i) => `${i.date.slice(5)}${i.clientId ? ` ${i.clientId}` : ''} ${i.content}`).join(' | ')}${p.cmd.note ? ` ‖ 기록 ${p.cmd.note.clientId}` : ''}`
  }
  const said: [string, string][] = [
    [
      '아래 내용 할 일로 넣어 줘\n1. **서류 준비**: 사업자등록증, 재무제표 3년치를 준비하세요.\n2. **정책자금 신청**: 중진공 온라인 신청 (마감 12월 20일)\n3. 대표님과 2차 미팅 일정 잡기',
      '12-14 서류 준비 — 사업자등록증, 재무제표 3년치 준비하기 | 12-20 정책자금 신청 — 중진공 온라인 신청 | 12-14 대표님과 2차 미팅 잡기',
    ],
    ['한솔테크 미팅 정리\n- 작년 매출 52억, 직원 18명\n- 내년에 청년 2명 뽑을 계획\n- 다음 주 화요일 오후 2시 2차 미팅\n- 사업계획서 초안 보내기\n이거 기록해 줘', '12-14 cli_hansol 사업계획서 초안 보내기 ‖ 기록 cli_hansol'],
    ['다음 단계:\n- 견적서 보내기\n- 계약서 검토\n- 세금계산서 발행\n- 다음 주 월요일 착수 회의', '12-14 견적서 보내기 | 12-14 계약서 검토 | 12-14 세금계산서 발행 | 12-21 착수 회의'],
    ['- [ ] 다움에너지 잔금 청구\n- [ ] 한솔테크 서류 요청\n- [x] 홈페이지 수정', '12-14 cli_daum 다움에너지 잔금 청구 | 12-14 cli_hansol 한솔테크 서류 요청'],
    ['할 일로 만들어 줘\n사업자등록증 받기\n통장 사본 받기', '12-14 사업자등록증 받기 | 12-14 통장 사본 받기'],
    // 받지 않는 것 — 이야기 글 · 다른 일을 시킨 글(요약) · 한 줄
    ['오늘 회의에서 나온 이야기\n대표님이 요즘 매출이 줄어서 걱정이 많으시다.\n정책자금은 내년 초에 다시 보자고 하셨다.', 'null'],
    ['이 글 요약해 줘\n1. 첫째 이유는 비용\n2. 둘째 이유는 시간', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q.slice(0, 20)}… → ${show(q)} (기대 ${w})`)
  check(`D-910 붙여 넣은 글 ${said.length}가지 — ChatGPT 번호 목록(말끝 '준비하세요' → '준비하기' · 괄호 속 마감 날짜) · 회의 정리 + '기록해 줘'(다음 약속 줄은 업체 기록으로 · 할 일 두 번 0) · 할 일 목록 꼴 · 체크 칸(한 것 [x] 빼고) / 이야기 글 · 요약해 달라는 글은 받지 않음`, bad.length === 0, bad.join(' / '))
  const one = planCommand('오늘 3시 회의 넣어 줘', ctx as never) as { kind: string } | null
  const focusNote = show('미팅 내용\n- 직원 20명으로 늘었음\n- 다음 달 설비 구매 예정\n업무 일기에 기록해 줘', { ...ctx, focusClientId: 'cli_daum' })
  check("D-910 한 줄 말은 예전 그대로(할 일 넣기) · 이름을 안 말한 기록은 고른 업체로 · 여러 줄이 이어 말하기로 쪼개지지 않음",
    one?.kind === 'todo' && / ‖ 기록 cli_daum$/.test(focusNote) && compoundParts('아래 할 일로 넣어 줘\n- 견적서 보내기\n- 계약서 검토', ctx as never) === null,
    [one?.kind, focusNote])
}

// ---------------------------------------------------------------- D-911 빈 곳 메우기 · D-912 성과 한 장
{
  const T = '2026-12-14'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cl }
  const show = (q: string) => {
    const p = planCommand(q, ctx as never) as { kind: string; items?: { content: string; date: string; clientId: string | null }[]; ask?: boolean | { span?: string }; cmd?: { target?: string } } | null
    if (!p) return 'null'
    if (p.kind === 'todo' && p.items) return `todo${p.ask === true ? '(ask)' : ''} ${p.items.map((i) => `${i.date.slice(5)}${i.clientId ? ` ${i.clientId}` : ''} ${i.content}`).join(' | ')}`
    if (p.kind === 'perf') return `perf ${(p.ask as { span: string }).span}`
    if (p.kind === 'refuse') return `refuse ${p.cmd?.target}`
    return p.kind
  }
  const said: [string, string][] = [
    ['다음 주에 다움에너지 미팅 잡아 줘', 'todo(ask) 12-14 cli_daum 다움에너지 미팅 날짜 잡기 — 다음 주'],
    ['다움에너지 대표님이랑 미팅 날짜 잡아 줘', 'todo(ask) 12-14 cli_daum 다움에너지 대표님 미팅 날짜 잡기'],
    ['세무사랑 통화 잡아 줘', 'todo(ask) 12-14 세무사 통화 날짜 잡기'],
    ['내일 3시 한솔테크 미팅 잡아 줘', 'todo 12-15 cli_hansol 3시 한솔테크 미팅'],
    ['미팅 잡아 줘', 'null'],
    ['미팅 잡지 마', 'null'],
    ['연락 안 한 지 오래된 고객한테 안부 문자 돌려 줘', 'refuse send'],
    ['이번 달 성과 알려 줘', 'perf month'],
    ['이번 달 실적 어때', 'perf month'],
    ['지난달 성과 보여 줘', 'perf lastMonth'],
    ['올해 성과', 'perf year'],
    ['내 성적표 보여 줘', 'perf month'],
    ['이번 달 결산 정리해 줘', 'null'],
    ['한솔테크 성과 보고서 열어 줘', 'open'],
    ['이번 달 매출 얼마야', 'money'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-911 · D-912 말 ${said.length}가지 — '다음 주에 ○○ 미팅 잡아 줘' 는 약속 잡기 할 일(한 번 누르게 · 시각을 말하면 예전 그대로) · '안부 문자 돌려 줘' 는 보내지 않고 문구 길 · '이번 달 성과 · 지난달 실적 · 올해 성과' 한 장 / '결산' · 업체 성과 보고서 · 매출은 따로`, bad.length === 0, bad.join(' / '))
  // 성과 한 장 — 그 화면의 값 그대로 센다
  const rec = (id: string, extra: Record<string, unknown>) => normalizeClientOps({ id, companyName: id, ...extra } as never)
  const recs = [
    rec('계약A', { status: 'active', contract: { signedAt: '2026-12-03' }, createdAt: '2026-12-02T01:00:00.000Z', docUploads: [{ id: 'u1', at: '2026-12-05T03:00:00.000Z', files: 3, placed: [], entered: [], flagged: [] }] }),
    rec('계약B', { status: 'active', contract: { signedAt: '2026-11-20' }, createdAt: '2026-11-01T01:00:00.000Z' }),
    rec('잠재C', { status: 'waiting', createdAt: '2026-12-10T01:00:00.000Z' }),
  ]
  const j = (id: string, extra: Record<string, unknown>) => ({ id, entryType: 'follow_up', content: id, clientId: null, serviceKey: null, dueDate: '', completed: false, completedAt: null, createdAt: '2026-12-01T00:00:00.000Z', entryDate: '2026-12-01', ...extra })
  const journal = [j('끝1', { completed: true, completedAt: '2026-12-04T05:00:00.000Z' }), j('끝2', { completed: true, completedAt: '2026-12-11T05:00:00.000Z', serviceKey: 'goal:docs' }), j('개인', { completed: true, completedAt: '2026-12-11T05:00:00.000Z', serviceKey: 'personal' }), j('지난달', { completed: true, completedAt: '2026-11-28T05:00:00.000Z' }), j('메모', { entryType: 'note', entryDate: '2026-12-09' })] as never[]
  const month = perfResult(perfAsk('이번 달 성과 알려 줘')!, { records: recs, journal, receivedOf: (ym) => (ym === '2026-12' ? 12_000_000 : ym === '2026-11' ? 5_000_000 : 0) }, T)
  const last = perfResult(perfAsk('지난달 성과')!, { records: recs, journal, receivedOf: (ym) => (ym === '2026-11' ? 5_000_000 : 0) }, T)
  const row = (r: typeof month, l: string) => r.rows.find((x) => x.label === l)?.value ?? ''
  check("D-912 이번 달 성과 — 들어온 돈 1,200만원(달 요약) · 계약 1건(계약A · 계약일 12/3) · 새 고객 2곳 · 끝낸 할 일 2개(개인 일정 빼고 · 맡긴 일 1개 끝) · 업체 기록 1건 · 받은 서류 3개 / 지난달은 500만원 · 계약 1건(계약B)",
    month.title === '12월 성과 — 들어온 돈 1,200만원 · 계약 1건 · 끝낸 일 2개' && /^1건 — 계약A/.test(row(month, '계약')) && row(month, '새 고객') === '2곳' && row(month, '끝낸 할 일') === '2개 · 맡긴 일 1개 끝' && /^1건/.test(row(month, '업체 기록')) && /^3개/.test(row(month, '받은 서류')) && /500만원/.test(last.title) && /계약B/.test(row(last, '계약')),
    [month.title, month.rows, last.title])
  const noMoney = perfResult(perfAsk('이번 달 성과')!, { records: [], journal: [], receivedOf: null }, T)
  check("D-912 매출 · 비용 기록을 못 읽으면 '못 읽었어요'(0원이라고 하지 않음) · 'OS 가 아껴 준 시간' 같은 어림은 없음", /읽지 못했어요/.test(noMoney.rows[0].value) && !/시간/.test(JSON.stringify(month.rows)), noMoney.rows[0])
  // 아침 한 장에 다 된 맡긴 일
  const doneRec = normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지', fees: [{ id: 'f', serviceKey: null, kind: 'balance', label: '잔금', amount: 1000000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-12-10', receivedAt: '2026-12-12', note: '' }] } as never)
  const goalEntry = { id: 'g9', entryType: 'follow_up', content: '맡긴 일 · 다움에너지 받을 돈 다 받기', clientId: 'cli_daum', serviceKey: 'goal:money', dueDate: '2026-12-28', completed: false, completedAt: null, createdAt: '2026-12-01T00:00:00.000Z', entryDate: '2026-12-01' } as never
  const brief = briefResult(briefInputOf(T, [goalEntry], [doneRec]))
  check("D-911 아침 한 장에 '맡긴 일 다 됨 1개 · 다움에너지 받을 돈을 다 받았어요' 한 줄 · 머리 글은 숫자만", brief.rows.some((r) => r.label === '맡긴 일 다 됨 1개' && /다움에너지 받을 돈을 다 받았어요/.test(r.value)) && /맡긴 일 다 됨 1개/.test(brief.title) && !/다움에너지/.test(brief.title), [brief.title, brief.rows])
}

// ---------------------------------------------------------------- D-913 쉼표 없이 이어 말한 목록
{
  const T = '2026-12-14'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }, { id: 'cli_seon', companyName: '선한식품' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: T, clients: cl } as never) as { kind: string; items?: { content: string; date: string; clientId: string | null }[]; ask?: boolean } | null
    if (!p || p.kind !== 'todo' || !p.items) return p ? p.kind : 'null'
    return p.items.map((i) => `${i.date.slice(5)}${i.clientId ? ` ${i.clientId}` : ''} ${i.content}`).join(' | ') + (p.ask ? ' (ask)' : '')
  }
  const said: [string, string][] = [
    ['견적서 보내기 계약서 검토 세금계산서 발행 넣어 줘', '12-14 견적서 보내기 | 12-14 계약서 검토 | 12-14 세금계산서 발행 (ask)'],
    ['내일 할 일에 은행 가기 서류 정리 대표님 통화 넣어 줘', '12-15 은행 가기 | 12-15 서류 정리 | 12-15 대표님 통화 (ask)'],
    ['오늘 할 일 넣어 줘 견적서 작성 계약서 검토 세금계산서 발행 그리고 은행 가기', '12-14 견적서 작성 | 12-14 계약서 검토 | 12-14 세금계산서 발행 | 12-14 은행 가기 (ask)'],
    ['한솔테크 서류 요청 다움에너지 잔금 청구 선한식품 계약서 발송 넣어 줘', '12-14 cli_hansol 한솔테크 서류 요청 | 12-14 cli_daum 다움에너지 잔금 청구 | 12-14 cli_seon 선한식품 계약서 발송 (ask)'],
    // 나누지 않는 것 — 일 낱말 둘 · 붙은 일 낱말 · 잇는 말 · 쉼표가 있는 말(예전 그대로)
    ['오늘 할 일에 미팅 준비 자료 정리 넣어 줘', '12-14 미팅 준비 자료 정리'],
    ['오늘 할 일에 계약서 검토 후 발송 넣어 줘', '12-14 계약서 검토 후 발송'],
    ['오늘 할 일에 서류 검토 요청 넣어 줘', '12-14 서류 검토 요청'],
    ['오늘 할 일에 견적서 보내기, 계약서 검토 넣어 줘', '12-14 견적서 보내기 | 12-14 계약서 검토'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-913 쉼표 없이 이어 말한 목록 ${said.length}가지 — 일 낱말 셋 넘게면 일마다 한 줄(판에서 한 번 누르게 · 업체는 줄마다) · '일정' 낱말이 없어도 '…넣어 줘' 면 / 일 낱말 둘 · 붙은 일 낱말 · 잇는 말('후') · 쉼표가 있는 말은 예전 그대로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-914 말 한마디 다듬기 — 토씨 글자로 끝나는 낱말 · 띄어 말한 요일 · 새 갈래 이어 묻기
{
  const T = '2026-12-14'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ctx = { today: T, clients: cl }
  const show = (q: string) => {
    const p = planCommand(q, ctx as never) as { kind: string; items?: { content: string; date: string; kind: string; repeat?: { every: string } }[] } | null
    if (!p) return 'null'
    if (p.kind !== 'todo' || !p.items) return p.kind
    return p.items.map((i) => `${i.date.slice(5)}${i.repeat ? ` ${i.repeat.every}` : ''} ${i.kind} ${i.content}`).join(' | ')
  }
  const said: [string, string][] = [
    ['내일 휴가 넣어 줘', '12-15 personal 휴가'],
    ['금요일 인사 평가 넣어 줘', '12-18 work 인사 평가'],
    ['내일 요가 넣어 줘', '12-15 personal 요가'],
    ['다음 주 월요일 연차 휴가 일정에 넣어 줘', '12-21 personal 연차 휴가'],
    ['내일 단가 협의 넣어 줘', '12-15 work 단가 협의'],
    ['내일 회의가 있어 일정에 넣어 줘', '12-15 work 회의'],
    ['매주 화요일 목요일 오전 10시 요가 넣어 줘', '12-15 weekly personal 오전 10시 요가 | 12-17 weekly personal 오전 10시 요가'],
    ['화요일 목요일 10시 회의 넣어 줘', '12-15 work 10시 회의 | 12-17 work 10시 회의'],
    ['한솔테크 잔금 들어올 때까지 신경 좀 써 줘', 'goal'],
    ['맡겨 둔 일 다 됐어?', 'goals'],
    ['맡긴 일 있어?', 'goals'],
    ['맡긴 일 현황 알려 주세요', 'goals'],
    ['한솔테크 메모 대표님이 내년 확장 계획 있음', 'memo'],
    ['한솔테크 메모 대표님 확장 계획 있어?', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-914 말 한마디 ${said.length}가지 — '휴가 · 평가 · 요가 · 단가' 의 끝 글자를 토씨로 떼지 않음(예전에는 '내일 휴가 넣어 줘' 가 통째로 빠지고 '인사 평' 이 들어갔다) · 휴가 · 연차는 개인 일정 · 띄어 말한 요일('화요일 목요일')은 요일마다 · 맡기기 · 맡긴 일 말끝 더 · '○○ 메모 … 있음' 은 메모(말끝을 '있어' 로 고쳐 읽어 묻는 말로 걸러지던 것)`, bad.length === 0, bad.join(' / '))
  const f1 = followUp('지난달은?', { q: '이번 달 성과 알려 줘', at: 0 }, 1000, ctx as never)
  const f2 = followUp('아니 지난달', { q: '이번 달 성과 알려 줘', at: 0 }, 1000, ctx as never)
  const f3 = followUp('올해는?', { q: '이번 달 성과 알려 줘', at: 0 }, 1000, ctx as never)
  check("D-914 성과 한 장 뒤 '지난달은? · 아니 지난달 · 올해는?' 은 그 기간 성과로(이어 묻기 · 고쳐 말하기 — readOnly 에 성과 · 맡긴 일)", f1?.text === '지난달 성과 알려 줘' && f2?.text === '지난달 성과 알려 줘' && f3?.text === '올해 성과 알려 줘', [f1?.text, f2?.text, f3?.text])
}

// ---------------------------------------------------------------- D-916 받아 적기에서 업체 이름이 조금 틀렸을 때
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }, { id: 'cli_seon', companyName: '선한식품' }, { id: 'cli_mirae', companyName: '미래바이오랩' }, { id: 'cli_wooil', companyName: '우일산업' }]
  const fx = (q: string) => {
    const f = nearClientFix(q, cl)
    return f ? `${f.fixed} [${f.clientId}]` : 'null'
  }
  const said: [string, string][] = [
    ['다음 에너지 잔금 받았어', '다움에너지 잔금 받았어 [cli_daum]'],
    ['다음에너지 서류 뭐 남았어', '다움에너지 서류 뭐 남았어 [cli_daum]'],
    ['한솔텍 전화번호 뭐야', '한솔테크 전화번호 뭐야 [cli_hansol]'],
    ['한설테크 미팅 내일 3시 넣어 줘', '한솔테크 미팅 내일 3시 넣어 줘 [cli_hansol]'],
    ['선안식품 전화번호', '선한식품 전화번호 [cli_seon]'],
    ['미래바이오렙에 서류 요청해 줘', '미래바이오랩에 서류 요청해 줘 [cli_mirae]'],
    // 짚지 않는 것 — 이름이 맞음 · 비슷한 업체가 둘 · 흔한 낱말
    ['선한식품 전화번호', 'null'],
    ['오늘 일정 뭐 있어', 'null'],
    ['다음 주 일정 알려 줘', 'null'],
    ['에너지 절약 방법', 'null'],
  ]
  const bad = said.filter(([q, w]) => fx(q) !== w).map(([q, w]) => `${q} → ${fx(q)} (기대 ${w})`)
  check(`D-916 받아 적기에서 조금 틀린 업체 이름 ${said.length}가지 — '다음 에너지 · 한솔텍 · 한설테크 · 선안식품 · 미래바이오렙' 은 고친 말을 내밀고(말없이 바꾸지 않음 — 판에서 한 번) · 맞는 이름 · 흔한 낱말은 짚지 않음`, bad.length === 0, bad.join(' / '))
  const two = nearClientFix('미래상자 서류 뭐 남았어', [...cl, { id: 'm1', companyName: '미래상사' }, { id: 'm2', companyName: '미래상지' }])
  check('D-916 비슷한 업체가 둘이면 짚지 않음(엉뚱한 업체로 가지 않게)', two === null, two)
}

// ---------------------------------------------------------------- D-917 앞선 AI 답을 '이거 할 일로 넣어 줘' 한 마디로
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const ref = (q: string) => {
    const r = answerRefAsk(q, cl)
    return r ? `${r.want}${r.clientId ? ` [${r.clientId}]` : ''}` : 'null'
  }
  const said: [string, string][] = [
    ['이거 할 일로 넣어 줘', 'todo'],
    ['방금 답 할 일로 넣어 줘', 'todo'],
    ['그거 다 할 일로 만들어 줘', 'todo'],
    ['위에 내용 일정에 넣어 줘', 'todo'],
    ['이거 한솔테크 기록에 남겨 줘', 'note [cli_hansol]'],
    ['방금 답 메모로 적어 줘', 'note'],
    // 받지 않는 것 — 가리키는 말이 없거나 다른 일
    ['할 일로 넣어 줘', 'null'],
    ['이거 무슨 뜻이야', 'null'],
    ['이거 다움에너지한테 보내 줘', 'null'],
    ['내일 3시 미팅 할 일로 넣어 줘', 'null'],
    ['그거 4시로 바꿔 줘', 'null'],
  ]
  const bad = said.filter(([q, w]) => ref(q) !== w).map(([q, w]) => `${q} → ${ref(q)} (기대 ${w})`)
  check(`D-917 앞선 답을 가리킨 말 ${said.length}가지 — '이거 · 방금 답 · 위에 내용' + 할 일로/기록에 만 받고 · 가리키는 말 없는 말 · 보내기 · 시각 고치기는 받지 않음`, bad.length === 0, bad.join(' / '))
  const ans = { headline: '정책자금 다음 단계예요', items: [{ title: '서류 준비', detail: '재무제표' }], next: ['재무제표 3년치 받기', '사업계획서 초안 작성하기', '금요일까지 중진공 온라인 신청'] }
  const todo = answerPaste(ans, { want: 'todo', clientId: null }, '2026-12-14', cl, {}, 'cli_hansol')
  check("D-917 '다음 할 일' 3개 → 넣을 할 일 3줄(그 대화의 업체 · '금요일까지' → 12/18) · 늘 한 번 누르게",
    !!todo && todo.items.length === 3 && todo.items.every((i) => i.clientId === 'cli_hansol') && todo.items[2].date === '2026-12-18' && /중진공 온라인 신청/.test(todo.items[2].content) && todo.asked === true,
    JSON.stringify(todo?.items.map((i) => [i.content, i.date, i.clientId])))
  const noNext = answerPaste({ headline: 'h', items: [{ title: '세무사 상담 잡기' }, { title: '견적서 다시 보내기' }] }, { want: 'todo', clientId: null }, '2026-12-14', cl)
  check("D-917 '다음 할 일' 이 없으면 항목 제목을 할 일로", !!noNext && noNext.items.length === 2 && /견적서 다시 보내기/.test(noNext.items[1].content), JSON.stringify(noNext?.items.map((i) => i.content)))
  const note = answerPaste(ans, { want: 'note', clientId: 'cli_hansol' }, '2026-12-14', cl)
  check('D-917 기록에 남기기 → 그 업체 메모(머리 · 항목 · 다음 할 일) · 할 일 0', !!note && note.items.length === 0 && note.note?.clientId === 'cli_hansol' && /정책자금 다음 단계예요/.test(note.note.memo) && /- 재무제표 3년치 받기/.test(note.note.memo), JSON.stringify(note))
  check('D-917 업체를 모르면 기록에 남기지 않음(엉뚱한 업체에 쓰지 않게)', answerPaste(ans, { want: 'note', clientId: null }, '2026-12-14', cl) === null)
  const plan = planCommand('이거 할 일로 넣어 줘', { today: '2026-12-14', clients: cl, aliases: {} } as never)
  check("D-917 길잡이 — '이거 할 일로 넣어 줘' 는 할 일 한 줄('이거')이 아니라 앞선 답 가리키기", plan?.kind === 'answer-ref', JSON.stringify(plan))
}

// ---------------------------------------------------------------- D-918 '30분 뒤에 · 이따 5시에 … 알려 줘' — 그 시각에 알림
{
  const T = '2026-12-14'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const now = 13 * 60 + 12
  const one = (q: string, n: number | null = now) => {
    const r = todoCommand(q, T, cl, {}, n ?? undefined)
    return r ? r.map((i) => `${i.date.slice(5)}${i.remind ? '🔔' : ''} ${i.content}${i.clientId ? ` [${i.clientId}]` : ''}`).join(' | ') : 'null'
  }
  const said: [string, string][] = [
    ['30분 뒤에 한솔테크 전화하라고 알려 줘', '12-14🔔 오후 1시 42분 한솔테크 전화 [cli_hansol]'],
    ['1시간 뒤에 알려 줘 세금계산서 발행', '12-14🔔 오후 2시 12분 세금계산서 발행'],
    ['1시간 반 뒤에 세무사 통화 알려 줘', '12-14🔔 오후 2시 42분 세무사 통화'],
    ['2시간 후에 견적서 보내라고 알려 줘', '12-14🔔 오후 3시 12분 견적서 보내기'],
    ['10분 있다가 알려 줘 물 마시기', '12-14🔔 오후 1시 22분 물 마시기'],
    ['이따 5시에 다움에너지 전화 알려 줘', '12-14🔔 오후 5시 다움에너지 전화 [cli_daum]'],
    ['이따 9시에 운동하라고 알려 줘', '12-14🔔 오후 9시 운동'],
    ['12시간 뒤에 알려 줘 약 먹기', '12-15🔔 오전 1시 12분 약 먹기'],
    ['금요일마다 이번 주 정리해 달라고 알려 줘', '12-18🔔 이번 주 정리'],
    ['30분 뒤에 회의 넣어 줘', '12-14 오후 1시 42분 회의'],
    // 받지 않는 것 — 묻는 말 · 번호 · 일정 묻기 · 시각 + 분 뒤가 아닌 말
    ['30분 뒤에 뭐 해', 'null'],
    ['1시간 뒤에 몇 시야', 'null'],
    ['3시에 뭐 있는지 알려 줘', 'null'],
    ['오늘 3시 일정 알려 줘', 'null'],
    ['한솔테크 전화번호 알려 줘', 'null'],
  ]
  const bad = said.filter(([q, w]) => one(q) !== w).map(([q, w]) => `${q} → ${one(q)} (기대 ${w})`)
  check(`D-918 몇 분 뒤 · 이따 알려 줘 ${said.length}가지 — 지금(오후 1시 12분) + 그만큼 → 할 일 글 맨 앞 시각 · 알림 표시 · 자정을 넘으면 내일 · '해 달라고' 는 떼고 / 묻는 말 · 번호 · 일정 묻기는 받지 않음`, bad.length === 0, bad.join(' / '))
  check("D-918 지금 시각을 모르면 '30분 뒤' 를 시각으로 바꾸지 않음(엉뚱한 시각에 넣지 않게)", one('30분 뒤에 한솔테크 전화하라고 알려 줘', null) === '12-14🔔 30분 뒤에 한솔테크 전화 [cli_hansol]', one('30분 뒤에 한솔테크 전화하라고 알려 줘', null))
  const p = planCommand('30분 뒤에 한솔테크 전화하라고 알려 줘', { today: T, clients: cl, nowMin: now } as never) as { kind: string; items?: { content: string }[] } | null
  check('D-918 길잡이도 같은 시각(ctx.nowMin)', p?.kind === 'todo' && p.items?.[0]?.content === '오후 1시 42분 한솔테크 전화', JSON.stringify(p))

  // 알림 — 알려 달라고 한 할 일은 그 시각에(30분 전이 아니라 · n분 전을 꺼 두어도)
  const D = '2026-12-14'
  const at = (h: number, m: number) => new Date(2026, 11, 14, h, m)
  const ent = (id: string, content: string, made: Date, extra: Record<string, unknown> = {}) => ({ id, workspaceId: null, ownerId: null, entryDate: D, entryType: 'follow_up', content, clientId: null, projectId: null, serviceKey: null, dueDate: D, pinned: false, completed: false, completedAt: null, createdAt: made.toISOString(), updatedAt: made.toISOString(), ...extra }) as unknown as JournalEntry
  const es = [ent('r1', '오후 1시 42분 한솔테크 전화', at(13, 12), { clientId: 'cli_hansol' }), ent('r2', '오후 1시 20분 지난 기록', at(13, 30)), ent('n1', '오후 1시 50분 보통 할 일', at(9, 0))]
  const rem = new Set(['r1', 'r2'])
  const on = { ...NOTIFY_DEFAULT, on: true }
  const ids = (h: number, m: number, pref = on) => planNotices({ now: at(h, m), today: D, entries: es, clients: [], pref, sent: new Set(), brief: null, remindIds: rem }).map((x) => `${x.id.split(':')[1]}${/알려 달라고/.test(x.title) ? '🔔' : ''}`).join(',')
  check("D-918 알림 — 알려 달라고 한 할 일은 그 시각 전(1시 20분 · 1시 41분)엔 0 · 1시 42분 ~ 51분에 '알려 달라고 하신 시각' 한 번 · 보통 할 일은 예전처럼 30분 전 · 지난 시각에 적은 기록은 알리지 않음",
    ids(13, 20) === 'n1' && ids(13, 41) === 'n1' && ids(13, 42) === 'r1🔔,n1' && ids(13, 51) === 'r1🔔' && ids(13, 52) === '',
    [ids(13, 20), ids(13, 41), ids(13, 42), ids(13, 51), ids(13, 52)].join(' / '))
  check("D-918 'n분 전 알림' 을 꺼 두어도(0) 알려 달라고 한 할 일은 그 시각에", ids(13, 45, { ...on, ahead: 0 }) === 'r1🔔', ids(13, 45, { ...on, ahead: 0 }))
}

// ---------------------------------------------------------------- D-919 미팅 · 통화 뒤 한 마디 → 그 업체 기록 판
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }, { id: 'cli_seon', companyName: '선한식품' }]
  const kind = (q: string, focus?: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, focusClientId: focus } as never) as { kind: string; cmd?: { note?: { clientId: string } | null; items?: unknown[] } } | null
    if (!p) return 'null'
    return p.kind === 'paste' ? `기록 ${p.cmd?.note?.clientId ?? '-'}${p.cmd?.items?.length ? ` + 할 일 ${p.cmd.items.length}` : ''}` : p.kind
  }
  const said: [string, string][] = [
    ['방금 한솔테크 미팅 끝났어 다음 주 화요일 2차 미팅 하기로 했어', '기록 cli_hansol'],
    ['한솔테크 미팅했는데 재무제표 보내 주기로 했어', '기록 cli_hansol + 할 일 1'],
    ['다움에너지 대표님이랑 통화했는데 다음 달에 계약하재', '기록 cli_daum'],
    ['선한식품 오늘 방문했어 직원 25명이래', '기록 cli_seon'],
    ['한솔테크 대표님 만났는데 내년에 청년 2명 뽑는대', '기록 cli_hansol'],
    ['한솔테크 담당자랑 통화했는데 서류는 다음 주에 보내 준대', '기록 cli_hansol + 할 일 1'],
    // 받지 않는 것 — 들은 것 없는 '했어'(할 일 끝내기) · 묻는 말 · 시키는 말 · 업체가 둘 · 안 했다는 말
    ['한솔테크 통화했어', 'todo-edit'],
    ['한솔테크 미팅했는데 어떻게 해야 돼', 'null'],
    ['다움에너지 통화했는데 계약하재 어떻게 생각해?', 'null'],
    ['한솔테크 미팅 안 했어', 'null'],
    ['한솔테크랑 다움에너지 미팅했는데 둘 다 계약하재', 'null'],
    ['미팅했는데 다음 달에 계약하재', 'null'],
    // '○○ 메모해 줘 …' 는 메모 길잡이(한 말 그대로 바로 적고 [되돌리기])가 받는다
    ['한솔테크 메모해 줘 대표님과 통화했고 재무제표는 금요일까지 주기로 함', 'memo'],
  ]
  const bad = said.filter(([q, w]) => kind(q) !== w).map(([q, w]) => `${q} → ${kind(q)} (기대 ${w})`)
  check(`D-919 만나고 온 한 마디 ${said.length}가지 — 업체 한 곳 + 만남 · 통화 + 들은 것 · 정한 것('하재 · 이래 · 뽑는대 · 하기로 했어')이면 그 업체 기록 판 / '○○ 통화했어' 만 · 묻는 말 · 업체 둘 · 안 했다는 말은 받지 않음`, bad.length === 0, bad.join(' / '))
  check('D-919 업체 이름을 안 말한 말은 고른 업체로', kind('미팅했는데 다음 달에 계약하재', 'cli_daum') === '기록 cli_daum', kind('미팅했는데 다음 달에 계약하재', 'cli_daum'))
}

// ---------------------------------------------------------------- D-920 할 일 넣기에서도 조금 틀린 업체 이름
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }, { id: 'cli_seon', companyName: '선한식품' }]
  const fx = (q: string) => {
    const r = fixTodoNames(todoCommand(q, '2026-12-14', cl) ?? [], cl)
    return `${r.fixed ? '고침 ' : ''}${r.items.map((i) => `${i.content}${i.clientId ? ` [${i.clientId}]` : ''}${i.nameFix ? ` ←${i.nameFix}` : ''}`).join(' | ')}`
  }
  const said: [string, string][] = [
    ['다음 에너지 미팅 내일 3시 넣어 줘', '고침 3시 다움에너지 미팅 [cli_daum] ←다음 에너지'],
    ['한솔텍 서류 요청 금요일에 넣어 줘', '고침 한솔테크 서류 요청 [cli_hansol] ←한솔텍'],
    ['선안식품 견적서 보내기 내일 일정에 넣어 줘', '고침 선한식품 견적서 보내기 [cli_seon] ←선안식품'],
    ['다움에너지 미팅 내일 3시 넣어 줘', '3시 다움에너지 미팅 [cli_daum]'],
    ['내일 에너지 절약 교육 넣어 줘', '에너지 절약 교육'],
    ['내일 운동 넣어 줘', '운동'],
  ]
  const bad = said.filter(([q, w]) => fx(q) !== w).map(([q, w]) => `${q} → ${fx(q)} (기대 ${w})`)
  check(`D-920 할 일 줄의 조금 틀린 업체 이름 ${said.length}가지 — 고친 이름 · 그 업체 · 들은 낱말을 달고(판에서 한 번 누르게) · 맞는 이름 · 흔한 낱말 · 개인 일은 그대로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-921 말 한마디 다듬기 2 — 바뀐 일정 소식 · 이번 주 뭐 해야 돼 · 안 끝난 일 · 업체 정리해 줘
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }, { id: 'cli_seon', companyName: '선한식품' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl } as never) as { kind: string; cmd?: { action?: string; to?: string; time?: string; ask?: boolean }; query?: { label?: string }; ask?: { fields?: string[] } } | null
    if (!p) return 'null'
    if (p.kind === 'todo-edit') return `옮기기 ${p.cmd?.to || p.cmd?.time}${p.cmd?.ask ? ' 한 번' : ''}`
    if (p.kind === 'schedule') return `일정 ${p.query?.label}`
    if (p.kind === 'client') return `업체 ${(p.ask?.fields ?? []).length > 3 ? '한눈에' : (p.ask?.fields ?? []).join(',')}`
    return p.kind
  }
  const said: [string, string][] = [
    ['한솔테크 미팅 다음 주로 미뤄졌어', '옮기기 2026-12-21 한 번'],
    ['다움에너지 미팅 3시에서 4시로 바뀌었어', '옮기기 4시 한 번'],
    ['세무사 미팅 금요일로 연기됐대', '옮기기 2026-12-18 한 번'],
    ['선한식품 방문 다음 주 화요일로 변경됐습니다', '옮기기 2026-12-22 한 번'],
    ['한솔테크 미팅 연기됐어', 'null'],
    ['한솔테크 미팅 다음 주로 미뤄졌어?', 'null'],
    ['이번 주 뭐 해야 돼', '일정 이번 주'],
    ['다음 주에 뭐 해야 하지', '일정 다음 주'],
    ['안 끝난 일 몇 개야', '일정 오늘'],
    ['아직 못 한 일 뭐야', '일정 밀린'],
    ['한솔테크 정리해 줘', '업체 한눈에'],
    ['한솔테크 한 장으로 정리해 줘', '업체 한눈에'],
    ['한솔테크 미팅 내용 정리해 줘', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-921 말 한마디 다듬기 ${said.length}가지 — '미뤄졌어 · 바뀌었어 · 연기됐대 · 변경됐습니다' 는 옮기기(소식이라 한 번 누르게 · 어디로가 없으면 받지 않음) · '이번 주 뭐 해야 돼' · '안 끝난 일' · '○○ 정리해 줘' 한눈에 / 미팅 내용 정리는 대화로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-922 시키지 않고 말한 할 일 · 약속 → 넣을 할 일 판(한 번 누르게)
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl } as never) as { kind: string; ask?: boolean; items?: { content: string; date: string; clientId: string | null }[] } | null
    if (!p) return 'null'
    if (p.kind !== 'todo') return p.kind
    return `${p.ask ? '판 ' : ''}${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}${i.clientId ? ` [${i.clientId}]` : ''}`).join(' | ')}`
  }
  const said: [string, string][] = [
    ['내일까지 견적서 보내야 돼', '판 12-15 견적서 보내기'],
    ['오늘 세무사한테 전화해야 돼', '판 12-14 세무사한테 전화하기'],
    ['다음 주에 다움에너지 계약서 보내야 함', '판 12-21 다움에너지 계약서 보내기 [cli_daum]'],
    ['한솔테크 견적서 보내야 하는데 까먹을 것 같아', '판 12-14 한솔테크 견적서 보내기 [cli_hansol]'],
    ['월말까지 부가세 자료 챙겨야 돼', '판 12-31 부가세 자료 챙기기'],
    ['다음 주 화요일 2시에 세무사 미팅 잡혔어', '판 12-22 2시 세무사 미팅'],
    ['한솔테크랑 내일 3시 미팅 잡혔어', '판 12-15 3시 한솔테크 미팅 [cli_hansol]'],
    ['금요일에 다움에너지 방문 예정이야', '판 12-18 다움에너지 방문 [cli_daum]'],
    // 받지 않는 것 — 묻는 말 · 조언 · 넣는/옮기는 말의 '…야 해' · 안 해도 된다는 말 · 들은 말
    ['오늘 뭐 해야 돼', 'schedule'],
    ['한솔테크 어떻게 해야 돼', 'null'],
    ['내일 미팅 일정에 넣어야 해', 'null'],
    ['세무사 통화 내일로 미뤄야 해', 'null'],
    ['견적서 안 보내도 돼', 'null'],
    ['대표님이 계약직 직원이 2명 있대, 다음 달 5일에 통화하기로 했어', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-922 시키지 않고 말한 할 일 · 약속 ${said.length}가지 — '…해야 돼 · 까먹을 것 같아 · 미팅 잡혔어 · 방문 예정이야' 는 넣을 할 일 판(한 번 누르게 · '보내야' → '보내기') / 묻는 말 · 조언 · 넣는 · 옮기는 말 · 안 해도 · 들은 말은 받지 않음`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-923 만나고 온 말 속 약속 → 할 일
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const pr = (q: string) => {
    const r = debriefCommand(q, cl, {}, null, '2026-12-14')
    return r ? r.items.map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ') || '-' : 'null'
  }
  const said: [string, string][] = [
    ['한솔테크 미팅했는데 재무제표 금요일까지 보내 주기로 했어', '12-18 한솔테크 재무제표 받기'],
    ['다움에너지 통화했는데 견적서 내일까지 보내 드리기로 했어', '12-15 다움에너지 견적서 보내기'],
    ['한솔테크 대표님 만났는데 사업계획서는 다음 주까지 제가 만들어 드리기로 했어', '12-25 한솔테크 사업계획서 만들어 보내기'],
    ['한솔테크 미팅했는데 대표님이 4대보험 명부 주기로 했고 다음 주 화요일 2차 미팅 하기로 했어', '12-14 한솔테크 4대보험 명부 받기'],
    ['한솔테크 담당자랑 통화했는데 서류는 다음 주에 보내 준대', '12-21 한솔테크 서류 받기'],
    ['한솔테크 미팅 끝났어 견적서 보내기로 했어', '12-14 한솔테크 견적서 보내기'],
    ['다움에너지 통화했는데 다음 달에 계약하재', '-'],
  ]
  const bad = said.filter(([q, w]) => pr(q) !== w).map(([q, w]) => `${q} → ${pr(q)} (기대 ${w})`)
  check(`D-923 만나고 온 말 속 약속 ${said.length}가지 — 그쪽이 주는 것('보내 주기로 · 주기로 · 보내 준대')은 '받기' · 내가 주는 것('드리기로 · 보내기로')은 '보내기' · 그 마디의 때 말 · 약속 낱말 없는 말은 할 일 0`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-924 업체 · 돈 말 다듬기 — 업체와 같이 말한 쓴 돈 · '주유 6만' · 미팅 몇 시 · 최근 기록 · 전화할 곳
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl } as never) as { kind: string; cmd?: { amount?: number; clientId?: string | null; ask?: boolean; date?: string }; ask?: { fields?: string[]; clientId?: string } } | null
    if (!p) return 'null'
    if (p.kind === 'money-write') return `돈 ${p.cmd?.amount} ${p.cmd?.date?.slice(5)}${p.cmd?.clientId ? ` [${p.cmd.clientId}]` : ''}${p.cmd?.ask ? ' 한 번' : ''}`
    if (p.kind === 'client') return `업체 ${(p.ask?.fields ?? []).join(',')}`
    return p.kind
  }
  const said: [string, string][] = [
    ['한솔테크 접대비 8만 원 썼어', '돈 80000 12-14 [cli_hansol] 한 번'],
    ['한솔테크 미팅 점심 4만 원 결제했어', '돈 40000 12-14 [cli_hansol] 한 번'],
    ['어제 주유 6만', '돈 60000 12-13 한 번'],
    ['다움에너지 미팅 몇 시야', '업체 next'],
    ['한솔테크 최근 기록', 'history'],
    ['오늘 전화할 곳', 'notices'],
    // 그대로인 것 — 업체 숫자 · 들은 말 · 업체 이름만 + '썼어'
    ['한솔테크 매출 30억으로 적어 줘', 'client-edit'],
    ['한솔테크 직원 급여 600만 원 나간대', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-924 업체 · 돈 말 ${said.length}가지 — 업체와 같이 말한 쓴 돈은 그 업체 비용(한 번 누르게) · '주유 6만'(원 없이) · '미팅 몇 시야' · '○○ 최근 기록' · '오늘 전화할 곳' / 업체 숫자 · 들은 말은 그대로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-925 매일 알려 달라고 한 할 일 — 날마다 그 시각에(오늘 했으면 안 알림)
{
  const D = '2026-12-14'
  const at = (h: number, m: number) => new Date(2026, 11, 14, h, m)
  const ent = (id: string, content: string, extra: Record<string, unknown> = {}) => ({ id, workspaceId: null, ownerId: null, entryDate: '2026-12-10', entryType: 'follow_up', content, clientId: null, projectId: null, serviceKey: null, dueDate: '', pinned: true, completed: false, completedAt: null, createdAt: new Date(2026, 11, 10, 8, 0).toISOString(), updatedAt: new Date(2026, 11, 10, 8, 0).toISOString(), ...extra }) as unknown as JournalEntry
  const es = [ent('d1', '아침 9시 약 먹기'), ent('d2', '아침 9시 스트레칭'), ent('d3', '아침 9시 오늘 한 일', { completed: true, completedAt: new Date(2026, 11, 14, 8, 50).toISOString() })]
  const on = { ...NOTIFY_DEFAULT, on: true }
  const ids = (h: number, m: number, rem = new Set(['d1', 'd3'])) => planNotices({ now: at(h, m), today: D, entries: es, clients: [], pref: on, sent: new Set(), brief: null, remindIds: rem }).map((x) => x.id.split(':')[1]).join(',')
  check("D-925 매일 알려 달라고 한 할 일 — 그 시각(9:00 ~ 9:09)에 날마다 · 알려 달라고 안 한 매일 할 일 · 오늘 이미 한 것은 안 알림 · 8:59 · 9:10 은 0",
    ids(9, 0) === 'd1' && ids(8, 59) === '' && ids(9, 10) === '' && ids(9, 5, new Set()) === '', [ids(9, 0), ids(8, 59), ids(9, 10)].join(' / '))
  const r = todoCommand('매일 아침 9시에 약 먹으라고 알려 줘', D, [])
  check("D-925 '매일 아침 9시에 약 먹으라고 알려 줘' → 매일 할 일 '아침 9시 약 먹기' · 알림 표시", !!r && r[0].daily === true && r[0].content === '아침 9시 약 먹기' && r[0].remind === true, JSON.stringify(r))
}

// ---------------------------------------------------------------- D-926 업체 이름을 같이 말한 일정 · 보낼 안내
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const show = (q: string, focus?: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, focusClientId: focus } as never) as { kind: string; query?: { label?: string; clientId?: string }; ask?: { kind?: string; clientId?: string; fields?: string[] } } | null
    if (!p) return 'null'
    if (p.kind === 'schedule') return `일정 ${p.query?.label}${p.query?.clientId ? ` [${p.query.clientId}]` : ''}`
    if (p.kind === 'client') return `업체 ${p.ask?.kind}${p.ask?.kind === 'info' ? ` ${(p.ask.fields ?? []).join(',')}` : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    ['내일 한솔테크 뭐 있어', '일정 내일 [cli_hansol]'],
    ['한솔테크 이번 주 일정', '일정 이번 주 [cli_hansol]'],
    ['한솔테크 보낼 안내 뭐 있어', '업체 text'],
    ['한솔테크한테 뭐 보내야 돼', '업체 text'],
    // 그대로인 것
    ['한솔테크 다음 미팅 언제야', '업체 info next'],
    ['오늘 보낼 안내 뭐 있어', 'notices'],
    ['한솔테크한테 뭐 보내면 좋을까', 'null'],
    ['한솔테크 챙길 거 뭐야', '업체 info next,docs,money'],
    ['한솔테크 챙겨야 할 거 있어', '업체 info next,docs,money'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-926 업체 이름을 같이 말한 일정 · 보낼 안내 ${said.length}가지 — '내일 ○○ 뭐 있어 · ○○ 이번 주 일정' 은 그 업체 것만 · '○○ 보낼 안내 · ○○한테 뭐 보내야 돼' 는 그 업체 안내 / 다음 미팅 · 오늘 보낼 안내 · 조언은 그대로`, bad.length === 0, bad.join(' / '))
  check("D-926 고른 업체가 있어도 '오늘 보낼 안내 뭐 있어' 는 전체 보낼 안내(예전 그대로)", show('오늘 보낼 안내 뭐 있어', 'cli_hansol') === 'notices', show('오늘 보낼 안내 뭐 있어', 'cli_hansol'))
}

// ---------------------------------------------------------------- D-927 알려 달라고 한 일 목록
{
  const asks = ['알려 달라고 한 거 뭐 있어', '알림 걸어 둔 거 보여 줘', '리마인더 뭐 있어', '알람 맞춰 놓은 거']
  const nots = ['알림 뭐 있어', '30분 뒤에 알려 줘', '알려 줘']
  check(`D-927 '알려 달라고 한 거 뭐 있어' 꼴 ${asks.length}가지는 받고 · '알림 뭐 있어'(지금 챙길 것) · 알려 달라는 말은 받지 않음`, asks.every(remindListAsk) && !nots.some(remindListAsk), [...asks, ...nots].map((q) => `${q}:${remindListAsk(q)}`).join(' / '))
  const T = '2026-12-14'
  const e = (id: string, content: string, extra: Record<string, unknown> = {}) => ({ id, workspaceId: null, ownerId: null, entryDate: T, entryType: 'follow_up', content, clientId: null, projectId: null, serviceKey: null, dueDate: T, pinned: false, completed: false, completedAt: null, createdAt: '', updatedAt: '', ...extra }) as unknown as JournalEntry
  const es = [e('a', '오후 3시 세무사 전화'), e('b', '아침 9시 약 먹기', { pinned: true, dueDate: '' }), e('c', '오후 2시 한솔테크 전화', { clientId: 'cli_hansol', dueDate: '2026-12-15' }), e('d', '끝낸 것', { completed: true }), e('x', '알려 달라고 안 한 것')]
  const r = remindListResult(es, new Set(['a', 'b', 'c', 'd']), [{ id: 'cli_hansol', companyName: '한솔테크(주)' }], T)
  check("D-927 목록 — 알려 달라고 한 것 가운데 안 끝난 것만(매일 → 오늘 → 내일 차례) · 끝낸 것 · 표시 없는 할 일은 빼고 · 업체 이름이 글에 있으면 겹쳐 쓰지 않음",
    r.title === '알려 달라고 하신 일 3개' && r.rows.map((x) => `${x.label}|${x.value}`).join(' / ') === '매일|아침 9시 약 먹기 / 오늘|오후 3시 세무사 전화 / 12/15|오후 2시 한솔테크 전화', r.rows.map((x) => `${x.label}|${x.value}`).join(' / '))
  check('D-927 없으면 없다고 + 해 볼 말', remindListResult([], new Set(), [], T).title === '알려 달라고 하신 일이 없어요')
  const p = planCommand('알려 달라고 한 거 뭐 있어', { today: T, clients: [] } as never)
  check('D-927 길잡이 — reminders', p?.kind === 'reminders', JSON.stringify(p))
}

// ---------------------------------------------------------------- D-928 바뀐 업체 정보 소식 → 그 칸 고치기(한 번 누르게)
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }, { id: 'cli_seon', companyName: '선한식품' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl } as never) as { kind: string; cmd?: { field?: string; value?: string; ask?: boolean } } | null
    if (!p) return 'null'
    if (p.kind === 'client-edit') return `고치기 ${p.cmd?.field}=${p.cmd?.value}${p.cmd?.ask ? ' 한 번' : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    ['한솔테크 담당자 김철수 과장으로 바뀌었어', '고치기 contactName=김철수 과장 한 번'],
    ['한솔테크 전화번호 바뀌었어 010-1234-5678', '고치기 contactPhone=010-1234-5678 한 번'],
    ['한솔테크 담당자 바뀌었어 이영희 대리', '고치기 contactName=이영희 대리 한 번'],
    ['다움에너지 사무실 이전했어 경기 성남시 분당구 판교로 2', '고치기 fact=경기 성남시 분당구 판교로 2 한 번'],
    ['한솔테크 직원 25명으로 늘었어', '고치기 employeeCount=25명 한 번'],
    // 받지 않는 것 — 새 값이 없음 · 할 일 시각 바뀜(할 일 옮기기) · 만나고 온 말(업체 기록)
    ['선한식품 대표 바뀌었대', 'null'],
    ['한솔테크 미팅 3시로 바뀌었어', 'todo-edit'],
    ['다움에너지 통화했는데 직원 30명으로 늘었대', 'paste'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-928 바뀐 업체 정보 소식 ${said.length}가지 — 새 값이 앞('…로 바뀌었어') · 뒤('바뀌었어 010-…') 어느 쪽이든 그 칸 고치기(한 번 누르게 · '이전했어' 는 주소) / 새 값 없음 · 할 일 시각 · 만나고 온 말은 그대로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-929 '적어 줘' 를 먼저 말하고 돈을 뒤에
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl } as never) as { kind: string; items?: unknown[]; cmd?: { amount?: number; kind?: string; date?: string; clientId?: string; sure?: boolean; ask?: boolean } } | null
    if (!p) return 'null'
    if (p.kind === 'fee') return `수금 ${p.cmd?.amount} [${p.cmd?.clientId}]${p.cmd?.sure === false ? ' 한 번' : ''}`
    if (p.kind === 'money-write') return `돈 ${p.cmd?.kind} ${p.cmd?.amount} ${p.cmd?.date?.slice(5)}${p.cmd?.ask ? ' 한 번' : ''}`
    return `${p.kind}${p.items ? ` ${p.items.length}줄` : ''}`
  }
  const said: [string, string][] = [
    ['오늘 들어온 돈 적어 줘 한솔테크 300만 원', '수금 3000000 [cli_hansol] 한 번'],
    ['쓴 돈 적어 줘 택시비 2만 원', '돈 expense 20000 12-14 한 번'],
    ['어제 비용 적어 줘 주유 6만 원', '돈 expense 60000 12-13 한 번'],
    ['매출 적어 줘 강의료 50만 원', '돈 income 500000 12-14 한 번'],
    ['할 일 적어 줘 견적서 보내기', 'todo 1줄'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-929 '…돈 적어 줘' 를 먼저 말한 말 ${said.length}가지 — 들어온 돈은 수금 확인 · 쓴 돈 · 비용 · 매출은 돈 적기(한 번 누르게 · 예전에는 할 일 두 줄) / '할 일 적어 줘 …' 는 그대로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-930 '30분 전에 알려 줘' · 평일 · 주말마다
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const one = (q: string) => {
    const r = todoCommand(q, '2026-12-14', cl, {}, 13 * 60 + 12)
    return r ? r.map((i) => `${i.date.slice(5)}${i.repeat ? '↻' : ''}${i.remind ? '🔔' : ''}${i.remindLead ? i.remindLead : ''} ${i.content}`).join(' | ') : 'null'
  }
  const said: [string, string][] = [
    ['내일 오후 3시 한솔테크 미팅 30분 전에 알려 줘', '12-15🔔30 오후 3시 한솔테크 미팅'],
    ['내일 3시 미팅 1시간 전에 알려 줘', '12-15🔔60 3시 미팅'],
    ['내일 3시 미팅 10분 전에 알림', '12-15🔔10 3시 미팅'],
    ['평일 아침 9시에 메일 확인하라고 알려 줘', '12-14↻🔔 아침 9시 메일 확인 | 12-15↻🔔 아침 9시 메일 확인 | 12-16↻🔔 아침 9시 메일 확인 | 12-17↻🔔 아침 9시 메일 확인 | 12-18↻🔔 아침 9시 메일 확인'],
    ['주말마다 장보기 알려 줘', '12-19↻🔔 장보기 | 12-20↻🔔 장보기'],
  ]
  const bad = said.filter(([q, w]) => one(q) !== w).map(([q, w]) => `${q} → ${one(q)} (기대 ${w})`)
  check(`D-930 앞서 알림 · 요일 묶음 ${said.length}가지 — '30분 · 1시간 전에 알려 줘' 는 그만큼 앞서(글에서는 뗌) · '평일' 은 월 ~ 금 · '주말마다' 는 토 · 일 매주`, bad.length === 0, bad.join(' / '))
  check("D-930 '주말에 뭐 있어' 는 예전 그대로 일정", planCommand('주말에 뭐 있어', { today: '2026-12-14', clients: [] } as never)?.kind === 'schedule')
  // 알림 — 30분 앞서
  const D = '2026-12-15'
  const at = (h: number, m: number) => new Date(2026, 11, 15, h, m)
  const ent = { id: 'L1', workspaceId: null, ownerId: null, entryDate: '2026-12-14', entryType: 'follow_up', content: '오후 3시 한솔테크 미팅', clientId: 'cli_hansol', projectId: null, serviceKey: null, dueDate: D, pinned: false, completed: false, completedAt: null, createdAt: new Date(2026, 11, 14, 13, 12).toISOString(), updatedAt: new Date(2026, 11, 14, 13, 12).toISOString() } as unknown as JournalEntry
  const on = { ...NOTIFY_DEFAULT, on: true, ahead: 0 }
  const n = (h: number, m: number) => planNotices({ now: at(h, m), today: D, entries: [ent], clients: [], pref: on, sent: new Set(), brief: null, remindIds: new Set(['L1']), remindLeads: new Map([['L1', 30]]) }).map((x) => x.title).join(',')
  check("D-930 알림 — '30분 전에 알려 줘' 는 2시 30분에 '30분 뒤 · 오후 3시'(그 전 · 3시에는 0)", n(14, 29) === '' && n(14, 30) === '30분 뒤 · 오후 3시' && n(15, 0) === '', [n(14, 29), n(14, 30), n(15, 0)].join(' / '))
}

// ---------------------------------------------------------------- D-931 이미 넣은 할 일에 알림 달기
{
  const T = '2026-12-14'
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const c = (q: string) => {
    const r = todoEditCommand(q, T, cl)
    return r ? `${r.action} ${r.lead ?? ''} [${r.words.join(',')}]${r.recent ? ' 방금' : ''}${r.clientId ? ` ${r.clientId}` : ''}` : 'null'
  }
  const said: [string, string][] = [
    ['한솔테크 미팅 1시간 전에 알려 줘', 'remind 60 [한솔테크,미팅] cli_hansol'],
    ['세무사 통화 10분 전에 알림', 'remind 10 [세무사,통화]'],
    ['방금 넣은 거 30분 전에 알려 줘', 'remind 30 [] 방금'],
    ['30분 전에 알려 줘', 'null'],
  ]
  const bad = said.filter(([q, w]) => c(q) !== w).map(([q, w]) => `${q} → ${c(q)} (기대 ${w})`)
  check(`D-931 이미 넣은 할 일에 알림 달기 ${said.length}가지 — '○○ 미팅 1시간 전에 알려 줘 · 10분 전에 알림 · 방금 넣은 거' / 무엇인지 안 말한 말은 받지 않음`, bad.length === 0, bad.join(' / '))
  const e = (id: string, content: string, extra: Record<string, unknown> = {}) => ({ id, workspaceId: null, ownerId: null, entryDate: T, entryType: 'follow_up', content, clientId: 'cli_hansol', projectId: null, serviceKey: null, dueDate: T, pinned: false, completed: false, completedAt: null, createdAt: '2026-12-14T00:00:00.000Z', updatedAt: '', ...extra }) as unknown as JournalEntry
  const es = [e('a', '오후 3시 한솔테크 미팅'), e('b', '한솔테크 미팅 자료 준비'), e('c', '오후 2시 한솔테크 미팅', { dueDate: '2026-12-10' })]
  const m = matchTodoEdit(todoEditCommand('한솔테크 미팅 1시간 전에 알려 줘', T, cl)!, es, T)
  check('D-931 시각이 있는 오늘 · 앞으로의 할 일만 고른다(시각 없는 것 · 지난 것은 빼고)', m.picked.map((x) => x.id).join(',') === 'a' && m.choices.length === 0, JSON.stringify({ p: m.picked.map((x) => x.id), c: m.choices.map((x) => x.id) }))
  check("D-931 다 한 뒤 글 — '할 일 1개에 1시간 전 알림을 걸었어요'", todoEditDoneText({ action: 'remind', to: '', lead: 60 }, 1, T) === '할 일 1개에 1시간 전 알림을 걸었어요', todoEditDoneText({ action: 'remind', to: '', lead: 60 }, 1, T))
}

// ---------------------------------------------------------------- D-932 '하루 · 이틀 전에 알려 줘'
{
  const r = todoCommand('금요일 오전 10시 세무사 미팅 하루 전에 알려 줘', '2026-12-14', [], {}, 792)
  check("D-932 '금요일 오전 10시 세무사 미팅 하루 전에 알려 줘' → 12/18 '오전 10시 세무사 미팅' · 하루 앞서(1440)", !!r && r[0].date === '2026-12-18' && r[0].content === '오전 10시 세무사 미팅' && r[0].remindLead === 1440, JSON.stringify(r))
  const e2 = todoEditCommand('한솔테크 미팅 이틀 전에 알려 줘', '2026-12-14', [{ id: 'cli_hansol', companyName: '한솔테크(주)' }])
  check("D-932 이미 넣은 약속 '이틀 전에 알려 줘' → 알림 달기 2880 · 다 한 뒤 글 '이틀 전 알림'", e2?.action === 'remind' && e2.lead === 2880 && todoEditDoneText({ action: 'remind', to: '', lead: 2880 }, 1, '2026-12-14') === '할 일 1개에 이틀 전 알림을 걸었어요', JSON.stringify(e2))
  const ent = { id: 'D1', workspaceId: null, ownerId: null, entryDate: '2026-12-14', entryType: 'follow_up', content: '오전 10시 세무사 미팅', clientId: null, projectId: null, serviceKey: null, dueDate: '2026-12-18', pinned: false, completed: false, completedAt: null, createdAt: new Date(2026, 11, 14, 13, 12).toISOString(), updatedAt: '' } as unknown as JournalEntry
  const on = { ...NOTIFY_DEFAULT, on: true, ahead: 0 }
  const n = (day: number, h: number, m: number) => planNotices({ now: new Date(2026, 11, day, h, m), today: `2026-12-${day}`, entries: [ent], clients: [], pref: on, sent: new Set(), brief: null, remindIds: new Set(['D1']), remindLeads: new Map([['D1', 1440]]) }).map((x) => x.title).join(',')
  check("D-932 알림 — 하루 전(12/17) 오전 10시에 '내일 · 오전 10시' · 그날(12/18) · 이틀 전(12/16)에는 0", n(17, 10, 0) === '내일 · 오전 10시' && n(18, 10, 0) === '' && n(16, 10, 0) === '' && n(17, 9, 59) === '', [n(17, 10, 0), n(18, 10, 0), n(16, 10, 0)].join(' / '))
}

// ---------------------------------------------------------------- D-933 걸어 둔 알림 거두기
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }]
  const c = (q: string) => {
    const r = planCommand(q, { today: '2026-12-14', clients: cl } as never) as { kind: string; cmd?: { action?: string; lead?: number; words?: string[] } } | null
    return !r ? 'null' : r.kind === 'todo-edit' ? `${r.cmd?.action} ${r.cmd?.lead} [${(r.cmd?.words ?? []).join(',')}]` : r.kind
  }
  const said: [string, string][] = [
    ['세무사 통화 알림 빼 줘', 'remind -1 [세무사,통화]'],
    ['한솔테크 미팅 알림 취소해 줘', 'remind -1 [한솔테크,미팅]'],
    ['알림 꺼 줘', 'setting'],
  ]
  const bad = said.filter(([q, w]) => c(q) !== w).map(([q, w]) => `${q} → ${c(q)} (기대 ${w})`)
  check(`D-933 '○○ 알림 빼 줘 · 취소해 줘' 는 그 할 일의 알림 거두기 · 무엇인지 안 말한 '알림 꺼 줘' 는 알림 설정 그대로`, bad.length === 0, bad.join(' / '))
  check("D-933 다 한 뒤 글 '할 일 1개의 알림을 뺐어요'", todoEditDoneText({ action: 'remind', to: '', lead: -1 }, 1, '2026-12-14') === '할 일 1개의 알림을 뺐어요')
}

// ---------------------------------------------------------------- D-934 말 한마디 다듬기 3 — '넣고 하루 전에 알려 줘' · '○○ 오늘 할 일' · '내일 연락해야 돼' · '지금 할 거'
{
  const cl = [{ id: 'cli_hansol', companyName: '한솔테크(주)' }, { id: 'cli_daum', companyName: '다움에너지' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 792 } as never) as { kind: string; ask?: boolean; items?: { content: string; date: string; remindLead?: number }[]; query?: { label?: string; clientId?: string } } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)}${i.remindLead ? `/${i.remindLead}` : ''} ${i.content}`).join(' | ')}`
    if (p.kind === 'schedule') return `일정 ${p.query?.label}${p.query?.clientId ? ` ${p.query.clientId}` : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    ['금요일 오전 10시 세무사 미팅 넣고 하루 전에 알려 줘', '할 일 12-18/1440 오전 10시 세무사 미팅'],
    ['내일 3시 한솔테크 미팅 넣고 30분 전에 알려 줘', '할 일 12-15/30 3시 한솔테크 미팅'],
    ['한솔테크 오늘 할 일', '일정 오늘 cli_hansol'],
    ['오늘 할 일', '일정 오늘'],
    ['내일 할 거', '일정 내일'],
    ['세무사한테 내일 연락해야 돼', '할 일? 12-15 세무사한테 연락하기'],
    ['지금 할 거 뭐야', '일정 오늘'],
    // 그대로인 것
    ['오늘 연락할 사람 누구야', 'notices'],
    ['한솔테크 미팅 1시간 전에 알려 줘', 'todo-edit'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-934 말 한마디 다듬기 3 ${said.length}가지 — '넣고 하루 · 30분 전에 알려 줘' 는 새 할 일 + 앞서 알림(있던 할 일 알림 달기가 아님) · '○○ 오늘 할 일 · 오늘 할 일 · 내일 할 거' 는 그날 일정 · '내일 연락해야 돼' 는 할 일 판 · '지금 할 거 뭐야' 는 오늘`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-935 만나고 온 말 — '보내 달래'(부탁 → 내가 보내기) · '맡기고 싶대'
{
  const cl = [{ id: 'c1', companyName: '대성기계' }, { id: 'c2', companyName: '미소카페' }]
  const pr = (q: string) => {
    const r = debriefCommand(q, cl, {}, null, '2026-12-14')
    return r ? `기록 ${r.note?.clientId}${r.items.length ? ` | ${r.items.map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}` : ''}` : 'null'
  }
  const said: [string, string][] = [
    ['대성기계 사장님이랑 통화했는데 다음 주에 견적 보내 달래', '기록 c1 | 12-21 대성기계 견적 보내기'],
    ['대성기계 통화했는데 사업자등록증 보내 달라고 했어', '기록 c1 | 12-14 대성기계 사업자등록증 보내기'],
    ['미소카페 방문했는데 인스타 운영 맡기고 싶대', '기록 c2'],
  ]
  const bad = said.filter(([q, w]) => pr(q) !== w).map(([q, w]) => `${q} → ${pr(q)} (기대 ${w})`)
  check(`D-935 만나고 온 말 ${said.length}가지 — '보내 달래 · 보내 달라고 했어' 는 그쪽 부탁이라 '○○ 보내기' 할 일 · '맡기고 싶대' 도 기록할 말`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-936 빈 시간 묻기 — '내일 3시에 시간 돼? · 목요일 오후 비어? · 이번 주 언제 비어?'
{
  const cl = [
    { id: 'c1', companyName: '대성기계', nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2026-12-15' },
    { id: 'c2', companyName: '미소카페' },
  ]
  const E = (id: string, content: string, dueDate: string) => ({ id, entryType: 'follow_up', content, dueDate, completed: false, clientId: null, createdAt: '2026-12-01T00:00:00Z' }) as unknown as JournalEntry
  const entries = [E('1', '오전 10시 세무사 통화', '2026-12-15'), E('2', '오후 3시~4시 반 견적 검토', '2026-12-15'), E('3', '견적서 보내기', '2026-12-15'), E('4', '오후 2시 교육', '2026-12-14'), E('6', '오전 11시 김과장 미팅', '2026-12-17')]
  const ans = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; query?: Parameters<typeof scheduleAnswer>[0] } | null
    if (!p || p.kind !== 'schedule' || !p.query?.free) return `안 읽음 ${p?.kind ?? 'null'}`
    return scheduleAnswer(p.query, entries, cl, '2026-12-14').title
  }
  const said: [string, string][] = [
    ['내일 3시에 시간 돼?', '내일 오후 3시에는 잡힌 일이 있어요(오후 3시 ~ 4시 30분) — 가까운 빈 때 오후 4시 30분 ~ 6시'],
    ['내일 10시 반에 시간 돼?', '내일 오전 10시 30분에는 잡힌 일이 있어요(오전 10시 ~ 11시) — 가까운 빈 때 오전 11시 ~ 오후 2시'],
    ['내일 오후 비어?', '내일 오후에 잡힌 일 2개 — 빈 때 낮 12시 ~ 오후 2시 · 오후 4시 30분 ~ 6시'],
    ['목요일 오후 비어?', '12/17 (목) 오후는 비어 있어요'],
    ['목요일 11시에 미팅 잡아도 돼?', '12/17 (목) 오전 11시에는 잡힌 일이 있어요(오전 11시 ~ 낮 12시) — 가까운 빈 때 오전 9시 ~ 11시'],
    ['내일 시간 돼?', '내일 약속 3개 — 빈 때 오전 9시 ~ 10시 · 오전 11시 ~ 오후 2시 · 오후 4시 30분 ~ 6시'],
    // 오늘은 지금(오전 10시)부터
    ['오늘 시간 돼?', '오늘 약속 1개 — 빈 때 오전 10시 ~ 오후 2시 · 오후 3시 ~ 6시'],
    ['3시에 시간 돼?', '오늘 오후 3시는 비어 있어요'],
    ['내일 점심 약속 없어?', '내일 점심은 비어 있어요'],
    ['다음 주 화요일 2시 가능해?', '12/22 (화) 오후 2시는 비어 있어요'],
    ['이번 주 언제 비어?', '이번 주 약속 없는 날 2일 — 12/16 (수) · 12/18 (금)'],
    ['다음 주 비는 날 있어?', '다음 주 약속 없는 날 4일 — 12/21 (월) · 12/22 (화) · 12/23 (수) · 12/24 (목)'],
    // 공휴일 · 주말은 그날을 물으면 한 줄로 알린다
    ['12월 25일 시간 돼?', '12/25 (금)은 시각을 정한 약속이 없어요 — 하루 비어 있어요'],
    // 받지 않는 것 — 안부일 수 있는 말 · 바쁘냐(그날 목록) · 넣는 말
    ['오늘 괜찮아?', '안 읽음 null'],
    ['오늘 바빠?', '안 읽음 schedule'],
    ['내일 3시에 한솔테크 미팅 넣어 줘', '안 읽음 todo'],
  ]
  const bad = said.filter(([q, w]) => ans(q) !== w).map(([q, w]) => `${q} → ${ans(q)} (기대 ${w})`)
  check(`D-936 빈 시간 묻기 ${said.length}가지 — 물은 시각에 잡힌 일 · 가까운 빈 때 · 그 때(오전 · 점심 · 오후 · 저녁) · 그날 빈 때 · 그 주 약속 없는 날(주말 · 공휴일 빼고) · 오늘은 지금부터 · 머리 글엔 시각만`, bad.length === 0, bad.join(' / '))
  // 머리 글 · AI 글에 할 일 글(사람 이름이 들 수 있다)을 싣지 않는다
  const r = scheduleAnswer({ from: '2026-12-17', to: '2026-12-17', label: '12/17 (목)', free: { at: 660 } }, entries, cl, '2026-12-14')
  // 이어 묻기 — 시각 · 날 · 주만 바꿔
  const fctx = { today: '2026-12-14', clients: cl, nowMin: 600 } as never
  const fu: [string, string, string][] = [
    ['내일 3시에 시간 돼?', '4시는?', '내일 4시에 시간 돼?'],
    ['내일 3시에 시간 돼?', '아니 4시', '내일 4시에 시간 돼?'],
    ['내일 3시에 시간 돼?', '모레는?', '모레 3시에 시간 돼?'],
    ['이번 주 언제 비어?', '다음 주는?', '다음 주 언제 비어?'],
  ]
  const fbad = fu.filter(([a, b, w]) => followUp(b, { q: a, at: 0 } as never, 1000, fctx)?.text !== w).map(([a, b, w]) => `${a} ▶ ${b} → ${followUp(b, { q: a, at: 0 } as never, 1000, fctx)?.text} (기대 ${w})`)
  check(`D-936 빈 시간 이어 묻기 ${fu.length}가지 — '4시는? · 아니 4시' 는 시각만 · '모레는? · 다음 주는?' 은 때만 바꿔`, fbad.length === 0, fbad.join(' / '))
  check('D-936 빈 시간 한 장 — 머리 글 · AI 글에 할 일 글 0(김과장은 줄에만)', !r.title.includes('김과장') && r.aiText === '' && (r.rows ?? []).some((x) => x.value.includes('김과장')), r.title)
}

// ---------------------------------------------------------------- D-937 일정 말 다듬기 — '지금 뭐 해야 돼 · 다음 약속 몇 시야 · 이번 주에 만날 업체 어디야'
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; query?: { label?: string; free?: unknown } } | null
    return !p ? 'null' : p.kind === 'schedule' ? `일정 ${p.query?.label}` : p.kind
  }
  const said: [string, string][] = [
    ['지금 뭐 해야 돼', '일정 오늘'],
    ['이제 뭐 해야 하지', '일정 오늘'],
    ['오늘 일정 다 끝났어?', '일정 오늘'],
    ['할 일 다 했나?', '일정 오늘'],
    ['다음 약속 몇 시야', '일정 앞으로 2주'],
    ['이번 주에 만날 업체 어디야', '일정 이번 주'],
    ['내일 만날 고객 누구야', '일정 내일'],
    ['내일 몇 시에 나가야 돼', '일정 내일'],
    // 그대로인 것 — 물음표 없는 끝내기 · 조언
    ['오늘 할 일 다 끝났어', 'todo-edit'],
    ['지금 뭐 하면 돼', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-937 일정 말 다듬기 ${said.length}가지 — '지금 · 이제 뭐 해야 돼' · '일정 다 끝났어?' · '다음 약속 몇 시야' · '만날 업체 어디야' · '몇 시에 나가야 돼' 는 일정 한 장(물음표 없는 '할 일 다 끝났어' 는 끝내기 그대로)`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-938 빈 시간을 물은 뒤 '그럼 그때 ○○ 미팅 넣어 줘' — 물은 날 · 시각으로(한 번 누르게)
{
  const cl = [{ id: 'c1', companyName: '한솔테크(주)' }]
  const ctx = { today: '2026-12-14', clients: cl, nowMin: 600 } as never
  const run = (a: string, b: string) => {
    const f = followUp(b, { q: a, at: 0 } as never, 1000, ctx)
    if (!f) return 'null'
    const p = planCommand(f.text, { ...(ctx as object), confirm: f.confirm } as never) as { kind: string; ask?: boolean; items?: { date: string; content: string; clientId?: string | null }[] } | null
    return `${f.confirm ? '한 번 ' : ''}${p?.kind}${p?.ask ? '?' : ''} ${(p?.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}${i.clientId ? ` [${i.clientId}]` : ''}`).join(' | ')}`
  }
  const said: [string, string, string][] = [
    ['내일 3시에 시간 돼?', '그럼 그때 한솔테크 미팅 넣어 줘', '한 번 todo? 12-15 오후 3시 한솔테크 미팅 [c1]'],
    ['내일 3시에 시간 돼?', '좋아 한솔테크 미팅 넣어 줘', '한 번 todo? 12-15 오후 3시 한솔테크 미팅 [c1]'],
    ['내일 3시에 시간 돼?', '그 시간에 세무사 통화 잡아 줘', '한 번 todo? 12-15 오후 3시 세무사 통화'],
    ['내일 3시에 시간 돼?', '그럼 4시에 한솔테크 미팅 넣어 줘', '한 번 todo? 12-15 4시 한솔테크 미팅 [c1]'],
    ['3시에 시간 돼?', '그럼 그때 세무사 미팅 넣어 줘', '한 번 todo? 12-14 오후 3시 세무사 미팅'],
    // 받지 않는 것 — 그때 · 그럼 없이 한 말 · 날을 새로 말한 말 · 시각 없이 물은 빈 시간
    ['내일 3시에 시간 돼?', '한솔테크 미팅 넣어 줘', 'null'],
    ['내일 3시에 시간 돼?', '그럼 금요일에 한솔테크 미팅 넣어 줘', 'null'],
    ['목요일 오후 비어?', '그럼 그때 한솔테크 미팅 넣어 줘', 'null'],
  ]
  const bad = said.filter(([a, b, w]) => run(a, b) !== w).map(([a, b, w]) => `${a} ▶ ${b} → ${run(a, b)} (기대 ${w})`)
  check(`D-938 빈 시간 뒤 '그럼 그때 ○○ 넣어 줘' ${said.length}가지 — 물은 날 · 시각으로 넣을 할 일(늘 한 번 누르게) · 그때 · 그럼 없으면 · 날을 새로 말하면 받지 않음`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-939 '다음 약속 몇 시야' — 바로 다음 약속 하나를 먼저
{
  const cl = [{ id: 'c1', companyName: '대성기계', nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2026-12-15' }]
  const E = (id: string, content: string, dueDate: string, extra: object = {}) => ({ id, entryType: 'follow_up', content, dueDate, completed: false, clientId: null, createdAt: '2026-12-01T00:00:00Z', ...extra }) as unknown as JournalEntry
  const entries = [E('1', '오전 10시 김과장 통화', '2026-12-15'), E('4', '오후 2시 교육', '2026-12-14'), E('5', '오전 9시 메일 확인', '', { pinned: true }), E('6', '견적서 보내기', '2026-12-14')]
  const ans = (q: string, now: number, es = entries, cs: typeof cl = cl) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cs, nowMin: now } as never) as { kind: string; query?: Parameters<typeof scheduleAnswer>[0] } | null
    return p?.kind === 'schedule' && p.query ? scheduleAnswer(p.query, es, cs, '2026-12-14') : null
  }
  const a = ans('다음 약속 몇 시야', 600)
  const b = ans('다음 일정 뭐야', 900)
  const c = ans('다음 미팅 언제야', 600, [E('6', '견적서 보내기', '2026-12-14')], [{ id: 'c1', companyName: '대성기계', nextAction: '', nextActionDueDate: '' }])
  check(
    "D-939 '다음 약속 몇 시야' → '다음 약속은 오늘 오후 2시예요 — 4시간 뒤'(지금 뒤로 가장 가까운 것 · 매일 하는 일 빼고 · 그다음 둘) · 지난 것은 건너뜀 · 시각 정한 것이 없으면 예전처럼 2주 목록 · 머리 글에 사람 이름 0",
    a?.title === '다음 약속은 오늘 오후 2시예요 — 4시간 뒤' && (a?.rows ?? []).length === 3 && !(a?.rows ?? []).some((r) => r.value.includes('메일 확인')) &&
      b?.title === '다음 약속은 내일 오전 10시예요' && !b.title.includes('김과장') && (b.rows ?? [])[0]?.value === '김과장 통화' &&
      !!c && !c.title.startsWith('다음 약속은'),
    [a?.title, b?.title, c?.title],
  )
}

// ---------------------------------------------------------------- D-940 말 한마디 다듬기 4
{
  const cl = [{ id: 'c1', companyName: '대성기계' }, { id: 'c2', companyName: '미소카페' }]
  const ctx = { today: '2026-12-14', clients: cl, nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; ask?: boolean; items?: { content: string; date: string; remind?: boolean }[]; cmd?: { op?: string; base?: number; pct?: number }; ask2?: unknown } & { ask?: unknown } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}${i.remind ? ' 🔔' : ''}`).join(' | ')}`
    if (p.kind === 'math') return `셈 ${p.cmd?.op} ${p.cmd?.base} ${p.cmd?.pct}`
    if (p.kind === 'list') return `목록 ${(p.ask as { key?: string; care?: string }).key} ${(p.ask as { care?: string }).care ?? ''}`.trim()
    return p.kind
  }
  const said: [string, string][] = [
    ['할 일 하나 추가 내일 은행 가기', '할 일 12-15 은행 가기'],
    ['일정 추가 금요일 3시 세무사 미팅', '할 일 12-18 3시 세무사 미팅'],
    ['할 일 추가 추가 서류 받기', '할 일 12-14 추가 서류 받기'],
    ['1억 3%는 얼마야', '셈 percent-of 100000000 3'],
    ['500만 원 3.3%면 얼마', '셈 percent-of 5000000 3.3'],
    ['요즘 연락 없는 고객', '목록 care quiet'],
    ['대성기계 방문 일정 잡아 줘', '할 일? 12-14 대성기계 방문 날짜 잡기'],
    ['10분 뒤에 알려 줘', '할 일 12-14 오전 10시 10분 알림 🔔'],
    ['내일 오전 9시에 알람 맞춰 줘', '할 일 12-15 오전 9시 알림 🔔'],
    // 그대로인 것 — 할 일이 있는 알림 · 날짜를 말한 방문 · 깨워 줘
    ['30분 뒤에 세무사 전화하라고 알려 줘', '할 일 12-14 오전 10시 30분 세무사 전화 🔔'],
    ['내일 대성기계 방문 일정 잡아 줘', '할 일 12-15 대성기계 방문'],
    ['내일 아침에 깨워 줘', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-940 말 한마디 다듬기 4 ${said.length}가지 — 앞의 '추가' 는 시키는 말 · '1억 3%' · '연락 없는 고객' · 날짜 없는 '방문 일정 잡아 줘' 는 약속 잡기 판 · 할 말 없는 '10분 뒤에 알려 줘 · 알람 맞춰 줘' 는 '알림' 한 줄`, bad.length === 0, bad.join(' / '))
  // 몇 분 미루기 · 당기기 — 글 맨 앞 시각(동안이면 끝도)만 · 날짜 그대로 · 소식은 한 번 누르게
  const E = (id: string, content: string, dueDate: string) => ({ id, entryType: 'follow_up', content, dueDate, completed: false, clientId: null, createdAt: '2026-12-10T00:00:00Z' }) as unknown as JournalEntry
  const todos = [E('t1', '오후 3시 세무사 미팅', '2026-12-14'), E('t2', '오후 3시~4시 반 대성기계 미팅', '2026-12-15'), E('t3', '세무사 서류 보내기', '2026-12-14')]
  const run = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; cmd: Parameters<typeof matchTodoEdit>[0] } | null
    if (!p || p.kind !== 'todo-edit') return `안 읽음 ${p?.kind ?? 'null'}`
    const m = matchTodoEdit(p.cmd, todos, '2026-12-14', (id) => cl.find((c) => c.id === id)?.companyName ?? '')
    const one = m.picked[0] ?? m.choices[0]
    if (!one) return '못 찾음'
    const patch = todoEditPatch(p.cmd, one, '2026-12-14')
    return `${m.picked.length ? '' : '한 번 '}${patch.content ?? one.content} · ${patch.dueDate ?? one.dueDate} · ${todoEditDoneText(p.cmd, 1, '2026-12-14')}`
  }
  const shifts: [string, string][] = [
    ['세무사 미팅 30분 미뤄 줘', '오후 3시 30분 세무사 미팅 · 2026-12-14 · 할 일 1개를 30분 미뤘어요'],
    ['세무사 미팅 1시간 당겨 줘', '오후 2시 세무사 미팅 · 2026-12-14 · 할 일 1개를 1시간 앞당겼어요'],
    ['대성기계 미팅 30분 늦어진대', '한 번 오후 3시 30분~오후 5시 대성기계 미팅 · 2026-12-15 · 할 일 1개를 30분 미뤘어요'],
    ['세무사 미팅 30분 미루지 마', '안 읽음 null'],
  ]
  const sbad = shifts.filter(([q, w]) => run(q) !== w).map(([q, w]) => `${q} → ${run(q)} (기대 ${w})`)
  check(`D-940 몇 분 미루기 · 당기기 ${shifts.length}가지 — 글 맨 앞 시각만 그만큼(동안이면 끝도) · 날짜 그대로 · 시각 없는 '세무사 서류 보내기' 는 안 건드림 · '늦어진대' 는 한 번 누르게 · '미루지 마' 는 받지 않음`, sbad.length === 0, sbad.join(' / '))
}

// ---------------------------------------------------------------- D-941 말 한마디 다듬기 5
{
  const cl = [{ id: 'c1', companyName: '대성기계' }, { id: 'c2', companyName: '미소카페' }]
  const show = (q: string, focus = '') => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600, ...(focus ? { focusClientId: focus } : {}) } as never) as { kind: string; ask?: unknown; items?: { content: string; date: string }[]; cmd?: { stage?: string } } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}`
    if (p.kind === 'client') return `업체 ${(p.ask as { fields?: string[] }).fields?.join(',')}`
    if (p.kind === 'money') return `돈 ${(p.ask as { label?: string; focus?: string }).label} ${(p.ask as { focus?: string }).focus}`
    if (p.kind === 'stage') return `단계 ${p.cmd?.stage}`
    return p.kind
  }
  const said: [string, string, string?][] = [
    ['대성기계 번호', '업체 phone'],
    ['미소카페 언제 계약했더라', '업체 contract'],
    ['대성기계 대표 이름이 뭐였더라', '업체 person'],
    ['미소카페 계약 완료했어', '단계 contracted'],
    ['미소카페 계약 완료', '단계 contracted'],
    ['이번 달 매출', '돈 이번 달(12월) revenue'],
    ['올해 매출', '돈 올해(2026년) revenue'],
    ['이번 달 지출', '돈 이번 달(12월) cost'],
    ['지난달 매출은?', '돈 지난달(11월) revenue'],
    ['대성기계 견적서 보내야 돼', '할 일? 12-14 대성기계 견적서 보내기'],
    // 그대로인 것 — 비밀번호 · 문의 번호 · 이름 없는 '계약 완료' · 업체 없는 혼잣말 · 묻는 말
    ['비밀번호', 'null', 'c1'],
    ['대성기계 문의 번호', 'null'],
    ['계약 완료', 'todo-edit', 'c1'],
    ['견적서 보내야 돼', 'null'],
    ['대성기계 견적서 보내야 하나', 'null'],
  ]
  const bad = said.filter(([q, w, f]) => show(q, f) !== w).map(([q, w, f]) => `${q} → ${show(q, f)} (기대 ${w})`)
  check(`D-941 말 한마디 다듬기 5 ${said.length}가지 — '○○ 번호' · '…했더라' 물음 · '○○ 계약 완료' 는 계약 완료 창 · 말끝 없는 '이번 달 매출' · 업체를 짚은 '…해야 돼' 는 넣을 할 일 판 · 비밀번호 · 이름 없는 '계약 완료' 는 그대로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-942 말 한마디 다듬기 6
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: unknown; items?: { content: string; date: string }[]; query?: { label?: string; word?: string; free?: { part?: string } }; cmd?: { key?: string; value?: string } } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}`
    if (p.kind === 'money') return `돈 ${(p.ask as { label?: string }).label} ${(p.ask as { focus?: string }).focus}`
    if (p.kind === 'schedule') return `일정 ${p.query?.label}${p.query?.word ? ` '${p.query.word}'` : ''}${p.query?.free?.part ? ` ${p.query.free.part}` : ''}`
    if (p.kind === 'setting') return `설정 ${p.cmd?.key} ${p.cmd?.value ?? ''}`.trim()
    return p.kind
  }
  const said: [string, string][] = [
    ['이번 달 받은 돈', '돈 이번 달(12월) revenue'],
    ['오늘 받은 돈 얼마야', '돈 오늘 revenue'],
    ['못 받은 돈 얼마야', '돈 이번 달(12월) receivable'],
    ['10분 뒤에 다시 알려 줘', '할 일 12-14 오전 10시 10분 알림'],
    ['5분만 있다가 알려 줘', '할 일 12-14 오전 10시 5분 알림'],
    ['알람 맞춰 줘 3시', '할 일 12-14 3시 알림'],
    ['알람 목록', 'reminders'],
    ['맞춰 둔 알람', 'reminders'],
    ['세무사 관련 할 일', "일정 '세무사' '세무사'"],
    ['견적서 들어간 할 일 찾아 줘', "일정 '견적서' '견적서'"],
    ['오늘 할 일 순서대로 보여 줘', '일정 오늘'],
    ['내일 오전 일정', '일정 내일 am'],
    ['저녁 약속 뭐야', '일정 오늘 eve'],
    ['오후에 뭐 있어', '일정 오늘 pm'],
    ['매일 아침 8시에 브리핑해 줘', '설정 notify-morning 08:00'],
    ['아침 알림 7시 반으로 바꿔 줘', '설정 notify-morning 07:30'],
    ['이번 주 안에 견적서 보내기 넣어 줘', '할 일? 12-18 견적서 보내기'],
    // 그대로인 것 — 할 일 알림 · 지금 브리핑 · 알림 뭐 있어 · 순서를 정해 달라는 말 · '이번 주 안에' 만 있고 넣으라는 말이 없는 것
    ['매일 아침 9시에 약 먹으라고 알려 줘', 'todo'],
    ['오늘 브리핑해 줘', 'brief'],
    ['알림 뭐 있어', 'inbox'],
    ['오늘 할 일 순서 정해 줘', 'null'],
    ['이번 주 안에 견적서 보내기', 'null'],
  ]
  const bad = said.filter(([q, w]) => (w === 'todo' ? show(q).startsWith('할 일') ? 'todo' : show(q) : show(q)) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-942 말 한마디 다듬기 6 ${said.length}가지 — 받은 돈 = 들어온 돈 · '다시 · 있다가 · 때를 뒤에' 알림 · 알람 목록 · '○○ 관련 · 들어간 할 일' · 순서대로 · 오전 · 오후 · 저녁 일정은 그때 것만 · 아침 한 장 시각 · '이번 주 안에 … 넣어 줘' 는 판으로`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-943 말 한마디 다듬기 7
{
  const cl = [{ id: 'c1', companyName: '대성기계' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: unknown; items?: { content: string; date: string }[]; query?: { label?: string; word?: string; next?: { pick?: string }; lateOnly?: boolean }; cmd?: { key?: string; value?: string; action?: string; words?: string[]; ask?: boolean; to?: string; time?: string; cancel?: boolean } } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}`
    if (p.kind === 'todo-edit') return `${p.cmd?.action}${p.cmd?.ask ? '?' : ''} [${(p.cmd?.words ?? []).join(' ')}]${p.cmd?.to ? ` ${p.cmd.to.slice(5)}` : ''}${p.cmd?.time ? ` ${p.cmd.time}` : ''}`
    if (p.kind === 'money') return `돈 ${(p.ask as { label?: string }).label} ${(p.ask as { focus?: string }).focus}`
    if (p.kind === 'schedule') return `일정 ${p.query?.label}${p.query?.next?.pick ? ` ${p.query.next.pick}` : ''}${p.query?.lateOnly ? ' 밀린' : ''}`
    if (p.kind === 'setting') return `설정 ${p.cmd?.key} ${p.cmd?.value ?? ''}`.trim()
    if (p.kind === 'client') return `업체 ${((p.ask as { fields?: string[] }).fields ?? []).join(',')}`
    if (p.kind === 'list') return `목록 ${JSON.stringify((p.ask as { seg?: object }).seg ?? {})}`
    if (p.kind === 'refuse') return `안내${(p as unknown as { cmd: { cancel?: boolean } }).cmd?.cancel ? ' 취소' : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '한 거 · 했던 거' 의 '한' 이 찾을 낱말로 남아 한솔테크 할 일을 끝내려 했다 · '방금 뭐라고 했어' 가 끝내기로 읽혔다
    ['오늘 한 거 다 체크해 줘', 'done []'],
    ['오늘 했던 거 다 끝내 줘', 'done []'],
    ['방금 뭐라고 했어', '설정 speak again'],
    ['다시 말해 줘', '설정 speak again'],
    ['한 번 더 말해 줘', '설정 speak again'],
    ['뭐라고?', '설정 speak again'],
    // 말끝 없이 옮기기 — 늘 한 번 누르게 · 자리를 가리킨 말은 받지 않음
    ['세무사 미팅 목요일로', 'move? [세무사 미팅] 12-17'],
    ['3시 미팅 4시로', 'move? [3시 미팅] 4시'],
    ['맨 위에 거 내일로', 'null'],
    ['세무사 미팅 없어졌어', '안내 취소'],
    // 일정
    ['내일 첫 일정 몇 시야', '일정 내일 first'],
    ['오늘 마지막 일정 뭐야', '일정 오늘 last'],
    ['오늘 몇 시에 끝나', '일정 오늘 end'],
    ['다음 주 얼마나 바빠', '일정 다음 주'],
    ['다음 주 일정 많아?', '일정 다음 주'],
    ['연말까지 할 일', '일정 연말까지'],
    ['이달 말까지 해야 할 일', '일정 이달 말까지'],
    ['오늘 꼭 해야 하는 거', '일정 오늘'],
    ['까먹은 거 없어?', '일정 밀린 밀린'],
    ['급한 일 있어?', 'brief'],
    // 돈
    ['받을 돈 뭐 있어', '돈 이번 달(12월) receivable'],
    ['언제 돈 들어와', '돈 이번 달(12월) receivable'],
    ['다음 달 나갈 돈', '돈 다음 달(1월) all'],
    // 업체
    ['대성기계 뭐 받아야 돼', '업체 docs,money'],
    ['대성기계 서류 뭐 받아야 해', '업체 docs'],
    ['대성기계 위치 알려 줘', '업체 address'],
    ['대성기계 생일 언제야', '업체 birth'],
    ['대성기계 언제 봤지', 'history'],
    ['오늘 생일인 대표님 있어?', '목록 {"birthday":"today"}'],
    // 할 일 넣기
    ['대성기계 할 일 추가 견적서 보내기', '할 일 12-14 대성기계 견적서 보내기'],
    ['대성기계 견적서 보내기 내일', '할 일? 12-15 대성기계 견적서 보내기'],
    // 그대로인 것
    ['밀린 일 없어', 'null'],
    ['까먹은 거 없어', 'null'],
    ['대성기계 뭐라고 했어', 'history'],
    ['오늘 할 일 다 끝냈어', 'done []'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-943 말 한마디 다듬기 7 ${said.length}가지 — '오늘 한 거 다 체크'(한솔테크 할 일을 끝내지 않음) · '방금 뭐라고 했어 · 다시 말해 줘'(다시 읽기) · 말끝 없이 '○○ 목요일로'(한 번 누르게) · 첫 · 마지막 일정 · 연말까지 · 받을 돈 · '○○ 뭐 받아야 돼' · 오늘 생일`, bad.length === 0, bad.join(' / '))

  // 첫 · 마지막 · 끝나는 시각 — 시각을 정한 것만(매일 하는 일 빼고) · 머리 글에는 시각만
  const E = (id: string, content: string, dueDate: string, extra: object = {}) => ({ id, entryType: 'follow_up', content, dueDate, completed: false, clientId: null, createdAt: '2026-12-01T00:00:00Z', ...extra }) as unknown as JournalEntry
  const es = [E('1', '오전 10시 김과장 통화', '2026-12-14'), E('2', '오후 3시~4시 반 세무사 미팅', '2026-12-14'), E('3', '오전 9시 메일 확인', '', { pinned: true }), E('4', '견적서 보내기', '2026-12-14')]
  const ans = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; query?: Parameters<typeof scheduleAnswer>[0] } | null
    return p?.kind === 'schedule' && p.query ? scheduleAnswer(p.query, es, [], '2026-12-14') : null
  }
  const first = ans('오늘 첫 일정 몇 시야')
  const last = ans('오늘 마지막 일정 뭐야')
  const end = ans('오늘 몇 시에 끝나')
  const none = ans('내일 첫 일정 몇 시야')
  check(
    "D-943 '오늘 첫 일정 몇 시야' → '오늘 첫 일정은 오전 10시예요'(매일 하는 메일 확인 9시는 뺌) · '마지막 일정' → '오후 3시예요 — 오후 4시 30분에 끝나요' · '몇 시에 끝나' → '오후 4시 30분에 끝나요' · 시각 정한 것이 없는 날은 그날 목록 · 머리 글에 사람 이름 0",
    first?.title === '오늘 첫 일정은 오전 10시예요 — 시각을 정한 일정 2개' && !first.title.includes('김과장') &&
      last?.title === '오늘 마지막 일정은 오후 3시예요 — 오후 4시 30분에 끝나요' &&
      end?.title === '오늘 일정은 오후 4시 30분에 끝나요 — 마지막 일정 오후 3시 ~ 4시 30분' &&
      !!none && !/첫 일정은/.test(none.title),
    [first?.title, last?.title, end?.title, none?.title],
  )

  // 오늘 생일 — 생년월일 칸의 달 · 날만
  const recs = [normalizeClientOps({ id: 'b1', companyName: '생일상사', representativeBirth: '1970-12-14' } as never), normalizeClientOps({ id: 'b2', companyName: '내일상사', representativeBirth: '1980-12-15' } as never)]
  const td = runListAsk(listAsk('오늘 생일인 대표님 있어?')!, recs, '2026-12-14')
  const tm = runListAsk(listAsk('내일 생일인 대표님 누구야')!, recs, '2026-12-14')
  check("D-943 '오늘 생일인 대표님 있어?' → 오늘 대표 생일인 업체 1곳(생일상사) · '내일' → 내일상사", td.title === '오늘 대표 생일인 업체 1곳' && td.rows.some((r) => r.value.includes('생일상사') || r.label.includes('생일상사')) && tm.title === '내일 대표 생일인 업체 1곳', [td.title, JSON.stringify(td.rows), tm.title])

  // 끝내기 낱말 — '한 거' 는 찾을 낱말이 아니다
  const c1 = todoEditCommand('오늘 한 거 다 체크해 줘', '2026-12-14')
  check("D-943 '오늘 한 거 다 체크해 줘' → 오늘 할 일 모두(찾을 낱말 0 — '한' 이 든 한솔테크 할 일만 고르지 않음)", !!c1 && c1.words.length === 0 && c1.all && c1.scope === 'today', JSON.stringify(c1))
}

// ---------------------------------------------------------------- D-944 말 한마디 다듬기 8
{
  const cl = [{ id: 'c1', companyName: '대성기계' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const plan = (q: string) => planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: unknown; items?: { content: string; date: string; repeat?: unknown }[]; query?: { from?: string; to?: string; label?: string; next?: { pick?: string }; free?: { part?: string } }; cmd?: { key?: string; value?: string; stage?: string; ask?: boolean } } | null
  const show = (q: string) => {
    const p = plan(q)
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}${i.repeat ? ' 반복' : ''}`).join(' | ')}`
    if (p.kind === 'schedule') return `일정 ${p.query?.from?.slice(5)}~${p.query?.to?.slice(5)} ${p.query?.label}${p.query?.next?.pick ? ` ${p.query.next.pick}` : ''}${p.query?.free ? ` 빈${p.query.free.part ? ` ${p.query.free.part}` : ''}` : ''}`
    if (p.kind === 'setting') return `설정 ${p.cmd?.key} ${p.cmd?.value ?? (p.cmd as { what?: string })?.what ?? ''}`.trim()
    if (p.kind === 'client') return `업체 ${((p.ask as { fields?: string[] }).fields ?? []).join(',')}`
    if (p.kind === 'stage') return `단계${p.cmd?.ask ? '?' : ''} ${p.cmd?.stage}`
    if (p.kind === 'open') return `열기 ${(p as unknown as { path: string }).path}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 잘못 읽던 것
    ['다다음 주 일정', '일정 12-28~01-03 다다음 주'],
    ['대성기계 미팅 언제였지', 'history'],
    ['1시간 뒤에 회의 있다고 알려 줘', '할 일 12-14 오전 11시 회의'],
    ['다음 달 둘째 주 화요일 세무사 미팅 넣어 줘', '할 일? 01-12 세무사 미팅'],
    // 그 밖에
    ['대성기계 이탈', '단계? lost'],
    ['대성기계 보류', '단계? hold'],
    ['대성기계랑 미팅 잡혀 있어?', '업체 next'],
    ['내일 9시에 깨워 줘', '할 일 12-15 9시 알림'],
    ['내일 하루 종일 비어?', '일정 12-15~12-15 내일 빈'],
    ['내일 일정 중에 제일 빠른 거', '일정 12-15~12-15 내일 first'],
    ['오늘 제일 늦은 일정', '일정 12-14~12-14 오늘 last'],
    ['다음 일정까지 얼마나 남았어', '일정 12-14~12-28 앞으로 2주'],
    ['점심 약속 몇 시야', '일정 12-14~12-14 오늘 빈 lunch'],
    ['이번 주 뜨는 주제', '열기 /marketing/youtube'],
    ['화면 어둡게', '설정 none dark'],
    ['알림 다 꺼 줘', '설정 notify off'],
    ['너 뭐 할 줄 알아', 'help'],
    // 그대로인 것 — 미팅 잡혔어(혼잣말 약속 · 넣을 할 일 판) · 다음 주 · 미팅 언제야(다음 약속)
    ['다음 주 일정', '일정 12-21~12-27 다음 주'],
    ['대성기계 미팅 언제야', '업체 next'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-944 말 한마디 다듬기 8 ${said.length}가지 — 🔴 '다다음 주 일정'(다음 주로 읽힘) · '○○ 미팅 언제였지'(다음 약속으로 읽힘) · '회의 있다고 알려 줘'(글에 '있다고') · n번째 요일 · 단계 낱말뿐 · 깨워 줘 · 하루 종일 · 제일 빠른 · 뜨는 주제 · 화면 어둡게`, bad.length === 0, bad.join(' / '))

  // 그 달의 n번째 요일 — 매달이면 12번(날짜마다 한 줄 · 반복 표시 없음) · 한 번 누르게 · 지난 달 것은 건너뜀
  const nth = plan('매달 첫째 주 월요일 월간 회의 넣어 줘')
  const last = plan('매월 마지막 주 금요일 결산 넣어 줘')
  const ds = (nth?.items ?? []).map((i) => i.date)
  check("D-944 '매달 첫째 주 월요일 월간 회의 넣어 줘' → 1/4 · 2/1 · 3/1 … 12줄(그 달 첫 월요일 · 12월 7일은 지나서 건너뜀 · 글은 '월간 회의' · 반복 표시 없이) · 한 번 누르게 / '매월 마지막 주 금요일' → 12/25 · 1/29 …",
    nth?.kind === 'todo' && nth.ask === true && ds.length === 12 && ds[0] === '2027-01-04' && ds[1] === '2027-02-01' && ds[2] === '2027-03-01' && (nth.items ?? []).every((i) => i.content === '월간 회의' && !i.repeat) &&
      (last?.items ?? [])[0]?.date === '2026-12-25' && (last?.items ?? [])[1]?.date === '2027-01-29',
    { ds, items: nth?.items?.slice(0, 2), last: last?.items?.slice(0, 2) })
}

// ---------------------------------------------------------------- D-945 말 한마디 다듬기 9
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: unknown; items?: { content: string; date: string }[]; path?: string } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}`
    if (p.kind === 'client') return `업체 ${(p.ask as { kind: string }).kind} ${((p.ask as { fields?: string[] }).fields ?? []).join(',')}`.trim()
    if (p.kind === 'open') return `열기 ${p.path}`
    if (p.kind === 'list') return `목록 ${JSON.stringify((p.ask as { doc?: object }).doc ?? {})}`
    if (p.kind === 'now') return `날짜 ${(p.ask as unknown as { what?: string })?.what ?? (p as unknown as { cmd: { what: string } }).cmd?.what ?? ''}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '세금계산서' 의 '세금' 이 걸려 모듈 판정 한 장 · '계약서 어디 있어' 에 주소 한 줄 · '업무 진행 상황' 이 대표 · 전화까지 한눈에
    ['대성기계 세금계산서 발행해야 돼', '할 일? 12-14 대성기계 세금계산서 발행하기'],
    ['대성기계 계약서 어디 있어', '업체 info docs'],
    ['대성기계 업무 진행 상황', '업체 info work'],
    ['대성기계 청년 2명 뽑으면', 'design'],
    ['대성기계 말하기 대본', '열기 /ops/clients/c1?tab=smart&talk=1'],
    ['이번 주에 서류 받은 업체', '목록 {"q":"recent","span":"week"}'],
    // 그대로인 것 — 묻는 꼴의 판정 · 업체 위치 · 한눈에
    ['대성기계 정책자금 신청해야 돼?', '업체 verdict'],
    ['대성기계 어디 있어', '업체 info address'],
    ['대성기계 진행 상황', '업체 info person,phone,next,docs,money'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-945 말 한마디 다듬기 9 ${said.length}가지 — 🔴 '○○ 세금계산서 발행해야 돼'(모듈 판정으로 감) · 🔴 '계약서 어디 있어'(주소까지) · '업무 진행 상황'(업무 탭) · '청년 2명 뽑으면' · '말하기 대본'(말끝 없이) · '서류 받은 업체'`, bad.length === 0, bad.join(' / '))
  const hol = planCommand('이번 달 공휴일', { today: '2026-12-14', clients: cl } as never) as { kind: string } | null
  check("D-945 '이번 달 공휴일'(말끝 없이) → 그 기간 공휴일 한 장(D-862 공휴일 표)", hol?.kind === 'now', hol)
}

// ---------------------------------------------------------------- D-946 말 한마디 다듬기 10
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const ctx = { today: '2026-12-14', clients: cl, nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; ask?: unknown; items?: { content: string; date: string }[]; cmd?: { name?: string; category?: string } } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}`
    if (p.kind === 'money-write') return `돈 ${p.cmd?.name} ${p.cmd?.category}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '점심 만 원 적어 줘' 가 '점심' 할 일로 · 이어 말한 '택시비 2만 원이랑 점심 만 원' 의 뒤가 할 일로
    ['점심 만 원 적어 줘', '돈 점심 meal'],
    ['커피 5천 원 적어 줘', '돈 커피 meal'],
    ['대성기계 미팅 하나 잡아 줘', '할 일? 12-14 대성기계 미팅 날짜 잡기'],
    ['두 시간 뒤에 회의', '할 일? 12-14 오후 12시 회의'],
    ['오후 두 시 반 대성기계 방문', '할 일? 12-14 오후 2시 반 대성기계 방문'],
    ['내일 아침 아홉 시 은행', '할 일? 12-15 아침 9시 은행'],
    ['다음 주 수요일 두 시 세무사', '할 일? 12-23 2시 세무사'],
    // 그대로인 것 — 시각이 든 '적어 줘' 는 할 일 · 낱말 하나 · 묻는 말
    ['점심 12시 대성기계 미팅 적어 줘', '할 일 12-14 12시 점심 대성기계 미팅'],
    ['은행', 'null'],
    ['오후 3시', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  const parts = compoundParts('택시비 2만 원이랑 점심 만 원 적어 줘', ctx)
  check(`D-946 말 한마디 다듬기 10 ${said.length}가지 — 🔴 '점심 만 원 적어 줘'(할 일로 감) · 말끝 없는 약속(시각으로 시작 · n시간 뒤 · 은행 · 세무사) · '미팅 하나 잡아 줘' / 이어 말한 '택시비 2만 원이랑 점심 만 원 적어 줘' → 쓴 돈 두 줄`,
    bad.length === 0 && !!parts && parts.length === 2 && parts.every((x) => (x as { plan?: { kind?: string } }).plan?.kind === 'money-write'),
    [bad.join(' / '), JSON.stringify(parts?.map((x) => (x as { plan?: { kind?: string } }).plan?.kind))])
}

// ---------------------------------------------------------------- D-947 말 한마디 다듬기 11
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: unknown; query?: { from?: string; label?: string; clientId?: string; lateOnly?: boolean } } | null
    if (!p) return 'null'
    if (p.kind === 'schedule') return `일정 ${p.query?.from?.slice(5)} ${p.query?.label}${p.query?.clientId ? ` ${p.query.clientId}` : ''}${p.query?.lateOnly ? ' 밀린' : ''}`
    if (p.kind === 'list') return `목록 ${(p.ask as { heard?: string }).heard}`
    if (p.kind === 'client') return `업체 ${(p.ask as { kind: string }).kind}`
    if (p.kind === 'history') return `기록 ${(p.ask as { focus?: string }).focus}`
    if (p.kind === 'inbox') return `받은 것 ${(p.ask as unknown as { what?: string })?.what ?? (p as unknown as { cmd?: { what?: string } }).cmd?.what ?? ''}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '몇 시였지' 가 다음 약속으로 · '이번 달 계약한 업체' 가 기간 없이 계약한 업체 전체로
    ['대성기계 미팅 몇 시였지', '기록 meet'],
    ['이번 달 계약한 업체', '목록 이번 달 계약한 업체'],
    ['이번 달 새로 들어온 고객', '목록 이번 달 새로 등록한 업체'],
    ['이번 주 생일인 대표님', '목록 이번 주 대표 생일인 업체'],
    ['내일 대성기계 몇 시야', '일정 12-15 내일 c1'],
    ['대성기계 할 일 다 끝났어?', '일정 12-14 대성기계 c1'],
    ['대성기계 밀린 거', '일정 12-14 밀린 c1 밀린'],
    ['대성기계 서류 요청 다시 해 줘', '업체 text'],
    ['오늘 들어온 상담 신청', '받은 것 leads'],
    // 그대로인 것 — 다음 약속
    ['대성기계 다음 미팅 몇 시', '업체 info'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-947 말 한마디 다듬기 11 ${said.length}가지 — 🔴 '○○ 미팅 몇 시였지'(다음 약속으로) · 🔴 '이번 달 계약한 업체'(기간 없이 전체로) · 말끝 없는 '새로 들어온 고객 · 생일인 대표님 · ○○ 밀린 거' · '내일 ○○ 몇 시야' · '서류 요청 다시 해 줘' · '오늘 들어온 상담 신청'`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-948 말 한마디 다듬기 12(돈)
{
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: [], nowMin: 600 } as never) as { kind: string; ask?: { label?: string; focus?: string; spend?: unknown; top?: unknown }; cmd?: { name?: string; date?: string }; path?: string; noun?: string } | null
    if (!p) return 'null'
    if (p.kind === 'money-write') return `돈 적기 ${p.cmd?.name} ${p.cmd?.date?.slice(5)}`
    if (p.kind === 'money') return `돈 ${p.ask?.label} ${p.ask?.focus}${p.ask?.spend ? ' 쓴' : ''}${p.ask?.top ? ' 많이' : ''}`
    if (p.kind === 'open') return `열기 ${p.path}`
    if (p.kind === 'undo') return `되돌리기 ${p.noun ?? ''}`.trim()
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '매달 나가는 돈 추가해 줘 …' 가 '나가는 돈' 반복 할 일 12줄로 들어갔다
    ['매달 나가는 돈 추가해 줘 사무실 월세 80만 원', '열기 /money?tab=subs'],
    ['정기 결제 넷플릭스 17000원 추가해 줘', '열기 /money?tab=subs'],
    ['지난주 금요일 주유비 7만 원', '돈 적기 주유비 12-11'],
    ['방금 적은 돈 지워 줘', '되돌리기 money'],
    ['이번 주 식비', '돈 이번 주 cost 쓴'],
    ['이번 달 제일 많이 쓴 거', '돈 이번 달(12월) cost 많이'],
    ['이번 달 순수익', '돈 이번 달(12월) all'],
    // 그대로인 것 — 앞날 요일이 붙은 '금요일 …비' 는 앞으로 낼 돈일 수 있어 받지 않음 · 정기 결제 목록 묻기
    ['금요일 회비 3만 원', 'null'],
    ['정기 결제 뭐 있어', '돈 정기 결제 subs'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-948 말 한마디 다듬기 12 ${said.length}가지 — 🔴 '매달 나가는 돈 추가해 줘'(반복 할 일 12줄로) · 정기 결제 넣는 곳 · '지난주 금요일 주유비' · '방금 적은 돈 지워 줘'(돈 적기만 되돌림) · '이번 주 식비 · 제일 많이 쓴 거 · 순수익'`, bad.length === 0, bad.join(' / '))
  check("D-948 '방금 적은 돈' 의 종류 — 돈 적기(비용 · 매출 · 입금 확인)만 · 할 일 넣기는 되돌리지 않음", undoNoun('방금 적은 돈 지워 줘') === 'money' && undoNoun('방금 넣은 할 일 지워 줘') === 'todo' && undoNoun('방금 적은 비용 지워 줘') === 'cost', [undoNoun('방금 적은 돈 지워 줘')])
}

// ---------------------------------------------------------------- D-949 말 한마디 다듬기 13(미팅 앞뒤)
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: unknown; items?: { content: string; date: string }[]; query?: { label?: string; next?: { pick?: string } }; cmd?: { words?: string[]; action?: string; items?: { content: string; date: string }[]; note?: { heard?: string } | null } } | null
    if (!p) return 'null'
    if (p.kind === 'todo') return `할 일${p.ask === true ? '?' : ''} ${(p.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}`
    if (p.kind === 'todo-edit') return `${p.cmd?.action} [${(p.cmd?.words ?? []).join(' ')}]`
    if (p.kind === 'schedule') return `일정 ${p.query?.label}${p.query?.next?.pick ? ` ${p.query.next.pick}` : ''}`
    if (p.kind === 'paste') return `기록 판 ${p.cmd?.note?.heard} ${(p.cmd?.items ?? []).map((i) => `${i.date.slice(5)} ${i.content}`).join(' | ')}`.trim()
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 시키는 말 뒤의 때를 버리고 오늘 할 일로 바로 들어갔다
    ['대성기계 다음 미팅 잡아 줘 다음 주 화요일 2시', '할 일 12-22 2시 대성기계 다음 미팅'],
    ['세무사 통화 넣어 줘 내일 오전 10시', '할 일 12-15 오전 10시 세무사 통화'],
    // 들은 약속 한 마디 — 만남 낱말 없이도 기록 판 + 받기 할 일(한 번 누르게)
    ['대성기계 재무제표 다음 주까지 보내 준대', '기록 판 들은 말 → 업체 기록 · 할 일 1개 12-25 대성기계 재무제표 받기'],
    // 숫자 · 사정만 들은 말은 예전처럼 대화(답 아래 '들은 말' 판 D-502)
    ['대성기계 직원 수 30명이래', 'null'],
    // '방금' 은 찾을 낱말이 아니다
    ['방금 미팅 끝났어', 'done [미팅]'],
    ['오늘 남은 일정', '일정 오늘'],
    ['다음 거 뭐야', '일정 앞으로 2주'],
    ['내일 아침에 제일 먼저 할 일', '일정 내일 first'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-949 말 한마디 다듬기 13 ${said.length}가지 — 🔴 '○○ 다음 미팅 잡아 줘 다음 주 화요일 2시'(때를 버리고 오늘로) · 들은 약속 '보내 준대' → 받기 할 일 · 숫자만 들은 말은 대화 그대로 · '방금 미팅 끝났어' · '오늘 남은 일정 · 다음 거 뭐야 · 제일 먼저 할 일'`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-950 말 한마디 다듬기 14(서류)
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: { kind?: string; fields?: string[]; key?: string; doc?: { q?: string } }; path?: string } | null
    if (!p) return 'null'
    if (p.kind === 'client') return `업체 ${p.ask?.kind} ${(p.ask?.fields ?? []).join(',')}`.trim()
    if (p.kind === 'open') return `열기 ${p.path}`
    if (p.kind === 'list') return `목록 ${p.ask?.key} ${p.ask?.doc?.q ?? ''}`.trim()
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '안 받은 걸로 바꿔 줘' 가 거꾸로 받음 표시 판으로 갔다
    ['대성기계 재무제표 안 받은 걸로 바꿔 줘', '열기 /ops/clients/c1?tab=docs'],
    ['대성기계 사업자등록증 받음 취소해 줘', '열기 /ops/clients/c1?tab=docs'],
    ['대성기계 받은 서류', '업체 info docs'],
    ['대성기계 서류 링크', '열기 /ops/clients/c1?tab=docs&uplink=1'],
    ['이번 달 만료되는 서류', '목록 docq month'],
    ['대성기계 4대보험 완납증명서 요청', '업체 text'],
    ['대성기계 서류 내일까지 달라고 해 줘', '업체 text'],
    // 그대로인 것
    ['대성기계 재무제표 받은 걸로 해 줘', 'doc-tick'],
    ['이번 주 마감 뭐 있어', '목록 deadline'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-950 말 한마디 다듬기 14(서류) ${said.length}가지 — 🔴 '○○ 재무제표 안 받은 걸로 바꿔 줘'(거꾸로 받음 표시로) → 서류함 열기 · 말끝 없는 '받은 서류 · 서류 링크 · 이번 달 만료되는 서류 · ○○ 완납증명서 요청'`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-951 말 한마디 다듬기 15(구독 고객 말)
{
  const show = (q: string, basic: boolean) => {
    const p = planCommand(q, { today: '2026-12-14', clients: [], nowMin: 600, basic } as never) as { kind: string; ask?: { kind?: string; key?: string; by?: string; span?: string; via?: string[] }; path?: string } | null
    if (!p) return 'null'
    if (p.kind === 'account') return `계정 ${p.ask?.kind}`
    if (p.kind === 'open') return `열기 ${p.path}`
    if (p.kind === 'list') return `목록 ${p.ask?.by ?? p.ask?.key} ${p.ask?.span ?? '-'} ${(p.ask?.via ?? []).join(',')}`.trim()
    return p.kind
  }
  const said: [string, boolean, string][] = [
    ['AI 다 썼어?', true, '계정 plan'],
    ['이번 달 AI 몇 번 썼어', true, '계정 plan'],
    ['AI 얼마나 더 쓸 수 있어', true, '계정 plan'],
    ['이번 달 문의 몇 건이야', true, '목록 addedIn month'],
    ['지난달 문의 몇 개였어', false, '목록 addedIn lastMonth'],
    ['글 보고 온 고객 몇 명이야', true, '목록 addedIn - 블로그,유튜브,인스타,스레드,상담 링크'],
    ['스레드 보고 연락 온 곳 있어?', true, '목록 addedIn - 스레드'],
    ['이번 달 글 보고 온 고객 몇 명', false, '목록 addedIn month 블로그,유튜브,인스타,스레드,상담 링크'],
    ['상담 링크로 들어온 고객 몇 명이야', true, '목록 addedIn - 상담 링크'],
    ['이번 주 새 고객', true, '목록 addedIn week'],
    ['마케팅 어디서 시작해', true, '열기 /marketing/basics'],
    ['탈퇴하고 싶어', true, '열기 /support'],
    ['사람이랑 얘기하고 싶어', true, '열기 /support'],
    // 그대로인 것 — AI 가 임자인 말 · 기간 없는 '문의 몇 건' · 늘리는 법(대화로) · 새 상담 신청(첫 인사 판)
    ['AI가 다 썼어?', true, 'null'],
    ['문의 몇 건이야', true, 'null'],
    ['글 보고 온 고객 늘리는 법', true, 'null'],
    ['새 상담 신청 있어', true, 'inbox'],
    ['이번 달 새로 들어온 고객 몇 곳이야', true, '목록 addedIn month'],
  ]
  const bad = said.filter(([q, b, w]) => show(q, b) !== w).map(([q, b, w]) => `${q}${b ? '(고객)' : ''} → ${show(q, b)} (기대 ${w})`)
  // 한 장 — 유입 경로로 거르고(마케팅 화면 '글을 보고 온 곳' 과 같은 값) · '문의' 는 그 기간 등록 전부 + 그중 글 · 링크로 온 곳 한 줄
  const rec = (id: string, name: string, day: string, source: string) => normalizeClientOps({ id, companyName: name, createdAt: `${day}T03:00:00Z`, sales: { stage: 'lead', source, referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: `${day}T03:00:00Z` } } as never)
  const recs = [rec('a', '스레드상사', '2026-12-03', '스레드'), rec('b', '링크기업', '2026-12-10', '상담 링크'), rec('c', '소개회사', '2026-12-11', '소개'), rec('d', '옛스레드', '2026-10-02', '스레드')]
  const via = runListAsk(listAsk('글 보고 온 고객 몇 명이야')!, recs, '2026-12-14')
  if (!(via.title === '글 보고 온 고객 3곳' && via.rows.map((r) => r.label).join(',') === '링크기업,스레드상사,옛스레드')) bad.push(`글 보고 온 고객 → ${via.title} · ${via.rows.map((r) => r.label).join(',')}`)
  const inq = runListAsk(listAsk('이번 달 문의 몇 건이야')!, recs, '2026-12-14')
  if (!(inq.title === '이번 달 새로 등록한 업체 3곳' && (inq.notes ?? []).includes('그중 글 · 영상 · 상담 링크로 온 곳 2곳(영업 관리 유입 경로)'))) bad.push(`이번 달 문의 → ${inq.title} · ${(inq.notes ?? []).join(' / ')}`)
  const none = runListAsk(listAsk('인스타 보고 온 사람 누구야')!, recs, '2026-12-14')
  if (none.title !== '인스타 보고 온 고객이 없어요' || none.rows.length) bad.push(`인스타 → ${none.title}`)
  check(`D-951 말 한마디 다듬기 15(구독 고객 말) ${said.length}가지 + 한 장 3 — 'AI 다 썼어? · 이번 달 문의 몇 건 · 글 보고 온 고객 몇 명(유입 경로 = 마케팅 화면 값) · 이번 주 새 고객 · 탈퇴 · 사람이랑 얘기'`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-952 말 한마디 다듬기 16(영업 말)
{
  const cl = [{ id: 'c1', companyName: '대성기계' }]
  const show = (q: string) => {
    const p = planCommand(q, { today: '2026-12-14', clients: cl, nowMin: 600 } as never) as { kind: string; ask?: { kind?: string; fields?: string[]; key?: string; stage?: string; stale?: boolean; by?: string; span?: string }; cmd?: { field?: string; value?: string; stage?: string; ask?: boolean }; path?: string } | null
    if (!p) return 'null'
    if (p.kind === 'client') return `업체 ${p.ask?.kind} ${(p.ask?.fields ?? []).join(',')}`.trim()
    if (p.kind === 'open') return `열기 ${decodeURIComponent(p.path ?? '')}`
    if (p.kind === 'list') return `목록 ${p.ask?.key} ${p.ask?.stage ?? p.ask?.by ?? ''}${p.ask?.stale ? ' 오래' : ''}${p.ask?.span ? ` ${p.ask.span}` : ''}`.trim()
    if (p.kind === 'client-edit') return `고치기 ${p.cmd?.field} ${p.cmd?.value}`
    if (p.kind === 'stage') return `단계 ${p.cmd?.stage}${p.cmd?.ask ? ' 한 번' : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '스레드' 만 보고 스레드 글을 만들었다
    ['스레드 보고 문의 온 미래상사 등록해 줘', '열기 /sales/board?new=1&name=미래상사&source=스레드&from=content'],
    ['대성기계 유입 경로 스레드로 적어 줘', '고치기 salesSource 스레드'],
    ['대성기계 유입 경로 인스타그램으로 바꿔 줘', '고치기 salesSource 인스타'],
    ['새 잠재고객 미래상사 등록해 줘 인스타 보고 연락 옴', '열기 /sales/board?new=1&name=미래상사&source=인스타&from=content'],
    ['김철수 대표 소개로 온 한빛푸드 등록해 줘', '열기 /sales/board?new=1&name=한빛푸드&source=소개&ref=김철수+대표'],
    ['대성기계 어디서 왔어', '업체 info sales'],
    ['대성기계 누가 소개해 줬어', '업체 info sales'],
    ['대성기계 관심 분야 뭐야', '업체 info sales'],
    ['대성기계 고민이 뭐야', '업체 info sales'],
    ['대성기계 1차 미팅 잡혔어', '단계 m1sched 한 번'],
    ['이번 달 잠재고객 몇 명 늘었어', '목록 rank addedIn month'],
    ['오래 머문 잠재고객 어디야', '목록 stage lead 오래'],
    ['계약 직전인 업체 어디야', '목록 stage closing'],
    // 그대로인 것
    ['새 업체 미래상사 등록해 줘', '열기 /ops/clients?new=1&name=미래상사'],
    // 때를 가운데 · 뒤에 말한 약속 소식(전에는 아무 일도 안 됐다) — 넣을 할 일 판
    ['대성기계 1차 미팅 다음 주 화요일 2시로 잡혔어', 'todo'],
    ['대성기계랑 미팅 잡혔어 다음 주 화요일 2시', 'todo'],
    ['스레드 글 써 줘', 'content'],
    ['잠재고객 목록 보여 줘', '목록 stage lead'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  // 유입 경로 고치기 — 영업 칸이 없던 계약 고객은 지금 단계로 새 영업 칸 · 되돌리면 다시 없음 / 영업 칸 한 줄 — 유입 경로 · 소개 · 관심 · 단계 n일째
  const base = normalizeClientOps({ id: 'c1', companyName: '대성기계', status: 'active' } as never)
  const out = editOutcome(clientEditCommand('대성기계 유입 경로 스레드로 적어 줘', cl)!, base, '2026-12-14T03:00:00.000Z')
  if (!(out.type === 'write' && out.next.sales?.source === '스레드' && out.next.sales.stage === 'contracted' && out.revert(out.next).sales === null && out.result.title === '대성기계 유입 경로를 스레드로 적었어요')) bad.push(`유입 경로 고치기 → ${out.type === 'write' ? `${out.next.sales?.source} ${out.next.sales?.stage} ${out.result.title}` : out.type}`)
  const lead = normalizeClientOps({ id: 'c1', companyName: '대성기계', status: 'waiting', sales: { stage: 'm2', source: '소개', referrer: '김철수', interests: ['정책자금', '절세'], concern: '비용', expectedFee: null, history: [{ at: '2026-11-20T03:00:00.000Z', from: null, to: 'm2' }], movedAt: '2026-11-20T03:00:00.000Z' } } as never)
  const ask = clientAsk('대성기계 어디서 왔어', cl)
  const info = ask && ask.kind === 'info' ? clientInfoResult(ask, lead, '2026-12-14') : null
  const vals = Object.fromEntries((info?.rows ?? []).map((r) => [r.label, r.value]))
  if (!(vals['유입 경로'] === '소개' && vals['소개한 사람'] === '김철수' && vals['관심 분야'] === '정책자금 · 절세' && vals['고민 · 망설임'] === '비용' && /24일째$/.test(vals['영업 단계'] ?? '') && !(info?.title ?? '').includes('김철수'))) bad.push(`영업 칸 → ${info?.title} · ${JSON.stringify(vals)}`)
  const pre = registerPrefill('?new=1&name=x')
  if (!pre) bad.push('registerPrefill')
  check(`D-952 말 한마디 다듬기 16(영업 말) ${said.length}가지 + 한 장 2 — 🔴 '스레드 보고 문의 온 ○○ 등록해 줘'(스레드 글로) → 잠재고객 등록 창(유입 경로 채움) · '○○ 유입 경로 스레드로 적어 줘' · 영업 칸 묻기 · '1차 미팅 잡혔어' · 오래 머문 잠재고객`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-953 말 한마디 다듬기 17(콘텐츠 말)
{
  const show = (q: string, basic = true) => {
    const p = planCommand(q, { today: '2026-12-14', clients: [], nowMin: 600, basic } as never) as { kind: string; ask?: { span?: string; mission?: boolean; kind?: string }; cmd?: { kind?: string }; path?: string } | null
    if (!p) return 'null'
    if (p.kind === 'posted') return `올린 글 ${p.ask?.span}${p.ask?.mission ? ' 오늘 할 것' : ''}${p.ask?.kind ? ` ${p.ask.kind}` : ''}`
    if (p.kind === 'open') return `열기 ${p.path}`
    if (p.kind === 'content') return `콘텐츠 ${p.cmd?.kind}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 묻는 말이 할 일 끝내기('이번 · 주 · 몇 · 편' 낱말)로 읽혔다
    ['이번 주 몇 편 올렸어', '올린 글 week'],
    ['이번 주에 올린 글 뭐야', '올린 글 week'],
    ['오늘 올린 글 몇 개야', '올린 글 today'],
    ['지난주 스레드 몇 편 올렸어', '올린 글 lastWeek thread'],
    ['이번 달 올린 릴스 몇 개야', '올린 글 month short'],
    ['마케팅 숙제 뭐야', '올린 글 week 오늘 할 것'],
    ['오늘 마케팅 뭐 해', '올린 글 week 오늘 할 것'],
    ['상담 신청 링크 만들어 줘', '열기 /marketing/basics'],
    ['일주일 치 글 한 번에 써 줘', '콘텐츠 week'],
    ['내 채널 분야 바꾸고 싶어', '열기 /me'],
    // 그대로인 것
    ['오늘 뭐 올릴까', '콘텐츠 make'],
    ['이번 주 몇 편 올려야 돼', 'null'],
    ['마케팅 어떻게 해', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  // 한 장 — 글 보관함 [올렸어요] 표시 그대로(월요일부터) · 오늘의 한 가지 = 마케팅 화면 카드(요일마다)
  const items = postedItems(
    [{ status: 'posted', postedOn: '2026-12-14', topic: '가지급금 정리법', body: '' }, { status: 'posted', postedOn: '2026-12-13', topic: '', body: '\n지난주 글 첫 줄' }, { status: 'draft', postedOn: '', topic: '안 올린 글', body: '' }],
    [{ status: 'posted', postedOn: '2026-12-14', topic: '', script: '퇴직금 대본\n둘째 줄' }],
  )
  const wk = postedResult(postedAsk('이번 주 몇 편 올렸어')!, items, '2026-12-14')
  if (!(wk.title === '이번 주 올린 글 2편 — 스레드 1 · 릴스 · 쇼츠 1' && wk.rows.map((r) => r.value).join('|') === '스레드 · 가지급금 정리법|릴스 · 퇴직금 대본')) bad.push(`이번 주 → ${wk.title} · ${wk.rows.map((r) => r.value).join('|')}`)
  const lw = postedResult(postedAsk('지난주 몇 편 올렸어')!, items, '2026-12-14')
  if (!(lw.title === '지난주 올린 글 1편 — 스레드 1' && lw.rows[0]?.value === '스레드 · 지난주 글 첫 줄')) bad.push(`지난주 → ${lw.title}`)
  const none = postedResult(postedAsk('이번 주 몇 편 올렸어')!, [], '2026-12-14')
  if (!/올렸다고 표시한 글이 없어요$/.test(none.title)) bad.push(`없음 → ${none.title}`)
  const ms = postedResult(postedAsk('오늘 마케팅 뭐 해')!, items, '2026-12-14')
  if (!(ms.title === '오늘 마케팅 할 것 — 이번 주 주제 고르기' && ms.rows.some((r) => r.label === '이번 주 올린 글' && r.value === '2편'))) bad.push(`오늘 할 것 → ${ms.title}`)
  check(`D-953 말 한마디 다듬기 17(콘텐츠 말) ${said.length}가지 + 한 장 4 — 🔴 '이번 주 몇 편 올렸어'(할 일 끝내기로) → 올린 글 한 장(글 보관함 [올렸어요] · 마케팅 첫 화면과 같은 셈) · '오늘 마케팅 뭐 해' = 오늘의 한 가지 · 상담 신청 링크 만들어 줘 · 일주일 치 · 내 채널 분야`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-954 말 한마디 다듬기 18(돈 말)
{
  const pl = (q: string) => planCommand(q, { today: '2026-12-14', clients: [], nowMin: 600 } as never) as { kind: string; cmd?: { kind?: string; name?: string; amount?: number; payMethod?: string; ask?: boolean }; ask?: { focus?: string } } | null
  const show = (q: string) => {
    const p = pl(q)
    if (!p) return 'null'
    if (p.kind === 'money-write') return `적기 ${p.cmd?.name} ${p.cmd?.amount} ${p.cmd?.payMethod ?? '-'}${p.cmd?.ask ? ' 한 번' : ''}`
    if (p.kind === 'money') return `돈 ${p.ask?.focus}`
    return p.kind
  }
  const said: [string, string][] = [
    // 끝에 붙인 결제 수단 — 전에는 아무 일도 안 됐다
    ['점심 만 이천 원 카드로', '적기 점심 12000 - 한 번'],
    ['주유비 5만 원 법인카드', '적기 주유비 50000 corp_card 한 번'],
    ['사무용품 4만 원 계좌이체', '적기 사무용품 40000 transfer 한 번'],
    // 결제 수단을 같이 적는다(매출 · 비용 화면 결제 수단 칸)
    ['택시비 2만 원 현금으로 냈어', '적기 택시비 20000 cash 한 번'],
    ['주유비 6만 원 법인카드로 적어 줘', '적기 주유비 60000 corp_card 한 번'],
    ['주유비 6만 원 법인카드로 비용으로 적어 줘', '적기 주유비 60000 corp_card'],
    ['이번 달 남는 거 얼마야', '돈 all'],
    // 그대로인 것
    ['식비 3만 2천 원', '적기 식비 32000 - 한 번'],
    ['이번 달 카드로 얼마 썼어', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  check(`D-954 말 한마디 다듬기 18(돈 말) ${said.length}가지 — 끝에 결제 수단을 붙인 돈('점심 만 이천 원 카드로 · 주유비 5만 원 법인카드') · 결제 수단 칸까지 · '이번 달 남는 거 얼마야'`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-955 말 한마디 다듬기 19(근무 · 기간 일정 말)
{
  const pl = (q: string) => planCommand(q, { today: '2026-12-14', clients: [{ id: 'c1', companyName: '대성기계' }], nowMin: 600 } as never) as { kind: string; items?: { content: string; date: string; kind: string; split?: boolean }[]; cmd?: { items?: { content: string; date: string; kind: string }[] }; target?: string; query?: { next?: { pick?: string }; word?: string } } | null
  const show = (q: string) => {
    const p = pl(q)
    if (!p) return 'null'
    const items = p.items ?? p.cmd?.items
    if (p.kind === 'todo' && items) return `할 일 ${items.map((i) => `${i.date.slice(5)} ${i.content}${i.kind === 'personal' ? '(개인)' : ''}`).join(' | ')}`
    if (p.kind === 'schedule') return `일정${p.query?.next?.pick ? ` ${p.query.next.pick}` : ''}${p.query?.word ? ` '${p.query.word}'` : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '…부터 …까지' 가 시작 날 하루에 '26일까지 휴가' 한 줄로 · 뒤에 붙인 길이가 따로 한 줄로
    ['12월 24일부터 26일까지 휴가 넣어 줘', '할 일 12-24 휴가(개인) | 12-25 휴가(개인) | 12-26 휴가(개인)'],
    ['다음 주 월요일부터 수요일까지 출장 넣어 줘', '할 일 12-21 출장 | 12-22 출장 | 12-23 출장'],
    ['12월 30일부터 1월 2일까지 휴가 넣어 줘', '할 일 12-30 휴가(개인) | 12-31 휴가(개인) | 01-01 휴가(개인) | 01-02 휴가(개인)'],
    ['금요일 오후 2시에 세무사 미팅 넣어 줘 30분', '할 일 12-18 오후 2시~2시 반 세무사 미팅'],
    ['내일 오전 10시 반 회의 넣어 줘 한 시간 반 동안', '할 일 12-15 오전 10시 반~12시 회의'],
    // 말끝 없는 근무 말 — 넣을 할 일 판(한 번 누르게)
    ['내일 연차야', '할 일 12-15 연차(개인)'],
    ['오늘 외근', '할 일 12-14 외근'],
    ['다음 주 내내 출장이야', '할 일 12-21 출장 | 12-22 출장 | 12-23 출장 | 12-24 출장 | 12-25 출장'],
    // 짧은 물음
    ['이번 주 남은 일정', '일정'],
    ['내일 첫 미팅 어디야', '일정 first'],
    ['이번 주 휴가 언제야', "일정 '휴가'"],
    ['내일 일정 다 취소해 줘', 'refuse'],
    // 그대로인 것
    ['내일 3시부터 5시까지 회의 넣어 줘', '할 일 12-15 3시~5시 회의'],
    ['금요일까지 견적서 보내기 넣어 줘', '할 일 12-18 견적서 보내기'],
    ['휴가 가고 싶다', 'null'],
    ['일정 화면 어디야', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  const span = pl('12월 24일부터 26일까지 휴가 넣어 줘')
  if (!((span?.items ?? span?.cmd?.items ?? []).every((i) => (i as { split?: boolean }).split))) bad.push('기간 일정은 한 번 누르게(split)')
  check(`D-955 말 한마디 다듬기 19(근무 · 기간 일정) ${said.length}가지 — 🔴 '…부터 …까지 휴가'(하루에 '26일까지 휴가' 로) → 날마다 한 줄 · 🔴 '…넣어 줘 30분'(따로 한 줄) → 시각 범위 · '내일 연차야 · 오늘 외근 · 다음 주 내내 출장' · '내일 첫 미팅 어디야'`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-956 말 한마디 다듬기 20(할 일 정리 말)
{
  const ctx = { today: '2026-12-14', clients: [{ id: 'c3', companyName: '한솔테크(주)' }], nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; cmd?: { action?: string; words?: string[]; scope?: string; all?: boolean; ask?: boolean }; dayBack?: number } | null
    if (!p) return 'null'
    if (p.kind === 'todo-edit') return `할 일 ${p.cmd?.action} ${p.cmd?.scope}${p.cmd?.all ? ' 다' : ''} [${(p.cmd?.words ?? []).join(',')}]${p.cmd?.ask ? ' 한 번' : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    // 🔴 '어제 · 못 · 안' 이 할 일 낱말로 읽혔다
    ['어제 못 한 거 오늘로 옮겨 줘', '할 일 move overdue []'],
    ['밀린 거 다 오늘로 옮겨 줘', '할 일 move overdue 다 []'],
    ['안 한 거 다 내일로', '할 일 move undone 다 [] 한 번'],
    ['오늘 안 한 거 다 내일로 옮겨 줘', '할 일 move today 다 []'],
    // 🔴 무엇인지 가리키기만 한 말이 '하기' 한 줄로
    ['이거 내일 해야겠다', 'null'],
    // 메모체 말끝 · 짧은 물음
    ['견적서 보냄', '할 일 done any [견적서]'],
    ['세무사 통화함', '할 일 done any [세무사,통화]'],
    ['오늘 한 거 뭐야', 'week'],
    // 그대로인 것
    ['견적서 보낸 거 다 끝났어?', 'null'],
    ['밀린 일 없어', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  // 이어 말하기 — 뒤 마디의 '다시 …' 에 앞 마디의 상대를 붙인다
  const cp = compoundParts('한솔테크 통화 완료하고 다음 주 화요일에 다시 연락', ctx)
  const second = cp?.[1]?.plan as { kind: string; items?: { content: string; date: string; clientId: string | null }[] } | undefined
  if (!(cp?.[0]?.plan.kind === 'todo-edit' && second?.kind === 'todo' && second.items?.[0]?.content === '한솔테크(주) 다시 연락' && second.items[0].date === '2026-12-22' && second.items[0].clientId === 'c3')) bad.push(`이어 말하기 → ${JSON.stringify(cp?.map((p) => p.text))}`)
  const cp2 = compoundParts('세무사 통화 끝냈고 다음 주 화요일에 다시 전화하기', ctx)
  const s2 = cp2?.[1]?.plan as { items?: { content: string }[] } | undefined
  if (s2?.items?.[0]?.content !== '세무사 다시 전화하기') bad.push(`세무사 → ${JSON.stringify(cp2?.map((p) => p.text))}`)
  check(`D-956 말 한마디 다듬기 20(할 일 정리) ${said.length}가지 + 이어 말하기 2 — 🔴 '어제 못 한 거 · 안 한 거 다 내일로'(낱말 '어제 · 못 · 안' 으로) → 밀린 · 안 끝낸 할 일 · 🔴 '이거 내일 해야겠다'('하기' 한 줄) → 받지 않음 · '견적서 보냄 · 세무사 통화함' · '…완료하고 다음 주 화요일에 다시 연락' 의 상대`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-959 남긴 일 끝내기(올렸어 · 해지 · 받을 날 · 영업 칸)
{
  // '스레드상회' 같은 업체가 있어도 '스레드 올렸어' 는 내 글이다(채널 이름이 업체 이름에 걸리지 않게 — 브라우저 시험에서 겪음)
  const ctx = { today: '2026-12-15', clients: [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c9', companyName: '스레드상회' }], nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; cmd?: { channel?: string; name?: string; field?: string; value?: string; append?: boolean; ask?: boolean; feeWords?: string[] } } | null
    if (!p) return 'null'
    if (p.kind === 'post-mark') return `올림 ${p.cmd?.channel}`
    if (p.kind === 'sub-end') return `해지 ${p.cmd?.name}`
    if (p.kind === 'client-edit') return `고침 ${p.cmd?.field} ${p.cmd?.value}${p.cmd?.append ? ' 보탬' : ''}${p.cmd?.ask ? ' 한 번' : ''}`
    return p.kind
  }
  const said: [string, string][] = [
    // 글 보관함 [올렸어요]
    ['스레드 올렸어', '올림 threads'],
    ['방금 쓴 릴스 올렸어', '올림 shorts'],
    ['오늘 글 올렸어요', '올림 any'],
    ['쇼츠 대본 업로드했어', '올림 shorts'],
    ['이번 주 몇 편 올렸어', 'posted'],
    ['스레드 올려야 돼', 'null'],
    ['스레드 아직 안 올렸어', 'null'],
    ['블로그 글 올렸어', 'todo-edit'], // 글 보관함이 없는 곳 — 예전 그대로(할 일 끝내기)
    ['한솔테크 서류 올렸어', 'todo-edit'], // 업체 이야기 — 예전 그대로
    // 정기 결제 해지
    ['넷플릭스 해지했어', '해지 넷플릭스'],
    ['노션 구독 해지해 줘', '해지 노션'],
    ['챗GPT 정기 결제 끊었어', '해지 챗GPT'],
    ['어도비 해지됨', '해지 어도비'],
    ['한솔테크 계약 해지했어', 'todo-edit'], // 업체 계약은 정기 결제가 아니다 — 예전 그대로
    ['넷플릭스 해지하는 방법', 'null'],
    ['넷플릭스 해지해야 돼', 'null'],
    ['적금 해지했어', 'todo-edit'], // 예전 그대로
    // 받기로 한 날
    ['한솔테크 잔금 다음 주 금요일에 들어온대', '고침 feeDue 2026-12-25 한 번'],
    ['한솔테크 계약금 20일에 준대', '고침 feeDue 2026-12-20 한 번'],
    ['한솔테크 잔금 받을 날 12월 28일로 바꿔 줘', '고침 feeDue 2026-12-28'],
    ['한솔테크 잔금 들어왔어', 'fee'],
    ['한솔테크 잔금 언제 들어와', 'client'],
    ['한솔테크 잔금 다음 주에 준대', 'null'], // 날을 콕 집지 않은 들은 말은 대화가(D-767)
    // 영업 칸
    ['한솔테크 소개한 사람 김철수 대표로 적어 줘', '고침 salesReferrer 김철수 대표'],
    ['한솔테크 관심 분야에 정책자금 추가해 줘', '고침 salesInterest 정책자금 보탬'],
    ['한솔테크 관심 분야 절세랑 가업승계로 적어 줘', '고침 salesInterest 절세, 가업승계'],
    ['한솔테크 예상 수수료 300만 원으로 적어 줘', '고침 salesFee 3000000'],
    ['한솔테크 관심 분야 뭐야', 'client'],
    // 가장자리(넣어 보며 찾은 것) — 무엇인지 안 말한 해지 · 회사 예상 매출 · '받기로 했어' · 말끝 없는 '추가'
    ['정기결제 하나 해지했어', 'todo-edit'],
    ['유튜브 프리미엄 해지했어', '해지 유튜브 프리미엄'],
    ['한솔테크 예상 매출 3억으로 적어 줘', '고침 fact 3억원'],
    ['한솔테크 잔금 금요일에 받기로 했어', '고침 feeDue 2026-12-18 한 번'],
    ['한솔테크 관심사 연구소 추가', '고침 salesInterest 연구소 보탬'],
    ['릴스 올렸어요', '올림 shorts'],
    // 독립 검토 — 정기 결제가 아닌 해지 · 글 보관함이 아닌 올림 · 메모 먼저
    ['근저당 해지했어', 'NOT'],
    ['노란우산공제 해지했어', 'NOT'],
    ['퇴직연금 해지했어', 'NOT'],
    ['사무실 임대 해지했어', 'NOT'],
    ['질권 해지했어', 'NOT'],
    ['구글 드라이브에 올렸어', 'NOT'],
    ['구글 리뷰 올렸어', 'NOT'],
    ['단톡방에 공지 글 올렸어', 'NOT'],
    ['메모해 줘 넷플릭스 해지했어', 'memo'],
    ['글 올렸어', '올림 any'],
  ]
  const bad = said.filter(([q, w]) => (w === 'NOT' ? /^(올림|해지)/.test(show(q)) : show(q) !== w)).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  // 정기 결제 이름 찾기
  const subs = [{ name: 'Netflix 넷플릭스' }, { name: '노션 (Notion)' }, { name: 'ChatGPT Plus' }, { name: '유튜브 프리미엄' }]
  if (matchSubs(subs, '넷플릭스').length !== 1 || matchSubs(subs, 'chatgpt').length !== 1 || matchSubs(subs, '노션').length !== 1 || matchSubs(subs, '디즈니').length !== 0) bad.push('정기 결제 이름 찾기')
  // 받기로 한 날 — 안 받은 돈에서 이름으로 하나 · 둘이면 묻기 · 되돌리기
  const fee = (id: string, kind: string, label: string, receivedAt: string | null = null) => ({ id, serviceKey: null, kind, label, amount: 3000000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-12-18', receivedAt, note: '' })
  const rec = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'active', fees: [fee('f1', 'deposit', '계약금', '2026-11-01'), fee('f2', 'success', '잔금'), fee('f3', 'interim', '중도금')] } as never)
  const o1 = editOutcome(clientEditCommand('한솔테크 잔금 받을 날 12월 28일로 바꿔 줘', [{ id: 'c3', companyName: '한솔테크(주)' }], {}, '2026-12-15')!, rec)
  if (!(o1.type === 'write' && o1.next.fees.find((f) => f.id === 'f2')?.dueDate === '2026-12-28' && o1.next.fees.find((f) => f.id === 'f3')?.dueDate === '2026-12-18' && o1.revert(o1.next).fees.find((f) => f.id === 'f2')?.dueDate === '2026-12-18')) bad.push(`받을 날 → ${o1.type} ${o1.result.title}`)
  const o2 = editOutcome({ clientId: 'c3', field: 'feeDue', value: '2026-12-28', heard: '', feeWords: [] }, rec)
  if (!(o2.type === 'info' && o2.result.rows.length === 2)) bad.push(`어느 돈인지 모를 때 → ${o2.type} ${o2.result.title}`)
  // 영업 칸 — 관심 분야 보탬 · 되돌리기
  const lead = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'lead', sales: { stage: 'm1done', source: '', referrer: '', interests: ['절세'], concern: '', expectedFee: null, history: [], movedAt: '2026-12-01T00:00:00Z' } } as never)
  const o3 = editOutcome(clientEditCommand('한솔테크 관심 분야에 정책자금 추가해 줘', [{ id: 'c3', companyName: '한솔테크(주)' }])!, lead)
  if (!(o3.type === 'write' && o3.next.sales?.interests.join() === '절세,정책자금' && o3.revert(o3.next).sales?.interests.join() === '절세')) bad.push(`관심 분야 보탬 → ${o3.type === 'write' ? o3.next.sales?.interests.join() : o3.result.title}`)
  const o4 = editOutcome(clientEditCommand('한솔테크 예상 수수료 300만 원으로 적어 줘', [{ id: 'c3', companyName: '한솔테크(주)' }])!, lead)
  if (!(o4.type === 'write' && o4.next.sales?.expectedFee === 3000000 && o4.result.title.includes('3,000,000원'))) bad.push(`예상 수수료 → ${o4.result.title}`)
  // 조건이 되면 받는 돈(성공보수 조건)은 날짜를 적지 않는다 — '적었어요' 라고 말하지 않는다(독립 검토)
  const cond = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'active', fees: [{ ...fee('f9', 'success', '성공보수'), dueDate: '', conditionKind: 'funding_executed' }] } as never)
  const o5 = editOutcome({ clientId: 'c3', field: 'feeDue', value: '2026-12-28', heard: '', feeWords: ['성공보수'] }, cond)
  if (!(o5.type === 'info' && /조건이 되면 받는 돈/.test(o5.result.title))) bad.push(`조건 돈 → ${o5.type} ${o5.result.title}`)
  check(`D-959 남긴 일 끝내기 ${said.length}가지 + 실행 5 — '스레드 올렸어'(글 보관함 [올렸어요]) · '넷플릭스 해지했어'(정기 결제 해지) · '잔금 다음 주 금요일에 들어온대'(받기로 한 날 · 한 번 누르게) · 소개한 사람 · 관심 분야(보탬) · 예상 수수료`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-960 기억 묻기(AI 비서 기억 창고 한 장)
{
  const ctx = { today: '2026-12-15', clients: [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c5', companyName: '다움에너지' }], nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; ask?: { clientId?: string | null } } | null
    if (!p) return 'null'
    return p.kind === 'memory' ? `기억 ${p.ask?.clientId ?? '전체'}` : p.kind
  }
  const said: [string, string][] = [
    ['기억해 둔 거 뭐 있어', '기억 전체'],
    ['내가 기억해 달라고 한 거 뭐야', '기억 전체'],
    ['기억 창고 보여 줘', '기억 전체'],
    ['뭐 기억하고 있어', '기억 전체'],
    ['나에 대해 뭐 기억하고 있어', '기억 전체'],
    ['한솔테크 관련 기억 뭐 있어', '기억 c3'],
    ['다움에너지 기억해 둔 거 보여 줘', '기억 c5'],
    // 그대로인 것 — 업체 최근 기록 · 기억하라는 말 · 기억이 안 난다는 말
    ['한솔테크 지난번에 뭐라고 했지', 'history'],
    ['기억해 줘 한솔테크 대표님은 오전 통화 선호', 'null'],
    ['기억이 안 나', 'null'],
    ['그거 기억 나?', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  const mem = (id: string, text: string, clientId: string, at: string, pinned = false) => ({ id, text, clientId, owner: 'u', kind: 'manual' as const, source: null, pinned, createdAt: at, updatedAt: at })
  const ms = [mem('m1', '한솔테크 대표님은 오전 통화 선호', '', '2026-12-10T01:00:00Z'), mem('m2', '보고서는 한 장으로', '', '2026-12-12T01:00:00Z', true), mem('m3', '공장 이전 예정', 'c3', '2026-12-11T01:00:00Z')]
  const recs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const all = memoryResult({ clientId: null, heard: '' }, ms, recs, true)
  const one = memoryResult({ clientId: 'c3', heard: '' }, ms, recs, true)
  const none = memoryResult({ clientId: null, heard: '' }, null, recs, false)
  if (!(all.title === '기억해 둔 것 3개' && all.rows[0].value === '보고서는 한 장으로' && all.links[0]?.path === '/assistant?mem=')) bad.push(`전체 → ${all.title} ${all.rows.map((r) => r.value).join('/')}`)
  if (!(one.title === '한솔테크(주)에 대해 기억해 둔 것 2개' && one.rows.map((r) => r.value).join('/') === '공장 이전 예정/한솔테크 대표님은 오전 통화 선호' && one.links[0]?.path === '/assistant?mem=%ED%95%9C%EC%86%94%ED%85%8C%ED%81%AC')) bad.push(`업체 → ${one.title} ${one.rows.map((r) => r.value).join('/')} ${one.links[0]?.path}`)
  if (!(none.title === '아직 기억해 둔 것이 없어요' && none.links.length === 0)) bad.push(`기억 창고 없는 계정 → ${none.title}`)
  check(`D-960 기억 묻기 ${said.length}가지 + 한 장 3 — '기억해 둔 거 뭐 있어 · ○○ 관련 기억' → 기억 창고 그대로(고정 먼저 · 새것 먼저 · 업체에 묶인 것 + 이름이 든 것) · 기억 창고 없는 계정은 '없어요'(AI 비서 길 0)`, bad.length === 0, bad.join(' / '))
}

// ---------------------------------------------------------------- D-961 저녁 한 장(하루 마무리 · 이 기기 알림)
{
  const ctx = { today: '2026-12-15', clients: [{ id: 'c3', companyName: '한솔테크(주)' }], nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; cmd?: { key?: string; value?: string } } | null
    return !p ? 'null' : p.kind === 'setting' ? `설정 ${p.cmd?.key} ${p.cmd?.value}` : p.kind
  }
  const said: [string, string][] = [
    ['매일 저녁 6시 반에 하루 마무리 알려 줘', '설정 notify-evening 18:30'],
    ['날마다 저녁 6시에 남은 일 알려 줘', '설정 notify-evening 18:00'],
    ['저녁 한 장 7시로 바꿔 줘', '설정 notify-evening 19:00'],
    ['저녁 한 장 꺼 줘', '설정 notify-evening '],
    ['하루 마무리 알림 꺼 줘', '설정 notify-evening '],
    // 독립 검토 — 늘 하는 일이 아닌 '오후 3시에 마무리해 줘' · 할 일 알림 '저녁 알림 꺼 줘'(D-933)는 설정이 아니다
    ['오후 3시에 마무리해 줘', 'NOT설정'],
    ['저녁 6시에 남은 일 알려 줘', 'NOT설정'],
    ['저녁 알림 꺼 줘', 'NOT설정'],
    ['퇴근 알림 꺼 줘', 'NOT설정'],
    ['저녁 알림 7시로 바꿔 줘', 'NOT설정'],
    ['오늘 마무리해 줘', 'brief'],
    ['저녁 7시에 운동 가라고 알려 줘', 'todo'],
    ['매일 저녁 9시에 약 먹으라고 알려 줘', 'todo'],
  ]
  const bad = said.filter(([q, w]) => (w === 'NOT설정' ? show(q).startsWith('설정') : show(q) !== w)).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  const D = '2026-12-15'
  const at = (h: number, m: number) => new Date(`${D}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`)
  const pref = { on: true, morning: '08:30', ahead: 0, evening: '18:30' }
  const wrap = { title: '오늘 마무리 — 남은 할 일 2개 · 늦은 것 1개', quiet: false }
  const ev = (now: Date, w: { title: string; quiet: boolean } | null = wrap, p = pref, sent: string[] = []) => planNotices({ now, today: D, entries: [], clients: [], pref: p, sent: new Set(sent), brief: null, wrap: w })
  const a1 = ev(at(18, 31))
  if (!(a1.length === 1 && a1[0].id === `evening:${D}` && a1[0].title === '오늘 마무리 한 장' && a1[0].body === wrap.title && a1[0].url.includes(encodeURIComponent('오늘 마무리해 줘')))) bad.push(`18:31 → ${JSON.stringify(a1)}`)
  if (ev(at(18, 20)).length !== 0) bad.push('정한 시각 전에 보냄')
  if (ev(at(21, 31)).length !== 0) bad.push('세 시간 지나서 보냄')
  if (ev(at(19, 0), { title: '오늘 할 일은 다 끝냈어요', quiet: true }).length !== 0) bad.push('남은 것이 없는데 보냄')
  if (ev(at(19, 0), wrap, { ...pref, evening: '' }).length !== 0) bad.push('끈 채 보냄')
  if (ev(at(19, 0), wrap, pref, [`evening:${D}`]).length !== 0) bad.push('하루 두 번 보냄')
  if (/한솔|㈜|\(주\)/.test(wrap.title)) bad.push('이름이 든 머리 글')
  check(`D-961 저녁 한 장 — 말 ${said.length}가지(설정 · 하루 마무리 · 할 일 알림은 그대로) · 알림 6경우(정한 시각부터 세 시간 · 남은 것이 있을 때만 · 끔 · 하루 한 번 · 머리 글 숫자만)`, bad.length === 0, bad.join(' / '))
}


// ---------------------------------------------------------------- D-963 기록에서 찾기(업무 일기 · 업체 메모 · 기억 창고)
{
  const ctx = { today: '2026-12-15', clients: [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c5', companyName: '다움에너지' }], nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; ask?: { clientId?: string | null; words?: string[]; fields?: string[] } } | null
    if (!p) return 'null'
    return p.kind === 'recall' ? `찾기 ${p.ask?.clientId ?? '전체'} ${p.ask?.words?.join('+')}` : p.kind
  }
  const said: [string, string][] = [
    ['한솔테크 대표님 골프 좋아한다고 했었나', '찾기 c3 골프'],
    ['한솔테크 공장 이전 얘기 뭐였지', '찾기 c3 공장+이전'],
    ['한솔테크 대표님 취미 뭐였지', '찾기 c3 취미'],
    ['한솔테크 세무사 이름 뭐였더라', '찾기 c3 세무사'],
    ['한솔테크 대표 아들 이름 뭐였지', '찾기 c3 아들'],
    ['한솔테크 잔금 얘기 했었나', 'client'], // 돈 탭 한 줄이 먼저(독립 검토 뒤 — 기록에서 찾기는 맨 끝)
    ['한솔테크 기록에서 세무사 찾아 줘', '찾기 c3 세무사'],
    ['메모에서 골프 찾아 줘', '찾기 전체 골프'],
    ['가지급금 들어간 메모 보여 줘', '찾기 전체 가지급금'],
    ['골프 좋아하는 대표님 누구였지', '찾기 전체 골프'],
    ['지난번에 골프 얘기한 업체 어디였지', '찾기 전체 골프'],
    ['세무사 얘기 나온 업체 어디야', '찾기 전체 세무사'],
    // 그대로인 것 — 낱말 없는 지난 기록 · 회사 정보 칸 · 때 · 수 · 그 칸 이야기 · 기억 창고 · 쓰는 말 · 조건 목록
    ['한솔테크 지난번에 뭐라고 했지', 'history'],
    ['한솔테크 얘기 뭐였지', 'history'],
    ['한솔테크 대표님 성함이 뭐였지', 'client'],
    ['한솔테크 대표 이름이 뭐였더라', 'client'],
    ['한솔테크 언제 계약했더라', 'client'],
    ['한솔테크 직원 몇 명이었지', 'client'],
    ['한솔테크 서류 뭐였지', 'client'],
    ['한솔테크 일정 뭐였지', 'schedule'],
    ['기억해 둔 거 뭐 있어', 'memory'],
    ['서울에 있는 업체 어디야', 'list'],
    ['한솔테크 메모해 줘 대표님 골프 좋아하심', 'memo'],
    ['한솔테크 미팅 내일 3시로 잡아 줘', 'todo'],
    // 독립 검토 — 다른 길잡이가 읽는 말을 가로채지 않는다(기록에서 찾기는 맨 끝에)
    ['한솔테크 사업자등록번호 뭐였지', 'client'],
    ['한솔테크 사업장 주소 뭐였지', 'client'],
    ['한솔테크 주업종 뭐였지', 'client'],
    ['한솔테크 계약 기간 뭐였지', 'client'],
    ['한솔테크 정책자금 진행 어디까지 했었지', 'client'],
    ['한솔테크 어제 뭐라고 했었지', 'history'],
    ['인증 만료된다던 업체 어디야', 'list'],
    ['한솔테크 단가 얘기 했었나', '찾기 c3 단가'],
    ['한솔 테크 대표님 골프 좋아한다고 했었나', '찾기 c3 골프'],
    // 다시 검토 — 앞으로의 일 · 순위 물음은 기록에서 찾지 않는다
    ['다음 주에 통화한다던 고객 누구야', 'null'],
    ['세금 제일 많이 나온 업체 어디야', 'null'],
  ]
  const bad = said.filter(([q, w]) => show(q) !== w).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  const j = (id: string, clientId: string, content: string, entryDate: string, extra: Record<string, unknown> = {}) => ({ id, workspaceId: null, ownerId: null, entryDate, entryType: 'note', content, clientId, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: `${entryDate}T01:00:00Z`, updatedAt: `${entryDate}T01:00:00Z`, ...extra })
  const journal = [
    j('j1', 'c3', '대표님 골프 좋아하심 — 다음 달 라운딩 제안', '2026-12-03'),
    j('j2', 'c3', '공장 이전 검토 중(내년 3월 · 화성)', '2026-12-05', { entryType: 'call' }),
    j('j3', 'c5', '대표님 골프 매주 토요일', '2026-12-08'),
    j('j4', 'c3', '골프 이야기 — 개인 일정', '2026-12-09', { serviceKey: 'personal' }),
    j('j5', 'c3', '골프 약속 잡기', '2026-12-20', { entryType: 'follow_up' }),
  ]
  const recs = [{ id: 'c3', companyName: '한솔테크(주)', notes: '세무사 김세무 010-0000-0000', sales: { concern: '가지급금 정리' } }, { id: 'c5', companyName: '다움에너지', notes: '' }] as never
  const mem = (id: string, text: string, clientId: string) => ({ id, text, clientId, owner: 'u', kind: 'manual' as const, source: null, pinned: false, createdAt: '2026-12-10T01:00:00Z', updatedAt: '2026-12-10T01:00:00Z' })
  const mems = [mem('m1', '한솔테크 대표님 골프 핸디 90', ''), mem('m2', '다움에너지 대표님 등산', 'c5')]
  const r1 = recallResult(recallAsk('한솔테크 대표님 골프 좋아한다고 했었나', [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c5', companyName: '다움에너지' }])!, recs, journal as never, mems as never, '2026-12-15')
  if (!(r1.title === "한솔테크(주) 기록에 '골프'가 나온 곳 2개" && r1.rows[0].value.includes('핸디 90') && r1.rows[1].value.includes('라운딩') && r1.links[0].path.includes('?tab=journal&find='))) bad.push(`업체 하나 → ${r1.title} ${r1.rows.map((r) => r.value).join('/')}`)
  const r2 = recallResult({ kind: 'recall', clientId: null, words: ['골프'], heard: '' }, recs, journal as never, null, '2026-12-15')
  if (!(r2.title === "'골프'가 나온 기록 2개 · 업체 2곳" && r2.rows[0].label.startsWith('다움에너지') && r2.rows[1].label.startsWith('한솔테크(주)'))) bad.push(`모든 업체 → ${r2.title} ${r2.rows.map((r) => r.label).join('/')}`)
  const r3 = recallResult({ kind: 'recall', clientId: 'c3', words: ['세무사'], heard: '' }, recs, journal as never, null, '2026-12-15')
  if (!(r3.rows.length === 1 && r3.rows[0].label === '업체 메모')) bad.push(`업체 메모 칸 → ${r3.title}`)
  const r4 = recallResult({ kind: 'recall', clientId: 'c3', words: ['요트'], heard: '' }, recs, journal as never, mems as never, '2026-12-15')
  if (!(r4.rows.length === 0 && /못 찾았어요/.test(r4.title) && !r4.aiText)) bad.push(`없음 → ${r4.title}`)
  const r5 = recallResult({ kind: 'recall', clientId: 'c3', words: ['공장', '화성'], heard: '' }, recs, journal as never, null, '2026-12-15')
  if (!(r5.rows.length === 1 && r5.rows[0].label === '12/5 · 통화')) bad.push(`낱말 둘 → ${r5.title} ${r5.rows.map((r) => r.label).join('/')}`)
  check(`D-963 기록에서 찾기 ${said.length}가지 + 한 장 5 — '○○ 대표님 골프 좋아한다고 했었나 · 기록에서 가지급금 찾아 줘 · 골프 얘기 나온 업체 어디였지' → 업무 일기 · 업체 메모 · 기억 창고에서 그 낱말이 든 줄만(개인 일정 · 안 끝낸 할 일 빼고 · 없으면 '못 찾았어요' — 지어내지 않음)`, bad.length === 0, bad.join(' / '))
}


// ---------------------------------------------------------------- D-1033 아침 한 장에 세금계산서 기한
{
  const fee = (id: string, receivedAt: string, extra: Record<string, unknown> = {}) => ({ id, label: '착수금', amount: 3_000_000, dueDate: '', receivedAt, serviceKey: null, conditionKind: null, ...extra })
  const recs = [normalizeClientOps({ id: 'i1', companyName: '한솔테크(주)', status: 'active', fees: [fee('a', '2026-12-05'), fee('b', '2026-12-08', { invoiceAt: '2026-12-09' })] } as unknown as Parameters<typeof normalizeClientOps>[0])]
  const on = { on: true, from: '2026-12', vat: 'included' } as unknown as Parameters<typeof briefInputOf>[5]
  const at = (today: string, set = on) => briefResult(briefInputOf(today, [], recs, recs, null, set))
  const near = at('2027-01-08')
  const bad: string[] = []
  if (!(near.title === '오늘 — 세금계산서 1건' && near.rows.some((r) => r.label === '세금계산서 발행 1건' && r.value === '1/11까지') && near.links?.some((l) => l.path === '/money?invoice=1'))) bad.push(`기한 앞 → ${near.title} ${JSON.stringify(near.rows)}`)
  if (!/기한 지남/.test(at('2027-01-13').rows.find((r) => r.label.startsWith('세금계산서'))?.value ?? '')) bad.push('기한 지남')
  if (at('2026-12-20').rows.some((r) => r.label.startsWith('세금계산서'))) bad.push('아직 먼 기한에도 줄')
  if (at('2027-01-08', null as never).rows.some((r) => r.label.startsWith('세금계산서')) || at('2027-01-08', { on: false } as never).rows.some((r) => r.label.startsWith('세금계산서'))) bad.push('안 켰는데 줄')
  check('D-1033 아침 한 장 — 기한이 닷새 안이거나 지난 세금계산서만 · 켠 곳만 · 머리 글은 건수만(업체 이름 0)', bad.length === 0, bad)
}

// ---------------------------------------------------------------- D-965 아침 한 장에 오늘 생일인 대표님
{
  const T = '2026-12-15'
  const rec = (id: string, companyName: string, representativeBirth: string, extra: Record<string, unknown> = {}) => normalizeClientOps({ id, companyName, status: 'active', representativeBirth, representativeName: '김대표', ...extra } as never)
  const recs = [rec('b1', '한솔테크(주)', '1968-12-15'), rec('b2', '다움에너지', '1975-12-16'), rec('b3', '보관상사', '1980-12-15', { archivedAt: '2026-11-01T00:00:00Z' }), rec('b4', '미래상사', '')]
  const r = briefResult(briefInputOf(T, [], recs))
  const row = r.rows.find((x) => x.label.startsWith('오늘 생일'))
  const bad: string[] = []
  if (!(row && row.label === '오늘 생일 1분' && row.value.startsWith('한솔테크(주) 대표님') && !/김대표|1968/.test(row.value))) bad.push(`줄 → ${JSON.stringify(row)}`)
  if (!(r.title === '오늘 — 대표님 생일 1분' && !/한솔|김/.test(r.title))) bad.push(`머리 글 → ${r.title}`)
  const none = briefResult(briefInputOf('2026-12-17', [], recs))
  if (none.rows.some((x) => x.label.startsWith('오늘 생일'))) bad.push('생일 아닌 날에 줄')
  // D-968 하루 마무리 한 장에 내일 생일 — 줄로만(머리 글 그대로)
  const w = wrapResult({ ...briefInputOf('2026-12-15', [], recs), did: { total: 0, finished: 0, latest: '' }, tomorrow: '2026-12-16' })
  const wrow = w.rows.find((x) => x.label.startsWith('내일 생일'))
  if (!(wrow && wrow.label === '내일 생일 1분' && wrow.value.startsWith('다움에너지 대표님') && !/생일/.test(w.title))) bad.push(`마무리 → ${w.title} ${JSON.stringify(wrow)}`)
  const ny = briefInputOf('2026-12-31', [], [rec('n1', '새해상사', '1970-01-01')])
  if (ny.birthdaysTomorrow?.[0] !== '새해상사') bad.push('12월 31일 → 1월 1일')
  check(`D-965 아침 한 장 · 오늘 브리핑에 오늘 생일인 대표님 — 업체 이름만(대표 이름 · 해 0) · 머리 글은 숫자만(잠금 화면) · 보관한 업체 · 생년월일 없는 업체는 빼고`, bad.length === 0, bad.join(' / '))
}


// ---------------------------------------------------------------- D-966 누구를 만났는지 · '…한다던 업체 어디였지'
{
  const ctx = { today: '2026-12-15', clients: [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c5', companyName: '다움에너지' }], nowMin: 600 } as never
  const show = (q: string) => {
    const p = planCommand(q, ctx) as { kind: string; ask?: { span?: string; focus?: string; count?: boolean; words?: string[] } } | null
    if (!p) return 'null'
    return p.kind === 'met' ? `만남 ${p.ask?.focus} ${p.ask?.span}${p.ask?.count ? ' 수' : ''}` : p.kind === 'recall' ? `찾기 ${p.ask?.words?.join('+')}` : p.kind
  }
  const said: [string, string][] = [
    ['어제 누구 만났지', '만남 meet yesterday'],
    ['어제 통화한 업체 어디야', '만남 call yesterday'],
    ['지난주에 만난 고객 누구야', '만남 meet lastWeek'],
    ['이번 주에 미팅한 업체 어디야', '만남 meet thisWeek'],
    ['이번 달에 몇 곳 만났어', '만남 meet thisMonth 수'],
    ['마지막으로 통화한 고객 누구야', '만남 call latest'],
    ['지난번에 만난 업체 어디였지', '만남 meet latest'],
    ['최근에 연락한 고객 누구야', '만남 any latest'],
    ['공장 이전한다던 업체 어디였지', '찾기 공장+이전'],
    ['세무조사 받는다던 업체 어디야', '찾기 세무조사'],
    // 그대로 — 앞으로의 약속 · 업체를 말한 것 · 오래 연락 안 한 고객
    ['내일 누구 만나', 'schedule'],
    ['이번 주 누구 만나', 'schedule'],
    ['어제 한솔테크랑 뭐 얘기했지', 'history'],
    ['오래 연락 안 한 고객 누구야', 'list'],
    // 독립 검토 — 앞으로의 약속 · 모르는 기간 · 조건이 붙은 물음은 받지 않는다 · '얘기한' 속 '기한'
    ['내일 미팅한다는 업체 어디야', 'NOT만남'],
    ['오늘 오후에 방문한다고 한 업체 어디야', 'NOT만남'],
    ['그저께 만난 업체 어디야', '만남 meet day'],
    ['지난주 금요일에 통화한 고객 누구야', '만남 call day'],
    ['올해 몇 곳 만났어', '만남 meet thisYear 수'],
    ['작년에 만난 업체 어디야', '만남 meet range'],
    ['3일 전에 통화한 고객 누구야', 'NOT만남'],
    ['통화한 고객 중 계약한 곳 몇 곳이야', 'NOT만남'],
    ['미팅한 업체 중에 계약 안 한 곳 어디야', 'NOT만남'],
    ['어제 얘기한 업체 어디야', 'NOT목록'],
    ['방문한 업체 주소 어디야', 'NOT만남'],
    ['미팅했던 업체 서류 다 받았어 누구 남았어', 'NOT만남'],
  ]
  const bad = said.filter(([q, w]) => (w === 'NOT만남' ? show(q).startsWith('만남') : w === 'NOT목록' ? show(q) === 'list' : show(q) !== w)).map(([q, w]) => `${q} → ${show(q)} (기대 ${w})`)
  const j = (id: string, clientId: string, content: string, entryDate: string, extra: Record<string, unknown> = {}) => ({ id, workspaceId: null, ownerId: null, entryDate, entryType: 'note', content, clientId, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: `${entryDate}T01:00:00Z`, updatedAt: `${entryDate}T01:00:00Z`, ...extra })
  const journal = [
    j('p', 'c5', '3차 미팅 잡기', '2026-12-14'),
    j('q', 'c3', '전화번호 바뀜 010-1111-2222', '2026-12-14'),
    j('a', 'c3', '2차 미팅 — 정책자금 서류 이야기', '2026-12-14'),
    j('b', 'c5', '대표님과 통화 — 견적 다시', '2026-12-14', { entryType: 'call' }),
    j('c', 'c5', '방문 상담', '2026-12-09'),
    j('d', 'c3', '미팅 준비 — 개인', '2026-12-14', { serviceKey: 'personal' }),
    j('e', 'c3', '다음 주 미팅 잡기', '2026-12-16', { entryType: 'follow_up' }),
  ]
  const recs = [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c5', companyName: '다움에너지' }] as never
  const y = metResult({ kind: 'met', focus: 'meet', span: 'yesterday', count: false, heard: '' }, recs, journal as never, '2026-12-15')
  if (!(y.title === '어제 만난 업체 1곳' && y.rows[0].label.startsWith('한솔테크(주) · 12/14'))) bad.push(`어제 만남 → ${y.title} ${y.rows.map((r) => r.label).join('/')}`)
  const c = metResult({ kind: 'met', focus: 'call', span: 'yesterday', count: false, heard: '' }, recs, journal as never, '2026-12-15')
  if (!(c.title === '어제 통화한 업체 1곳' && c.rows[0].label.startsWith('다움에너지'))) bad.push(`어제 통화 → ${c.title}`)
  const l = metResult({ kind: 'met', focus: 'meet', span: 'latest', count: false, heard: '' }, recs, journal as never, '2026-12-15')
  if (!(l.title === '마지막으로 만난 곳 — 한솔테크(주)(12/14)' && l.rows.length === 2)) bad.push(`마지막 → ${l.title} ${l.rows.length}`)
  const w = metResult({ kind: 'met', focus: 'meet', span: 'lastWeek', count: false, heard: '' }, recs, journal as never, '2026-12-15')
  if (!(w.title === '지난주 만난 업체 1곳' && w.rows[0].label.startsWith('다움에너지 · 12/9'))) bad.push(`지난주 → ${w.title}`)
  const d9 = metResult({ kind: 'met', focus: 'meet', span: 'day', day: '2026-12-09', dayWord: '지난주 수요일', count: false, heard: '' }, recs, journal as never, '2026-12-15')
  if (!(d9.title === '지난주 수요일(12/9) 만난 업체 1곳' && d9.rows[0].label.startsWith('다움에너지'))) bad.push(`그날 → ${d9.title}`)
  const none = metResult({ kind: 'met', focus: 'call', span: 'today', count: false, heard: '' }, recs, journal as never, '2026-12-15')
  if (!(none.rows.length === 0 && /기록이 없어요/.test(none.title))) bad.push(`없음 → ${none.title}`)
  check(`D-966 누구를 만났는지 ${said.length}가지 + 한 장 5 — '어제 누구 만났지 · 마지막으로 통화한 고객 누구야' → 업무 일기의 통화 · 미팅을 그 기간으로(업체마다 최근 한 줄 · 개인 일정 · 안 끝낸 할 일 빼고) · '공장 이전한다던 업체 어디였지' 는 기록에서 찾기 · 앞으로의 약속은 일정`, bad.length === 0, bad.join(' / '))
}


// ---------------------------------------------------------------- D-967 그날 만난 업체 · 기록에서 찾은 뒤 '등산은?'
{
  const ctx = { today: '2026-12-15', clients: [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c5', companyName: '다움에너지' }], nowMin: 600 } as never
  const now = Date.now()
  const fu = (prev: string, q: string) => followUp(q, { q: prev, at: now - 1000 }, now, ctx)?.text ?? 'null'
  const bad: string[] = []
  const pairs: [string, string, string][] = [
    ['한솔테크 대표님 골프 좋아한다고 했었나', '등산은?', '한솔테크 대표님 등산 좋아한다고 했었나'],
    ['한솔테크 대표님 골프 좋아한다고 했었나', '다움에너지는?', '다움에너지 대표님 골프 좋아한다고 했었나'],
    ['기록에서 가지급금 찾아 줘', '세무조사는?', '기록에서 세무조사 찾아 줘'],
    ['어제 누구 만났지', '지난주는?', '지난주 누구 만났지'],
    ['어제 누구 만났지', '그저께는?', '그저께 누구 만났지'],
    ['이번 달 식비 얼마 썼어', '교통비는?', '이번 달 교통비 얼마 썼어'],
  ]
  for (const [p, q, w] of pairs) if (fu(p, q) !== w) bad.push(`${p} + ${q} → ${fu(p, q)} (기대 ${w})`)
  // 회사 정보 칸을 '뭐였지 · 뭐였더라' 로 물은 말은 업체 한 줄(전화번호 · 연락처가 통화 기록으로 갔다 — D-963 뒤 생긴 것을 바로잡음)
  const kindOf = (q: string) => (planCommand(q, ctx) as { kind: string } | null)?.kind ?? 'null'
  for (const [q, w] of [['다움에너지 담당자 전화번호 뭐였지', 'client'], ['한솔테크 연락처 뭐였지', 'client'], ['한솔테크 담당자 연락처 뭐였더라', 'client'], ['한솔테크 마지막 통화 언제였지', 'history'], ['한솔테크 통화 내용 뭐였지', 'history'], ['이번 주에 몇 군데 다녔어', 'met'], ['한솔테크 보유 인증 뭐였지', 'client'], ['한솔테크 보유 인증 뭐였더라', 'client'], ['받을 돈 뭐였지', 'money'], ['한솔테크 얘기 뭐였지', 'history'], ['한솔테크 대표님 고향 어디였지', 'NOTclient'], ['한솔테크 주소 어디였지', 'client'], ['한솔테크 어디 있어', 'client']] as const) if (w === 'NOTclient' ? kindOf(q) === 'client' : kindOf(q) !== w) bad.push(`${q} → ${kindOf(q)} (기대 ${w})`)
  // 고른 업체가 있어도 '어느 업체냐' 는 물음은 그 업체에 붙이지 않는다(그 업체 주소로 답하던 것)
  const fctx = { today: '2026-12-15', clients: [{ id: 'c3', companyName: '한솔테크(주)' }, { id: 'c5', companyName: '다움에너지' }], nowMin: 600, focusClientId: 'c3' } as never
  const fk = (q: string) => (planCommand(q, fctx) as { kind: string } | null)?.kind ?? 'null'
  for (const [q, w] of [['어제 통화한 업체 어디야', 'met'], ['서울에 있는 업체 어디야', 'list'], ['세무조사 받는다던 업체 어디야', 'recall'], ['주소 뭐야', 'client'], ['전화번호 뭐였지', 'client']] as const) if (fk(q) !== w) bad.push(`[고른 업체] ${q} → ${fk(q)} (기대 ${w})`)
  check(`D-967 이어 묻기 ${pairs.length}쌍 + '뭐였지 · 뭐였더라' 10 + 고른 업체 5(예전에 답하던 말은 예전 답 그대로 · 회사 칸은 업체 한 줄) — 기록에서 찾은 뒤 '등산은? · 세무조사는?' 은 찾던 낱말만 바꿔 끼움 · 만난 업체 뒤 '지난주는? · 그저께는?' · 예전 이어 묻기('교통비는?') 그대로`, bad.length === 0, bad.join(' / '))
}

// D-988 말로 업무 상태 — '○○ 정책자금 업무 시작해 줘 · ○○ 벤처 끝났어 · ○○ 특허 보류해 줘'
{
  const T = '2026-12-22'
  const cs = [{ id: 'c1', companyName: '㈜한빛푸드' }, { id: 'c2', companyName: '대성정밀' }, { id: 'c3', companyName: '한솔테크(주)' }]
  const pk = (q: string) => {
    const p = planCommand(normalizeSpoken(q), { today: T, clients: cs })
    if (!p) return 'null'
    if (p.kind === 'client-edit') return `edit:${p.cmd.clientId}:${p.cmd.field}=${p.cmd.value}${p.cmd.svc ? `:${p.cmd.svc.key}` : ''}${p.cmd.ask ? ':ask' : ''}`
    if (p.kind === 'stage') return `stage:${p.cmd.clientId}:${p.cmd.stage}`
    return p.kind
  }
  const want: [string, string][] = [
    ['한솔테크 정책자금 업무 시작해 줘', 'edit:c3:service=in_progress:policyFund'],
    ['한솔테크 정책자금 진행 중으로 바꿔 줘', 'edit:c3:service=in_progress:policyFund'],
    ['대성정밀 벤처 완료로 바꿔 줘', 'edit:c2:service=done:venture'],
    ['대성정밀 벤처인증 끝났어', 'edit:c2:service=done:venture:ask'],
    ['한빛푸드 특허 보류해 줘', 'edit:c1:service=on_hold:patent'],
    ['한빛푸드 특허 출원 시작했어', 'edit:c1:service=in_progress:patent:ask'],
    ['한솔테크 정책자금 고객 회신 대기로 바꿔 줘', 'edit:c3:service=waiting_client:policyFund'],
    ['한솔테크 법인설립 마무리했어', 'edit:c3:service=done:incorporation:ask'],
    ['한솔테크 정책자금 이제 시작해 줘', 'edit:c3:service=in_progress:policyFund'],
    ['한솔테크 정책자금은 보류해 줘', 'edit:c3:service=on_hold:policyFund'],
    ['대성정밀 벤처 인증 끝났어', 'edit:c2:service=done:venture:ask'],
    ['한솔테크 법인 설립 마무리했어', 'edit:c3:service=done:incorporation:ask'],
    ['한솔테크 정책 자금 업무 시작해 줘', 'edit:c3:service=in_progress:policyFund'],
  ]
  const bad = want.filter(([q, w]) => pk(q) !== w).map(([q, w]) => `${q} → ${pk(q)} (기대 ${w})`)
  check('D-988 업무 상태 말 — 시킨 말은 바로(시작 · 진행 중으로 · 완료로 · 보류 · 회신 대기로) · 한 일을 말한 것(끝났어 · 시작했어 · 마무리했어)은 한 번 누르게 · 업무 이름은 짧은 이름 · 앞 낱말 · 끝말 뗀 이름(벤처) · 띄어 말해도(벤처 인증 · 법인 설립 · 정책 자금 — D-989)', bad.length === 0, bad.join(' / '))
  const keep: [string, string][] = [
    ['한빛푸드 보류로 해 줘', 'stage:c1:hold'],
    ['한솔테크 2차 미팅으로 옮겨 줘', 'stage:c3:m2'],
  ]
  const kept = keep.filter(([q, w]) => pk(q) !== w).map(([q, w]) => `${q} → ${pk(q)} (기대 ${w})`)
  check('D-988 업무 이름이 없으면 예전 영업 단계 그대로(보류 · 2차 미팅)', kept.length === 0, kept.join(' / '))
  const not = ['한솔테크 정책자금 어디까지 했어', '한솔테크 정책자금 끝났어?', '한솔테크 정책자금 안 끝났어', '한솔테크 정책자금 시작하지 마', '한솔테크 정책자금 내일 시작해 줘', '정책자금 업무 시작해 줘', '한솔테크 정책자금 서류 끝났어', '한솔테크 정책자금 시작해도 돼', '한솔테크 업무 시작해 줘', '한솔테크 계약 완료', '기획 시작해 줘 — 한솔테크 정책자금 제안', '한솔테크 정책자금 자료 정리 시작해 줘', '한솔테크 정책자금 제안서 완료했어']
  const wrong = not.filter((q) => serviceStatusCommand(normalizeSpoken(q), cs) !== null)
  check('D-988 받지 않는 말 — 묻는 말 · 안 했다 · 하지 마 · 날짜(할 일 옮기기) · 업체 없음 · 서류 · 해도 돼 · 업무 이름 없음 · 계약 · 상태 말이 업무 이름에 붙지 않은 말(기획 시작해 줘 — … 정책자금 제안 · 자료 정리 시작 · 제안서 완료)', wrong.length === 0, wrong.join(' / '))
  // 결과 — 업무 탭과 같은 withService(활동 기록) · 되돌리기 · 이미 그 상태면 한 장 · 끝내면 D-985 받을 돈 한 줄
  const rec = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', status: 'active', fees: [{ id: 'f1', serviceKey: null, kind: 'interim', label: '잔금', amount: 10_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', conditionKind: 'project_done' }] } as never)
  const r0 = { ...rec, services: { ...rec.services, policyFund: { ...rec.services.policyFund, status: 'in_progress' as const } } }
  const cmd = serviceStatusCommand('한솔테크 정책자금 완료로 바꿔 줘', cs)!
  const out = editOutcome(cmd, r0)
  const back = out.type === 'write' ? out.revert(out.next) : null
  check("D-988 완료로 — 그 업무만 '완료' · 활동 기록 한 줄 · 머리 '… 정책자금 업무를 '완료' 로 바꿨어요' · 받을 돈 줄 '잔금 10,000,000원, 받을 때인지 확인해 주세요' + [수금 탭 열기] · 되돌리기 = 진행 중",
    out.type === 'write' && out.next.services.policyFund.status === 'done' && out.next.activity[0]?.kind === 'service_status' && out.result.title === "한솔테크(주) 정책자금 업무를 '완료' 로 바꿨어요" && out.result.rows.some((r) => r.label === '받을 돈' && r.value === '잔금 10,000,000원, 받을 때인지 확인해 주세요') && out.result.links.some((l) => l.path.endsWith('?tab=fees')) && back?.services.policyFund.status === 'in_progress',
    out.type === 'write' ? out.result : out.type)
  const same = editOutcome(serviceStatusCommand('한솔테크 정책자금 진행 중으로 바꿔 줘', cs)!, r0)
  const ask = askBeforeWrite(editOutcome({ ...cmd, ask: true }, r0) as never, '한솔테크(주)')
  check("D-988 이미 그 상태면 저장 없이 '이미 …' 한 장 · 한 번 누르는 판 머리 '업무 상태를 이렇게 바꿀까요?'(바꿨다고 쓰지 않음)", same.type === 'info' && /이미 '진행 중'/.test(same.result.title) && ask.title === '한솔테크(주) — 업무 상태를 이렇게 바꿀까요?' && !/바꿨어요/.test(ask.title), [same.type === 'info' ? same.result.title : same.type, ask.title])
}

// ---------- D-1030 내 기록에 있는 돈 · 받을 계좌 · 견적서 — AI 로 새던 말(구독 계정으로 걸어 보며 찾음) ----------
{
  const T = '2026-12-30'
  const cs = [{ id: 'c3', companyName: '한솔테크(주)' }]
  const say = (q: string, basic = false) => {
    const p = planCommand(q, { today: T, clients: cs, basic } as never)
    if (!p) return 'AI'
    if (p.kind === 'money') return `money:${p.ask.focus}:${p.ask.label}`
    if (p.kind === 'how') return `how:${p.ask.key}`
    if (p.kind === 'open') return `open:${p.path}`
    return p.kind
  }
  const want: [string, string][] = [
    ['이번 달 얼마 받았어', 'money:revenue:이번 달(12월)'],
    ['지난달 얼마 들어왔지', 'money:revenue:지난달(11월)'],
    ['오늘 얼마 받았어', 'money:revenue:오늘'],
    ['이번 주에 얼마 받았어', 'money:revenue:이번 주'],
    ['올해 얼마 받았어', 'money:revenue:올해(2026년)'],
    ['아직 못 받은 돈 있어', 'money:receivable:이번 달(12월)'],
    ['밀린 돈 있어', 'money:receivable:이번 달(12월)'],
    ['입금 안 된 거 있어', 'money:receivable:이번 달(12월)'],
    ['내 계좌 등록하고 싶어', 'open:/me?open=company&at=bank'],
    ['입금 계좌 바꿔 줘', 'open:/me?open=company&at=bank'],
    ['계좌번호 어디에 적어', 'how:fn-me'],
  ]
  const off = want.filter(([q, w]) => say(q) !== w || say(q, true) !== w).map(([q, w]) => `${q} → ${say(q)} · 고객 ${say(q, true)} (기대 ${w})`)
  check("D-1030 '이번 달 얼마 받았어 · 못 받은 돈 있어 · 밀린 돈 있어' 는 내 기록의 돈 한 장 · '내 계좌 등록' 은 받을 계좌 칸으로(구독 계정도 같게)", off.length === 0, off.join(' / '))
  // D-1124 견적서는 이제 제 종이가 있다 — 제안서 창이 아니라 견적서 창으로(제안서는 그대로)
  check("D-1124 '○○ 견적서 만들어 줘' = 견적서 한 장(구독 계정도 같게) · '제안서 만들어 줘' 는 예전 그대로 · '견적서 보내야 돼' 는 할 일 그대로",
    say('한솔테크 견적서 만들어 줘', true) === 'open:/ops/clients/c3?bill=quote' && say('한솔테크 견적서 만들어 줘') === 'open:/ops/clients/c3?bill=quote' && say('한솔테크 제안서 만들어 줘', true) === 'open:/ops/clients/c3?offer=1' && say('한솔테크 견적서 보내야 돼', true) === 'todo',
    [say('한솔테크 견적서 만들어 줘', true), say('한솔테크 견적서 만들어 줘'), say('한솔테크 견적서 보내야 돼', true)])
  const not = ['정책자금 얼마 받았어', '월급 얼마 받았어', '컨설팅비 얼마 받아', '못 받은 서류 있어', '고객 계좌번호 적어 줘', '한솔테크 계좌번호 적어 줘 123-456-78901', '계좌 등록하지 마']
  const wrong = not.filter((q) => /^money|^open:\/me/.test(say(q, true))).map((q) => `${q} → ${say(q, true)}`)
  check('D-1030 받지 않는 말 — 정책자금 · 월급 · 얼마 받을지(가격) · 서류 · 고객 계좌 · 번호를 같이 말한 것 · 하지 말라는 말', wrong.length === 0, wrong.join(' / '))
}

// ---------- D-1086 오래 쓴 분의 오늘 — 묵은 할 일은 한 줄 · 한꺼번에 끝내도 고객 반응 확인은 남는다 · 내일 약속이 지난 약속에 가리지 않게 ----------
{
  const T = '2027-01-04'
  const at = (n: number) => new Date(Date.parse(T) + n * 86_400_000).toISOString().slice(0, 10)
  const todo = (id: string, due: string, serviceKey = '') => ({ id, workspaceId: null, ownerId: 'me', entryDate: due, entryType: 'follow_up', content: `할 일 ${id}`, clientId: null, serviceKey, dueDate: due, completed: false, completedAt: null, pinned: false, createdAt: `${due}T00:00:00.000Z`, updatedAt: '' }) as unknown as Parameters<typeof splitLate>[0][number]
  const many = [todo('a', at(-367)), todo('b', at(-90)), todo('c', at(-31)), todo('d', at(-30)), todo('e', at(-1))]
  const cut = splitLate(many, T)
  check('D-1086 한 달(30일) 넘은 것이 셋이면 나눈다 — 30일째는 아직 최근 것', cut.old.map((e) => e.id).join('') === 'abc' && cut.recent.map((e) => e.id).join('') === 'de', cut)
  const two = splitLate(many.slice(1), T)
  check('D-1086 둘뿐이면 나누지 않는다', two.old.length === 0 && two.recent.length === 4, two)
  const withReply = [...many, todo('f', at(-40), 'pitch:follow'), todo('g', at(-40), 'pitch:grants'), todo('h', at(-40), 'pitch:offer')]
  const planned = planCommand('밀린 거 다 끝낸 걸로 해 줘', { today: T, clients: [] } as never)
  const moved = planCommand('밀린 일 다 오늘로 옮겨 줘', { today: T, clients: [] } as never)
  const picked = planned?.kind === 'todo-edit' ? matchTodoEdit(planned.cmd, withReply, T).picked.map((e) => e.id).sort().join('') : ''
  const shifted = moved?.kind === 'todo-edit' ? matchTodoEdit(moved.cmd, withReply, T).picked.length : 0
  check("D-1086 '밀린 거 다 끝낸 걸로' 는 반응 확인 셋을 빼고 · '다 오늘로' 는 모두", picked === 'abcde' && shifted === 8, { picked, shifted })
  const ap = (d: string, t = '미팅') => ({ date: d, title: t })
  const late = Array.from({ length: 11 }, (_, i) => ap(at(-1 - i)))
  const list = [ap(T), ...late, ap(at(1)), ap(at(1))]
  const three = firstAppts(list, T, 3).map((e) => e.date)
  {
    const lots = Array.from({ length: 230 }, (_, i) => todo(`q${i}`, at(-40)))
    const q = planned
    const replyTodo = todo('rr', at(-40), 'pitch:follow')
    const m = q?.kind === 'todo-edit' ? matchTodoEdit(q.cmd, [...lots, replyTodo], T, () => '') : null
    check('D-1094 한꺼번에 — 30개에서 말없이 멈추지 않는다 · 못 바꾼 수 · 남긴 반응 확인 수를 말한다', m?.picked.length === 200 && m.more === 30 && m.reply === 1, m && { n: m.picked.length, more: m.more, reply: m.reply })
    const only = q?.kind === 'todo-edit' ? matchTodoEdit(q.cmd, [replyTodo], T, () => '') : null
    check('D-1094 반응 확인만 남았으면 고르기로도 내밀지 않는다(끝내면 반응 확인함이 된다)', only?.picked.length === 0 && only.choices.length === 0 && only.reply === 1, only)
  }
  check('D-1086 처음 보이는 약속 — 오늘 것은 모두 · 남는 자리는 지난 것과 내일 것이 나눈다', three.join() === [T, at(-1), at(1)].join() && firstAppts(list, T, 8).filter((e) => e.date === at(1)).length === 2 && firstAppts([ap(T), ap(T), ap(T), ap(T), ap(at(1))], T, 3).length === 4 && firstAppts(list.slice(0, 2), T, 3).length === 2, three)
  const how = (q: string) => { const p = planCommand(q, { today: T, clients: [], basic: true } as never); return p?.kind === 'how' ? p.ask.key : p?.kind ?? 'AI' }
  check("D-1086 '밀린 할 일 어떻게 정리해' → 안내 · '밀린 일 정리해 줘' → 밀린 일 한 장(단추 [한 번에 정리])", how('밀린 할 일 어떻게 정리해') === 'fn-today-tidy' && how('밀린 일 정리해 줘') === 'schedule' && how('묵은 할 일 정리해 줘') === 'schedule', [how('밀린 할 일 어떻게 정리해'), how('밀린 일 정리해 줘')])
}

// D-1081 해 · 달 · 주가 바뀐 뒤
runYearTurn(check)

console.log(`\nhomeAsk: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
