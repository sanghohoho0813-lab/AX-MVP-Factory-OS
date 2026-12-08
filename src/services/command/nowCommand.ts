/**
 * D-795 지금을 말로 — "지금 돌아가는 일 뭐 있어?" · "아까 시킨 거 끝났어?" · "지금 몇 시야" · "오늘 며칠이야"
 *
 * 작업판(화면 아래 · jobBus)에 보이는 줄을 한 장으로 — 운전 중 · 걸으면서 시켜 둔 일이 끝났는지 말로 물을 수 있게.
 * 날짜 · 시각은 이 기기 시계 그대로. 규칙 글이다(AI 아님) — 작업 이름에 업체 이름이 들어갈 수 있어 머리 글에는 수만 쓴다.
 */
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { elapsedText, type Job } from '../jobs/jobBus'
import type { CommandResult, CommandRow } from './types'

export type NowAsk = { what: 'jobs' } | { what: 'clock' }

const JOBS = /(작업판|돌아가는\s*(?:일|작업|거|것)|(?:하고|돌리고|쓰고)\s*있는\s*(?:일|작업|거|것)|진행\s*중인\s*(?:일|작업|거|것)|(?:아까|방금|좀\s*전에)?\s*시킨\s*(?:일|거|것|작업))/
const JOBS_ASK = /(뭐|있어|있나|보여|알려|열어|끝났|다\s*됐|됐어|됐나|어떻게|얼마나|어디까지|몇\s*개)/
const JOBS_NOT = /(취소|되돌려|멈춰|지워|삭제|다시\s*해)/
const CLOCK = /^(?:지금|현재)?\s*몇\s*시(?:야|예요|에요|지|인가|니|인지)?\s*\??$|^(?:오늘|지금)\s*(?:이\s*)?(?:며칠|몇\s*일|무슨\s*요일|몇\s*월\s*(?:며칠|몇\s*일))(?:이야|이지|이에요|인가|이니|인지|야)?\s*\??$/

export function nowAsk(text: string): NowAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 4 || t.length > 30) return null
  if (CLOCK.test(t)) return { what: 'clock' }
  if (JOBS.test(t) && JOBS_ASK.test(t) && !JOBS_NOT.test(t)) return { what: 'jobs' }
  return null
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']
const STATE_WORD: Record<Job['state'], string> = { running: '하는 중', done: '끝남', failed: '못 했어요', stopped: '멈춤' }
/** 끝난 지 이만큼 지난 줄은 '방금 끝난 일' 에서 뺀다 */
const RECENT_MS = 30 * 60 * 1000

export function nowResult(ask: NowAsk, jobs: readonly Job[], now: Date): CommandResult {
  if (ask.what === 'clock') {
    const h = now.getHours()
    const clock = `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시${now.getMinutes() ? ` ${now.getMinutes()}분` : ''}`
    return {
      kind: 'now',
      ok: true,
      title: `${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEKDAY[now.getDay()]}요일 · ${clock}`,
      heard: ['지금 날짜 · 시각'],
      rows: [],
      links: [{ label: '일정 열기', path: '/ops/calendar' }],
      aiText: '',
    }
  }
  const t = now.getTime()
  const running = jobs.filter((j) => j.state === 'running').sort((a, b) => a.startedAt - b.startedAt)
  const ended = jobs.filter((j) => j.state !== 'running' && t - (j.endedAt ?? j.startedAt) <= RECENT_MS).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  if (!running.length && !ended.length) {
    return { kind: 'now', ok: true, title: '지금 돌아가는 일이 없어요', heard: ['지금 돌아가는 일'], rows: [], notes: ["일을 시키면 여기와 화면 아래 '작업판' 에 진행이 보여요"], links: [], aiText: '' }
  }
  const rows: CommandRow[] = [
    ...running.slice(0, 5).map((j) => ({ label: j.label, value: `${STATE_WORD.running} · ${elapsedText(t - j.startedAt)}${j.total ? ` · ${j.done ?? 0}/${j.total}` : ''}${j.detail ? ` · ${j.detail}` : ''}`, strong: true })),
    ...ended.slice(0, Math.max(0, 5 - running.length)).map((j) => ({ label: j.label, value: `${STATE_WORD[j.state]}${j.detail ? ` · ${j.detail}` : ''}` })),
  ]
  const first = running.find((j) => j.path) ?? ended.find((j) => j.path)
  return {
    kind: 'now',
    ok: true,
    title: running.length ? `지금 하는 일 ${running.length}개${ended.length ? ` · 방금 끝난 일 ${ended.length}개` : ''}` : `지금 돌아가는 일은 없어요 — 방금 끝난 일 ${ended.length}개`,
    heard: ['지금 돌아가는 일'],
    rows,
    notes: ["화면 아래 '작업판' 과 같은 줄이에요"],
    links: first?.path ? [{ label: '결과 보기', path: first.path }] : [],
    aiText: '',
  }
}
