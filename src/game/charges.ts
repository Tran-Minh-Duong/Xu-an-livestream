import type { ChargeItem } from '../live/types';

export const CHARGES_STORAGE_KEY = 'phien_toa_hon_loan_charges_v1';

export const DEFAULT_CHARGES: ChargeItem[] = [
  { id: 'def_01', text: 'xem live chùa không chịu thả tim' },
  { id: 'def_02', text: 'thức khuya lướt TikTok đến 3 giờ sáng' },
  { id: 'def_03', text: 'ăn mảnh đồ ngon không rủ anh em' },
  { id: 'def_04', text: 'nói đi ngủ rồi mà vẫn lén online' },
  { id: 'def_05', text: 'đặt hàng Shopee lúc nửa đêm không suy nghĩ' },
  { id: 'def_06', text: 'seen tin nhắn người ta mà không chịu trả lời' },
  { id: 'def_07', text: 'uống trà sữa full topping nhưng vẫn hô hào giảm cân' },
  { id: 'def_08', text: 'hứa ngày mai đi tập gym suốt ba năm liền' },
  { id: 'def_09', text: 'hát karaoke lệch tông nhưng vẫn ôm chặt mic' },
  { id: 'def_10', text: 'xem chùa không comment lấy một chữ ủng hộ' },
  { id: 'def_11', text: 'ngồi phòng điều hòa trùm chăn dày giữa mùa hè' },
  { id: 'def_12', text: 'lỡ tay bấm nhầm nút bỏ theo dõi idol' },
  { id: 'def_13', text: 'bắt trend nhảy nhót lúc 1 giờ sáng làm mèo giật mình' },
  { id: 'def_14', text: 'để điện thoại 1% pin mới cuống cuồng đi tìm sạc' },
  { id: 'def_15', text: 'nằm cười tủm tỉm một mình khi xem livestream' },
  { id: 'def_16', text: 'tủ lạnh mở ra đóng vào 10 lần vẫn kêu không có gì ăn' },
  { id: 'def_17', text: 'rủ bạn đi ăn nhưng đến nơi lại bảo ăn gì cũng được' },
  { id: 'def_18', text: 'chụp 100 tấm ảnh rồi đăng đúng 1 tấm góc nghiêng' },
  { id: 'def_19', text: 'hẹn 5 phút nữa có mặt nhưng đang còn nằm trên giường' },
  { id: 'def_20', text: 'vào phòng live hóng drama nhưng giả vờ ngây thơ' },
  { id: 'def_21', text: 'mua đồ giảm giá vì rẻ chứ không hề cần dùng' },
  { id: 'def_22', text: 'lướt video nấu ăn nửa đêm làm cả nhà đói bụng lây' },
  { id: 'def_23', text: 'bỏ giỏ hàng 99 món rồi ngắm cho vui không thanh toán' },
  { id: 'def_24', text: 'đeo tai nghe không bật nhạc để nghe lén chuyện thiên hạ' },
  { id: 'def_25', text: 'chưa hết tháng đã tiêu sạch lương vào trà sữa' },
  { id: 'def_26', text: 'hay gửi meme dìm hàng bạn thân vào nhóm chat' },
  { id: 'def_27', text: 'bật báo thức 15 cái cách nhau 2 phút vẫn ngủ quên' },
  { id: 'def_28', text: 'khen chủ kênh đẹp trai xinh gái quá đà làm chủ kênh ngại' },
  { id: 'def_29', text: 'vừa ăn cơm vừa xem live đến mức cơm nguội ngắt' },
  { id: 'def_30', text: 'mượn bật lửa của bạn rồi đút túi mang về luôn' },
  { id: 'def_31', text: 'nói chỉ xem thêm 1 clip nữa thôi rồi xem thêm 2 tiếng' },
  { id: 'def_32', text: 'đi siêu thị định mua chai nước xong xách về cả xe hàng' },
  { id: 'def_33', text: 'cố tình thả icon cười ha ha khi bị cáo đang khóc lóc' },
  { id: 'def_34', text: 'bình luận dạo gây hoang mang dư luận trong phòng live' },
  { id: 'def_35', text: 'tự nhận mình hướng nội nhưng trên live nói nhiều nhất' },
  { id: 'def_36', text: 'uống hết phần trân châu rồi mới chịu khuấy ly trà sữa' },
];

export function cloneDefaultCharges(): ChargeItem[] {
  return DEFAULT_CHARGES.map((item) => ({ ...item }));
}

export function sanitizeChargeText(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);
}

export function loadCharges(): ChargeItem[] {
  if (typeof window === 'undefined') return cloneDefaultCharges();
  try {
    const raw = window.localStorage.getItem(CHARGES_STORAGE_KEY);
    if (!raw) return cloneDefaultCharges();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return cloneDefaultCharges();
    const cleaned: ChargeItem[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const text = sanitizeChargeText(item?.text ?? item);
      if (!text) continue;
      const key = text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push({
        id: typeof item?.id === 'string' && item.id ? item.id : `chg_${cleaned.length}_${Date.now().toString(36)}`,
        text,
        isCustom: Boolean(item?.isCustom),
      });
    }
    return cleaned.length > 0 ? cleaned : cloneDefaultCharges();
  } catch {
    return cloneDefaultCharges();
  }
}

export function saveCharges(charges: ChargeItem[]): ChargeItem[] {
  const cleaned: ChargeItem[] = [];
  const seen = new Set<string>();
  for (const item of charges) {
    const text = sanitizeChargeText(item.text);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push({
      id: item.id || `chg_${Date.now().toString(36)}_${cleaned.length}`,
      text,
      isCustom: item.isCustom,
    });
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CHARGES_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Bỏ qua lỗi bộ nhớ đầy hoặc chế độ ẩn danh
    }
  }
  return cleaned;
}

export function addChargeItem(current: ChargeItem[], rawText: string): ChargeItem[] {
  const text = sanitizeChargeText(rawText);
  if (!text) return current;
  if (current.some((c) => c.text.toLowerCase() === text.toLowerCase())) {
    return current;
  }
  const next: ChargeItem[] = [
    {
      id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      isCustom: true,
    },
    ...current,
  ];
  return saveCharges(next);
}

export function removeChargeItem(current: ChargeItem[], id: string): ChargeItem[] {
  const filtered = current.filter((c) => c.id !== id);
  if (filtered.length === 0) return current;
  return saveCharges(filtered);
}

export function resetDefaultCharges(): ChargeItem[] {
  const defaults = cloneDefaultCharges();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CHARGES_STORAGE_KEY, JSON.stringify(defaults));
    } catch {
      // Bỏ qua
    }
  }
  return defaults;
}

export function pickRandomCharge(charges: ChargeItem[], lastCharge?: string): string {
  const list = charges.length > 0 ? charges : DEFAULT_CHARGES;
  if (list.length === 1) return list[0].text;
  const pool = lastCharge ? list.filter((c) => c.text !== lastCharge) : list;
  const target = pool.length > 0 ? pool : list;
  return target[Math.floor(Math.random() * target.length)].text;
}
