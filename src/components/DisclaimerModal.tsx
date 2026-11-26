import { AlertTriangle, X } from 'lucide-react';

interface DisclaimerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RESPONSIBILITY_NOTES = [
  '1. Nội dung xét xử và hình phạt chỉ mang tính giải trí hư cấu. Toàn bộ tội danh ("xem live chùa không thả tim", "thức khuya lướt TikTok", "ăn mảnh không rủ"...) và hình phạt hoạt hình trong game đều là tình huống tấu hài, không mang tính xúc phạm, phán xét hay quy chụp danh dự bất kỳ cá nhân nào. Giao diện đã tối ưu cho khung hình dọc 864x1536 để vừa màn hình điện thoại.',
  '2. Không dùng game để cá cược hay trao thưởng. Game chỉ thống kê bảng xếp hạng Top Công Dân Gương Mẫu và Top Thẩm Phán Quyền Lực cho vui, không có giải thưởng. Nếu bạn tự đặt thêm thưởng tiền, quà hay tổ chức bắt kèo thắng thua giữa hai phe Vô Tội và Có Tội, việc đó có thể bị coi là cờ bạc, cá cược hoặc trò chơi có thưởng trái phép theo luật, và bạn tự chịu hoàn toàn trách nhiệm.',
  '3. Tiền quà là thu nhập của bạn. Quà người xem tặng để thuê luật sư, đút lót thẩm phán hay gọi Bao Thanh Thiên là thu nhập của người live. Việc kê khai, nộp thuế thì bạn tự tìm hiểu theo quy định hiện hành.',
  '4. Kết nối và giọng đọc dùng công cụ không chính thức. Game nối vào phòng live (bắt comment, bắt quà) và tạo giọng đọc Thẩm Phán qua công cụ bên ngoài (Edge TTS), không phải công cụ chính thức của nền tảng hay của Microsoft, Google. Các công cụ này có thể ngừng chạy bất cứ lúc nào. Rủi ro với tài khoản của bạn (bị hạn chế, khoá tính năng live) bạn tự cân nhắc.',
  '5. Bộ lọc từ tục không bắt được hết. Game chỉ nhận các từ khoá lệnh hợp lệ (len, 1, 2, votoi, cotoi, bao) và đã lọc tên hiển thị nhạy cảm, MC không bao giờ đọc nguyên văn comment tự do của người xem. Dù vậy người xem luôn nghĩ ra cách đặt tên lách luật, nên chủ kênh vẫn phải tự để mắt và chịu trách nhiệm về nội dung buổi live của mình.',
  '6. Danh sách tội danh hài hước và cấu hình quà tặng tiếng Việt (Hoa Hồng, Bánh Vòng, Mũ Lưỡi Trai, Chó Corgi...) được soạn sẵn theo mức cân bằng giải trí. Bạn có thể bấm trực tiếp nút "+ Thêm Tội Danh" hoặc nút "Đồng bộ quà TikTok" ngay trên giao diện game để tùy chỉnh theo ý thích, hoặc sửa mặc định trong src/game/charges.ts và src/game/giftConfig.ts.',
  '7. Dùng game là bạn tự chịu trách nhiệm. Game được chia sẻ nguyên trạng, không kèm cam kết gì. Tác giả không chịu trách nhiệm về thiệt hại hay rắc rối pháp lý phát sinh khi bạn sử dụng. Mấy điều trên là tự tìm hiểu, không phải tư vấn pháp lý. Ai live với mục đích kinh doanh thì nên hỏi luật sư.',
];

export function DisclaimerModal({ isOpen, onClose }: DisclaimerModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#FDE68A] bg-white text-[#0F172A] shadow-[0_24px_60px_rgba(15,23,42,0.18)]">
        <div className="flex items-center justify-between border-b border-[#FDE68A] bg-[#FEFCE8] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-[#D97706]" />
            <h2 className="text-base font-extrabold text-[#92400E]">
              ⚠️ Đọc trước khi dùng: lưu ý, cảnh báo và trách nhiệm
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#FDE68A] bg-white p-1.5 text-[#475569] hover:bg-[#FFFDF7]"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#FFFDF7] p-6 text-xs leading-relaxed text-[#334155]">
          <p className="font-bold text-[#78350F]">
            Game chia sẻ miễn phí, ai cũng lấy về dùng được. Trước khi dùng cho buổi live của mình, đọc kỹ mấy điều sau:
          </p>
          {RESPONSIBILITY_NOTES.map((note) => (
            <p key={note} className="rounded-2xl border border-[#FDE68A] bg-white px-4 py-3 font-medium text-[#1E293B] shadow-sm">
              {note}
            </p>
          ))}
        </div>

        <div className="flex justify-end border-t border-[#E2E8F0] bg-white px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#F59E0B] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#D97706]"
          >
            Đã hiểu &amp; Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
