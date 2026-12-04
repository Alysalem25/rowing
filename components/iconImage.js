import { ImageResponse } from "next/og";

export function iconImage(size) {
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, background: "#061a2e", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width={size * 0.7} height={size * 0.7} viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="16" fill="#ff5a1f" />
          <path d="M6 20 Q11 14 16 20 T26 20" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M8 12 L24 7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { width: size, height: size }
  );
}