// AES-GCM encryption for user-supplied provider keys. The key never leaves the server.
async function aesKey(): Promise<CryptoKey> {
  const secret = process.env["KEY_ENCRYPTION_SECRET"];
  if (!secret) throw new Error("Key storage is not configured.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function encryptSecret(plain: string): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await aesKey(),
    new TextEncoder().encode(plain),
  );
  return { ciphertext: toB64(data), iv: toB64(iv) };
}

export async function decryptSecret(ciphertext: string, iv: string): Promise<string> {
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(iv) },
    await aesKey(),
    fromB64(ciphertext),
  );
  return new TextDecoder().decode(data);
}
