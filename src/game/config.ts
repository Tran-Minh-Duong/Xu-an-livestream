import type { WishTopic } from '../live/chatter';

export const GAME = {
  title: 'Phiên Tòa Hỗn Loạn',
  subtitle: 'Xử Án Livestream',
  defaultChannelName: 'kênh mình',

  mc: {
    enabled: true,
    voice: 'vi-VN-NamMinhNeural' as const,
    rate: 1.08,
    volume: 1,
  },

  wishPerUserMs: 10 * 60_000,
  wishReplies: {
    exam: [(name: string) => `Thẩm phán chúc ${name} thi đâu đậu đó, không dính tội lười ôn bài nha!`],
    health: [(name: string) => `Tòa chúc ${name} và gia đình thật nhiều sức khỏe nha!`],
    love: [(name: string) => `Tòa tuyên bố ${name} sớm thoát ế, gặp chân ái nha!`],
    family: [(name: string) => `Chúc gia đình ${name} lúc nào cũng sum vầy vui vẻ nha!`],
    work: [(name: string) => `Chúc ${name} công việc hanh thông, thăng tiến vù vù nha!`],
    wealth: [(name: string) => `Chúc ${name} tài lộc dồi dào, làm ăn phát đạt nha!`],
    peace: [(name: string) => `Chúc ${name} vạn sự bình an, luôn vui vẻ xem live nha!`],
  } as Record<WishTopic, ((name: string) => string)[]>,
};
