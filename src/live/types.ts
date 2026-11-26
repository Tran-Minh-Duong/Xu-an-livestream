export type CourtPhase = 'summon' | 'trial' | 'verdict';

export type CourtSide = 'innocent' | 'guilty';

export type GiftSkillId = 'lawyer' | 'bribe' | 'witness' | 'baogong';

export interface LiveStatus {
  isConnected: boolean;
  isConnecting: boolean;
  username: string;
  roomId: string;
  viewerCount: number;
  totalLikes: number;
  error?: string;
}

export interface ChatEvent {
  username: string;
  nickname: string;
  comment: string;
  avatar: string;
  timestamp: number;
}

export interface GiftEvent {
  username: string;
  nickname: string;
  giftName: string;
  rawGiftName?: string;
  giftId: number;
  diamondCount: number;
  repeatCount: number;
  iconUrl?: string;
  avatar: string;
  timestamp: number;
  forcedSide?: CourtSide;
}

export interface LikeEvent {
  username: string;
  nickname: string;
  avatar?: string;
  likeCount: number;
  totalLikes: number;
}

export interface ViewerEvent {
  username: string;
  nickname: string;
  avatar: string;
  timestamp: number;
}

export interface ChargeItem {
  id: string;
  text: string;
  isCustom?: boolean;
}

export interface GiftSkillRule {
  id: string;
  skillId: GiftSkillId;
  skillName: string;
  description: string;
  emoji: string;
  points: number;
  freezeSeconds?: number;
  enabled: boolean;
  isCustom?: boolean;
  giftId: number | null;
  giftName: string;
  aliases: string[];
  diamondCount: number;
  iconUrl: string;
}

export interface TikTokGiftItem {
  id: number;
  name: string;
  diamondCount: number;
  iconUrl: string;
  description?: string;
}

export interface JurorVote {
  userId: string;
  name: string;
  avatar: string;
  side: CourtSide;
  points: number;
  joinedAt: number;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  avatar: string;
  powerScore: number;
  innocentWins: number;
  judgeAccuracy: number;
  giftsSent: number;
}

export interface DefendantState {
  userId: string;
  name: string;
  avatar: string;
  isAutoPicked: boolean;
  appealCount: number;
  lastAppealAt: number;
}

export interface CourtSnapshot {
  round: number;
  phase: CourtPhase;
  timeLeft: number;
  phaseDuration: number;
  charge: string;
  defendant: DefendantState | null;
  innocentScore: number;
  guiltyScore: number;
  innocentVotes: number;
  guiltyVotes: number;
  frozenSide: CourtSide | null;
  freezeTimeLeft: number;
  lastVerdict: CourtSide | null;
  scaleAngleDeg: number;
  topPower: LeaderboardEntry[];
  topCitizens: LeaderboardEntry[];
  topJudges: LeaderboardEntry[];
  recentBanner: string;
  fps: number;
  cmtTotal: number;
  likesTotal: number;
  graphics: 'full' | 'lite';
}

export interface ResolutionPreset {
  id: '864x1536' | '720x1280' | '1080x1920';
  label: string;
  width: number;
  height: number;
}

export interface McSettings {
  enabled: boolean;
  voice: 'vi-VN-NamMinhNeural' | 'vi-VN-HoaiMyNeural';
  rate: number;
  volume?: number;
}

export interface ControlPayload {
  action:
    | 'speak'
    | 'setMc'
    | 'setChannelName'
    | 'setRoundLength'
    | 'jumpPhase'
    | 'newRound'
    | 'resetSession'
    | 'testVerdict'
    | 'forceCharge'
    | 'setGraphics'
    | 'setVolumes';
  text?: string;
  data?: Record<string, unknown>;
}

