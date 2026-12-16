#!/usr/bin/env node
/**
 * 查询阿里云 CDT「中国内地」本月公网流量，写入仓库根目录 llcx.json。
 *
 * 由 GitHub Actions 定时运行；也可以本地运行：
 *   ALIYUN_ACCESS_KEY_ID=xxx ALIYUN_ACCESS_KEY_SECRET=yyy node scripts/fetch-cdt.mjs
 *
 * 使用的 OpenAPI：
 *   GET https://cdt.aliyuncs.com/?Action=ListCdtInternetTraffic&Version=2021-08-13
 *   （RPC 风格 V1 签名，HMAC-SHA1）。返回的 Traffic 单位是 Byte。
 *
 * 需要的 RAM 权限（最小权限）：
 *   cdt:ListCdtInternetTraffic
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(REPO_ROOT, 'llcx.json');

const ENDPOINT = 'https://cdt.aliyuncs.com/';
const API_VERSION = '2021-08-13';
const ACTION = 'ListCdtInternetTraffic';
const GIB = 1024 * 1024 * 1024;
const DEFAULT_QUOTA_GB = 20; // 中国内地地域每月免费额度 20 GB（按 1024^3 折算，与控制台显示一致）
const PRICE_PER_GB = 0.8; // 超出免费额度后的单价（元/GB）

/* ----------------------------- 签名相关 ----------------------------- */

/** 阿里云 RPC 签名要求的 RFC3986 百分号编码。 */
export function percentEncode(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** 规范化查询串：参数名按字典序排序，键和值都做 percentEncode。 */
export function canonicalizedQuery(params) {
  return Object.keys(params)
    .sort()
    .map((key) => `${percentEncode(key)}=${percentEncode(params[key])}`)
    .join('&');
}

export function buildStringToSign(method, canonicalQuery) {
  return `${method.toUpperCase()}&${percentEncode('/')}&${percentEncode(canonicalQuery)}`;
}

export function sign(secret, stringToSign) {
  return crypto.createHmac('sha1', `${secret}&`).update(stringToSign).digest('base64');
}

/** 生成带签名的 GET URL。timestamp 用 UTC ISO8601（YYYY-MM-DDTHH:mm:ssZ）。 */
export function buildSignedUrl({
  accessKeyId,
  accessKeySecret,
  action = ACTION,
  version = API_VERSION,
  endpoint = ENDPOINT,
  regionId = 'cn-hongkong',
  now = new Date(),
  nonce = crypto.randomUUID(),
}) {
  const params = {
    AccessKeyId: accessKeyId,
    Action: action,
    Format: 'JSON',
    RegionId: regionId,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: nonce,
    SignatureVersion: '1.0',
    Timestamp: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    Version: version,
  };
  const canonical = canonicalizedQuery(params);
  const signature = sign(accessKeySecret, buildStringToSign('GET', canonical));
  return `${endpoint}?${canonical}&Signature=${percentEncode(signature)}`;
}

/* ----------------------------- 响应解析 ----------------------------- */

/**
 * 把 TrafficDetails / Data.TrafficDetails / {Item:[...]} 统一成数组。
 * 返回 null 表示响应里完全没有明细字段（可能被截断，稍后重试）；
 * 返回 [] 表示 API 明确给出了空明细（新月尚未产生流量），属于有效结果。
 */
function trafficItems(body) {
  const holders = [body, body && body.Data].filter(Boolean);
  for (const holder of holders) {
    const raw = holder.TrafficDetails;
    if (raw === undefined || raw === null) continue;
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.Item)) return raw.Item;
  }
  return null;
}

/**
 * 解析 ListCdtInternetTraffic 响应，按中国内地 / 非中国内地分别汇总字节数。
 * 地域判定：cn- 开头且不是 cn-hongkong 属于中国内地；其余属于非中国内地。
 */
export function parseTraffic(body) {
  if (!body || typeof body !== 'object') return null;
  const items = trafficItems(body);
  if (!items) return null;

  let mainlandBytes = 0;
  let overseasBytes = 0;
  const details = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const bytes = Number(item.Traffic);
    if (!Number.isFinite(bytes) || bytes < 0) return null;
    const region = typeof item.BusinessRegionId === 'string' ? item.BusinessRegionId.trim() : '';
    const isMainland = !region || (region.startsWith('cn-') && region !== 'cn-hongkong');
    if (isMainland) mainlandBytes += bytes;
    else overseasBytes += bytes;
    details.push({
      region: region || '(unknown)',
      isp: item.ISPType || '',
      bytes,
      products: Array.isArray(item.ProductTrafficDetails) ? item.ProductTrafficDetails : [],
    });
  }
  return { mainlandBytes, overseasBytes, details };
}

/* ----------------------------- 组装结果 ----------------------------- */

const round = (n, digits = 5) => {
  const p = 10 ** digits;
  return Math.round((n + Number.EPSILON) * p) / p;
};

export function buildSnapshot(parsed, { quotaGB = DEFAULT_QUOTA_GB, now = new Date() } = {}) {
  const usedGB = parsed.mainlandBytes / GIB;
  const remainingGB = Math.max(0, quotaGB - usedGB);
  const quotaBytes = quotaGB * GIB;
  const overageBytes = Math.max(0, parsed.mainlandBytes - quotaBytes);
  const overageGB = overageBytes / GIB;
  const overageFeeCNY = round(overageGB * PRICE_PER_GB, 4);
  const usedPercent = quotaGB > 0 ? Math.round((usedGB / quotaGB) * 100) : 0;
  const remainingPercent = quotaGB > 0 ? Math.max(0, Math.round((remainingGB / quotaGB) * 100)) : 0;
  const month = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).format(now);
  return {
    ok: true,
    region: '中国内地',
    month,
    usedBytes: parsed.mainlandBytes,
    quotaGB,
    usedGB: round(usedGB),
    remainingGB: round(remainingGB),
    usedPercent,
    remainingPercent,
    pricePerGB: PRICE_PER_GB,
    isOverQuota: overageBytes > 0,
    overageBytes,
    overageGB: round(overageGB),
    overageFeeCNY,
    updatedAt: now.toISOString(),
    source: 'aliyun-openapi',
    consoleUrl: 'https://cdt.console.aliyun.com/overview',
  };
}

/* ------------------------------- 请求 ------------------------------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isRetryable(status, body) {
  if (status >= 500 || status === 429) return true;
  const code = body && typeof body === 'object' ? String(body.Code || '') : '';
  return /^(Throttling|ServiceUnavailable|InternalError)/i.test(code);
}

async function fetchTraffic({ accessKeyId, accessKeySecret }) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const url = buildSignedUrl({ accessKeyId, accessKeySecret });
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20000),
      });
      const text = await response.text();
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
      if (!response.ok) {
        const code = body && body.Code ? body.Code : 'HTTP_' + response.status;
        const message = body && body.Message ? body.Message : '请求失败';
        const requestId = body && body.RequestId ? ` RequestId=${body.RequestId}` : '';
        const err = new Error(`Aliyun API ${code}: ${message} (HTTP ${response.status})${requestId}`);
        err.retryable = isRetryable(response.status, body);
        throw err;
      }
      if (body && body.Code && !body.TrafficDetails && !body.Data) {
        const err = new Error(`Aliyun API ${body.Code}: ${body.Message || 'unknown error'}`);
        err.retryable = isRetryable(response.status, body);
        throw err;
      }
      // 响应里完全没有 TrafficDetails 字段时重试；明确返回空数组表示本月还没有流量
      if (trafficItems(body) === null) {
        const err = new Error('Aliyun API 返回的 TrafficDetails 为空');
        err.retryable = true;
        throw err;
      }
      return body;
    } catch (e) {
      lastErr = e;
      // 网络错误 / 超时没有 retryable 标记，按可重试处理；业务错误按上面的标记决定
      const retryable = !(e && typeof e === 'object' && e.retryable === false);
      if (attempt < 3 && retryable) {
        await sleep(attempt * 800);
        continue;
      }
      throw e;
    }
  }
  throw lastErr || new Error('Aliyun API request failed');
}

/* ------------------------------- 主流程 ------------------------------- */

async function main() {
  const accessKeyId = process.env.ALIYUN_ACCESS_KEY_ID;
  const accessKeySecret = process.env.ALIYUN_ACCESS_KEY_SECRET;
  if (!accessKeyId || !accessKeySecret) {
    throw new Error('缺少 ALIYUN_ACCESS_KEY_ID / ALIYUN_ACCESS_KEY_SECRET 环境变量（请配置仓库 Actions Secrets）');
  }
  const quotaGB = Number(process.env.CDT_QUOTA_GB || DEFAULT_QUOTA_GB);
  if (!Number.isFinite(quotaGB) || quotaGB <= 0) throw new Error('CDT_QUOTA_GB 必须是正数');

  const body = await fetchTraffic({ accessKeyId, accessKeySecret });
  const parsed = parseTraffic(body);
  if (!parsed) throw new Error('无法从 Aliyun 响应中解析流量明细');
  const snapshot = buildSnapshot(parsed, { quotaGB, now: new Date() });
  fs.writeFileSync(OUT_FILE, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  const overageText = snapshot.isOverQuota
    ? `，超出 ${snapshot.overageGB} GB，按 ${snapshot.pricePerGB} 元/GB 估算 ${snapshot.overageFeeCNY} 元`
    : '';
  console.log(
    `llcx.json 已更新：中国内地已用 ${snapshot.usedGB} / ${snapshot.quotaGB} GB，剩余 ${snapshot.remainingGB} GB（${snapshot.usedPercent}%）${overageText}，` +
      `明细 ${parsed.details.length ? parsed.details.map((d) => `${d.region}:${(d.bytes / GIB).toFixed(5)}GB`).join(', ') : '无流量'}`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error('[fetch-cdt] ' + (e && e.message ? e.message : e));
    process.exit(1);
  });
}
