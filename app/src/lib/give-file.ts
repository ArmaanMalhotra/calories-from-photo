/** Handing a file to the person. Browser only: used by save-files.web.ts and share-picture.web.ts. */

/** Phones and tablets get the share sheet; computers get a download. */
export const sharesFiles = () =>
  matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] });

/** Hands a file to the person: the share sheet on phones (Files, Drive, email…), a download elsewhere. False if they backed out. */
export async function giveFile(parts: BlobPart[], name: string, type: string): Promise<boolean> {
  const file = new File(parts, name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
      // Some browsers refuse to share this kind of file, or took too long to get here: download it instead.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
