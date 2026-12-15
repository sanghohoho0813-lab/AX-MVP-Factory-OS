import type { Plugin } from 'vite'
export function hideNamesIn(files: { code: string; exports?: string[] }[]): { renamed: number; kept: string[] }
export function hideExportNames(): Plugin
