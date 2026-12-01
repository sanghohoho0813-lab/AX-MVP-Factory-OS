// 중앙 엔진 서버 묶음 전용 — 판정 함수가 들어 있는 파일이 화면 훅(useSyncExternalStore 등)도 함께 내보내서, 서버에서는 빈 것으로 바꾼다(부르면 안 됨)
const noHook = () => {
  throw new Error('server_engine_no_react')
}
export const useEffect = noHook
export const useSyncExternalStore = noHook
export const useState = noHook
export const useMemo = noHook
export const useCallback = noHook
export const useRef = noHook
export default { useEffect, useSyncExternalStore, useState, useMemo, useCallback, useRef }
