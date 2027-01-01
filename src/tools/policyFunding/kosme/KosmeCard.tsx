/**
 * 진단 결과 안의 '중진공 2027년 공고로 보면' 칸 — 낼 수 있는 자금 · 막히는 것 · 확인할 것 · 맡는 지부.
 * 판정은 진단 결과에 실려 온 것 그대로(`result.kosme`) — 여기서 다시 판정하지 않는다(맞춤 추천 카드와 같은 글).
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { useToolClient } from '../../shared/toolClientContext'
import { usableFactValue } from '../../../services/customerFacts'
import { todayLocalDate } from '../../../lib/appClock'
import type { KosmeJudgement } from './judge'
import { kosmeInYear, kosmeOfficesOf, kosmeOpensText } from './judge'
import { kosmeHistory } from './history'
import { FundStartRow, useFundStart } from './FundStart'
import { runningFund } from '../../../services/fundApply'
import { KOSME_NEXT_ROUND, KOSME_SOURCE, KOSME_YEAR, type KosmeFund } from './notice2027'

const HEAD: Record<KosmeJudgement['state'], { text: string; cls: string }> = {
  open: { text: '신청할 자금이 있어요', cls: 'text-green-700' },
  check: { text: '확인부터', cls: 'text-amber-700' },
  closed: { text: '올해는 대상이 아니에요', cls: 'text-red-700' },
}

/** 공고의 자금 한 줄(중진공 · 소상공인 같이) — 누르면 한도 · 금리 · 기간 · (있으면) 어디에 내나 */
export function KosmeFundRow({ fund, why, note, testId, onStart }: { fund: Omit<KosmeFund, 'key'> & { way?: string }; why: string; note?: string; testId?: string; /** D-1080 [이 자금으로 신청 준비] — 업체를 물고 온 화면에서만 */ onStart?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="rounded-xl border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} data-testid={testId} className="flex min-h-11 w-full items-center gap-2 px-4 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-keep text-slate-900">{fund.name}</span>
          <span className="block text-sm break-keep text-slate-600">{why}</span>
        </span>
        {note && <span className="shrink-0 text-sm font-semibold text-amber-700">{note}</span>}
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <dl className="grid grid-cols-[4rem_1fr] gap-x-3 gap-y-1.5 border-t border-slate-100 px-4 py-3 text-sm" data-testid="kosme-fund-open">
          <dt className="text-slate-500">누구</dt>
          <dd className="break-keep text-slate-800">{fund.who}</dd>
          <dt className="text-slate-500">한도</dt>
          <dd className="break-keep text-slate-800">{fund.limit}</dd>
          <dt className="text-slate-500">금리</dt>
          <dd className="break-keep text-slate-800">{fund.rate}</dd>
          <dt className="text-slate-500">기간</dt>
          <dd className="break-keep text-slate-800">{fund.term}</dd>
          {fund.way && (
            <>
              <dt className="text-slate-500">신청</dt>
              <dd className="break-keep text-slate-800">{fund.way}</dd>
            </>
          )}
          <dt className="text-slate-500">공고</dt>
          <dd className="break-keep text-slate-500">{fund.page}쪽 · 한도는 공고 기준이고 실제 금액은 평가로 정해요</dd>
          {onStart && (
            <dd className="col-span-2 pt-1">
              <button type="button" onClick={onStart} className="tap inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800" data-testid="fund-row-start">
                이 자금으로 신청 준비
              </button>
            </dd>
          )}
        </dl>
      )}
    </li>
  )
}

export function KosmeCard({ kosme }: { kosme: KosmeJudgement }) {
  const { clientRecord, clientId } = useToolClient()
  const { start } = useFundStart()
  const today = todayLocalDate()
  if (!kosmeInYear(today)) return null
  const own = clientRecord && clientRecord.id === clientId ? clientRecord : null
  const address = own ? usableFactValue(own, 'businessAddress') : ''
  const offices = kosmeOfficesOf(address)
  const past = kosmeHistory(own, today)
  const checks = [...(past.check ? [past.check] : []), ...kosme.checks]
  const opens = kosmeOpensText(today, address) || KOSME_NEXT_ROUND
  const head = HEAD[kosme.state]
  // D-1080 신청 준비 — 이 업체로 열었고 아직 진행 중인 건이 없을 때만 자금마다 단추
  const canStart = own && !runningFund(own, 'kosme')?.docs ? own : null
  const fit = kosme.state === 'open' && !past.check ? kosme.fits.find((f) => f.state === 'fit')?.fund ?? null : null
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6" data-testid="kosme-card" data-state={kosme.state}>
      <h3 className="text-lg font-bold break-keep text-slate-900">중진공 {KOSME_YEAR}년 공고로 보면</h3>
      <p className={`mt-2 font-bold ${head.cls}`}>{head.text}</p>
      <p className="mt-0.5 break-keep text-slate-800" data-testid="kosme-line">
        {kosme.line}
      </p>

      {past.again && kosme.state !== 'closed' && (
        <p className="mt-2 text-sm font-semibold break-keep text-slate-900" data-testid="kosme-again">
          {past.again}
        </p>
      )}

      {kosme.stops.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2" data-testid="kosme-stops">
          {kosme.stops.map((s) => (
            <li key={s.text} className="text-sm break-keep text-slate-700">
              {/* 한 줄 결론과 같은 말은 되풀이하지 않는다 — 공고 번호와 예외만 */}
              <b className="text-slate-900">공고 제한 {s.rule}</b> {kosme.line.includes(s.text) ? '' : s.text}
              {s.except && <span className="block text-slate-500">예외 — {s.except}</span>}
            </li>
          ))}
        </ul>
      )}

      {kosme.state !== 'closed' && kosme.fits.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" data-testid="kosme-fits">
          {kosme.fits.map((f) => (
            <KosmeFundRow key={f.fund.key} fund={f.fund} why={f.why} note={f.state === 'maybe' ? '확인' : undefined} testId={`kosme-fit-${f.fund.key}`} onStart={canStart && f.fund.key !== fit?.key ? () => void start(canStart, { org: 'kosme', key: f.fund.key }) : undefined} />
          ))}
        </ul>
      )}

      <FundStartRow org="kosme" client={own} first={fit} />

      {checks.length > 0 && (
        <ul className="mt-4 flex flex-col gap-1 text-sm" data-testid="kosme-checks">
          {checks.map((c) => (
            <li key={c} className="break-keep text-amber-800">
              ★ {c}
            </li>
          ))}
        </ul>
      )}

      {kosme.state !== 'closed' && (
        <p className="mt-4 text-sm break-keep text-slate-600" data-testid="kosme-more">
          {[`한도 ${kosme.limit}`, ...kosme.boosts].join(' · ')}
        </p>
      )}
      <p className="mt-2 text-sm break-keep text-slate-500">
        {[offices.length ? `맡는 곳 중진공 ${offices.join(' 또는 ')}` : '', opens, `${KOSME_SOURCE.no}(${KOSME_SOURCE.on.replace(/-/g, '.')})`].filter(Boolean).join(' · ')}{' '}
        <Link to={`/tools/policy-funding/notice${clientId ? `?client=${encodeURIComponent(clientId)}` : ''}`} className="font-semibold text-blue-700 underline" data-testid="kosme-open-notice">
          올해 기준표
        </Link>
      </p>
    </div>
  )
}
