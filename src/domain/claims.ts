import type {
  CabinetEvent,
  ClaimBook,
  ClaimItem,
  ClaimReceipt,
  ClaimRoute,
  ClaimSlip,
  ReceiptLine,
} from '../core/types'

export const claimRoutes: ClaimRoute[] = ['机洗', '送外养护']

/* ---------- 种子数据 ---------- */

const claimSeeds: ClaimSlip[] = [
  {
    id: 'S1', code: 'L-28-01', customer: '茶会织物', at: '2026-12-04T08:40:00+08:00',
    items: [
      { id: 'C1-1', name: '米白棉桌布', route: '机洗', note: '机洗批，洗后悬挂晾干。' },
      { id: 'C1-2', name: '燕麦色靠椅罩', route: '机洗', note: '机洗批，与桌布同桶。' },
      { id: 'C1-3', name: '月白网眼纱帘', route: '机洗', note: '很柔档，洗后平摊。' },
    ],
  },
  {
    id: 'S2', code: 'L-28-02', customer: '共享衣橱', at: '2026-12-04T09:00:00+08:00',
    items: [
      { id: 'C2-1', name: '灰石羊毛披巾', route: '送外养护', note: '手洗件，转外养护后回柜。' },
      { id: 'C2-2', name: '靛布点位旗', route: '机洗', note: '易掉色单洗。' },
      { id: 'C2-3', name: '薄膜舞台兜布', route: '送外养护', note: '涂膜面料，外送专业养护。' },
    ],
  },
  {
    id: 'S3', code: 'L-28-03', customer: '社区小剧场', at: '2026-12-04T08:30:00+08:00',
    items: [
      { id: 'C3-1', name: '石板灰棉罩', route: '机洗', note: '已报失，等待核实。' },
      { id: 'C3-2', name: '栗褐麻桌条', route: '机洗', note: '悬挂晾干。' },
    ],
  },
]

const seedEvent = (
  id: string, slipId: string, itemId: string, kind: CabinetEvent['kind'],
  occurredAt: string, recordedAt: string, note: string,
): CabinetEvent => ({ id, slipId, itemId, kind, occurredAt, recordedAt, note })

export const seedClaims: ClaimBook = {
  slips: structuredClone(claimSeeds),
  events: [
    seedEvent('E1', 'S1', 'C1-1', 'return', '2026-12-04T08:50:00+08:00', '2026-12-04T08:52:00+08:00', '桌布已回柜。'),
    seedEvent('E2', 'S1', 'C1-2', 'return', '2026-12-04T09:10:00+08:00', '2026-12-04T09:12:00+08:00', '靠椅罩已回柜。'),
    seedEvent('E3', 'S2', 'C2-2', 'return', '2026-12-04T09:30:00+08:00', '2026-12-04T09:32:00+08:00', '靛布点位旗机洗后回柜。'),
    seedEvent('E4', 'S2', 'C2-1', 'return', '2026-12-04T09:45:00+08:00', '2026-12-04T09:48:00+08:00', '外养护披巾回柜。'),
    seedEvent('E5', 'S3', 'C3-1', 'loss', '2026-12-04T09:00:00+08:00', '2026-12-04T09:05:00+08:00', '盘点未见棉罩，登记挂失。'),
    seedEvent('E6', 'S3', 'C3-1', 'return', '2026-12-04T08:30:00+08:00', '2026-12-04T09:40:00+08:00', '补录早班回柜，实为报失前的事。'),
    seedEvent('E7', 'S3', 'C3-2', 'return', '2026-12-04T09:20:00+08:00', '2026-12-04T09:22:00+08:00', '麻桌条已回柜。'),
  ],
  receipts: [],
  attempts: [],
}

/* ---------- 工具 ---------- */

const moment = (value: string) => new Date(value).getTime()
// 时间点统一换算成毫秒比较，避免 +08:00 与 Z 两种时区写法按字符串排序出错。
const byMoment = (a: { occurredAt: string; recordedAt: string; id: string }, b: typeof a) =>
  moment(a.occurredAt) - moment(b.occurredAt) || moment(a.recordedAt) - moment(b.recordedAt) || a.id.localeCompare(b.id)
const byTime = (a: string, b: string) => moment(a) - moment(b)

const activeReceipts = (book: ClaimBook) => book.receipts.filter(receipt => receipt.status === 'issued')
const correctedReceipts = (book: ClaimBook) => book.receipts.filter(receipt => receipt.status === 'corrected')

export function findSlip(book: ClaimBook, slipId: string) {
  return book.slips.find(slip => slip.id === slipId)
}

export function findItem(slip: ClaimSlip, itemId: string): ClaimItem | undefined {
  return slip.items.find(item => item.id === itemId)
}

export function findReceipt(book: ClaimBook, receiptId: string) {
  return book.receipts.find(receipt => receipt.id === receiptId)
}

/* ---------- 单件回柜状态 ---------- */

export type ItemState = 'pending' | 'inCabinet' | 'issued' | 'lost' | 'awaitingReturn'
export type ClaimItemView = {
  item: ClaimItem
  state: ItemState
  label: string
  /** 被一条有效签领条取走，指向该签条 */
  activeReceipt?: ClaimReceipt
  /** 最近一次更正签领的签条；退柜后才可再领 */
  correctedReceipt?: ClaimReceipt
  /** 有效回柜事件 */
  validReturn?: CabinetEvent
  /** 最近一次挂失事件 */
  loss?: CabinetEvent
  /** 晚到且记录报失前事项的回柜事件，不改变挂失结论 */
  lateReturns: CabinetEvent[]
  claimable: boolean
  reason: string
}

const stateLabels: Record<ItemState, string> = {
  pending: '未回柜',
  inCabinet: '已回柜',
  issued: '已签领',
  lost: '已挂失',
  awaitingReturn: '更正后待实物退柜',
}

function latestLoss(book: ClaimBook, slipId: string, itemId: string) {
  return book.events
    .filter(event => event.kind === 'loss' && event.slipId === slipId && event.itemId === itemId)
    .sort(byMoment)
    .at(-1)
}

function latestCorrectionReceipt(book: ClaimBook, slipId: string, itemId: string) {
  return correctedReceipts(book)
    .filter(receipt => receipt.slipId === slipId && receipt.lines.some(line => line.itemId === itemId))
    .sort((a, b) => byTime(a.correctionAt ?? a.at, b.correctionAt ?? b.at) || byTime(a.at, b.at))
    .at(-1)
}

function activeReceiptFor(book: ClaimBook, slipId: string, itemId: string) {
  return activeReceipts(book)
    .filter(receipt => receipt.slipId === slipId && receipt.lines.some(line => line.itemId === itemId))
    .sort((a, b) => byTime(a.at, b.at))
    .at(-1)
}

function validReturnFor(book: ClaimBook, slipId: string, itemId: string, cutoff: string | undefined) {
  return book.events
    .filter(event => event.kind === 'return' && event.slipId === slipId && event.itemId === itemId)
    .filter(event => !cutoff || moment(event.occurredAt) > moment(cutoff))
    .sort(byMoment)
    .at(-1)
}

export function itemViews(book: ClaimBook, slip: ClaimSlip): ClaimItemView[] {
  return slip.items.map(item => {
    const loss = latestLoss(book, slip.id, item.id)
    const activeReceipt = activeReceiptFor(book, slip.id, item.id)
    const correctedReceipt = latestCorrectionReceipt(book, slip.id, item.id)
    const returns = book.events
      .filter(event => event.kind === 'return' && event.slipId === slip.id && event.itemId === item.id)
    // 晚到记录：报失之后才登记，却写着报失之前发生的事；按发生时间在前、登记时间在后来判定。
    const lateReturns = loss
      ? returns.filter(event => moment(event.occurredAt) <= moment(loss.occurredAt) && moment(event.recordedAt) > moment(loss.recordedAt))
      : []

    // 已签领：实物已交出，签条未更正前不再回收。
    if (activeReceipt) {
      return {
        item, state: 'issued', label: stateLabels.issued, activeReceipt, correctedReceipt, loss, lateReturns,
        claimable: false, reason: `已由签条 ${activeReceipt.code} 取走。`,
      }
    }

    // 更正签领后，必须有一次晚于更正时点的实物退柜记录才能再领；报失前的晚到记录不算。
    if (correctedReceipt) {
      const boundaries = [correctedReceipt.correctionAt ?? correctedReceipt.at, loss?.occurredAt].filter((value): value is string => Boolean(value))
      const cutoff = boundaries.sort(byTime).at(-1)
      const furtherReturn = validReturnFor(book, slip.id, item.id, cutoff)
      if (furtherReturn) {
        return {
          item, state: 'inCabinet', label: stateLabels.inCabinet, correctedReceipt, validReturn: furtherReturn, loss, lateReturns,
          claimable: true, reason: '',
        }
      }
      return {
        item, state: 'awaitingReturn', label: stateLabels.awaitingReturn, correctedReceipt, loss, lateReturns,
        claimable: false, reason: `签条 ${correctedReceipt.code} 已更正，需实物退柜后才能再领。`,
      }
    }

    if (loss) {
      const foundAfterLoss = validReturnFor(book, slip.id, item.id, loss.occurredAt)
      if (foundAfterLoss) {
        return {
          item, state: 'inCabinet', label: stateLabels.inCabinet, validReturn: foundAfterLoss, loss, lateReturns,
          claimable: true, reason: '',
        }
      }
      return {
        item, state: 'lost', label: stateLabels.lost, loss, lateReturns,
        claimable: false, reason: '已挂失；晚到且写报失前事项的回柜记录不改变挂失。',
      }
    }

    const returned = validReturnFor(book, slip.id, item.id, undefined)
    if (returned) {
      return {
        item, state: 'inCabinet', label: stateLabels.inCabinet, validReturn: returned, lateReturns,
        claimable: true, reason: '',
      }
    }
    return {
      item, state: 'pending', label: stateLabels.pending, lateReturns,
      claimable: false, reason: '尚未登记回柜。',
    }
  })
}

/* ---------- 单/整单签领 ---------- */

export type ClaimRequest = {
  attemptId: string
  slipId: string
  mode: 'whole' | 'partial'
  itemIds?: string[]
}

export function requestScope(request: Omit<ClaimRequest, 'attemptId'>) {
  return request.mode === 'whole'
    ? 'whole|' + request.slipId
    : 'partial|' + request.slipId + '|' + [...new Set(request.itemIds ?? [])].sort().join(',')
}

export type ClaimOutcome =
  | { ok: true; book: ClaimBook; receipt: ClaimReceipt; replayed: boolean }
  | { ok: false; error: string; missing: string[] }

function receiptCode(book: ClaimBook, slip: ClaimSlip) {
  const count = book.receipts.filter(receipt => receipt.slipId === slip.id).length + 1
  return `${slip.code}-L${String(count).padStart(2, '0')}`
}

function replay(book: ClaimBook, request: ClaimRequest): ClaimOutcome | undefined {
  const attempt = book.attempts.find(row => row.id === request.attemptId)
  if (!attempt) return
  const receipt = attempt.receiptId
    ? book.receipts.find(row => row.id === attempt.receiptId)
    : book.receipts.filter(row => row.attemptId === attempt.id).at(-1)
  if (!findSlip(book, attempt.slipId) || !receipt) return
  // 更正作废的签条不再据以重复交付；实物退柜后可重新发起新的签领。
  if (receipt.status !== 'issued') return
  // 一期一码：只有同一张单、同一种签领口径的重试才复用原签条。
  if (attempt.mode !== request.mode || attempt.scope !== requestScope(request)) {
    return { ok: false, error: '这笔签领请求已用于另一组件，请重新发起签领。', missing: [] }
  }
  return { ok: true, book, receipt, replayed: true }
}

function suggestAttemptId() {
  return crypto.randomUUID()
}

export function newClaimAttemptId() {
  return suggestAttemptId()
}

export function signClaim(book: ClaimBook, request: ClaimRequest, now = new Date().toISOString()): ClaimOutcome {
  const replayed = replay(book, request)
  if (replayed) return replayed

  const slip = findSlip(book, request.slipId)
  if (!slip) return { ok: false, error: '领回单不存在。', missing: [] }
  if (!request.attemptId.trim()) return { ok: false, error: '缺少签领请求标识，无法防止重复扣件。', missing: [] }

  const views = itemViews(book, slip)
  const unavailable = (ids: string[]) => views.filter(view => ids.includes(view.item.id) && !view.claimable)

  let lines: ReceiptLine[]
  if (request.mode === 'whole') {
    const pending = views.filter(view => view.state !== 'issued')
    if (!pending.length) return { ok: false, error: '整单已全部签领。', missing: [] }
    const blocked = pending.filter(view => !view.claimable)
    if (blocked.length) {
      return {
        ok: false,
        error: `整单缺件，一件也不交：${blocked.map(view => view.item.name + '（' + view.label + '）').join('、')}。`,
        missing: blocked.map(view => view.item.id),
      }
    }
    lines = pending.map(view => ({ itemId: view.item.id, name: view.item.name, route: view.item.route }))
  } else {
    const ids = [...new Set(request.itemIds ?? [])]
    if (!ids.length) return { ok: false, error: '请选择已回柜的件。', missing: [] }
    const unknown = ids.filter(id => !findItem(slip, id))
    if (unknown.length) return { ok: false, error: '所选件不属于这张领回单。', missing: unknown }
    const blocked = unavailable(ids)
    if (blocked.length) {
      return {
        ok: false,
        error: `所选件中有未回柜或已挂失的件：${blocked.map(view => view.item.name + '（' + view.label + '）').join('、')}。`,
        missing: blocked.map(view => view.item.id),
      }
    }
    lines = ids.map(id => {
      const item = findItem(slip, id)!
      return { itemId: item.id, name: item.name, route: item.route }
    })
  }

  const receipt: ClaimReceipt = {
    id: crypto.randomUUID(),
    code: receiptCode(book, slip),
    attemptId: request.attemptId,
    slipId: slip.id,
    mode: request.mode,
    at: now,
    lines,
    status: 'issued',
  }
  // 同一请求标识若此前指向一张已被更正的签条，这里把指针改指向本次新签条，保证重试继续幂等。
  const attempts = [...book.attempts.filter(row => row.id !== request.attemptId), {
    id: request.attemptId, slipId: slip.id, mode: request.mode, scope: requestScope(request), at: now,
    itemIds: lines.map(line => line.itemId), receiptId: receipt.id,
  }]
  return { ok: true, book: { ...book, receipts: [...book.receipts, receipt], attempts }, receipt, replayed: false }
}

/* ---------- 更正签领 ---------- */

export type CorrectionRequest = {
  receiptId: string
  note: string
  /** 更正后实际应领的件；留空表示只作废原签条 */
  itemIds?: string[]
}

export type CorrectionOutcome =
  | { ok: true; book: ClaimBook; receipt: ClaimReceipt; replacement?: ClaimReceipt }
  | { ok: false; error: string }

export function correctClaim(book: ClaimBook, request: CorrectionRequest, now = new Date().toISOString()): CorrectionOutcome {
  const receipt = findReceipt(book, request.receiptId)
  if (!receipt) return { ok: false, error: '签领条不存在。' }
  if (receipt.status === 'corrected') return { ok: false, error: '这张签条已经更正过。' }
  if (!request.note.trim()) return { ok: false, error: '请填写更正说明。' }

  const slip = findSlip(book, receipt.slipId)
  if (!slip) return { ok: false, error: '领回单不存在。' }

  const ids = [...new Set(request.itemIds ?? [])]
  if (ids.some(id => !receipt.lines.some(line => line.itemId === id))) {
    return { ok: false, error: '只能保留原签条上的件。' }
  }
  // 原签条之外的件若已被其他有效签条取走，不能借更正重复交付。
  const otherClaims = activeReceipts(book)
    .filter(row => row.id !== receipt.id)
    .flatMap(row => row.lines.map(line => line.itemId))
  if (ids.some(id => otherClaims.includes(id))) {
    return { ok: false, error: '更正保留的件已被其他签条取走，请先核实。' }
  }

  const correctedBook: ClaimBook = {
    ...book,
    receipts: book.receipts.map(row => row.id === receipt.id
      ? { ...row, status: 'corrected' as const, correctionAt: now, correctionNote: request.note.trim() }
      : row),
  }

  let replacement: ClaimReceipt | undefined
  // 更正后仍应领的件另开一张签条；其余件实物已随错误签条交出，须退柜后才能再领。
  if (ids.length) {
    replacement = {
      id: crypto.randomUUID(),
      code: receiptCode(correctedBook, slip),
      attemptId: `${receipt.attemptId}:correction:${receipt.id.slice(0, 6)}`,
      slipId: slip.id,
      mode: 'partial',
      at: now,
      lines: ids.map(id => {
        const item = findItem(slip, id)!
        return { itemId: item.id, name: item.name, route: item.route }
      }),
      status: 'issued',
    }
    correctedBook.receipts = [...correctedBook.receipts, replacement]
  }

  return {
    ok: true,
    book: correctedBook,
    receipt: findReceipt(correctedBook, receipt.id)!,
    replacement,
  }
}

/* ---------- 回柜与挂失登记 ---------- */

export type CabinetRecord = {
  slipId: string
  itemId: string
  occurredAt: string
  recordedAt?: string
  note?: string
  id?: string
}

export type CabinetOutcome = { ok: true; book: ClaimBook; event: CabinetEvent } | { ok: false; error: string }

function recordEvent(book: ClaimBook, kind: CabinetEvent['kind'], input: CabinetRecord, now: string): CabinetOutcome {
  const slip = findSlip(book, input.slipId)
  if (!slip) return { ok: false, error: '领回单不存在。' }
  if (!findItem(slip, input.itemId)) return { ok: false, error: '这件织物不属于该领回单。' }
  const occurredAt = new Date(input.occurredAt)
  if (Number.isNaN(occurredAt.getTime())) return { ok: false, error: '请填写有效的发生时间。' }
  const recordedAt = input.recordedAt ?? now
  if (new Date(recordedAt).getTime() < occurredAt.getTime()) return { ok: false, error: '登记时间不能早于发生时间。' }
  const event: CabinetEvent = {
    id: input.id ?? crypto.randomUUID(),
    slipId: input.slipId,
    itemId: input.itemId,
    kind,
    occurredAt: occurredAt.toISOString(),
    recordedAt: new Date(recordedAt).toISOString(),
    note: (input.note ?? '').trim(),
  }
  return { ok: true, book: { ...book, events: [...book.events, event] }, event }
}

export function recordReturn(book: ClaimBook, input: CabinetRecord, now = new Date().toISOString()) {
  return recordEvent(book, 'return', input, now)
}

export function reportLoss(book: ClaimBook, input: CabinetRecord, now = new Date().toISOString()) {
  return recordEvent(book, 'loss', input, now)
}

/* ---------- 汇总视图 ---------- */

export type SlipView = {
  slip: ClaimSlip
  items: ClaimItemView[]
  returned: number
  issued: number
  lost: number
  pending: number
  canWhole: boolean
  wholeBlockers: string[]
  receipts: ClaimReceipt[]
}

export function slipView(book: ClaimBook, slip: ClaimSlip): SlipView {
  const items = itemViews(book, slip)
  const remaining = items.filter(view => view.state !== 'issued')
  const blockers = remaining.filter(view => !view.claimable)
  return {
    slip,
    items,
    returned: items.filter(view => view.state === 'inCabinet').length,
    issued: items.filter(view => view.state === 'issued').length,
    lost: items.filter(view => view.state === 'lost').length,
    pending: items.filter(view => view.state === 'pending').length,
    canWhole: Boolean(remaining.length) && !blockers.length,
    wholeBlockers: blockers.map(view => `${view.item.name}（${view.label}）`),
    receipts: book.receipts.filter(receipt => receipt.slipId === slip.id),
  }
}

export type LateReturnNotice = { event: CabinetEvent; itemName: string; slipCode: string; lossAt: string }

export function lateReturnNotices(book: ClaimBook): LateReturnNotice[] {
  return book.events
    .filter(event => event.kind === 'return')
    .flatMap(event => {
      const loss = book.events
        .filter(row => row.kind === 'loss' && row.slipId === event.slipId && row.itemId === event.itemId)
        .sort(byMoment)
        .at(-1)
      if (!loss || moment(event.occurredAt) > moment(loss.occurredAt) || moment(event.recordedAt) <= moment(loss.recordedAt)) return []
      const slip = findSlip(book, event.slipId)
      const item = slip && findItem(slip, event.itemId)
      if (!slip || !item) return []
      return [{ event, itemName: item.name, slipCode: slip.code, lossAt: loss.occurredAt }]
    })
}
