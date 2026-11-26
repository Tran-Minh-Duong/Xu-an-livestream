export type WishTopic = 'exam' | 'health' | 'love' | 'family' | 'work' | 'wealth' | 'peace';

const WISH_PATTERNS: [WishTopic, RegExp][] = [
  ['exam', /\b(thi cử|đậu đại học|đỗ đại học|thi tốt)\b/i],
  ['health', /\b(sức khỏe|khỏe mạnh|bình an|hết ốm)\b/i],
  ['love', /\b(có người yêu|thoát ế|tỏ tình|hạnh phúc)\b/i],
  ['family', /\b(gia đình|bố mẹ|mẹ khỏe|cha mẹ)\b/i],
  ['work', /\b(công việc|thăng chức|làm ăn|chốt đơn)\b/i],
  ['wealth', /\b(phát tài|giàu sang|trúng số|tài lộc|may mắn)\b/i],
  ['peace', /\b(vui vẻ|bình yên|an lành|mọi điều tốt)\b/i],
];

export function detectWish(comment: string): WishTopic | null {
  const clean = String(comment || '').trim();
  if (clean.length < 4 || clean.length > 100) return null;
  for (const [topic, regex] of WISH_PATTERNS) {
    if (regex.test(clean)) return topic;
  }
  return null;
}

export function makeCooldown(ms: number) {
  const last = new Map<string, number>();
  return (key: string, now = Date.now()) => {
    if (now - (last.get(key) ?? 0) < ms) return false;
    last.set(key, now);
    return true;
  };
}

export class BatchAnnouncer {
  private names: { key: string; name: string }[] = [];
  private dropped = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private intervalMs: number,
    private perBatch: number,
    private isBusy: () => boolean,
    private flush: (names: string[], more: number) => void,
  ) {}

  add(key: string, name: string): void {
    if (this.names.some((x) => x.key === key)) return;
    if (this.names.length >= 60) {
      this.dropped += 1;
      return;
    }
    this.names.push({ key, name });
    if (!this.timer) {
      this.timer = setInterval(() => this.tick(), this.intervalMs);
    }
  }

  clear(): void {
    this.names = [];
    this.dropped = 0;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private tick(): void {
    if (this.names.length && this.isBusy()) return;
    const crowded = this.names.length > this.perBatch * 2;
    const batch = crowded ? this.names.slice(-this.perBatch) : this.names.splice(0, this.perBatch);
    const more = crowded ? this.names.length - this.perBatch + this.dropped : 0;
    if (crowded) this.names = [];
    this.dropped = 0;
    if (batch.length) this.flush(batch.map((b) => b.name), more);
    if (!this.names.length && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
