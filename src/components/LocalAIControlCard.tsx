import { useEffect, useState } from 'react';
import { Cpu, Download, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import {
  clearCachedLocalModel,
  detectLocalModelCompatibility,
  getLocalModelState,
  loadOptionalLocalModel,
  OPTIONAL_LOCAL_MODEL,
  subscribeLocalModel,
} from '../lib/localModel';

export function LocalAIControlCard() {
  const [modelState, setModelState] = useState(getLocalModelState);
  const compat = detectLocalModelCompatibility();

  useEffect(() => {
    return subscribeLocalModel(setModelState);
  }, []);

  return (
    <div className="rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-5 sm:p-6 shadow-card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#3B6200] dark:text-[#C7F36B]">
            <ShieldCheck className="w-4 h-4" />
            Zero-cost local intelligence (€0)
          </div>
          <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white">
            Two-layer on-device AI engine
          </h2>
        </div>
        <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-xl bg-[#F0FBD4] dark:bg-[#233217] text-[#2E4F00] dark:text-[#C7F36B]">
          {modelState.status === 'ready' ? 'Layer 1 + Layer 2' : 'Layer 1 active'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-1">
          <p className="font-bold text-[#151B35] dark:text-white">Layer 1 · Built-in learning engine</p>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            Always active offline: Spanish-to-English rule-based error detection, adaptive roleplay/debate scenarios, mini-dictionary, SM-2 review, and evidence-based reports. No download needed.
          </p>
        </div>

        <div className="rounded-2xl bg-[#EFEDFF]/70 dark:bg-[#231F4D] p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-[#151B35] dark:text-white inline-flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#8067F8]" /> Layer 2 · Optional local LLM
            </p>
            <span className="font-mono text-[10px] text-[#5A3FE0] dark:text-[#C5B9FF]">
              ~{OPTIONAL_LOCAL_MODEL.approxSizeMB} MB
            </span>
          </div>
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
            {OPTIONAL_LOCAL_MODEL.label} · {OPTIONAL_LOCAL_MODEL.license}. Runs directly inside your browser via Transformers.js — zero API keys or billing.
          </p>
          <p className="text-[11px] text-[#5A3FE0] dark:text-[#C5B9FF]">
            {compat.webGPU ? 'WebGPU supported' : 'WebGPU unavailable (WASM fallback)'}
            {compat.deviceMemoryGB ? ` · ${compat.deviceMemoryGB} GB RAM detected` : ''}
            {compat.isMobileLikely ? ' · Mobile device' : ' · Desktop'}
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        <strong>Device advice:</strong> {compat.reason}
      </p>

      {modelState.status === 'loading' && (
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#8067F8] transition-all duration-300"
              style={{ width: `${modelState.progress}%` }}
            />
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{modelState.message}</p>
        </div>
      )}

      {modelState.status !== 'loading' && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{modelState.message}</p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {modelState.status !== 'ready' ? (
          <button
            onClick={() => void loadOptionalLocalModel()}
            disabled={modelState.status === 'loading' || !compat.webAssembly}
            className="min-h-[40px] px-4 rounded-xl bg-[#151B35] dark:bg-[#8067F8] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer btn-press disabled:opacity-50"
          >
            {modelState.status === 'loading' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {modelState.status === 'loading'
              ? `Downloading (${modelState.progress}%)…`
              : `Enable optional local model (~${OPTIONAL_LOCAL_MODEL.approxSizeMB} MB)`}
          </button>
        ) : (
          <button
            onClick={() => void clearCachedLocalModel()}
            className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-2 cursor-pointer hover:text-[#D94D38]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove cached model
          </button>
        )}
      </div>
    </div>
  );
}
