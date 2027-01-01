/**
 * 올해 정책자금 공고(중진공 · 소상공인) — 내 업체 가운데 신청할 곳(먼저) · 자금 · 제한 · 제외 업종.
 * 접수가 열리기 전에 먼저 연락할 곳을 고르고, 고객과 통화하다가 바로 찾아보는 표. 자금은 이름만(누르면 한도 · 금리 · 기간).
 */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../components/ui/PageHeader'
import { todayLocalDate } from '../../../lib/appClock'
import { KosmeClientsTab } from './ClientsTab'
import { KosmeFundRow } from './KosmeCard'
import { kosmeInYear, kosmeOpensText } from './judge'
import type { NoticeOrg } from '../../../services/kosmeClients'
import { semasInYear, semasOpenText } from '../semas/judge'
import { SEMAS_EXCLUDED, SEMAS_FUNDS, SEMAS_RATE_CUT_MAX, SEMAS_RATE_CUTS, SEMAS_RULES, SEMAS_SOURCE, SEMAS_TOTAL_LIMIT } from '../semas/notice2027'
import { KOSME_DEBT_MANUFACTURING_MAX, KOSME_DEBT_MANUFACTURING_MIN, KOSME_DEBT_OTHERS, KOSME_EXCLUDED, KOSME_FUNDS, KOSME_NEXT_ROUND, KOSME_RATE_CUT_MAX, KOSME_RULES, KOSME_SOURCE, KOSME_STEPS, KOSME_TOTAL_LIMIT, KOSME_YEAR } from './notice2027'

type Tab = 'clients' | 'funds' | 'rules' | 'industry'
const TABS: { key: Tab; label: string }[] = [
  { key: 'clients', label: '내 업체' },
  { key: 'funds', label: '자금' },
  { key: 'rules', label: '제한' },
  { key: 'industry', label: '제외 업종' },
]
const ORGS: { key: NoticeOrg; label: string }[] = [
  { key: 'kosme', label: '중진공' },
  { key: 'semas', label: '소상공인' },
]
const SEMAS_SHORT: Record<string, string> = {
  growth: '매출 · 직원이 늘어난 곳',
  weak: '신용점수 839점 이하',
  again: '다시 연 대표 · 채무조정',
  swap: '7% 이상 대출 갈아타기',
  hard: '매출이 15% 넘게 줄어든 곳',
  disaster: '재해를 입은 곳',
  interest: '은행 대출 이자 지원',
}
const SHORT: Record<string, string> = {
  startup: '업력 7년 미만',
  youth: '만 39세 이하 대표',
  tech: '특허 · 연구소 · 인증 기술',
  growth: '7년 이상 시설 투자',
  smart: '자동화 시설',
}
const FIRST = 4

export function KosmeNoticeScreen() {
  const [tab, setTab] = useState<Tab>('clients')
  const [more, setMore] = useState(false)
  const [params, setParams] = useSearchParams()
  const org: NoticeOrg = params.get('of') === 'semas' ? 'semas' : 'kosme'
  const semas = org === 'semas'
  const today = todayLocalDate()
  const funds = semas
    ? Object.values(SEMAS_FUNDS).map((f) => ({ fund: f, why: SEMAS_SHORT[f.key] ?? f.who, note: semasInYear(today) ? semasOpenText(f, today) : '' }))
    : Object.values(KOSME_FUNDS).map((f) => ({ fund: f, why: SHORT[f.key] ?? f.who, note: '' }))
  const allRules: readonly { no: string; text: string; except?: string }[] = semas ? SEMAS_RULES : KOSME_RULES
  const allIndustries = semas ? SEMAS_EXCLUDED : KOSME_EXCLUDED
  const shown = more ? funds : funds.slice(0, FIRST)
  const rules = more ? allRules : allRules.slice(0, FIRST)
  const industries = more ? allIndustries : allIndustries.slice(0, FIRST + 2)
  const total = tab === 'funds' ? funds.length : tab === 'rules' ? allRules.length : allIndustries.length
  const first = tab === 'industry' ? FIRST + 2 : FIRST
  return (
    <div className="flex flex-col gap-4" data-testid="kosme-notice">
      <PageHeader
        title={`정책자금 ${KOSME_YEAR}년 공고`}
        description={!(semas ? semasInYear(today) : kosmeInYear(today)) ? '지난해 공고예요 — 올해 공고 확인' : semas ? '접수하는 날은 자금마다 달라요' : kosmeOpensText(today) || KOSME_NEXT_ROUND}
      />
      <div className="inline-flex self-start rounded-xl bg-slate-100 p-1" role="group" aria-label="어느 공고">
        {ORGS.map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={org === o.key}
            onClick={() => {
              const next = new URLSearchParams(params)
              if (o.key === 'semas') next.set('of', 'semas')
              else next.delete('of')
              setParams(next, { replace: true })
              setMore(false)
            }}
            data-testid={`notice-of-${o.key}`}
            className={`min-h-10 rounded-lg px-4 text-sm whitespace-nowrap ${org === o.key ? 'bg-white font-bold text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div role="tablist" aria-label="공고 기준표" className="flex gap-4 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key)
              setMore(false)
            }}
            data-testid={`kosme-tab-${t.key}`}
            className={`min-h-11 border-b-2 px-1 text-[0.9375rem] ${tab === t.key ? 'border-blue-600 font-bold text-slate-900' : 'border-transparent text-slate-500'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'clients' && <KosmeClientsTab key={org} org={org} />}
      {tab === 'funds' && (
        <ul className="flex flex-col gap-2" data-testid="kosme-funds">
          {shown.map((f) => (
            <KosmeFundRow key={f.fund.key} fund={f.fund} why={f.why} note={f.note} testId={`${org}-row-${f.fund.key}`} />
          ))}
        </ul>
      )}
      {tab === 'rules' && (
        <ul className="flex flex-col gap-2" data-testid="kosme-rules">
          {rules.map((r) => (
            <li key={r.no} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm break-keep text-slate-800">
              <b>{r.no}</b> {r.text}
              {r.except && <span className="block text-slate-500">예외 — {r.except}</span>}
            </li>
          ))}
        </ul>
      )}
      {tab === 'industry' && (
        <ul className="flex flex-col gap-2" data-testid="kosme-industries">
          {industries.map((x) => (
            <li key={x.label} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm break-keep text-slate-800">
              {x.label}
              {x.except && <span className="block text-slate-500">{x.except}</span>}
            </li>
          ))}
        </ul>
      )}
      {tab !== 'clients' && total > first && (
        <button type="button" onClick={() => setMore((v) => !v)} className="min-h-11 self-start rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700" data-testid="kosme-more-btn">
          {more ? '접기' : `${total - first}개 더 보기`}
        </button>
      )}
      {more && tab === 'funds' && semas && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm break-keep text-slate-700" data-testid="semas-common">
          <p>
            <b>모두 더한 한도</b> — {SEMAS_TOTAL_LIMIT}
          </p>
          <p className="mt-2">
            <b>금리 우대</b> — {SEMAS_RATE_CUTS.join(' · ')}, {SEMAS_RATE_CUT_MAX}(고정금리 자금은 빼고)
          </p>
          <p className="mt-2">
            <b>고르는 방법</b> — 먼저 낸 순서가 아니라, 접수 기간에 들어온 것을 정책 목적에 맞는 순서로 봐요(소진공에 바로 내는 자금)
          </p>
          <p className="mt-2 text-slate-500">
            {SEMAS_SOURCE.title}({SEMAS_SOURCE.no} · {SEMAS_SOURCE.on.replace(/-/g, '.')})에서 옮겼어요. 진단하기와 맞춤 추천도 이 표로 봐요. 신청은 {SEMAS_SOURCE.site} · {SEMAS_SOURCE.call}
          </p>
        </div>
      )}
      {more && tab === 'funds' && !semas && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm break-keep text-slate-700" data-testid="kosme-common">
          <p>
            <b>모두 더한 한도</b> — {KOSME_TOTAL_LIMIT.base} · {KOSME_TOTAL_LIMIT.local} · 여성기업 · 장애인기업 · 사회적경제기업처럼 우대 대상이면 {KOSME_TOTAL_LIMIT.raised}
          </p>
          <p className="mt-2">
            <b>금리 우대</b> — 여성 · 장애인 · 사회적경제기업 0.1%p · 시설자금 0.3%p · 고용 · 수출 · 매출 성과 각 0.1%p, {KOSME_RATE_CUT_MAX}(고정금리 자금은 빼고). 신청서를 낼 때 같이 신청해야 해요.
          </p>
          <p className="mt-2">
            <b>신청 순서</b> — {KOSME_STEPS.join(' → ')}
          </p>
          <p className="mt-2 text-slate-500">
            {KOSME_SOURCE.title}({KOSME_SOURCE.no} · {KOSME_SOURCE.on.replace(/-/g, '.')})에서 옮겼어요. 진단하기와 맞춤 추천도 이 표로 봐요. 접수일은 지부마다 달라 중진공 누리집({KOSME_SOURCE.site}) 공지에서 확인하세요 · {KOSME_SOURCE.call}
          </p>
        </div>
      )}
      {more && tab === 'rules' && !semas && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm break-keep text-slate-700" data-testid="kosme-debt">
          <b>⑩ 부채비율 기준</b> — 제조업 {KOSME_DEBT_MANUFACTURING_MIN} ~ {KOSME_DEBT_MANUFACTURING_MAX}%(세부 업종마다 다름) · {KOSME_DEBT_OTHERS.map((d) => `${d.label} ${d.max}%`).join(' · ')}
        </div>
      )}
    </div>
  )
}
