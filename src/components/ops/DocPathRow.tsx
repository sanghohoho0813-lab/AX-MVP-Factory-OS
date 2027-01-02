/**
 * D-1131 서류 요청 문구 창의 한 칸 — 받는 길을 바꾼다.
 *  - 세무사무소가 떼어 줄 수 있는 서류가 있으면 대표님이 그대로 전할 글을 붙인다(켬/끔).
 *  - 누구나 뗄 수 있는 서류는 대표님께 부탁하지 않고 [내가 뗄게요] — 글에서 빠지고 내 할 일로.
 */
import { SELF_DOC_WHY, selfDocAt, taxOfficeDoc } from '../../services/docPaths'
import { josa } from '../../lib/josa'

export function DocPathRow({
  labels,
  mine,
  office,
  onOffice,
  onMine,
}: {
  /** 지금 글에 있는 서류(내가 떼기로 한 것은 빼고) */
  labels: readonly string[]
  mine: readonly string[]
  office: boolean
  onOffice: (on: boolean) => void
  onMine: (label: string) => void
}) {
  const tax = labels.filter(taxOfficeDoc)
  // 하나뿐인 서류를 빼면 부탁할 것이 없다
  const self = labels.length > 1 ? labels.filter((l) => selfDocAt(l)) : []
  if (!tax.length && !self.length && !mine.length) return null
  return (
    <div className="flex shrink-0 flex-col gap-1 border-t border-slate-100 px-5 py-3" data-testid="doc-path">
      {tax.length > 0 && (
        <label className="tap flex min-h-10 cursor-pointer items-center gap-2.5">
          <input type="checkbox" checked={office} onChange={(e) => onOffice(e.target.checked)} className="size-5 shrink-0 accent-(--color-brand-600)" data-testid="doc-office" />
          <span className="min-w-0">
            <span className="t-body block font-semibold break-keep text-slate-900">세무사무소에 그대로 보낼 글도 붙이기</span>
            <span className="t-sub block truncate text-slate-600">{tax.join(' · ')}</span>
          </span>
        </label>
      )}
      {self.map((l) => (
        <div key={l} className="flex flex-wrap items-center gap-x-3" data-testid="doc-self">
          <span className="t-sub min-w-0 flex-1 basis-60 break-keep text-slate-700 [overflow-wrap:anywhere]">
            {josa(l, '은/는')} 부탁하지 않아도 돼요 — {SELF_DOC_WHY}
          </span>
          <button type="button" onClick={() => onMine(l)} data-testid="doc-self-take" className="tap t-sub min-h-10 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50">
            내가 뗄게요
          </button>
        </div>
      ))}
      {mine.length > 0 && (
        <p role="status" className="t-sub break-keep text-slate-700" data-testid="doc-self-done">
          {mine.join(' · ')} — 내가 떼기로 해서 글에서 뺐어요(내 할 일).
        </p>
      )}
    </div>
  )
}
