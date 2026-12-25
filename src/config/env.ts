const vars = import.meta.env;
const mode = vars.VITE_APP_MODE || vars.MODE;

export const env = {
  appName: vars.VITE_APP_NAME || 'Commerce Admin',
  workspaceLabel: mode.charAt(0).toUpperCase() + mode.slice(1) + ' workspace',
  mockApi: import.meta.env.DEV && vars.VITE_ENABLE_MOCK_API === 'true',
  apiBaseUrl: (vars.VITE_API_BASE_URL || '/api').replace(/\/+$/, ''),
};
