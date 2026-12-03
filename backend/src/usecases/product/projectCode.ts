/** Builds the stable, URL-safe project code from its display name. */
export function projectCodeFromName(name: string) {
  const code = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/g, '');

  if (!code) throw new Error('Nama produk harus berisi huruf atau angka');
  return code;
}
