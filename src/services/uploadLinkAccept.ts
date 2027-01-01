/**
 * L-41 · D-652 업체 대표가 올리기 링크로 보낸 파일 → 이 업체 서류함 칸으로.
 *
 * 서류 올리기(D-144)와 같은 길을 쓴다 — 칸 정하기(cellForPlacement: 덮지 않고 '(2)' 칸) → 받음 · 파일 → 글자 읽어 회사 정보 채우기
 * (analyzeUploadedDocs: 검산 · 다른 회사 · 이미 적힌 값과 다르면 묻기 그대로).
 *  - 업체 대표가 고른 칸이 있으면 그 칸 — 다만 **글자가 다른 서류라고 분명히 말하면 글자를 따른다**(D-1038).
 *    예전에는 재무제표 칸에 납세증명서를 올려도 '재무제표 받음' 이 되고 고객에게 '모두 잘 받았습니다' 가 나갔다.
 *  - 다른 회사 서류(사업자등록번호가 확실히 다름)는 '기타 · 확인 필요 · 다른 회사' 칸에 까닭과 함께(서류 올리기와 같은 규칙 D-476).
 *  - 여러 서류를 한 PDF 로 합쳐 보냈으면 쪽마다 그 서류 칸에도(D-386 과 같은 규칙).
 *  - '그 밖의 서류' 면 글자 · 이름으로 칸을 정한다(못 정하면 '기타 · 확인 필요').
 *  - 파일은 이미 보관함에 있다 — 다시 올리지 않고 경로만 칸에 건다.
 *  - 저장은 하지 않는다(부르는 쪽이 그때의 최신 기록에 얹어 저장).
 */
import type { ClientOpsRecord, DocumentKey } from '../types/clientOps'
import type { UploadedFile } from './uploadLink'
import type { DocumentMeta } from '../content/clientOpsCatalog'
import { allDocumentMetas } from './clientOpsDocuments'
import { withDocument } from './clientOpsService'
import { cellForPlacement } from './docPlacementApply'
import { KNOWN_EXTRA_DOCS, OTHER_DOC_LABEL, placeDocument, type DocPlacement } from './docClassify'
import { pagesLabel, splitBundle, type BundlePart } from './docBundle'
import { companyNoAnchor, foreignDocOf, type ForeignDoc } from './foreignDoc'
import { readStoredText } from './docStoredText'
import { nowIso, todayLocalDate } from '../lib/appClock'
import { josa } from '../lib/josa'
import { generateId } from '../storage/localStore'
import type { ReadMethod } from './docAutoFill'
import type { DocBatchSummary } from './docAutoAnalyze'

/** 서류함 폴더 보기에서 모아 보이는 이름 */
export const UPLOAD_LINK_FOLDER = '고객이 올린 서류'

const bare = (label: string) => label.replace(/\(\d+\)\s*$/, '').replace(/[\s·ㆍ.,:_()（）[\]-]/g, '')

/** 이름이 거의 같아도 다른 서류인 짝 */
const APART: readonly (readonly [RegExp, RegExp])[] = [
  [/부동산|토지|건물/, /법인|회사/],
  [/법인/, /개인/],
  [/매출/, /매입/],
  [/이사회/, /주주총회/],
  [/완납|납부/, /명부|가입자|득실/],
]

/** 두 이름이 같은 서류를 다르게 부른 것인가 — '임대차계약서 사본' ↔ '부동산 임대차 계약서'(이어진 세 글자 이상이 같다) */
function alikeName(a: string, b: string): boolean {
  const x = bare(a)
  const y = bare(b)
  if (!x || !y) return false
  if (APART.some(([p, q]) => (p.test(x) && q.test(y) && !q.test(x) && !p.test(y)) || (q.test(x) && p.test(y) && !p.test(x) && !q.test(y)))) return false
  if (x.includes(y) || y.includes(x)) return true
  // '…증명서 · …의사록 · …합계표 · 4대보험 … · 대표자 …' 처럼 갈래를 이르는 말만 같은 것은 같은 서류가 아니다(이사회 ↔ 주주총회 의사록 · 매출처 ↔ 매입처 합계표)
  const core = (s: string) => s.replace(/증명서|증명원|증명|확인서|확인원|계약서|신고서|의사록|합계표|세금계산서|명세서|(?:4대)?(?:사회)?보험|건강보험|대표자|대표이사|사업자|원천징수|처별|사본|원본|최근|개년|\d+/g, '')
  const p = core(x)
  const q = core(y)
  if (p.length > 1 && q.length > 1 && (p.includes(q) || q.includes(p))) return true
  for (let i = 0; i + 3 <= p.length; i += 1) if (q.includes(p.slice(i, i + 3))) return true
  return false
}

/** 국세 · 지방세는 이름이 비슷해도 다른 서류다 */
const localTax = (label: string) => /지방세/.test(label)

/**
 * 고객이 고른 칸과 글자가 말하는 서류가 분명히 다른가.
 * 다르다고 하는 것은 우리가 아는 서류로 확실히 읽혔을 때만 — 처음 보는 제목이면 고객이 고른 칸을 믿는다.
 */
export function clearlyOther(pick: DocumentMeta, said: DocPlacement): boolean {
  if (!said.sure) return false
  if (said.kind === 'existing' && said.key === pick.key) return false
  if (bare(said.label) === bare(pick.label)) return false
  const known = said.kind === 'existing' ? true : KNOWN_EXTRA_DOCS.some((k) => bare(k.label) === bare(said.label))
  if (!known) return false
  if (localTax(said.label) !== localTax(pick.label) && /납세증명/.test(bare(said.label)) && /납세증명/.test(bare(pick.label))) return true
  return !alikeName(pick.label, said.label)
}

/** 칸 정하기 — 고른 칸(있으면) > 업체 대표가 고른 칸(글자가 다른 서류라고 하면 그 서류 칸) > 글자 · 이름으로 */
export function placementForUpload(
  record: Pick<ClientOpsRecord, 'customDocuments'>,
  file: Pick<UploadedFile, 'docKey' | 'docLabel' | 'fileName'>,
  read: { text: string },
  chosenKey?: DocumentKey | '',
): DocPlacement & { /** 고객이 고른 칸 이름 — 글자를 따라 다른 칸에 넣었을 때만 */ askedAs?: string } {
  const metas = allDocumentMetas(record)
  const pick = chosenKey || file.docKey
  const hit = pick ? metas.find((m) => m.key === pick) : undefined
  if (hit) {
    // 파일 이름은 근거로 쓰지 않는다 — 글자만
    const said = read.text ? placeDocument({ text: read.text, fileName: '' }, metas) : null
    const other = said ? clearlyOther(hit, said) : false
    // 컨설턴트가 직접 바꿔 고른 칸은 그대로 따른다 — 고객이 고른 칸만 글자와 견준다
    if (said && other && (!chosenKey || chosenKey === file.docKey)) return { ...said, askedAs: hit.label }
    return {
      kind: 'existing',
      key: hit.key,
      label: hit.label,
      sure: true,
      reason: chosenKey ? '직접 고른 칸' : '업체 대표가 고른 칸',
      // 발급일 · 유효기간 끝은 글자에서만 — 다른 서류의 날짜는 옮기지 않는다
      issuedAt: other ? null : (said?.issuedAt ?? null),
      validUntil: other ? null : (said?.validUntil ?? null),
    }
  }
  if (read.text || file.fileName) return placeDocument({ text: read.text, fileName: file.fileName }, metas)
  return { kind: 'new', label: OTHER_DOC_LABEL, sure: false, reason: '제목을 찾지 못함', issuedAt: null }
}

/** 칸에 넣은 기록 · 넣은 칸 · 회사 정보 채운 수 */
export function withUploadedFile(
  record: ClientOpsRecord,
  file: UploadedFile,
  placement: DocPlacement,
  note = '',
): { record: ClientOpsRecord; key: DocumentKey; label: string; numbered: boolean } {
  const cell = cellForPlacement(record, placement, new Set())
  const next = withDocument(cell.record, cell.key, {
    received: true,
    fileName: file.fileName,
    fileSize: file.fileSize,
    storagePath: file.storagePath,
    issuedAt: placement.issuedAt ?? '',
    validUntil: placement.validUntil ?? undefined,
    folderPath: UPLOAD_LINK_FOLDER,
    ...(note ? { note } : {}),
  })
  return { record: next, key: cell.key, label: cell.label, numbered: cell.numbered }
}

export interface PlacedUpload {
  record: ClientOpsRecord
  key: DocumentKey
  label: string
  entered: number
  /** 고객이 고른 칸과 다른 서류였다 — 고객이 고른 칸 이름 */
  askedAs: string
  /** 다른 회사 서류 같다 */
  foreign: boolean
  /** 업체 기록 '서류 올리기 기록' 에 남길 것(받은 서류 수 · 확인할 것이 이 기록을 읽는다) */
  summary: DocBatchSummary
}

const shortName = (fileName: string) => fileName.replace(/\.[A-Za-z0-9]{1,5}$/, '').slice(0, 24)

/**
 * 파일 하나를 칸에 넣고 글자를 읽어 회사 정보까지 — 클라우드에서만(파일 글자는 보관함에서 받아 읽는다).
 * 읽기가 안 되면 칸에만 넣는다(파일 이름으로 칸을 정한다).
 */
export async function placeUploadedFile(record: ClientOpsRecord, file: UploadedFile, chosenKey?: DocumentKey | ''): Promise<PlacedUpload> {
  let read: { text: string; method: ReadMethod } = { text: '', method: 'none' }
  try {
    read = await readStoredText(file.storagePath, file.fileName)
  } catch {
    // 못 읽으면 칸만
  }
  return placeReadFile(record, file, read, chosenKey)
}

/** 읽은 글자로 칸에 넣기(시험이 글자를 직접 넣어 본다) */
export async function placeReadFile(record: ClientOpsRecord, file: UploadedFile, read: { text: string; method: ReadMethod }, chosenKey?: DocumentKey | ''): Promise<PlacedUpload> {
  const metas = allDocumentMetas(record)
  // 여러 서류를 한 파일로 — 고객이 고른 서류가 그 안에 있으면 그 칸에 파일을 건다
  const bundle = read.text ? splitBundle(read.text, metas) : null
  const pick = chosenKey || file.docKey
  const isPick = (p: BundlePart) => p.placement.kind === 'existing' && p.placement.key === pick
  const main = bundle ? (bundle.find(isPick) ?? bundle[0]) : null
  const text = main ? main.text : read.text
  const method = read.method
  const chosen = placementForUpload(record, file, { text }, chosenKey)
  const parts = bundle ? bundle.filter((p) => p !== main) : []

  const anchor = companyNoAnchor(record, [{ key: chosen.kind === 'existing' ? chosen.key : '', text, method }, ...parts.map((p) => ({ key: p.placement.kind === 'existing' ? p.placement.key : '', text: p.text, method }))])
  const foreignOf = (key: string, t: string) => (t ? foreignDocOf({ key, text: t, method }, anchor, record.companyName) : null)
  const asForeign = (name: string): DocPlacement => ({ kind: 'new', label: `${OTHER_DOC_LABEL} · 다른 회사 · ${shortName(name)}`, sure: true, reason: '', issuedAt: null })
  const foreignMemo = (f: ForeignDoc) => `다른 회사 서류 같아요 — 사업자등록번호 ${f.no}${f.name ? `(${f.name})` : ''}`

  // 고객이 다른 칸을 골랐어도 사업자등록번호는 그 서류의 제목으로 본다
  const foreign = foreignOf(chosen.kind === 'existing' ? chosen.key : '', text)
  const askedAs = foreign ? '' : (chosen.askedAs ?? '')
  const note = foreign ? foreignMemo(foreign) : askedAs ? `고객이 '${askedAs}' 칸에 올렸지만 글자는 '${chosen.label}' 예요` : ''
  const put = withUploadedFile(record, file, foreign ? asForeign(file.fileName) : chosen, note)
  let rec = put.record
  const other = (label: string) => label.startsWith(OTHER_DOC_LABEL)
  const placed: NonNullable<DocBatchSummary['placed']> = [{ fileName: file.fileName, label: put.label, other: other(put.label), numbered: put.numbered, key: put.key }]
  const docs = [{ key: chosen.kind === 'existing' ? chosen.key : put.key, fileName: file.fileName, text, method, docSure: chosen.sure }]
  const used = new Set<string>([put.key])
  for (const p of parts) {
    const where = `${file.fileName} ${pagesLabel(p)}`
    const pf = foreignOf(p.placement.kind === 'existing' ? p.placement.key : '', p.text)
    const at = pf ? asForeign(where) : p.placement
    const c = cellForPlacement(rec, at, used)
    rec = withDocument(c.record, c.key, { received: true, note: pf ? `${where}에 함께 · ${foreignMemo(pf)}` : `${where}에 함께`, ...(p.placement.issuedAt ? { issuedAt: p.placement.issuedAt } : {}) })
    placed.push({ fileName: where, label: c.label, other: other(c.label), numbered: c.numbered, key: c.key })
    docs.push({ key: at.kind === 'existing' ? at.key : c.key, fileName: where, text: p.text, method, docSure: p.placement.sure })
  }
  const none: DocBatchSummary = { files: 1, entered: [], flagged: [], cretop: null, roster: null, warnings: [], at: nowIso(), placed, before: record }
  const base = { key: put.key, label: put.label, askedAs, foreign: Boolean(foreign) }
  if (read.text.replace(/\s/g, '').length < 10) return { ...base, record: rec, entered: 0, summary: none }
  try {
    const { analyzeUploadedDocs } = await import('./docAutoAnalyze')
    const out = await analyzeUploadedDocs(rec, docs, { now: nowIso(), today: todayLocalDate(), makeId: generateId })
    return { ...base, record: out.record, entered: out.summary.entered.length, summary: { ...out.summary, files: 1, placed, before: record } }
  } catch {
    return { ...base, record: rec, entered: 0, summary: none }
  }
}

/** 한 번에 넣은 파일들의 기록을 한 줄로 */
export function joinUploads(list: readonly DocBatchSummary[]): DocBatchSummary {
  return {
    files: list.reduce((n, x) => n + x.files, 0),
    entered: list.flatMap((x) => x.entered),
    flagged: list.flatMap((x) => x.flagged),
    cretop: [...list].reverse().find((x) => x.cretop)?.cretop ?? null,
    roster: [...list].reverse().find((x) => x.roster)?.roster ?? null,
    warnings: list.flatMap((x) => x.warnings),
    at: nowIso(),
    placed: list.flatMap((x) => x.placed ?? []),
    ...(list[0]?.before ? { before: list[0].before } : {}),
  }
}

/** 넣은 뒤 한 줄 — 고객이 고른 칸과 다르게 넣은 것 · 다른 회사 서류를 먼저 말한다 */
export function acceptNote(list: readonly Pick<PlacedUpload, 'label' | 'askedAs' | 'foreign'>[], record?: Pick<ClientOpsRecord, 'documents' | 'customDocuments'>): string {
  // D-1073 고객이 고른 그 서류가 이미 서류함에 있으면(같이 올리셨거나 전에 받음) '못 받았다' 고 하지 않는다
  const inHand = (label: string) => !!record && allDocumentMetas(record).some((m) => bare(m.label) === bare(label) && record.documents[m.key]?.received)
  const moved = list.filter((x) => x.askedAs)
  const foreign = list.filter((x) => x.foreign).length
  const out: string[] = []
  if (moved.length === 1) out.push(`'${moved[0].askedAs}' 칸에 올라온 것은 '${moved[0].label}' 서류예요${inHand(moved[0].askedAs) ? '' : ` — ${josa(moved[0].askedAs, '은/는')} 아직 못 받은 것으로 뒀어요`}`)
  else if (moved.length) out.push(`칸과 다른 서류 ${moved.length}개는 글자대로 넣었어요(${moved.map((x) => x.label).slice(0, 2).join(' · ')})${moved.every((x) => inHand(x.askedAs)) ? '' : ' — 부탁한 서류는 아직 못 받은 것으로 뒀어요'}`)
  if (foreign) out.push(`다른 회사 서류 같은 것 ${foreign}개는 '확인 필요' 칸에 뒀어요`)
  return out.join(' · ')
}
