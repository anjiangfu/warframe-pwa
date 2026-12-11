import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {
  RIVEN_STATS,
  evaluateRivenRoll,
  findRivenMarketByWeapon,
  type RivenMarketSnapshot,
  type RivenWeaponKind,
} from '../domain/riven-evaluator';
import {
  evaluateObservedStatRoll,
  resolveDispositionMultiplier,
  type ObservedStatRollEvaluation,
} from '../domain/riven-ranges';
import {
  VISION_PRESETS,
  callVisionRivenApi,
  testVisionConnection,
  type ParsedRivenVision,
  type VisionConfig,
  type VisionProviderKind,
} from '../domain/riven-vision';
import {
  RIVEN_CATEGORY_LABELS,
  findRivenWeapon,
  rivenCategoryToKind,
  searchRivenWeapons,
  type RivenCategory,
} from '../domain/riven-weapons';
import type {PlannerDB} from '../storage/db';
import {
  fetchAndCacheRivenMarket,
  loadRivenMarketCache,
} from '../storage/riven-market-cache';
import {
  clearVisionConfig,
  loadVisionConfig,
  saveVisionConfig,
} from '../storage/riven-vision-config';

export interface RivenPrefill {
  weaponName: string;
  weaponKind: RivenWeaponKind;
  rivenCategory?: RivenCategory;
  disposition: number | null;
  omegaAttenuation?: number | null;
}

interface Props {
  db?: PlannerDB;
  online: boolean;
  prefill?: RivenPrefill | null;
  onLookupWeapon?: (query: string) => void;
}

const ARBI_RIVEN_URL = 'https://arbi.wfspeed.run/rivens/';

async function compressImageFile(file: Blob, maxSide = 960): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });

  if (typeof Image === 'undefined' || typeof document === 'undefined') return dataUrl;

  return new Promise<string>(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function initialCategoryFromPrefill(prefill?: RivenPrefill | null): RivenCategory {
  if (prefill?.rivenCategory) return prefill.rivenCategory;
  if (prefill?.weaponName) {
    const matched = findRivenWeapon(prefill.weaponName);
    if (matched) return matched.type;
  }
  return prefill?.weaponKind === 'melee' ? 'melee' : 'rifle';
}

export function RivenEvaluatorPanel({db, online, prefill, onLookupWeapon}: Props) {
  const [weaponName, setWeaponName] = useState(prefill?.weaponName ?? 'Torid');
  const [rivenCategory, setRivenCategory] = useState<RivenCategory>(() =>
    initialCategoryFromPrefill(prefill),
  );
  const [rivenRank, setRivenRank] = useState<number>(8);
  const [disposition, setDisposition] = useState<number | null>(prefill?.disposition ?? null);
  const [omegaInput, setOmegaInput] = useState<string>(
    typeof prefill?.omegaAttenuation === 'number' ? prefill.omegaAttenuation.toFixed(2) : '',
  );
  const [positiveIds, setPositiveIds] = useState<string[]>(['multishot', 'crit_chance', 'crit_damage']);
  const [negativeId, setNegativeId] = useState<string | null>('zoom');
  const [observedValues, setObservedValues] = useState<Record<string, string>>({});

  const weaponKind: RivenWeaponKind = rivenCategoryToKind(rivenCategory);

  const [market, setMarket] = useState<RivenMarketSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');

  // Vision OCR state (mobile camera/album + desktop Ctrl+V paste)
  const [visionConfig, setVisionConfig] = useState<VisionConfig>(() => loadVisionConfig());
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionError, setVisionError] = useState('');
  const [visionResult, setVisionResult] = useState<ParsedRivenVision | null>(null);
  const [pingLoading, setPingLoading] = useState(false);
  const [pingStatus, setPingStatus] = useState('');
  const pingSeqRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!prefill) return;
    setWeaponName(prefill.weaponName);
    setRivenCategory(initialCategoryFromPrefill(prefill));
    setDisposition(prefill.disposition);
    setOmegaInput(
      typeof prefill.omegaAttenuation === 'number' ? prefill.omegaAttenuation.toFixed(2) : '',
    );
  }, [prefill]);

  useEffect(() => {
    let active = true;
    void loadRivenMarketCache(db).then(saved => {
      if (active && saved) setMarket(saved);
    });
    return () => {
      active = false;
    };
  }, [db]);

  const switchCategory = useCallback((nextCategory: RivenCategory) => {
    setRivenCategory(nextCategory);
    const nextKind = rivenCategoryToKind(nextCategory);
    const allowed = new Set(
      RIVEN_STATS.filter(s => s.kind === 'both' || s.kind === nextKind).map(s => s.id),
    );
    setPositiveIds(prev => prev.filter(id => allowed.has(id)));
    setNegativeId(prev => (prev && allowed.has(prev) ? prev : null));
  }, []);

  const applyWeaponChange = useCallback(
    (nextName: string, nextCategory?: RivenCategory) => {
      const prevBase = (findRivenWeapon(weaponName)?.baseEn ?? weaponName).trim().toLowerCase();
      const nextHit = findRivenWeapon(nextName);
      const nextBase = (nextHit?.baseEn ?? nextName).trim().toLowerCase();
      setWeaponName(nextName);
      if (nextBase && prevBase && nextBase !== prevBase) {
        // Clear previous weapon's exact omegaAttenuation / star disposition so it never leaks onto another weapon
        setOmegaInput('');
        setDisposition(null);
      }
      if (nextCategory) {
        switchCategory(nextCategory);
      } else if (nextHit && nextHit.score >= 950) {
        switchCategory(nextHit.type);
      }
    },
    [weaponName, switchCategory],
  );

  const runVisionRecognition = useCallback(
    async (dataUrl: string, activeConfig: VisionConfig) => {
      if (!activeConfig.apiKey.trim()) {
        setShowKeyConfig(true);
        setVisionError('已载入紫卡截图！请先在下方填写免费视觉模型 API Key（仅存本机），即可直接识别游戏卡片或 WF助手 截图。');
        return;
      }
      if (!online) {
        setVisionError('当前处于离线状态，无法调用在线视觉模型识图。');
        return;
      }
      setVisionLoading(true);
      setVisionError('');
      try {
        const parsed = await callVisionRivenApi(activeConfig, dataUrl);
        setVisionResult(parsed);
        const recognizedName = parsed.weaponEnglish || parsed.weaponZh;
        const targetCategory =
          parsed.rivenCategory ?? (parsed.weaponKind === 'melee' ? 'melee' : 'rifle');
        if (recognizedName) {
          applyWeaponChange(recognizedName, targetCategory);
        } else {
          switchCategory(targetCategory);
        }
        if (parsed.rank !== null) setRivenRank(parsed.rank);
        if (parsed.positiveIds.length > 0) setPositiveIds(parsed.positiveIds);
        setNegativeId(parsed.negativeId);

        const nextValues: Record<string, string> = {};
        for (const [statId, num] of Object.entries(parsed.positiveValues)) {
          nextValues[statId] = String(num);
        }
        if (parsed.negativeId && parsed.negativeValue !== null) {
          nextValues[parsed.negativeId] = String(parsed.negativeValue);
        }
        setObservedValues(nextValues);
      } catch (e) {
        setVisionError(e instanceof Error ? e.message : String(e));
      } finally {
        setVisionLoading(false);
      }
    },
    [online, applyWeaponChange, switchCategory],
  );

  const handleImageBlob = useCallback(
    async (blob: Blob) => {
      setVisionError('');
      setVisionResult(null);
      try {
        const compressed = await compressImageFile(blob, 960);
        setPreviewDataUrl(compressed);
        await runVisionRecognition(compressed, visionConfig);
      } catch (e) {
        setVisionError(e instanceof Error ? e.message : String(e));
      }
    },
    [runVisionRecognition, visionConfig],
  );

  // Desktop fast flow: Win+Shift+S then Ctrl+V directly inside the Riven tab
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void handleImageBlob(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleImageBlob]);

  const availableStats = useMemo(
    () => RIVEN_STATS.filter(s => s.kind === 'both' || s.kind === weaponKind),
    [weaponKind],
  );

  const dictWeapon = useMemo(() => findRivenWeapon(weaponName), [weaponName]);

  const matchedMarket = useMemo(
    () => findRivenMarketByWeapon(market, dictWeapon?.baseEn ?? weaponName),
    [market, dictWeapon, weaponName],
  );

  const dictSuggestions = useMemo(() => {
    const q = weaponName.trim();
    if (!q) return [];
    const results = searchRivenWeapons(q, 8);
    if (
      results.length === 1 &&
      (results[0].en.toLowerCase() === q.toLowerCase() ||
        results[0].baseEn.toLowerCase() === q.toLowerCase() ||
        results[0].zh === q)
    ) {
      return [];
    }
    return results;
  }, [weaponName]);

  const parsedOmega = useMemo(() => {
    const trimmed = omegaInput.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0.4 && n <= 1.7 ? n : null;
  }, [omegaInput]);

  const dispResolution = useMemo(
    () => resolveDispositionMultiplier(parsedOmega, disposition),
    [parsedOmega, disposition],
  );

  const statRangeRows = useMemo<ObservedStatRollEvaluation[]>(() => {
    if (positiveIds.length < 2) return [];
    const buffs = Math.min(3, positiveIds.length);
    const curses = negativeId ? 1 : 0;
    const rows: ObservedStatRollEvaluation[] = [];
    for (const id of positiveIds) {
      rows.push(
        evaluateObservedStatRoll(id, observedValues[id], {
          category: rivenCategory,
          rank: rivenRank,
          buffs,
          curses,
          disposition: dispResolution.value,
          negative: false,
        }),
      );
    }
    if (negativeId) {
      rows.push(
        evaluateObservedStatRoll(negativeId, observedValues[negativeId], {
          category: rivenCategory,
          rank: rivenRank,
          buffs,
          curses,
          disposition: dispResolution.value,
          negative: true,
        }),
      );
    }
    return rows;
  }, [positiveIds, negativeId, observedValues, rivenCategory, rivenRank, dispResolution.value]);

  const rollQualitySummary = useMemo(() => {
    const valid = statRangeRows.filter(r => r.inRange === true && r.qualityPercent !== null);
    if (valid.length === 0) return null;
    const avg = Math.round(valid.reduce((acc, r) => acc + (r.qualityPercent ?? 0), 0) / valid.length);
    return {
      count: valid.length,
      total: statRangeRows.length,
      avgPercent: avg,
      label:
        avg >= 85
          ? `极高 Roll 均值 ${avg}%`
          : avg >= 65
            ? `中上 Roll 均值 ${avg}%`
            : avg >= 40
              ? `中等 Roll 均值 ${avg}%`
              : `偏低 Roll 均值 ${avg}%`,
    };
  }, [statRangeRows]);

  const evaluation = useMemo(
    () =>
      evaluateRivenRoll({
        weaponName: matchedMarket?.weaponName ?? dictWeapon?.baseEn ?? weaponName,
        weaponKind,
        positiveIds,
        negativeId,
        disposition,
        market: matchedMarket,
      }),
    [matchedMarket, dictWeapon, weaponName, weaponKind, positiveIds, negativeId, disposition],
  );

  async function syncMarket(forceRefresh = false) {
    setLoading(true);
    setError('');
    try {
      const {snapshot, fromCache, staleFallback} = await fetchAndCacheRivenMarket(db, {
        forceRefresh,
      });
      setMarket(snapshot);
      if (staleFallback) {
        setStatusNote('当前离线或网络波动，已保留本地历史 DE 紫卡成交统计。');
      } else if (fromCache) {
        setStatusNote(`已载入本地缓存（收录 ${snapshot.totalWeapons} 把武器官方周成交数据）。`);
      } else {
        setStatusNote(`已同步 DE 官方最新 PC 每周紫卡成交统计（共 ${snapshot.totalWeapons} 把武器）。`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  function togglePositive(id: string) {
    setPositiveIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
    if (negativeId === id) setNegativeId(null);
  }

  function updateVisionConfig(next: VisionConfig) {
    pingSeqRef.current += 1;
    setVisionConfig(next);
    setPingStatus('');
    setPingLoading(false);
  }

  function switchVisionProvider(provider: VisionProviderKind) {
    const preset = VISION_PRESETS[provider];
    updateVisionConfig({
      ...visionConfig,
      provider,
      model: preset.defaultModel,
      baseUrl: preset.defaultBaseUrl,
    });
  }

  async function handleTestVisionConnection() {
    const seq = ++pingSeqRef.current;
    const snapshot = {...visionConfig};
    setPingLoading(true);
    setPingStatus('');
    setVisionError('');
    try {
      const {latencyMs} = await testVisionConnection(snapshot);
      if (seq !== pingSeqRef.current) return;
      setPingStatus(`✓ 文本接口连通成功（延迟 ${latencyMs}ms），可上传紫卡截图实测识图！`);
    } catch (e) {
      if (seq !== pingSeqRef.current) return;
      setVisionError(e instanceof Error ? e.message : String(e));
    } finally {
      if (seq === pingSeqRef.current) {
        setPingLoading(false);
      }
    }
  }

  const activePreset = VISION_PRESETS[visionConfig.provider];

  return (
    <section className="panel riven-panel" aria-label="紫卡鉴别系统" data-testid="riven-panel">
      <div className="console-card-head">
        <div>
          <p className="eyebrow">RIVEN EVALUATOR · 拍照/贴图识卡 × DE 官方行情 × 词条鉴别</p>
          <h3>紫卡鉴别系统</h3>
          <p className="microcopy">
            支持手机直接拍照/相册选图（兼容游戏卡片、WF助手、微信小程序截图），电脑截图后按 Ctrl+V 直接粘贴识别并自动填词条。
          </p>
        </div>
        <div className="wiki-detail-actions">
          <a
            className="riven-arbi-link"
            href={ARBI_RIVEN_URL}
            target="_blank"
            rel="noreferrer"
            title="外部参考：主要适配电脑游戏内原生紫卡截图；WF助手等小程序截图请直接用下方 AI 识图"
            data-testid="riven-arbi-link"
          >
            外部参考：Arbi 工作台 ↗
          </a>
          <button
            type="button"
            className="primary"
            disabled={loading || !online}
            onClick={() => void syncMarket(true)}
            data-testid="sync-riven-market-btn"
          >
            {loading ? '同步行情中…' : market ? '↻ 刷新 DE 官方紫卡行情' : '↻ 同步 DE 官方紫卡行情'}
          </button>
        </div>
      </div>

      {/* 手机拍照 / 电脑 Ctrl+V 贴图识别区块 */}
      <div
        className="riven-vision-box"
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          const file = e.dataTransfer.files?.[0];
          if (file && file.type.startsWith('image/')) void handleImageBlob(file);
        }}
        data-testid="riven-vision-box"
      >
        <div className="console-card-head">
          <div>
            <strong>📷 传图 / 拍照 / Ctrl+V 识别紫卡</strong>
            <small className="riven-vision-sub">
              {visionConfig.apiKey.trim()
                ? `已配置本机 Key（${activePreset.label.split('（')[0]} · ${visionConfig.model}），电脑按 Ctrl+V 贴图即识`
                : '配置免费视觉 Key 后支持手机直拍与电脑 Ctrl+V 贴图自动填词条（Key 仅存本机，不随备份导出）'}
            </small>
          </div>
          <div className="wiki-detail-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              data-testid="riven-image-input"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) void handleImageBlob(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="primary"
              disabled={visionLoading}
              onClick={() => fileInputRef.current?.click()}
              data-testid="riven-upload-btn"
            >
              {visionLoading ? '正在识图解析…' : '📷 拍照 / 选图识别'}
            </button>
            <button
              type="button"
              onClick={() => setShowKeyConfig(v => !v)}
              data-testid="riven-config-toggle"
            >
              {showKeyConfig ? '收起识图设置' : visionConfig.apiKey.trim() ? '⚙ 识图设置' : '⚙ 填免费 API Key'}
            </button>
          </div>
        </div>

        {showKeyConfig && (
          <div className="riven-key-panel" data-testid="riven-key-panel">
            <div className="riven-form-grid">
              <label>
                视觉模型服务商
                <select
                  aria-label="视觉模型服务商"
                  value={visionConfig.provider}
                  onChange={e => switchVisionProvider(e.target.value as VisionProviderKind)}
                  data-testid="vision-provider-select"
                >
                  {Object.values(VISION_PRESETS).map(p => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                API Key（仅保存在当前设备 localStorage）
                <input
                  type="password"
                  autoComplete="off"
                  value={visionConfig.apiKey}
                  placeholder="粘贴你的免费 API Key"
                  onChange={e => updateVisionConfig({...visionConfig, apiKey: e.target.value})}
                  data-testid="vision-apikey-input"
                />
              </label>

              <label>
                模型名称
                <input
                  type="text"
                  value={visionConfig.model}
                  onChange={e => updateVisionConfig({...visionConfig, model: e.target.value})}
                  data-testid="vision-model-input"
                />
              </label>
            </div>

            {visionConfig.provider === 'gemini' && (
              <div className="chips">
                {(['gemini-2.5-flash', 'gemini-2.5-flash-lite'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={visionConfig.model === m}
                    onClick={() => updateVisionConfig({...visionConfig, model: m})}
                  >
                    选用 {m}
                  </button>
                ))}
              </div>
            )}

            <label>
              接口 Base URL（默认官方地址；如有自建反代/中转可改填 https://...）
              <input
                type="url"
                value={visionConfig.baseUrl}
                onChange={e => updateVisionConfig({...visionConfig, baseUrl: e.target.value})}
                data-testid="vision-baseurl-input"
              />
            </label>

            <p className="microcopy">
              {activePreset.note}{' '}
              <a href={activePreset.keyUrl} target="_blank" rel="noreferrer">
                前往获取免费 Key ↗
              </a>
              。安全提示：Key 仅保存在此设备，不会上传到 GitHub，也不会包含在档案备份文件中。
            </p>

            {pingStatus && (
              <p className="microcopy ws-verified-line" data-testid="vision-ping-status">
                {pingStatus}
              </p>
            )}

            <div className="wiki-detail-actions">
              <button
                type="button"
                className="primary"
                data-testid="vision-save-config-btn"
                onClick={() => {
                  saveVisionConfig(visionConfig);
                  setShowKeyConfig(false);
                  setVisionError('');
                  if (previewDataUrl && visionConfig.apiKey.trim()) {
                    void runVisionRecognition(previewDataUrl, visionConfig);
                  }
                }}
              >
                保存设置{previewDataUrl && visionConfig.apiKey.trim() ? '并立即识别' : ''}
              </button>
              <button
                type="button"
                disabled={pingLoading || !online}
                onClick={() => void handleTestVisionConnection()}
                data-testid="vision-test-btn"
              >
                {pingLoading ? '测试连接中…' : '🔌 测试连接'}
              </button>
              <button
                type="button"
                onClick={() => {
                  updateVisionConfig(clearVisionConfig());
                  setVisionError('');
                }}
              >
                清除本机 Key
              </button>
            </div>
          </div>
        )}

        {visionError && (
          <div className="riven-vision-errbox" role="alert" data-testid="riven-vision-error">
            <p className="warning" style={{margin: 0}}>
              {visionError}
            </p>
            {visionConfig.provider === 'gemini' && (
              <div className="wiki-detail-actions" style={{marginTop: 8}}>
                <button
                  type="button"
                  onClick={() => {
                    switchVisionProvider('siliconflow');
                    setShowKeyConfig(true);
                    setVisionError('');
                  }}
                  data-testid="vision-switch-siliconflow-btn"
                >
                  改用「硅基流动 SiliconFlow（国内免代理直连）」
                </button>
              </div>
            )}
          </div>
        )}

        {(previewDataUrl || visionResult) && (
          <div className="riven-vision-preview" data-testid="riven-vision-result">
            {previewDataUrl && (
              <img src={previewDataUrl} alt="已上传的紫卡截图预览" className="riven-thumb" />
            )}
            <div className="riven-vision-meta">
              {visionResult ? (
                <>
                  <strong>
                    已自动填入：{visionResult.weaponZh || visionResult.weaponEnglish || '未识别武器名'}
                    {visionResult.weaponEnglish && visionResult.weaponZh && visionResult.weaponZh !== visionResult.weaponEnglish
                      ? `（${visionResult.weaponEnglish}）`
                      : ''}
                    {visionResult.rolls !== null ? ` · 洗次 ${visionResult.rolls}` : ''}
                  </strong>
                  {visionResult.rawLines.length > 0 && (
                    <ul>
                      {visionResult.rawLines.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                  {visionResult.notes && <small>模型提示：{visionResult.notes}</small>}
                  <small>请核对下方自动勾选的词条，如有偏差可直接点选微调。</small>
                </>
              ) : (
                <small>{visionLoading ? '正在识别图片中的紫卡武器与词条…' : '已载入图片，填写 Key 后即可识别。'}</small>
              )}
              <div className="wiki-detail-actions">
                {previewDataUrl && (
                  <button
                    type="button"
                    disabled={visionLoading}
                    onClick={() => void runVisionRecognition(previewDataUrl, visionConfig)}
                  >
                    重新识别
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDataUrl(null);
                    setVisionResult(null);
                    setVisionError('');
                  }}
                >
                  清除图片
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {statusNote && <p className="microcopy" data-testid="riven-market-status">{statusNote}</p>}
      {error && <p className="warning" role="alert">{error}</p>}

      <div className="riven-form-grid">
        <label>
          武器名称（支持中文或英文，自动匹配官方 769 把武器字典）
          <input
            type="text"
            value={weaponName}
            placeholder="例如：托里德 / Torid、毒囊双枪 / Dual Toxocyst、战刃 / Glaive"
            onChange={e => applyWeaponChange(e.target.value)}
            data-testid="riven-weapon-input"
          />
        </label>

        <label>
          紫卡武器类别（决定官方理论数值基准）
          <select
            aria-label="紫卡武器类别"
            value={rivenCategory}
            onChange={e => switchCategory(e.target.value as RivenCategory)}
            data-testid="riven-category-select"
          >
            {(Object.keys(RIVEN_CATEGORY_LABELS) as RivenCategory[]).map(cat => (
              <option key={cat} value={cat}>
                {RIVEN_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </label>

        <label>
          紫卡等级（0~8，默认满级 8）
          <select
            aria-label="紫卡等级"
            value={String(rivenRank)}
            onChange={e => setRivenRank(Number(e.target.value))}
            data-testid="riven-rank-select"
          >
            {[8, 7, 6, 5, 4, 3, 2, 1, 0].map(r => (
              <option key={r} value={String(r)}>
                {r === 8 ? '8 级（满级）' : `${r} 级`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="riven-meta-grid">
        <label>
          紫卡倾向星级（选填）
          <select
            aria-label="紫卡倾向星级"
            value={disposition === null ? '' : String(disposition)}
            onChange={e => setDisposition(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">未填写</option>
            <option value="5">5 / 5 星（极高倾向）</option>
            <option value="4">4 / 5 星（高倾向）</option>
            <option value="3">3 / 5 星（中等倾向）</option>
            <option value="2">2 / 5 星（偏低倾向）</option>
            <option value="1">1 / 5 星（最低倾向）</option>
          </select>
        </label>

        <label>
          精确倾向系数（如 1.25，从速查跳入自动带入）
          <input
            type="number"
            step="0.05"
            min="0.5"
            max="1.55"
            value={omegaInput}
            placeholder="留空按星级或 1.20 参考估算"
            onChange={e => setOmegaInput(e.target.value)}
            data-testid="riven-omega-input"
          />
        </label>

        <div className="riven-detail-box" style={{alignSelf: 'end'}}>
          <p>
            <b>当前字典匹配：</b>
            {dictWeapon
              ? `${dictWeapon.zh}（${dictWeapon.en} · ${RIVEN_CATEGORY_LABELS[dictWeapon.type]}）`
              : '未命中字典（可输入中文或英文完整武器名）'}
          </p>
        </div>
      </div>

      {dictSuggestions.length > 0 && (
        <div className="chips riven-suggestions" data-testid="riven-weapon-suggestions">
          {dictSuggestions.map(w => {
            const m = findRivenMarketByWeapon(market, w.baseEn);
            const med = m?.unrolled?.median ?? m?.rolled?.median;
            return (
              <button
                key={`${w.en}:${w.type}`}
                type="button"
                onClick={() => applyWeaponChange(w.baseEn, w.type)}
              >
                {w.zh}（{w.en} · {RIVEN_CATEGORY_LABELS[w.type].split('（')[0]}
                {med ? ` · 中位 ${med}p` : ''}）
              </button>
            );
          })}
        </div>
      )}

      <div className="riven-stat-picker">
        <div className="console-card-head">
          <h4>选择正词条（已选 {positiveIds.length} / 3，至少选 2 条）</h4>
          <button type="button" onClick={() => setPositiveIds([])}>
            清空正词条
          </button>
        </div>
        <div className="chips riven-stat-chips">
          {availableStats.map(stat => {
            const active = positiveIds.includes(stat.id);
            return (
              <button
                key={stat.id}
                type="button"
                aria-pressed={active}
                disabled={!active && positiveIds.length >= 3}
                onClick={() => togglePositive(stat.id)}
                data-testid={'riven-pos:' + stat.id}
              >
                [{stat.positiveTier}] {stat.labelZh}
              </button>
            );
          })}
        </div>

        <label className="riven-neg-select">
          选择负词条（选填，无伤负可大幅拉高正词条数值上限）
          <select
            aria-label="紫卡负词条"
            value={negativeId ?? ''}
            onChange={e => setNegativeId(e.target.value || null)}
            data-testid="riven-neg-select"
          >
            <option value="">无负词条（2+0 / 3+0）</option>
            {availableStats
              .filter(s => !positiveIds.includes(s.id))
              .map(s => (
                <option key={s.id} value={s.id}>
                  {s.negativeImpact === 'harmless'
                    ? '🟢 [无伤负] '
                    : s.negativeImpact === 'mild'
                      ? '🟡 [轻微] '
                      : s.negativeImpact === 'harmful'
                        ? '🟠 [较伤] '
                        : '🔴 [毁卡] '}
                  {s.labelZh}
                </option>
              ))}
          </select>
        </label>
      </div>

      {/* 官方理论数值区间与 Roll 成色分析（MIT 借鉴 Warframe Nexus） */}
      {statRangeRows.length > 0 && (
        <div className="riven-ranges-box" data-testid="riven-ranges-box">
          <div className="console-card-head">
            <div>
              <h4>📊 词条理论数值区间与成色（{RIVEN_CATEGORY_LABELS[rivenCategory].split('（')[0]} · {rivenRank} 级 · {positiveIds.length}+{negativeId ? 1 : 0}）</h4>
              <small className="riven-vision-sub">
                当前按「{dispResolution.label}」测算；拍照识图自动带入实测值，也可手动微调查看每条 Roll 成色。
              </small>
            </div>
            {rollQualitySummary && (
              <span className="riven-roll-badge roll-S" data-testid="riven-roll-summary">
                {rollQualitySummary.label}（已核 {rollQualitySummary.count}/{rollQualitySummary.total} 条）
              </span>
            )}
          </div>

          <div className="riven-range-list">
            {statRangeRows.map(row => {
              const badgeClass =
                row.qualityGrade === 'S+'
                  ? 'roll-Splus'
                  : row.qualityGrade
                    ? `roll-${row.qualityGrade}`
                    : '';
              return (
                <div
                  key={`${row.statId}:${row.negative ? 'neg' : 'pos'}`}
                  className={`riven-range-row${row.negative ? ' is-neg' : ''}`}
                  data-testid={'riven-range-row:' + row.statId}
                >
                  <div className="riven-range-stat">
                    <strong>
                      {row.negative ? '【负】' : '【正】'}
                      {row.labelZh}
                    </strong>
                    <small>均值 {row.avgFormatted}</small>
                  </div>
                  <div className="riven-range-bounds">
                    区间 {row.minFormatted} ~ {row.maxFormatted}
                  </div>
                  <div className="riven-range-input">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`${row.labelZh}实测数值`}
                      placeholder="实测值"
                      value={observedValues[row.statId] ?? ''}
                      onChange={e =>
                        setObservedValues(prev => ({...prev, [row.statId]: e.target.value}))
                      }
                      data-testid={'riven-val:' + row.statId}
                    />
                    {row.unitSuffix && <span>{row.unitSuffix}</span>}
                  </div>
                  <span
                    className={`riven-roll-badge ${badgeClass}`}
                    data-testid={'riven-roll:' + row.statId}
                  >
                    {row.qualityLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 鉴别结论卡片 */}
      <article className={`riven-result-card grade-${evaluation.grade}`} data-testid="riven-result-card">
        <div className="console-card-head">
          <div>
            <span className={`riven-grade-badge grade-${evaluation.grade}`} data-testid="riven-grade">
              {evaluation.gradeLabel}
            </span>
            <h4>
              {dictWeapon ? `${dictWeapon.zh}（${matchedMarket?.weaponName ?? dictWeapon.baseEn}）` : matchedMarket?.weaponName ?? (weaponName.trim() || '未命名武器')} · 鉴别参考
            </h4>
          </div>
          <div className="wiki-detail-actions">
            <a
              className="riven-wm-link"
              href={evaluation.wmUrl}
              target="_blank"
              rel="noreferrer"
              data-testid="riven-wm-link"
            >
              去 Warframe.Market 查同词条实时价 ↗
            </a>
            {onLookupWeapon && weaponName.trim() && (
              <button type="button" onClick={() => onLookupWeapon(weaponName.trim())}>
                查武器获取与留/卖 ⌕
              </button>
            )}
          </div>
        </div>

        <p className="riven-summary">{evaluation.summary}</p>

        <div className="riven-detail-box">
          <p data-testid="riven-market-note">
            <b>DE 官方周成交参考：</b>
            {evaluation.marketNote}
          </p>
          <p>
            <b>紫卡倾向参考：</b>
            {evaluation.dispositionNote}
          </p>
          <p data-testid="riven-neg-note">
            <b>负词条评判：</b>
            {evaluation.negativeNote}
          </p>
          {evaluation.positiveNotes.length > 0 && (
            <ul>
              {evaluation.positiveNotes.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </article>
    </section>
  );
}
