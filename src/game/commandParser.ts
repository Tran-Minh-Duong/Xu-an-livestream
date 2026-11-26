import { containsBanned } from '../live/bannedWords';
import { speakableName } from '../live/names';

export type ParsedCourtCommand =
  | { kind: 'join' }
  | { kind: 'voteInnocent' }
  | { kind: 'voteGuilty' }
  | { kind: 'appeal' };

export function stripVietnameseDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function containsProfanity(text: string): boolean {
  return containsBanned(text);
}

export function sanitizePlayerName(nickname: string, username?: string): string {
  const cleanNick = String(nickname || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cleanUser = String(username || '').replace(/^@/, '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();

  if (cleanNick && !containsBanned(cleanNick)) {
    return cleanNick.slice(0, 22);
  }
  if (cleanUser && !containsBanned(cleanUser)) {
    return cleanUser.slice(0, 22);
  }
  return 'Công Dân Ẩn Danh';
}

export function speakablePlayerName(nickname: string, username?: string): string {
  const spoken = speakableName(nickname);
  if (spoken !== 'bạn') return spoken;
  const fromUser = speakableName(String(username || '').replace(/^@/, ''));
  return fromUser !== 'bạn' ? fromUser : 'công dân';
}

/**
 * Phân tích bình luận thành lệnh game:
 * - `len` -> ứng cử lên ghế Bị Cáo
 * - `1` hoặc `votoi` -> bỏ phiếu Phe Thiên Thần (Vô Tội)
 * - `2` hoặc `cotoi` -> bỏ phiếu Phe Ác Quỷ (Có Tội)
 * - `bao` -> Bị cáo kêu oan
 * Chấp nhận viết thường, viết hoa, khoảng trắng thừa và có dấu/không dấu.
 */
export function parseCourtCommand(rawComment: string): ParsedCourtCommand | null {
  if (!rawComment) return null;

  const cleaned = stripVietnameseDiacritics(rawComment)
    .toLowerCase()
    .replace(/[!.,?;:~`"'\[\]()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;

  const compact = cleaned.replace(/\s+/g, '');

  if (compact === 'len') {
    return { kind: 'join' };
  }
  if (compact === '1' || compact === 'votoi') {
    return { kind: 'voteInnocent' };
  }
  if (compact === '2' || compact === 'cotoi') {
    return { kind: 'voteGuilty' };
  }
  if (compact === 'bao' || compact === 'keooan') {
    return { kind: 'appeal' };
  }

  return null;
}
