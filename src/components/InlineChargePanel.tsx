import { useState, type FormEvent } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { sendControlAction } from '../live/useLiveEvents';
import type { ChargeItem } from '../live/types';

interface InlineChargePanelProps {
  charges: ChargeItem[];
  onAddCharge: (text: string) => void;
  onRemoveCharge: (id: string) => void;
  onResetDefaults: () => void;
  onOpenFullModal: () => void;
}

export function InlineChargePanel({
  charges,
  onAddCharge,
  onRemoveCharge,
  onResetDefaults,
  onOpenFullModal,
}: InlineChargePanelProps) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');

  const handleQuickAdd = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    if (charges.some((c) => c.text.toLowerCase() === clean.toLowerCase())) {
      setMsg('Tội danh này đã tồn tại.');
      return;
    }
    onAddCharge(clean);
    setText('');
    setMsg('Đã thêm tội danh mới & tự động lưu!');
  };

  const previewList = charges.slice(0, 6);

  return (
    <div className="space-y-3 rounded-2xl border border-[#FDE68A] bg-[#FFFDF7] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#0F172A]">
            📜 Kho Tội Danh Hài Hước ({charges.length} tội)
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Thêm nhanh tội danh mới để đưa ngay vào vòng quay xét xử hoặc bấm &ldquo;▶ Xử tội này&rdquo; để test tức thì.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Mặc định (36)
          </button>
          <button
            type="button"
            onClick={onOpenFullModal}
            className="rounded-xl border border-[#F59E0B] bg-[#FEF3C7] px-3 py-1.5 text-xs font-extrabold text-[#92400E] hover:bg-[#FDE68A]"
          >
            Xem &amp; sửa tất cả
          </button>
        </div>
      </div>

      <form onSubmit={handleQuickAdd} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (msg) setMsg('');
          }}
          maxLength={110}
          placeholder="Nhập tội danh mới (vd: lén uống trà sữa không rủ chủ kênh)..."
          className="min-w-[200px] flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#F59E0B] focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl bg-[#F59E0B] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#D97706]"
        >
          <Plus className="h-3.5 w-3.5" />
          + Thêm Tội Danh
        </button>
      </form>

      {msg && <div className="text-xs font-bold text-[#0284C7]">{msg}</div>}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {previewList.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 shadow-xs"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-[#1E293B]" title={item.text}>
                {item.text}
              </div>
              {item.isCustom && (
                <span className="mt-0.5 inline-block rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-extrabold text-[#B45309]">
                  Tự thêm
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void sendControlAction('forceCharge', { text: item.text })}
                className="rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-1 text-[11px] font-extrabold text-[#0369A1] hover:bg-[#E0F2FE]"
                title="Đưa ngay tội danh này lên bảng xét xử"
              >
                ▶ Xử
              </button>
              <button
                type="button"
                disabled={charges.length <= 1}
                onClick={() => onRemoveCharge(item.id)}
                className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100 disabled:opacity-40"
                title="Xóa tội danh"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
