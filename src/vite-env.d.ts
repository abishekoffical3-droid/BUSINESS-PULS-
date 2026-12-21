/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_PRODUCT_NAME?: string
  readonly VITE_META_APP_ID?: string
  readonly VITE_META_EMBEDDED_SIGNUP_CONFIG_ID?: string
  readonly VITE_META_GRAPH_API_VERSION?: string
  readonly VITE_BRAND_NAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
