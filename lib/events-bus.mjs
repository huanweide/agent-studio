// agent工作室 · 进程内事件总线 + SSE 长连接推送 + 环形 Delta 增量队列（含断层检测）
const subscribers = new Map(); // pid -> Set<fn(eventName, payload)>
const deltas = new Map();      // pid -> Array<{ rev, uiSeq, action, actor, at, summary }>
const MAX_DELTAS = 60;

function ensureSet(pid) {
  let set = subscribers.get(pid);
  if (!set) { set = new Set(); subscribers.set(pid, set); }
  return set;
}

export function subscribe(pid, fn) {
  const set = ensureSet(pid);
  set.add(fn);
  return () => {
    set.delete(fn);
    if (!set.size) subscribers.delete(pid);
  };
}

export function publish(pid, eventName, payload = {}) {
  if (eventName === 'state') {
    let list = deltas.get(pid);
    if (!list) { list = []; deltas.set(pid, list); }
    list.push({ ...payload, at: payload.at || new Date().toISOString() });
    if (list.length > MAX_DELTAS) list.splice(0, list.length - MAX_DELTAS);
  }
  const set = subscribers.get(pid);
  if (!set || !set.size) return;
  for (const fn of [...set]) {
    try { fn(eventName, payload); } catch { /* 单个订阅者异常不影响其他客户端 */ }
  }
}

export function deltasSince(pid, sinceRev = 0) {
  const list = deltas.get(pid) || [];
  const n = Number(sinceRev) || 0;
  return list.filter((d) => (Number(d.rev) || 0) > n);
}

/** 带断层检测的 Delta 查询：当队列已溢出导致 sinceRev 之后存在缺口时返回 truncated/resetRequired */
export function deltasSinceMeta(pid, sinceRev = 0, currentRev = 0) {
  const list = deltas.get(pid) || [];
  const n = Number(sinceRev) || 0;
  const cur = Number(currentRev) || 0;
  const earliestRev = list.length ? (Number(list[0].rev) || 0) : cur;
  const truncated = n > 0 && cur > n && (list.length === 0 || earliestRev > n + 1);
  return {
    rev: cur,
    earliestRev,
    truncated,
    resetRequired: truncated,
    deltas: truncated ? [] : list.filter((d) => (Number(d.rev) || 0) > n),
  };
}

/** 事件驱动长连接唤醒：当 predicate(eventName, payload) 为真或超时时 resolve */
export function waitEvent(pid, predicate, timeoutMs = 5000) {
  const ms = Math.max(50, Math.min(25000, Number(timeoutMs) || 5000));
  return new Promise((resolve) => {
    let done = false;
    let off = () => {};
    let timer = null;
    const finish = (val) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      off();
      resolve(val);
    };
    off = subscribe(pid, (eventName, payload) => {
      try {
        if (!predicate || predicate(eventName, payload)) finish({ woke: true, eventName, payload });
      } catch { /* ignore */ }
    });
    timer = setTimeout(() => finish({ woke: false }), ms);
  });
}

function writeSse(res, eventName, data) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

export function handleSse(req, res, pid, initPayload = {}) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();
  writeSse(res, 'hello', { ok: true, pid, ...initPayload });

  let cleaned = false;
  let off = () => {};
  let ping = null;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (ping) clearInterval(ping);
    off();
  };

  off = subscribe(pid, (eventName, payload) => {
    if (!writeSse(res, eventName, payload)) cleanup();
  });
  ping = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { cleanup(); }
  }, 25000);
  ping.unref?.();

  req.on('close', cleanup);
  req.on('error', cleanup);
  res.on('close', cleanup);
}

export function sseStats() {
  let clients = 0;
  for (const s of subscribers.values()) clients += s.size;
  return { channels: subscribers.size, clients };
}
