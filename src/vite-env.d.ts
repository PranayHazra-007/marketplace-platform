/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string;
  readonly VITE_APP_MODE?: string;
  readonly VITE_ENABLE_MOCK_API?: string;
  readonly VITE_SUPER_ADMIN_EMAIL?: string;
  readonly VITE_SUPER_ADMIN_PASSWORD?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_CATEGORY_MAX_DEPTH?: string;
}
