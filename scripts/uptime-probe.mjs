// GitHub 服务可用性探测：追加一条采样并保留最近 7 天
// 采样格式：[时间戳(秒), API状态码, API耗时ms, raw状态码, raw耗时ms]
import fs from 'node:fs';

const OWNER = 'HGfds29';
const REPO = 'offlimits-config';
const BRANCH = 'uptime-status';
const DATA_URL = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/status/uptime.json`;
const TIMEOUT_MS = 12000;
const WINDOW_SEC = 7 * 24 * 3600;

async function probe(url) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'offlimits-uptime-probe' }
    });
    return [res.status, Date.now() - t0];
  } catch {
    return [0, Date.now() - t0];
  }
}

let prev = { samples: [] };
try {
  const res = await fetch(`${DATA_URL}?t=${Date.now()}`);
  if (res.ok) {
    const json = await res.json();
    if (Array.isArray(json.samples)) prev = json;
  }
} catch {
  // 首次运行或分支不存在，从空历史开始
}

const now = Math.floor(Date.now() / 1000);
const [apiCode, apiMs] = await probe('https://api.github.com/rate_limit');
const [rawCode, rawMs] = await probe(`https://raw.githubusercontent.com/${OWNER}/${REPO}/main/version.json`);

const samples = prev.samples
  .filter(s => Array.isArray(s) && s[0] > now - WINDOW_SEC)
  .concat([[now, apiCode, apiMs, rawCode, rawMs]]);

fs.mkdirSync('status', { recursive: true });
fs.writeFileSync('status/uptime.json', JSON.stringify({
  v: 1,
  step: 600,
  updated: now,
  samples
}));

console.log(`api=${apiCode}(${apiMs}ms) raw=${rawCode}(${rawMs}ms) total=${samples.length}`);
