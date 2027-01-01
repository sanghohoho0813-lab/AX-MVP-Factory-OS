/**
 * 서류 탭 위 한 줄 — 손볼 것만 센다 (D-147).
 * 확인 필요(기타 칸) · 겹친 서류 · 만료 · 지금 필요한데 없음. 누르면 그 칸으로 간다(차례로 돈다).
 */
import { useEffect, useRef, useState } from 'react'
import { Check, CircleAlert, Copy, FileWarning, FileX, ListChecks, Paperclip } from 'lucide-react'
import type { ReactNode } from 'react'
import { josa } from '../../lib/josa'
import { clientOfMemo, memoOwner } from '../../services/docOwner'
import type { DocShelfSummary } from '../../services/docShelf'
import { allDocumentMetas } from '../../services/clientOpsDocuments'
import { isOtherCell, moveDocTo, moveTargets } from '../../services/docShelf'
import type { ClientOpsRecord, DocumentKey } from '../../types/clientOps'

export function DocShelfBar({ summary, onJump, onReview }: { summary: DocShelfSummary; onJump: (key: DocumentKey) => void; /** D-518 '확인할 정보' — 맞춤 추천의 확인 칸으로 */ onReview?: () => void }) {
  // 같은 칩을 다시 누르면 다음 칸으로
  const turn = useRef<Record<string, number>>({})
  const chip = (id: string, keys: DocumentKey[], label: string, icon: ReactNode, tone: string) => {
    if (keys.length === 0) return null
    return (
      <button
        key={id}
        type="button"
        data-testid={`shelf-${id}`}
        onClick={() => {
          const i = (turn.current[id] ?? 0) % keys.length
          turn.current[id] = i + 1
          onJump(keys[i])
        }}
        className={`tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 font-semibold ${tone}`}
      >
        {icon}
        {label}
      </button>
    )
  }
  const dupKeys = summary.dupGroups.flat()
  const review = summary.review ?? []
  const none = summary.other.length + dupKeys.length + summary.expired.length + summary.missingNow.length + review.length === 0
  const st = summary.stages
  return (
    // D-631 받음 줄과 손볼 것 칩을 한 줄에(좁으면 칩이 아랫줄로) — 한 칸씩 두 줄로 쌓이던 것
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5" data-testid="doc-shelf-wrap">
      {/* D-518 서류 단계 한 줄 — 받음 · 요청함(고객이 아직 안 보냄) · 확인할 정보(읽은 값 확인 전) */}
      {st && st.received + st.requested > 0 && (
        <p className="t-sub flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600" data-testid="doc-stages">
          <span>받음 <b className="font-bold text-slate-900" data-testid="doc-stage-received">{st.received}</b></span>
          {st.requested > 0 && (
            <span>
              · 요청함 <b className="font-bold text-brand-700" data-testid="doc-stage-requested">{st.requested}</b>
            </span>
          )}
          {st.review > 0 && (
            <span>
              · 확인할 정보 <b className="font-bold text-warning-800" data-testid="doc-stage-review">{st.reviewFacts}</b>
            </span>
          )}
          {/* D-659 휴대폰은 글 대신 초록 체크 하나 — 만료 서류가 생기면 '만료 n' 칩이 더해져 글자 수 한도(150)를 넘었다(2026-11-26 전체 화면 자) */}
          {st.review === 0 && st.received > 0 && (
            <span className="inline-flex items-center text-success-700" data-testid="doc-stage-done" title="받은 서류에서 읽은 정보는 모두 확인했어요">
              <Check role="img" aria-label="다 확인함" className="size-4 sm:hidden" />
              <span className="max-sm:hidden">· 다 확인함</span>
            </span>
          )}
        </p>
      )}
    <div className="flex flex-wrap items-center gap-2" data-testid="doc-shelf">
      {none ? (
        <span className="t-sub text-success-700">손볼 서류가 없습니다.</span>
      ) : (
        <>
          <span className="sr-only">손볼 것</span>
          {chip('missing', summary.missingNow, `지금 필요 ${summary.missingNow.length}`, <FileX aria-hidden="true" className="size-4" />, 'border-danger-200 bg-danger-50 text-danger-700')}
          {chip('expired', summary.expired, `만료 ${summary.expired.length}`, <FileWarning aria-hidden="true" className="size-4" />, 'border-danger-200 bg-danger-50 text-danger-700')}
          {review.length > 0 && (
            <button
              key="review"
              type="button"
              data-testid="shelf-review"
              onClick={() => (onReview ? onReview() : onJump(review[0]))}
              className="tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-full border border-warning-200 bg-warning-50 px-3 font-semibold text-warning-800"
            >
              <ListChecks aria-hidden="true" className="size-4" />
              확인할 정보 {st?.reviewFacts ?? review.length}
            </button>
          )}
          {chip('other', summary.other, `무슨 서류인지 확인 ${summary.other.length}`, <CircleAlert aria-hidden="true" className="size-4" />, 'border-warning-200 bg-warning-50 text-warning-800')}
          {chip('dup', dupKeys, `겹친 서류 ${summary.dupGroups.length}묶음`, <Copy aria-hidden="true" className="size-4" />, 'border-slate-300 bg-white text-slate-700')}
        </>
      )}
    </div>
    </div>
  )
}

/**
 * D-1083 '다른 업체 서류 같아요' — 서류에 적힌 회사 이름 · 번호가 이 업체와 다른 칸을 맨 위에 한 줄씩.
 * 새로 올린 것은 값을 넣지 않고 묻는 중이다. 옮기거나 · 이 업체 것이 맞다고 하거나 — 둘 중 하나만 고르면 끝난다.
 */
export function StrangerDocsPanel({
  record,
  others,
  busyKey,
  onTransfer,
  onKeep,
  onDetail,
}: {
  record: ClientOpsRecord
  /** 옮길 수 있는 업체 — 비어 있으면 옮기기 단추를 내지 않는다 */
  others: readonly ClientOpsRecord[]
  busyKey: string
  onTransfer: (key: DocumentKey, toId: string) => void
  onKeep: (key: DocumentKey) => void
  onDetail: (key: DocumentKey) => void
}) {
  const items = allDocumentMetas(record).flatMap((m) => {
    const d = record.documents[m.key]
    const owner = d?.fileName ? memoOwner(d.note) : null
    return owner && d ? [{ key: m.key, label: m.label, file: d.fileName, owner, to: clientOfMemo(owner, others, record.id) }] : []
  })
  if (items.length === 0) return null
  return (
    <section aria-labelledby="stranger-docs-title" data-testid="stranger-docs" data-guide="fn-doc-transfer" className="flex flex-col rounded-(--radius-panel) border border-slate-200 bg-white">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-4 pt-3 pb-2">
        <h3 id="stranger-docs-title" className="t-body font-bold text-slate-900">
          다른 업체 서류 같아요 <span className="text-danger-700">{items.length}개</span>
        </h3>
        <p className="t-sub break-keep text-slate-500">적힌 회사가 이 업체와 달라요</p>
      </div>
      <ul className="flex flex-col divide-y divide-slate-100 border-t border-slate-100">
        {items.map((x) => (
          <li key={x.key} data-stranger-row={x.key} className="flex flex-col gap-2 px-4 py-3">
            <p className="min-w-0">
              <span className="t-body block font-semibold [overflow-wrap:anywhere] text-slate-900">{x.owner.name || x.owner.no}</span>
              <span className="t-sub block [overflow-wrap:anywhere] text-slate-600">{x.owner.sure ? x.file : `${x.label} · ${x.file}`}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {others.length > 0 && (
                <button type="button" disabled={busyKey !== ''} onClick={() => onTransfer(x.key, x.to?.id ?? '')} data-testid={`stranger-move-${x.key}`} className="tap t-sub min-h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold break-keep text-slate-900 hover:bg-slate-50 disabled:opacity-50">
                  {x.to ? `${josa(x.to.companyName || '그 업체', '으로/로')} 옮기기` : '다른 업체로 옮기기'}
                </button>
              )}
              {x.owner.sure ? (
                <button type="button" onClick={() => onDetail(x.key)} className="tap t-sub min-h-11 px-2 font-semibold text-slate-600 hover:underline" data-testid={`stranger-detail-${x.key}`}>
                  자세히
                </button>
              ) : (
                <button type="button" disabled={busyKey !== ''} onClick={() => onKeep(x.key)} data-testid={`stranger-keep-${x.key}`} className="tap t-sub min-h-11 px-2 font-semibold text-slate-600 hover:underline disabled:opacity-50">
                  {busyKey === x.key ? '읽는 중…' : '이 업체 것이 맞아요'}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * D-488 '무슨 서류인지 확인' 모음 — 기타 칸마다 큰 카드(PC 약 310px · 휴대폰 약 670px)가 하나씩이라 여러 개면 한참 내려야 했다(대표).
 * 목차 보기 맨 위 판 하나에 한 줄씩(파일 이름 · 고르기 · 자세히). 고르면 맞는 칸으로 옮기고 그 줄은 사라진다.
 * [자세히] 를 누르면 예전 카드가 목차에 펼쳐진다(파일 교체 · 지우기 · 이름 고치기). 지운 기능 없음.
 */
export function OtherDocsPanel({
  record,
  openKeys,
  onMove,
  onDetail,
}: {
  record: ClientOpsRecord
  /** 카드를 펼친 칸 — 그 칸의 이름표(id)는 카드가 가진다 */
  openKeys: ReadonlySet<string>
  onMove: (next: ClientOpsRecord, to: string, key: DocumentKey) => void
  onDetail: (key: DocumentKey) => void
}) {
  // D-1083 다른 회사 서류로 보이는 것은 바로 위 '다른 업체 서류 같아요' 판에
  const items = allDocumentMetas(record).filter((m) => isOtherCell(m.label) && !!record.documents[m.key]?.fileName && !memoOwner(record.documents[m.key]?.note ?? ''))
  if (items.length === 0) return null
  return (
    <section aria-labelledby="other-docs-title" data-testid="other-docs" className="flex flex-col rounded-(--radius-panel) border border-slate-200 bg-white">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-4 pt-3 pb-2">
        <h3 id="other-docs-title" className="t-body font-bold text-slate-900">
          무슨 서류인지 확인 <span className="text-warning-700">{items.length}개</span>
        </h3>
        <p className="t-sub break-keep text-slate-500">제목만으로는 몰라 기타 칸에 모았어요. 고르면 맞는 칸으로 옮깁니다</p>
      </div>
      <ul className="flex flex-col divide-y divide-slate-100 border-t border-slate-100">
        {items.map((m) => (
          <li key={m.key} id={openKeys.has(m.key) ? undefined : `doc-card-${m.key}`} tabIndex={-1} data-other-row={m.key} className="scroll-mt-24 px-4 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-inset">
            <DocKindPicker record={record} docKey={m.key} onMove={onMove} variant="row" onDetail={openKeys.has(m.key) ? undefined : () => onDetail(m.key)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** '기타 · 확인 필요' 칸 — 무슨 서류인지 고르면 맞는 칸으로 옮긴다 */
export function DocKindPicker({
  record,
  docKey,
  onMove,
  variant = 'box',
  onDetail,
}: {
  record: ClientOpsRecord
  docKey: DocumentKey
  /** key — 옮겨 간 칸(D-489 다시 읽기) */
  onMove: (next: ClientOpsRecord, to: string, key: DocumentKey) => void
  /** D-488 'row' = 모음 판 안 한 줄(파일 이름 · 고르기 · 자세히) */
  variant?: 'box' | 'row'
  onDetail?: () => void
}) {
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const meta = allDocumentMetas(record).find((m) => m.key === docKey)
  useEffect(() => setTyping(false), [docKey])
  if (!meta || !isOtherCell(meta.label) || !record.documents[docKey]?.fileName) return null
  const targets = moveTargets(record, docKey)
  const go = (value: string) => {
    const out = moveDocTo(record, docKey, value)
    if (out) onMove(out.record, out.to, out.key)
  }
  const row = variant === 'row'
  const fileName = record.documents[docKey]?.fileName ?? ''
  return (
    <div
      // 휴대폰: 1줄 = 파일 이름 · 자세히, 2줄 = 고르기 / PC: 한 줄(이름 · 고르기 · 자세히)
      className={row ? 'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 sm:flex sm:flex-row sm:items-center' : 'flex flex-col gap-1.5 rounded-(--radius-control) border border-slate-200 bg-white p-3'}
      data-testid={`doc-kind-${docKey}`}
    >
      {row ? (
        <label className="t-sub flex min-w-0 flex-1 items-center gap-1.5 text-slate-800 sm:order-1" htmlFor={`kind-${docKey}`} title={fileName}>
          <Paperclip aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
          <span className="min-w-0 truncate font-semibold">{fileName}</span>
          <span className="sr-only">— 무슨 서류인가요? 고르면 맞는 칸으로 옮깁니다</span>
        </label>
      ) : (
        <label className="t-sub font-semibold break-keep text-warning-800" htmlFor={`kind-${docKey}`}>
          무슨 서류인가요? 고르면 맞는 칸으로 옮깁니다
        </label>
      )}
      {row && onDetail && !typing && (
        <button type="button" onClick={onDetail} className="tap t-sub shrink-0 font-semibold text-brand-700 hover:underline sm:order-3" data-testid={`other-detail-${docKey}`}>
          자세히
        </button>
      )}
      {typing ? (
        <div className={`flex flex-wrap items-center gap-2 ${row ? 'col-span-2 sm:order-2 sm:flex-1' : ''}`}>
          <input
            autoFocus
            id={`kind-${docKey}`}
            aria-label="서류 이름 직접 적기"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="예: 졸업증명서"
            className="t-body min-h-11 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 sm:w-auto sm:flex-1"
          />
          <button
            type="button"
            disabled={draft.trim() === ''}
            onClick={() => go(`new:${draft.trim()}`)}
            className="tap t-sub min-h-11 rounded-(--radius-control) bg-brand-600 px-4 font-semibold text-white disabled:opacity-50"
          >
            이 이름으로 옮기기
          </button>
          <button type="button" onClick={() => setTyping(false)} className="tap t-sub min-h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-slate-700">
            취소
          </button>
        </div>
      ) : (
        <select
          id={`kind-${docKey}`}
          aria-label={`${meta.label} 무슨 서류인지 고르기`}
          value=""
          onChange={(e) => {
            if (e.target.value === '__type__') setTyping(true)
            else if (e.target.value) go(e.target.value)
          }}
          className={`t-body min-h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3 ${row ? 'col-span-2 w-full sm:order-2 sm:w-64 sm:shrink-0' : 'w-full'}`}
        >
          <option value="">고르기…</option>
          <optgroup label="이 업체에 있는 칸">
            {targets.filter((t) => t.kind === 'existing').map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="새 칸 만들기">
            {targets.filter((t) => t.kind === 'new').map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
            <option value="__type__">직접 적기…</option>
          </optgroup>
        </select>
      )}
    </div>
  )
}
