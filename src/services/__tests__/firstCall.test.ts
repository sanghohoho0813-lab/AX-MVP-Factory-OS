/**
 * D-1014 · D-1015 상담 신청에 남긴 말 → 첫 통화 → 첫 미팅 — 남긴 말 읽기 · 부르는 말 한 곳 · 방문 약속도 '1차 미팅 예정' ·
 * 물어본 주제로 미팅 준비 · 말로 넣은 미팅을 업체의 다음 약속으로.
 */
import { HELLO_NEXT_ACTION, cameByLink, isFirstCall, leftWords, shortWords } from '../leftWords'
import { twinOf } from '../clientTwin'
import { customerWho } from '../customerWho'
import { askedCategories, askedTopics, topicsIn } from '../askedTopics'
import { apptName, isCallAppt, suggestsFirstMeeting } from '../apptKind'
import { apptFits, apptSaid } from '../command/apptCommand'
import { apptOfTodo, apptTextOf, withTodoAppt } from '../homeAsk/todoAppt'
import { talkNumbers } from '../homeAsk/homeTalk'
import { talkNext } from '../homeAsk/talkAppt'
import { recordRequestSent } from '../docRequests'
import { splitNextTime } from '../clientOpsNextAction'
import { undoAppt } from '../apptResult'
import { outboundNotices } from '../outbound'
import { buildDocumentRequestMessage } from '../clientOpsMessages'
import { uploadRequestText } from '../uploadLink'
import { EMPTY_INTAKE_FORM, INTAKE_NEXT_ACTION, introOf, messageMax, sentKind, type IntakeForm } from '../intakeLink'
import { ASK_BIZ, ASK_CALL, ASK_STAFF, ASK_TOPICS, cleanPicks, pickLine, pickTag, readPickTag, toggleTopic, type AskPicks } from '../../lib/askPicks'
import { recontactNow } from '../recontact'
import { gatherSummary, gatheredRecord } from '../clientGather'
import { analyzeTranscript, toEngineItem } from '../salesMeeting'
import { metDay, readMeeting, withMeetingRecord } from '../meetingMemo'
import { detectTheme } from '../salesEngine'
import { homeSuggestions } from '../homeAsk/homeAsk'
import { normalizeClientOps } from '../clientOpsService'
import { withSalesInfo } from '../salesPipeline'
import { scenarioAnswer, withScenarioAnswer } from '../scenarioAnswers'
import type { ClientOpsRecord } from '../../types/clientOps'
import { localDateOf, todayLocalDate } from '../../lib/appClock'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log(`PASS  ${name}`)
  } else {
    failed++
    console.log(`FAIL  ${name}${detail === undefined ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 900)}`)
  }
}

const TODAY = todayLocalDate()
const day = (n: number) => {
  const d = new Date(`${TODAY}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const AT = `${TODAY}T03:00:00.000Z`
const SAID = '직원 3명 더 뽑으려는데 지원금 상담 받고 싶어요'
/** 상담 신청 링크로 들어온 업체 — 서버 0027 이 넣는 모양 그대로 */
const applied = (id: string, extra: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({
    id,
    companyName: '새봄푸드',
    contactName: '강하람',
    contactPhone: '010-9000-1111',
    status: 'waiting',
    nextAction: HELLO_NEXT_ACTION,
    nextActionDueDate: TODAY,
    sales: { stage: 'lead', source: '상담 링크', concern: SAID, stageHistory: [{ stage: 'lead', at: AT }] },
    activity: [{ id: 'act_1', at: AT, kind: 'sales', text: '상담 신청 링크로 직접 신청 — 잠재고객 등록 · 상담 링크' }],
    ...extra,
  } as never)

/* 남긴 말 */
{
  const r = applied('c1')
  check('L1 서버가 적는 첫 할 일 글 = 앱이 아는 글', HELLO_NEXT_ACTION === INTAKE_NEXT_ACTION && isFirstCall(` ${HELLO_NEXT_ACTION} `) && ['첫 통화', '첫 통화 · 오후 3시', '상담 신청 — 연락드리기 · 오후 3시', '첫 연락'].every(isFirstCall) && !['첫 미팅', '첫 통화 뒤 자료 보내기', ''].some(isFirstCall))
  check("L2 링크로 온 분의 남긴 말 — '남긴 말' · 글 그대로", leftWords(r)?.label === '남긴 말' && leftWords(r)?.text === SAID, leftWords(r))
  const called = { ...r, nextAction: '첫 미팅 · 오후 2시' }
  check('L3 첫 연락이 끝난 뒤에도 계약 전까지 보인다', cameByLink(called) && leftWords(called)?.label === '남긴 말')
  check("L4 내가 고쳐 적은 것은 '대표 고민'", leftWords(withSalesInfo(r, { concern: '청년 채용 지원금' }, AT))?.label === '대표 고민')
  check("L5 직접 등록한 업체의 대표 고민 · 비었으면 없음 · 계약한 업체는 없음", leftWords(applied('c2', { nextAction: '', activity: [] }))?.label === '대표 고민' && leftWords(applied('c3', { sales: { stage: 'lead' } })) === null && leftWords({ ...r, status: 'active' }) === null)
  const long = shortWords(`${'가나다라 '.repeat(30)}`.trim(), 60)
  check('L6 긴 글은 낱말 끝에서 자르고 줄임표 · 짧으면 그대로', long.cut && long.short.endsWith('라…') && long.short.length <= 61 && !shortWords(SAID).cut, long)
  const [n] = outboundNotices([r], TODAY)
  check('L7 첫 인사 판에 남긴 말 — 고객에게 보내는 문구에는 0', n.kind === 'hello' && n.said?.text === SAID && n.said.label === '남긴 말' && outboundNotices([withSalesInfo(r, { concern: '까다로움' }, AT)], TODAY)[0].said?.label === '대표 고민' && !n.text.includes('지원금') && n.text.startsWith('안녕하세요, 강하람님.'), n)
  const old = normalizeClientOps({ id: 'old', companyName: '새봄푸드(주)', contactPhone: '+82 10-9000-1111', status: 'active' } as never)
  check('L8 같은 번호의 업체가 이미 있으면 알림 · 보관한 업체 · 번호 없음 · 다른 번호는 없음', outboundNotices([r, old], TODAY)[0].same?.id === 'old' && twinOf(r, [r, { ...old, archivedAt: AT }]) === null && twinOf({ ...r, id: 'x', companyName: '', contactPhone: '' }, [r, old]) === null && twinOf(applied('c9', { companyName: '다른회사', contactPhone: '010-1234-5678' }), [r, old]) === null)
}

/* 부르는 말 */
{
  const link = { slug: 'abcdefghijklmnopqrst', docs: [{ key: 'bizReg' as never, label: '사업자등록증' }], expiresAt: '' }
  const r = applied('c1')
  check("W1 링크로 신청한 분은 어디서나 '강하람님' — 첫 인사 · 서류 요청 · 올리기 링크", customerWho(r) === '강하람님' && buildDocumentRequestMessage(r, []).startsWith('안녕하세요, 강하람님') && uploadRequestText({ who: r, link: link as never }).startsWith('안녕하세요, 강하람님'), [customerWho(r), buildDocumentRequestMessage(r, []).slice(0, 40)])
  check("W2 대표 이름을 알면 '○○ 대표님'(담당자 이름에 대표님을 붙이지 않는다)", customerWho({ representativeName: '정민수', contactName: '김과장' }) === '정민수 대표님' && ['홍길동 대표', '홍길동 대표님', '홍길동 대표이사', '홍길동(공동대표)'].every((x) => customerWho({ representativeName: x }) === '홍길동 대표님') && customerWho({ representativeName: '정대표' }) === '정대표님' && buildDocumentRequestMessage(applied('c4', { representativeName: '박새봄', contactName: '김과장' }), []).includes('박새봄 대표님'))
  check("W3 직함이 붙은 담당자는 그대로 · 직함 칸 · 이미 '님' 을 붙여 적은 이름", customerWho({ contactName: '이과장' }) === '이과장님' && customerWho({ contactName: '김민수', contactTitle: '부장' }) === '김민수 부장님' && customerWho({ contactName: '김민수 이사님' }) === '김민수 이사님' && customerWho({ contactName: '김민수', contactTitle: '부장님' }) === '김민수 부장님')
  check("W4 등록 창 '대표자·담당자' 칸에 적은 이름은 '○○ 대표님' · 이름이 없으면 '대표님'", customerWho({ contactName: '한도윤' }) === '한도윤 대표님' && customerWho({}) === '대표님' && customerWho({ contactName: '  ' }) === '대표님')
}

{
  const who = (contactName: string, contactTitle = '') => customerWho({ contactName, contactTitle })
  check('W5 직급 · 부서 · 괄호 — 부서를 직함처럼 부르지 않는다', who('김과장(경리)') === '김과장님' && who('김계장') === '김계장님' && who('사모님') === '사모님' && who('대표자') === '대표님' && who('박지은', '경리') === '박지은님' && who('박지은', '재무팀') === '박지은님' && who('박지은', '총무 담당') === '박지은 총무 담당님', [who('박지은', '총무 담당')])
}

/* 약속 */
{
  const r = applied('c1')
  check("A1 상담 신청의 첫 할 일은 '첫 통화'(통화 약속) · 다른 글은 예전 그대로", apptName(HELLO_NEXT_ACTION) === '첫 통화' && isCallAppt(apptName(HELLO_NEXT_ACTION)) && apptName('중간 점검 방문 · 오후 2시') === '중간 점검 방문')
  check("A2 방문 · 첫 미팅 · 상담 · 1차 미팅 + 날짜 → '1차 미팅 예정' 으로 옮길지 묻는다", ['방문 · 오후 2시', '첫 미팅', '대면 상담', '1차 미팅'].every((t) => suggestsFirstMeeting(r, t, day(3))))
  check('A3 통화 · 2차 미팅 · 혼자 하는 일 · 날짜 없음 · 이미 옮긴 업체는 아니다', !suggestsFirstMeeting(r, '전화 상담', day(3)) && !suggestsFirstMeeting(r, '2차 미팅', day(3)) && !suggestsFirstMeeting(r, '제안서 보내기', day(3)) && !suggestsFirstMeeting(r, '미팅 준비', day(3)) && !suggestsFirstMeeting(r, '첫 미팅', '') && !suggestsFirstMeeting({ ...r, sales: { ...r.sales!, stage: 'm1done' } }, '방문', day(3)))
  const say = (t: string, c: ClientOpsRecord = r) => apptSaid(t, [c], {}, null, TODAY)
  check("A4 '새봄푸드 통화했어 · 연락드렸어 · 전화했어요' → 첫 통화 결과 창", say('새봄푸드 통화했어')?.open === 'done' && say('새봄푸드 연락드렸어')?.open === 'done' && say('새봄푸드 전화했어요')?.open === 'done' && apptFits('통화했어', HELLO_NEXT_ACTION))
  check("A5 '방문했어 · 연락해 줘 · 연락 안 했어 · 연락했는데 안 받으셔' 는 첫 통화를 닫지 않는다 · 다른 약속은 '연락했어' 로 안 닫힘", [say('새봄푸드 방문했어'), say('새봄푸드에 연락해 줘'), say('새봄푸드 연락 안 했어'), say('새봄푸드 연락했는데 안 받으셔')].every((x) => !x || x.open !== 'done') && say('새봄푸드 연락했어', { ...r, nextAction: '1차 미팅' }) === null)
  const tip = (kind?: 'meet' | 'first' | 'other') => homeSuggestions({ appointments: [{ clientId: 'c1', clientName: '새봄푸드', daysLeft: 0, kind }], freshDocs: [], recos: [], overdueMoney: 0, hasTodos: false, basic: true, noClients: false })[0]?.text ?? ''
  check("A6 오늘 대화창 — 첫 연락은 '첫 통화' · 만나는 약속만 '미팅'", tip('first') === '오늘 새봄푸드 첫 통화 — 무엇부터 여쭤볼까요?' && tip('meet').includes('미팅 — 무엇을 먼저 확인할까요?') && tip('other').includes('새봄푸드 약속 —') && tip() === tip('meet'), [tip('first'), tip('meet'), tip('other')])
}

{
  const r = applied('c1')
  check('A7 만남 낱말이 들어 있어도 만나는 약속이 아니면 단계를 묻지 않는다', ['상담 전화', '상담 통화', '방문 일정 통화', '미팅 취소 연락', '방문 일정 확인', '상담료 입금 확인', '제안서 검토', '상담 자료 검토', '회의록 공유', '세무사 미팅', '내부 회의', '첫 통화', HELLO_NEXT_ACTION].every((t) => !suggestsFirstMeeting(r, t, day(3))), ['상담 전화', '제안서 검토', '세무사 미팅'].filter((t) => suggestsFirstMeeting(r, t, day(3))))
  const say = (t: string, c: ClientOpsRecord = r) => apptSaid(t, [c], {}, null, TODAY)?.open ?? null
  check("A8 첫 연락에도 '상담했어 · 상담 취소됐어 · 상담 결과 남겨 줘' 가 이어진다", say('새봄푸드 상담했어') === 'done' && say('새봄푸드 상담 취소됐어') === 'canceled' && say('새봄푸드 상담 결과 남겨 줘') === '1', [say('새봄푸드 상담했어'), say('새봄푸드 상담 취소됐어'), say('새봄푸드 상담 결과 남겨 줘')])
  const at3 = { ...r, nextAction: '첫 통화 · 오전 0시', nextActionDueDate: TODAY }
  check('A9 날 · 시각을 옮긴 첫 통화도 같다 — 닫기 · 남긴 말 · 다음 약속으로', say('새봄푸드 통화했어', at3) === 'done' && say('새봄푸드 연락드렸어', at3) === 'done' && leftWords(at3)?.label === '남긴 말' && !!apptOfTodo({ content: '오후 2시 새봄푸드 첫 미팅', date: day(3), daily: false, kind: 'work', clientId: 'c1' }, at3, TODAY))
  check('A10 통화가 아닌 연락은 했다고 고르지 않은 채 창만 — 문자 · 그쪽이 먼저 · 바로 방문 · 다른 곳에 한 연락은 없음', say('새봄푸드 문자로 연락드렸어') === '1' && say('새봄푸드 부재중이라 문자로 연락드렸어') === '1' && say('새봄푸드 대표님이 먼저 연락했어') === '1' && say('새봄푸드 방문했어') === '1' && say('새봄푸드 건으로 은행에 연락했어') === null && say('새봄푸드 세무사한테 연락했어') === null, [say('새봄푸드 문자로 연락드렸어'), say('새봄푸드 대표님이 먼저 연락했어'), say('새봄푸드 방문했어'), say('새봄푸드 건으로 은행에 연락했어'), say('새봄푸드 세무사한테 연락했어')])
}

/* 물어본 주제 */
{
  const t = (x: string) => topicsIn(x).join()
  check('T7 싫다고 한 것 — 계획 · 생각 · 안 뽑고', t('직원 뽑을 계획은 없고 정책자금만 궁금합니다') === '정책자금' && t('직원은 안 뽑고 자금만') === '정책자금' && t('직원 늘릴 생각 없어요') === '' && t('가업승계는 관심 없고 직원 채용 지원금만요') === '고용지원금', [t('직원 뽑을 계획은 없고 정책자금만 궁금합니다'), t('직원은 안 뽑고 자금만'), t('직원 늘릴 생각 없어요')])
  check("T8 글자가 겹친 말 · 지원금 이름 · 더 받을 수 있는지", t('가지급금 때문에 불안하네요') === '가지급금' && t('미안하지만 정책자금 상담') === '정책자금' && t('제안하신 정책자금 궁금해요') === '정책자금' && t('가지급금 빼고 싶어요') === '가지급금' && t('청년일자리도약장려금 신청하고 싶어요') === '고용지원금' && t('고용촉진장려금 문의') === '고용지원금' && t('정책자금은 이미 받았고 추가로 더 받을 수 있는지') === '정책자금', [t('가지급금 빼고 싶어요'), t('정책자금은 이미 받았고 추가로 더 받을 수 있는지')])
  const theme = (concern: string) => detectTheme(toEngineItem(applied('c9', { sales: { stage: 'lead', concern } })))
  check('T9 거절한 주제로 미팅 질문을 고르지 않는다', theme('가업승계는 관심 없고 직원 채용 지원금만요') === 'employment' && theme('고용지원금 말고 정책자금') === 'general', [theme('가업승계는 관심 없고 직원 채용 지원금만요'), theme('고용지원금 말고 정책자금')])
}
{
  check('T1 글에서 주제 — 채용 · 지원금 · 자금 · 승계 · 연구소', topicsIn(SAID).join() === '고용지원금' && topicsIn('운전자금 대출이랑 아들한테 회사 물려주는 것도 궁금해요').join() === '정책자금,가업승계' && topicsIn('기업부설연구소 만들고 벤처 인증도 받고 싶습니다').join() === '연구소,벤처인증', [topicsIn(SAID), topicsIn('운전자금 대출이랑 아들한테 회사 물려주는 것도 궁금해요')])
  check("T2 싫다는 말 · 이미 한 것 · 뜻 없는 말은 주제가 아니다", topicsIn('대출은 필요 없고 직원 채용 지원금만요').join() === '고용지원금' && topicsIn('벤처는 이미 받았어요').length === 0 && topicsIn('상담 부탁드립니다').length === 0 && topicsIn('').length === 0, topicsIn('대출은 필요 없고 직원 채용 지원금만요'))
  const heard = withScenarioAnswer(applied('c5', { sales: { stage: 'lead' } }), 'hireYouth', 'yes', AT)
  check("T3 들은 사정도(있다고 답한 것만) · 두 곳에서 같으면 한 번", askedTopics(heard).join() === '고용지원금' && askedTopics(withScenarioAnswer(heard, 'loan', 'no', AT)).join() === '고용지원금' && askedTopics(withScenarioAnswer(applied('c1'), 'hireYouth', 'yes', AT)).join() === '고용지원금')
  const theme = (r: ClientOpsRecord) => detectTheme(toEngineItem(r))
  check('T4 미팅 준비 질문이 물어본 주제로 — 예전에는 전반 질문 · 관심사 칸은 그대로 빈 칸', theme(applied('c1')) === 'employment' && theme(heard) === 'employment' && (applied('c1').sales?.interests ?? []).length === 0, [theme(applied('c1')), theme(applied('c6', { sales: { stage: 'lead' } }))])
  check('T5 물어본 것이 없으면 예전 그대로', theme(applied('c6', { sales: { stage: 'lead' } })) === detectTheme({ ...toEngineItem(applied('c6', { sales: { stage: 'lead' } })), keywords: undefined }))
  check("T6 '오늘 꺼낼 항목' 분야 — 앞에 놓을 것", askedCategories(['고용지원금', '가지급금', '임원퇴직금']).join() === '고용·인력,자본·세무' && askedCategories([]).length === 0)
}

/* 말로 넣은 미팅 → 다음 약속 */
{
  const r = applied('c1')
  const item = (content: string, extra: object = {}) => ({ content, date: day(3), daily: false, kind: 'work' as const, clientId: 'c1', ...extra })
  check('N1 글 — 시각은 뒤로 · 업체 이름은 뺀다', apptTextOf('오후 2시 새봄푸드 첫 미팅', '새봄푸드') === '첫 미팅 · 오후 2시' && apptTextOf('오후 2시 반 한솔테크 2차 미팅', '한솔테크(주)') === '2차 미팅 · 오후 2시 반' && apptTextOf('한솔테크(주) 방문', '한솔테크(주)') === '방문' && apptTextOf('오후 3시~4시 새봄푸드에서 회의', '새봄푸드') === '회의 · 오후 3시', [apptTextOf('오후 2시 새봄푸드 첫 미팅', '새봄푸드'), apptTextOf('오후 2시 반 한솔테크 2차 미팅', '한솔테크(주)'), apptTextOf('한솔테크(주) 방문', '한솔테크(주)'), apptTextOf('오후 3시~4시 새봄푸드에서 회의', '새봄푸드')])
  check('N2 다음 약속이 비었거나 첫 연락이면 옮길 수 있다', apptOfTodo(item('오후 2시 새봄푸드 첫 미팅'), r, TODAY)?.text === '첫 미팅 · 오후 2시' && !!apptOfTodo(item('새봄푸드 방문'), { ...r, nextAction: '' }, TODAY))
  check('N3 이미 다음 약속이 있거나 · 만나는 일이 아니거나 · 반복 · 매일 · 지난 날 · 개인 일정 · 업체 없음 · 보관한 업체는 묻지 않는다', [
    apptOfTodo(item('새봄푸드 첫 미팅'), { ...r, nextAction: '2차 미팅' }, TODAY),
    apptOfTodo(item('새봄푸드 견적서 보내기'), r, TODAY),
    apptOfTodo(item('새봄푸드 미팅 준비'), r, TODAY),
    apptOfTodo(item('새봄푸드 미팅', { repeat: { every: 'week', count: 4 } }), r, TODAY),
    apptOfTodo(item('새봄푸드 미팅', { daily: true, date: '' }), r, TODAY),
    apptOfTodo(item('새봄푸드 미팅', { date: day(-1) }), r, TODAY),
    apptOfTodo(item('새봄푸드 미팅', { kind: 'personal' }), r, TODAY),
    apptOfTodo(item('새봄푸드 미팅', { clientId: null }), r, TODAY),
    apptOfTodo(item('새봄푸드 미팅'), { ...r, archivedAt: AT }, TODAY),
    apptOfTodo(item('새봄푸드 미팅'), undefined, TODAY),
  ].every((x) => x === null))
  const appt = apptOfTodo(item('오후 2시 새봄푸드 첫 미팅'), r, TODAY)!
  const moved = withTodoAppt(r, appt, AT)!
  check("N4 옮기면 다음 약속 + '1차 미팅 예정' · 그 사이 약속이 생겼으면 그대로", moved.nextAction === '첫 미팅 · 오후 2시' && moved.nextActionDueDate === day(3) && moved.sales?.stage === 'm1sched' && withTodoAppt({ ...r, nextAction: '1차 미팅' }, appt, AT) === null)
  const back = undoAppt({ ...moved, memo: '그 뒤 적은 메모' } as ClientOpsRecord, r, moved)
  check('N5 되돌리면 첫 연락 할 일 · 단계가 돌아오고 그 뒤 고친 칸은 남는다', back.nextAction === HELLO_NEXT_ACTION && back.nextActionDueDate === TODAY && back.sales?.stage === 'lead' && (back as { memo?: string }).memo === '그 뒤 적은 메모', [back.nextAction, back.sales?.stage])
  const meet = outboundNotices([{ ...moved, nextActionDueDate: day(1) }], TODAY)
  check('N6 옮긴 약속은 전날 안내 문구로 이어진다(상담 신청 첫 인사는 내려간다)', meet.length === 1 && meet[0].kind === 'meet' && meet[0].text.includes('오후 2시') && meet[0].text.includes('첫 미팅') && meet[0].text.startsWith('안녕하세요, 강하람님'), meet)
}

{
  const r = applied('c1')
  const text = (content: string, extra: object = {}) => apptOfTodo({ content, date: day(3), daily: false, kind: 'work', clientId: 'c1', ...extra }, r, TODAY)?.text ?? null
  check('N7 약속 글은 고객 안내 문구가 된다 — 사람 이름 · 걸리는 시간은 빼고 만남 이름만', text('오후 3시 새봄푸드 강하람 대표님과 미팅') === '미팅 · 오후 3시' && text('오후 3시 새봄푸드 미팅 1시간 동안') === '미팅 · 오후 3시' && text('새봄푸드 성수동 공장 방문') === '성수동 공장 방문', [text('오후 3시 새봄푸드 강하람 대표님과 미팅'), text('오후 3시 새봄푸드 미팅 1시간 동안'), text('새봄푸드 성수동 공장 방문')])
  check('N8 내 메모가 섞인 할 일 · 알려 달라고 한 할 일 · 통화 · 확인은 할 일로 둔다', [text('새봄푸드 방문 (퇴직금 보험 얘기 꺼내기)'), text('새봄푸드 방문해서 정책자금 제안하기'), text('새봄푸드에 가서 첫 미팅'), text('새봄푸드 상담 전화'), text('새봄푸드 방문 일정 확인'), text('오후 3시 새봄푸드 미팅', { remind: true })].every((x) => x === null), [text('새봄푸드 방문 (퇴직금 보험 얘기 꺼내기)'), text('새봄푸드에 가서 첫 미팅'), text('새봄푸드 상담 전화')])
}

/* D-1016 미팅 기록 칸 — 들은 말 읽기 */
{
  const memo = `직원 12명, 작년 매출 18억. 청년 2명 뽑을 계획. 정책자금은 작년에 받음. 재무제표랑 4대보험 명부 금요일까지 보내 주시기로. 다음 주 수요일 오전 10시에 2차 미팅`
  const r = applied('m1', { nextAction: '1차 미팅 · 오후 2시', nextActionDueDate: TODAY, sales: { stage: 'm1sched', concern: SAID, interests: [] } })
  const read = readMeeting(memo, r, 1, TODAY)
  check("M1 주제 — '4대보험 명부' 는 법인보험이 아니고 '청년 2명 뽑을' 은 고용지원금 · '공동인증서' 는 인증이 아니다", !read.analysis.issues.includes('법인보험') && read.analysis.issues.includes('고용지원금') && read.analysis.issues.includes('정책자금') && !analyzeTranscript('공동인증서 갱신해야 한대요').issues.includes('벤처/인증') && analyzeTranscript('법인보험 해약 고민').issues.includes('법인보험') && !analyzeTranscript('직원 명부 뽑아 준대').issues.includes('고용지원금'), read.analysis.issues)
  check('M2 보내 주시기로 한 서류 · 날', read.promised.map((d) => d.name).join() === '최근 재무제표,4대보험 가입자 명부' && read.promised.every((d) => d.due > TODAY), read.promised)
  check('M3 부탁할 자료에서 보내 주시기로 한 것은 뺀다', !read.asks.some((d) => d.includes('재무제표')) && read.asks.includes('주주명부'), read.asks)
  check('M4 다음 약속 · 숫자', read.next?.from === 'said' && read.next.text === '2차 미팅 · 오전 10시' && read.next.date > TODAY && read.words.some((w) => w.includes('12명')) && read.words.some((w) => w.includes('18억')), [read.next, read.words])
  const kept = (text: string, n: number) => readMeeting('가지급금 정리에 관심 있음', { ...r, nextAction: text, nextActionDueDate: day(n) }, 1, TODAY).next
  check('M5 이미 잡아 둔 다음 약속은 그대로(혼자 하는 일도 덮지 않는다) — 지금 적는 그 차수 · 지난 약속은 아니다', kept('2차 미팅 · 오전 10시', 5)?.text === '2차 미팅 · 오전 10시' && kept('방문 · 오후 2시', 5)?.from === 'kept' && kept('1차 미팅', 5) === null && kept('제안서 보내기', 5)?.from === 'kept' && kept('2차 미팅', -1) === null)
  const ctx = { today: TODAY, at: AT, nowMin: 24 * 60 }
  const input = { round: 1 as const, roundNo: 1, text: memo, asks: [] as string[], heard: true, docs: true, interests: { base: [] as string[], picked: ['고용지원금'] }, next: { text: read.next!.text, date: read.next!.date }, move: true }
  const { next, promised } = withMeetingRecord(r, input, ctx)
  check('M6 한 번에 — 미팅 기록 · 1차 미팅 완료 · 다음 약속 · 직원 수 · 요청한 서류', next.sales?.meetings?.length === 1 && next.sales.stage === 'm1done' && next.nextAction === '2차 미팅 · 오전 10시' && next.employeeCount === '12명' && promised.length === 2 && (next.docRequests ?? []).flatMap((d) => d.items).length === 2, { stage: next.sales?.stage, na: next.nextAction, emp: next.employeeCount, promised, req: next.docRequests })
  check("M7 '받기로 한 자료' 에는 말한 것과 켠 것만", next.sales?.meetings?.[0].nextDocs.join() === '최근 재무제표,4대보험 가입자 명부' && withMeetingRecord(r, { ...input, docs: false, asks: ['정관'] }, ctx).next.sales?.meetings?.[0].nextDocs.join() === '정관')
  check('M8 끈 것은 적지 않는다', (() => { const x = withMeetingRecord(r, { ...input, heard: false, docs: false, move: false }, ctx).next; return x.employeeCount === r.employeeCount && (x.docRequests ?? []).length === 0 && x.sales?.stage === 'm1sched' })())
  const plain = readMeeting('가지급금 정리는 관심 있는데 비용이 부담된다', r, 1, TODAY)
  check('M9 서류 · 약속 말이 없으면 예전 그대로 — 흔히 부탁하는 자료 · 다음 약속은 부르는 쪽', plain.promised.length === 0 && plain.asks.length >= 4 && plain.next === null, plain.asks)
  const closed = withMeetingRecord(r, { ...input, text: '잘 만남', next: { text: '', date: '' } }, ctx).next
  check('M10 다음 약속을 비우면 방금 그 미팅만 비운다', closed.nextAction === '' && withMeetingRecord({ ...r, nextAction: '2차 미팅', nextActionDueDate: day(5) }, { ...input, text: '잘 만남', next: { text: '', date: '' } }, ctx).next.nextAction === '2차 미팅')
}

/* D-1016 두 번째 독립 검토에서 찾은 것 */
{
  const T = '2026-12-29' // 화요일
  const nx = (t: string) => { const n = talkNext(t, T); return n ? `${n.date} ${n.text}` : null }
  check('R1 남의 약속 · 지난 일은 다음 약속이 아니다', ['지난 화요일에 방문했어', '화요일에 방문했고 직원 12명', '은행 방문은 수요일이래', '화요일에 보증재단 방문한대', '경쟁사 미팅이 내일 있대', '다음 주 화요일에 직원 면담한대', '12월 3일에 방문했어', '목요일 2시에 만났어'].every((t) => nx(t) === null), ['지난 화요일에 방문했어', '은행 방문은 수요일이래', '다음 주 화요일에 직원 면담한대'].map(nx))
  check('R1b 남의 약속이 섞여도 우리 약속은 읽는다', nx('화요일에 세무사 미팅 있대. 2차 미팅은 목요일 2시') === '2026-12-31 2차 미팅 · 2시' && nx('거래처 미팅이 화요일이라 목요일 3시에 2차 미팅') === '2026-12-31 2차 미팅 · 3시' && nx('목요일에 세무사님도 같이 뵙기로 했어') === '2026-12-31 미팅' && nx('어제 통화에서 목요일에 방문하기로 했어') === '2026-12-31 방문', [nx('거래처 미팅이 화요일이라 목요일 3시에 2차 미팅'), nx('목요일에 세무사님도 같이 뵙기로 했어')])
  check("R1c '화요일은 어렵고 목요일 3시' 는 목요일 — 앞 마디의 만남 · 주를 잇는다", nx('다음 주 화요일은 어렵고 목요일 3시에 2차 미팅') === '2027-01-07 2차 미팅 · 3시' && nx('2차 미팅은 다음 주 화요일은 안 되고 목요일 3시로 하재') === '2027-01-07 2차 미팅 · 3시' && nx('화요일 2시에 2차 미팅하기로 했다가 목요일 3시로 바꿨어') === '2026-12-31 2차 미팅 · 3시' && nx('화요일이 안 되면 목요일에 방문하기로') === null && nx('대표님이 목요일에 병원 가셔서 금요일 2시에 만나기로') === '2027-01-01 미팅 · 2시', nx('2차 미팅은 다음 주 화요일은 안 되고 목요일 3시로 하재'))
  check('R1d 차수를 말한 미팅이 뒤에 말한 통화보다 먼저 · 연락 준다는 말은 통화', nx('2차 미팅은 다음 주 수요일 10시. 그 전에 금요일에 통화하기로') === '2027-01-06 2차 미팅 · 10시' && nx('다음 주 화요일에 또 연락 준대') === '2027-01-05 통화')

  const nums = (t: string) => talkNumbers(t, 2026).map((n) => `${n.key}=${n.display}`).join()
  check('R5 남의 회사 · 늘고 준 만큼 · 직원 일부는 우리 회사 숫자가 아니다', ['경쟁사는 직원 80명이래', '거래처 매출이 100억이래', '아는 대표님이 매출 200억 하신대', '매출이 5억 늘었대', '배우자 직원 1명 등재돼 있대', '직원 3명이 퇴사했대', '청년 직원 3명 있대', '직원이 1명 줄었대'].every((t) => nums(t) === ''), ['경쟁사는 직원 80명이래', '매출이 5억 늘었대', '배우자 직원 1명 등재돼 있대'].map(nums))
  check("R5c '…이요 · …이고요' 로 끝난 답도 읽는다", nums('매출 12억이요') === 'revenue=12억원' && nums('직원 14명이요') === 'employeeCount=14명' && nums('매출은 한 12억이고요 직원은 5명이요') === 'revenue=12억원,employeeCount=5명' && nums('매출이 12억이구요') === 'revenue=12억원', [nums('매출 12억이요'), nums('직원 14명이요'), nums('매출은 한 12억이고요 직원은 5명이요')])
  check('R5d 되묻는 말 · 뒤에 다른 이야기가 붙은 말은 안 읽는다', ['직원 3명이요?', '직원 2명이요 뽑을 사람은', '매출 3억 대출이요', '직원 5명이요 퇴사했어요'].every((t) => nums(t) === ''), ['직원 3명이요?', '직원 2명이요 뽑을 사람은', '직원 5명이요 퇴사했어요'].map(nums))
  check('R5b 지금 숫자는 그대로 읽는다', nums('거래처 3곳에서 매출 35억이래') === 'revenue=35억원' && nums('매출이 30억에서 35억으로 늘었대') === 'revenue=35억원' && nums('직원 12명 중 3명이 청년') === 'employeeCount=12명' && nums('직원이 15명에서 12명으로 줄었대') === 'employeeCount=12명' && nums('배우자 직원 1명 포함해서 직원 12명') === 'employeeCount=12명' && nums('직원은 총 9명입니다') === 'employeeCount=9명', [nums('매출이 30억에서 35억으로 늘었대'), nums('배우자 직원 1명 포함해서 직원 12명')])

  const had = applied('r5', { employeeCount: '12명', factMeta: { employeeCount: { source: 'payrollRoster', status: 'entered', asOf: '', confirmedAt: '', updatedAt: AT } }, nextAction: '1차 미팅', nextActionDueDate: TODAY, sales: { stage: 'm1sched', interests: [] } })
  const rd = readMeeting('직원 32명이래. 가지급금 있대', had, 1, TODAY)
  const ctx = { today: TODAY, at: AT, nowMin: 24 * 60 }
  const inp = { round: 1 as const, roundNo: 1, text: '직원 32명이래. 가지급금 있대', asks: [] as string[], heard: true, docs: true, next: null, move: true }
  check('R5c 명부에서 읽은 값과 다른 숫자는 따로 묻는다 — 켜야 바뀐다', rd.replaces.join() === '직원 수 12명 → 32명' && !rd.words.some((w) => w.includes('32명')) && withMeetingRecord(had, inp, ctx).next.employeeCount === '12명' && withMeetingRecord(had, { ...inp, replace: true }, ctx).next.employeeCount === '32명' && scenarioAnswer(withMeetingRecord(had, inp, ctx).next, 'loan') === 'yes', [rd.replaces, rd.words])
  const byHand = { ...had, factMeta: {} }
  const rh = readMeeting('직원 32명이래', byHand, 1, TODAY)
  check('R5d 손으로 적은 값은 앞뒤를 보여 주며 적는다', rh.replaces.length === 0 && rh.words.join() === '직원 수 12명 → 32명' && withMeetingRecord(byHand, inp, ctx).next.employeeCount === '32명', [rh.replaces, rh.words])

  const topicsOf = (t: string) => analyzeTranscript(t).issues.join()
  check('R6 사람을 뽑는다는 말만 고용 이야기 — 안 뽑는대 · 서류를 뽑아 왔대 · 경력증명서', !['직원은 안 뽑는대', '직원이 재무제표 뽑아 왔대', '경력증명서 필요하대', '고용승계 문제 있대', '채용 계획 없대', '손해보험 들어 있대', '휴대폰 인증이 안 된대'].some((t) => /고용지원금|법인보험|벤처|승계/.test(topicsOf(t))) && topicsOf('직원 두 명 뽑는대').includes('고용지원금'), ['직원은 안 뽑는대', '직원이 재무제표 뽑아 왔대', '경력증명서 필요하대', '고용승계 문제 있대', '채용 계획 없대', '손해보험 들어 있대', '휴대폰 인증이 안 된대'].map(topicsOf))
}
{
  const r = applied('r7', { nextAction: '1차 미팅 · 오후 2시', nextActionDueDate: TODAY, sales: { stage: 'm1sched', interests: ['가지급금', '정관정비'] } })
  const ctx = { today: TODAY, at: AT, nowMin: 24 * 60 }
  const base = { round: 1 as const, roundNo: 1, asks: [] as string[], heard: true, docs: true, move: true }
  // 잡아 둔 약속
  const booked = { ...r, nextAction: '2차 미팅 · 오전 10시', nextActionDueDate: day(6) }
  const said = readMeeting(`${Number(day(3).slice(5, 7))}월 ${Number(day(3).slice(8))}일에 통화하기로`, booked, 1, TODAY)
  check('R1e 잡아 둔 약속이 있고 차수 없이 들은 약속이면 곁에 — 덮지 않는다', said.next?.from === 'kept' && said.alt?.date === day(3) && said.alt.text === '통화', [said.next, said.alt])
  const today2 = readMeeting('잘 만남', { ...r, nextAction: '본사 방문 · 오후 5시', nextActionDueDate: TODAY }, 1, TODAY, 14 * 60)
  check('R2 오늘 아직 시각 전인 약속도 그대로', today2.next?.from === 'kept' && readMeeting('잘 만남', { ...r, nextAction: '본사 방문 · 오후 5시', nextActionDueDate: TODAY }, 1, TODAY, 18 * 60).next === null)
  check('R8 잡아 둔 약속은 저장하는 순간의 약속 그대로 · 관심사는 켠 것 · 끈 것만', (() => {
    const fresh = { ...r, nextAction: '2차 미팅 · 오후 4시', nextActionDueDate: day(7), sales: { ...r.sales!, interests: ['가지급금', '정관정비', '연구소'] } }
    const x = withMeetingRecord(fresh, { ...base, text: '잘 만남', next: null, interests: { base: ['가지급금', '정관정비'], picked: ['가지급금', '정책자금'] } }, ctx).next
    return x.nextAction === '2차 미팅 · 오후 4시' && x.nextActionDueDate === day(7) && x.sales?.interests.join() === '가지급금,연구소,정책자금'
  })())
  // 다시 누른 저장
  const memo = '재무제표 금요일까지 보내 주시기로'
  const one = withMeetingRecord(r, { ...base, text: memo, next: { text: '2차 미팅', date: day(5) } }, ctx)
  const two = withMeetingRecord(one.next, { ...base, text: memo, asks: ['정관'], next: { text: '2차 미팅 · 오후 3시', date: day(6) } }, { ...ctx, at: `${TODAY}T03:01:00.000Z` })
  check('R9 답을 못 받고 고쳐서 다시 눌러도 — 미팅 기록 · 활동 · 요청한 서류는 한 벌 · 고친 약속은 적힌다', two.next.sales?.meetings?.length === 1 && two.next.nextActionDueDate === day(6) && (two.next.docRequests ?? []).length === 1 && two.promised.join() === '최근 재무제표' && two.next.activity.filter((a) => a.text.startsWith('1차 미팅 기록')).length === 1 && two.next.sales.meetings[0].nextDocs.includes('정관'), [two.promised, two.next.activity.map((a) => a.text)])
  // 이미 부탁한 서류
  const asked = { ...one.next, sales: { ...one.next.sales!, meetings: [] }, docRequests: one.next.docRequests!.map((q) => ({ ...q, resentAt: TODAY })) }
  const later = `${Number(day(10).slice(5, 7))}월 ${Number(day(10).slice(8))}일`
  const again = readMeeting(`재무제표는 ${later}까지 보내 주신대`, asked, 2, TODAY)
  const kept = withMeetingRecord(asked, { ...base, round: 2, roundNo: 2, text: `재무제표는 ${later}까지 보내 주신대`, next: null }, ctx).next
  check('R7 이미 부탁한 서류는 또 부탁하지 않고 — 새로 말한 날만 그 요청에(다시 부탁한 날보다 새 약속이 먼저)', again.promised.length === 0 && again.dated[0]?.due === day(10) && !again.asks.some((d) => d.includes('재무제표')) && kept.docRequests?.length === 1 && kept.docRequests[0].dueOn === day(10) && !kept.docRequests[0].resentAt, [again.promised, again.dated, again.asks, kept.docRequests])
  // 어제 미팅을 오늘 적는다
  const y = { ...r, nextAction: '1차 미팅 · 오후 2시', nextActionDueDate: day(-1) }
  const ym = withMeetingRecord(y, { ...base, text: memo, met: metDay(y, 1, TODAY), next: { text: '', date: '' } }, ctx).next
  check('R21 어제 약속한 미팅을 오늘 적으면 만난 날은 어제 — 기록 · 요청한 서류', metDay(y, 1, TODAY) === day(-1) && metDay(booked, 1, TODAY) === TODAY && localDateOf(ym.sales!.meetings![0].at) === day(-1) && ym.docRequests?.[0].sentAt === day(-1) && ym.nextAction === '', [ym.sales?.meetings?.[0].at, ym.docRequests?.[0].sentAt])
}
{
  const r = applied('c1', { representativeName: '강하람' })
  const text = (content: string) => apptOfTodo({ content, date: day(3), daily: false, kind: 'work', clientId: 'c1' }, r, TODAY)?.text ?? null
  check('R3 그 업체 사람 이름만 뗀다 — 남의 약속 · 모르는 이름은 할 일로 둔다', text('새봄푸드 강하람 대표님과 미팅') === '미팅' && text('새봄푸드 강하람 대표 첫 미팅') === '첫 미팅' && ['새봄푸드 세무사 대표님과 미팅', '새봄푸드 기보 방문', '새봄푸드 거래처 미팅', '새봄푸드 박철수 이사 미팅', '새봄푸드 변호사님과 상담'].every((t) => text(t) === null), ['새봄푸드 강하람 대표님과 미팅', '새봄푸드 기보 방문', '새봄푸드 박철수 이사 미팅'].map(text))
  check("R4 '김동 미팅' 은 장소가 아니다 — '성수동에서 · 3층 사무실 · 강남역 카페' 는 장소", ['새봄푸드 김동 미팅', '새봄푸드 이호 방문'].every((t) => text(t) === null) && text('새봄푸드 성수동에서 미팅') === '성수동에서 미팅' && text('새봄푸드 3층 사무실 방문') === '3층 사무실 방문' && text('새봄푸드 강남역 카페 미팅') === '강남역 카페 미팅', ['새봄푸드 김동 미팅', '새봄푸드 성수동에서 미팅', '새봄푸드 3층 사무실 방문', '새봄푸드 강남역 카페 미팅'].map(text))
  const t = (x: string) => topicsIn(x).join()
  check("R10 거절이 아닌 '안 · 없' — 안 해 주던데 · 안 받아 봤는데 · 필요 없는 서류 · 없어서", t('은행에서 대출을 안 해 줘요') === '정책자금' && t('정책자금은 안 받아 봤어요') === '정책자금' && t('사람이 없어서 직원 채용 지원금 문의') === '고용지원금' && t('이미 있는 대출 갈아타기') === '정책자금', [t('은행에서 대출을 안 해 줘요'), t('정책자금은 안 받아 봤어요'), t('이미 있는 대출 갈아타기')])
  check('R11 글자가 겹친 말 — 정관장 · 고용승계 · 하자보증서 · 매출 늘리기 / 운영자금 · 자금이 급 · 사람을 못 구', t('정관장 대리점 합니다') === '' && t('고용승계 문의') === '' && t('하자보증서 발급') === '' && t('직원들이 매출을 늘리고 싶어 해요') === '' && t('운영자금이 부족해요') === '정책자금' && t('자금이 급합니다') === '정책자금' && t('사람을 못 구해서 힘들어요') === '고용지원금' && t('직원 두 명 늘리려고요') === '고용지원금' && t('직원 지원금 되나요') === '고용지원금', ['정관장 대리점 합니다', '고용승계 문의', '하자보증서 발급', '직원들이 매출을 늘리고 싶어 해요', '운영자금이 부족해요', '자금이 급합니다', '사람을 못 구해서 힘들어요', '직원 두 명 늘리려고요'].map(t))
  const who = (representativeName: string, contactName = '', contactTitle = '') => customerWho({ representativeName, contactName, contactTitle })
  check('R13 대표 칸 — 앞에 붙은 직함 · 여러 분 · 다른 직함 · 모름', who('대표이사 홍길동') === '홍길동 대표님' && who('각자대표 홍길동') === '홍길동 대표님' && who('홍길동 외 1명') === '홍길동 대표님' && who('홍길동, 김철수') === '홍길동 대표님' && who('홍길동 부사장') === '홍길동 부사장님' && who('홍길동 이사장') === '홍길동 이사장님' && who('-') === '대표님' && who('미상', '박지은 과장') === '박지은 과장님', ['대표이사 홍길동', '홍길동 부사장', '홍길동 이사장', '-'].map((x) => who(x)))
  check('R14 담당자 칸 — 세무사 · 부서만 · ○○씨 · 영업담당', who('', '김세무 세무사') === '김세무 세무사님' && who('', '재무팀') === '재무팀 담당자님' && who('', '경리') === '경리 담당자님' && who('', '김민수씨') === '김민수님' && who('', '영업담당') === '영업 담당자님' && who('', '김은실') === '김은실 대표님', [who('', '재무팀'), who('', '김민수씨'), who('', '영업담당'), who('', '김은실')])
  const say = (x: string) => apptSaid(x, [{ id: 'c1', name: '새봄푸드', companyName: '새봄푸드', nextAction: HELLO_NEXT_ACTION, nextActionDueDate: TODAY } as never], {}, null, TODAY)?.open ?? null
  check('R15 다른 곳과 한 통화로 첫 통화를 닫지 않는다', say('새봄푸드 세무사랑 통화했어') === null && say('새봄푸드 거래처랑 통화했어') === null && say('새봄푸드 대표님이랑 통화했어') === 'done', [say('새봄푸드 세무사랑 통화했어'), say('새봄푸드 대표님이랑 통화했어')])
  check('R20 새벽 · 밤 시각도 시각으로', splitNextTime('첫 통화 · 밤 9시').time === '밤 9시' && splitNextTime('방문 · 새벽 6시 반').base === '방문')
}
{
  const m = outboundNotices([applied('r4c', { nextAction: '클로징 미팅 · 오후 3시', nextActionDueDate: day(1) })], TODAY)[0]
  check("R4c 고객 안내에는 '클로징' 이라고 쓰지 않는다 — 우리 화면 이름은 그대로", m.title.includes('클로징 미팅') && !m.text.includes('클로징') && m.text.includes('오후 3시 미팅 일정'), m)
  // R12 [보냈어요] — 이미 기다리는 서류는 새 요청 · 새 할 일을 만들지 않는다
  let cur = applied('r12')
  const todos: string[] = []
  let broken = false
  const send = (labels: string[], id: string) =>
    recordRequestSent({
      title: '서류 요청', text: labels.map((l, i) => `${i + 1}. ${l}`).join('\n'), today: TODAY, due: day(3), nowIso: AT, newId: id, dedupe: true,
      current: () => cur,
      commit: async (next) => { if (broken) return false; cur = next; return true },
      createTodo: async (content) => { todos.push(content); return { id: `t${todos.length}` } },
    })
  await send(['주주명부', '정관'], 'q1')
  const some = await send(['주주명부', '급여대장'], 'q2')
  const all = await send(['정관'], 'q3')
  check('R12 일부만 새 것이면 새 것만 새 요청 · 모두 기다리는 것이면 다시 부탁한 날만', cur.docRequests?.length === 2 && cur.docRequests.find((q) => q.id === 'q2')?.items.map((i) => i.label).join() === '급여대장' && cur.docRequests.find((q) => q.id === 'q1')?.resentAt === TODAY && todos.length === 2 && typeof some === 'string' && typeof all === 'string' && all.includes('다시 보낸 날'), [cur.docRequests, todos])
  broken = true
  const fail = await send(['임대차계약서'], 'q4')
  broken = false
  const ok = await send(['임대차계약서'], 'q4')
  check('R17 업체 기록이 저장 안 되면 할 일도 만들지 않는다 — 다시 누르면 한 줄', fail === false && typeof ok === 'string' && todos.filter((x) => x.includes('임대차')).length === 1 && cur.docRequests?.[0].todoId === `t${todos.length}`, [fail, todos])
}

/* D-1116 상담 신청에서 눌러서 답한 것 */
{
  const all: AskPicks = { topics: ['사업 자금 · 대출', '직원 채용 지원금'], biz: '법인', staff: '직원 5~9명', call: '오후' }
  const form = (o: Partial<IntakeForm>): IntakeForm => ({ ...EMPTY_INTAKE_FORM, ...o })
  const sent = (o: Partial<IntakeForm>) => { const f = form(o); return `${introOf(f)}${f.message.trim()}`.trim() }
  const came = (concern: string, extra: Record<string, unknown> = {}) => applied('p1', { sales: { stage: 'lead', source: '상담 링크', concern, stageHistory: [] }, ...extra })
  const every: AskPicks[] = ASK_TOPICS.flatMap((t) => ['', ...ASK_BIZ].flatMap((biz) => (biz && biz !== '창업 준비 중' ? ['', ...ASK_STAFF] : ['']).flatMap((staff) => ['', ...ASK_CALL].map((call) => ({ topics: [t], biz, staff, call })))))
  check(`K1 누른 답 → 한 줄 → 다시 읽기 — 모든 조합 ${every.length}가지가 그대로`, every.every((p) => { const r = readPickTag(`${pickTag(p)}안녕하세요`); return r.text === '안녕하세요' && JSON.stringify(r.picks) === JSON.stringify(p) }))
  const full = pickTag({ topics: ASK_TOPICS.slice(0, 5), biz: '개인사업자', staff: '직원 10~29명', call: '문자 먼저' })
  check('K2 가장 길어도 적을 자리가 넉넉하다(서버는 500자에서 자른다) · 안 누르면 예전 그대로 500자', messageMax(form({ picks: { topics: ASK_TOPICS.slice(0, 5), biz: '개인사업자', staff: '직원 10~29명', call: '문자 먼저' } })) >= 380 && messageMax(form({})) === 500 && full.length < 120, full)
  const r = came(sent({ picks: all, message: SAID }))
  check('K3 업체 기록 — 남긴 말에는 표시가 없고 누른 답은 따로 · 다시 읽어도 그대로', r.sales?.concern === SAID && JSON.stringify(r.sales?.asked) === JSON.stringify(all) && JSON.stringify(normalizeClientOps(JSON.parse(JSON.stringify(r))).sales?.asked) === JSON.stringify(all), r.sales)
  const both = came(sent({ picks: all, message: '(소개받았어요) 연락 주세요', by: 'k7qm2pa' }))
  const again = normalizeClientOps(JSON.parse(JSON.stringify(came(sent({ picks: all, message: '(소개받았어요) 연락 주세요' })))))
  check("K4 소개 주소와 같이 — 소개는 소개로 · '(소개' 로 시작하게 적은 글은 몇 번을 읽어도 잘리지 않는다", both.sales?.source === '소개' && both.sales.referCode === 'k7qm2pa' && !!both.sales.asked && again.sales?.source === '상담 링크' && again.sales.concern.replace('\u200b', '') === '(소개받았어요) 연락 주세요', [both.sales, again.sales])
  const own = came('(눌러 주신 답: 우리 회사 이야기) 대출이 궁금해요')
  check('K5 아는 답이 아닌 것이 섞인 괄호 글은 그분이 적은 말 그대로', own.sales?.concern === '(눌러 주신 답: 우리 회사 이야기) 대출이 궁금해요' && !own.sales.asked)
  check("K6 '잘 모르겠어요' 는 혼자 · 창업 준비 중이면 직원 수는 없던 것 · 모르는 값은 버림", JSON.stringify(toggleTopic(['세금'], '잘 모르겠어요')) === '["잘 모르겠어요"]' && JSON.stringify(toggleTopic(['잘 모르겠어요'], '세금')) === '["세금"]' && cleanPicks({ topics: ['세금'], biz: '창업 준비 중', staff: '직원 5~9명' })?.staff === '' && cleanPicks({ topics: ['대통령'], biz: 1, call: null }) === null)
  const said = leftWords(r)
  check('K7 전화하기 전에 — 누른 것 한 줄 · 남긴 말은 그대로', said?.text === SAID && said.picked === '사업 자금 · 대출, 직원 채용 지원금 / 법인 · 직원 5~9명 / 전화는 오후', said)
  const only = came(sent({ picks: { ...all, topics: ['세금'] } }))
  check('K8 글을 안 적었어도 보인다 · 아무것도 없으면 없음', leftWords(only)?.picked === pickLine({ ...all, topics: ['세금'] }) && leftWords(only)?.text === '' && leftWords(came('')) === null)
  const [n] = outboundNotices([r], TODAY, '김은혜')
  check("K9 첫 인사 — 고른 이야기를 준비하겠다고 · 편한 때에 드리겠다고 · 줄 제목에 '전화는 오후' · 되는지 · 금액은 없음", /고르신 '사업 자금 · 대출', '직원 채용 지원금' 이야기를 준비해서 연락드리겠습니다/.test(n.text) && /전화는 오후가 편하다고 하셔서 그때 드리겠습니다/.test(n.text) && !/통화 편하신 시간을 알려/.test(n.text) && n.title.endsWith(' · 전화는 오후') && !/만\s?원|받으실 수|가능/.test(n.text), n.text)
  const text = (p: Partial<AskPicks>) => outboundNotices([came(sent({ picks: { topics: [], biz: '', staff: '', call: '', ...p } }))], TODAY)[0].text
  check("K10 '문자 먼저' 는 전화하겠다고 하지 않는다 · '잘 모르겠어요' 는 무엇이 맞는지부터 · 점심때 · 저녁", /문자가 편하다고 하셔서/.test(text({ call: '문자 먼저' })) && !/전화/.test(text({ call: '문자 먼저' })) && /무엇이 맞는지부터 함께 살펴보겠습니다/.test(text({ topics: ['잘 모르겠어요'] })) && /점심때가 편하다고/.test(text({ call: '점심때' })) && /저녁이 편하다고/.test(text({ call: '저녁' })))
  const [plain] = outboundNotices([applied('c1')], TODAY)
  check('K11 누르지 않은 신청의 첫 인사는 예전 그대로(전화 부탁)', /통화 편하신 시간을 알려 주시면 그때 연락드리겠습니다/.test(plain.text) && !/고르신/.test(plain.text) && !plain.title.includes('전화는'))
  check('K12 미팅 준비 — 고른 주제가 앞 질문으로 · 지원사업 · 특허는 이름 그대로(벤처인증이라고 짐작하지 않는다)', ['정책자금', '고용지원금'].every((t) => askedTopics(r).includes(t)) && askedTopics(only).join() === '절세' && askedTopics(came(sent({ picks: { ...all, topics: ['인증 · 특허', '정부 지원사업'] } }))).join() === '정부 지원사업,인증 · 특허' && askedCategories(askedTopics(r)).includes('자금조달') && toEngineItem(r).keywords?.includes('정책자금') === true)
  check('K13 직원 수 칸 · 회사 형태 칸에 옮겨 적지 않는다(몇 명쯤이라고 고른 것)', !r.employeeCount && !(r as { businessType?: string }).businessType, [r.employeeCount])
  const quiet = came(sent({ picks: all }), { nextAction: '', nextActionDueDate: '', createdAt: `${day(-40)}T03:00:00.000Z`, activity: [{ id: 'a1', at: `${day(-40)}T03:00:00.000Z`, kind: 'sales', text: '상담 신청 링크로 직접 신청 — 잠재고객 등록 · 상담 링크' }] })
  const re = recontactNow(quiet, TODAY, '김은혜', undefined, false)
  check('K14 다시 연락할 때도 그때 고른 말 그대로(정책자금이라고 말씀하신 것이 아니다)', !!re && /사업 자금 · 대출 이야기로 상담 신청해 주신/.test(re.text) && !/정책자금/.test(re.text) && /통화 괜찮으실까요/.test(re.text), re?.text)
  const quietOf = (p: Partial<AskPicks>) => recontactNow(came(sent({ picks: { topics: [], biz: '', staff: '', call: '', ...p } }), { nextAction: '', nextActionDueDate: '', createdAt: `${day(-40)}T03:00:00.000Z`, activity: quiet.activity }), TODAY, '김은혜', undefined, false)?.text ?? ''
  check("K14-1 '문자 먼저' 를 고른 분께는 다시 연락할 때도 통화를 청하지 않는다 · 세금 이야기는 글에 꺼내지 않는다", !/통화/.test(quietOf({ call: '문자 먼저' })) && /답장 주세요/.test(quietOf({ call: '문자 먼저' })) && !/세금|절세/.test(quietOf({ topics: ['세금'] })), [quietOf({ call: '문자 먼저' }), quietOf({ topics: ['세금'] })])
  const mail = outboundNotices([came(sent({ picks: { ...all } }), { contactPhone: '', contactEmail: 'a@b.kr' })], TODAY)[0]
  check('K14-2 번호를 안 남긴 분께 전화드리겠다고 하지 않는다', !/전화|통화/.test(mail.text) && !/전화는/.test(mail.title) && /답장 주세요/.test(mail.text), [mail.title, mail.text])
  const TAG = (p: Partial<AskPicks>) => pickTag({ topics: [], biz: '', staff: '', call: '', ...p })
  const re1 = came(`${TAG(all)}${SAID} · 1/3 다시 보낸 글: ${TAG({ topics: ['세금'], call: '저녁' })}내일도 괜찮아요`)
  const re2 = came(`${SAID} · 1/3 다시 보낸 글: ${TAG({ call: '저녁' })}`)
  const re3 = came(`${TAG({ call: '저녁' })} · 1/3 다시 보낸 글: ${TAG({ biz: '개인사업자', staff: '직원 1~4명' })}`)
  check('K14-3 다시 신청하며 또 누르면 칸마다 합친다(안 누른 칸은 앞의 것) · 답만 다시 보낸 빈 꼬리는 글에 남지 않는다',
    JSON.stringify(re1.sales?.asked) === JSON.stringify({ topics: ['사업 자금 · 대출', '직원 채용 지원금', '세금'], biz: '법인', staff: '직원 5~9명', call: '저녁' }) && re1.sales?.concern === `${SAID} · 1/3 다시 보낸 글: 내일도 괜찮아요` && re2.sales?.concern === SAID && re2.sales.asked?.call === '저녁' && re3.sales?.concern === '' && re3.sales.asked?.biz === '개인사업자' && re3.sales.asked.call === '저녁',
    [re1.sales, re2.sales, re3.sales])
  const later = normalizeClientOps(JSON.parse(JSON.stringify({ ...re1, sales: { ...re1.sales, concern: `${re1.sales?.concern} · 1/4 다시 보낸 글: ${TAG({ biz: '개인사업자' })}` } })) as never)
  check('K14-4 이미 읽어 둔 답 위에 또 실려 와도 합친다 — 회사 형태를 바꾸면 앞서 고른 직원 수는 물러난다', later.sales?.asked?.biz === '개인사업자' && later.sales.asked.staff === '' && later.sales.asked.topics.length === 3 && !later.sales.concern.includes('눌러 주신'), later.sales)
  const old = normalizeClientOps({ id: 'old', companyName: '새봄푸드', contactPhone: '010-9000-1111', status: 'waiting', sales: { stage: 'lead', source: '지인', concern: '', stageHistory: [] } } as never)
  check('K15 두 기록을 하나로 모아도 남는다 · 옮기는 것에 보임', JSON.stringify(gatheredRecord(old, r, AT).sales?.asked) === JSON.stringify(all) && gatherSummary(old, r, 0).some((x) => x.includes('직원 5~9명')), gatherSummary(old, r, 0))
  const store = (() => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } })()
  const f1 = form({ phone: '010-1111-2222', message: '' })
  check("K16 하루 안에 누른 것만 바꿔 다시 보내면 '새로 적은 것은 전달되지 않았다' 고 말한다 · 그대로 다시 보내면 아님", sentKind('s', f1, 1e12, store as never) === 'sent' && sentKind('s', f1, 1e12 + 1000, store as never) === 'sent' && sentKind('s', { ...f1, picks: all }, 1e12 + 2000, store as never) === 'again')
}

console.log(`\nfirstCall: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
