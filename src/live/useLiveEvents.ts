import { useEffect, useRef, useState } from 'react';
import { loadGiftRules, saveGiftRules } from '../game/giftConfig';
import { judgeVoice } from '../game/ttsClient';
import { IS_STAGE, STAGE_ID, emitTest, sendControl } from './page';
import type {
  ChatEvent,
  ControlPayload,
  GiftEvent,
  GiftSkillRule,
  LikeEvent,
  LiveStatus,
  McSettings,
  ViewerEvent,
} from './types';

export interface LiveHandlers {
  onChat?: (ev: ChatEvent) => void;
  onGift?: (ev: GiftEvent) => void;
  onLike?: (ev: LikeEvent) => void;
  onMember?: (ev: ViewerEvent) => void;
  onFollow?: (ev: ViewerEvent) => void;
  onShare?: (ev: ViewerEvent) => void;
  onGiftsUpdated?: (rules: GiftSkillRule[]) => void;
  onControl?: (ctrl: ControlPayload) => void;
  onMcSync?: (mc: McSettings) => void;
  onChannelNameSync?: (name: string) => void;
  onSpeakerChange?: (isSpeaker: boolean) => void;
}

export const emitTestEvent = emitTest;
export const sendControlAction = (
  action: ControlPayload['action'],
  options: { text?: string; data?: Record<string, unknown> } = {},
) => sendControl(action, options.text, options.data);

export function useLiveEvents(handlers: LiveHandlers) {
  const [status, setStatus] = useState<LiveStatus>({
    isConnected: false,
    isConnecting: false,
    username: '',
    roomId: '',
    viewerCount: 0,
    totalLikes: 0,
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(false);
  const [stageCount, setStageCount] = useState(0);
  const [channelName, setChannelName] = useState('kênh mình');
  const [giftRules, setGiftRules] = useState<GiftSkillRule[]>(() => loadGiftRules());
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | undefined;

    const connectWs = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const query = IS_STAGE ? `?stageId=${encodeURIComponent(STAGE_ID)}` : '';
      const url = `${protocol}//${window.location.host}/ws${query}`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (disposed) return;
        setWsConnected(true);
        judgeVoice.setWsSender((payload) => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(payload));
            return true;
          }
          return false;
        });
      };

      ws.onmessage = (evt) => {
        let msg: { type?: string; payload?: any };
        try {
          msg = JSON.parse(String(evt.data || ''));
        } catch {
          return;
        }
        if (!msg?.type) return;

        switch (msg.type) {
          case 'tiktok:status':
            if (msg.payload) setStatus(msg.payload as LiveStatus);
            break;
          case 'speaker': {
            const active = IS_STAGE && !!msg.payload?.id && msg.payload.id === STAGE_ID;
            setIsSpeaker(active);
            if (typeof msg.payload?.count === 'number') setStageCount(msg.payload.count);
            handlersRef.current.onSpeakerChange?.(active);
            break;
          }
          case 'stage:count':
            if (typeof msg.payload?.count === 'number') setStageCount(msg.payload.count);
            break;
          case 'tiktok:roomUser':
            if (typeof msg.payload?.viewerCount === 'number') {
              setStatus((prev) => ({ ...prev, viewerCount: msg.payload.viewerCount }));
            }
            break;
          case 'tiktok:chat':
            handlersRef.current.onChat?.(msg.payload as ChatEvent);
            break;
          case 'tiktok:gift':
            handlersRef.current.onGift?.(msg.payload as GiftEvent);
            break;
          case 'tiktok:like':
            if (typeof msg.payload?.totalLikes === 'number') {
              setStatus((prev) => ({ ...prev, totalLikes: msg.payload.totalLikes }));
            }
            handlersRef.current.onLike?.(msg.payload as LikeEvent);
            break;
          case 'tiktok:member':
            handlersRef.current.onMember?.(msg.payload as ViewerEvent);
            break;
          case 'tiktok:follow':
            handlersRef.current.onFollow?.(msg.payload as ViewerEvent);
            break;
          case 'tiktok:share':
            handlersRef.current.onShare?.(msg.payload as ViewerEvent);
            break;
          case 'gifts:rules':
            if (Array.isArray(msg.payload?.rules)) {
              const saved = saveGiftRules(msg.payload.rules);
              setGiftRules(saved);
              handlersRef.current.onGiftsUpdated?.(saved);
            }
            break;
          case 'control:init':
            if (typeof msg.payload?.channelName === 'string') {
              setChannelName(msg.payload.channelName);
              handlersRef.current.onChannelNameSync?.(msg.payload.channelName);
            }
            if (msg.payload?.mcSettings) {
              judgeVoice.updateSettings(msg.payload.mcSettings);
              handlersRef.current.onMcSync?.(judgeVoice.getSettings());
            }
            break;
          case 'control':
            if (msg.payload?.action === 'setChannelName' && msg.payload.text) {
              setChannelName(msg.payload.text);
              handlersRef.current.onChannelNameSync?.(msg.payload.text);
            }
            if (msg.payload?.action === 'setMc' && msg.payload.data) {
              judgeVoice.updateSettings(msg.payload.data);
              handlersRef.current.onMcSync?.(judgeVoice.getSettings());
            }
            handlersRef.current.onControl?.(msg.payload as ControlPayload);
            break;
          case 'tts:audio':
            judgeVoice.handleServerAudio(msg.payload || {});
            break;
          case 'tts:fallback':
            judgeVoice.handleServerFallback(msg.payload || {});
            break;
          default:
            break;
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        judgeVoice.setWsSender(null);
        reconnectTimer = window.setTimeout(connectWs, 2000);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connectWs();

    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      judgeVoice.setWsSender(null);
      ws?.close();
    };
  }, []);

  return { status, wsConnected, isSpeaker, stageCount, channelName, giftRules, setGiftRules, isStage: IS_STAGE };
}
