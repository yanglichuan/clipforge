import { app, BrowserWindow, clipboard, ipcMain, nativeImage, Notification, shell } from 'electron'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { join } from 'node:path'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

type ClipKind = 'text' | 'image'

interface ClipItem {
  id: string
  kind: ClipKind
  preview: string
  text?: string
  imagePath?: string
  width?: number
  height?: number
  hash: string
  createdAt: number
  updatedAt: number
  useCount: number
  pinned: boolean
}

const MAX_ITEMS = 300
const POLL_INTERVAL_MS = 900

let mainWindow: BrowserWindow | null = null
let items: ClipItem[] = []
let lastHash = ''
let isRestoringClipboard = false
let pollTimer: NodeJS.Timeout | null = null

function dataDir(): string {
  return join(app.getPath('userData'), 'history')
}

function imageDir(): string {
  return join(dataDir(), 'images')
}

function dbFile(): string {
  return join(dataDir(), 'clipboard-history.json')
}

function toFileUrl(path: string): string {
  return pathToFileURL(path).toString()
}

function sha256(buffer: Buffer | string): string {
  return createHash('sha256').update(buffer).digest('hex')
}

async function ensureStore(): Promise<void> {
  await mkdir(imageDir(), { recursive: true })
}

async function loadHistory(): Promise<void> {
  await ensureStore()
  if (!existsSync(dbFile())) {
    items = []
    return
  }

  try {
    const raw = await readFile(dbFile(), 'utf8')
    const parsed = JSON.parse(raw) as ClipItem[]
    items = Array.isArray(parsed) ? parsed.filter((item) => item.id && item.hash && item.kind) : []
  } catch {
    items = []
  }
}

async function saveHistory(): Promise<void> {
  await ensureStore()
  await writeFile(dbFile(), JSON.stringify(items, null, 2), 'utf8')
}

function publicItem(item: ClipItem): ClipItem & { imageUrl?: string } {
  return {
    ...item,
    imageUrl: item.imagePath ? toFileUrl(item.imagePath) : undefined
  }
}

function broadcastHistory(): void {
  mainWindow?.webContents.send('history:changed', items.map(publicItem))
}

function normalizeText(text: string): string {
  return text.replace(/\r\n/g, '\n').trim()
}

function shortPreview(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim()
  return oneLine.length > 140 ? `${oneLine.slice(0, 140)}...` : oneLine
}

async function addOrPromote(item: ClipItem): Promise<void> {
  const existing = items.find((old) => old.hash === item.hash)
  const now = Date.now()

  if (existing) {
    existing.updatedAt = now
    existing.useCount += 1
    lastHash = existing.hash
  } else {
    items.unshift(item)
    lastHash = item.hash
  }

  const pinned = items.filter((entry) => entry.pinned)
  const unpinned = items
    .filter((entry) => !entry.pinned)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, Math.max(0, MAX_ITEMS - pinned.length))

  items = [...pinned.sort((a, b) => b.updatedAt - a.updatedAt), ...unpinned]
  await saveHistory()
  broadcastHistory()
}

async function captureClipboard(): Promise<void> {
  if (isRestoringClipboard) return

  const image = clipboard.readImage()
  if (!image.isEmpty()) {
    const png = image.toPNG()
    if (png.length > 0) {
      const hash = `image:${sha256(png)}`
      if (hash === lastHash) return

      const id = randomUUID()
      const imagePath = join(imageDir(), `${id}.png`)
      await writeFile(imagePath, png)
      const size = image.getSize()

      await addOrPromote({
        id,
        kind: 'image',
        preview: `图片 ${size.width} x ${size.height}`,
        imagePath,
        width: size.width,
        height: size.height,
        hash,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        useCount: 1,
        pinned: false
      })
      return
    }
  }

  const text = normalizeText(clipboard.readText())
  if (!text) return

  const hash = `text:${sha256(text)}`
  if (hash === lastHash) return

  await addOrPromote({
    id: randomUUID(),
    kind: 'text',
    preview: shortPreview(text),
    text,
    hash,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    useCount: 1,
    pinned: false
  })
}

function startPolling(): void {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = setInterval(() => {
    captureClipboard().catch((error) => console.error('[clipboard poll]', error))
  }, POLL_INTERVAL_MS)
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 900,
    minHeight: 620,
    title: 'ClipForge',
    backgroundColor: '#101414',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.local.clipforge')
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))

  await loadHistory()
  createWindow()
  startPolling()

  ipcMain.handle('history:list', () => items.map(publicItem))

  ipcMain.handle('history:copy', async (_, id: string) => {
    const item = items.find((entry) => entry.id === id)
    if (!item) return { ok: false, error: 'Item not found' }

    isRestoringClipboard = true
    try {
      if (item.kind === 'text') {
        clipboard.writeText(item.text ?? '')
      } else if (item.imagePath && existsSync(item.imagePath)) {
        clipboard.writeImage(nativeImage.createFromPath(item.imagePath))
      }
      item.useCount += 1
      item.updatedAt = Date.now()
      lastHash = item.hash
      await saveHistory()
      broadcastHistory()
      setTimeout(() => {
        isRestoringClipboard = false
      }, 600)
      return { ok: true }
    } catch (error) {
      isRestoringClipboard = false
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle('history:delete', async (_, id: string) => {
    const item = items.find((entry) => entry.id === id)
    items = items.filter((entry) => entry.id !== id)
    if (item?.imagePath) await rm(item.imagePath, { force: true })
    await saveHistory()
    broadcastHistory()
    return { ok: true }
  })

  ipcMain.handle('history:togglePin', async (_, id: string) => {
    const item = items.find((entry) => entry.id === id)
    if (!item) return { ok: false, error: 'Item not found' }
    item.pinned = !item.pinned
    item.updatedAt = Date.now()
    await saveHistory()
    broadcastHistory()
    return { ok: true }
  })

  ipcMain.handle('history:clear', async () => {
    const imagePaths = items.map((item) => item.imagePath).filter(Boolean) as string[]
    await Promise.all(imagePaths.map((path) => rm(path, { force: true })))
    items = []
    lastHash = ''
    await saveHistory()
    broadcastHistory()
    return { ok: true }
  })

  ipcMain.handle('app:showDataDir', async () => {
    await shell.openPath(dataDir())
    return { ok: true }
  })

  ipcMain.handle('app:notify', (_, message: string) => {
    if (Notification.isSupported()) {
      new Notification({ title: 'ClipForge', body: message }).show()
    }
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (pollTimer) clearInterval(pollTimer)
  if (process.platform !== 'darwin') app.quit()
})
