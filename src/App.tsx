import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MonitorPlay, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { ChargeManagerModal } from './components/ChargeManagerModal';
import { CourtStageView, type StageEngineHandle } from './components/CourtStageView';
import { Dashboard } from './components/Dashboard';
import { DisclaimerModal } from './components/DisclaimerModal';
import { GiftSyncModal } from './components/GiftSyncModal';
import {
  addChargeItem,
  loadCharges,
  removeChargeItem,
  resetDefaultCharges,
} from './game/charges';
import {
  loadGiftRules,
  loadSyncedCatalog,
  resetGiftRules,
  saveGiftRules,
  saveSyncedCatalog,
} from './game/giftConfig';
import { judgeVoice } from './game/ttsClient';
import { StageFrame } from './live/StageFrame';
import { sendControlAction, useLiveEvents } from './live/useLiveEvents';
import type {
  ChargeItem,
  GiftSkillRule,
  McSettings,
  ResolutionPreset,
  TikTokGiftItem,
} from './live/types';

type ViewMode = 'game' | 'both' | 'panel';

const RESOLUTION_DIMS: Record<ResolutionPreset['id'], { width: number; height: number }> = {
  '864x1536': { width: 864, height: 1536 },
  '720x1280': { width: 720, height: 1280 },
  '1080x1920': { width: 1080, height: 1920 },
};

export function App() {
  const isStageOnly = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'stage';
  }, []);

  const [viewMode, setViewMode] = useState<ViewMode>('both');
  const [resolutionId, setResolutionId] = useState<ResolutionPreset['id']>('864x1536');
  const [previewMuted, setPreviewMuted] = useState(true);

  const [charges, setCharges] = useState<ChargeItem[]>(() => loadCharges());
  const [giftRules, setGiftRules] = useState<GiftSkillRule[]>(() => loadGiftRules());
  const [giftCatalog, setGiftCatalog] = useState<TikTokGiftItem[]>(() => loadSyncedCatalog());

  const [chargeModalOpen, setChargeModalOpen] = useState(false);
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [giftModalMode, setGiftModalMode] = useState<'list' | 'add'>('list');
  const [disclaimerModalOpen, setDisclaimerModalOpen] = useState(false);

  const [tiktokUsername, setTiktokUsername] = useState(() => {
    try {
      return window.localStorage.getItem('phien_toa_tiktok_user') || '';
    } catch {
      return '';
    }
  });
  const [mcSettings, setMcSettings] = useState<McSettings>(() => judgeVoice.getSettings());

  const stageHandleRef = useRef<StageEngineHandle | null>(null);

  const { status: liveStatus, isSpeaker, stageCount, channelName } = useLiveEvents({
    onChat: (ev) => stageHandleRef.current?.handleChat(ev),
    onGift: (ev) => stageHandleRef.current?.handleGift(ev),
    onLike: (ev) => stageHandleRef.current?.handleLike(ev),
    onMember: (ev) => stageHandleRef.current?.handleMember(ev),
    onFollow: (ev) => stageHandleRef.current?.handleFollow(ev),
    onShare: (ev) => stageHandleRef.current?.handleShare(ev),
    onGiftsUpdated: (rules) => setGiftRules(rules),
    onControl: (ctrl) => stageHandleRef.current?.applyControl(ctrl),
    onMcSync: (mc) => setMcSettings(mc),
    onChannelNameSync: (name) => stageHandleRef.current?.setChannelName(name),
  });

  useEffect(() => {
    fetch('/api/tiktok/status')
      .then((r) => r.json())
      .then((res) => {
        if (res?.savedUsername && !tiktokUsername) {
          setTiktokUsername(res.savedUsername);
        }
      })
      .catch(() => {});

    // Tự động lấy danh sách quà thật kèm icon từ TikTok nếu kho hiện tại mới là danh sách cơ bản
    fetch('/api/gifts')
      .then((r) => r.json())
      .then((res) => {
        if (Array.isArray(res?.catalog) && res.catalog.length > 30) {
          setGiftCatalog(saveSyncedCatalog(res.catalog));
        } else {
          void fetch('/api/sync-gifts', { method: 'POST' })
            .then((sr) => sr.json())
            .then((sdata) => {
              if (Array.isArray(sdata?.catalog) && sdata.catalog.length > 0) {
                setGiftCatalog(saveSyncedCatalog(sdata.catalog));
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  const handleAddCharge = useCallback((text: string) => setCharges((prev) => addChargeItem(prev, text)), []);
  const handleRemoveCharge = useCallback((id: string) => setCharges((prev) => removeChargeItem(prev, id)), []);
  const handleResetCharges = useCallback(() => setCharges(resetDefaultCharges()), []);

  const commitGiftRules = useCallback((nextRules: GiftSkillRule[]) => {
    const saved = saveGiftRules(nextRules);
    setGiftRules(saved);
    void fetch('/api/gifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rules: saved }),
    }).catch(() => {});
  }, []);

  const handleSyncGiftsFromServer = useCallback(async () => {
    try {
      const resp = await fetch('/api/sync-gifts', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok || !data?.success) {
        return { ok: false, message: data?.error || 'Không thể đồng bộ quà từ server.' };
      }
      if (Array.isArray(data.catalog) && data.catalog.length > 0) {
        setGiftCatalog(saveSyncedCatalog(data.catalog));
      }
      const sourceText =
        data.source === 'live'
          ? 'trực tiếp từ phòng LIVE đang kết nối'
          : data.source === 'tiktok-api'
            ? 'từ danh mục TikTok LIVE'
            : 'từ bộ quà tiếng Việt phổ biến tại Việt Nam';
      return {
        ok: true,
        message: `Đã đồng bộ thành công ${data.count} món quà tiếng Việt (${sourceText})!`,
      };
    } catch {
      return {
        ok: true,
        message: `Đang dùng sẵn ${giftCatalog.length} món quà tiếng Việt phổ biến của TikTok Việt Nam.`,
      };
    }
  }, [giftCatalog.length]);

  const handleAssignGift = useCallback(
    (ruleId: string, gift: TikTokGiftItem) => {
      const updated = giftRules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              giftId: gift.id,
              giftName: gift.name,
              diamondCount: gift.diamondCount,
              iconUrl: gift.iconUrl,
              enabled: true,
              aliases: Array.from(new Set([gift.name, ...r.aliases])),
            }
          : r,
      );
      commitGiftRules(updated);
    },
    [giftRules, commitGiftRules],
  );

  const handleAddGiftRule = useCallback(
    (newRule: GiftSkillRule) => {
      commitGiftRules([...giftRules, newRule]);
    },
    [giftRules, commitGiftRules],
  );

  const handleToggleGiftRule = useCallback(
    (ruleId: string) => {
      commitGiftRules(giftRules.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)));
    },
    [giftRules, commitGiftRules],
  );

  const handleDeleteGiftRule = useCallback(
    (ruleId: string) => {
      commitGiftRules(giftRules.filter((r) => r.id !== ruleId || !r.isCustom));
    },
    [giftRules, commitGiftRules],
  );

  const handleResetGifts = useCallback(() => {
    const defaults = resetGiftRules();
    setGiftRules(defaults);
    void fetch('/api/gifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reset: true }),
    }).catch(() => {});
  }, []);

  const handleConnectTikTok = useCallback(async (username: string) => {
    try {
      window.localStorage.setItem('phien_toa_tiktok_user', username);
    } catch {
      // Bỏ qua
    }
    try {
      const resp = await fetch('/api/tiktok/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success) {
        return { ok: false, error: data?.error || 'Kết nối thất bại.' };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }, []);

  const handleDisconnectTikTok = useCallback(async () => {
    await fetch('/api/tiktok/disconnect', { method: 'POST' }).catch(() => {});
  }, []);

  const handleUpdateMc = useCallback((patch: Partial<McSettings>) => {
    judgeVoice.updateSettings(patch);
    const next = judgeVoice.getSettings();
    setMcSettings(next);
    void sendControlAction('setMc', { data: next as unknown as Record<string, unknown> }).catch(() => {});
  }, []);

  const getSnapshot = useCallback(() => stageHandleRef.current?.getSnapshot() ?? null, []);

  const stageElement = (muted: boolean) => (
    <CourtStageView
      charges={charges}
      giftRules={giftRules}
      giftCatalog={giftCatalog}
      liveStatus={liveStatus}
      channelName={channelName}
      muted={muted}
      onEngineReady={(h) => {
        stageHandleRef.current = h;
      }}
    />
  );

  if (isStageOnly) {
    const dims = RESOLUTION_DIMS[resolutionId];
    return (
      <StageFrame width={dims.width} height={dims.height} fitToViewport>
        <div
          style={{
            width: 864,
            height: 1536,
            transform: dims.width !== 864 ? `scale(${dims.width / 864})` : undefined,
            transformOrigin: 'top left',
          }}
        >
          {stageElement(!isSpeaker)}
        </div>
      </StageFrame>
    );
  }

  const stageOpenUrl = typeof window !== 'undefined' ? `${window.location.origin}/?view=stage` : '/?view=stage';

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-[#0F172A]">
      {/* Thanh Top Bar Tông Sáng (giữ đúng màu sáng của game) */}
      <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#FDE68A] bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm font-black tracking-wide text-[#B45309]">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#FEF3C7] text-base">⚖️</span>
            Phiên Tòa Hỗn Loạn · Xử Án Livestream
          </span>

          <div className="flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
            {[
              { id: 'game', label: 'Chỉ game' },
              { id: 'both', label: 'Game + bảng điều khiển' },
              { id: 'panel', label: 'Chỉ bảng điều khiển' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id as ViewMode)}
                className={`rounded-lg px-3 py-1 text-xs font-extrabold transition ${
                  viewMode === tab.id ? 'bg-[#F59E0B] text-white shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={resolutionId}
            onChange={(e) => setResolutionId(e.target.value as ResolutionPreset['id'])}
            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-bold text-[#334155]"
            title="Chọn độ phân giải khung Stage"
          >
            <option value="864x1536">864×1536</option>
            <option value="720x1280">720×1280</option>
            <option value="1080x1920">1080×1920</option>
          </select>

          <button
            type="button"
            onClick={() => setChargeModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#F59E0B] bg-[#FEF3C7] px-3 py-1.5 text-xs font-extrabold text-[#92400E] hover:bg-[#FDE68A]"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm Tội Danh
          </button>

          <button
            type="button"
            onClick={() => {
              setGiftModalMode('add');
              setGiftModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-[#F59E0B] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#D97706]"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm quà TikTok
          </button>

          <button
            type="button"
            onClick={() => {
              setGiftModalMode('list');
              setGiftModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[#38BDF8] bg-[#E0F2FE] px-3 py-1.5 text-xs font-extrabold text-[#0369A1] hover:bg-[#BAE6FD]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Đồng bộ quà TikTok
          </button>

          <button
            type="button"
            onClick={() => setDisclaimerModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-extrabold text-[#334155] hover:bg-[#F8FAFC]"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#D97706]" />
            7 lưu ý
          </button>

          <a
            href={stageOpenUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0284C7]"
          >
            <MonitorPlay className="h-3.5 w-3.5" />
            Mở Stage ({resolutionId})
          </a>
        </div>
      </div>

      {viewMode === 'game' ? (
        <StageFrame width={864} height={1536} fitToViewport topOffsetPx={56}>
          {stageElement(!isSpeaker)}
        </StageFrame>
      ) : (
        <Dashboard
          status={liveStatus}
          stageCount={stageCount}
          channelName={channelName}
          mcSettings={mcSettings}
          charges={charges}
          giftRules={giftRules}
          tiktokUsername={tiktokUsername}
          previewMuted={previewMuted}
          getSnapshot={getSnapshot}
          onTogglePreviewMuted={() => setPreviewMuted((m) => !m)}
          onChangeUsername={setTiktokUsername}
          onConnectTikTok={handleConnectTikTok}
          onDisconnectTikTok={handleDisconnectTikTok}
          onUpdateMc={handleUpdateMc}
          onAddCharge={handleAddCharge}
          onRemoveCharge={handleRemoveCharge}
          onResetCharges={handleResetCharges}
          onOpenChargeModal={() => setChargeModalOpen(true)}
          onSyncGifts={handleSyncGiftsFromServer}
          onResetGifts={handleResetGifts}
          onOpenAddGiftModal={() => {
            setGiftModalMode('add');
            setGiftModalOpen(true);
          }}
          onOpenGiftModal={() => {
            setGiftModalMode('list');
            setGiftModalOpen(true);
          }}
          onToggleGiftRule={handleToggleGiftRule}
          onDeleteGiftRule={handleDeleteGiftRule}
          preview={
            viewMode === 'both' ? (
              <div style={{ width: 378, height: 672 }} className="relative overflow-hidden bg-[#FFFDF7]">
                <div style={{ width: 864, height: 1536, transform: 'scale(0.4375)', transformOrigin: '0 0' }}>
                  {stageElement(previewMuted)}
                </div>
              </div>
            ) : null
          }
        />
      )}

      <ChargeManagerModal
        isOpen={chargeModalOpen}
        charges={charges}
        onAddCharge={handleAddCharge}
        onRemoveCharge={handleRemoveCharge}
        onResetDefaults={handleResetCharges}
        onClose={() => setChargeModalOpen(false)}
      />

      <GiftSyncModal
        isOpen={giftModalOpen}
        initialMode={giftModalMode}
        rules={giftRules}
        catalog={giftCatalog}
        onSyncFromServer={handleSyncGiftsFromServer}
        onAssignGift={handleAssignGift}
        onAddGiftRule={handleAddGiftRule}
        onToggleGiftRule={handleToggleGiftRule}
        onDeleteGiftRule={handleDeleteGiftRule}
        onResetDefaults={handleResetGifts}
        onClose={() => setGiftModalOpen(false)}
      />

      <DisclaimerModal isOpen={disclaimerModalOpen} onClose={() => setDisclaimerModalOpen(false)} />
    </div>
  );
}

export default App;
