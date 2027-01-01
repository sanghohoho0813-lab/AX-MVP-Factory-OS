/**
 * D-1080 말로 정책자금 신청 — '○○ 중진공 신청 준비해 줘' · '○○ 정책자금 접수했어'.
 * 어느 자금이 맞는지는 [중진공 · 소상공인 공고] › 내 업체와 같은 판정(kosmeClients), 만드는 것은 카드의 [신청 준비 시작] 과 같은 함수(fundApply).
 * 정책자금 판정을 부르므로 말할 때만 들여온다(useClientAct).
 */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { isGrantApp } from '../../types/clientOps'
import { withFunding } from '../clientOpsService'
import { isFundOrg, runningFund, withFundApplication, withoutFundApplication, type FundOrg } from '../fundApply'
import { FUND_ORG, fundSayName } from '../fundDay'
import { applyRunText, applyStage, withApplySubmitted } from '../grants/grantApply'
import { kosmeClients } from '../kosmeClients'
import { josa } from '../../lib/josa'
import type { ClientEditCommand } from './clientEdit'
import type { ActOutcome } from './clientEditResult'

const ORGS: readonly FundOrg[] = ['kosme', 'semas']

/** 말한 기관의 준비 중인 건들(기관을 안 말했으면 정책자금 모두) */
export function preparingFunds(record: Pick<ClientOpsRecord, 'fundingApplications'>, org: FundOrg | ''): FundingApplication[] {
  return record.fundingApplications.filter((a) => applyStage(a) === 'preparing' && (org ? isFundOrg(a, org) : !isGrantApp(a)))
}

export function fundOutcome(cmd: ClientEditCommand, record: ClientOpsRecord, today: string): ActOutcome {
  const name = record.companyName
  const org = cmd.fund?.org ?? ''
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const tab = { label: '신청 건 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=funding` }
  const diag = { label: '정책자금 진단 열기', path: `/tools/policy-funding/diagnosis?client=${encodeURIComponent(record.id)}` }
  const say = (a: FundingApplication) => ({ label: fundSayName(a), value: applyRunText(record, a, today), strong: true })

  if (cmd.fund?.do === 'submitted') {
    const list = preparingFunds(record, org)
    if (list.length !== 1) return { type: 'info', result: { ...base, ok: false, title: list.length ? `${name} — 어느 신청인지 골라 주세요` : `${name} — 준비 중인 정책자금 신청 건이 없어요`, rows: list.map(say), links: [tab] } }
    const a = list[0]
    const next = withApplySubmitted(record, a.id)
    return {
      type: 'write',
      next,
      revert: (latest) => (latest.fundingApplications.find((x) => x.id === a.id)?.status === 'submitted' ? withFunding(latest, a.id, { status: a.status, submittedAt: a.submittedAt }) : latest),
      undoLabel: `${name} ${fundSayName(a)} 접수`,
      result: { ...base, ok: true, title: `${name} ${josa(fundSayName(a), '을/를')} 접수로 바꿨어요`, rows: [{ label: '전에', value: '신청 준비 중' }, { label: '지금', value: '접수 · 결과 기다림', strong: true }], notes: ['접수한 날은 오늘로 적었어요 — 다르면 신청 건에서 고쳐 주세요'], links: [tab] },
    }
  }

  const now = (org ? [org] : ORGS).map((o) => runningFund(record, o)).find((a) => a && (a.docs || applyStage(a) === 'waiting'))
  if (now) return { type: 'info', result: { ...base, ok: true, title: `${name} — 이미 신청 건이 있어요`, rows: [say(now)], links: [tab] } }
  const seen = (org ? [org] : ORGS).map((o) => {
    const l = kosmeClients([record], today, o)
    return { o, row: [...l.open, ...l.busy, ...l.check, ...l.closed][0] ?? null }
  })
  const hit = seen.find((x) => x.row?.judgement.state === 'open' && !x.row.wait && x.row.fundKey)
  const made = hit?.row ? withFundApplication(record, { org: hit.o, key: hit.row.fundKey }, today) : null
  if (!made) {
    const row = seen.find((x) => x.row)?.row
    return {
      type: 'info',
      result: {
        ...base,
        ok: false,
        title: row ? `${name} — ${row.wait || row.judgement.line}` : `${name} — 업종 · 설립일을 적으면 맞는 자금을 찾아요`,
        rows: seen.flatMap((x) => (x.row ? [{ label: FUND_ORG[x.o].short, value: x.row.wait || x.row.judgement.line }] : [])).slice(seen.length > 1 ? 0 : 1),
        links: [diag, tab],
      },
    }
  }
  const a = made.app
  return {
    type: 'write',
    next: made.record,
    revert: (latest) => withoutFundApplication(latest, a.id),
    undoLabel: `${name} ${fundSayName(a)} 신청 준비`,
    result: {
      ...base,
      ok: true,
      title: `${name} — ${josa(fundSayName(a), '을/를')} 신청 준비에 넣었어요`,
      rows: [{ label: '지금', value: applyRunText(made.record, a, today), strong: true }, ...(hit?.row?.offices.length ? [{ label: '맡는 곳', value: `${FUND_ORG[hit.o].short} ${hit.row.offices.join(' 또는 ')}` }] : [])],
      notes: ['신청서는 대표님이 직접 내셔야 해요 — 신청하는 날이 오면 오늘 화면에서 안내 문구를 챙겨요'],
      links: [tab, diag],
    },
  }
}
