// agent工作室 · 按需状态投影（State Projection），防止把几百 KB 历史 HTML/SVG 倒进 Agent 上下文
function compactItem(it) {
  const out = {
    id: it.id,
    kind: it.kind,
    title: it.title || it.caption || '',
    x: it.x,
    y: it.y,
    w: it.w,
    h: it._h || it.h,
    author: it.author || '',
    review: it.review || '',
  };
  if (it.summary) out.summary = it.summary;
  else if (it.text) out.summary = String(it.text).replace(/\s+/g, ' ').slice(0, 120);
  if (it.asset) out.asset = it.asset;
  if (it.url) out.url = it.url;
  if (it.reportId) out.reportId = it.reportId;
  if (it.tags?.length) out.tags = it.tags;
  return out;
}

function summarizeRoom(r) {
  const liveItems = (r.items || []).filter((i) => !i.deleted);
  const openMarks = (r.marks || []).filter((m) => m.status === 'open').length;
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    section: r.section || 'work',
    itemCount: liveItems.length,
    edgeCount: (r.edges || []).length,
    zoneCount: (r.zones || []).length,
    openMarks,
    docCount: (r.docs || []).length,
    stageCount: (r.flow?.stages || []).length,
  };
}

function summarizeReport(rp) {
  return {
    id: rp.id,
    title: rp.title,
    summary: rp.summary || '',
    version: rp.version || 1,
    blockCount: (rp.blocks || []).length,
    author: rp.author || '',
    updatedAt: rp.updatedAt || rp.createdAt,
    pendingDecisions: Object.keys(rp.decisions || {}).length,
    annotationCount: (rp.annotations || []).length,
  };
}

export function projectState(project, state, query = {}) {
  const view = String(query.view || 'full').toLowerCase();
  if (!view || view === 'full') return { view: 'full', project, state };

  if (view === 'summary') {
    const rooms = (state.rooms || []).map(summarizeRoom);
    const roster = (state.roster || []).map((a) => ({
      id: a.id, name: a.name, category: a.category || '通用', status: a.status, doing: String(a.doing || '').slice(0, 60), progress: a.progress || 0,
    }));
    const reports = (state.reports || []).map(summarizeReport);
    const unreadNotices = (state.notices || []).filter((n) => !n.read).slice(-10);
    return {
      view: 'summary',
      project: { id: project.id, name: project.name, template: project.template, description: project.description, updatedAt: project.updatedAt },
      state: {
        meta: state.meta,
        ui: { activeRoom: state.ui?.activeRoom, seq: state.ui?.seq || 0 },
        rooms,
        roster,
        reports,
        atlas: { nodeCount: (state.atlas?.nodes || []).length, linkCount: (state.atlas?.links || []).length },
        unreadNotices,
      },
    };
  }

  if (view === 'room') {
    const roomId = String(query.roomId || state.ui?.activeRoom || '');
    const room = (state.rooms || []).find((r) => r.id === roomId);
    if (!room) return { view: 'room', error: '找不到空间：' + roomId };
    const compact = query.compact === '1' || query.compact === 'true';
    const projected = compact && room.kind === 'canvas'
      ? { ...room, items: (room.items || []).filter((i) => !i.deleted).map(compactItem) }
      : room;
    return { view: 'room', project: { id: project.id, name: project.name }, state: { meta: state.meta, room: projected } };
  }

  if (view === 'atlas') {
    return { view: 'atlas', project: { id: project.id, name: project.name }, state: { meta: state.meta, atlas: state.atlas || { nodes: [], links: [] } } };
  }

  if (view === 'reports') {
    return { view: 'reports', project: { id: project.id, name: project.name }, state: { meta: state.meta, reports: state.reports || [] } };
  }

  return { view: 'full', project, state };
}
