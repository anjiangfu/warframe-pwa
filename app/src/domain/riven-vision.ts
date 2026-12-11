import {RIVEN_STATS,type RivenWeaponKind} from './riven-evaluator';
import {parseObservedNumber} from './riven-ranges';
import {findRivenWeapon,rivenCategoryToKind,type RivenCategory} from './riven-weapons';

export type VisionProviderKind = 'siliconflow' | 'gemini' | 'openai-compatible';

export interface VisionConfig {
  provider: VisionProviderKind;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface VisionPreset {
  id: VisionProviderKind;
  label: string;
  defaultModel: string;
  defaultBaseUrl: string;
  note: string;
  keyUrl: string;
}

export const VISION_PRESETS: Record<VisionProviderKind, VisionPreset> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini 2.5 Flash（推荐 · 免费日额度高 · 需代理）',
    defaultModel: 'gemini-2.5-flash',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    note: '已实测浏览器直连 CORS，免费档每天数百次，中文与 WF助手/小程序/拍屏截图识别最稳（需开代理）。',
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  siliconflow: {
    id: 'siliconflow',
    label: '硅基流动 SiliconFlow（国内免代理 · 注册送体验额度）',
    defaultModel: 'Qwen/Qwen2.5-VL-7B-Instruct',
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    note: '已实测浏览器直连 CORS，国内免代理；新用户注册送体验额度足够看几千张紫卡截图。登录后在左侧「API 密钥」新建 Key。',
    keyUrl: 'https://cloud.siliconflow.cn/',
  },
  'openai-compatible': {
    id: 'openai-compatible',
    label: '自定义 OpenAI 兼容视觉接口（需支持浏览器 CORS）',
    defaultModel: 'Qwen/Qwen2.5-VL-7B-Instruct',
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    note: '支持任意开启浏览器 CORS 且兼容 /chat/completions 图片输入的视觉模型端点。',
    keyUrl: 'https://cloud.siliconflow.cn/',
  },
};

export interface ParsedRivenVision {
  weaponEnglish: string;
  weaponZh: string;
  weaponKind: RivenWeaponKind;
  rivenCategory: RivenCategory | null;
  positiveIds: string[];
  positiveValues: Record<string, number>;
  negativeId: string | null;
  negativeValue: number | null;
  rank: number | null;
  rolls: number | null;
  rawLines: string[];
  notes: string;
}

const VALID_STAT_IDS = new Set(RIVEN_STATS.map(s => s.id));

export function isSafeApiEndpoint(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
    if (!isHttps && !isLocalHttp) return false;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    return true;
  } catch {
    return false;
  }
}

export function buildRivenVisionPrompt(): string {
  const statList = RIVEN_STATS.map(s => `- ${s.id}: ${s.labelZh}`).join('\n');
  return [
    '你是一个 Warframe（星际战甲）紫卡（裂罅 MOD / Riven Mod）识别助手。',
    '图片可能来自游戏内紫卡界面、手机拍屏幕，或第三方工具（如 WF助手 / 微信小程序 / 交易帖 / 聊天列表）的紫卡文字截图。请忽略无关按钮、价格、水印、电量栏和导航栏，只提取紫卡本体信息。',
    '请**严格只输出一段纯 JSON**（不要输出多余解释）：',
    '{',
    '  "weaponEnglish": "武器英文基础名，如 Torid / Burston / Dual Toxocyst / Glaive（请将中文武器名准确翻译为英文基础名，不含 Prime/Kuva/Tenet/Wraith/Vandal 或紫卡后缀词缀）",',
    '  "weaponZh": "武器中文名（不含紫卡后缀词缀）",',
    '  "weaponKind": "gun 或 melee",',
    '  "rank": 0到8的紫卡等级整数或 null（满级为 8，看不清填 null）,',
    '  "positiveIds": ["从下方合法词条ID列表中选出2到3个正词条ID"],',
    '  "positiveValues": {"词条ID": 实测数字（如百分比 +112.4% 填 112.4，阵营倍率 x1.45 填 1.45，米/秒直接填数字）},',
    '  "negativeId": "从下方合法词条ID列表中选出1个负词条ID，没有则填 null",',
    '  "negativeValue": 负词条实测数字或 null（如 -42.1% 填 -42.1，+75% 后坐力填 75，阵营 x0.82 填 0.82）,',
    '  "rolls": 洗卡次数整数或 null,',
    '  "rawLines": ["逐行抄录图片里看到的每条属性原文，如 +128.4% 多重射击"],',
    '  "notes": "如有看不清或无法精确映射的词条，在此简短说明"',
    '}',
    '',
    '映射规则：',
    '- 常见简称对应：基伤/伤害→damage，多重→multishot，暴率/暴击几率→crit_chance，暴伤/暴击伤害→crit_damage，触发率/触发几率→status_chance，射速→fire_rate，攻速→attack_speed，弹容/弹匣→magazine，装填→reload，变焦→zoom，范围/攻击范围→range，滑暴→slide_crit，初连→initial_combo，连击时间→combo_duration，重击效率→heavy_efficiency，对G/Grineer→faction_grineer，对C/Corpus→faction_corpus，对I/Infested→faction_infested。',
    '- 后坐力方向相反：正号（如 +75% 武器后坐力）对枪械是负面效果，属于 negativeId: "recoil"；负号（-武器后坐力）才是正面效果。',
    '合法词条 ID 列表：',
    statList,
  ].join('\n');
}

function extractJsonBlock(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseVisionRivenResponse(rawText: string): ParsedRivenVision {
  let obj: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(extractJsonBlock(rawText));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('返回结果不是 JSON 对象');
    }
    obj = parsed as Record<string, unknown>;
  } catch (error) {
    throw new Error('视觉模型返回的内容无法解析为紫卡结构，请重试或换一张更清晰的图。', {cause: error});
  }

  let weaponEnglish = typeof obj.weaponEnglish === 'string' ? obj.weaponEnglish.trim() : '';
  let weaponZh = typeof obj.weaponZh === 'string' ? obj.weaponZh.trim() : '';
  const dictMatch = findRivenWeapon(weaponZh) ?? findRivenWeapon(weaponEnglish);
  if (dictMatch) {
    if (!weaponEnglish) weaponEnglish = dictMatch.baseEn || dictMatch.en;
    if (!weaponZh) weaponZh = dictMatch.zh;
  }

  const rivenCategory: RivenCategory | null = dictMatch ? dictMatch.type : null;
  const weaponKind: RivenWeaponKind =
    obj.weaponKind === 'melee'
      ? 'melee'
      : obj.weaponKind === 'gun'
        ? 'gun'
        : rivenCategory
          ? rivenCategoryToKind(rivenCategory)
          : 'gun';

  const rawPos = Array.isArray(obj.positiveIds) ? obj.positiveIds : [];
  const positiveIds: string[] = [];
  for (const id of rawPos) {
    if (typeof id === 'string' && VALID_STAT_IDS.has(id) && !positiveIds.includes(id)) {
      positiveIds.push(id);
      if (positiveIds.length >= 3) break;
    }
  }

  const positiveValues: Record<string, number> = {};
  if (obj.positiveValues && typeof obj.positiveValues === 'object' && !Array.isArray(obj.positiveValues)) {
    for (const [k, v] of Object.entries(obj.positiveValues as Record<string, unknown>)) {
      if (!positiveIds.includes(k)) continue;
      const parsedNum = parseObservedNumber(typeof v === 'number' || typeof v === 'string' ? v : null);
      if (parsedNum !== null) positiveValues[k] = parsedNum;
    }
  }

  let negativeId: string | null =
    typeof obj.negativeId === 'string' && VALID_STAT_IDS.has(obj.negativeId) ? obj.negativeId : null;
  if (negativeId && positiveIds.includes(negativeId)) {
    negativeId = null;
  }

  const negativeValue =
    negativeId !== null
      ? parseObservedNumber(typeof obj.negativeValue === 'number' || typeof obj.negativeValue === 'string' ? obj.negativeValue : null)
      : null;

  const rank =
    typeof obj.rank === 'number' && Number.isFinite(obj.rank) && obj.rank >= 0 && obj.rank <= 8
      ? Math.round(obj.rank)
      : null;

  const rolls =
    typeof obj.rolls === 'number' && Number.isFinite(obj.rolls) && obj.rolls >= 0
      ? Math.round(obj.rolls)
      : null;

  const rawLines = Array.isArray(obj.rawLines)
    ? obj.rawLines.filter((l): l is string => typeof l === 'string' && l.trim().length > 0).slice(0, 8)
    : [];

  const notes = typeof obj.notes === 'string' ? obj.notes.trim() : '';

  return {
    weaponEnglish,
    weaponZh,
    weaponKind,
    rivenCategory,
    positiveIds,
    positiveValues,
    negativeId,
    negativeValue,
    rank,
    rolls,
    rawLines,
    notes,
  };
}

async function readUpstreamErrorMessage(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text.trim()) return '';
    try {
      const json = JSON.parse(text) as {error?: {message?: string} | string; message?: string};
      if (typeof json.error === 'string') return json.error;
      if (json.error && typeof json.error.message === 'string') return json.error.message;
      if (typeof json.message === 'string') return json.message;
    } catch {
      return text.slice(0, 180);
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    return '';
  }
  return '';
}

export function formatVisionHttpError(
  provider: VisionProviderKind,
  status: number,
  upstreamMsg: string,
): string {
  const lower = upstreamMsg.toLowerCase();
  if (lower.includes('location is not supported') || lower.includes('user location')) {
    return '当前代理节点地区被 Google Gemini 限制（常见为香港/澳门节点）。请把手机或电脑代理切换到 日本 / 新加坡 / 美国 / 台湾 节点后重试，或点下方切换到免代理的「硅基流动 SiliconFlow」。';
  }
  if (status === 401 || lower.includes('api key not valid') || lower.includes('invalid api key') || lower.includes('incorrect api key')) {
    return `API Key 无效（HTTP ${status}），请检查是否复制完整、前后没有多余空格或换行。`;
  }
  if (status === 429 || lower.includes('quota') || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    if (provider === 'gemini') {
      return `触发 Gemini 免费速率或额度上限（HTTP ${status}）。请稍候重试，或切换模型为 gemini-2.5-flash-lite / 检查 Google AI Studio 配额。`;
    }
    return `触发接口速率或额度上限（HTTP ${status}）。请稍候重试，或在对应服务商控制台检查账号余额与速率限制。`;
  }
  if (status === 404 || lower.includes('not found')) {
    return `模型名称或接口地址不存在（HTTP ${status}）：${upstreamMsg || '请核对模型名与 Base URL'}`;
  }
  const label = provider === 'gemini' ? 'Gemini' : '视觉 API';
  return `${label} 请求失败（HTTP ${status}）${upstreamMsg ? `：${upstreamMsg.slice(0, 160)}` : '，请检查 API Key、节点地区或网络代理'}`;
}

class VisionFormattedError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'VisionFormattedError';
  }
}

export function formatVisionNetworkError(
  provider: VisionProviderKind,
  error: unknown,
  timeoutMs = 45000,
): string {
  if (error instanceof VisionFormattedError) return error.message;
  if (error instanceof Error && error.name === 'AbortError') {
    const sec = Math.max(1, Math.round(timeoutMs / 1000));
    return `请求超时（${sec}秒）。常见原因：手机代理链路较慢或节点不通，建议切换更稳定的日/新/美节点，或改用免代理的「硅基流动 SiliconFlow」。`;
  }
  const raw = error instanceof Error ? error.message : String(error);
  if (
    error instanceof TypeError ||
    /failed to fetch|load failed|networkerror|network request failed/i.test(raw)
  ) {
    if (provider === 'gemini') {
      return '网络连接错误：浏览器未能连上 Google Gemini 接口。常见排查：① 确认手机代理已开启“全局”或规则包含 generativelanguage.googleapis.com；② 把代理节点从香港切到 日本 / 新加坡 / 美国 / 台湾；③ 若仍被代理/QUIC 拦截，可填入自定义中转 Base URL，或直接切换为国内免代理的「硅基流动 SiliconFlow」。';
    }
    return '网络连接错误：浏览器未能连上视觉 API 接口。请检查网络、HTTPS 地址拼写以及该端点是否允许浏览器跨域（CORS）。';
  }
  return raw;
}

function buildGeminiGenerationConfig(model: string, jsonMode: boolean): Record<string, unknown> {
  const cfg: Record<string, unknown> = {temperature: 0.1};
  if (jsonMode) cfg.responseMimeType = 'application/json';
  // Disable default thinking tokens on Gemini 2.5 models so Riven OCR returns in ~2s instead of timing out
  if (/gemini-2\.5/i.test(model)) {
    cfg.thinkingConfig = {thinkingBudget: 0};
  }
  return cfg;
}

export async function testVisionConnection(
  config: VisionConfig,
  options: {fetcher?: typeof fetch; timeoutMs?: number} = {},
): Promise<{latencyMs: number; reply: string}> {
  const apiKey = config.apiKey.trim();
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  const model = config.model.trim();
  if (!apiKey) throw new Error('请先填写你的视觉模型 API Key');
  if (!isSafeApiEndpoint(baseUrl)) throw new Error('API 地址必须为 https:// 开头');
  if (!model) throw new Error('请填写模型名称');

  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    if (config.provider === 'gemini') {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetcher(url, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{parts: [{text: '只回复 OK'}]}],
          generationConfig: buildGeminiGenerationConfig(model, false),
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const msg = await readUpstreamErrorMessage(res);
        throw new VisionFormattedError(formatVisionHttpError(config.provider, res.status, msg));
      }
      let json: {
        candidates?: Array<{content?: {parts?: Array<{text?: string}>}}>;
      };
      try {
        json = (await res.json()) as {
          candidates?: Array<{content?: {parts?: Array<{text?: string}>}}>;
        };
      } catch (parseErr) {
        if (parseErr instanceof Error && parseErr.name === 'AbortError') throw parseErr;
        throw new VisionFormattedError('接口返回了 HTTP 200，但响应不是合法 JSON（请检查 Base URL 是否被反代或网关拦截）');
      }
      const reply = json.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('').trim() ?? '';
      if (!reply) {
        throw new VisionFormattedError('接口返回了 HTTP 200，但未包含有效 Gemini 模型回复（请检查 Base URL 与模型名称）');
      }
      return {latencyMs: Math.max(1, Date.now() - startedAt), reply};
    }

    const url = `${baseUrl}/chat/completions`;
    const res = await fetcher(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 16,
        messages: [{role: 'user', content: '只回复 OK'}],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const msg = await readUpstreamErrorMessage(res);
      throw new VisionFormattedError(formatVisionHttpError(config.provider, res.status, msg));
    }
    let json: {
      choices?: Array<{message?: {content?: string | Array<{text?: string}>}}>;
    };
    try {
      json = (await res.json()) as {
        choices?: Array<{message?: {content?: string | Array<{text?: string}>}}>;
      };
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.name === 'AbortError') throw parseErr;
      throw new VisionFormattedError('接口返回了 HTTP 200，但响应不是合法 JSON（请检查 Base URL 是否被反代或网关拦截）');
    }
    const rawContent = json.choices?.[0]?.message?.content;
    const reply = (
      typeof rawContent === 'string'
        ? rawContent
        : Array.isArray(rawContent)
          ? rawContent.map(p => p.text ?? '').join('')
          : ''
    ).trim();
    if (!reply) {
      throw new VisionFormattedError('接口返回了 HTTP 200，但未包含有效模型回复（请检查 Base URL 与模型名称）');
    }
    return {latencyMs: Math.max(1, Date.now() - startedAt), reply};
  } catch (error) {
    if (error instanceof VisionFormattedError) throw error;
    throw new Error(formatVisionNetworkError(config.provider, error, timeoutMs), {cause: error});
  } finally {
    clearTimeout(timer);
  }
}

export async function callVisionRivenApi(
  config: VisionConfig,
  imageDataUrl: string,
  options: {fetcher?: typeof fetch; timeoutMs?: number} = {},
): Promise<ParsedRivenVision> {
  const apiKey = config.apiKey.trim();
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  const model = config.model.trim();
  if (!apiKey) throw new Error('请先填写你的视觉模型 API Key（仅保存在本机浏览器）');
  if (!isSafeApiEndpoint(baseUrl)) throw new Error('API 地址必须为 https:// 开头');
  if (!model) throw new Error('请填写模型名称');

  const dataMatch = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!dataMatch) throw new Error('图片格式无效，请重新选择或粘贴截图');
  const mimeType = dataMatch[1];
  const base64Data = dataMatch[2];

  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 45000;
  const prompt = buildRivenVisionPrompt();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (config.provider === 'gemini') {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetcher(url, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {text: prompt},
                {inline_data: {mime_type: mimeType, data: base64Data}},
              ],
            },
          ],
          generationConfig: buildGeminiGenerationConfig(model, true),
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const msg = await readUpstreamErrorMessage(res);
        throw new VisionFormattedError(formatVisionHttpError(config.provider, res.status, msg));
      }
      const json = (await res.json()) as {
        candidates?: Array<{content?: {parts?: Array<{text?: string}>}}>;
      };
      const text = json.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('\n') ?? '';
      if (!text.trim()) throw new VisionFormattedError('Gemini 未返回有效识别文字，请换更清晰的截图重试');
      return parseVisionRivenResponse(text);
    }

    // OpenAI-compatible (SiliconFlow Qwen-VL or custom CORS-enabled vision endpoints)
    const url = `${baseUrl}/chat/completions`;
    const res = await fetcher(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              {type: 'text', text: prompt},
              {type: 'image_url', image_url: {url: imageDataUrl}},
            ],
          },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const msg = await readUpstreamErrorMessage(res);
      throw new VisionFormattedError(formatVisionHttpError(config.provider, res.status, msg));
    }
    const json = (await res.json()) as {
      choices?: Array<{message?: {content?: string | Array<{text?: string}>}}>;
    };
    const rawContent = json.choices?.[0]?.message?.content;
    const text =
      typeof rawContent === 'string'
        ? rawContent
        : Array.isArray(rawContent)
          ? rawContent.map(p => p.text ?? '').join('\n')
          : '';
    if (!text.trim()) throw new VisionFormattedError('视觉模型未返回有效内容，请重试');
    return parseVisionRivenResponse(text);
  } catch (error) {
    if (error instanceof VisionFormattedError) throw error;
    throw new Error(formatVisionNetworkError(config.provider, error, timeoutMs), {cause: error});
  } finally {
    clearTimeout(timer);
  }
}
