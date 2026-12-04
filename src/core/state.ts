import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { correctClaim as correctClaimRequest, recordReturn as recordReturnEvent, reportLoss as reportLossEvent, seedClaims, signClaim as signClaimRequest, type CabinetRecord, type ClaimRequest, type CorrectionRequest } from '../domain/claims'
import { readState, stateKey, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { ClaimBook, Item, Parameters, Role, Snapshot, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', claims: structuredClone(seedClaims) }
  const observers = new Set<() => void>()

  /** 另一个窗口提交过后，本窗口先把最新落盘状态取回，再基于它做读改写。 */
  function sync() {
    const saved = readState()
    if (saved && JSON.stringify(saved) !== JSON.stringify(current)) {
      current = saved
      for (const refresh of observers) refresh()
    }
    return current
  }

  /**
   * 浏览器存储没有跨窗口事务。两个窗口若各自读到旧版本再写回，后写的会覆盖先写的签领。
   * 因此每次提交前先取回最新状态，写成前再核对落盘版本没变；变了就基于新版本重新核算。
   */
  function commitState(mutate: (state: State) => { state: State } | { error: string }, message = '另一个窗口正在提交，请稍后重试。') {
    const raw = () => { try { return localStorage.getItem(stateKey) } catch { return null } }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const base = sync()
      const outcome = mutate(base)
      if ('error' in outcome) return outcome.error
      const basedOn = raw()
      const next = outcome.state
      if (raw() !== basedOn) continue
      const error = writeState(next)
      if (!error) {
        current = next
        for (const refresh of observers) refresh()
      }
      return error
    }
    return message
  }

  function commitClaim(mutate: (book: ClaimBook) => { book: ClaimBook } | { error: string }) {
    return commitState(state => {
      const outcome = mutate(state.claims)
      return 'error' in outcome ? outcome : { state: { ...state, claims: outcome.book } }
    }, '另一个窗口正在提交签领，请稍后重试。')
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commitState(state => ({ state: { ...state, role } })) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      return commitState(state => ({
        state: item.id
          ? { ...state, items: state.items.map(existing => existing.id === item.id ? item : existing) }
          : { ...state, items: [...state.items, { ...item, id: crypto.randomUUID() }] },
      }))
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commitState(state => ({ state: { ...state, items: state.items.filter(item => item.id !== id) } }))
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commitState(state => ({ state: { ...state, runs: [run, ...state.runs] } }))
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      return commitState(state => ({
        state: state.handoffs.some(handoff => handoff.runId === runId)
          ? state
          : { ...state, handoffs: [{ runId, at: new Date().toISOString(), note: note.trim() }, ...state.handoffs] },
      }))
    },
    recordReturn(input: CabinetRecord) {
      if (current.role === 'reader') return '访客仅可查看回柜状态。'
      return commitClaim(book => { const outcome = recordReturnEvent(book, input); return outcome.ok ? { book: outcome.book } : { error: outcome.error } })
    },
    reportLoss(input: CabinetRecord) {
      if (current.role === 'reader') return '访客仅可查看回柜状态。'
      return commitClaim(book => { const outcome = reportLossEvent(book, input); return outcome.ok ? { book: outcome.book } : { error: outcome.error } })
    },
    signClaim(request: ClaimRequest) {
      if (current.role !== 'reviewer') return '请切换到复核员后签领。'
      return commitClaim(book => { const outcome = signClaimRequest(book, request); return outcome.ok ? { book: outcome.book } : { error: outcome.error } })
    },
    correctClaim(request: CorrectionRequest) {
      if (current.role !== 'reviewer') return '请切换到复核员后更正签领。'
      return commitClaim(book => { const outcome = correctClaimRequest(book, request); return outcome.ok ? { book: outcome.book } : { error: outcome.error } })
    },
    /** 供浏览器 storage 事件调用：另一窗口写入后同步本窗口的只读视图。 */
    refresh() {
      sync()
    },
  }
}

export const workspace = createWorkspace()
