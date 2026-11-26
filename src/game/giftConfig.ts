import type { GiftSkillId, GiftSkillRule, TikTokGiftItem } from '../live/types';

export const GIFT_RULES_STORAGE_KEY = 'phien_toa_hon_loan_gift_rules_v1';
export const GIFT_CATALOG_STORAGE_KEY = 'phien_toa_hon_loan_gift_catalog_v1';

/** Từ điển Việt hóa 100% tên quà TikTok LIVE */
const TIKTOK_GIFT_NAMES_VI: Record<string, string> = {
  rose: 'Hoa Hồng',
  rosa: 'Bó Hoa Hồng',
  doughnut: 'Bánh Vòng',
  donut: 'Bánh Vòng',
  cap: 'Mũ Lưỡi Trai',
  corgi: 'Chó Corgi',
  'heart me': 'Tim Ủng Hộ',
  'finger heart': 'Bắn Tim',
  'hand heart': 'Tim Đôi Tay',
  heart: 'Trái Tim',
  tiktok: 'Biểu Tượng TikTok',
  gg: 'Chúc Mừng Tuyệt Vời',
  'ice cream cone': 'Kem Ốc Quế',
  perfume: 'Nước Hoa',
  swan: 'Thiên Nga',
  'paper crane': 'Hạc Giấy',
  'love you': 'Yêu Thương',
  confetti: 'Pháo Giấy',
  'mishka bear': 'Gấu Bông Mishka',
  'hand wave': 'Vẫy Tay Chào',
  'hat and mustache': 'Mũ Quý Ông',
  sunglasses: 'Kính Râm Thời Trang',
  necklace: 'Vòng Cổ Lấp Lánh',
  train: 'Tàu Hỏa Siêu Tốc',
  'sports car': 'Siêu Xe Thể Thao',
  'whale diving': 'Cá Voi Lặn Biển',
  'money gun': 'Súng Bắn Xu',
  galaxy: 'Dải Ngân Hà',
  castle: 'Lâu Đài Hoàng Gia',
  universe: 'Vũ Trụ TikTok',
  'tiktok universe': 'Vũ Trụ TikTok',
  lion: 'Sư Tử Dũng Mãnh',
  phoenix: 'Phượng Hoàng Lửa',
  dragon: 'Rồng Thần',
  crown: 'Vương Miện Hoàng Kim',
  lollipop: 'Kẹo Mút Ngọt Ngào',
  'boxing gloves': 'Găng Tay Đấm Bốc',
  microphone: 'Micro Vàng',
  panda: 'Gấu Trúc Dễ Thương',
  butterfly: 'Bươm Bướm Vàng',
  cake: 'Bánh Kem Sinh Nhật',
  coffee: 'Cà Phê Sáng',
  'super star': 'Siêu Sao Sân Khấu',
  'love balloon': 'Bóng Bay Tình Yêu',
};

export function toVietnameseGiftName(rawName: string): string {
  const clean = String(rawName || '').trim();
  if (!clean) return 'Quà Tặng Bí Ẩn';
  const mapped = TIKTOK_GIFT_NAMES_VI[clean.toLowerCase()];
  if (mapped) return mapped;
  // Chuẩn hóa một số cụm sang tiếng Việt
  if (/^rose$/i.test(clean) || /^hoa hồng$/i.test(clean)) return 'Hoa Hồng';
  if (/doughnut|donut|^bánh vòng$/i.test(clean)) return 'Bánh Vòng';
  if (/^cap$/i.test(clean) || /^mũ lưỡi trai$/i.test(clean)) return 'Mũ Lưỡi Trai';
  if (/corgi/i.test(clean)) return 'Chó Corgi';
  return clean;
}

/** Bộ icon quà tặng thật chính chủ từ TikTok LIVE đã tải sẵn cục bộ */
export const GIFT_ICONS = {
  rose: '/img/game/gift_rose.webp',
  donut: '/img/game/gift_doughnut.webp',
  cap: '/img/game/gift_cap.webp',
  corgi: '/img/game/gift_corgi.webp',
  tiktok: '/img/game/gift_tiktok.webp',
  heart: '/img/game/gift_heart_me.webp',
  fingerHeart: '/img/game/gift_finger_heart.webp',
  icecream: '/img/game/gift_icecream.webp',
  bouquet: '/img/game/gift_rosa.webp',
  perfume: '/img/game/gift_perfume.webp',
  bear: '/img/game/gift_mishka.webp',
  confetti: '/img/game/gift_confetti.webp',
  gun: '/img/game/gift_gun.webp',
  car: '/img/game/gift_car.webp',
  castle: '/img/game/gift_castle.webp',
};

export const SKILL_PRESETS: Record<
  GiftSkillId,
  { skillName: string; description: string; emoji: string; defaultPoints: number; freezeSeconds?: number }
> = {
  lawyer: {
    skillName: 'Thuê Luật Sư Gà Mờ',
    description: 'Cộng điểm cho phe người tặng, gọi luật sư chibi nhảy múa bào chữa cạnh cán cân.',
    emoji: '🌹',
    defaultPoints: 15,
  },
  bribe: {
    skillName: 'Đút Lót Thẩm Phán',
    description: 'Cộng điểm cho phe người tặng, thả chiếc bánh vòng khổng lồ đè nặng lên đĩa cân.',
    emoji: '🍩',
    defaultPoints: 50,
  },
  witness: {
    skillName: 'Nhân Chứng Bí Ẩn',
    description: 'Cộng điểm cho phe người tặng, triệu hồi nhân chứng kính đen, đóng băng phiếu phe đối diện 5 giây.',
    emoji: '🧢',
    defaultPoints: 150,
    freezeSeconds: 5,
  },
  baogong: {
    skillName: 'Bao Thanh Thiên Giáng Thế',
    description: 'Cộng điểm bứt phá cho phe người tặng, triệu hồi Bao Công gõ búa rồng làm rung chuyển tòa án!',
    emoji: '🐶',
    defaultPoints: 500,
  },
};

export const DEFAULT_GIFT_RULES: GiftSkillRule[] = [
  {
    id: 'default_lawyer',
    skillId: 'lawyer',
    skillName: 'Thuê Luật Sư Gà Mờ',
    description: '+15 điểm cho phe người tặng, gọi luật sư chibi nhảy múa bào chữa cạnh cán cân.',
    emoji: '🌹',
    points: 15,
    enabled: true,
    giftId: 5655,
    giftName: 'Hoa Hồng',
    aliases: ['Hoa Hồng', 'Hoa hồng', 'Rose', 'rose'],
    diamondCount: 1,
    iconUrl: GIFT_ICONS.rose,
  },
  {
    id: 'default_bribe',
    skillId: 'bribe',
    skillName: 'Đút Lót Thẩm Phán',
    description: '+50 điểm cho phe người tặng, thả chiếc bánh vòng khổng lồ đè nặng lên đĩa cân.',
    emoji: '🍩',
    points: 50,
    enabled: true,
    giftId: 5879,
    giftName: 'Bánh Vòng',
    aliases: ['Bánh Vòng', 'Bánh vòng', 'Bánh rán', 'Doughnut', 'Donut', 'doughnut', 'donut'],
    diamondCount: 30,
    iconUrl: GIFT_ICONS.donut,
  },
  {
    id: 'default_witness',
    skillId: 'witness',
    skillName: 'Nhân Chứng Bí Ẩn',
    description: '+150 điểm cho phe người tặng, triệu hồi nhân chứng kính đen, đóng băng phiếu phe đối diện 5 giây.',
    emoji: '🧢',
    points: 150,
    freezeSeconds: 5,
    enabled: true,
    giftId: 6104,
    giftName: 'Mũ Lưỡi Trai',
    aliases: ['Mũ Lưỡi Trai', 'Mũ lưỡi trai', 'Nón kết', 'Cap', 'cap'],
    diamondCount: 99,
    iconUrl: GIFT_ICONS.cap,
  },
  {
    id: 'default_baogong',
    skillId: 'baogong',
    skillName: 'Bao Thanh Thiên Giáng Thế',
    description: '+500 điểm cho phe người tặng, triệu hồi Bao Công trán vầng trăng khuyết gõ búa rồng, rung chuyển tòa án!',
    emoji: '🐶',
    points: 500,
    enabled: true,
    giftId: 6267,
    giftName: 'Chó Corgi',
    aliases: ['Chó Corgi', 'Cún Corgi', 'Corgi', 'corgi'],
    diamondCount: 299,
    iconUrl: GIFT_ICONS.corgi,
  },
];

/** Danh mục quà tiếng Việt phổ biến của TikTok Việt Nam kèm icon thật chính chủ */
export const POPULAR_VI_TIKTOK_GIFTS: TikTokGiftItem[] = [
  { id: 5655, name: 'Hoa Hồng', diamondCount: 1, iconUrl: GIFT_ICONS.rose, description: 'Quà ủng hộ cơ bản 1 xu' },
  { id: 5269, name: 'Biểu Tượng TikTok', diamondCount: 1, iconUrl: GIFT_ICONS.tiktok, description: 'Quà cổ vũ 1 xu' },
  { id: 5827, name: 'Kem Ốc Quế', diamondCount: 1, iconUrl: GIFT_ICONS.icecream, description: 'Quà giải nhiệt 1 xu' },
  { id: 7934, name: 'Thả Tim Cho Tôi', diamondCount: 1, iconUrl: GIFT_ICONS.heart, description: 'Thả tim ủng hộ thành viên' },
  { id: 5487, name: 'Bắn Tim', diamondCount: 5, iconUrl: GIFT_ICONS.fingerHeart, description: 'Bắn tim dễ thương 5 xu' },
  { id: 8913, name: 'Bó Hoa Hồng', diamondCount: 10, iconUrl: GIFT_ICONS.bouquet, description: 'Bó hoa tươi thắm 10 xu' },
  { id: 5658, name: 'Nước Hoa', diamondCount: 20, iconUrl: GIFT_ICONS.perfume, description: 'Hương thơm quyến rũ 20 xu' },
  { id: 5879, name: 'Bánh Vòng', diamondCount: 30, iconUrl: GIFT_ICONS.donut, description: 'Bánh vòng ngọt lịm 30 xu' },
  { id: 6104, name: 'Mũ Lưỡi Trai', diamondCount: 99, iconUrl: GIFT_ICONS.cap, description: 'Mũ lưỡi trai năng động 99 xu' },
  { id: 5585, name: 'Pháo Hoa Giấy', diamondCount: 100, iconUrl: GIFT_ICONS.confetti, description: 'Bùng nổ pháo giấy 100 xu' },
  { id: 5566, name: 'Gấu Bông Mishka', diamondCount: 100, iconUrl: GIFT_ICONS.bear, description: 'Gấu bông dễ thương 100 xu' },
  { id: 6267, name: 'Chó Corgi', diamondCount: 299, iconUrl: GIFT_ICONS.corgi, description: 'Chú chó Corgi tinh nghịch 299 xu' },
  { id: 13061, name: 'Xe Hơi Thể Thao', diamondCount: 4999, iconUrl: GIFT_ICONS.car, description: 'Siêu xe hào nhoáng 4.999 xu' },
  { id: 10588, name: 'Súng Kim Cương', diamondCount: 5000, iconUrl: GIFT_ICONS.gun, description: 'Mưa xu rộn ràng 5.000 xu' },
  { id: 6833, name: 'Lâu Đài Ảo', diamondCount: 20000, iconUrl: GIFT_ICONS.castle, description: 'Lâu đài tráng lệ 20.000 xu' },
];

export function cloneDefaultGiftRules(): GiftSkillRule[] {
  return DEFAULT_GIFT_RULES.map((rule) => ({ ...rule, aliases: [...rule.aliases] }));
}

export function sanitizeGiftRules(raw: unknown): GiftSkillRule[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const presetBySkill = new Map<GiftSkillId, GiftSkillRule>();
  for (const def of DEFAULT_GIFT_RULES) {
    presetBySkill.set(def.skillId, { ...def, aliases: [...def.aliases] });
  }

  const out: GiftSkillRule[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    const skillId = (item?.skillId as GiftSkillId) || 'lawyer';
    const base = presetBySkill.get(skillId) || DEFAULT_GIFT_RULES[0];
    const id =
      typeof item?.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `gift_${skillId}_${i}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const giftName = toVietnameseGiftName(String(item?.giftName || base.giftName));
    const giftId = Number.isFinite(Number(item?.giftId)) && Number(item?.giftId) > 0 ? Number(item.giftId) : base.giftId;
    const diamondCount = Math.max(0, Math.round(Number(item?.diamondCount ?? base.diamondCount) || 0));
    const points = Math.max(1, Math.min(5000, Math.round(Number(item?.points ?? base.points) || base.points)));
    const rawIconUrl = typeof item?.iconUrl === 'string' ? item.iconUrl.trim() : '';
    const iconUrl =
      rawIconUrl && !rawIconUrl.startsWith('data:image/svg+xml')
        ? rawIconUrl
        : POPULAR_VI_TIKTOK_GIFTS.find((g) => g.id === giftId || g.name.toLowerCase() === giftName.toLowerCase())?.iconUrl || base.iconUrl;
    const aliases = Array.from(
      new Set([
        giftName,
        ...(Array.isArray(item?.aliases)
          ? item.aliases.map((x: unknown) => String(x || '').trim()).filter(Boolean)
          : base.aliases),
      ]),
    );

    out.push({
      id,
      skillId,
      skillName: typeof item?.skillName === 'string' && item.skillName.trim() ? item.skillName.trim() : base.skillName,
      description: typeof item?.description === 'string' && item.description.trim() ? item.description.trim() : base.description,
      emoji: typeof item?.emoji === 'string' && item.emoji.trim() ? item.emoji.trim() : base.emoji,
      points,
      freezeSeconds: base.freezeSeconds,
      enabled: item?.enabled !== false,
      isCustom: Boolean(item?.isCustom),
      giftId,
      giftName,
      diamondCount,
      iconUrl,
      aliases,
    });
  }
  return out.length > 0 ? out : null;
}

export function loadGiftRules(): GiftSkillRule[] {
  if (typeof window === 'undefined') return cloneDefaultGiftRules();
  try {
    const raw = window.localStorage.getItem(GIFT_RULES_STORAGE_KEY);
    if (!raw) return cloneDefaultGiftRules();
    const parsed = sanitizeGiftRules(JSON.parse(raw));
    return parsed || cloneDefaultGiftRules();
  } catch {
    return cloneDefaultGiftRules();
  }
}

export function saveGiftRules(rules: GiftSkillRule[]): GiftSkillRule[] {
  const cleaned = sanitizeGiftRules(rules) || cloneDefaultGiftRules();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(GIFT_RULES_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Bỏ qua
    }
  }
  return cleaned;
}

export function resetGiftRules(): GiftSkillRule[] {
  const defaults = cloneDefaultGiftRules();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(GIFT_RULES_STORAGE_KEY, JSON.stringify(defaults));
    } catch {
      // Bỏ qua
    }
  }
  return defaults;
}

export function loadSyncedCatalog(): TikTokGiftItem[] {
  if (typeof window === 'undefined') return [...POPULAR_VI_TIKTOK_GIFTS];
  try {
    const raw = window.localStorage.getItem(GIFT_CATALOG_STORAGE_KEY);
    if (!raw) return [...POPULAR_VI_TIKTOK_GIFTS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...POPULAR_VI_TIKTOK_GIFTS];
    return parsed.map((g) => {
      const id = Number(g.id) || 0;
      const name = toVietnameseGiftName(String(g.name || ''));
      const rawIcon = String(g.iconUrl || '');
      const iconUrl =
        rawIcon && !rawIcon.startsWith('data:image/svg+xml')
          ? rawIcon
          : POPULAR_VI_TIKTOK_GIFTS.find((p) => p.id === id || p.name === name)?.iconUrl || GIFT_ICONS.rose;
      return {
        id,
        name,
        diamondCount: Math.max(0, Number(g.diamondCount) || 0),
        iconUrl,
        description: typeof g.description === 'string' ? g.description : undefined,
      };
    });
  } catch {
    return [...POPULAR_VI_TIKTOK_GIFTS];
  }
}

export function saveSyncedCatalog(items: TikTokGiftItem[]): TikTokGiftItem[] {
  const cleaned = items.map((g) => ({
    id: Number(g.id) || 0,
    name: toVietnameseGiftName(g.name),
    diamondCount: Math.max(0, Math.round(Number(g.diamondCount) || 0)),
    iconUrl: g.iconUrl || GIFT_ICONS.rose,
    description: g.description,
  }));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(GIFT_CATALOG_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Bỏ qua
    }
  }
  return cleaned;
}

function normalizeGiftKey(name: string): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchGiftRuleDetailed(
  rules: GiftSkillRule[],
  gift: { giftId?: number; giftName?: string; rawGiftName?: string; diamondCount?: number },
): { rule: GiftSkillRule; isExplicitMatch: boolean } {
  const active = rules.filter((r) => r.enabled !== false);
  const pool = active.length > 0 ? active : rules;

  if (gift.giftId && gift.giftId > 0) {
    const byId = pool.find((r) => r.giftId === gift.giftId);
    if (byId) return { rule: byId, isExplicitMatch: true };
  }

  const candidates = [gift.giftName, gift.rawGiftName].filter((s): s is string => !!s && s.trim().length > 0);
  for (const raw of candidates) {
    const key = normalizeGiftKey(raw);
    const viKey = normalizeGiftKey(toVietnameseGiftName(raw));
    const exact = pool.find((r) => {
      const names = [r.giftName, ...r.aliases].map(normalizeGiftKey);
      return names.includes(key) || names.includes(viKey);
    });
    if (exact) return { rule: exact, isExplicitMatch: true };
  }

  // Fallback theo giá xu nếu người xem thả quà lạ chưa gán
  const xu = Math.max(1, Number(gift.diamondCount) || 1);
  if (xu >= 200) {
    return {
      rule: pool.find((r) => r.skillId === 'baogong') || pool[pool.length - 1] || DEFAULT_GIFT_RULES[3],
      isExplicitMatch: false,
    };
  }
  if (xu >= 80) {
    return {
      rule: pool.find((r) => r.skillId === 'witness') || pool[2] || DEFAULT_GIFT_RULES[2],
      isExplicitMatch: false,
    };
  }
  if (xu >= 20) {
    return {
      rule: pool.find((r) => r.skillId === 'bribe') || pool[1] || DEFAULT_GIFT_RULES[1],
      isExplicitMatch: false,
    };
  }
  return {
    rule: pool.find((r) => r.skillId === 'lawyer') || pool[0] || DEFAULT_GIFT_RULES[0],
    isExplicitMatch: false,
  };
}

export function matchGiftRule(
  rules: GiftSkillRule[],
  gift: { giftId?: number; giftName?: string; rawGiftName?: string; diamondCount?: number },
): GiftSkillRule {
  return matchGiftRuleDetailed(rules, gift).rule;
}
