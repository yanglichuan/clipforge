import { contextBridge, ipcRenderer } from 'electron'

export interface ClipItem {
  id: string
  kind: 'text' | 'image'
  preview: string
  text?: string
  imagePath?: string
  imageUrl?: string
  width?: number
  height?: number
  hash: string
  createdAt: number
  updatedAt: number
  useCount: number
  pinned: boolean
}

export interface ClipApi {
  list: () => Promise<ClipItem[]>
  copy: (id: string) => Promise<{ ok: boolean; error?: string }>
  delete: (id: string) => Promise<{ ok: boolean; error?: string }>
  togglePin: (id: string) => Promise<{ ok: boolean; error?: string }>
  clear: () => Promise<{ ok: boolean; error?: string }>
  showDataDir: () => Promise<{ ok: boolean; error?: string }>
  notify: (message: string) => Promise<void>
  onChanged: (callback: (items: ClipItem[]) => void) => () => void
}

const api: ClipApi = {
  list: () => ipcRenderer.invoke('history:list'),
  copy: (id) => ipcRenderer.invoke('history:copy', id),
  delete: (id) => ipcRenderer.invoke('history:delete', id),
  togglePin: (id) => ipcRenderer.invoke('history:togglePin', id),
  clear: () => ipcRenderer.invoke('history:clear'),
  showDataDir: () => ipcRenderer.invoke('app:showDataDir'),
  notify: (message) => ipcRenderer.invoke('app:notify', message),
  onChanged: (callback) => {
    const listener = (_: Electron.IpcRendererEvent, items: ClipItem[]) => callback(items)
    ipcRenderer.on('history:changed', listener)
    return () => ipcRenderer.off('history:changed', listener)
  }
}

contextBridge.exposeInMainWorld('clipApi', api)
