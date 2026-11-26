import { containsBanned } from '../live/bannedWords';
import { detectWish, makeCooldown } from '../live/chatter';
import { saveScoreboard } from '../live/scoreboard';
import { pickRandomCharge } from './charges';
import { GAME } from './config';
import { parseCourtCommand, sanitizePlayerName, speakablePlayerName } from './commandParser';
import { cloneDefaultGiftRules, matchGiftRuleDetailed, POPULAR_VI_TIKTOK_GIFTS, toVietnameseGiftName } from './giftConfig';
import { getCoinGiftTier, type GiftTierLevel, type GiftTierSpec } from './giftTier';
import { soundEngine } from './soundEffects';
import { judgeVoice } from './ttsClient';
import type {
  ChargeItem,
  ChatEvent,
  CourtPhase,
  CourtSide,
  CourtSnapshot,
  DefendantState,
  GiftEvent,
  GiftSkillId,
  GiftSkillRule,
  JurorVote,
  LeaderboardEntry,
  LikeEvent,
  TikTokGiftItem,
  ViewerEvent,
} from '../live/types';

export const STAGE_CANVAS_W = 824;
export const STAGE_CANVAS_H = 1024;

const DEFAULT_PHASE_DURATIONS: Record<CourtPhase, number> = {
  summon: 12,
  trial: 45,
  verdict: 8,
};

const FALLBACK_VIEWERS = [
  { userId: 'npc_minh', name: 'Minh Béo' },
  { userId: 'npc_linh', name: 'Bé Linh Trà Sữa' },
  { userId: 'npc_tuan', name: 'Tuấn Thức Khuya' },
  { userId: 'npc_vy', name: 'Thảo Vy 2k3' },
  { userId: 'npc_khang', name: 'Khang Săn Sale' },
  { userId: 'npc_nhi', name: 'Ý Nhi Hay Cười' },
];

const AVATAR_PALETTE = [
  '#38BDF8',
  '#F59E0B',
  '#FB7185',
  '#34D399',
  '#A78BFA',
  '#F97316',
  '#2DD4BF',
  '#60A5FA',
];

interface FlyingJuror {
  userId: string;
  name: string;
  avatar: string;
  side: CourtSide;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
}

interface ActiveSkillEffect {
  id: string;
  skillId: GiftSkillId;
  side: CourtSide;
  senderName: string;
  giftName: string;
  pointsAdded: number;
  ttl: number;
  maxTtl: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'confetti' | 'petal' | 'sweat' | 'snow' | 'star' | 'wave';
  rot: number;
  vrot: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface RecentInteractor {
  userId: string;
  name: string;
  spokenName: string;
  avatar: string;
  seenAt: number;
}

interface CenterGiftShowcase {
  id: string;
  tier: GiftTierLevel;
  spec: GiftTierSpec;
  side: CourtSide;
  senderName: string;
  senderAvatar: string;
  giftName: string;
  giftIconUrl: string;
  unitCoins: number;
  repeat: number;
  totalCoins: number;
  pointsAdded: number;
  ttl: number;
  maxTtl: number;
  elapsed: number;
}

interface Coin3DParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  vSpin: number;
  tilt: number;
  vTilt: number;
  size: number;
  kind: 'coin' | 'diamond' | 'spark';
  color: string;
  life: number;
  maxLife: number;
}

function hashColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class CourtEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private lastTs = 0;
  private animTime = 0;

  // Cấu hình ngoài
  private charges: ChargeItem[] = [];
  private giftRules: GiftSkillRule[] = cloneDefaultGiftRules();
  private onSnapshot?: (snap: CourtSnapshot) => void;
  private lastSnapshotEmit = 0;

  // Trạng thái vòng chơi
  private phaseDurations: Record<CourtPhase, number> = { ...DEFAULT_PHASE_DURATIONS };
  private round = 1;
  private phase: CourtPhase = 'summon';
  private timeLeft = DEFAULT_PHASE_DURATIONS.summon;
  private currentCharge = '';
  private lastCharge = '';
  private defendant: DefendantState | null = null;
  private defendantSpokenName = 'bị cáo';
  private channelName = 'kênh mình';
  public audioMuted = false;

  // Điểm & phiếu
  private innocentScore = 0;
  private guiltyScore = 0;
  private votes = new Map<string, JurorVote>();
  private frozenSide: CourtSide | null = null;
  private freezeTimeLeft = 0;
  private lastVerdict: CourtSide | null = null;

  // Vật lý & Hoạt ảnh
  private scaleAngle = 0; // radian: âm = nghiêng Trái (Vô Tội), dương = nghiêng Phải (Có Tội)
  private scaleVelocity = 0;
  private gavelStrikeTimer = 0;
  private judgeSpeechBubble = '';
  private judgeSpeechTimer = 0;
  private appealEffectTimer = 0;
  private appealBubbleText = '';
  private screenShake = 0;
  private recentBanner = 'Chào mừng đến Phiên Tòa Hỗn Loạn! Gõ len để ứng cử Bị Cáo!';
  private bannerTimer = 6;

  // Tương tác & Bảng xếp hạng
  private recentInteractors = new Map<string, RecentInteractor>();
  private leaderboard = new Map<string, LeaderboardEntry>();
  private lastSideByUser = new Map<string, CourtSide>();
  private wishCooldown = makeCooldown(GAME.wishPerUserMs);

  // Hoạt ảnh bay, kỹ năng quà, hạt
  private flyingJurors: FlyingJuror[] = [];
  private activeSkills: ActiveSkillEffect[] = [];
  private particles: Particle[] = [];
  private coins3d: Coin3DParticle[] = [];
  private activeCenterGift: CenterGiftShowcase | null = null;
  private centerGiftQueue: CenterGiftShowcase[] = [];
  private floatingTexts: FloatingText[] = [];
  private avatarCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();
  private giftIconCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();
  private giftCatalog: TikTokGiftItem[] = [...POPULAR_VI_TIKTOK_GIFTS];
  private courtBgImage: HTMLImageElement | null = null;
  private courtBgStatus: 'idle' | 'loading' | 'loaded' | 'error' = 'idle';
  private cloudOffset = 0;

  // FPS & Thống kê thực tế
  private fpsFrames = 0;
  private fpsWindowStart = 0;
  private fps = 60;
  private cmtTotal = 0;
  private likesTotal = 0;
  private graphics: 'full' | 'lite' = 'full';
  private lastRenderTs = 0;

  constructor(charges: ChargeItem[], giftRules: GiftSkillRule[], onSnapshot?: (snap: CourtSnapshot) => void) {
    this.charges = charges;
    this.giftRules = giftRules.length > 0 ? giftRules : cloneDefaultGiftRules();
    this.onSnapshot = onSnapshot;
    this.currentCharge = pickRandomCharge(this.charges);
    this.lastCharge = this.currentCharge;
    this.preloadCourtBg();
  }

  private preloadCourtBg(): void {
    if (typeof Image === 'undefined' || this.courtBgStatus === 'loading' || this.courtBgStatus === 'loaded') return;
    this.courtBgStatus = 'loading';
    const img = new Image();
    img.onload = () => {
      this.courtBgImage = img;
      this.courtBgStatus = 'loaded';
    };
    img.onerror = () => {
      this.courtBgStatus = 'error';
    };
    img.src = '/img/game/courtroom_3d.jpg';
  }

  public attach(canvas: HTMLCanvasElement): void {
    this.preloadCourtBg();
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resizeCanvas();
    this.lastTs = performance.now();
    this.fpsWindowStart = this.lastTs;
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.loop);
    }
    this.emitSnapshot(true);
  }

  public detach(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.canvas = null;
    this.ctx = null;
  }

  public resizeCanvas(): void {
    if (!this.canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = STAGE_CANVAS_W * dpr;
    this.canvas.height = STAGE_CANVAS_H * dpr;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public setCharges(charges: ChargeItem[]): void {
    this.charges = charges;
  }

  public setGiftRules(rules: GiftSkillRule[]): void {
    this.giftRules = rules.length > 0 ? rules : cloneDefaultGiftRules();
  }

  public setGiftCatalog(catalog: TikTokGiftItem[]): void {
    this.giftCatalog = catalog.length > 0 ? catalog : [...POPULAR_VI_TIKTOK_GIFTS];
  }

  public setAudioMuted(muted: boolean): void {
    this.audioMuted = muted;
  }

  public setChannelName(name: string): void {
    const clean = String(name || '').trim();
    if (clean) this.channelName = clean;
  }

  public setGraphicsMode(mode: 'full' | 'lite'): void {
    this.graphics = mode;
    this.emitSnapshot(true);
  }

  public forceCharge(chargeText: string): void {
    const clean = String(chargeText || '').trim();
    if (!clean) return;
    this.currentCharge = clean;
    this.lastCharge = clean;
    this.setBanner(`📜 Đã đổi tội danh xét xử: "${clean}"`, 4);
    this.emitSnapshot(true);
  }

  public setTrialDuration(sec: number): void {
    const clamped = clamp(Math.round(Number(sec) || 45), 15, 180);
    this.phaseDurations.trial = clamped;
    if (this.phase === 'trial' && this.timeLeft > clamped) {
      this.timeLeft = clamped;
    }
    this.emitSnapshot(true);
  }

  public newRound(): void {
    this.startSummonPhase();
  }

  public jumpToPhase(target: CourtPhase): void {
    if (target === 'summon') {
      this.startSummonPhase();
    } else if (target === 'trial') {
      this.enterTrialPhase();
    } else {
      this.enterVerdictPhase();
    }
  }

  public testVerdict(verdict: CourtSide): void {
    if (!this.defendant) {
      const fallback = FALLBACK_VIEWERS[0];
      this.setDefendant(
        {
          userId: fallback.userId,
          name: fallback.name,
          spokenName: speakablePlayerName(fallback.name),
          avatar: '',
          seenAt: Date.now(),
        },
        true,
      );
    }
    if (verdict === 'innocent') {
      this.innocentScore = Math.max(this.innocentScore, this.guiltyScore + 60);
    } else {
      this.guiltyScore = Math.max(this.guiltyScore, this.innocentScore + 60);
    }
    this.enterVerdictPhase();
  }

  private playSfx(fn: () => void): void {
    if (!this.audioMuted) fn();
  }

  private speakMc(text: string, opts: { priority?: boolean; hype?: boolean } = {}): void {
    if (!this.audioMuted) judgeVoice.speak(text, opts);
  }

  public resetSession(): void {
    this.leaderboard.clear();
    this.recentInteractors.clear();
    this.lastSideByUser.clear();
    this.round = 0;
    this.startSummonPhase();
  }

  public nextPhaseNow(): void {
    if (this.phase === 'summon') {
      this.enterTrialPhase();
    } else if (this.phase === 'trial') {
      this.enterVerdictPhase();
    } else {
      this.startSummonPhase();
    }
  }

  private rememberInteractor(userId: string, nickname: string, username: string, avatar: string): RecentInteractor {
    const safeName = sanitizePlayerName(nickname, username);
    const spokenName = speakablePlayerName(nickname, username);
    const entry: RecentInteractor = {
      userId,
      name: safeName,
      spokenName,
      avatar,
      seenAt: Date.now(),
    };
    this.recentInteractors.set(userId, entry);
    if (this.recentInteractors.size > 80) {
      const oldest = this.recentInteractors.keys().next().value;
      if (oldest) this.recentInteractors.delete(oldest);
    }
    if (avatar) this.preloadAvatar(avatar);
    return entry;
  }

  private ensureLeaderboardEntry(userId: string, name: string, avatar: string): LeaderboardEntry {
    let entry = this.leaderboard.get(userId);
    if (!entry) {
      entry = {
        userId,
        name,
        avatar,
        powerScore: 0,
        innocentWins: 0,
        judgeAccuracy: 0,
        giftsSent: 0,
      };
      this.leaderboard.set(userId, entry);
    } else {
      entry.name = name;
      if (avatar) entry.avatar = avatar;
    }
    return entry;
  }

  // ---------- Xử lý sự kiện từ TikTok Live hoặc Simulator ----------
  public handleMember(ev: ViewerEvent): void {
    const userId = ev.username || ev.nickname || `viewer_${Date.now()}`;
    this.rememberInteractor(userId, ev.nickname, ev.username, ev.avatar);
  }

  public handleFollow(ev: ViewerEvent): void {
    const userId = ev.username || ev.nickname || `follower_${Date.now()}`;
    const actor = this.rememberInteractor(userId, ev.nickname, ev.username, ev.avatar);
    this.spawnFloatingText(416, 675, `➕ Cảm ơn ${actor.name} đã Follow!`, '#0284C7', 0.95);
    this.ensureLeaderboardEntry(actor.userId, actor.name, actor.avatar).powerScore += 2;
    this.emitSnapshot(false);
  }

  public handleShare(ev: ViewerEvent): void {
    const userId = ev.username || ev.nickname || `sharer_${Date.now()}`;
    const actor = this.rememberInteractor(userId, ev.nickname, ev.username, ev.avatar);
    this.spawnFloatingText(416, 650, `🔗 Cảm ơn ${actor.name} đã Chia sẻ live!`, '#D97706', 0.95);
    this.ensureLeaderboardEntry(actor.userId, actor.name, actor.avatar).powerScore += 3;
    this.emitSnapshot(false);
  }

  public handleLike(ev: LikeEvent): void {
    const userId = ev.username || ev.nickname || `liker_${Date.now()}`;
    this.likesTotal += Math.max(1, Number(ev.likeCount) || 1);
    this.rememberInteractor(userId, ev.nickname, ev.username, ev.avatar || '');
  }

  public handleChat(ev: ChatEvent): { handled: boolean; action?: string } {
    this.cmtTotal += 1;
    const userId = ev.username || ev.nickname || `chatter_${Date.now()}`;
    const actor = this.rememberInteractor(userId, ev.nickname, ev.username, ev.avatar);
    const cmd = parseCourtCommand(ev.comment);
    if (!cmd) {
      if (!containsBanned(ev.comment)) {
        const topic = detectWish(ev.comment);
        if (topic && actor.spokenName !== 'công dân' && this.wishCooldown(userId)) {
          const replies = GAME.wishReplies[topic];
          const line = replies?.[Math.floor(Math.random() * replies.length)]?.(actor.spokenName);
          if (line) this.speakMc(line, { priority: false });
        }
      }
      this.emitSnapshot(false);
      return { handled: false };
    }

    if (cmd.kind === 'join') {
      if (this.phase !== 'summon') {
        this.spawnFloatingText(416, 695, `${actor.name}: Đợi ván sau gõ len nhé!`, '#B45309', 0.9);
        return { handled: true, action: 'join_wait' };
      }
      if (!this.defendant) {
        this.setDefendant(actor, false);
        this.spawnFloatingText(416, 680, `🪑 ${actor.name} đã lên ghế Bị Cáo!`, '#D97706', 1.15);
        this.setBanner(`⚖️ ${actor.name} vừa tự tin bước lên ghế Bị Cáo!`, 4);
        this.playSfx(() => soundEngine.playJoinChair());
      } else if (this.defendant.userId !== actor.userId) {
        this.spawnFloatingText(416, 695, `Ghế đã có ${this.defendant.name} ngồi!`, '#64748B', 0.9);
      }
      this.emitSnapshot(true);
      return { handled: true, action: 'join' };
    }

    if (cmd.kind === 'appeal') {
      if (this.phase !== 'trial' || !this.defendant) {
        return { handled: false };
      }
      // Ưu tiên Bị Cáo kêu oan; nếu chưa đúng userId trên simulator khi test nhanh cũng cho phép nếu tên khớp hoặc đang ở chế độ test
      const isDefendant = actor.userId === this.defendant.userId;
      if (!isDefendant) {
        return { handled: false };
      }
      const now = Date.now();
      if (now - this.defendant.lastAppealAt < 3500 || this.defendant.appealCount >= 3) {
        this.spawnFloatingText(416, 695, 'Bị cáo kêu oan quá nhiều rồi!', '#EA580C', 0.85);
        return { handled: true, action: 'appeal_cooldown' };
      }

      this.defendant.appealCount += 1;
      this.defendant.lastAppealAt = now;
      this.innocentScore += 3;
      this.scaleVelocity -= 0.45;
      this.appealEffectTimer = 2.8;
      this.appealBubbleText = '😭 Oan quá Bao đại nhân ơi! (+3)';
      this.spawnSweatBurst(422, 775, 10);
      this.spawnFloatingText(422, 665, '+3 Thương cảm (Vô Tội)', '#0284C7', 1.05);
      this.playSfx(() => soundEngine.playAppealCry());
      this.ensureLeaderboardEntry(actor.userId, actor.name, actor.avatar).powerScore += 3;
      this.emitSnapshot(true);
      return { handled: true, action: 'appeal' };
    }

    if (cmd.kind === 'voteInnocent' || cmd.kind === 'voteGuilty') {
      if (this.phase !== 'trial') {
        this.spawnFloatingText(416, 660, 'Chờ khai đình rồi mới bỏ phiếu nhé!', '#64748B', 0.9);
        return { handled: true, action: 'vote_outside_trial' };
      }

      if (this.defendant && actor.userId === this.defendant.userId) {
        this.spawnFloatingText(416, 695, 'Bị cáo không tự vote! Hãy gõ "bao" để kêu oan!', '#D97706', 0.95);
        return { handled: true, action: 'defendant_cannot_vote' };
      }

      const side: CourtSide = cmd.kind === 'voteInnocent' ? 'innocent' : 'guilty';
      if (this.frozenSide === side && this.freezeTimeLeft > 0) {
        const freezeX = side === 'innocent' ? 148 : 698;
        this.spawnFloatingText(freezeX, 460, `❄️ Đang đóng băng (${this.freezeTimeLeft.toFixed(1)}s)!`, '#0891B2', 1.0);
        return { handled: true, action: 'vote_frozen' };
      }

      this.castVote(actor, side);
      this.emitSnapshot(true);
      return { handled: true, action: side };
    }

    return { handled: false };
  }

  private resolveGiftDisplayInfo(
    ev: GiftEvent,
    rule: GiftSkillRule,
  ): { giftName: string; iconUrl: string; unitCoins: number } {
    const cleanName = toVietnameseGiftName(ev.giftName || ev.rawGiftName || rule.giftName);
    const catalogMatch = this.giftCatalog.find(
      (g) => (ev.giftId > 0 && g.id === ev.giftId) || g.name.toLowerCase() === cleanName.toLowerCase(),
    );
    const builtinMatch = POPULAR_VI_TIKTOK_GIFTS.find(
      (g) => (ev.giftId > 0 && g.id === ev.giftId) || g.name.toLowerCase() === cleanName.toLowerCase(),
    );
    const rawIconUrl =
      ev.iconUrl || catalogMatch?.iconUrl || builtinMatch?.iconUrl || rule.iconUrl || '/img/game/gift_rose.webp';
    const unitCoins = Math.max(
      1,
      Math.round(Number(ev.diamondCount) || catalogMatch?.diamondCount || builtinMatch?.diamondCount || rule.diamondCount || 1),
    );
    return {
      giftName: cleanName,
      iconUrl: rawIconUrl,
      unitCoins,
    };
  }

  public handleGift(ev: GiftEvent): void {
    const userId = ev.username || ev.nickname || `gifter_${Date.now()}`;
    const actor = this.rememberInteractor(userId, ev.nickname, ev.username, ev.avatar);
    const repeat = Math.max(1, Math.min(999, Math.round(Number(ev.repeatCount) || 1)));
    const { rule, isExplicitMatch } = matchGiftRuleDetailed(this.giftRules, {
      giftId: ev.giftId,
      giftName: ev.giftName,
      rawGiftName: ev.rawGiftName,
      diamondCount: ev.diamondCount,
    });
    const display = this.resolveGiftDisplayInfo(ev, rule);
    const totalCoins = display.unitCoins * repeat;
    const tierSpec = getCoinGiftTier(totalCoins);

    // Xác định phe nhận hiệu ứng quà
    let side: CourtSide | undefined = ev.forcedSide;
    if (!side) {
      const existingVote = this.votes.get(actor.userId);
      if (existingVote) {
        side = existingVote.side;
      } else if (this.defendant && actor.userId === this.defendant.userId) {
        side = 'innocent';
      } else if (this.lastSideByUser.has(actor.userId)) {
        side = this.lastSideByUser.get(actor.userId);
      } else {
        // Nếu người tặng chưa vote, hỗ trợ phe đang cần lật kèo (hoặc mặc định Vô Tội nếu cân bằng)
        side = this.guiltyScore > this.innocentScore ? 'innocent' : this.innocentScore > this.guiltyScore ? 'guilty' : 'innocent';
      }
    }

    const totalPoints = isExplicitMatch
      ? rule.points * repeat
      : Math.max(rule.points * repeat, tierSpec.fallbackPoints);
    if (this.phase === 'summon') {
      // Nếu đang chuẩn bị, tự động đẩy sang phiên tranh tụng ngay để quà có tác dụng!
      this.enterTrialPhase();
    }

    if (side === 'innocent') {
      this.innocentScore += totalPoints;
      this.scaleVelocity -= Math.min(3.5, 0.7 + totalPoints / 180);
    } else {
      this.guiltyScore += totalPoints;
      this.scaleVelocity += Math.min(3.5, 0.7 + totalPoints / 180);
    }

    // Đảm bảo người tặng xuất hiện trên khán đài phe đó nếu không phải bị cáo
    if (!this.defendant || this.defendant.userId !== actor.userId) {
      this.lastSideByUser.set(actor.userId, side!);
      const existing = this.votes.get(actor.userId);
      if (!existing) {
        this.votes.set(actor.userId, {
          userId: actor.userId,
          name: actor.name,
          avatar: actor.avatar,
          side: side!,
          points: totalPoints,
          joinedAt: Date.now(),
        });
        this.spawnFlyingJuror(actor, side!);
      } else {
        existing.points += totalPoints;
      }
    }

    // Cập nhật bảng xếp hạng quyền lực
    const lb = this.ensureLeaderboardEntry(actor.userId, actor.name, actor.avatar);
    lb.powerScore += totalPoints;
    lb.giftsSent += repeat;

    // Kích hoạt hiệu ứng nhân vật kỹ năng + hiệu ứng 3D giữa màn hình theo cấp độ xu
    this.triggerGiftSkillVisual(rule, side!, actor, repeat, totalPoints, {
      ...display,
      totalCoins,
      tierSpec,
      isExplicitMatch,
    });
    this.emitSnapshot(true);
  }

  private enqueueCenterGiftShowcase(showcase: CenterGiftShowcase): void {
    this.preloadGiftIcon(showcase.giftIconUrl);
    if (!this.activeCenterGift) {
      this.activeCenterGift = showcase;
      return;
    }

    const cur = this.activeCenterGift;
    // Quà cấp cao hơn (hoặc cùng cấp >=4 sau khi đã hiện peak, hoặc thay thế cấp nhỏ <=2) nhảy lên trung tâm ngay
    if (showcase.tier > cur.tier || cur.tier <= 2 || (cur.tier === showcase.tier && cur.elapsed > 1.2)) {
      if (cur.tier >= 4 && showcase.tier > cur.tier && this.centerGiftQueue.length < 3) {
        this.centerGiftQueue.unshift({ ...cur, ttl: Math.min(cur.ttl, 2.2) });
      }
      this.activeCenterGift = showcase;
      return;
    }

    if (showcase.tier >= 3 && this.centerGiftQueue.length < 4) {
      this.centerGiftQueue.push(showcase);
    }
  }

  private triggerGiftSkillVisual(
    rule: GiftSkillRule,
    side: CourtSide,
    actor: RecentInteractor,
    repeat: number,
    totalPoints: number,
    meta: {
      giftName: string;
      iconUrl: string;
      unitCoins: number;
      totalCoins: number;
      tierSpec: GiftTierSpec;
      isExplicitMatch: boolean;
    },
  ): void {
    const sideLabel = side === 'innocent' ? 'Phe Vô Tội' : 'Phe Có Tội';
    const countSuffix = repeat > 1 ? ` ×${repeat}` : '';
    const effectTtl = rule.skillId === 'baogong' ? 4.8 : rule.skillId === 'witness' ? 4.5 : 3.6;

    this.activeSkills = this.activeSkills.filter((s) => s.skillId !== rule.skillId);
    this.activeSkills.push({
      id: `${rule.skillId}_${Date.now()}`,
      skillId: rule.skillId,
      side,
      senderName: actor.name,
      giftName: meta.giftName,
      pointsAdded: totalPoints,
      ttl: effectTtl,
      maxTtl: effectTtl,
    });

    // Kích hoạt hiệu ứng 3D giữa màn hình tăng dần theo cấp độ xu
    this.enqueueCenterGiftShowcase({
      id: `center_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tier: meta.tierSpec.tier,
      spec: meta.tierSpec,
      side,
      senderName: actor.name,
      senderAvatar: actor.avatar,
      giftName: meta.giftName,
      giftIconUrl: meta.iconUrl,
      unitCoins: meta.unitCoins,
      repeat,
      totalCoins: meta.totalCoins,
      pointsAdded: totalPoints,
      ttl: meta.tierSpec.durationSec,
      maxTtl: meta.tierSpec.durationSec,
      elapsed: 0,
    });

    this.spawn3DCoinStorm(412, 485, meta.tierSpec);
    if (meta.tierSpec.shakePower > 0) {
      this.screenShake = Math.max(this.screenShake, meta.tierSpec.shakePower);
    }
    if (meta.tierSpec.fireworkBursts > 0) {
      for (let b = 0; b < meta.tierSpec.fireworkBursts; b += 1) {
        const bx = 220 + ((b * 185) % 400);
        const by = 260 + (b % 2) * 110;
        this.spawnConfetti(bx, by, 24);
        this.spawnStars(bx, by, 18, b % 2 === 0 ? '#FACC15' : '#38BDF8');
      }
    }

    this.playSfx(() => {
      soundEngine.playGiftSkill(rule.skillId);
      soundEngine.playGiftTierShowcase(meta.tierSpec.tier);
    });

    const diskX = side === 'innocent' ? 294 : 538;
    const isHighCoinUnmapped = !meta.isExplicitMatch && meta.tierSpec.tier >= 4;
    if (isHighCoinUnmapped) {
      this.gavelStrikeTimer = Math.max(this.gavelStrikeTimer, 1.1);
      this.spawnGavelWave(495, 272);
      const formattedXu = meta.totalCoins.toLocaleString('vi-VN');
      this.setBanner(
        `${meta.tierSpec.tier >= 6 ? '👑' : '💎'} ${actor.name} tặng ${meta.giftName}${countSuffix} (${formattedXu} xu) — ${meta.tierSpec.badgeText} (+${totalPoints.toLocaleString('vi-VN')} ${sideLabel})!`,
        meta.tierSpec.durationSec + 0.8,
      );
      this.judgeSpeechBubble =
        meta.tierSpec.tier >= 6 ? `👑 CHẤN ĐỘNG! ${formattedXu} XU!!` : `💎 ĐẠI GIA TẶNG ${formattedXu} XU!`;
      this.judgeSpeechTimer = 4.0;
      this.speakMc(
        `Chấn động công đường! ${actor.spokenName} vừa tung siêu phẩm ${meta.giftName} trị giá ${formattedXu} xu tiếp sức ${sideLabel}!`,
        { priority: true, hype: true },
      );
      return;
    }

    if (rule.skillId === 'lawyer') {
      this.spawnPetals(diskX, 505, 18);
      this.spawnFloatingText(diskX, 495, `🌹 +${totalPoints} Luật Sư Gà Mờ!`, '#0284C7', 1.05);
      this.setBanner(`🌹 ${actor.name} tặng ${meta.giftName}${countSuffix} — Thuê Luật Sư Gà Mờ (+${totalPoints} ${sideLabel})!`, 4.5);
      this.speakMc(`${actor.spokenName} vừa thuê Luật Sư Gà Mờ trợ giúp ${sideLabel}!`, { priority: false });
    } else if (rule.skillId === 'bribe') {
      this.judgeSpeechBubble = '🍩 Bánh vòng ngon quá khà khà!';
      this.judgeSpeechTimer = 3.2;
      this.spawnStars(diskX, 530, 16, '#F59E0B');
      this.spawnFloatingText(diskX, 480, `🍩 +${totalPoints} Đút Lót!`, '#D97706', 1.1);
      this.setBanner(`🍩 ${actor.name} tặng ${meta.giftName}${countSuffix} — Đút Lót Thẩm Phán (+${totalPoints} ${sideLabel})!`, 4.5);
      this.speakMc(`${actor.spokenName} vừa đút lót Thẩm Phán chiếc bánh vòng siêu to!`, { priority: false });
    } else if (rule.skillId === 'witness') {
      const oppSide: CourtSide = side === 'innocent' ? 'guilty' : 'innocent';
      this.frozenSide = oppSide;
      this.freezeTimeLeft = rule.freezeSeconds || 5;
      const oppX = oppSide === 'innocent' ? 148 : 698;
      this.spawnSnowBurst(oppX, 620, 26);
      this.spawnFloatingText(diskX, 468, `🧢 +${totalPoints} Nhân Chứng!`, '#0284C7', 1.1);
      this.setBanner(`🧢 ${actor.name} triệu hồi Nhân Chứng Bí Ẩn — Đóng băng phe đối diện 5 giây!`, 5);
      this.speakMc(`Cẩn thận! ${actor.spokenName} gọi Nhân Chứng Bí Ẩn, đóng băng phe đối diện 5 giây!`, { priority: true });
    } else if (rule.skillId === 'baogong') {
      this.screenShake = Math.max(this.screenShake, 1.4);
      this.gavelStrikeTimer = 1.1;
      this.spawnGavelWave(495, 272);
      this.spawnStars(422, 520, 34, '#FACC15');
      this.spawnConfetti(422, 480, 30);
      this.spawnFloatingText(422, 428, `🌙 BAO THANH THIÊN GIÁNG THẾ (+${totalPoints})!`, '#B45309', 1.18);
      this.setBanner(`🐶 ${actor.name} thả ${meta.giftName}${countSuffix} — BAO THANH THIÊN GIÁNG THẾ (+${totalPoints} ${sideLabel})!`, 6);
      this.speakMc(`Uy nghiêm! ${actor.spokenName} thỉnh Bao Thanh Thiên giáng thế, lật ngược thế cờ!`, { priority: true, hype: true });
    }
  }

  private setDefendant(actor: RecentInteractor, isAutoPicked: boolean): void {
    this.defendant = {
      userId: actor.userId,
      name: actor.name,
      avatar: actor.avatar,
      isAutoPicked,
      appealCount: 0,
      lastAppealAt: 0,
    };
    this.defendantSpokenName = actor.spokenName;
    this.ensureLeaderboardEntry(actor.userId, actor.name, actor.avatar).powerScore += 5;
  }

  private castVote(actor: RecentInteractor, side: CourtSide): void {
    const existing = this.votes.get(actor.userId);
    const voteWeight = 10;

    if (existing) {
      if (existing.side === side) {
        this.spawnFloatingText(side === 'innocent' ? 130 : 734, 340, `${actor.name} đã ở phe này!`, '#64748B', 0.85);
        return;
      }
      // Đổi phe
      if (existing.side === 'innocent') {
        this.innocentScore = Math.max(0, this.innocentScore - voteWeight);
      } else {
        this.guiltyScore = Math.max(0, this.guiltyScore - voteWeight);
      }
      existing.side = side;
    } else {
      this.votes.set(actor.userId, {
        userId: actor.userId,
        name: actor.name,
        avatar: actor.avatar,
        side,
        points: voteWeight,
        joinedAt: Date.now(),
      });
      this.ensureLeaderboardEntry(actor.userId, actor.name, actor.avatar).powerScore += voteWeight;
    }

    this.lastSideByUser.set(actor.userId, side);
    if (side === 'innocent') {
      this.innocentScore += voteWeight;
      this.scaleVelocity -= 0.55;
    } else {
      this.guiltyScore += voteWeight;
      this.scaleVelocity += 0.55;
    }

    this.spawnFlyingJuror(actor, side);
    this.playSfx(() => soundEngine.playVotePop(side));
  }

  private spawnFlyingJuror(actor: RecentInteractor, side: CourtSide): void {
    const sideList = [...this.votes.values()].filter((v) => v.side === side);
    const idx = Math.max(0, sideList.findIndex((v) => v.userId === actor.userId));
    const slot = this.getJurorSlotPosition(side, Math.min(idx, 17));
    this.flyingJurors.push({
      userId: actor.userId,
      name: actor.name,
      avatar: actor.avatar,
      side,
      startX: 418 + (Math.random() - 0.5) * 90,
      startY: STAGE_CANVAS_H - 40,
      targetX: slot.x,
      targetY: slot.y,
      progress: 0,
    });
  }

  private getJurorSlotPosition(side: CourtSide, index: number): { x: number; y: number } {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const baseX = (side === 'innocent' ? 89 : 639) + col * 59;
    const baseY = 493 + row * 63;
    return { x: baseX, y: baseY };
  }

  // ---------- Chuyển giai đoạn ----------
  private startSummonPhase(): void {
    this.round += 1;
    this.phase = 'summon';
    this.timeLeft = this.phaseDurations.summon;
    this.defendant = null;
    this.defendantSpokenName = 'bị cáo';
    this.innocentScore = 0;
    this.guiltyScore = 0;
    this.votes.clear();
    this.frozenSide = null;
    this.freezeTimeLeft = 0;
    this.lastVerdict = null;
    this.flyingJurors = [];
    this.activeSkills = [];
    this.coins3d = [];
    this.activeCenterGift = null;
    this.centerGiftQueue = [];
    this.appealEffectTimer = 0;
    this.appealBubbleText = '';
    this.scaleAngle = 0;
    this.scaleVelocity = 0;
    this.currentCharge = pickRandomCharge(this.charges, this.lastCharge);
    this.lastCharge = this.currentCharge;
    this.setBanner(`📣 Phiên tòa #${this.round} tại ${this.channelName} sắp khai đình! Comment "len" để lên ghế!`, 5);
    this.playSfx(() => soundEngine.playCourtBell());
    this.emitSnapshot(true);
  }

  private enterTrialPhase(): void {
    if (!this.defendant) {
      // Hết 12 giây chưa có ai gõ len -> Bốc ngẫu nhiên 1 người vừa tương tác
      const pool = [...this.recentInteractors.values()];
      if (pool.length > 0) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        this.setDefendant(picked, true);
      } else {
        const fallback = FALLBACK_VIEWERS[Math.floor(Math.random() * FALLBACK_VIEWERS.length)];
        this.setDefendant(
          {
            userId: fallback.userId,
            name: fallback.name,
            spokenName: speakablePlayerName(fallback.name),
            avatar: '',
            seenAt: Date.now(),
          },
          true,
        );
      }
    }

    this.phase = 'trial';
    this.timeLeft = this.phaseDurations.trial;
    this.gavelStrikeTimer = 0.9;
    this.spawnGavelWave(465, 275);
    this.playSfx(() => soundEngine.playGavelStrike());

    const dName = this.defendant?.name || 'Bị Cáo';
    const introMsg = `Khai đình! Xét xử bị cáo ${this.defendantSpokenName} về tội ${this.currentCharge}!`;
    this.setBanner(`⚖️ Khai đình! Bị cáo ${dName} — Tội: ${this.currentCharge}`, 5);
    this.judgeSpeechBubble = '🔨 Khai đình! Mời bồi thẩm đoàn bỏ phiếu!';
    this.judgeSpeechTimer = 3.5;

    this.speakMc(introMsg, { priority: true, hype: true });
    this.emitSnapshot(true);
  }

  private enterVerdictPhase(): void {
    this.phase = 'verdict';
    this.timeLeft = this.phaseDurations.verdict;
    const verdict: CourtSide = this.innocentScore >= this.guiltyScore ? 'innocent' : 'guilty';
    this.lastVerdict = verdict;
    this.gavelStrikeTimer = 1.2;
    this.spawnGavelWave(465, 275);
    this.playSfx(() => soundEngine.playGavelStrike());
    window.setTimeout(() => this.playSfx(() => soundEngine.playVerdict(verdict)), 220);

    // Cập nhật BXH
    if (this.defendant && verdict === 'innocent') {
      const defLb = this.ensureLeaderboardEntry(this.defendant.userId, this.defendant.name, this.defendant.avatar);
      defLb.innocentWins += 1;
      defLb.powerScore += 25;
    }
    for (const vote of this.votes.values()) {
      if (vote.side === verdict) {
        const lb = this.ensureLeaderboardEntry(vote.userId, vote.name, vote.avatar);
        lb.judgeAccuracy += 1;
        lb.powerScore += 15;
      }
    }
    saveScoreboard([...this.leaderboard.values()]);

    const dName = this.defendant?.name || 'Bị Cáo';
    if (verdict === 'innocent') {
      this.spawnConfetti(422, 630, 75);
      this.spawnStars(422, 725, 22, '#FACC15');
      this.setBanner(`😇 TUYÊN ÁN: ${dName} VÔ TỘI! Tung hoa chúc mừng!`, 7);
      this.judgeSpeechBubble = '😇 Tuyên án: VÔ TỘI!';
      this.judgeSpeechTimer = 4.5;
      this.speakMc(`Tòa tuyên án bị cáo ${this.defendantSpokenName}... VÔ TỘI!`, {
        priority: true,
        hype: true,
      });
    } else {
      this.screenShake = 0.9;
      this.spawnStars(422, 750, 26, '#F97316');
      this.setBanner(`😈 TUYÊN ÁN: ${dName} CÓ TỘI! Búa đồ chơi gõ đầu & bay màu!`, 7);
      this.judgeSpeechBubble = '🔨 Tuyên án: CÓ TỘI! Bắn bay!';
      this.judgeSpeechTimer = 4.5;
      this.speakMc(`Tòa tuyên án bị cáo ${this.defendantSpokenName}... CÓ TỘI!`, {
        priority: true,
        hype: true,
      });
    }
    this.emitSnapshot(true);
  }

  private setBanner(text: string, seconds: number): void {
    this.recentBanner = text;
    this.bannerTimer = seconds;
  }

  // ---------- Vòng lặp cập nhật & vẽ 60FPS ----------
  private loop = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.lastTs = ts;
    this.animTime += dt;

    this.fpsFrames += 1;
    if (ts - this.fpsWindowStart >= 500) {
      this.fps = Math.round((this.fpsFrames * 1000) / (ts - this.fpsWindowStart));
      this.fpsFrames = 0;
      this.fpsWindowStart = ts;
    }

    this.update(dt);
    if (this.graphics === 'full' || ts - this.lastRenderTs >= 32) {
      this.render();
      this.lastRenderTs = ts;
    }

    if (ts - this.lastSnapshotEmit >= 120) {
      this.emitSnapshot(false);
      this.lastSnapshotEmit = ts;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.cloudOffset = (this.cloudOffset + dt * 14) % 900;

    // Đếm ngược giai đoạn
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      if (this.phase === 'summon') this.enterTrialPhase();
      else if (this.phase === 'trial') this.enterVerdictPhase();
      else this.startSummonPhase();
    }

    // Đóng băng
    if (this.freezeTimeLeft > 0) {
      this.freezeTimeLeft = Math.max(0, this.freezeTimeLeft - dt);
      if (this.freezeTimeLeft === 0) this.frozenSide = null;
    }

    if (this.gavelStrikeTimer > 0) this.gavelStrikeTimer = Math.max(0, this.gavelStrikeTimer - dt);
    if (this.judgeSpeechTimer > 0) this.judgeSpeechTimer = Math.max(0, this.judgeSpeechTimer - dt);
    if (this.appealEffectTimer > 0) this.appealEffectTimer = Math.max(0, this.appealEffectTimer - dt);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 1.9);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    // Vật lý lò xo Cán Cân Công Lý
    const total = Math.max(25, this.innocentScore + this.guiltyScore);
    const diffRatio = (this.guiltyScore - this.innocentScore) / total;
    const targetAngle = clamp(diffRatio * 0.44, -0.4, 0.4);
    const springAcc = (targetAngle - this.scaleAngle) * 56 - this.scaleVelocity * 7.2;
    this.scaleVelocity += springAcc * dt;
    this.scaleAngle = clamp(this.scaleAngle + this.scaleVelocity * dt, -0.46, 0.46);

    // Cập nhật avatar bay vào khán đài
    for (let i = this.flyingJurors.length - 1; i >= 0; i--) {
      const f = this.flyingJurors[i];
      f.progress += dt * 2.1;
      if (f.progress >= 1) {
        this.flyingJurors.splice(i, 1);
      }
    }

    // Cập nhật hiệu ứng kỹ năng quà
    for (let i = this.activeSkills.length - 1; i >= 0; i--) {
      this.activeSkills[i].ttl -= dt;
      if (this.activeSkills[i].ttl <= 0) {
        this.activeSkills.splice(i, 1);
      }
    }

    // Cập nhật hiệu ứng 3D quà tặng giữa màn hình theo cấp xu
    if (this.activeCenterGift) {
      this.activeCenterGift.ttl -= dt;
      this.activeCenterGift.elapsed += dt;
      if (this.activeCenterGift.ttl <= 0) {
        this.activeCenterGift = this.centerGiftQueue.shift() || null;
      }
    }

    // Cập nhật hạt đồng xu & kim cương 3D xoay
    for (let i = this.coins3d.length - 1; i >= 0; i--) {
      const c = this.coins3d[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.coins3d.splice(i, 1);
        continue;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.vy += 290 * dt;
      c.spin += c.vSpin * dt;
      c.tilt += c.vTilt * dt;
    }

    // Cập nhật hạt hiệu ứng
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'wave') {
        p.size += dt * 260;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.kind === 'confetti' || p.kind === 'petal' ? 140 : p.kind === 'sweat' ? 320 : 210) * dt;
        p.rot += p.vrot * dt;
      }
    }

    // Cập nhật chữ nổi
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private emitSnapshot(force: boolean): void {
    if (!this.onSnapshot) return;
    if (!force && !this.ctx) return;

    const allLb = [...this.leaderboard.values()];
    const topPower = [...allLb].sort((a, b) => b.powerScore - a.powerScore).slice(0, 3);
    const topCitizens = [...allLb].sort((a, b) => b.innocentWins - a.innocentWins || b.powerScore - a.powerScore).slice(0, 3);
    const topJudges = [...allLb].sort((a, b) => b.judgeAccuracy - a.judgeAccuracy || b.powerScore - a.powerScore).slice(0, 3);

    const voteValues = [...this.votes.values()];
    this.onSnapshot({
      round: this.round,
      phase: this.phase,
      timeLeft: Math.max(0, this.timeLeft),
      phaseDuration: this.phaseDurations[this.phase],
      charge: this.currentCharge,
      defendant: this.defendant ? { ...this.defendant } : null,
      innocentScore: this.innocentScore,
      guiltyScore: this.guiltyScore,
      innocentVotes: voteValues.filter((v) => v.side === 'innocent').length,
      guiltyVotes: voteValues.filter((v) => v.side === 'guilty').length,
      frozenSide: this.frozenSide,
      freezeTimeLeft: this.freezeTimeLeft,
      lastVerdict: this.lastVerdict,
      scaleAngleDeg: Math.round((this.scaleAngle * 180) / Math.PI),
      topPower,
      topCitizens,
      topJudges,
      recentBanner: this.recentBanner,
      fps: this.fps,
      cmtTotal: this.cmtTotal,
      likesTotal: this.likesTotal,
      graphics: this.graphics,
    });
  }

  // ---------- Particles helpers ----------
  private spawnGavelWave(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 16 + i * 18,
        color: '#F59E0B',
        life: 0.55 + i * 0.1,
        maxLife: 0.65,
        kind: 'wave',
        rot: 0,
        vrot: 0,
      });
    }
  }

  private spawnConfetti(x: number, y: number, count: number): void {
    const colors = ['#F59E0B', '#38BDF8', '#FB7185', '#34D399', '#A78BFA', '#FACC15'];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const spd = 160 + Math.random() * 340;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 140,
        y: y + (Math.random() - 0.5) * 60,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 7 + Math.random() * 6,
        color: colors[i % colors.length],
        life: 1.6 + Math.random() * 1.4,
        maxLife: 3.0,
        kind: 'confetti',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
      });
    }
  }

  private spawnPetals(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 120,
        y: y - 40 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 130,
        vy: -80 - Math.random() * 110,
        size: 8 + Math.random() * 5,
        color: i % 2 === 0 ? '#FB7185' : '#FDA4AF',
        life: 1.5 + Math.random() * 0.8,
        maxLife: 2.3,
        kind: 'petal',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 6,
      });
    }
  }

  private spawnSweatBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      this.particles.push({
        x: x + dir * (28 + Math.random() * 18),
        y: y - 20 + Math.random() * 20,
        vx: dir * (70 + Math.random() * 90),
        vy: -120 - Math.random() * 80,
        size: 6 + Math.random() * 3,
        color: '#38BDF8',
        life: 0.9 + Math.random() * 0.4,
        maxLife: 1.3,
        kind: 'sweat',
        rot: 0,
        vrot: 0,
      });
    }
  }

  private spawnSnowBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 180,
        y: y + (Math.random() - 0.5) * 260,
        vx: (Math.random() - 0.5) * 60,
        vy: -40 + Math.random() * 90,
        size: 7 + Math.random() * 5,
        color: '#67E8F9',
        life: 1.4 + Math.random() * 1.2,
        maxLife: 2.6,
        kind: 'snow',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 4,
      });
    }
  }

  private spawnStars(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 120 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 9 + Math.random() * 6,
        color,
        life: 1.1 + Math.random() * 0.7,
        maxLife: 1.8,
        kind: 'star',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 8,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    let adjustedY = y;
    for (let tries = 0; tries < 5; tries += 1) {
      const collides = this.floatingTexts.some(
        (ft) => Math.abs(ft.x - x) < 135 && Math.abs(ft.y - adjustedY) < 28,
      );
      if (!collides) break;
      adjustedY -= 28;
    }
    this.floatingTexts.push({
      x,
      y: adjustedY,
      vy: -26,
      text,
      color,
      life: 2.2,
      maxLife: 2.2,
      scale,
    });
    if (this.floatingTexts.length > 16) {
      this.floatingTexts.shift();
    }
  }

  private preloadAvatar(url: string): void {
    if (!url || this.avatarCache.has(url)) return;
    this.avatarCache.set(url, 'loading');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => this.avatarCache.set(url, img);
    img.onerror = () => this.avatarCache.set(url, 'error');
    img.src = url;
  }

  private preloadGiftIcon(url: string): void {
    if (!url || this.giftIconCache.has(url)) return;
    this.giftIconCache.set(url, 'loading');
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => this.giftIconCache.set(url, img);
    img.onerror = () => this.giftIconCache.set(url, 'error');
    img.src = url;
  }

  // ---------- Render Canvas Tông Sáng Ban Ngày ----------
  private render(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    if (this.screenShake > 0) {
      const mag = this.screenShake * 10;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    this.drawCourtroomBackdrop(ctx);
    this.drawJudgeBench(ctx);
    this.drawJuryGallery(ctx, 'innocent');
    this.drawJuryGallery(ctx, 'guilty');
    this.drawJusticeScale(ctx);
    this.drawActiveGiftCharacters(ctx);
    this.drawDefendantArea(ctx);
    this.drawFlyingJurors(ctx);
    this.drawParticles(ctx);
    this.drawFloatingTexts(ctx);
    this.drawCenterGiftShowcase(ctx);
    this.drawCoins3D(ctx);
    this.drawStageToastBanner(ctx);

    ctx.restore();
  }

  private drawCourtroomBackdrop(ctx: CanvasRenderingContext2D): void {
    if (this.courtBgStatus === 'loaded' && this.courtBgImage) {
      ctx.drawImage(this.courtBgImage, 0, 0, STAGE_CANVAS_W, STAGE_CANVAS_H);

      // Hiệu ứng hạt ánh nắng lơ lửng sống động trong phòng xử án 3D
      ctx.save();
      for (let i = 0; i < 16; i++) {
        const mx = 170 + ((i * 53 + this.animTime * 11) % 490);
        const my = 180 + ((i * 49 + Math.sin(this.animTime * 1.4 + i) * 26) % 620);
        const alpha = 0.25 + Math.sin(this.animTime * 3.2 + i) * 0.18;
        ctx.fillStyle = `rgba(254, 240, 138, ${Math.max(0.05, alpha)})`;
        ctx.beginPath();
        ctx.arc(mx, my, 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // Fallback nền phòng xử án ban ngày khi ảnh 3D đang tải
    const wallGrad = ctx.createLinearGradient(0, 0, 0, 660);
    wallGrad.addColorStop(0, '#FFFDF7');
    wallGrad.addColorStop(0.5, '#FEF8E3');
    wallGrad.addColorStop(1, '#FDECC6');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, STAGE_CANVAS_W, 668);

    // Ốp tường gỗ sồi sáng nửa dưới (Wainscoting 2.5D)
    const wainGrad = ctx.createLinearGradient(0, 310, 0, 668);
    wainGrad.addColorStop(0, '#FDE6AE');
    wainGrad.addColorStop(1, '#F5CE86');
    ctx.fillStyle = wainGrad;
    ctx.fillRect(0, 315, STAGE_CANVAS_W, 353);

    // Khung chỉ gỗ trang trí trên mảng tường ốp
    ctx.strokeStyle = 'rgba(180, 118, 42, 0.22)';
    ctx.lineWidth = 2;
    for (let px = 22; px < STAGE_CANVAS_W - 40; px += 92) {
      this.roundRect(ctx, px, 342, 74, 290, 8);
      ctx.stroke();
    }

    // Phào chỉ ngang 3D
    ctx.fillStyle = '#EAB668';
    ctx.fillRect(0, 308, STAGE_CANVAS_W, 14);
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 306, STAGE_CANVAS_W, 3);
    ctx.fillStyle = '#D99B48';
    ctx.fillRect(0, 654, STAGE_CANVAS_W, 18);

    // 2. Hai khung cửa sổ vòm Gothic lớn nhìn ra bầu trời xanh sáng
    this.drawWindow(ctx, 50, 44, 162, 240);
    this.drawWindow(ctx, 652, 44, 162, 240);

    // Tia nắng ban ngày ấm áp xiên qua cửa sổ kèm hạt bụi ánh sáng lơ lửng
    ctx.save();
    const sunGrad = ctx.createLinearGradient(120, 40, 480, 780);
    sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
    sunGrad.addColorStop(1, 'rgba(255, 253, 247, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.moveTo(68, 60);
    ctx.lineTo(205, 60);
    ctx.lineTo(540, 800);
    ctx.lineTo(260, 800);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(660, 60);
    ctx.lineTo(796, 60);
    ctx.lineTo(640, 800);
    ctx.lineTo(390, 800);
    ctx.closePath();
    ctx.fill();

    // Hạt bụi nắng lấp lánh
    for (let i = 0; i < 14; i++) {
      const mx = 140 + ((i * 57 + this.animTime * 12) % 580);
      const my = 120 + ((i * 43 + Math.sin(this.animTime * 1.3 + i) * 28) % 520);
      ctx.fillStyle = `rgba(254, 240, 138, ${0.35 + Math.sin(this.animTime * 3 + i) * 0.2})`;
      ctx.beginPath();
      ctx.arc(mx, my, 2.2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Sàn gỗ sồi sáng màu bóng đẹp
    const floorGrad = ctx.createLinearGradient(0, 668, 0, STAGE_CANVAS_H);
    floorGrad.addColorStop(0, '#FCE4AE');
    floorGrad.addColorStop(0.4, '#F7CE7D');
    floorGrad.addColorStop(1, '#EEB960');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 668, STAGE_CANVAS_W, STAGE_CANVAS_H - 668);

    // Đường ván gỗ phối cảnh
    ctx.strokeStyle = 'rgba(180, 118, 42, 0.17)';
    ctx.lineWidth = 2;
    for (let y = 702; y < STAGE_CANVAS_H; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(STAGE_CANVAS_W, y);
      ctx.stroke();
    }
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(432 + i * 88, 668);
      ctx.lineTo(432 + i * 164, STAGE_CANVAS_H);
      ctx.stroke();
    }

    // Thảm hoàng gia đỏ-vàng dẫn từ trung tâm xuống ghế Bị Cáo
    ctx.save();
    const carpetGrad = ctx.createLinearGradient(432, 668, 432, STAGE_CANVAS_H);
    carpetGrad.addColorStop(0, '#F97316');
    carpetGrad.addColorStop(1, '#DC2626');
    ctx.fillStyle = carpetGrad;
    ctx.beginPath();
    ctx.moveTo(356, 668);
    ctx.lineTo(508, 668);
    ctx.lineTo(570, STAGE_CANVAS_H);
    ctx.lineTo(294, STAGE_CANVAS_H);
    ctx.closePath();
    ctx.fill();

    // Viền vàng trên thảm
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(366, 668);
    ctx.lineTo(308, STAGE_CANVAS_H);
    ctx.moveTo(498, 668);
    ctx.lineTo(556, STAGE_CANVAS_H);
    ctx.stroke();
    ctx.restore();

    // 4. Huy hiệu Mặt Trời Công Lý xoay tia sáng sau bục Thẩm Phán
    ctx.save();
    ctx.translate(432, 138);
    ctx.save();
    ctx.rotate(this.animTime * 0.14);
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath();
      ctx.moveTo(-10, -34);
      ctx.lineTo(10, -34);
      ctx.lineTo(18, -118);
      ctx.lineTo(-18, -118);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 5. Dải vòm trang trí trần tòa án + Rèm lụa 2 bên
    ctx.save();
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(0, 0, STAGE_CANVAS_W, 20);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, 18, STAGE_CANVAS_W, 5);

    // Rèm lụa xanh dương sáng nhẹ hai góc trên
    for (const dir of [-1, 1]) {
      ctx.save();
      const rx = dir === -1 ? 0 : STAGE_CANVAS_W;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(rx, 20);
      ctx.lineTo(rx - dir * 72, 20);
      ctx.quadraticCurveTo(rx - dir * 56, 135, rx - dir * 18, 220);
      ctx.lineTo(rx, 220);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawWindow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    const r = w / 2;
    ctx.save();
    // Bóng đổ hốc cửa sổ
    ctx.fillStyle = 'rgba(217, 119, 6, 0.14)';
    ctx.beginPath();
    ctx.arc(x + r, y + r + 4, r + 5, Math.PI, 0);
    ctx.lineTo(x + w + 5, y + h + 5);
    ctx.lineTo(x - 5, y + h + 5);
    ctx.closePath();
    ctx.fill();

    // Khung vòm trời xanh nhạt
    ctx.beginPath();
    ctx.arc(x + r, y + r, r, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();

    const skyGrad = ctx.createLinearGradient(x, y, x, y + h);
    skyGrad.addColorStop(0, '#38BDF8');
    skyGrad.addColorStop(0.55, '#BAE6FD');
    skyGrad.addColorStop(1, '#F0F9FF');
    ctx.fillStyle = skyGrad;
    ctx.fill();
    ctx.save();
    ctx.clip();

    // Ông mặt trời nhỏ rạng rỡ ở cửa sổ trái
    if (x < 300) {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(x + 42, y + 54, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Đám mây trắng bồng bềnh trôi chậm
    const cOffset = ((this.cloudOffset * 0.35 + x) % (w + 90)) - 45;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(x + cOffset, y + 96, 22, 0, Math.PI * 2);
    ctx.arc(x + cOffset + 18, y + 89, 26, 0, Math.PI * 2);
    ctx.arc(x + cOffset + 40, y + 97, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x + w - cOffset * 0.6, y + 162, 18, 0, Math.PI * 2);
    ctx.arc(x + w - cOffset * 0.6 + 16, y + 157, 22, 0, Math.PI * 2);
    ctx.fill();

    // Chim én bay lướt nhẹ
    const birdX = x + ((this.animTime * 18 + x) % (w + 30)) - 15;
    const birdY = y + 74 + Math.sin(this.animTime * 5) * 4;
    ctx.strokeStyle = '#0369A1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(birdX - 7, birdY + 2);
    ctx.quadraticCurveTo(birdX - 3, birdY - 4, birdX, birdY + 1);
    ctx.quadraticCurveTo(birdX + 3, birdY - 4, birdX + 7, birdY + 2);
    ctx.stroke();

    ctx.restore();

    // Viền vòm cửa sổ gỗ vàng kem & nan trắng
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#FFFDF7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h * 0.5);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.stroke();

    // Bậu cửa sổ dưới
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, x - 8, y + h - 4, w + 16, 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawJudgeBench(ctx: CanvasRenderingContext2D): void {
    if (this.courtBgStatus === 'loaded' && this.courtBgImage) {
      // Thẩm phán MC & bục gỗ đã có trong ảnh 3D, chỉ vẽ hiệu ứng gõ búa & bong bóng thoại động
      if (this.gavelStrikeTimer > 0) {
        ctx.save();
        const pulse = Math.sin(this.animTime * 26) * 0.5 + 0.5;
        ctx.fillStyle = `rgba(250, 204, 21, ${0.28 + pulse * 0.25})`;
        ctx.beginPath();
        ctx.arc(495, 272, 26 + pulse * 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#B45309';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 4;
        ctx.font = '900 20px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText('🔨 CỘP!!', 536, 250);
        ctx.fillText('🔨 CỘP!!', 536, 250);
        ctx.restore();
      }

      if (this.judgeSpeechTimer > 0 && this.judgeSpeechBubble) {
        this.drawSpeechBubble(ctx, 252, 204, this.judgeSpeechBubble, '#FFFFFF', '#F59E0B', '#0F172A');
      }
      return;
    }

    const cx = 432;
    const bounce = this.gavelStrikeTimer > 0 ? Math.sin(this.animTime * 22) * 3.5 : Math.sin(this.animTime * 2.4) * 1.5;

    // Nhân vật Thẩm Phán MC chibi ngồi sau bục
    ctx.save();
    ctx.translate(cx, 134 + bounce);

    // Tóc giả thẩm phán trắng xoăn 2 tầng
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.5;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(dir * (27 + (i % 2) * 3), -10 + i * 10, 12.5 - i * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Áo choàng thẩm phán xanh hoàng gia viền vàng + khăn cổ trắng xếp nếp
    const robeGrad = ctx.createLinearGradient(0, 10, 0, 64);
    robeGrad.addColorStop(0, '#2563EB');
    robeGrad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = '#1E40AF';
    ctx.lineWidth = 2;
    this.roundRect(ctx, -42, 12, 84, 52, 18);
    ctx.fill();
    ctx.stroke();

    // Dải lụa vàng trước áo
    ctx.fillStyle = '#FACC15';
    this.roundRect(ctx, -20, 12, 7, 46, 3);
    ctx.fill();
    this.roundRect(ctx, 13, 12, 7, 46, 3);
    ctx.fill();

    // Cổ áo trắng
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-14, 14);
    ctx.lineTo(0, 36);
    ctx.lineTo(14, 14);
    ctx.closePath();
    ctx.fill();

    // Đầu chibi má hồng
    ctx.fillStyle = '#FFE4C4';
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -10, 29, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mái tóc trắng xoăn bồng trên đỉnh đầu
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(-13, -34, 13, 0, Math.PI * 2);
    ctx.arc(13, -34, 13, 0, Math.PI * 2);
    ctx.arc(0, -39, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lông mày biểu cảm
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    if (this.gavelStrikeTimer > 0) {
      ctx.moveTo(-15, -21);
      ctx.lineTo(-5, -18);
      ctx.moveTo(15, -21);
      ctx.lineTo(5, -18);
    } else {
      ctx.moveTo(-15, -19);
      ctx.lineTo(-5, -20);
      ctx.moveTo(5, -20);
      ctx.lineTo(15, -19);
    }
    ctx.stroke();

    // Kính gọng vàng tròn sáng
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-9.5, -11, 7, 0, Math.PI * 2);
    ctx.arc(9.5, -11, 7, 0, Math.PI * 2);
    ctx.moveTo(-2.5, -11);
    ctx.lineTo(2.5, -11);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-9.5, -11, 2.7, 0, Math.PI * 2);
    ctx.arc(9.5, -11, 2.7, 0, Math.PI * 2);
    ctx.fill();
    // Điểm sáng mắt
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-10.5, -12, 1, 0, Math.PI * 2);
    ctx.arc(8.5, -12, 1, 0, Math.PI * 2);
    ctx.fill();

    // Má hồng dễ thương
    ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
    ctx.beginPath();
    ctx.ellipse(-18, -2, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(18, -2, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Miệng biểu cảm khi đọc
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    if (this.judgeSpeechTimer > 0 || this.gavelStrikeTimer > 0) {
      ctx.ellipse(0, 4, 6.5, 5, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(0, 2, 5.5, 0, Math.PI);
    }
    ctx.fill();

    // Búa thẩm phán vung đập có cung chuyển động
    const gavelAngle =
      this.gavelStrikeTimer > 0 ? Math.sin(this.gavelStrikeTimer * 18) * 0.85 - 0.15 : -0.45 + Math.sin(this.animTime * 2.4) * 0.08;
    if (this.gavelStrikeTimer > 0) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(44, 24, 48, -1.4, -0.1);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(46, 22);
    ctx.rotate(gavelAngle);
    ctx.fillStyle = '#92400E';
    this.roundRect(ctx, -4.5, -38, 9, 44, 4);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.2;
    this.roundRect(ctx, -20, -52, 40, 19, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(-16, -48, 32, 4);
    ctx.restore();
    ctx.restore();

    // Bục gỗ thẩm phán 2 tầng hoành tráng
    ctx.save();
    // Bóng đổ bục
    ctx.fillStyle = 'rgba(146, 64, 14, 0.18)';
    this.roundRect(ctx, cx - 178, 174, 356, 98, 18);
    ctx.fill();

    // Tầng dưới rộng
    const benchGrad = ctx.createLinearGradient(cx - 170, 168, cx + 170, 265);
    benchGrad.addColorStop(0, '#F59E0B');
    benchGrad.addColorStop(0.5, '#D97706');
    benchGrad.addColorStop(1, '#B45309');
    ctx.fillStyle = benchGrad;
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 3;
    this.roundRect(ctx, cx - 170, 170, 340, 88, 18);
    ctx.fill();
    ctx.stroke();

    // Khung chạm khắc trang trí hai bên bục
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 2;
    this.roundRect(ctx, cx - 156, 186, 48, 56, 8);
    ctx.stroke();
    this.roundRect(ctx, cx + 108, 186, 48, 56, 8);
    ctx.stroke();

    // Mặt bàn gỗ vàng sáng trên cùng
    ctx.fillStyle = '#FCD34D';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 2.8;
    this.roundRect(ctx, cx - 182, 156, 364, 20, 10);
    ctx.fill();
    ctx.stroke();

    // Đế gỗ gõ búa + micro nhỏ + chồng sách luật trên bàn Thẩm Phán
    ctx.fillStyle = '#92400E';
    this.roundRect(ctx, cx + 68, 148, 36, 9, 4);
    ctx.fill();

    // Chồng sách luật bên trái mặt bàn
    ctx.fillStyle = '#0284C7';
    this.roundRect(ctx, cx - 150, 144, 44, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    this.roundRect(ctx, cx - 144, 134, 36, 10, 3);
    ctx.fill();

    // Micro phát ngôn nhỏ
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 64, 156);
    ctx.quadraticCurveTo(cx - 60, 136, cx - 48, 136);
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(cx - 46, 136, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Tấm bảng đồng THẨM PHÁN MC ở giữa bục
    ctx.fillStyle = '#FFFDF7';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    this.roundRect(ctx, cx - 96, 190, 192, 46, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#78350F';
    ctx.font = '900 15.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚖️ THẨM PHÁN MC', cx, 213);
    ctx.restore();

    // Bong bóng lời thoại Thẩm Phán
    if (this.judgeSpeechTimer > 0 && this.judgeSpeechBubble) {
      this.drawSpeechBubble(ctx, cx + 160, 88, this.judgeSpeechBubble, '#FFFFFF', '#F59E0B', '#0F172A');
    }
  }

  private getScaleGeometry(has3dBg: boolean) {
    const cx = has3dBg ? 416 : 432;
    const pivotY = has3dBg ? 438 : 324;
    const armHalf = has3dBg ? 122 : 160;
    const armDroop = has3dBg ? 8 : 0;
    const panDrop = has3dBg ? 128 : 122;

    const cosA = Math.cos(this.scaleAngle);
    const sinA = Math.sin(this.scaleAngle);
    const lx = cx + -armHalf * cosA - armDroop * sinA;
    const ly = pivotY + -armHalf * sinA + armDroop * cosA;
    const rx = cx + armHalf * cosA - armDroop * sinA;
    const ry = pivotY + armHalf * sinA + armDroop * cosA;
    return {
      cx,
      pivotY,
      armHalf,
      armDroop,
      panDrop,
      lx,
      ly,
      rx,
      ry,
      leftPanY: ly + panDrop,
      rightPanY: ry + panDrop,
    };
  }

  private drawJusticeScale(ctx: CanvasRenderingContext2D): void {
    const has3dBg = this.courtBgStatus === 'loaded' && Boolean(this.courtBgImage);
    const { cx, pivotY, armHalf, armDroop, panDrop, lx, ly, rx, ry } = this.getScaleGeometry(has3dBg);

    ctx.save();
    const goldGrad = ctx.createLinearGradient(cx - 46, pivotY, cx + 46, pivotY + 240);
    goldGrad.addColorStop(0, '#FEF08A');
    goldGrad.addColorStop(0.45, '#F59E0B');
    goldGrad.addColorStop(1, '#B45309');

    if (!has3dBg) {
      // Bóng đổ dưới chân trụ cân
      ctx.fillStyle = 'rgba(180, 83, 9, 0.16)';
      ctx.beginPath();
      ctx.ellipse(cx, pivotY + 236, 78, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Chân đế 2 tầng chạm khắc
      ctx.fillStyle = goldGrad;
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2.8;
      this.roundRect(ctx, cx - 68, pivotY + 214, 136, 22, 11);
      ctx.fill();
      ctx.stroke();

      this.roundRect(ctx, cx - 44, pivotY + 196, 88, 22, 9);
      ctx.fill();
      ctx.stroke();

      // Trụ đứng có vòng cổ trang trí
      this.roundRect(ctx, cx - 10, pivotY - 14, 20, 214, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FEF08A';
      this.roundRect(ctx, cx - 15, pivotY + 94, 30, 12, 6);
      ctx.fill();
      ctx.stroke();

      // Vương miện công lý trên đỉnh trụ
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.arc(cx, pivotY - 24, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(cx - 4, pivotY - 28, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Đòn cân cong kiểu 3D xoay mượt theo vật lý lò xo
    ctx.save();
    ctx.translate(cx, pivotY);
    ctx.rotate(this.scaleAngle);

    const beamGrad = ctx.createLinearGradient(0, -14, 0, 24);
    beamGrad.addColorStop(0, '#FEF9C3');
    beamGrad.addColorStop(0.35, '#FACC15');
    beamGrad.addColorStop(0.75, '#F59E0B');
    beamGrad.addColorStop(1, '#B45309');

    ctx.fillStyle = beamGrad;
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-armHalf, armDroop - 5);
    ctx.bezierCurveTo(-armHalf * 0.55, 22, -armHalf * 0.42, -14, 0, -6);
    ctx.bezierCurveTo(armHalf * 0.42, -14, armHalf * 0.55, 22, armHalf, armDroop - 5);
    ctx.lineTo(armHalf, armDroop + 7);
    ctx.bezierCurveTo(armHalf * 0.55, 34, armHalf * 0.42, -2, 0, 8);
    ctx.bezierCurveTo(-armHalf * 0.42, -2, -armHalf * 0.55, 34, -armHalf, armDroop + 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Đường sáng bóng trên mặt trên đòn cân
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-armHalf + 12, armDroop);
    ctx.bezierCurveTo(-armHalf * 0.55, 25, -armHalf * 0.42, -10, 0, -2);
    ctx.bezierCurveTo(armHalf * 0.42, -10, armHalf * 0.55, 25, armHalf - 12, armDroop);
    ctx.stroke();

    // 2 quả cầu đầu mút treo đĩa cân
    for (const endX of [-armHalf, armHalf]) {
      const ballG = ctx.createRadialGradient(endX - 3, armDroop - 4, 2, endX, armDroop, 12);
      ballG.addColorStop(0, '#FEF9C3');
      ballG.addColorStop(0.55, '#FACC15');
      ballG.addColorStop(1, '#B45309');
      ctx.fillStyle = ballG;
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(endX, armDroop, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Khớp trụ tròn 3D ở tâm cân
    const hubGrad = ctx.createRadialGradient(cx - 4, pivotY - 4, 2, cx, pivotY, 15);
    hubGrad.addColorStop(0, '#FEF9C3');
    hubGrad.addColorStop(0.55, '#FACC15');
    hubGrad.addColorStop(1, '#B45309');
    ctx.fillStyle = hubGrad;
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, pivotY, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Đĩa cân Trái (Vô Tội) & Đĩa cân Phải (Có Tội)
    const leadingSide: CourtSide | null =
      this.innocentScore > this.guiltyScore ? 'innocent' : this.guiltyScore > this.innocentScore ? 'guilty' : null;
    this.drawScalePan(ctx, lx, ly, 'innocent', this.innocentScore, leadingSide === 'innocent', panDrop);
    this.drawScalePan(ctx, rx, ry, 'guilty', this.guiltyScore, leadingSide === 'guilty', panDrop);

    ctx.restore();
  }

  private drawScalePan(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    anchorY: number,
    side: CourtSide,
    score: number,
    isLeading: boolean,
    panDrop: number,
  ): void {
    const panY = anchorY + panDrop;
    const isInnocent = side === 'innocent';

    // Hào quang phát sáng nhẹ nếu phe này đang dẫn điểm
    if (isLeading) {
      ctx.save();
      ctx.fillStyle = isInnocent ? 'rgba(56, 189, 248, 0.28)' : 'rgba(249, 115, 22, 0.28)';
      ctx.beginPath();
      ctx.ellipse(anchorX, panY - 6, 72, 50, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Dây treo 3D hai nhánh vàng ánh kim
    for (const dx of [-46, 46]) {
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY + 6);
      ctx.lineTo(anchorX + dx, panY + 4);
      ctx.stroke();

      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY + 6);
      ctx.lineTo(anchorX + dx, panY + 4);
      ctx.stroke();
    }

    if (isInnocent) {
      // Vòng hào quang thiên thần phát sáng trên đĩa trái
      ctx.save();
      ctx.shadowColor = '#FEF08A';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(anchorX, panY - 46, 36, 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    } else {
      // Ngọn lửa bùng cháy 3D phía sau đĩa Ác Quỷ
      ctx.save();
      for (let i = -2; i <= 2; i++) {
        const fx = anchorX + i * 16;
        const flicker = Math.sin(this.animTime * 9 + i * 1.4) * 5;
        const fh = 36 + (2 - Math.abs(i)) * 9 + flicker;
        const fGrad = ctx.createLinearGradient(fx, panY + 4, fx, panY - fh);
        fGrad.addColorStop(0, '#EA580C');
        fGrad.addColorStop(0.6, '#F97316');
        fGrad.addColorStop(1, '#FDE047');
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.moveTo(fx - 13, panY + 4);
        ctx.quadraticCurveTo(fx - 8, panY - fh * 0.55, fx + Math.sin(this.animTime * 6 + i) * 3, panY - fh);
        ctx.quadraticCurveTo(fx + 10, panY - fh * 0.55, fx + 13, panY + 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Lòng chảo đĩa cân 3D
    const bowlGrad = ctx.createLinearGradient(anchorX - 54, panY, anchorX + 54, panY + 34);
    if (isInnocent) {
      bowlGrad.addColorStop(0, '#E0F2FE');
      bowlGrad.addColorStop(1, '#7DD3FC');
    } else {
      bowlGrad.addColorStop(0, '#FFEDD5');
      bowlGrad.addColorStop(1, '#FB923C');
    }
    ctx.fillStyle = bowlGrad;
    ctx.strokeStyle = isInnocent ? '#0284C7' : '#C2410C';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(anchorX - 56, panY + 2);
    ctx.lineTo(anchorX + 56, panY + 2);
    ctx.quadraticCurveTo(anchorX + 46, panY + 33, anchorX, panY + 33);
    ctx.quadraticCurveTo(anchorX - 46, panY + 33, anchorX - 56, panY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Nhãn điểm nổi bật hình viên thuốc 3D
    const pillGrad = ctx.createLinearGradient(anchorX, panY - 36, anchorX, panY);
    if (isInnocent) {
      pillGrad.addColorStop(0, '#38BDF8');
      pillGrad.addColorStop(1, '#0284C7');
    } else {
      pillGrad.addColorStop(0, '#FB923C');
      pillGrad.addColorStop(1, '#DC2626');
    }
    ctx.fillStyle = pillGrad;
    this.roundRect(ctx, anchorX - 45, panY - 36, 90, 35, 17);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 17px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${isInnocent ? '😇' : '😈'} ${score}`, anchorX, panY - 18);

    ctx.fillStyle = isInnocent ? '#0369A1' : '#7C2D12';
    ctx.font = '900 13px "Be Vietnam Pro", sans-serif';
    ctx.fillText(isInnocent ? 'VÔ TỘI' : 'CÓ TỘI', anchorX, panY + 17);
  }

  private drawJuryGallery(ctx: CanvasRenderingContext2D, side: CourtSide): void {
    const isInnocent = side === 'innocent';
    const has3dBg = this.courtBgStatus === 'loaded' && Boolean(this.courtBgImage);
    const list = [...this.votes.values()].filter((v) => v.side === side);
    const maxVisible = 18;
    const visible = list.slice(0, maxVisible);

    if (has3dBg) {
      const innerX = isInnocent ? 59 : 609;
      const innerW = 178;
      const shelfYs = [528, 591, 654, 717, 780, 843];

      ctx.save();
      if (visible.length > 0) {
        // Phủ nền kín trùng tông khán đài 3D để che chữ gợi ý phía sau khi có người tham gia
        const panelGrad = ctx.createLinearGradient(innerX, 464, innerX, 870);
        if (isInnocent) {
          panelGrad.addColorStop(0, '#E1F5FE');
          panelGrad.addColorStop(1, '#BAE6FD');
        } else {
          panelGrad.addColorStop(0, '#FFE8D2');
          panelGrad.addColorStop(1, '#FFD2AA');
        }
        ctx.fillStyle = panelGrad;
        this.roundRect(ctx, innerX, 464, innerW, 404, 12);
        ctx.fill();

        // Vẽ lại 6 thanh kệ nằm ngay dưới mỗi hàng tên bồi thẩm viên
        for (const sy of shelfYs) {
          ctx.fillStyle = isInnocent ? '#7DD3FC' : '#FB923C';
          this.roundRect(ctx, innerX + 8, sy, innerW - 16, 7, 3.5);
          ctx.fill();
          ctx.fillStyle = isInnocent ? '#BAE6FD' : '#FDBA74';
          this.roundRect(ctx, innerX + 8, sy, innerW - 16, 3.5, 2);
          ctx.fill();
        }

        visible.forEach((juror, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const jx = (isInnocent ? 89 : 639) + col * 59;
          const jy = 493 + row * 63;
          const hop = Math.abs(Math.sin(this.animTime * 4.4 + idx * 0.75)) * 3.5;
          this.drawJurorAvatar(ctx, jx, jy - hop, juror, idx, true);
        });

        if (list.length > maxVisible) {
          ctx.fillStyle = isInnocent ? '#0369A1' : '#9A3412';
          ctx.font = '800 11px "Be Vietnam Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`+${list.length - maxVisible} bồi thẩm viên khác`, innerX + innerW / 2, 860);
        }
      }

      // Hiệu ứng đóng băng 5 giây tinh thể pha lê khớp viền khán đài 3D
      if (this.frozenSide === side && this.freezeTimeLeft > 0) {
        const fx = isInnocent ? 55 : 605;
        const fy = 460;
        const fw = 186;
        const fh = 414;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.56)';
        ctx.strokeStyle = '#06B6D4';
        ctx.lineWidth = 4;
        this.roundRect(ctx, fx, fy, fw, fh, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(fx + 14 + i * 42, fy + fh);
          ctx.lineTo(fx + 28 + i * 42, fy + fh - 28 - (i % 2) * 12);
          ctx.lineTo(fx + 42 + i * 42, fy + fh);
          ctx.closePath();
          ctx.fill();
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#0891B2';
        ctx.lineWidth = 3;
        this.roundRect(ctx, fx + 12, fy + fh / 2 - 24, fw - 24, 48, 14);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0E7490';
        ctx.font = '900 13.5px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`❄️ ĐÓNG BĂNG ${this.freezeTimeLeft.toFixed(1)}s`, fx + fw / 2, fy + fh / 2);
      }

      ctx.restore();
      return;
    }

    const x = isInnocent ? 16 : 636;
    const y = 310;
    const w = 212;
    const h = 540;

    ctx.save();
    // Bóng đổ khán đài
    ctx.fillStyle = isInnocent ? 'rgba(14, 165, 233, 0.12)' : 'rgba(249, 115, 22, 0.12)';
    this.roundRect(ctx, x + 4, y + 6, w, h, 24);
    ctx.fill();

    // Khung khán đài tông sáng
    ctx.fillStyle = isInnocent ? 'rgba(240, 249, 255, 0.96)' : 'rgba(255, 247, 237, 0.96)';
    ctx.strokeStyle = isInnocent ? '#38BDF8' : '#FB923C';
    ctx.lineWidth = 3.2;
    this.roundRect(ctx, x, y, w, h, 22);
    ctx.fill();
    ctx.stroke();

    // Băng rôn tiêu đề phe có gradient
    const headerGrad = ctx.createLinearGradient(x, y, x + w, y + 48);
    if (isInnocent) {
      headerGrad.addColorStop(0, '#0EA5E9');
      headerGrad.addColorStop(1, '#0284C7');
    } else {
      headerGrad.addColorStop(0, '#FB923C');
      headerGrad.addColorStop(1, '#EA580C');
    }
    ctx.fillStyle = headerGrad;
    this.roundRect(ctx, x + 8, y + 8, w - 16, 44, 14);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 14.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isInnocent ? '😇 THIÊN THẦN (1)' : '😈 ÁC QUỶ (2)', x + w / 2, y + 30);

    // Các bậc gỗ ghế ngồi nhà hát có tay vịn sáng
    for (let row = 0; row < 6; row++) {
      const benchY = y + 118 + row * 78;
      ctx.fillStyle = isInnocent ? '#BAE6FD' : '#FED7AA';
      this.roundRect(ctx, x + 12, benchY, w - 24, 12, 6);
      ctx.fill();
      ctx.fillStyle = isInnocent ? '#7DD3FC' : '#FDBA74';
      this.roundRect(ctx, x + 12, benchY + 8, w - 24, 4, 2);
      ctx.fill();
    }

    // Vẽ avatar người chơi đã bỏ phiếu phe này
    if (visible.length === 0) {
      ctx.fillStyle = isInnocent ? '#0369A1' : '#C2410C';
      ctx.globalAlpha = 0.7;
      ctx.font = '700 13.5px "Be Vietnam Pro", sans-serif';
      ctx.fillText(isInnocent ? 'Gõ 1 hoặc votoi' : 'Gõ 2 hoặc cotoi', x + w / 2, y + 265);
      ctx.fillText('để vào khán đài!', x + w / 2, y + 286);
      ctx.globalAlpha = 1;
    } else {
      visible.forEach((juror, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const jx = x + 38 + col * 68;
        const jy = y + 96 + row * 78;
        const hop = Math.abs(Math.sin(this.animTime * 4.4 + idx * 0.75)) * 5.5;
        this.drawJurorAvatar(ctx, jx, jy - hop, juror, idx, false);
      });
      if (list.length > maxVisible) {
        ctx.fillStyle = isInnocent ? '#0369A1' : '#C2410C';
        ctx.font = '800 12px "Be Vietnam Pro", sans-serif';
        ctx.fillText(`+${list.length - maxVisible} bồi thẩm viên khác`, x + w / 2, y + h - 14);
      }
    }

    // Hiệu ứng đóng băng 5 giây tinh thể pha lê
    if (this.frozenSide === side && this.freezeTimeLeft > 0) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.5)';
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 4;
      this.roundRect(ctx, x, y, w, h, 22);
      ctx.fill();
      ctx.stroke();

      // Gai tinh thể băng góc
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x + 20 + i * 48, y + h);
        ctx.lineTo(x + 36 + i * 48, y + h - 32 - (i % 2) * 14);
        ctx.lineTo(x + 52 + i * 48, y + h);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0891B2';
      ctx.lineWidth = 3;
      this.roundRect(ctx, x + 14, y + h / 2 - 26, w - 28, 52, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0E7490';
      ctx.font = '900 14.5px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`❄️ ĐÓNG BĂNG ${this.freezeTimeLeft.toFixed(1)}s`, x + w / 2, y + h / 2);
    }

    ctx.restore();
  }

  private drawJurorAvatar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    juror: JurorVote,
    idx: number,
    compact = false,
  ): void {
    const isInnocent = juror.side === 'innocent';
    const r = compact ? 13.5 : 17;
    ctx.save();

    // Thân áo chibi + 2 tay giơ bảng cổ vũ
    ctx.fillStyle = isInnocent ? '#0EA5E9' : '#F97316';
    this.roundRect(ctx, x - (compact ? 11 : 14), y + (compact ? 7 : 10), compact ? 22 : 28, compact ? 15 : 22, 8);
    ctx.fill();

    // Tay chibi lắc lư
    const wave = Math.sin(this.animTime * 6 + idx) * 2.2;
    ctx.strokeStyle = '#FFE4C4';
    ctx.lineWidth = compact ? 3.2 : 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - (compact ? 9 : 12), y + (compact ? 12 : 16));
    ctx.lineTo(x - (compact ? 14 : 19), y - 4 + wave);
    ctx.moveTo(x + (compact ? 9 : 12), y + (compact ? 12 : 16));
    ctx.lineTo(x + (compact ? 14 : 19), y - 4 - wave);
    ctx.stroke();

    // Avatar đầu tròn sắc nét
    this.drawAvatarCircle(ctx, x, y, r, juror.name, juror.avatar, isInnocent ? '#0284C7' : '#EA580C', 2.2);

    // Bảng cầm tay "VÔ TỘI" / "CÓ TỘI" lắc nhẹ
    ctx.save();
    ctx.translate(x, y - (compact ? 20 : 25) + wave * 0.4);
    ctx.rotate(wave * 0.03);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = isInnocent ? '#0EA5E9' : '#F97316';
    ctx.lineWidth = 1.6;
    const signW = compact ? 42 : 50;
    const signH = compact ? 12 : 15;
    this.roundRect(ctx, -signW / 2, -signH / 2, signW, signH, 4.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isInnocent ? '#0369A1' : '#C2410C';
    ctx.font = compact ? '900 7.5px "Be Vietnam Pro", sans-serif' : '900 8.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isInnocent ? 'VÔ TỘI' : 'CÓ TỘI', 0, 0);
    ctx.restore();

    // Tên người xem gọn rõ (viền trắng nhẹ để nổi trên kệ)
    ctx.font = compact ? '800 9.5px "Be Vietnam Pro", sans-serif' : '800 10.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxLen = compact ? 8 : 9;
    const shortName = juror.name.length > maxLen ? `${juror.name.slice(0, maxLen - 1)}…` : juror.name;
    const labelY = y + (compact ? 29 : 41);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeText(shortName, x, labelY);
    ctx.fillStyle = '#0F172A';
    ctx.fillText(shortName, x, labelY);

    ctx.restore();
  }

  private drawActiveGiftCharacters(ctx: CanvasRenderingContext2D): void {
    const has3dBg = this.courtBgStatus === 'loaded' && Boolean(this.courtBgImage);
    const scaleGeom = this.getScaleGeometry(has3dBg);
    const charScale = has3dBg ? 0.8 : 1;
    const queuedBubbles: Array<{ x: number; y: number; text: string }> = [];

    for (const skill of this.activeSkills) {
      const progress = 1 - skill.ttl / skill.maxTtl;
      const isLeft = skill.side === 'innocent';

      if (skill.skillId === 'lawyer') {
        const charX = has3dBg ? (isLeft ? 286 : 558) : isLeft ? 286 : 578;
        const charY = has3dBg ? 816 : 510;
        const jump = Math.abs(Math.sin(this.animTime * 9)) * (has3dBg ? 8 : 14);
        const fy = charY - jump;
        this.drawChibiSpecial(ctx, charX, fy, {
          suitColor: '#2563EB',
          skinColor: '#FFE4C4',
          hat: 'none',
          prop: 'briefcase',
          label: 'Luật Sư Gà Mờ',
          bubble: '⚖️ Phản đối! Vô tội!',
          scale: charScale,
          deferBubble: true,
        });
        queuedBubbles.push({ x: charX, y: fy - Math.round(52 * charScale), text: '⚖️ Phản đối! Vô tội!' });
      } else if (skill.skillId === 'bribe') {
        const fall = Math.min(1, progress * 3.4);
        const bounce = fall >= 1 ? Math.abs(Math.sin(this.animTime * 9)) * 4 : 0;
        const targetPanY = (isLeft ? scaleGeom.leftPanY : scaleGeom.rightPanY) - 10;
        const startY = targetPanY - 120;
        const donutY = startY + fall * 120 - bounce;
        const donutX = isLeft ? scaleGeom.lx : scaleGeom.rx;
        ctx.save();
        ctx.translate(donutX, donutY);
        if (has3dBg) ctx.scale(0.88, 0.88);
        // Bánh vòng khổng lồ phủ kem dâu & cốm 7 sắc đặt vừa lên đĩa cân đang nghiêng
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F472B6';
        ctx.beginPath();
        ctx.arc(0, -3, 31, 0, Math.PI * 2);
        ctx.fill();
        const sprinkleColors = ['#FEF08A', '#38BDF8', '#FFFFFF', '#34D399', '#A78BFA'];
        for (let i = 0; i < 8; i++) {
          const ang = (Math.PI * 2 * i) / 8;
          ctx.fillStyle = sprinkleColors[i % sprinkleColors.length];
          ctx.fillRect(Math.cos(ang) * 20 - 3, Math.sin(ang) * 20 - 4, 6, 3);
        }
        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (skill.skillId === 'witness') {
        const charX = has3dBg ? (isLeft ? 302 : 542) : isLeft ? 286 : 578;
        const charY = has3dBg ? 660 : 510;
        const bounce = Math.sin(this.animTime * 7) * 4;
        const fy = charY - bounce;
        // Tia băng pha lê phóng sang khán đài phe đối diện
        const targetX = isLeft ? (has3dBg ? 698 : 740) : has3dBg ? 148 : 120;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 7;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(charX, fy - 6);
        ctx.lineTo(targetX, 640);
        ctx.stroke();
        ctx.restore();

        this.drawChibiSpecial(ctx, charX, fy, {
          suitColor: '#334155',
          skinColor: '#FFE4C4',
          hat: 'cap',
          prop: 'glasses',
          label: 'Nhân Chứng Bí Ẩn',
          bubble: '🕶️ Đóng băng 5s!',
          scale: charScale,
          deferBubble: true,
        });
        queuedBubbles.push({ x: charX, y: fy - Math.round(52 * charScale), text: '🕶️ Đóng băng 5s!' });
      } else if (skill.skillId === 'baogong') {
        const slam = Math.sin(this.animTime * 10) * 5;
        const bx = has3dBg ? 422 : 432;
        const by = has3dBg ? 632 : 505;
        const fy = by + 6 - Math.abs(slam);
        ctx.save();
        ctx.translate(bx, by);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, (has3dBg ? 78 : 94) + Math.sin(this.animTime * 8) * 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        this.drawChibiSpecial(ctx, bx, fy, {
          suitColor: '#991B1B',
          skinColor: '#A16207',
          hat: 'baogong',
          prop: 'dragon',
          label: 'Bao Thanh Thiên',
          bubble: '🌙 KHAI BÚA RỒNG!',
          scale: has3dBg ? 0.84 : 1,
          deferBubble: true,
        });
        queuedBubbles.push({ x: bx, y: fy - Math.round(52 * (has3dBg ? 0.84 : 1)), text: '🌙 KHAI BÚA RỒNG!' });
      }
    }

    for (const b of queuedBubbles) {
      this.drawSpeechBubble(ctx, b.x, b.y, b.text, '#FFFFFF', '#F59E0B', '#0F172A');
    }
  }

  private drawChibiSpecial(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    opts: {
      suitColor: string;
      skinColor: string;
      hat: 'none' | 'cap' | 'baogong';
      prop: 'briefcase' | 'glasses' | 'dragon';
      label: string;
      bubble: string;
      scale?: number;
      deferBubble?: boolean;
    },
  ): void {
    const sc = opts.scale ?? 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);

    // Thân áo
    ctx.fillStyle = opts.suitColor;
    this.roundRect(ctx, -26, 16, 52, 42, 15);
    ctx.fill();

    // Cà vạt / huy hiệu rồng
    if (opts.prop === 'briefcase') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.moveTo(-4, 18);
      ctx.lineTo(4, 18);
      ctx.lineTo(0, 38);
      ctx.closePath();
      ctx.fill();
      // Cặp táp luật sư
      ctx.fillStyle = '#92400E';
      this.roundRect(ctx, 20, 28, 22, 16, 4);
      ctx.fill();
    } else if (opts.hat === 'baogong') {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, 34, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    // Đầu
    ctx.fillStyle = opts.skinColor;
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -6, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mắt / kính đen phản quang
    if (opts.prop === 'glasses') {
      ctx.fillStyle = '#0F172A';
      this.roundRect(ctx, -19, -14, 16, 11, 3);
      ctx.fill();
      this.roundRect(ctx, 3, -14, 16, 11, 3);
      ctx.fill();
      ctx.fillRect(-3, -10, 6, 3);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-16, -11);
      ctx.lineTo(-10, -5);
      ctx.moveTo(6, -11);
      ctx.lineTo(12, -5);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-8, -7, 3, 0, Math.PI * 2);
      ctx.arc(8, -7, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vầng trăng khuyết trên trán Bao Công + mũ cánh chuồn + Corgi cổ vũ
    if (opts.hat === 'baogong') {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, -19, 6.5, 0.25 * Math.PI, 1.75 * Math.PI);
      ctx.fill();

      ctx.fillStyle = '#1E293B';
      this.roundRect(ctx, -22, -37, 44, 14, 6);
      ctx.fill();
      this.roundRect(ctx, -46, -32, 24, 5, 2);
      ctx.fill();
      this.roundRect(ctx, 22, -32, 24, 5, 2);
      ctx.fill();

      // Chú Corgi đáng yêu vẫy đuôi bên cạnh
      ctx.save();
      ctx.translate(48, 38 + Math.sin(this.animTime * 12) * 3);
      ctx.fillStyle = '#F59E0B';
      this.roundRect(ctx, -15, -8, 30, 22, 9);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(0, -11, 13, 0, Math.PI * 2);
      ctx.fill();
      // Tai Corgi
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.moveTo(-10, -20);
      ctx.lineTo(-6, -30);
      ctx.lineTo(-1, -21);
      ctx.moveTo(10, -20);
      ctx.lineTo(6, -30);
      ctx.lineTo(1, -21);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-4.5, -12, 2.2, 0, Math.PI * 2);
      ctx.arc(4.5, -12, 2.2, 0, Math.PI * 2);
      ctx.arc(0, -8, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (opts.hat === 'cap') {
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.arc(0, -19, 23, Math.PI, 0);
      ctx.fill();
      this.roundRect(ctx, -4, -23, 30, 6, 3);
      ctx.fill();
    }

    // Nhãn tên nhân vật
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.2;
    this.roundRect(ctx, -62, 62, 124, 24, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 11.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, 0, 74);

    ctx.restore();
    if (!opts.deferBubble) {
      this.drawSpeechBubble(ctx, x, y - Math.round(52 * sc), opts.bubble, '#FFFFFF', '#F59E0B', '#0F172A');
    }
  }

  private drawDefendantArea(ctx: CanvasRenderingContext2D): void {
    const has3dBg = this.courtBgStatus === 'loaded' && Boolean(this.courtBgImage);
    const cx = has3dBg ? 422 : 432;
    const baseY = 824;

    ctx.save();
    if (!has3dBg) {
      // Bóng đổ bục bị cáo
      ctx.fillStyle = 'rgba(146, 64, 14, 0.2)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 122, 152, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bục gỗ 2 tầng sáng màu
      ctx.fillStyle = '#FCD34D';
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 3;
      this.roundRect(ctx, cx - 134, baseY + 64, 268, 56, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FEF3C7';
      this.roundRect(ctx, cx - 122, baseY + 70, 244, 42, 12);
      ctx.fill();

      // Lưng ghế Bị Cáo hoàng gia
      ctx.fillStyle = '#D97706';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 3;
      this.roundRect(ctx, cx - 64, baseY - 76, 128, 104, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFBEB';
      this.roundRect(ctx, cx - 48, baseY - 60, 96, 74, 14);
      ctx.fill();

      // Vành chắn gỗ phía trước + micro bị cáo
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, cx - 82, baseY + 46, 164, 20, 8);
      ctx.fill();
      ctx.stroke();
    }

    const verdictElapsed = this.phase === 'verdict' ? this.phaseDurations.verdict - this.timeLeft : 0;
    const isGuiltyLaunch = this.phase === 'verdict' && this.lastVerdict === 'guilty' && verdictElapsed > 2.2;
    const launchT = isGuiltyLaunch ? Math.min(1, (verdictElapsed - 2.2) / 1.5) : 0;

    // Lò xo bật tung dưới ghế khi Có Tội
    if (this.phase === 'verdict' && this.lastVerdict === 'guilty' && verdictElapsed > 1.9) {
      const springHeight = 22 + Math.sin(Math.min(1, (verdictElapsed - 1.9) * 3) * Math.PI) * 64;
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      for (let i = 0; i <= 7; i++) {
        const sy = baseY + 32 - (springHeight * i) / 7;
        const sx = cx + (i % 2 === 0 ? -26 : 26);
        if (i === 0) ctx.moveTo(cx, baseY + 32);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    if (!this.defendant) {
      if (has3dBg) {
        // Nhịp sáng vàng nhẹ quanh dấu ? trong ghế 3D (tâm chính xác 422, 812)
        const pulse = 0.25 + Math.sin(this.animTime * 4) * 0.14;
        ctx.strokeStyle = `rgba(254, 240, 138, ${pulse})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, 812, 42 + Math.sin(this.animTime * 3) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const bob = Math.sin(this.animTime * 4) * 5;
      ctx.fillStyle = '#FFFDF7';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(cx, baseY - 28 + bob, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#D97706';
      ctx.font = '900 34px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, baseY - 26 + bob);

      ctx.fillStyle = '#92400E';
      ctx.font = '900 16px "Be Vietnam Pro", sans-serif';
      ctx.fillText('Gõ "len" để lên ghế Bị Cáo!', cx, baseY + 91);
      ctx.restore();
      return;
    }

    // Luồng sáng thiên đường rọi từ trên xuống khi tuyên VÔ TỘI
    if (this.phase === 'verdict' && this.lastVerdict === 'innocent') {
      ctx.save();
      const beamGrad = ctx.createLinearGradient(cx, 240, cx, baseY + 50);
      beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.05)');
      beamGrad.addColorStop(0.6, 'rgba(254, 240, 138, 0.36)');
      beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 46, 240);
      ctx.lineTo(cx + 46, 240);
      ctx.lineTo(cx + 128, baseY + 50);
      ctx.lineTo(cx - 128, baseY + 50);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const trembleX = this.appealEffectTimer > 0 ? Math.sin(this.animTime * 36) * 4.5 : 0;
    const defX = cx + trembleX + launchT * 360;
    const defY = (has3dBg ? baseY : baseY - 24) - launchT * 540;
    const defRot = launchT * 6.5;

    ctx.save();
    ctx.translate(defX, defY);
    ctx.rotate(defRot);

    // Đôi cánh thiên thần 2 lớp lông vũ & hào quang nếu tuyên VÔ TỘI
    if (this.phase === 'verdict' && this.lastVerdict === 'innocent') {
      const flap = Math.sin(this.animTime * 11) * 0.16;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * 34, 4);
        ctx.rotate(dir * (0.18 + flap));
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(dir * 28, -4, 38, 17, dir * -0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(dir * 20, 10, 26, 12, dir * -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, -56, 32, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Thân áo chibi Bị Cáo ngồi gọn trong ghế
    ctx.fillStyle = this.phase === 'verdict' && this.lastVerdict === 'innocent' ? '#0EA5E9' : '#FB923C';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    this.roundRect(ctx, -26, 12, 52, 32, 14);
    ctx.fill();
    ctx.stroke();

    // Avatar lớn của Bị Cáo (tâm 422, 812 che khít dấu ?)
    this.drawAvatarCircle(ctx, 0, -12, 36, this.defendant.name, this.defendant.avatar, '#F59E0B', 4.2);

    // Hiệu ứng khóc lóc nếu đang kêu oan (`bao`)
    if (this.appealEffectTimer > 0) {
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.ellipse(-18, -2, 6, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(18, -2, 6, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mũi hề đỏ & lồng gỗ nếu tuyên CÓ TỘI
    if (this.phase === 'verdict' && this.lastVerdict === 'guilty') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, -6, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FCA5A5';
      ctx.beginPath();
      ctx.arc(-3, -9, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(146, 64, 14, 0.78)';
      ctx.lineWidth = 4.2;
      for (let bx = -36; bx <= 36; bx += 18) {
        ctx.beginPath();
        ctx.moveTo(bx, -52);
        ctx.lineTo(bx, 46);
        ctx.stroke();
      }
      ctx.strokeRect(-42, -52, 84, 98);
    }

    ctx.restore();

    // Búa đồ chơi khổng lồ lao tới gõ cái "BỐP!" khi CÓ TỘI
    if (this.phase === 'verdict' && this.lastVerdict === 'guilty' && verdictElapsed < 2.2) {
      const hitSwing = Math.min(1, verdictElapsed / 0.45);
      const hammerAngle = -1.25 + hitSwing * 1.4;
      ctx.save();
      ctx.translate(cx + 90, baseY - 26);
      ctx.rotate(hammerAngle);
      ctx.fillStyle = '#FACC15';
      this.roundRect(ctx, -6, -94, 12, 96, 5);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 3;
      this.roundRect(ctx, -40, -130, 80, 40, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (verdictElapsed > 0.35 && verdictElapsed < 1.8) {
        ctx.fillStyle = '#DC2626';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 5;
        ctx.font = '900 32px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText('💥 BỐP!!', cx - 70, baseY - 80);
        ctx.fillText('💥 BỐP!!', cx - 70, baseY - 80);
      }
    }

    if (this.appealEffectTimer > 0 && this.appealBubbleText) {
      this.drawSpeechBubble(ctx, cx, baseY - 84, this.appealBubbleText, '#FFFFFF', '#38BDF8', '#0369A1');
    }

    // Biển tên Bị Cáo phủ vừa khít nút vàng dưới đáy (248..589, 924..991)
    if (has3dBg) {
      const btnGrad = ctx.createLinearGradient(0, 924, 0, 991);
      if (this.phase === 'verdict' && this.lastVerdict === 'innocent') {
        btnGrad.addColorStop(0, '#38BDF8');
        btnGrad.addColorStop(1, '#0284C7');
      } else if (this.phase === 'verdict' && this.lastVerdict === 'guilty') {
        btnGrad.addColorStop(0, '#FB923C');
        btnGrad.addColorStop(1, '#DC2626');
      } else {
        btnGrad.addColorStop(0, '#FEF08A');
        btnGrad.addColorStop(0.45, '#FACC15');
        btnGrad.addColorStop(1, '#F59E0B');
      }
      ctx.fillStyle = btnGrad;
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 3.5;
      this.roundRect(ctx, 248, 924, 341, 67, 20);
      ctx.fill();
      ctx.stroke();

      const isVerdictText = this.phase === 'verdict';
      ctx.fillStyle = isVerdictText ? '#FFFFFF' : '#451A03';
      ctx.font = '900 18.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const dLabel = this.defendant.name.length > 18 ? `${this.defendant.name.slice(0, 17)}…` : this.defendant.name;
      const prefix = isVerdictText ? (this.lastVerdict === 'innocent' ? '😇 VÔ TỘI:' : '😈 CÓ TỘI:') : '🪑 BỊ CÁO:';
      ctx.fillText(`${prefix} ${dLabel}`, 418.5, 957.5);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2.8;
      this.roundRect(ctx, cx - 112, baseY + 75, 224, 34, 11);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '900 15.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const dLabel = this.defendant.name.length > 18 ? `${this.defendant.name.slice(0, 17)}…` : this.defendant.name;
      ctx.fillText(`BỊ CÁO: ${dLabel}`, cx, baseY + 92);
    }

    ctx.restore();
  }

  private drawFlyingJurors(ctx: CanvasRenderingContext2D): void {
    for (const f of this.flyingJurors) {
      const t = Math.min(1, f.progress);
      const ease = 1 - Math.pow(1 - t, 3);
      const arc = Math.sin(t * Math.PI) * 110;
      const x = f.startX + (f.targetX - f.startX) * ease;
      const y = f.startY + (f.targetY - f.startY) * ease - arc;
      const color = f.side === 'innocent' ? '#0EA5E9' : '#F97316';
      this.drawAvatarCircle(ctx, x, y, 20, f.name, f.avatar, color, 3);
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'wave') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'sweat') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 0.65, p.size, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.kind === 'confetti') {
          ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
        } else if (p.kind === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.6, p.size * 0.35, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const ft of this.floatingTexts) {
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(16 * ft.scale)}px "Be Vietnam Pro", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawStageToastBanner(ctx: CanvasRenderingContext2D): void {
    const has3dBg = this.courtBgStatus === 'loaded' && Boolean(this.courtBgImage);
    if (this.bannerTimer <= 0 || !this.recentBanner) return;
    if (has3dBg && this.recentBanner.startsWith('Chào mừng đến Phiên Tòa Hỗn Loạn')) return;

    const alpha = Math.min(1, this.bannerTimer);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (has3dBg) {
      ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.6;
      this.roundRect(ctx, 134, 15, 556, 38, 19);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#78350F';
      ctx.font = '800 13.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const text = this.recentBanner.length > 64 ? `${this.recentBanner.slice(0, 63)}…` : this.recentBanner;
      ctx.fillText(text, 412, 34);
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, 132, 14, 600, 42, 21);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 14px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const text = this.recentBanner.length > 68 ? `${this.recentBanner.slice(0, 67)}…` : this.recentBanner;
      ctx.fillText(text, 432, 35);
    }
    ctx.restore();
  }

  private drawSpeechBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bg: string,
    border: string,
    textColor: string,
  ): void {
    ctx.save();
    ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
    const padX = 14;
    const tw = Math.min(260, ctx.measureText(text).width + padX * 2);
    const bx = clamp(x - tw / 2, 16, STAGE_CANVAS_W - tw - 16);
    const by = Math.max(12, y - 18);

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, bx, by, tw, 34, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + tw / 2, by + 17, tw - 16);
    ctx.restore();
  }

  private drawAvatarCircle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    name: string,
    avatarUrl: string,
    borderColor: string,
    borderWidth: number,
  ): void {
    if (avatarUrl && !this.avatarCache.has(avatarUrl)) {
      this.preloadAvatar(avatarUrl);
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = hashColor(name);
    ctx.fill();

    const cached = avatarUrl ? this.avatarCache.get(avatarUrl) : undefined;
    if (cached && cached !== 'loading' && cached !== 'error') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(cached, x - radius, y - radius, radius * 2, radius * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.round(radius * 0.9)}px "Be Vietnam Pro", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((name.trim()[0] || 'C').toUpperCase(), x, y + 1);
    }

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private spawn3DCoinStorm(cx: number, cy: number, spec: GiftTierSpec): void {
    const count = spec.coinCount;
    const gemPalette = [spec.primaryColor, spec.secondaryColor, spec.accentColor, '#FEF08A', '#38BDF8'];
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const spd = (150 + Math.random() * 290) * (0.8 + spec.tier * 0.12);
      const isDiamond = spec.tier >= 3 && i % 3 === 0;
      const isSpark = spec.tier >= 4 && i % 5 === 0;
      this.coins3d.push({
        x: cx + (Math.random() - 0.5) * 140,
        y: cy + (Math.random() - 0.5) * 60,
        z: (Math.random() - 0.5) * 160,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 140,
        vy: Math.sin(ang) * spd - (90 + spec.tier * 24),
        vz: (Math.random() - 0.5) * 120,
        spin: Math.random() * Math.PI * 2,
        vSpin: (Math.random() > 0.5 ? 1 : -1) * (7 + Math.random() * 7),
        tilt: (Math.random() - 0.5) * 0.7,
        vTilt: (Math.random() - 0.5) * 2.5,
        size: isDiamond ? 10 + Math.random() * 6 : 9 + Math.random() * 5 + spec.tier * 0.7,
        kind: isSpark ? 'spark' : isDiamond ? 'diamond' : 'coin',
        color: gemPalette[i % gemPalette.length],
        life: 1.4 + Math.random() * (0.7 + spec.tier * 0.18),
        maxLife: 2.8,
      });
    }
    if (this.coins3d.length > 160) {
      this.coins3d.splice(0, this.coins3d.length - 160);
    }
  }

  private project3D(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    focal = 540,
  ): { sx: number; sy: number; pz: number; scale: number } {
    // Rotate X
    const cx = Math.cos(rx);
    const sxr = Math.sin(rx);
    const y1 = y * cx - z * sxr;
    const z1 = y * sxr + z * cx;
    // Rotate Y
    const cy = Math.cos(ry);
    const syr = Math.sin(ry);
    const x2 = x * cy + z1 * syr;
    const z2 = -x * syr + z1 * cy;
    // Rotate Z
    const cz = Math.cos(rz);
    const szr = Math.sin(rz);
    const x3 = x2 * cz - y1 * szr;
    const y3 = x2 * szr + y1 * cz;

    const scale = focal / Math.max(120, focal + z2);
    return { sx: x3 * scale, sy: y3 * scale, pz: z2, scale };
  }

  private draw3DOrbitalLayer(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spec: GiftTierSpec,
    elapsed: number,
    popScale: number,
    layer: 'back' | 'front',
    cardHalfW: number,
    cardHalfH: number,
  ): void {
    // Vòng 0 kiểu vòng Sao Thổ nghiêng ~74° ôm sát mép trên/dưới thẻ; các vòng ngoài mở rộng vượt mép thẻ để KHÔNG cắt qua chữ
    const colors = [spec.primaryColor, spec.secondaryColor, spec.accentColor];
    const segs = 64;

    for (let r = 0; r < spec.ringCount; r += 1) {
      const isSaturnRing = r === 0;
      const radius = isSaturnRing
        ? cardHalfW + 24 * spec.cardScale * popScale
        : cardHalfW + (44 + (r - 1) * 26) * spec.cardScale * popScale;
      const rx = isSaturnRing ? 1.24 : r === 1 ? -1.16 : 1.05;
      const ry = elapsed * (r % 2 === 0 ? 1.5 : -1.8) + r * 1.05;
      const rz = isSaturnRing ? 0.14 : r === 1 ? -0.22 : 0.24;
      const strokeColor = colors[r % colors.length];

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = layer === 'front' ? 4 + spec.tier * 0.45 : 2.5;
      ctx.strokeStyle = strokeColor;
      if (layer === 'front' && spec.tier >= 4) {
        ctx.shadowColor = strokeColor;
        ctx.shadowBlur = 11;
      }

      for (let i = 0; i < segs; i += 1) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = this.project3D(Math.cos(a0) * radius, Math.sin(a0) * radius, 0, rx, ry, rz);
        const p1 = this.project3D(Math.cos(a1) * radius, Math.sin(a1) * radius, 0, rx, ry, rz);
        const midZ = (p0.pz + p1.pz) * 0.5;
        if ((layer === 'back' && midZ >= 0) || (layer === 'front' && midZ < 0)) {
          // Làm mờ nhẹ đoạn vòng trước nếu đi sát vùng chữ thẻ để chữ luôn sắc nét 100%
          const midX = (p0.sx + p1.sx) * 0.5;
          const midY = (p0.sy + p1.sy) * 0.5;
          const overlapsTextFace =
            layer === 'front' && Math.abs(midX) < cardHalfW - 8 && Math.abs(midY) < cardHalfH - 12;
          ctx.globalAlpha = layer === 'back' ? 0.34 : overlapsTextFace ? 0.16 : 0.92;
          ctx.beginPath();
          ctx.moveTo(cx + p0.sx, cy + p0.sy);
          ctx.lineTo(cx + p1.sx, cy + p1.sy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Các viên tinh thể / ngọc 3D bay dọc quỹ đạo ngoài mép thẻ
    if (spec.orbitOrbCount > 0) {
      const orbitR = cardHalfW + 38 * spec.cardScale * popScale;
      for (let k = 0; k < spec.orbitOrbCount; k += 1) {
        const ang = elapsed * (2.2 + (k % 2) * 0.45) + (k * Math.PI * 2) / spec.orbitOrbCount;
        const p = this.project3D(
          Math.cos(ang) * orbitR,
          Math.sin(ang) * orbitR * 0.48,
          0,
          k % 2 === 0 ? 0.25 : -0.28,
          elapsed * 0.8 + k,
          k * 0.35,
        );
        if ((layer === 'back' && p.pz >= 0) || (layer === 'front' && p.pz < 0)) {
          const overlapsText = layer === 'front' && Math.abs(p.sx) < cardHalfW - 14 && Math.abs(p.sy) < cardHalfH - 16;
          if (!overlapsText) {
            const gemSize = (8 + spec.tier * 1.35) * p.scale * popScale;
            const gemColor = colors[k % colors.length];
            this.draw3DFacetedGem(ctx, cx + p.sx, cy + p.sy, gemSize, gemColor, elapsed * 3 + k);
          }
        }
      }
    }
  }

  private draw3DFacetedGem(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: string,
    spin: number,
  ): void {
    const w = Math.max(2.5, Math.abs(Math.cos(spin)) * size * 0.82);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mặt phản chiếu sáng 3D bên trái tinh thể
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(0, 0);
    ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawCenterGiftShowcase(ctx: CanvasRenderingContext2D): void {
    const showcase = this.activeCenterGift;
    if (!showcase) return;

    const { spec, elapsed, ttl } = showcase;
    const cx = 412;
    const bob = Math.sin(elapsed * 4.2) * (3 + spec.tier * 0.65);
    const cy = 510 + bob;

    // Hoạt ảnh nảy 3D khi xuất hiện và thu mờ nhẹ khi kết thúc
    const inT = Math.min(1, elapsed / 0.34);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const backOut = 1 + c3 * Math.pow(inT - 1, 3) + c1 * Math.pow(inT - 1, 2);
    const outAlpha = ttl < 0.4 ? Math.max(0, ttl / 0.4) : Math.min(1, elapsed / 0.14);
    const outScale = ttl < 0.4 ? 0.9 + 0.1 * (ttl / 0.4) : 1;
    const popScale = Math.max(0.25, backOut * outScale);

    const cardW = spec.tier >= 5 ? 368 : spec.tier >= 3 ? 348 : 322;
    const cardH = spec.tier >= 4 ? 120 : 112;
    const cardScaleTotal = spec.cardScale * popScale;
    const cardHalfW = (cardW / 2) * cardScaleTotal;
    const cardHalfH = (cardH / 2) * cardScaleTotal;

    ctx.save();
    ctx.globalAlpha = outAlpha;

    // 1. Cột ánh sáng 3D từ trần tòa án (Cấp 4+)
    if (spec.hasSpotlight) {
      const spotGrad = ctx.createLinearGradient(cx, 0, cx, cy + 170);
      spotGrad.addColorStop(0, 'rgba(254, 240, 138, 0.04)');
      spotGrad.addColorStop(0.45, 'rgba(254, 240, 138, 0.32)');
      spotGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 58, 0);
      ctx.lineTo(cx + 58, 0);
      ctx.lineTo(cx + 245 * spec.cardScale, cy + 165);
      ctx.lineTo(cx - 245 * spec.cardScale, cy + 165);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Tia hào quang xoay sau tâm (Cấp 2+)
    if (spec.rayCount > 0) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(elapsed * (0.4 + spec.tier * 0.12));
      const rayR = (175 + spec.tier * 28) * spec.cardScale * popScale;
      for (let i = 0; i < spec.rayCount; i += 1) {
        ctx.rotate((Math.PI * 2) / spec.rayCount);
        const rg = ctx.createLinearGradient(0, 0, 0, -rayR);
        rg.addColorStop(0, spec.tier >= 5 ? 'rgba(254, 240, 138, 0.42)' : 'rgba(254, 240, 138, 0.28)');
        rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(8, 0);
        ctx.lineTo(28, -rayR);
        ctx.lineTo(-28, -rayR);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Vòng sóng xung kích 3D phối cảnh ngang
    if (spec.tier >= 2 && elapsed < 0.85) {
      for (let w = 0; w < (spec.tier >= 4 ? 2 : 1); w += 1) {
        const wt = Math.max(0, (elapsed - w * 0.18) / 0.68);
        if (wt > 0 && wt < 1) {
          ctx.save();
          ctx.globalAlpha = outAlpha * (1 - wt) * 0.72;
          ctx.strokeStyle = w === 0 ? spec.primaryColor : spec.secondaryColor;
          ctx.lineWidth = (6 - wt * 4) * (0.8 + spec.tier * 0.15);
          const rx = (90 + wt * (190 + spec.tier * 24)) * spec.cardScale;
          ctx.beginPath();
          ctx.ellipse(cx, cy + 28, rx, rx * 0.34, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 4. Ấn Công Lý 3D phối cảnh nằm dưới đế quà (Cấp 4+)
    if (spec.hasMagicSeal) {
      const sealRx = 188 * spec.cardScale * popScale;
      const sealRy = sealRx * 0.28;
      const sealY = cy + 96 * spec.cardScale * popScale;
      ctx.save();
      ctx.strokeStyle = spec.primaryColor;
      ctx.lineWidth = 3;
      ctx.globalAlpha = outAlpha * 0.55;
      ctx.beginPath();
      ctx.ellipse(cx, sealY, sealRx, sealRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = spec.secondaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, sealY, sealRx * 0.78, sealRy * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let t = 0; t < 12; t += 1) {
        const a = (t / 12) * Math.PI * 2 + elapsed * 1.4;
        const tx = cx + Math.cos(a) * sealRx * 0.89;
        const ty = sealY + Math.sin(a) * sealRy * 0.89;
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(tx, ty, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Nửa SAU của các vòng quỹ đạo & tinh thể 3D (z >= 0)
    this.draw3DOrbitalLayer(ctx, cx, cy, spec, elapsed, popScale, 'back', cardHalfW, cardHalfH);

    // 6. Đôi cánh ánh sáng 3D đập sau huy chương (Cấp 5 & 6)
    if (spec.hasWings) {
      const flap = Math.sin(elapsed * 9) * 0.16;
      const wScale = spec.cardScale * popScale;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + dir * 155 * wScale, cy - 6);
        ctx.rotate(dir * (0.14 + flap));
        ctx.scale(wScale, wScale);
        const wingGrad = ctx.createLinearGradient(0, -45, dir * 120, 45);
        wingGrad.addColorStop(0, '#FFFFFF');
        wingGrad.addColorStop(0.55, '#FEF08A');
        wingGrad.addColorStop(1, spec.secondaryColor);
        ctx.fillStyle = wingGrad;
        ctx.strokeStyle = spec.primaryColor;
        ctx.lineWidth = 2.6;

        ctx.beginPath();
        ctx.ellipse(dir * 42, -16, 62, 24, dir * -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(dir * 32, 10, 48, 18, dir * -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(dir * 20, 29, 34, 13, dir * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Thẻ Huy Chương 3D Khối Nổi (Extruded 3D Medallion Card)
    const extrudeDepth = 7 + spec.tier * 1.4;
    const cardX = -cardW / 2;
    const cardY = -cardH / 2;

    ctx.save();
    ctx.translate(cx, cy);
    // Hơi nén nhẹ chiều dọc ở khung hình đầu để tạo hiệu ứng xoay 3D lật ra
    const flipYScale = inT < 1 ? 0.55 + 0.45 * Math.sin(inT * Math.PI * 0.5) : 1;
    ctx.scale(cardScaleTotal, cardScaleTotal * flipYScale);

    // Bóng đổ mềm 3D dưới thẻ
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    this.roundRect(ctx, cardX + 4, cardY + extrudeDepth + 10, cardW, cardH, 24);
    ctx.fill();

    // Khối dày 3D đẩy xuống (Extruded Bevel Base)
    const bevelGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    bevelGrad.addColorStop(0, spec.bevelColor);
    bevelGrad.addColorStop(0.5, spec.primaryColor);
    bevelGrad.addColorStop(1, spec.bevelColor);
    ctx.fillStyle = bevelGrad;
    this.roundRect(ctx, cardX, cardY + extrudeDepth, cardW, cardH, 24);
    ctx.fill();

    // Mặt trên thẻ Tông Sáng bóng bẩy 3D
    const faceGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    faceGrad.addColorStop(0, '#FFFFFF');
    faceGrad.addColorStop(0.55, '#FFFDF7');
    faceGrad.addColorStop(1, spec.tier >= 5 ? '#FDF2F8' : spec.tier >= 3 ? '#FEF3C7' : '#F0F9FF');
    ctx.fillStyle = faceGrad;
    ctx.strokeStyle = spec.primaryColor;
    ctx.lineWidth = 3.5;
    this.roundRect(ctx, cardX, cardY, cardW, cardH, 24);
    ctx.fill();
    ctx.stroke();

    // Viền sáng nội tiếp 3D + vệt ánh sáng lướt chéo (Specular Glare)
    ctx.save();
    this.roundRect(ctx, cardX + 2, cardY + 2, cardW - 4, cardH - 4, 22);
    ctx.clip();
    const sheenX = ((elapsed * 260) % (cardW + 180)) - 90 + cardX;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(sheenX, cardY);
    ctx.lineTo(sheenX + 38, cardY);
    ctx.lineTo(sheenX - 24, cardY + cardH);
    ctx.lineTo(sheenX - 62, cardY + cardH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = spec.secondaryColor;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = outAlpha * 0.48;
    this.roundRect(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, 19);
    ctx.stroke();
    ctx.globalAlpha = outAlpha;

    // 7A. Khối Cầu 3D chứa Icon Quà TikTok Thật ở bên trái thẻ
    const orbX = cardX + 58;
    const orbY = 0;
    const orbR = spec.tier >= 4 ? 42 : 38;

    // Đổ bóng cầu lên mặt thẻ
    ctx.fillStyle = 'rgba(180, 83, 9, 0.16)';
    ctx.beginPath();
    ctx.ellipse(orbX + 2, orbY + orbR - 2, orbR * 0.72, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vòng kim loại 3D bao quanh cầu icon quà
    const orbRingGrad = ctx.createRadialGradient(orbX - 10, orbY - 12, 6, orbX, orbY, orbR + 4);
    orbRingGrad.addColorStop(0, '#FFFFFF');
    orbRingGrad.addColorStop(0.65, spec.accentColor);
    orbRingGrad.addColorStop(1, spec.primaryColor);
    ctx.fillStyle = orbRingGrad;
    ctx.strokeStyle = spec.bevelColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Icon Quà Tặng Thật nảy xoay 3D nhẹ
    const iconImg = showcase.giftIconUrl ? this.giftIconCache.get(showcase.giftIconUrl) : undefined;
    const iconBobY = Math.sin(elapsed * 7) * 2.5;
    const iconSwayX = 0.92 + Math.cos(elapsed * 4.5) * 0.08;
    ctx.save();
    ctx.translate(orbX, orbY + iconBobY);
    ctx.scale(iconSwayX, 1);
    if (iconImg && iconImg !== 'loading' && iconImg !== 'error') {
      const iSize = orbR * 1.48;
      ctx.drawImage(iconImg, -iSize / 2, -iSize / 2, iSize, iSize);
    } else {
      ctx.font = `${Math.round(orbR * 0.95)}px "Be Vietnam Pro", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎁', 0, 2);
    }
    ctx.restore();

    // Vương miện 3D trên đầu quả cầu quà (Cấp 4+)
    if (spec.hasCrown) {
      ctx.save();
      ctx.translate(orbX, orbY - orbR - 7 + Math.sin(elapsed * 5) * 2);
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-16, 8);
      ctx.lineTo(-19, -8);
      ctx.lineTo(-8, -1);
      ctx.lineTo(0, -13);
      ctx.lineTo(8, -1);
      ctx.lineTo(19, -8);
      ctx.lineTo(16, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 7B. Thông tin bên phải: Huy hiệu Cấp, Tên quà, Số Xu 3D đếm tăng & Người tặng
    const infoX = cardX + 114;
    const badgeW = cardW - 128;

    // Nhãn Cấp Độ & Điểm (luôn dành khoảng trống an toàn tránh chạm nhau)
    const pillGrad = ctx.createLinearGradient(infoX, cardY + 12, infoX + badgeW, cardY + 35);
    pillGrad.addColorStop(0, spec.primaryColor);
    pillGrad.addColorStop(1, spec.secondaryColor);
    ctx.fillStyle = pillGrad;
    this.roundRect(ctx, infoX, cardY + 12, badgeW, 23, 11.5);
    ctx.fill();

    const ptsStr = `+${showcase.pointsAdded.toLocaleString('vi-VN')}đ`;
    ctx.font = '900 10.5px "Be Vietnam Pro", sans-serif';
    const ptsW = ctx.measureText(ptsStr).width;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.fillText(ptsStr, infoX + badgeW - 9, cardY + 23.5);
    ctx.textAlign = 'left';
    ctx.fillText(spec.title, infoX + 9, cardY + 23.5, Math.max(80, badgeW - ptsW - 22));

    // Tên Quà Tặng + combo
    const giftDisplay = `${showcase.giftName}${showcase.repeat > 1 ? ` ×${showcase.repeat}` : ''}`;
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 17px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(giftDisplay, infoX, cardY + 53, badgeW);

    // Số Xu chạy số tăng dần nổi bật
    const countProgress = Math.min(1, elapsed / 0.55);
    const shownCoins = Math.max(1, Math.round(showcase.totalCoins * countProgress));
    ctx.fillStyle = '#B45309';
    ctx.font = '900 15.5px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`🪙 ${shownCoins.toLocaleString('vi-VN')} xu`, infoX, cardY + 76);

    // Dòng người tặng + Avatar + Phe
    const isInnocent = showcase.side === 'innocent';
    this.drawAvatarCircle(
      ctx,
      infoX + 10,
      cardY + cardH - 18,
      10,
      showcase.senderName,
      showcase.senderAvatar,
      isInnocent ? '#0EA5E9' : '#F97316',
      1.8,
    );
    ctx.fillStyle = '#334155';
    ctx.font = '800 11.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'left';
    const senderText = showcase.senderName.length > 14 ? `${showcase.senderName.slice(0, 13)}…` : showcase.senderName;
    ctx.fillText(senderText, infoX + 25, cardY + cardH - 17, badgeW - 95);

    // Nhãn Phe gọn bên phải
    const sideColor = isInnocent ? '#0284C7' : '#EA580C';
    ctx.fillStyle = isInnocent ? '#E0F2FE' : '#FFEDD5';
    this.roundRect(ctx, infoX + badgeW - 76, cardY + cardH - 27, 76, 18, 9);
    ctx.fill();
    ctx.fillStyle = sideColor;
    ctx.font = '900 10px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isInnocent ? '😇 Vô Tội' : '😈 Có Tội', infoX + badgeW - 38, cardY + cardH - 17.5);

    // 7C. Băng rôn tiêu đề nổi 3D phía trên thẻ (Cấp 2+)
    if (spec.tier >= 2) {
      ctx.font = '900 13.5px "Be Vietnam Pro", sans-serif';
      const headW = Math.min(cardW + 46, Math.max(220, ctx.measureText(spec.headline).width + 36));
      const headY = cardY - 34;

      // Viền khối 3D của băng rôn
      ctx.fillStyle = spec.bevelColor;
      this.roundRect(ctx, -headW / 2, headY + 4, headW, 27, 13.5);
      ctx.fill();

      const headGrad = ctx.createLinearGradient(-headW / 2, headY, headW / 2, headY);
      headGrad.addColorStop(0, spec.primaryColor);
      headGrad.addColorStop(0.5, spec.secondaryColor);
      headGrad.addColorStop(1, spec.primaryColor);
      ctx.fillStyle = headGrad;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      this.roundRect(ctx, -headW / 2, headY, headW, 27, 13.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spec.headline, 0, headY + 14);
    }

    ctx.restore();

    // 8. Nửa TRƯỚC của các vòng quỹ đạo & tinh thể 3D (z < 0 -> quét ngang trước mép thẻ!)
    this.draw3DOrbitalLayer(ctx, cx, cy, spec, elapsed, popScale, 'front', cardHalfW, cardHalfH);

    ctx.restore();
  }

  private drawCoins3D(ctx: CanvasRenderingContext2D): void {
    const focal = 520;
    for (const c of this.coins3d) {
      const alpha = clamp(c.life / Math.min(c.maxLife, 1.2), 0, 1);
      const pScale = focal / Math.max(180, focal + c.z);
      const sz = c.size * pScale;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.tilt);

      if (c.kind === 'coin') {
        const spinCos = Math.cos(c.spin);
        const rx = Math.max(2, Math.abs(spinCos) * sz);
        // Cạnh viền đồng xu 3D bằng đồng sẫm khi xu xoay nghiêng
        const rimOffset = spinCos >= 0 ? -3.2 * pScale : 3.2 * pScale;
        ctx.fillStyle = '#B45309';
        ctx.beginPath();
        ctx.ellipse(rimOffset, 0, rx, sz, 0, 0, Math.PI * 2);
        ctx.fill();

        const cg = ctx.createRadialGradient(-rx * 0.3, -sz * 0.3, 1, 0, 0, sz);
        cg.addColorStop(0, '#FEF9C3');
        cg.addColorStop(0.55, '#FACC15');
        cg.addColorStop(1, '#D97706');
        ctx.fillStyle = cg;
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, sz, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (rx > sz * 0.45) {
          ctx.fillStyle = '#FEF08A';
          ctx.fillRect(-rx * 0.2, -sz * 0.42, rx * 0.4, sz * 0.84);
        }
      } else if (c.kind === 'diamond') {
        this.draw3DFacetedGem(ctx, 0, 0, sz * 1.15, c.color, c.spin);
      } else {
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        for (let s = 0; s < 4; s += 1) {
          const a = (s * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * sz * 1.1, Math.sin(a) * sz * 1.1);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * sz * 0.35, Math.sin(a + Math.PI / 4) * sz * 0.35);
        }
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
}
