import type { CourtSide, GiftSkillId } from '../live/types';

class CourtSoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public volume = 1;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.16,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationSec);
    }
    const scaledPeak = Math.min(1, gainPeak * Math.max(0, Math.min(1.5, this.volume)));
    if (scaledPeak <= 0.001) return;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(scaledPeak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.02);
  }

  public playGavelStrike(): void {
    this.playTone(190, 62, 0.16, 'triangle', 0.28, 0);
    this.playTone(540, 210, 0.06, 'square', 0.09, 0);
    this.playTone(165, 56, 0.18, 'triangle', 0.24, 0.15);
  }

  public playCourtBell(): void {
    this.playTone(880, 880, 0.25, 'sine', 0.12, 0);
    this.playTone(1318, 1318, 0.35, 'sine', 0.1, 0.08);
  }

  public playJoinChair(): void {
    this.playTone(440, 660, 0.12, 'triangle', 0.14, 0);
    this.playTone(660, 880, 0.14, 'triangle', 0.12, 0.09);
  }

  public playVotePop(side: CourtSide): void {
    if (side === 'innocent') {
      this.playTone(520, 780, 0.09, 'sine', 0.1, 0);
    } else {
      this.playTone(420, 290, 0.1, 'triangle', 0.1, 0);
    }
  }

  public playAppealCry(): void {
    this.playTone(620, 410, 0.16, 'sine', 0.12, 0);
    this.playTone(520, 350, 0.2, 'sine', 0.1, 0.12);
  }

  public playGiftSkill(skillId: GiftSkillId): void {
    if (skillId === 'lawyer') {
      this.playTone(523, 659, 0.1, 'triangle', 0.13, 0);
      this.playTone(659, 784, 0.12, 'triangle', 0.13, 0.08);
      this.playTone(784, 1046, 0.16, 'triangle', 0.14, 0.16);
      return;
    }
    if (skillId === 'bribe') {
      this.playTone(988, 1318, 0.12, 'sine', 0.15, 0);
      this.playTone(1318, 1568, 0.18, 'sine', 0.16, 0.09);
      this.playTone(160, 70, 0.18, 'triangle', 0.2, 0.18);
      return;
    }
    if (skillId === 'witness') {
      this.playTone(1200, 1800, 0.14, 'sine', 0.12, 0);
      this.playTone(1500, 2200, 0.22, 'triangle', 0.12, 0.08);
      return;
    }
    // baogong - tiếng trống công đường + chiêng uy lực
    this.playTone(110, 48, 0.28, 'triangle', 0.3, 0);
    this.playTone(110, 48, 0.28, 'triangle', 0.3, 0.18);
    this.playTone(140, 52, 0.36, 'triangle', 0.35, 0.36);
    this.playTone(587, 880, 0.45, 'sawtooth', 0.08, 0.36);
  }

  public playGiftTierShowcase(tier: 1 | 2 | 3 | 4 | 5 | 6): void {
    if (tier <= 1) {
      this.playTone(880, 1175, 0.11, 'sine', 0.1, 0);
      return;
    }
    if (tier === 2) {
      this.playTone(784, 1046, 0.12, 'sine', 0.12, 0);
      this.playTone(1046, 1568, 0.16, 'triangle', 0.12, 0.08);
      return;
    }
    if (tier === 3) {
      this.playTone(523, 784, 0.14, 'triangle', 0.16, 0);
      this.playTone(784, 1175, 0.16, 'triangle', 0.16, 0.09);
      this.playTone(1046, 1568, 0.22, 'sine', 0.16, 0.18);
      return;
    }
    if (tier === 4) {
      this.playTone(130, 55, 0.28, 'triangle', 0.28, 0);
      this.playTone(523, 523, 0.14, 'triangle', 0.18, 0.06);
      this.playTone(659, 659, 0.14, 'triangle', 0.18, 0.15);
      this.playTone(784, 1046, 0.32, 'triangle', 0.2, 0.24);
      this.playTone(1568, 2093, 0.25, 'sine', 0.12, 0.3);
      return;
    }
    if (tier === 5) {
      this.playTone(110, 44, 0.36, 'triangle', 0.32, 0);
      this.playTone(220, 660, 0.3, 'sawtooth', 0.1, 0.05);
      this.playTone(523, 1046, 0.22, 'triangle', 0.2, 0.18);
      this.playTone(784, 1568, 0.26, 'triangle', 0.2, 0.28);
      this.playTone(1046, 2093, 0.42, 'sine', 0.22, 0.38);
      return;
    }
    // Tier 6 - Thần Thoại Tối Thượng: trống đại + fanfare hoàng kim + mưa sao pha lê
    this.playTone(95, 38, 0.48, 'triangle', 0.36, 0);
    this.playTone(146, 48, 0.44, 'triangle', 0.32, 0.18);
    this.playTone(523, 523, 0.16, 'triangle', 0.22, 0.08);
    this.playTone(659, 659, 0.16, 'triangle', 0.22, 0.18);
    this.playTone(784, 784, 0.16, 'triangle', 0.22, 0.28);
    this.playTone(1046, 1046, 0.48, 'triangle', 0.24, 0.38);
    this.playTone(1568, 2637, 0.52, 'sine', 0.16, 0.42);
    this.playTone(2093, 3136, 0.45, 'sine', 0.14, 0.54);
  }

  public playVerdict(verdict: CourtSide): void {
    if (verdict === 'innocent') {
      this.playTone(523, 523, 0.15, 'triangle', 0.16, 0);
      this.playTone(659, 659, 0.15, 'triangle', 0.16, 0.11);
      this.playTone(784, 784, 0.15, 'triangle', 0.16, 0.22);
      this.playTone(1046, 1046, 0.4, 'triangle', 0.18, 0.33);
    } else {
      // Búa đồ chơi "Bốp!" + lò xo "Boing!"
      this.playTone(280, 90, 0.14, 'square', 0.16, 0);
      this.playTone(220, 620, 0.26, 'sine', 0.18, 0.22);
      this.playTone(480, 260, 0.22, 'sine', 0.14, 0.38);
    }
  }
}

export const soundEngine = new CourtSoundEngine();
