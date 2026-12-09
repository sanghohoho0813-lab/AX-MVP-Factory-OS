/**
 * D-761 말로 콘텐츠 뽑기 — "오늘 콘텐츠 3개 뽑아 줘, 제일 잘 터지는 걸로" · "정책자금 주제로 스레드 2개 써 줘" · "릴스 대본 5개"
 *
 *  - 주제를 말하지 않으면: 콘텐츠 레이더의 '이번 주 뜨는 주제'(신호 강한 순 · 화면과 같은 순위 — hotPicksNow)에서 위에서부터 n개.
 *  - 주제를 말하면: 그 주제 하나로 n가지(형식 · 틀을 바꿔).
 *  - 글은 규칙 초안 그대로(콘텐츠 묶음 makePack · 스레드 틀 skeletonDraft) — AI 없이도 바로 나온다. AI 로 다듬기는 결과 카드의 단추가 따로.
 *  - "1주일치" 는 1주일치 화면으로(AI 6갈래는 그 화면에서 확인하고 돌린다).
 * 규칙 계산이다 — AI 가 아니다.
 */
import { countOf, forbids, normalizeSpoken } from './spoken'
import { josa } from '../../lib/josa'
import type { CommandResult, CommandText } from './types'

export type ContentPlatform = 'mix' | 'shorts' | 'threads' | 'long' | 'blog'

export interface ContentCommand {
  kind: 'make' | 'week'
  count: number
  platform: ContentPlatform
  /** '잘 터지는 · 뜨는 · 인기' 를 말했나 */
  hot: boolean
  /** 말한 주제(없으면 '') */
  topic: string
  heard: string[]
}

const WHAT = /(콘텐츠|컨텐츠|글감|소재|영상|릴스|쇼츠|숏츠|틱톡|스레드|쓰레드|블로그|포스팅|게시물|대본|카드\s*뉴스|올릴\s*거|올릴\s*것|찍을\s*거|찍을\s*것|인스타(?:그램)?|SNS|에스엔에스|홍보\s*글|마케팅\s*글|올릴\s*글)/i
/** D-824 '이번 주에 뭐 올릴까 · 오늘 뭐 찍을까' — 시킨 말은 아니지만 답은 같다(이번 주 뜨는 주제로 초안) */
const WHAT_NEXT = /(?:뭐|뭘|무엇을?|어떤\s*(?:거|걸|글|영상))\s*(?:올릴까|올리지|올리면\s*(?:좋|될)|찍을까|찍지|찍으면\s*(?:좋|될))/
const MAKE = /(뽑아|만들어|써\s*줘|써줘|써\s*주세요|짜\s*줘|짜줘|추천|골라|정해|기획|준비해|만들|뽑|줘)/
const HOW = /(어떻게|방법|왜\s|뭐가\s*좋|어디서|얼마나\s*자주|몇\s*시에)/
const HOT = /(잘\s*터지|터질|터지는|뜨는|뜰|인기|조회수|반응|핫한|대박|트렌드|유행|요즘|잘\s*나가|잘\s*먹히|잘\s*되는|떡상)/
const PLATFORM_LABEL: Record<ContentPlatform, string> = { mix: '콘텐츠', shorts: '릴스 · 쇼츠 대본', threads: '스레드 글', long: '긴 영상 대본', blog: '블로그 글' }

export const contentPlatformLabel = (p: ContentPlatform) => PLATFORM_LABEL[p]

function platformOf(t: string): ContentPlatform {
  if (/스레드|쓰레드/.test(t)) return 'threads'
  if (/릴스|쇼츠|숏츠|틱톡|짧은\s*영상|숏폼/.test(t)) return 'shorts'
  // D-824 인스타 — 글 · 게시물이면 짧은 글 틀(스레드와 같은 틀), 그 밖에는 릴스 대본
  if (/인스타/.test(t)) return /(글|게시물|피드|캡션|문구)/.test(t) ? 'threads' : 'shorts'
  if (/긴\s*영상|롱폼|유튜브\s*영상|유튜브\s*대본/.test(t)) return 'long'
  if (/블로그|포스팅/.test(t)) return 'blog'
  return 'mix'
}

/** '정책자금 주제로' · '고용지원금 관련해서' · '세금에 대해' · '주제는 가업승계' */
function topicOf(t: string): string {
  const m =
    /주제는\s*([^,.]{2,30}?)(?:\s*(?:으로|로|이고|이야|요))?(?:[,.]|$)/.exec(t) ??
    /([가-힣A-Za-z0-9·\s]{2,30}?)\s*(?:주제로|주제\s*로|관련(?:해서|으로|된)?|에\s*대해(?:서)?|에\s*관한|얘기로|이야기로|내용으로)/.exec(t)
  if (!m) return ''
  return m[1]
    .replace(/^(?:오늘|내일|이번\s*주|요즘|좀|그|어|음)\s*/g, '')
    .replace(/\s*(?:콘텐츠|컨텐츠|릴스|쇼츠|스레드|블로그|영상)\s*$/g, '')
    .trim()
    .slice(0, 30)
}

/** 이 말이 콘텐츠를 뽑아 달라는 말인가 */
export function contentCommand(raw: string): ContentCommand | null {
  const t = normalizeSpoken(raw)
  const next = WHAT_NEXT.test(t)
  if (!(WHAT.test(t) && MAKE.test(t)) && !next) return null
  if (HOW.test(t)) return null
  // D-806 뽑지 말라는 말 · 이미 했다는 말('콘텐츠 3개 뽑았어')은 시킨 말이 아니다
  if (forbids(t) || /(?:뽑았|만들었|썼|올렸|찍었|짰|골랐|정했)(?:어요|어|다|음|네|습니다|는데)?\s*[.!~]*$/.test(t)) return null
  // 고객 · 업체 일(일정에 넣어 줘)은 할 일 쪽이 먼저 — 여기서는 '올릴 · 찍을 · 만들' 말만
  if (/(일정|할\s*일|스케줄)에/.test(t)) return null
  if (/1\s*주일|일주일|한\s*주\s*치|1\s*주\s*치|주간\s*콘텐츠/.test(t)) return { kind: 'week', count: 11, platform: 'mix', hot: true, topic: '', heard: ['1주일치(긴 영상 1 · 릴스 3 · 스레드 7)'] }
  const platform = platformOf(t)
  const count = Math.min(10, Math.max(1, countOf(t) ?? (/(하나|한\s*개|한\s*편)/.test(t) ? 1 : 3)))
  const hot = HOT.test(t)
  const topic = topicOf(t)
  // 인스타에 올릴 글은 스레드 글과 같은 틀로 쓴다 — 무엇으로 알아들었는지 그대로 보여 준다
  const what = /인스타/.test(t) && platform === 'threads' ? '인스타에 올릴 짧은 글' : PLATFORM_LABEL[platform]
  const heard = [`${what} ${count}개`, topic ? `주제 '${topic}'` : '이번 주 가장 뜨는 주제부터']
  return { kind: 'make', count, platform, hot: hot || !topic, topic, heard }
}

/* ------------------------------------------------------------------ */
/* 실행 — 재료는 부르는 쪽이 넣는다(시험은 가짜 재료로)                    */
/* ------------------------------------------------------------------ */

export interface ContentPick {
  key: string
  topic: string
  /** 신호 세기 한 줄('신호 강함') — 직접 고른 주제면 '' */
  strength: string
  /** 왜 지금 */
  why: string
}

export interface ContentDraftDeps {
  /** 뜨는 주제(강한 신호부터) */
  picks: () => Promise<{ picks: ContentPick[]; sample: boolean; fetchedAt: number; needsStart?: boolean }>
  /** 주제 하나 → 형식별 규칙 초안 */
  draft: (pick: ContentPick, platform: Exclude<ContentPlatform, 'mix'> | 'mix', variant: number) => { title: string; body: string }
  now: number
}

function agoText(fetchedAt: number, now: number): string {
  if (!fetchedAt) return ''
  const h = Math.floor((now - fetchedAt) / 3_600_000)
  return h < 1 ? '방금 받은' : h < 24 ? `${h}시간 전 받은` : `${Math.floor(h / 24)}일 전 받은`
}

export async function runContentCommand(cmd: ContentCommand, deps: ContentDraftDeps): Promise<CommandResult> {
  if (cmd.kind === 'week') {
    return {
      kind: 'content-week',
      ok: true,
      title: '1주일치(긴 영상 1 · 릴스 3 · 스레드 7)는 1주일치 화면에서 한 번에 써요',
      heard: cmd.heard,
      rows: [],
      links: [{ label: '1주일치 열기', path: '/marketing?week=1' }],
      aiText: '',
    }
  }
  let pool: ContentPick[]
  let note = ''
  // D-820 내 분야를 아직 안 알려 준 계정(팀장 · 구독 고객) — 모두에게 같은 주제라고 먼저 말하고 알려 주는 길을 맨 앞에
  let needsStart = false
  if (cmd.topic) {
    pool = [{ key: `custom:${cmd.topic}`, topic: cmd.topic, strength: '', why: '말씀하신 주제예요.' }]
  } else {
    const got = await deps.picks()
    pool = got.picks
    needsStart = got.needsStart === true
    note = got.sample ? '유튜브 자료를 아직 못 받아 견본 자료로 골랐어요 — 콘텐츠 레이더를 한 번 열면 진짜 자료로 바뀌어요' : `${agoText(got.fetchedAt, deps.now)} 유튜브 자료 · 신호 강한 순`
  }
  if (pool.length === 0) {
    return { kind: 'content', ok: false, title: '이번 주 뜨는 주제를 아직 못 찾았어요 — 콘텐츠 레이더에서 참고 채널을 확인해 주세요', heard: cmd.heard, rows: [], links: [{ label: '콘텐츠 레이더 열기', path: '/marketing?view=plan' }], aiText: '' }
  }
  const texts: CommandText[] = []
  for (let i = 0; i < cmd.count; i += 1) {
    const pick = cmd.topic ? pool[0] : pool[i]
    if (!pick) break
    const variant = cmd.topic ? i : 0
    const d = deps.draft(pick, cmd.platform, variant)
    texts.push({ title: `${i + 1}. ${d.title}`, body: d.body, tag: [pick.strength, cmd.platform === 'mix' ? '' : PLATFORM_LABEL[cmd.platform]].filter(Boolean).join(' · ') || undefined })
  }
  const short = !cmd.topic && texts.length < cmd.count
  return {
    kind: 'content',
    ok: texts.length > 0,
    title: cmd.topic ? `'${cmd.topic}' 로 ${PLATFORM_LABEL[cmd.platform]} ${texts.length}개를 뽑았어요` : `이번 주 가장 잘 뜨는 주제 ${texts.length}개로 ${josa(PLATFORM_LABEL[cmd.platform], '을/를')} 뽑았어요${short ? ` — 뜨는 주제가 ${texts.length}개뿐이에요` : ''}`,
    heard: cmd.heard,
    rows: cmd.topic ? [] : pool.slice(0, texts.length).map((p, i) => ({ label: `${i + 1}위 · ${p.strength || '주제'}`, value: p.topic })),
    texts,
    notes: [...(needsStart ? ['아직 내 분야를 안 알려 주셔서 누구에게나 같은 주제예요 — 이름 · 분야만 적으면 내 일에 맞는 주제로 바뀌어요'] : []), ...(note ? [note] : []), '규칙으로 만든 초안이에요 — [대괄호] 칸은 공식 자료 · 실제 사례로 채운 뒤 올리세요'],
    links: [
      ...(needsStart ? [{ label: '내 분야 알려 주기', path: '/marketing' }] : []),
      ...(cmd.topic ? [{ label: '콘텐츠 묶음에서 열기', path: `/marketing?view=plan&pack=${encodeURIComponent(`custom:${cmd.topic}`)}` }] : pool[0] ? [{ label: '1위 묶음 열기', path: `/marketing?view=plan&pack=${encodeURIComponent(pool[0].key)}` }] : []),
      { label: '콘텐츠 레이더', path: '/marketing?view=plan' },
    ],
    aiText: [`[콘텐츠 뽑기 — 규칙 초안 · ${note || '말한 주제'}]`, ...texts.map((x) => `${x.title}${x.tag ? ` (${x.tag})` : ''}\n${x.body.slice(0, 1200)}`)].join('\n\n'),
  }
}
