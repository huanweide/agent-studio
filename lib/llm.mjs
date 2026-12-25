// 工作室助手模型路由：Google Gemini / 硅基流动 SiliconFlow / DeepSeek 兜底
import { askGemini } from './gemini.mjs';
import { askSiliconFlow, SILICONFLOW_MODELS } from './siliconflow.mjs';
import { askDeepSeek, DEEPSEEK_MODELS } from './deepseek.mjs';

export const MODELS = [
  { id: 'gemini-flash-latest', provider: 'gemini', label: 'Google · Flash' },
  { id: 'gemini-flash-lite-latest', provider: 'gemini', label: 'Google · Flash Lite' },
  { id: 'Qwen/Qwen2.5-7B-Instruct', provider: 'siliconflow', label: '硅基流动 · Qwen2.5-7B（测试）' },
  { id: 'deepseek-ai/DeepSeek-V3', provider: 'siliconflow', label: '硅基流动 · DeepSeek-V3' },
  { id: 'deepseek-chat', provider: 'deepseek', label: 'DeepSeek · chat（本机兜底）' },
]
export const MODEL_IDS = MODELS.map((m) => m.id);

export async function askModel(text, model = 'deepseek-chat', signal) {
  if (SILICONFLOW_MODELS.includes(model)) return askSiliconFlow(text, model, signal);
  if (DEEPSEEK_MODELS.includes(model)) return askDeepSeek(text, model, signal);
  if (model === 'gemini-flash-latest' || model === 'gemini-flash-lite-latest') return askGemini(text, model, signal);
  throw Error('模型无效：' + model);
}
