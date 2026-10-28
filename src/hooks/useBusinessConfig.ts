"use client";

import { useEffect, useState } from "react";
import {
  getDefaultBusinessConfig,
  type BusinessConfigDomainId,
  type UiLabelsConfig,
} from "@/config/business-config";

const cache = new Map<string, unknown>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Set<(domain: BusinessConfigDomainId, config: unknown) => void>();

async function fetchConfig<T>(domain: BusinessConfigDomainId): Promise<T> {
  if (cache.has(domain)) return cache.get(domain) as T;
  if (inflight.has(domain)) return inflight.get(domain) as Promise<T>;

  const promise = fetch(`/api/business-config?domain=${domain}`, { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      const config = json?.config ?? getDefaultBusinessConfig(domain);
      cache.set(domain, config);
      return config;
    })
    .catch(() => getDefaultBusinessConfig(domain))
    .finally(() => {
      inflight.delete(domain);
    });

  inflight.set(domain, promise);
  return promise as Promise<T>;
}

export function useBusinessConfig<T = unknown>(domain: BusinessConfigDomainId) {
  const [config, setConfig] = useState<T>(
    (cache.get(domain) as T) ?? (getDefaultBusinessConfig(domain) as T)
  );
  const [loading, setLoading] = useState(!cache.has(domain));

  useEffect(() => {
    let active = true;
    fetchConfig<T>(domain).then((next) => {
      if (!active) return;
      setConfig(next);
      setLoading(false);
    });

    const listener = (changedDomain: BusinessConfigDomainId, next: unknown) => {
      if (active && changedDomain === domain) setConfig(next as T);
    };
    listeners.add(listener);
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, [domain]);

  return { config, loading };
}

export async function refreshBusinessConfig(domain?: BusinessConfigDomainId): Promise<void> {
  const domains = domain
    ? [domain]
    : (Array.from(cache.keys()) as BusinessConfigDomainId[]);
  for (const item of domains) cache.delete(item);
  for (const item of domains) {
    const next = await fetchConfig(item);
    listeners.forEach((listener) => listener(item, next));
  }
}

export function useLabels() {
  const { config } = useBusinessConfig<UiLabelsConfig>("uiLabels");
  return (key: string, fallback?: string) => config.labels?.[key] || fallback || key;
}
