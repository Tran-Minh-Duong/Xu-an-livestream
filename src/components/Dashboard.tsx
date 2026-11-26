import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../game/soundEffects';
import { startAutoLive } from '../live/autoLive';
import { getStageStudioUrl } from '../live/page';
import { emitTestEvent, sendControlAction } from '../live/useLiveEvents';
import type {
  ChargeItem,
  CourtSnapshot,
  GiftSkillRule,
  LiveStatus,
  McSettings,
} from '../live/types';
import { InlineChargePanel } from './InlineChargePanel';
import { InlineGiftPanel } from './InlineGiftPanel';
import { McSettingsPanel } from './McSettingsPanel';

interface DashboardProps {
  status: LiveStatus;
  stageCount: number;
  channelName: string;
  mcSettings: McSettings;
  charges: ChargeItem[];
  giftRules: GiftSkillRule[];
  tiktokUsername: string;
  previewMuted: boolean;
  getSnapshot: () => CourtSnapshot | null;
  onTogglePreviewMuted: () => void;
  onChangeUsername: (val: string) => void;
  onConnectTikTok: (username: string) => Promise<{ ok: boolean; error?: string }>;
  onDisconnectTikTok: () => Promise<void>;
  onUpdateMc: (patch: Partial<McSettings>) => void;
  onAddCharge: (text: string) => void;
  onRemoveCharge: (id: string) => void;
  onResetCharges: () => void;
  onOpenChargeModal: () => void;
  onSyncGifts: () => Promise<{ ok: boolean; message: string }>;
  onResetGifts: () => void;
  onOpenAddGiftModal: () => void;
  onOpenGiftModal: () => void;
  onToggleGiftRule: (id: string) => void;
  onDeleteGiftRule: (id: string) => void;
  preview: ReactNode;
}

const DISCLAIMER_ITEMS = [
  {
    title: '1. Nội dung xét xử và hình phạt chỉ mang tính giải trí hư cấu',
    body: 'Toàn bộ tội danh ("xem live chùa không thả tim", "thức khuya lướt TikTok", "ăn mảnh không rủ"...) và hình phạt hoạt hình trong game đều là tình huống tấu hài, không mang tính xúc phạm, phán xét hay quy chụp danh dự bất kỳ cá nhân nào. Giao diện đã tối ưu cho khung hình dọc 864x1536 để vừa màn hình điện thoại.',
  },
  {
    title: '2. Không dùng game để cá cược hay trao thưởng',
    body: 'Game chỉ thống kê bảng xếp hạng Top Công Dân Gương Mẫu và Top Thẩm Phán Quyền Lực cho vui, không có giải thưởng. Nếu bạn tự đặt thêm thưởng tiền, quà hay tổ chức bắt kèo thắng thua giữa hai phe Vô Tội và Có Tội, việc đó có thể bị coi là cờ bạc, cá cược hoặc trò chơi có thưởng trái phép theo luật, và bạn tự chịu hoàn toàn trách nhiệm.',
  },
  {
    title: '3. Tiền quà là thu nhập của bạn',
    body: 'Quà người xem tặng để thuê luật sư, đút lót thẩm phán hay gọi Bao Thanh Thiên là thu nhập của người live. Việc kê khai, nộp thuế thì bạn tự tìm hiểu theo quy định hiện hành.',
  },
  {
    title: '4. Kết nối và giọng đọc dùng công cụ không chính thức',
    body: 'Game nối vào phòng live (bắt comment, bắt quà) và tạo giọng đọc Thẩm Phán qua công cụ bên ngoài (Edge TTS), không phải công cụ chính thức của nền tảng hay của Microsoft, Google. Các công cụ này có thể ngừng chạy bất cứ lúc nào. Rủi ro với tài khoản của bạn (bị hạn chế, khoá tính năng live) bạn tự cân nhắc.',
  },
  {
    title: '5. Bộ lọc từ tục không bắt được hết',
    body: 'Game chỉ nhận các từ khoá lệnh hợp lệ (len, 1, 2, votoi, cotoi, bao) và đã lọc tên hiển thị nhạy cảm, MC không bao giờ đọc nguyên văn comment tự do của người xem. Dù vậy người xem luôn nghĩ ra cách đặt tên lách luật, nên chủ kênh vẫn phải tự để mắt và chịu trách nhiệm về nội dung buổi live của mình.',
  },
  {
    title: '6. Danh sách tội danh và quà tặng tiếng Việt',
    body: 'Danh sách tội danh hài hước và cấu hình quà tặng tiếng Việt (Hoa Hồng, Bánh Vòng, Mũ Lưỡi Trai, Chó Corgi...) được soạn sẵn theo mức cân bằng giải trí. Bạn có thể bấm trực tiếp nút "+ Thêm Tội Danh" hoặc nút "Đồng bộ quà TikTok" ngay trên giao diện game để tùy chỉnh theo ý thích, hoặc sửa mặc định trong src/game/charges.ts và src/game/giftConfig.ts.',
  },
  {
    title: '7. Dùng game là bạn tự chịu trách nhiệm',
    body: 'Game được chia sẻ nguyên trạng, không kèm cam kết gì. Tác giả không chịu trách nhiệm về thiệt hại hay rắc rối pháp lý phát sinh khi bạn sử dụng. Mấy điều trên là tự tìm hiểu, không phải tư vấn pháp lý. Ai live với mục đích kinh doanh thì nên hỏi luật sư.',
  },
];

const HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi'];
const TEN = ['Lan Anh', 'Minh Tuấn', 'Thu Hà', 'Quốc Bảo', 'Ngọc Mai', 'Hoàng Long', 'Gia Huy', 'Khánh Vy', 'Bé Na 🌸', 'duyanh99'];
let uidSeq = 0;
function makeFakeViewer() {
  uidSeq += 1;
  const nickname = uidSeq % 6 === 0 ? TEN[uidSeq % TEN.length] : `${HO[uidSeq % HO.length]} ${TEN[(uidSeq * 3) % TEN.length]}`;
  return { nickname, username: `viewer_${Date.now().toString(36)}_${uidSeq}` };
}

function parseTikTokUser(raw: string): string {
  let s = String(raw || '').trim();
  if (!s) return '';
  const match = s.match(/@([a-zA-Z0-9_.]+)/i);
  if (match) return match[1];
  s = s.split('?')[0].replace(/^@/, '').replace(/\/$/, '').trim();
  if (s.includes('/')) {
    const parts = s.split('/').filter(Boolean);
    s = (parts[parts.length - 1] || '').replace(/^@/, '');
  }
  return s;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Card({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-extrabold text-[#0F172A]">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-xs font-bold text-[#64748B]">{title}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Btn({
  children,
  onClick,
  disabled,
  tone = 'primary',
  active = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'ghost' | 'danger';
  active?: boolean;
}) {
  const cls = active
    ? 'bg-[#F59E0B] text-white shadow-sm'
    : {
        primary: 'bg-[#F59E0B] text-white hover:bg-[#D97706] shadow-sm',
        ghost: 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] hover:border-[#CBD5E1] hover:bg-[#F1F5F9]',
        danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
      }[tone];

  return (
    <button
      type="button"
      onClick={() => {
        soundEngine.unlock();
        onClick?.();
      }}
      disabled={disabled}
      className={`rounded-xl px-3 py-2 text-xs font-extrabold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${cls}`}
    >
      {children}
    </button>
  );
}

export function Dashboard({
  status,
  stageCount,
  channelName,
  mcSettings,
  charges,
  giftRules,
  tiktokUsername,
  previewMuted,
  getSnapshot,
  onTogglePreviewMuted,
  onChangeUsername,
  onConnectTikTok,
  onDisconnectTikTok,
  onUpdateMc,
  onAddCharge,
  onRemoveCharge,
  onResetCharges,
  onOpenChargeModal,
  onSyncGifts,
  onResetGifts,
  onOpenAddGiftModal,
  onOpenGiftModal,
  onToggleGiftRule,
  onDeleteGiftRule,
  preview,
}: DashboardProps) {
  const [nameText, setNameText] = useState('');
  const [speakText, setSpeakText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [commentTestMsg, setCommentTestMsg] = useState('');
  const [simInfo, setSimInfo] = useState('');
  const [stats, setStats] = useState<CourtSnapshot | null>(() => getSnapshot());

  // Âm lượng trên live
  const [sfxVol, setSfxVol] = useState(1);
  const [mcVol, setMcVol] = useState(mcSettings.volume ?? 1);

  // Live tự động 1 vòng
  const [autoRun, setAutoRun] = useState<{ people: number; elapsedMs: number; sent: number; done: boolean } | null>(null);
  const sim30StopRef = useRef<(() => void) | null>(null);
  const autoRoundStopRef = useRef<(() => void) | null>(null);
  const rulesRef = useRef(giftRules);
  rulesRef.current = giftRules;

  useEffect(() => {
    const t = window.setInterval(() => {
      setStats(getSnapshot());
    }, 550);
    return () => {
      window.clearInterval(t);
      sim30StopRef.current?.();
      autoRoundStopRef.current?.();
    };
  }, [getSnapshot]);

  const stageUrl = getStageStudioUrl();

  const copyStageUrl = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(stageUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const connect = async () => {
    const clean = parseTikTokUser(tiktokUsername);
    if (!clean) {
      setMsg('Chưa nhập username TikTok.');
      return;
    }
    if (clean !== tiktokUsername) onChangeUsername(clean);
    setBusy(true);
    setMsg('');
    const res = await onConnectTikTok(clean);
    if (!res.ok) setMsg(res.error || 'Không thể kết nối');
    setBusy(false);
  };

  const disconnect = async () => {
    await onDisconnectTikTok();
    setMsg('Đã ngắt kết nối');
  };

  const saveChannelName = async () => {
    if (!nameText.trim()) return;
    const r = await sendControlAction('setChannelName', { text: nameText.trim() });
    if (r?.success) {
      setMsg(`Đã lưu tên kênh: ${nameText.trim()}`);
      setNameText('');
    }
  };

  const speak = async () => {
    if (!speakText.trim()) return;
    const r = await sendControlAction('speak', { text: speakText.trim() });
    setMsg(r?.stages > 1 ? `Đã gửi (đang mở ${r.stages} trang Stage)` : 'Đã gửi lên sân khấu');
    setSpeakText('');
  };

  // Kiểm tra đếm bình luận (200 comment) giống GameControls của repo mẫu
  const testCount200 = async () => {
    const snapBefore = getSnapshot();
    if (!snapBefore) {
      setCommentTestMsg('Sân khấu chưa sẵn sàng, hãy thử lại sau 1 giây.');
      return;
    }
    const before = snapBefore.cmtTotal;
    const forms = ['1', '2', 'len', 'votoi', 'cotoi', '  1 ', 'LEN', 'VOTOI', 'bao', 'hay quá'];
    const people = Array.from({ length: 40 }, makeFakeViewer);
    setCommentTestMsg('Đang gửi 200 comment kiểm tra...');
    for (let i = 0; i < 200; i += 1) {
      const u = people[i % people.length];
      await emitTestEvent('chat', { ...u, comment: forms[i % forms.length] });
    }
    await sleep(1100);
    const after = getSnapshot()?.cmtTotal ?? before;
    const got = after - before;
    setCommentTestMsg(
      `Đã gửi 200 comment, game đếm được ${got}. ${got === 200 ? 'Khớp toàn bộ 200/200 comment!' : 'Hãy kiểm tra lại bộ đếm.'}`,
    );
  };

  // Mô phỏng phiên LIVE 30 phút (Live đông / Live ít người)
  const startSim30 = (kind: 'full' | 'low') => {
    sim30StopRef.current?.();
    const isBusy = kind === 'full';
    const crowd = Array.from({ length: isBusy ? 36 : 6 }, makeFakeViewer);
    const cmds = ['1', '2', 'len', 'votoi', 'cotoi'];
    const t0 = Date.now();
    const timer = window.setInterval(() => {
      const elMin = (Date.now() - t0) / 60000;
      if (elMin >= 30) {
        stopSim30();
        return;
      }
      const p = crowd[Math.floor(Math.random() * crowd.length)];
      const curSnap = getSnapshot();
      const cmd =
        curSnap?.phase === 'summon' && !curSnap.defendant
          ? 'len'
          : cmds[Math.floor(Math.random() * cmds.length)];
      void emitTestEvent('chat', { ...p, comment: cmd });
      if (Math.random() < (isBusy ? 0.6 : 0.25)) {
        void emitTestEvent('like', { ...p, likeCount: isBusy ? 35 : 8 });
      }
      if (Math.random() < (isBusy ? 0.14 : 0.03) && rulesRef.current.length > 0) {
        const g = rulesRef.current[Math.floor(Math.random() * rulesRef.current.length)];
        void emitTestEvent('gift', {
          ...p,
          giftName: g.giftName,
          giftId: g.giftId || 0,
          diamondCount: g.diamondCount,
          repeatCount: 1,
        });
      }
      setSimInfo(
        `Phút ${elMin.toFixed(1)}/30 · ${crowd.length} người đang xem · ${isBusy ? 'Tranh tụng liên hoàn' : 'Phiên tòa nhẹ nhàng'}`,
      );
    }, isBusy ? 420 : 1400);

    const stopSim30 = () => {
      window.clearInterval(timer);
      sim30StopRef.current = null;
      setSimInfo('Đã dừng mô phỏng.');
    };
    sim30StopRef.current = stopSim30;
  };

  // Live tự động chạy trọn 1 vòng 45s (dùng startAutoLive từ src/live/autoLive.ts)
  const startAutoRound = (people: number) => {
    autoRoundStopRef.current?.();
    const durationMs = 45_000;
    setAutoRun({ people, elapsedMs: 0, sent: 0, done: false });
    autoRoundStopRef.current = startAutoLive({
      people,
      durationMs,
      comment: (i) => (i % 2 === 0 ? '1' : '2'),
      onProgress: (p) => setAutoRun({ people, ...p }),
    });
  };

  const comboSameUser = () => {
    const who = makeFakeViewer();
    for (let i = 0; i < 3; i += 1) {
      window.setTimeout(() => {
        void emitTestEvent('gift', {
          ...who,
          giftName: 'Hoa Hồng',
          giftId: 5655,
          diamondCount: 1,
          repeatCount: 2,
        });
      }, i * 900);
    }
  };

  const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  const autoRunning = Boolean(autoRun && !autoRun.done);

  return (
    <div className="min-h-[calc(100vh-58px)] bg-gradient-to-b from-[#FFFDF7] via-[#FEF9E7]/40 to-[#F8FAFC] p-4 text-[#0F172A] md:p-6">
      <div className={`mx-auto grid max-w-6xl gap-6 ${preview ? 'lg:grid-cols-[1fr_auto]' : 'max-w-4xl'}`}>
        <div className="space-y-4">
          {/* 1. Kết nối TikTok LIVE */}
          <Card title="Kết nối TikTok LIVE">
            <div className="flex flex-wrap gap-2">
              <input
                className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#F59E0B] focus:outline-none"
                placeholder="Nhập ID TikTok (VD: tenkenh hoặc dán link live)"
                value={tiktokUsername}
                onChange={(e) => {
                  const raw = e.target.value;
                  onChangeUsername(parseTikTokUser(raw) || raw);
                }}
              />
              <Btn onClick={() => void connect()} disabled={busy || !tiktokUsername.trim()}>
                {busy ? 'Đang nối...' : 'Kết nối'}
              </Btn>
              <Btn onClick={() => void disconnect()} tone="ghost">
                Ngắt
              </Btn>
            </div>

            <div className="mt-3 text-sm font-medium">
              Trạng thái:{' '}
              {status.isConnected ? (
                <span className="font-extrabold text-emerald-600">
                  ● Đang kết nối LIVE @{status.username} · {status.viewerCount} người xem · {status.totalLikes} tim
                </span>
              ) : status.isConnecting ? (
                <span className="font-extrabold text-[#D97706]">⏳ Đang kết nối...</span>
              ) : (
                <span className="text-[#64748B]">○ Chưa kết nối</span>
              )}
            </div>

            {status.error && (
              <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-semibold text-rose-700">
                ⚠️ {status.error}
              </div>
            )}
            {!status.error && msg && <div className="mt-1.5 text-xs font-bold text-[#0284C7]">{msg}</div>}
            {stageCount > 1 && (
              <div className="mt-2 rounded-xl border border-[#FDE68A] bg-[#FEFCE8] p-2 text-xs font-bold text-[#92400E]">
                Đang mở {stageCount} trang stage. Nên giữ 1 trang Stage trong LIVE Studio để tránh đè tiếng.
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
              <div>
                Link cho TikTok LIVE Studio: <b className="select-all text-[#0F172A]">{stageUrl}</b> · 864 × 1536. Chỉ
                trang đó phát tiếng.
              </div>
              <button
                type="button"
                onClick={copyStageUrl}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Đã chép' : 'Sao chép link'}
              </button>
            </div>
            <div className="mt-2 text-xs text-[#64748B]">
              💡 <b>Lưu ý:</b> Bật <i>Phát trực tiếp (Go LIVE)</i> trên TikTok LIVE Studio hoặc điện thoại trước rồi mới
              bấm <b>Kết nối</b>.
            </div>
          </Card>

          {/* 2. Giọng MC */}
          <Card title="Giọng MC">
            <McSettingsPanel mcSettings={mcSettings} onUpdateMc={onUpdateMc} />
            <div className="mb-3 mt-4 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-4 text-sm">
              <span className="font-semibold text-[#334155]">
                Tên kênh: <b className="text-[#D97706]">{channelName}</b>
              </span>
              <input
                className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8]"
                placeholder="Đổi tên kênh mà giọng đọc xưng..."
                maxLength={40}
                value={nameText}
                onChange={(e) => setNameText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void saveChannelName()}
              />
              <Btn onClick={() => void saveChannelName()} disabled={!nameText.trim()}>
                Lưu tên
              </Btn>
            </div>
            <div className="flex gap-2">
              <input
                className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8]"
                placeholder="Gõ câu muốn đọc trên sân khấu..."
                value={speakText}
                onChange={(e) => setSpeakText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void speak()}
              />
              <Btn onClick={() => void speak()} disabled={!speakText.trim()}>
                Đọc trên sân khấu
              </Btn>
            </div>
            <div className="mt-3">
              <Btn tone="danger" onClick={() => void sendControlAction('resetSession')}>
                Reset phiên &amp; Bảng Xếp Hạng
              </Btn>
            </div>
          </Card>

          {/* 3. Phiên Tòa Hỗn Loạn · Điều khiển (giống GameControls.tsx của repo mẫu nhưng Tông Sáng) */}
          <Card
            title="Phiên Tòa Hỗn Loạn · Điều khiển"
            right={
              <button
                type="button"
                onClick={() => setShowRules((v) => !v)}
                className="rounded-xl border border-[#FDE68A] bg-[#FEFCE8] px-3 py-1 text-xs font-extrabold text-[#92400E] hover:bg-[#FEF3C7]"
              >
                {showRules ? 'Ẩn lưu ý trách nhiệm' : 'Xem 7 lưu ý & trách nhiệm'}
              </button>
            }
          >
            <div className="space-y-4">
              {showRules && (
                <div className="max-h-60 space-y-2 overflow-y-auto rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] p-3.5 text-xs">
                  {DISCLAIMER_ITEMS.map((item) => (
                    <div key={item.title} className="rounded-xl bg-white/90 p-2.5">
                      <div className="font-extrabold text-[#92400E]">{item.title}</div>
                      <p className="mt-0.5 leading-relaxed text-[#475569]">{item.body}</p>
                    </div>
                  ))}
                </div>
              )}

              <Row title="Vòng đấu & Nhịp độ">
                <Btn tone="ghost" onClick={() => void sendControlAction('newRound')}>
                  ⚖️ Mở phiên tòa mới
                </Btn>
                <Btn tone="ghost" onClick={() => void sendControlAction('resetSession')}>
                  ↺ Phiên mới (Xóa BXH)
                </Btn>
                {[45, 60, 90].map((sec) => (
                  <Btn
                    key={sec}
                    tone="ghost"
                    onClick={() => void sendControlAction('setRoundLength', { text: String(sec) })}
                  >
                    {sec}s / vòng
                  </Btn>
                ))}
                <span className="self-center text-xs font-bold text-[#64748B]">Chuyển pha:</span>
                <Btn tone="ghost" onClick={() => void sendControlAction('jumpPhase', { text: 'summon' })}>
                  Triệu tập Bị Cáo
                </Btn>
                <Btn tone="ghost" onClick={() => void sendControlAction('jumpPhase', { text: 'trial' })}>
                  Tranh tụng &amp; Bỏ phiếu
                </Btn>
                <Btn tone="ghost" onClick={() => void sendControlAction('jumpPhase', { text: 'verdict' })}>
                  Tuyên án &amp; Hình phạt
                </Btn>
              </Row>

              <Row title="Đếm bình luận (kiểm tra nhận toàn bộ lệnh & bình luận)">
                <Btn tone="ghost" onClick={() => void testCount200()}>
                  Kiểm tra đếm bình luận (200 comment)
                </Btn>
                {commentTestMsg && <div className="w-full text-xs font-bold text-[#0284C7]">{commentTestMsg}</div>}
              </Row>

              <Row title="Người xem giả · Lên ghế, Bỏ phiếu & Kêu oan">
                <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: 'len' })}>
                  Gõ &quot;len&quot; (Lên ghế)
                </Btn>
                <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: '1' })}>
                  Gõ &quot;1&quot; (Vô tội)
                </Btn>
                <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: '2' })}>
                  Gõ &quot;2&quot; (Có tội)
                </Btn>
                <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: 'votoi' })}>
                  Gõ &quot;votoi&quot;
                </Btn>
                <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: 'cotoi' })}>
                  Gõ &quot;cotoi&quot;
                </Btn>
                <Btn
                  tone="ghost"
                  onClick={() => {
                    const def = getSnapshot()?.defendant;
                    const who = def ? { username: def.userId, nickname: def.name } : makeFakeViewer();
                    void emitTestEvent('chat', { ...who, comment: 'bao' });
                  }}
                >
                  😭 Gõ &quot;bao&quot; (Kêu oan)
                </Btn>
                <Btn tone="ghost" onClick={() => void emitTestEvent('like', { ...makeFakeViewer(), likeCount: 50 })}>
                  ❤️ +50 tim
                </Btn>
                <Btn tone="ghost" onClick={() => void emitTestEvent('share', makeFakeViewer())}>
                  🔗 Chia sẻ
                </Btn>
                <Btn tone="ghost" onClick={() => void emitTestEvent('follow', makeFakeViewer())}>
                  ➕ Theo dõi
                </Btn>
              </Row>

              <Row title="Thử Kịch Tính · Luật Sư, Nhân Chứng, Bao Công & Tuyên Án">
                {giftRules.filter((r) => r.enabled !== false).map((rule) => (
                  <Btn
                    key={rule.id}
                    tone="ghost"
                    onClick={() =>
                      void emitTestEvent('gift', {
                        ...makeFakeViewer(),
                        giftName: rule.giftName,
                        giftId: rule.giftId || 0,
                        diamondCount: rule.diamondCount,
                        iconUrl: rule.iconUrl,
                        repeatCount: 1,
                      })
                    }
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <img src={rule.iconUrl} alt={rule.giftName} referrerPolicy="no-referrer" className="h-4 w-4 object-contain" />
                      <span>
                        {rule.giftName} (+{rule.points}đ)
                      </span>
                    </span>
                  </Btn>
                ))}
                <Btn tone="ghost" onClick={() => void sendControlAction('testVerdict', { text: 'innocent' })}>
                  😇 Thử Tuyên Vô Tội
                </Btn>
                <Btn tone="ghost" onClick={() => void sendControlAction('testVerdict', { text: 'guilty' })}>
                  😈 Thử Tuyên Có Tội
                </Btn>
              </Row>

              <Row title="Thử Quà Xu Lớn · Hiệu Ứng 3D Giữa Màn Hình Theo Cấp Xu">
                {[
                  {
                    label: 'Cấp 1 · Hoa Hồng (1 xu)',
                    giftId: 5655,
                    giftName: 'Hoa Hồng',
                    diamondCount: 1,
                    repeatCount: 1,
                    iconUrl: '/img/game/gift_rose.webp',
                  },
                  {
                    label: 'Cấp 2 · Bánh Vòng (30 xu)',
                    giftId: 5879,
                    giftName: 'Bánh Vòng',
                    diamondCount: 30,
                    repeatCount: 1,
                    iconUrl: '/img/game/gift_doughnut.webp',
                  },
                  {
                    label: 'Cấp 3 · Pháo Hoa (100 xu)',
                    giftId: 5585,
                    giftName: 'Pháo Hoa Giấy',
                    diamondCount: 100,
                    repeatCount: 1,
                    iconUrl: '/img/game/gift_confetti.webp',
                  },
                  {
                    label: 'Cấp 4 · 5× Pháo Hoa (500 xu)',
                    giftId: 5585,
                    giftName: 'Pháo Hoa Giấy',
                    diamondCount: 100,
                    repeatCount: 5,
                    iconUrl: '/img/game/gift_confetti.webp',
                  },
                  {
                    label: 'Cấp 5 VIP · Siêu Xe (4.999 xu)',
                    giftId: 13061,
                    giftName: 'Xe Hơi Thể Thao',
                    diamondCount: 4999,
                    repeatCount: 1,
                    iconUrl: '/img/game/gift_car.webp',
                  },
                  {
                    label: 'Cấp 5 VIP · Súng Kim Cương (5.000 xu)',
                    giftId: 10588,
                    giftName: 'Súng Kim Cương',
                    diamondCount: 5000,
                    repeatCount: 1,
                    iconUrl: '/img/game/gift_gun.webp',
                  },
                  {
                    label: 'Cấp 6 Thần Thoại · Lâu Đài Ảo (20.000 xu)',
                    giftId: 6833,
                    giftName: 'Lâu Đài Ảo',
                    diamondCount: 20000,
                    repeatCount: 1,
                    iconUrl: '/img/game/gift_castle.webp',
                  },
                ].map((item) => (
                  <Btn
                    key={item.label}
                    tone="ghost"
                    onClick={() =>
                      void emitTestEvent('gift', {
                        ...makeFakeViewer(),
                        giftName: item.giftName,
                        giftId: item.giftId,
                        diamondCount: item.diamondCount,
                        repeatCount: item.repeatCount,
                        iconUrl: item.iconUrl,
                      })
                    }
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <img src={item.iconUrl} alt={item.giftName} className="h-4 w-4 object-contain" />
                      <span>{item.label}</span>
                    </span>
                  </Btn>
                ))}
              </Row>

              <InlineChargePanel
                charges={charges}
                onAddCharge={onAddCharge}
                onRemoveCharge={onRemoveCharge}
                onResetDefaults={onResetCharges}
                onOpenFullModal={onOpenChargeModal}
              />

              <InlineGiftPanel
                rules={giftRules}
                onSyncFromServer={onSyncGifts}
                onResetDefaults={onResetGifts}
                onOpenAddGiftModal={onOpenAddGiftModal}
                onOpenGiftModal={onOpenGiftModal}
                onToggleGiftRule={onToggleGiftRule}
                onDeleteGiftRule={onDeleteGiftRule}
                onTestGift={(rule) =>
                  void emitTestEvent('gift', {
                    ...makeFakeViewer(),
                    giftName: rule.giftName,
                    giftId: rule.giftId || 0,
                    diamondCount: rule.diamondCount,
                    iconUrl: rule.iconUrl,
                    repeatCount: 1,
                  })
                }
              />

              <Row title="Mô phỏng phiên LIVE 30 phút">
                <Btn tone="ghost" onClick={() => startSim30('full')}>
                  Live đông (tranh tụng liên hoàn)
                </Btn>
                <Btn tone="ghost" onClick={() => startSim30('low')}>
                  Live ít người
                </Btn>
                <Btn tone="ghost" onClick={() => sim30StopRef.current?.()}>
                  Dừng
                </Btn>
                {simInfo && <div className="w-full text-xs font-bold text-[#D97706]">{simInfo}</div>}
              </Row>

              <Row title="Đồ họa sân khấu">
                <Btn
                  tone="ghost"
                  active={stats?.graphics !== 'lite'}
                  onClick={() => void sendControlAction('setGraphics', { text: 'full' })}
                >
                  Chuẩn (60 FPS)
                </Btn>
                <Btn
                  tone="ghost"
                  active={stats?.graphics === 'lite'}
                  onClick={() => void sendControlAction('setGraphics', { text: 'lite' })}
                >
                  Nhẹ (30 FPS)
                </Btn>
                {stats && (
                  <span className="self-center text-xs font-medium text-[#64748B]">
                    Xem trước: {stats.fps} FPS · Phiên #{stats.round} · 💬 {stats.cmtTotal} bình luận · ❤️{' '}
                    {stats.likesTotal} tim
                  </span>
                )}
              </Row>

              <Row title="Âm lượng trên live (đổi ngay, lưu cho lần sau)">
                <div className="w-full space-y-2">
                  <label className="flex w-full items-center gap-3 text-xs font-bold text-[#334155]">
                    <span className="w-36 shrink-0">Hiệu ứng (búa/pháo)</span>
                    <input
                      type="range"
                      min="0"
                      max="1.5"
                      step="0.05"
                      value={sfxVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSfxVol(v);
                        soundEngine.volume = v;
                        void sendControlAction('setVolumes', { data: { sfxVol: v, mcVol } });
                      }}
                      className="flex-1 accent-[#F59E0B]"
                    />
                    <span className="w-12 text-right tabular-nums">{Math.round(sfxVol * 100)}%</span>
                  </label>
                  <label className="flex w-full items-center gap-3 text-xs font-bold text-[#334155]">
                    <span className="w-36 shrink-0">Giọng MC</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={mcVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMcVol(v);
                        onUpdateMc({ volume: v });
                        void sendControlAction('setVolumes', { data: { sfxVol, mcVol: v } });
                      }}
                      className="flex-1 accent-[#0EA5E9]"
                    />
                    <span className="w-12 text-right tabular-nums">{Math.round(mcVol * 100)}%</span>
                  </label>
                </div>
              </Row>
            </div>
          </Card>

          {/* 4. Giả lập nhanh (test khi chưa live) giống cuối Dashboard.tsx của repo mẫu */}
          <Card title="Giả lập nhanh (test khi chưa live)">
            <div className="flex flex-wrap gap-2">
              <Btn tone="ghost" onClick={() => void emitTestEvent('member', makeFakeViewer())}>
                👋 Người vào
              </Btn>
              <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: 'len' })}>
                🪑 Lên ghế (len)
              </Btn>
              <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: '1' })}>
                😇 Bỏ phiếu 1 (Vô tội)
              </Btn>
              <Btn tone="ghost" onClick={() => void emitTestEvent('chat', { ...makeFakeViewer(), comment: '2' })}>
                😈 Bỏ phiếu 2 (Có tội)
              </Btn>
              <Btn
                tone="ghost"
                onClick={() => {
                  const def = getSnapshot()?.defendant;
                  const who = def ? { username: def.userId, nickname: def.name } : makeFakeViewer();
                  void emitTestEvent('chat', { ...who, comment: 'bao' });
                }}
              >
                😭 Kêu oan (bao)
              </Btn>
              <Btn tone="ghost" onClick={() => void emitTestEvent('like', { ...makeFakeViewer(), likeCount: 100 })}>
                ❤️ +100 tim
              </Btn>
              <Btn
                tone="ghost"
                onClick={() =>
                  void emitTestEvent('gift', {
                    ...makeFakeViewer(),
                    giftName: 'Hoa Hồng',
                    giftId: 5655,
                    diamondCount: 1,
                    repeatCount: 5,
                  })
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <img src="/img/game/gift_rose.webp" alt="Hoa Hồng" className="h-4 w-4 object-contain" />
                  <span>5 Hoa hồng</span>
                </span>
              </Btn>
              <Btn
                tone="ghost"
                onClick={() =>
                  void emitTestEvent('gift', {
                    ...makeFakeViewer(),
                    giftName: 'Bánh Vòng',
                    giftId: 5879,
                    diamondCount: 30,
                    repeatCount: 1,
                  })
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <img src="/img/game/gift_doughnut.webp" alt="Bánh Vòng" className="h-4 w-4 object-contain" />
                  <span>Bánh vòng (30 xu)</span>
                </span>
              </Btn>
              <Btn
                tone="ghost"
                onClick={() =>
                  void emitTestEvent('gift', {
                    ...makeFakeViewer(),
                    giftName: 'Chó Corgi',
                    giftId: 6267,
                    diamondCount: 299,
                    iconUrl: '/img/game/gift_corgi.webp',
                    repeatCount: 1,
                  })
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <img src="/img/game/gift_corgi.webp" alt="Chó Corgi" className="h-4 w-4 object-contain" />
                  <span>Chó Corgi (299 xu)</span>
                </span>
              </Btn>
              <Btn
                tone="ghost"
                onClick={() =>
                  void emitTestEvent('gift', {
                    ...makeFakeViewer(),
                    giftName: 'Súng Kim Cương',
                    giftId: 10588,
                    diamondCount: 5000,
                    iconUrl: '/img/game/gift_gun.webp',
                    repeatCount: 1,
                  })
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <img src="/img/game/gift_gun.webp" alt="Súng Kim Cương" className="h-4 w-4 object-contain" />
                  <span>Súng Kim Cương (5.000 xu)</span>
                </span>
              </Btn>
              <Btn
                tone="ghost"
                onClick={() =>
                  void emitTestEvent('gift', {
                    ...makeFakeViewer(),
                    giftName: 'Lâu Đài Ảo',
                    giftId: 6833,
                    diamondCount: 20000,
                    iconUrl: '/img/game/gift_castle.webp',
                    repeatCount: 1,
                  })
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <img src="/img/game/gift_castle.webp" alt="Lâu Đài Ảo" className="h-4 w-4 object-contain" />
                  <span>Lâu Đài Ảo (20.000 xu)</span>
                </span>
              </Btn>
              <Btn tone="ghost" onClick={comboSameUser}>
                🔁 1 người thả quà 3 lần
              </Btn>
              <Btn
                tone="ghost"
                onClick={() =>
                  void emitTestEvent('chat', {
                    ...makeFakeViewer(),
                    comment: 'chúc mọi người nhiều sức khỏe bình an nha',
                  })
                }
              >
                🙏 Comment cầu chúc
              </Btn>
              <Btn tone="ghost" onClick={() => void emitTestEvent('follow', makeFakeViewer())}>
                ➕ Follow
              </Btn>
            </div>

            <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="mb-2 text-xs font-extrabold text-[#334155]">Live tự động (chạy trọn 1 vòng 0:45)</div>
              <div className="flex flex-wrap gap-2">
                {[10, 50, 100].map((n) => (
                  <Btn
                    key={n}
                    tone="ghost"
                    active={Boolean(autoRunning && autoRun?.people === n)}
                    onClick={() => startAutoRound(n)}
                  >
                    ▶ {n} người
                  </Btn>
                ))}
                <Btn tone="danger" disabled={!autoRunning} onClick={() => autoRoundStopRef.current?.()}>
                  ⏹ Dừng
                </Btn>
              </div>
              {autoRun && (
                <div className="mt-2 text-xs font-bold text-[#0284C7]">
                  {autoRun.done ? 'Xong' : 'Đang chạy'} {autoRun.people} người: {mmss(autoRun.elapsedMs)} / 0:45, đã bắn{' '}
                  {autoRun.sent} sự kiện
                </div>
              )}
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              Sự kiện giả đi tới mọi trang đang mở, kể cả cửa sổ Stage trong TikTok LIVE Studio.
            </p>
          </Card>
        </div>

        {/* Cột Phải: Xem trước (im lặng) giống ảnh mẫu */}
        {preview && (
          <div className="justify-self-center lg:sticky lg:top-20 lg:self-start">
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <span className="text-sm font-bold text-[#475569]">
                Xem trước ({previewMuted ? 'im lặng' : 'đang bật tiếng'})
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  onTogglePreviewMuted();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#334155] shadow-sm hover:bg-[#F8FAFC]"
              >
                {previewMuted ? <VolumeX className="h-3.5 w-3.5 text-[#64748B]" /> : <Volume2 className="h-3.5 w-3.5 text-[#0EA5E9]" />}
                {previewMuted ? 'Bật tiếng' : 'Tắt tiếng'}
              </button>
            </div>
            <div className="overflow-hidden rounded-[22px] border-2 border-[#FDE68A] bg-white shadow-[0_16px_44px_rgba(217,119,6,0.14)]">
              {preview}
            </div>
          </div>
        )}
      </div>

      <footer className="mx-auto mt-6 max-w-6xl border-t border-[#E2E8F0] pt-4 text-center text-xs font-semibold text-[#64748B]">
        Bản quyền © 2026 <b className="text-[#B45309]">Zuongg</b> · Phiên Tòa Hỗn Loạn - Xử Án Livestream
      </footer>
    </div>
  );
}
