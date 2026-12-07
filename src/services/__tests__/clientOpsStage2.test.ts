/**
 * 정책자금 신청 · 일정 · 백업 단위 테스트.
 * 실행: npm run test:client-ops-stage2
 */

import { buildAllAlerts, buildClientAlerts } from '../clientOpsAlerts'
import {
  buildAllSchedule,
  buildClientSchedule,
  groupByDate,
  monthGrid,
  overdueEvents,
  shiftMonth,
  weekGrid,
  weekLabel,
  upcomingWithin,
} from '../clientOpsSchedule'
import {
  BackupError,
  buildBackup,
  backupFileName,
  mergeBackup,
  parseBackup,
  parseBackupToolInputs,
  readToolInputs,
  writeToolInputs,
} from '../clientOpsBackup'
import {
  normalizeClientOps,
  withArchived,
  withFunding,
  withNewFunding,
  withService,
  withoutFunding,
} from '../clientOpsService'
import { clientTypeOf, isClientType, suggestClientType, withClientType } from '../clientType'
import { allowedModes, backupSourceWorkspace, checkRestoreSource, planRestore, removedNamesLine, restoreErrorLine } from '../restoreGuard'
import { splitContact } from '../inboxToSales'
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
const client = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '가나테크', ...over })
function withDocs(r: ClientOpsRecord, keys: DocumentKey[], issuedAt = TODAY): ClientOpsRecord {
  const documents = { ...r.documents }
  for (const k of keys) documents[k] = { ...documents[k], received: true, issuedAt, updatedAt: null }
  return { ...r, documents }
}

/* ---------------- 정책자금 신청 건 ---------------- */
{
  let r = client()
  r = withNewFunding(r, { programName: '청년창업사관학교', institution: '중진공', applyDueDate: '2026-09-10', requestedAmount: 100_000_000 })
  check('자금: 신청 건 추가', r.fundingApplications.length === 1)
  check('자금: 기본 상태 watching', r.fundingApplications[0].status === 'watching')
  const id = r.fundingApplications[0].id

  r = withFunding(r, id, { status: 'submitted' })
  check('자금: 접수 시 제출일 자동 기록', r.fundingApplications[0].submittedAt !== null)

  r = withFunding(r, id, { status: 'selected', approvedAmount: 80_000_000 })
  check('자금: 선정 시 결과일 자동 기록', r.fundingApplications[0].resultAt !== null)
  check('자금: 확정 금액 저장', r.fundingApplications[0].approvedAmount === 80_000_000)

  r = withoutFunding(r, id)
  check('자금: 삭제', r.fundingApplications.length === 0)
}
{
  // 신청 마감 지남 → critical
  let r = client()
  r = withNewFunding(r, { programName: '스마트공장 지원사업', institution: '중기부', applyDueDate: '2026-08-20' })
  const a = buildClientAlerts(r, TODAY).find((x) => x.kind === 'funding_overdue')
  check('자금: 마감 지남 경고', a !== undefined)
  check('자금: critical', a?.severity === 'critical')
  check('자금: 사업명 표시', a?.title.includes('스마트공장 지원사업') === true, a?.title)
  check('자금: 며칠 지났는지', a?.title.includes('7일') === true, a?.title)
}
{
  let r = client()
  r = withNewFunding(r, { programName: '테스트공고', applyDueDate: '2026-08-31' })
  check('자금: 마감 임박 경고', buildClientAlerts(r, TODAY).some((x) => x.kind === 'funding_due_soon'))
}
{
  // 이미 접수했으면 마감 경고 안 함
  let r = client()
  r = withNewFunding(r, { programName: '완료공고', applyDueDate: '2026-08-01' })
  r = withFunding(r, r.fundingApplications[0].id, { status: 'submitted' })
  check('자금: 접수 완료면 경고 없음', !buildClientAlerts(r, TODAY).some((x) => x.kind.startsWith('funding_')))
}

/* ---------------- 보관 ---------------- */
{
  let r = client()
  r = withService(r, 'patent', { status: 'in_progress', dueDate: '2026-08-01' })
  check('보관 전: 경고 발생', buildAllAlerts([r], TODAY).length > 0)
  const archived = withArchived(r, true)
  check('보관: 경고에서 빠짐', buildAllAlerts([archived], TODAY).length === 0)
  check('보관: 일정에서도 빠짐', buildClientSchedule(archived, TODAY).length === 0)
  check('보관 해제', withArchived(archived, false).archivedAt === null)
}

/* ---------------- 일정 수집 ---------------- */
{
  let r = client()
  r = withService(r, 'patent', { status: 'in_progress', dueDate: '2026-09-01', nextStep: '명세서' })
  r = withService(r, 'venture', { status: 'done', dueDate: '2026-08-10' })
  r = withNewFunding(r, { programName: '공고A', applyDueDate: '2026-09-05' })
  r = { ...r, fees: [{ id: 'f1', serviceKey: null, kind: 'deposit', label: '계약금', amount: 3_000_000, dueDate: '2026-09-03', receivedAt: null, note: '' }] }
  r = withDocs(r, ['corporateRegistry'], '2026-07-01') // 3개월 → 2026-10-01 만료

  const ev = buildClientSchedule(r, TODAY)
  check('일정: 업무 마감 포함', ev.some((e) => e.kind === 'task' && e.date === '2026-09-01'))
  check('일정: 완료 업무는 done 표시', ev.find((e) => e.id.includes('venture'))?.done === true)
  check('일정: 정책자금 포함', ev.some((e) => e.kind === 'funding' && e.date === '2026-09-05'))
  check('일정: 수금 포함', ev.some((e) => e.kind === 'payment' && e.date === '2026-09-03'))
  check('일정: 서류 만료 포함', ev.some((e) => e.kind === 'document' && e.date === '2026-10-01'), JSON.stringify(ev.filter(e=>e.kind==='document').map(e=>e.date)))

  const all = buildAllSchedule([r], TODAY)
  check('일정: 날짜순 정렬', all.every((e, i) => i === 0 || all[i - 1].date <= e.date))

  const g = groupByDate(all)
  check('일정: 날짜별 묶기', (g.get('2026-09-01') ?? []).length === 1)

  const soon = upcomingWithin(all, 7)
  check('일정: 7일 이내 미완료만', soon.every((e) => !e.done && (e.daysLeft ?? 99) <= 7))
}
{
  let r = client()
  r = withService(r, 'patent', { status: 'in_progress', dueDate: '2026-08-01' })
  const over = overdueEvents(buildClientSchedule(r, TODAY))
  check('일정: 지난 미완료 추출', over.length === 1 && over[0].daysLeft === -26, String(over[0]?.daysLeft))
}

/* ---------------- 달력 격자 ---------------- */
{
  const g = monthGrid(2026, 9)
  check('달력: 42칸', g.length === 42, String(g.length))
  check('달력: 일요일 시작', new Date(`${g[0]}T00:00:00Z`).getUTCDay() === 0)
  check('달력: 해당 월 1일 포함', g.includes('2026-09-01'))
  check('달력: 앞뒤 달 채움', g[0] < '2026-09-01' && g[41] > '2026-09-30')

  check('달력: 다음 달', JSON.stringify(shiftMonth(2026, 12, 1)) === JSON.stringify([2027, 1]))
  check('달력: 이전 달', JSON.stringify(shiftMonth(2026, 1, -1)) === JSON.stringify([2025, 12]))
  check('달력: 여러 달 이동', JSON.stringify(shiftMonth(2026, 5, 8)) === JSON.stringify([2027, 1]))

  // D-757 주간 보기
  const w = weekGrid('2026-12-09')
  check('주간(D-757): 그 날이 든 주 7일 · 일요일부터', w.length === 7 && w[0] === '2026-12-06' && w[6] === '2026-12-12' && w.includes('2026-12-09'), w.join(','))
  check('주간(D-757): 일요일을 고르면 그 주 첫날', weekGrid('2026-12-06')[0] === '2026-12-06' && weekGrid('2026-12-12')[0] === '2026-12-06')
  const cross = weekGrid('2026-12-01')
  check('주간(D-757): 달이 걸친 주', cross[0] === '2026-11-29' && cross[6] === '2026-12-05' && weekLabel(cross) === '11월 29일 ~ 12월 5일', weekLabel(cross))
  check('주간(D-757): 같은 달 이름', weekLabel(w) === '12월 6일 ~ 12일', weekLabel(w))
  const ny = weekGrid('2026-12-31')
  check('주간(D-757): 해가 걸친 주는 해까지', ny[6] === '2027-01-02' && weekLabel(ny) === '2026년 12월 27일 ~ 2027년 1월 2일', weekLabel(ny))
  check('주간(D-757): 빈 목록은 빈 글', weekLabel([]) === '')
}

/* ---------------- 백업 ---------------- */
{
  const a = client({ id: 'a', companyName: 'A사' })
  const b = client({ id: 'b', companyName: 'B사' })
  const file = buildBackup([a, b])
  check('백업: 형식 표시', file.format === 'ax-client-ops')
  check('백업: 건수', file.count === 2)

  const restored = parseBackup(JSON.stringify(file))
  check('백업: 복원 건수', restored.length === 2)
  check('백업: 내용 유지', restored[0].companyName === 'A사')
  check('백업: 파일명', backupFileName(TODAY) === 'client-ops-backup-2026-08-27.json', backupFileName(TODAY))
  check('백업: 파일명은 ASCII만 (브라우저가 한글명을 버림)', /^[\x20-\x7E]+$/.test(backupFileName(TODAY)))
}
{
  let threw = ''
  try {
    parseBackup('그냥 텍스트')
  } catch (e) {
    threw = e instanceof BackupError ? e.message : 'other'
  }
  check('백업: JSON 아님 거부', threw.includes('JSON'), threw)

  threw = ''
  try {
    parseBackup(JSON.stringify({ format: 'other', clients: [] }))
  } catch (e) {
    threw = e instanceof BackupError ? e.message : 'other'
  }
  check('백업: 다른 형식 거부', threw.includes('백업 파일이 아닙니다'), threw)
}
{
  // 병합: 더 최근 수정본이 이긴다
  const mine = client({ id: 'x', companyName: '내것', updatedAt: '2026-08-27T10:00:00.000Z' })
  const older = client({ id: 'x', companyName: '옛것', updatedAt: '2026-08-01T10:00:00.000Z' })
  const newer = client({ id: 'x', companyName: '새것', updatedAt: '2026-08-28T10:00:00.000Z' })
  const other = client({ id: 'y', companyName: '다른곳' })

  const r1 = mergeBackup([mine], [older], 'merge')
  check('병합: 오래된 백업은 무시', r1.records[0].companyName === '내것' && r1.kept === 1)

  const r2 = mergeBackup([mine], [newer], 'merge')
  check('병합: 최신 백업이 덮어씀', r2.records[0].companyName === '새것' && r2.updated === 1)

  const r3 = mergeBackup([mine], [other], 'merge')
  check('병합: 없는 건 추가', r3.records.length === 2 && r3.added === 1)

  const r4 = mergeBackup([mine, other], [newer], 'replace')
  check('교체: 백업 내용만 남음', r4.records.length === 1 && r4.records[0].companyName === '새것')
}

/* ---------------- D-530 백업 불러오기 안전장치 — 다른 작업공간 업체를 옮기지 · 지우지 않는다 ---------------- */
{
  const WS_A = 'aaaaaaaa-0000-0000-0000-000000000001'
  const WS_B = 'bbbbbbbb-0000-0000-0000-000000000002'
  const fromA = [client({ id: 'a1', companyName: '대표 업체', workspaceId: WS_A }), client({ id: 'a2', companyName: '대표 업체2', workspaceId: WS_A })]
  // 파일이 나온 작업공간: 3판 칸이 먼저 · 없으면 업체마다 같은 작업공간 · 섞였거나 없으면 모름
  check('D-530 출처: 3판 workspace.workspaceId', backupSourceWorkspace(JSON.stringify({ workspace: { workspaceId: WS_A } }), []) === WS_A)
  check('D-530 출처: 예전 파일은 업체 작업공간이 하나면 그것', backupSourceWorkspace('{}', fromA) === WS_A)
  check('D-530 출처: 섞이면 모름', backupSourceWorkspace('{}', [fromA[0], client({ id: 'b1', workspaceId: WS_B })]) === null)
  check('D-530 출처: 로컬 파일(작업공간 없음)은 모름', backupSourceWorkspace('{}', [client({ id: 'l1', workspaceId: null })]) === null)
  // 출처 판정
  const mine = [WS_A, WS_B]
  check('D-530 판정: 같은 작업공간', checkRestoreSource({ cloud: true, targetWs: WS_A, sourceWs: WS_A, myWorkspaceIds: mine }) === 'same')
  check('D-530 판정: 내 다른 작업공간 파일 → other-mine', checkRestoreSource({ cloud: true, targetWs: WS_B, sourceWs: WS_A, myWorkspaceIds: mine }) === 'other-mine')
  check('D-530 판정: 지금 없는 작업공간 파일 → other-gone', checkRestoreSource({ cloud: true, targetWs: WS_B, sourceWs: 'gone', myWorkspaceIds: mine }) === 'other-gone')
  check('D-530 판정: 로컬 모드는 늘 같음', checkRestoreSource({ cloud: false, targetWs: null, sourceWs: WS_A, myWorkspaceIds: [] }) === 'same')
  check('D-530 허락: 내 다른 작업공간 파일은 합치기 · 바꾸기 모두 막음', JSON.stringify(allowedModes('other-mine')) === JSON.stringify({ merge: false, replace: false }))
  check('D-530 허락: 사라진 작업공간 파일은 더하기만', JSON.stringify(allowedModes('other-gone')) === JSON.stringify({ merge: true, replace: false }))
  // 재현한 사고: 대표가 팀장 작업공간(B)을 보며 대표 백업(A)을 불러옴 → 예전에는 A 업체가 B 로 옮겨졌다
  const teamB = [client({ id: 'b1', companyName: '팀장 업체', workspaceId: WS_B })]
  const blocked = planRestore({ current: teamB, incoming: fromA, mode: 'merge', source: 'other-mine', foreignIds: new Set(['a1', 'a2']) })
  check('D-530 사고 재현(합치기): 막고 지금 목록 그대로', !!blocked.blocked && blocked.result.records.length === 1 && blocked.result.records[0].id === 'b1', JSON.stringify(blocked))
  const blockedR = planRestore({ current: teamB, incoming: fromA, mode: 'replace', source: 'other-mine', foreignIds: new Set(['a1', 'a2']) })
  check('D-530 사고 재현(전부 바꾸기): 막고 지울 것 0', !!blockedR.blocked && blockedR.removed.length === 0)
  // 출처를 모르는 예전 파일이라도 다른 작업공간에 있는 id 는 넣지 않는다
  const legacy = planRestore({ current: teamB, incoming: [...fromA, client({ id: 'n1', companyName: '새 업체' })], mode: 'merge', source: 'unknown', foreignIds: new Set(['a1', 'a2']) })
  check('D-530 모르는 파일: 다른 작업공간 업체 2곳 건너뜀 · 새 업체만 더함', !legacy.blocked && legacy.skipped.length === 2 && legacy.result.added === 1 && legacy.result.records.every((r) => r.id !== 'a1' && r.id !== 'a2'), JSON.stringify(legacy.result.records.map((r) => r.id)))
  // 전부 바꾸기: 넣을 것이 모두 다른 작업공간 것이면 막음(예전에는 지금 목록이 통째로 지워졌다)
  const allForeign = planRestore({ current: teamB, incoming: fromA, mode: 'replace', source: 'unknown', foreignIds: new Set(['a1', 'a2']) })
  check('D-530 전부 바꾸기: 넣을 업체 0 → 막고 지울 것 0', !!allForeign.blocked && allForeign.removed.length === 0)
  const emptyFile = planRestore({ current: teamB, incoming: [], mode: 'replace', source: 'same', foreignIds: new Set() })
  check('D-530 전부 바꾸기: 빈 백업 → 막음', !!emptyFile.blocked)
  // 전부 바꾸기: 지워질 업체를 알려 준다
  const cur = [client({ id: 'k1', companyName: '남을 곳' }), client({ id: 'k2', companyName: '지워질 곳' })]
  const rep = planRestore({ current: cur, incoming: [client({ id: 'k1', companyName: '남을 곳' })], mode: 'replace', source: 'same', foreignIds: new Set() })
  check('D-530 전부 바꾸기: 지워질 업체 = 백업에 없는 지금 업체', rep.removed.length === 1 && rep.removed[0].id === 'k2' && !rep.blocked)
  check('D-530 지울 업체 이름 줄: 다섯 곳 넘으면 외 n곳', removedNamesLine(Array.from({ length: 7 }, (_, i) => client({ id: `r${i}`, companyName: `업체${i}` }))) === '업체0 · 업체1 · 업체2 · 업체3 · 업체4 외 2곳')
  check('D-530 합치기는 지울 것 0', planRestore({ current: cur, incoming: [], mode: 'merge', source: 'same', foreignIds: new Set() }).removed.length === 0)
  // 서버가 막은 오류를 쉬운 말로
  check('D-530 서버 권한 오류 → 쉬운 말', restoreErrorLine({ code: '42501', message: 'new row violates row-level security policy' }).includes('다른 작업공간'))
  check('D-530 다른 오류는 그대로', restoreErrorLine(new Error('인터넷 끊김')) === '인터넷 끊김')
}

/* ---------------- 백업 2판: 도구함 입력값 (D-89) ---------------- */
{
  // node 에는 localStorage 가 없다 — 최소한의 흉내만 낸다
  const store = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
    get length() {
      return store.size
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  }
  store.set('axmvp.tools.startupTax', '{"businessType":"corporation"}')
  store.set('axmvp.tools.cretop', '{"raw":"붙여넣은 글"}')
  store.set('axmvp.ui.nav.collapsed', 'true')

  const inputs = readToolInputs()
  check('백업2: 도구 입력값만 모은다 (화면 설정은 빼고)', Object.keys(inputs).length === 2 && !('axmvp.ui.nav.collapsed' in inputs), Object.keys(inputs).join())

  const file = buildBackup([client({ id: 'a', companyName: 'A사' })])
  check('백업2: 판이 2', file.version === 2, String(file.version))
  check('백업2: 파일에 도구 입력값이 담긴다', Object.keys(file.toolInputs ?? {}).length === 2)
  const text = JSON.stringify(file)
  check('백업2: 다시 꺼내도 그대로', parseBackupToolInputs(text)['axmvp.tools.cretop'] === '{"raw":"붙여넣은 글"}')
  check('백업2: 고객도 그대로 읽힌다', parseBackup(text).length === 1)

  // 1판 파일 — 도구 입력값이 없다
  const v1 = JSON.stringify({ format: 'ax-client-ops', version: 1, exportedAt: TODAY, count: 1, clients: [client({ id: 'a', companyName: 'A사' })] })
  check('백업2: 옛 백업(1판)도 그대로 읽힌다', parseBackup(v1).length === 1 && Object.keys(parseBackupToolInputs(v1)).length === 0)

  // 되돌리기 — 도구 키만 쓴다
  store.clear()
  const wrote = writeToolInputs({ 'axmvp.tools.startupTax': 'x', 'axmvp.secret': 'y', 'axmvp.tools.bad': 1 as unknown as string })
  check('백업2: 되돌릴 때 도구 키만 쓴다', wrote === 1 && store.size === 1 && store.get('axmvp.tools.startupTax') === 'x', JSON.stringify([...store.entries()]))
  check('백업2: 도구 입력값이 없어도 조용히 지나간다', writeToolInputs(undefined) === 0)
  // D-94: 모듈 기록(영업·고용지원금·연구소·크레탑 이력)도 백업에 담기고 되돌아온다
  localStorage.setItem('axmvp.module.sales-kit.accounts.local', '[{"id":"r1"}]')
  const withModule = readToolInputs()
  check('백업(D-94): 모듈 기록도 담긴다', withModule['axmvp.module.sales-kit.accounts.local'] === '[{"id":"r1"}]')
  localStorage.removeItem('axmvp.module.sales-kit.accounts.local')
  check('백업(D-94): 모듈 기록도 되돌아온다', writeToolInputs({ 'axmvp.module.employment.employees.local': '[]' }) === 1 && localStorage.getItem('axmvp.module.employment.employees.local') === '[]')
}

// D-181: 고객 종류 — 컨설턴트만 표시가 남고, 예전 기록 · 이상한 값은 중소기업 대표님 고객
{
  const old = normalizeClientOps({ id: 'k1', companyName: '예전업체' })
  check('고객 종류(D-181): 예전 기록은 표시 없이 중소기업', clientTypeOf(old) === 'sme' && !('clientType' in old))
  const odd = normalizeClientOps({ id: 'k2', companyName: '이상한값', clientType: 'vip' as never })
  check('고객 종류(D-181): 모르는 값은 버리고 중소기업', clientTypeOf(odd) === 'sme' && !('clientType' in odd))
  const c = withClientType(old, 'consultant')
  const again = normalizeClientOps(JSON.parse(JSON.stringify(c)))
  check('고객 종류(D-181): 컨설턴트로 옮기면 저장 · 다시 읽어도 컨설턴트', clientTypeOf(c) === 'consultant' && clientTypeOf(again) === 'consultant' && again.clientType === 'consultant')
  const back = withClientType(again, 'sme')
  check('고객 종류(D-181): 되돌리면 표시가 지워져 예전 기록과 같은 모양', !('clientType' in back) && JSON.stringify(normalizeClientOps(back)) === JSON.stringify(normalizeClientOps({ ...again, clientType: undefined })))
  check('고객 종류(D-181): 다른 칸은 그대로(이름 · 서류 · 업무)', back.companyName === '예전업체' && JSON.stringify(back.documents) === JSON.stringify(old.documents) && JSON.stringify(back.services) === JSON.stringify(old.services))
  check('고객 종류(D-181): 이름 판별', isClientType('sme') && isClientType('consultant') && !isClientType('all') && !isClientType(null))
}

// D-182: 신청서로 고객 종류 미리 고르기 · 한 칸에 섞인 메일/전화 나누기
{
  const sug = (payload: Record<string, unknown>, src = '') => suggestClientType(payload, src)
  check('신청 종류(D-182): 아무 표시 없으면 중소기업 · 이유 없음', sug({ company_name: '알에이비즈파트너스', message: '정책자금 상담 원합니다' }).type === 'sme' && sug({}).reason === '')
  check('신청 종류(D-182): 신청서 종류 칸이 consultant → 컨설턴트', sug({ client_type: 'consultant' }).type === 'consultant' && sug({ audience: '컨설턴트' }).type === 'consultant')
  check('신청 종류(D-182): 들어온 곳이 컨설턴트 쪽 → 컨설턴트', sug({}, 'consultant_signup').type === 'consultant' && /컨설턴트 쪽/.test(sug({}, 'consultant_signup').reason))
  check('신청 종류(D-182): 직업 칸 경영지도사 · 컨설턴트 → 컨설턴트(이유에 적힌 말)', sug({ job: '경영 컨설턴트' }).type === 'consultant' && /경영 컨설턴트/.test(sug({ job: '경영 컨설턴트' }).reason))
  check('신청 종류(D-182): 문의 글에 "저는 정책자금 컨설턴트입니다" → 컨설턴트', sug({ message: '안녕하세요 저는 정책자금 컨설턴트입니다. 협업 문의드려요' }).type === 'consultant')
  check('신청 종류(D-182): "컨설턴트님과 상담하고 싶어요" 는 우리 쪽을 부르는 말 → 중소기업', sug({ message: '컨설턴트님과 상담하고 싶어요' }).type === 'sme' && sug({ message: '저는 대표인데 컨설턴트님 연락 부탁드려요' }).type === 'sme')
  check('신청 종류(D-182): 숫자 · 이상한 값은 무시', sug({ client_type: 3, job: null }).type === 'sme')

  const a = splitContact('rabiz020701@gmail.com / 01054991067', '')
  check('연락처 나누기(D-182): "메일 / 전화" 한 칸 → 휴대폰 010-5499-1067 · 이메일', a.phone === '010-5499-1067' && a.email === 'rabiz020701@gmail.com', JSON.stringify(a))
  const b = splitContact('010-1234-5678, kim@corp.co.kr', 'other@x.com')
  check('연락처 나누기(D-182): 이메일 칸이 이미 있으면 그대로 두고 휴대폰만 정리', b.phone === '010-1234-5678' && b.email === 'other@x.com', JSON.stringify(b))
  const c = splitContact('', '01098765432')
  check('연락처 나누기(D-182): 이메일 칸에 전화만 → 휴대폰으로', c.phone === '010-9876-5432' && c.email === '', JSON.stringify(c))
  const d = splitContact('02-555-1234', 'lee@corp.kr')
  check('연락처 나누기(D-182): 나눌 것이 없으면 그대로', d.phone === '02-555-1234' && d.email === 'lee@corp.kr', JSON.stringify(d))
  const e = splitContact('', 'park@corp.kr 010 2222 3333')
  check('연락처 나누기(D-182): 이메일 칸에 메일 + 전화 → 둘로', e.email === 'park@corp.kr' && e.phone === '010-2222-3333', JSON.stringify(e))
  check('연락처 나누기(D-182): 빈 칸은 빈 칸', JSON.stringify(splitContact('', '')) === JSON.stringify({ phone: '', email: '' }))
}

console.log(`\nclient-ops-stage2: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
console.log('CLIENT_OPS_STAGE2_PASS')
