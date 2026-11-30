import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  RefreshCw,
  CheckSquare,
  Square,
  Save,
  Cpu,
  Check,
  ShieldCheck
} from 'lucide-react';
import { AIRegisterOcrVector } from './EducationalVectors';

interface GeminiModelItem {
  id: string;
  rawName?: string;
  displayName?: string;
  label?: string;
  family?: string;
  version?: number;
  releaseStatus?: string;
  priority?: number;
  status?: string;
  isAvailable?: boolean;
  description?: string;
}

interface GlobalAiModelProvisioningCardProps {
  onNotification?: (type: 'success' | 'error' | 'info' | 'warning', message: string) => void;
}

export const GlobalAiModelProvisioningCard: React.FC<GlobalAiModelProvisioningCardProps> = ({ onNotification }) => {
  const [allModels, setAllModels] = useState<GeminiModelItem[]>([]);
  const [enabledModelIds, setEnabledModelIds] = useState<string[]>([]);
  const [preferredModelId, setPreferredModelId] = useState<string>('gemini-4-neon');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const applyRegistryData = useCallback((data: any) => {
    const modelsList: GeminiModelItem[] = data.activeModels || data.allModels || [];
    setAllModels(modelsList);

    const validIds = new Set(modelsList.map(m => m.id));
    if (Array.isArray(data.enabledModelIds) && data.enabledModelIds.length > 0) {
      const filteredEnabled = data.enabledModelIds.filter((id: string) => validIds.has(id));
      setEnabledModelIds(filteredEnabled.length > 0 ? filteredEnabled : modelsList.map(m => m.id));
    } else {
      setEnabledModelIds(modelsList.map(m => m.id));
    }

    if (data.preferredModelId && validIds.has(data.preferredModelId)) {
      setPreferredModelId(data.preferredModelId);
    } else if (modelsList.length > 0) {
      setPreferredModelId(modelsList[0].id);
    }
  }, []);

  const fetchModelRegistry = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/gemini/models');
      if (res.ok) {
        const data = await res.json();
        applyRegistryData(data);
      }
    } catch (err) {
      console.error('Failed to load Gemini model registry:', err);
    } finally {
      setIsLoading(false);
    }
  }, [applyRegistryData]);

  useEffect(() => {
    fetchModelRegistry();

    const handleModelsUpdated = () => {
      fetchModelRegistry();
    };
    window.addEventListener('gemini-models-updated', handleModelsUpdated);
    return () => {
      window.removeEventListener('gemini-models-updated', handleModelsUpdated);
    };
  }, [fetchModelRegistry]);

  const handleRefreshMatrix = async () => {
    setIsRefreshing(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/gemini/models/refresh', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        applyRegistryData(data);
        window.dispatchEvent(new Event('gemini-models-updated'));
        setStatusMessage('Working AI Studio chat models synchronized.');
        if (onNotification) {
          onNotification('info', 'Working AI Studio chat models synchronized.');
        }
      }
    } catch (err) {
      console.error('Failed to refresh model matrix:', err);
      setStatusMessage('Error syncing working chat models.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleModel = (id: string) => {
    setEnabledModelIds(prev => {
      if (prev.includes(id)) {
        if (prev.length <= 1) {
          if (onNotification) onNotification('warning', 'At least one working model must remain provisioned.');
          return prev;
        }
        return prev.filter(mId => mId !== id);
      }
      return [...prev, id];
    });
  };

  const handleSelectAll = () => {
    setEnabledModelIds(allModels.map(m => m.id));
  };

  const handleDeselectAll = () => {
    if (preferredModelId && allModels.some(m => m.id === preferredModelId)) {
      setEnabledModelIds([preferredModelId]);
    } else if (allModels.length > 0) {
      setEnabledModelIds([allModels[0].id]);
    }
  };

  const handleSaveProvisioning = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/gemini/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabledModelIds,
          preferredModelId
        })
      });

      if (res.ok) {
        await res.json();
        setStatusMessage(`Provisioned Models saved (${enabledModelIds.length} active across app).`);
        window.dispatchEvent(new Event('gemini-models-updated'));
        if (onNotification) {
          onNotification('success', `Provisioned Models saved. ${enabledModelIds.length} working models active across app.`);
        }
      } else {
        throw new Error('Server returned non-ok response');
      }
    } catch (err) {
      console.error('Failed to save model configuration:', err);
      setStatusMessage('Failed to save provisioned models. Please try again.');
      if (onNotification) {
        onNotification('error', 'Failed to save provisioned models.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <AIRegisterOcrVector className="w-11 h-11 shrink-0 drop-shadow-sm" />
          <div>
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
              Global AI Model &amp; API Provisioning
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Currently working Google AI Studio chat models — auto-updated and auto-pruned.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshMatrix}
          disabled={isRefreshing}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          title="Sync working chat models from Google AI Studio"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
          <span>{isRefreshing ? 'Syncing...' : 'Sync Models'}</span>
        </button>
      </div>

      {/* Provisioned Models Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>Provisioned Models:</span>
          <span className="text-blue-600 dark:text-blue-400 font-mono">
            {enabledModelIds.length} / {allModels.length} Active
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={handleSelectAll}
            className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 hover:underline cursor-pointer"
          >
            Select All
          </button>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <button
            type="button"
            onClick={handleDeselectAll}
            className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:underline cursor-pointer"
          >
            Deselect All
          </button>
        </div>
      </div>

      {/* Provisioned Models Grid */}
      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-500" />
          <span>Loading working chat models from AI Studio...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {allModels.map(model => {
            const isChecked = enabledModelIds.includes(model.id);
            const isPrimary = preferredModelId === model.id;
            const displayName = model.displayName || model.label || model.id;

            return (
              <div
                key={model.id}
                onClick={() => handleToggleModel(model.id)}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                  isChecked
                    ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800 shadow-xs'
                    : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60 hover:opacity-100'
                }`}
              >
                <div className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400">
                  {isChecked ? (
                    <CheckSquare className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-400 dark:text-slate-600" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {displayName}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      {model.releaseStatus && (
                        <span>{model.releaseStatus}</span>
                      )}
                      {model.releaseStatus && <span aria-hidden="true">·</span>}
                      <span>{model.family || 'flash'}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-1">
                    <code className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      {model.id}
                    </code>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreferredModelId(model.id);
                        if (!enabledModelIds.includes(model.id)) {
                          setEnabledModelIds(prev => [...prev, model.id]);
                        }
                      }}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                        isPrimary
                          ? 'bg-blue-600 text-white font-extrabold'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                      title="Set as primary default model for AUTO mode"
                    >
                      {isPrimary && <Check className="w-3 h-3" />}
                      <span>{isPrimary ? 'Primary Default' : 'Set Primary'}</span>
                    </button>
                  </div>

                  {model.description && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 font-medium leading-normal">
                      {model.description}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Actions */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>Automatically adds newly working AI Studio chat models and removes retired models.</span>
        </div>

        <button
          type="button"
          onClick={handleSaveProvisioning}
          disabled={isSaving}
          className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving...' : 'Save Provisioned Models'}</span>
        </button>
      </div>

      {statusMessage && (
        <div className="p-3 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-xl text-xs text-blue-700 dark:text-blue-300 font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
    </div>
  );
};

export default GlobalAiModelProvisioningCard;
