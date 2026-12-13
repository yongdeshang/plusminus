import { Activity, useEffect, useRef, useState, type CSSProperties } from 'react'
import { BookOpen, Check, HardDrive, PenLine, Settings as SettingsIcon, X } from 'lucide-react'
import { BrandMark } from './components/Brand'
import { brandColors, brandFile, defaultBrand } from './brand/icons'
import { readLedger, subscribeLedger, deleteEntry } from './database'
import type { Entry, LedgerData, Theme } from './types'
import { formatAmount } from './utils/ledger'
import QuickEntry from './pages/QuickEntry'
import Entries from './pages/Entries'
import Ledger from './pages/Ledger'
import Settings from './pages/Settings'
import UpdateNotice from './components/UpdateNotice'
import BackupReminder from './components/BackupReminder'
import { requestProtectionOnce } from './utils/storage'
import './App.css'

type Page = 'home' | 'entries' | 'ledger' | 'settings' | 'projects'
const readPage = (): Page => {
  const route = location.hash.slice(1).split('?')[0]
  return route === 'entries' || route === 'ledger' || route === 'settings' || route === 'projects' ? route : 'home'
}

function useAppearance(theme: Theme) {
  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || theme === 'system' && system.matches
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#171817' : '#f7f7f4')
    }
    apply()
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [theme])
}

export default function App() {
  const [page, setPage] = useState<Page>(readPage)
  const [data, setData] = useState<LedgerData | null>(null)
  const [failure, setFailure] = useState(false)
  const [toast, setToast] = useState<{ text: string; entry?: Entry } | null>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const undoing = useRef(false)
  const brand = data?.appearance?.brand ?? defaultBrand
  useEffect(() => {
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = import.meta.env.BASE_URL + brandFile(brand)
  }, [brand])
  useAppearance(data?.preferences.theme ?? 'system')
  useEffect(() => {
    let active = true
    let sequence = 0
    const refresh = async () => {
      const attempt = ++sequence
      try {
        const snapshot = await readLedger()
        if (active && attempt === sequence) { setData(snapshot); setFailure(false) }
      } catch {
        if (active && attempt === sequence) setFailure(true)
      }
    }
    const unsubscribe = subscribeLedger(refresh)
    void refresh()
    return () => { active = false; unsubscribe() }
  }, [])
  useEffect(() => {
    const viewport = window.visualViewport
    const resize = () => {
      if (!viewport || viewport.scale !== 1) return
      document.documentElement.style.setProperty('--visual-height', viewport.height + 'px')
      const field = document.activeElement
      if (field?.matches('input, textarea') && !field.closest('dialog')) {
        requestAnimationFrame(() => field.scrollIntoView({block:'nearest'}))
      }
    }
    resize()
    viewport?.addEventListener('resize', resize)
    return () => viewport?.removeEventListener('resize', resize)
  }, [])
  useEffect(() => {
    const sync = () => {
      const next = readPage()
      setPage(next)
      const top = next === 'ledger' ? history.state?.ledgerScroll ?? 0 : 0
      requestAnimationFrame(() => { scrollArea.current?.scrollTo(0, top); window.scrollTo(0, top) })
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), toast.entry ? 7000 : 4000)
    return () => clearTimeout(id)
  }, [toast])
  function navigate(next: Page) {
    setPage(next)
    const hash = next === 'home' ? '#home' : '#' + next
    if (location.hash !== hash) {
      if (next === 'entries') history.pushState({ fromQuickEntry: true }, '', hash)
      else if (next === 'settings') history.pushState({ fromPage: page }, '', hash)
      else location.hash = hash
    }
    scrollArea.current?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }
  function returnFromEntries() {
    if (history.state?.fromQuickEntry) history.back()
    else {
      history.replaceState(null, '', '#home')
      navigate('home')
    }
  }
  async function undo(entry: Entry) {
    if (undoing.current) return
    undoing.current = true
    try {
      await deleteEntry(entry.id, entry.updatedAt)
      setToast({text:'已撤销这笔记录'})
    } catch (error) {
      setToast({ text: error instanceof Error ? error.message : '未能撤销，请在账本中查看。' })
    } finally { undoing.current = false }
  }
  function saved(entry: Entry) {
    requestProtectionOnce()
    setToast({text: '已记' + (entry.amountCents > 0 ? '收入' : '支出') + ' ¥' + formatAmount(Math.abs(entry.amountCents)), entry})
  }
  return (
    <div className="app-shell" data-page={page} style={{
      '--brand': brandColors[brand].base, '--brand-ink': brandColors[brand].ink,
    } as CSSProperties}>
      <header className="masthead"><div className="masthead-inner content-width">
        <button className="brand-home" onClick={() => navigate('home')} aria-label="加减首页"><BrandMark color={brand} /><span className="brand-cn">加减</span><span className="brand-en">PlusMinus</span></button>
        <nav className="main-nav" aria-label="主导航">
          <button aria-current={page === 'home' ? 'page' : undefined} onClick={() => navigate('home')}><PenLine size={16} />记账</button>
          <button aria-current={page === 'ledger' ? 'page' : undefined} onClick={() => navigate('ledger')}><BookOpen size={16} />账本</button>
        </nav>
        <div className="header-tools"><span className="local-indicator"><i />本地存储</span><span className="header-rule" /><button className="icon-btn settings-toggle" title="设置" aria-label="设置" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => navigate('settings')}><SettingsIcon size={19} /></button></div>
      </div></header>
      <div className="page-scroll" ref={scrollArea}>
      {data && <BackupReminder data={data} />}
      {failure ? <main className="load-state"><HardDrive /><h1>暂时无法读取本地账本</h1><p>请检查浏览器是否允许此网站使用本地存储。</p><button className="btn" onClick={() => location.reload()}>重新加载</button></main>
        : !data ? <main className="load-state" role="status">正在打开账本…</main>
        : page === 'ledger' || (page === 'entries' && location.hash.startsWith('#entries?')) ? <>
          <Activity mode={page === 'ledger' ? 'visible' : 'hidden'}>
            <main className="inner-page content-width"><Ledger data={data} /></main>
          </Activity>
          {page === 'entries' && <Entries key={location.hash} data={data} onBack={() => history.state?.fromLedger ? history.back() : navigate('ledger')} notify={text => setToast({text})} />}
        </>
        : page === 'home' || page === 'entries' ? <>
          <Activity mode={page === 'home' ? 'visible' : 'hidden'}>
            <QuickEntry data={data} onSaved={saved} onError={text => setToast({text})} onAllEntries={() => navigate('entries')} />
          </Activity>
          {page === 'entries' && <Entries data={data} onBack={returnFromEntries} notify={text => setToast({text})} />}
        </>
        : <div className="inner-page content-width"><Settings key={page} initialPage={page === 'projects' ? 'projects' : 'main'} data={data} onBack={() => history.state?.fromPage ? history.back() : navigate('home')} /></div>}
      </div>
      <UpdateNotice />
      {toast && <div className="toast" role="status"><Check size={17} /><span>{toast.text}</span>{toast.entry && <button onClick={() => void undo(toast.entry!)}>撤销</button>}
        <button className="toast-close" aria-label="关闭提示" onClick={() => setToast(null)}><X size={15} /></button></div>}
    </div>
  )
}
