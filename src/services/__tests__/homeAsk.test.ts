/**
 * D-497 오늘 대화창 — 업체 찾기 · 질문 종류 · 질문 세 줄 · 자료 묶기 · 규칙 답 · 쓰면서 배우기.
 *   npm run test:homeask
 */
import { ASSIST_PRESETS } from '../aiAssist/presets'
import { RefBook, type AssistBundle } from '../aiAssist/context'
import { DOWN_REASONS, EMPTY_FEEDBACK, docRequestText, isDocListItem, findClients, homeSuggestions, intentsOf, learnAliases, mergeBundles, nearNames, normName, parseFeedback, planChips, planSection, preferenceRules, priorTurnsSection, ruleAnswer, withFeedback, type PlanRunLite } from '../homeAsk/homeAsk'
import { runScenarios } from '../scenarios'
import { dateOfTalk, newFacts, newNumbers, talkAnswers, talkNext, talkNumbers, wonOfTalk } from '../homeAsk/homeTalk'
import { openedBy, verdictsForAsk } from '../homeAsk/homeAsk'
import { scenarioAnswer, withScenarioAnswer } from '../scenarioFit'
import { withFactValue } from '../customerFacts'
import { applyTalk, hasTalk, talkFound } from '../homeAsk/talkApply'
import { buildInsights, insightChanges } from '../clientInsights'
import { parseTurns } from '../homeAsk/homeAskStore'
import { commandSubject, openCommandTarget } from '../homeAsk/homeOpen'
import { ASSISTS } from '../../../api/_ai/assists.js'
import { aiFactLines, defaultDocQuestion, docCompanyOf, previewWithDocs, readFactsLines, type ChatDoc } from '../homeAsk/homeDocs'
import { NEW_DOCS_TTL_MS, clearNewClientDocs, handNewClientDocs, peekNewClientDocs } from '../docHandoff'
import { normalizeClientOps } from '../clientOpsService'
import { DIAG_REQUEST_TTL_MS, clearDiagnosisRequest, diagnosisRequested, requestDiagnosis } from '../openDiagnosis'
import { guessNewClientFromDocs } from '../newClientFromDocs'
import { findClientForCretop } from '../salesCretop'
import { isTodoCommand, spokenTodoCore, todoCommand, todoCommandSummary, todoCore } from '../homeAsk/todoCommand'
import { readVoiceTodoMode, writeVoiceTodoMode } from '../../lib/voiceTodoPref'
import { DICTATION_GRACE_MS, DICTATION_MAX_MS, DICTATION_QUICK_END_LIMIT, clockOf, dictationErrorText, joinSpoken, mergeFinals, shouldRestart } from '../../lib/dictation'
import { planCommand, planHeard } from '../command/router'
import { salaryCommand, runSalaryCommand } from '../command/salaryCommand'
import { contentCommand, runContentCommand, type ContentPick } from '../command/contentCommand'
import { draftFromSource } from '../command/contentDraft'
import { customSource } from '../marketing/contentPack'
import { scheduleAnswer, scheduleQuery } from '../command/scheduleCommand'
import { countOf, moneyOf, normalizeSpoken, percentOf } from '../command/spoken'
import { commandOf, commandSection } from '../command/types'
import { commandHandoff } from '../command/handoff'
import { __resetJobs, hydrateJobs, jobsSnapshot, markJobSeen, runningJobs, startJob, stopJob, unseenFinished } from '../jobs/jobBus'
import type { JournalEntry } from '../../types/bridge'
import { matchTodoEdit, todoEditCommand, todoEditDoneText, todoEditPatch } from '../homeAsk/todoEdit'
import { registerCommand, registerPath, registerPrefill } from '../command/registerCommand'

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
  check('D-502 "청년 안 뽑고 경력직만 뽑는대" → 청년 없음(마디 나누기)', ans('청년 안 뽑고 경력직만 뽑는대') === 'hireYouth:no:fact', ans('청년 안 뽑고 경력직만 뽑는대'))
  check('D-502 연구원 · 자녀 지분 · 정년 앞둔 직원 · 매출 급감 · 재택', ans('연구원 3명 있어') === 'researchStaff:yes:fact' && ans('아들에게 지분 넘길 생각이래') === 'succession:yes:fact' && ans('정년 앞둔 직원이 2명이야') === 'retireKeep:yes:fact' && ans('올해 매출이 반토막 났어') === 'salesDrop:yes:fact' && ans('재택 근무 도입한대') === 'flexWork:yes:fact')
  check('D-502 안 읽을 말 — 매출 늘었어 · 청년 직원이 3명 있어(지금 직원 ≠ 채용 계획) · 법인 전환 검토 중 · 미팅 잘 했어', ans('매출이 작년보다 많이 늘었어') === '' && ans('청년 직원이 3명 있어') === '' && ans('법인 전환 검토 중이야') === '' && ans('오늘 미팅 잘 했어') === '' && ans('한솔테크 1차 미팅 가는데 정책자금 어떻게 제안할까?') === '')
  check('D-502 고쳐 말하면 마지막 말 — "청년 뽑는대. 아 아니다 청년은 안 뽑는대"', ans('청년 뽑는대. 아 아니다 청년은 안 뽑는대') === 'hireYouth:no:fact')
  const rec0 = normalizeClientOps({ id: 'cli_talk', companyName: '말테크', establishedAt: '2019-03-02', employeeCount: '12명', industry: '소프트웨어 개발', address: '서울특별시 강남구 테헤란로 1', annualRevenue: '3500000000' } as Parameters<typeof normalizeClientOps>[0])
  const stored = withScenarioAnswer(rec0, 'hireYouth', 'yes', '2026-11-02T00:00:00Z')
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
    ['한빛푸드 정책자금 받을 수 있어?', null],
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
  check('D-761 직원 월급 300 → 실수령 2,643,488원 · 회사 부담 3,341,921원(급여 계산)', staff?.kind === 'staff' && !!staffR?.rows.some((r) => r.value.includes('2,643,488')) && !!staffR?.rows.some((r) => r.value.includes('3,341,921')), staffR?.rows)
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

console.log(`\nhomeAsk: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
