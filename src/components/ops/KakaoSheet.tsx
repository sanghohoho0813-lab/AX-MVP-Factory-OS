/**
 * D-1031 카톡 대화 붙여 넣기 — 고객과 카톡으로 정한 것을 그 업체에 한 번에.
 *
 *  ① 대화를 붙여 넣는다(오늘 대화창에 붙여 넣었으면 이미 들어와 있다) → ② 읽은 것을 보고 끈다 → [기록에 남기기]
 *  - 읽은 것만 보인다: 다음 약속 · 받을 서류 · 내가 하기로 한 것 · 업체 사정. 없는 것은 줄도 없다.
 *  - 또렷하지 않은 약속은 비워 두고 그렇다고 알린다 · 이미 적힌 약속은 저절로 바꾸지 않는다.
 *  - 누가 고객인지 · 언제 대화인지 모르면 그것만 묻는다. 규칙 계산(AI 아님) · 외부 발송 0.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ClientPickerOptions } from './ClientPickerOptions'
import { NextStepFields } from './NextStepEditor'
import { KakaoFiles } from './KakaoFiles'
import { apptHeard, apptMd, heardWords, replaceWords } from '../../services/apptResult'
import { addDaysLocal, friendlyDate, joinNextTime, splitNextTime } from '../../services/clientOpsNextAction'
import { nowDate } from '../../lib/appClock'
import { listJournalFor } from '../../services/journalService'
import { docsToAsk, filesToPut, type KakaoInput } from '../../services/kakaoSave'
import { KAKAO_KEY, clientsOfTalk, customersOf, freshOf, meOf, plainTalk, readKakaoTalk, readTalk, recentTalk, savedKeys, sureClient, talkMemo, withDays } from '../../services/kakaoTalk'
import { isKakaoTalk } from '../../services/kakaoShape'
import { asksInTalk, listAnswers, topicOf } from '../../services/myAnswers'
import type { ClientOpsRecord } from '../../types/clientOps'

const KAKAO_FILE_MAX = 600_000

const chip = (on: boolean) => `tap t-sub min-h-10 rounded-full border px-3 font-semibold ${on ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`
const dayWord = (d: string): string => friendlyDate(d)

export function KakaoSheet({
  clients,
  loading = false,
  clientId: given,
  text,
  me,
  today,
  workspaceId,
  onSave,
  onFiles,
  onFilesLater,
  onAnswers,
  onClose,
}: {
  clients: readonly ClientOpsRecord[]
  /** 다른 업체 이름을 받는 중 — 다 받아 맞춰 보기 전에는 저장하지 않는다 */
  loading?: boolean
  /** 업체 화면에서 열었으면 그 업체 */
  clientId: string | null
  text: string
  /** 내 이름 — 누가 고객인지 가린다 */
  me: string
  today: string
  workspaceId: string | null
  onSave: (clientId: string, input: KakaoInput) => Promise<boolean>
  /** 카톡으로 받은 파일을 골랐다 — 그 업체 서류 올리기로 */
  onFiles: (clientId: string, files: File[]) => void
  /** 받은 파일은 나중에 — 할 일 한 줄 */
  onFilesLater: (clientId: string, files: readonly string[]) => Promise<boolean>
  /** D-1127 물으신 것에 내가 하던 답을 꺼내거나(q) · 방금 한 답을 내 답으로 남긴다(q · a) */
  onAnswers: (record: ClientOpsRecord | null, start: { q: string; a?: string }) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(text)
  /** 읽을 글 — 카톡 꼴이면 붙여 넣는 순간, 아니면 [읽어 보기] 를 눌렀을 때 */
  const [raw, setRaw] = useState(text)
  const [fileMsg, setFileMsg] = useState('')
  const take = (t: string) => {
    setDraft(t)
    if (isKakaoTalk(t)) setRaw(t)
  }
  const pickFile = async (f: File | undefined) => {
    if (!f) return
    // 몇 년 치일 수 있다 — 맨 앞(누구와 나눈 대화인지)과 최근 것만
    const body = f.size > KAKAO_FILE_MAX ? `${await f.slice(0, 300).text()}\n${await f.slice(-KAKAO_FILE_MAX).text()}` : await f.text()
    if (isKakaoTalk(body)) {
      setFileMsg('')
      take(body)
    } else setFileMsg('카톡에서 내보낸 대화가 아니에요 — 카톡 대화방 [대화 내용 내보내기] 로 만든 파일을 골라 주세요')
  }
  const [picked, setPicked] = useState<string | null>(given)
  const [theirs, setTheirs] = useState<string[] | null>(null)
  /** 다른 업체 분 같다고 물은 뒤 사람이 고른 것 */
  const [sureOf, setSureOf] = useState(false)
  const [mineIs, setMineIs] = useState<string | null>(null)
  const [chosenDay, setLastDay] = useState<string | null>(null)
  const [heardOn, setHeardOn] = useState(true)
  const [replaceOn, setReplaceOn] = useState(false)
  /** 끈 것 · 켠 것(처음 값과 다른 것만) */
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())
  const [nextSet, setNextSet] = useState<{ on: boolean; text: string; time: string; date: string } | null>(null)
  const [busy, setBusy] = useState(false)
  /** 대화를 적은 뒤 — 카톡으로 받은 파일 넣기 */
  const [got, setGot] = useState<{ clientId: string; name: string; files: string[] } | null>(null)

  const base = useMemo(() => readKakaoTalk(raw) ?? plainTalk(raw), [raw])
  /** 카톡 꼴이 아닌 글 — 고객이 보낸 말만 복사한 것으로 읽는다 */
  const bare = !!base && !readKakaoTalk(raw)
  const undated = !!base && !base.lines.some((l) => l.day)
  // 날짜 없는 대화 — 마지막 말이 아직 오지 않은 시각이면 어제 나눈 것이다(어젯밤 대화를 아침에 붙여 넣음)
  const lastDay = useMemo(() => {
    if (chosenDay) return chosenDay
    const at = base?.lines.at(-1)?.time ?? ''
    const n = nowDate()
    return undated && at > `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}` ? addDaysLocal(today, -1) : today
  }, [chosenDay, base, undated, today])
  const { talk, older } = useMemo(() => (base ? recentTalk(withDays(base, lastDay)) : { talk: null, older: 0 }), [base, lastDay])
  const found = useMemo(() => (talk ? clientsOfTalk(talk, clients.filter((c) => !c.archivedAt), me) : []), [talk, clients, me])
  /** 업체 화면 · 그 업체 대화에서 열었는데 말한 사람은 다른 업체 분 — 말없이 그 업체에 적지 않고 고르게 한다 */
  const clash = !!given && !bare && found.length > 0 && !found.some((c) => c.id === given)
  const id = clash && picked === given && !sureOf ? null : (picked ?? (found.length === 1 && talk && sureClient(talk, found[0], me) ? found[0].id : null))
  const record = clients.find((c) => c.id === id) ?? null
  const who = useMemo(() => (talk ? customersOf(talk, me, record) : { customers: [], sure: true }), [talk, me, record])
  const customers = theirs ?? who.customers
  const askWho = !!talk && !bare && (!who.sure || theirs !== null)
  // 셋이 넘는 방 — 고객도 나도 아닌 분(세무사 · 직원)의 말은 내 할 일 · 약속으로 읽지 않는다. 누가 나인지 모르면 묻는다
  const rest = useMemo(() => (talk ? talk.speakers.filter((s) => !customers.includes(s)) : []), [talk, customers])
  const mine = useMemo(() => (mineIs === '' ? [] : mineIs && rest.includes(mineIs) ? [mineIs] : talk ? meOf(talk, customers, me) : []), [mineIs, rest, talk, customers, me])
  const askMe = askWho && customers.length > 0 && rest.length > 1 && (mineIs !== null || mine.length === 0)
  /** 아직 나를 안 골랐다 — 고르기 전에는 저장하지 않는다('' = 이 대화에 나는 없다) */
  const noMe = askMe && mineIs === null

  // 앞서 적어 둔 대화 — 같은 말을 두 번 적지 않게
  const [kept, setKept] = useState<{ id: string; keys: ReadonlySet<string>; failed: boolean } | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    void listJournalFor(workspaceId, id, KAKAO_KEY).then(
      (rows) => alive && setKept({ id, keys: savedKeys(rows.map((e) => e.content)), failed: false }),
      () => alive && setKept({ id, keys: new Set(), failed: true }),
    )
    return () => {
      alive = false
    }
  }, [id, workspaceId])
  const ready = !!id && kept?.id === id && !loading

  const fresh = useMemo(() => (talk ? freshOf(talk, customers, kept?.id === id && kept ? kept.keys : new Set<string>(), mine) : []), [talk, customers, kept, id, mine])
  const count = fresh.filter(Boolean).length
  const read = useMemo(() => (talk ? readTalk(talk, customers, today, fresh, mine) : null), [talk, customers, today, fresh, mine])
  const day = read?.day || today
  const heard = useMemo(() => (read && record && read.heard ? apptHeard(read.heard, record, today, day) : null), [read, record, today, day])
  const words = heard ? heardWords(heard) : []
  const replaces = heard ? replaceWords(heard) : []
  const { docs, held } = useMemo(() => {
    if (!read || !record) return { docs: [], held: [] }
    const d = docsToAsk(record, read.docs, day)
    return { docs: [...d.fresh, ...d.dated], held: d.held }
  }, [read, record, day])
  const flip = (k: string) =>
    setFlipped((s) => {
      const next = new Set(s)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })
  const docOn = (d: { name: string; sure: boolean }) => d.sure !== flipped.has(`d:${d.name}`)

  // 다음 약속 — 앞날에 적힌 약속이 있으면 저절로 바꾸지 않는다
  const now = record && (record.nextAction.trim() || record.nextActionDueDate) && (!record.nextActionDueDate || record.nextActionDueDate >= today) ? { text: record.nextAction, date: record.nextActionDueDate } : null
  const said = read?.next && !(now && now.date === read.next.date && splitNextTime(now.text).time === splitNextTime(read.next.text).time) ? read.next : null
  const readNext = said ? { on: !now && !!read?.nextSure, ...(({ base: b, time }) => ({ text: b, time }))(splitNextTime(said.text)), date: said.date } : null
  const next = nextSet ?? readNext ?? { on: false, text: '', time: '', date: '' }
  const past = next.on && next.date !== '' && next.date < today

  const todos = [
    ...(read?.mine ?? []).map((m) => ({ key: `t:${m.text}`, text: m.text, date: m.date })),
    ...(read?.unanswered ? [{ key: 't:answer', text: `카톡 답하기 — ${read.unanswered}`, date: today }] : []),
  ]
  const todoOn = (k: string) => !flipped.has(k)

  // D-1127 비용 · 기간처럼 늘 받는 물음 — 아직 답하지 않았으면 하던 답을, 길게 답했으면 내 답으로 둘지
  const asks = useMemo(() => {
    if (!talk || (customers.length === 0 && !bare)) return { now: null, past: null }
    return asksInTalk(talk.lines.filter((l) => bare || customers.includes(l.who) || mine.includes(l.who)).map((l) => ({ text: l.text, mine: !bare && !customers.includes(l.who), day: l.day })))
  }, [talk, customers, mine, bare])
  const [myTopics, setMyTopics] = useState<ReadonlySet<string> | null>(null)
  const asked = !!asks.past
  useEffect(() => {
    if (!asked) return
    let alive = true
    // 못 읽으면 '내 답으로 두기' 줄만 안 보인다
    void listAnswers(workspaceId).then(
      (list) => alive && setMyTopics(new Set(list.map((x) => topicOf(x.q)))),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [asked, workspaceId])
  const keepAsk = asks.past && myTopics && !myTopics.has(topicOf(asks.past.q)) ? asks.past : null

  /** 고객이 보낸 파일 가운데 서류함에 아직 없는 것 */
  const files = useMemo(() => (record && read ? filesToPut(record, read.files) : []), [record, read])

  const blocked = noMe || busy || !talk || !record || !ready || count === 0 || past || (askWho && customers.length === 0 && !theirs) || (next.on && !next.date)
  const save = async () => {
    if (blocked || !talk || !record || !read) return
    setBusy(true)
    try {
      const ok = await onSave(record.id, {
        memo: talkMemo(talk, customers, fresh, mine),
        seen: { text: record.nextAction, date: record.nextActionDueDate },
        day,
        heard: read.heard,
        heardOn: heardOn && words.length > 0,
        replaceOn: replaceOn && replaces.length > 0,
        docs: docs.filter(docOn),
        next: next.on && next.date ? { text: joinNextTime(next.text.trim() || '연락', next.time), date: next.date } : null,
        todos: todos.filter((t) => todoOn(t.key)).map(({ text: t, date }) => ({ text: t, date })),
      })
      if (!ok) return
      if (files.length) setGot({ clientId: record.id, name: record.companyName, files })
      else onClose()
    } finally {
      setBusy(false)
    }
  }

  const check = (on: boolean, set: () => void, testId: string, body: ReactNode) => (
    <label className="t-sub flex min-h-10 cursor-pointer items-center gap-2 text-slate-800">
      <input type="checkbox" checked={on} onChange={set} data-testid={testId} className="size-5 shrink-0 accent-brand-600" />
      <span className="min-w-0 break-keep [overflow-wrap:anywhere]">{body}</span>
    </label>
  )
  const block = (title: string, testId: string, body: ReactNode) => (
    <section className="flex flex-col gap-0.5" data-testid={testId}>
      <h3 className="t-sub font-semibold text-slate-900">{title}</h3>
      {body}
    </section>
  )

  if (got) {
    return (
      <Modal open size="md" title={`${got.name} — 카톡으로 받은 파일`} onClose={() => { if (!busy) onClose() }}>
        <KakaoFiles
          files={got.files}
          busy={busy}
          onPick={(list) => {
            onFiles(got.clientId, list)
            onClose()
          }}
          onLater={() => {
            setBusy(true)
            void onFilesLater(got.clientId, got.files).then((ok) => {
              setBusy(false)
              if (ok) onClose()
            })
          }}
        />
      </Modal>
    )
  }

  return (
    <Modal
      open
      size="md"
      title={record ? `${record.companyName} — 카톡 대화` : '카톡 대화 붙여넣기'}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        talk ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={() => { setRaw(''); setDraft(''); setTheirs(null); setNextSet(null); setFlipped(new Set()); setPicked(given); setSureOf(false); setMineIs(null); setLastDay(null) }} disabled={busy} data-testid="kakao-again" className="tap t-sub mr-auto min-h-10 font-semibold text-slate-600 hover:text-brand-700 hover:underline">
              다시 붙여넣기
            </button>
            <Button variant="primary" disabled={blocked} onClick={() => void save()} data-testid="kakao-save">
              {busy ? '저장 중…' : '기록에 남기기'}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="primary" disabled={!draft.trim()} onClick={() => setRaw(draft)} data-testid="kakao-read">
              읽어 보기
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4" data-testid="kakao-sheet">
        {!talk && (
          <div className="flex flex-col gap-2">
            <label htmlFor="kakao-text" className="t-body break-keep text-slate-800">
              카톡에서 고객과 나눈 대화를 복사해 붙여 넣으세요. 약속 · 받을 서류 · 할 일을 골라 적어 드려요.
            </label>
            <textarea
              id="kakao-text"
              value={draft}
              onChange={(e) => take(e.target.value)}
              rows={6}
              autoFocus
              placeholder={'[김한솔 대표] [오후 3:12] 네 내일 보내드릴게요'}
              data-testid="kakao-text"
              className="t-body w-full resize-y rounded-(--radius-control) border border-slate-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
            />
            <label className="tap t-sub inline-flex min-h-10 cursor-pointer items-center self-start font-semibold text-brand-700 hover:underline">
              휴대폰이면 — 내보낸 대화 파일 고르기
              <input type="file" accept=".txt,.csv,text/plain,text/csv" onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = '' }} data-testid="kakao-file" className="sr-only" />
            </label>
            {fileMsg && <p className="t-sub break-keep text-danger-700">{fileMsg}</p>}
            <p className="t-meta break-keep text-slate-500">내 업무 일기에 남아요 — 고객에게 보이지 않아요</p>
          </div>
        )}

        {talk && (
          <>
            {clash && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="어느 업체" data-testid="kakao-clash">
                <span className="t-sub w-full break-keep text-slate-800">
                  <strong className="font-semibold">{found.slice(0, 2).map((c) => c.companyName).join(' · ')}</strong> 분과 나눈 대화 같아요 — 어느 업체에 적을까요?
                </span>
                {[...found.slice(0, 3), ...clients.filter((c) => c.id === given)].map((c) => (
                  <button key={c.id} type="button" aria-pressed={id === c.id} onClick={() => { setPicked(c.id); setSureOf(true); setNextSet(null); setFlipped(new Set()) }} disabled={busy} className={chip(id === c.id)}>
                    {c.companyName}
                  </button>
                ))}
              </div>
            )}
            {!given && (
              <label className="flex flex-wrap items-center gap-2">
                <span className="t-sub font-semibold text-slate-900">어느 업체와 나눈 대화인가요?</span>
                <select value={id ?? ''} onChange={(e) => { setPicked(e.target.value || null); setNextSet(null); setFlipped(new Set()) }} disabled={busy} data-testid="kakao-client" className="t-sub h-10 max-w-full min-w-0 rounded-full border border-slate-300 bg-white pl-3 text-slate-800">
                  <option value="">업체 고르기</option>
                  <ClientPickerOptions clients={clients as ClientOpsRecord[]} />
                </select>
              </label>
            )}
            {/* 사람 이름 속에 회사 이름이 든 것뿐일 때('김대한' · '(주)대한') — 정하지 않고 한 번 누르게 */}
            {!given && !id && found.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="이 업체일까요" data-testid="kakao-maybe">
                <span className="t-sub mr-1 text-slate-700">혹시 이 업체인가요?</span>
                {found.slice(0, 3).map((c) => (
                  <button key={c.id} type="button" onClick={() => { setPicked(c.id); setNextSet(null); setFlipped(new Set()) }} disabled={busy} className={chip(false)}>
                    {c.companyName}
                  </button>
                ))}
              </div>
            )}
            {!given && !id && found.length === 0 && (
              <p className="t-sub break-keep text-slate-600">목록에 없는 분이면 업체를 먼저 등록하고 다시 붙여 넣어 주세요.</p>
            )}
            {askWho && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="고객 쪽 사람" data-testid="kakao-who">
                <span className="t-sub mr-1 font-semibold text-slate-900">고객은 누구예요?</span>
                {talk.speakers.map((s) => (
                  <button key={s} type="button" aria-pressed={customers.includes(s)} onClick={() => { setTheirs(customers.includes(s) ? customers.filter((x) => x !== s) : [...customers, s]); setNextSet(null) }} className={chip(customers.includes(s))}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {askMe && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="나" data-testid="kakao-me">
                <span className="t-sub mr-1 font-semibold text-slate-900">나는 누구예요?</span>
                {rest.map((s) => (
                  <button key={s} type="button" aria-pressed={mine.includes(s)} onClick={() => { setMineIs(s); setNextSet(null) }} className={chip(mine.includes(s))}>
                    {s}
                  </button>
                ))}
                <button type="button" aria-pressed={mineIs === ''} onClick={() => { setMineIs(''); setNextSet(null) }} className={chip(mineIs === '')}>
                  둘 다 아니에요
                </button>
              </div>
            )}
            {undated && (
              <label className="flex flex-wrap items-center gap-2">
                <span className="t-sub font-semibold text-slate-900">마지막 말은 언제예요?</span>
                <input type="date" value={lastDay} max={today} onChange={(e) => { setLastDay(e.target.value && e.target.value <= today ? e.target.value : today); setNextSet(null) }} disabled={busy} data-testid="kakao-day" className="t-sub h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-slate-700" />
                <span className="t-meta text-slate-500">'내일' 은 이날부터 세요</span>
              </label>
            )}

            {record && ready && count === 0 && (
              <p className="t-body break-keep text-slate-800" data-testid="kakao-all-kept">
                이미 다 적어 둔 대화예요 — 새로 적을 말이 없어요.
              </p>
            )}

            {record && read && count > 0 && (customers.length > 0 || theirs !== null || !askWho) && (
              <>
                {(said || nextSet || read.unsettled) &&
                  block(
                    '다음 약속',
                    'kakao-next',
                    <>
                      {said && !nextSet && (
                        <div className="flex flex-wrap items-center gap-x-3">
                          {check(next.on, () => setNextSet({ ...next, on: !next.on }), 'kakao-next-on', <><strong className="font-semibold">{dayWord(said.date)}{next.time ? ` ${next.time}` : ''}</strong> {next.text}{now ? ` — 지금 적힌 ${now.date ? `${apptMd(now.date)} ` : ''}${splitNextTime(now.text).base || '약속'} 대신` : ''}{read.nextSure ? '' : <span className="text-slate-500"> — 맞으면 켜 주세요</span>}</>)}
                          <button type="button" onClick={() => setNextSet({ ...next, on: true })} data-testid="kakao-next-fix" className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline">
                            고치기
                          </button>
                        </div>
                      )}
                      {!said && !nextSet && (
                        <div className="flex flex-wrap items-center gap-x-3">
                          <span className="t-sub break-keep text-slate-700">만날 날 이야기가 있었는데 또렷하지 않아 비워 뒀어요{read.maybe && read.maybe.date >= today ? ` — 처음엔 ${dayWord(read.maybe.date)}${splitNextTime(read.maybe.text).time ? ` ${splitNextTime(read.maybe.text).time}` : ''} 이야기였어요` : ''}</span>
                          <button type="button" onClick={() => setNextSet({ on: true, text: read.maybe ? splitNextTime(read.maybe.text).base : '', time: '', date: '' })} data-testid="kakao-next-set" className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline">
                            날짜 정하기
                          </button>
                        </div>
                      )}
                      {nextSet && !nextSet.on && check(false, () => setNextSet({ ...nextSet, on: true }), 'kakao-next-on', <span className="text-slate-600">다음 약속은 적지 않아요</span>)}
                      {nextSet?.on && (
                        <div className="flex flex-col gap-2">
                          <NextStepFields record={record} today={today} text={nextSet.text} time={nextSet.time} date={nextSet.date} onText={(t) => setNextSet({ ...nextSet, text: t })} onTime={(time) => setNextSet({ ...nextSet, time })} onDate={(date) => setNextSet({ ...nextSet, date })} />
                          {past && <p className="t-sub text-danger-700">지난 날이에요 — 날짜를 다시 골라 주세요</p>}
                          <button type="button" onClick={() => setNextSet({ ...nextSet, on: false })} data-testid="kakao-next-off" className="tap t-sub min-h-10 self-start font-semibold text-slate-600 hover:underline">
                            약속은 적지 않기
                          </button>
                        </div>
                      )}
                    </>,
                  )}
                {docs.length + held.length > 0 &&
                  block(
                    '받을 서류',
                    'kakao-docs',
                    [held.length > 0 && <p key="held" className="t-sub break-keep text-slate-600" data-testid="kakao-held">이미 받아 둔 것은 뺐어요 — {held.join(' · ')}</p>, ...docs.map((d) => <div key={d.name}>{check(docOn(d), () => flip(`d:${d.name}`), 'kakao-doc', <>{d.name}{d.due ? <span className="text-slate-600"> · {apptMd(d.due)}까지 주시기로</span> : ''}{d.sure ? '' : <span className="text-slate-600"> — 맞으면 켜 주세요</span>}</>)}</div>)],
                  )}
                {todos.length > 0 &&
                  block(
                    '내가 할 일',
                    'kakao-todos',
                    todos.map((t) => <div key={t.key}>{check(todoOn(t.key), () => flip(t.key), 'kakao-todo', <>{t.text}<span className="text-slate-600"> · {t.date === today ? '오늘' : dayWord(t.date)}</span></>)}</div>),
                  )}
                {asks.now && !noMe && (
                  <p className="t-sub break-keep text-slate-700" data-testid="kakao-ask">
                    {read.unanswered ? '자주 받는 물음이에요.' : `'${asks.now.q}' 라고 물으셨어요.`}{' '}
                    <button type="button" disabled={busy} onClick={() => onAnswers(record, { q: asks.now!.q })} className="tap min-h-10 font-semibold text-brand-700 hover:underline" data-testid="kakao-ask-open">
                      하던 답 보기
                    </button>
                  </p>
                )}
                {!asks.now && keepAsk && !noMe && (
                  <p className="t-sub break-keep text-slate-700" data-testid="kakao-ask-keep">
                    '{keepAsk.q}' 에 답하신 글 — 다음에 또 물으시면 바로 쓰게{' '}
                    <button type="button" disabled={busy} onClick={() => onAnswers(record, keepAsk)} className="tap min-h-10 font-semibold text-brand-700 hover:underline" data-testid="kakao-ask-keep-open">
                      내 답으로 두기
                    </button>
                  </p>
                )}
                {(words.length > 0 || replaces.length > 0) &&
                  block(
                    '들은 업체 사정',
                    'kakao-heard',
                    <>
                      {words.length > 0 && check(heardOn, () => setHeardOn(!heardOn), 'kakao-heard-on', words.join(' · '))}
                      {replaces.length > 0 && check(replaceOn, () => setReplaceOn(!replaceOn), 'kakao-replace', <>서류에서 확인한 값 바꾸기 — {replaces.join(' · ')} · 맞으면 켜 주세요</>)}
                    </>,
                  )}
                {files.length > 0 && (
                  <p className="t-sub break-keep text-slate-700" data-testid="kakao-files">
                    고객이 카톡으로 보낸 파일 {files.length}개{files.some((f) => f !== '사진') ? `(${files.filter((f) => f !== '사진').slice(0, 2).join(' · ')})` : ''} — 기록을 남기면 서류함에 넣는 창으로 이어져요.
                  </p>
                )}
                {!said && !nextSet && !read.unsettled && docs.length === 0 && todos.length === 0 && words.length === 0 && replaces.length === 0 && (
                  <p className="t-sub break-keep text-slate-700" data-testid="kakao-none">{noMe ? '나를 고르면 내가 하기로 한 일도 찾아 드려요.' : '약속 · 서류 이야기는 없네요 — 대화만 업무 일기에 남겨요.'}</p>
                )}
                <details className="t-sub text-slate-700" data-testid="kakao-lines">
                  <summary className="sum-chev min-h-10 cursor-pointer py-2 font-semibold">
                    적을 대화 {count}마디{talk.lines.length > count ? ` · 이미 적은 ${talk.lines.length - count}마디는 빼고` : ''}{older > 0 ? ` · 두 주보다 앞 ${older}마디는 읽지 않았어요` : ''}
                  </summary>
                  <p className="rounded-(--radius-control) border border-slate-200 px-3 py-2 break-keep whitespace-pre-line [overflow-wrap:anywhere] select-text">{talkMemo(talk, customers, fresh, mine)}</p>
                </details>
                {kept?.failed && <p className="t-sub break-keep text-danger-700">앞서 적어 둔 대화를 확인하지 못했어요 — 같은 말이 두 번 적힐 수 있어요.</p>}
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
