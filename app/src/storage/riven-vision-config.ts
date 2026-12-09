import {VISION_PRESETS,type VisionConfig,type VisionProviderKind} from '../domain/riven-vision';

export const RIVEN_VISION_CONFIG_KEY = 'tenno-riven-vision-config:v1';

export function defaultVisionConfig(provider: VisionProviderKind = 'gemini'): VisionConfig {
  const preset = VISION_PRESETS[provider];
  return {
    provider,
    apiKey: '',
    model: preset.defaultModel,
    baseUrl: preset.defaultBaseUrl,
  };
}

/**
 * Stored strictly in localStorage (isolated from IndexedDB ProfileDocument and JSON backup exports)
 * so user API keys are never exported into profile backup files.
 */
export function loadVisionConfig(): VisionConfig {
  try {
    if (typeof localStorage === 'undefined') return defaultVisionConfig();
    const raw = localStorage.getItem(RIVEN_VISION_CONFIG_KEY);
    if (!raw) return defaultVisionConfig();
    const parsed = JSON.parse(raw) as Partial<Omit<VisionConfig, 'provider'>> & {provider?: string};
    const migratedFromLegacy = parsed.provider === 'zhipu';
    const provider: VisionProviderKind =
      parsed.provider === 'gemini' || parsed.provider === 'siliconflow' || parsed.provider === 'openai-compatible'
        ? parsed.provider
        : 'gemini';
    const preset = VISION_PRESETS[provider];
    return {
      provider,
      apiKey: migratedFromLegacy ? '' : typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: !migratedFromLegacy && typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model : preset.defaultModel,
      baseUrl: !migratedFromLegacy && typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl : preset.defaultBaseUrl,
    };
  } catch {
    return defaultVisionConfig();
  }
}

export function saveVisionConfig(config: VisionConfig): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(RIVEN_VISION_CONFIG_KEY, JSON.stringify(config));
}

export function clearVisionConfig(): VisionConfig {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(RIVEN_VISION_CONFIG_KEY);
  }
  return defaultVisionConfig();
}
