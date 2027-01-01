/**
 * 임원 임기 한 통(D-1109) — 오늘 '보낼 안내' 가 날마다 부른다. 총회 준비(services/agm)와 같은 임기 · 같은 말을 쓰되,
 * 재무제표 읽기까지 딸려 오지 않게 따로 둔다(오늘 화면이 처음 받는 양).
 */
import { localDateOf } from '../lib/appClock'
import { businessTypeOf } from './clientOrder'
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { CUSTOM_FACT_PREFIX, customFactValue, directorYearsOf } from './customerFacts'
import { settleMonthOf } from './fiscalMonth'
import { isAuditor, officerEndsWith, officerTermsOf } from './registryTax'
import { noShares } from './yearDates'

/** 등기부등본에서 읽은 임원 임기가 있는 회사 정보 칸 */
export const OFFICER_LABEL = '임원 임기'
export const STRETCH = '정관에 ‘정기총회가 끝날 때까지 늘린다’ 는 말이'

const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
/** y 년 m 월(1부터 · 12를 넘으면 다음 해로)의 말일 */
const monthEnd = (y: number, m: number): string => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)

/* ------------------------------------------------------------------ */
/* 임원 임기 한 통(오늘 '보낼 안내') — 총회 철이 아닐 때 끝나는 이사 · 끝난 뒤 등기 확인      */
/* ------------------------------------------------------------------ */

/** 임기가 끝나기 며칠 전부터 · 끝난 뒤 며칠까지 */
export const OFFICER_AHEAD = 30
export const OFFICER_AFTER = 45
/** 총회 준비 글에서 말씀드린 지 이만큼 안이면 다시 꺼내지 않는다 */
const OFFICER_TOLD = 45

/**
 * 계약 고객에게만. 총회 준비 글에서 얼마 전에 말씀드린 것은 앞에서 또 보내지 않고, 끝난 뒤에는 등기를 마쳤는지 한 번 묻는다(새 등기부등본이 오면 임기가 새로 적혀 저절로 사라진다).
 * 오래된 등기부등본의 옛 임기로 글이 나가지 않게 끝난 지 45일이 지나면 없다.
 */
export function officerLetter(record: ClientOpsRecord, today: string): { ids: string[]; title: string; lines: string[] } | null {
  if (businessTypeOf(record) !== 'corporation' || noShares(record.companyName) || contractStageOf(record.status) !== 'signed' || record.archivedAt) return null
  const years = directorYearsOf(record)
  const settle = settleMonthOf(record) ?? 12
  // 총회 준비 글을 달포 안에 드렸고 그때 이미 임기를 알고 있었으면 그 글에 들어 있다(등기부등본을 나중에 받았으면 아니다)
  const knownOn = localDateOf(record.factMeta?.[`${CUSTOM_FACT_PREFIX}${OFFICER_LABEL}`]?.updatedAt ?? '')
  const told = Object.entries(record.notices ?? {}).some(([k, v]) => /^greet:\d{4}-agm$/.test(k) && between(v, today) <= OFFICER_TOLD && !(knownOn && knownOn > v))
  const key = (o: { ends: string; done: boolean }): string => `officer:${o.ends}${o.done ? '@done' : ''}`
  /** 결산한 뒤 총회 전에 끝나는 분은 그 총회에서 같이 정한다(정관에 따라 총회까지 늘어난다) */
  const meetingOf = (ends: string): string | undefined =>
    [0, 1].map((n) => Number(ends.slice(0, 4)) - n).flatMap((y) => (monthEnd(y, settle) <= ends && ends <= monthEnd(y, settle + 3) ? [monthEnd(y, settle + 3)] : []))[0]
  const near = officerTermsOf(customFactValue(record, OFFICER_LABEL))
    .flatMap((t) => {
      const ends = officerEndsWith(t, years, settle)
      const audit = isAuditor(t.role)
      // 등기했는지는 총회 달이 지난 뒤에 한 번에 묻는다
      const met = meetingOf(ends)
      const over = between(met ?? ends, today)
      const left = between(today, ends)
      // 감사는 정기총회로 끝난다 — 그 전 이야기는 총회 준비 글이 한다
      if (left >= 0) return left <= OFFICER_AHEAD && !audit && !told ? [{ ...t, ends, done: false, audit, met }] : []
      return over >= 3 && over <= OFFICER_AFTER ? [{ ...t, ends, done: true, audit, met }] : []
    })
    .filter((o) => !record.notices?.[key(o)])
    .sort((a, b) => a.ends.localeCompare(b.ends))
  if (!near.length) return null
  // 끝난 분은 모두 한 통으로 · 곧 끝나는 분은 그날 끝나는 분끼리
  const ended = near.filter((o) => o.done)
  const list = ended.length ? ended : near.filter((o) => o.ends === near[0].ends)
  const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
  const say = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
  const ends = list[0].ends
  const who = ended.length
    ? list.map((o) => `${o.role} ${o.name}님(${o.audit ? `${Number(o.ends.slice(5, 7))}월 정기 주주총회` : say(o.ends)})`).join(' · ')
    : list.map((o) => `${o.role} ${o.name}님`).join(' · ')
  return {
    ids: [...new Set(list.map(key))],
    title: ended.length ? `임원 임기 ${[...new Set(list.map((o) => md(o.ends)))].join(' · ')} 끝남 · 등기 확인` : `임원 임기 ${md(ends)}까지`,
    lines: ended.length
      ? [`${who} 임기가 끝나는 것으로 적혀 있어 확인차 연락드립니다.`, '연임하셨거나 새로 뽑으셨으면 새 임기가 시작된 날부터 2주 안에 등기하셔야 합니다. 등기를 마치셨으면 새 등기부등본을 보내 주세요. 다음 임기를 새로 적어 두겠습니다.']
      : [
          `${who} 임기가 ${say(ends)}에 끝납니다${years ? `(정관 임기 ${years}년)` : '(등기부등본 날짜에서 3년)'}.`,
          '계속 맡으시려면 그 전에 주주총회에서 정하시고, 새 임기가 시작되는 날부터 2주 안에 등기하셔야 합니다. 연임하셔도 등기는 새로 하셔야 합니다.',
          ...(list[0].met ? [`${STRETCH} 있으면 ${Number(list[0].met.slice(5, 7))}월 정기총회에서 정하셔도 됩니다.`] : []),
          ...(years ? [] : ['정관에 임기를 2년으로 정한 회사도 있으니 정관을 먼저 확인해 주세요.']),
        ],
  }
}
