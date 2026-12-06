/** Общая палитра временной графики: тёмный сине-фиолетовый и бирюзовый. */
export const PALETTE = {
  outline: 0x0b0a16,
  void: 0x07060f,
  floorA: 0x1b1934,
  floorB: 0x1f1d3c,
  floorLine: 0x14122a,
  floorCrack: 0x121026,
  wallCap: 0x3a3566,
  wallCapLight: 0x4d4783,
  wallFace: 0x24203f,
  wallFaceDark: 0x191630,
  wallLine: 0x110f22,
  teal: 0x3fe0c5,
  tealDim: 0x1f7f78,
  tealDeep: 0x154a52,
  armorDark: 0x2b2950,
  armorMid: 0x47447a,
  armorLight: 0x7270ad,
  armorShine: 0xa9a7dd,
  steel: 0xcfdcef,
  steelDark: 0x7d8aa6,
  bone: 0xe2dcc8,
  boneShade: 0xa9a3a0,
  boneDark: 0x5f5a6e,
  eyeRed: 0xff4d5e,
  rust: 0x8c6a5a,
  danger: 0xff3b4e,
  hpBack: 0x0b0a16,
  hpRed: 0xe0445a,
  hpGreen: 0x4fe08a,
} as const;

export function css(color: number, alpha = 1): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}
