// Downloads the models for the workers next to this file, checking every part.
export const here = (file) => new URL(file, import.meta.url).href;

const digest = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** One part of a model: from this site, or from the model's original host if this site can't serve it. */
export async function fetchPart(part, source, onBytes) {
  let problem;
  for (const from of ['site', 'site', 'source']) {
    let got = 0;
    try {
      const res =
        from === 'site' ? await fetch(here(part.file)) : await fetch(source, { headers: { Range: `bytes=${part.at}-${part.at + part.bytes - 1}` } });
      if (!res.ok || !res.body || (from === 'source' && res.status !== 206)) throw new Error(`download ${res.status}`);
      const bytes = new Uint8Array(part.bytes);
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (got + value.length > part.bytes) throw new Error('unexpected size');
        bytes.set(value, got);
        got += value.length;
        onBytes(value.length);
      }
      if (got !== part.bytes || (await digest(bytes)) !== part.sha256) throw new Error('the download was damaged');
      return bytes;
    } catch (e) {
      onBytes(-got);
      problem = e;
    }
  }
  throw problem;
}
