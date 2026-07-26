import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { ProviderPricingStore } from '../core/provider-pricing-store.ts';
import {
  DEFAULT_PROVIDER_PRICING_CATALOG,
  mergeProviderModelPricing,
  mergeProviderPricing,
  resolveTimePricing,
  resolveTokenRate,
} from '../shared/provider-pricing.ts';
import { aggregateUsageEntries } from '../desktop/src/react/components/input/ConversationUsageStats.tsx';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('provider pricing', () => {
  it('resolves a model-specific CNY token rate', () => {
    const rate = resolveTokenRate(
      DEFAULT_PROVIDER_PRICING_CATALOG.providers,
      'kimi',
      'kimi-k3',
      '2026-07-25T13:00:00.000Z',
    );

    expect(rate).toMatchObject({
      currency: 'CNY',
      input: 20,
      cacheRead: 2,
      cacheWrite: 0,
      output: 100,
    });
  });

  it('overrides one model without changing the provider or sibling model pricing', () => {
    const providerPricing = mergeProviderModelPricing(
      DEFAULT_PROVIDER_PRICING_CATALOG.providers.jojocode,
      [
        {
          id: 'gpt-5.6-sol',
          pricing: {
            currency: 'CNY',
            unit: 'per_million_tokens',
            input: 10,
            cache_read: 1,
            cache_write: null,
            output: 50,
            source_label: 'Custom model pricing',
            origin: 'custom',
          },
        },
      ],
    );

    expect(resolveTokenRate(
      { jojocode: providerPricing! },
      'jojocode',
      'gpt-5.6-sol',
    )).toMatchObject({
      currency: 'CNY',
      input: 10,
      cacheRead: 1,
      output: 50,
    });
    expect(providerPricing?.models['gpt-5.6']).toEqual(
      DEFAULT_PROVIDER_PRICING_CATALOG.providers.jojocode.models['gpt-5.6'],
    );
  });

  it('applies DeepSeek peak pricing per request timestamp in Asia/Shanghai', () => {
    const peak = resolveTokenRate(
      DEFAULT_PROVIDER_PRICING_CATALOG.providers,
      'deepseek',
      'deepseek-v4-pro',
      '2026-07-25T02:30:00.000Z',
    );
    const offPeak = resolveTokenRate(
      DEFAULT_PROVIDER_PRICING_CATALOG.providers,
      'deepseek',
      'deepseek-v4-pro',
      '2026-07-25T04:30:00.000Z',
    );

    expect(peak).toMatchObject({
      input: 6,
      cacheRead: 0.05,
      output: 12,
    });
    expect(peak?.source).toContain('高峰时段 ×2');
    expect(offPeak).toMatchObject({
      input: 3,
      cacheRead: 0.025,
      output: 6,
    });
  });

  it('uses half-open peak windows', () => {
    const rule = DEFAULT_PROVIDER_PRICING_CATALOG.providers.deepseek.time_pricing;
    expect(resolveTimePricing(rule, '2026-07-25T01:00:00.000Z')).not.toBeNull();
    expect(resolveTimePricing(rule, '2026-07-25T04:00:00.000Z')).toBeNull();
    expect(resolveTimePricing(rule, '2026-07-25T06:00:00.000Z')).not.toBeNull();
    expect(resolveTimePricing(rule, '2026-07-25T10:00:00.000Z')).toBeNull();
  });

  it('does not invent token rates for subscriptions and provider-reported pricing', () => {
    expect(resolveTokenRate(
      DEFAULT_PROVIDER_PRICING_CATALOG.providers,
      'xai-oauth',
      'grok-4.5',
    )).toBeNull();
    expect(resolveTokenRate(
      DEFAULT_PROVIDER_PRICING_CATALOG.providers,
      'jojocode',
      'gpt-5.6-sol',
    )).toBeNull();
  });

  it('prices switched models separately and sums only matching currencies', () => {
    const aggregate = aggregateUsageEntries([
      {
        startedAt: '2026-07-25T04:30:00.000Z',
        model: { provider: 'kimi', modelId: 'kimi-k3' },
        usage: {
          input: { totalTokens: 1_000_000, uncachedTokens: 1_000_000 },
          output: { totalTokens: 0 },
          cache: { readTokens: 0, writeTokens: 0 },
        },
      },
      {
        startedAt: '2026-07-25T04:30:00.000Z',
        model: { provider: 'deepseek', modelId: 'deepseek-v4-flash' },
        usage: {
          input: { totalTokens: 0, uncachedTokens: 0 },
          output: { totalTokens: 1_000_000 },
          cache: { readTokens: 0, writeTokens: 0 },
        },
      },
      {
        startedAt: '2026-07-25T04:30:00.000Z',
        model: { provider: 'openai', modelId: 'gpt-5.6-luna' },
        usage: {
          input: { totalTokens: 0, uncachedTokens: 0 },
          output: { totalTokens: 1_000_000 },
          cache: { readTokens: 0, writeTokens: 0 },
        },
      },
    ], DEFAULT_PROVIDER_PRICING_CATALOG.providers);

    expect(aggregate.costs).toEqual({ CNY: 22, USD: 6 });
    expect(aggregate.models).toEqual([
      'kimi/kimi-k3',
      'deepseek/deepseek-v4-flash',
      'openai/gpt-5.6-luna',
    ]);
  });

  it('keeps local overrides while adding bundled models', () => {
    const merged = mergeProviderPricing(DEFAULT_PROVIDER_PRICING_CATALOG, {
      schema_version: 1,
      checked_at: '2026-07-25',
      providers: {
        kimi: {
          ...DEFAULT_PROVIDER_PRICING_CATALOG.providers.kimi,
          models: {
            'kimi-k3': { input: 12, cache_read: 1, output: 88 },
          },
        },
      },
    });

    expect(merged.providers.kimi.models['kimi-k3']?.input).toBe(12);
    expect(merged.providers.kimi.models['kimi-k2.7-code']?.input).toBe(6.5);
  });

  it('refreshes bundled pricing when the shipped catalog is newer', () => {
    const merged = mergeProviderPricing(DEFAULT_PROVIDER_PRICING_CATALOG, {
      schema_version: 1,
      checked_at: '2026-07-24',
      providers: {
        deepseek: {
          ...DEFAULT_PROVIDER_PRICING_CATALOG.providers.deepseek,
          models: {
            'deepseek-v4-pro': { input: 99, cache_read: 99, output: 99 },
          },
        },
      },
    });

    expect(merged.checked_at).toBe('2026-07-25');
    expect(merged.providers.deepseek.models['deepseek-v4-pro']).toMatchObject({
      input: 3,
      cache_read: 0.025,
      output: 6,
    });
  });
});

describe('ProviderPricingStore', () => {
  it('creates a local catalog without adding pricing-only providers to provider-catalog.json', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-provider-pricing-'));
    tempDirs.push(home);
    const store = new ProviderPricingStore(home);

    const catalog = store.load();
    const pricingPath = path.join(home, 'provider-pricing.json');

    expect(catalog.providers.deepseek.time_pricing?.multiplier).toBe(2);
    expect(fs.existsSync(pricingPath)).toBe(true);
    expect(fs.existsSync(path.join(home, 'provider-catalog.json'))).toBe(false);
  });

  it('preserves custom local provider pricing across reloads', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-provider-pricing-'));
    tempDirs.push(home);
    const store = new ProviderPricingStore(home);
    const first = store.load();
    first.providers['my-provider'] = {
      currency: 'CNY',
      unit: 'per_million_tokens',
      source_url: null,
      source_label: 'Custom',
      origin: 'custom',
      input: 4,
      output: 9,
      models: {},
    };
    fs.writeFileSync(store.catalogPath, `${JSON.stringify(first, null, 2)}\n`);

    const reloaded = store.load();
    expect(reloaded.providers['my-provider']).toMatchObject({
      currency: 'CNY',
      input: 4,
      output: 9,
      origin: 'custom',
    });
  });
});
