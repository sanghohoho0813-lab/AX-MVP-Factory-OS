/** D-1031 카톡 대화 꼴 — 'PC 복사 [이름] [오후 3:12] 글' · '휴대폰 내보내기 2026년 12월 29일 오후 3:12, 이름 : 글'. 어디서든 가볍게 알아보게 읽는 파일(kakaoTalk)과 따로 둔다 */
export const PC = /^\[([^\]\n]{1,40})\]\s*\[(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\]\s?(.*)$/i
export const PHONE = /^(20\d{2})\s*[년.\-/]\s*(\d{1,2})\s*[월.\-/]\s*(\d{1,2})\s*[일.]?\s*(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\s*,\s*(.{1,40}?)\s:\s?(.*)$/i

/** 한 줄 칸(찾기 창)에 붙여 넣으면 줄이 모두 붙는다 — '[이름] [오후 3:12]' 앞에서 다시 나눈다 */
const resplit = (raw: string): string => raw.replace(/(?<=\S)[ \t]*(?=\[[^\]\n]{1,40}\]\s*\[(?:오전|오후|AM|PM)\s*\d{1,2}:\d{2}\])/gi, '\n')

/** 맥에서 내보낸 표(Date,User,Message) → 휴대폰 꼴 한 줄씩 */
const CSV_HEAD = /^\ufeff?\s*"?Date"?\s*,\s*"?User"?\s*,\s*"?Message"?\s*(?:\r?\n|$)/i
const CSV_ROW = /^"?(20\d{2})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::\d{2})?"?,(?:"((?:[^"]|"")*)"|([^,"\n]*)),(?:"((?:[^"]|"")*)"|([^\n]*))\r?$/gm
const unq = (s: string): string => s.replace(/""/g, '"')
const fromCsv = (raw: string): string =>
  CSV_HEAD.test(raw) ? [...raw.matchAll(CSV_ROW)].map((m) => `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일 ${m[4]}:${m[5]}, ${unq(m[6] ?? m[7] ?? '').trim() || '이름 없음'} : ${unq(m[8] ?? m[9] ?? '')}`).join('\n') : raw

/** 붙여 넣은 글 · 내보낸 파일의 글을 줄마다 한마디 꼴로 */
export const kakaoLines = (raw: string): string => resplit(fromCsv(String(raw ?? '')))

/** 카톡 대화 꼴인가 — 이 꼴의 줄이 하나라도 있으면(다른 글에는 나오지 않는 꼴이다) */
export const isKakaoTalk = (raw: string): boolean => kakaoLines(raw).split(/\r?\n/).some((l) => PC.test(l.trim()) || PHONE.test(l.trim()))

/** 붙여 넣는 순간 — 카톡 대화면 그 글 전부('' = 아니다). 질문칸은 2,000자에서 끊겨 맨 끝(가장 최근) 말이 말없이 사라졌다 · 한 줄 칸은 줄이 붙었다 */
export function pastedTalk(e: { clipboardData: DataTransfer }): string {
  const text = e.clipboardData.getData('text')
  return text && isKakaoTalk(text) ? text : ''
}

/** 업무 일기에 적어 둔 카톡 대화 · 답할 말의 표시 */
export const KAKAO_KEY = 'kakao:talk'
export const KAKAO_TODO = 'kakao:todo'
/** AI 에 같이 보내는 업무 일기 — 나눈 대화는 머리 한 줄만, 답할 말은 '카톡 답하기' 만(고객과 나눈 말을 그대로 보내지 않는다) */
export const journalForAi = (j: { serviceKey: string | null; content: string }): string =>
  j.serviceKey === KAKAO_KEY ? (j.content.split('\n')[0] ?? '') : j.serviceKey === KAKAO_TODO ? j.content.replace(/^(카톡 답하기) — [\s\S]*$/, '$1') : j.content
