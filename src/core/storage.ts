import { meta } from './workspace'
import { seedClaims } from '../domain/claims'
import type { State } from './types'

/** 浏览器存储键。两个窗口的提交协调也用它核对落盘版本。 */
export const stateKey = meta.slug + ':workspace:v1'

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(stateKey) ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    const claims = data.claims
    const valid = claims
      && Array.isArray(claims.slips) && Array.isArray(claims.events)
      && Array.isArray(claims.receipts) && Array.isArray(claims.attempts)
    return { ...data, claims: valid ? claims : structuredClone(seedClaims) }
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(stateKey, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

/** 同一笔签领请求在刷新或中断后沿用同一个标识，服务端据此返回原签条。 */
const attemptPrefix = meta.slug + ':claim-attempt:'

export function readAttempt(signature: string) {
  try {
    return localStorage.getItem(attemptPrefix + signature) ?? undefined
  } catch {
    return undefined
  }
}

export function writeAttempt(signature: string, attemptId: string) {
  try {
    localStorage.setItem(attemptPrefix + signature, attemptId)
  } catch {
    /* 存储不可用时由页面内存中的标识兜底 */
  }
}
