/**
 * D-1135 내 소개 한 장 — 그림(카톡 · 인쇄)과 같이 보낼 글. 처음이면 적는 칸부터, 적어 둔 분께는 바로 그림부터.
 *
 *  - 처음 글은 내 정보에서 가져온다(지어내지 않는다). 함께한 결과 · 후기는 사람이 고른 것만(services/introCard).
 *  - 첫 인사 글 뒤(to) · 소개 부탁 글 옆(link — 누구 소개인지 담긴 주소)에서도 같은 창이 열린다.
 *  - 보내는 것은 사람이다 — 여기서는 '보냈다' 고 적지 않는다.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, ImageDown, Pencil, Printer } from 'lucide-react'
import { useViewingPilot } from '../../auth/osAccess'
import { copyText } from '../../lib/copyText'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { errorText } from '../../lib/errorText'
import { canShareFile, saveFile, shareFile } from '../../lib/saveFile'
import { svgSrc, svgToPng } from '../../lib/svgPng'
import { useIsPhone } from '../../lib/useIsPhone'
import { useNotoSvg } from '../../lib/useNotoSvg'
import { useIntakeLink } from '../../pages/marketing/useIntakeLink'
import { loadBrand, saveBrand, useBrandProfile } from '../../services/brandProfile'
import { listClients } from '../../services/clientOpsService'
import { pickVoices } from '../../services/clientReviews'
import { customerWho } from '../../services/customerWho'
import { defaultIntakeTitle, intakeErrorText, intakeUrl, saveIntakeLink } from '../../services/intakeLink'
import { INTRO_CAREER_MAX, INTRO_DOES_MAX, INTRO_ITEM_MAX, INTRO_LINE_MAX, INTRO_W, INTRO_WHO_MAX, buildIntro, introDoubts, introFrom, introReady, introSvg, introText, loadIntro, saveIntro, type IntroDraft } from '../../services/introCard'
import type { SubsidyBook } from '../../services/subsidyIncome'
import { pickTrack, trackItems } from '../../services/trackRecord'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useCurrentUser, useOrgName, useSenderLine } from '../layout/useCurrentUser'
import { TrackPicker } from '../sales/TrackPicker'
import { VoicePicker } from '../sales/VoicePicker'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const field = 't-body min-h-11 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-brand-500 focus:outline-none'
const lines = (s: string, count: number, max: number): string[] =>
  [...new Set(s.split('\n').map((x) => x.replace(/^[-·•\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, max)).filter(Boolean))].slice(0, count)

export function IntroSheet({ workspaceId, to, link: given = '', after = false, onClose }: { workspaceId: string | null; /** 받는 분이 정해져 있을 때 */ to?: ClientOpsRecord; /** 누구 소개인지 담긴 상담 신청 주소 */ link?: string; /** 첫 인사 글 바로 뒤 */ after?: boolean; onClose: () => void }) {
  const { showToast } = useToast()
  const viewing = useViewingPilot()
  const me = useCurrentUser()
  const org = useOrgName()
  const sender = useSenderLine()
  const phone = useIsPhone()
  const { profile, loaded, workspaceId: brandWs } = useBrandProfile()
  const brandReady = loaded && brandWs === workspaceId
  const { ent } = useEntitlements()
  const hiring = featureUsable(ent, 'employment')
  const { state, setState, status, refresh } = useIntakeLink(workspaceId)
  const slug = state?.role === 'owner' ? (state.link?.slug ?? '') : ''
  const canMake = !given && state?.role === 'owner' && !state.link
  const [draft, setDraft] = useState<IntroDraft | null>(null)
  const [fail, setFail] = useState('')
  const [tries, setTries] = useState(0)
  const [edit, setEdit] = useState(false)
  const [does, setDoes] = useState('')
  const [career, setCareer] = useState('')
  const [tel, setTel] = useState<string | null>(null)
  const [clients, setClients] = useState<readonly ClientOpsRecord[] | null>(null)
  const [books, setBooks] = useState<ReadonlyMap<string, SubsidyBook> | undefined>(undefined)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const dirty = useRef(false)

  // 내 정보 · 저장해 둔 소개 — 둘 다 읽은 뒤에 연다(빈 것으로 여겨 덮지 않게)
  useEffect(() => {
    let live = true
    setFail('')
    void (async () => {
      try {
        const [b, saved] = await Promise.all([loadBrand(workspaceId), loadIntro(workspaceId)])
        if (!live || dirty.current) return
        const d = saved ?? introFrom(b)
        setDraft(d)
        setDoes(d.does.join('\n'))
        setCareer(d.career.join('\n'))
        setEdit(!saved)
      } catch {
        if (live) setFail('내 정보를 읽지 못했어요 — 적어 둔 것이 지워진 것은 아니에요.')
      }
    })()
    return () => {
      live = false
    }
  }, [workspaceId, tries])
  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const all = await listClients(workspaceId)
        if (!live) return
        setClients(all)
        if (!hiring) return
        const m = await import('../../services/subsidyIncome')
        const got = await m.loadSubsidyBooks(workspaceId, all.map((c) => c.id)).catch(() => null)
        if (!live) return
        if (got) setBooks(got)
        else setNote('고용지원금 기록은 읽지 못해 빠졌어요.')
      } catch {
        if (live) setNote('업체 기록을 읽지 못해 함께한 결과 · 후기는 지금 넣을 수 없어요.')
      }
    })()
    return () => {
      live = false
    }
  }, [workspaceId, hiring, tries])

  const set = (patch: Partial<IntroDraft>) => {
    dirty.current = true
    setDraft((d) => (d ? { ...d, ...patch } : d))
  }
  const now = useMemo<IntroDraft | null>(() => (draft ? { ...draft, does: lines(does, INTRO_DOES_MAX, INTRO_ITEM_MAX), career: lines(career, INTRO_CAREER_MAX, INTRO_WHO_MAX) } : null), [draft, does, career])
  const doc = useMemo(() => {
    if (!now) return null
    const list = clients ?? []
    const name = profile.name.trim() || [me.name, me.title].filter(Boolean).join(' ')
    return buildIntro(
      now,
      { name, company: profile.company.trim() || org, phone: profile.phone, link: given || (slug ? intakeUrl(slug) : '') },
      { track: pickTrack(trackItems(list, { keep: now.track, subsidy: books }), now.track).map((x) => x.text), voices: pickVoices(list, now.voices, to?.id) },
    )
  }, [now, clients, books, profile, me.name, me.title, org, given, slug, to?.id])
  const paper = useMemo(() => (doc && introReady(doc) ? introSvg(doc) : null), [doc])
  const shown = useNotoSvg(paper?.svg ?? '')
  const text = doc ? introText(doc, { to: to ? customerWho(to) : undefined, sender, after }) : ''
  const doubts = now ? introDoubts(now) : []
  const ready = !!doc && introReady(doc) && brandReady
  /** 고른 결과 · 후기가 아직 읽히지 않았으면 빠진 채 나가지 않게 기다린다 */
  const waiting = !!now && ((clients === null && !note && (now.track.length > 0 || now.voices.length > 0)) || (now.link && !given && status === 'loading'))
  /** 상담 신청 주소를 못 읽었다 — 말없이 무늬가 빠진 그림이 나가지 않게 알린다 */
  const noLink = !!now?.link && !given && status === 'off'

  const run = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } catch (cause) {
      showToast(errorText(cause, '하지 못했어요 — 적은 것은 그대로 있어요. 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }
  const save = () =>
    run(async () => {
      if (!now) return
      if (!viewing) {
        const t = tel?.trim()
        if (t && t !== profile.phone) await saveBrand(workspaceId, { ...profile, phone: t }, profile)
        const kept = await saveIntro(workspaceId, now)
        setDraft(kept)
        setTel(null)
      }
      dirty.current = false
      setEdit(false)
    })
  const make = () =>
    run(async () => {
      if (!workspaceId) return
      try {
        setState(await saveIntakeLink(workspaceId, defaultIntakeTitle(me.name, profile.company), ''))
        showToast('상담 신청 주소를 만들었어요 — 소개에 넣었어요')
      } catch (cause) {
        showToast(intakeErrorText(cause))
      }
    })
  const image = () =>
    run(async () => {
      if (!paper) return
      const file = await svgToPng(paper.svg, INTRO_W, paper.height, 'intro.png', 1)
      if (phone && canShareFile(file)) {
        await shareFile(file, '')
        return
      }
      saveFile(file)
      showToast('소개 그림을 저장했어요 — 카톡에 붙여 보내세요')
    })
  const copy = () => run(async () => showToast((await copyText(text)) ? '소개 글을 복사했어요' : '복사하지 못했어요 — 다시 눌러 주세요'))

  const title = to ? `내 소개 한 장 — ${to.companyName}` : '내 소개 한 장'
  return (
    <>
      <Modal
        open
        title={title}
        size="lg"
        onClose={onClose}
        footer={
          !draft ? undefined : edit ? (
            <Button variant="primary" disabled={busy || !ready} onClick={() => void save()} data-testid="intro-save">
              {busy ? '저장하는 중…' : '소개 그림 보기'}
            </Button>
          ) : (
            <>
              <Button variant="primary" disabled={busy || !paper || waiting} onClick={() => void image()} data-testid="intro-image">
                <ImageDown aria-hidden="true" className="size-4" /> {phone ? '그림 보내기' : '그림 저장'}
              </Button>
              <Button variant="secondary" disabled={busy || waiting} onClick={() => void copy()} data-testid="intro-copy">
                <Copy aria-hidden="true" className="size-4" /> 글 복사
              </Button>
              {!phone && (
                <Button variant="secondary" disabled={busy || waiting} onClick={() => window.print()} data-testid="intro-print">
                  <Printer aria-hidden="true" className="size-4" /> 인쇄
                </Button>
              )}
            </>
          )
        }
      >
        <div className="flex flex-col gap-3" data-testid="intro-sheet" data-step={!draft ? 'wait' : edit ? 'edit' : 'paper'}>
          {!draft ? (
            <p role="status" className="t-body break-keep text-slate-700">
              {fail || '적어 둔 것을 읽는 중이에요…'}
              {fail && (
                <button type="button" onClick={() => setTries((n) => n + 1)} className="tap ml-2 min-h-10 font-semibold text-slate-800 hover:underline">
                  다시 읽기
                </button>
              )}
            </p>
          ) : edit ? (
            <>
              <p className="t-sub break-keep text-slate-600">처음 만나는 분께 보낼 한 장이에요. 비운 칸은 그림에 안 나와요.</p>
              <label className="block">
                <span className="t-sub font-semibold text-slate-800">도와드리는 일 — 줄마다 하나, {INTRO_DOES_MAX}개까지</span>
                <textarea value={does} rows={4} onChange={(e) => { dirty.current = true; setDoes(e.target.value) }} placeholder={'예: 정책자금 신청 준비\n직원 뽑을 때 받는 지원금 확인'} className={`${field} mt-1`} data-testid="intro-does" />
              </label>
              <label className="block">
                <span className="t-sub font-semibold text-slate-800">한 줄 소개</span>
                <input value={draft.line} maxLength={INTRO_LINE_MAX} onChange={(e) => set({ line: e.target.value })} placeholder="예: 서류부터 사후관리까지 한 사람이 챙깁니다" className={`${field} mt-1`} data-testid="intro-line" />
              </label>
              <label className="block">
                <span className="t-sub font-semibold text-slate-800">이런 분께</span>
                <input value={draft.who} maxLength={INTRO_WHO_MAX} onChange={(e) => set({ who: e.target.value })} placeholder="예: 직원 10명 안팎 제조업 대표님" className={`${field} mt-1`} data-testid="intro-who" />
              </label>
              <label className="block">
                <span className="t-sub font-semibold text-slate-800">지나온 길(경력 · 자격) — 줄마다 하나, {INTRO_CAREER_MAX}개까지</span>
                <textarea value={career} rows={2} onChange={(e) => { dirty.current = true; setCareer(e.target.value) }} placeholder={'예: 은행 기업대출 15년'} className={`${field} mt-1`} data-testid="intro-career" />
              </label>
              {clients && <TrackPicker records={clients} works={now?.does ?? []} picked={draft.track} onPicked={(track) => set({ track })} subsidy={books} note={note} />}
              {clients && <VoicePicker records={clients} works={now?.does ?? []} picked={draft.voices} onPicked={(voices) => set({ voices })} />}
              {!clients && note && <p className="t-sub break-keep text-slate-600">{note}</p>}
              <fieldset className="flex flex-col gap-1">
                <legend className="t-sub font-semibold text-slate-800">연락받는 길</legend>
                <label className="t-body flex min-h-11 items-center gap-2 text-slate-800">
                  <input type="checkbox" checked={draft.phone} onChange={(e) => set({ phone: e.target.checked })} className="size-5" data-testid="intro-phone-on" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">내 번호 {profile.phone || '(아직 안 적음)'}</span>
                </label>
                {draft.phone && !profile.phone && !viewing && (
                  <input value={tel ?? ''} inputMode="tel" maxLength={40} onChange={(e) => { dirty.current = true; setTel(e.target.value) }} placeholder="예: 010-0000-0000" aria-label="내 번호" className={field} data-testid="intro-tel" />
                )}
                {(given || slug) && (
                  <label className="t-body flex min-h-11 items-center gap-2 break-keep text-slate-800">
                    <input type="checkbox" checked={draft.link} onChange={(e) => set({ link: e.target.checked })} className="size-5" data-testid="intro-link-on" />
                    상담 신청 네모 무늬(카메라로 비추면 열려요)
                  </label>
                )}
                {canMake && !viewing && (
                  <div className="flex items-center gap-2">
                    <p className="t-sub min-w-0 flex-1 break-keep text-slate-700">상담 신청 주소를 만들면 카메라로 비춰 바로 신청할 수 있어요.</p>
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => void make()} data-testid="intro-make">
                      주소 만들기
                    </Button>
                  </div>
                )}
                {status === 'loading' && <p className="t-sub text-slate-600">상담 신청 주소를 읽는 중…</p>}
              </fieldset>
              {doubts.length > 0 && (
                <p role="status" className="t-sub break-keep text-rose-700 [overflow-wrap:anywhere]" data-testid="intro-doubt">
                  '{doubts[0]}' — 결과를 약속하거나 신청을 대신 해 준다고 읽힐 수 있어요. 보내기 전에 한 번 더 봐 주세요.
                </p>
              )}
              {!ready && brandReady && <p className="t-sub break-keep text-slate-600">도와드리는 일을 한 줄만 적으면 그림이 나와요.</p>}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-4">
                <button type="button" onClick={() => setEdit(true)} className="tap t-sub inline-flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="intro-edit">
                  <Pencil aria-hidden="true" className="size-4" /> 고치기
                </button>
                {to && <SmsButton phone={to.contactPhone} text={text} name={to.companyName} look="link" testId="intro-sms" />}
              </div>
              {waiting && <p role="status" className="t-sub text-slate-600">업체 기록 · 상담 신청 주소를 읽는 중이에요…</p>}
              {noLink && (
                <p role="status" className="t-sub break-keep text-rose-700" data-testid="intro-no-link">
                  상담 신청 주소를 읽지 못해 네모 무늬가 빠졌어요.{' '}
                  <button type="button" onClick={() => void refresh()} className="tap min-h-10 font-semibold underline underline-offset-2">
                    다시 읽기
                  </button>
                </p>
              )}
              {note && now && (now.track.length > 0 || now.voices.length > 0) && <p role="status" className="t-sub break-keep text-rose-700">{note}</p>}
              {doubts.length > 0 && (
                <p role="status" className="t-sub break-keep text-rose-700 [overflow-wrap:anywhere]" data-testid="intro-doubt">
                  '{doubts[0]}' — 결과를 약속하거나 신청을 대신 해 준다고 읽힐 수 있어요.
                </p>
              )}
              {paper && (
                <div className="mx-auto w-full max-w-md overflow-hidden rounded-(--radius-control) border border-slate-200 bg-white">
                  <img src={svgSrc(shown)} alt={`내 소개 — ${doc?.name ?? ''}`} className="w-full" data-testid="intro-preview" />
                </div>
              )}
              <details className="rounded-(--radius-control) border border-slate-200 bg-white px-3 py-1">
                <summary className="sum-chev t-sub flex min-h-10 cursor-pointer items-center font-semibold text-slate-800">같이 보낼 글 보기</summary>
                <p className="t-sub pb-2 break-keep whitespace-pre-wrap text-slate-800 [overflow-wrap:anywhere]" data-testid="intro-text">{text}</p>
              </details>
            </>
          )}
        </div>
      </Modal>
      {!edit &&
        paper &&
        createPortal(
          <div className="print-document print-solo hidden bg-white print:block" aria-hidden="true">
            <img src={svgSrc(shown)} alt="" className="mx-auto block" style={{ maxWidth: '100%', maxHeight: '100vh', objectFit: 'contain' }} />
          </div>,
          document.body,
        )}
    </>
  )
}
