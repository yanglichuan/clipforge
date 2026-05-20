/// <reference types="vite/client" />

import type { ClipApi } from '../../preload'

declare global {
  interface Window {
    clipApi: ClipApi
  }
}
