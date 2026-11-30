import React, { useState, useEffect, useCallback, useRef } from 'react';

export interface ModelOption {
  label: string;
  id: string;
  displayName?: string;
  name?: string;
  config?: any;
}

// Fallback Safe-Array Shield: current active working Google AI Studio chat models
export const FALLBACK_OPERATIONAL_MODELS: ModelOption[] = [
  { label: 'Gemini 4 Neon', id: 'gemini-4-neon' },
  { label: 'Gemini 4 Hydrogen', id: 'gemini-4-hydrogen' },
  { label: 'Gemini 4 Carbon', id: 'gemini-4-carbon' },
  { label: 'Gemini 4 Argon', id: 'gemini-4-argon' },
  { label: 'Gemini 3.5 Flash Lite', id: 'gemini-3.5-flash-lite' },
  { label: 'Gemini Flash Latest', id: 'gemini-flash-latest' },
];

export interface ModelSelectorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  onModelsLoaded?: (models: ModelOption[]) => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  className = '',
  id = 'gemini-model-select',
  onModelsLoaded
}) => {
  const [models, setModels] = useState<ModelOption[]>(FALLBACK_OPERATIONAL_MODELS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const latestValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onModelsLoadedRef = useRef(onModelsLoaded);

  latestValueRef.current = value;
  onChangeRef.current = onChange;
  onModelsLoadedRef.current = onModelsLoaded;

  const fetchModels = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/models');
      if (!res.ok) {
        throw new Error(`Failed to fetch models: HTTP ${res.status}`);
      }
      const data = await res.json();
      const incomingModels = Array.isArray(data)
        ? data
        : (Array.isArray(data?.models) ? data.models : []);

      const nextList: ModelOption[] = incomingModels && incomingModels.length > 0
        ? incomingModels.map((m: any) => ({
            label: m.label || m.displayName || m.id,
            id: m.id || m.name,
            displayName: m.displayName || m.label,
            name: m.name || m.id,
            config: m.config
          }))
        : FALLBACK_OPERATIONAL_MODELS;

      setModels(nextList);

      // Auto-switch if current selected model was auto-removed (no longer working)
      const currentMatch = nextList.find(
        m => m.id === latestValueRef.current || m.label === latestValueRef.current
      );
      if (!currentMatch && nextList.length > 0) {
        onChangeRef.current(nextList[0].id);
      }

      if (onModelsLoadedRef.current) {
        onModelsLoadedRef.current(nextList);
      }
    } catch (err) {
      console.warn('[ModelSelector] Model sync fallback engaged:', err);
      setModels(FALLBACK_OPERATIONAL_MODELS);
      const currentMatch = FALLBACK_OPERATIONAL_MODELS.find(
        m => m.id === latestValueRef.current || m.label === latestValueRef.current
      );
      if (!currentMatch && FALLBACK_OPERATIONAL_MODELS.length > 0) {
        onChangeRef.current(FALLBACK_OPERATIONAL_MODELS[0].id);
      }
      if (onModelsLoadedRef.current) {
        onModelsLoadedRef.current(FALLBACK_OPERATIONAL_MODELS);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModels();

    const handleRefreshEvent = () => {
      fetchModels();
    };

    window.addEventListener('gemini-models-updated', handleRefreshEvent);
    const intervalId = setInterval(fetchModels, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('gemini-models-updated', handleRefreshEvent);
      clearInterval(intervalId);
    };
  }, [fetchModels]);

  const controlledValue = models.find(m => m.id === value || m.label === value)?.id || models[0]?.id || value;

  return (
    <select
      id={id}
      value={controlledValue}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled || (isLoading && models.length === 0)}
      className={className || "w-full text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"}
    >
      {models.map((m) => (
        <option key={m.id} value={m.id}>
          {m.label}
        </option>
      ))}
    </select>
  );
};

export default ModelSelector;
