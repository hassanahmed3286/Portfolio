import { gunzipSync } from "three/examples/jsm/libs/fflate.module.js";

async function generateAESKey(password: string): Promise<CryptoKey> {
  const passwordBuffer = new TextEncoder().encode(password);
  const hashedPassword = await crypto.subtle.digest("SHA-256", passwordBuffer);
  return crypto.subtle.importKey(
    "raw",
    hashedPassword.slice(0, 32),
    { name: "AES-CBC" },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Downloads, decrypts and unzips a file made by scripts/optimize-model.mjs. */
export const decryptFile = async (
  url: string,
  password: string
): Promise<ArrayBuffer> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const encryptedData = await response.arrayBuffer();
  const iv = new Uint8Array(encryptedData.slice(0, 16));
  const data = encryptedData.slice(16);
  const key = await generateAESKey(password);
  const zipped = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, data);
  const bytes: Uint8Array = gunzipSync(new Uint8Array(zipped));
  return bytes.slice().buffer as ArrayBuffer;
};
