import { useRef, useState, type ReactNode } from 'react'
import type { ExemptionKey, FormData } from '../../types'
import {
  BUSINESS_TYPES,
  CHECK_ITEMS,
  OVERCONCENTRATIONS,
  REGIONS,
  STARTUP_FORMS,
  YES_NO_UNKNOWN,
} from '../../lib/options'
import { REVISED_RULE_FROM } from '../../lib/rules'
import { INDUSTRIES, firstIndustries } from '../../lib/industries'
import { ZONE27_FROM } from '../../lib/zones'
import { Accordion, ChoiceGroup, FieldLabel, HintText, Section } from './ui'
import DateSelect from './DateSelect'
import AdvancedSection from './AdvancedSection'
import { useFold } from '../../../../components/ui/fold'

interface Props {
  form: FormData
  onChange: (form: FormData) => void
  onSubmit: () => void
  onReset: () => void
  currentYear: number
}

/** 2019-03-02 → 2019.03.02 */
const dot = (d: string) => d.replaceAll('-', '.')
/** D-1077 네 권역 고르기 — 고시 별표의 이름난 곳만 예로 적는다(다 적으면 길다 · 주소가 있으면 저절로) */
const ZONE27_CAPITAL: { value: string; label: string }[] = [
  { value: '1', label: '그 밖의 경기 · 인천(1권역)' },
  { value: '2', label: '안성 · 포천 · 여주 · 양평(2권역)' },
  { value: '3', label: '가평 · 연천 · 강화 · 옹진(3권역)' },
  { value: '3n', label: '동두천(3권역)' },
  { value: 'unknown', label: '잘 모르겠어요' },
]
const ZONE27_LOCAL: { value: string; label: string }[] = [
  { value: '2', label: '2권역 — 대전 · 세종 · 광주 · 청주 · 천안 · 전주 등' },
  { value: '3', label: '3권역 — 창원 · 포항 · 순천 · 제천 · 공주 · 제주 등' },
  { value: '4', label: '4권역 — 군 지역이 많은 곳(안동 · 밀양 · 정읍 등)' },
  { value: 'unknown', label: '잘 모르겠어요' },
]

type Q = 'businessType' | 'birthDate' | 'startupDate' | 'region' | 'overconcentration' | 'ventureDate' | 'industry' | 'startupForm'
const Q_ORDER: readonly Q[] = ['businessType', 'birthDate', 'startupDate', 'region', 'overconcentration', 'ventureDate', 'industry', 'startupForm']
const Q_LABEL: Record<Q, string> = {
  businessType: '사업자 유형',
  birthDate: '대표자 생년월일',
  startupDate: '창업일',
  region: '사업장 지역',
  overconcentration: '과밀억제권역',
  ventureDate: '벤처기업 확인',
  industry: '업종',
  startupForm: '창업 형태',
}
const labelOf = (opts: readonly { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? v

/**
 * D-358 화면 원칙(첫 화면은 단순하게) — 열 때 이미 답이 있는 질문(업체 기록 · 상황 예시 · 지난번 답)은 '✓ 답 · 바꾸기' 한 줄.
 * 누르면 그 질문만 펼친다. 이 화면에서 고친 질문은 펼친 채(고르는 중에 갑자기 접히지 않게). 판정 · 계산은 그대로(화면만).
 */
function Answered({ n, label, value, k, raw, onOpen }: { n?: number; label: string; value: ReactNode; k: string; raw: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="startup-answered"
      data-key={k}
      data-value={raw}
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl bg-white px-5 py-3.5 text-left shadow-card transition-colors hover:bg-gray-50"
    >
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700">
        ✓
      </span>
      <span className="min-w-0 flex-1 break-keep text-base text-gray-600">
        {n ? `${n}. ` : ''}
        {label}
        <b className="ml-2 font-bold text-gray-900">{value}</b>
      </span>
      <span className="shrink-0 text-sm font-semibold text-brand">바꾸기</span>
    </button>
  )
}

export default function InputForm({ form, onChange, onSubmit, onReset, currentYear }: Props) {
  // D-358 이 화면에서 고른 질문 · [바꾸기] 로 연 질문은 펼친 채
  const touched = useRef(new Set<string>())
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const [moreIndustry, setMoreIndustry] = useState(false)
  const update = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    touched.current.add(key as string)
    onChange({ ...form, [key]: value })
  }
  const folded = (key: string, answered: boolean) => answered && !opened.has(key) && !touched.current.has(key)
  const openQ = (key: string) => setOpened((x) => new Set(x).add(key))
  const needPop = form.region === 'gyeonggi_incheon' && form.overconcentration !== 'yes' && form.startupDate >= REVISED_RULE_FROM && form.startupDate < ZONE27_FROM
  // D-1077 2027년 이후 창업(D-1090 2027년에 받은 벤처 확인도)은 네 권역 — 업체 주소가 있으면 저절로 채워진다. 과밀억제권역이면 묻지 않는다
  const needZone = (form.startupDate >= ZONE27_FROM || (form.ventureDate ?? '') >= ZONE27_FROM) && form.overconcentration !== 'yes' && !!form.region && form.region !== 'seoul'
  const capital = form.region === 'gyeonggi_incheon'
  const zoneValue = !form.zone27 ? '' : form.zone27 === 'unknown' ? 'unknown' : capital && form.zone27 === '3' ? (form.popDecline === 'no' ? '3n' : '3') : form.zone27
  const zoneText = form.zone27 && form.zone27 !== 'unknown' ? `${form.zone27}권역` : form.zone27 === 'unknown' ? '권역 모름' : ''
  const fold = {
    businessType: folded('businessType', !!form.businessType),
    birthDate: folded('birthDate', !!form.birthDate),
    startupDate: folded('startupDate', !!form.startupDate),
    region: folded('region', !!form.region),
    overconcentration: folded('overconcentration', !!form.overconcentration && !(needPop && !form.popDecline) && !(needZone && !form.zone27)),
    ventureDate: folded('ventureDate', form.ventureDate !== undefined),
    industry: folded('industry', !!form.industry),
    startupForm: folded('startupForm', !!form.startupForm),
  }
  const foldedCount = Object.values(fold).filter(Boolean).length
  /**
   * D-361 한 질문씩(📐 화면 원칙 — 토스처럼 하나 답하면 다음) — 처음엔 아직 답 없는 첫 질문 하나만 펼친다.
   * 답이 있는 질문(한 줄) · 이 화면에서 고른 질문은 그대로 보이고, 남은 질문은 이름만 한 줄. [한꺼번에 보기] 는 기억(모두 펼치기도 따름).
   * 판정은 그대로 — [1분 판정하기] 는 언제든 누를 수 있다.
   */
  const [all, setAll] = useFold('startup.steps', false)
  const answered: Record<Q, boolean> = {
    businessType: !!form.businessType,
    birthDate: !!form.birthDate,
    startupDate: !!form.startupDate,
    region: !!form.region,
    overconcentration: !!form.overconcentration && !(needPop && !form.popDecline) && !(needZone && !form.zone27),
    ventureDate: form.ventureDate !== undefined,
    industry: !!form.industry,
    startupForm: !!form.startupForm,
  }
  const waiting = (k: Q) => !answered[k] && !touched.current.has(k) && !opened.has(k)
  const current = Q_ORDER.find(waiting)
  const hide = (k: Q) => !all && waiting(k) && k !== current
  const rest = Q_ORDER.filter(hide)
  const done = Q_ORDER.filter((k) => answered[k]).length

  const toggleCheck = (key: ExemptionKey) => {
    onChange({ ...form, checkItems: { ...form.checkItems, [key]: !form.checkItems[key] } })
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      {foldedCount > 0 && (
        <p className="break-keep px-1 text-sm text-gray-500" data-testid="startup-folded-note">
          이미 답이 있는 질문 {foldedCount}개는 한 줄로 접었어요 — 바꾸려면 그 줄을 누르세요. 남은 질문만 고르고 [1분 판정하기].
        </p>
      )}

      {/* 1. 사업자 유형 */}
      {hide('businessType') ? null : fold.businessType ? (
        <Answered n={1} label="사업자 유형" value={labelOf(BUSINESS_TYPES, form.businessType)} k="businessType" raw={form.businessType} onOpen={() => openQ('businessType')} />
      ) : (
      <Section>
        <FieldLabel step={1}>사업자 유형</FieldLabel>
        <ChoiceGroup
          options={BUSINESS_TYPES}
          value={form.businessType}
          onSelect={(v) => update('businessType', v)}
        />
      </Section>
      )}

      {/* 2. 생년월일 */}
      {hide('birthDate') ? null : fold.birthDate ? (
        <Answered n={2} label="대표자 생년월일" value={dot(form.birthDate)} k="birthDate" raw={form.birthDate} onOpen={() => openQ('birthDate')} />
      ) : (
      <Section>
        <FieldLabel step={2}>대표자 생년월일</FieldLabel>
        <DateSelect
          groupLabel="② 대표자 생년월일"
          value={form.birthDate}
          onChange={(v) => update('birthDate', v)}
          startAt="1980-01-01"
          minYear={1930}
          maxYear={currentYear - 10}
        />
        <HintText>창업 당시 만 15~34세면 청년 창업에 해당할 수 있습니다. (병역 기간 최대 6년 빼기)</HintText>
      </Section>
      )}

      {/* 3. 창업일 */}
      {hide('startupDate') ? null : fold.startupDate ? (
        <Answered n={3} label="창업일" value={dot(form.startupDate)} k="startupDate" raw={form.startupDate} onOpen={() => openQ('startupDate')} />
      ) : (
      <Section>
        <FieldLabel step={3}>창업일</FieldLabel>
        <DateSelect
          groupLabel="③ 창업일"
          value={form.startupDate}
          onChange={(v) => update('startupDate', v)}
          startAt="2020-01-01"
          minYear={1990}
          maxYear={currentYear}
          yearStep={5}
        />
        <HintText>사업자등록증의 개업일(법인은 설립등기일)을 고르세요.</HintText>
      </Section>
      )}

      {/* 4. 지역 */}
      {hide('region') ? null : fold.region ? (
        <Answered n={4} label="사업장 지역" value={labelOf(REGIONS, form.region)} k="region" raw={form.region} onOpen={() => openQ('region')} />
      ) : (
      <Section>
        <FieldLabel step={4}>사업장 지역</FieldLabel>
        <ChoiceGroup options={REGIONS} value={form.region} onSelect={(v) => {
          touched.current.add('region')
          // 지역을 바꾸면 앞 지역의 권역은 남기지 않는다
          onChange({ ...form, region: v, ...(v === form.region ? {} : { zone27: '' as const }) })
        }} />
      </Section>
      )}

      {/* 5. 과밀억제권역 */}
      {hide('overconcentration') ? null : fold.overconcentration ? (
        <Answered
          n={5}
          label="수도권 과밀억제권역"
          value={`${labelOf(OVERCONCENTRATIONS, form.overconcentration)}${needPop && form.popDecline ? ` · 인구감소지역 ${labelOf(YES_NO_UNKNOWN, form.popDecline)}` : ''}${needZone && zoneText ? ` · ${zoneText}` : ''}`}
          k="overconcentration"
          raw={form.overconcentration}
          onOpen={() => openQ('overconcentration')}
        />
      ) : (
      <Section>
        <FieldLabel step={5}>수도권 과밀억제권역 여부</FieldLabel>
        <ChoiceGroup
          options={OVERCONCENTRATIONS}
          value={form.overconcentration}
          onSelect={(v) => update('overconcentration', v)}
          columns={3}
        />
        <HintText>과밀억제권역 여부에 따라 감면율과 적용 여부가 크게 달라집니다.</HintText>
        {/* D-318 2026년 이후 창업 · 경기 · 인천 과밀억제권역 밖이면 — 인구감소지역인지로 감면율이 한 단계 갈린다 */}
        {needPop && (
          <div className="mt-4 border-t border-gray-100 pt-4" data-testid="startup-pop-decline">
            <p className="mb-3 break-keep text-base font-bold text-gray-800">가평 · 연천 · 강화 · 옹진(수도권 인구감소지역)인가요?</p>
            <ChoiceGroup options={YES_NO_UNKNOWN} value={form.popDecline ?? ''} onSelect={(v) => update('popDecline', v)} columns={3} />
            <HintText>2026년 이후 창업은 이 네 곳이면 수도권 밖과 같은 감면율(청년 100% · 일반 50%), 아니면 청년 75% · 일반 25%입니다.</HintText>
          </div>
        )}
        {needZone && (
          <div className="mt-4 border-t border-gray-100 pt-4" data-testid="startup-zone27">
            <p className="mb-3 break-keep text-base font-bold text-gray-800">2027년부터는 권역마다 감면율이 달라요 — 어디인가요?</p>
            <ChoiceGroup
              options={capital ? ZONE27_CAPITAL : ZONE27_LOCAL}
              value={zoneValue}
              onSelect={(v) => {
                touched.current.add('overconcentration')
                const z = (v === '3n' ? '3' : v) as FormData['zone27']
                onChange({ ...form, zone27: z, ...(capital ? { popDecline: v === 'unknown' ? 'unknown' : v === '3' ? 'yes' : 'no' } : {}) })
              }}
              columns={2}
            />
            <HintText>일반 창업은 2권역 50% · 3권역 60% · 4권역 70%(수도권 1권역 25%), 청년은 2 ~ 4권역 100%입니다. 업체 주소가 있으면 저절로 골라져요. 권역은 시행령이 나오기 전이라 정부 고시로 봤어요(★ 확인).</HintText>
          </div>
        )}
      </Section>
      )}

      {/* D-325 벤처기업 확인 — 창업 3년 안이면 권역과 상관없이 50%(창업벤처중소기업 · 조특법 §6②) */}
      {hide('ventureDate') ? null : fold.ventureDate ? (
        <Answered label="벤처기업 확인" value={form.ventureDate ? `예 · ${dot(form.ventureDate)}` : '아니오'} k="ventureDate" raw={form.ventureDate ?? ''} onOpen={() => openQ('ventureDate')} />
      ) : (
      <Section>
        <div data-testid="startup-venture">
          <p className="mb-3 break-keep text-base font-bold text-gray-800">벤처기업 확인을 받았나요?</p>
          <ChoiceGroup
            options={[
              { value: 'yes', label: '예' },
              { value: 'no', label: '아니오' },
            ]}
            value={form.ventureDate ? 'yes' : form.ventureDate === '' ? 'no' : ''}
            onSelect={(v) => update('ventureDate', v === 'yes' ? form.ventureDate || form.startupDate || `${currentYear}-01-01` : '')}
          />
          {form.ventureDate && (
            <div className="mt-3">
              <p className="mb-2 text-sm font-semibold text-gray-600">처음 확인받은 날(벤처기업확인서 '확인일')</p>
              <DateSelect groupLabel="벤처기업 확인일" value={form.ventureDate} onChange={(v) => update('ventureDate', v)} startAt={form.startupDate || '2024-01-01'} minYear={1990} maxYear={currentYear} yearStep={5} />
            </div>
          )}
          <HintText>창업 후 3년 안에 확인받았으면 5년간 50% 감면(창업벤처중소기업) — 2027년에 확인받으면 권역마다 50 ~ 80%(지금 법은 2027년 12월 31일 확인까지). 업체 서류함에 벤처기업확인서가 있으면 저절로 채워져요.</HintText>
        </div>
      </Section>
      )}

      {/* 6. 업종 */}
      {hide('industry') ? null : fold.industry ? (
        <Answered n={6} label="업종" value={labelOf(INDUSTRIES, form.industry)} k="industry" raw={form.industry} onOpen={() => openQ('industry')} />
      ) : (
      <Section>
        <FieldLabel step={6}>업종</FieldLabel>
        <ChoiceGroup
          options={moreIndustry ? INDUSTRIES : firstIndustries(form.industry)}
          value={form.industry}
          onSelect={(v) => {
            touched.current.add('industry')
            onChange({ ...form, industry: v, industryPicked: true })
          }}
        />
        {!moreIndustry && (
          <button type="button" onClick={() => setMoreIndustry(true)} className="mt-2.5 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base font-bold text-gray-700 hover:bg-gray-50" data-testid="startup-more-industry">
            다른 업종 보기
          </button>
        )}
      </Section>
      )}

      {/* 7. 창업 형태 */}
      {hide('startupForm') ? null : fold.startupForm ? (
        <Answered n={7} label="창업 형태" value={labelOf(STARTUP_FORMS, form.startupForm)} k="startupForm" raw={form.startupForm} onOpen={() => openQ('startupForm')} />
      ) : (
      <Section>
        <FieldLabel step={7}>창업 형태</FieldLabel>
        <ChoiceGroup
          options={STARTUP_FORMS}
          value={form.startupForm}
          onSelect={(v) => update('startupForm', v)}
          columns={1}
        />
      </Section>
      )}

      {rest.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-200 bg-white px-5 py-3.5" data-testid="startup-rest" data-count={rest.length}>
          {/* D-627 글자 수 한도 — '답하면 다음 질문이 하나씩 나와요' 는 마우스를 올리면 */}
          <p className="min-w-0 flex-1 break-keep text-base text-gray-600" title="답하면 다음 질문이 하나씩 나와요.">
            <b className="text-gray-900">
              질문 {done}/{Q_ORDER.length}
            </b>{' '}
            · 다음: {Q_LABEL[rest[0]]}
            {rest.length > 1 ? ` 외 ${rest.length - 1}개` : ''}
          </p>
          <button type="button" onClick={() => setAll(true)} className="shrink-0 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50" data-testid="startup-show-all">
            한꺼번에 보기
          </button>
        </div>
      )}

      {all && Q_ORDER.some((k) => !answered[k]) && (
        <button type="button" onClick={() => setAll(false)} className="self-start px-1 text-sm font-semibold text-brand hover:underline" data-testid="startup-steps-on">
          한 질문씩 보기
        </button>
      )}

      {/* 8. 감면 확인 항목 — 한 질문씩일 때는 남은 질문이 없을 때 */}
      {rest.length === 0 && (
      <Section>
        <FieldLabel step={8}>감면 확인 항목</FieldLabel>
        <HintText>
          확인하고 싶은 항목을 선택하세요. (선택하지 않으면 전체 항목을 판정합니다)
        </HintText>
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          {CHECK_ITEMS.map((item) => {
            const active = form.checkItems[item.value]
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => toggleCheck(item.value)}
                className={[
                  // D-99: 휴대폰에서 '등록면허/세' 처럼 꺾이고 네모가 눌렸다 — 좌우 여백을 줄이고 네모는 줄지 않게, 글은 왼쪽 정렬
                  'flex items-center gap-2.5 rounded-2xl border px-3 py-4 text-left text-base font-medium transition-colors sm:px-4 sm:text-lg',
                  active
                    ? 'border-brand bg-brand/5 text-brand'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300',
                ].join(' ')}
              >
                <span
                  className={[
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-sm',
                    active ? 'border-brand bg-brand text-white' : 'border-gray-300 bg-white',
                  ].join(' ')}
                >
                  {active ? '✓' : ''}
                </span>
                <span className="min-w-0">{item.label}</span>
              </button>
            )
          })}
        </div>
      </Section>
      )}

      {/* 9. 상세 입력 (선택, 접힘) */}
      {rest.length === 0 && (
      <Accordion title="상세 입력 (선택) · 법 기준 정밀 판정">
        <AdvancedSection
          value={form.advanced}
          onChange={(advanced) => onChange({ ...form, advanced })}
        />
      </Accordion>
      )}

      {/* 액션 */}
      <div className="sticky bottom-4 z-10 mt-2 flex gap-3 max-lg:bottom-[calc(4.75rem+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onReset}
          className="rounded-2xl border border-gray-200 bg-white px-6 py-4 text-lg font-bold text-gray-600 shadow-card transition-colors hover:bg-gray-50"
        >
          초기화
        </button>
        <button
          type="submit"
          className="flex-1 rounded-2xl bg-brand px-6 py-4 text-lg font-bold text-white shadow-card transition-colors hover:bg-brand-dark"
        >
          1분 판정하기
        </button>
      </div>
    </form>
  )
}
