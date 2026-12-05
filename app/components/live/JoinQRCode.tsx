"use client";
import { useEffect, useRef } from "react";
export function JoinQRCode({ code }: { code: string }) {
  return <LiveQRCode path={`/live/${code}`} label="Scan to join / 掃碼加入" size={72} />;
}

export function LiveQRCode({ path, label, size }: { path: string; label: string; size: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    // Generate locally; join codes never go to a third-party QR image service.
    import("qrcode")
      .then((qr) => {
        if (!cancelled && canvas.current)
          void qr
            .toCanvas(
              canvas.current,
              new URL(path, window.location.origin).href,
              { width: size, margin: 1, errorCorrectionLevel: "M" },
            )
            .catch(() => {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [path, size]);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className="shrink-0 rounded bg-white"
    />
  );
}
