import { useEffect, useState, type ReactNode } from 'react';

interface StageFrameProps {
  width: number;
  height: number;
  fitToViewport: boolean;
  topOffsetPx?: number;
  children: ReactNode;
}

/**
 * Khung tỷ lệ dọc 9:16 (mặc định 864x1536) tự co giãn vừa màn hình hoặc hiển thị chuẩn 1:1.
 * Giữ 100% phong cách Tông Sáng (Light Theme).
 */
export function StageFrame({ width, height, fitToViewport, topOffsetPx = 0, children }: StageFrameProps) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const update = () => {
      if (!fitToViewport) {
        setScale(1);
        return;
      }
      const padX = window.innerWidth >= 768 ? 24 : 8;
      const padY = (window.innerWidth >= 768 ? 24 : 8) + topOffsetPx;
      const next = Math.min((window.innerWidth - padX) / width, (window.innerHeight - padY) / height);
      setScale(Math.max(0.25, Math.min(1.25, next)));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [width, height, fitToViewport, topOffsetPx]);

  const scaledW = Math.round(width * scale);
  const scaledH = Math.round(height * scale);

  return (
    <div
      className="flex w-full items-center justify-center overflow-auto bg-gradient-to-b from-[#FFFDF7] via-[#FEF9E7] to-[#F8FAFC] p-1 md:p-3"
      style={{ minHeight: topOffsetPx > 0 ? `calc(100vh - ${topOffsetPx}px)` : '100vh' }}
    >
      <div
        className="relative shrink-0 overflow-hidden rounded-[28px] border-2 border-[#FDE68A] bg-[#FFFDF7] shadow-[0_20px_60px_rgba(217,119,6,0.14)]"
        style={{ width: scaledW, height: scaledH }}
      >
        <div
          className="flex flex-col overflow-hidden bg-[#FFFDF7] text-[#0F172A]"
          style={{
            width,
            height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
