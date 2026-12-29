/* agent-studio · Built-in EN / 中文 i18n switcher (zero-dep, URL ?lang=en or localStorage) */
(function () {
  const qsLang = new URLSearchParams(location.search).get('lang');
  const saved = (() => { try { return localStorage.getItem('studio.lang'); } catch { return null; } })();
  let lang = (qsLang === 'en' || qsLang === 'zh') ? qsLang : (saved === 'en' ? 'en' : 'zh');

  const EXACT = {
    '项目': 'Projects',
    '+ 新建': '+ New',
    '空间': 'Spaces',
    '全部': 'All',
    '工作区': 'Work',
    '学习区': 'Learn',
    '工作台': 'Workbench',
    '学习角': 'Study',
    '📚 图书馆': '📚 Library',
    '交接速览': 'Handoff',
    '导出导图': 'Export',
    '说明': 'Guide',
    '工位': 'Stations',
    '助手': 'Assistant',
    '分工': 'Atlas',
    '思维导图': 'Mind Map',
    '产出': 'Outputs',
    '活报告': 'Living Reports',
    '活报告工作台': 'Living Reports',
    '📚 提示词库': '📚 Prompt Library',
    '提示词库': 'Library',
    '搜索': 'Search',
    '📚 提示词概念图书馆': '📚 Prompt Concept Library',
    '🔍 搜索 / 动作': '🔍 Search',
    '＋ 收录概念': '+ Add Term',
    '返回阅读': 'Back',
    '阅读与拍板': 'Read & Decide',
    '版本 Diff': 'Version Diff',
    '↗ 独立页': '↗ Pop out',
    '✓ 采纳': '✓ Accept',
    '✕ 退回': '✕ Reject',
    '贴批注': 'Annotate',
    '全部掌握度': 'All mastery',
    '已收录': 'Collected',
    '练习中': 'Practicing',
    '已掌握': 'Mastered',
    '↺ 重置': '↺ Reset',
    '↗ 放大': '↗ Pop out',
    '复制提示词': 'Copy Prompt',
    '保存笔记': 'Save Note',
    '互动小效果': 'Interactive Demo',
    '🗣 我平时大白话怎么说': 'How I usually describe it',
    '💡 一句人话意思': 'Plain-English meaning',
    '⚠️ 容易搞混': 'Common confusion',
    '🎯 什么时候用': 'When to use',
    '🔗 相关概念（点一下跳转）': 'Related concepts',
    '📝 我的理解笔记': 'My Notes',
    '可玩': 'Live',
    '待抉择': 'Decisions',
    '开工': 'Active',
    '适应': 'Fit',
    '↑↓ 选择 · Enter 执行': '↑↓ Select · Enter Run',
    'Esc 关闭': 'Esc Close',
    '前端视觉提示词': 'Visual Prompts',
    '前端展开与交互提示词': 'Interaction & Disclosure',
    '后端与架构提示词': 'Backend & Sync',
    'AI 协作提示词': 'AI Collaboration',
    '玻璃态': 'Glassmorphism',
    '悬浮态': 'Hover Elevation',
    '渐进式披露': 'Progressive Disclosure',
    '手风琴与侧滑抽屉': 'Accordion & Drawer',
    '命令面板': 'Command Palette',
    '乐观更新': 'Optimistic UI',
    '视口剔除': 'Viewport Culling',
    '声明式界面': 'Declarative UI',
    '服务端推送': 'SSE Push',
    '原子批事务': 'Transactional Batch',
    '→ 悬浮态': '→ Hover Elevation',
    '→ 声明式界面': '→ Declarative UI',
    '→ 玻璃态': '→ Glassmorphism',
    '→ 渐进式披露': '→ Progressive Disclosure',
    '→ 命令面板': '→ Command Palette',
    '→ 乐观更新': '→ Optimistic UI',
    '→ 服务端推送': '→ SSE Push',
    '→ 原子批事务': '→ Transactional Batch',
    '方案 C 极简现代白': 'Precision Mono UI',
    '协议提速层': '10x Protocol Layer',
    '原生活报告台': 'Living Report Engine',
    '自增长提示词图书馆': 'Self-Growing Prompt Library',
    '已上线': 'Shipped',
    '核心提速与瘦身实测数据（Before → After）': 'Measured Benchmarks (Before → After)',
    '四大升级模块验收矩阵（直接点按钮拍板）': 'Upgrade Verification Matrix (Click to Decide)',
    '界面演进左右拉帘对照（拖动滑块）': 'Before vs After Curtain Comparison',
    '关键链路耗时对比（越低越好）': 'Latency Comparison (Lower is Better)',
    '核心引擎锚点：原子批事务回滚': 'Engine Spotlight: Atomic Batch Rollback',
    '下一步策略拍板': 'Next Strategy Decision',
    'agent-studio 全端升级实测验收活报告': 'Agent Studio v2.0 Verification Report',
    '模块': 'Module',
    '关键变化': 'Key Upgrade',
    '实测状态': 'Measured Status',
    '拍板': 'Decision',
    '延迟 (轮询→SSE)': 'Sync Latency',
    '同步延迟 (轮询→SSE)': 'Sync Latency (Poll → SSE)',
    '20 步建板 (串行→批事务)': '20-Op Board Build',
    'state 投影体积': 'State Projection Size',
    'studio_invoke 工具描述': 'MCP Tool Schema Size',
    '旧版轮询': 'Old Poll',
    '旧反馈忙等': 'Old Wait',
    '新事件唤醒': 'Event Wake',
    '20步批事务': '20-Op Batch',
    '新SSE推送': 'SSE Push',
    'agent工作室 · 改造企划': 'Agent Studio · v2.0 Showcase',
    'v2.0 效果实景对比 · 先玩再拍板': 'v2.0 Live Comparison',
    '主画布': 'Main Canvas',
    '文档台': 'Docs Desk',
    '流程台': 'Checklist Flow',
    '架构与导图': 'Architecture Map',
    '讲义与说明': 'Study Notes',
    '评审记录': 'Reviews',
    '整理': 'Tidy',
    '一键清理': 'Clean up',
    '清停用': 'Purge',
    '定时清理': 'Schedule',
    '发送 ↵': 'Send ↵',
    '全部展开': 'Expand all',
    '收起分支': 'Collapse',
    '适应一屏': 'Fit view',
    '视角': 'View',
    '整板': 'Board',
    '整理布局': 'Auto layout',
    '顺手留的批注': 'Notes',
    '回收站': 'Trash',
    '画布': 'Canvas',
    '文档': 'Doc',
    '流程': 'Flow',
    '工作中': 'Working',
    '待命': 'Idle',
    '负责': 'Owns',
    '详情': 'Details',
    '定位卡片': 'Locate',
    '更多 ▾': 'More ▾',
    '共享冲突': 'Shared',
    'Agent 间沟通与记录': 'Agent Messages',
    '系统提醒与报错日志': 'System Notices',
    '后端': 'Backend',
    '前端': 'Frontend',
    '通用': 'General',
    '场景交互': 'Interaction',
    '100 项交接蓝图库': '100 Handoff Blueprints',
    '仅看未决': 'Undecided',
    '复制 MD': 'Copy MD',
    '编辑': 'Edit',
    '删除': 'Delete',
    '＋ 插入画布便签': '+ Insert to Canvas',
    '⋯': '⋯',
  };

  const PLACEHOLDERS = {
    '搜索中文 / 英文 / 别名（如：毛玻璃）': 'Search terms / aliases (e.g. frosted glass)…',
    '输入关键词跳转项目、空间、活报告、提示词概念（如：玻璃态）…': 'Jump to projects, rooms, reports, prompt concepts (e.g. Glass)…',
    '给这块留一句批注（直接回写 studio_feedback）…': 'Annotate this block (writes back to studio_feedback)…',
    '用自己的话记一句：下次什么时候喊这个词最管用？': 'Write a quick note on when to use this prompt term…',
  };

  const SUB_RE = [
    [/^(\d+) 条提示词概念 · (\d+) 个互动小效果 · 跨项目自增长$/, '$1 prompt concepts · $2 live demos · cross-project'],
    [/^已掌握 (\d+)\/(\d+)$/, 'Mastered $1/$2'],
    [/^(\d+) 份原生声明式活报告$/, '$1 declarative Living Reports'],
    [/^版本 v(\d+) · 作者 ([^·]+) · (\d+) 个原生区块$/, 'v$1 · by $2 · $3 native blocks'],
    [/^v(\d+) · (\d+) 块 · (\d+) 拍板$/, (_, v, b, d) => `v${v} · ${b} blocks · ${d} ${Number(d) === 1 ? 'decision' : 'decisions'}`],
    [/^(\d+) 位 · (\d+) 开工$/, '$1 agents · $2 active'],
    [/^工作区 · (\d+) 卡$/, 'Work · $1 cards'],
    [/^收录\/引用 (\d+) 次$/, 'refs $1'],
    [/^共 (\d+) 条提示词概念 · (\d+) 个含互动演示 · 跨项目自增长$/, '$1 concepts · $2 with live demos · cross-project'],
    [/^(\d+) 卡$/, '$1 cards'],
    [/^拖动滑块看模糊度.*$/, 'Drag blur slider and compare Glassmorphism vs plain opacity'],
    [/^把鼠标放到右边卡片上.*$/, 'Hover the right card to feel elevation & shadow spread'],
    [/^点右边虚线按钮展开.*$/, 'Toggle advanced options to compare visual noise (8 vs 2)'],
  ];

  const origText = new WeakMap();
  const origPh = new WeakMap();

  function tr(str) {
    if (lang !== 'en') return null;
    const t = str.trim();
    if (!t) return null;
    if (Object.hasOwn(EXACT, t)) return str.replace(t, EXACT[t]);
    for (const [re, rep] of SUB_RE) {
      if (re.test(t)) return str.replace(t, t.replace(re, rep));
    }
    if (t.includes('⚡ 直接发给 AI 的标准提示词')) {
      return str.replace('⚡ 直接发给 AI 的标准提示词', '⚡ Ready-to-paste AI Prompt');
    }
    return null;
  }

  function applyTree(root) {
    if (!root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentElement;
      if (!p || ['SCRIPT', 'STYLE', 'PRE', 'CODE'].includes(p.tagName)) continue;
      if (p.closest('#btn-lang')) continue;
      if (lang === 'en') {
        const cur = n.nodeValue;
        const mapped = tr(cur);
        if (mapped && mapped !== cur) {
          if (!origText.has(n)) origText.set(n, cur);
          n.nodeValue = mapped;
        }
      } else if (origText.has(n)) {
        n.nodeValue = origText.get(n);
      }
    }
    root.querySelectorAll?.('input[placeholder],textarea[placeholder]').forEach((el) => {
      const cur = el.getAttribute('placeholder') || '';
      if (lang === 'en') {
        if (Object.hasOwn(PLACEHOLDERS, cur)) {
          if (!origPh.has(el)) origPh.set(el, cur);
          el.setAttribute('placeholder', PLACEHOLDERS[cur]);
        }
      } else if (origPh.has(el)) {
        el.setAttribute('placeholder', origPh.get(el));
      }
    });
    const btn = document.getElementById('btn-lang');
    if (btn) btn.textContent = lang === 'en' ? '中' : 'EN';
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }

  let raf = 0;
  function scheduleApply() {
    if (lang !== 'en' || raf) return;
    raf = requestAnimationFrame(() => { raf = 0; applyTree(document.body); });
  }

  const listeners = new Set();
  function setLang(next) {
    lang = next === 'en' ? 'en' : 'zh';
    try { localStorage.setItem('studio.lang', lang); } catch { /* ignore */ }
    applyTree(document.body);
    for (const fn of listeners) { try { fn(lang); } catch { /* ignore */ } }
  }
  function onChange(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function init() {
    const btn = document.getElementById('btn-lang');
    if (btn) {
      btn.addEventListener('click', () => setLang(lang === 'en' ? 'zh' : 'en'));
    }
    applyTree(document.body);
    const obs = new MutationObserver(() => scheduleApply());
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function t(zh, en, vars) {
    let out = lang === 'en' ? (en || EXACT[zh] || zh) : zh;
    if (vars && typeof vars === 'object') {
      for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    }
    return out;
  }

  document.addEventListener('DOMContentLoaded', init);
  window.StudioI18n = { getLang: () => lang, setLang, onChange, apply: () => applyTree(document.body), t };
})();
