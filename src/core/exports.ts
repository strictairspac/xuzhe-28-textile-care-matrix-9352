import type { ClaimReceipt, ClaimSlip, Handoff, Snapshot } from './types'
import { meta } from './workspace'

export function exportHandoff(run: Snapshot, handoff?: Handoff) {
  download(JSON.stringify({ workspace: meta.title, run, handoff: handoff ?? null }, null, 2), meta.slug + '-' + run.id.slice(0, 8) + '.json')
}

export function exportClaimReceipt(slip: ClaimSlip, receipt: ClaimReceipt) {
  const body = {
    workspace: meta.title,
    slip: { code: slip.code, customer: slip.customer, at: slip.at, items: slip.items },
    receipt,
  }
  download(JSON.stringify(body, null, 2), meta.slug + '-claim-' + receipt.code + '.json')
}

function download(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
