import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { ControlEvent, TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import {
  cloneDefaultGiftRules,
  POPULAR_VI_TIKTOK_GIFTS,
  sanitizeGiftRules,
  toVietnameseGiftName,
} from '../src/game/giftConfig';
import type { GiftSkillRule, LiveStatus, TikTokGiftItem } from '../src/live/types';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const SETTINGS_FILE = path.join(ROOT_DIR, 'settings.json');
const CUSTOM_IMG_DIR = path.join(ROOT_DIR, 'public', 'img', 'custom');
fs.mkdirSync(CUSTOM_IMG_DIR, { recursive: true });

const app = express();

// Chặn DNS rebinding: chỉ cho phép Host/Origin nội bộ
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const isLocalHost = (raw?: string) => !!raw && LOCAL_HOSTS.has(raw.replace(/:\d+$/, '').toLowerCase());
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!isLocalHost(req.headers.host) || (origin && !isLocalHost(origin.replace(/^https?:\/\//, '')))) {
    return res.status(403).end();
  }
  next();
});

// Upload ảnh quà thủ công (giới hạn 2MB ảnh nhị phân, lưu tại /img/custom/...)
app.post('/api/upload-image', express.json({ limit: '4mb' }), (req, res) => {
  const dataUrl = String(req.body?.dataUrl || '');
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) {
    return res.status(400).json({ success: false, error: 'Định dạng ảnh không hợp lệ (chỉ hỗ trợ PNG, JPG, WEBP, GIF)' });
  }
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length === 0 || buf.length > 2 * 1024 * 1024) {
    return res.status(400).json({ success: false, error: 'Kích thước ảnh phải nhỏ hơn 2MB' });
  }
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const fileName = `gift_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  try {
    fs.writeFileSync(path.join(CUSTOM_IMG_DIR, fileName), buf);
    return res.json({ success: true, url: `/img/custom/${fileName}` });
  } catch (err) {
    return res.status(500).json({ success: false, error: `Không lưu được ảnh: ${String(err)}` });
  }
});

app.use(express.json({ limit: '1mb' }));
app.use('/img/game', express.static(path.join(ROOT_DIR, 'public', 'img', 'game')));
app.use('/img/custom', express.static(CUSTOM_IMG_DIR));

const emptyStatus = (): LiveStatus => ({
  isConnected: false,
  isConnecting: false,
  username: '',
  roomId: '',
  viewerCount: 0,
  totalLikes: 0,
  error: '',
});

let liveStatus: LiveStatus = emptyStatus();
let activeConn: TikTokLiveConnection | null = null;

interface PersistedSettings {
  tiktokUsername?: string;
  channelName?: string;
  mcSettings?: {
    enabled: boolean;
    voice: 'vi-VN-NamMinhNeural' | 'vi-VN-HoaiMyNeural';
    rate: number;
  };
  giftRules?: GiftSkillRule[];
  giftCatalog?: TikTokGiftItem[];
  giftSyncedAt?: number;
}

let settings: PersistedSettings = {};
let activeChannelName = 'kênh mình';
let activeMcSettings: NonNullable<PersistedSettings['mcSettings']> = {
  enabled: true,
  voice: 'vi-VN-NamMinhNeural',
  rate: 1.08,
};
let activeGiftRules: GiftSkillRule[] = cloneDefaultGiftRules();
let activeGiftCatalog: TikTokGiftItem[] = [...POPULAR_VI_TIKTOK_GIFTS];
let activeGiftSyncedAt: number | null = null;

try {
  const loaded = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) as PersistedSettings;
  if (loaded && typeof loaded === 'object') {
    settings = loaded;
    if (typeof loaded.channelName === 'string' && loaded.channelName.trim()) {
      activeChannelName = loaded.channelName.trim().slice(0, 40);
    }
    if (loaded.mcSettings && typeof loaded.mcSettings === 'object') {
      activeMcSettings = {
        enabled: loaded.mcSettings.enabled !== false,
        voice:
          loaded.mcSettings.voice === 'vi-VN-HoaiMyNeural'
            ? 'vi-VN-HoaiMyNeural'
            : 'vi-VN-NamMinhNeural',
        rate: Math.min(1.35, Math.max(0.85, Number(loaded.mcSettings.rate) || 1.08)),
      };
    }
    const rules = sanitizeGiftRules(loaded.giftRules);
    if (rules) activeGiftRules = rules;
    if (Array.isArray(loaded.giftCatalog) && loaded.giftCatalog.length > 0) {
      activeGiftCatalog = loaded.giftCatalog.slice(0, 1200);
    }
    if (typeof loaded.giftSyncedAt === 'number') {
      activeGiftSyncedAt = loaded.giftSyncedAt;
    }
  }
} catch {
  // Dùng cấu hình mặc định
}

function saveSettings(patch: Partial<PersistedSettings>): void {
  settings = { ...settings, ...patch };
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  } catch (err) {
    console.warn('Không lưu được settings.json:', err);
  }
}

// ---------- WebSocket Server (/ws) ----------
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
httpServer.on('upgrade', (req, socket, head) => {
  try {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname !== '/ws') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } catch {
    socket.destroy();
  }
});
const wsClients = new Set<WebSocket>();
let stageIds: string[] = [];
const speakerInfo = () => ({ id: stageIds[stageIds.length - 1] ?? null, count: stageIds.length });

function sendWs(ws: WebSocket, type: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function broadcastWs(type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload });
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(message);
      } catch {
        // Bỏ qua client đã ngắt
      }
    }
  }
}

// ---------- Microsoft Edge TTS (Qua WebSocket, fallback sang Web Speech API ở client nếu lỗi) ----------
const VALID_VOICES = new Set(['vi-VN-NamMinhNeural', 'vi-VN-HoaiMyNeural']);
const ttsCache = new Map<string, Buffer>();

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function generateEdgeTtsAudio(
  text: string,
  voiceName: string,
  rate: number,
  hype: boolean,
): Promise<Buffer> {
  const safeVoice = VALID_VOICES.has(voiceName) ? voiceName : 'vi-VN-NamMinhNeural';
  const clampedRate = Math.min(1.4, Math.max(0.75, Number(rate) || 1.05));
  const ratePct = Math.round((clampedRate - 1) * 100);
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
  const key = `${safeVoice}|${rateStr}|${hype ? '1' : '0'}|${text}`;

  const cached = ttsCache.get(key);
  if (cached) return cached;

  const tts = new MsEdgeTTS();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await tts.setMetadata(safeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapeXml(text), {
      rate: rateStr,
      pitch: hype ? '+2%' : '-2%',
      volume: hype ? '+25%' : '+0%',
    });
    const chunks: Buffer[] = [];
    const readTask = (async () => {
      for await (const chunk of audioStream) {
        chunks.push(chunk as Buffer);
      }
    })();
    const timeoutTask = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Edge TTS timeout')), 12_000);
    });
    await Promise.race([readTask, timeoutTask]);
    const buf = Buffer.concat(chunks);
    if (buf.length === 0) throw new Error('Edge TTS trả về âm thanh rỗng');

    ttsCache.set(key, buf);
    if (ttsCache.size > 150) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    return buf;
  } finally {
    clearTimeout(timer);
    tts.close();
  }
}

wss.on('connection', (ws, req) => {
  wsClients.add(ws);
  const reqUrl = new URL(req.url || '/ws', 'http://localhost');
  const stageId = String(reqUrl.searchParams.get('stageId') || '').slice(0, 40);
  if (stageId) {
    stageIds = [...stageIds.filter((x) => x !== stageId), stageId];
    broadcastWs('speaker', speakerInfo());
    broadcastWs('stage:count', { count: stageIds.length });
  } else {
    sendWs(ws, 'speaker', speakerInfo());
    sendWs(ws, 'stage:count', { count: stageIds.length });
  }
  sendWs(ws, 'tiktok:status', liveStatus);
  sendWs(ws, 'gifts:rules', { rules: activeGiftRules });
  sendWs(ws, 'control:init', {
    channelName: activeChannelName,
    mcSettings: activeMcSettings,
  });

  ws.on('message', async (raw) => {
    let msg: { type?: string; id?: string; text?: string; voice?: string; rate?: number; hype?: boolean };
    try {
      msg = JSON.parse(raw.toString()) as typeof msg;
    } catch {
      return;
    }

    if (msg.type === 'tts:speak') {
      const id = String(msg.id || '');
      const text = String(msg.text || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 480);
      if (!text) return;
      try {
        const audioBuffer = await generateEdgeTtsAudio(
          text,
          String(msg.voice || activeMcSettings.voice || 'vi-VN-NamMinhNeural'),
          Number(msg.rate) || activeMcSettings.rate || 1.08,
          Boolean(msg.hype),
        );
        sendWs(ws, 'tts:audio', {
          id,
          text,
          mimeType: 'audio/mpeg',
          base64: audioBuffer.toString('base64'),
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        console.warn('[EdgeTTS] Fallback sang Web Speech:', reason);
        sendWs(ws, 'tts:fallback', { id, text, reason });
      }
    }
  });

  ws.on('close', () => {
    wsClients.delete(ws);
    if (stageId) {
      stageIds = stageIds.filter((x) => x !== stageId);
      broadcastWs('speaker', speakerInfo());
      broadcastWs('stage:count', { count: stageIds.length });
    }
  });
});

// ---------- Đọc dữ liệu TikTok ----------
const userOf = (data: any) =>
  String(data?.user?.displayId || data?.user?.uniqueId || data?.uniqueId || 'khan-gia');
const nickOf = (data: any) =>
  String(data?.user?.nickname || data?.nickname || data?.uniqueId || 'Khán Giả');

function avatarOf(data: any): string {
  const user = data?.user;
  const images = [
    user?.avatarThumb,
    user?.avatarMedium,
    user?.avatarLarge,
    user?.profilePictureUrl,
    user?.avatar,
    data?.profilePictureUrl,
    data?.avatar,
  ];
  for (const image of images) {
    const candidates: unknown[] =
      typeof image === 'string'
        ? [image]
        : [
            ...(Array.isArray(image?.urlList) ? image.urlList : []),
            ...(Array.isArray(image?.urls) ? image.urls : []),
            image?.url,
          ];
    for (const c of candidates) {
      if (typeof c !== 'string') continue;
      const trimmed = c.trim();
      const url = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
      if (/^https?:\/\//i.test(url)) return url;
    }
  }
  return '';
}

function cleanTikTokUsername(raw: unknown): string {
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

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null) {
    const e = err as Record<string, unknown>;
    if (typeof e.message === 'string') return e.message;
    if (typeof e.error === 'string') return e.error;
    try {
      const json = JSON.stringify(err);
      if (json && json !== '{}') return json;
    } catch {
      // Bỏ qua
    }
  }
  return String(err);
}

app.get('/api/tiktok/status', (_req, res) => {
  res.json({ success: true, data: liveStatus, savedUsername: settings.tiktokUsername || '' });
});

app.post('/api/tiktok/connect', async (req, res) => {
  const cleanUser = cleanTikTokUsername(req.body?.username);
  if (!cleanUser) {
    return res.status(400).json({ success: false, error: 'Vui lòng nhập TikTok Username hợp lệ.' });
  }

  saveSettings({ tiktokUsername: cleanUser });

  if (activeConn) {
    try {
      activeConn.disconnect();
    } catch {
      // Bỏ qua
    }
    activeConn = null;
  }

  liveStatus = { ...emptyStatus(), isConnecting: true, username: cleanUser };
  broadcastWs('tiktok:status', liveStatus);

  const conn = new TikTokLiveConnection(cleanUser, {
    processInitialData: true,
    enableExtendedGiftInfo: false,
  });
  conn.webClient.clientParams.app_language = 'vi-VN';
  conn.webClient.clientParams.webcast_language = 'vi-VN';

  conn.on(ControlEvent.CONNECTED, (state: { roomId?: string }) => {
    console.log(`[TikTok] Đã kết nối @${cleanUser}, phòng ${state?.roomId || ''}`);
    liveStatus = {
      ...liveStatus,
      isConnected: true,
      isConnecting: false,
      roomId: state?.roomId || '',
      error: '',
    };
    broadcastWs('tiktok:status', liveStatus);
  });

  conn.on(ControlEvent.DISCONNECTED, () => {
    if (activeConn === conn) {
      liveStatus = {
        ...liveStatus,
        isConnected: false,
        isConnecting: false,
        error: 'Mất kết nối với phiên live TikTok.',
      };
      broadcastWs('tiktok:status', liveStatus);
    }
  });

  conn.on(WebcastEvent.STREAM_END, () => {
    liveStatus = {
      ...liveStatus,
      isConnected: false,
      isConnecting: false,
      error: 'Phiên live đã kết thúc.',
    };
    broadcastWs('tiktok:status', liveStatus);
  });

  conn.on(WebcastEvent.CHAT, (data: any) => {
    broadcastWs('tiktok:chat', {
      username: userOf(data),
      nickname: nickOf(data),
      comment: String(data?.content || data?.comment || ''),
      avatar: avatarOf(data),
      timestamp: Date.now(),
    });
  });

  const streakCounts = new Map<string, number>();
  const giftMessages = new Set<string>();
  conn.on(WebcastEvent.GIFT, (data: any) => {
    const username = userOf(data);
    const giftId = Number(data?.giftId) || 0;
    const isStreakable = (data?.gift?.type ?? data?.giftDetails?.giftType ?? data?.giftType) === 1;
    const count = Math.floor(Number(data?.repeatCount));
    const total = Number.isSafeInteger(count) && count > 0 ? count : 1;
    const messageId = String(data?.common?.msgId || data?.msgId || '');
    if (messageId && messageId !== '0') {
      const msgKey = `${messageId}_${total}_${Boolean(data?.repeatEnd)}`;
      if (giftMessages.has(msgKey)) return;
      giftMessages.add(msgKey);
      if (giftMessages.size > 2048) {
        const first = giftMessages.values().next().value;
        if (first) giftMessages.delete(first);
      }
    }

    const group = String(data?.groupId || '');
    const hasGroup = group !== '' && group !== '0';
    const streakKey = `${username}_${giftId}_${hasGroup ? group : ''}`;
    const previous = isStreakable ? streakCounts.get(streakKey) || 0 : 0;
    const delta = total - previous;

    if (isStreakable) {
      if (hasGroup || !data?.repeatEnd) {
        streakCounts.set(streakKey, Math.max(total, previous));
        if (streakCounts.size > 2048) {
          const firstKey = streakCounts.keys().next().value;
          if (firstKey) streakCounts.delete(firstKey);
        }
      } else {
        streakCounts.delete(streakKey);
      }
    }
    if (delta <= 0) return;

    const rawGiftName = String(data?.gift?.name || data?.giftDetails?.giftName || data?.giftName || 'Quà Tặng');
    const catalogMatch = activeGiftCatalog.find(
      (g) => (giftId > 0 && g.id === giftId) || g.name.toLowerCase() === toVietnameseGiftName(rawGiftName).toLowerCase(),
    );
    const rawIconUrl = String(
      data?.gift?.icon?.url_list?.[0] ||
        data?.gift?.image?.url_list?.[0] ||
        data?.giftDetails?.giftImage?.url_list?.[0] ||
        catalogMatch?.iconUrl ||
        '',
    );
    broadcastWs('tiktok:gift', {
      username,
      nickname: nickOf(data),
      giftName: toVietnameseGiftName(rawGiftName),
      rawGiftName,
      giftId,
      diamondCount: Number(
        data?.gift?.diamondCount ||
          data?.diamondCount ||
          data?.giftDetails?.diamondCount ||
          catalogMatch?.diamondCount ||
          1,
      ),
      repeatCount: delta,
      iconUrl: rawIconUrl || undefined,
      avatar: avatarOf(data),
      timestamp: Date.now(),
    });
  });

  conn.on(WebcastEvent.LIKE, (data: any) => {
    if (typeof data?.totalLikeCount === 'number') {
      liveStatus.totalLikes = data.totalLikeCount;
    }
    broadcastWs('tiktok:like', {
      username: userOf(data),
      nickname: nickOf(data),
      avatar: avatarOf(data),
      likeCount: Number(data?.likeCount) || 1,
      totalLikes: liveStatus.totalLikes,
    });
  });

  conn.on(WebcastEvent.MEMBER, (data: any) => {
    broadcastWs('tiktok:member', {
      username: userOf(data),
      nickname: nickOf(data),
      avatar: avatarOf(data),
      timestamp: Date.now(),
    });
  });

  conn.on(WebcastEvent.FOLLOW, (data: any) => {
    broadcastWs('tiktok:follow', {
      username: userOf(data),
      nickname: nickOf(data),
      avatar: avatarOf(data),
      timestamp: Date.now(),
    });
  });

  conn.on(WebcastEvent.SHARE, (data: any) => {
    broadcastWs('tiktok:share', {
      username: userOf(data),
      nickname: nickOf(data),
      avatar: avatarOf(data),
      timestamp: Date.now(),
    });
  });

  conn.on(WebcastEvent.ROOM_USER, (data: any) => {
    if (typeof data?.viewerCount === 'number') {
      liveStatus.viewerCount = data.viewerCount;
      broadcastWs('tiktok:roomUser', { viewerCount: data.viewerCount });
    }
  });

  conn.on(ControlEvent.ERROR, (err: unknown) => {
    const msg = formatError(err);
    liveStatus.error = msg;
    broadcastWs('tiktok:status', liveStatus);
  });

  activeConn = conn;

  try {
    const live = await conn.fetchIsLive().catch(() => true);
    if (!live) {
      throw new Error(`Tài khoản @${cleanUser} hiện chưa bật phát trực tiếp.`);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const state = await Promise.race([
      conn.connect(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Quá thời gian kết nối phòng live (30 giây).')), 30_000);
      }),
    ]).finally(() => clearTimeout(timer));
    return res.json({ success: true, roomId: state?.roomId || '' });
  } catch (err) {
    const msg = formatError(err);
    if (activeConn === conn) {
      try {
        conn.disconnect();
      } catch {
        // Bỏ qua
      }
      activeConn = null;
      liveStatus = { ...liveStatus, isConnected: false, isConnecting: false, error: msg };
      broadcastWs('tiktok:status', liveStatus);
    }
    return res.status(400).json({ success: false, error: msg });
  }
});

app.post('/api/tiktok/disconnect', (_req, res) => {
  try {
    activeConn?.disconnect();
  } catch {
    // Bỏ qua
  }
  activeConn = null;
  liveStatus = emptyStatus();
  broadcastWs('tiktok:status', liveStatus);
  res.json({ success: true });
});

// ---------- Đồng bộ quà TikTok (/api/sync-gifts) ----------
function normalizeTikTokGifts(rawList: any[]): TikTokGiftItem[] {
  const byId = new Map<number, TikTokGiftItem>();
  for (const item of rawList) {
    const id = Number(item?.id);
    const rawName = String(item?.name || '').trim();
    if (!id || !rawName) continue;
    const name = toVietnameseGiftName(rawName);
    const iconUrl = String(item?.icon?.url_list?.[0] || item?.image?.url_list?.[0] || '');
    const diamondCount = Math.max(0, Math.round(Number(item?.diamond_count) || 0));
    const description = String(item?.describe || '').trim() || undefined;
    if (!byId.has(id)) {
      byId.set(id, { id, name, diamondCount, iconUrl, description });
    }
  }
  return [...byId.values()].sort((a, b) => a.diamondCount - b.diamondCount || a.name.localeCompare(b.name, 'vi'));
}

async function handleSyncGifts(_req: express.Request, res: express.Response) {
  let raw: any[] = [];
  let source: 'live' | 'tiktok-api' | 'builtin' = 'builtin';

  if (activeConn && liveStatus.isConnected) {
    try {
      const fn = (activeConn as any).getAvailableGifts || activeConn.fetchAvailableGifts;
      if (typeof fn === 'function') {
        raw = await fn.call(activeConn);
        if (Array.isArray(raw) && raw.length > 0) source = 'live';
      }
    } catch {
      raw = [];
    }
  }

  if (!Array.isArray(raw) || raw.length === 0) {
    try {
      const client = new TikTokLiveConnection('tiktok', {});
      const resp = await client.webClient.getJsonObjectFromWebcastApi(
        'gift/list/',
        {
          ...client.webClient.clientParams,
          app_language: 'vi-VN',
          webcast_language: 'vi-VN',
        },
        false,
      );
      if (Array.isArray(resp?.data?.gifts) && resp.data.gifts.length > 0) {
        raw = resp.data.gifts;
        source = 'tiktok-api';
      }
    } catch {
      raw = [];
    }
  }

  const normalized = Array.isArray(raw) && raw.length > 0 ? normalizeTikTokGifts(raw) : [];
  const catalog = normalized.length > 0 ? normalized : [...POPULAR_VI_TIKTOK_GIFTS];
  const syncedAt = Date.now();

  activeGiftCatalog = catalog;
  activeGiftSyncedAt = syncedAt;
  saveSettings({ giftCatalog: catalog, giftSyncedAt: syncedAt });

  return res.json({
    success: true,
    source,
    count: catalog.length,
    syncedAt,
    catalog,
    rules: activeGiftRules,
  });
}

app.get('/api/sync-gifts', handleSyncGifts);
app.post('/api/sync-gifts', handleSyncGifts);

app.get('/api/gifts', (_req, res) => {
  res.json({
    success: true,
    rules: activeGiftRules,
    catalog: activeGiftCatalog,
    syncedAt: activeGiftSyncedAt,
  });
});

app.post('/api/gifts', (req, res) => {
  const { rules, reset } = req.body || {};
  const next = reset ? cloneDefaultGiftRules() : sanitizeGiftRules(rules);
  if (!next) {
    return res.status(400).json({ success: false, error: 'Cấu hình quà không hợp lệ.' });
  }
  activeGiftRules = next;
  saveSettings({ giftRules: next });
  broadcastWs('gifts:rules', { rules: next });
  return res.json({ success: true, rules: next });
});

const VALID_CONTROL_ACTIONS = new Set([
  'speak',
  'setMc',
  'setChannelName',
  'setRoundLength',
  'jumpPhase',
  'newRound',
  'resetSession',
  'testVerdict',
  'forceCharge',
  'setGraphics',
  'setVolumes',
]);

app.get('/api/tts', async (req, res) => {
  try {
    const text = String(req.query.text || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 480);
    if (!text) return res.status(400).json({ error: 'Thiếu nội dung đọc.' });
    const voice = String(req.query.voice || activeMcSettings.voice || 'vi-VN-NamMinhNeural');
    const rate = Number(req.query.rate) || activeMcSettings.rate || 1.08;
    const hype = req.query.hype === '1';
    const buf = await generateEdgeTtsAudio(text, voice, rate, hype);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buf);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return res.status(503).json({ error: `Không tạo được mẫu giọng Edge TTS: ${reason}` });
  }
});

app.post('/api/control', (req, res) => {
  const { action, text, data } = req.body || {};
  if (!VALID_CONTROL_ACTIONS.has(action)) {
    return res.status(400).json({ success: false, error: 'Lệnh điều khiển không hợp lệ.' });
  }
  const cleanText = typeof text === 'string' ? text.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 400) : undefined;
  if (action === 'speak' && !cleanText) {
    return res.status(400).json({ success: false, error: 'Vui lòng nhập nội dung cần đọc.' });
  }
  if (action === 'setChannelName') {
    if (!cleanText) return res.status(400).json({ success: false, error: 'Chưa nhập tên kênh.' });
    activeChannelName = cleanText.slice(0, 40);
    saveSettings({ channelName: activeChannelName });
  }
  if (action === 'setMc' && data && typeof data === 'object') {
    activeMcSettings = {
      enabled: data.enabled !== undefined ? Boolean(data.enabled) : activeMcSettings.enabled,
      voice:
        data.voice === 'vi-VN-HoaiMyNeural'
          ? 'vi-VN-HoaiMyNeural'
          : data.voice === 'vi-VN-NamMinhNeural'
            ? 'vi-VN-NamMinhNeural'
            : activeMcSettings.voice,
      rate: data.rate !== undefined ? Math.min(1.35, Math.max(0.85, Number(data.rate) || 1.08)) : activeMcSettings.rate,
    };
    saveSettings({ mcSettings: activeMcSettings });
  }
  broadcastWs('control', { action, text: cleanText, data });
  return res.json({ success: true, clients: wsClients.size, stages: stageIds.length });
});

app.post('/api/test/emit', (req, res) => {
  const { type, data } = req.body || {};
  if (!['chat', 'gift', 'like', 'member', 'follow', 'share'].includes(type)) {
    return res.status(400).json({ success: false, error: 'Loại sự kiện không hợp lệ.' });
  }
  const payload = { timestamp: Date.now(), avatar: '', ...(data || {}) };
  broadcastWs(`tiktok:${type}`, payload);
  return res.json({ success: true });
});

// ---------- Khởi động server ----------
const PORT_TRIES = 15;

function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.connect(port, '127.0.0.1');
    sock.setTimeout(450);
    sock.once('connect', () => {
      sock.destroy();
      resolve(true);
    });
    sock.once('timeout', () => {
      sock.destroy();
      resolve(false);
    });
    sock.once('error', () => resolve(false));
  });
}

async function listenFreePort(server: http.Server, startPort: number): Promise<number> {
  for (let p = startPort; p < startPort + PORT_TRIES; p++) {
    if (await isPortInUse(p)) continue;
    const bound = await new Promise<boolean>((resolve, reject) => {
      const onErr = (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') resolve(false);
        else reject(err);
      };
      server.once('error', onErr);
      server.listen(p, '127.0.0.1', () => {
        server.off('error', onErr);
        resolve(true);
      });
    });
    if (bound) return p;
  }
  throw new Error(`Các cổng từ ${startPort} đến ${startPort + PORT_TRIES - 1} đều đang bận.`);
}

async function bootstrap() {
  const port = await listenFreePort(httpServer, PORT);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const liveMode = process.env.LIVE_MODE === '1';
    const vite = await createServer({
      root: ROOT_DIR,
      server: liveMode
        ? { middlewareMode: true, hmr: false, ws: false }
        : { middlewareMode: true, hmr: { server: httpServer } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  const url = `http://localhost:${port}`;
  const stageStudio = `http://127.0.0.1:${port}/?view=stage`;
  console.log('');
  console.log('======================================================');
  console.log('  PHIEN TOA HON LOAN - XU AN LIVESTREAM (LIGHT THEME)');
  console.log(`  Giao dien chinh : ${url}`);
  console.log(`  Khung Live 9:16 : ${stageStudio}  (864x1536)`);
  console.log('======================================================');
  console.log('');

  if (process.env.OPEN_BROWSER === '1' && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  }
}

bootstrap().catch((err) => {
  console.error('Lỗi khởi động server:', err);
  process.exit(1);
});
