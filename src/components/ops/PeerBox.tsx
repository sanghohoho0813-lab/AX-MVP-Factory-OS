/**
 * D-1117 같은 업종 중소기업과 나란히 — 결산 한 장(FinSheet) 안의 한 칸.
 *
 *  - 숫자는 한국은행 기업경영분석(services/peers) 그대로 · 우리 회사 쪽은 결산 숫자를 나눈 것뿐. 좋다 · 나쁘다는 말은 하지 않는다.
 *  - 업종은 등록증 글로 읽고, 두 가지 일이 적혀 있으면 매출이 가장 큰 일을 묻는다. 고르면 업체 기록에 남는다.
 *  - 종이 · 글에 넣을지는 사람이 고른다.
 */
import { PEER_CODES, PEER_SOURCE, peerRow, type PeerPick, type PeerTable } from '../../services/peers'

const SELECT = 'min-h-11 max-w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 t-sub font-semibold text-slate-800'

export function PeerRows({ t, paper }: { t: PeerTable; paper?: boolean }) {
  return (
    <table className={`w-full border-collapse ${paper ? 'text-[0.9375rem]' : 't-sub'}`} data-testid={paper ? undefined : 'peer-table'}>
      <thead>
        <tr className="border-b border-slate-300 text-slate-600">
          <th scope="col" className="py-1.5 pr-2 text-left font-semibold">
            <span className="sr-only">항목</span>
          </th>
          <th scope="col" className="py-1.5 pl-2 text-right font-semibold">
            우리 회사 <span className="block font-normal sm:inline">{t.year}년</span>
          </th>
          <th scope="col" className="py-1.5 pl-3 text-right font-semibold">
            {t.peer.code === 'ALL' ? '중소기업 전체' : '같은 업종'} <span className="block font-normal sm:inline">{t.peer.year}년</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {t.lines.map((l) => (
          <tr key={l.key} className="border-b border-slate-200" data-testid={paper ? undefined : 'peer-row'} data-key={l.key}>
            <th scope="row" className="py-2 pr-2 text-left font-semibold break-keep text-slate-800">
              {l.label}
            </th>
            <td className="py-2 pl-2 text-right font-semibold whitespace-nowrap tabular-nums text-slate-900">{l.mine}</td>
            <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums text-slate-700">{l.peer}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function PeerBox({ pick, table, busy, onPick, on, onToggle }: { pick: PeerPick; table: PeerTable | null; busy: boolean; onPick: (code: string) => void; on?: boolean; onToggle?: () => void }) {
  const asked = pick.options.length > 0 && !pick.code
  return (
    <section className="flex flex-col gap-2" data-testid="peer-box" data-code={pick.code}>
      <h3 className="t-card font-semibold text-slate-900">{pick.code === 'ALL' ? '중소기업 전체와 나란히' : '같은 업종 중소기업과 나란히'}</h3>
      {asked && (
        <div className="flex flex-col gap-1.5" data-testid="peer-ask">
          <p className="t-sub break-keep text-slate-700">어느 업종과 견줄까요? 매출이 가장 큰 일로 골라 주세요.</p>
          <div className="flex flex-wrap gap-1.5">
            {pick.options.map((c) => (
              <button key={c} type="button" disabled={busy} onClick={() => onPick(c)} className="tap t-sub min-h-10 rounded-full border border-slate-300 bg-white px-3.5 font-semibold text-slate-800 hover:bg-slate-50" data-testid="peer-option" data-code={c}>
                {peerRow(c)?.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {table && <PeerRows t={table} />}
      <label className="t-sub flex min-w-0 flex-wrap items-center gap-2 text-slate-600">
        견줄 업종
        <select value={pick.code} disabled={busy} onChange={(e) => e.target.value && onPick(e.target.value)} className={SELECT} data-testid="peer-select">
          {!pick.code && <option value="">고르기</option>}
          {PEER_CODES.map(([c, l]) => (
            <option key={c} value={c}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {table && onToggle && (
        <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5" data-testid="peer-on" data-on={on ? '1' : '0'}>
          <input type="checkbox" checked={!!on} onChange={onToggle} className="size-5 shrink-0 accent-brand-600" />
          <span className="t-sub text-slate-800">종이와 글에도 넣기</span>
        </label>
      )}
      {table && (
        <p className="t-meta break-keep text-slate-500">
          {PEER_SOURCE} — {table.peer.label} 중소기업 {table.peer.n.toLocaleString('ko-KR')}곳을 합쳐 셈한 비율이라 큰 회사 몫이 커요.
        </p>
      )}
    </section>
  )
}
