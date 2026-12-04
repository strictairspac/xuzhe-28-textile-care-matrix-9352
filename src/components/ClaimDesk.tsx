import { useState } from 'react'
import type { ClaimBook, ClaimReceipt, ClaimSlip } from '../core/types'
import type { ClaimRequest } from '../domain/claims'
import { exportClaimReceipt } from '../core/exports'
import { rowTime } from '../core/workspace'
import { newClaimAttemptId, requestScope, slipView, type ClaimItemView, type SlipView } from '../domain/claims'
import { writeAttempt, readAttempt } from '../core/storage'
import { Button, StatusPill } from '../library'
import { workspace } from '../store'

/* ---------- 单件回柜登记 ---------- */

function localInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const toneFor = (state: ClaimItemView['state']) =>
  state === 'inCabinet' ? 'good' : state === 'pending' ? 'neutral' : 'warn'

function CabinetPanel({ slip, view, canEdit }: { slip: ClaimSlip; view: ClaimItemView; canEdit: boolean }) {
  const [kind, setKind] = useState<'return' | 'loss'>()
  const [occurredAt, setOccurredAt] = useState(() => localInput(new Date()))
  const [recordedAt, setRecordedAt] = useState(() => localInput(new Date()))
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function submit() {
    setError('')
    setMessage('')
    const input = { slipId: slip.id, itemId: view.item.id, occurredAt, recordedAt, note }
    const outcome = kind === 'return' ? workspace.recordReturn(input) : workspace.reportLoss(input)
    if (outcome) setError(outcome)
    else {
      setMessage(kind === 'return' ? '已登记回柜。' : '已登记挂失。')
      setKind(undefined)
      setNote('')
    }
  }

  return <div className="cabinet-card">
    <div className="cabinet-head"><strong>{view.item.name}</strong>
      <StatusPill tone={toneFor(view.state)}>{view.label}</StatusPill></div>
    <p className="cabinet-meta">{view.item.route} · {view.item.note || '无备注'}</p>
    {view.validReturn && <p className="cabinet-meta">回柜时间：{rowTime(view.validReturn.occurredAt)}</p>}
    {view.loss && <p className="cabinet-meta">挂失时间：{rowTime(view.loss.occurredAt)}</p>}
    {view.activeReceipt && <p className="cabinet-meta">签条 {view.activeReceipt.code} 已取走。</p>}
    {view.correctedReceipt && <p className="cabinet-meta">签条 {view.correctedReceipt.code} 已更正：{view.correctedReceipt.correctionNote}</p>}
    {view.lateReturns.map(event => <p className="cabinet-late" key={event.id}>
      晚到回柜：{rowTime(event.recordedAt)} 登记，事由为报失前的 {rowTime(event.occurredAt)}。挂失照旧。</p>)}
    {!view.claimable && view.state !== 'issued' && <p className="cabinet-meta">{view.reason}</p>}
    {canEdit && <>
      {!kind ? <div className="actions action-row">
        {view.state !== 'issued' && <Button onClick={() => { setKind('return'); setMessage(''); setError('') }}>登记回柜</Button>}
        {view.state !== 'issued' && <Button onClick={() => { setKind('loss'); setMessage(''); setError('') }}>登记挂失</Button>}
      </div> : <div className="cabinet-form">
        <div className="form-grid compact">
          <label className="field"><span>发生时间</span><input type="datetime-local" value={occurredAt} onChange={event => setOccurredAt(event.target.value)} /></label>
          <label className="field"><span>登记时间</span><input type="datetime-local" value={recordedAt} onChange={event => setRecordedAt(event.target.value)} /></label>
        </div>
        <label className="field"><span>备注</span><input value={note} onChange={event => setNote(event.target.value)} placeholder={kind === 'return' ? '回柜来源或交接说明' : '挂失原因'} /></label>
        <div className="actions action-row">
          <Button primary onClick={submit}>{kind === 'return' ? '确认回柜' : '确认挂失'}</Button>
          <Button onClick={() => setKind(undefined)}>取消</Button>
        </div>
      </div>}
    </>}
    {message && <p className="feedback" style={{ color: 'var(--good)' }}>{message}</p>}
    {error && <p className="feedback" role="alert">{error}</p>}
  </div>
}

/* ---------- 签领 ---------- */

function attemptFor(request: Omit<ClaimRequest, 'attemptId'>) {
  const signature = requestScope(request)
  const saved = readAttempt(signature)
  if (saved) return saved
  const created = newClaimAttemptId()
  writeAttempt(signature, created)
  return created
}

function ReceiptCard({ slip, receipt, canEdit }: { slip: ClaimSlip; receipt: ClaimReceipt; canEdit: boolean }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [correcting, setCorrecting] = useState(false)
  const [keep, setKeep] = useState<string[]>([])
  const active = receipt.status === 'issued'
  return <div className="receipt-card">
    <div className="receipt-head">
      <strong>{receipt.code}</strong>
      <StatusPill tone={active ? 'good' : 'warn'}>{active ? '已签领' : '已更正'}</StatusPill>
    </div>
    <ul className="receipt-lines">{receipt.lines.map(line => <li key={line.itemId}>{line.name}<small>{line.route}</small></li>)}</ul>
    <small>{rowTime(receipt.at)}{receipt.mode === 'whole' ? ' · 整单签领' : ' · 分次签领'}</small>
    {receipt.status === 'corrected' && <p className="cabinet-meta">更正于 {rowTime(receipt.correctionAt ?? receipt.at)}：{receipt.correctionNote}</p>}
    {active && canEdit && (correcting
      ? <div className="cabinet-form">
        <p className="cabinet-meta">选留更正后仍应领的件；未选的件作废，需实物退柜后才能再领。</p>
        {receipt.lines.map(line => <label className="check-line" key={line.itemId}>
          <input type="checkbox" checked={keep.includes(line.itemId)}
            onChange={() => setKeep(keep.includes(line.itemId) ? keep.filter(id => id !== line.itemId) : [...keep, line.itemId])} />
          {line.name}
        </label>)}
        <label className="field"><span>更正说明</span><input value={note} onChange={event => setNote(event.target.value)} /></label>
        <div className="actions action-row">
          <Button primary onClick={() => {
            if (!note.trim()) return setError('请填写更正说明。')
            const outcome = workspace.correctClaim({ receiptId: receipt.id, note, itemIds: keep })
            if (outcome) setError(outcome); else setCorrecting(false)
          }}>确认更正</Button>
          <Button onClick={() => { setCorrecting(false); setError('') }}>取消</Button>
        </div>
        {error && <p className="feedback" role="alert">{error}</p>}
      </div>
      : <div className="actions action-row">
        <Button onClick={() => setCorrecting(true)}>更正签领</Button>
        <Button onClick={() => exportClaimReceipt(slip, receipt)}>导出签条</Button>
      </div>)}
    {!active && <div className="actions action-row"><Button onClick={() => exportClaimReceipt(slip, receipt)}>导出更正记录</Button></div>}
  </div>
}

function SignPanel({ slip, view, canEdit }: { slip: ClaimSlip; view: SlipView; canEdit: boolean }) {
  const [selected, setSelected] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const claimableViews = view.items.filter(item => item.claimable)
  const remaining = view.items.filter(item => item.state !== 'issued')

  function submit(mode: 'whole' | 'partial') {
    setMessage('')
    setError('')
    const itemIds = mode === 'partial' ? selected.slice().sort() : undefined
    if (mode === 'partial' && !itemIds?.length) return setError('请选择已回柜的件。')
    const request = { slipId: slip.id, mode, itemIds }
    const attemptId = attemptFor(request)
    const retry = workspace.state().claims.attempts.some(row => row.id === attemptId)
    const outcome = workspace.signClaim({ ...request, attemptId })
    if (outcome) return setError(outcome)
    setSelected([])
    // 同一请求标识再次提交视为中断后重试：沿用原签条，不重复扣件。
    setMessage(retry ? '已沿用原签条，未重复扣件。' : '已签发签条，可导出留存。')
  }

  return <div className="panel">
    <h2>按件登记签领</h2>
    {view.canWhole
      ? <p>整单已全部回柜，可整单签领；也可仅领已回柜的件。</p>
      : <p>{remaining.length ? `整单尚不可签领：${view.wholeBlockers.join('、')}。` : '整单已全部签领。'}整单缺件时一件也不交，其他领回单照常签领。</p>}
    <ul className="claim-list">{view.items.map(item => <li key={item.item.id}>
      <label className="check-line">
        <input type="checkbox" disabled={!canEdit || !item.claimable} checked={selected.includes(item.item.id)}
          onChange={() => setSelected(selected.includes(item.item.id) ? selected.filter(id => id !== item.item.id) : [...selected, item.item.id])} />
        <span>{item.item.name}</span><small>{item.item.route}</small>
      </label>
      <StatusPill tone={toneFor(item.state)}>{item.label}</StatusPill>
    </li>)}
    </ul>
    {canEdit ? <div className="actions action-row">
      <Button primary disabled={!view.canWhole} onClick={() => submit('whole')}>整单签领</Button>
      <Button disabled={!selected.length || claimableViews.length === 0} onClick={() => submit('partial')}>领取所选已回柜件</Button>
    </div> : <p>请切换到复核员签领。</p>}
    {message && <p className="feedback">{message}</p>}
    {error && <p className="feedback" role="alert">{error}</p>}
  </div>
}

/* ---------- 主面板 ---------- */

export default function ClaimDesk({ book, role }: { book: ClaimBook; role: 'operator' | 'reviewer' | 'reader' }) {
  const [slipId, setSlipId] = useState(book.slips[0]?.id ?? '')
  const slip = book.slips.find(row => row.id === slipId) ?? book.slips[0]
  if (!slip) return <section className="empty">暂无领回单。</section>
  const view = slipView(book, slip)
  const canEdit = role !== 'reader'
  return <div className="claim-desk">
    <section className="panel"><h2>领回单</h2>
      <div className="slip-list">{book.slips.map(row => {
        const rowView = slipView(book, row)
        return <button key={row.id} className="run-choice" aria-pressed={row.id === slip.id} onClick={() => setSlipId(row.id)}>
          <strong>{row.code} · {row.customer}</strong>
          <small>{row.items.length} 件 · 已回柜 {rowView.returned} · 已签领 {rowView.issued}{rowView.lost ? ` · 挂失 ${rowView.lost}` : ''}</small>
        </button>
      })}</div>
    </section>
    <section className="panel">
      <div className="actions"><h2>{slip.code}</h2>
        <StatusPill tone={view.canWhole ? 'good' : 'neutral'}>{view.canWhole ? '可整单签领' : '待回柜/待核实'}</StatusPill></div>
      <p>{slip.customer} · 登记于 {rowTime(slip.at)}</p>
      <div className="cabinet-grid">{view.items.map(item => <CabinetPanel key={item.item.id} slip={slip} view={item} canEdit={canEdit} />)}</div>
    </section>
    <SignPanel slip={slip} view={view} canEdit={role === 'reviewer'} />
    {view.receipts.length > 0 && <section className="panel"><h2>签条记录</h2>
      <div className="receipt-list">{view.receipts.slice().reverse().map(receipt =>
        <ReceiptCard key={receipt.id} slip={slip} receipt={receipt} canEdit={role === 'reviewer'} />)}</div>
    </section>}
    {role !== 'reviewer' && <p className="cabinet-meta">更正签领需复核员操作。</p>}
  </div>
}
