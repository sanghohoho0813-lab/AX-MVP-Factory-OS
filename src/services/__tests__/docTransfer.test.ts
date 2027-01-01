/**
 * D-1083 이름이 다른 회사 서류 — 값은 묻고 · 맞는 업체로 옮기고 · '이 업체 것이 맞아요'.
 * 잘못 온 서류의 매출 · 직원 수가 엉뚱한 업체에 남지 않는지, 옮겨도 두 벌이 되지 않는지, 사람이 적은 값은 그대로인지를 본다.
 */
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true, setTimeout, clearTimeout }

const { docTraceOf, keepDocHere, transferDoc, withoutDocAndTrace, DocMovedError } = await import('../docTransfer')
const { strangerOwner } = await import('../foreignDoc').then((m) => ({ strangerOwner: (text: string, name: string, x: object = {}, method = 'pdf_text') => m.otherNameOf({ key: 'financialStatements', text, method, docSure: true } as never, { companyName: name, businessNumber: '', ...x } as never) }))
const { clientOfMemo, memoOwner, notOurs, strangerMemo } = await import('../docOwner')
const { createClient, listClients, normalizeClientOps, readClientNow, saveClient, withDocument } = await import('../clientOpsService')
const { analyzeUploadedDocs } = await import('../docAutoAnalyze')
const { withUploadSummary } = await import('../docUploadLog')
const { placeReadFile } = await import('../uploadLinkAccept')
const { pendingFacts, readFact, withFactDecisions, withFactValue } = await import('../customerFacts')
const { documentMetaOf } = await import('../clientOpsDocuments')
const { documentStatus } = await import('../clientOpsAlerts')
const { newDocRequest, requestProgress } = await import('../docRequests')
import type { ClientOpsRecord, DocumentKey } from '../../types/clientOps'

let passed = 0
let failed = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) passed++
  else {
    failed++
    console.log(`FAIL  ${name}${got === undefined ? '' : ` — ${JSON.stringify(got).slice(0, 700)}`}`)
  }
}
const TODAY = new Date().toISOString().slice(0, 10)
const rec = (p: Partial<ClientOpsRecord>): ClientOpsRecord => normalizeClientOps({ id: 'a', companyName: '한솔테크(주)', businessNumber: '124-81-00998', representativeName: '박한솔', createdAt: '2026-01-01T00:00:00Z', updatedAt: new Date().toISOString(), ...p })
const FS = (name: string, sales = '4,100,000,000') => `재 무 상 태 표\n제 9(당)기 2026년 12월 31일 현재\n제 8(전)기 2025년 12월 31일 현재\n회사명 : ${name} (단위 : 원)\n과목 제 9(당)기 제 8(전)기\n자산총계 2,400,000,000 2,000,000,000\n부채총계 900,000,000 800,000,000\n자본총계 1,500,000,000 1,200,000,000\n손 익 계 산 서\n제 9(당)기 2026년 1월 1일부터 2026년 12월 31일까지\n회사명 : ${name} (단위 : 원)\nⅠ. 매출액 ${sales} 3,000,000,000\nⅩ. 당기순이익 210,000,000 120,000,000`
const ROS = (name: string) => ['4대보험 사업장 가입자 명부', `사업장명: ${name}`, `발급일시 ${TODAY.replace(/-/g, '.')}`, '성명\t주민등록번호\t자격취득일', ...'가나다라마바사'.split('').map((c, i) => `직원${c}\t8${i}010${1 + i}-1234567\t2020-03-01`)].join('\n')
const HOL = (name: string) => `주 주 명 부\n회사명 : ${name}\n2026년 12월 31일 현재\n성명 주식수 지분율 관계\n김두리 7,000 70% 본인\n이두리 3,000 30% 배우자\n합계 10,000 100%\n1주의 금액 5,000원`
let n = 0
/** 서류 올리기 한 번 — 칸에 넣고 · 읽고 · 기록까지 */
async function put(r: ClientOpsRecord, files: { key: DocumentKey | ''; name: string; text: string }[]): Promise<ClientOpsRecord> {
  let out = r
  for (const f of files) {
    const x = await placeReadFile(out, { id: '', docKey: f.key, docLabel: '', fileName: f.name, fileSize: 100, contentType: '', storagePath: '', uploadedAt: '' }, { text: f.text, method: 'pdf_text' })
    out = withUploadSummary(x.record, x.summary, `up${n++}`)
  }
  return out
}
const val = (r: ClientOpsRecord, k: string) => readFact(r, k)?.value ?? ''

// ① 이름이 또렷이 다른 회사 서류의 값은 바로 넣지 않는다
{
  const a = await put(rec({}), [{ key: 'financialStatements', name: '두리 결산.pdf', text: FS('두리식품 주식회사') }])
  check('S1 다른 회사 재무제표 — 매출 · 순이익 · 절세 현황을 넣지 않고 묻는다', !val(a, 'revenue') && !Object.values(a.taxProfile ?? {}).some(Boolean) && pendingFacts(a).length > 0, [val(a, 'revenue'), a.taxProfile, pendingFacts(a).map((p) => p.label)])
  check('S2 칸에 까닭이 남고 누구 것인지 읽힌다', memoOwner(a.documents.financialStatements.note)?.name === '두리식품 주식회사', a.documents.financialStatements.note)
  const r = await put(rec({}), [{ key: 'payrollRoster', name: '명부.pdf', text: ROS('두리식품 주식회사') }])
  check('S3 다른 회사 명부 — 직원 수 · 지원금 진단을 넣지 않는다', !val(r, 'employeeCount') && r.toolResults.length === 0, [val(r, 'employeeCount'), r.toolResults.length])
  const h = await put(rec({}), [{ key: '', name: '주주명부.pdf', text: HOL('두리식품 주식회사') }])
  check('S4 다른 회사 주주명부 — 주주표를 채우지 않는다', h.shareholderRegister.length === 0, h.shareholderRegister)
  for (const own of ['한솔테크 주식회사', '(주)한솔테크', '㈜ 한솔테크', '한솔테크(주) 대전지점', '주식회사 한솔테크 (박한솔)']) {
    const o = await put(rec({}), [{ key: 'financialStatements', name: '결산.pdf', text: FS(own) }])
    check(`S5 이 회사 이름이면 예전처럼 바로 — ${own}`, val(o, 'revenue') !== '' && !notOurs(o.documents.financialStatements.note), [val(o, 'revenue'), o.documents.financialStatements.note])
  }
  check('S6 사진에서 한 글자 잘못 읽은 이름은 다른 회사가 아니다(글자 PDF 는 묻는다)', strangerOwner(FS('한술테크 주식회사'), '한솔테크(주)', {}, 'ocr') === '' && strangerOwner(FS('한술테크 주식회사'), '한솔테크(주)') !== '')
  check('S7 이름이 안 적힌 재무제표는 묻지 않는다', strangerOwner(FS('').replace(/회사명 : {2}\(단위 : 원\)/g, '(단위 : 원)'), '한솔테크(주)') === '')
  const lead = await put(rec({ companyName: '강하람', representativeName: '', contactName: '강하람', businessNumber: '' }), [{ key: 'financialStatements', name: '결산.pdf', text: FS('하람정밀 주식회사') }])
  check('S9 사람 이름뿐인 새 고객 — 회사 이름을 모르니 다른 회사라고 하지 않는다', !notOurs(lead.documents.financialStatements.note) && val(lead, 'revenue') !== '', lead.documents.financialStatements.note)
  check('S8 업체 이름이 없는 기록은 견주지 않는다', strangerOwner(FS('두리식품 주식회사'), '') === '')
}

// ② 다른 회사 서류로 표시된 칸은 '받은 서류' 가 아니다
{
  const a = await put(rec({}), [{ key: 'financialStatements', name: '두리.pdf', text: FS('두리식품 주식회사') }])
  check('R1 쓸 수 있는 서류로 세지 않는다(받음 표시 · 파일은 그대로)', a.documents.financialStatements.received && !documentStatus('financialStatements', a.documents.financialStatements, TODAY).usable)
  const req = newDocRequest(rec({}), { id: 'r', title: '재무제표', text: '1. 재무제표', today: '2026-01-02', nowIso: '2026-01-02T00:00:00Z' })!
  check('R2 부탁한 재무제표 — 다른 회사 것이 오면 아직 기다린다', requestProgress(a, req, TODAY).got === 0)
  const b = await put(rec({}), [{ key: 'financialStatements', name: '한솔.pdf', text: FS('한솔테크 주식회사') }])
  check('R3 이 회사 것이 오면 받음', requestProgress(b, req, TODAY).got === 1)
}

// ③ 이 서류가 넣은 것만 뺀다
{
  const base = withFactValue(rec({}), 'revenue', '3000000000', { now: '2026-02-01T00:00:00Z', source: 'financialStatements', status: 'confirmed', asOf: '2025년' })
  const a0 = await put(base, [{ key: 'financialStatements', name: '두리.pdf', text: FS('두리식품 주식회사') }])
  const asks = pendingFacts(a0)
  const a = withFactDecisions(a0, asks.map((p) => ({ id: p.id, action: 'accept' as const })), new Date().toISOString())
  const t = docTraceOf(a, 'financialStatements')
  check('T1 물어본 값을 [맞아요] 한 것도 이 서류의 값으로 본다', t.facts.length > 0, t)
  // 바로 들어간 값 — 기록에 그 전 값이 남는다(이 회사 이름으로 읽힌 예전 서류)
  const b0 = rec({ id: 'b', companyName: '한솔테크(주)', employeeCount: '12명' } as Partial<ClientOpsRecord>)
  const b = await put(b0, [{ key: 'financialStatements', name: '결산.pdf', text: FS('한솔테크 주식회사') }, { key: 'payrollRoster', name: '명부.pdf', text: ROS('한솔테크 주식회사') }])
  const tb = docTraceOf(b, 'financialStatements')
  check('T2 재무제표가 넣은 값만 — 명부의 직원 수는 아니다', tb.facts.some((f) => f.key === 'revenue') && !tb.facts.some((f) => f.key === 'employeeCount'), tb.facts.map((f) => f.key))
  const c = withoutDocAndTrace(b, 'financialStatements', true)
  check('T3 빼면 매출 · 절세 현황이 비고 칸도 빈다', !val(c, 'revenue') && !Object.values(c.taxProfile ?? {}).some(Boolean) && !c.documents.financialStatements.fileName && !c.documents.financialStatements.received, [val(c, 'revenue'), c.taxProfile])
  check('T4 다른 서류 · 지원금 진단은 그대로', c.documents.payrollRoster.fileName === '명부.pdf' && c.toolResults.length === b.toolResults.length)
  check('T5 올리기 기록에서도 그 파일 줄만 빠진다', !(c.docUploads ?? []).some((l) => l.placed.some((p) => p.fileName === '결산.pdf')) && (c.docUploads ?? []).some((l) => l.placed.some((p) => p.fileName === '명부.pdf')))
  const edited = withFactValue(b, 'revenue', '9900000000', { now: new Date().toISOString(), source: 'manual', status: 'entered' })
  check('T6 그 뒤 사람이 고친 매출은 그대로', val(withoutDocAndTrace(edited, 'financialStatements', true), 'revenue') === '9900000000')
  check('T7 값을 두기로 하면 파일만 뺀다', val(withoutDocAndTrace(b, 'financialStatements', false), 'revenue') !== '')
  const r = withoutDocAndTrace(b, 'payrollRoster', true)
  check('T8 명부를 빼면 그 명부로 낸 지원금 진단도', r.toolResults.length === 0, r.toolResults.map((x) => x.title))
  // 그 전 값으로 되돌림
  const d0 = withFactValue(rec({ id: 'd' }), 'revenue', '3000000000', { now: '2026-02-01T00:00:00Z', source: 'financialStatements', status: 'confirmed', asOf: '2025년' })
  const d = await put(d0, [{ key: 'financialStatements', name: '새결산.pdf', text: FS('한솔테크 주식회사') }])
  const td = docTraceOf(d, 'financialStatements')
  const back = withoutDocAndTrace(d, 'financialStatements', true)
  check('T9 서류가 바꾼 매출은 그 전 값 · 출처로 돌아간다', val(d, 'revenue') !== '3000000000' ? val(back, 'revenue') === '3000000000' && back.factMeta?.revenue?.source === 'financialStatements' : td.facts.every((f) => f.key !== 'revenue'), [val(d, 'revenue'), val(back, 'revenue'), back.factMeta?.revenue])
  // 올리기 기록이 없는 서류(칸 하나에 직접) — 올린 그때 들어온 같은 출처의 값만
  const at = new Date().toISOString()
  const e0 = withDocument(rec({ id: 'e' }), 'financialStatements', { received: true, fileName: '하나.pdf', fileSize: 1, storagePath: '' })
  const e1 = (await analyzeUploadedDocs(e0, [{ key: 'financialStatements', fileName: '하나.pdf', text: FS('한솔테크 주식회사'), method: 'pdf_text', docSure: true }], { now: at, today: TODAY, makeId: () => `e${n++}` })).record
  const e2 = withFactValue(e1, 'establishedAt', '2018-03-02', { now: '2026-03-01T00:00:00Z', source: 'businessRegistration' })
  check('T10 기록이 없어도 그때 그 서류에서 들어온 값', docTraceOf(e2, 'financialStatements').facts.some((f) => f.key === 'revenue') && !docTraceOf(e2, 'financialStatements').facts.some((f) => f.key === 'establishedAt'))
  const twin = withDocument({ ...e2, customDocuments: [...e2.customDocuments, { id: 'x1', key: 'custom_fs2', label: `${documentMetaOf(e2, 'financialStatements').label} (2)` } as never], documents: { ...e2.documents, custom_fs2: { ...e2.documents.financialStatements, fileName: '둘.pdf' } } as never }, 'custom_fs2' as DocumentKey, { uploadedAt: e2.documents.financialStatements.uploadedAt })
  // D-1104 결산 줄만은 나온 파일 이름이 남아 있어 안다 — 그 파일 것만
  const t11 = docTraceOf(twin, 'financialStatements').facts.map((f) => f.key)
  const t11b = docTraceOf(twin, 'custom_fs2' as DocumentKey).facts.map((f) => f.key)
  check('T11 같은 때 같은 종류를 둘 올렸으면 어느 것의 값인지 몰라 지우지 않는다(파일 이름이 남은 결산 줄만 그 파일과 함께)', t11.length > 0 && t11.every((k) => /^cf:결산 20\d{2}년$/.test(k)) && t11b.length === 0, [t11, t11b])
}

// ④ 옮기기 — 두 벌 0 · 되돌리기 · 그 사이 바뀐 칸
{
  store.clear()
  const mk = async (p: Partial<ClientOpsRecord>) => {
    const c = await createClient(null, { companyName: p.companyName ?? '', representativeName: p.representativeName ?? '' } as never)
    return saveClient({ ...c, ...p, id: c.id })
  }
  let a = await mk({ companyName: '한솔테크(주)', businessNumber: '124-81-00998' })
  const b = await mk({ companyName: '두리식품(주)', businessNumber: '' })
  a = await saveClient(await put(a, [{ key: 'financialStatements', name: '두리 결산.pdf', text: FS('두리식품 주식회사') }]))
  const st = a.documents.financialStatements
  const all = await listClients(null)
  const to = clientOfMemo(memoOwner(st.note)!, all, a.id)
  check('M1 서류에 적힌 회사가 등록돼 있으면 그 업체를 짚는다', to?.id === b.id, to?.companyName)
  const move = { workspaceId: null, fromId: a.id, toId: b.id, key: 'financialStatements' as DocumentKey, storagePath: '', fileName: st.fileName, takeFacts: true }
  const out = await transferDoc(move)
  const [a2, b2] = [(await readClientNow(null, a.id))!, (await readClientNow(null, b.id))!]
  check('M2 받는 업체 같은 칸에 한 벌 · 이 업체 칸은 빔', b2.documents.financialStatements.fileName === '두리 결산.pdf' && !a2.documents.financialStatements.fileName && out.key === 'financialStatements', [b2.documents.financialStatements, a2.documents.financialStatements])
  check('M3 옮긴 서류에는 다른 회사 표시가 없다 · 올린 때는 그대로', !notOurs(b2.documents.financialStatements.note) && b2.documents.financialStatements.uploadedAt === st.uploadedAt, b2.documents.financialStatements)
  check('M4 묻고 있던 값도 이 업체에서 사라진다', pendingFacts(a2).length === 0, pendingFacts(a2).map((p) => p.label))
  check('M5 두 업체 활동 기록에 한 줄씩', a2.activity.some((x) => x.text.includes('다른 업체 서류라 옮김')) && b2.activity.some((x) => x.text.includes('옮겨 온 서류')))
  check('M6 기록에 다른 업체 이름을 적지 않는다', ![...a2.activity, ...b2.activity].some((x) => x.text.startsWith('다른 업체') && /한솔테크\(주\)|두리식품\(주\)/.test(x.text)))
  await out.undo()
  const [a3, b3] = [(await readClientNow(null, a.id))!, (await readClientNow(null, b.id))!]
  check('M7 되돌리면 그대로 — 파일 · 표시 · 물음', a3.documents.financialStatements.fileName === '두리 결산.pdf' && notOurs(a3.documents.financialStatements.note) && pendingFacts(a3).length === pendingFacts(a).length && !b3.documents.financialStatements.fileName && !b3.documents.financialStatements.received, [a3.documents.financialStatements, b3.documents.financialStatements])
  // 받는 쪽에만 들어가고 끊긴 뒤 다시 — 한 벌
  await saveClient(withDocument((await readClientNow(null, b.id))!, 'financialStatements', { received: true, fileName: st.fileName, fileSize: st.fileSize, storagePath: '', uploadedAt: st.uploadedAt }))
  const again = await transferDoc(move)
  const b4 = (await readClientNow(null, b.id))!
  check('M8 끊겼다 다시 누르면 이어서 — 두 벌 0', Object.values(b4.documents).filter((d) => d?.fileName === st.fileName).length === 1 && !(await readClientNow(null, a.id))!.documents.financialStatements.fileName && again.key === 'financialStatements')
  await again.undo()
  check('M9 이어 한 옮기기도 되돌리면 한 벌', !!(await readClientNow(null, a.id))!.documents.financialStatements.fileName && !(await readClientNow(null, b.id))!.documents.financialStatements.fileName)
  // 받는 쪽에 이미 재무제표가 있으면 덮지 않는다
  await saveClient(withDocument((await readClientNow(null, b.id))!, 'financialStatements', { received: true, fileName: '두리 작년.pdf', fileSize: 7, storagePath: '' }))
  const second = await transferDoc(move)
  const b5 = (await readClientNow(null, b.id))!
  check('M10 받는 칸에 다른 파일이 있으면 (2) 칸 — 덮지 않는다', b5.documents.financialStatements.fileName === '두리 작년.pdf' && second.label.includes('(2)') && b5.documents[second.key].fileName === st.fileName, second.label)
  // 그 사이 칸이 바뀌었다
  let moved = false
  try {
    await transferDoc(move)
  } catch (e) {
    moved = e instanceof DocMovedError
  }
  check('M11 이미 옮긴 칸을 또 누르면 멈춘다', moved)
}

// ⑤ '이 업체 것이 맞아요'
{
  store.clear()
  let a = await createClient(null, { companyName: '한솔가게', representativeName: '박한솔' } as never)
  a = await saveClient(await put(a, [{ key: 'financialStatements', name: '결산.pdf', text: FS('하람유통 주식회사') }]))
  const asked = pendingFacts(a).length
  const out = await keepDocHere(null, a.id, 'financialStatements')
  check('K1 표시가 사라지고 묻던 값이 들어간다', !notOurs(out.record.documents.financialStatements.note) && val(out.record, 'revenue') !== '' && out.entered > 0 && asked > 0, [out.entered, val(out.record, 'revenue')])
  check('K2 그 이름을 기억한다 · 저장해도 남는다', (await readClientNow(null, a.id))?.docNames?.join() === '하람유통 주식회사')
  const next = await put((await readClientNow(null, a.id))!, [{ key: 'payrollRoster', name: '명부.pdf', text: ROS('하람유통 주식회사') }])
  check('K3 다음부터 그 이름은 묻지 않는다', val(next, 'employeeCount') === '7' && next.toolResults.length === 1, [val(next, 'employeeCount'), next.documents.payrollRoster.note])
  check('K4 또 다른 이름은 여전히 묻는다', notOurs((await put(next, [{ key: '', name: '주주.pdf', text: HOL('모르는회사 주식회사') }])).documents[Object.keys(next.documents).at(-1) as DocumentKey]?.note) || (await put(next, [{ key: '', name: '주주.pdf', text: HOL('모르는회사 주식회사') }])).shareholderRegister.length === 0)
}

// ⑥ 칸 메모 읽기
{
  check('O1 표시 뒤 사람이 적은 메모가 붙어도 읽는다', memoOwner(`${strangerMemo('두리식품(주)')} · 원본 대조함`)?.name === '두리식품(주)')
  check('O2 보통 메모는 표시가 아니다', memoOwner('대표님이 카톡으로 보냄') === null && !notOurs(undefined))
  check('O3 같은 이름의 업체가 둘이면 짚지 않는다', clientOfMemo({ name: '두리식품', no: '', sure: false }, [rec({ id: 'x', companyName: '두리식품(주)' }), rec({ id: 'y', companyName: '두리식품 주식회사' })], 'a') === null)
  check('O4 보관한 업체는 짚지 않는다', clientOfMemo({ name: '두리식품', no: '', sure: false }, [rec({ id: 'x', companyName: '두리식품(주)', archivedAt: '2026-01-01T00:00:00Z' })], 'a') === null)
}

console.log(`\ndoctransfer: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
