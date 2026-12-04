const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export const resolvePipelineColor = (color: string | null | undefined, fallback = "#94A3B8") =>
  color && HEX_COLOR.test(color) ? color : fallback;

const relativeLuminance = (color: string) => {
  const value = color.slice(1);
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * Preview pipeline menggunakan teks putih pada warna stage yang terasa gelap/menengah
 * (mis. biru dan merah), lalu hitam pada warna terang seperti hijau atau abu-abu.
 */
export function pipelineTextColor(color: string) {
  const luminance = relativeLuminance(color);
  return luminance < 0.45 ? "#F9FAFB" : "#111827";
}
