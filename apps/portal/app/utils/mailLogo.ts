/** The largest side on paper is about 5 cm; this prints it sharply. */
const MAX_WIDTH = 480;
const MAX_HEIGHT = 220;

/**
 * The school's logo as a small JPEG in base64, for the PDF in invoice emails. The browser can read every format a
 * logo may have, and the server that draws the PDF cannot. Null when it cannot be read: invoices go without it.
 */
export async function mailLogo(url: string): Promise<string | null> {
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_WIDTH / image.naturalWidth, MAX_HEIGHT / image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    // JPEG has no transparency, and paper is white.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.88).split(",")[1] ?? null;
  }
  catch {
    return null;
  }
}
