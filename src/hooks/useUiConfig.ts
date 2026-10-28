"use client";

import { useEffect, useState } from "react";
import { DEFAULT_UI_CONFIG, type ResolvedUiConfig } from "@/config/ui-default";

let cache: ResolvedUiConfig | null = null;
let inflight: Promise<ResolvedUiConfig> | null = null;
const listeners = new Set<(config: ResolvedUiConfig) => void>();

async function fetchConfig(): Promise<ResolvedUiConfig> {
  if (cache) return cache;
  if (inflight) return inflight;

  inflight = fetch("/api/ui/config", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      const config = json?.config;
      if (config && Array.isArray(config.apps) && config.branding) {
        cache = config as ResolvedUiConfig;
        return cache;
      }
      return DEFAULT_UI_CONFIG;
    })
    .catch(() => DEFAULT_UI_CONFIG)
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function useUiConfig() {
  const [config, setConfig] = useState<ResolvedUiConfig>(cache || DEFAULT_UI_CONFIG);
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    let active = true;
    fetchConfig().then((next) => {
      if (!active) return;
      setConfig(next);
      setLoading(false);
    });

    const listener = (next: ResolvedUiConfig) => {
      if (active) setConfig(next);
    };
    listeners.add(listener);
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);

  return { config, loading };
}

/** Gọi sau khi lưu cấu hình để mọi component đang mở nhận bản mới. */
export async function refreshUiConfig(): Promise<ResolvedUiConfig> {
  cache = null;
  inflight = null;
  const next = await fetchConfig();
  listeners.forEach((listener) => listener(next));
  return next;
}
