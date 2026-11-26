import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, Plus, RefreshCw, RotateCcw, Search, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { GIFT_ICONS, SKILL_PRESETS, toVietnameseGiftName } from '../game/giftConfig';
import { uploadGiftImage } from '../game/imageUpload';
import type { GiftSkillId, GiftSkillRule, TikTokGiftItem } from '../live/types';

interface GiftSyncModalProps {
  isOpen: boolean;
  initialMode?: 'list' | 'add';
  rules: GiftSkillRule[];
  catalog: TikTokGiftItem[];
  onSyncFromServer: () => Promise<{ ok: boolean; message: string }>;
  onAssignGift: (ruleId: string, gift: TikTokGiftItem) => void;
  onAddGiftRule: (newRule: GiftSkillRule) => void;
  onToggleGiftRule: (ruleId: string) => void;
  onDeleteGiftRule: (ruleId: string) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

type CoinRange = 'all' | 'low' | 'mid' | 'high';

export function GiftSyncModal({
  isOpen,
  initialMode = 'list',
  rules,
  catalog,
  onSyncFromServer,
  onAssignGift,
  onAddGiftRule,
  onToggleGiftRule,
  onDeleteGiftRule,
  onResetDefaults,
  onClose,
}: GiftSyncModalProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [pickingTarget, setPickingTarget] = useState<string | 'new_form' | null>(null);
  const [showAddForm, setShowAddForm] = useState(initialMode === 'add');

  const [query, setQuery] = useState('');
  const [coinRange, setCoinRange] = useState<CoinRange>('all');

  // Form thêm quà TikTok mới
  const [draftSkill, setDraftSkill] = useState<GiftSkillId>('lawyer');
  const [draftGiftName, setDraftGiftName] = useState('');
  const [draftGiftId, setDraftGiftId] = useState('');
  const [draftCoins, setDraftCoins] = useState(10);
  const [draftPoints, setDraftPoints] = useState(SKILL_PRESETS.lawyer.defaultPoints);
  const [draftIconUrl, setDraftIconUrl] = useState(GIFT_ICONS.bouquet);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadErr, setUploadErr] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setShowAddForm(initialMode === 'add');
      setPickingTarget(null);
      setSyncMessage('');
    }
  }, [isOpen, initialMode]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      if (coinRange === 'low' && item.diamondCount > 10) return false;
      if (coinRange === 'mid' && (item.diamondCount <= 10 || item.diamondCount > 100)) return false;
      if (coinRange === 'high' && item.diamondCount <= 100) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || String(item.id).includes(q);
    });
  }, [catalog, query, coinRange]);

  if (!isOpen) return null;

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage('Đang gửi yêu cầu đồng bộ danh sách quà tiếng Việt từ TikTok...');
    try {
      const res = await onSyncFromServer();
      setSyncMessage(res.message);
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateGift = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = toVietnameseGiftName(draftGiftName.trim());
    if (!cleanName || cleanName === 'Quà Tặng Bí Ẩn') {
      setSyncMessage('Vui lòng nhập hoặc chọn một món quà TikTok trước khi lưu.');
      return;
    }
    const preset = SKILL_PRESETS[draftSkill];
    const parsedId = Number(draftGiftId);
    const created: GiftSkillRule = {
      id: `custom_gift_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      skillId: draftSkill,
      skillName: preset.skillName,
      description: preset.description,
      emoji: preset.emoji,
      points: Math.max(1, Math.min(5000, Number(draftPoints) || preset.defaultPoints)),
      freezeSeconds: preset.freezeSeconds,
      enabled: true,
      isCustom: true,
      giftId: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null,
      giftName: cleanName,
      aliases: [cleanName],
      diamondCount: Math.max(0, Math.round(Number(draftCoins) || 0)),
      iconUrl: draftIconUrl.trim() || GIFT_ICONS.rose,
    };
    onAddGiftRule(created);
    setSyncMessage(`Đã thêm quà TikTok "${created.giftName}" (${created.skillName}) vào game!`);
    setDraftGiftName('');
    setDraftGiftId('');
    setShowAddForm(false);
  };

  const editingRule = pickingTarget && pickingTarget !== 'new_form' ? rules.find((r) => r.id === pickingTarget) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-[#BAE6FD] bg-white text-[#0F172A] shadow-[0_24px_60px_rgba(15,23,42,0.18)]">
        {/* Header Modal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">Quản Lý &amp; Đồng Bộ Quà TikTok Tiếng Việt</h2>
              <p className="text-xs font-medium text-[#64748B]">
                Kho quà hiện có <b className="text-[#0284C7]">{catalog.length}</b> món quà tiếng Việt · Tự động lưu vào trình duyệt
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPickingTarget(null);
                setShowAddForm((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#F59E0B] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#D97706]"
            >
              <Plus className="h-4 w-4" />
              {showAddForm ? 'Xem danh sách quà' : 'Thêm quà TikTok'}
            </button>
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0284C7] disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Đang đồng bộ...' : 'Đồng bộ quà TikTok'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E2E8F0] bg-white p-2 text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {syncMessage && (
          <div className="border-b border-[#BAE6FD] bg-[#F0F9FF] px-6 py-2.5 text-xs font-bold text-[#0369A1]">
            {syncMessage}
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-[#FFFDF7] p-6">
          {pickingTarget ? (
            /* Màn hình chọn quà từ danh mục TikTok */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] px-4 py-3">
                <div className="text-sm font-bold text-[#92400E]">
                  {pickingTarget === 'new_form'
                    ? 'Chọn món quà TikTok muốn thêm vào game'
                    : `Đang thay quà cho: ${editingRule?.skillName || ''} (${editingRule?.giftName || ''})`}
                </div>
                <button
                  type="button"
                  onClick={() => setPickingTarget(null)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC]"
                >
                  ← Quay lại
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm tên quà tiếng Việt hoặc mã quà..."
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-sm font-medium text-[#0F172A] focus:border-[#0EA5E9] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'Tất cả' },
                    { id: 'low', label: '1 - 10 xu' },
                    { id: 'mid', label: '11 - 100 xu' },
                    { id: 'high', label: 'Trên 100 xu' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCoinRange(tab.id as CoinRange)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        coinRange === tab.id
                          ? 'bg-[#0EA5E9] text-white'
                          : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {filteredCatalog.slice(0, 80).map((gift) => {
                  const isCurrent = editingRule && (editingRule.giftId === gift.id || editingRule.giftName === gift.name);
                  return (
                    <button
                      key={`${gift.id}_${gift.name}`}
                      type="button"
                      onClick={() => {
                        if (pickingTarget === 'new_form') {
                          setDraftGiftName(gift.name);
                          setDraftGiftId(String(gift.id));
                          setDraftCoins(gift.diamondCount);
                          setDraftIconUrl(gift.iconUrl);
                          setPickingTarget(null);
                        } else if (editingRule) {
                          onAssignGift(editingRule.id, gift);
                          setSyncMessage(`Đã gán "${gift.name}" vào kỹ năng "${editingRule.skillName}"!`);
                          setPickingTarget(null);
                        }
                      }}
                      className={`relative flex flex-col items-center rounded-2xl border-2 p-3 text-center transition ${
                        isCurrent
                          ? 'border-[#0EA5E9] bg-[#F0F9FF]'
                          : 'border-[#E2E8F0] bg-white hover:border-[#FDE68A] hover:bg-[#FFFDF7]'
                      }`}
                    >
                      {isCurrent && (
                        <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#0EA5E9] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <img
                        src={gift.iconUrl || '/img/game/gift_rose.webp'}
                        alt={gift.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.src = '/img/game/gift_rose.webp';
                        }}
                        className="h-12 w-12 object-contain"
                      />
                      <div className="mt-2 line-clamp-1 text-xs font-extrabold text-[#0F172A]">{gift.name}</div>
                      <div className="mt-0.5 text-[11px] font-bold text-[#D97706]">
                        🪙 {gift.diamondCount.toLocaleString('vi-VN')} xu
                      </div>
                    </button>
                  );
                })}
              </div>
              {filteredCatalog.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-sm font-semibold text-[#64748B]">
                  Không tìm thấy quà nào phù hợp với từ khóa &ldquo;{query}&rdquo;.
                </div>
              )}
            </div>
          ) : showAddForm ? (
            /* Form Thêm quà TikTok mới */
            <form onSubmit={handleCreateGift} className="mx-auto max-w-2xl space-y-4 rounded-3xl border-2 border-[#FDE68A] bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-[#0F172A]">+ Thêm Quà TikTok Mới Vào Phiên Tòa</h3>
                  <p className="text-xs text-[#64748B]">
                    Chọn món quà từ danh mục TikTok hoặc tự nhập tên quà tiếng Việt và chọn kỹ năng kích hoạt.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickingTarget('new_form')}
                  className="rounded-xl border border-[#38BDF8] bg-[#E0F2FE] px-3 py-1.5 text-xs font-extrabold text-[#0369A1] hover:bg-[#BAE6FD]"
                >
                  🔍 Chọn từ kho quà TikTok
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-[#475569]">
                  Tên quà TikTok (Tiếng Việt)
                  <input
                    required
                    type="text"
                    value={draftGiftName}
                    onChange={(e) => setDraftGiftName(e.target.value)}
                    placeholder="Ví dụ: Bó Hoa Hồng, Pháo Giấy..."
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A] focus:border-[#F59E0B] focus:outline-none"
                  />
                </label>

                <label className="text-xs font-bold text-[#475569]">
                  Kỹ năng kích hoạt trong game
                  <select
                    value={draftSkill}
                    onChange={(e) => {
                      const next = e.target.value as GiftSkillId;
                      setDraftSkill(next);
                      setDraftPoints(SKILL_PRESETS[next].defaultPoints);
                    }}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-bold text-[#0F172A]"
                  >
                    <option value="lawyer">🌹 Thuê Luật Sư Gà Mờ (+15đ)</option>
                    <option value="bribe">🍩 Đút Lót Thẩm Phán (+50đ)</option>
                    <option value="witness">🧢 Nhân Chứng Bí Ẩn (+150đ · Đóng băng 5s)</option>
                    <option value="baogong">🐶 Bao Thanh Thiên Giáng Thế (+500đ)</option>
                  </select>
                </label>

                <label className="text-xs font-bold text-[#475569]">
                  Điểm cộng cho phe người tặng
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={draftPoints}
                    onChange={(e) => setDraftPoints(Math.max(1, Number(e.target.value) || 15))}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs font-bold text-[#475569]">
                    Giá xu TikTok
                    <input
                      type="number"
                      min={0}
                      value={draftCoins}
                      onChange={(e) => setDraftCoins(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A]"
                    />
                  </label>
                  <label className="text-xs font-bold text-[#475569]">
                    Mã Gift ID (tùy chọn)
                    <input
                      type="number"
                      min={0}
                      value={draftGiftId}
                      onChange={(e) => setDraftGiftId(e.target.value)}
                      placeholder="VD: 8913"
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A]"
                    />
                  </label>
                </div>

                <div className="text-xs font-bold text-[#475569] sm:col-span-2">
                  <span>Ảnh biểu tượng quà (link ảnh hoặc tải ảnh từ máy)</span>
                  <div className="mt-1 flex flex-wrap items-center gap-2.5">
                    <img
                      src={draftIconUrl}
                      alt="Xem trước icon quà"
                      className="h-11 w-11 shrink-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] object-contain p-1"
                    />
                    <input
                      type="text"
                      value={draftIconUrl}
                      onChange={(e) => setDraftIconUrl(e.target.value)}
                      className="min-w-[180px] flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F172A]"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingImg(true);
                        setUploadErr('');
                        try {
                          const url = await uploadGiftImage(file);
                          setDraftIconUrl(url);
                        } catch (err) {
                          setUploadErr(err instanceof Error ? err.message : String(err));
                        } finally {
                          setUploadingImg(false);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingImg}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingImg ? 'Đang tải...' : 'Tải ảnh từ máy'}
                    </button>
                  </div>
                  {uploadErr && <div className="mt-1 text-xs font-bold text-rose-600">⚠️ {uploadErr}</div>}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#F1F5F9] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs font-bold text-[#475569]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F59E0B] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#D97706]"
                >
                  Lưu quà TikTok vào game
                </button>
              </div>
            </form>
          ) : (
            /* Danh sách quy tắc quà hiện có */
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#334155]">
                  Danh sách các quà TikTok đang kích hoạt hiệu ứng ({rules.length} quà):
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    setSyncMessage('Đã khôi phục 4 quà mặc định: Hoa Hồng, Bánh Vòng, Mũ Lưỡi Trai, Chó Corgi.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#334155] transition hover:border-[#FDE68A] hover:bg-[#FEF3C7]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Khôi phục 4 quà mặc định
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className={`flex flex-col justify-between rounded-2xl border-2 bg-white p-4 shadow-sm transition ${
                      rule.enabled ? 'border-[#E2E8F0] hover:border-[#FDE68A]' : 'border-[#E2E8F0] opacity-60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-extrabold text-[#B45309]">
                              {rule.emoji} +{rule.points} điểm
                              {rule.freezeSeconds ? ` · Đóng băng ${rule.freezeSeconds}s` : ''}
                            </span>
                            {rule.isCustom && (
                              <span className="rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-extrabold text-[#0369A1]">
                                Quà thêm mới
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2 text-base font-extrabold text-[#0F172A]">{rule.skillName}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-[#475569]">{rule.description}</p>
                        </div>

                        <label className="flex cursor-pointer items-center gap-1 text-xs font-bold text-[#334155]">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={() => onToggleGiftRule(rule.id)}
                            className="h-4 w-4 accent-[#0EA5E9]"
                          />
                          <span>{rule.enabled ? 'Bật' : 'Tắt'}</span>
                        </label>
                      </div>

                      <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        <img
                          src={rule.iconUrl}
                          alt={rule.giftName}
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 shrink-0 rounded-xl border border-[#E2E8F0] bg-white object-contain p-1"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-extrabold text-[#0F172A]">{rule.giftName}</div>
                          <div className="text-xs font-semibold text-[#D97706]">
                            🪙 {rule.diamondCount.toLocaleString('vi-VN')} xu
                            {rule.giftId ? ` · Mã #${rule.giftId}` : ''}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPickingTarget(rule.id)}
                        className="flex-1 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] py-2 text-xs font-extrabold text-[#0369A1] transition hover:bg-[#E0F2FE]"
                      >
                        Đổi quà TikTok
                      </button>
                      {rule.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteGiftRule(rule.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
