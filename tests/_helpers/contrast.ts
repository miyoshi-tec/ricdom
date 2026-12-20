// 実ブラウザのテスト用: 色のコントラスト比 (WCAG 2) を、ブラウザが計算した色から求める。
//
// getComputedStyle の色は、ブラウザと書き方によって rgb()・color(srgb …)・color(xyz-d65 …)・oklch() など形が違う。
// canvas に塗って 1 画素を読むと、どの形でも sRGB の 8 ビットになる (アルファは重ねて塗った結果として読む)。

const canvas = (): CanvasRenderingContext2D => {
  const cv = document.createElement('canvas');
  cv.width = 1;
  cv.height = 1;
  return cv.getContext('2d', { willReadFrequently: true })!;
};

/**
 * 色を下から順に重ねて塗った結果の sRGB (0〜255)。最初の色の下は白 (透明なページの地はブラウザの白)。
 * 例: layered(地の色, 半透明の帯の色) = 帯を地の上に塗った色。
 */
export const layered = (...colors: string[]): [number, number, number] => {
  const cx = canvas();
  cx.fillStyle = '#fff';
  cx.fillRect(0, 0, 1, 1);
  for (const c of colors) {
    cx.fillStyle = '#000'; // 読めない色の名前は前の値を残すので、先に既知の値にしておく
    cx.fillStyle = c;
    cx.fillRect(0, 0, 1, 1);
  }
  const [r, g, b] = cx.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!];
};

const lin = (v: number): number => {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};

/** WCAG の相対輝度 */
export const luminance = ([r, g, b]: [number, number, number]): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

/** WCAG のコントラスト比 (1〜21) */
export const contrast = (a: [number, number, number], b: [number, number, number]): number => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
