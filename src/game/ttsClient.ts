import type { McSettings } from '../live/types';

interface QueuedSpeech {
  id: string;
  text: string;
  priority: boolean;
  hype: boolean;
  createdAt: number;
}

interface PendingServerSpeech {
  item: QueuedSpeech;
  timer: number;
  resolve: () => void;
}

class JudgeVoiceClient {
  private settings: McSettings = {
    enabled: true,
    voice: 'vi-VN-NamMinhNeural',
    rate: 1.08,
    volume: 1,
  };
  private queue: QueuedSpeech[] = [];
  private speaking = false;
  private wsSender: ((payload: Record<string, unknown>) => boolean) | null = null;
  private pendingMap = new Map<string, PendingServerSpeech>();
  private currentAudio: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private seq = 0;

  public setWsSender(sender: ((payload: Record<string, unknown>) => boolean) | null): void {
    this.wsSender = sender;
  }

  public getSettings(): McSettings {
    return { ...this.settings };
  }

  public updateSettings(patch: Partial<McSettings>): void {
    this.settings = { ...this.settings, ...patch };
    if (!this.settings.enabled) {
      this.stop();
    }
  }

  public speak(text: string, options: { priority?: boolean; hype?: boolean } = {}): void {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!this.settings.enabled || !clean) return;

    const item: QueuedSpeech = {
      id: `tts_${Date.now().toString(36)}_${++this.seq}`,
      text: clean,
      priority: Boolean(options.priority),
      hype: Boolean(options.hype),
      createdAt: Date.now(),
    };

    if (item.priority) {
      // Cắt bớt câu thường đang chờ để ưu tiên đọc tuyên án / khai đình
      this.queue = this.queue.filter((q) => q.priority).slice(-2);
      this.queue.push(item);
    } else {
      if (this.queue.length >= 4) return;
      this.queue.push(item);
    }

    void this.flush();
  }

  public handleServerAudio(msg: { id?: string; mimeType?: string; base64?: string }): void {
    const id = String(msg.id || '');
    const pending = this.pendingMap.get(id);
    if (!pending) return;
    window.clearTimeout(pending.timer);
    this.pendingMap.delete(id);

    if (!this.settings.enabled || !msg.base64) {
      pending.resolve();
      return;
    }

    void this.playBase64Audio(msg.base64, msg.mimeType || 'audio/mpeg', pending.item.text).finally(() => {
      pending.resolve();
    });
  }

  public handleServerFallback(msg: { id?: string; text?: string }): void {
    const id = String(msg.id || '');
    const pending = this.pendingMap.get(id);
    if (!pending) return;
    window.clearTimeout(pending.timer);
    this.pendingMap.delete(id);

    if (!this.settings.enabled) {
      pending.resolve();
      return;
    }
    void this.speakWithBrowser(pending.item.text).finally(() => {
      pending.resolve();
    });
  }

  public stop(): void {
    this.queue = [];
    for (const [, pending] of this.pendingMap) {
      window.clearTimeout(pending.timer);
      pending.resolve();
    }
    this.pendingMap.clear();
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.src = '';
      } catch {
        // Bỏ qua
      }
      this.currentAudio = null;
    }
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.speaking = false;
  }

  private async flush(): Promise<void> {
    if (this.speaking || this.queue.length === 0) return;

    const now = Date.now();
    while (this.queue.length > 0 && now - this.queue[0].createdAt > 14_000) {
      this.queue.shift();
    }
    const next = this.queue.shift();
    if (!next) return;

    this.speaking = true;
    try {
      await this.requestOrFallback(next);
    } finally {
      this.speaking = false;
      if (this.queue.length > 0) {
        void this.flush();
      }
    }
  }

  private requestOrFallback(item: QueuedSpeech): Promise<void> {
    const sent = this.wsSender?.({
      type: 'tts:speak',
      id: item.id,
      text: item.text,
      voice: this.settings.voice,
      rate: this.settings.rate,
      hype: item.hype,
    });

    if (!sent) {
      return this.speakWithBrowser(item.text);
    }

    return new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => {
        if (this.pendingMap.has(item.id)) {
          this.pendingMap.delete(item.id);
          void this.speakWithBrowser(item.text).finally(resolve);
        } else {
          resolve();
        }
      }, 4500);

      this.pendingMap.set(item.id, { item, timer, resolve });
    });
  }

  private playBase64Audio(base64: string, mimeType: string, fallbackText: string): Promise<void> {
    return new Promise((resolve) => {
      try {
        const bin = atob(base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mimeType });
        const url = URL.createObjectURL(blob);
        if (this.currentObjectUrl) URL.revokeObjectURL(this.currentObjectUrl);
        this.currentObjectUrl = url;

        const audio = new Audio(url);
        audio.volume = Math.max(0, Math.min(1, Number(this.settings.volume ?? 1)));
        this.currentAudio = audio;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(guard);
          if (this.currentObjectUrl === url) {
            URL.revokeObjectURL(url);
            this.currentObjectUrl = null;
          }
          if (this.currentAudio === audio) {
            this.currentAudio = null;
          }
          resolve();
        };

        const guard = window.setTimeout(finish, 12_000);
        audio.onended = finish;
        audio.onerror = () => {
          window.clearTimeout(guard);
          if (!done) {
            done = true;
            void this.speakWithBrowser(fallbackText).finally(resolve);
          }
        };
        void audio.play().catch(() => {
          window.clearTimeout(guard);
          if (!done) {
            done = true;
            void this.speakWithBrowser(fallbackText).finally(resolve);
          }
        });
      } catch {
        void this.speakWithBrowser(fallbackText).finally(resolve);
      }
    });
  }

  private speakWithBrowser(text: string): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(guard);
        resolve();
      };
      const guard = window.setTimeout(finish, 10_000);

      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'vi-VN';
        utter.rate = this.settings.rate;
        utter.volume = Math.max(0, Math.min(1, Number(this.settings.volume ?? 1)));
        const voices = window.speechSynthesis.getVoices();
        const viVoice =
          voices.find((v) => v.lang.toLowerCase() === 'vi-vn' && /namminh|hoaimy|google/i.test(v.name)) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
        if (viVoice) utter.voice = viVoice;
        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);
      } catch {
        finish();
      }
    });
  }
}

export const judgeVoice = new JudgeVoiceClient();
