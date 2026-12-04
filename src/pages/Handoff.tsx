import { useState } from 'react'
import { Link } from 'react-router-dom'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import ClaimDesk from '../components/ClaimDesk'
import ResultPanel from '../components/ResultPanel'
import SectionHead from '../components/SectionHead'

function RunHandoff() {
  const { runs, role, handoffs } = useWorkspace()
  const [selected, setSelected] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const run = runs.find(row => row.id === selected) ?? runs[0]
  const signed = handoffs.find(handoff => handoff.runId === run?.id)
  return <>
    <section className="panel"><h2>演算历史</h2><div className="run-list">{runs.map(row => <button key={row.id}
      className="run-choice" aria-pressed={run.id === row.id} onClick={() => { setSelected(row.id); setNote(''); setError('') }}>
      <strong>{row.scenario}</strong><small>{rowTime(row.at)} · {row.inputs.length} 条输入</small>
    </button>)}</div></section>
    <section className="panel">
      <div className="actions"><h2>交接凭证</h2><StatusPill tone={signed ? 'good' : 'neutral'}>{signed ? '已签发' : '待签发'}</StatusPill></div>
      <small>按批洗护的分批单随演算结果签发，与按件领回的凭证分别留存。</small>
      {signed ? <p className="signed-note">{signed.note}<br /><small>{rowTime(signed.at)}</small></p> :
        <label className="field"><span>交接说明</span><textarea rows={3} disabled={role !== 'reviewer'} value={note} onChange={event => setNote(event.target.value)} /></label>}
      <div className="actions action-row">
        {!signed && <Button primary disabled={role !== 'reviewer'} onClick={() => setError(workspace.sign(run.id, note))}>{meta.handoff}</Button>}
        <Button onClick={() => exportHandoff(run, signed)} disabled={!signed || role === 'reader'}>导出凭证</Button>
      </div>
      {error && <p className="feedback" role="alert">{error}</p>}
      {!signed && role !== 'reviewer' && <p>请切换到复核员签发。</p>}
    </section>
  </>
}

export default function Handoff() {
  const { runs, role, claims } = useWorkspace()
  const [tab, setTab] = useState<'claim' | 'run'>('claim')
  const run = runs[0]
  return <main>
    <SectionHead title={meta.modules[3]} hint="按件登记回柜并签领领回单；分批洗护单沿用演算签发。" />
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={tab === 'claim'} className={tab === 'claim' ? 'tab active' : 'tab'} onClick={() => setTab('claim')}>领回单按件签领</button>
      <button role="tab" aria-selected={tab === 'run'} className={tab === 'run' ? 'tab active' : 'tab'} onClick={() => setTab('run')}>分批洗护单</button>
    </div>
    {tab === 'claim'
      ? <ClaimDesk book={claims} role={role} />
      : <div className="work-grid">
        <div className="result-stack"><RunHandoff /></div>
        {run ? <ResultPanel result={run.result} /> : <section className="empty">暂无结果。<Link className="app-link" to="/workbench">前往{meta.modules[2]}</Link></section>}
      </div>}
  </main>
}
