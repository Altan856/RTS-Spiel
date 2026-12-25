/**
 * Kürzt die Angabe des Browsers auf den Namen der Grafikkarte.
 * Chrome liefert zum Beispiel „ANGLE (AMD, AMD Radeon(TM) 660M (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)“.
 */
export function shortGpuName(raw: string): string {
  const name = /^ANGLE \([^,]+, (.+)\)$/.exec(raw)?.[1] ?? raw;
  return name
    .replace(/\s*(\(0x|Direct3D|OpenGL|, D3D|, or similar|, Unspecified).*$/i, '')
    .replace(/\((TM|R)\)/gi, '')
    .replace(/^ANGLE \w+ Renderer: /, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}
