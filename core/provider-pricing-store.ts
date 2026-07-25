import fs from 'fs';
import path from 'path';
import { atomicWriteSync } from '../shared/safe-fs.ts';
import {
  DEFAULT_PROVIDER_PRICING_CATALOG,
  mergeProviderPricing,
  type ProviderPricingCatalog,
} from '../shared/provider-pricing.ts';

export const PROVIDER_PRICING_FILE = 'provider-pricing.json';

function readJsonWithoutBom(filePath: string): unknown {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw.charCodeAt(0) === 0xFEFF ? raw.slice(1) : raw);
}

export class ProviderPricingStore {
  readonly catalogPath: string;

  constructor(hanakoHome: string) {
    if (!hanakoHome) throw new Error('ProviderPricingStore requires hanakoHome');
    this.catalogPath = path.join(hanakoHome, PROVIDER_PRICING_FILE);
  }

  load(): ProviderPricingCatalog {
    let local: Partial<ProviderPricingCatalog> | null = null;
    try {
      local = readJsonWithoutBom(this.catalogPath) as Partial<ProviderPricingCatalog>;
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
    }

    const merged = mergeProviderPricing(DEFAULT_PROVIDER_PRICING_CATALOG, local);
    const serialized = `${JSON.stringify(merged, null, 2)}\n`;
    const current = fs.existsSync(this.catalogPath)
      ? fs.readFileSync(this.catalogPath, 'utf8').replace(/^\uFEFF/, '')
      : null;
    if (current !== serialized) atomicWriteSync(this.catalogPath, serialized);
    return merged;
  }
}
