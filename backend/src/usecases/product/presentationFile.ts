const MAX_PRESENTATION_BYTES = 10 * 1024 * 1024;

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/** Tipe berkas presentasi yang diterima. Ekstensi diambil dari MIME, bukan nama berkas dari klien. */
const PRESENTATION_TYPES: Record<string, { extension: string; signatures: number[][] }> = {
  'application/pdf': { extension: 'pdf', signatures: [[0x25, 0x50, 0x44, 0x46]] },
  'image/jpeg': { extension: 'jpg', signatures: [[0xff, 0xd8, 0xff]] },
  'image/png': { extension: 'png', signatures: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]] },
  'image/webp': { extension: 'webp', signatures: [[0x52, 0x49, 0x46, 0x46]] },
  'application/vnd.ms-powerpoint': { extension: 'ppt', signatures: [OLE] },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': { extension: 'pptx', signatures: [ZIP] },
};

export const PRESENTATION_MIME_TYPES = Object.keys(PRESENTATION_TYPES);

export type ValidatedPresentation = { extension: string; mimeType: string; name: string };

function startsWith(buffer: Buffer, signature: number[], offset = 0) {
  return signature.every((byte, index) => buffer[offset + index] === byte);
}

/** Nama tampilan: tanpa path/karakter kontrol, UTF-8 yang dibaca multer sebagai latin1 dipulihkan. */
function displayName(originalName: string, extension: string) {
  const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
  const source = decoded.includes('\uFFFD') ? originalName : decoded;
  const base = source.split(String.fromCharCode(92)).pop()?.split('/').pop() ?? '';
  const cleaned = [...base]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 0x1f && code !== 0x7f;
    })
    .join('')
    .trim()
    .slice(0, 255);
  return cleaned || `presentasi.${extension}`;
}

/** Memastikan berkas presentasi sesuai MIME yang dideklarasikan, isinya benar, dan ukurannya wajar. */
export function validatePresentationFile(file: Express.Multer.File): ValidatedPresentation {
  const rule = PRESENTATION_TYPES[file.mimetype];
  const buffer = file.buffer;
  if (!rule || !buffer?.length || !rule.signatures.some((signature) => startsWith(buffer, signature))) {
    throw new Error('Unsupported file type');
  }
  // WebP berupa kontainer RIFF; penanda "WEBP" ada di byte ke-8.
  if (file.mimetype === 'image/webp' && !startsWith(buffer, [0x57, 0x45, 0x42, 0x50], 8)) {
    throw new Error('Unsupported file type');
  }
  if (buffer.length > MAX_PRESENTATION_BYTES) throw new Error('File too large');
  return { extension: rule.extension, mimeType: file.mimetype, name: displayName(file.originalname, rule.extension) };
}
