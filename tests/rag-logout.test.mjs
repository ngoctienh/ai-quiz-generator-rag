import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const collections = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
    clear: () => items.clear(),
  };
};
globalThis.localStorage = collections();
globalThis.sessionStorage = collections();
let expired = 0;
globalThis.window = { dispatchEvent: (e) => { if (e.type === 'auth:expired') expired++; } };
const source = readFileSync(`${ROOT}/frontend/src/utils/http.js`, 'utf8').replace(/const BASE = import\.meta\.env\.VITE_API_URL \|\| '\/api';/, "const BASE = '/api';");
const http = await import(`data:text/javascript,${encodeURIComponent(source)}`);
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Gemini returns gateway error: show error without invalidating login.
localStorage.setItem('token', 'valid');
localStorage.setItem('refreshToken', 'refresh-1');
globalThis.fetch = async (url) => {
  assert.equal(url, '/api/ai/generate-questions');
  return jsonResponse({ message: 'Khóa AI không đúng' }, 502);
};
await assert.rejects(http.request('/ai/generate-questions', {method: 'POST', body:'{}'}), /Khóa AI không đúng/);
assert.equal(localStorage.getItem('token'), 'valid');
assert.equal(expired, 0);

// User's access token expired: refresh once and replay the original API request.
let calls = [];
globalThis.fetch = async (url, opts) => {
  calls.push([url, opts.headers?.Authorization]);
  if (url === '/api/auth/refresh') return jsonResponse({ accessToken:'new-access', refreshToken:'new-refresh' });
  if (opts.headers.Authorization === 'Bearer valid') return jsonResponse({message:'access expired'}, 401);
  if (opts.headers.Authorization === 'Bearer new-access') return jsonResponse({questions:[{content:'ok'}]});
  throw new Error('unexpected request: ' + url);
};
const result = await http.request('/ai/generate-questions', {method:'POST',body:'{}'});
assert.equal(result.questions[0].content, 'ok');
assert.equal(localStorage.getItem('token'), 'new-access');
assert.equal(localStorage.getItem('refreshToken'), 'new-refresh');
assert.equal(expired, 0);
assert.equal(calls.length, 3);

// Without 'remember me' use sessionStorage, keep session when refresh is unavailable.
localStorage.clear(); sessionStorage.clear();
sessionStorage.setItem('token', 'session-token');
sessionStorage.setItem('refreshToken','session-refresh');
globalThis.fetch = async (url) => url === '/api/auth/refresh'
  ? jsonResponse({ message:'service down' }, 503)
  : jsonResponse({ message:'token expired' }, 401);
await assert.rejects(http.request('/ai/generate-questions'), /token expired/);
assert.equal(sessionStorage.getItem('token'), 'session-token');
assert.equal(expired, 0);

// Invalid refresh token should expire the user session.
globalThis.fetch = async (url) => url === '/api/auth/refresh'
  ? jsonResponse({ message:'refresh invalid' }, 401)
  : jsonResponse({ message:'token expired' }, 401);
await assert.rejects(http.request('/ai/generate-questions'), /token expired/);
assert.equal(expired, 1);

// Backend gateway must map internal AI 401 to 502, keeping student auth separate.
const route = readFileSync(`${ROOT}/backend/src/routes/geminiRag.routes.js`, 'utf8');
const aiCode = route.slice(route.indexOf('async function aiPost'), route.indexOf('// Các môn học', route.indexOf('async function aiPost')));
class HttpError extends Error { constructor(status, message) {super(message); this.status=status;} }
const sandbox = {
  HttpError,
  env: { AI_INTERNAL_API_KEY: 'private-key', AI_SERVICE_URL:'http://fake' },
  fetch: async () => jsonResponse({detail:'Khóa nội bộ AI Service không hợp lệ.'},401),
  AbortSignal,
};
vm.runInNewContext(`${aiCode}\nthis.aiPost = aiPost`, sandbox);
await assert.rejects(sandbox.aiPost('/generate-questions',{}), (err) => {
  assert.equal(err.status, 502);
  assert.match(err.message, /AI_INTERNAL_API_KEY/);
  return true;
});
sandbox.fetch = async () => jsonResponse({detail:'Bài không có trong kho'},404);
await assert.rejects(sandbox.aiPost('/generate-questions',{}), (err) => err.status === 404);
console.log('PASS: Gemini 502 preserves auth; refresh retry; network error preserves auth; invalid refresh logs out; upstream 401 maps to 502.');
