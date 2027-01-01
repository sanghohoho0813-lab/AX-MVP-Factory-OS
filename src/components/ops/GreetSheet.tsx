/**
 * D-1044 새해 · 명절 인사 창 — ① 누구에게(켜고 끄기 · 모두에게 넣을 한마디) → ② 한 분씩 넘기며 보내기.
 *
 *  - 글은 규칙이 만든다(services/greeting) · 한 분 것만 고칠 수 있고, 고친 글 · 켜고 끈 것은 닫아도 이 기기에 남는다.
 *  - 휴대폰은 [문자로 열기](받는 분 번호 · 글이 채워진 채) · PC 는 [복사]. 보내는 것은 사람이라 [보냈어요] 를 눌러야 적힌다.
 *  - 같은 분의 업체가 둘이면 한 통 — 두 기록에 모두 적힌다.
 *  - D-1082 '지난해 서류 부탁' 도 이 창 — 분마다 없는 서류만 · [보냈어요] 는 그 업체 서류함 '요청한 서류' 로(services/yearDocs).
 *  - D-1079 '올해 달라진 것 안내' 도 이 창 — 무엇을 알릴지 켜고 끄면 분마다 해당되는 것만 글에 들어간다(services/yearNews).
 *  - D-1101 '세금 신고 전 확인' 도 이 창 — 담당 세무사께 그대로 전할 글 · 우리가 센 금액은 '나만 보기' 줄에만(services/filingCheck).
 *  - D-1109 '주주총회 준비 안내' 도 이 창 — 결산 뒤 석 달 안에 정하실 것(임원 임기 · 보수 한도 · 배당 · 퇴직금 기준 · services/agm).
 */
import { useContext, useMemo, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useCustomerAudience } from '../../config/customerAudience'
import { AuthContext } from '../../auth/authContext'
import { errorText } from '../../lib/errorText'
import { josa } from '../../lib/josa'
import { mobileDigits } from '../../lib/smsLink'
import { useIsPhone } from '../../lib/useIsPhone'
import { GREET_GROUP_WORD, TELL_DEFAULT, backLine, greetNotice, greetRows, soundsAd, type GreetRow, type GreetSeason } from '../../services/greeting'
import { markEachSent } from '../../services/noticeSend'
import type { ContactTouch } from '../../services/recontact'
import { withUploadLine } from '../../services/uploadHint'
import { yearDocsDue, yearDocsOf } from '../../services/yearDocs'
import { markYearDocsAsked } from '../../services/yearDocsSave'
import { newsForClient } from '../../services/fundNews'
import { TELL_ORDER, newsNow, newsOf, type TellId } from '../../services/yearNews'
import { copyText } from '../../lib/copyText'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'
import { YearDocLink } from './YearDocLink'
import { isPicked, type GreetPrefs } from './greetPrefs'

const SHOW = 6
const EXTRA_MAX = 80
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const textKey = (ws: string | null, id: string) => `axmvp.draft.greet.${ws ?? 'local'}.${id}`
function readTexts(key: string): Record<string, string> {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Record<string, string> | null
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export function GreetSheet({
  season,
  clients,
  today,
  workspaceId,
  touch,
  prefs,
  onPrefs,
  onSaved,
  onSkip,
  onClose,
}: {
  season: GreetSeason
  clients: readonly ClientOpsRecord[]
  today: string
  workspaceId: string | null
  touch: ReadonlyMap<string, ContactTouch> | null
  prefs: GreetPrefs
  onPrefs: (next: GreetPrefs) => void
  onSaved: (record: ClientOpsRecord) => void
  /** 이번엔 보내지 않기 — 인사할 때일 때만 */
  onSkip?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const me = auth?.session?.user.id ?? 'local'
  const sender = useSenderLine()
  const isPhone = useIsPhone()
  const law = season.kind === 'law'
  const docs = season.kind === 'docs'
  const tax = season.kind === 'tax'
  const agm = season.kind === 'agm'
  /** 회사마다 글 · 때 · 표시가 다른 안내 */
  const perFirm = tax || agm
  const customer = useCustomerAudience()
  const tell = prefs.tell ?? TELL_DEFAULT
  const rows = useMemo(() => greetRows(clients, season, today, sender, touch, prefs.extra, tell), [clients, season, today, sender, touch, prefs.extra, tell])
  /** 켤 수 있는 것 — 지금 철이 맞고, 해당되는 고객이 있는 것(곳 수) */
  const tells = useMemo(() => {
    if (!law) return []
    const live = new Set(newsNow(today).map((n) => n.id))
    const count = new Map<TellId, number>()
    for (const c of clients) if (!c.archivedAt) for (const id of newsForClient(c, today)) count.set(id, (count.get(id) ?? 0) + 1)
    return TELL_ORDER.filter((id) => live.has(id) && count.has(id)).map((id) => ({ id, name: newsOf(id).name, count: count.get(id) ?? 0 }))
  }, [law, clients, today])
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])
  const picked = rows.filter((r) => isPicked(prefs, r))
  const left = picked.filter((r) => !r.sentOn)
  const sentCount = rows.filter((r) => r.sentOn).length

  const key = textKey(workspaceId, season.id)
  const [texts, setTexts] = useState<Record<string, string>>(() => readTexts(key))
  const keepText = (id: string, v: string | null) => {
    const next = { ...texts }
    if (v === null) delete next[id]
    else next[id] = v
    setTexts(next)
    try {
      sessionStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* 저장 공간이 없어도 창은 돈다 */
    }
  }
  const clientOf = (id: string) => clients.find((c) => c.id === id)
  const textOf = (r: GreetRow) => texts[r.id] ?? r.text

  /** 보내기 차례 — 시작할 때 정한다(보낼 때마다 번호가 바뀌지 않게) */
  const [queue, setQueue] = useState<string[] | null>(null)
  const [at, setAt] = useState(0)
  const [took, setTook] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [extra, setExtra] = useState(prefs.extra)
  const saveExtra = (v: string) => {
    setExtra(v)
    onPrefs({ ...prefs, extra: v })
  }

  const row = queue ? byId.get(queue[at]) : undefined
  const over = queue !== null && !row
  const go = (n: number) => {
    setTook(null)
    setAt(n)
  }

  const toggle = (r: GreetRow) => {
    const on = isPicked(prefs, r)
    const strip = (l: string[]) => l.filter((x) => x !== r.id)
    // 쉬는 분(D-1103)을 켰다 끈 것은 '안 보냄' 이 아니다 — 며칠 뒤에는 다시 켜진 채로
    onPrefs({ ...prefs, on: on ? strip(prefs.on) : [...strip(prefs.on), r.id], off: on && !r.rest ? [...strip(prefs.off), r.id] : strip(prefs.off) })
  }

  const copy = async (r: GreetRow) => {
    const ok = await copyText(textOf(r))
    if (ok) setTook(r.id)
    showToast(ok ? '복사했어요 — 카톡에 붙여 보내고 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')
  }

  const sent = async (r: GreetRow) => {
    if (busy) return
    setBusy(true)
    try {
      const text = textOf(r)
      const res = docs ? await markYearDocsAsked(r, season, text, { workspaceId, logOwner: me, today }) : await markEachSent(r.ids.map((id) => greetNotice(r, season, text, id)), { workspaceId, logOwner: me, today, known: clients })
      for (const s of res.saved) onSaved(s)
      showToast(docs ? `${r.who} — 서류함에 ‘요청함’ 으로 적었어요` : `${r.who} — 보낸 것으로 적었어요`, {
        label: '되돌리기',
        onClick: () => {
          res.undo().then(
            (back) => {
              for (const b of back) onSaved(b)
              showToast('되돌렸어요 — 아직 안 보낸 분으로 두었어요')
            },
            () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'),
          )
        },
      })
      go(at + 1)
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const start = () => {
    setQueue(left.map((r) => r.id))
    go(0)
  }

  /* ---------------------------------------------------------------- */

  const list = (group: GreetRow['group']) => {
    const all = rows.filter((r) => r.group === group)
    if (!all.length) return null
    const folded = group === 'other' && !open.other
    const shown = open[group] ? all : all.slice(0, SHOW)
    return (
      <section key={group} data-testid={`greet-group-${group}`} data-count={all.length}>
        {group === 'other' ? (
          <button type="button" aria-expanded={!folded} onClick={() => setOpen((o) => ({ ...o, other: !o.other }))} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="greet-other">
            <ChevronRight aria-hidden="true" className={`size-4 ${folded ? '' : 'rotate-90'}`} /> {GREET_GROUP_WORD.other} {all.length}곳
          </button>
        ) : (
          <h3 className="t-card font-semibold text-slate-900">
            {GREET_GROUP_WORD[group]} {all.length}
          </h3>
        )}
        {!folded && (
          <ul>
            {shown.map((r) => (
              <li key={r.id} data-testid="greet-row" data-client={r.id} data-on={isPicked(prefs, r) ? '1' : '0'} data-sent={r.sentOn}>
                {/* 보낸 분은 체크 칸 대신 ✓ — 다시 켜도 두 번 보내지 않는다 */}
                <label className={`tap flex min-h-11 items-center gap-2.5 ${r.sentOn ? '' : 'cursor-pointer'}`}>
                  {r.sentOn ? <Check aria-hidden="true" className="size-5 shrink-0 text-success-700" /> : <input type="checkbox" checked={isPicked(prefs, r)} onChange={() => toggle(r)} className="size-5 shrink-0 accent-brand-600" />}
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                    <span className="t-body min-w-0 font-medium break-keep text-slate-900 [overflow-wrap:anywhere]">{r.name}</span>
                    <span className="t-sub break-keep text-slate-600">{[r.who, r.why, r.sentOn ? `${md(r.sentOn)} 보냄` : texts[r.id] ? '고친 글' : '', r.rest].filter(Boolean).join(' · ')}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {!folded && group !== 'other' && all.length > SHOW && (
          <button type="button" className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline" onClick={() => setOpen((o) => ({ ...o, [group]: !o[group] }))} data-testid="greet-more">
            {open[group] ? '접기' : `${all.length - SHOW}곳 더 보기`}
          </button>
        )}
      </section>
    )
  }

  const footer = !queue ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {onSkip && (
        <Button variant="ghost" onClick={onSkip} data-testid="greet-skip">
          이번엔 안 보내기
        </Button>
      )}
      <Button variant="primary" disabled={!left.length} onClick={start} data-testid="greet-start">
        {left.length ? `${left.length}분께 한 분씩 보내기` : sentCount ? '다 보냈어요' : '보낼 분을 골라 주세요'}
      </Button>
    </div>
  ) : over ? (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant={left.length ? 'secondary' : 'primary'} onClick={left.length ? () => setQueue(null) : onClose} data-testid="greet-done">
        {left.length ? '목록 보기' : '닫기'}
      </Button>
    </div>
  ) : row ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="ghost" onClick={() => go(at + 1)} disabled={busy} data-testid="greet-next">
        {row.sentOn ? '다음' : '건너뛰기'}
      </Button>
      {!row.sentOn && (
        <>
          <Button variant={took === row.id || (isPhone && mobileDigits(row.phone)) ? 'secondary' : 'primary'} onClick={() => void copy(row)} disabled={busy} data-testid="greet-copy">
            <Copy aria-hidden="true" className="size-4" /> 복사
          </Button>
          <SmsButton phone={row.phone} text={textOf(row)} name={row.who} primary={took !== row.id} onOpen={() => setTook(row.id)} testId="greet-sms" />
          <Button variant={took === row.id ? 'primary' : 'secondary'} onClick={() => void sent(row)} disabled={busy} data-testid="greet-sent">
            {busy ? '적는 중…' : '보냈어요'}
          </Button>
        </>
      )}
    </div>
  ) : null

  return (
    <Modal
      open
      size="lg"
      title={season.word}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={footer}
    >
      <div className="flex flex-col gap-4" data-testid="greet-sheet" data-season={season.id} data-step={!queue ? 'list' : over ? 'done' : 'one'}>
        {!queue && (
          <>
            <p className="t-sub break-keep text-slate-600">{tax ? '기록에 근거가 있는 것만 — 고객이 담당 세무사께 그대로 전하면 돼요' : agm ? '결산 뒤 석 달 안에 총회에서 정하실 것 — 그 회사 기록에 맞춰 골랐어요' : docs ? '업체마다 지난해 것이 없는 서류만 골랐어요 — 보낸 뒤 들어온 서류는 저절로 빠져요' : law ? '법령 · 고시 · 공고로 확인한 것만 — 분마다 해당되는 것만 글에 들어가요' : '분마다 부르는 말과 글이 달라요 — 글은 한 분씩 넘기며 고칠 수 있어요'}</p>
            {law && (
              <fieldset className="flex flex-col gap-1.5" data-testid="greet-tell">
                <legend className="t-sub mb-1.5 font-semibold text-slate-800">무엇을 알려 드릴까요?</legend>
                <div className="flex flex-wrap gap-1.5">
                  {tells.map((t) => {
                    const on = tell.includes(t.id)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onPrefs({ ...prefs, tell: TELL_ORDER.filter((id) => (id === t.id ? !on : tell.includes(id))) })}
                        className={`tap t-sub inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 font-semibold ${on ? 'border-brand-600 bg-white text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
                        data-testid={`greet-tell-${t.id}`}
                      >
                        {on && <Check aria-hidden="true" className="size-4" />}
                        {t.name} <span className="tabular-nums">{t.count}곳</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            )}
            {!docs && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="greet-extra" className="t-sub font-semibold text-slate-800">
                모두에게 넣을 한마디(선택)
              </label>
              <input
                id="greet-extra"
                value={extra}
                maxLength={EXTRA_MAX}
                onChange={(e) => saveExtra(e.target.value)}
                className="t-body min-h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-brand-500 focus:outline-none"
                data-testid="greet-extra"
              />
              {!extra && !law && !perFirm && (
                <button type="button" onClick={() => saveExtra(backLine(season))} className="tap t-sub min-h-10 self-start text-left font-semibold break-keep text-brand-700 hover:underline" data-testid="greet-back-line">
                  + {backLine(season)}
                </button>
              )}
              {soundsAd(extra) && (
                <p className="t-sub break-keep text-warning-800" data-testid="greet-ad">
                  상품 · 신청 이야기가 들어가면 인사가 아니라 광고 문자가 돼요 — 빼고 보내는 편이 안전해요.
                </p>
              )}
            </div>
            )}
            {rows.length === 0 && <p className="t-body break-keep text-slate-700">{tax ? '신고 전에 확인할 고객이 없어요 — 가입자 명부 · 연구소 · 설립일이 기록에 있어야 보여요.' : agm ? '곧 정기 주주총회를 여는 고객이 없어요 — 주식회사인 고객만 결산월에 맞춰 보여요.' : docs ? '지금 새로 부탁할 서류가 없어요 — 계약 고객마다 지난해 서류가 있거나 이미 부탁해 두었어요.' : law && clients.length ? '보낼 내용이 없어요 — 위에서 하나 이상 골라 주세요.' : '아직 등록한 고객이 없어요.'}</p>}
            {(['client', 'talk', 'other'] as const).map(list)}
          </>
        )}
        {queue && over && (
          <p className="t-body break-keep text-slate-800" data-testid="greet-over">
            {left.length ? `끝까지 넘겼어요 — 아직 안 보낸 분이 ${left.length}분 있어요.` : docs ? `모두 부탁했어요 — ${sentCount}분이에요. 아직 안 온 것은 때가 되면 오늘 ‘보낼 안내’ 에서 알려 드려요.` : `${josa(season.word, '을/를')} 다 보냈어요 — 모두 ${sentCount}분이에요.`}
          </p>
        )}
        {queue && row && (
          <>
            <div className="flex items-center gap-2">
              <button type="button" aria-label={at === 0 ? '목록으로' : '앞 분으로'} onClick={() => (at === 0 ? setQueue(null) : go(at - 1))} disabled={busy} className="tap flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-50" data-testid="greet-prev">
                <ArrowLeft aria-hidden="true" className="size-5" />
              </button>
              <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                <strong className="t-card min-w-0 font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]" data-testid="greet-who">
                  {row.who}
                </strong>
                <span className="t-sub min-w-0 break-keep text-slate-600 [overflow-wrap:anywhere]">{row.name}</span>
              </p>
              <span className="t-sub shrink-0 text-slate-600 tabular-nums" data-testid="greet-at">
                {at + 1} / {queue.length}
              </span>
            </div>
            {row.sentOn ? (
              <p className="t-body break-keep text-slate-700" data-testid="greet-already">
                {md(row.sentOn)}에 보낸 것으로 적혀 있어요{docs && row.why ? ` · ${row.why}` : ''}.
              </p>
            ) : (
              <>
                <textarea
                  key={row.id}
                  value={textOf(row)}
                  onChange={(e) => keepText(row.id, e.target.value === row.text ? null : e.target.value)}
                  rows={docs || perFirm ? (isPhone ? 14 : 12) : isPhone ? 10 : 7}
                  aria-label={`${row.who}께 보낼 글`}
                  className="t-body w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 leading-relaxed break-keep text-slate-800 focus:border-brand-500 focus:outline-none"
                  data-testid="greet-text"
                />
                {perFirm && !!row.care?.length && (
                  <ul className="flex flex-col gap-1" data-testid="greet-care">
                    {row.care.map((line) => (
                      <li key={line} className="t-sub break-keep text-slate-700">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
                {perFirm && !customer && !!row.inner?.length && (
                  <div className="rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2.5" data-testid="greet-inner">
                    <p className="t-sub font-semibold text-slate-800">나만 보기 — 글에는 들어가지 않아요</p>
                    <ul className="mt-1 flex flex-col gap-1">
                      {row.inner.map((line) => (
                        <li key={line} className="t-sub break-keep text-slate-600">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {docs && clientOf(row.id) && (
                  <YearDocLink
                    client={clientOf(row.id)!}
                    text={textOf(row)}
                    until={yearDocsDue(yearDocsOf(clientOf(row.id)!, today), today)}
                    today={today}
                    workspaceId={workspaceId}
                    onLinked={(c) => {
                      if (texts[row.id] !== undefined) keepText(row.id, withUploadLine(texts[row.id], c, today))
                      onSaved(c)
                    }}
                  />
                )}
                {texts[row.id] !== undefined && (
                  <button type="button" onClick={() => keepText(row.id, null)} className="tap t-sub min-h-10 self-start font-semibold text-slate-600 hover:underline" data-testid="greet-reset">
                    처음 글로
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
