/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Cloudflare Workers 프록시 주소 (예: https://youth-startup-proxy.example.workers.dev) */
  readonly VITE_PROXY_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
