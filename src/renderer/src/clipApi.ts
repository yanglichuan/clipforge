import type { ClipApi, ClipItem } from '../../preload'

type Result = { ok: boolean; error?: string }

const fallbackItems: ClipItem[] = [
  {
    id: 'browser-preview',
    kind: 'text',
    preview: '浏览器预览模式：请在 Electron 窗口使用真实剪贴板监听',
    text:
      '当前页面运行在普通浏览器环境，没有 Electron preload 注入，因此不能后台读取系统剪贴板。\n\n运行 npm run dev 后会同时打开 Electron 窗口；真实的文本/图片历史采集、图片写回剪贴板都在 Electron 窗口中生效。',
    hash: 'text:browser-preview',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    useCount: 0,
    pinned: true
  }
]

function browserFallback(): ClipApi {
  return {
    list: async () => fallbackItems,
    copy: async (id: string): Promise<Result> => {
      const item = fallbackItems.find((entry) => entry.id === id)
      if (!item?.text) return { ok: false, error: '浏览器预览模式不支持复制该项' }

      try {
        await navigator.clipboard.writeText(item.text)
        return { ok: true }
      } catch {
        return { ok: false, error: '浏览器没有剪贴板写入权限，请在 Electron 窗口使用' }
      }
    },
    delete: async () => ({ ok: false, error: '浏览器预览模式不修改历史' }),
    togglePin: async () => ({ ok: false, error: '浏览器预览模式不修改历史' }),
    clear: async () => ({ ok: false, error: '浏览器预览模式不修改历史' }),
    showDataDir: async () => ({ ok: false, error: '数据目录只在 Electron 窗口可打开' }),
    notify: async () => undefined,
    onChanged: () => () => undefined
  }
}

export const isElectronRuntime = Boolean(window.clipApi)
export const clipApi: ClipApi = window.clipApi ?? browserFallback()
