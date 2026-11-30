/** 성장관리 센터 날짜 글 — '11/30 09:05' · '11/30' */
export const when = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const md = (day?: string | null) => (day && /^\d{4}-\d{2}-\d{2}/.test(day) ? `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}` : '')
