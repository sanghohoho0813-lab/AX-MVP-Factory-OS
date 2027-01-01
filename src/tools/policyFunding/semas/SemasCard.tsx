/**
 * 진단 결과 안의 '소상공인 자금 2027년 공고로 보면' 칸 — 낼 수 있는 자금 · 접수하는 날 · 막히는 것 · 맡는 지역센터.
 * 판정은 진단 결과에 실려 온 것 그대로(`result.semas`) — 여기서 다시 판정하지 않는다(맞춤 추천 카드와 같은 글). 소상공인이 아니면 그리지 않는다.
 */
import { Link } from 'react-router-dom'
import { useToolClient } from '../../shared/toolClientContext'
import { usableFactValue } from '../../../services/customerFacts'
import { todayLocalDate } from '../../../lib/appClock'
import { runningFund } from '../../../services/fundApply'
import { FundStartRow, useFundStart } from '../kosme/FundStart'
import { KosmeFundRow } from '../kosme/KosmeCard'
import { semasFirstOpen, semasInYear, semasOfficesOf, semasOpenText, semasWait, type SemasJudgement } from './judge'
import { SEMAS_SOURCE, SEMAS_YEAR } from './notice2027'

const HEAD: Record<SemasJudgement['state'], { text: string; cls: string }> = {
  open: { text: '신청할 자금이 있어요', cls: 'text-green-700' },
  check: { text: '확인부터', cls: 'text-amber-700' },
  closed: { text: '올해는 대상이 아니에요', cls: 'text-red-700' },
  none: { text: '', cls: '' },
}

export function SemasCard({ semas }: { semas: SemasJudgement }) {
  const { clientRecord, clientId } = useToolClient()
  const { start } = useFundStart()
  const today = todayLocalDate()
  if (!semasInYear(today) || semas.state === 'none') return null
  const own = clientRecord && clientRecord.id === clientId ? clientRecord : null
  const offices = semasOfficesOf(own ? usableFactValue(own, 'businessAddress') : '')
  const wait = semasWait(own, today)
  const checks = [...(wait ? [wait] : []), ...semas.checks]
  const head = HEAD[semas.state]
  const canStart = own && !runningFund(own, 'semas')?.docs ? own : null
  const first = semas.state === 'open' && !wait ? semasFirstOpen(semas, today)?.fund ?? null : null
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6" data-testid="semas-card" data-state={semas.state}>
      <h3 className="text-lg font-bold break-keep text-slate-900">소상공인 자금 {SEMAS_YEAR}년 공고로 보면</h3>
      <p className={`mt-2 font-bold ${head.cls}`}>{head.text}</p>
      <p className="mt-0.5 break-keep text-slate-800" data-testid="semas-line">
        {semas.line}
      </p>
      {semas.stops.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2" data-testid="semas-stops">
          {semas.stops.map((s) => (
            <li key={s.text} className="text-sm break-keep text-slate-700">
              <b className="text-slate-900">공고 제한 {s.rule}</b> {semas.line.includes(s.text) ? '' : s.text}
              {s.except && <span className="block text-slate-500">예외 — {s.except}</span>}
            </li>
          ))}
        </ul>
      )}
      {semas.state !== 'closed' && semas.fits.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" data-testid="semas-fits">
          {semas.fits.map((f) => (
            <KosmeFundRow key={f.fund.key} fund={f.fund} why={f.why} note={semasOpenText(f.fund, today) || (f.state === 'maybe' ? '확인' : undefined)} testId={`semas-fit-${f.fund.key}`} onStart={canStart && f.fund.key !== first?.key ? () => void start(canStart, { org: 'semas', key: f.fund.key }) : undefined} />
          ))}
        </ul>
      )}
      <FundStartRow org="semas" client={own} first={first} />
      {checks.length > 0 && (
        <ul className="mt-4 flex flex-col gap-1 text-sm" data-testid="semas-checks">
          {checks.map((c) => (
            <li key={c} className="break-keep text-amber-800">
              ★ {c}
            </li>
          ))}
        </ul>
      )}
      {semas.state !== 'closed' && <p className="mt-4 text-sm break-keep text-slate-600">한도 {semas.limit}</p>}
      <p className="mt-2 text-sm break-keep text-slate-500">
        {[offices.length ? `맡는 곳 소진공 ${offices.join(' 또는 ')}` : '', `${SEMAS_SOURCE.no}(${SEMAS_SOURCE.on.replace(/-/g, '.')})`].filter(Boolean).join(' · ')}{' '}
        <Link to={`/tools/policy-funding/notice?of=semas${clientId ? `&client=${encodeURIComponent(clientId)}` : ''}`} className="font-semibold text-blue-700 underline" data-testid="semas-open-notice">
          올해 기준표
        </Link>
      </p>
    </div>
  )
}
