/**
 * Optional Layer 2: Browser-local AI model helper using Transformers.js (Apache-2.0).
 *
 * ZERO COST:
 * - No API key, no subscription, no paid backend, no billing account.
 * - Optional opt-in only: core Fluent Lab runs 100% offline immediately via Layer 1 (`localEngine.ts`).
 * - When enabled by the user, downloads a tiny quantized open-weight model once directly
 *   into browser cache (Cache API / IndexedDB managed by Transformers.js) and runs on-device.
 */

export interface LocalModelCompatibility {
  webGPU: boolean;
  webAssembly: boolean;
  cacheAPI: boolean;
  online: boolean;
  deviceMemoryGB: number | null;
  cores: number | null;
  isMobileLikely: boolean;
  recommendation: 'recommended' | 'possible-slow' | 'not-recommended';
  reason: string;
}

export interface LocalModelInfo {
  id: string;
  label: string;
  license: string;
  approxSizeMB: number;
  description: string;
}

export const OPTIONAL_LOCAL_MODEL: LocalModelInfo = {
  id: 'HuggingFaceTB/SmolLM2-135M-Instruct',
  label: 'SmolLM2 135M Instruct (quantized q4)',
  license: 'Apache-2.0 (free open weights)',
  approxSizeMB: 105,
  description: 'Compact browser model for freer conversational phrasing. Never required — Layer 1 tutor handles all exercises offline immediately.',
};

export type LocalModelStatus = 'idle' | 'loading' | 'ready' | 'error';

interface ModelState {
  status: LocalModelStatus;
  progress: number;
  message: string;
  backend: 'webgpu' | 'wasm' | null;
}

let generatorPipeline: ((prompt: string, opts?: Record<string, unknown>) => Promise<Array<{ generated_text?: string }>>) | null = null;
let currentState: ModelState = {
  status: 'idle',
  progress: 0,
  message: 'Not downloaded yet — using fast Layer 1 local engine (€0).',
  backend: null,
};

const listeners = new Set<(s: ModelState) => void>();

function notify() {
  listeners.forEach((fn) => fn({ ...currentState }));
}

export function subscribeLocalModel(fn: (s: ModelState) => void): () => void {
  listeners.add(fn);
  fn({ ...currentState });
  return () => listeners.delete(fn);
}

export function getLocalModelState(): ModelState {
  return { ...currentState };
}

export function detectLocalModelCompatibility(): LocalModelCompatibility {
  const hasWindow = typeof window !== 'undefined';
  const nav = hasWindow ? (navigator as Navigator & { gpu?: unknown; deviceMemory?: number }) : null;
  const webGPU = Boolean(nav && 'gpu' in nav && nav.gpu);
  const webAssembly = typeof WebAssembly === 'object';
  const cacheAPI = hasWindow && 'caches' in window;
  const online = hasWindow ? navigator.onLine : false;
  const deviceMemoryGB = nav?.deviceMemory ?? null;
  const cores = nav?.hardwareConcurrency ?? null;
  const ua = hasWindow ? navigator.userAgent.toLowerCase() : '';
  const isMobileLikely = /android|iphone|ipad|ipod|mobile/.test(ua);

  let recommendation: LocalModelCompatibility['recommendation'] = 'possible-slow';
  let reason = 'Runs via WebAssembly fallback (slower than WebGPU, works best on desktop).';

  if (!webAssembly) {
    recommendation = 'not-recommended';
    reason = 'WebAssembly is unavailable in this browser. Layer 1 local engine remains 100% active.';
  } else if (isMobileLikely && (deviceMemoryGB !== null && deviceMemoryGB < 4)) {
    recommendation = 'not-recommended';
    reason = 'Low memory mobile device detected — skip the 105 MB model download to stay snappy.';
  } else if (webGPU && !isMobileLikely && (deviceMemoryGB === null || deviceMemoryGB >= 4)) {
    recommendation = 'recommended';
    reason = 'WebGPU detected on desktop — ideal for smooth on-device inference.';
  } else if (isMobileLikely) {
    recommendation = 'possible-slow';
    reason = 'Mobile browser detected — download (~105 MB) is optional and may feel slower.';
  }

  return {
    webGPU,
    webAssembly,
    cacheAPI,
    online,
    deviceMemoryGB,
    cores,
    isMobileLikely,
    recommendation,
    reason,
  };
}

export async function loadOptionalLocalModel(): Promise<boolean> {
  if (generatorPipeline && currentState.status === 'ready') return true;
  const compat = detectLocalModelCompatibility();
  if (!compat.webAssembly) {
    currentState = {
      status: 'error',
      progress: 0,
      message: 'WebAssembly is not supported here. Continuing with Layer 1 local engine.',
      backend: null,
    };
    notify();
    return false;
  }
  if (!compat.online && !compat.cacheAPI) {
    currentState = {
      status: 'error',
      progress: 0,
      message: 'Connect briefly once to cache the open-weight model files.',
      backend: null,
    };
    notify();
    return false;
  }

  currentState = {
    status: 'loading',
    progress: 5,
    message: 'Loading Transformers.js runtime (Apache-2.0, free CDN)…',
    backend: compat.webGPU ? 'webgpu' : 'wasm',
  };
  notify();

  try {
    // Dynamic ESM import keeps the core bundle lean and zero-cost
    const cdnUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/+esm';
    const mod = (await import(/* @vite-ignore */ cdnUrl)) as {
      pipeline: (
        task: string,
        model: string,
        options?: Record<string, unknown>
      ) => Promise<(prompt: string, opts?: Record<string, unknown>) => Promise<Array<{ generated_text?: string }>>>;
      env?: { allowLocalModels?: boolean; useBrowserCache?: boolean };
    };

    if (mod.env) {
      mod.env.allowLocalModels = false;
      mod.env.useBrowserCache = true;
    }

    const device = compat.webGPU ? 'webgpu' : 'wasm';
    const pipe = await mod.pipeline('text-generation', OPTIONAL_LOCAL_MODEL.id, {
      device,
      dtype: 'q4',
      progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
        if (typeof info.progress === 'number') {
          currentState = {
            status: 'loading',
            progress: Math.min(99, Math.max(5, Math.round(info.progress))),
            message: `Downloading ${info.file ? info.file.split('/').pop() : 'model weights'} (${Math.round(info.progress)}%)…`,
            backend: device,
          };
          notify();
        }
      },
    });

    generatorPipeline = pipe;
    currentState = {
      status: 'ready',
      progress: 100,
      message: `Local AI ready on ${device.toUpperCase()} — cached privately on this device (€0).`,
      backend: device,
    };
    notify();
    return true;
  } catch {
    currentState = {
      status: 'error',
      progress: 0,
      message: 'Could not load the optional model right now (offline or blocked by browser). Layer 1 local tutor works seamlessly.',
      backend: null,
    };
    notify();
    return false;
  }
}

export async function generateWithOptionalLocalModel(systemPrompt: string, userMessage: string): Promise<string | null> {
  if (!generatorPipeline || currentState.status !== 'ready') return null;
  try {
    const prompt = `<|im_start|>system\n${systemPrompt}<|im_end|>\n<|im_start|>user\n${userMessage}<|im_end|>\n<|im_start|>assistant\n`;
    const out = await generatorPipeline(prompt, {
      max_new_tokens: 85,
      temperature: 0.7,
      do_sample: true,
      return_full_text: false,
    });
    const text = (out?.[0]?.generated_text || '').replace(/<\|im_end\|>/g, '').trim();
    return text.length >= 10 ? text : null;
  } catch {
    return null;
  }
}

export async function clearCachedLocalModel(): Promise<void> {
  generatorPipeline = null;
  if (typeof window !== 'undefined' && 'caches' in window) {
    const keys = await window.caches.keys();
    for (const k of keys) {
      if (k.toLowerCase().includes('transformers') || k.toLowerCase().includes('huggingface')) {
        await window.caches.delete(k);
      }
    }
  }
  currentState = {
    status: 'idle',
    progress: 0,
    message: 'Cached model cleared. Using fast Layer 1 local engine (€0).',
    backend: null,
  };
  notify();
}
