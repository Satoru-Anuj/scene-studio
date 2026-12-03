import { SYS } from './recipe.js';

/* ---------- Gemini ---------- */


export async function askGemini(prompt, key, model) {
  const call = async m => {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYS }] }, contents: [{ role: 'user', parts: [{ text: 'World description: ' + prompt }] }], generationConfig: { temperature: 0.95, responseMimeType: 'application/json' } }),
    });
    const j = await r.json().catch(() => ({})); return { r, j };
  };
  const list = [model, 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-flash-latest', 'gemini-flash-lite-latest'].filter((m, i, a) => m && a.indexOf(m) === i);
  let r, j;
  for (let i = 0; i < list.length; i++) {
    ({ r, j } = await call(list[i]));
    if (r.ok || ![404, 429, 500, 502, 503, 504].includes(r.status)) break;
    await new Promise(x => setTimeout(x, 700));
  }
  if (!r.ok) throw new Error(r.status === 429 ? 'rate limit reached, wait a minute' : r.status === 400 || r.status === 403 ? 'key rejected: ' + ((j.error && j.error.message) || r.status) : (j.error && j.error.message) || 'HTTP ' + r.status);
  const txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(x => x.text || '').join('');
  if (!txt) throw new Error('empty AI reply');
  return JSON.parse(txt.replace(/```json|```/g, '').trim());
}
/* ---------- multi-provider support (OpenAI, Claude, OpenRouter, Gemini, custom) ---------- */
export function detectProvider(key) {
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('AIza') || key.startsWith('AQ.')) return 'gemini';
  return 'openai';
}
const MODELS = { openai: 'gpt-5.2', anthropic: 'claude-haiku-5-5', openrouter: 'openrouter/auto', custom: '' };
const BASES = { openai: 'https://api.openai.com/v1', openrouter: 'https://openrouter.ai/api/v1' };
const errMsg = (r, j) => {
  const e = j && j.error ? (j.error.message || (typeof j.error === 'string' ? j.error : JSON.stringify(j.error))) : '';
  if (r.status === 401 || r.status === 403) return 'key rejected' + (e ? ' (' + e + ')' : '');
  if (r.status === 429) return 'rate limit reached or no credit left';
  return e || 'HTTP ' + r.status;
};
function pickJSON(txt) {
  txt = String(txt || '').replace(/```json|```/g, '').trim();
  const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('the AI did not return JSON');
  return JSON.parse(txt.slice(a, b + 1));
}
async function findModel(base, headers) {
  try {
    const r = await fetch(base + '/models', { headers }), j = await r.json();
    const ids = (j.data || []).map(m => m.id).filter(id => /gpt|chat|llama|deepseek|qwen|mistral|glm|claude|gemini/i.test(id) && !/embed|whisper|tts|audio|image|realtime|transcribe|moderation|search|dall|codex/i.test(id)).sort();
    const small = ids.filter(i => /mini|flash|haiku|small/i.test(i));
    return (small.length ? small : ids).slice(-1)[0] || '';
  } catch (e) { return ''; }
}
async function askClaude(prompt, key, model) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: model || MODELS.anthropic, max_tokens: 4096, system: SYS, messages: [{ role: 'user', content: 'World description: ' + prompt }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(errMsg(r, j));
  return pickJSON((j.content || []).map(x => x.text || '').join(''));
}
async function askOpenAI(prompt, key, prov, opt) {
  const base = (opt.base || BASES[prov] || BASES.openai).replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key };
  const call = async (m, json) => {
    const body = { model: m, messages: [{ role: 'system', content: SYS }, { role: 'user', content: 'World description: ' + prompt }] };
    if (json) body.response_format = { type: 'json_object' };
    const r = await fetch(base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify(body) });
    return { r, j: await r.json().catch(() => ({})) };
  };
  const model = opt.model || MODELS[prov] || '';
  let { r, j } = await call(model, true);
  if (!r.ok && r.status === 400) ({ r, j } = await call(model, false));
  if (!r.ok && (r.status === 404 || r.status === 400)) {
    const alt = await findModel(base, headers);
    if (alt && alt !== model) { ({ r, j } = await call(alt, true)); if (!r.ok) ({ r, j } = await call(alt, false)); }
  }
  if (!r.ok) throw new Error(errMsg(r, j));
  return pickJSON((((j.choices || [])[0] || {}).message || {}).content);
}
export async function askAI(prompt, key, opt = {}) {
  const prov = opt.provider && opt.provider !== 'auto' ? opt.provider : detectProvider(key);
  try {
    if (prov === 'gemini') return await askGemini(prompt, key, opt.model);
    if (prov === 'anthropic') return await askClaude(prompt, key, opt.model);
    return await askOpenAI(prompt, key, prov, opt);
  } catch (e) {
    if (e instanceof TypeError) throw new Error('the request was blocked (network or CORS). Check the provider and base URL');
    throw e;
  }
}