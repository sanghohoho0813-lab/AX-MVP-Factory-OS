/** D-1052 업무 하는 순서 — 적기 · 끝내기 · 다음 고객에게 가져오기 · 기한 · 이번 달 알리기 · 두 기기 */
const store = new Map<string, string>()
const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 }
Object.assign(globalThis, { localStorage: ls, sessionStorage: ls, window: { location: { search: '', pathname: '/', href: 'http://x/' }, localStorage: ls, sessionStorage: ls, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true } })

import type { ClientOpsRecord } from '../../types/clientOps'
const { normalizeClientOps, withService } = await import('../clientOpsService')
const { STEP_MAX, cleanStep, lastSteps, ordersFor, starterSteps, stepCount, stepLines, stepsDoneIn, stepsFromText, withStepDone, withOrders, withStepDue, withSteps } = await import('../workSteps')
const { contractCloseDraft, withContractClose } = await import('../salesContract')
const { withPitchStart } = await import('../pitchFollow')
const { PITCH_START_NEXT } = await import('../pitchState')
const { buildClientAlerts } = await import('../clientOpsAlerts')
const { buildClientSchedule } = await import('../clientOpsSchedule')
const { serviceLine } = await import('../serviceLine')
const { mergeClientEdits } = await import('../clientMerge')
const { buildMonthNews } = await import('../monthNews')
const { SERVICES } = await import('../../content/clientOpsCatalog')

let pass = 0
let fail = 0
const check = (n: string, c: boolean, d?: unknown) => {
  if (c) pass++
  else {
    fail++
    console.log('✗', n, d === undefined ? '' : JSON.stringify(d).slice(0, 900))
  }
}
const T = '2027-01-20'
const K = SERVICES.find((s) => /벤처|인증/.test(s.label))?.key ?? SERVICES[0].key
const NAME = SERVICES.find((s) => s.key === K)!.label
const rec = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '박한솔', status: 'active', contract: { signedAt: '2026-12-01' }, ...over } as never)

/* 적기 */
check('W1 번호 · 글머리표 · 체크 표시는 떼고 · 빈 줄 · 같은 줄은 뺀다', stepLines('1. 서류 받기\n2) 신청서 쓰기\n\n- 신청하기\n✓ 신청하기\n[ ] 결과 확인\n③ 마무리').join('|') === '서류 받기|신청서 쓰기|신청하기|결과 확인|마무리', stepLines('1. 서류 받기\n2) 신청서 쓰기\n\n- 신청하기\n✓ 신청하기\n[ ] 결과 확인\n③ 마무리'))
check('W1b 숫자로 시작하는 일은 그대로 — 2차 보완 · 3년치 재무제표 · 1월 신고', ['2차 보완 내기', '3년치 재무제표 받기', '1월 신고', '10명 명단 받기'].every((t) => cleanStep(t) === t), ['2차 보완 내기', '3년치 재무제표 받기', '1월 신고', '10명 명단 받기'].map(cleanStep))
const base = withSteps(withService(rec(), K, { status: 'in_progress' }), K, stepsFromText('서류 받기\n신청서 쓰기\n신청하기'))
check('W2 적으면 다음 할 일 = 첫 걸음 · 저장하고 다시 읽어도 그대로', base.services[K].nextStep === '서류 받기' && normalizeClientOps(JSON.parse(JSON.stringify(base))).services[K].steps?.length === 3, base.services[K])

/* 끝내기 */
const s0 = base.services[K].steps!
const one = withStepDone(base, K, s0[0].id, T, NAME)
check('W3 끝내면 끝낸 날 · 다음 걸음이 다음 할 일 · 활동 기록 한 줄', one.services[K].steps![0].doneOn === T && one.services[K].nextStep === '신청서 쓰기' && one.activity[0].text === `${NAME} — 서류 받기 끝냄` && stepCount(one.services[K])!.done === 1, [one.services[K], one.activity[0]])
const undo = withStepDone(one, K, s0[0].id, null, NAME)
check('W3b 잘못 눌러 거두면 — 끝낸 날 · 활동 한 줄이 같이 사라진다', !undo.services[K].steps![0].doneOn && undo.services[K].nextStep === '서류 받기' && undo.activity.length === base.activity.length, undo.activity)
check('W3c 두 번 눌러도 한 번', withStepDone(one, K, s0[0].id, T, NAME) === one)
const cold = withStepDone(withSteps(rec(), K, stepsFromText('서류 받기\n신청하기')), K, 'x', T, NAME)
check('W3d 없는 걸음은 아무 일도', cold.services[K].status === 'not_started')
const warm = withSteps(rec(), K, stepsFromText('서류 받기\n신청하기'))
const warmed = withStepDone(warm, K, warm.services[K].steps![0].id, T, NAME)
check('W3e 시작 전 업무의 걸음을 끝내면 업무는 진행 중 · 회신 대기 · 보류는 그대로', warmed.services[K].status === 'in_progress' && !!warmed.services[K].startedAt && withStepDone(withService(warm, K, { status: 'on_hold' }), K, warm.services[K].steps![0].id, T, NAME).services[K].status === 'on_hold')
const all = s0.reduce((r, s) => withStepDone(r, K, s.id, T, NAME), base)
check('W4 모두 끝내면 — 업무는 저절로 완료가 되지 않고 · 완료로 바꾸라고 알린다', all.services[K].status === 'in_progress' && all.services[K].nextStep === '' && buildClientAlerts(all, T).some((a) => a.kind === 'no_next_step' && /모두 끝냈습니다/.test(a.title)), buildClientAlerts(all, T).map((a) => a.title))

/* 고치기 */
const edited = stepsFromText('서류 받기\n신청서 쓰고 검토받기\n신청하기', one.services[K].steps)
check('W5 글을 고쳐도 끝낸 날은 그대로 · 같은 자리의 글만 바뀐 걸음은 같은 걸음', edited[0].doneOn === T && edited[1].id === s0[1].id && edited[1].text === '신청서 쓰고 검토받기' && edited[2].id === s0[2].id, edited)
const mid = stepsFromText('서류 받기\n대표님 확인\n신청서 쓰기\n신청하기', one.services[K].steps)
check('W5b 가운데 끼우면 새 걸음 하나만 · 끝낸 표시가 다른 일로 옮겨 붙지 않는다', mid.length === 4 && mid[0].doneOn === T && !mid[1].doneOn && ![s0[0].id, s0[1].id, s0[2].id].includes(mid[1].id) && mid[2].id === s0[1].id, mid)
const swap = stepsFromText('전화드리기\n신청서 쓰기', one.services[K].steps)
check('W5c 끝낸 걸음을 지우고 새로 적은 걸음 — 끝낸 표시가 붙지 않는다', !swap[0].doneOn, swap)
check('W5d 차례를 바꿔도 끝낸 날은 따라간다', stepsFromText('신청하기\n서류 받기\n신청서 쓰기', one.services[K].steps).find((s) => s.text === '서류 받기')?.doneOn === T)
check('W5e 스무 개까지', stepsFromText(Array.from({ length: 30 }, (_, i) => `할 일 ${i}`).join('\n')).length === STEP_MAX)
const off = withSteps(one, K, [])
check('W6 모두 지우면 순서를 거두고 — 다음 할 일은 한 줄로 남는다', off.services[K].steps === undefined && off.services[K].nextStep === '신청서 쓰기' && normalizeClientOps(JSON.parse(JSON.stringify(off))).services[K].steps === undefined, off.services[K])

/* 다음 고객에게 */
const other = rec({ id: 'c2', companyName: '다움에너지' })
const older = { ...withSteps(withService(rec({ id: 'c3', companyName: '옛날산업' }), K, { status: 'done' }), K, stepsFromText('옛 순서')), updatedAt: '2025-01-01T00:00:00Z' }
older.services[K] = { ...older.services[K], startedAt: '2025-01-01T00:00:00Z', completedAt: '2025-02-01T00:00:00Z' }
const last = lastSteps([older, one, other], K, 'c2')
check('W7 다음 고객 — 가장 최근에 이 업무를 한 고객의 순서 · 글만(끝낸 날 0)', last?.name === '한솔테크(주)' && last.steps.join('|') === '서류 받기|신청서 쓰기|신청하기', last)
check('W7b 이 고객 자신 것은 세지 않는다 · 없으면 없음', lastSteps([one], K, 'c1') === null && lastSteps([other], K, 'c1') === null)
check('W7c 처음엔 업무 이름에 맞는 보통 순서(고쳐 쓰라고)', starterSteps('벤처기업확인')[0] === '서류 받기' && starterSteps('세무 특강')[0] === '날짜 정하기' && starterSteps('월 자문')[0] === '자료 받기' && starterSteps('홈페이지 제작')[1] === '초안 만들기' && starterSteps('정책자금').includes('신청하시는 날 챙기기'))
check('W7d 신청 · 출원은 우리가 하는 일로 적지 않는다(노무사 · 변리사 · 대표님)', starterSteps('고용지원금').includes('대표님이 신청하시는 날 챙기기') && starterSteps('특허').includes('변리사에게 전달하기') && starterSteps('경정청구').includes('세무사와 확인하기') && ['고용지원금', '특허', '경정청구', '정책자금', '벤처기업확인', '연구소'].every((x) => !starterSteps(x).some((s) => /^(?:신청하기|신청서 쓰기|출원하기|신고하기)$/.test(s))))

/* 언제까지 */
const due = withStepDue(one, K, s0[1].id, '2027-01-18')
const alerts = buildClientAlerts(due, T).filter((a) => a.id.includes(':step:'))
check('W8 지금 할 걸음의 날이 지났으면 오늘에 알린다', alerts.length === 1 && alerts[0].kind === 'task_overdue' && alerts[0].title === `${NAME} — 신청서 쓰기 2일 지났습니다`, alerts)
check('W8b 일정에도 한 줄 · 끝낸 걸음은 없다', buildClientSchedule(due, T).filter((e) => e.id.includes(':step:')).length === 1 && buildClientSchedule(withStepDone(due, K, s0[1].id, T, NAME), T).filter((e) => e.id.includes(':step:')).length === 0)
check('W8c 업무 마감과 같은 날이면 두 줄로 말하지 않는다', buildClientAlerts(withService(due, K, { dueDate: '2027-01-18' }), T).filter((a) => a.serviceKey === K && a.kind === 'task_overdue').length === 1 && buildClientSchedule(withService(due, K, { dueDate: '2027-01-18' }), T).filter((e) => e.serviceKey === K).length === 1)
check('W8d 업무를 끝냈으면 걸음 기한은 조용하다', buildClientAlerts(withService(due, K, { status: 'done' }), T).every((a) => !a.id.includes(':step:')) && buildClientSchedule(withService(due, K, { status: 'done' }), T).every((e) => !e.id.includes(':step:')))
check('W8e 한 줄 — 몇 걸음 왔는지 · 다음 · 언제까지', /3개 중 1개 끝/.test(serviceLine(due, K, T).parts.join(' · ')) && /다음: 신청서 쓰기 1\/18까지/.test(serviceLine(due, K, T).parts.join(' · ')), serviceLine(due, K, T).parts)

/* 고객에게 알리기 */
const news = buildMonthNews(one, [], T, '2027-01')
const line = news.lines.find((l) => l.id.startsWith('did-step:'))
check('W9 이번 달 알리기 — 끝낸 걸음은 꺼 둔 채(까닭과 함께)', !!line && line.on === false && /서류 받기 \(1\/20\)/.test(line.text) && !!line.why, news.lines)
check('W9b 기간 밖은 없다', stepsDoneIn(one, '2027-02-01', '2027-02-31').length === 0 && stepsDoneIn(one, '2027-01-01', '2027-01-31').length === 1)

/* 두 기기 */
const mine = withStepDone(base, K, s0[0].id, T, NAME)
const theirs = { ...withStepDone(base, K, s0[1].id, '2027-01-19', NAME), updatedAt: '2027-01-20T05:00:00Z' }
const m = mergeClientEdits(base, mine, theirs)
check('W10 두 기기에서 서로 다른 걸음을 끝냈으면 — 둘 다 남고 · 고르기 판 없음 · 다음은 셋째', m.conflicts.length === 0 && m.merged.services[K].steps!.filter((s) => s.doneOn).length === 2 && m.merged.services[K].nextStep === '신청하기', [m.conflicts, m.merged.services[K]])
const plain = withService(rec(), K, { nextStep: '가' })
const p2 = mergeClientEdits(plain, withService(plain, K, { nextStep: '나' }), withService(plain, K, { nextStep: '다' }))
check('W10b 순서가 없는 업무의 한 줄은 예전처럼 고르게', p2.conflicts.some((c) => c.path.endsWith('.nextStep')))
check('W11 못 읽는 줄은 버리고 · 같은 id 는 하나', normalizeClientOps({ ...JSON.parse(JSON.stringify(base)), services: { ...JSON.parse(JSON.stringify(base.services)), [K]: { ...base.services[K], steps: [{ id: 'a', text: '하나', doneOn: '엉뚱' }, { id: 'a', text: '둘' }, { text: '셋' }, null, { id: 'b', text: '  ' }] } } }).services[K].steps?.map((s) => `${s.text}${s.doneOn ?? ''}`).join() === '하나')

/* D-1056 업무를 시작할 때 지난번 순서도 */
const past = withSteps(withService(rec({ id: 'c9', companyName: '미래테크(주)', representativeName: '최미래' }), K, { status: 'in_progress' }), K, stepsFromText('서류 받기\n미래테크 공장 방문\n최 미래 대표님 인감 받기\n신청하기'))
const fresh = rec({ id: 'c8', companyName: '새손님(주)', status: 'waiting' as never, contract: {} as never })
const o = ordersFor([past, fresh], fresh, [K])
check('W12 지난번 순서 — 그 고객 이름(회사 · 대표)이 든 걸음은 빼고', o.length === 1 && o[0].name === '미래테크(주)' && o[0].steps.join('|') === '서류 받기|신청하기', o)
check('W12b 적어 둔 다음 할 일 · 순서가 있으면 없음 · 저절로 적힌 한 줄은 빈 것으로 · 하던 적 없는 업무도 없음', ordersFor([past], withService(fresh, K, { nextStep: '전화하기' }), [K]).length === 0 && ordersFor([past], past, [K]).length === 0 && ordersFor([past], withService(fresh, K, { nextStep: PITCH_START_NEXT }), [K]).length === 1 && ordersFor([past], fresh, [SERVICES.find((x) => x.key !== K)!.key]).length === 0)
const d0 = { ...contractCloseDraft(fresh, { today: T } as never), services: [K] }
const closed = withContractClose(fresh, { ...d0, orders: o }, '2027-01-20T03:00:00.000Z')
check('W13 계약하면 진행 중 + 순서 + 다음 할 일 = 첫 걸음', closed.services[K].status === 'in_progress' && closed.services[K].steps?.map((x) => x.text).join('|') === '서류 받기|신청하기' && closed.services[K].nextStep === '서류 받기' && closed.services[K].steps.every((x) => !x.doneOn && !x.due), closed.services[K])
check('W13b 끄면(넘기지 않으면) 예전 그대로', !withContractClose(fresh, d0, '2027-01-20T03:00:00.000Z').services[K].steps)
check('W13c 두 번 저장해도 한 벌 · 그 사이 적은 순서는 그대로', withOrders(closed, o).services[K].steps?.length === 2 && withOrders(withSteps(closed, K, stepsFromText('내 순서')), o).services[K].steps?.[0].text === '내 순서')
const started = withPitchStart(rec({ id: 'c7' }), [K], o)
check('W14 이어 하기 창도 같은 길 — 고른 업무에만', started.started.length === 1 && started.next.services[K].steps?.length === 2 && started.next.services[K].nextStep === '서류 받기' && !withPitchStart(rec({ id: 'c7' }), [], o).next.services[K]?.steps)
check('W14b 시작하지 않은 업무에는 넣지 않는다', !withOrders(rec({ id: 'c6' }), o).services[K]?.steps)

console.log(`worksteps: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
