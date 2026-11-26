import { useEffect, useRef, useState } from 'react';
import { sendControlAction } from '../live/useLiveEvents';
import type { McSettings } from '../live/types';

const SAMPLE_TEXT = 'Khai đình! Xét xử bị cáo Minh Tuấn về tội xem live chùa không chịu thả tim!';

interface McSettingsPanelProps {
  mcSettings: McSettings;
  onUpdateMc: (patch: Partial<McSettings>) => void;
}

export function McSettingsPanel({ mcSettings, onUpdateMc }: McSettingsPanelProps) {
  const [draftVoice, setDraftVoice] = useState<McSettings['voice']>(mcSettings.voice);
  const [draftRate, setDraftRate] = useState<number>(mcSettings.rate);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [saveError, setSaveError] = useState('');
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const reqCtrlRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setDraftVoice(mcSettings.voice);
    setDraftRate(mcSettings.rate);
  }, [mcSettings.voice, mcSettings.rate]);

  useEffect(() => () => reqCtrlRef.current?.abort(), []);
  useEffect(() => {
    if (!sampleUrl) return;
    return () => URL.revokeObjectURL(sampleUrl);
  }, [sampleUrl]);

  const changed = draftVoice !== mcSettings.voice || Math.abs(draftRate - mcSettings.rate) > 0.001;
  const voiceLabel = draftVoice === 'vi-VN-HoaiMyNeural' ? 'Hoài My' : 'Nam Minh';
  const savedVoiceLabel = mcSettings.voice === 'vi-VN-HoaiMyNeural' ? 'Hoài My' : 'Nam Minh';

  const clearSample = () => {
    reqCtrlRef.current?.abort();
    setSampleUrl(null);
    setLoading(false);
    setStatus('');
  };

  const handleListen = async () => {
    if (loading) {
      clearSample();
      return;
    }
    clearSample();
    const ctrl = new AbortController();
    reqCtrlRef.current = ctrl;
    setLoading(true);
    setStatus(`Đang tạo mẫu giọng ${voiceLabel}…`);

    try {
      const qs = new URLSearchParams({
        text: SAMPLE_TEXT,
        voice: draftVoice,
        rate: String(draftRate),
        hype: '1',
      });
      const resp = await fetch(`/api/tts?${qs.toString()}`, { signal: ctrl.signal });
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        throw new Error(err?.error || 'Không tạo được mẫu giọng Edge TTS.');
      }
      const blob = await resp.blob();
      if (ctrl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      setSampleUrl(url);
      setStatus(`Mẫu giọng ${voiceLabel} đã sẵn sàng.`);
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setStatus(err instanceof Error ? err.message : 'Lỗi tạo mẫu giọng.');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  };

  const handleApply = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const next: Partial<McSettings> = { voice: draftVoice, rate: draftRate };
      onUpdateMc(next);
      const res = await sendControlAction('setMc', {
        data: { enabled: mcSettings.enabled, ...next } as unknown as Record<string, unknown>,
      });
      if (!res?.success) throw new Error(res?.error || 'Lỗi áp dụng');
      setStatus(`Đã áp dụng giọng ${voiceLabel} (${draftRate.toFixed(2)}×) lên sân khấu!`);
    } catch {
      setSaveError('Chưa lưu được cài đặt lên sân khấu. Hãy thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs font-bold text-[#475569]">
          Chọn giọng MC
          <select
            value={draftVoice}
            onChange={(e) => {
              clearSample();
              setDraftVoice(e.target.value as McSettings['voice']);
            }}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-bold text-[#0F172A] focus:border-[#F59E0B] focus:outline-none"
          >
            <option value="vi-VN-NamMinhNeural">Nam Minh</option>
            <option value="vi-VN-HoaiMyNeural">Hoài My</option>
          </select>
        </label>

        <button
          type="button"
          onClick={() => void handleListen()}
          className="rounded-xl bg-[#F59E0B] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#D97706] active:scale-95"
        >
          {loading ? 'Hủy nghe thử' : 'Nghe thử giọng MC'}
        </button>

        <button
          type="button"
          disabled={!changed || saving}
          onClick={() => void handleApply()}
          className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2 text-xs font-extrabold text-[#1E293B] transition hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Áp dụng lên sân khấu
        </button>
      </div>

      {sampleUrl && (
        <audio
          key={sampleUrl}
          src={sampleUrl}
          controls
          autoPlay
          aria-label="Mẫu giọng MC"
          className="h-10 w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
          onPlaying={() => setStatus(`Đang phát mẫu giọng ${voiceLabel} trên bảng điều khiển.`)}
          onEnded={() => setStatus(`Đã phát xong mẫu giọng ${voiceLabel}.`)}
        />
      )}

      <p role="status" className="text-xs font-medium text-[#64748B]">
        {status || 'Mẫu giọng phát trên bảng điều khiển.'}
      </p>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-[#1E293B]">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={mcSettings.enabled}
            disabled={saving}
            onChange={(e) => onUpdateMc({ enabled: e.target.checked })}
            className="h-4 w-4 rounded accent-[#0EA5E9]"
          />
          <span>Bật MC trên sân khấu ({savedVoiceLabel})</span>
        </label>

        <label className="flex items-center gap-2">
          <span>Tốc độ</span>
          <input
            type="range"
            min="0.85"
            max="1.35"
            step="0.05"
            value={draftRate}
            onChange={(e) => {
              clearSample();
              setDraftRate(Number(e.target.value));
            }}
            className="w-28 accent-[#0EA5E9]"
          />
          <span className="tabular-nums font-black text-[#0284C7]">{draftRate.toFixed(2)}×</span>
        </label>
      </div>

      {saveError && (
        <p role="alert" className="text-xs font-bold text-rose-600">
          {saveError}
        </p>
      )}
    </div>
  );
}
