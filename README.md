# Phiên Tòa Hỗn Loạn - Xử Án Livestream

> Bản quyền © 2026 **Zuongg**

Game tương tác tấu hài cho buổi TikTok LIVE. Phòng live biến thành một phiên tòa vui nhộn ban ngày rực rỡ, nơi người xem tự ứng cử (hoặc bị hệ thống bốc ngẫu nhiên) lên ngồi ghế Bị Cáo với một "tội danh" hài hước do game tự ghép. Cả phòng live đóng vai bồi thẩm đoàn, gõ comment để chia làm 2 phe: Phe Thiên Thần (1 = Vô Tội) và Phe Ác Quỷ (2 = Có Tội), cùng nhau kéo Cán Cân Công Lý nghiêng về phía mình. Khi người xem thả quà, các nhân vật đặc biệt như Luật Sư Gà Mờ, Nhân Chứng Bí Ẩn hay Bao Thanh Thiên sẽ giáng thế lật ngược thế cờ, kèm giọng Thẩm Phán MC (Edge TTS) đọc tội danh và tuyên án cực gắt.

Giao diện tỷ lệ dọc 864x1536 chuẩn khung hình điện thoại theo phong cách Tông Sáng (Light Theme) tươi tắn, hiển thị bục Thẩm Phán gỗ vàng ấm áp, ghế Bị Cáo gắn avatar người chơi, Cán Cân Công Lý nghiêng theo thời gian thực, khán đài bồi thẩm đoàn 2 bên đầy ắp avatar người xem và hiệu ứng tuyên án (đội vương miện thiên thần nếu Vô Tội, hoặc bị búa đồ chơi gõ đầu / bắn đại bác bay màu nếu Có Tội). Gõ lệnh viết thường, viết hoa hay có khoảng trắng thừa (len, 1, 2, votoi, cotoi, bao) đều nhận chính xác.

## ⚠️ Đọc trước khi dùng: lưu ý, cảnh báo và trách nhiệm

Game chia sẻ miễn phí, ai cũng lấy về dùng được. Trước khi dùng cho buổi live của mình, đọc kỹ mấy điều sau:

1. Nội dung xét xử và hình phạt chỉ mang tính giải trí hư cấu. Toàn bộ tội danh ("xem live chùa không thả tim", "thức khuya lướt TikTok", "ăn mảnh không rủ"...) và hình phạt hoạt hình trong game đều là tình huống tấu hài, không mang tính xúc phạm, phán xét hay quy chụp danh dự bất kỳ cá nhân nào. Giao diện đã tối ưu cho khung hình dọc 864x1536 để vừa màn hình điện thoại.
2. Không dùng game để cá cược hay trao thưởng. Game chỉ thống kê bảng xếp hạng Top Công Dân Gương Mẫu và Top Thẩm Phán Quyền Lực cho vui, không có giải thưởng. Nếu bạn tự đặt thêm thưởng tiền, quà hay tổ chức bắt kèo thắng thua giữa hai phe Vô Tội và Có Tội, việc đó có thể bị coi là cờ bạc, cá cược hoặc trò chơi có thưởng trái phép theo luật, và bạn tự chịu hoàn toàn trách nhiệm.
3. Tiền quà là thu nhập của bạn. Quà người xem tặng để thuê luật sư, đút lót thẩm phán hay gọi Bao Thanh Thiên là thu nhập của người live. Việc kê khai, nộp thuế thì bạn tự tìm hiểu theo quy định hiện hành.
4. Kết nối và giọng đọc dùng công cụ không chính thức. Game nối vào phòng live (bắt comment, bắt quà) và tạo giọng đọc Thẩm Phán qua công cụ bên ngoài (Edge TTS), không phải công cụ chính thức của nền tảng hay của Microsoft, Google. Các công cụ này có thể ngừng chạy bất cứ lúc nào. Rủi ro với tài khoản của bạn (bị hạn chế, khoá tính năng live) bạn tự cân nhắc.
5. Bộ lọc từ tục không bắt được hết. Game chỉ nhận các từ khoá lệnh hợp lệ (len, 1, 2, votoi, cotoi, bao) và đã lọc tên hiển thị nhạy cảm, MC không bao giờ đọc nguyên văn comment tự do của người xem. Dù vậy người xem luôn nghĩ ra cách đặt tên lách luật, nên chủ kênh vẫn phải tự để mắt và chịu trách nhiệm về nội dung buổi live của mình.
6. Danh sách tội danh hài hước và cấu hình quà tặng tiếng Việt (Hoa Hồng, Bánh Vòng, Mũ Lưỡi Trai, Chó Corgi...) được soạn sẵn theo mức cân bằng giải trí. Bạn có thể bấm trực tiếp nút "+ Thêm Tội Danh" hoặc nút "Đồng bộ quà TikTok" ngay trên giao diện game để tùy chỉnh theo ý thích, hoặc sửa mặc định trong src/game/charges.ts và src/game/giftConfig.ts.
7. Dùng game là bạn tự chịu trách nhiệm. Game được chia sẻ nguyên trạng, không kèm cam kết gì. Tác giả không chịu trách nhiệm về thiệt hại hay rắc rối pháp lý phát sinh khi bạn sử dụng. Mấy điều trên là tự tìm hiểu, không phải tư vấn pháp lý. Ai live với mục đích kinh doanh thì nên hỏi luật sư.

---

## Hướng dẫn cài đặt & chạy nhanh

1. Cài đặt thư viện (cần Node.js 18+):
   ```bash
   npm install
   ```
2. Chạy server + giao diện game:
   ```bash
   npm run dev
   ```
   Hoặc trên Windows bấm đúp trực tiếp tệp `BAT-LIVE.bat`.
3. Mở trình duyệt truy cập `http://localhost:3000` (hoặc `http://localhost:3000/?view=stage` cho Browser Source 864×1536 trên TikTok LIVE Studio).
4. Sử dụng **Bảng điều khiển** để nhập TikTok Username kết nối LIVE, chỉnh giọng MC Edge TTS, âm lượng, thêm tội danh, thêm/đồng bộ quà TikTok, hoặc bấm nút giả lập & test hiệu ứng 3D theo từng cấp xu.

## Cấu trúc thư mục chính

- `server/index.ts` — Backend Node.js (`tiktok-live-connector`, API `/api/sync-gifts`, upload ảnh quà `/api/upload-image`, WebSocket Edge TTS)
- `public/img/game/` — Nền sân khấu 3D phòng xử án (`courtroom_3d.jpg`) & bộ icon quà TikTok thật
- `src/game/charges.ts` — Danh sách tội danh hài hước mặc định + lưu trữ `localStorage`
- `src/game/giftConfig.ts` — Cấu hình quà tặng 100% tiếng Việt & bộ quà TikTok Việt Nam
- `src/game/giftTier.ts` — Phân cấp 6 mức hiệu ứng 3D theo tổng xu (`diamondCount × repeatCount`)
- `src/game/commandParser.ts` — Bộ lọc từ nhạy cảm & phân tích lệnh (`len`, `1`, `2`, `votoi`, `cotoi`, `bao`)
- `src/game/courtEngine.ts` — Engine Canvas 60FPS tông sáng ban ngày, vật lý cán cân, hiệu ứng quà 3D giữa màn hình & tuyên án
- `src/components/CourtStageView.tsx` — Khung sân khấu dọc 864×1536 tối ưu cho điện thoại / TikTok LIVE Studio
- `src/components/Dashboard.tsx` — Bảng điều khiển livestream, kết nối TikTok LIVE, giả lập & test quà xu lớn
- `src/components/ChargeManagerModal.tsx` — Hộp thoại thêm/xóa tội danh trực tiếp
- `src/components/GiftSyncModal.tsx` — Hộp thoại thêm mới, đồng bộ và gán quà TikTok tiếng Việt
- `src/components/DisclaimerModal.tsx` — Hộp thoại 7 điều lưu ý & trách nhiệm khi sử dụng
