import { useState } from 'react';
import { Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import type { GiftSkillRule } from '../live/types';

interface InlineGiftPanelProps {
  rules: GiftSkillRule[];
  onSyncFromServer: () => Promise<{ ok: boolean; message: string }>;
  onResetDefaults: () => void;
  onOpenAddGiftModal: () => void;
  onOpenGiftModal: () => void;
  onToggleGiftRule: (id: string) => void;
  onDeleteGiftRule: (id: string) => void;
  onTestGift: (rule: GiftSkillRule) => void;
}

export function InlineGiftPanel({
  rules,
  onSyncFromServer,
  onResetDefaults,
  onOpenAddGiftModal,
  onOpenGiftModal,
  onToggleGiftRule,
  onDeleteGiftRule,
  onTestGift,
}: InlineGiftPanelProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');

  const handleSync = async () => {
    setSyncing(true);
    setSyncMsg('Đang đồng bộ danh mục quà tiếng Việt từ TikTok...');
    try {
      const res = await onSyncFromServer();
      setSyncMsg(res.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#0F172A]">
            🎁 Quà Tặng TikTok &amp; Đồng Bộ (100% Tiếng Việt)
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Hoa Hồng, Bánh Vòng, Mũ Lưỡi Trai, Chó Corgi — bấm &ldquo;+ Thêm quà TikTok&rdquo; để gán thêm nhiều quà mới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenAddGiftModal}
            className="inline-flex items-center gap-1 rounded-xl bg-[#F59E0B] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#D97706]"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm quà TikTok
          </button>
          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0EA5E9] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#0284C7] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Đang đồng bộ...' : '↻ Đồng bộ quà TikTok'}
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            4 quà mặc định
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-xs font-bold text-[#0369A1]">
          {syncMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className={`flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xs transition ${
              rule.enabled ? '' : 'opacity-60'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-extrabold text-[#0F172A]">{rule.skillName}</span>
                  <span className="rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-black text-[#B45309]">
                    +{rule.points}đ{rule.freezeSeconds ? ` · ❄️${rule.freezeSeconds}s` : ''}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-[#64748B]">{rule.description}</p>
              </div>
              <button
                type="button"
                disabled={!rule.enabled}
                onClick={() => onTestGift(rule)}
                className="shrink-0 rounded-lg border border-[#FDE68A] bg-[#FEFCE8] px-2.5 py-1 text-xs font-extrabold text-[#B45309] hover:bg-[#FEF3C7] disabled:opacity-40"
              >
                ▶ Thử
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={rule.iconUrl}
                  alt={rule.giftName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = '/img/game/gift_rose.webp';
                  }}
                  className="h-11 w-11 shrink-0 rounded-xl border border-[#E2E8F0] bg-white object-contain p-1"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-[#0F172A]">{rule.giftName}</div>
                  <div className="text-[11px] font-semibold text-[#D97706]">
                    🪙 {rule.diamondCount.toLocaleString('vi-VN')} xu
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <label className="flex cursor-pointer items-center gap-1 text-[11px] font-bold text-[#475569]">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={() => onToggleGiftRule(rule.id)}
                    className="h-3.5 w-3.5 accent-[#0EA5E9]"
                  />
                  <span>{rule.enabled ? 'Bật' : 'Tắt'}</span>
                </label>
                <button
                  type="button"
                  onClick={onOpenGiftModal}
                  className="rounded-lg border border-[#BAE6FD] bg-white px-2 py-1 text-[11px] font-extrabold text-[#0369A1] hover:bg-[#E0F2FE]"
                >
                  Đổi
                </button>
                {rule.isCustom && (
                  <button
                    type="button"
                    onClick={() => onDeleteGiftRule(rule.id)}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                    title="Xóa quà thêm mới"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
