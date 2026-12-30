/**
 * D-1046 세무사에게 보낼 자료 — 기간 고르기 → 모인 것 · 보내기 전에 확인할 것 → 엑셀 하나 + 보낼 글.
 * 휴대폰은 [보내기] 로 카톡 · 메일에 파일을 바로 넘기고, PC 는 내려받는다. 보내는 것은 사람이라 [보냈어요] 를 눌러야 적힌다.
 * 모으는 규칙은 services/taxPack(세액은 계산하지 않는다).
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, Download, Send } from 'lucide-react'
import type { FinanceSettings } from '../../services/finance/financeCore'
import { patchSettings } from '../../services/finance/financeStore'
import { buildTaxPack, packEmpty, taxChecks, taxFileName, taxMd, taxPackSheets, taxPackText, taxTermDue, taxTerms, taxTotals, type TaxInput } from '../../services/taxPack'
import { useBrandProfile } from '../../services/brandProfile'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { formatKrw } from '../../lib/format'
import { canShareFile, saveFile, shareFile } from '../../lib/saveFile'
import { useIsPhone } from '../../lib/useIsPhone'
import { XLSX_MIME, xlsxBytes } from '../../lib/xlsxWrite'
import { useSenderLine } from '../layout/useCurrentUser'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'

export default function TaxPackSheet({ input, today, workspaceId, onSettings, onClose }: { input: TaxInput; today: string; workspaceId: string | null; onSettings: (s: FinanceSettings) => void; onClose: () => void }) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const phone = useIsPhone()
  const { profile, loaded } = useBrandProfile()
  const terms = useMemo(() => taxTerms(today), [today])
  const [id, setId] = useState(terms[0].id)
  const term = terms.find((t) => t.id === id) ?? terms[0]
  const pack = useMemo(() => buildTaxPack(input, term, today), [input, term, today])
  const checks = useMemo(() => taxChecks(pack, input.settings), [pack, input.settings])
  const totals = taxTotals(pack)
  const empty = packEmpty(pack)
  const [took, setTook] = useState('')
  const [busy, setBusy] = useState(false)
  const sent = input.settings.taxSent?.[term.id] ?? ''
  const due = taxTermDue(today)?.id === term.id
  const text = taxPackText(pack, checks, sender)

  const make = () => new File([xlsxBytes(taxPackSheets(pack, checks, { company: profile.company, bizNo: profile.bizNo, ceo: profile.ceo })) as BlobPart], taxFileName(term), { type: XLSX_MIME })

  const download = () => {
    saveFile(make())
    setTook(term.id)
    showToast('엑셀 파일을 내려받았어요 — 세무사에게 보내고 [보냈어요] 를 눌러 주세요')
  }
  const share = async () => {
    const file = make()
    if (!canShareFile(file)) {
      download()
      return
    }
    try {
      if (await shareFile(file, text)) setTook(term.id)
    } catch {
      // 넘기기를 막은 앱 안 브라우저 — 내려받기로
      download()
    }
  }
  const copy = async () => showToast((await copyText(text)) ? '보낼 글을 복사했어요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')

  const mark = async (value: string, said: string) => {
    if (busy) return
    setBusy(true)
    const key = term.id
    const put = (v: string) =>
      patchSettings(workspaceId, (now) => {
        const next = { ...now.taxSent }
        if (v) next[key] = v
        else delete next[key]
        return { ...now, taxSent: next }
      })
    try {
      onSettings(await put(value))
      if (value)
        showToast(said, {
          label: '되돌리기',
          onClick: () => {
            put(sent).then(onSettings, () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'))
          },
        })
      else showToast(said)
      if (value === 'skip') onClose()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const rows: { key: string; label: string; count: number; amount: number }[] = [
    { key: 'in', label: '들어온 돈', count: totals.receivedCount, amount: totals.received },
    { key: 'cost', label: '쓴 돈', count: pack.costs.length, amount: totals.cost },
    ...(pack.agents.length ? [{ key: 'agent', label: '영업자 수수료', count: pack.agents.length, amount: totals.agent }] : []),
  ]

  return (
    <BottomSheet title="세무사에게 보낼 자료" onClose={onClose}>
      <div className="flex flex-col gap-4" data-testid="tax-sheet" data-term={term.id}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="어느 기간">
          {terms.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === term.id}
              onClick={() => setId(t.id)}
              data-testid="tax-term"
              data-term={t.id}
              className={`tap t-sub min-h-10 rounded-full border px-3.5 font-medium whitespace-nowrap ${t.id === term.id ? 'border-brand-600 font-semibold text-brand-700' : 'border-slate-200 text-slate-700 hover:border-slate-300'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {due && <p className="t-sub break-keep text-slate-600">부가세 확정신고는 {taxMd(term.due)}까지예요 — 세무사에게는 며칠 먼저 보내세요.</p>}
        {empty ? (
          <p className="t-body break-keep text-slate-700" data-testid="tax-empty">
            이 기간에 적힌 돈이 없어요. 통장 내역을 넣으면 들어온 돈과 쓴 돈이 한 번에 적혀요.{' '}
            <Link to="/money?bank=1" className="font-semibold text-brand-700 hover:underline">
              통장 내역 넣기
            </Link>
          </p>
        ) : (
          <>
            <dl className="divide-y divide-slate-100 rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="tax-rows">
              {rows.map((r) => (
                <div key={r.key} className="flex items-baseline gap-3 px-4 py-2.5" data-row={r.key}>
                  <dt className="t-body min-w-0 flex-1 break-keep text-slate-700">
                    {r.label} <span className="t-sub text-slate-500">{r.count}건</span>
                  </dt>
                  <dd className="t-body shrink-0 font-semibold whitespace-nowrap text-slate-900 tabular-nums">{formatKrw(r.amount)}</dd>
                </div>
              ))}
            </dl>
            {(checks.length > 0 || (loaded && !profile.bizNo)) && (
              <section aria-label="보내기 전에 확인">
                <h3 className="t-card font-semibold text-slate-900">보내기 전에 확인</h3>
                <ul className="mt-1 flex flex-col divide-y divide-slate-100">
                  {checks.map((c) => (
                    <li key={c.key} className="flex items-center gap-3 py-1.5" data-testid="tax-check" data-check={c.key}>
                      <span className="t-sub min-w-0 flex-1 break-keep text-slate-700">{c.text}</span>
                      {c.path && (
                        <Link to={c.path} className="tap t-sub inline-flex min-h-10 shrink-0 items-center font-semibold text-brand-700 hover:underline">
                          {c.cta}
                        </Link>
                      )}
                    </li>
                  ))}
                  {loaded && !profile.bizNo && (
                    <li className="flex items-center gap-3 py-1.5" data-testid="tax-check" data-check="me">
                      <span className="t-sub min-w-0 flex-1 break-keep text-slate-700">내 사업자등록번호를 적어 두면 표 맨 위에 들어가요</span>
                      <Link to="/me" className="tap t-sub inline-flex min-h-10 shrink-0 items-center font-semibold text-brand-700 hover:underline">
                        적기
                      </Link>
                    </li>
                  )}
                </ul>
              </section>
            )}
            <p className="t-sub break-keep text-slate-600">업체 이름 · 사업자등록번호 · 금액이 들어가요. 세액은 계산하지 않아요.</p>
            <div className="flex flex-wrap items-center gap-2">
              {phone ? (
                <Button variant={took === term.id ? 'secondary' : 'primary'} onClick={() => void share()} disabled={busy} data-testid="tax-share">
                  <Send aria-hidden="true" className="size-4" /> 보내기
                </Button>
              ) : (
                <Button variant={took === term.id ? 'secondary' : 'primary'} onClick={download} disabled={busy} data-testid="tax-download">
                  <Download aria-hidden="true" className="size-4" /> 엑셀 내려받기
                </Button>
              )}
              <Button variant="secondary" onClick={() => void copy()} data-testid="tax-copy">
                <Copy aria-hidden="true" className="size-4" /> 보낼 글 복사
              </Button>
              {!(sent && sent !== 'skip') && (
                <Button variant={took === term.id ? 'primary' : 'secondary'} onClick={() => void mark(today, '세무사에게 보낸 것으로 적었어요')} disabled={busy} data-testid="tax-sent">
                  보냈어요
                </Button>
              )}
            </div>
          </>
        )}
        {sent && sent !== 'skip' && (
          <p className="t-sub flex flex-wrap items-center gap-x-3 text-slate-600" data-testid="tax-sent-on">
            {taxMd(sent)}에 보낸 것으로 적혀 있어요
            <button type="button" onClick={() => void mark('', '보낸 표시를 지웠어요')} disabled={busy} className="tap min-h-10 font-semibold text-slate-600 hover:underline">
              지우기
            </button>
          </p>
        )}
        {due && !sent && (
          <button type="button" onClick={() => void mark('skip', '이번 신고는 넘겼어요')} disabled={busy} className="tap t-sub min-h-10 self-start font-semibold text-slate-600 hover:underline" data-testid="tax-skip">
            이번엔 안 보내요
          </button>
        )}
      </div>
    </BottomSheet>
  )
}
