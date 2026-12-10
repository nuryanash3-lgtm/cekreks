'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';

interface QrCodeImageProps {
  value: string;
  size?: number;
  className?: string;
}

export default function QrCodeImage({
  value,
  size = 150,
  className = '',
}: QrCodeImageProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const safeText = value && !value.startsWith('data:')
      ? value
      : typeof window !== 'undefined'
        ? window.location.href
        : 'https://cekreks.id';

    QRCode.toDataURL(safeText, {
      width: size,
      margin: 1,
      color: {
        dark: '#06050b',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center bg-white ${className}`}
      >
        <QrCode className="w-2/3 h-2/3 text-zinc-900" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      alt="QR Code Download"
      width={size}
      height={size}
      className={`block ${className}`}
    />
  );
}
