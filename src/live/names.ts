import { containsBanned } from './bannedWords';

const DIGITS: Record<string, string> = {
  '0': 'không',
  '1': 'một',
  '2': 'hai',
  '3': 'ba',
  '4': 'bốn',
  '5': 'năm',
  '6': 'sáu',
  '7': 'bảy',
  '8': 'tám',
  '9': 'chín',
};

const NAME_STARTS = [
  'hoang', 'tuyet', 'thanh', 'trung', 'quang', 'minh', 'ngoc', 'phuc', 'xuan', 'quoc',
  'viet', 'tien', 'tuan', 'hong', 'duy', 'van', 'kim', 'hai', 'nam', 'lan', 'thao',
];

const MAX_WORDS = 5;

export function speakableName(nickname: string): string {
  if (!nickname) return 'bạn';
  let s = nickname
    .normalize('NFKC')
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ')
    .replace(/[^\p{L}\p{N}\s._-]/gu, ' ')
    .replace(/[._-]+/g, ' ')
    .replace(/(\p{L})(\p{N})/gu, '$1 $2')
    .replace(/(\p{N})(\p{L})/gu, '$1 $2')
    .trim();

  if (!s || containsBanned(s)) return 'bạn';

  const words = s
    .split(/\s+/)
    .flatMap((w) => {
      if (/^\d+$/.test(w)) return w.length <= 2 ? [w] : [...w].map((c) => DIGITS[c] || c);
      if (w.length <= 1) return [];
      const low = w.toLowerCase();
      for (const prefix of NAME_STARTS) {
        if (low.startsWith(prefix) && low.length - prefix.length >= 2) {
          return [w.slice(0, prefix.length), w.slice(prefix.length)];
        }
      }
      return [w];
    })
    .slice(0, MAX_WORDS);

  return words.length > 0 ? words.join(' ') : 'bạn';
}
