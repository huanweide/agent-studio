// agent工作室 · 单一真相源清单（UI 静态资源与 MCP 工具名）
// 改前端资产或增删 MCP 工具时只改这里；server.mjs / check-connection.mjs / lint.mjs 自动共用。

export const UI_ASSETS = [
  'index.html',
  'styles.css',
  'studio-v2.css',
  'i18n.js',
  'render-md.js',
  'assistant.js',
  'preview-gestures.js',
  'report-renderer.js',
  'library-ui.js',
  'cmd-palette.js',
  'app.js',
];

export const UI_STATIC_FILES = UI_ASSETS.filter((f) => f !== 'index.html');

export const MCP_TOOL_NAMES = [
  'studio_team',
  'studio_projects',
  'studio_templates',
  'studio_capabilities',
  'studio_create_project',
  'studio_upload',
  'studio_state',
  'studio_ui',
  'studio_invoke',
  'studio_batch',
  'studio_report',
  'studio_library',
  'studio_feedback',
  'studio_brief',
  'studio_open',
  'studio_export',
  'studio_board',
];
