/**
 * 마감·누락 경고 엔진 단위 테스트.
 * 순수 함수와 저장 정규화만 검증하므로 node에서 실행된다.
 * 실행: npm run test:client-ops-alerts
 */

import {
  buildAllAlerts,
  buildClientAlerts,
  clientOpsProgress,
  daysBetween,
  documentStatus,
  dueText,
  expiryDate,
  missingDocumentsFor,
  summarizeAlerts,
} from '../clientOpsAlerts'
import { sortClientsByUrgency } from '../clientOpsAlerts'
import {
  buildDocumentRequestMessage,
  buildStatusReportMessage,
  collectMissingDocuments,
} from '../clientOpsMessages'
import { normalizeClientOps, withCustomDocument, withDocument, withService } from '../clientOpsService'
import { buildClientSchedule } from '../clientOpsSchedule'
import { DOCUMENTS, SERVICES } from '../../content/clientOpsCatalog'
import type { ClientOpsRecord, DocumentKey } from '../../types/clientOps'

let passed = 0
let failed = 0
function check(name: string, cond: boolean, detail?: string): void {
  if (cond) passed += 1
  else {
    failed += 1
    console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const TODAY = '2026-08-27'

function client(over: Partial<ClientOpsRecord> = {}): ClientOpsRecord {
  return normalizeClientOps({ id: 'c1', companyName: '가나테크', ...over })
}

/** 서류를 "받았고 유효함" 상태로 만든다 */
function withDocs(record: ClientOpsRecord, keys: DocumentKey[], issuedAt = TODAY): ClientOpsRecord {
  const documents = { ...record.documents }
  for (const k of keys) {
    documents[k] = { ...documents[k], received: true, issuedAt, updatedAt: null }
  }
  return { ...record, documents }
}

/* ---------------- 날짜 유틸 ---------------- */
check('날짜: 같은 날 0일', daysBetween(TODAY, TODAY) === 0)
check('날짜: 미래 +5', daysBetween(TODAY, '2026-09-01') === 5, String(daysBetween(TODAY, '2026-09-01')))
check('날짜: 과거 -3', daysBetween(TODAY, '2026-08-24') === -3)
check('날짜: 월 경계', daysBetween('2026-08-31', '2026-09-01') === 1)
check('날짜: 잘못된 형식 null', daysBetween(TODAY, '') === null)

check('만료: 3개월 후', expiryDate('2026-08-27', 3) === '2026-11-27', String(expiryDate('2026-08-27', 3)))
check('만료: 말일 보정(1/31+1개월)', expiryDate('2026-01-31', 1) === '2026-02-28', String(expiryDate('2026-01-31', 1)))
check('만료: 유효기간 없음 null', expiryDate('2026-08-27', null) === null)
check('만료: 발급일 없음 null', expiryDate('', 3) === null)

check('문구: 지남', dueText(-3) === '3일 지남')
check('문구: 오늘', dueText(0) === '오늘까지')
check('문구: 내일', dueText(1) === '내일까지')
check('문구: 미정', dueText(null) === '기한 미정')

/* ---------------- 예전 형식 자동 승격 ---------------- */
{
  const legacy = normalizeClientOps({
    id: 'old',
    companyName: '옛날데이터',
    tasks: {
      patent: { completed: true, dueDate: '2026-09-01', note: '출원 완료' },
      venture: { completed: false, dueDate: '', note: '' },
    },
    contractDepositAmount: 3_000_000,
    contractDepositReceived: true,
    successFeeAmount: 5_000_000,
    successFeeReceived: false,
    fundingStatus: '중진공 검토 중',
  } as Partial<ClientOpsRecord>)
  check('승격: 완료된 예전 업무 → done', legacy.services.patent.status === 'done')
  check('승격: 마감일 보존', legacy.services.patent.dueDate === '2026-09-01')
  check('승격: 메모 보존', legacy.services.patent.note === '출원 완료')
  check('승격: 미완료 → not_started', legacy.services.venture.status === 'not_started')
  check('승격: 신규 업무(정책자금) 자동 추가', legacy.services.policyFund !== undefined)
  check('승격: 정책자금 메모 이관', legacy.services.policyFund.note.includes('중진공'))
  check('승격: 계약금 → 수금 항목', legacy.fees.some((f) => f.kind === 'deposit' && f.amount === 3_000_000))
  check('승격: 계약금 입금 처리됨', legacy.fees.find((f) => f.kind === 'deposit')?.receivedAt !== null)
  check('승격: 성공보수 미수금', legacy.fees.find((f) => f.kind === 'success')?.receivedAt === null)
  check('승격: 서류 신규 필드 기본값', legacy.documents.corporateRegistry.issuedAt === '')
}

/* ---------------- 마감 경고 ---------------- */
{
  let r = client()
  r = withService(r, 'patent', { status: 'in_progress', dueDate: '2026-08-20', nextStep: '명세서 검토' })
  r = withDocs(r, ['businessRegistration', 'representativeId'])
  const alerts = buildClientAlerts(r, TODAY)
  const overdue = alerts.find((a) => a.kind === 'task_overdue')
  check('마감: 지난 업무 경고 발생', overdue !== undefined)
  check('마감: 심각도 critical', overdue?.severity === 'critical')
  check('마감: 며칠 지났는지 표시', overdue?.title.includes('7일') === true, overdue?.title)
  check('마감: 다음 할 일이 상세에 들어감', overdue?.detail === '명세서 검토')
}
{
  let r = client()
  r = withService(r, 'venture', { status: 'in_progress', dueDate: '2026-08-30' })
  r = withDocs(r, ['businessRegistration', 'corporateRegistry', 'smeCertificate', 'representativeId'])
  const alerts = buildClientAlerts(r, TODAY)
  check('마감: 임박(3일) 경고', alerts.some((a) => a.kind === 'task_due_soon'))
  check('마감: 임박은 warning', alerts.find((a) => a.kind === 'task_due_soon')?.severity === 'warning')
}
{
  let r = client()
  r = withService(r, 'patent', { status: 'in_progress', dueDate: '2026-10-30' })
  r = withDocs(r, ['businessRegistration', 'representativeId'])
  check('마감: 먼 미래는 경고 없음', !buildClientAlerts(r, TODAY).some((a) => a.kind === 'task_due_soon'))
}
{
  let r = client()
  r = withService(r, 'patent', { status: 'done', dueDate: '2026-08-01' })
  check('마감: 완료된 업무는 경고 안 함', !buildClientAlerts(r, TODAY).some((a) => a.kind === 'task_overdue'))
}
{
  let r = client()
  r = withService(r, 'incorporation', { status: 'on_hold', dueDate: '2026-08-01' })
  check('마감: 보류는 경고 안 함', !buildClientAlerts(r, TODAY).some((a) => a.kind === 'task_overdue'))
}

/* ---------------- 서류 누락으로 막힌 업무 ---------------- */
{
  let r = client()
  r = withService(r, 'venture', { status: 'in_progress' })
  const missing = missingDocumentsFor(r, 'venture', TODAY)
  check('누락: 벤처인증 필요서류 4건 전부 없음', missing.length === 4, String(missing.length))
  /*
   * 서류가 없어 막혔다는 '경고' 는 없앴다.
   *
   * 서류는 요청해 두면 며칠 걸리는 일이지 '지금 해야 할 일' 이 아니다. 업무 6개 ×
   * 서류 10종이라 이 경고만으로 목록이 가득 차서 정작 마감이 묻혔다.
   * 대신 업체 안(서류 탭)에서 안 받은 서류에 빨간 점으로 조용히 표시한다.
   *
   * missingDocumentsFor 는 그대로 남는다 — 화면이 그 표시를 그릴 때 쓴다.
   */
  const alerts = buildClientAlerts(r, TODAY)
  check('누락: 경고 목록에 올리지 않는다', !alerts.some((a) => a.kind === 'client_quiet' && false) && alerts.every((a) => a.kind !== ('blocked_missing_doc' as never)))
  check('누락: 그래도 무엇이 없는지는 계산된다', missingDocumentsFor(r, 'venture', TODAY).length === 4)
}
{
  let r = client()
  r = withService(r, 'venture', { status: 'in_progress' })
  r = withDocs(r, ['businessRegistration', 'corporateRegistry', 'smeCertificate', 'representativeId'])
  check('누락: 서류를 다 갖추면 없는 서류가 0', missingDocumentsFor(r, 'venture', TODAY).length === 0)
}
{
  let r = client()
  r = withService(r, 'venture', { status: 'not_started' })
  check('누락: 시작 전 업무는 경고를 만들지 않는다', !buildClientAlerts(r, TODAY).some((a) => a.serviceKey === 'venture' && a.severity === 'critical'))
}

/* ---------------- 서류 유효기간 ---------------- */
{
  // 등기부등본 유효 3개월 → 4개월 전 발급이면 만료
  let r = client()
  r = withDocs(r, ['corporateRegistry'], '2026-04-27')
  const view = documentStatus('corporateRegistry', r.documents.corporateRegistry, TODAY)
  check('만료: 4개월 전 등기부 → 만료', view.expired === true)
  check('만료: 사용 불가로 판정', view.usable === false)
  const alerts = buildClientAlerts(r, TODAY)
  check('만료: 만료 경고 발생', alerts.some((a) => a.kind === 'doc_expired'))
}
{
  // 2개월 15일 전 발급 → 만료 임박(30일 이내)
  let r = client()
  r = withDocs(r, ['corporateRegistry'], '2026-06-10')
  const view = documentStatus('corporateRegistry', r.documents.corporateRegistry, TODAY)
  check('만료: 임박 판정', view.expiringSoon === true, `daysLeft=${view.daysLeft}`)
  check('만료: 아직 사용 가능', view.usable === true)
  check('만료: 임박 경고 발생', buildClientAlerts(r, TODAY).some((a) => a.kind === 'doc_expiring'))
}
{
  let r = client()
  r = withDocs(r, ['businessRegistration'], '2020-01-01')
  const view = documentStatus('businessRegistration', r.documents.businessRegistration, TODAY)
  check('만료: 유효기간 없는 서류는 만료 안 함', view.expired === false && view.usable === true)
}
{
  // 진행 중 업무가 필요로 하는 서류가 만료 → critical
  let r = client()
  r = withService(r, 'venture', { status: 'in_progress' })
  r = withDocs(r, ['businessRegistration', 'smeCertificate', 'representativeId'])
  r = withDocs(r, ['corporateRegistry'], '2026-01-01')
  const expired = buildClientAlerts(r, TODAY).find((a) => a.kind === 'doc_expired')
  check('만료: 진행 중 업무에 필요하면 critical', expired?.severity === 'critical')
  check('만료: 어느 업무에 필요한지 안내', expired?.detail.includes('벤처인증') === true, expired?.detail)
}

/* ---------------- 고객 회신 장기 대기 ---------------- */
{
  let r = client()
  r = withService(r, 'ax', { status: 'waiting_client' })
  r = withDocs(r, ['businessRegistration'])
  // waitingSince 를 10일 전으로 조정
  r = {
    ...r,
    services: { ...r.services, ax: { ...r.services.ax, waitingSince: '2026-08-17T09:00:00.000Z' } },
  }
  const alert = buildClientAlerts(r, TODAY).find((a) => a.kind === 'waiting_too_long')
  check('대기: 10일 대기 경고 발생', alert !== undefined)
  check('대기: 며칠째인지 표시', alert?.title.includes('10일') === true, alert?.title)
}
{
  let r = client()
  r = withService(r, 'ax', { status: 'waiting_client' })
  r = withDocs(r, ['businessRegistration'])
  r = {
    ...r,
    services: { ...r.services, ax: { ...r.services.ax, waitingSince: '2026-08-25T09:00:00.000Z' } },
  }
  check('대기: 2일은 경고 안 함', !buildClientAlerts(r, TODAY).some((a) => a.kind === 'waiting_too_long'))
}

/* ---------------- 수금 ---------------- */
{
  const r = client({
    fees: [
      { id: 'f1', serviceKey: 'venture', kind: 'success', label: '벤처인증 성공보수', amount: 5_000_000, dueDate: '2026-08-10', receivedAt: null, note: '' },
      { id: 'f2', serviceKey: null, kind: 'deposit', label: '계약금', amount: 3_000_000, dueDate: '2026-08-30', receivedAt: null, note: '' },
      { id: 'f3', serviceKey: null, kind: 'interim', label: '중도금', amount: 2_000_000, dueDate: '2026-08-01', receivedAt: '2026-08-01', note: '' },
    ],
  })
  const alerts = buildClientAlerts(r, TODAY)
  const overdue = alerts.find((a) => a.kind === 'payment_overdue')
  check('수금: 연체 경고 발생', overdue !== undefined)
  check('수금: 연체는 critical', overdue?.severity === 'critical')
  check('수금: 금액 표시', overdue?.detail.includes('5,000,000') === true, overdue?.detail)
  check('수금: 예정 임박 경고', alerts.some((a) => a.kind === 'payment_due_soon'))
  check('수금: 입금된 건은 경고 없음', !alerts.some((a) => a.id.includes('f3')))

  const p = clientOpsProgress(r, TODAY)
  check('수금: 미수금 합계', p.unpaidAmount === 8_000_000, String(p.unpaidAmount))
  check('수금: 연체 건수', p.overduePayments === 1, String(p.overduePayments))
}

/* ---------------- 진행률 ---------------- */
{
  let r = client()
  r = withService(r, 'incorporation', { status: 'on_hold' })
  r = withService(r, 'patent', { status: 'done' })
  const p = clientOpsProgress(r, TODAY)
  check('진행률: 보류는 분모에서 제외', p.servicesTotal === SERVICES.length - 1, String(p.servicesTotal))
  check('진행률: 완료 1건', p.servicesDone === 1)
  check('진행률: 서류 총 개수', p.documentsTotal === DOCUMENTS.length)
  check('진행률: 서류 0건', p.documentsUsable === 0)
}
{
  let r = client()
  r = withDocs(r, ['corporateRegistry'], '2026-01-01') // 만료
  const p = clientOpsProgress(r, TODAY)
  check('진행률: 만료 서류는 보유로 안 셈', p.documentsUsable === 0, String(p.documentsUsable))
}

/* ---------------- 정렬·집계 ---------------- */
{
  let a = client({ id: 'a', companyName: 'A사' })
  a = withService(a, 'patent', { status: 'in_progress', dueDate: '2026-09-02', nextStep: 'x' })
  a = withDocs(a, ['businessRegistration', 'representativeId'])

  let b = client({ id: 'b', companyName: 'B사' })
  b = withService(b, 'patent', { status: 'in_progress', dueDate: '2026-08-01', nextStep: 'y' })
  b = withDocs(b, ['businessRegistration', 'representativeId'])

  const alerts = buildAllAlerts([a, b], TODAY)
  check('정렬: 급한(연체) 것이 맨 위', alerts[0].clientId === 'b', alerts[0]?.title)
  check('정렬: critical 이 warning 보다 앞', alerts[0].severity === 'critical')

  const s = summarizeAlerts(alerts)
  check('집계: 총 건수 일치', s.total === alerts.length)
  check('집계: 업체별 심각 건수', s.criticalByClient['b'] >= 1)
}
{
  const done = client({ id: 'z', companyName: '종료업체', status: 'completed' })
  const withOverdue = withService(done, 'patent', { status: 'in_progress', dueDate: '2026-01-01' })
  check('집계: 종료된 업체는 제외', buildAllAlerts([withOverdue], TODAY).length === 0)
}

/* ---------------- 카탈로그 일관성 ---------------- */
{
  check('카탈로그: 업무 6종', SERVICES.length === 6, String(SERVICES.length))
  // D-129: 사업자등록번호 · 법인번호 · 사업장 주소는 서류가 아니라 회사 기본 정보 — 13 → 10
  check('카탈로그: 서류 9종 (도구용 3종 포함 · 회사 정보 3종 · 휴대폰번호 뺌, D-129 · D-146)', DOCUMENTS.length === 9 && !DOCUMENTS.some((d) => d.key === 'representativePhone'), String(DOCUMENTS.length))
  check('카탈로그: 서류 목록에 번호 · 주소가 없다', !DOCUMENTS.some((d) => ['businessNumber', 'corporateNumber', 'businessAddress'].includes(d.key)))
  check('카탈로그: 법인설립 · 정책자금은 주소 · 법인번호를 회사 정보로 요구', SERVICES.find((s) => s.key === 'incorporation')?.requiredFacts?.includes('businessAddress') === true && SERVICES.find((s) => s.key === 'policyFund')?.requiredFacts?.includes('corporateNumber') === true)
  {
    // 예전에 '받음' 으로 적어 둔 기록은 지우지 않는다
    const kept = normalizeClientOps({ id: 'legacy', companyName: 'x', documents: { businessNumber: { received: true, issuedAt: '', fileName: '', fileSize: 0, storagePath: '', note: '123-45-67890', updatedAt: null } } } as never)
    check('예전 기록: 서류 칸에서 빠져도 적어 둔 값은 남는다', kept.documents.businessNumber?.received === true && kept.documents.businessNumber?.note === '123-45-67890')
  }
  const docKeys = new Set(DOCUMENTS.map((d) => d.key))
  const badRefs = SERVICES.flatMap((s) => s.requiredDocuments.filter((d) => !docKeys.has(d)))
  check('카탈로그: 필요서류가 모두 실제 서류를 가리킴', badRefs.length === 0, badRefs.join(','))
  check('카탈로그: 정책자금은 반복 업무', SERVICES.find((s) => s.key === 'policyFund')?.recurring === true)
  const certDoc = DOCUMENTS.find((d) => d.key === 'jointCertificate')
  check('보안: 공동인증서에 비밀번호 필드 없음', !('password' in (certDoc ?? {})))
}


/* ---------------- 서류 요청 문구 ---------------- */
{
  let r = client({ contactName: '홍길동' })
  r = withService(r, 'venture', { status: 'in_progress' })
  const missing = collectMissingDocuments(r, TODAY)
  check('문구: 진행 중 업무 기준 부족 서류 4건', missing.length === 4, String(missing.length))
  check('문구: 사유는 미보유', missing.every((m) => m.reason === 'missing'))
  check('문구: 어느 업무에 필요한지 포함', missing[0].neededFor.includes('벤처인증 (혁신성장유형)'))

  const msg = buildDocumentRequestMessage(r, TODAY)
  check('문구: 대표님 호칭', msg.includes('홍길동 대표님'))
  check('문구: 서류명 나열', msg.includes('중소기업 확인서') && msg.includes('법인등기부등본'))
  check('문구: 발급처 안내', msg.includes('인터넷등기소') && msg.includes('중소기업현황정보시스템'))
  check('문구: 번호 매김', msg.includes('1.') && msg.includes('4.'))
}
{
  // 만료 서류는 "새 발급본 필요"로 표기
  let r = client()
  r = withService(r, 'venture', { status: 'in_progress' })
  r = withDocs(r, ['businessRegistration', 'smeCertificate', 'representativeId'])
  r = withDocs(r, ['corporateRegistry'], '2026-01-01')
  const lines = collectMissingDocuments(r, TODAY)
  check('문구: 만료 서류만 남음', lines.length === 1 && lines[0].key === 'corporateRegistry')
  check('문구: 만료 사유', lines[0].reason === 'expired')
  check('문구: 재발급 안내 포함', buildDocumentRequestMessage(r, TODAY).includes('유효기간이 지나'))
}
{
  // 부족한 서류가 없으면 요청 문구가 아니라 안내 문구
  let r = client()
  r = withService(r, 'ax', { status: 'in_progress' })
  r = withDocs(r, ['businessRegistration'])
  check('문구: 부족 없음 안내', buildDocumentRequestMessage(r, TODAY).includes('추가로 받을 서류는 없습니다'))
}
{
  // 특정 업무만 지정하면 그 업무 기준으로만 계산
  const r = client()
  const only = collectMissingDocuments(r, TODAY, ['patent'])
  check('문구: 업무 지정 시 해당 서류만', only.length === 2, String(only.length))
  check('문구: 지정 업무의 서류', only.map((x) => x.key).join(',') === 'businessRegistration,representativeId')
}
{
  // 진행 상황 보고
  let r = client({ companyName: '가나테크' })
  r = withService(r, 'patent', { status: 'done' })
  r = withService(r, 'venture', { status: 'in_progress', nextStep: '평가자료 정리', dueDate: '2026-09-05' })
  r = withService(r, 'incorporation', { status: 'on_hold' })
  const msg = buildStatusReportMessage(r, TODAY)
  check('보고: 업체명 포함', msg.includes('가나테크'))
  check('보고: 완료 업무 표시', msg.includes('특허 출원: 완료'))
  check('보고: 진행 업무 상태', msg.includes('벤처인증 (혁신성장유형): 진행 중'))
  check('보고: 목표일·남은 일수', msg.includes('2026-09-05') && msg.includes('9일 남음'))
  check('보고: 다음 단계 섹션', msg.includes('[다음 단계]') && msg.includes('평가자료 정리'))
  check('보고: 보류 업무는 제외', !msg.includes('법인설립'))
}

/* ---------------- 업체 정렬(급한 순) ---------------- */
{
  let calm = client({ id: 'calm', companyName: '평온사' })
  calm = withDocs(calm, ['businessRegistration'])

  let hot = client({ id: 'hot', companyName: '급한사' })
  hot = withService(hot, 'venture', { status: 'in_progress', dueDate: '2026-08-01' })

  let mid = client({ id: 'mid', companyName: '보통사' })
  mid = withService(mid, 'patent', { status: 'in_progress', dueDate: '2026-08-30' })
  mid = withDocs(mid, ['businessRegistration', 'representativeId'])

  const sorted = sortClientsByUrgency([calm, mid, hot], TODAY)
  check('정렬: 심각 경고 많은 업체가 1위', sorted[0].id === 'hot', sorted.map((s) => s.id).join(','))
  check('정렬: 경고 없는 업체가 마지막', sorted[2].id === 'calm', sorted.map((s) => s.id).join(','))
}
{
  const active = client({ id: 'a', companyName: 'A' })
  const finished = client({ id: 'z', companyName: 'Z', status: 'completed' })
  const sorted = sortClientsByUrgency([finished, active], TODAY)
  check('정렬: 종료 업체는 뒤로', sorted[0].id === 'a')
}

/* ---------------- D-148 직접 만든 칸 유효기간 → 경고 · 달력 · 요청 문구 ---------------- */
{
  const T = '2026-10-03'
  let r = normalizeClientOps({ id: 'cx1', companyName: '샤인디자인', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
  r = withCustomDocument(r, { label: '법인인감증명서', validMonths: 3 })
  const seal = r.customDocuments.at(-1)!.key
  r = withDocument(r, seal, { received: true, fileName: '인감.pdf', issuedAt: '2026-05-01' })
  r = withCustomDocument(r, { label: '납세증명서', validMonths: 1 })
  const tax = r.customDocuments.at(-1)!.key
  r = withDocument(r, tax, { received: true, fileName: '납세.pdf', issuedAt: '2026-09-20' })
  const al = buildClientAlerts(r, T)
  check('직접 만든 칸: 만료된 법인인감증명서 → 서류 만료 경고', al.some((a) => a.kind === 'doc_expired' && a.title.includes('법인인감증명서')), JSON.stringify(al.map((a) => a.title)))
  check('직접 만든 칸: 곧 만료 납세증명서(10-20) → 만료 임박 경고', al.some((a) => a.kind === 'doc_expiring' && a.title.includes('납세증명서')), JSON.stringify(al.map((a) => a.title)))
  const sch = buildClientSchedule(r, T)
  check('직접 만든 칸: 달력 · 오늘에 만료일', sch.some((e) => e.kind === 'document' && e.title === '법인인감증명서 만료' && e.date === '2026-08-01') && sch.some((e) => e.kind === 'document' && e.title === '납세증명서 만료'), JSON.stringify(sch.filter((e) => e.kind === 'document')))
  const msg = buildDocumentRequestMessage(r, T)
  check('요청 문구: 만료된 직접 만든 칸 서류도 새 발급본으로', msg.includes('법인인감증명서') && msg.includes('새 발급본') && !msg.includes('납세증명서'), msg)
  check('업무를 지정한 요청에는 직접 만든 칸을 넣지 않음', !buildDocumentRequestMessage(r, T, ['incorporation']).includes('법인인감증명서'))
  // 같은 서류를 새로 받았으면(법인인감증명서 (2) · 유효) 옛 칸 만료는 경고 · 달력 · 요청에서 빠진다
  let r2 = withCustomDocument(r, { label: '법인인감증명서 (2)', validMonths: 3 })
  const seal2 = r2.customDocuments.at(-1)!.key
  r2 = withDocument(r2, seal2, { received: true, fileName: '인감_새.pdf', issuedAt: '2026-09-25' })
  check('새로 받았으면: 옛 칸 만료 경고 없음', !buildClientAlerts(r2, T).some((a) => a.kind === 'doc_expired' && a.title.includes('법인인감')))
  check('새로 받았으면: 옛 칸 만료가 달력에서 빠지고 새 칸 만료일이 뜬다', !buildClientSchedule(r2, T).some((e) => e.date === '2026-08-01') && buildClientSchedule(r2, T).some((e) => e.title === '법인인감증명서 (2) 만료' && e.date === '2026-12-25'))
  check('새로 받았으면: 요청 문구에서 빠진다', !buildDocumentRequestMessage(r2, T).includes('법인인감'))
  check('기본 서류 만료는 그대로 경고', (() => {
    const b = withDocument(normalizeClientOps({ id: 'cx2', companyName: 'x' }), 'smeCertificate', { received: true, issuedAt: '2025-01-01' })
    return buildClientAlerts(b, T).some((a) => a.kind === 'doc_expired' && a.title.includes('중소기업 확인서'))
  })())
}

// D-896 대표(2026-12-11): "첨부가 돼 있는데 체크가 해제된다고 안 받음으로 처리되면 안 되지 절대로" — 파일이 있는 칸은 어떤 길로도 '안 받음' 이 되지 않는다
{
  let r = normalizeClientOps({ id: 'cx896', companyName: '파일받음' })
  r = withDocument(r, 'businessRegistration', { received: true, fileName: '사업자등록증.pdf', storagePath: 'w/c/biz.pdf' })
  const acts = r.activity.length
  const off = withDocument(r, 'businessRegistration', { received: false })
  check('D-896 파일이 있는 칸: 받음을 끄라고 해도 받음 그대로', off.documents.businessRegistration.received === true && off.documents.businessRegistration.fileName === '사업자등록증.pdf')
  check('D-896 파일이 있는 칸: 바뀐 것이 없으니 활동 기록도 안 남음', off.activity.length === acts, `${acts} → ${off.activity.length}`)
  // 파일을 빼면서 끄는 것(파일 지우기)은 그대로 된다
  const gone = withDocument(r, 'businessRegistration', { received: false, fileName: '', storagePath: '' })
  check('D-896 파일을 빼면 안 받음으로 돌아간다(파일 지우기는 그대로)', gone.documents.businessRegistration.received === false && gone.documents.businessRegistration.fileName === '')
  // 파일 없이 받음으로 적어 둔 칸은 손으로 되돌릴 수 있다
  let p = withDocument(normalizeClientOps({ id: 'cx896b', companyName: '종이' }), 'jointCertificate', { received: true })
  p = withDocument(p, 'jointCertificate', { received: false })
  check('D-896 파일 없는 칸: 받음 ↔ 안 받음 그대로', p.documents.jointCertificate.received === false)
  // 파일만 넣어도(받음을 안 적어도) 받음
  const only = withDocument(normalizeClientOps({ id: 'cx896c', companyName: '파일만' }), 'smeCertificate', { fileName: '확인서.pdf', storagePath: 'w/c/sme.pdf' })
  check('D-896 파일만 넣어도 받음', only.documents.smeCertificate.received === true)
  // 예전에 체크를 풀어 '안 받음 + 파일' 로 남은 기록 — 읽을 때 받음으로 바로잡는다
  const old = normalizeClientOps({ id: 'cx896d', companyName: '예전', documents: { ...r.documents, businessRegistration: { ...r.documents.businessRegistration, received: false } } })
  check('D-896 예전 기록(파일 있는데 안 받음) → 읽을 때 받음', old.documents.businessRegistration.received === true && old.documents.businessRegistration.fileName === '사업자등록증.pdf')
  check('D-896 파일 없는 안 받은 칸은 읽어도 그대로', old.documents.smeCertificate.received === false)
}

console.log(`\nclient-ops-alerts: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
console.log('CLIENT_OPS_ALERTS_PASS')
