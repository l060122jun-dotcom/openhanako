import { useEffect, useState } from 'react';
import {
  resolveTokenRate,
  type PricingCurrency,
  type ProviderPricing,
} from '../../../../../shared/provider-pricing.ts';
import { hanaFetch } from '../../hooks/use-hana-fetch';
import { useStore } from '../../stores';
import type { SessionModel } from '../../stores/chat-types';
import { Tooltip } from '../../ui';
import styles from './InputArea.module.css';

interface UsageEntry {
  startedAt?: string | null;
  model?: {
    provider?: string | null;
    modelId?: string | null;
  };
  usage?: {
    input?: {
      totalTokens?: number | null;
      uncachedTokens?: number | null;
    };
    output?: {
      totalTokens?: number | null;
    };
    cache?: {
      readTokens?: number | null;
      writeTokens?: number | null;
    };
    costTotal?: number | null;
  } | null;
}

interface UsageState {
  input: number;
  output: number;
  cache: number;
  costs: Partial<Record<PricingCurrency, number>>;
  sources: string[];
  models: string[];
  pricing: Record<string, ProviderPricing>;
}

interface Props {
  isStreaming: boolean;
  sessionModel?: SessionModel;
  t: (key: string) => string;
}

const EMPTY_USAGE: UsageState = {
  input: 0,
  output: 0,
  cache: 0,
  costs: {},
  sources: [],
  models: [],
  pricing: {},
};

function number(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatCompactTokens(value: unknown): string {
  const tokens = number(value);
  if (tokens < 1_000) return String(Math.round(tokens));
  if (tokens < 1_000_000) {
    const thousands = tokens / 1_000;
    return `${thousands < 10 ? thousands.toFixed(1) : thousands.toFixed(0)}`
      .replace(/\.0$/, '') + 'K';
  }
  const millions = tokens / 1_000_000;
  return `${millions < 10 ? millions.toFixed(2) : millions.toFixed(1)}`
    .replace(/\.0+$/, '')
    .replace(/(\.\d)0$/, '$1') + 'M';
}

function formatExactTokens(value: unknown): string {
  return Math.round(number(value)).toLocaleString('zh-CN');
}

export function formatMoney(value: unknown, currency: PricingCurrency): string {
  const symbol = currency === 'CNY' ? '¥' : '$';
  const amount = number(value);
  if (amount === 0) return `${symbol}0`;
  if (amount < 0.0001) return `<${symbol}0.0001`;
  return symbol + (
    amount < 0.01
      ? amount.toFixed(4)
      : amount < 1
        ? amount.toFixed(3)
        : amount.toFixed(2)
  );
}

function providerCurrency(
  pricing: Record<string, ProviderPricing>,
  providerId: string,
): PricingCurrency {
  const provider = providerId.toLowerCase();
  if (pricing[provider]?.currency) return pricing[provider].currency;
  if (provider === 'openai-codex') return pricing.openai?.currency || 'USD';
  return 'USD';
}

function entryCost(
  entry: UsageEntry,
  pricing: Record<string, ProviderPricing>,
): { currency: PricingCurrency; value: number | null; source: string; estimated: boolean } {
  const usage = entry.usage || {};
  const provider = entry.model?.provider || '';
  const modelId = entry.model?.modelId || '';
  const input = number(usage.input?.totalTokens);
  const output = number(usage.output?.totalTokens);
  const cacheRead = number(usage.cache?.readTokens);
  const cacheWrite = number(usage.cache?.writeTokens);
  const rate = resolveTokenRate(pricing, provider, modelId, entry.startedAt);
  const reportedCost = Number(usage.costTotal);

  if (Number.isFinite(reportedCost) && reportedCost > 0) {
    return {
      currency: rate?.currency || providerCurrency(pricing, provider),
      value: reportedCost,
      source: 'API',
      estimated: false,
    };
  }
  if (!rate) {
    return {
      currency: providerCurrency(pricing, provider),
      value: null,
      source: '',
      estimated: true,
    };
  }

  const uncachedInput = Number.isFinite(Number(usage.input?.uncachedTokens))
    ? number(usage.input?.uncachedTokens)
    : Math.max(0, input - cacheRead);
  return {
    currency: rate.currency,
    value: (
      rate.input * uncachedInput
      + rate.output * output
      + rate.cacheRead * cacheRead
      + rate.cacheWrite * cacheWrite
    ) / 1_000_000,
    source: rate.source,
    estimated: true,
  };
}

export function aggregateUsageEntries(
  entries: UsageEntry[],
  pricing: Record<string, ProviderPricing>,
  estimatedLabel = 'estimate',
): UsageState {
  const aggregate = {
    input: 0,
    output: 0,
    cache: 0,
    costs: {} as Partial<Record<PricingCurrency, number>>,
    sources: new Set<string>(),
    models: new Set<string>(),
    pricing,
  };
  for (const entry of entries) {
    if (!entry.usage) continue;
    aggregate.input += number(entry.usage.input?.totalTokens);
    aggregate.output += number(entry.usage.output?.totalTokens);
    aggregate.cache += number(entry.usage.cache?.readTokens);
    aggregate.models.add(
      `${entry.model?.provider || 'unknown'}/${entry.model?.modelId || 'unknown'}`,
    );
    const cost = entryCost(entry, pricing);
    if (cost.source) {
      aggregate.sources.add(`${cost.source}${cost.estimated ? ` (${estimatedLabel})` : ''}`);
    }
    if (cost.value !== null) {
      aggregate.costs[cost.currency] = (aggregate.costs[cost.currency] || 0) + cost.value;
    }
  }
  return {
    ...aggregate,
    sources: [...aggregate.sources],
    models: [...aggregate.models],
  };
}

function UsageValue({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <Tooltip
      content={(
        <div className={styles['usage-tooltip']}>
          <div className={styles['usage-tooltip-title']}>{label} {value}</div>
          <div className={styles['usage-tooltip-detail']}>{detail}</div>
        </div>
      )}
      placement="top"
      align="center"
      variant="panel"
    >
      {trigger => (
        <span
          {...trigger}
          className={styles['usage-item']}
          aria-label={`${label} ${value}`}
        >
          {value}
        </span>
      )}
    </Tooltip>
  );
}

export function ConversationUsageStats({ isStreaming, sessionModel, t }: Props) {
  const currentSessionId = useStore(state => state.currentSessionId);
  const [usage, setUsage] = useState<UsageState>(EMPTY_USAGE);

  useEffect(() => {
    let cancelled = false;
    if (!currentSessionId) {
      setUsage(EMPTY_USAGE);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        const [usageResponse, configResponse] = await Promise.all([
          hanaFetch(
            `/api/usage/llm?sessionId=${encodeURIComponent(currentSessionId)}`
            + '&operation=reply&status=ok&limit=all',
          ),
          hanaFetch('/api/config'),
        ]);
        const usagePayload = await usageResponse.json() as { entries?: UsageEntry[] };
        const config = await configResponse.json() as {
          pricing_catalog?: Record<string, ProviderPricing>;
          providers?: Record<string, { pricing?: ProviderPricing | null }>;
        };
        const pricing: Record<string, ProviderPricing> = {
          ...(config.pricing_catalog || {}),
        };
        for (const [providerId, provider] of Object.entries(config.providers || {})) {
          if (provider.pricing) pricing[providerId.toLowerCase()] = provider.pricing;
        }

        if (!cancelled) {
          setUsage(aggregateUsageEntries(
            Array.isArray(usagePayload.entries) ? usagePayload.entries : [],
            pricing,
            t('input.usageEstimated'),
          ));
        }
      } catch {
        // Usage is supplementary UI. Keep chat controls functional when unavailable.
      }
    }, isStreaming ? 1_200 : 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentSessionId, isStreaming, t]);

  const cacheRatio = usage.input > 0 ? (usage.cache / usage.input) * 100 : 0;
  const displayedCost = Object.entries(usage.costs)
    .filter((entry): entry is [PricingCurrency, number] => Number.isFinite(entry[1]))
    .map(([currency, amount]) => formatMoney(amount, currency))
    .join(' · ');
  const zeroRate = sessionModel
    ? resolveTokenRate(usage.pricing, sessionModel.provider, sessionModel.id)
    : null;
  const cost = displayedCost || (zeroRate ? formatMoney(0, zeroRate.currency) : '—');
  const models = usage.models.length
    ? usage.models.join('、')
    : sessionModel
      ? `${sessionModel.provider}/${sessionModel.id}`
      : t('input.usageNoCalls');
  const sources = usage.sources.length
    ? usage.sources.join('；')
    : t('input.usageNoPricing');

  return (
    <div className={styles['usage-stats']} aria-label={t('input.usageAriaLabel')}>
      <UsageValue
        label={t('input.usageInput')}
        value={formatCompactTokens(usage.input)}
        detail={`${formatExactTokens(usage.input)} tokens. ${t('input.usageScopeNote')}`}
      />
      <UsageValue
        label={t('input.usageOutput')}
        value={formatCompactTokens(usage.output)}
        detail={`${formatExactTokens(usage.output)} tokens. ${t('input.usageScopeNote')}`}
      />
      <UsageValue
        label={t('input.usageCache')}
        value={formatCompactTokens(usage.cache)}
        detail={`${formatExactTokens(usage.cache)} tokens · ${cacheRatio.toFixed(1)}%`}
      />
      <UsageValue
        label={t('input.usageCost')}
        value={cost}
        detail={`${t('input.usageModels')}: ${models}. ${sources}. ${t('input.usageBillingNote')}`}
      />
    </div>
  );
}
