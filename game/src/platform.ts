const memStore = new Map<string, string>();

interface LegacyStorageBridge {
  set?(key: string, value: unknown): Promise<unknown>;
  get?<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
  setItem?(key: string, value: string): Promise<void>;
  getItem?(key: string): Promise<string | null>;
}

export async function saveSetting(key: string, value: string): Promise<void> {
  memStore.set(key, value);
  try {
    const pf = window.pillowfort?.storage as LegacyStorageBridge | undefined;
    if (pf?.set) {
      await pf.set(key, value);
    } else if (pf?.setItem) {
      await pf.setItem(key, value);
    }
  } catch {
    // Ignore storage bridge errors
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Sandboxed iframe fallback stays in memStore / pillowfort.storage
  }
}

export function loadSettingSync(key: string): string | null {
  try {
    const val = window.localStorage.getItem(key);
    if (val !== null) {
      memStore.set(key, val);
      return val;
    }
  } catch {
    // Ignore SecurityError in sandboxed frames
  }
  return memStore.get(key) ?? null;
}

export async function loadSetting(key: string): Promise<string | null> {
  try {
    const pf = window.pillowfort?.storage as LegacyStorageBridge | undefined;
    if (pf?.get) {
      const val = await Promise.race([
        pf.get<string>(key, null as unknown as string),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 250)),
      ]);
      if (typeof val === 'string') {
        memStore.set(key, val);
        return val;
      }
      if (val !== null && typeof val === 'object') {
        const serialized = JSON.stringify(val);
        memStore.set(key, serialized);
        return serialized;
      }
    } else if (pf?.getItem) {
      const val = await Promise.race([
        pf.getItem(key),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 250)),
      ]);
      if (val !== null) {
        memStore.set(key, val);
        return val;
      }
    }
  } catch {
    // Ignore storage bridge errors
  }
  return loadSettingSync(key);
}
