/**
 * Encodings a WebAuthn ceremony and a Soroban signature both need.
 *
 * Kept apart from the ceremony itself so a test can check a challenge or a
 * signature without a browser.
 */

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const raw = atob(padded + pad);
  const out = new Uint8Array(raw.length);

  for (let index = 0; index < raw.length; index += 1) {
    out[index] = raw.charCodeAt(index);
  }

  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";

  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, "0");
  }

  return out;
}

export function hexToBytes(value: string): Uint8Array {
  if (value.length % 2 !== 0 || /[^0-9a-f]/i.test(value)) {
    throw new Error("not hex");
  }

  const out = new Uint8Array(value.length / 2);

  for (let index = 0; index < out.length; index += 1) {
    out[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }

  return out;
}

/** SHA-256 of a UTF-8 string, which is the WebAuthn challenge for a message. */
export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);

  return new Uint8Array(digest);
}

export async function sha256Text(value: string): Promise<Uint8Array> {
  return sha256(new TextEncoder().encode(value));
}

/**
 * A DER ECDSA signature as the 64 raw bytes Soroban verifies.
 *
 * Authenticators return DER. The host wants `r || s`, and it wants `s` in the
 * low half of the curve order, so both conversions happen here rather than at
 * each call site.
 */
export function derToRaw(der: Uint8Array): Uint8Array {
  if (der.length === 64) {
    return normalizeLowS(der);
  }

  if (der[0] !== 0x30) {
    throw new Error("signature is not DER");
  }

  let offset = 2;
  if (der[1]! & 0x80) {
    offset += der[1]! & 0x7f;
  }

  if (der[offset] !== 0x02) {
    throw new Error("signature is missing r");
  }

  const rLen = der[offset + 1]!;
  const r = der.slice(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;

  if (der[offset] !== 0x02) {
    throw new Error("signature is missing s");
  }

  const sLen = der[offset + 1]!;
  const s = der.slice(offset + 2, offset + 2 + sLen);

  const raw = new Uint8Array(64);
  raw.set(trimInteger(r), 32 - trimInteger(r).length);
  raw.set(trimInteger(s), 64 - trimInteger(s).length);

  return normalizeLowS(raw);
}

function trimInteger(value: Uint8Array): Uint8Array {
  let start = 0;

  while (start < value.length - 1 && value[start] === 0) {
    start += 1;
  }

  const trimmed = value.slice(start);

  if (trimmed.length > 32) {
    return trimmed.slice(trimmed.length - 32);
  }

  return trimmed;
}

const CURVE_ORDER = BigInt(
  "0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551",
);

function normalizeLowS(raw: Uint8Array): Uint8Array {
  const out = new Uint8Array(raw);
  let s = BigInt(0);

  for (let index = 32; index < 64; index += 1) {
    s = (s << BigInt(8)) + BigInt(out[index]!);
  }

  const half = CURVE_ORDER / BigInt(2);

  if (s > half) {
    s = CURVE_ORDER - s;

    for (let index = 63; index >= 32; index -= 1) {
      out[index] = Number(s & BigInt(0xff));
      s >>= BigInt(8);
    }
  }

  return out;
}
