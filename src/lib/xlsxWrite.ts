/**
 * D-1046 엑셀(.xlsx) 쓰기 — 라이브러리 없이. 여러 장(시트) · 제목 줄 굵게 · 금액은 진짜 숫자(#,##0)라 엑셀에서 바로 더해진다.
 * 글은 글자로 적는다(inlineStr) — '=…' 로 시작해도 수식이 되지 않는다. 묶는 것은 있는 zipStore 를 쓴다.
 */
import { zipStore } from '../services/patent/zip'

export type XCell = string | number | null
export interface XSheet {
  name: string
  /** 칸 너비(글자 수쯤) */
  widths: number[]
  /** 제목 줄이 몇 번째 줄인가(0부터 · 없으면 제목 줄 없음) — 그 줄까지 굳혀 둔다 */
  head?: number
  /** 굵게 적을 줄(합계 · 큰 제목) */
  bold?: number[]
  rows: XCell[][]
}

// 엑셀이 열지 못하는 글자(제어 글자 · 짝 없는 대리 글자)는 뺀다
const xml = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
/** 0 → A · 26 → AA */
const col = (n: number): string => (n >= 26 ? col(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26))
/** 시트 이름 — 엑셀이 받지 않는 글자(: \ / ? * [ ])를 빼고 31자까지 */
const sheetName = (s: string) => s.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Sheet'

function sheetXml(s: XSheet): string {
  const bold = new Set([...(s.bold ?? []), ...(s.head === undefined ? [] : [s.head])])
  const rows = s.rows.map((r, y) => {
    const cells = r.map((v, x) => {
      const at = `${col(x)}${y + 1}`
      if (v === null || v === '') return ''
      if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${at}" s="${bold.has(y) ? 3 : 2}"><v>${v}</v></c>` : ''
      return `<c r="${at}" s="${s.head === y ? 4 : bold.has(y) ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
    })
    return `<row r="${y + 1}">${cells.join('')}</row>`
  })
  const pane = s.head === undefined ? '' : `<pane ySplit="${s.head + 1}" topLeftCell="A${s.head + 2}" activePane="bottomLeft" state="frozen"/>`
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`
}

const STYLES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F6"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

export function xlsxBytes(sheets: readonly XSheet[]): Uint8Array {
  const seen = new Set<string>()
  const names = sheets.map((s) => {
    let n = sheetName(s.name)
    for (let i = 2; seen.has(n); i += 1) n = `${sheetName(s.name).slice(0, 27)} (${i})`
    seen.add(n)
    return n
  })
  const main = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const pkg = 'http://schemas.openxmlformats.org/package/2006'
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const sheetType = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  return zipStore([
    { name: '[Content_Types].xml', data: `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${sheetType}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${sheetType}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${sheetType}.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${main}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${main}"><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${head}<Relationships xmlns="${pkg}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${main}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${main}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) })),
  ])
}
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
