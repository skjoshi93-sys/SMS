import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { getEffectiveGeminiApiKey } from './geminiApiKeyHelper';
import {
  GeminiModelInfo,
  GeminiModelRegistryState,
  GeminiModelCapabilities
} from '../types';

const REGISTRY_FILE = path.join(process.cwd(), 'data', 'gemini_model_registry.json');
const DISCOVERY_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes TTL for live auto-sync

// Current active Google AI Studio Chat models (exact baseline when offline/unauthenticated)
const BASELINE_SEED_MODELS: GeminiModelInfo[] = [
  {
    id: 'gemini-4-neon',
    rawName: 'models/gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    family: 'pro',
    version: 4.0,
    capabilities: {
      textGeneration: true,
      multimodal: true,
      structuredJson: true,
      streaming: true,
      documentUnderstanding: true
    },
    status: 'ACTIVE',
    releaseStatus: 'ga',
    priority: 140,
    lastDiscovered: Date.now(),
    lastValidated: Date.now(),
    fallbackEligibility: true,
    isAvailable: true,
    description: 'Default flagship Google AI Studio chat & multimodal model.'
  },
  {
    id: 'gemini-4-hydrogen',
    rawName: 'models/gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    family: 'flash',
    version: 4.0,
    capabilities: {
      textGeneration: true,
      multimodal: true,
      structuredJson: true,
      streaming: true,
      documentUnderstanding: true
    },
    status: 'ACTIVE',
    releaseStatus: 'ga',
    priority: 130,
    lastDiscovered: Date.now(),
    lastValidated: Date.now(),
    fallbackEligibility: true,
    isAvailable: true,
    description: 'Fast multimodal and chat model in Google AI Studio.'
  },
  {
    id: 'gemini-4-carbon',
    rawName: 'models/gemini-4-carbon',
    displayName: 'Gemini 4 Carbon',
    family: 'pro',
    version: 4.0,
    capabilities: {
      textGeneration: true,
      multimodal: true,
      structuredJson: true,
      streaming: true,
      documentUnderstanding: true
    },
    status: 'ACTIVE',
    releaseStatus: 'ga',
    priority: 125,
    lastDiscovered: Date.now(),
    lastValidated: Date.now(),
    fallbackEligibility: true,
    isAvailable: true,
    description: 'Deep reasoning flagship model for complex analysis.'
  },
  {
    id: 'gemini-4-argon',
    rawName: 'models/gemini-4-argon',
    displayName: 'Gemini 4 Argon',
    family: 'pro',
    version: 4.0,
    capabilities: {
      textGeneration: true,
      multimodal: true,
      structuredJson: true,
      streaming: true,
      documentUnderstanding: true
    },
    status: 'ACTIVE',
    releaseStatus: 'ga',
    priority: 120,
    lastDiscovered: Date.now(),
    lastValidated: Date.now(),
    fallbackEligibility: true,
    isAvailable: true,
    description: 'Advanced reasoning and complex document understanding model.'
  },
  {
    id: 'gemini-3.5-flash-lite',
    rawName: 'models/gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash Lite',
    family: 'flash-lite',
    version: 3.5,
    capabilities: {
      textGeneration: true,
      multimodal: true,
      structuredJson: true,
      streaming: true,
      documentUnderstanding: true
    },
    status: 'ACTIVE',
    releaseStatus: 'ga',
    priority: 115,
    lastDiscovered: Date.now(),
    lastValidated: Date.now(),
    fallbackEligibility: true,
    isAvailable: true,
    description: 'High-efficiency lightweight chat and multimodal model.'
  },
  {
    id: 'gemini-flash-latest',
    rawName: 'models/gemini-flash-latest',
    displayName: 'Gemini Flash Latest',
    family: 'flash',
    version: 999,
    capabilities: {
      textGeneration: true,
      multimodal: true,
      structuredJson: true,
      streaming: true,
      documentUnderstanding: true
    },
    status: 'ACTIVE',
    releaseStatus: 'latest',
    priority: 110,
    lastDiscovered: Date.now(),
    lastValidated: Date.now(),
    fallbackEligibility: true,
    isAvailable: true,
    description: 'Always points to the latest active Gemini Flash chat release in Google AI Studio.'
  }
];

export class GeminiModelManager {
  private static instance: GeminiModelManager;
  private registry: Map<string, GeminiModelInfo> = new Map();
  private enabledModelIds: string[] = [];
  private lastDiscoveryTime: number = 0;
  private lastValidationTime: number = 0;
  private lastDiscoverySource: 'official_api' | 'cached_registry' = 'cached_registry';
  private isDiscovering: boolean = false;
  private discoveryPromise: Promise<GeminiModelRegistryState> | null = null;
  private preferredModelId: string = 'gemini-4-neon';
  private logs: Array<{ timestamp: number; event: string; details: string }> = [];
  private transientFailureCooldowns: Map<string, number> = new Map();
  private rejectedApiKey: string | null = null;

  private constructor() {
    this.loadRegistry();
    if (this.registry.size === 0) {
      this.ensureBaselineModels();
    }
  }

  public static getInstance(): GeminiModelManager {
    if (!GeminiModelManager.instance) {
      GeminiModelManager.instance = new GeminiModelManager();
    }
    return GeminiModelManager.instance;
  }

  public setEnabledModels(ids: string[]) {
    if (Array.isArray(ids)) {
      this.enabledModelIds = ids;
      this.logEvent('PROVISIONING_UPDATE', `Updated enabled models matrix: ${ids.length} models selected.`);
      this.saveRegistry();
    }
  }

  public setPreferredModel(id: string) {
    if (id && typeof id === 'string') {
      const normalized = this.normalizeModelId(id);
      if (this.registry.has(normalized)) {
        this.preferredModelId = normalized;
        this.saveRegistry();
      }
    }
  }

  private logEvent(event: string, details: string, quiet: boolean = false) {
    const entry = { timestamp: Date.now(), event, details };
    this.logs.unshift(entry);
    if (this.logs.length > 200) {
      this.logs.pop();
    }
    if (!quiet) {
      console.log(`[GEMINI-LIFECYCLE] ${event}: ${details}`);
    }
  }

  /**
   * Loads registry cache from isolated local JSON file, purging any discontinued/non-working models.
   */
  private loadRegistry() {
    try {
      if (fs.existsSync(REGISTRY_FILE)) {
        const raw = fs.readFileSync(REGISTRY_FILE, 'utf-8');
        if (raw.trim()) {
          const parsed = JSON.parse(raw);
          const source = parsed.discoverySource === 'official_api' ? 'official_api' : 'cached_registry';

          if (source === 'official_api' && Array.isArray(parsed.models)) {
            parsed.models.forEach((m: GeminiModelInfo) => {
              if (
                m &&
                m.id &&
                m.status === 'ACTIVE' &&
                m.isAvailable &&
                this.isWorkingChatModelCandidate(m.id, m)
              ) {
                const normalizedId = this.normalizeModelId(m.id);
                this.registry.set(normalizedId, {
                  ...m,
                  id: normalizedId,
                  family: this.detectFamily(normalizedId),
                  priority: this.computePriority(
                    this.parseModelVersion(normalizedId),
                    this.detectFamily(normalizedId),
                    m.releaseStatus || 'ga',
                    normalizedId
                  )
                });
              }
            });
            this.lastDiscoveryTime = parsed.lastDiscoveryTime || 0;
            this.lastValidationTime = parsed.lastValidationTime || 0;
            this.lastDiscoverySource = source;
            this.logEvent('MODEL_REFRESH', `Loaded ${this.registry.size} active AI Studio chat models from verified cache.`);
          } else {
            // Seed from current active baseline when no live official_api sync was cached yet
            this.ensureBaselineModels();
          }

          if (parsed.preferredModelId && this.registry.has(this.normalizeModelId(parsed.preferredModelId))) {
            this.preferredModelId = this.normalizeModelId(parsed.preferredModelId);
          }
          if (Array.isArray(parsed.enabledModelIds)) {
            this.enabledModelIds = parsed.enabledModelIds
              .map((id: string) => this.normalizeModelId(id))
              .filter((id: string) => this.registry.has(id));
          }
        }
      }
    } catch (err: any) {
      console.warn('[GEMINI-LIFECYCLE] Failed to read cached registry, falling back to baseline seed:', err.message || err);
    }
  }

  /**
   * Saves registry state to isolated JSON file
   */
  private saveRegistry() {
    try {
      const dir = path.dirname(REGISTRY_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const data = {
        models: Array.from(this.registry.values()),
        lastDiscoveryTime: this.lastDiscoveryTime,
        lastValidationTime: this.lastValidationTime,
        discoverySource: this.lastDiscoverySource,
        preferredModelId: this.preferredModelId,
        enabledModelIds: this.enabledModelIds,
        updatedAt: Date.now()
      };
      fs.writeFileSync(REGISTRY_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err: any) {
      console.error('[GEMINI-LIFECYCLE] Failed to save model registry file:', err.message || err);
    }
  }

  /**
   * Ensures baseline working chat models exist when no live API discovery has succeeded yet
   */
  private ensureBaselineModels() {
    const baselineIds = new Set(BASELINE_SEED_MODELS.map(s => s.id));
    // Purge any stale/discontinued entries when falling back to baseline
    for (const id of Array.from(this.registry.keys())) {
      if (!baselineIds.has(id) || !this.isWorkingChatModelCandidate(id)) {
        this.registry.delete(id);
      }
    }
    for (const seed of BASELINE_SEED_MODELS) {
      if (!this.registry.has(seed.id)) {
        this.registry.set(seed.id, { ...seed });
      }
    }
    this.enabledModelIds = this.enabledModelIds.filter(id => this.registry.has(id));
    if (!this.registry.has(this.preferredModelId)) {
      this.preferredModelId = BASELINE_SEED_MODELS[0].id;
    }
  }

  /**
   * Extracts clean normalized model ID from raw API name
   */
  public normalizeModelId(name: string): string {
    return (name || '').replace(/^models\//, '').trim().toLowerCase();
  }

  /**
   * Formats human-friendly display name from model ID
   */
  public deriveDisplayName(modelId: string, apiDisplayName?: string): string {
    if (apiDisplayName && apiDisplayName.trim()) {
      return apiDisplayName.trim();
    }
    const clean = this.normalizeModelId(modelId);

    if (clean === 'gemini-flash-latest') return 'Gemini Flash Latest';
    if (clean === 'gemini-pro-latest') return 'Gemini Pro Latest';
    if (clean === 'gemini-flash-lite-latest') return 'Gemini Flash-Lite Latest';

    const parts = clean.split('-');
    const capitalized = parts.map(p => {
      if (p === 'gemini') return 'Gemini';
      if (/^\d+(\.\d+)?$/.test(p)) return p;
      return p.charAt(0).toUpperCase() + p.slice(1);
    });
    return capitalized.join(' ');
  }

  /**
   * Generic version parser from model ID
   */
  private parseModelVersion(modelId: string): number {
    const clean = this.normalizeModelId(modelId);
    if (clean.includes('latest')) return 999;
    const match = clean.match(/gemini-(\d+(?:\.\d+)?)/);
    if (match && match[1]) {
      const v = parseFloat(match[1]);
      return isNaN(v) ? 1.0 : v;
    }
    return 1.0;
  }

  /**
   * Identifies model family
   */
  private detectFamily(modelId: string): GeminiModelInfo['family'] {
    const clean = this.normalizeModelId(modelId);
    if (clean.includes('flash-lite')) return 'flash-lite';
    if (clean.includes('hydrogen') || clean.includes('flash')) return 'flash';
    if (
      clean.includes('neon') ||
      clean.includes('argon') ||
      clean.includes('carbon') ||
      clean.includes('pro')
    ) return 'pro';
    if (clean.includes('embedding')) return 'embedding';
    if (clean.includes('image')) return 'image';
    if (clean.includes('video') || clean.includes('veo') || clean.includes('omni')) return 'video';
    if (clean.includes('tts')) return 'tts';
    if (clean.includes('live')) return 'live';
    return 'other';
  }

  /**
   * Checks whether an API model entry represents an active, working Google AI Studio Chat model.
   * Strictly excludes older/superseded generations, dated snapshots, experimental builds, and non-chat modalities,
   * while automatically allowing current (v3.5+, v4.x, gemini-flash-latest) and future active Gemini chat releases.
   */
  private isWorkingChatModelCandidate(id: string, rawModel: any = {}): boolean {
    if (!id) return false;
    const clean = this.normalizeModelId(id);

    // Must be a Gemini model
    if (!clean.startsWith('gemini-')) return false;

    // Exclude deprecated/discontinued/legacy/snapshot models
    if (this.isDiscontinuedOrDeprecatedModel(clean, rawModel)) return false;

    // Exclude specialized non-chat modalities
    if (
      clean.includes('embedding') ||
      clean.includes('imagen') ||
      clean.includes('image') ||
      clean.includes('banana') ||
      clean.includes('tts') ||
      clean.includes('live') ||
      clean.includes('transcribe') ||
      clean.includes('translate') ||
      clean.includes('omni') ||
      clean.includes('veo') ||
      clean.includes('lyria') ||
      clean.includes('genie') ||
      clean.includes('decision') ||
      clean.includes('aqa') ||
      clean.includes('robotics') ||
      clean.includes('customtools') ||
      clean.includes('computer-use') ||
      clean.includes('audio') ||
      clean.includes('speech') ||
      clean.includes('dialog') ||
      clean.includes('music') ||
      clean.includes('bison') ||
      clean.includes('gecko') ||
      clean.includes('thinking') ||
      clean.includes('deep-research') ||
      clean.includes('learnlm') ||
      clean.includes('tuning') ||
      clean.includes('nano')
    ) {
      return false;
    }

    // Only keep active AI Studio chat aliases (gemini-flash-latest) or current/future active generations (>= 3.5)
    if (clean.includes('latest')) {
      if (clean !== 'gemini-flash-latest') {
        return false;
      }
    } else {
      const version = this.parseModelVersion(clean);
      if (version < 3.5) {
        return false;
      }
    }

    const actions: string[] = Array.isArray(rawModel.supportedActions)
      ? rawModel.supportedActions
      : (Array.isArray(rawModel.supportedGenerationMethods) ? rawModel.supportedGenerationMethods : []);

    if (actions.length > 0 && !actions.includes('generateContent')) {
      return false;
    }

    return true;
  }

  /**
   * Detects capabilities for a chat model from its ID, description, and API metadata
   */
  private detectCapabilities(modelId: string, description?: string, supportedActions?: string[]): GeminiModelCapabilities {
    const clean = this.normalizeModelId(modelId);
    const desc = (description || '').toLowerCase();
    const family = this.detectFamily(clean);
    const actions = supportedActions || [];

    const isNonChat = !this.isWorkingChatModelCandidate(clean, { description, supportedActions: actions });
    const hasGenerateAction = actions.length === 0 || actions.includes('generateContent');

    const textGeneration = !isNonChat && hasGenerateAction;
    const isMultimodal = textGeneration && (
      family === 'flash' ||
      family === 'pro' ||
      family === 'flash-lite' ||
      clean.includes('latest') ||
      this.parseModelVersion(clean) >= 3.5 ||
      desc.includes('multimodal') ||
      desc.includes('vision') ||
      desc.includes('image')
    );

    return {
      textGeneration,
      multimodal: isMultimodal,
      structuredJson: textGeneration,
      streaming: textGeneration,
      documentUnderstanding: isMultimodal
    };
  }

  /**
   * Calculates dynamic priority score matching active Google AI Studio Chat order
   * while allowing future higher-version releases (v4.5+, v5+) to automatically rank at top.
   */
  private computePriority(version: number, family: string, releaseStatus: string, id: string): number {
    if (id === 'gemini-4-neon') return 140;
    if (id === 'gemini-4-hydrogen') return 130;
    if (id === 'gemini-4-carbon') return 125;
    if (id === 'gemini-4-argon') return 120;
    if (id === 'gemini-3.5-flash-lite') return 115;
    if (id === 'gemini-flash-latest') return 110;

    let score = 60;

    if (version === 999) {
      score += 45;
    } else {
      score += Math.min(Math.round(version * 22), 120);
    }

    if (family === 'pro') score += 16;
    else if (family === 'flash') score += 14;
    else if (family === 'flash-lite') score += 10;

    if (releaseStatus === 'ga' || releaseStatus === 'latest') score += 10;
    else if (releaseStatus === 'preview') score += 4;

    return score;
  }

  /**
   * Ensures models are reasonably fresh before serving endpoints (non-blocking timeout shield)
   */
  public async ensureFreshModels(): Promise<GeminiModelRegistryState> {
    const now = Date.now();
    const apiKey = getEffectiveGeminiApiKey();
    const isStale = this.lastDiscoverySource !== 'official_api' || (now - this.lastDiscoveryTime >= DISCOVERY_CACHE_TTL_MS);

    if (isStale && apiKey && apiKey !== this.rejectedApiKey) {
      try {
        await Promise.race([
          this.discoverModels(false),
          new Promise<void>(resolve => setTimeout(resolve, 3500))
        ]);
      } catch {
        // Fallback safely to current registry state
      }
    }

    return this.getRegistryState(this.lastDiscoverySource);
  }

  /**
   * Queries official Gemini API models.list endpoint:
   * - Auto-adds newly available working AI Studio chat models
   * - Auto-removes models that are no longer returned / no longer working
   */
  public async discoverModels(forceRefresh: boolean = false): Promise<GeminiModelRegistryState> {
    const now = Date.now();
    if (!forceRefresh && this.lastDiscoverySource === 'official_api' && (now - this.lastDiscoveryTime < DISCOVERY_CACHE_TTL_MS) && this.registry.size > 0) {
      return this.getRegistryState('official_api');
    }

    if (this.isDiscovering && this.discoveryPromise) {
      return this.discoveryPromise;
    }

    const apiKey = getEffectiveGeminiApiKey();
    if (!apiKey) {
      this.logEvent('MODEL_DISCOVERY', 'GEMINI_API_KEY not configured; using baseline working chat models.', true);
      if (this.registry.size === 0) {
        this.ensureBaselineModels();
      }
      return this.getRegistryState(this.lastDiscoverySource);
    }

    if (!forceRefresh && this.rejectedApiKey === apiKey) {
      if (this.registry.size === 0) {
        this.ensureBaselineModels();
      }
      return this.getRegistryState(this.lastDiscoverySource);
    }

    this.isDiscovering = true;
    this.discoveryPromise = (async () => {
      this.logEvent('MODEL_DISCOVERY', `Starting live Google AI Studio chat model sync (force=${forceRefresh})...`, true);

      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: { 'User-Agent': 'aistudio-build' }
          }
        });

        const response = await ai.models.list();
        const discoveredList: any[] = [];

        for await (const m of response) {
          discoveredList.push(m);
        }

        this.logEvent('MODEL_DISCOVERY', `Retrieved ${discoveredList.length} raw model entries from Google AI Studio API.`);

        const seenIds = new Set<string>();
        let addedCount = 0;
        let updatedCount = 0;
        let removedCount = 0;

        for (const rawModel of discoveredList) {
          const id = this.normalizeModelId(rawModel.name);
          if (!this.isWorkingChatModelCandidate(id, rawModel)) {
            continue;
          }

          const actions: string[] = Array.isArray(rawModel.supportedActions)
            ? rawModel.supportedActions
            : (Array.isArray(rawModel.supportedGenerationMethods) ? rawModel.supportedGenerationMethods : []);

          const capabilities = this.detectCapabilities(id, rawModel.description, actions);
          if (!capabilities.textGeneration) continue;

          seenIds.add(id);
          const version = this.parseModelVersion(id);
          const family = this.detectFamily(id);
          const displayName = this.deriveDisplayName(id, rawModel.displayName);

          let releaseStatus: GeminiModelInfo['releaseStatus'] = 'ga';
          if (id.includes('latest')) releaseStatus = 'latest';
          else if (id.includes('preview')) releaseStatus = 'preview';
          else if (id.includes('exp') || id.includes('experimental')) releaseStatus = 'experimental';

          const priority = this.computePriority(version, family, releaseStatus, id);

          const existing = this.registry.get(id);
          if (!existing) {
            const newModel: GeminiModelInfo = {
              id,
              rawName: rawModel.name || `models/${id}`,
              displayName,
              family,
              version,
              capabilities,
              status: 'ACTIVE',
              releaseStatus,
              priority,
              lastDiscovered: now,
              lastValidated: now,
              fallbackEligibility: capabilities.textGeneration && capabilities.multimodal,
              isAvailable: true,
              description: rawModel.description || ''
            };
            this.registry.set(id, newModel);
            if (this.enabledModelIds.length > 0 && !this.enabledModelIds.includes(id)) {
              this.enabledModelIds.push(id);
            }
            addedCount++;
            this.logEvent('MODEL_ADDED', `Auto-added working AI Studio chat model: ${id} (${displayName})`);
          } else {
            existing.lastDiscovered = now;
            existing.rawName = rawModel.name || existing.rawName;
            existing.displayName = displayName;
            existing.family = family;
            existing.version = version;
            existing.releaseStatus = releaseStatus;
            existing.capabilities = capabilities;
            existing.priority = priority;
            existing.description = rawModel.description || existing.description;
            existing.status = 'ACTIVE';
            existing.isAvailable = true;
            existing.fallbackEligibility = capabilities.textGeneration && capabilities.multimodal;
            updatedCount++;
          }
        }

        // Only replace/prune registry if API returned at least one valid chat model
        if (seenIds.size > 0) {
          for (const id of Array.from(this.registry.keys())) {
            if (!seenIds.has(id)) {
              this.registry.delete(id);
              this.enabledModelIds = this.enabledModelIds.filter(eId => eId !== id);
              removedCount++;
              this.logEvent('MODEL_REMOVED', `Auto-removed non-working or discontinued model: ${id}`);
            }
          }

          // Update preferredModelId if removed
          if (!this.registry.has(this.preferredModelId)) {
            const sorted = Array.from(this.registry.values()).sort((a, b) => b.priority - a.priority);
            if (sorted.length > 0) {
              this.preferredModelId = sorted[0].id;
            }
          }

          this.rejectedApiKey = null;
          this.lastDiscoverySource = 'official_api';
          this.lastDiscoveryTime = now;
          this.lastValidationTime = now;
          this.saveRegistry();
          this.logEvent(
            'MODEL_SYNC_COMPLETE',
            `Sync complete: +${addedCount} added, ${updatedCount} active, -${removedCount} removed. Total working chat models: ${this.registry.size}.`
          );
          return this.getRegistryState('official_api');
        } else {
          this.logEvent('MODEL_DISCOVERY', 'API returned 0 matching chat models; retaining active baseline.', true);
          if (this.registry.size === 0) {
            this.ensureBaselineModels();
          }
          return this.getRegistryState(this.lastDiscoverySource);
        }
      } catch (err: any) {
        const msg = String(err?.message || err || '');
        const isAuthError =
          err?.status === 400 ||
          err?.status === 403 ||
          msg.includes('API_KEY_INVALID') ||
          msg.includes('API key not valid') ||
          msg.includes('PERMISSION_DENIED');

        if (isAuthError) {
          this.rejectedApiKey = apiKey;
          this.logEvent(
            'MODEL_DISCOVERY',
            'Live API model sync skipped (API key invalid or unauthorized). Retaining baseline working chat models.',
            true
          );
        } else {
          this.logEvent(
            'MODEL_DISCOVERY',
            'Live API model sync temporarily unavailable. Retaining active working model list.',
            true
          );
        }
        if (this.registry.size === 0) {
          this.ensureBaselineModels();
        }
        return this.getRegistryState(this.lastDiscoverySource);
      } finally {
        this.isDiscovering = false;
        this.discoveryPromise = null;
      }
    })();

    return this.discoveryPromise;
  }

  /**
   * Lightweight capability validation for a specific model; auto-removes if permanently invalid
   */
  public async validateModel(modelId: string): Promise<boolean> {
    const cleanId = this.normalizeModelId(modelId);
    const model = this.registry.get(cleanId);
    if (!model) return false;

    const apiKey = getEffectiveGeminiApiKey();
    if (!apiKey) return true;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });

      const res = await ai.models.generateContent({
        model: cleanId,
        contents: 'Respond with {"ok":true}.',
        config: {
          responseMimeType: 'application/json'
        }
      });

      if (res && (res.text || (res.candidates && res.candidates.length > 0))) {
        model.status = 'ACTIVE';
        model.isAvailable = true;
        model.lastValidated = Date.now();
        model.lastError = null;
        this.saveRegistry();
        this.logEvent('MODEL_ACTIVATED', `Model ${cleanId} verified operational.`);
        return true;
      }
      return false;
    } catch (err: any) {
      const errMsg = err.message || String(err);
      if (this.isPermanentModelError(err)) {
        this.registry.delete(cleanId);
        if (this.preferredModelId === cleanId) {
          const remaining = Array.from(this.registry.values()).sort((a, b) => b.priority - a.priority);
          this.preferredModelId = remaining[0]?.id || BASELINE_SEED_MODELS[0].id;
        }
        this.logEvent('MODEL_REMOVED', `Auto-removed non-working model ${cleanId}: ${errMsg}`);
        this.saveRegistry();
      } else {
        model.lastError = errMsg;
        this.saveRegistry();
        this.logEvent('MODEL_UNAVAILABLE', `Temporary error on ${cleanId}: ${errMsg}`);
      }
      return false;
    }
  }

  /**
   * Classifies if an error is a recoverable transient condition (rate limits, timeouts, temporary 503)
   */
  public isTransientError(err: any): boolean {
    if (!err) return false;
    const msg = String(err.message || err.toString() || '').toLowerCase();
    const status = err.status || err.statusCode || 0;

    return (
      status === 408 ||
      status === 429 ||
      status === 500 ||
      status === 502 ||
      status === 503 ||
      status === 504 ||
      msg.includes('429') ||
      msg.includes('resource_exhausted') ||
      msg.includes('quota') ||
      msg.includes('rate limit') ||
      msg.includes('500') ||
      msg.includes('502') ||
      msg.includes('503') ||
      msg.includes('504') ||
      msg.includes('408') ||
      msg.includes('timeout') ||
      msg.includes('timed out') ||
      msg.includes('deadline') ||
      msg.includes('unavailable') ||
      msg.includes('overloaded') ||
      msg.includes('econnreset') ||
      msg.includes('etimedout') ||
      msg.includes('abort') ||
      msg.includes('network') ||
      msg.includes('fetch failed') ||
      msg.includes('socket hang up')
    );
  }

  /**
   * Classifies if an error is a permanent model retirement / not found condition
   */
  public isPermanentModelError(err: any): boolean {
    if (!err) return false;
    if (this.isTransientError(err)) return false;
    const msg = String(err.message || err.toString() || '').toLowerCase();
    const status = err.status || err.statusCode || 0;

    return (
      status === 404 ||
      msg.includes('not_found') ||
      msg.includes('is not found') ||
      msg.includes('not supported for this api version') ||
      msg.includes('is not supported') ||
      msg.includes('model is retired') ||
      msg.includes('model deprecated') ||
      msg.includes('is not found for api version') ||
      (msg.includes('models/') && msg.includes('404'))
    );
  }

  /**
   * Records a runtime error and auto-removes permanently retired/non-working models
   */
  public recordRuntimeFailure(modelId: string, err: any) {
    const cleanId = this.normalizeModelId(modelId);
    const errMsg = err?.message || String(err);

    if (this.isPermanentModelError(err)) {
      if (this.registry.has(cleanId)) {
        this.registry.delete(cleanId);
        this.enabledModelIds = this.enabledModelIds.filter(eId => eId !== cleanId);
        if (this.preferredModelId === cleanId) {
          const remaining = Array.from(this.registry.values()).sort((a, b) => b.priority - a.priority);
          this.preferredModelId = remaining[0]?.id || BASELINE_SEED_MODELS[0].id;
        }
      }
      this.logEvent('MODEL_REMOVED', `Runtime permanent failure on ${cleanId}. Auto-removed from working models.`);
      this.saveRegistry();
      this.discoverModels(true).catch(() => {});
    } else if (this.isTransientError(err)) {
      this.transientFailureCooldowns.set(cleanId, Date.now() + 180000);
      this.logEvent('MODEL_FALLBACK', `Transient error on ${cleanId} (${errMsg}). Set 3-minute cooldown; dynamic failover initiated.`);
    }
  }

  /**
   * Records a successful execution on a model, clearing any transient cooldowns
   */
  public recordRuntimeSuccess(modelId: string) {
    const cleanId = this.normalizeModelId(modelId);
    this.transientFailureCooldowns.delete(cleanId);
  }

  /**
   * Resolves prioritized model list for a given capability
   */
  public resolveModelChain(options: {
    capability?: 'multimodal' | 'json' | 'text';
    preferredModel?: string;
    mode?: 'AUTO' | 'MANUAL';
  }): { primaryModel: GeminiModelInfo; fallbackChain: GeminiModelInfo[]; targetModelIds: string[] } {
    const mode = options.mode || 'AUTO';
    const capability = options.capability || 'multimodal';
    const requestedPreferred = options.preferredModel ? this.normalizeModelId(options.preferredModel) : '';

    const compatibleActive = Array.from(this.registry.values()).filter(m => {
      if (m.status !== 'ACTIVE' && m.status !== 'VALIDATING') return false;
      if (!m.isAvailable || this.isDiscontinuedOrDeprecatedModel(m.id, m)) return false;

      if (capability === 'multimodal') {
        return m.capabilities.multimodal && m.capabilities.structuredJson;
      }
      if (capability === 'json') {
        return m.capabilities.structuredJson;
      }
      return m.capabilities.textGeneration;
    });

    const getEffectivePriority = (m: GeminiModelInfo) => {
      const cooldownUntil = this.transientFailureCooldowns.get(m.id) || 0;
      if (cooldownUntil > Date.now()) {
        return m.priority - 50;
      }
      return m.priority;
    };

    compatibleActive.sort((a, b) => getEffectivePriority(b) - getEffectivePriority(a));

    if (compatibleActive.length === 0) {
      this.ensureBaselineModels();
      const fallbackSeed = BASELINE_SEED_MODELS.filter(m => m.capabilities.multimodal);
      return {
        primaryModel: fallbackSeed[0],
        fallbackChain: fallbackSeed.slice(1),
        targetModelIds: fallbackSeed.map(m => m.id)
      };
    }

    if (mode === 'MANUAL' && requestedPreferred) {
      const match = this.registry.get(requestedPreferred) ||
        Array.from(this.registry.values()).find(m => m.displayName.toLowerCase() === requestedPreferred.toLowerCase());

      if (match && match.isAvailable && match.status === 'ACTIVE') {
        return {
          primaryModel: match,
          fallbackChain: [],
          targetModelIds: [match.id]
        };
      }
    }

    let primary = compatibleActive[0];
    const chain: GeminiModelInfo[] = [];
    const targetModelIds: string[] = [];

    if (requestedPreferred) {
      const prefMatch = compatibleActive.find(m =>
        m.id === requestedPreferred || m.displayName.toLowerCase() === requestedPreferred.toLowerCase()
      );
      if (prefMatch) {
        primary = prefMatch;
        targetModelIds.push(prefMatch.id);
      }
    }

    if (targetModelIds.length === 0) {
      targetModelIds.push(primary.id);
    }

    for (const m of compatibleActive) {
      if (m.id !== primary.id && !targetModelIds.includes(m.id)) {
        chain.push(m);
        targetModelIds.push(m.id);
      }
    }

    return {
      primaryModel: primary,
      fallbackChain: chain,
      targetModelIds
    };
  }

  /**
   * Returns complete registry state containing only active working chat models
   */
  public getRegistryState(source?: 'official_api' | 'cached_registry'): GeminiModelRegistryState {
    const activeSource = source || this.lastDiscoverySource;
    const activeModels = Array.from(this.registry.values())
      .filter(m => m.status === 'ACTIVE' && m.isAvailable && !this.isDiscontinuedOrDeprecatedModel(m.id, m))
      .sort((a, b) => b.priority - a.priority);

    const resolved = this.resolveModelChain({
      capability: 'multimodal',
      mode: 'AUTO',
      preferredModel: this.preferredModelId
    });

    const activeIds = new Set(activeModels.map(m => m.id));
    const effectiveEnabled = this.enabledModelIds.filter(id => activeIds.has(id));

    return {
      activeModels,
      allModels: activeModels,
      enabledModelIds: effectiveEnabled.length > 0 ? effectiveEnabled : activeModels.map(m => m.id),
      preferredModelId: resolved.primaryModel?.id || activeModels[0]?.id || 'gemini-4-neon',
      lastDiscoveryTimestamp: this.lastDiscoveryTime,
      lastValidationTimestamp: this.lastValidationTime || this.lastDiscoveryTime,
      discoverySource: activeSource,
      totalDiscovered: activeModels.length,
      totalActive: activeModels.length,
      fallbackChain: resolved.targetModelIds,
      lifecycleLogs: this.logs.slice(0, 30)
    };
  }

  public isDiscontinuedOrDeprecatedModel(id: string, rawModel: any = {}): boolean {
    if (!id) return true;
    const lowerId = this.normalizeModelId(id);
    if (
      rawModel.state === 'DEPRECATED' ||
      rawModel.status === 'DEPRECATED' ||
      rawModel.lifecycleState === 'DEPRECATED' ||
      rawModel.isDeprecated === true ||
      rawModel.deprecated === true
    ) {
      return true;
    }
    if (
      lowerId === 'gemini-pro' ||
      lowerId === 'gemini-pro-vision' ||
      lowerId.startsWith('gemini-1.') ||
      lowerId.startsWith('gemini-2.') ||
      lowerId.startsWith('gemini-3.0') ||
      lowerId.startsWith('gemini-3.1') ||
      lowerId.startsWith('gemini-3-') ||
      lowerId.includes('deprecated') ||
      lowerId.includes('discontinued') ||
      lowerId.includes('retired') ||
      lowerId.includes('obsolete') ||
      lowerId.includes('exp-') ||
      lowerId.endsWith('-exp') ||
      lowerId.includes('experimental') ||
      lowerId.includes('-preview') ||
      lowerId.endsWith('-001') ||
      lowerId.endsWith('-002') ||
      /-\d{2}-\d{2}(?:$|-)/.test(lowerId) ||
      /-\d{2}-\d{4}(?:$|-)/.test(lowerId) ||
      /-\d{4}-\d{2}(?:$|-)/.test(lowerId)
    ) {
      return true;
    }
    return false;
  }

  /**
   * Public lightweight list of currently working AI Studio chat models for UI dropdowns
   */
  public getPublicModelsList(): Array<{ label: string; id: string; version: number; family: string; priority: number; status: string }> {
    let active = Array.from(this.registry.values())
      .filter(m => m.status === 'ACTIVE' && m.isAvailable && m.capabilities.textGeneration && !this.isDiscontinuedOrDeprecatedModel(m.id, m))
      .sort((a, b) => b.priority - a.priority);

    if (this.enabledModelIds && this.enabledModelIds.length > 0) {
      const filtered = active.filter(m => this.enabledModelIds.includes(m.id));
      if (filtered.length > 0) {
        active = filtered;
      }
    }

    return active.map(m => ({
      label: m.displayName,
      id: m.id,
      version: m.version,
      family: m.family,
      priority: m.priority,
      status: m.status
    }));
  }
}

export const geminiModelManager = GeminiModelManager.getInstance();
