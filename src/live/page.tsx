import type { ControlPayload } from './types';

const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
export const IS_STAGE = params.get('view') === 'stage';
export const STAGE_ID = IS_STAGE
  ? `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  : '';

export async function emitTest(type: string, data: Record<string, unknown>) {
  const r = await fetch('/api/test/emit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, data }),
  });
  return r.json();
}

export async function sendControl(
  action: ControlPayload['action'],
  text?: string,
  data?: Record<string, unknown>,
) {
  const r = await fetch('/api/control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, text, data }),
  });
  return r.json();
}

export function getStageStudioUrl(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:3000/?view=stage';
  const port = window.location.port || (window.location.protocol === 'https:' ? '443' : '80');
  return `http://127.0.0.1:${port}/?view=stage`;
}
