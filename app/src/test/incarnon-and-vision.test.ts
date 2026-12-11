import {describe,expect,it} from 'vitest';
import {
  INCARNON_GUIDES,
  filterIncarnonGuides,
  findIncarnonGuide,
} from '../domain/incarnon-guides';
import {
  VISION_PRESETS,
  callVisionRivenApi,
  formatVisionHttpError,
  formatVisionNetworkError,
  isSafeApiEndpoint,
  testVisionConnection,
} from '../domain/riven-vision';

describe('Incarnon evolution & build guides catalog', () => {
  it('matches Chinese, English, and variant weapon names without false positives on dual variants', () => {
    expect(findIncarnonGuide('托里德')?.english).toBe('Torid');
    expect(findIncarnonGuide('伯斯顿 Prime', 'Burston Prime')?.english).toBe('Burston');
    expect(findIncarnonGuide('圣洁执法者', 'Sancti Magistar')?.english).toBe('Magistar');
    expect(findIncarnonGuide('拉特昂 亡魂', 'Latron Wraith')?.english).toBe('Latron');
    expect(findIncarnonGuide('翁 Prime', 'Okina Prime')?.english).toBe('Okina');
    expect(findIncarnonGuide('', 'Laetum')?.nameZh).toBe('奏凯');

    // Aklex / 双持雷克斯 cannot equip Lex Incarnon Genesis — must NOT falsely match Lex
    expect(findIncarnonGuide('双持雷克斯', 'Aklex')).toBeNull();
    expect(findIncarnonGuide('双持雷克斯 Prime', 'Aklex Prime')).toBeNull();
    expect(findIncarnonGuide('Stug', 'Stug')).toBeNull();
    expect(findIncarnonGuide('')).toBeNull();
  });

  it('filters guides by slot, scenario, and build keyword and has valid official wiki links', () => {
    expect(INCARNON_GUIDES.length).toBeGreaterThanOrEqual(13);
    for (const guide of INCARNON_GUIDES) {
      expect(guide.evolutions.length).toBeGreaterThanOrEqual(3);
      expect(guide.coreMods.length).toBeGreaterThanOrEqual(4);
      expect(guide.scenarios.length).toBeGreaterThanOrEqual(1);
      expect(guide.sourceUrl).toMatch(/^https:\/\/wiki\.warframe\.com\/w\//);
    }

    const meleeSupport = filterIncarnonGuides('', 'melee', '重击与辅助');
    expect(meleeSupport.map(g => g.english)).toEqual(expect.arrayContaining(['Magistar', 'Ceramic Dagger']));
    expect(meleeSupport.every(g => g.slot === 'melee')).toBe(true);

    const laetumHit = filterIncarnonGuides('2000%', 'secondary', 'Boss与执刑官');
    expect(laetumHit.map(g => g.english)).toEqual(['Laetum']);

    const influenceHits = filterIncarnonGuides('近战·影响', 'melee');
    expect(influenceHits.map(g => g.english)).toEqual(expect.arrayContaining(['Nami Solo', 'Okina']));
  });
});

describe('Vision API reliability, Gemini thinkingBudget, ping test & actionable diagnostics', () => {
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  it('disables default thinking tokens and requests JSON mode for Gemini 2.5 OCR', async () => {
    let sentBody: Record<string, unknown> = {};
    const mockFetch: typeof fetch = async (_url, init) => {
      sentBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      weaponEnglish: 'Torid',
                      weaponZh: '托里德',
                      weaponKind: 'gun',
                      positiveIds: ['multishot', 'crit_damage'],
                      negativeId: 'zoom',
                      rolls: 2,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        {status: 200},
      );
    };

    const parsed = await callVisionRivenApi(
      {
        provider: 'gemini',
        apiKey: 'demo-key',
        model: 'gemini-2.5-flash',
        baseUrl: VISION_PRESETS.gemini.defaultBaseUrl,
      },
      tinyPng,
      {fetcher: mockFetch},
    );

    expect(parsed.weaponEnglish).toBe('Torid');
    const genCfg = sentBody.generationConfig as Record<string, unknown>;
    expect(genCfg.responseMimeType).toBe('application/json');
    expect(genCfg.thinkingConfig).toEqual({thinkingBudget: 0});
  });

  it('tests connection for Gemini and SiliconFlow and preserves upstream HTTP errors cleanly', async () => {
    let seenUrl = '';
    const okGeminiFetch: typeof fetch = async url => {
      seenUrl = String(url);
      return new Response(
        JSON.stringify({candidates: [{content: {parts: [{text: 'OK'}]}}]}),
        {status: 200},
      );
    };

    const ping = await testVisionConnection(
      {
        provider: 'gemini',
        apiKey: 'demo-key',
        model: 'gemini-2.5-flash',
        baseUrl: 'https://proxy.example.com/v1beta/',
      },
      {fetcher: okGeminiFetch},
    );
    expect(seenUrl).toBe('https://proxy.example.com/v1beta/models/gemini-2.5-flash:generateContent');
    expect(ping.reply).toBe('OK');
    expect(ping.latencyMs).toBeGreaterThanOrEqual(1);

    // Upstream 400 geo-block must NOT be clobbered by network error wording
    const geoBlockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({error: {message: 'User location is not supported for the API use. Failed to fetch region.'}}),
        {status: 400},
      );

    await expect(
      testVisionConnection(
        {
          provider: 'gemini',
          apiKey: 'demo-key',
          model: 'gemini-2.5-flash',
          baseUrl: VISION_PRESETS.gemini.defaultBaseUrl,
        },
        {fetcher: geoBlockFetch},
      ),
    ).rejects.toThrow(/香港\/澳门节点/);

    // HTTP 200 with empty {} or missing candidates must fail instead of falsely returning OK
    const empty200Fetch: typeof fetch = async () =>
      new Response(JSON.stringify({}), {status: 200});

    await expect(
      testVisionConnection(
        {
          provider: 'gemini',
          apiKey: 'demo-key',
          model: 'gemini-2.5-flash',
          baseUrl: VISION_PRESETS.gemini.defaultBaseUrl,
        },
        {fetcher: empty200Fetch},
      ),
    ).rejects.toThrow(/未包含有效 Gemini 模型回复/);

    // AbortError while reading error response body must surface as timeout, not swallowed HTTP error
    const abortingBodyFetch: typeof fetch = async () =>
      ({
        ok: false,
        status: 502,
        text: async () => {
          const err = new Error('aborted during body read');
          err.name = 'AbortError';
          throw err;
        },
      }) as unknown as Response;

    await expect(
      testVisionConnection(
        {
          provider: 'gemini',
          apiKey: 'demo-key',
          model: 'gemini-2.5-flash',
          baseUrl: VISION_PRESETS.gemini.defaultBaseUrl,
        },
        {fetcher: abortingBodyFetch, timeoutMs: 12000},
      ),
    ).rejects.toThrow(/请求超时（12秒）/);
  });

  it('validates Base URL strictly and formats HTTP and network errors per provider', () => {
    expect(isSafeApiEndpoint('https://generativelanguage.googleapis.com/v1beta')).toBe(true);
    expect(isSafeApiEndpoint('http://127.0.0.1:8080/v1')).toBe(true);
    expect(isSafeApiEndpoint('https://proxy.example.com/v1?key=leak')).toBe(false);
    expect(isSafeApiEndpoint('https://proxy.example.com/v1#frag')).toBe(false);
    expect(isSafeApiEndpoint('https://user:pass@proxy.example.com/v1')).toBe(false);

    expect(
      formatVisionHttpError('gemini', 400, 'User location is not supported for the API use.'),
    ).toContain('日本 / 新加坡 / 美国 / 台湾');
    expect(formatVisionHttpError('gemini', 401, 'API key not valid')).toContain('API Key 无效');
    expect(formatVisionHttpError('gemini', 429, 'RESOURCE_EXHAUSTED')).toContain('gemini-2.5-flash-lite');
    expect(formatVisionHttpError('siliconflow', 429, 'rate limit')).not.toContain('gemini-2.5-flash-lite');
    expect(formatVisionHttpError('siliconflow', 404, 'Model not found')).toContain('模型名称或接口地址不存在');

    const netMsg = formatVisionNetworkError('gemini', new TypeError('Failed to fetch'));
    expect(netMsg).toContain('generativelanguage.googleapis.com');
    expect(netMsg).toContain('硅基流动 SiliconFlow');

    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';
    expect(formatVisionNetworkError('gemini', abortErr, 15000)).toContain('15秒');
    expect(formatVisionNetworkError('gemini', abortErr, 45000)).toContain('45秒');
  });
});
