import {
  Clipboard,
  Copy,
  Eraser,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Pin,
  PinOff,
  Search,
  Trash2
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ClipItem } from '../../preload'
import { clipApi, isElectronRuntime } from './clipApi'

type Filter = 'all' | 'text' | 'image'

const formatter = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit'
})

function timeLabel(timestamp: number): string {
  return formatter.format(new Date(timestamp))
}

function bytesOfText(text = ''): string {
  const bytes = new Blob([text]).size
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

function matches(item: ClipItem, filter: Filter, query: string): boolean {
  if (filter !== 'all' && item.kind !== filter) return false
  const q = query.trim().toLowerCase()
  if (!q) return true
  return `${item.preview} ${item.text ?? ''}`.toLowerCase().includes(q)
}

export function App(): JSX.Element {
  const [items, setItems] = useState<ClipItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [toast, setToast] = useState('')

  useEffect(() => {
    clipApi.list().then((history) => {
      setItems(history)
      setSelectedId((current) => current ?? history[0]?.id ?? null)
    })

    return clipApi.onChanged((history) => {
      setItems(history)
      setSelectedId((current) => {
        if (current && history.some((item) => item.id === current)) return current
        return history[0]?.id ?? null
      })
    })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 1800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const filteredItems = useMemo(
    () => items.filter((item) => matches(item, filter, query)),
    [filter, items, query]
  )

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? filteredItems[0] ?? null,
    [filteredItems, items, selectedId]
  )

  const stats = useMemo(() => {
    const imageCount = items.filter((item) => item.kind === 'image').length
    return {
      all: items.length,
      text: items.length - imageCount,
      image: imageCount,
      pinned: items.filter((item) => item.pinned).length
    }
  }, [items])

  async function copyItem(item: ClipItem): Promise<void> {
    const result = await clipApi.copy(item.id)
    setToast(result.ok ? '已复制到系统剪贴板' : result.error ?? '复制失败')
  }

  async function deleteItem(item: ClipItem): Promise<void> {
    const result = await clipApi.delete(item.id)
    setToast(result.ok ? '已删除' : result.error ?? '删除失败')
  }

  async function togglePin(item: ClipItem): Promise<void> {
    const result = await clipApi.togglePin(item.id)
    setToast(result.ok ? (item.pinned ? '已取消置顶' : '已置顶') : result.error ?? '操作失败')
  }

  async function clearHistory(): Promise<void> {
    if (!window.confirm('确定清空全部剪贴板历史？图片缓存也会删除。')) return
    const result = await clipApi.clear()
    setToast(result.ok ? '历史已清空' : result.error ?? '清空失败')
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Clipboard size={22} />
          </div>
          <div>
            <h1>ClipForge</h1>
            <p>本地剪贴板历史</p>
          </div>
        </div>

        <div className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索文本、链接、片段"
          />
        </div>

        <div className="filters" role="tablist" aria-label="历史类型过滤">
          {(['all', 'text', 'image'] as const).map((name) => (
            <button
              key={name}
              className={filter === name ? 'active' : ''}
              onClick={() => setFilter(name)}
            >
              {name === 'all' ? '全部' : name === 'text' ? '文本' : '图片'}
            </button>
          ))}
        </div>

        <div className="stats">
          <div>
            <strong>{stats.all}</strong>
            <span>总记录</span>
          </div>
          <div>
            <strong>{stats.image}</strong>
            <span>图片</span>
          </div>
          <div>
            <strong>{stats.pinned}</strong>
            <span>置顶</span>
          </div>
        </div>

        {!isElectronRuntime ? (
          <div className="runtime-warning">
            当前是浏览器预览，真实后台监听和图片剪贴板写回请使用 Electron 窗口。
          </div>
        ) : null}

        <section className="history-list" aria-label="剪贴板历史列表">
          {filteredItems.length === 0 ? (
            <div className="empty">
              <Clipboard size={28} />
              <strong>还没有匹配记录</strong>
              <span>复制文本或图片后会自动出现在这里。</span>
            </div>
          ) : (
            filteredItems.map((item) => (
              <button
                key={item.id}
                className={`clip-row ${selected?.id === item.id ? 'selected' : ''}`}
                onClick={() => {
                  setSelectedId(item.id)
                  void copyItem(item)
                }}
              >
                <span className={`kind ${item.kind}`}>
                  {item.kind === 'image' ? <ImageIcon size={16} /> : <FileText size={16} />}
                </span>
                <span className="clip-row-main">
                  <span className="clip-row-title">
                    {item.pinned && <Pin size={13} />}
                    {item.preview}
                  </span>
                  <span className="clip-row-meta">
                    {timeLabel(item.updatedAt)} · {item.kind === 'image' ? `${item.width}x${item.height}` : bytesOfText(item.text)}
                  </span>
                </span>
              </button>
            ))
          )}
        </section>

        <div className="sidebar-actions">
          <button onClick={() => clipApi.showDataDir()} title="打开历史文件目录">
            <ExternalLink size={16} />
            数据目录
          </button>
          <button onClick={clearHistory} title="清空历史">
            <Eraser size={16} />
            清空
          </button>
        </div>
      </aside>

      <section className="detail">
        {selected ? (
          <>
            <header className="detail-header">
              <div>
                <span className={`type-chip ${selected.kind}`}>
                  {selected.kind === 'image' ? <ImageIcon size={15} /> : <FileText size={15} />}
                  {selected.kind === 'image' ? '图片记录' : '文本记录'}
                </span>
                <h2>{selected.preview}</h2>
                <p>
                  创建 {timeLabel(selected.createdAt)} · 最近访问 {timeLabel(selected.updatedAt)} · 使用 {selected.useCount} 次
                </p>
              </div>

              <div className="detail-actions">
                <button className="primary" onClick={() => copyItem(selected)}>
                  <Copy size={17} />
                  复制
                </button>
                <button onClick={() => togglePin(selected)}>
                  {selected.pinned ? <PinOff size={17} /> : <Pin size={17} />}
                  {selected.pinned ? '取消置顶' : '置顶'}
                </button>
                <button className="danger" onClick={() => deleteItem(selected)}>
                  <Trash2 size={17} />
                  删除
                </button>
              </div>
            </header>

            <div className="preview-panel">
              {selected.kind === 'image' ? (
                <div className="image-preview">
                  {selected.imageUrl ? <img src={selected.imageUrl} alt="Clipboard item preview" /> : null}
                </div>
              ) : (
                <pre>{selected.text}</pre>
              )}
            </div>
          </>
        ) : (
          <div className="empty-detail">
            <Clipboard size={42} />
            <h2>等待剪贴板内容</h2>
            <p>复制一段文本、链接或图片，应用会自动采集并列入历史。</p>
          </div>
        )}
      </section>

      {toast ? <div className="toast">{toast}</div> : null}
    </main>
  )
}
