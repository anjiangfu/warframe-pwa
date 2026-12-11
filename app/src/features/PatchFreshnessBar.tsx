import {useState} from 'react';
import {
  PATCH_VOLATILITY_GUIDE,
  analyzePatchFreshness,
  formatPatchDateShort,
} from '../domain/patch-freshness';
import type {WorldStateSnapshot} from '../domain/worldstate';

interface Props {
  worldState: WorldStateSnapshot | null;
  catalogCheckedAt: string;
  online: boolean;
  onRefreshPatchData: () => Promise<void>;
}

function isHttpUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

export function PatchFreshnessBar({
  worldState,
  catalogCheckedAt,
  online,
  onRefreshPatchData,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const report = analyzePatchFreshness(worldState, catalogCheckedAt);

  async function handleRefresh() {
    setRefreshing(true);
    setDoneMsg('');
    setErrMsg('');
    try {
      await onRefreshPatchData();
      setDoneMsg(
        online
          ? '已清理旧百科缓存并刷新官方世界状态与补丁公告，下次检索将拉取最新面板与裂罅倾向。'
          : '已清理本地旧百科缓存（当前离线，联网后重新检索即可拉取最新面板与裂罅倾向）。',
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '同步失败，本地旧百科缓存已尝试清理，请稍后重试。');
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <section
      className={`patch-freshness-bar status-${report.status}`}
      aria-label="版本更新与热补变动监测"
      data-testid="patch-freshness-bar"
    >
      <div className="console-card-head">
        <div>
          <strong data-testid="patch-freshness-headline">{report.headline}</strong>
          <small className="patch-freshness-sub">{report.detail}</small>
        </div>
        <div className="wiki-detail-actions">
          {isHttpUrl(report.latestPatch?.link) && (
            <a href={report.latestPatch.link} target="_blank" rel="noreferrer">
              官网补丁公告 ↗
            </a>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            data-testid="patch-refresh-data-btn"
          >
            {refreshing ? '刷新中…' : online ? '↻ 同步新补丁面板/倾向' : '🗑 清旧缓存'}
          </button>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(v => !v)}
            data-testid="patch-details-toggle"
          >
            {expanded ? '收起变动说明' : '热补会变什么？'}
          </button>
        </div>
      </div>

      {doneMsg && (
        <p className="microcopy ws-verified-line" role="status" data-testid="patch-refresh-status">
          {doneMsg}
        </p>
      )}
      {errMsg && (
        <p className="warning" role="alert" style={{margin: 0}}>
          {errMsg}
        </p>
      )}

      {expanded && (
        <div className="patch-details-drawer" data-testid="patch-details-drawer">
          {report.recentPatches.length > 0 && (
            <div className="patch-recent-list">
              <b>近期官方更新 / 热补公告（来自 WFCD 实时抓取）：</b>
              <ul>
                {report.recentPatches.map(item => (
                  <li key={item.id}>
                    {isHttpUrl(item.link) ? (
                      <a href={item.link} target="_blank" rel="noreferrer">
                        [{formatPatchDateShort(item.date)}] {item.title} ↗
                      </a>
                    ) : (
                      <span>
                        [{formatPatchDateShort(item.date)}] {item.title}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="patch-volatility-grid">
            {PATCH_VOLATILITY_GUIDE.map(sec => (
              <div key={sec.title} className="patch-volatility-col">
                <b>{sec.title}</b>
                <ul>
                  {sec.items.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
