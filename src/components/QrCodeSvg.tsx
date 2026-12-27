import { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeSvg({ value, size = 160, label = 'Código QR do bilhete' }: QrCodeSvgProps) {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      return {
        size: qr.modules.size,
        data: qr.modules.data,
      };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center bg-[#F4F4F2] border border-[#E5E5E1] text-xs font-mono text-[#57534E]"
      >
        QR Indisponível
      </div>
    );
  }

  const quietZone = 2;
  const viewBoxSize = matrix.size + quietZone * 2;
  const rects: string[] = [];

  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (matrix.data[row * matrix.size + col]) {
        rects.push(`M${col + quietZone},${row + quietZone}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="bg-white rounded-md border border-[#E5E5E1]"
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
      <path d={rects.join('')} fill="#111110" />
    </svg>
  );
}
