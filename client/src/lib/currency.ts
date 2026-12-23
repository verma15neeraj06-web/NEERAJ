/**
 * The coin and banknote artwork is the real artwork from the issued PDFs
 * (documents/gcc-currency/coin.pdf and banknotes.pdf), cropped per face and
 * served from client/public/currency. Nothing here is redrawn.
 *
 * The two coin faces are the REGISTERED logo of the Global Consumer Coin wallet
 * and bank: the obverse (numeral 1 over air, water, land, space and fire) and the
 * reverse (world map inside the twelve-point star with the laurel rim). They are
 * the single source for every brand mark in the app — the sidebar and mobile
 * header, the home hero, the login / register / admin pages, the wallet, the
 * coin bank, the award and appointment certificates, the printable coin sheet,
 * and the browser favicon (client/public/favicon.png, cut from the obverse).
 * Replacing these two files re-brands the whole app; nothing else hard-codes a
 * logo image.
 */

/** Absolute base so the artwork also resolves inside a print window (about:blank). */
function base(): string {
  if (typeof window === "undefined") return "/currency";
  return `${window.location.origin}/currency`;
}

/**
 * The coin obverse carries the numeral 1; the reverse carries the world map.
 * Both faces are the supplied coin photograph, cut out of it as transparent
 * circles: the two coins in the photo are seen at a slight angle, so each was
 * fitted as an ellipse and warped back to a true circle, then masked to a
 * feathered circular alpha. Nothing is redrawn or recoloured.
 */
export function coinImageUrl(face: "obverse" | "reverse" = "obverse"): string {
  return `${base()}/coin_${face === "obverse" ? "obv" : "rev"}.png`;
}

/** A banknote face, 1–500 — the supplied note artwork, tinted per denomination. */
export function noteImageUrl(denomination: number, face: "front" | "back" = "front"): string {
  return `${base()}/note_${denomination}_${face}.jpg`;
}
