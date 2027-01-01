/**
 * D-711 AI 비서 — 순수 함수 시험(저장 모양 · 앞선 대화 · 기억 고르기 · 첨부 · 답 나누기 · 기억 겹침 · 할 일 · 줄 크기)
 */
import { ATTACH_BUDGET, MAX_MESSAGES, attachmentSection, conversationFromSeed, priorSection as priorSectionSeed, seedOf, conversationMarkdown, conversationOf, docFileName, explicitMemory, freshMemories, groupByDay, memoryOf, memorySection, priorSection, sameMemory, splitAnswer, titleFrom, withMessage, type ChatMessage, type Conversation, type Memory } from '../assistant/model'
import { fitForSave } from '../assistant/store'
import { buildTurnContext, maskNames, noticeSection, periodOf, todoSection, weekSection } from '../assistant/turn'
import { PANEL_MEMORY_NAME, panelExplicitMemory, panelMemorySection, relevantMemories, withMemorySection } from '../assistant/panelMemory'
import { outboundNotices } from '../outbound'
import { normalizeClientOps } from '../clientOpsService'
import { activityFromRun, activityOf, activitySection, answerText, clientFromPath, mergeActivity, monthRowId, panelActivity, prevMonth, type ActivityEntry } from '../assistant/activity'
import type { AssistRun } from '../aiAssist/client'
import { looksLikeQuestion, searchAiRecords, searchMyPosts, snippet, type PostLite } from '../assistant/search'
import { assistantToolResult, plainSummary } from '../assistant/attachClient'
import { safeOpenPath } from '../clientOpsService'
import { clientAiRows } from '../../components/assistant/ClientAiWork'
import { memoryGroupOf } from '../../components/assistant/SidePanel'
import { attachFailText, attachReadOf, cleanAttachText } from '../assistant/attach'
import { BASE_SUGGEST, BRIEF_NOTICE_ASK, BRIEF_TODO_ASK, GOAL_ASK, briefChips, suggestFor, todoCounts } from '../assistant/brief'
import { AUDIO_FILE_CHUNK_SEC, AUDIO_FILE_RATE, audioCostOf, bytesToBase64, chunkPlan, encodeWav16, fileHeardText, fileLinesOf, fileTranscribeContext, isQuiet } from '../assistant/audioFile'
import { isCustomerHiddenPath, MODULES } from '../../config/moduleRegistry'
import type { JournalEntry } from '../../types/bridge'
import { PANEL_PER_SCOPE, PANEL_RAW_MAX, entryOf as panelEntryOf, fitPanelRow, mergeHistory, panelRowId, prevMonthOf, slimEntry } from '../aiAssist/panelSync'
import { PANEL_FILE_MAX, PANEL_FILE_SECTION, panelFileSection } from '../aiAssist/panelFiles'
import type { HistoryEntry } from '../aiAssist/store'
import { mergeSent, searchSent, sentOf, sentRowId, type SentEntry } from '../outboundLog'
import { onWriting, writingNote } from '../aiAssist/writingNote'
import { normalizeThreadPost } from '../marketing/threads'
import { normalizeShortPost } from '../marketing/shorts'
import type { ClientOpsRecord } from '../../types/clientOps'
import { fitSections, moneySectionsFor, overviewLabel, overviewScopes, slimOverview } from '../assistant/overview'
import { DEFAULT_SETTINGS } from '../finance/financeCore'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log(`PASS  ${name}`)
  } else {
    failed++
    console.log(`FAIL  ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400))
  }
}

const NOW = '2026-12-02T09:00:00.000Z'
const msg = (id: string, role: 'user' | 'assistant', text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, role, text, at: NOW, ...extra })
const conv = (messages: ChatMessage[], extra: Partial<Conversation> = {}): Conversation => ({ id: 'aic_1', title: '새 대화', clientId: '', owner: 'u1', createdAt: NOW, updatedAt: NOW, messages, ...extra })
const mem = (id: string, text: string, extra: Partial<Memory> = {}): Memory => ({ id, text, clientId: '', owner: 'u1', kind: 'fact', source: null, pinned: false, createdAt: NOW, updatedAt: NOW, ...extra })

// 1. 저장 모양
{
  const c = conversationOf({ title: '정책자금 문의', owner: 'u1', clientId: 'cl1', messages: [{ id: 'm1', role: 'user', text: '안녕' }, { id: 'm2', role: 'robot', text: '?' }, { role: 'assistant', text: 'id 없음' }, { id: 'm3', role: 'assistant', text: '답', answer: { headline: '답', items: [{ title: 'x', tag: '문서', body: '본문' }, { nope: 1 }], next: ['a', 2] } }] }, { id: 'aic_9' }, NOW)
  check('A1 대화 줄 다듬기 — 모르는 역할 · id 없는 말 · 깨진 항목은 버림 · 업체 꼬리표 · 사람', !!c && c.messages.length === 2 && c.clientId === 'cl1' && c.owner === 'u1' && c.messages[1].answer?.items.length === 1 && c.messages[1].answer?.next?.length === 1, c)
  check('A2 깨진 줄은 null · 글 없는 기억은 null', conversationOf(null, { id: 'x' }, NOW) === null && memoryOf({ text: '  ' }, { id: 'y' }, NOW) === null)
  const m = memoryOf({ text: '주력 상품은 정책자금 컨설팅', owner: 'u1', kind: 'weird', pinned: true }, { id: 'aim_1', clientId: 'cl2' }, NOW)
  check('A3 기억 줄 — 모르는 종류는 fact · 업체 칸은 줄 client_id 로도 · 고정', !!m && m.kind === 'fact' && m.clientId === 'cl2' && m.pinned === true, m)
}

// 2. 제목 · 말 상한
{
  check('B1 첫 말로 제목 — 첫 줄 30자 · 빈 말이면 첨부 이름', titleFrom('\n  가나다 라마바   사아자\n둘째 줄') === '가나다 라마바 사아자' && titleFrom('', [{ name: '강의.txt' }]) === '강의.txt 정리' && Array.from(titleFrom('가'.repeat(50))).length === 31)
  let c = conv([])
  for (let i = 0; i < MAX_MESSAGES + 15; i++) c = withMessage(c, msg(`m${i}`, i % 2 ? 'assistant' : 'user', `말 ${i}`), NOW)
  check('B2 말이 상한을 넘으면 오래된 말부터 뺀다', c.messages.length === MAX_MESSAGES && c.messages[0].id === 'm15', c.messages[0].id)
}

// 3. 앞선 대화
{
  const list = [msg('1', 'user', '스레드 글 써 줘'), msg('2', 'assistant', '만들었어요', { answer: { headline: '만들었어요', items: [{ title: '스레드 초안', tag: '문서', body: '긴 본문 '.repeat(200) }] } }), msg('3', 'user', '그거 좀 짧게'), msg('4', 'assistant', '', { error: '실패' })]
  const s = priorSection(list)
  check('C1 앞선 대화 — 오래된 것부터 · 비서 답은 본문 + 문서 이름만(문서 내용은 다시 안 보냄) · 실패한 답은 뺌', !!s && s.rows.length === 3 && s.rows[0].누가 === '나' && /\(문서: 스레드 초안\)/.test(String(s.rows[1].말)) && !String(s.rows[1].말).includes('긴 본문 긴 본문') && s.total === undefined, s)
  const many = Array.from({ length: 30 }, (_, i) => msg(`k${i}`, i % 2 ? 'assistant' : 'user', `${i}번 말 `.repeat(150)))
  const cut = priorSection(many, 4000)
  check('C2 예산을 넘으면 오래된 말부터 줄이고 전체 수를 남긴다(최근 말은 꼭 들어감)', !!cut && cut.rows.length < 30 && cut.total === 30 && String(cut.rows[cut.rows.length - 1].말).startsWith('29번 말'), cut && { n: cut.rows.length, total: cut.total })
  check('C3 말이 없으면 칸 없음', priorSection([]) === null)
}

// 4. 첨부
{
  const big = { name: '강의 녹취록.txt', chars: 40000, text: '가'.repeat(40000) }
  const s = attachmentSection([big], [msg('1', 'user', '앞 첨부', { attachments: [{ name: '앞.txt', chars: 10, text: '앞 내용' }] })])
  check('D1 첨부 — 이번 것 먼저 · 예산 안에서 자르고 "(뒤 줄임)" · 남는 예산 없으면 앞 첨부는 빠짐', !!s && s.rows[0].이름 === '강의 녹취록.txt' && String(s.rows[0].내용).endsWith('…(뒤 줄임)') && String(s.rows[0].내용).length <= ATTACH_BUDGET + 10 && s.rows.length === 1, s && s.rows.length)
  const s2 = attachmentSection([], [msg('1', 'user', 'x', { attachments: [{ name: '메모.md', chars: 5, text: '메모 내용' }] })])
  check('D2 이번 첨부가 없으면 이 대화에서 앞서 넣은 첨부를 다시 보낸다(이어서 물어볼 수 있게)', !!s2 && s2.rows[0].언제 === '앞서 넣음' && s2.rows[0].내용 === '메모 내용')
}

// 5. 기억 고르기
{
  const list = [mem('a', '스레드 글은 반말을 쓰지 않음'), mem('b', '주력 상품은 정책자금 컨설팅', { pinned: true }), mem('c', '한솔테크는 내년 3월 연구소 설립 예정', { clientId: 'cl1' }), mem('d', '골프는 일요일 오전')]
  const r = memorySection(list, '스레드 글 하나 써 줘', [], (id) => (id === 'cl1' ? '한솔테크' : ''))
  check('E1 기억이 적으면 다 보낸다 · 고정 · 겹치는 낱말 먼저 · 업체 이름 칸', !!r.section && r.used.length === 4 && ['b', 'a'].includes(r.used[0].id) && r.section.rows.some((x) => x.업체 === '한솔테크'), r.used.map((m) => m.id))
  const many = Array.from({ length: 80 }, (_, i) => mem(`m${i}`, `기억 ${i} — ${'내용 '.repeat(20)}`))
  const focus = memorySection([...many, mem('hit', '한솔테크 대표는 수요일만 미팅 가능', { clientId: 'cl1' })], '한솔테크 미팅 언제?', ['cl1'])
  check('E2 많으면 개수 · 예산 안 · 묶인 업체 기억이 맨 앞 · 전체 수를 남긴다', focus.used[0].id === 'hit' && focus.used.length <= 30 && focus.section?.total === 81, focus.used.length)
  check('E3 기억이 없으면 칸 없음', memorySection([], '아무거나', []).section === null)
}

// 6. 답 나누기
{
  const s = splitAnswer({ headline: '정리했어요', items: [{ title: '제안 메일', tag: '문서', body: '# 제목\n본문' }, { title: '빈 문서', tag: '문서', body: '  ' }, { title: '주력 상품은 정책자금', tag: '기억', ref: 'c1' }, { title: '내일 전화', tag: '할 일', when: '내일' }, { title: '근거 한 줄', tag: '근거' }], next: [' 이걸로 스레드 써 줘 ', '', 'b', 'c', 'd'], caution: '' })
  check('F1 문서 · 기억 · 할 일 · 그 밖 · 이어서 누를 말(3개까지) — 빈 문서는 그 밖으로', s.docs.length === 1 && s.memories.length === 1 && s.memories[0].ref === 'c1' && s.todos.length === 1 && s.todos[0].index === 3 && s.others.length === 2 && s.next.length === 3 && s.next[0] === '이걸로 스레드 써 줘', s)
  check('F2 답 모양이 없으면 받은 글로 본문', splitAnswer(null, '그냥 글').body === '그냥 글')
}

// 7. 기억 겹침 · 직접 기억
{
  check('G1 같은 기억 — 띄어쓰기 · 기호 무시 · 한쪽이 품으면 같음', sameMemory('주력 상품은 정책자금 컨설팅', '주력상품은 정책자금컨설팅.') && sameMemory('스레드 글은 반말 금지', '스레드 글은 반말 금지 — 존댓말로') && !sameMemory('정책자금', '연구소'))
  const fresh = freshMemories([{ text: '주력 상품은 정책자금 컨설팅', ref: '' }, { text: '새 사실 하나 둘 셋', ref: '' }, { text: '새 사실 하나 둘 셋', ref: '' }], [mem('x', '주력상품은 정책자금 컨설팅')])
  check('G2 새로 넣을 기억만 — 이미 있는 것 · 같은 답 안 겹침 빼고', fresh.length === 1 && fresh[0].text === '새 사실 하나 둘 셋', fresh)
  check('G3b D-960 말끝에 붙인 "…다고 · …라는 거 기억해 줘" 도 기억(사실 · 선호만) — 할 일 말 · 묻는 말 · 가리키기만 한 말은 아님',
    explicitMemory('한솔테크 대표님 오전 통화 선호한다고 기억해 줘') === '한솔테크 대표님 오전 통화 선호한다' && explicitMemory('한솔테크 공장 이전 예정이라는 거 기억해 둬') === '한솔테크 공장 이전 예정' && explicitMemory('나는 보고서 한 장짜리 좋아한다고 기억해 줘') === '나는 보고서 한 장짜리 좋아한다' &&
      explicitMemory('잔금 청구 기억해 줘') === '' && explicitMemory('내일 3시 미팅 기억해 줘') === '' && explicitMemory('이거 기억해 줘') === '' && explicitMemory('선호한다고 기억해 줄래?') === '' && explicitMemory('오전 통화 선호한다고 기억해 줘?') === '' &&
      // 독립 검토 — 할 일 꼴('…야 한다고 · …까지')은 기억이 아니다
      explicitMemory('금요일까지 견적서 보내야 한다고 기억해 줘') === '' && explicitMemory('세금계산서 발행해야 한다는 거 기억해 줘') === '')
  check('G3 "기억해 줘: …" 를 읽는다', explicitMemory('기억해 줘: 우리 회사 상담료는 첫 상담 무료') === '우리 회사 상담료는 첫 상담 무료' && explicitMemory('이거 기억나?') === '' && explicitMemory('정책자금 어떻게 해? 기억해 줘: 나는 첫 상담을 무료로 해') === '나는 첫 상담을 무료로 해' && explicitMemory('이거 기억해 줘?') === '')
  check('G4 문서 파일 이름 — 못 쓰는 글자 빼고 .md', docFileName('제안서: 한솔/테크?') === '제안서 한솔 테크.md' && docFileName('') === '문서.md')
}

// 8. 목록 묶음 · 할 일 · 줄 크기
{
  const g = groupByDay([conv([], { id: 'a', updatedAt: '2026-12-02T01:00:00Z' }), conv([], { id: 'b', updatedAt: '2026-12-01T05:00:00Z' }), conv([], { id: 'c', updatedAt: '2026-11-28T05:00:00Z' }), conv([], { id: 'd', updatedAt: '2026-10-01T05:00:00Z' })], '2026-12-02')
  check('H1 대화 목록 — 오늘 · 어제 · 지난 7일 · 이전', g.map((x) => `${x.label}:${x.items.map((c) => c.id).join('')}`).join(' ') === '오늘:a 어제:b 지난 7일:c 이전:d', g.map((x) => x.label))
  const j = (id: string, extra: Partial<JournalEntry>): JournalEntry => ({ id, workspaceId: null, ownerId: null, entryDate: '2026-12-01', entryType: 'follow_up', content: `할 일 ${id}`, clientId: null, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: NOW, updatedAt: NOW, ...extra })
  const clients = [{ id: 'cl1', companyName: '한솔테크' } as ClientOpsRecord]
  const t = todoSection([j('1', { dueDate: '2026-11-30', clientId: 'cl1' }), j('2', { dueDate: '2026-12-02' }), j('3', { dueDate: '2026-12-20' }), j('4', { completed: true, dueDate: '2026-12-02' }), j('5', { serviceKey: 'personal', dueDate: '2026-12-02' }), j('6', { pinned: true, entryType: 'note' })], clients, '2026-12-02')
  check('H2 할 일 — 늦음 · 오늘 · 7일 안 · 고정만(끝낸 것 · 개인 일정 · 먼 것 빼고) · 업체 이름', !!t && t.rows.length === 3 && t.rows[0].상태 === '늦음' && t.rows[0].업체 === '한솔테크' && t.rows[1].상태 === '오늘', t?.rows)
  const huge = conv(Array.from({ length: 10 }, (_, i) => msg(`z${i}`, 'user', `말${i}`, { attachments: [{ name: 'a', chars: 50000, text: 'x'.repeat(50000) }] })))
  const fit = fitForSave(huge, 200_000)
  check('H3 줄이 너무 크면 오래된 첨부 글부터 비우고 · 말은 최대한 남긴다', JSON.stringify(fit).length <= 200_000 && fit.messages.length === 10 && fit.messages[9].attachments?.[0].text.length === 50000, { size: JSON.stringify(fit).length, n: fit.messages.length })
}

// 9. 이름 가리기 · 고객 화면
{
  const names = ['김대표', '이담당', '김']
  check('I1 등록된 업체의 사람 이름은 (이름) 으로 — 줄바꿈 그대로 · 한 글자 이름은 건드리지 않음', maskNames('김대표님과 통화\n이담당 회신 · 김치', names) === '(이름)님과 통화\n(이름) 회신 · 김치')
  const j: JournalEntry = { id: 'p', workspaceId: null, ownerId: null, entryDate: '2026-12-01', entryType: 'call', content: '김대표 통화 010-1234-5678', clientId: 'cl1', projectId: null, serviceKey: null, dueDate: '', pinned: true, completed: false, completedAt: null, createdAt: NOW, updatedAt: NOW }
  const t = todoSection([j], [{ id: 'cl1', companyName: '한솔테크', representativeName: '김대표' } as ClientOpsRecord], '2026-12-02')
  const row = String(t?.rows[0]?.할일 ?? '')
  check('I2 할 일 글의 대표 이름 · 휴대폰은 가려서 보냄', !row.includes('김대표') && !row.includes('1234-5678') && row.includes('(이름)'), row)
  check('I3 AI 비서는 구독 고객에게 닫힘(대표 · 내부 팀장만) · 오늘 화면은 그대로', isCustomerHiddenPath('/assistant') && !isCustomerHiddenPath('/') && MODULES.some((m) => m.key === 'assistant' && m.path === '/assistant' && m.group === 'today'))
}

// 10. D-712 화면에서 한 AI 일
{
  const t = answerText({ headline: '세 안을 썼어요', items: [{ title: '1안', body: '대표님, 정책자금은\n순서가 먼저예요' }, { title: '근거', detail: '업력 7년', outline: ['재무제표'] }], caution: '금액 확인' })
  check('J1 답 → 제목(본문 첫 줄) · 읽을 글(머리 · ### 항목 · 목록 · 확인할 점)', t.title === '대표님, 정책자금은' && t.body.includes('### 1안') && t.body.includes('- 재무제표') && t.body.includes('확인할 점 · 금액 확인'), t)
  check('J2 주소의 업체 — /ops/clients/<id> · ?client= · 새 업체 주소는 아님', clientFromPath('/ops/clients/cli_hansol?tab=docs') === 'cli_hansol' && clientFromPath('/tools/policy-funding?client=cli_a&x=1') === 'cli_a' && clientFromPath('/marketing/threads') === '' && clientFromPath('/ops/clients/new') === '')
  const run = { requestId: 'r1', assistId: 'threads.write', page: 'threads', provider: 'gemini', model: 'gemini-x', status: 'succeeded', structured: { headline: '', items: [{ title: '1안', body: '첫 줄' }] }, raw: '', usage: { input: 0, output: 0, total: 0 }, estimatedCostUsd: null, ms: 10, sent: { userChars: 0, rows: 0, rowsCut: 0 }, createdAt: '2026-12-02T01:00:00.000Z' } as AssistRun
  const a = activityFromRun(run, { page: 'threads', assistId: 'threads.write', label: '스레드 글 쓰기', path: '/marketing/threads?client=cli_b' })
  check('J3 한 일 한 줄 — 요청 번호 · 화면 · 제목 · 업체 꼬리표 · 모델', a.id === 'r1' && a.title === '첫 줄' && a.clientId === 'cli_b' && a.model === 'gemini-x' && activityOf(JSON.parse(JSON.stringify(a)))?.title === '첫 줄', a)
  const e = (id: string, at: string, extra: Partial<ActivityEntry> = {}): ActivityEntry => ({ id, at, page: 'threads', assistId: 'threads.write', label: '스레드 글 쓰기', title: `글 ${id}`, body: `본문 ${id}`, path: '', clientId: '', model: '', ...extra })
  const merged = mergeActivity([e('a', '2026-12-01T00:00:00Z'), e('b', '2026-12-02T00:00:00Z')], [e('b', '2026-12-02T00:00:00Z', { title: '새' }), e('c', '2026-12-03T00:00:00Z')], 2)
  check('J4 합치기 — 같은 번호 한 번(새 것 우선) · 새 것부터 · 상한', merged.map((x) => x.id).join() === 'c,b' && merged[1].title === '새', merged.map((x) => x.id))
  check('J5 달 줄 번호 — 작업공간 · 사람 · 달 / 지난달(1월 → 12월)', monthRowId('ws1', 'u1', '2026-12-02T01:00:00Z') === 'aia_ws1_u1_2026-12' && prevMonth('2026-01-15T00:00:00Z').startsWith('2025-12') && prevMonth('2026-12-02T00:00:00Z').startsWith('2026-11'))
  const sec = activitySection([e('x', '2026-12-03T00:00:00Z'), e('y', '2026-12-01T00:00:00Z', { clientId: 'cl1' })], ['cl1'], (id) => (id === 'cl1' ? '한솔테크' : ''))
  check('J6 AI 비서에 보낼 한 일 — 물어본 업체 것 먼저 · 업체 이름 · 화면 · 내용', !!sec && sec.rows[0].업체 === '한솔테크' && sec.rows[0].화면 === '스레드 글 쓰기' && String(sec.rows[1].내용).includes('본문 x'), sec?.rows)
  check('J7 한 일이 없으면 칸 없음', activitySection([], [], () => '') === null)
}

// 11. D-713 업체 화면 'AI 로 한 일' · D-714 찾기
{
  const e = (id: string, extra: Partial<ActivityEntry> = {}): ActivityEntry => ({ id, at: '2026-12-02T01:00:00Z', page: 'threads', assistId: 'threads.write', label: '스레드 글 쓰기', title: `글 ${id}`, body: `본문 ${id} 정책자금 순서`, path: '', clientId: '', model: '', ...extra })
  const convA = conv([msg('m1', 'user', '한솔 운전자금 얼마까지 돼?')], { id: 'cA', clientId: 'cl1', title: '운전자금 상담', updatedAt: '2026-12-02T03:00:00Z' })
  const convB = conv([msg('m2', 'user', '다른 업체 이야기')], { id: 'cB', clientId: 'cl2', title: '다른 업체', updatedAt: '2026-12-02T04:00:00Z' })
  const rows = clientAiRows('cl1', [e('a1', { clientId: 'cl1' }), e('a2', { clientId: 'cl2' })], [convA, convB, conv([], { id: 'cEmpty', clientId: 'cl1' })])
  check('K1 업체 \'AI 로 한 일\' — 그 업체 글 · 대화만(다른 업체 · 빈 대화 0) · 새 것부터 · 주소', rows.map((r) => r.key).join() === 'c_cA,a_a1' && rows[0].to === '/assistant?c=cA' && rows[1].to === '/assistant?act=a1', rows)
  const mem = memoryOf({ text: '한솔테크는 운전자금 1억이 급함', clientId: 'cl1' }, { id: 'mm1' }, NOW)!
  const nameOf = (id: string) => (id === 'cl1' ? '한솔테크' : '')
  const hits = searchAiRecords('운전자금', { convs: [convA, convB], acts: [e('a1')], mems: [mem] }, nameOf)
  check('K2 찾기 — 대화(제목 · 말) · 기억 · 낱말 모두', hits.some((h) => h.kind === 'conv' && h.id === 'cA') && hits.some((h) => h.kind === 'mem') && !hits.some((h) => h.id === 'cB'), hits.map((h) => h.kind + h.id))
  const byName = searchAiRecords('한솔테크', { convs: [convA, convB], acts: [e('a1', { clientId: 'cl1' })], mems: [] }, nameOf)
  check('K3 업체 이름으로 찾으면 그 업체에 묶인 대화 · 글', byName.some((h) => h.id === 'cA') && byName.some((h) => h.id === 'a1') && !byName.some((h) => h.id === 'cB'), byName.map((h) => h.id))
  check('K4 두 글자 미만 · 빈 말은 안 찾음 · 글 조각', searchAiRecords('정', { convs: [convA], acts: [], mems: [] }).length === 0 && searchAiRecords('  ', { convs: [convA], acts: [], mems: [] }).length === 0 && snippet('가나다라 정책자금 순서가 먼저예요', '정책자금').includes('정책자금'))
  check('K5 화면에서 한 일 본문으로도', searchAiRecords('정책자금 순서', { convs: [], acts: [e('a9')], mems: [] }).map((h) => h.path).join() === '/assistant?act=a9')
}

// 12. D-715 파일 넣기 — 녹취록 · 서류 아무 형식이나
{
  const kinds = ['강의.txt', '자막.srt', '계획서.pdf', '정관.hwp', '명부.xlsx', '사진.jpg', '녹음.m4a', 'memo.md'].map((name) => attachReadOf({ name, type: '' }))
  check('L1 글 파일은 그대로 · PDF · 한글 · 엑셀 · 사진은 읽기 부품 · 소리는 따로', kinds.join() === 'plain,plain,extract,extract,extract,extract,audio,plain', kinds)
  check('L2 형식만 있는 소리 · 영상(이름에 확장자 없음)도 소리로', attachReadOf({ name: 'voice', type: 'audio/mpeg' }) === 'audio' && attachReadOf({ name: 'rec', type: 'video/mp4' }) === 'audio' && attachReadOf({ name: '보고서.hwp', type: 'text/plain' }) === 'extract')
  const ocr = '사업계획서 1쪽\f\n2쪽 내용\n[번호 다시 읽기] 1234567890\n[날짜 다시 읽기] ABC\n\n\n\n끝'
  const cleaned = cleanAttachText(ocr, '계획서.pdf')
  check('L3 서류 판정용 꼬리 줄 · 쪽 나눔 · 빈 줄 여럿을 걷어 냄', !cleaned.includes('다시 읽기') && !cleaned.includes('\f') && !cleaned.includes('\n\n\n') && cleaned.startsWith('사업계획서') && cleaned.endsWith('끝'), cleaned)
  const srt = '1\n00:00:01,000 --> 00:00:03,000\n오늘은 정책자금 이야기\n\n2\n00:00:03,500 --> 00:00:06,000\n순서가 중요합니다'
  check('L4 자막 파일은 번호 · 시각 줄을 빼고 말만', cleanAttachText(srt, '강의.srt') === '오늘은 정책자금 이야기\n\n순서가 중요합니다', cleanAttachText(srt, '강의.srt'))
  check('L5 못 읽은 까닭 — 한국어 까닭은 그대로 · 영어 원문은 숨김', attachFailText('a.pdf', new Error('암호가 걸린 PDF 라 글자를 읽을 수 없습니다')).includes('암호가 걸린') && !attachFailText('b.pdf', new TypeError('Failed to fetch')).includes('Failed') && attachFailText('b.pdf', new TypeError('Failed to fetch')).includes('붙여 넣어도'))
}

// 13. D-716 빈 화면 '오늘 먼저'
{
  const T = '2026-12-02'
  const now = new Date('2026-12-02T09:00:00+09:00')
  const j = (id: string, extra: Partial<JournalEntry>): JournalEntry => ({ id, entryDate: T, entryType: 'follow_up', content: id, ...extra }) as JournalEntry
  const journal = [j('a', { dueDate: '2026-12-01' }), j('b', { dueDate: T }), j('c', { dueDate: '2026-11-30', completed: true }), j('d', { dueDate: '2026-11-29', serviceKey: 'personal' }), j('e', { dueDate: '2026-12-05' }), j('f', {})]
  check('M1 할 일 수 — 늦음 1 · 오늘 1(끝낸 것 · 개인 일정 · 기한 없는 것 · 뒤 날짜 빼고)', JSON.stringify(todoCounts(journal, T)) === '{"late":1,"today":1}', todoCounts(journal, T))
  const act = (id: string, at: string): ActivityEntry => ({ id, at, page: 'threads', assistId: 'threads.write', label: '스레드 글 쓰기', title: `아주 긴 제목의 스레드 글 ${id}`, body: '본문', path: '', clientId: '', model: '' })
  const convs = [conv([msg('m1', 'user', '운전자금')], { id: 'c1', title: '운전자금 상담', updatedAt: '2026-12-01T05:00:00Z' }), conv([], { id: 'c0', updatedAt: '2026-12-02T00:00:00Z' })]
  const chips = briefChips({ journal, activities: [act('old', '2026-11-28T00:00:00Z'), act('new', '2026-12-01T22:00:00Z')], convs, today: T, now })
  check('M2 셋까지 · 할 일 → 방금 한 일(48시간 안 · 새 것) → 이어 할 대화(빈 대화 빼고)', chips.map((c) => c.key).join() === 'todo,act,conv' && chips[0].label === '늦은 할 일 1 · 오늘 1 — 무엇부터?' && (chips[0] as { ask: string }).ask === BRIEF_TODO_ASK && (chips[1] as { actId: string }).actId === 'new' && (chips[2] as { convId: string }).convId === 'c1', chips)
  check('M3 제목은 줄여 한 줄로', chips[1].label.length <= 24 && chips[1].label.includes('…'), chips[1].label)
  const none = briefChips({ journal: [j('z', { dueDate: '2026-12-09' })], activities: [act('old', '2026-11-20T00:00:00Z')], convs: [conv([msg('m', 'user', 'x')], { id: 'cOld', updatedAt: '2026-11-01T00:00:00Z' })], today: T, now })
  check('M4 오래된 것뿐이면 아무것도 안 그림', none.length === 0, none)
  const self = briefChips({ journal: [], activities: [], convs, today: T, now, activeId: 'c1' })
  check('M5 지금 보는 대화는 \'이어서\' 에 안 넣음', self.length === 0, self)
}

// 14. D-717 녹음 파일 → 80초 조각 → 받아 적은 글
{
  const R = AUDIO_FILE_RATE
  const plan = chunkPlan(R * (AUDIO_FILE_CHUNK_SEC * 2 + 30))
  check('N1 조각 — 80초씩 · 시작 시각 · 마지막은 남은 만큼', plan.length === 3 && plan[1].start === 80 && plan[2].from === R * 160 && plan[2].to === R * 190, plan)
  const tail = chunkPlan(R * 80 + R / 2)
  check('N2 1초도 안 되는 꼬리는 앞 조각에 붙임', tail.length === 1 && tail[0].to === R * 80 + R / 2, tail)
  check('N3 AI 부를 수 · 걸리는 분(1시간 = 45번)', audioCostOf(3600).calls === 45 && audioCostOf(3600).minutes === 8 && audioCostOf(10).calls === 1)
  const sine = new Float32Array(R).map((_, i) => 0.1 * Math.sin((2 * Math.PI * 440 * i) / R))
  check('N4 조용한 조각만 건너뜀', isQuiet(new Float32Array(R)) && isQuiet(new Float32Array(R).fill(0.001)) && !isQuiet(sine))
  const wav = encodeWav16(sine)
  const head = String.fromCharCode(...wav.subarray(0, 4)) + String.fromCharCode(...wav.subarray(8, 12))
  const dv = new DataView(wav.buffer)
  const b64 = bytesToBase64(wav)
  check('N5 WAV — 머리(RIFF · WAVE · 8kHz · 16비트 · 한 줄) · 80초 조각이 서버 한도(1.5MB) 안 · base64 길이', head === 'RIFFWAVE' && dv.getUint32(24, true) === R && dv.getUint16(34, true) === 16 && dv.getUint16(22, true) === 1 && wav.length === 44 + R * 2 && 44 + R * AUDIO_FILE_CHUNK_SEC * 2 < 1_500_000 && b64.length === Math.ceil(wav.length / 3) * 4)
  const quietPeak = encodeWav16(new Float32Array([0.1, -0.1]))
  check('N6 작게 녹음된 말은 키움(최대 4배)', new DataView(quietPeak.buffer).getInt16(44, true) === Math.round(0.4 * 0x7fff) || new DataView(quietPeak.buffer).getInt16(44, true) === Math.floor(0.4 * 0x7fff))
  const lines = fileLinesOf({ headline: 'h', items: [{ title: '0:05', tag: '강사', body: '가지급금은  먼저 정리' }, { title: '1:10', body: '배당은 이익잉여금 안에서' }, { title: '', body: '' }] } as never, 80)
  check('N7 받아 적은 줄 — 시각 = 조각 시작 + 조각 안 · 이름표 그대로 · 빈 줄 빼기', lines.length === 2 && lines[0].at === 85 && lines[0].who === '강사' && lines[1].at === 150, lines)
  const txt = fileHeardText(lines, [{ index: 0, start: 0, from: 0, to: 1 }])
  check('N8 글 — 시각 순 · 못 받아 적은 구간 한 줄', txt.split('\n')[0] === '[0:00] (이 구간은 받아 적지 못했어요)' && txt.includes('[1:25] 강사: 가지급금은 먼저 정리') && txt.includes('[2:30] 배당은'), txt)
  const ctx = fileTranscribeContext('강의 녹음.m4a', 1, 9, 80, '2026-12-02')
  check('N9 보낼 자료 — 파일 이름 · 몇 번째 조각만', JSON.stringify(ctx).includes('2/9 · 1:20 부터') && JSON.stringify(ctx).includes('강의 녹음.m4a'), ctx)
}

// 15. D-718 찾기 창 → AI 비서에게 묻기
{
  const yes = ['정책자금 신청 조건 알려줘', '청년 채용하면 얼마 받아?', '가지급금 정리 방법', '벤처인증 요건이 뭐야', '이 업체 다음에 뭐 하면 돼']
  const no = ['한솔테크', '일정', '스레드', '010', '정책자금']
  check('O1 물음처럼 보이면 맨 위(알려줘 · ? · 방법 · 요건 · 뭐) · 업체 · 화면 이름 같은 낱말은 아님', yes.every(looksLikeQuestion) && !no.some(looksLikeQuestion), { yes: yes.map(looksLikeQuestion), no: no.map(looksLikeQuestion) })
}

// 16. D-719 AI 비서 문서 → 업체 기록
{
  const body = '## 한솔테크 정책자금 진행 순서\n\n| 단계 | 할 일 |\n| --- | --- |\n| 1 | **재무제표 3년** 받기 |\n\n- 운전자금 1억 목표'
  const sum = plainSummary(body)
  check('P1 요약 — 제목 # · 굵게 ** · 표 줄 · 목록 기호를 걷음', sum.startsWith('한솔테크 정책자금 진행 순서') && sum.includes('1 · 재무제표 3년 받기') && !sum.includes('**') && !sum.includes('---') && sum.includes('· 운전자금 1억 목표'), sum)
  const r = assistantToolResult({ title: '한솔테크 정책자금 계획', body: 'x'.repeat(9000), convId: 'aic_ab12', at: '2026-12-02T08:00:00Z' })
  check('P2 업체 결과 한 줄 — toolKey assistant · 판정 없음 · 이름표 · 본문 8천 자 · 다시 열기 = 그 대화', r.toolKey === 'assistant' && r.verdict === null && r.verdictLabel === 'AI 비서 문서' && (r.data as { body: string }).body.length === 8000 && r.openPath === '/assistant?c=aic_ab12' && r.summary.length <= 601)
  const ra = assistantToolResult({ title: '스레드 글', body: '본문', actId: 'rq_1', label: '스레드 글 쓰기', at: '2026-12-02T08:00:00Z' })
  check('P4 화면에서 한 일을 붙이면 — 이름표 \'AI 로 쓴 글 · 화면\' · 다시 열기 = 그 글', ra.verdictLabel === 'AI 로 쓴 글 · 스레드 글 쓰기' && ra.openPath === '/assistant?act=rq_1' && (ra.data as { actId: string }).actId === 'rq_1' && safeOpenPath(ra.openPath) === ra.openPath)
  check('P3 저장 때 주소 검사 — AI 비서 대화 주소는 받고 바깥 · 다른 화면 주소는 버림', safeOpenPath('/assistant?c=aic_ab12') === '/assistant?c=aic_ab12' && safeOpenPath('/assistant/evil') === '' && safeOpenPath('/assistantx?c=1') === '' && safeOpenPath('/tools/policy-funding?client=a') !== '' && safeOpenPath('/ops/clients/a') === '')
}

// 17. D-721 대화 내려받기(.md)
{
  const c = conv(
    [
      msg('u1', 'user', '한솔 정책자금 어떻게?', { attachments: [{ name: '녹취.txt', chars: 1200, text: '비밀 녹취 글' }] }),
      msg('b1', 'assistant', '정책자금부터', { answer: { headline: '정책자금부터 보세요', items: [{ title: '계획서', tag: '문서', body: '## 순서\n1. 재무제표' }, { title: '서류 받기', tag: '할 일', when: '내일' }, { title: '근거', detail: '업력 7년' }], next: [], caution: '공식 확인 필요' } }),
      msg('b2', 'assistant', '', { error: '연결이 끊겼어요' }),
    ],
    { title: '한솔 상담', createdAt: '2026-12-02T01:00:00Z', updatedAt: '2026-12-02T02:00:00Z' },
  )
  const md = conversationMarkdown(c, '한솔테크(주)')
  check('Q1 대화 → .md — 제목 · 업체 · 나 · 첨부 이름만(글 0) · 답 본문 · 할 일 체크 · 문서 · 확인할 점 · 실패 한 줄', md.startsWith('# 한솔 상담') && md.includes('업체: 한솔테크(주)') && md.includes('- 첨부: 녹취.txt (1,200자)') && !md.includes('비밀 녹취 글') && md.includes('정책자금부터 보세요') && md.includes('- [ ] 서류 받기 (내일)') && md.includes('### 계획서') && md.includes('> 확인할 점: 공식 확인 필요') && md.includes('(답을 받지 못했어요 — 연결이 끊겼어요)') && md.includes('- **근거**'), md)
}

// 18. D-723 기억 묶음
{
  check('R1 기억 묶음 — 첨부에서 = 배운 것(업체 꼬리표가 있어도) · 업체 꼬리표 = 업체 · 그 밖 = 내 방식', memoryGroupOf({ kind: 'knowledge', clientId: 'c1' }) === 'knowledge' && memoryGroupOf({ kind: 'fact', clientId: 'c1' }) === 'client' && memoryGroupOf({ kind: 'manual', clientId: '' }) === 'mine' && memoryGroupOf({ kind: 'fact', clientId: '' }) === 'mine')
}

// 19. D-725 대화 고정
{
  const a = conv([msg('a', 'user', 'x')], { id: 'old', updatedAt: '2026-11-01T00:00:00Z', pinned: true })
  const b = conv([msg('b', 'user', 'y')], { id: 'now', updatedAt: '2026-12-02T03:00:00Z' })
  const g = groupByDay([b, a], '2026-12-02')
  check('S1 고정한 대화는 날짜와 상관없이 맨 위 \'고정\' 묶음', g[0].label === '고정' && g[0].items[0].id === 'old' && g[1].label === '오늘', g.map((x) => x.label))
  const back = conversationOf({ title: 't', messages: [], pinned: true }, { id: 'c1' }, NOW)!
  const plain = conversationOf({ title: 't', messages: [] }, { id: 'c2' }, NOW)!
  check('S2 저장 모양 — 고정은 true 일 때만 · 예전 대화는 고정 아님', back.pinned === true && plain.pinned === undefined)
}

// 20. D-727 오늘 고객에게 보낼 안내도 같이(오늘 [보낼 안내] 판과 같은 목록)
{
  const T = '2026-11-24'
  const rec = normalizeClientOps({
    id: 'n1', workspaceId: 'w', companyName: '(주)한빛정밀', representativeName: '김한빛', contactPhone: '010-1234-5678',
    nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2026-11-25',
    fees: [{ id: 'over', serviceKey: null, kind: 'success', label: '착수금', amount: 3_300_000, agentFee: 500_000, agentName: '박영업', agentPaidAt: null, dueDate: '2026-11-20', receivedAt: null, note: '' }],
    createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
  } as never)
  const quiet = normalizeClientOps({ id: 'n2', workspaceId: 'w', companyName: '조용한회사', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' } as never)
  const sec = noticeSection([rec, quiet], T)
  const flat = JSON.stringify(sec?.rows ?? [])
  check(
    "T1 보낼 안내 구역 — 오늘 [보낼 안내] 와 같은 수 · 업체 · 종류 · 한 줄만(문구 · 전화 · 대표 이름 · 영업자 0)",
    !!sec && sec.rows.length === outboundNotices([rec, quiet], T).length && sec.rows.length === 2 && sec.rows[0].업체 === '(주)한빛정밀' && /미팅/.test(String(sec.rows[0].내용)) &&
      !flat.includes('010-') && !flat.includes('김한빛') && !flat.includes('안녕하세요') && !flat.includes('박영업'),
    sec?.rows,
  )
  check('T2 보낼 안내가 없으면 구역도 없음', noticeSection([quiet], T) === null)
  const ctx = await buildTurnContext({ question: '오늘 뭐부터 할까?', attachments: [], prior: [], memories: [], clients: [rec, quiet], journal: [], clientId: '', today: T })
  const names = ctx.bundle.context.sections.map((x) => x.name)
  check("T3 AI 비서가 보내는 자료에 '오늘 고객에게 보낼 안내' · 답 아래 한 줄 수(sent.notices)", ctx.sent.notices === 2 && names.some((n) => n.startsWith('오늘 고객에게 보낼 안내')), { names, n: ctx.sent.notices })
  const now = new Date('2026-11-24T09:00:00+09:00')
  const only = briefChips({ journal: [], activities: [], convs: [], today: T, now, notices: 2 })
  const late = briefChips({ journal: [{ id: 'a', entryDate: T, entryType: 'follow_up', content: 'a', dueDate: '2026-11-20' } as JournalEntry], activities: [], convs: [], today: T, now, notices: 2 })
  check(
    "T4 '오늘 먼저' — 보낼 안내만 있어도 한 줄 · 할 일과 같은 줄('· 보낼 안내 n') · 누르면 보낼 안내까지 순서를 묻는 말",
    only.length === 1 && only[0].label === '보낼 안내 2 — 무엇부터?' && (only[0] as { ask: string }).ask === BRIEF_NOTICE_ASK &&
      late[0].label === '늦은 할 일 1 · 보낼 안내 2 — 무엇부터?' && BRIEF_NOTICE_ASK.includes('무엇부터 하면 좋을지'),
    [only, late],
  )
}

// 21. D-728 업체 화면 오른쪽 판(AI 도우미) 답 → 'AI 한 일'
{
  const run = { requestId: 'rq_panel_1', createdAt: '2026-12-02T09:00:00Z', structured: { headline: '한솔테크는 다음 달 고용지원금 신청부터 보세요.', items: [] }, raw: '', model: 'gemini-3.1-flash-lite', servedModel: 'gemini-3.1-flash-lite' } as unknown as AssistRun
  const base = { run, page: 'client', assistId: 'client.ask', label: '직접 물어본 것', ask: '이 업체   다음 달에 뭐부터?', at: '2026-12-02T09:00:00Z' }
  const a = panelActivity({ ...base, path: '/ops/clients/cli_hansol' })
  check(
    "U1 업체 화면 판 답 → 'AI 도우미 · …' 한 줄 · 업체 꼬리표 · 물음이 본문 맨 앞(한 줄로) · 요청 번호 그대로(같은 답은 한 번)",
    !!a && a.clientId === 'cli_hansol' && a.label === 'AI 도우미 · 직접 물어본 것' && a.body.startsWith('물음 · 이 업체 다음 달에 뭐부터?\n\n') && a.body.includes('고용지원금 신청부터') && a.id === 'rq_panel_1' && a.title.includes('고용지원금'),
    a,
  )
  const m = panelActivity({ ...base, page: 'module', assistId: 'module.ask', path: '/tools/policy-funding?client=cli_daum' })
  check('U2 업체로 연 모듈(?client=)의 판 답도 그 업체로', m?.clientId === 'cli_daum')
  check("U3 업체 꼬리표가 없는 화면 · 자유 대화(side)는 남기지 않음", panelActivity({ ...base, page: 'today', path: '/' }) === null && panelActivity({ ...base, page: 'side', path: '/ops/clients/cli_hansol' }) === null)
  const noAsk = panelActivity({ ...base, label: '이 업체 한 장 요약', assistId: 'client.brief', ask: '', path: '/ops/clients/cli_hansol' })
  check('U4 단추로 부른 답은 물음 줄 없이 답만', !!noAsk && !noAsk.body.startsWith('물음') && noAsk.label === 'AI 도우미 · 이 업체 한 장 요약')
}

// 22. D-729 기억은 어디서나 — 오른쪽 판(AI 도우미)도 기억 창고를
{
  const mem = (id: string, text: string, extra: Partial<Memory> = {}): Memory => ({ id, text, clientId: '', owner: 'u1', kind: 'fact', source: null, pinned: false, createdAt: NOW, updatedAt: NOW, ...extra })
  const list = [
    mem('a', '첫 상담은 무료로 한다', { pinned: true }),
    mem('b', '김한빛 대표님은 오전 통화를 좋아함', { clientId: 'cli_hansol' }),
    mem('c', '다움에너지는 운전자금이 급함', { clientId: 'cli_daum' }),
    mem('d', '고용지원금 신청은 채용 전에 먼저 확인', {}),
    mem('e', '블로그는 화요일에 올린다', {}),
  ]
  const r = relevantMemories(list, '이 업체 고용지원금 어떻게 해?', 'cli_hansol').map((m) => m.id)
  check('V1 맞는 기억만 — 고정 · 이 업체 · 낱말 겹침(다른 업체 · 상관없는 기억은 안 보냄)', r.includes('a') && r.includes('b') && r.includes('d') && !r.includes('c') && !r.includes('e'), r)
  check('V2 맞는 것이 없으면 칸도 없음', panelMemorySection([mem('x', '블로그는 화요일')], '정책자금 한도', '', []).section === null)
  const sec = panelMemorySection(list, '고용지원금', 'cli_hansol', ['김한빛'], (id) => (id === 'cli_hansol' ? '한솔테크' : '')).section
  const flat = JSON.stringify(sec)
  check("V3 칸 이름 · 사람 이름은 '(이름)' · 업체 이름은 그대로", sec?.name === PANEL_MEMORY_NAME && !flat.includes('김한빛') && flat.includes('(이름) 대표님') && flat.includes('한솔테크'), sec)
  const m = panelExplicitMemory('기억해 줘: 한솔테크는 세금계산서를 월말에 받음', list, { id: 'n1', owner: 'u1', clientId: 'cli_hansol', at: NOW })
  check("V4 '기억해 줘: …' → 직접 적은 기억(이 화면 업체 꼬리표) · 겹치면 안 넣음 · 물음은 기억 아님", m?.kind === 'manual' && m.clientId === 'cli_hansol' && m.text === '한솔테크는 세금계산서를 월말에 받음' && panelExplicitMemory('기억해 줘: 첫 상담은 무료로 한다', list, { id: 'n2', owner: 'u1', clientId: '', at: NOW }) === null && panelExplicitMemory('이거 기억해 줘?', list, { id: 'n3', owner: 'u1', clientId: '', at: NOW }) === null, m)
  const w = panelExplicitMemory('기억해 줘: 다움에너지는 오전 통화', list, { id: 'n4', owner: 'u1', clientId: '', at: NOW, where: '오늘 대화창' })
  check("V4b D-735 대화 밖에서 넣은 기억은 '어디서' 만(열 대화 없음 — conversationId '')", w?.source?.title === '오늘 대화창' && w.source.conversationId === '', w?.source)
  const s12 = Array.from({ length: 12 }, (_, i) => ({ name: `s${i}`, rows: [] }))
  const memSec = { name: PANEL_MEMORY_NAME, rows: [{ 기억: 'x' }] }
  check('V5 기억 칸은 맨 앞(작아서) · 화면 칸이 이미 12개면 맨 뒤(화면 칸을 밀어내지 않게)', withMemorySection([{ name: 'a', rows: [] }], memSec)[0].name === PANEL_MEMORY_NAME && withMemorySection(s12, memSec)[0].name === 's0' && withMemorySection(s12, memSec).at(-1)?.name === PANEL_MEMORY_NAME)
}

// 23. D-731 찾기(Ctrl K) '내가 쓴 글' — 스레드 글 · 릴스/틱톡 대본
{
  const posts: PostLite[] = [
    { kind: 'thread', id: 'th1', topic: '가지급금 정리법', text: '가지급금은 결산 전에 먼저 정리하세요.\n세 가지 방법', status: 'posted', postedOn: '2026-11-20', savedAt: '2026-11-20T01:00:00Z' },
    { kind: 'short', id: 'sh1', topic: '', text: '[첫마디] 직원 뽑기 전에 이것부터\n고용지원금은 채용 전에 신청', status: 'draft', postedOn: '', savedAt: '2026-11-25T01:00:00Z' },
    { kind: 'thread', id: 'th2', topic: '블로그 운영 팁', text: '화요일에 올리면 좋아요', status: 'draft', postedOn: '', savedAt: '2026-11-26T01:00:00Z' },
  ]
  const a = searchMyPosts('가지급금', posts)
  check("X1 낱말로 내가 쓴 글 — 제목 · 종류 · 올린 날 · 누르면 그 글 칸(?open=)", a.length === 1 && a[0].label === '가지급금 정리법' && a[0].sublabel.startsWith('스레드 글 · 올림 11/20') && a[0].path === '/marketing/threads?open=th1', a)
  const b = searchMyPosts('고용지원금', posts)
  check("X2 제목이 없으면 첫 줄(대괄호 머리 빼고) · 본문에서 찾으면 찾은 곳 조각 · 릴스 대본 주소", b.length === 1 && b[0].label === '직원 뽑기 전에 이것부터' && b[0].sublabel.includes('릴스 · 틱톡 대본 · 쓰다 둔 것') && b[0].sublabel.includes('고용지원금') && b[0].path === '/marketing/shorts?open=sh1', b)
  check('X3 한 글자 · 없는 말은 0 · 여러 낱말은 모두 들어 있어야', searchMyPosts('가', posts).length === 0 && searchMyPosts('정책자금', posts).length === 0 && searchMyPosts('가지급금 화요일', posts).length === 0)
  const long = searchMyPosts('퇴직금', [...posts, { kind: 'long', id: 'idea1', topic: '대표 퇴직금 절세', text: '퇴직금 규정 먼저\n첫 문장: 대표님 퇴직금, 규정 없으면 0원', status: 'draft', postedOn: '', savedAt: '2026-11-27T01:00:00Z', stateLabel: '대본 준비' }])
  check("X4 D-733 긴 영상 기획(내 콘텐츠 줄)도 — '긴 영상 기획 · 대본 준비' · 누르면 내 콘텐츠의 그 줄(?idea=)", long.length === 1 && long[0].sublabel.startsWith('긴 영상 기획 · 대본 준비') && long[0].path === '/marketing?view=make&idea=idea1', long)
}

// 24. D-734 오늘 대화창 → AI 비서에서 이어서
{
  const now = Date.parse('2026-12-02T10:00:00Z')
  const seed = seedOf({ q: '한솔테크 정책자금 받을 수 있어?', a: '지역신용보증재단부터 보세요\n- 업력 7년', clientId: 'cli_hansol', at: now - 30_000 }, now)
  check('Y1 넘겨받은 물음 · 답 — 모양 확인 · 10분 넘은 것 · 빈 답 · 깨진 값은 버림', !!seed && seed.clientId === 'cli_hansol' && seedOf({ q: 'x', a: 'y', at: now - 11 * 60_000 }, now) === null && seedOf({ q: 'x', a: '', at: now }, now) === null && seedOf('nope', now) === null)
  let n = 0
  const conv = conversationFromSeed(seed!, { id: 'aic_seed', owner: 'u1', clientId: 'cli_hansol', now: '2026-12-02T10:00:00Z', idOf: () => `s${++n}` })
  const prior = priorSectionSeed(conv.messages)
  check("Y2 새 대화 두 줄(내 말 · 답 — '오늘 화면 대화창에서 이어 왔어요') · 제목 · 업체 · 다음 물음에 '앞선 대화' 로 감", conv.messages.length === 2 && conv.messages[0].role === 'user' && conv.messages[1].note === '오늘 화면 대화창에서 이어 왔어요' && conv.title === '한솔테크 정책자금 받을 수 있어?' && conv.clientId === 'cli_hansol' && !!prior && JSON.stringify(prior.rows).includes('지역신용보증재단'), { conv, prior })
}

// 25. D-736 이번 주 · 지난 주 정리
{
  const T = '2026-12-02'
  const j = (id: string, extra: Partial<JournalEntry>): JournalEntry => ({ id, workspaceId: null, ownerId: null, entryDate: T, entryType: 'note', content: id, clientId: null, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: NOW, updatedAt: NOW, ...extra })
  const clients = [{ id: 'cl1', companyName: '한솔테크', representativeName: '김대표' } as ClientOpsRecord]
  const journal = [
    j('미팅 메모 김대표 통화 010-1234-5678', { entryDate: '2026-11-30', entryType: 'meeting', clientId: 'cl1' }),
    j('서류 회신 확인', { entryDate: '2026-11-23', entryType: 'follow_up', completed: true, completedAt: '2026-12-01T03:00:00Z' }),
    j('오래된 메모', { entryDate: '2026-11-10' }),
    j('개인 약속', { entryDate: '2026-12-01', serviceKey: 'personal' }),
    j('지난 주 메모', { entryDate: '2026-11-24' }),
  ]
  check('Z1 평소 물음에는 그 주 기록을 안 실음', weekSection(journal, clients, T, '한솔테크 정책자금 어떻게 해?') === null)
  const w = weekSection(journal, clients, T, '이번 주 한 일 정리해 줘')
  const flat = JSON.stringify(w?.rows ?? [])
  check("Z2 '이번 주' — 월요일부터 오늘까지 업무 일기 · 그 주에 끝낸 할 일(예전에 적었어도) · 개인 일정 · 오래된 것 빼고 · 날짜순 · 이름 · 전화 가림", !!w && w.rows.length === 2 && w.rows[0].날짜 === '2026-11-30' && w.rows[1].상태 === '끝냄' && w.rows[1].날짜 === '2026-12-01' && !flat.includes('김대표') && !flat.includes('1234-5678') && w.name.includes('2026-11-30 ~ 2026-12-02'), w)
  const l = weekSection(journal, clients, T, '지난 주 회고 써 줘')
  check("Z3 '지난 주' — 지난 월요일 ~ 일요일(11/23 ~ 11/29) · 그 주에 적고 이번 주에 끝낸 할 일은 '이후 끝냄'", !!l && l.rows.length === 2 && l.rows[0].상태 === '이후 끝냄' && l.rows[1].내용 === '지난 주 메모' && l.name.startsWith('지난 주 기록'), l)
  const pm = periodOf('지난달 월간 보고 써 줘', '2026-01-15')
  const tm = periodOf('이번 달 한 일 정리', T)
  check("Z3b D-737 '지난달 · 이번 달' — 달 첫날 ~ 끝날(1월이면 지난해 12월) · 이번 달은 오늘까지 · 주와 달이 다 없으면 null", pm?.from === '2025-12-01' && pm.to === '2025-12-31' && pm.label === '지난달' && tm?.from === '2026-12-01' && tm.to === T && periodOf('정책자금 어떻게', T) === null, { pm, tm })
  const mw = weekSection(journal, clients, T, '이번 달 한 일 정리해 줘')
  check("Z3c 이번 달(12/1 ~ 12/2) — 이번 달에 끝낸 할 일만(11/30 미팅은 지난달)", !!mw && mw.rows.length === 1 && mw.rows[0].상태 === '끝냄' && mw.name.startsWith('이번 달 기록'), mw)
  const ctx = await buildTurnContext({ question: '이번 주 한 일 주간 보고로 정리해 줘', attachments: [], prior: [], memories: [], clients, journal, clientId: '', today: T })
  check("Z4 AI 비서가 보내는 자료에 '이번 주 기록' 칸 · 답 아래 한 줄 수(sent.week)", ctx.sent.week === 2 && ctx.bundle.context.sections.some((x) => x.name.startsWith('이번 주 기록')), ctx.sent)
}

// 26. D-738 날짜에 맞춘 질문 단추
{
  check(
    "ZA 달 1 ~ 3일 '지난달' · 금 · 토 · 일 '이번 주' · 월 '지난 주' · 그 밖은 예전 세 개 그대로",
    suggestFor('2026-12-02')[2] === '지난달 한 일 정리해 줘' && suggestFor('2026-12-04')[2] === '이번 주 한 일 정리해 줘' && suggestFor('2026-12-06')[2] === '이번 주 한 일 정리해 줘' &&
      suggestFor('2026-12-07')[2] === '지난 주 한 일 정리해 줘' && suggestFor('2026-12-09').join() === BASE_SUGGEST.join() && suggestFor('bad').join() === BASE_SUGGEST.join(),
    [suggestFor('2026-12-02'), suggestFor('2026-12-04'), suggestFor('2026-12-07'), suggestFor('2026-12-09')],
  )
}

// 27. D-743 오른쪽 AI 도우미 대화를 모든 기기에 · 파일 넣기
{
  const run = (id: string, at: string, raw = ''): AssistRun => ({ requestId: id, assistId: 'clients.ask', page: 'clients', provider: 'gemini', model: 'm', status: 'succeeded', structured: { headline: `답 ${id}`, items: [] }, raw, usage: { input: 1, output: 1, total: 2 }, estimatedCostUsd: null, ms: 1, sent: { userChars: 1, rows: 0, rowsCut: 0 }, createdAt: at })
  const he = (id: string, at: string, scope = 'clients', extra: Partial<HistoryEntry> = {}): HistoryEntry => ({ scope, assistId: 'clients.ask', label: '직접 물어본 것', ask: `물음 ${id}`, hash: 'h', run: run(id, at), ...extra })
  check('PS1 줄 번호 = 작업공간 · 사람 · 달(AI 한 일 줄과 다른 머리)', panelRowId('ws1', 'u1', '2026-12-04T01:00:00Z') === 'aip_ws1_u1_2026-12' && panelRowId(null, 'u1', '2026-01-02') === 'aip_local_u1_2026-01')
  const big = { ...he('a', '2026-12-04T01:00:00Z', 'clients', { aliases: { '영업자 A': '홍길동' }, done: ['item:0'], files: ['견적서.pdf'] }), run: run('a', '2026-12-04T01:00:00Z', 'x'.repeat(PANEL_RAW_MAX + 500)) }
  const slim = slimEntry(big)
  check('PS2 올릴 때 답 원문은 8천 자까지 · 별칭(앞선 대화는 별칭으로 가게) · 할 일 표시 · 파일 이름은 그대로', slim.run.raw.length === PANEL_RAW_MAX && slim.aliases?.['영업자 A'] === '홍길동' && slim.done?.[0] === 'item:0' && slim.files?.[0] === '견적서.pdf')
  check('PS3 서버에서 읽은 줄 — 모양이 틀리면 버림 · 맞으면 그대로', panelEntryOf(null) === null && panelEntryOf({ scope: 'x', assistId: 'y', run: { requestId: '', createdAt: 'z' } }) === null && panelEntryOf(JSON.parse(JSON.stringify(slim)))?.run.requestId === 'a' && panelEntryOf({ ...JSON.parse(JSON.stringify(slim)), aliases: { k: 3 } })?.aliases === undefined)
  const many = Array.from({ length: PANEL_PER_SCOPE + 3 }, (_, i) => he(`m${i}`, `2026-12-0${(i % 3) + 1}T0${i % 10}:00:00Z`))
  const merged = mergeHistory([he('d', '2026-12-04T09:00:00Z', 'clients', { done: ['item:1'] }), ...many], [he('d', '2026-12-04T09:00:00Z', 'clients', { done: ['next:0'] }), he('o', '2026-12-01T00:00:00Z', 'today')])
  const d = merged.find((e) => e.run.requestId === 'd')
  check('PS4 합치기 — 같은 답은 한 번 · 할 일 표시는 둘을 합침 · 화면마다 12개 · 다른 화면 것은 따로 남음 · 새것부터', merged.filter((e) => e.scope === 'clients').length === PANEL_PER_SCOPE && d?.done?.length === 2 && merged.some((e) => e.scope === 'today') && merged[0].run.requestId === 'd')
  const heavy = Array.from({ length: 6 }, (_, i) => ({ ...he(`h${i}`, `2026-12-0${6 - i}T00:00:00Z`), run: run(`h${i}`, `2026-12-0${6 - i}T00:00:00Z`, 'y'.repeat(5000)) }))
  const fit = fitPanelRow(heavy, 16_000)
  check('PS5 줄이 크면 오래된 답부터 뺌(새 답은 남김)', fit.length < heavy.length && fit[0].run.requestId === 'h0' && JSON.stringify(fit).length <= 16_000, fit.length)
  check('PS6 지난달 — 1월이면 지난해 12월', prevMonthOf('2026-01-15T00:00:00Z').startsWith('2025-12') && prevMonthOf('2026-12-04T00:00:00Z').startsWith('2026-11'))
  const sec = panelFileSection(
    [
      { name: '견적서.pdf', chars: 30, text: '1행 금액 3,000,000원\n담당 010-1234-5678\n\n\n\n끝' },
      { name: '긴 파일.txt', chars: PANEL_FILE_MAX + 10, text: 'a'.repeat(PANEL_FILE_MAX + 10) },
      { name: '셋째.txt', chars: 1, text: 'x' },
    ],
    (l) => l.replace(/010-\d{4}-\d{4}/g, '[연락처]'),
  )
  const r0 = sec?.rows[0] as { 내용: string } | undefined
  const r1 = sec?.rows[1] as { 내용: string } | undefined
  check("PF1 넣은 파일 칸 — 이름이 서버와 같음 · 두 개까지 · 줄마다 가림 · 줄바꿈 남김 · 6천 자 넘으면 '뒤 줄임'", sec?.name === PANEL_FILE_SECTION && sec.rows.length === 2 && !!r0 && r0.내용.includes('[연락처]') && !r0.내용.includes('1234') && r0.내용.includes('\n') && !r0.내용.includes('\n\n\n') && !!r1 && r1.내용.endsWith('…(뒤 줄임)') && panelFileSection([]) === null, sec)
}

// 28. D-744 쓰는 중 한 줄 · D-746 마케팅 글 업체 꼬리표 · D-747 보낸 안내 찾기
{
  check("WN1 쓰는 중 한 줄 — 글자 수(모든 안) · 마지막 안의 끝 40자 · 글이 없으면 빈 글", writingNote(['가'.repeat(10), '나'.repeat(50)]) === `쓰는 중 · 60자 — …${'나'.repeat(40)}` && writingNote(['', '']) === '' && writingNote([]) === '')
  const shown: string[] = []
  const f = onWriting((t) => shown.push(t), 10_000)
  f(['첫 글'])
  f(['첫 글 더'])
  f([''])
  check('WN2 흐르는 글이 자주 와도 정한 간격에 한 번만 · 빈 글은 넘김', shown.length === 1 && shown[0].includes('3자'), shown)
  const run0: AssistRun = { requestId: 'r1', assistId: 'threads.write', page: 'threads', provider: 'gemini', model: 'm', status: 'succeeded', structured: { headline: '', items: [{ title: '1안', body: '고객 사례 글' }] }, raw: '', usage: { input: 1, output: 1, total: 2 }, estimatedCostUsd: null, ms: 1, sent: { userChars: 1, rows: 0, rowsCut: 0 }, createdAt: '2026-12-04T01:00:00Z' }
  const a1 = activityFromRun(run0, { page: 'threads', assistId: 'threads.write', label: '스레드 글 쓰기', path: '/marketing/threads', clientId: 'cli_9' })
  const a2 = activityFromRun(run0, { page: 'threads', assistId: 'threads.write', label: '스레드 글 쓰기', path: '/x?client=cli_2' })
  check('MK1 화면이 알려 준 업체(고객 사례 글)가 AI 한 일 꼬리표 · 없으면 주소의 업체', a1.clientId === 'cli_9' && a2.clientId === 'cli_2')
  const tp = normalizeThreadPost({ body: '글', clientId: 'cli_9' }, 'thr_1')
  const tp0 = normalizeThreadPost({ body: '글', clientId: 3 }, 'thr_2')
  const sp = normalizeShortPost({ script: '대본', clientId: 'cli_9' }, 'sht_1')
  check('MK2 저장한 스레드 글 · 릴스 대본에 업체 꼬리표(문자만) · 없으면 칸 없음', tp?.clientId === 'cli_9' && tp0 !== null && !('clientId' in tp0) && sp?.clientId === 'cli_9')
  const e = (id: string, at: string, extra: Partial<SentEntry> = {}): SentEntry => ({ id, at, clientId: 'cli_1', companyName: '한솔테크', title: '내일 2차 미팅 · 오후 2시', text: '대표님 안녕하세요. 내일 오후 2시 2차 미팅 장소는 본사 3층 회의실입니다.', kind: 'meet', ...extra })
  check('SL1 보낸 글 한 줄 — 모양이 틀리면 버림 · 글은 1,500자까지', sentOf(null) === null && sentOf({ id: 'a', at: 'b', text: '  ' }) === null && sentOf({ ...e('a', '2026-12-04'), text: 'x'.repeat(2000) })?.text.length === 1500)
  const merged = mergeSent([e('a', '2026-12-01T00:00:00Z'), e('b', '2026-12-02T00:00:00Z')], [e('a', '2026-12-01T00:00:00Z'), e('c', '2026-12-03T00:00:00Z')])
  check('SL2 합치기 — 같은 번호는 한 번 · 새것부터 · 줄 번호는 사람 · 달마다', merged.map((x) => x.id).join() === 'c,b,a' && sentRowId('ws', 'u', '2026-12-04T00:00:00Z') === 'obs_ws_u_2026-12')
  const list = [e('a', '2026-12-04T01:00:00Z'), e('b', '2026-12-03T01:00:00Z', { companyName: '다라식품', title: '서류 3가지 · 5일째', text: '대표님, 재무제표 3년치를 아직 못 받았어요. 올리기 주소로 보내 주세요.', clientId: 'cli_2' })]
  const h1 = searchSent('회의실', list)
  const h2 = searchSent('다라식품 재무제표', list)
  check("SL3 Ctrl K — 보낸 글 낱말로 찾음 · 업체 이름 + 낱말 함께 · 누르면 그 업체 · '보냄' 날짜 · 한 글자는 안 찾음", h1.length === 1 && h1[0].label.startsWith('한솔테크') && h1[0].path === '/ops/clients/cli_1' && h1[0].sublabel.includes('12/04 보냄') && h1[0].sublabel.includes('회의실') && h2.length === 1 && h2[0].path === '/ops/clients/cli_2' && searchSent('대', list).length === 0, { h1, h2 })
}

// 29. D-748 AI 비서가 고객 전체 · 영업 · 내 돈을 보고 답한다(물음이 가리킬 때만 · 그 화면 AI 도우미와 같은 묶음)
{
  const sc = (q: string, f = false) => overviewScopes(q, f).join(',')
  check(
    "OV1 물음 → 같이 볼 것 — '우리 고객 중' 고객 전체 · '이번 달 매출' 내 돈 · 업체를 물으면 '매출' 은 그 업체 것(내 돈 0) · '연구소 비용' 은 내 비용 아님 · 평소 물음 0",
    sc('우리 고객 중 정책자금 먼저 연락할 곳 3곳') === 'clients' && sc('이번 달 매출 얼마야?') === 'money' && sc('한솔테크 매출 52억이래', true) === '' && sc('연구소 설립 비용 얼마나 들어?') === '' &&
      sc('이번 달 비용 줄일 곳 있어?') === 'cost' && sc('영업 중인 곳 중에 계약 가능성 높은 데는?') === 'sales' && sc('어떤 고객들이 고용지원금 받을 수 있어?', true) === 'clients' && sc('오늘 뭐부터 할까?') === '' && sc('누구부터 연락할까?') === 'clients' && sc('누구부터 연락할까?', true) === '',
    ['우리 고객 중 정책자금 먼저 연락할 곳 3곳', '이번 달 매출 얼마야?', '이번 달 비용 줄일 곳 있어?', '영업 중인 곳 중에 계약 가능성 높은 데는?'].map((q) => sc(q)),
  )
  check(
    "OV2 매출 · 비용 칸 — 돈은 이번 달 · 6달 · 비용을 물으면 분류별 · 정기 결제 · 최근 비용까지 · 화면 한 줄",
    moneySectionsFor(['money'], '2026-12').join('|') === '이번 달(2026-12) 들어올 돈 · 들어온 돈|앞으로 6달(달마다)' && moneySectionsFor(['cost'], '2026-12').length === 4 &&
      overviewLabel({ clients: 23, sales: 8, money: true }) === '고객 전체 23곳 · 영업 8곳 · 이번 달 돈' && overviewLabel({}) === '',
  )
  const rows = Array.from({ length: 50 }, (_, k) => ({ 업체: `업체${k}`, 메모: ['가'.repeat(400)], 고민: '나'.repeat(200), 단계: '미팅' }))
  const slim = slimOverview([{ name: 'a', rows }, { name: 'b', rows: rows.slice(0, 5) }], 1200)
  check(
    "OV3 전체 자료는 짧게 — 메모 · 고민 빠짐 · 예산 안으로 많은 칸부터 줄임 · 빠진 수는 total(서버가 'n건 더 — 줄임')",
    !JSON.stringify(slim).includes('가가') && !JSON.stringify(slim).includes('나나') && JSON.stringify(slim).length < 1600 && slim[0].total === 50 && slim[0].rows.length < 50 && slim[1].rows.length >= 1 && rows[0].메모.length === 1,
    slim.map((x) => [x.rows.length, x.total]),
  )
  check('OV4 칸 자리 — 고정 칸 먼저 · 남은 자리를 앞에서부터(12칸)', JSON.stringify(fitSections(9, [['a', 'b'], ['c', 'd']])) === JSON.stringify([['a', 'b'], ['c']]) && JSON.stringify(fitSections(12, [['a']])) === JSON.stringify([[]]))
  const T = '2026-12-04'
  const mk = (id: string, name: string, extra: Record<string, unknown> = {}) =>
    normalizeClientOps({ id, workspaceId: 'w', companyName: name, representativeName: `${name.slice(0, 1)}대표`, contactPhone: '010-2222-3333', notes: '대표님이 아주 긴 메모를 남김 '.repeat(20), createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', ...extra } as never)
  const clients = [
    mk('o1', '한빛정밀', { fees: [{ id: 'f1', serviceKey: null, kind: 'success', label: '착수금', amount: 2_200_000, agentFee: 0, agentName: '', agentPaidAt: null, dueDate: '2026-12-10', receivedAt: null, note: '' }] }),
    mk('o2', '다라식품'),
    mk('o3', '선한바이오'),
  ]
  let moneyCalls = 0
  const loadMoney = async () => {
    moneyCalls++
    return { subscriptions: [], expenses: [], settings: DEFAULT_SETTINGS, incomes: [] }
  }
  const c1 = await buildTurnContext({ question: '우리 고객 중 어디부터 연락하면 좋을까?', attachments: [], prior: [], memories: [], clients, journal: [], clientId: '', today: T, loadMoney })
  const sec1 = c1.bundle.context.sections.find((x) => x.name.startsWith('고객 전체 · '))
  const flat1 = JSON.stringify(c1.bundle.context)
  check(
    "OV5 '우리 고객 중' → 고객 관리 화면과 같은 업체 목록(세 곳 · 업체 번호 c · 단계) · 긴 메모 · 대표 이름 · 전화 0 · 내 돈은 안 읽음 · 한 줄 '고객 전체 3곳'",
    !!sec1 && sec1.rows.length === 3 && sec1.rows.every((r) => /^c\d+$/.test(String(r.ref)) && !('메모' in r)) && !flat1.includes('아주 긴 메모') && !flat1.includes('한대표') && !flat1.includes('010-2222') && moneyCalls === 0 && c1.sent.overview?.clients === 3 && c1.bundle.ids[String(sec1.rows[0].ref)]?.startsWith('o'),
    { names: c1.bundle.context.sections.map((x) => x.name), ov: c1.sent.overview },
  )
  const c2 = await buildTurnContext({ question: '이번 달 매출 얼마나 들어와?', attachments: [], prior: [], memories: [], clients, journal: [], clientId: '', today: T, loadMoney })
  const n2 = c2.bundle.context.sections.map((x) => x.name)
  check(
    "OV6 '이번 달 매출' → 매출 · 비용 화면과 같은 묶음(이번 달 · 6달) · 돈 자료는 그때만 읽음 · 고객 목록은 안 실음",
    moneyCalls === 1 && n2.some((n) => n.startsWith('돈 · 이번 달(2026-12)')) && n2.includes('돈 · 앞으로 6달(달마다)') && !n2.some((n) => n.startsWith('고객 전체')) && c2.sent.overview?.money === true,
    n2,
  )
  const c3 = await buildTurnContext({ question: '한빛정밀 매출 얼마였지?', attachments: [], prior: [], memories: [], clients, journal: [], clientId: '', today: T, loadMoney })
  check("OV7 업체 하나를 물으면 예전 그대로 — 그 업체 묶음만 · 내 돈 · 고객 목록 0", moneyCalls === 1 && !c3.sent.overview && c3.sent.clients.length === 1 && !c3.bundle.context.sections.some((x) => x.name.startsWith('고객 전체') || x.name.startsWith('돈 ·')))
  const c4 = await buildTurnContext({ question: '이번 달 매출 얼마나 들어와?', attachments: [], prior: [], memories: [], clients, journal: [], clientId: '', today: T, loadMoney: async () => Promise.reject(new Error('끊김')) })
  check('OV8 돈 자료를 못 읽어도 답은 나감 — 그 칸만 빠짐', !c4.sent.overview && !c4.bundle.context.sections.some((x) => x.name.startsWith('돈 ·')))
  const prior: ChatMessage[] = Array.from({ length: 4 }, (_, k) => ({ id: `p${k}`, role: k % 2 ? 'assistant' : 'user', text: `앞선 말 ${k}`, at: '2026-12-04T00:00:00Z' }))
  const many = Array.from({ length: 120 }, (_, k) => mk(`m${k}`, `회사${k}`))
  const c5 = await buildTurnContext({ question: '우리 고객 전체 영업 상황이랑 이번 달 매출 같이 정리해 줘', attachments: [], prior, memories: [], clients: many, journal: [], clientId: '', today: T, loadMoney })
  const n5 = c5.bundle.context.sections.map((x) => x.name)
  const ovChars = c5.bundle.context.sections.filter((x) => /^(고객 전체|영업|돈) · /.test(x.name)).reduce((n, x) => n + JSON.stringify(x.rows).length, 0)
  check(
    "OV9 업체 120곳 · 셋 다 물어도 — 앞선 대화는 그대로 실리고 · 칸 12개 안 · 전체 자료 1만 8천 자 안(줄인 수는 total)",
    n5.includes('앞선 대화') && n5.length <= 12 && ovChars <= 18000 && (c5.bundle.context.sections.find((x) => x.name.startsWith('고객 전체'))?.total ?? 0) === 120,
    { n5, ovChars },
  )
}

// 30. D-748 날짜는 이 기기 날짜로 — 한국 오전 9시 전에 만든 대화 · 보낸 안내가 '어제 · 전날' 로 보이던 것
{
  const prevTz = process.env.TZ
  process.env.TZ = 'Asia/Seoul'
  const conv = (id: string, updatedAt: string): Conversation => ({ id, title: id, clientId: '', owner: 'u', createdAt: updatedAt, updatedAt, messages: [] })
  // a = 12월 5일 00:30(한국) · b = 12월 4일 23:30(한국)
  const g = groupByDay([conv('a', '2026-12-04T15:30:00Z'), conv('b', '2026-12-04T14:30:00Z')], '2026-12-05')
  check("TZ1 AI 비서 대화 목록 — 한국 0시 30분에 만든 대화는 '오늘' · 전날 밤 11시 30분은 '어제'", g.find((x) => x.label === '오늘')?.items[0]?.id === 'a' && g.find((x) => x.label === '어제')?.items[0]?.id === 'b', g.map((x) => [x.label, x.items.map((c) => c.id)]))
  const h = searchSent('회의실', [{ id: 's', at: '2026-12-04T15:30:00Z', clientId: 'c', companyName: '한솔', title: '약속', text: '회의실 안내드려요', kind: 'meet' }])
  check("TZ2 보낸 안내 찾기 — 한국 0시 30분에 보낸 것은 '12/05 보냄'", h[0]?.sublabel.startsWith('12/05 보냄') === true, h[0]?.sublabel)
  const wk = weekSection([{ id: 'j', entryDate: '2026-11-30', entryType: 'follow_up', content: '서류 확인', completed: true, completedAt: '2026-12-04T15:30:00Z' } as JournalEntry], [], '2026-12-05', '이번 주 한 일 정리해 줘')
  check("TZ3 주간 정리 — 한국 0시 30분에 끝낸 일은 그날(12-05) '끝냄'", wk?.rows[0]?.날짜 === '2026-12-05' && wk?.rows[0]?.상태 === '끝냄', wk?.rows)
  if (prevTz === undefined) delete process.env.TZ
  else process.env.TZ = prevTz
}

// ---------- D-883 붙인 파일을 서류함에 · 하지 않은 일을 했다고 말한 답 · 다시 묻기 전 말 · 말한 때 ----------
{
  const { vaultAsk, vaultTarget, claimsAction } = await import('../assistant/vault')
  const { attachFileOf, keepAttachFile, clearAttachFiles } = await import('../assistant/attachFiles')
  const { priorSection, messageOf } = await import('../assistant/model')
  const { chatFull } = await import('../../lib/chatTime')
  const yes = ['서류함에 넣어줘 해당회사', '서류함에 넣어 줘', '이 파일 한솔테크 서류함에 올려 줘', '해당 회사 서류함에 저장해 줘', '이거 업체 서류로 넣어 줘', '첨부한 서류 서류함으로 옮겨 줘', '이 서류 다움에너지 서류함에 보관해 줘']
  const no = ['서류함에 어떻게 넣어', '서류함에 넣었어?', '서류함에 넣어도 돼?', '서류함에 넣지 마', '서류 뭐 남았어', '이 서류 요약해 줘', '벤처기업확인서 갱신 언제야', '할 일에 넣어 줘', '']
  check("D-883 '서류함에 넣어 줘' 읽기 — 넣어 · 올려 · 저장 · 보관 · 옮겨 달라는 말만(묻는 말 · 하지 말라는 말 · 방법 · 다른 일은 아님)", yes.every(vaultAsk) && !no.some(vaultAsk), [...yes.filter((q) => !vaultAsk(q)), ...no.filter(vaultAsk)])
  const cs = [{ id: 'c1', companyName: '(주)하나정보통신' }, { id: 'c2', companyName: '한솔테크(주)' }, { id: 'c3', companyName: '다움에너지' }]
  const doc = '벤처기업확인서\n기업명 : 주식회사 하나정보통신\n확인유형 : 혁신성장유형\n유효기간 2026-12-10 ~ 2029-12-09'
  const t1 = vaultTarget('서류함에 넣어줘 해당회사', '', doc, cs)
  const t2 = vaultTarget('한솔테크 서류함에 넣어 줘', 'c3', doc, cs)
  const t3 = vaultTarget('서류함에 넣어 줘', 'c3', '회사 이름이 없는 글', cs)
  const t4 = vaultTarget('서류함에 넣어 줘', '', '거래처: 한솔테크 · 다움에너지 공동', cs)
  const t5 = vaultTarget('서류함에 넣어 줘', '', '주식회사 미등록상사 사업자등록증', cs)
  check(
    "D-883 어느 업체인가 — ① 말한 이름 ② 이 대화에 묶인 업체 ③ 서류 속 회사 이름(등록된 업체 딱 하나일 때) · 여럿이면 묻고 · 없으면 새 업체 등록으로(짐작해 넣지 않는다)",
    t1.clientId === 'c1' && t1.by === 'document' && t2.clientId === 'c2' && t2.by === 'said' && t3.clientId === 'c3' && t3.by === 'conversation' && t4.clientId === '' && t4.by === 'many' && t4.candidates.length === 2 && t5.clientId === '' && t5.by === 'none',
    [t1, t2, t3, t4, t5],
  )
  // 서류 글에서는 더 조심한다 — 이름 알맹이가 짧은 업체('벤처')와 별명은 서류 글에서 찾지 않는다(아무 서류에나 든 말)
  const t6 = vaultTarget('서류함에 넣어 줘', '', doc, [{ id: 's1', companyName: '(주)벤처' }, { id: 's2', companyName: '다움에너지' }], { 확인서: 's2' })
  const t7 = vaultTarget('확인서 서류함에 넣어 줘', '', doc, [{ id: 's2', companyName: '다움에너지' }], { 확인서: 's2' })
  check("D-883 서류 글 속 짧은 이름 · 별명으로는 업체를 정하지 않는다(말한 별명은 그대로 듣는다)", t6.clientId === '' && t6.by === 'none' && t7.clientId === 's2' && t7.by === 'said', [t6, t7])
  // 대화에 묶인 업체와 서류 속 회사가 다르면 조용히 넣지 않고 묻는다(둘을 후보로)
  const t8 = vaultTarget('서류함에 넣어 줘', 'c3', doc, cs)
  check('D-883 대화에 묶인 업체(다움에너지)와 서류 속 회사(하나정보통신)가 다르면 묻는다 — 후보 둘', t8.clientId === '' && t8.by === 'many' && t8.candidates.join() === 'c3,c1', t8)
  const claims = ['해당 파일을 하나정보통신 서류함으로 옮겼습니다.', '서류함에 저장했습니다. 확인해 보세요.', '업체 기록에 등록했습니다', '일정에 추가했어요', '고객에게 문자를 보냈습니다', '서류함으로 이동 완료했습니다']
  const fine = ['이 대화창에서 서류함에 직접 저장하거나 이동할 수는 없습니다.', '서류함에 넣으려면 파일을 붙이고 말씀해 주세요.', '벤처기업확인서는 3년마다 갱신합니다.', '서류함에 넣었는지 확인해 보세요.', '문자를 보내려면 보낼 안내 판을 여세요.']
  check("D-883 하지 않은 일을 했다고 말한 답 — '옮겼습니다 · 저장했습니다 · 등록했습니다 · 추가했어요 · 보냈습니다' 를 잡는다(못 한다 · 하는 법 · 일반 설명은 아님)", claims.every(claimsAction) && !fine.some(claimsAction), [...claims.filter((q) => !claimsAction(q)), ...fine.filter(claimsAction)])
  // ---------- D-884 파일을 붙이고 시키는 말 — 말끝만으로도 · 새 업체 등록 · 다른 곳 · 손봐 달라는 말은 대화로 ----------
  {
    const { fileAsk } = await import('../assistant/vault')
    const withFile = (q: string) => fileAsk(q, { hasFile: true }) ?? 'ai'
    const VAULT_SAYS = ['서류함에 넣어줘 해당회사', '올려줘', '이거 올려줘', '이 파일 올려줘', '업로드해줘', '서류함에 업로드해 줘', '하나정보통신 서류함으로 보내줘', '서류함으로 이동해줘', '서류함으로 옮겨줘', '이거 서류함에 넣어놔', '하나정보통신에 넣어줘', '한솔테크 서류에 추가해줘', '이 서류 한솔테크 거야 저장해줘', '이거 저장해줘', '서류 등록해줘', '이 회사 서류함에 넣어 줄래?', '이거 한솔테크 파일로 보관해줘', '해당 회사 서류함에 정리해줘', '위 파일 서류함으로', '서류함에 넣기', '서류함 저장', '이거 등록해줘', '넣어줘', '저장해 주세요', '서류함에 넣어 줄 수 있어?', '혹시 서류함에 좀 넣어 주실래요', '업로드 부탁해요']
    const NEW_SAYS = ['이 서류로 업체 등록해줘', '새 업체로 등록해줘', '이 회사 고객으로 등록해줘', '이 사업자등록증으로 신규 고객 등록해줘', '잠재고객으로 등록해줘', '이 명함 등록해줘', '이 회사 신규 등록해줘', '거래처로 등록해줘']
    const AI_SAYS = ['이 서류 뭐야', '요약해줘', '이거 유효기간 언제까지야', '서류함에 어떻게 넣어', '서류함에 넣어도 돼?', '서류함에 넣지 마', '이 서류 서류함에 있어?', '이 서류로 뭐 받을 수 있어', '이 계약서 검토해줘', '이거 정리해줘', '고객한테 보낼 문자 써줘', '이 녹취 정리해서 저장해줘', '이 파일 내용 기억해줘', '이 내용 일정에 넣어줘', '유튜브에 올려줘', '이 계약서 검토해서 수정본 올려줘', '이거 표에 넣어줘', '고객한테 보내줘', '이 회사에 보내줘', '메모에 저장해줘', '이 파일 서류함에 올렸어?', '서류함에 들어갔어?', '이 공고 지원사업에 등록해줘', '할 일에 추가해줘', '서류함에 넣어야 해?', '이거 안 올렸어']
    const bad = [...VAULT_SAYS.filter((q) => withFile(q) !== 'vault'), ...NEW_SAYS.filter((q) => withFile(q) !== 'new'), ...AI_SAYS.filter((q) => withFile(q) !== 'ai')]
    check(`D-884 파일을 붙인 말 ${VAULT_SAYS.length + NEW_SAYS.length + AI_SAYS.length}문장 — 서류함에 넣기(말끝만 '올려줘 · 업로드해줘' 도) · 새 업체 등록 · 그 밖은 대화로(다른 곳 · 손봐 달라는 말 · 묻는 말 · 하지 마)`, bad.length === 0, bad)
    // 파일이 없는 말은 '서류함' 을 분명히 말했을 때만 · 앞서 붙인 파일은 그 파일을 가리켜 말했을 때만
    const none = ['올려줘', '저장해줘', '등록해줘', '서류 올려줘', '새 업체로 등록해줘', '한솔테크에 넣어줘', '가격 올려줘'].filter((q) => fileAsk(q, {}) !== null)
    const earlier = { hasEarlier: true }
    check(
      "D-884 파일이 없으면 말끝만으로는 받지 않는다('올려줘 · 저장해줘 · 새 업체로 등록해줘' 는 다른 길) · 앞서 붙인 파일은 가리켜 말했을 때만('방금 올린 파일 올려줘' ✓ · '올려줘' ✗ · '새 업체로 등록해줘' ✗ · '이 서류로 업체 등록해줘' ✓)",
      none.length === 0 && fileAsk('서류함에 넣어 줘', {}) === 'vault' && fileAsk('방금 올린 파일 올려줘', earlier) === 'vault' && fileAsk('아까 붙인 거 저장해줘', earlier) === 'vault' && fileAsk('올려줘', earlier) === null && fileAsk('새 업체로 등록해줘', earlier) === null && fileAsk('이 서류로 업체 등록해줘', earlier) === 'new',
      none,
    )
    // 서류에서 읽은 회사(번호 · 이름이 맞은 등록 업체)가 글 속 이름 찾기보다 먼저 — 글에 이름이 없어도(번호로 맞음) 그 업체
    const t9 = vaultTarget('올려줘', '', '사업자등록증\n등록번호 123-45-67890', cs, {}, 'c2')
    const t10 = vaultTarget('다움에너지에 넣어줘', '', doc, cs, {}, 'c1')
    const t11 = vaultTarget('올려줘', 'c3', '글', cs, {}, 'c1')
    check('D-884 서류의 회사(번호로 맞은 업체)를 먼저 — 말한 이름이 있으면 그 이름이 먼저 · 대화에 묶인 업체와 다르면 묻는다', t9.clientId === 'c2' && t9.by === 'document' && t10.clientId === 'c3' && t10.by === 'said' && t11.by === 'many' && t11.candidates.join() === 'c3,c1', [t9, t10, t11])
    const { docCompanyFrom } = await import('../docTarget')
    const recs = [
      { id: 'r1', companyName: '하나아이씨티', businessNumber: '313-81-12508', archivedAt: null },
      { id: 'r2', companyName: '한솔테크(주)', businessNumber: '', archivedAt: null },
    ] as unknown as Parameters<typeof docCompanyFrom>[1]
    const byNo = await docCompanyFrom([{ fileName: '사업자등록증.pdf', text: '사업자등록증\n( 법인사업자 )\n등록번호 : 313-81-12508\n법인명(단체명) : 주식회사 하나정보통신\n대 표 자 : 홍길동\n개 업 연 월 일 : 2015 년 03 월 02 일' }], recs)
    const byName = await docCompanyFrom([{ fileName: '벤처기업확인서.pdf', text: '벤처기업확인서\n기업명 : 한솔테크(주)\n확인유형 : 벤처투자유형' }], recs)
    const noText = await docCompanyFrom([{ fileName: '사진.jpg', text: '' }], recs)
    check('D-884 붙인 서류의 회사 — 사업자등록번호가 맞으면 이름이 달라도 그 업체(오늘 대화창과 같은 함수) · 글이 없으면 없음', byNo?.clientId === 'r1' && noText === null, { byNo, byName, noText })
    // 등록 창 읽기가 회사 칸을 못 읽는 서류(인증서 · 증명서)도 — 글 속 번호 · 이름 전체로
    const { clientsInDocText, bizNosInText } = await import('../docTarget')
    const tax = await docCompanyFrom([{ fileName: '납세증명서.pdf', text: '납세증명서\n상호(법인명) : (주)우일\n사업자등록번호 : 313-81-12508\n유효기간 : 2026-12-31' }], recs)
    const lite = [{ id: 'a', companyName: '한솔테크(주)', businessNumber: '' }, { id: 'b', companyName: '(주)하나정보통신', businessNumber: '3138112508' }, { id: 'c', companyName: '벤처' }]
    const frag = clientsInDocText('거래처 한솔제지 · 한솔 그룹 안내', lite)
    const nameHit = clientsInDocText('기업명 : 주식회사 한솔테크 (대표 김대표)', lite)
    const noHit = clientsInDocText('벤처기업확인서 벤처투자유형 전화 02-345-6789 · 010-1234-5678', lite)
    const two = clientsInDocText('공급자 사업자등록번호 313-81-12508 / 공급받는자 한솔테크(주)', lite)
    check(
      "D-884 서류 글에서 업체 찾기 — 글 속 사업자등록번호(3-2-5 꼴 · '사업자등록번호 3138112508')가 먼저 · 이름은 전체가 그대로 있을 때만('한솔제지 · 한솔 그룹' 은 한솔테크가 아니다 · 두 글자 이름 '벤처' 는 안 본다 · 전화번호는 번호가 아니다)",
      tax?.clientId === 'r1' && byName?.clientId === 'r2' && frag.ids.length === 0 && nameHit.ids.join() === 'a' && nameHit.by === 'name' && noHit.ids.length === 0 && two.ids.join() === 'b' && two.by === 'bizNo' && bizNosInText('사업자번호: 3138112508 / 법인등록번호 110111-1234567 / 전화 031-123-4567').join() === '3138112508',
      { tax, byName, frag, nameHit, noHit, two },
    )
  }
  clearAttachFiles()
  const f = new File(['x'], '확인서.pdf', { type: 'application/pdf' })
  keepAttachFile('f_1', { file: f, text: '글' })
  for (let i = 0; i < 14; i++) keepAttachFile(`g_${i}`, { file: f, text: '' })
  check('D-883 원본 파일은 이 탭의 메모리에만 — 번호로 꺼내고 · 12개를 넘으면 오래된 것부터 버린다 · 없는 번호는 없음', attachFileOf('g_13')?.file === f && attachFileOf('f_1') === undefined && attachFileOf(undefined) === undefined && attachFileOf('nope') === undefined)
  const now = '2026-12-10T07:19:00.000Z'
  const m1 = messageOf({ id: 'u1', role: 'user', text: '서류함에 넣어줘', at: now, old: true, attachments: [{ name: 'a.pdf', chars: 3, text: '가나다', fid: 'f_9' }] }, now)
  const m2 = messageOf({ id: 'a1', role: 'assistant', text: '옮겼습니다', at: now, old: true, claim: true, answer: { headline: '옮겼습니다', items: [], next: [] } }, now)
  const m3 = messageOf({ id: 'u2', role: 'user', text: '다시 물음', at: now }, now)
  const prior = priorSection([m1!, m2!, m3!])
  check(
    "D-883 다시 묻기 전의 말(old)은 저장 · 다시 읽기에 남고(지우지 않는다) AI 에 앞선 대화로는 보내지 않는다 · 첨부의 원본 번호 · '했다고 말한 답' 표시도 남는다",
    m1?.old === true && m1.attachments?.[0]?.fid === 'f_9' && m2?.old === true && m2.claim === true && m3?.old === undefined && prior?.rows.length === 1 && JSON.stringify(prior.rows).includes('다시 물음') && !JSON.stringify(prior.rows).includes('옮겼습니다'),
    [m1, m2, prior],
  )
  const prevTz = process.env.TZ
  process.env.TZ = 'Asia/Seoul'
  const at = new Date('2026-12-10T07:19:00.000Z')
  check("D-883 말한 때 — '12월 10일 오후 4:19'(오늘 · 어제로 줄이지 않는다) · 올해가 아니면 해도", chatFull(at, new Date('2026-12-10T09:00:00Z')) === '12월 10일 오후 4:19' && chatFull('2025-03-02T00:05:00.000Z', new Date('2026-12-10T09:00:00Z')) === '2025년 3월 2일 오전 9:05' && chatFull('') === '', [chatFull(at, new Date('2026-12-10T09:00:00Z')), chatFull('2025-03-02T00:05:00.000Z', new Date('2026-12-10T09:00:00Z'))])
  if (prevTz === undefined) delete process.env.TZ
  else process.env.TZ = prevTz
}

// ---------- D-889 대표가 다시 겪은 말(2026-12-10 23:45) — "넣어줘" · "넣어달라니까 해당 업체 서류에. 왜 입력이 안되는거야" · "… 서류 올리기 창 열어 줘" ----------
{
  const { fileAsk } = await import('../assistant/vault')
  const E = { hasEarlier: true }
  const R = { hasEarlier: true, recent: true }
  const F = { hasFile: true }
  const N = {}
  const rows: [string, 'vault' | 'new' | null, object][] = [
    // 대표가 실제로 친 말
    ['넣어줘', 'vault', R],
    ['그래 넣어달라니까 해당 업체 서류에. 왜 입력이 안되는거야', 'vault', E],
    ['주식회사 하나정보통신 서류 올리기 창 열어 줘', 'vault', E],
    ['첨부한 확인서를 해당 업체 서류함에 저장해 줘', 'vault', E],
    ['주식회사 하나정보통신 서류함에 넣어 줘', 'vault', E],
    ['서류함에 넣어줘 해당회사', 'vault', F],
    ['첨부해줬었잖아', null, R],
    // 다그치는 말 · 말머리 · 뒤에 붙은 투덜
    ['넣어달라니까', 'vault', R],
    ['넣어 달라고 했잖아', 'vault', R],
    ['서류함에 넣어 달라고', 'vault', E],
    ['넣으라고', 'vault', R],
    ['넣으라니까 해당 회사 서류함에', 'vault', E],
    ['아니 서류함에 넣어 달라니까', 'vault', E],
    ['그러니까 넣어줘', 'vault', R],
    ['얼른 넣어줘', 'vault', R],
    ['다시 넣어줘', 'vault', R],
    ['해당 업체 서류에 넣어줘', 'vault', E],
    ['그 회사 서류로 넣어줘', 'vault', E],
    ['넣어줘 왜 안 돼', 'vault', R],
    ['서류함에 넣어줘. 왜 안 넣어져', 'vault', E],
    ['올려달라니까', 'vault', R],
    ['저장해달라고 했잖아', 'vault', R],
    ['하나정보통신 서류 올리기 열어줘', 'vault', N],
    ['서류 올리기 창 띄워 줘', 'vault', N],
    // 시킨 말이 아닌 것 — 앞 이야기가 파일이 아닌 '넣어줘' · 투덜대기만 한 말 · 다른 곳 · 묻는 말
    ['넣어줘', null, E],
    ['넣어줘', null, N],
    ['왜 입력이 안되는거야', null, R],
    ['왜 안 넣어져?', null, R],
    ['첨부해줬잖아. 왜 못 넣어', null, R],
    ['일정에 넣어줘', null, R],
    ['할 일로 넣어줘', null, R],
    ['기억에 넣어줘', null, R],
    ['요약해서 넣어줘', null, R],
    ['넣지 마', null, R],
    ['넣어도 돼?', null, R],
    ['서류 올리기는 어떻게 해', null, N],
    ['서류함에 넣었어?', null, E],
    ['이거 뭐야', null, R],
    ['고마워', null, R],
  ]
  const bad = rows.filter(([q, want, ctx]) => fileAsk(q, ctx as never) !== want).map(([q, want, ctx]) => `${q} ${JSON.stringify(ctx)} → ${fileAsk(q, ctx as never)} (기대 ${want})`)
  check(
    `D-889 대표가 다시 친 말 ${rows.length}문장 — '넣어줘'(앞 이야기가 그 파일일 때만) · 다그치는 말끝 · 뒤에 붙은 투덜 · '서류 올리기 창 열어 줘' 는 서류함으로 · 투덜대기만 한 말 · 다른 곳 · 묻는 말은 아님`,
    bad.length === 0,
    bad,
  )
}

// ---------- D-890 글을 못 읽은 파일도 붙여 둔다 — 서류함에는 넣을 수 있고 · AI 에는 '읽지 못했다' 한 줄만 간다 ----------
{
  const { keepableUnread } = await import('../assistant/attach')
  const { UNREAD_ATTACH_TEXT, attachmentSection, conversationOf: convOf } = await import('../assistant/model')
  const yes = [{ name: '거래내역.pdf', type: 'application/pdf' }, { name: 'IMG_1234.JPG', type: 'image/jpeg' }, { name: '사진', type: 'image/heic' }, { name: '명부.xlsx', type: '' }, { name: '계약서.hwp', type: '' }, { name: '스캔.tiff', type: '' }]
  const no = [{ name: '녹음.m4a', type: 'audio/mp4' }, { name: '묶음.zip', type: 'application/zip' }, { name: '설치.exe', type: '' }, { name: '메모.txt', type: 'text/plain' }]
  check('D-890 못 읽어도 붙여 둘 파일 — 서류 꼴(PDF · 사진 · 한글 · 엑셀)만 · 녹음 · 압축 · 실행 파일 · 글자 파일은 아님', yes.every(keepableUnread) && !no.some(keepableUnread))
  const sec = attachmentSection([{ name: '스캔.pdf', chars: 0, text: UNREAD_ATTACH_TEXT, fid: 'f_1', unread: true }], [])
  const row = (sec?.rows ?? [])[0] as { 이름?: string; 내용?: string } | undefined
  const conv = convOf({ title: 't', messages: [{ id: 'm1', role: 'user', text: '올려줘', at: '2026-12-11T00:00:00.000Z', attachments: [{ name: '스캔.pdf', chars: 0, text: UNREAD_ATTACH_TEXT, fid: 'f_1', unread: true }] }] }, { id: 'c1' }, '2026-12-11T00:00:00.000Z')
  const kept = conv?.messages[0]?.attachments?.[0]
  check(
    "D-890 못 읽은 첨부 — AI 에는 '읽지 못했다 · 내용은 알 수 없다' 한 줄만 · 저장 · 다시 읽기에 표시(unread)와 원본 번호가 남는다",
    row?.이름 === '스캔.pdf' && /읽지 못했어요/.test(row?.내용 ?? '') && /내용은 알 수 없어요/.test(row?.내용 ?? '') && kept?.unread === true && kept?.fid === 'f_1' && kept?.chars === 0,
    { row, kept },
  )
}

// ---------- D-893 붙인 서류를 어디로 — 오늘 대화창 · 오른쪽 AI 도우미가 같이 쓰는 한 함수(docPutOf) ----------
{
  const { docPutOf } = await import('../docPut')
  const { normalizeClientOps } = await import('../clientOpsService')
  const cl = [
    normalizeClientOps({ id: 'h1', companyName: '하나정보통신', businessNumber: '313-81-12508' }),
    normalizeClientOps({ id: 'd1', companyName: '다움에너지' }),
  ]
  const venture = [{ fileName: '벤처기업확인서_261210.pdf', text: '벤처기업확인서\n기업명: 주식회사 하나정보통신\n사업자등록번호: 313-81-12508\n유효기간: 2026-12-10 ~ 2029-12-09' }]
  const memo = [{ fileName: '회의메모.txt', text: '회의 메모\n다음 주에 다시 이야기하기로 함.' }]
  const two = [{ fileName: '묶음.txt', text: '하나정보통신 과 다움에너지 공동 사업 계획' }]
  const a = await docPutOf('vault', '서류함에 넣어줘 해당회사', '', venture, cl)
  const b = await docPutOf('vault', '올려줘', 'd1', memo, cl)
  const c = await docPutOf('vault', '올려줘', '', memo, cl)
  const d = await docPutOf('new', '이 서류로 업체 등록해줘', '', venture, cl)
  const e = await docPutOf('new', '새 업체로 등록해줘', '', memo, cl)
  const f = await docPutOf('vault', '서류함에 넣어줘', '', two, cl)
  const g = await docPutOf('vault', '다움에너지 서류함에 넣어줘', '', venture, cl)
  check(
    'D-893 갈 곳 — 서류 속 회사(번호)로 그 업체 · 보고 있는 업체 · 말한 이름이 먼저 · 회사를 못 읽으면 묻기(unknown) · 새로 등록해 달라는데 이미 있으면 exists · 새 업체는 new · 여럿이면 many',
    a.to === 'client' && a.clientId === 'h1' && b.to === 'client' && b.clientId === 'd1' && c.to === 'unknown' && d.to === 'exists' && d.clientId === 'h1' && e.to === 'new' && f.to === 'many' && g.to === 'client' && g.clientId === 'd1',
    { a, b, c, d, e, f, g },
  )
}

// ---------- D-897 AI 가 알아들은 '시킬 말' → 길잡이(규칙)가 읽어 본 것만 [바로 하기] · 읽기만 하는 한 장은 그 자리에서 ----------
{
  const { doSayOf, cleanDoSay, withoutDoSay } = await import('../assistant/doSay')
  const { splitAnswer } = await import('../assistant/model')
  const { planCommand } = await import('../command/router')
  const { fileAsk } = await import('../assistant/vault')
  const { normalizeClientOps } = await import('../clientOpsService')
  // 서버 지시문의 보기 — 길잡이가 실제로 읽는 문장만 적혀 있어야 한다
  const { ASSISTANT_DO_SAYS, ASSISTANT_INSTRUCTION } = (await import('../../../api/_ai/assists.js')) as { ASSISTANT_DO_SAYS: string[]; ASSISTANT_INSTRUCTION: string[] }
  const cl = [normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', contactPhone: '010-2345-6789' }), normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지' })]
  const ctx = { today: '2026-12-11', clients: cl, aliases: {} }
  const SCREEN = /^일정 열어 줘$/
  const unread = ASSISTANT_DO_SAYS.map((x) => x.replace(/○○/g, '한솔테크')).filter((x) => !planCommand(x, ctx) && !fileAsk(x, { hasFile: false, hasEarlier: true, recent: true }) && !SCREEN.test(x))
  check('D-897 서버 지시문의 [시킬 수 있는 말] 보기 — 하나하나 길잡이(또는 서류함 규칙 · 화면 찾기)가 읽는다', ASSISTANT_DO_SAYS.length >= 30 && unread.length === 0, unread)
  const inst = ASSISTANT_INSTRUCTION.join('\n')
  check('D-897 지시문 — tag "시키기" 한 문장 · 보기 목록 · 지우기 · 발송은 만들지 않는다 · 했다고 말하지 않는다는 줄은 그대로', /tag "시키기"/.test(inst) && inst.includes('[시킬 수 있는 말]') && /지우기 · 문자 · 메일 발송/.test(inst) && /절대 말하지 않는다/.test(inst))
  // 답 나누기 — 시킬 말은 항목 목록에 섞이지 않는다
  const sp = splitAnswer({ headline: '아래 [바로 하기] 를 누르면 돼요.', items: [{ title: '한솔테크 서류함 열어 줘', tag: '시키기' }, { title: '근거', detail: 'x', tag: '참고' }], next: ['한솔테크 서류함 열어 줘', '다른 업체도 볼래'] } as never)
  check('D-897 답 나누기 — tag "시키기" 는 dos 로(그 밖의 항목에 안 섞임)', sp.dos.length === 1 && sp.dos[0] === '한솔테크 서류함 열어 줘' && sp.others.length === 1)
  check('D-897 [바로 하기] 와 같은 말은 다음에 누를 말에서 뺀다', withoutDoSay(sp.next, '한솔테크 서류함 열어 줘.').join('|') === '다른 업체도 볼래' && withoutDoSay(sp.next, undefined).length === 2)
  check('D-897 시킬 말 다듬기 — 따옴표 · 말끝 기호 · 앞 꾸밈을 뗀 한 문장', cleanDoSay('“한솔테크 서류함 열어 줘.”') === '한솔테크 서류함 열어 줘' && cleanDoSay('바로 하기: 한솔테크 전화번호 뭐야\n둘째 줄') === '한솔테크 전화번호 뭐야')
  // 읽기만 하는 한 장 → 그 자리에서(auto) · 쓰는 일 · 화면 이동 → 한 번 누르게
  const read = doSayOf(['한솔테크 전화번호 뭐야'], '거기 대표 연락처 좀 알려줄래 아까 그 회사', ctx)
  const open = doSayOf(['한솔테크 서류함 열어 줘'], '그 회사 서류 넣어 둔 데 좀 보자', ctx)
  const write = doSayOf(['한솔테크 전화번호 010-1111-2222로 바꿔 줘'], '거기 번호 바뀌었대 010-1111-2222', ctx)
  const todo = doSayOf(['내일 3시 한솔테크 미팅 일정에 넣어 줘'], '내일 세 시에 거기랑 보기로 했어 잡아놔', ctx)
  check('D-897 읽기만 하는 한 장(업체 한 줄)은 그 자리에서 바로(auto)', !!read && read.auto === true && read.plan?.kind === 'client')
  check('D-897 화면을 옮기는 일 · 쓰는 일은 한 번 누르게(auto 아님)', !!open && open.auto === false && open.plan?.kind === 'open' && !!write && write.auto === false && write.plan?.kind === 'client-edit' && !!todo && todo.auto === false && todo.plan?.kind === 'todo')
  // 길잡이가 못 읽는 말 · 사람이 한 말 그대로 · 지우기 안내는 버린다
  check('D-897 길잡이가 못 읽는 말은 버린다(없는 일을 시키지 않는다)', doSayOf(['한솔테크 대표님께 축하 화환 주문해 줘'], '화환 보내고 싶은데', ctx) === null)
  check('D-897 사람이 한 말을 그대로 되돌려 준 것은 버린다(제자리 돌기 막기)', doSayOf(['한솔테크 전화번호 뭐야'], '한솔테크 전화번호 뭐야?', ctx) === null)
  check('D-897 지우라는 말은 [바로 하기] 로 내밀지 않는다', doSayOf(['한솔테크 삭제해 줘'], '거기 이제 안 하니까 없애', ctx) === null)
  // 붙인 파일이 있는 대화 — '○○ 서류함에 넣어 줘' 도 시킬 말(한 번 누르게) · 파일이 없으면 '넣어 줘' 만으로는 아님
  const put = doSayOf(['한솔테크 서류함에 넣어 줘'], '이거 거기다 좀 보관해놔', ctx, { hasFile: true })
  check("D-897 붙인 파일이 있는 대화 — '○○ 서류함에 넣어 줘' 는 한 번 누르게(서류함 규칙이 받는다)", !!put && put.auto === false && put.plan === null)
  check("D-897 파일이 없는 대화의 '넣어 줘' 는 서류함 말이 아니다", doSayOf(['넣어 줘'], '그거 넣어', ctx, { hasFile: false }) === null)
  // 화면 찾기 표로 여는 말
  check('D-897 화면을 여는 말은 화면 찾기 표가 읽을 때만', doSayOf(['일정 열어 줘'], '캘린더 좀', ctx, { opensScreen: (x) => x === '일정 열어 줘' })?.auto === false && doSayOf(['일정 열어 줘'], '캘린더 좀', ctx) === null)
  // 둘까지만 읽고 · 첫 번째가 안 읽히면 다음 것
  check('D-897 첫 문장이 안 읽히면 다음 문장(둘까지만)', doSayOf(['알 수 없는 말이에요', '서류 덜 받은 업체 어디야', '오늘 브리핑해 줘'], '서류 안 온 데가 어디더라', ctx)?.say === '서류 덜 받은 업체 어디야')
}

// ---------- D-901 여러 걸음 이어 하기 — 차례를 지킨다(앞쪽 읽기는 바로 · 첫 쓰는 일부터는 한 번씩) · 남은 걸음 세기 ----------
{
  const { doSaysOf, splitSteps, stepsLeft, withoutDoSay } = await import('../assistant/doSay')
  const { normalizeClientOps } = await import('../clientOpsService')
  const { confirmSay } = await import('../command/confirmSay')
  const { ASSISTANT_INSTRUCTION } = (await import('../../../api/_ai/assists.js')) as { ASSISTANT_INSTRUCTION: string[] }
  const cl = [normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', contactPhone: '010-2345-6789' }), normalizeClientOps({ id: 'cli_daum', companyName: '다움에너지' })]
  const ctx = { today: '2026-12-11', clients: cl, aliases: {} }
  const Q = '거기 서류 남은 거 보고 내일 세 시 미팅 잡고 내일 뭐 있는지도 봐줘'
  const three = doSaysOf(['한솔테크 서류 뭐 남았어', '“내일 3시 한솔테크 미팅 일정에 넣어 줘.”', '내일 일정 뭐 있어', '오늘 브리핑해 줘'], Q, ctx)
  check('D-901 시킬 말 셋까지 · 차례 그대로 · 따옴표 · 마침표 뗌(넷째는 읽지 않음)', three.map((x) => x.say).join(' | ') === '한솔테크 서류 뭐 남았어 | 내일 3시 한솔테크 미팅 일정에 넣어 줘 | 내일 일정 뭐 있어', three.map((x) => x.say))
  const parts = splitSteps(three)
  check('D-901 걸음 나누기 — 앞쪽의 읽기만 하는 걸음은 바로 · 첫 쓰는 일부터는 뒤의 읽기까지 한 번씩 누르게(넣은 뒤에 봐야 맞는 한 장)', parts.shown.map((x) => x.say).join('|') === '한솔테크 서류 뭐 남았어' && parts.taps.map((x) => x.say).join('|') === '내일 3시 한솔테크 미팅 일정에 넣어 줘|내일 일정 뭐 있어' && parts.taps[1].auto === true)
  const reads = splitSteps(doSaysOf(['한솔테크 서류 뭐 남았어', '한솔테크 전화번호 뭐야'], '거기 서류랑 번호', ctx))
  check('D-901 모두 읽기만 하는 걸음이면 모두 바로(누를 것 0)', reads.shown.length === 2 && reads.taps.length === 0)
  const mixed = doSaysOf(['한솔테크 대표님께 화환 주문해 줘', '한솔테크 서류 뭐 남았어', '한솔테크 서류 뭐 남았어.', '한솔테크 삭제해 줘'], '화환 보내고 서류도 봐줘', ctx)
  check('D-901 못 읽는 걸음 · 같은 말 · 지우라는 말은 버리고 나머지는 한다', mixed.length === 1 && mixed[0].say === '한솔테크 서류 뭐 남았어', mixed.map((x) => x.say))
  check('D-901 사람이 한 말 그대로인 걸음은 버린다', doSaysOf(['한솔테크 서류 뭐 남았어', '내일 일정 뭐 있어'], '한솔테크 서류 뭐 남았어?', ctx).map((x) => x.say).join('|') === '내일 일정 뭐 있어')
  // 남은 걸음 — 누른 걸음 · 그 뒤에 한 말로 센다
  const S = ['내일 3시 한솔테크 미팅 일정에 넣어 줘', '내일 일정 뭐 있어']
  const yes = (t: string) => confirmSay(t) !== null
  check('D-901 아직 아무것도 안 눌렀으면 둘 다 남음', stepsLeft(S, [], [], yes).length === 2)
  check('D-901 첫 걸음을 누르면(쓰는 일 — 대화에 말이 안 남는다) 둘째만 남음', stepsLeft(S, [0], [], yes).join('|') === '내일 일정 뭐 있어')
  check("D-901 한 번 누르는 판의 대답('응 · 아니')은 다른 말이 아니다 — 남은 걸음 그대로", stepsLeft(S, [0], ['응'], yes).join('|') === '내일 일정 뭐 있어' && stepsLeft(S, [0], ['아니'], yes).length === 1)
  check('D-901 둘째 걸음(읽기)을 눌러 그 말이 대화에 남으면 0', stepsLeft(S, [0], ['내일 일정 뭐 있어'], yes).length === 0 && stepsLeft(S, [0, 1], [], yes).length === 0)
  check('D-901 그 답 뒤에 다른 말을 했으면 남은 걸음 0(지난 단추를 남겨 두지 않는다)', stepsLeft(S, [0], ['한솔테크 매출 얼마야'], yes).length === 0 && stepsLeft(S, [], ['아 그건 됐고 다른 얘기'], yes).length === 0)
  check('D-901 걸음으로 내민 말은 다음에 누를 말에서 뺀다(여럿)', withoutDoSay(['내일 일정 뭐 있어', '다른 날로 잡아 줘', '한솔테크 서류 뭐 남았어'], ['', '한솔테크 서류 뭐 남았어', ...S]).join('|') === '다른 날로 잡아 줘')
  const inst = ASSISTANT_INSTRUCTION.join('\n')
  check('D-901 지시문 — 보통 하나 · 한꺼번에 여러 일을 시켰을 때만 차례대로 셋까지(한 항목에 한 문장)', /보통 한 답에 하나/.test(inst) && /한꺼번에 여러 일을 시켰을 때만/.test(inst) && /차례대로 셋까지/.test(inst))
}

// ---------- D-902 여러 걸음을 오늘 대화창에도 — 그 줄에 적어 두는 것 · 지시문은 오늘 대화창에만 ----------
{
  const store = await import('../homeAsk/homeAskStore')
  const assists = (await import('../../../api/_ai/assists.js')) as { ASSISTS?: unknown; default?: unknown } & Record<string, unknown>
  const src = (await import('node:fs')).readFileSync((await import('node:path')).join(process.cwd(), 'api/_ai/assists.js'), 'utf8')
  // 지시문 — 오늘 대화창(home.chat)에만 '여러 일은 셋까지' · 오른쪽 판(side.chat · 화면 직접 묻기)은 한 가지만 넘기므로 그대로
  const blockOf = (id: string) => {
    const a = src.indexOf(`['${id}'`)
    return a < 0 ? '' : src.slice(a, src.indexOf('\n  ]],', a))
  }
  check('D-902 지시문 — 오늘 대화창에만 여러 걸음 줄(오른쪽 판은 한 가지만 넘긴다)', /DO_SAY_MANY/.test(blockOf('home.chat')) && !/DO_SAY_MANY/.test(blockOf('side.chat')) && /할 차례대로 셋까지/.test(src) && typeof assists === 'object')
  // 창고 — 걸음을 그 줄에 적어 두고(다시 읽지 않게 doSay = '') · 누른 걸음은 한 번만 적는다
  const before = store.clearHomeTurns()
  store.restoreHomeTurns([{ id: 't1', q: '여러 가지 해 줘', at: '2026-12-11T05:00:00.000Z', status: 'ai', clientIds: [], answer: { headline: 'h', items: [], next: [] } } as never])
  store.markDoSteps('t1', ['한솔테크 전화번호 뭐야'], ['내일 3시 한솔테크 미팅 일정에 넣어 줘', '내일 일정 뭐 있어'])
  store.markDoStepDone('t1', 0)
  store.markDoStepDone('t1', 0)
  const kept = store.clearHomeTurns()[0] as { doSay?: string; doAuto?: boolean; doShown?: string[]; doSteps?: string[]; doDone?: number[] }
  store.restoreHomeTurns(before)
  check("D-902 창고 — 바로 보여 준 말 · 한 번씩 누를 말을 그 줄에 적고(doSay = '' 라 다시 읽지 않는다) · 누른 걸음은 한 번만 적힌다", kept.doSay === '' && kept.doAuto === undefined && kept.doShown?.join('|') === '한솔테크 전화번호 뭐야' && kept.doSteps?.length === 2 && JSON.stringify(kept.doDone) === '[0]', kept)
}

// ---------- D-899 받는 양 지키기 — '시킬 말' 을 넣으며 로그인 화면이 받는 스크립트가 31 → 63개로 늘었었다(qa:pilot D-590 이 잡음) ----------
{
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const code = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')
  const runtimeImports = (c: string) => [...c.matchAll(/^(?:import|export)\s+(?!type\b)[^'"]*from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1])
  const loose = runtimeImports(code('src/services/aiAssist/looseJson.ts'))
  const panel = runtimeImports(code('src/components/ai/AiAssistPanel.tsx'))
  const block = runtimeImports(code('src/components/assistant/AnswerBlock.tsx'))
  check(
    "D-899 가벼운 모듈은 가볍게 — 답을 너그럽게 읽는 곳(looseJson)은 AI 부르는 길(client)을 실행 시점에 들여오지 않고 · 오른쪽 AI 도우미 · 답 그리기는 길잡이를 끌어오는 doSay 대신 doSayText · 두 가벼운 모듈(dos · doSayText)은 들여오는 것 0",
    !loose.some((p) => /\/client$/.test(p)) && !panel.some((p) => /assistant\/doSay$/.test(p)) && !block.some((p) => /assistant\/doSay$/.test(p)) && panel.some((p) => /assistant\/doSayText$/.test(p)) && runtimeImports(code('src/services/aiAssist/dos.ts')).length === 0 && runtimeImports(code('src/services/assistant/doSayText.ts')).length === 0,
    { loose, panel: panel.filter((p) => /doSay/.test(p)), block: block.filter((p) => /doSay/.test(p)) },
  )
}

// ---------- D-1055 화면마다 처음 받는 양 지키기 — 열지도 않은 판 · 탭의 코드까지 받아 업체 화면이 압축해서 718KB 를 받고 있었다 ----------
{
  const { existsSync, readFileSync, statSync } = await import('node:fs')
  const { dirname, join, normalize } = await import('node:path')
  const root = join(process.cwd(), 'src')
  const fileOf = (from: string, spec: string): string | null => {
    if (!spec.startsWith('.')) return null
    const base = normalize(join(dirname(from), spec))
    return ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'].map((e) => base + e).find((p) => existsSync(p) && statSync(p).isFile()) ?? null
  }
  // 화면과 함께(static import) 받는 파일 전부 — 형만 들여오는 줄 · import() 는 빼고
  const withPage = (page: string): string[] => {
    const seen = new Set<string>([join(root, page)])
    const todo = [...seen]
    for (let f = todo.pop(); f; f = todo.pop()) {
      if (!/\.(tsx?|jsx?)$/.test(f)) continue
      for (const m of readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s+(type\s+)?([^;'"]*?)from\s+['"]([^'"]+)['"]/gm)) {
        const inner = /^\s*\{([^}]*)\}\s*$/.exec(m[2])
        if (m[1] || (inner && inner[1].split(',').every((x) => !x.trim() || x.trim().startsWith('type ')))) continue
        const to = fileOf(f, m[3])
        if (to && !seen.has(to)) {
          seen.add(to)
          todo.push(to)
        }
      }
    }
    return [...seen].map((f) => f.slice(root.length + 1))
  }
  // 말 읽는 길잡이 · 도우미 판 · 세금 계산기 · 크레탑 엔진 · 서류 분석 — 누르거나 열 때 받는다
  const HEAVY = ['components/ai/AiAssistPanel.tsx', 'services/homeAsk/todoCommand.ts', 'services/command/router.ts', 'services/taxCalc.ts', 'tools/cretop/engine/index.js', 'services/docAutoAnalyze.ts', 'services/clientInsights.ts']
  const pages = ['pages/TodayCommandCenterPage.tsx', 'pages/OperationsHubPage.tsx', 'pages/OperationsClientDetailPage.tsx', 'pages/sales/SalesBoardPage.tsx', 'pages/sales/MeetingPrepPage.tsx', 'pages/MoneyPage.tsx', 'pages/GrantsPage.tsx', 'pages/CustomerInboxPage.tsx', 'pages/AgentSettlementPage.tsx', 'pages/OpsCalendarPage.tsx']
  const found = pages.flatMap((p) => {
    const got = withPage(p)
    return HEAVY.filter((h) => got.includes(h)).map((h) => `${p} → ${h}`)
  })
  check('D-1055 자주 여는 화면 열 곳은 도우미 판 · 말 길잡이 · 계산기 · 크레탑 · 서류 분석 엔진을 화면과 함께 받지 않는다(누르거나 열 때)', found.length === 0, found)
  check('D-1055 살펴보는 법이 맞는지 — 업체 화면이 함께 받는 파일을 세고(100개 넘음) · 업체 기록 서비스는 들어 있다', withPage('pages/OperationsClientDetailPage.tsx').length > 100 && withPage('pages/OperationsClientDetailPage.tsx').includes('services/clientOpsService.ts'))
}

// ---------- D-899 [바로 하기] 를 오늘 대화창 · 오른쪽 AI 도우미에도 — 모든 계정(구독 고객 포함)에 열린 말만 · 답 항목에서 떼기 ----------
{
  const { doSayOf, handDoSay } = await import('../assistant/doSay')
  const { liftDos } = await import('../aiAssist/client')
  const { answerOf } = await import('../aiAssist/looseJson')
  const { planCommand } = await import('../command/router')
  const { normalizeClientOps } = await import('../clientOpsService')
  const { COMMON_DO_SAYS, ASSISTANT_DO_SAYS } = (await import('../../../api/_ai/assists.js')) as { COMMON_DO_SAYS: string[]; ASSISTANT_DO_SAYS: string[] }
  const cl = [normalizeClientOps({ id: 'cli_hansol', companyName: '한솔테크(주)', contactPhone: '010-2345-6789' })]
  const owner = { today: '2026-12-11', clients: cl, aliases: {} }
  const basic = { ...owner, basic: true }
  // 오늘 대화창 · 오른쪽 판의 보기 — 대표 계정 · 구독 고객 계정 길잡이가 모두 읽고, 고객에게 닫힌 화면으로 가지 않는다
  const said = COMMON_DO_SAYS.map((x) => x.replace(/○○/g, '한솔테크'))
  const closed = (x: string, c: typeof basic) => {
    const p = planCommand(x, c) as { kind: string; ask?: { kind?: string } } | null
    return !p || (p.kind === 'account' && p.ask?.kind === 'closed')
  }
  const badOwner = said.filter((x) => closed(x, owner as typeof basic))
  const badBasic = said.filter((x) => closed(x, basic))
  check('D-899 [시킬 수 있는 말](오늘 대화창 · 오른쪽 판) — 대표 · 구독 고객 길잡이가 하나하나 읽고 닫힌 화면으로 가지 않는다', COMMON_DO_SAYS.length >= 20 && badOwner.length === 0 && badBasic.length === 0, { badOwner, badBasic })
  check('D-899 그 보기는 AI 비서 보기의 부분이다(모듈 · 판정 · 설계서 · 지원사업 · 말하기 대본은 뺐다)', COMMON_DO_SAYS.every((x) => ASSISTANT_DO_SAYS.includes(x)) && !COMMON_DO_SAYS.some((x) => /제안|정책자금|청년|지원사업|대본/.test(x)))
  // 구독 고객 계정 — AI 가 닫힌 화면으로 가는 말을 내도 버린다
  check('D-899 구독 고객 계정: 닫힌 화면으로 가는 시킬 말은 버린다 · 열린 일은 그대로', doSayOf(['한솔테크 정책자금 열어 줘'], '거기 자금 되나 봐줘', basic, { noFiles: true }) === null && doSayOf(['한솔테크 전화번호 뭐야'], '거기 연락처 좀', basic, { noFiles: true })?.auto === true && !!doSayOf(['한솔테크 정책자금 열어 줘'], '거기 자금 화면 좀', owner, { noFiles: true }))
  const noFile = doSayOf(['한솔테크 서류 올리기 창 열어 줘'], '이거 거기다 넣어', owner, { noFiles: true, hasFile: true })
  const withFile = doSayOf(['한솔테크 서류 올리기 창 열어 줘'], '이거 거기다 넣어', owner, { hasFile: true })
  check("D-899 오늘 대화창 · 오른쪽 판은 붙인 파일을 넘기는 길로 읽지 않는다(그 업체 서류함을 여는 말로 — 올린 서류는 답 아래 단추가 한다) · AI 비서는 서류 올리기 창으로", noFile?.plan?.kind === 'open' && noFile.auto === false && !!withFile && withFile.plan === null, { noFile: noFile?.plan?.kind, withFile: withFile?.plan })
  // 답 항목에서 떼기 — 어느 화면이 그리든 '시킬 말' 이 항목으로 섞여 보이지 않는다
  const lifted = liftDos({ headline: 'h', items: [{ title: '근거', detail: 'x' }, { title: ' 한솔테크 서류함 열어 줘 ', tag: '시키기' }], next: ['n'] } as never) as { items: { title: string }[]; dos?: string[]; next?: string[] }
  check('D-899 답에서 tag "시키기" 항목을 떼어 dos 로(나머지 항목 · next 는 그대로 · 두 번 떼도 같음)', lifted.items.length === 1 && lifted.items[0].title === '근거' && lifted.dos?.join('|') === '한솔테크 서류함 열어 줘' && lifted.next?.length === 1 && liftDos(lifted as never) === (lifted as never))
  const loose = answerOf({ structured: null, raw: JSON.stringify({ headline: 'h', items: [{ title: '오늘 브리핑해 줘', tag: '시키기' }, { title: '근거', detail: 'y' }] }) } as never)
  check('D-899 서버 모양 검사에서 떨어져 너그럽게 읽은 답도 같은 곳에서 뗀다', loose?.items.length === 1 && loose.dos?.[0] === '오늘 브리핑해 줘')
  // 오른쪽 판 — 판이 넘길 수 있는 말만 · 물은 말 그대로 · 지우기 · 보내기는 아님
  const takes = (x: string) => !!planCommand(x, owner)
  check('D-899 오른쪽 판: 넘길 수 있는 첫 문장만 · 물은 말 그대로는 버림 · 지우기 · 보내기는 내밀지 않음', handDoSay(['모르는 말', '한솔테크 서류함 열어 줘'], '서류 좀 보자', takes) === '한솔테크 서류함 열어 줘' && handDoSay(['한솔테크 서류함 열어 줘'], '한솔테크 서류함 열어 줘!', takes) === '' && handDoSay(['한솔테크 삭제해 줘'], '거기 없애', () => true) === '' && handDoSay(['고객한테 문자 보내 줘'], '문자 좀', () => true) === '')
}

// D-915 '오늘 먼저' 에 맡긴 일 — 다 된 것이 있으면 '맡긴 일 n개 다 됐어요' · 없으면 '맡긴 일 n개 — 어디까지 왔나' · 누르면 길잡이가 받는 말 · 맡긴 일이 없으면 줄 0
{
  const now = new Date('2026-12-14T01:00:00Z')
  const base = { journal: [], activities: [], convs: [], today: '2026-12-14', now }
  const done = briefChips({ ...base, goals: { open: 2, done: 1 } })
  const open = briefChips({ ...base, goals: { open: 2, done: 0 } })
  const none = briefChips({ ...base, goals: { open: 0, done: 0 } })
  check("D-915 '오늘 먼저' 맡긴 일 줄 — 다 됨 1 · 남음 2 · 없으면 0 · 누르면 '맡긴 일 어떻게 돼 가'",
    done[0]?.key === 'goal' && done[0].label === '맡긴 일 1개 다 됐어요 — 보고 끝내기' && open[0]?.label === '맡긴 일 2개 — 어디까지 왔나' && none.length === 0 && GOAL_ASK === '맡긴 일 어떻게 돼 가' && (done[0] as { ask: string }).ask === GOAL_ASK)
}

console.log(`\nassistant: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
