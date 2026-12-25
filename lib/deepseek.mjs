// DeepSeek 官方 OpenAI 兼容 chat 客户端（本机兜底；密钥只读 DEEPSEEK_API_KEY，不进代码/日志）。
export const DEEPSEEK_MODELS = ['deepseek-chat'];
const ENDPOINT = 'https://api.deepseek.com/chat/completions';

function withTimeout(signal, ms) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error('timeout')), ms);
  if (signal) {
    if (signal.aborted) ac.abort(signal.reason);
    else signal.addEventListener('abort', () => ac.abort(signal.reason), { once: true });
  }
  return { signal: ac.signal, done: () => clearTimeout(timer) };
}

export async function askDeepSeek(text, model = 'deepseek-chat', signal) {
  if (!DEEPSEEK_MODELS.includes(model)) throw Error('DeepSeek 模型无效：' + model);
  const key = String(process.env.DEEPSEEK_API_KEY || '').trim();
  if (!key) throw Error('未设置 DEEPSEEK_API_KEY（Windows 用户环境变量）');
  const t = withTimeout(signal, 75000);
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, stream: false, messages: [{ role: 'user', content: String(text ?? '') }] }),
      signal: t.signal,
    });
    const raw = await r.text();
    let j = null; try { j = JSON.parse(raw); } catch { /* 非 JSON 响应 */ }
    if (!r.ok) {
      if (r.status === 401) throw Error('DeepSeek 未授权（401）：DEEPSEEK_API_KEY 无效或已过期');
      if (r.status === 429) throw Error('DeepSeek 限流或额度不足（429）');
      const msg = (j && j.error && j.error.message) || (j && j.message) || raw.slice(0, 120) || '请求失败';
      throw Error('DeepSeek 返回 ' + r.status + '：' + msg);
    }
    const content = j?.choices?.[0]?.message?.content;
    if (!content || !String(content).trim()) throw Error('DeepSeek 未返回文本');
    return String(content).trim();
  } catch (e) {
    if (e.name === 'AbortError' || /timeout/i.test(e.message || '')) throw Error(signal?.aborted ? '已停止' : 'DeepSeek 请求超时');
    throw e;
  } finally {
    t.done();
  }
}
