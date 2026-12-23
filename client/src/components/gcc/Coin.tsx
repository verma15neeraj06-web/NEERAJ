import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { coinImageUrl } from "@/lib/currency";

/** Renders a QR code for the wallet ID (§1.9) as an inline SVG. */
export function QrCode({ value, size = 132, className }: { value: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState<string>("");
  const cancelled = useRef(false);

  useEffect(() => {
    cancelled.current = false;
    QRCode.toString(value, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#04140c", light: "#e8f2ec" },
    })
      .then((out) => {
        if (!cancelled.current) setSvg(out);
      })
      .catch(() => {
        if (!cancelled.current) setSvg("");
      });
    return () => {
      cancelled.current = true;
    };
  }, [value]);

  if (!svg) {
    return <div className={className} style={{ width: size, height: size }} aria-label="QR code loading" role="img" />;
  }

  return (
    <div
      className={className}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`QR code for ${value}`}
      // The SVG is generated locally by the qrcode library from the wallet ID —
      // no user-supplied markup reaches this string.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/**
 * The coin itself (§1.1) — ONE coin with two faces.
 *
 * The obverse (numeral 1 in green metallic tones) and the reverse (world map)
 * are the two sides of a single 3D object: the reverse is mounted at 180° on the
 * back of the obverse, and the whole coin turns a full 360° on its vertical
 * axis, so the spin itself is what shows you the other side. Both faces are the real
 * issued artwork cropped from documents/gcc-currency/coin.pdf.
 *
 * `face` pins a single side for print and for anywhere a still image is needed;
 * `spin={false}` does the same without the animation.
 */
export function Coin({
  size = 200,
  face,
  className = "",
  denomination = 1,
  spin = true,
  fluid = false,
}: {
  size?: number;
  /** Fill the parent's box instead of a fixed pixel size, so the coin can scale
   *  with the viewport (the home hero). `size` still sets the img attributes. */
  fluid?: boolean;
  /** Pin one side (print, PDF, a static thumbnail). Omit to show the spinning coin. */
  face?: "obverse" | "reverse";
  className?: string;
  denomination?: number;
  /** The coin turns a full 360° on its vertical axis, showing both faces. */
  spin?: boolean;
}) {
  const obverseAlt = `Global Consumer Coin obverse, ${denomination} GCC`;
  const reverseAlt = "Global Consumer Coin reverse, world map";

  // A brand mark must always read as the coin, never as a coin caught edge-on.
  // The turn is a 7s revolution, so at a small size a spinning mark is a thin
  // sliver for most of every cycle — unreadable as a logo. Below 120px the mark
  // is therefore always the still obverse; the turn is kept for the large hero
  // and the coin-bank display, where the whole face is legible throughout.
  const shouldSpin = spin && size >= 120;

  // A pinned face is a still image — no 3D, no animation. This is what print
  // and the PDF sheets use, so a printed coin is never caught mid-turn.
  if (face || !shouldSpin) {
    return (
      <div
        className={`gcc-coin ${className}`}
        style={{ width: fluid ? "100%" : size, height: fluid ? "100%" : size }}
      >
        <img
          src={coinImageUrl(face ?? "obverse")}
          width={size}
          height={size}
          alt={face === "reverse" ? reverseAlt : obverseAlt}
          className="block h-full w-full rounded-full"
          style={{ objectFit: "cover" }}
        />
      </div>
    );
  }

  return (
    <div
      className={`gcc-coin3d ${shouldSpin ? "gcc-coin3d--spin" : ""} ${className}`}
      style={{ width: fluid ? "100%" : size, height: fluid ? "100%" : size }}
      role="img"
      aria-label={`${obverseAlt} — turning to show the ${reverseAlt}`}
    >
      <div className="gcc-coin3d__inner">
        <div className="gcc-coin3d__face gcc-coin3d__face--front">
          <img
            src={coinImageUrl("obverse")}
            width={size}
            height={size}
            alt={obverseAlt}
            className="block h-full w-full rounded-full"
            style={{ objectFit: "cover" }}
          />
        </div>
        <div className="gcc-coin3d__face gcc-coin3d__face--back">
          <img
            src={coinImageUrl("reverse")}
            width={size}
            height={size}
            alt={reverseAlt}
            className="block h-full w-full rounded-full"
            style={{ objectFit: "cover" }}
          />
        </div>
      </div>
    </div>
  );
}
