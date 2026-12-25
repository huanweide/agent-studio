// 硅基流动（SiliconFlow）OpenAI 兼容 chat 客户端：密钥只从本机环境变量 SILICONFLOW_API_KEY 读取，不进代码/日志。
export const SILICONFLOW_MODELS = ['Qwen/Qwen2.5-7B-Instruct', 'deepseek-ai/DeepSeek-V3'];
const ENDPOINT = 'https://api.siliconflow.cn/v1/chat/completions';

function withTimeout(signal, ms) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error('timeout')), ms);
  if (signal) {
    if (signal.aborted) ac.abort(signal.reason);
    else signal.addEventListener('abort', () => ac.abort(signal.reason), { once: true });
  }
  return { signal: ac.signal, done: () => clearTimeout(timer) };
}

export async function askSiliconFlow(text, model = 'Qwen/Qwen2.5-7B-Instruct', signal) {
  if (!SILICONFLOW_MODELS.includes(model)) throw Error('硅基流动模型无效：' + model);
  const key = String(process.env.SILICONFLOW_API_KEY || '').trim();
  if (!key) throw Error('未设置 SILICONFLOW_API_KEY（Windows 用户环境变量）');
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
      if (r.status === 401) throw Error('硅基流动未授权（401）：SILICONFLOW_API_KEY 无效或已过期');
      if (r.status === 429) throw Error('硅基流动限流或额度不足（429）');
      const msg = (j && j.message) || raw.slice(0, 120) || '请求失败';
      throw Error('硅基流动返回 ' + r.status + '：' + msg);
    }
    const content = j?.choices?.[0]?.message?.content;
    if (!content || !String(content).trim()) throw Error('硅基流动未返回文本');
    return String(content).trim();
  } catch (e) {
    if (e.name === 'AbortError' || /timeout/i.test(e.message || '')) throw Error(signal?.aborted ? '已停止' : '硅基流动请求超时');
    throw e;
  } finally {
    t.done();
  }
}
