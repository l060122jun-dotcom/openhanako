export type PricingCurrency = 'CNY' | 'USD';

export type PricingUnit =
  | 'per_million_tokens'
  | 'per_audio_hour'
  | 'free_limited'
  | 'subscription'
  | 'provider_reported_cost'
  | 'dynamic_model_pricing'
  | 'service_pricing'
  | 'local_compute';

export interface TimePricingWindow {
  start: string;
  end: string;
}

export interface TimePricingRule {
  timezone: string;
  windows: TimePricingWindow[];
  multiplier: number;
  label: string;
}

export interface ModelPricing {
  unit?: PricingUnit;
  currency?: PricingCurrency;
  input?: number | null;
  cache_read?: number | null;
  cache_write?: number | null;
  output?: number | null;
  value?: number | null;
  source_url?: string | null;
  source_label?: string;
  checked_at?: string;
  origin?: 'builtin' | 'custom';
  time_pricing?: TimePricingRule;
}

export interface ProviderPricing extends ModelPricing {
  currency: PricingCurrency;
  unit: PricingUnit;
  source_url: string | null;
  source_label: string;
  checked_at?: string;
  origin?: 'builtin' | 'custom';
  models: Record<string, ModelPricing>;
}

export interface ProviderPricingCatalog {
  schema_version: number;
  checked_at: string;
  providers: Record<string, ProviderPricing>;
}

export interface ResolvedTokenRate {
  currency: PricingCurrency;
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  source: string;
}

function tokenProvider(
  currency: PricingCurrency,
  sourceUrl: string,
  sourceLabel: string,
  models: Record<string, ModelPricing>,
  extra: Partial<ProviderPricing> = {},
): ProviderPricing {
  return {
    currency,
    unit: 'per_million_tokens',
    source_url: sourceUrl,
    source_label: sourceLabel,
    origin: 'builtin',
    models,
    ...extra,
  };
}

function referenceProvider(
  currency: PricingCurrency,
  unit: PricingUnit,
  sourceUrl: string | null,
  sourceLabel: string,
): ProviderPricing {
  return {
    currency,
    unit,
    source_url: sourceUrl,
    source_label: sourceLabel,
    origin: 'builtin',
    models: {},
  };
}

const deepSeekPeakPricing: TimePricingRule = {
  timezone: 'Asia/Shanghai',
  windows: [
    { start: '09:00', end: '12:00' },
    { start: '14:00', end: '18:00' },
  ],
  multiplier: 2,
  label: '高峰时段',
};

export const DEFAULT_PROVIDER_PRICING_CATALOG: ProviderPricingCatalog = {
  schema_version: 1,
  checked_at: '2026-07-25',
  providers: {
    kimi: tokenProvider(
      'CNY',
      'https://platform.kimi.com/docs/pricing/chat-k3',
      'Kimi 开放平台官方定价',
      {
        'kimi-k3': { input: 20, cache_read: 2, output: 100 },
        'kimi-k2.7-code': { input: 6.5, cache_read: 1.3, output: 27 },
        'kimi-k2.7-code-highspeed': { input: 13, cache_read: 2.6, output: 54 },
      },
    ),
    deepseek: tokenProvider(
      'CNY',
      'https://api-docs.deepseek.com/zh-cn/quick_start/pricing',
      'DeepSeek 官方定价',
      {
        'deepseek-v4-flash': { input: 1, cache_read: 0.02, output: 2 },
        'deepseek-v4-pro': { input: 3, cache_read: 0.025, output: 6 },
      },
      { time_pricing: deepSeekPeakPricing },
    ),
    mimo: tokenProvider(
      'CNY',
      'https://platform.xiaomimimo.com/static/docs/price/pay-as-you-go.md',
      '小米 MiMo 官方按量计费',
      {
        'mimo-v2.5': { input: 1, cache_read: 0.02, output: 2 },
        'mimo-v2.5-pro': { input: 3, cache_read: 0.025, output: 6 },
        'mimo-v2-pro': { input: 3, cache_read: 0.025, output: 6 },
        'mimo-v2-omni': { input: 1, cache_read: 0.02, output: 2 },
        'mimo-v2.5-asr': { unit: 'per_audio_hour', input: 0.5 },
        'mimo-v2-tts': { unit: 'free_limited', value: 0 },
        'mimo-v2.5-tts': { unit: 'free_limited', value: 0 },
        'mimo-v2.5-tts-voiceclone': { unit: 'free_limited', value: 0 },
        'mimo-v2.5-tts-voicedesign': { unit: 'free_limited', value: 0 },
      },
    ),
    volcengine: tokenProvider(
      'CNY',
      'https://www.volcengine.com/product/ark',
      '火山方舟官方定价',
      {
        'doubao-seed-2-1-pro-260628': { input: 6, cache_read: 1.2, output: 30 },
        'doubao-seed-2-1-turbo-260628': { input: 3, cache_read: 0.6, output: 15 },
      },
    ),
    'volcengine-coding': tokenProvider(
      'CNY',
      'https://www.volcengine.com/product/ark',
      '火山方舟官方定价',
      {
        'doubao-seed-2-1-pro-260628': { input: 6, cache_read: 1.2, output: 30 },
        'doubao-seed-2-1-turbo-260628': { input: 3, cache_read: 0.6, output: 15 },
      },
    ),
    openai: tokenProvider(
      'USD',
      'https://developers.openai.com/api/docs/pricing',
      'OpenAI API 官方定价',
      {
        'gpt-5.5': { input: 5, cache_read: 0.5, output: 30 },
        'gpt-5.6-sol': { input: 5, cache_read: 0.5, cache_write: 6.25, output: 30 },
        'gpt-5.6-terra': { input: 2.5, cache_read: 0.25, cache_write: 3.125, output: 15 },
        'gpt-5.6-luna': { input: 1, cache_read: 0.1, cache_write: 1.25, output: 6 },
      },
    ),
    'openai-codex-oauth': referenceProvider(
      'USD',
      'subscription',
      'https://openai.com/chatgpt/pricing/',
      'ChatGPT 套餐官方价格',
    ),
    xai: tokenProvider(
      'USD',
      'https://docs.x.ai/developers/pricing',
      'xAI 官方定价',
      {
        'grok-4.5': { input: 2, cache_read: 0.3, output: 6 },
        'grok-4.5-latest': { input: 2, cache_read: 0.3, output: 6 },
        'grok-build-0.1': { input: 1, cache_read: 0.2, output: 2 },
        'grok-build-latest': { input: 1, cache_read: 0.2, output: 2 },
        'grok-4.3': { input: 1.25, cache_read: 0.2, output: 2.5 },
      },
    ),
    'xai-oauth': referenceProvider(
      'USD',
      'subscription',
      'https://x.ai/grok',
      'Grok 套餐官方页面',
    ),
    minimax: tokenProvider(
      'CNY',
      'https://platform.minimaxi.com/docs/guides/pricing-paygo',
      'MiniMax 官方按量计费',
      {
        'MiniMax-M2.7': { input: 2.1, cache_read: 0.42, cache_write: 2.625, output: 8.4 },
        'MiniMax-M2.7-highspeed': { input: 4.2, cache_read: 0.42, cache_write: 2.625, output: 16.8 },
        'MiniMax-M2.5': { input: 2.1, cache_read: 0.21, cache_write: 2.625, output: 8.4 },
        'MiniMax-M2.5-highspeed': { input: 4.2, cache_read: 0.21, cache_write: 2.625, output: 16.8 },
      },
    ),
    'minimax-token-plan': referenceProvider(
      'CNY',
      'subscription',
      'https://platform.minimaxi.com/docs/guides/pricing-token-plan',
      'MiniMax Token Plan 官方价格',
    ),
    dashscope: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://www.alibabacloud.com/help/zh/model-studio/model-pricing',
      '阿里云百炼官方模型价格',
    ),
    'dashscope-coding': referenceProvider(
      'CNY',
      'subscription',
      'https://www.alibabacloud.com/help/zh/model-studio/coding-plan',
      '阿里云百炼 Coding Plan',
    ),
    anthropic: referenceProvider(
      'USD',
      'dynamic_model_pricing',
      'https://platform.claude.com/docs/en/about-claude/pricing',
      'Anthropic 官方定价',
    ),
    gemini: referenceProvider(
      'USD',
      'dynamic_model_pricing',
      'https://ai.google.dev/gemini-api/docs/pricing',
      'Google Gemini API 官方定价',
    ),
    openrouter: referenceProvider(
      'USD',
      'provider_reported_cost',
      'https://openrouter.ai/models',
      'OpenRouter 实时模型定价',
    ),
    'opencode-go': referenceProvider(
      'USD',
      'subscription',
      'https://opencode.ai/docs/zen/',
      'OpenCode Zen 官方说明',
    ),
    ollama: referenceProvider(
      'CNY',
      'local_compute',
      'https://ollama.com/',
      '本地运行，无 API Token 单价',
    ),
    siliconflow: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://siliconflow.cn/pricing',
      'SiliconFlow 官方定价',
    ),
    zhipu: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://open.bigmodel.cn/pricing',
      '智谱开放平台官方定价',
    ),
    'zhipu-coding': referenceProvider(
      'CNY',
      'subscription',
      'https://open.bigmodel.cn/pricing',
      '智谱 Coding Plan 官方价格',
    ),
    moonshot: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://platform.kimi.com/docs/pricing',
      'Moonshot/Kimi 官方定价',
    ),
    'kimi-coding': referenceProvider(
      'CNY',
      'subscription',
      'https://www.kimi.com/code',
      'Kimi Code 官方套餐',
    ),
    baichuan: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://platform.baichuan-ai.com/price',
      '百川官方定价',
    ),
    stepfun: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://platform.stepfun.com/docs/zh/pricing/details',
      '阶跃星辰官方定价',
    ),
    'volcengine-speech': referenceProvider(
      'CNY',
      'service_pricing',
      'https://www.volcengine.com/product/voice-tech',
      '火山引擎语音技术官方定价',
    ),
    hunyuan: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://cloud.tencent.com/product/hunyuan/pricing',
      '腾讯混元官方定价',
    ),
    'baidu-cloud': referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://cloud.baidu.com/product/wenxinworkshop/pricing',
      '百度智能云千帆官方定价',
    ),
    modelscope: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://modelscope.cn/models',
      '魔搭社区模型服务页面',
    ),
    infini: referenceProvider(
      'CNY',
      'dynamic_model_pricing',
      'https://cloud.infini-ai.com/',
      '无问芯穹官方控制台价格',
    ),
    'mimo-token-plan': referenceProvider(
      'CNY',
      'subscription',
      'https://platform.xiaomimimo.com/',
      '小米 MiMo Token Plan',
    ),
    'system-speech': referenceProvider(
      'CNY',
      'local_compute',
      null,
      '系统本地语音，无 API Token 单价',
    ),
    groq: referenceProvider(
      'USD',
      'dynamic_model_pricing',
      'https://groq.com/pricing',
      'Groq 官方定价',
    ),
    together: referenceProvider(
      'USD',
      'dynamic_model_pricing',
      'https://www.together.ai/pricing',
      'Together AI 官方定价',
    ),
    fireworks: referenceProvider(
      'USD',
      'dynamic_model_pricing',
      'https://fireworks.ai/pricing',
      'Fireworks AI 官方定价',
    ),
    mistral: referenceProvider(
      'USD',
      'dynamic_model_pricing',
      'https://mistral.ai/pricing',
      'Mistral AI 官方定价',
    ),
    perplexity: referenceProvider(
      'USD',
      'dynamic_model_pricing',
      'https://docs.perplexity.ai/getting-started/pricing',
      'Perplexity 官方定价',
    ),
    jojocode: referenceProvider(
      'CNY',
      'provider_reported_cost',
      'https://home.jojocode.com/',
      'JoJo Code 控制台实际消费',
    ),
    agnes: referenceProvider(
      'CNY',
      'provider_reported_cost',
      null,
      '未发现公开静态单价，按供应商返回费用',
    ),
    'jimeng-cli': referenceProvider(
      'CNY',
      'service_pricing',
      'https://www.volcengine.com/product/dreamina',
      '即梦官方服务价格',
    ),
  },
};

function finiteNonNegative(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

function minutes(value: string): number {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

export function resolveTimePricing(
  rule: TimePricingRule | undefined,
  occurredAt: string | Date | null | undefined,
): { multiplier: number; label: string } | null {
  if (!rule?.windows?.length || !occurredAt) return null;
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: rule.timezone || 'Asia/Shanghai',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date(occurredAt)).map(part => [part.type, part.value]),
    );
    const minuteOfDay = Number(parts.hour) * 60 + Number(parts.minute);
    const active = rule.windows.some(window => (
      minuteOfDay >= minutes(window.start) && minuteOfDay < minutes(window.end)
    ));
    return active
      ? { multiplier: finiteNonNegative(rule.multiplier) || 1, label: rule.label }
      : null;
  } catch {
    return null;
  }
}

function providerCandidates(providerId: string): string[] {
  const provider = providerId.trim().toLowerCase();
  if (provider === 'openai-codex') return [provider, 'openai'];
  return [provider, provider.replace(/-coding$/, '')];
}

export function resolveTokenRate(
  pricingByProvider: Record<string, ProviderPricing> | null | undefined,
  providerId: string,
  modelId: string,
  occurredAt?: string | Date | null,
): ResolvedTokenRate | null {
  const pricing = pricingByProvider || {};
  const providerPricing = providerCandidates(providerId)
    .map(candidate => pricing[candidate])
    .find(Boolean);
  if (!providerPricing) return null;

  const normalizedModel = modelId.trim().toLowerCase();
  const modelOverride = Object.entries(providerPricing.models || {})
    .find(([candidate]) => candidate.toLowerCase() === normalizedModel)?.[1];
  const modelPricing = modelOverride || providerPricing;
  const unit = modelPricing.unit || providerPricing.unit;
  if (unit !== 'per_million_tokens') return null;

  const hasTokenPrice = [
    modelPricing.input,
    modelPricing.cache_read,
    modelPricing.cache_write,
    modelPricing.output,
  ].some(value => value !== null && value !== undefined && Number.isFinite(Number(value)));
  if (!hasTokenPrice) return null;

  const timePricing = resolveTimePricing(
    modelPricing.time_pricing || providerPricing.time_pricing,
    occurredAt,
  );
  const multiplier = timePricing?.multiplier || 1;
  return {
    currency: modelPricing.currency || providerPricing.currency,
    input: finiteNonNegative(modelPricing.input) * multiplier,
    cacheRead: finiteNonNegative(modelPricing.cache_read) * multiplier,
    cacheWrite: finiteNonNegative(modelPricing.cache_write) * multiplier,
    output: finiteNonNegative(modelPricing.output) * multiplier,
    source: `${modelPricing.source_label || providerPricing.source_label}${
      timePricing ? ` · ${timePricing.label} ×${multiplier}` : ''
    }`,
  };
}

export function mergeProviderModelPricing(
  providerPricing: ProviderPricing | null | undefined,
  models: unknown,
): ProviderPricing | null {
  const overrides: Record<string, ModelPricing> = {};
  if (Array.isArray(models)) {
    for (const model of models) {
      if (!model || typeof model !== 'object' || Array.isArray(model)) continue;
      const entry = model as Record<string, unknown>;
      const modelId = typeof entry.id === 'string' ? entry.id.trim() : '';
      const pricing = entry.pricing;
      if (!modelId || !pricing || typeof pricing !== 'object' || Array.isArray(pricing)) continue;
      overrides[modelId] = structuredClone(pricing as ModelPricing);
    }
  }
  if (Object.keys(overrides).length === 0) {
    return providerPricing ? structuredClone(providerPricing) : null;
  }

  const firstOverride = Object.values(overrides)[0];
  const base: ProviderPricing = providerPricing
    ? structuredClone(providerPricing)
    : {
        currency: firstOverride.currency || 'USD',
        unit: 'per_million_tokens',
        source_url: null,
        source_label: 'Custom model pricing',
        origin: 'custom',
        models: {},
      };
  return {
    ...base,
    models: {
      ...(base.models || {}),
      ...overrides,
    },
  };
}

export function mergeProviderPricing(
  base: ProviderPricingCatalog,
  overlay: Partial<ProviderPricingCatalog> | null | undefined,
): ProviderPricingCatalog {
  const overlayProviders = overlay?.providers || {};
  const overlayIsCurrent = String(overlay?.checked_at || '') >= base.checked_at;
  const providers: Record<string, ProviderPricing> = {};
  for (const providerId of new Set([
    ...Object.keys(base.providers),
    ...Object.keys(overlayProviders),
  ])) {
    const baseProvider = base.providers[providerId];
    const overlayProvider = overlayProviders[providerId];
    if (!baseProvider) {
      if (overlayProvider) providers[providerId] = structuredClone(overlayProvider);
      continue;
    }
    const shouldApplyOverlay = overlayProvider?.origin === 'custom' || overlayIsCurrent;
    providers[providerId] = {
      ...structuredClone(baseProvider),
      ...(overlayProvider && shouldApplyOverlay ? structuredClone(overlayProvider) : {}),
      models: {
        ...(baseProvider.models || {}),
        ...(overlayProvider && shouldApplyOverlay ? overlayProvider.models || {} : {}),
      },
    };
  }
  return {
    schema_version: Math.max(base.schema_version, Number(overlay?.schema_version) || 0),
    checked_at: overlayIsCurrent ? overlay?.checked_at || base.checked_at : base.checked_at,
    providers,
  };
}
