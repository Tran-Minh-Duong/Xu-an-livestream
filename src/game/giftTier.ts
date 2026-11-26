export type GiftTierLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface GiftTierSpec {
  tier: GiftTierLevel;
  title: string;
  badgeText: string;
  headline: string;
  durationSec: number;
  cardScale: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bevelColor: string;
  textColor: string;
  rayCount: number;
  ringCount: number;
  orbitOrbCount: number;
  coinCount: number;
  fireworkBursts: number;
  hasSpotlight: boolean;
  hasWings: boolean;
  hasCrown: boolean;
  hasMagicSeal: boolean;
  shakePower: number;
  fallbackPoints: number;
}

/**
 * Phân cấp hiệu ứng quà tặng 3D theo tổng số xu (diamondCount × repeatCount).
 * Xu càng lớn -> Hiệu ứng 3D giữa màn hình càng hoành tráng, nhiều vòng 3D, mưa xu & rung chấn mạnh hơn.
 */
export function getCoinGiftTier(totalCoinsRaw: number): GiftTierSpec {
  const coins = Math.max(1, Math.round(Number(totalCoinsRaw) || 1));

  if (coins >= 10000) {
    return {
      tier: 6,
      title: 'CẤP 6 · THẦN THOẠI',
      badgeText: 'THẦN THOẠI',
      headline: '👑 CHẤN ĐỘNG TÒA ÁN · THẦN THOẠI!',
      durationSec: 5.8,
      cardScale: 1.22,
      primaryColor: '#F59E0B',
      secondaryColor: '#EC4899',
      accentColor: '#06B6D4',
      bevelColor: '#9A3412',
      textColor: '#7C2D12',
      rayCount: 20,
      ringCount: 3,
      orbitOrbCount: 6,
      coinCount: 48,
      fireworkBursts: 4,
      hasSpotlight: true,
      hasWings: true,
      hasCrown: true,
      hasMagicSeal: true,
      shakePower: 2.1,
      fallbackPoints: 10000 + Math.round((coins - 10000) * 0.5),
    };
  }

  if (coins >= 1500) {
    return {
      tier: 5,
      title: 'CẤP 5 · HUYỀN THOẠI VIP',
      badgeText: 'HUYỀN THOẠI VIP',
      headline: '💎 SIÊU ĐẠI GIA VIP GIÁNG LÂM!',
      durationSec: 4.8,
      cardScale: 1.14,
      primaryColor: '#8B5CF6',
      secondaryColor: '#FACC15',
      accentColor: '#38BDF8',
      bevelColor: '#5B21B6',
      textColor: '#4C1D95',
      rayCount: 16,
      ringCount: 3,
      orbitOrbCount: 4,
      coinCount: 34,
      fireworkBursts: 2,
      hasSpotlight: true,
      hasWings: true,
      hasCrown: true,
      hasMagicSeal: true,
      shakePower: 1.6,
      fallbackPoints: 2000 + Math.round((coins - 1500) * 0.8),
    };
  }

  if (coins >= 300) {
    return {
      tier: 4,
      title: 'CẤP 4 · ĐẠI GIA',
      badgeText: 'ĐẠI GIA',
      headline: '⚡ ĐẠI GIA RA TAY LẬT THẾ CỜ!',
      durationSec: 4.0,
      cardScale: 1.06,
      primaryColor: '#F59E0B',
      secondaryColor: '#EF4444',
      accentColor: '#FEF08A',
      bevelColor: '#B45309',
      textColor: '#78350F',
      rayCount: 14,
      ringCount: 2,
      orbitOrbCount: 3,
      coinCount: 24,
      fireworkBursts: 1,
      hasSpotlight: true,
      hasWings: false,
      hasCrown: true,
      hasMagicSeal: true,
      shakePower: 1.1,
      fallbackPoints: 600 + Math.round((coins - 300) * 1.2),
    };
  }

  if (coins >= 50) {
    return {
      tier: 3,
      title: 'CẤP 3 · CHẤN ĐỘNG',
      badgeText: 'CHẤN ĐỘNG',
      headline: '🔥 QUÀ XỊN CHI VIỆN CỰC MẠNH!',
      durationSec: 3.3,
      cardScale: 0.96,
      primaryColor: '#EA580C',
      secondaryColor: '#FACC15',
      accentColor: '#38BDF8',
      bevelColor: '#9A3412',
      textColor: '#7C2D12',
      rayCount: 10,
      ringCount: 2,
      orbitOrbCount: 2,
      coinCount: 15,
      fireworkBursts: 0,
      hasSpotlight: false,
      hasWings: false,
      hasCrown: false,
      hasMagicSeal: false,
      shakePower: 0.65,
      fallbackPoints: 150 + Math.round((coins - 50) * 1.4),
    };
  }

  if (coins >= 10) {
    return {
      tier: 2,
      title: 'CẤP 2 · NỔI BẬT',
      badgeText: 'NỔI BẬT',
      headline: '✨ QUÀ ỦNG HỘ TĂNG LỰC!',
      durationSec: 2.6,
      cardScale: 0.86,
      primaryColor: '#0EA5E9',
      secondaryColor: '#F59E0B',
      accentColor: '#BAE6FD',
      bevelColor: '#0369A1',
      textColor: '#0C4A6E',
      rayCount: 6,
      ringCount: 1,
      orbitOrbCount: 0,
      coinCount: 8,
      fireworkBursts: 0,
      hasSpotlight: false,
      hasWings: false,
      hasCrown: false,
      hasMagicSeal: false,
      shakePower: 0.25,
      fallbackPoints: 50 + Math.round((coins - 10) * 1.5),
    };
  }

  return {
    tier: 1,
    title: 'CẤP 1 · CỔ VŨ',
    badgeText: 'CỔ VŨ',
    headline: '🎁 TIẾP SỨC PHIÊN TÒA!',
    durationSec: 2.0,
    cardScale: 0.76,
    primaryColor: '#38BDF8',
    secondaryColor: '#FBBF24',
    accentColor: '#E0F2FE',
    bevelColor: '#0284C7',
    textColor: '#0369A1',
    rayCount: 0,
    ringCount: 1,
    orbitOrbCount: 0,
    coinCount: 4,
    fireworkBursts: 0,
    hasSpotlight: false,
    hasWings: false,
    hasCrown: false,
    hasMagicSeal: false,
    shakePower: 0,
    fallbackPoints: 15,
  };
}
