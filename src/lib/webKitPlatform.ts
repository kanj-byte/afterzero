interface HostStorage {
  get?: (key: string, defaultValue: unknown) => unknown | Promise<unknown>;
  set?: (key: string, value: unknown) => unknown | Promise<unknown>;
  delete?: (key: string) => void | Promise<void>;
  onAutoSave?: (
    callback: (reason: string) => unknown | Promise<unknown>,
    options?: AutoSaveOptions
  ) => () => void;
}

interface PillowfortHost {
  storage?: HostStorage;
  gamepad?: {
    setControls: (controls: TouchControlsConfig | null) => void;
  };
}

export interface AutoSaveOptions {
  key?: string;
  intervalMs?: number;
}

export interface TouchButtonConfig {
  label: string;
  key: string;
}

export interface TouchControlsConfig {
  dpad?: 'wasd' | 'arrows';
  a?: TouchButtonConfig;
  b?: TouchButtonConfig;
  x?: TouchButtonConfig;
  y?: TouchButtonConfig;
  look?: (dx: number, dy: number) => void;
}

const HOST_STORAGE_TIMEOUT_MS = 2000;
const timedOutStorages = new WeakSet<HostStorage>();

function getPillowfort(): PillowfortHost | undefined {
  return (globalThis as unknown as { pillowfort?: PillowfortHost }).pillowfort;
}

function callHostStorage<T>(storage: HostStorage, fn: () => T | Promise<T>): Promise<T> {
  if (timedOutStorages.has(storage)) {
    return Promise.reject(new Error('Host storage timed out'));
  }
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      timedOutStorages.add(storage);
      reject(new Error('Host storage timed out'));
    }, HOST_STORAGE_TIMEOUT_MS);

    Promise.resolve()
      .then(fn)
      .then(
        (value) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(value);
          }
        },
        (err) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      );
  });
}

function readLocalStorage<T>(key: string, defaultValue: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw === null || raw === undefined) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

function writeLocalStorage(key: string, value: unknown): void {
  try {
    if (value === undefined) {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    const serialized = JSON.stringify(value);
    if (serialized !== undefined) {
      globalThis.localStorage?.setItem(key, serialized);
    }
  } catch {
    // ignore storage errors
  }
}

export async function loadState<T>(key: string, defaultValue: T): Promise<T> {
  const storage = getPillowfort()?.storage;
  if (storage?.get) {
    try {
      const value = await callHostStorage(storage, () => storage.get!(key, defaultValue));
      return value === null || value === undefined ? defaultValue : (value as T);
    } catch {
      // fall back to localStorage
    }
  }
  return readLocalStorage(key, defaultValue);
}

export async function saveState<T>(key: string, value: T): Promise<T> {
  const storage = getPillowfort()?.storage;
  if (storage?.set) {
    try {
      const saved = await callHostStorage(storage, () => storage.set!(key, value));
      return saved as T;
    } catch {
      // fall back to localStorage
    }
  }
  writeLocalStorage(key, value);
  return value;
}

export async function deleteState(key: string): Promise<void> {
  const storage = getPillowfort()?.storage;
  if (storage?.delete) {
    try {
      await callHostStorage(storage, () => storage.delete!(key));
      return;
    } catch {
      // fall back to localStorage
    }
  }
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // ignore
  }
}

function mirrorAutoSaveToLocalStorage(data: unknown, options: AutoSaveOptions): void {
  if (data === undefined || data === null) return;
  if (options.key) {
    writeLocalStorage(options.key, data);
  } else if (typeof data === 'object' && !Array.isArray(data)) {
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (v !== undefined) writeLocalStorage(k, v);
    }
  }
}

async function persistAutoSaveResult(data: unknown, options: AutoSaveOptions): Promise<void> {
  if (data === undefined || data === null) return;
  if (options.key) {
    await saveState(options.key, data);
  } else if (typeof data === 'object' && !Array.isArray(data)) {
    await Promise.all(
      Object.entries(data as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => saveState(k, v))
    );
  }
}

export function registerAutoSave(
  callback: (reason: string) => unknown | Promise<unknown>,
  options: AutoSaveOptions = {}
): () => void {
  const storage = getPillowfort()?.storage;
  if (storage?.onAutoSave && !timedOutStorages.has(storage)) {
    return storage.onAutoSave(async (reason) => {
      const data = await callback(reason);
      if (timedOutStorages.has(storage)) {
        await persistAutoSaveResult(data, options);
        return undefined;
      }
      mirrorAutoSaveToLocalStorage(data, options);
      return data;
    }, options);
  }

  let disposed = false;
  const run = async (reason: string) => {
    if (disposed) return;
    try {
      const data = await callback(reason);
      await persistAutoSaveResult(data, options);
    } catch {
      // ignore autosave failures
    }
  };

  const abort = new AbortController();
  const listenerOpts = { signal: abort.signal };
  const doc = globalThis.document;
  const win = globalThis.window;

  doc?.addEventListener(
    'visibilitychange',
    () => {
      if (doc.visibilityState === 'hidden') void run('visibilitychange');
    },
    listenerOpts
  );
  win?.addEventListener('pagehide', () => void run('pagehide'), listenerOpts);

  const rawInterval = options.intervalMs ?? 10000;
  let timer: ReturnType<typeof setInterval> | null = null;
  if (Number.isFinite(rawInterval) && rawInterval > 0) {
    const clampedMs = Math.max(1000, rawInterval);
    timer = setInterval(() => void run('interval'), clampedMs);
  }

  return () => {
    disposed = true;
    abort.abort();
    if (timer !== null) clearInterval(timer);
  };
}

export function setTouchControls(controls: TouchControlsConfig | null): void {
  try {
    getPillowfort()?.gamepad?.setControls(controls);
  } catch {
    // ignore if touch-gamepad bridge is absent
  }
}
