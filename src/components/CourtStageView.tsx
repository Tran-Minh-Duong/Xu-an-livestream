import { useEffect, useRef, useState } from 'react';
import { Gift, Sparkles, Trophy } from 'lucide-react';
import { CourtEngine, STAGE_CANVAS_H, STAGE_CANVAS_W } from '../game/courtEngine';
import { soundEngine } from '../game/soundEffects';
import { judgeVoice } from '../game/ttsClient';
import type {
  ChargeItem,
  ChatEvent,
  ControlPayload,
  CourtPhase,
  CourtSide,
  CourtSnapshot,
  GiftEvent,
  GiftSkillRule,
  LikeEvent,
  LiveStatus,
  TikTokGiftItem,
  ViewerEvent,
} from '../live/types';

export interface StageEngineHandle {
  handleChat: (ev: ChatEvent) => void;
  handleGift: (ev: GiftEvent) => void;
  handleLike: (ev: LikeEvent) => void;
  handleMember: (ev: ViewerEvent) => void;
  handleFollow: (ev: ViewerEvent) => void;
  handleShare: (ev: ViewerEvent) => void;
  applyControl: (ctrl: ControlPayload) => void;
  setChannelName: (name: string) => void;
  getSnapshot: () => CourtSnapshot;
}

interface CourtStageViewProps {
  charges: ChargeItem[];
  giftRules: GiftSkillRule[];
  giftCatalog?: TikTokGiftItem[];
  liveStatus: LiveStatus;
  channelName: string;
  muted: boolean;
  onEngineReady?: (handle: StageEngineHandle | null) => void;
}

export function CourtStageView({
  charges,
  giftRules,
  giftCatalog,
  liveStatus,
  channelName,
  muted,
  onEngineReady,
}: CourtStageViewProps) {
  const [lbTab, setLbTab] = useState<'power' | 'citizen' | 'judge'>('power');
  const [snapshot, setSnapshot] = useState<CourtSnapshot>({
    round: 1,
    phase: 'summon',
    timeLeft: 12,
    phaseDuration: 12,
    charge: charges[0]?.text || 'xem live chùa không chịu thả tim',
    defendant: null,
    innocentScore: 0,
    guiltyScore: 0,
    innocentVotes: 0,
    guiltyVotes: 0,
    frozenSide: null,
    freezeTimeLeft: 0,
    lastVerdict: null,
    scaleAngleDeg: 0,
    topPower: [],
    topCitizens: [],
    topJudges: [],
    recentBanner: 'Chào mừng đến Phiên Tòa Hỗn Loạn! Gõ len để ứng cử Bị Cáo!',
    fps: 60,
    cmtTotal: 0,
    likesTotal: 0,
    graphics: 'full',
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CourtEngine | null>(null);
  const onEngineReadyRef = useRef(onEngineReady);
  onEngineReadyRef.current = onEngineReady;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  if (!engineRef.current) {
    engineRef.current = new CourtEngine(charges, giftRules, setSnapshot);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    engine.setAudioMuted(muted);
    engine.setChannelName(channelName);
    engine.attach(canvas);

    onEngineReadyRef.current?.({
      handleChat: (ev) => engine.handleChat(ev),
      handleGift: (ev) => engine.handleGift(ev),
      handleLike: (ev) => engine.handleLike(ev),
      handleMember: (ev) => engine.handleMember(ev),
      handleFollow: (ev) => engine.handleFollow(ev),
      handleShare: (ev) => engine.handleShare(ev),
      setChannelName: (name) => engine.setChannelName(name),
      getSnapshot: () => snapshotRef.current,
      applyControl: (ctrl) => {
        switch (ctrl.action) {
          case 'speak':
            if (!engine.audioMuted && ctrl.text) {
              judgeVoice.speak(ctrl.text, { priority: true, hype: true });
            }
            break;
          case 'setChannelName':
            if (ctrl.text) engine.setChannelName(ctrl.text);
            break;
          case 'setRoundLength':
            if (ctrl.text) engine.setTrialDuration(Number(ctrl.text));
            break;
          case 'jumpPhase':
            if (ctrl.text === 'summon' || ctrl.text === 'trial' || ctrl.text === 'verdict') {
              engine.jumpToPhase(ctrl.text as CourtPhase);
            }
            break;
          case 'newRound':
            engine.newRound();
            break;
          case 'resetSession':
            engine.resetSession();
            break;
          case 'testVerdict':
            if (ctrl.text === 'innocent' || ctrl.text === 'guilty') {
              engine.testVerdict(ctrl.text as CourtSide);
            }
            break;
          case 'forceCharge':
            if (ctrl.text) engine.forceCharge(ctrl.text);
            break;
          case 'setGraphics':
            if (ctrl.text === 'lite' || ctrl.text === 'full') {
              engine.setGraphicsMode(ctrl.text);
            }
            break;
          case 'setVolumes':
            if (ctrl.data) {
              if (typeof ctrl.data.sfxVol === 'number') {
                soundEngine.volume = ctrl.data.sfxVol;
              }
              if (typeof ctrl.data.mcVol === 'number') {
                judgeVoice.updateSettings({ volume: ctrl.data.mcVol });
              }
            }
            break;
          default:
            break;
        }
      },
    });

    return () => {
      onEngineReadyRef.current?.(null);
      engine.detach();
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setCharges(charges);
  }, [charges]);

  useEffect(() => {
    engineRef.current?.setGiftRules(giftRules);
  }, [giftRules]);

  useEffect(() => {
    if (giftCatalog) {
      engineRef.current?.setGiftCatalog(giftCatalog);
    }
  }, [giftCatalog]);

  useEffect(() => {
    engineRef.current?.setAudioMuted(muted);
  }, [muted]);

  useEffect(() => {
    engineRef.current?.setChannelName(channelName);
  }, [channelName]);

  const totalScore = snapshot.innocentScore + snapshot.guiltyScore;
  const innocentPct = totalScore === 0 ? 50 : Math.round((snapshot.innocentScore / totalScore) * 100);
  const guiltyPct = totalScore === 0 ? 50 : 100 - innocentPct;
  const secLeft = Math.ceil(snapshot.timeLeft);
  const timerProgress = Math.max(0, Math.min(1, snapshot.timeLeft / Math.max(1, snapshot.phaseDuration)));

  const phaseMeta =
    snapshot.phase === 'summon'
      ? {
          badge: '1. TRIỆU TẬP BỊ CÁO',
          cls: 'bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-white shadow-[#F59E0B]/25',
          ringColor: '#F59E0B',
        }
      : snapshot.phase === 'trial'
        ? {
            badge: '2. TRANH TỤNG & BỎ PHIẾU',
            cls: 'bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-[#0EA5E9]/25',
            ringColor: '#0EA5E9',
          }
        : snapshot.lastVerdict === 'innocent'
          ? {
              badge: '3. TUYÊN ÁN: VÔ TỘI!',
              cls: 'bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-emerald-500/25',
              ringColor: '#10B981',
            }
          : {
              badge: '3. TUYÊN ÁN: CÓ TỘI!',
              cls: 'bg-gradient-to-r from-[#F97316] to-[#DC2626] text-white shadow-orange-500/25',
              ringColor: '#EF4444',
            };

  const activeLeaderboardList =
    lbTab === 'power'
      ? snapshot.topPower
      : lbTab === 'citizen'
        ? snapshot.topCitizens
        : snapshot.topJudges;

  const visibleGifts = giftRules.filter((g) => g.enabled !== false).slice(0, 4);

  return (
    <div
      className="flex flex-col bg-gradient-to-b from-[#FFFDF7] via-[#FEF9E7] to-[#FFFBEB] text-[#0F172A]"
      style={{ width: 864, height: 1536 }}
      onClick={() => {
        if (!muted) soundEngine.unlock();
      }}
    >
      {/* 1. THANH TRẠNG THÁI & SỚ LỆNH TỘI DANH TRÊN ĐẦU SÂN KHẤU */}
      <section className="shrink-0 px-2.5 pb-1 pt-1.5">
        <div className="relative overflow-hidden rounded-[22px] border-2 border-[#FCD34D] bg-white px-3.5 py-2 shadow-[0_8px_24px_rgba(217,119,6,0.12)]">
          {/* Dải trang trí hoàng gia phía trên */}
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#38BDF8] via-[#FACC15] to-[#F97316]" />

          {/* Hàng trên: Logo phiên tòa + Giai đoạn + Đồng hồ tròn SVG */}
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] text-lg shadow-sm ring-1 ring-[#F59E0B]/40">
                ⚖️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[15.5px] font-black tracking-tight text-[#0F172A]">
                    PHIÊN TÒA HỖN LOẠN
                  </span>
                  <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-black text-[#B45309]">
                    Phiên #{snapshot.round}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#64748B]">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      liveStatus.isConnected ? 'animate-pulse bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                  {liveStatus.isConnected
                    ? `Đang LIVE @${liveStatus.username} · ${liveStatus.viewerCount} người xem · © Zuongg`
                    : `Tòa Án Trực Tuyến · ${channelName} · © Zuongg`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-black shadow-md ${phaseMeta.cls}`}>
                {phaseMeta.badge}
              </span>

              {/* Đồng hồ tròn đếm ngược */}
              <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[#FFFDF7] shadow-inner ring-1 ring-[#FDE68A]">
                <svg className="h-11 w-11 -rotate-90" viewBox="0 0 48 48">
                  <circle cx="24" cy="24" r="19" fill="none" stroke="#FEF3C7" strokeWidth="4.5" />
                  <circle
                    cx="24"
                    cy="24"
                    r="19"
                    fill="none"
                    stroke={phaseMeta.ringColor}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={119.38}
                    strokeDashoffset={119.38 * (1 - timerProgress)}
                    className="transition-all duration-150"
                  />
                </svg>
                <span className="absolute text-sm font-black tabular-nums text-[#0F172A]">{secLeft}</span>
              </div>
            </div>
          </div>

          {/* Hàng giữa: Sớ Lệnh Tội Danh 3D + Con dấu đỏ */}
          <div className="relative mt-1.5 overflow-hidden rounded-2xl border-2 border-[#F59E0B]/60 bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7]/85 to-[#FFFBEB] px-3.5 py-1.5 text-center shadow-inner">
            {/* Con dấu XÉT XỬ trang trí ở góc phải */}
            <div className="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 rotate-[-14deg] rounded-xl border-2 border-rose-500/45 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-rose-600/55">
              XÉT XỬ
            </div>
            <div className="flex items-center justify-center gap-2 text-[11px] font-black uppercase tracking-wider text-[#B45309]">
              {snapshot.defendant ? (
                <>
                  <span className="rounded-md bg-white/80 px-2 py-0.5 text-[#0F172A] ring-1 ring-[#FDE68A]">
                    🪑 BỊ CÁO: {snapshot.defendant.name}
                  </span>
                  <span className="text-[#D97706]">
                    {snapshot.defendant.isAutoPicked ? '• Hệ thống triệu tập' : '• Tự ứng cử'}
                  </span>
                </>
              ) : (
                <span className="flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                  ĐANG TRIỆU TẬP BỊ CÁO — GÕ &ldquo;len&rdquo; ĐỂ LÊN GHẾ NGAY!
                </span>
              )}
            </div>
            <div className="mt-0.5 line-clamp-1 px-6 text-[18px] font-black text-[#0F172A]" title={snapshot.charge}>
              📜 TỘI DANH: &ldquo;{snapshot.charge}&rdquo;
            </div>
          </div>

          {/* Hàng dưới: Thanh Tỷ Số Đối Kháng 2 Phe */}
          <div className="mt-1.5">
            <div className="mb-1 flex items-center justify-between text-xs font-black">
              <div className="flex items-center gap-1.5 text-[#0284C7]">
                <span className="rounded-lg bg-[#E0F2FE] px-2 py-0.5 text-[11px] font-black text-[#0369A1]">
                  😇 VÔ TỘI
                </span>
                <span className="text-sm font-black">{innocentPct}%</span>
                <span className="text-[11px] font-bold text-[#64748B]">
                  ({snapshot.innocentScore}đ · {snapshot.innocentVotes} phiếu)
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-[#EA580C]">
                <span className="text-[11px] font-bold text-[#64748B]">
                  ({snapshot.guiltyVotes} phiếu · {snapshot.guiltyScore}đ)
                </span>
                <span className="text-sm font-black">{guiltyPct}%</span>
                <span className="rounded-lg bg-[#FFEDD5] px-2 py-0.5 text-[11px] font-black text-[#C2410C]">
                  CÓ TỘI 😈
                </span>
              </div>
            </div>

            <div className="relative flex h-4 w-full overflow-hidden rounded-full border-2 border-[#E2E8F0] bg-[#F1F5F9] shadow-inner">
              <div
                className="relative flex items-center justify-end bg-gradient-to-r from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] transition-all duration-300"
                style={{ width: `${innocentPct}%` }}
              >
                <div className="h-full w-1.5 bg-white/75" />
              </div>
              <div
                className="bg-gradient-to-r from-[#FB923C] via-[#F97316] to-[#EF4444] transition-all duration-300"
                style={{ width: `${guiltyPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. GIỮA MÀN HÌNH: SÂN KHẤU 3D PHÒNG XỬ ÁN + CANVAS TƯƠNG TÁC */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center px-2.5 py-0.5">
        <div className="relative aspect-[824/1024] h-full max-w-full overflow-hidden rounded-[22px] border-2 border-[#FCD34D] bg-[#FEF8E7] shadow-[0_14px_38px_rgba(217,119,6,0.16)]">
          <canvas
            ref={canvasRef}
            width={STAGE_CANVAS_W}
            height={STAGE_CANVAS_H}
            className="block h-full w-full"
          />
        </div>
      </main>

      {/* 3. FOOTER SÂN KHẤU (100% NỀN SÁNG TINH TẾ) */}
      <footer className="shrink-0 px-2.5 pb-2 pt-1">
        <div className="grid grid-cols-12 gap-2.5 rounded-[22px] border-2 border-[#FCD34D] bg-white p-2.5 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
          {/* Cột Trái: Hướng dẫn lệnh + 3 Giai đoạn */}
          <div className="col-span-7 flex flex-col justify-between gap-2">
            <div className="rounded-2xl border-2 border-[#FACC15] bg-gradient-to-r from-[#FEFCE8] via-[#FEF9C3] to-[#FEFCE8] px-2.5 py-2 text-center shadow-xs">
              <div className="flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap text-[12px] font-black text-[#0F172A]">
                <span>💬 cmt</span>
                <span className="rounded-md bg-[#F59E0B] px-1.5 py-0.5 text-white shadow-xs">len</span>
                <span>= Lên ghế bị cáo</span>
                <span className="text-[#D97706]">|</span>
                <span>cmt</span>
                <span className="rounded-md bg-[#0EA5E9] px-1.5 py-0.5 text-white shadow-xs">1</span>
                <span>= Vô tội</span>
                <span className="text-[#D97706]">|</span>
                <span>cmt</span>
                <span className="rounded-md bg-[#F97316] px-1.5 py-0.5 text-white shadow-xs">2</span>
                <span>= Có tội</span>
              </div>
              <div className="mt-1 text-[11px] font-bold text-[#475569]">
                Hỗ trợ viết hoa/thường: <b className="text-[#0369A1]">votoi</b>, <b className="text-[#C2410C]">cotoi</b> ·
                Bị cáo gõ <b className="rounded bg-white px-1.5 py-0.5 text-[#B45309] ring-1 ring-[#FDE68A]">bao</b> kêu
                oan (+3đ)
              </div>
            </div>

            <div className="grid flex-1 grid-cols-3 gap-2">
              <div className="flex flex-col justify-center rounded-2xl border border-[#FDE68A] bg-gradient-to-b from-[#FFFDF7] to-[#FEF3C7]/70 p-2 text-center shadow-xs">
                <div className="text-lg leading-none">🪑</div>
                <div className="mt-1 text-[11.5px] font-black text-[#92400E]">1. Triệu Tập</div>
                <div className="mt-0.5 text-[10.5px] font-semibold leading-tight text-[#78350F]">
                  Gõ <b>len</b> ngồi ghế hoặc bốc ngẫu nhiên
                </div>
              </div>
              <div className="flex flex-col justify-center rounded-2xl border border-[#BAE6FD] bg-gradient-to-b from-[#FFFFFF] to-[#E0F2FE]/70 p-2 text-center shadow-xs">
                <div className="text-lg leading-none">⚖️</div>
                <div className="mt-1 text-[11.5px] font-black text-[#0369A1]">2. Tranh Tụng</div>
                <div className="mt-0.5 text-[10.5px] font-semibold leading-tight text-[#0C4A6E]">
                  <b>1 / votoi</b> &amp; <b>2 / cotoi</b> kéo cán cân
                </div>
              </div>
              <div className="flex flex-col justify-center rounded-2xl border border-[#FED7AA] bg-gradient-to-b from-[#FFFFFF] to-[#FFEDD5]/70 p-2 text-center shadow-xs">
                <div className="text-lg leading-none">🔨</div>
                <div className="mt-1 text-[11.5px] font-black text-[#C2410C]">3. Tuyên Án</div>
                <div className="mt-0.5 text-[10.5px] font-semibold leading-tight text-[#7C2D12]">
                  Cánh thiên thần hay búa gõ bay màu!
                </div>
              </div>
            </div>
          </div>

          {/* Cột Phải: Quà Tặng Đặc Biệt + Top 3 Quyền Lực */}
          <div className="col-span-5 flex flex-col justify-between gap-1.5">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1 text-[11.5px] font-black text-[#0F172A]">
                  <Gift className="h-3.5 w-3.5 text-[#D97706]" />
                  QUÀ TẶNG ĐẶC BIỆT
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#64748B] ring-1 ring-[#E2E8F0]">
                  {giftRules.filter((g) => g.enabled !== false).length} quà
                </span>
              </div>
              <div className="space-y-1">
                {visibleGifts.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] shadow-2xs"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <img
                        src={rule.iconUrl}
                        alt={rule.giftName}
                        referrerPolicy="no-referrer"
                        className="h-4.5 w-4.5 shrink-0 rounded object-contain"
                      />
                      <span className="truncate font-extrabold text-[#0F172A]">{rule.giftName}:</span>
                      <span className="truncate font-medium text-[#475569]">{rule.skillName}</span>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-black text-[#B45309]">
                      +{rule.points}đ{rule.freezeSeconds ? ' ❄️' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex-1 rounded-2xl border border-[#FDE68A] bg-gradient-to-b from-[#FFFDF7] to-[#FEF3C7]/45 p-2">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-[11.5px] font-black text-[#92400E]">
                  <Trophy className="h-3.5 w-3.5 text-[#D97706]" />
                  TOP 3 QUYỀN LỰC
                </span>
                <div className="flex gap-1">
                  {[
                    { id: 'power', label: 'Quyền lực' },
                    { id: 'citizen', label: 'Gương mẫu' },
                    { id: 'judge', label: 'Thẩm phán' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLbTab(tab.id as typeof lbTab)}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold transition ${
                        lbTab === tab.id ? 'bg-[#F59E0B] text-white' : 'bg-white text-[#64748B] hover:bg-[#FEF3C7]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeLeaderboardList.length === 0 ? (
                <div className="flex h-[68px] items-center justify-center rounded-xl border border-dashed border-[#FDE68A] bg-white/80 text-[11px] font-semibold text-[#94A3B8]">
                  Bỏ phiếu hoặc thả quà để lên Top 3!
                </div>
              ) : (
                <div className="space-y-1">
                  {activeLeaderboardList.map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className="flex items-center justify-between rounded-xl border border-[#FDE68A] bg-white px-2.5 py-0.5 text-[11.5px] shadow-2xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="text-xs font-black text-[#D97706]">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                        </span>
                        <span className="truncate font-extrabold text-[#0F172A]">{entry.name}</span>
                      </div>
                      <span className="shrink-0 font-black text-[#0284C7]">
                        {lbTab === 'power'
                          ? `${entry.powerScore}đ`
                          : lbTab === 'citizen'
                            ? `${entry.innocentWins} vô tội`
                            : `${entry.judgeAccuracy} án chuẩn`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
