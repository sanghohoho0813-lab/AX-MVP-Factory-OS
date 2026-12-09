/**
 * D-794 받은 것을 말로 — "새 상담 신청 있어?" · "고객이 올린 서류 뭐 있어?"
 *
 * 오늘 화면 머리의 두 줄(보낼 안내의 '첫 인사' · '받은 서류 n개')을 화면을 열지 않고 한 장으로.
 *  - 상담 신청: 상담 신청 링크로 들어와 아직 첫 인사를 안 보낸 곳 — 보낼 안내 판과 같은 목록(outboundNotices 의 hello).
 *  - 올린 서류: 고객이 올리기 링크로 올리고 아직 서류함에 안 넣은 파일 수 — 오늘 '받은 서류' 와 같은 서버 값(loadUploadInbox).
 * 링크 · 문구 · 화면을 달라는 말, 업체 이름이 있는 말은 받지 않는다(그 길이 따로 있다).
 */
import { dropLeadFiller } from '../homeAsk/todoCommand'
import type { NoticeKind } from '../outbound'
import type { CommandResult, CommandRow } from './types'

export interface InboxAsk {
  /** alerts — D-809 머리줄 종(지금 챙길 것)을 말로 */
  what: 'leads' | 'uploads' | 'alerts'
  heard: string
}

/** D-809 '알림 뭐 있어 · 알림 읽어 줘 · 새 알림 있어 · 알림 몇 개야' — 알림을 켜고 끄는 말 · 안 온다는 말은 아님 */
const ALERTS = /^(?:지금\s*|오늘\s*|새\s*)?(?:알림|알람)(?:이|은|는|을|를)?\s*(?:좀\s*)?(?:뭐|몇\s*(?:개|건)|있어|있나|있니|왔어|왔나|읽어|보여|알려|열어|확인)/
const ALERTS_NOT = /(켜|꺼|끄|설정|어떻게|방법|안\s*와|안\s*떠|안\s*울|소리)/

const LEADS = /(상담\s*신청|(?:새|신규)\s*문의|문의\s*(?:들어|온\s*거|온\s*것|왔)|(?:새|신규)\s*(?:잠재\s*)?고객\s*(?:들어|왔|있))/
const UPLOADS = /((?:고객|업체|거래처)(?:이|가|들이|에서)?\s*(?:올린|올려\s*준|보낸|보내\s*준)\s*(?:서류|파일|자료)|받은\s*(?:서류|파일)|(?:올라온|들어온|새로\s*온)\s*(?:서류|파일)|(?:서류|파일)\s*(?:올라왔|들어왔|왔어|왔나|올렸))/
const ASK = /(있어|있나|있니|왔어|왔나|들어왔|올라왔|몇\s*(?:건|개|명|곳)|뭐|누구|어디|알려|보여\s*줘|확인)/
const NOT = /(링크|주소|만들어|보내\s*줘|보낼|문구|문자|카톡|화면|열어|열기|신청함|넣어|부탁|요청|어떻게|방법|받아야|남았|덜)/

export function inboxAsk(text: string): InboxAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length >= 4 && t.length <= 24 && ALERTS.test(t) && !ALERTS_NOT.test(t)) return { what: 'alerts', heard: '지금 챙길 알림' }
  // D-832 '올린 서류 넣어 줘 · 받은 서류 서류함에 넣어 줘' — 넣는 것은 사람이 누른다(어느 칸인지 고른다) · 어디에 몇 개 와 있는지 한 장으로
  if (t.length <= 30 && /^(?:(?:고객|업체)(?:이|가)?\s*)?(?:올린|올려\s*준|받은|들어온|올라온)\s*(?:서류|파일)\s*(?:를|을|좀)?\s*(?:서류함에\s*)?(?:넣어|정리해|옮겨)\s*(?:줘요?|주세요|줄래)\s*[.!~]*$/.test(t)) return { what: 'uploads', heard: '고객이 올린 서류' }
  if (t.length < 5 || t.length > 40 || !ASK.test(t) || NOT.test(t)) return null
  if (LEADS.test(t)) return { what: 'leads', heard: '새 상담 신청' }
  if (UPLOADS.test(t)) return { what: 'uploads', heard: '고객이 올린 서류' }
  return null
}

/** 새 상담 신청 한 장 — 보낼 안내 판의 '첫 인사' 줄 그대로(문구 · 전화는 싣지 않는다) */
export function leadsResult(notices: readonly { kind: NoticeKind; companyName: string; title: string }[]): CommandResult {
  const hello = notices.filter((n) => n.kind === 'hello')
  const links = [
    { label: '보낼 안내 판 열기', path: '/?notices=1' },
    { label: '상담신청함 열기', path: '/ops/inbox' },
  ]
  if (!hello.length) {
    return { kind: 'inbox', ok: true, title: '첫 인사를 기다리는 새 상담 신청이 없어요', heard: ['새 상담 신청'], rows: [], notes: ['이미 연락한 곳은 영업 관리 › 잠재고객에 있어요'], links: [links[1]], aiText: '' }
  }
  const rows: CommandRow[] = hello.slice(0, 5).map((n, i) => ({ label: n.companyName, value: n.title, strong: i === 0 }))
  return {
    kind: 'inbox',
    ok: true,
    title: `새 상담 신청 ${hello.length}건 — 첫 인사를 아직 안 보냈어요`,
    heard: ['새 상담 신청'],
    rows,
    ...(hello.length > 5 ? { notes: [`그 밖에 ${hello.length - 5}건 — [보낼 안내] 판에서 볼 수 있어요`] } : {}),
    links,
    aiText: '',
  }
}

/** 고객이 올린 서류 한 장 — 업체마다 '아직 서류함에 안 넣은 파일' 수(많은 곳부터) */
export function uploadsResult(waiting: ReadonlyMap<string, number>, clients: readonly { id: string; companyName: string }[]): CommandResult {
  const list = [...waiting.entries()]
    .map(([id, n]) => ({ id, n, name: clients.find((c) => c.id === id)?.companyName ?? '' }))
    .filter((x) => x.n > 0 && x.name)
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'ko'))
  if (!list.length) {
    return { kind: 'inbox', ok: true, title: '고객이 올리고 아직 안 넣은 서류가 없어요', heard: ['고객이 올린 서류'], rows: [], notes: ['서류함의 [링크로 받기] 로 보낸 주소에 고객이 올리면 여기에 모여요'], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }
  }
  const sum = list.reduce((s, x) => s + x.n, 0)
  const rows: CommandRow[] = list.slice(0, 5).map((x, i) => ({ label: x.name, value: `${x.n}개 — 서류함에 넣기 전`, strong: i === 0 }))
  return {
    kind: 'inbox',
    ok: true,
    title: `고객이 올린 서류 ${sum}개 — ${list.length}곳`,
    heard: ['고객이 올린 서류'],
    rows,
    ...(list.length > 5 ? { notes: [`그 밖에 ${list.length - 5}곳 — 오늘 화면 '받은 서류' 에서 볼 수 있어요`] } : {}),
    links: [
      { label: `${list[0].name} 받은 서류 넣기`, path: `/ops/clients/${encodeURIComponent(list[0].id)}?tab=docs&inbox=1` },
      { label: '오늘 열기', path: '/' },
    ],
    aiText: '',
  }
}

/**
 * D-809 지금 챙길 알림 한 장 — 머리줄 종이 세는 것 가운데 이 기기에서 바로 읽을 수 있는 것:
 * 끝난 작업(안 본 것) · 새 상담 신청(첫 인사 전) · 고객이 올린 서류 · 급한 경고(마감 · 서류 · 수금 — 종과 같은 buildAllAlerts 의 critical).
 * 받은 문의 · 피드백 · 가입 신청은 종에서 본다(여기서는 세지 않는다). 머리 글에는 수만(업체 이름은 줄에만).
 */
export function alertsResult(a: {
  critical: readonly { clientName: string; title: string }[]
  hello: number
  uploads: number
  jobs: readonly { label: string; state: string }[]
}): CommandResult {
  const links = [{ label: '오늘 열기', path: '/' }]
  const count = a.critical.length + (a.hello > 0 ? 1 : 0) + (a.uploads > 0 ? 1 : 0) + a.jobs.length
  const tail = '받은 문의 · 피드백 · 가입 신청은 머리줄 종에서 볼 수 있어요'
  if (!count) return { kind: 'inbox', ok: true, title: '지금 급하게 챙길 알림이 없어요', heard: ['지금 챙길 알림'], rows: [], notes: [tail], links, aiText: '' }
  const rows: CommandRow[] = []
  for (const j of a.jobs.slice(0, 2)) rows.push({ label: j.state === 'failed' ? '못 끝낸 작업' : '끝난 작업', value: j.label })
  if (a.hello > 0) rows.push({ label: '새 상담 신청', value: `${a.hello}건 — 첫 인사 전` })
  if (a.uploads > 0) rows.push({ label: '고객이 올린 서류', value: `${a.uploads}개 — 서류함에 넣기 전` })
  for (const c of a.critical.slice(0, 5)) rows.push({ label: c.clientName, value: c.title })
  if (rows[0]) rows[0] = { ...rows[0], strong: true }
  const more = a.critical.length > 5 ? a.critical.length - 5 : 0
  return {
    kind: 'inbox',
    ok: true,
    title: `지금 챙길 것 ${count}건${a.critical.length ? ` — 급한 경고 ${a.critical.length}건` : ''}`,
    heard: ['지금 챙길 알림'],
    rows,
    notes: [...(more ? [`그 밖에 급한 경고 ${more}건 — 오늘 화면 '확인할 것' 에서 볼 수 있어요`] : []), tail],
    links: [...(a.hello > 0 ? [{ label: '보낼 안내 판 열기', path: '/?notices=1' }] : []), ...links],
    aiText: '',
  }
}

