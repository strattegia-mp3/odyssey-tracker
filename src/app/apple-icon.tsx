import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/**
 * iOS does not reliably use SVG favicons for home-screen shortcuts. This
 * raster icon keeps the Odyssey mark crisp, legible and properly padded when
 * Safari applies its rounded-square mask.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          background: "linear-gradient(145deg, #9b6bff 0%, #6347e9 48%, #292471 100%)",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 128,
            height: 128,
            borderRadius: 999,
            border: "5px solid #f8d44f",
            opacity: 0.95,
            transform: "rotate(-17deg)",
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 106,
            height: 106,
            borderRadius: 999,
            border: "4px solid #d9d4ff",
            opacity: 0.9,
            transform: "rotate(26deg)",
          }}
        />
        <span
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontSize: 94,
            fontWeight: 700,
            lineHeight: 1,
            textShadow: "0 8px 12px rgba(20, 13, 66, 0.45)",
            transform: "translateY(-3px)",
          }}
        >
          ♪
        </span>
        <div
          style={{
            position: "absolute",
            left: 29,
            top: 86,
            width: 15,
            height: 15,
            borderRadius: 999,
            background: "#f9dc54",
            boxShadow: "0 3px 8px rgba(67, 33, 10, .45)",
          }}
        />
      </div>
    ),
    size,
  );
}
