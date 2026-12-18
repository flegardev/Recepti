export async function optimize(file: File) {
  if (!file.size || file.size > 25 * 1024 * 1024)
    throw Error("Izberi fotografijo do 25 MB.");
  // Some iPhone and WebKit file pickers supply an empty or generic MIME type.
  const signature = String.fromCharCode(
    ...new Uint8Array(await file.slice(0, 16).arrayBuffer()),
  );
  if (!(
    signature.startsWith("\xff\xd8\xff") ||
    signature.startsWith("\x89PNG\r\n\x1a\n") ||
    (signature.startsWith("RIFF") && signature.slice(8, 12) === "WEBP") ||
    /^ftyp(heic|heix|hevc|hevx|mif1|msf1)/.test(signature.slice(4))
  ))
    throw Error("Izberi datoteko JPEG, PNG, WebP ali HEIC.");
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    try {
      await img.decode();
    } catch {
      throw Error(
        "Fotografije ni mogoče odpreti. Za HEIC uporabi Safari ali jo izvozi kot JPEG.",
      );
    }
    if (img.naturalWidth * img.naturalHeight > 65000000)
      throw Error("Fotografija je prevelika. Izberi manjšo.");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    async function encode(size: number, quality: number) {
      const ratio = Math.min(
        1,
        size / Math.max(img.naturalWidth, img.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(Error())),
          "image/jpeg",
          quality,
        ),
      );
    }
    let full = await encode(1800, 0.86);
    if (full.size > 510000) full = await encode(1500, 0.78);
    if (full.size > 750000) full = await encode(1200, 0.72);
    if (full.size > 1048576) throw Error("Fotografija je prevelika.");
    return { full, thumb: await encode(560, 0.79) };
  } finally {
    URL.revokeObjectURL(img.src);
  }
}
