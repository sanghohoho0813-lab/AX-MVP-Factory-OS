// 중앙 엔진 서버 묶음 전용 — 업체 기록 정리 함수가 들어 있는 파일이 브라우저 DB 연결도 함께 가져와서, 서버에서는 빈 것으로 바꾼다(부르면 안 됨)
const no = () => {
  throw new Error('server_engine_no_browser_db')
}
export const getSupabaseClient = no
export const getAnonSupabaseClient = no
export const resetSupabaseClient = () => {}
