// Static RGBA maps, prepared before play. Native decoding; procedural callers
// keep their existing fallback on old browsers, network errors or corrupt data.
const pending = new Map();
export function bakedData(entry) {
  if (!entry || !globalThis.DecompressionStream) return Promise.resolve(null);
  if (!pending.has(entry.url)) pending.set(entry.url, (async () => {
    try {
      const response = await fetch(entry.url); if (!response.ok) return null;
      const compressed = await response.arrayBuffer();
      const raw = await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      return raw.byteLength === entry.w * entry.h * 4 ? new Uint8Array(raw) : null;
    } catch (_) { return null; }
  })());
  return pending.get(entry.url);
}
export async function fillBakedTexture(texture, entry) {
  const data = await bakedData(entry); if (!data) return false;
  texture.image = { data, width: entry.w, height: entry.h };
  texture.flipY = false; texture.isDataTexture = true; texture.isRenderTargetTexture = false;
  texture.needsUpdate = true; return true;
}
