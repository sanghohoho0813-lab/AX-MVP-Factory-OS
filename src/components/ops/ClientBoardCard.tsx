/**
 * 고객 목록 한 장 — 표를 대신한다.
 *
 * 왜 표를 버렸나
 *   업무가 6개일 때도 데스크톱 표는 가로로 900px 를 넘겨 옆으로 밀어야 했다.
 *   앞으로 15개까지 늘 수 있으니 표를 유지하면 밀어야 하는 거리만 길어진다.
 *   대신 업무를 작은 조각(chip)으로 만들어 줄바꿈시킨다. 6개면 한 줄, 15개면
 *   세 줄이 되고 가로로는 절대 넘치지 않는다. 휴대폰과 데스크톱이 같은 부품을
 *   쓰므로 한쪽만 어긋나는 일도 없다.
 *
 * 여기서 바로 할 수 있는 것
 *   업무 조각을 누르면 상태를 그 자리에서 바꾼다 (업체 안으로 안 들어가도 된다).
 *   미수금을 누르면 수금 항목을 그 자리에서 고친다.
 *   둘 다 실제 업체 기록에 그대로 저장된다 — 화면용 사본이 아니다.
 */

import { useMoneyWords } from './useMoneyWords'
import { createElement, useState } from 'react'
import { ArrowRight, BellRing, ChevronDown, ChevronRight, FileUp, Inbox, Sparkles } from 'lucide-react'
import { useFold } from '../ui/fold'
import { CONTRACT_KIND_LABEL, CONTRACT_STAGE_LABEL, contractStageOf, serviceStateOf } from '../../types/clientOps'
import { salesStageLabelOf } from '../../services/salesPipeline'
import { formatNumberOf } from '../../lib/format'
import type { ClientOpsRecord, DocumentKey, ServiceKey, ServiceStatus } from '../../types/clientOps'
import { SERVICES, SERVICE_STATUS_LABEL, isServiceOpen } from '../../content/clientOpsCatalog'
import { clientOpsProgress, daysLeftFrom, dueText } from '../../services/clientOpsAlerts'
import { dueMd, pendingDocKeys, requestSummary } from '../../services/docRequests'
import { serviceLine } from '../../services/serviceLine'
import { GENDER_LABEL, yearsInBusiness, regionOf } from '../../services/clientOpsProfile'
import { ageOf } from '../../tools/shared/clientPrefill'
import { contractAgeShort } from '../../services/contractSummary'
import { formatKrw } from '../../lib/format'
import { SERVICE_OVERDUE_LOOK, SERVICE_STATUS_LOOK } from './serviceStatusLook'
import { Badge, type Tone } from '../ui/primitives'
import type { RecoChip } from '../../services/clientInsights'
import { EDGE_BOX } from '../ui/edge'
import { CallButton } from './opsControls'

/* ------------------------------------------------------------------ */
/* 업무 조각                                                            */
/* ------------------------------------------------------------------ */

export interface ChipState {
  key: ServiceKey
  label: string
  status: ServiceStatus
  /** 마감 지남 */
  overdue: boolean
  /** 7일 이내 마감 */
  dueSoon: boolean
  daysLeft: number | null
  /** D-520 업무 한 줄(업체 상세 업무 탭과 같은 규칙) — 시작했는데 서류가 모자라면 '서류 2/5' */
  docs?: string
  /** D-520 마우스를 올리면 보이는 한 줄 전부 */
  line?: string
}

export function chipStateFor(
  record: ClientOpsRecord,
  key: ServiceKey,
  label: string,
  today: string,
  dueSoonDays: number,
  /** D-520 이미 구한 요청함 칸(카드 한 장에서 한 번만) */
  pending?: Map<DocumentKey, { days: number; due: string }>,
): ChipState {
  const st = serviceStateOf(record.services, key)
  const open = isServiceOpen(st.status)
  const left = st.dueDate ? daysLeftFrom(today, st.dueDate) : null
  const line = serviceLine(record, key, today, pending)
  return {
    key,
    label,
    status: st.status,
    overdue: open && left !== null && left < 0,
    dueSoon: open && left !== null && left >= 0 && left <= dueSoonDays,
    daysLeft: left,
    ...(line.blocked ? { docs: `서류 ${line.docs.have}/${line.docs.need}` } : {}),
    ...(line.parts.length ? { line: line.parts.join(' · ') } : {}),
  }
}

const SHORT: Record<ServiceStatus, string> = {
  done: '완료',
  in_progress: '진행 중',
  waiting_client: '고객 대기',
  on_hold: '보류',
  not_started: '시작 전',
  not_applicable: '해당 없음',
}

function ServiceChip({ chip, onClick }: { chip: ChipState; onClick: () => void }) {
  const na = chip.status === 'not_applicable'
  const danger = !na && chip.overdue
  const look = danger ? SERVICE_OVERDUE_LOOK : SERVICE_STATUS_LOOK[chip.status]
  // 상태 글자는 늘 적는다 — 마감이 가까우면 D-날짜를 덧붙인다
  const due = chip.overdue || chip.dueSoon ? dueText(chip.daysLeft) : ''

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${chip.label} · ${SERVICE_STATUS_LABEL[chip.status]}${chip.line ? ` · ${chip.line}` : ''} — 눌러서 상태 바꾸기`}
      data-chip-status={chip.status}
      className={`tap inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-(--radius-control) border px-2.5 py-1 text-[0.875rem] font-medium hover:border-brand-500 ${look}`}
    >
      <span className="whitespace-nowrap font-semibold">{chip.label}</span>
      <span className="whitespace-nowrap">{danger ? `기한 지남 ${due}`.trim() : SHORT[chip.status]}</span>
      {!danger && due !== '' && <span className="whitespace-nowrap font-bold">{due}</span>}
      {/* D-520 시작했는데 서류가 모자람 — 업체 상세 업무 카드와 같은 규칙 */}
      {chip.docs && <span className="whitespace-nowrap text-slate-600" data-testid="chip-docs">· {chip.docs}</span>}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* 업체 한 장                                                           */
/* ------------------------------------------------------------------ */

/*
 * 급한 카드도 바탕을 칠하지 않는다 (화면 규칙 §2). 왼쪽 3px 선만으로 말한다.
 *
 * 바탕을 칠하면 목록의 다섯 장 중 네 장이 물들어 정작 제일 급한 한 장이 안 보인다.
 * 카드가 모두 흰색이면 왼쪽 선 네 개도 눈에 들어온다 — 순서가 이미 급한 순이기 때문이다.
 */
/**
 * D-483 카드 테두리 — 네 변을 같은 색으로(왼쪽 3px 선만 긋던 것 · 대표 지시: 한쪽만 칠하기 금지).
 * 늦음 · 곧 마감은 진하게, 이상 없음은 옅은 초록 — 급한 카드가 먼저 눈에 들어오게.
 */
/*
 * D-651 색 테두리는 '오늘 처리할 곳'(빨강) 하나만 — 곧 마감(주황) · 이상 없음(초록)까지 테두리를 칠하니
 * 다섯 장이 모두 색이라 정작 오늘 손댈 한 장이 안 보였다. 곧 · 이상 없음은 회색 테두리, 뜻은 상태 알약이 말한다.
 */
const CARD_FILL: Record<Tone, string> = {
  danger: `${EDGE_BOX.danger} bg-white`,
  warning: 'border-slate-200 bg-white',
  success: 'border-slate-200 bg-white',
  neutral: 'border-slate-200 bg-white',
  brand: `${EDGE_BOX.brand} bg-white`,
}

export function ClientBoardCard({
  record,
  rank,
  today,
  dueSoonDays,
  tone,
  criticalCount,
  warningCount,
  onOpen,
  onChip,
  onMoney,
  onBulkDocs,
  onDocs,
  uploads = 0,
  onUploads,
  hit = null,
  grants = null,
  onGrants,
  reco,
}: {
  /** D-190: 먼저 제안할 모듈(가능성 높음 · 검토해 볼 만함) — 주면 '추천' 띠로 그리고, 맞는 지원사업도 그 띠 안에 */
  reco?: RecoChip[]
  /** D-143: 이 업체 지역 · 업력 · 업종에 맞는 지원사업(접수 중) — 0이면 그리지 않는다 */
  grants?: { fit: number; urgentFit: number } | null
  onGrants?: () => void
  record: ClientOpsRecord
  /** 검색이 회사명이 아닌 칸에서 맞았을 때 — 왜 나왔는지 한 줄 (D-80) */
  hit?: { label: string; value: string } | null
  /** 목록에서 몇 번째인가 — 정렬을 바꿨을 때 순서가 바뀐 것이 눈에 보이게 한다 */
  rank?: number
  today: string
  dueSoonDays: number
  tone: Tone
  criticalCount: number
  warningCount: number
  onOpen: () => void
  onChip: (key: ServiceKey) => void
  onMoney: () => void
  /** 서류를 한꺼번에 올리는 시트 열기 (D-84) — 없으면 단추를 그리지 않는다 */
  onBulkDocs?: () => void
  /** D-526 '서류 n/m' · '서류 요청 n일째' 를 누르면 그 업체 서류함으로(개요가 아니라) — 없으면 글자만 */
  onDocs?: () => void
  /** D-657 고객이 올리기 링크로 올리고 아직 칸에 안 넣은 서류 수 — 0 이면 줄을 그리지 않는다 */
  uploads?: number
  /** 그 줄을 누르면(서류함의 '고객이 올린 서류' 판으로) */
  onUploads?: () => void
}) {
  const moneyWords = useMoneyWords()
  const [allChips, setAllChips] = useState(false)
  // D-159: 휴대폰은 처음에 접어 둔다(대표) — 이름 · 회사 정보 한 줄 · 다음 약속 · 진행 중인 일만. [펼쳐보기] 로 나머지
  // D-627 글자 수 한도 — PC 도 휴대폰도 처음엔 한 줄(번호 · 이름 · 상태 하나 · 전화). [⌄] 로 나머지(업체마다 기억 · [모두 펼치기] 따름)
  const [open, setOpen] = useFold(`client-card.${record.id}`, false)
  const p = clientOpsProgress(record, today)
  /** D-512 고객에게 부탁한 서류 — 끝내지 않은 요청이 없으면 null */
  const docReq = requestSummary(record, today)
  const pendingReq = pendingDocKeys(record, today)
  const chips = SERVICES.map((s) => chipStateFor(record, s.key, s.shortLabel, today, dueSoonDays, pendingReq))
  /*
   * 접는 기준은 한 문장이다: **손이 갈 일이 남았으면 보이고, 끝났거나 아직 시작 안 했으면 접힌다.**
   *   보인다 — 마감 지남 · 마감 임박 · 진행 중 · 고객 대기 · 보류(사람이 멈춰 둔 것, 왜 멈췄는지 봐야 한다)
   *   접힌다 — 완료 · 시작 전 · 해당 없음
   * 그리고 접힌 것이 무엇인지 단추 글자로 밝힌다. '그 외 6' 만 쓰면 기준을 사용자가 추측해야 한다.
   */
  const needsEye = (c: ChipState) =>
    c.status !== 'not_applicable' &&
    (c.overdue || c.dueSoon || c.status === 'in_progress' || c.status === 'waiting_client' || c.status === 'on_hold')
  const shown = allChips ? chips : chips.filter(needsEye)
  const hidden = allChips ? [] : chips.filter((c) => !needsEye(c))
  /** 접힌 것들을 상태 이름으로 요약 — '완료 3 · 시작 전 2' */
  const hiddenLabel = (() => {
    const order: ServiceStatus[] = ['done', 'not_started', 'not_applicable']
    const counted = order
      .map((st) => ({ st, n: hidden.filter((c) => c.status === st).length }))
      .filter((x) => x.n > 0)
    if (counted.length === 0) return ''
    const head = counted.slice(0, 2).map((x) => `${SHORT[x.st]} ${x.n}`)
    const restN = counted.slice(2).reduce((sum, x) => sum + x.n, 0)
    return restN > 0 ? `${head.join(' · ')} 외 ${restN}` : head.join(' · ')
  })()
  const dLeft = record.nextActionDueDate ? daysLeftFrom(today, record.nextActionDueDate) : null
  const stage = contractStageOf(record.status)

  const y = yearsInBusiness(record.establishedAt, today)
  const region = regionOf(record.businessAddress)
  const repName = record.representativeName.trim() || record.contactName.trim()
  // D-129: '김대표 · 남 · 만 52세' — 성별은 고른 값만(이름으로 짐작하지 않는다), 나이는 생년월일에서
  const repAge = ageOf(record.representativeBirth, new Date(`${today}T00:00:00`))
  const repLine = repName ? [repName, GENDER_LABEL[record.representativeGender] ?? '', repAge !== null ? `만 ${repAge}세` : ''].filter((v) => v !== '').join(' · ') : ''

  /*
   * 회사 정보는 한 덩어리 회색 줄이 아니라 두 무게로 나눈다.
   *
   *   진하게 — 대표자 · N년차 · 계약 단계.  전화를 걸거나 자격을 판단할 때 쓰는 값이다.
   *   흐리게 — 지역 · 업종.                 어느 회사인지 떠올리는 배경이다.
   *   숫자   — 사업자등록번호.              서류에 옮겨 적는 값이라 자릿수가 흔들리면 안 된다.
   *
   * 업력을 못 읽으면 설립일 원본(20020216)을 그대로 찍지 않는다 — 날것을 보여 주느니 비운다.
   */
  const bizNo = formatNumberOf('business', record.businessNumber)
  /* 계약한 지 얼마나 됐는지 — 계약 전이면 단계를, 계약했으면 개월수를 보여 준다 */
  const age = contractAgeShort(record.contract.signedAt, today)
  // D-114: 계약 전이면 '계약 전' 대신 영업 단계(잠재 · 1차 미팅 예정 …)를 쓴다 — 어디까지 왔는지가 더 쓸모 있다
  const contractMeta = stage === 'signed' ? (age === '' ? '' : `계약 ${age}`) : stage === 'pre' ? `잠재 · ${salesStageLabelOf(record)}` : CONTRACT_STAGE_LABEL[stage]
  const strongMeta = [repLine, contractMeta].filter((v) => v.trim() !== '')
  /* D-129: 계약 종류는 이름 옆 작은 배지로 — 현금 계약 · 보험 계약 · 혼합 계약 */
  const kindBadge = record.contract.kind === '' ? '' : record.contract.kind === 'mixed' ? '혼합 계약' : `${CONTRACT_KIND_LABEL[record.contract.kind]} 계약`
  const mutedMeta = [region, record.businessCategory || record.industry].filter((v) => v && v.trim() !== '')

  return (
    <li
      data-testid="client-card"
      data-client-id={record.id}
      /* D-129: 카드의 빈 곳 어디를 눌러도 업체로 — 안의 단추(업무 조각 · 돈 · 서류 올리기)는 각자 일을 한다.
         키보드는 이름 단추 · '업체 열기' 로 연다(카드 자체는 초점을 받지 않는다 — 단추 안에 단추를 두지 않으려고) */
      onClick={(e) => {
        const t = e.target as HTMLElement
        if (t.closest('button, a, input, select, textarea, label, [role="button"], [data-no-open]')) return
        if ((window.getSelection?.()?.toString() ?? '') !== '') return
        onOpen()
      }}
      className={`ax-lift relative cursor-pointer overflow-hidden rounded-(--radius-panel) border transition-colors ${tone !== 'danger' && tone !== 'brand' ? 'hover:border-brand-300' : ''} ${CARD_FILL[tone]}`}
    >

      <div className="flex flex-col gap-2 p-3.5 sm:p-4">
        {/* 이름 줄 */}
        {/* D-122: 좁으면 배지 · 진행률이 아랫줄로 — 휴대폰 큰 글자에서 이름이 몇 글자로 잘렸다 */}
        {/* D-627 접힌 카드는 한 줄 — 이름이 길면 말줄임(펼치면 두 줄까지) */}
        <div className={`flex items-center justify-between gap-x-2 gap-y-1 ${open ? 'flex-wrap' : ''}`}>
          {/*
            번호는 옅게, 그리고 이름 단추 **밖**에 둔다.
            단추 안에 넣으면 글자 크기가 다른 상자가 한 줄에 셋(번호·이름·화살표)이 되어
            큰 글자 설정에서 좁은 칸이 세로로 쌓인 것처럼 읽힌다(D-23). 읽는 값이 아니라
            '몇 번째인지' 를 세는 눈금이라 단추에서 빠져도 된다.
          */}
          {rank !== undefined && (
            <span aria-hidden="true" className="t-card shrink-0 font-normal tabular-nums text-slate-400">
              {rank}
            </span>
          )}
          <button type="button" onClick={onOpen} title={record.companyName} className={`tap flex min-w-0 items-center gap-2 text-left ${open ? 'flex-[1_1_11rem]' : 'flex-1'}`}>
            {/* D-166: 두 줄까지 — 한 줄 말줄임이면 '…(주) 제1공장 · 제2공장' 처럼 뒤가 다른 업체끼리 구분이 안 됐다 (D-627 접힌 한 줄에서는 말줄임 · 마우스를 올리면 전체) */}
            <span className="t-card line-clamp-2 font-bold break-keep text-slate-900 hover:text-brand-700 hover:underline [overflow-wrap:anywhere]" data-name-lines="2">
              {record.companyName || '(이름 없음)'}
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
          </button>
          {/* D-220: 마케팅 도구에서 임시등록한 기록 */}
          {record.provisional && (
            <span data-provisional-badge className="t-meta shrink-0 self-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 font-semibold whitespace-nowrap text-amber-800">
              임시등록
            </span>
          )}
          {kindBadge && (
            <span data-contract-badge className={`t-meta shrink-0 self-center rounded-full ${open ? '' : 'hidden '} border border-brand-200 bg-brand-50 px-2 py-0.5 font-semibold whitespace-nowrap text-brand-700`}>
              {kindBadge}
            </span>
          )}
          {/* D-631 ml-auto — 펼친 카드(휴대폰)에서 이 묶음이 아랫줄로 넘어가면 왼쪽 끝으로 붙어, 접기 화살표 자리가 접힌 때(오른쪽 끝)와 달라졌다 */}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* D-657 고객이 올리기 링크로 올린 서류 — 접힌 카드에서도 보이게 상태 알약 자리에(누르면 서류함의 그 판). 할 일이 생긴 것이라 '이상 없음' 은 그리지 않는다 */}
            {uploads > 0 && onUploads && (
              <button
                type="button"
                onClick={onUploads}
                title="고객이 올린 서류 — 눌러서 칸에 넣기"
                aria-label={`고객이 올린 서류 ${uploads}개 — 눌러서 칸에 넣기`}
                className="tap t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 font-semibold whitespace-nowrap text-brand-700 hover:bg-brand-100"
                data-testid="card-uploads"
                data-count={uploads}
              >
                <Inbox aria-hidden="true" className="size-3.5 shrink-0" />
                받은 서류 {uploads}
              </button>
            )}
            {criticalCount > 0 ? (
              <Badge tone={tone}>지금 {criticalCount}</Badge>
            ) : warningCount > 0 ? (
              <Badge tone={tone === 'neutral' ? 'warning' : tone}>곧 {warningCount}</Badge>
            ) : uploads > 0 && onUploads ? null : tone === 'danger' && record.nextActionDueDate && record.nextActionDueDate <= today ? (
              // D-1127 빨간 테두리인데 '이상 없음' 이라고 하지 않는다 — 계약 전 업체는 약속이 지나도 챙길 것에 세지 않아 그렇게 보였다
              <Badge tone="danger">{record.nextActionDueDate < today ? '약속 지남' : '오늘 약속'}</Badge>
            ) : (
              <Badge tone="success">이상 없음</Badge>
            )}
            {/* D-159: 진행률(%)은 뺐다 — 대표: 몇 % 진행됐는지는 의미가 없다 */}
            {/* D-524 고객 관리 카드에서도 바로 전화(D-125 — 업체가 나오는 줄마다) — 휴대폰: 고객 → 전화 두 번. 번호가 없으면 단추 없음 */}
            <CallButton phone={record.contactPhone.trim() || record.companyPhone.trim()} name={record.companyName} clientId={record.id} />
            {/* D-627 펼치기 — 글자 없이 화살표 하나(읽는 기계에는 '펼쳐보기') */}
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              aria-label={open ? `${record.companyName} 접기` : `${record.companyName} 펼쳐보기`}
              title={open ? '접기' : '펼쳐보기'}
              data-testid="card-toggle"
              // D-631 전화 단추(44px)와 같은 크기 — 40px 이라 전화 번호가 없는 업체 카드만 4px 낮았다
              className="tap inline-flex size-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-brand-700"
            >
              <ChevronDown aria-hidden="true" className={`size-5 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {/* D-627 아래는 펼쳤을 때만(PC · 휴대폰 같음) */}
        {open && (
        <>

        {/* 다음 할 일 — D-651 펼치면 이름 줄 바로 아래(이름 · 상태 · 다음 할 일 · 전화가 먼저, 회사 요약 · 업무 조각은 그 아래) */}
        <p className="t-sub break-keep text-slate-700">
          {record.nextAction || <span className="text-slate-400">다음 약속이 없습니다</span>}
          {record.nextActionDueDate && (
            <span className={dLeft !== null && dLeft < 0 ? 'font-semibold text-danger-700' : 'text-slate-500'}>
              {' · '}
              {record.nextActionDueDate}
              {dLeft !== null && ` ${dueText(dLeft)}`}
            </span>
          )}
        </p>

        {/* 검색 근거 — 회사명이 아니라 다른 칸이 맞았으면 어느 칸인지 밝힌다 (D-80) */}
        {hit && (
          <p className="t-sub flex flex-wrap items-baseline gap-x-1.5 text-brand-700">
            <span className="text-slate-400">찾은 곳</span>
            <span className="font-medium">{hit.label}</span>
            <span className="font-semibold break-all">{hit.value}</span>
          </p>
        )}
        {/*
          D-190: 추천 띠 — 이 업체에 먼저 제안할 모듈. 휴대폰에서 접어 둔 카드에도 보인다(대표 지시: 모듈 추천이 먼저, 눈에 잘 띄게).
          지원사업 칩은 누르면 그 업체의 맞는 공고로, 나머지는 카드를 눌러 업체 상세 맨 위 '먼저 제안할 것' 으로.
        */}
        {reco && reco.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="card-reco">
            <span className="t-meta inline-flex shrink-0 items-center gap-1 font-bold text-brand-700">
              <Sparkles aria-hidden="true" className="size-3.5" />
              추천
            </span>
            {reco.slice(0, 3).map((c) => {
              const look = c.tone === 'good' ? 'border-success-200 bg-success-50 text-success-800' : 'border-brand-200 bg-brand-50 text-brand-800'
              return c.key === 'grants' && onGrants ? (
                <button
                  key={c.key}
                  type="button"
                  onClick={onGrants}
                  data-testid="client-card-grants"
                  data-tone={c.tone}
                  className={`tap t-meta inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold whitespace-nowrap hover:underline ${look}`}
                >
                  <BellRing aria-hidden="true" className="size-3.5 shrink-0" />
                  {c.label}
                </button>
              ) : (
                <span key={c.key} data-reco={c.key} data-tone={c.tone} className={`t-meta rounded-full border px-2 py-0.5 font-semibold whitespace-nowrap ${look}`}>
                  {c.label}
                </span>
              )
            })}
            {reco.length > 3 && <span className="t-meta font-semibold text-slate-500">+{reco.length - 3}</span>}
          </div>
        )}
        {/* D-512 고객에게 부탁한 서류 — 며칠째 · 몇 개 받았나(접힌 휴대폰 카드에도). 3일 넘게 덜 왔으면 빨간 글자 */}
        {docReq &&
          // D-526 누르면 그 업체 서류함(요청한 서류 줄이 맨 위) — 서류함으로 갈 길이 없는 화면에서는 글자만
          createElement(
            onDocs ? 'button' : 'p',
            {
              ...(onDocs ? { type: 'button', onClick: onDocs, title: '서류함 열기' } : {}),
              'data-testid': 'card-docreq',
              'data-done': docReq.done ? '1' : '0',
              className: `${onDocs ? 'tap self-start text-left hover:underline ' : ''}t-sub flex flex-wrap items-baseline gap-x-1.5 font-semibold ${docReq.done ? 'text-success-700' : docReq.waitingDays >= 3 ? 'text-danger-700' : 'text-slate-700'}`,
            },
            docReq.done ? `요청한 서류 다 받음 · ${docReq.got}/${docReq.total}` : `서류 요청 ${docReq.due ? `${dueMd(docReq.due)}까지` : docReq.waitingDays === 0 ? '오늘' : `${docReq.waitingDays}일째`} · ${docReq.got}/${docReq.total} 받음`,
          )}
        {/* D-159: 맞는 지원사업 · 사업자번호 · 업무 조각 · 돈 줄은 휴대폰에서 접어 둔다(펼쳐보기) */}
        <div className="contents" data-testid="card-more">
        {!reco && grants && grants.fit > 0 && onGrants && (
          <button
            type="button"
            onClick={onGrants}
            data-testid="client-card-grants"
            className="tap t-sub inline-flex items-center gap-1.5 self-start font-semibold text-success-700 hover:underline"
          >
            <BellRing aria-hidden="true" className="size-4 shrink-0" />
            {/* D-156: 마감 임박은 자동으로 세지 않는다 — 대표가 도전 체크한 공고만 마감이 '지금 챙길 것' 에 뜬다 */}
            맞는 지원사업 {grants.fit}건
          </button>
        )}
        </div>
        {/* 회사 요약 — 대표자·업력은 진하게, 지역·업종은 흐리게, 사업자번호는 숫자 그대로 */}
        {(strongMeta.length > 0 || mutedMeta.length > 0 || bizNo !== '') && (
          <p className="t-sub flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {/*
              업력은 색을 쓴다.
              정책자금·벤처인증 자격이 '몇 년차' 에서 갈리므로, 목록을 훑을 때 가장 먼저
              찾는 숫자다. 색을 쓰는 자리는 여기 하나로 제한한다 — 늘리면 다시 알록달록해진다.
            */}
            {y && (
              <span className="mr-1 inline-flex shrink-0 items-center rounded-full bg-brand-50 px-2 py-0.5 font-bold text-brand-700 tabular-nums">
                {y.nthYear}년차
              </span>
            )}
            {strongMeta.map((m, i) => (
              /* D-129: 대표자 줄이 길어졌다(이름 · 성별 · 나이) — 좁으면 줄을 바꾼다(한 칸에 가두면 잘린다) */
              <span key={`s-${m}-${i}`} className="max-w-full font-semibold break-keep text-slate-800 [overflow-wrap:anywhere]">
                {i > 0 && <span aria-hidden="true" className="mr-2 font-normal text-slate-300">·</span>}
                {m}
              </span>
            ))}
            {mutedMeta.map((m, i) => (
              <span key={`m-${m}-${i}`} className="max-w-full break-keep text-slate-500 [overflow-wrap:anywhere]">
                {(i > 0 || strongMeta.length > 0) && <span aria-hidden="true" className="mr-2 text-slate-300">·</span>}
                {m}
              </span>
            ))}
          </p>
        )}

        <div className="contents" data-testid="card-more-2">
        {/*
          사업자등록번호는 자체 줄에 둔다.
          읽는 값이 아니라 서류에 옮겨 적는 값이라, 카드마다 같은 자리에 같은 자릿수로 있어야
          여러 장을 훑을 때 눈이 바로 찾는다. 메타 줄에 이어 붙이면 좁은 폭에서 줄이 넘어가며
          구분점이 줄머리에 남는다.
        */}
        {bizNo !== '' && (
          <p className="t-sub flex items-baseline gap-1.5 text-slate-500">
            {/* 아이콘 대신 낱말로 — 체크 표시를 붙이면 '확인된 번호' 라는 다른 뜻이 된다 */}
            <span className="shrink-0 text-slate-500">사업자등록번호</span>
            <span className="tabular-nums">{bizNo}</span>
          </p>
        )}

        {/*
          업무 조각 — 기본은 '지금 걸린 것' 만.
          일곱 조각을 다 펴면 한 장에 배지가 열 개가 되어(규칙 §6 은 두 개) 무엇이 급한지 사라진다.
          완료·시작 전·해당 없음은 접어 두고, 누르면 전부 편다. 지워지는 것은 없다.
        */}
        <ul className="flex flex-wrap gap-1">
          {shown.map((c) => (
            <li key={c.key}>
              {/*
                조각을 건드리면 카드를 펴 둔다.
                '해당 없음' 으로 바꾸면 그 조각은 접힘 대상이 되는데, 방금 누른 것이 눈앞에서
                사라지면 무엇이 바뀐 건지 알 수 없다. 바뀐 결과를 그 자리에서 보여 준다.
              */}
              <ServiceChip chip={c} onClick={() => { setAllChips(true); onChip(c.key) }} />
            </li>
          ))}
          {hidden.length > 0 && (
            <li>
              <button
                type="button"
                onClick={() => setAllChips((v) => !v)}
                className="tap inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[0.875rem] font-medium text-slate-600 hover:border-brand-300 hover:text-brand-700"
              >
                {allChips ? '접기' : hiddenLabel}
              </button>
            </li>
          )}
        </ul>

        {/*
          돈·서류 — 0 이면 그리지 않는다.
          '미수금 없음' · '서류 0/10' 은 아무 일도 없다는 뜻인데 카드마다 두 칸을 차지한다.
          받을 돈이 있을 때만, 받은 서류가 있을 때만 보여 준다.
        */}
        <div className="flex flex-wrap items-center gap-2">
          {p.unpaidNet > 0 && (
            <button
              type="button"
              onClick={onMoney}
              // 내 몫 기준이다 (D-74). 청구액이 다르면 마우스를 올렸을 때만 보여 준다 — 조각이 길어지면 줄이 는다
              title={p.unpaidAmount !== p.unpaidNet ? `청구 기준 ${formatKrw(p.unpaidAmount)}` : undefined}
              className={`tap inline-flex items-center gap-1.5 rounded-(--radius-control) border px-2.5 py-1.5 text-[0.875rem] font-medium hover:border-brand-300 ${
                p.overduePayments > 0
                  ? 'border-danger-200 bg-danger-50 text-danger-700'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {moneyWords.unpaid} {formatKrw(p.unpaidNet)}
              {p.overduePayments > 0 && ` · 예정일 지남 ${p.overduePayments}`}
            </button>
          )}
          {p.documentsUsable > 0 &&
            (onDocs ? (
              // D-526 누르면 그 업체 서류함으로
              <button type="button" onClick={onDocs} title="서류함 열기" data-testid="card-docs" className="tap t-sub rounded-(--radius-control) border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700">
                서류 {p.documentsUsable}/{p.documentsTotal}
              </button>
            ) : (
              <span className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600">
                서류 {p.documentsUsable}/{p.documentsTotal}
              </span>
            ))}
          {/* D-631 [서류 올리기] · [업체 열기] 는 한 묶음으로 오른쪽 끝에 — 줄이 모자라면 [업체 열기] 만 아랫줄 왼쪽으로 떨어졌다 */}
          <span className="ml-auto flex shrink-0 items-center gap-2">
          {/* 서류는 목록에서 바로 올린다 — 업체를 열고 서류 탭까지 가는 두 번을 줄인다 (D-84) */}
          {onBulkDocs && (
            <button
              type="button"
              onClick={onBulkDocs}
              aria-label={`${record.companyName} 서류 올리기`}
              className="tap t-meta inline-flex items-center gap-1 rounded-(--radius-control) px-2 py-1.5 font-medium text-slate-600 hover:text-brand-700 hover:underline"
            >
              <FileUp aria-hidden="true" className="size-3.5" />
              서류 올리기
            </button>
          )}
          <button
            type="button"
            onClick={onOpen}
            className="tap t-meta inline-flex items-center gap-1 rounded-(--radius-control) px-2 py-1.5 font-medium text-brand-700 hover:underline"
          >
            업체 열기
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </button>
          </span>
        </div>
        </div>
        </>
        )}
      </div>
    </li>
  )
}
