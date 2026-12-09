/**
 * D-825 서류 발급처 한 장 — 글은 이미 있는 표에서 그대로 읽는다(새 사실을 짓지 않는다).
 *  - 정책자금 신청 서류 표(`policyDocWhere`) · 지원사업 신청 서류 발급처(`GRANT_DOC_WHERE`) · 서류 요청 문구의 '어디서 떼는지'(`WHERE_TO_GET`)
 * 표에 없는 서류는 답하지 않는다(길잡이가 열쇠를 주지 않는다).
 */
import { WHERE_TO_GET } from '../clientOpsMessages'
import { GRANT_DOC_WHERE } from '../grants/grantApply'
import { policyDocWhere } from '../policyApply'
import type { DocWhereKey } from './docWhereCommand'
import type { CommandResult } from './types'

const grant = (label: string, key: string) => (GRANT_DOC_WHERE[key] ? { label, where: GRANT_DOC_WHERE[key] } : null)

/** 열쇠 → 이름 · 어디서(있는 표 그대로) */
const SOURCE: Record<DocWhereKey, () => { label: string; where: string } | null> = {
  bizReg: () => policyDocWhere('bizReg'),
  financial: () => policyDocWhere('financial'),
  vat: () => policyDocWhere('vat'),
  localTax: () => grant('지방세 납세증명서', '지방세납세증명서'),
  insurancePaid: () => grant('4대보험 완납증명서', '4대보험완납증명서'),
  taxClear: () => policyDocWhere('taxClear'),
  insuranceList: () => policyDocWhere('insuranceList'),
  healthInsurance: () => grant('건강보험 자격득실확인서', '건강보험득실확인서'),
  ownDeed: () => policyDocWhere('ownDeed'),
  corpRegistry: () => policyDocWhere('corpRegistry'),
  corpSeal: () => grant('법인인감증명서', '법인인감증명서'),
  smeCertificate: () => (WHERE_TO_GET.smeCertificate ? { label: '중소기업확인서', where: WHERE_TO_GET.smeCertificate } : null),
  ventureCert: () => grant('벤처기업확인서', '벤처기업확인서'),
  exportProof: () => policyDocWhere('exportProof'),
  patentCert: () => policyDocWhere('patentCert'),
  labCert: () => policyDocWhere('labCert'),
  shareholders: () => policyDocWhere('shareholders'),
}

export function docWhereOf(key: DocWhereKey): { label: string; where: string } | null {
  return SOURCE[key]?.() ?? null
}

export function docWhereResult(keys: readonly DocWhereKey[]): CommandResult {
  const found = keys.map((k) => docWhereOf(k)).filter((x): x is { label: string; where: string } => !!x)
  if (found.length === 0) {
    return { kind: 'doc-where', ok: false, title: '그 서류의 발급처는 아직 적어 둔 것이 없어요', heard: ['서류 발급처'], rows: [], links: [], aiText: '' }
  }
  const one = found.length === 1 ? found[0] : null
  return {
    kind: 'doc-where',
    ok: true,
    title: one ? `${one.label} — ${one.where}` : `서류 ${found.length}가지 발급처예요`,
    heard: ['서류 발급처'],
    rows: one ? [] : found.map((x) => ({ label: x.label, value: x.where })),
    notes: ['흔히 쓰는 발급처만 적었어요 — 화면 이름 · 순서는 바뀔 수 있어요', '업체에 서류를 부탁할 때는 요청 문구에 발급처가 같이 들어가요'],
    says: ['○○ 서류 요청해 줘', '○○ 서류 올리기 링크 줘'],
    links: [],
    aiText: '',
  }
}
