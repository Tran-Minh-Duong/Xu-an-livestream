const BANNED_TOKENS = new Set([
  'lồn', 'lìn', 'cặc', 'buồi', 'đéo', 'địt', 'đụ', 'đĩ', 'cứt', 'đm', 'đmm', 'đcm', 'đkm',
  'dm', 'dmm', 'dcm', 'dkm', 'vcl', 'vkl', 'vcc', 'vl', 'cc', 'cl', 'clm', 'clgt', 'loz', 'dit', 'djt',
  'ditme', 'dume', 'cmm', 'cac', 'lon', 'l0n', 'buoi', 'du', 'cut',
  'fuck', 'fck', 'fuk', 'shit', 'bitch', 'dick', 'cock', 'pussy', 'cunt', 'slut', 'whore', 'asshole',
  'nigger', 'nigga', 'sex', 'sexy', 'porn', 'nude', 'xxx', 'cave', 'giết', 'chém', 'casino', 'scam',
]);

const BANNED_PHRASES = [
  'địt mẹ', 'đụ má', 'đù má', 'đéo mẹ', 'con đĩ', 'dit me', 'du ma', 'ditme', 'duma', 'dume',
  'ditconme', 'djtme', 'concho', 'matday', 'occho', 'caiconcac', 'cailon',
  'ma túy', 'ma tuý', 'thuốc lắc', 'cần sa', 'cá độ', 'lô đề', 'cờ bạc', 'chuyển khoản', 'lừa đảo',
];

function stripBasic(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

const normalize = (text: string) => text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
const tokensOf = (text: string) => normalize(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

export function containsBanned(text: string): boolean {
  if (!text) return false;
  const tokens = tokensOf(text);
  if (tokens.some((t) => BANNED_TOKENS.has(t))) return true;

  const asciiNorm = stripBasic(text)
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');

  const asciiTokens = asciiNorm.split(/[^a-z0-9]+/).filter(Boolean);
  if (asciiTokens.some((t) => BANNED_TOKENS.has(t))) return true;

  const compactAscii = asciiNorm.replace(/[^a-z0-9]/g, '');
  if (BANNED_TOKENS.has(compactAscii)) return true;

  const compactOrig = text.normalize('NFC').toLowerCase().replace(/[.\-_*]+/g, '');
  const compactTokens = tokensOf(compactOrig);
  if (compactTokens.some((t) => BANNED_TOKENS.has(t))) return true;

  const joined = ` ${tokens.join(' ')} `;
  return BANNED_PHRASES.some((p) => joined.includes(` ${p} `) || compactAscii.includes(p));
}

export function maskBanned(text: string): string {
  if (!containsBanned(text)) return text;
  let out = text.replace(/[\p{L}\p{M}\p{N}]+/gu, (w) =>
    BANNED_TOKENS.has(w.normalize('NFC').toLowerCase()) ? '***' : w,
  );
  for (const p of BANNED_PHRASES) {
    out = out.replace(new RegExp(p.replace(/ /g, '\\s+'), 'giu'), '***');
  }
  return out === text ? '***' : out;
}
