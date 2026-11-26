import { useState, type FormEvent } from 'react';
import { Plus, RotateCcw, Trash2, X, Scale } from 'lucide-react';
import type { ChargeItem } from '../live/types';

interface ChargeManagerModalProps {
  isOpen: boolean;
  charges: ChargeItem[];
  onAddCharge: (text: string) => void;
  onRemoveCharge: (id: string) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export function ChargeManagerModal({
  isOpen,
  charges,
  onAddCharge,
  onRemoveCharge,
  onResetDefaults,
  onClose,
}: ChargeManagerModalProps) {
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) {
      setNotice('Vui lòng nhập nội dung tội danh hài hước trước khi thêm.');
      return;
    }
    if (charges.some((c) => c.text.toLowerCase() === trimmed.toLowerCase())) {
      setNotice('Tội danh này đã có trong danh sách rồi!');
      return;
    }
    onAddCharge(trimmed);
    setInput('');
    setNotice('Đã thêm tội danh mới và tự động lưu vào trình duyệt!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#FDE68A] bg-white text-[#0F172A] shadow-[0_24px_60px_rgba(15,23,42,0.18)]">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-[#FDE68A] bg-[#FFFDF7] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">Quản Lý Kho Tội Danh Hài Hước</h2>
              <p className="text-xs font-medium text-[#64748B]">
                Đang có <b className="text-[#D97706]">{charges.length}</b> tội danh · Tự động lưu vào trình duyệt
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E2E8F0] bg-white p-2 text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form thêm nhanh */}
        <form onSubmit={handleSubmit} className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569]">
            Thêm tội danh mới cho bị cáo
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (notice) setNotice('');
              }}
              maxLength={110}
              placeholder="Ví dụ: uống hết trân châu mới chịu khuấy ly trà sữa..."
              className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#FDE68A]"
              autoFocus
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F59E0B] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#D97706] active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Thêm
            </button>
          </div>
          {notice && <p className="mt-2 text-xs font-semibold text-[#0284C7]">{notice}</p>}
        </form>

        {/* Thanh công cụ danh sách */}
        <div className="flex items-center justify-between border-b border-[#F1F5F9] bg-white px-6 py-2.5 text-xs">
          <span className="font-semibold text-[#64748B]">
            Tất cả tội danh đều được đưa ngay vào vòng quay xét xử ngẫu nhiên.
          </span>
          <button
            type="button"
            onClick={() => {
              onResetDefaults();
              setNotice('Đã khôi phục 36 tội danh mặc định ban đầu.');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-bold text-[#334155] transition hover:border-[#FDE68A] hover:bg-[#FEF3C7]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Khôi phục mặc định
          </button>
        </div>

        {/* Danh sách tội danh */}
        <div className="flex-1 space-y-2 overflow-y-auto bg-[#FFFDF7] px-6 py-4">
          {charges.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2.5 shadow-sm transition hover:border-[#FDE68A]"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-xs font-extrabold text-[#475569]">
                  {idx + 1}
                </span>
                <span className="truncate text-sm font-semibold text-[#1E293B]" title={item.text}>
                  {item.text}
                </span>
                {item.isCustom && (
                  <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#B45309]">
                    Tự thêm
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={charges.length <= 1}
                onClick={() => onRemoveCharge(item.id)}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                title={charges.length <= 1 ? 'Phải giữ lại ít nhất 1 tội danh' : 'Xóa tội danh này'}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
