/**
 * D-1137 고른 종이를 차례로 넘겨 보는 화면 — 종이는 각 창의 인쇄 종이와 같은 부품 · 같은 글(여기서 새로 짓지 않는다).
 * 창에서 줄을 뺀 것 같은 그때그때의 손질은 들어가지 않는다 — 손질한 종이를 보여 드리려면 그 창의 [크게 보여 드리기] 로.
 */
import { useEffect, useMemo } from 'react'
import { useCustomerAudience } from '../../config/customerAudience'
import { useBrandProfile } from '../../services/brandProfile'
import { buildDiagnosis } from '../../services/clientDiagnosis'
import { buildInsights } from '../../services/clientInsights'
import { pickVoices } from '../../services/clientReviews'
import { buildFinSheet } from '../../services/finCompare'
import { finYearsOf } from '../../services/finYears'
import { buildIntro, introName, introSvg, type IntroDraft } from '../../services/introCard'
import { goalPaperYear, meetReport, type PaperKey } from '../../services/meetPapers'
import { buildOfferDoc, savedOffer } from '../../services/offerSheet'
import { peerFits, peerOf, peerPick } from '../../services/peers'
import { buildRenewDoc, savedRenew } from '../../services/renewOffer'
import { pickTrack, trackItems } from '../../services/trackRecord'
import { goalPaper } from '../../services/yearGoals'
import { fullYearPlan } from '../../services/yearPlanFull'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useGrantNotices } from '../grants/useGrants'
import { useCurrentUser, useOrgName, useSenderLine } from '../layout/useCurrentUser'
import { OfferDocument } from '../sales/OfferSheet'
import { ShowScreen, type ShowPage } from '../ui/ShowScreen'
import { svgSrc } from '../../lib/svgPng'
import { useNotoSvg } from '../../lib/useNotoSvg'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { DiagnosisDocument } from './ClientDiagnosisSheet'
import { ReportDocument } from './ClientReportSheet'
import { YearPlanDocument } from './ClientYearPlanSheet'
import { FinPaper } from './FinSheet'
import { RenewPaper } from './RenewOfferSheet'
import { useSubsidyBook } from './useSubsidyBook'
import { GoalPaperView } from './YearGoalSheet'

function IntroPage({ svg }: { svg: string }) {
  return <img src={svgSrc(useNotoSvg(svg))} alt="내 소개" className="mx-auto w-full" />
}

export default function MeetDeck({
  record,
  records,
  workspaceId,
  today,
  keys,
  intro,
  onClose,
}: {
  record: ClientOpsRecord
  records: readonly ClientOpsRecord[]
  workspaceId: string | null
  today: string
  keys: readonly PaperKey[]
  intro: IntroDraft | null
  onClose: () => void
}) {
  const sender = useSenderLine()
  const me = useCurrentUser()
  const org = useOrgName()
  const customer = useCustomerAudience()
  const { ent } = useEntitlements()
  const brand = useBrandProfile()
  const notices = useGrantNotices(workspaceId)
  const subsidy = useSubsidyBook(workspaceId, record.id)
  // 받은 고용지원금 · 내 정보를 다 읽기 전에 열면 보고서에서 그 줄이 빠진 채 보인다
  const wait = (keys.includes('report') && subsidy.state === 'loading') || ((keys.includes('offer') || keys.includes('intro')) && !brand.loaded)
  const pages = useMemo<ShowPage[]>(() => {
    const grants = featureUsable(ent, 'grants') ? notices : []
    const insights = keys.includes('diagnosis') || keys.includes('plan') ? buildInsights(record, today, grants, (k) => featureUsable(ent, k)) : []
    const one = (key: PaperKey): ShowPage | null => {
      if (key === 'intro' && intro) {
        const list = [...records]
        const doc = buildIntro(
          intro,
          // 마주 앉은 분께 상담 신청 무늬는 필요 없다
          { name: introName(brand.profile.name, me), company: brand.profile.company.trim() || org, phone: brand.profile.phone, link: '' },
          { track: pickTrack(trackItems(list, { keep: intro.track }), intro.track).map((x) => x.text), voices: pickVoices(list, intro.voices, record.id) },
        )
        return { key, title: '내 소개', node: <IntroPage svg={introSvg(doc).svg} /> }
      }
      if (key === 'report') return { key, title: '성과 보고서', node: <ReportDocument r={meetReport(record, today, subsidy.book)} sender={sender} verdicts={false} /> }
      if (key === 'fin') {
        const years = finYearsOf(record)
        const s = buildFinSheet(record, years)
        const pick = peerPick(record)
        // 같은 업종 숫자는 업종을 직접 고른 업체만(종이와 같은 규칙)
        return s && { key, title: `${s.years[s.years.length - 1].year}년 결산 비교`, node: <FinPaper s={s} peer={peerFits(record) && pick.chosen ? peerOf(pick.code, years) : null} sender={sender} today={today} /> }
      }
      if (key === 'goals') {
        const y = goalPaperYear(record, today)
        return y ? { key, title: `${y}년 함께 이룰 것`, node: <GoalPaperView p={goalPaper(record, y)} sender={sender} today={today} /> } : null
      }
      if (key === 'diagnosis' && !customer) return { key, title: '맞춤 진단서', node: <DiagnosisDocument d={buildDiagnosis(record, insights, today)} sender={sender} /> }
      if (key === 'plan' && !customer) return { key, title: '앞으로 1년 일정', node: <YearPlanDocument p={fullYearPlan(record, insights, grants, featureUsable(ent, 'grants'), today)} sender={sender} /> }
      const offer = savedOffer(record)
      if (key === 'offer' && offer) {
        const names = (offer.lines ?? []).map((l) => l.name).filter(Boolean)
        const results = offer.results?.length ? pickTrack(trackItems(records, { for: record, works: names, keep: offer.results }), offer.results).map((x) => x.text) : []
        const doc = buildOfferDoc(
          record,
          { heard: offer.heard ?? [], lines: offer.lines ?? [], terms: offer.terms ?? '', voices: offer.voices, results: offer.results, year: offer.year },
          today,
          { line: sender, phone: brand.profile.phone, intro: brand.profile.intro },
          pickVoices(records, offer.voices, record.id),
          results,
        )
        return { key, title: '제안서', node: <OfferDocument d={doc} /> }
      }
      const renew = savedRenew(record)
      if (key === 'renew' && renew) return { key, title: '재계약 제안서', node: <RenewPaper d={buildRenewDoc(record, renew, today, sender)} /> }
      return null
    }
    return keys.map(one).filter((p): p is ShowPage => !!p)
  }, [keys, record, records, today, intro, brand.profile, me, org, customer, ent, notices, subsidy.book, sender])
  // 고른 뒤 그 사이 지워져 보여 드릴 것이 없으면 빈 화면에 가두지 않는다
  const empty = !wait && !pages.length
  useEffect(() => {
    if (empty) onClose()
  }, [empty, onClose])
  if (wait || empty) return <div role="status" className="t-body fixed inset-0 z-[80] flex items-center justify-center bg-white text-slate-600">여는 중…</div>
  return <ShowScreen company={record.companyName} pages={pages} onClose={onClose} />
}
