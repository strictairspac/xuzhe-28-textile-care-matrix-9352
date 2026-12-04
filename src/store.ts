import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { workspace } from './core/state'

const store = createStore(() => ({ state: workspace.state() }))
workspace.subscribe(() => store.setState({ state: workspace.state() }))

// 同一站点的两个窗口共用浏览器存储：另一个窗口提交后，本窗口重新读入最新状态。
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key?.startsWith('xuzhe-28-textile-care-matrix:')) workspace.refresh()
  })
}

export function useWorkspace() {
  return useStore(store).state
}

export { workspace }
