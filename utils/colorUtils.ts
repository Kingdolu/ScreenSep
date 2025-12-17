import { RGB } from '../types';

export const rgbToHex = (r: number, g: number, b: number): string => {
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
};

export const hexToRgb = (hex: string): RGB => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 0, g: 0, b: 0 };
};

export const colorDistance = (c1: RGB, c2: RGB): number => {
  return Math.sqrt(
    Math.pow(c1.r - c2.r, 2) +
    Math.pow(c1.g - c2.g, 2) +
    Math.pow(c1.b - c2.b, 2)
  );
};

export const getLuminance = (c: RGB): number => {
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
};

// Simple K-Means implementation for color quantization
export const quantizeColors = (imageData: Uint8ClampedArray, k: number, ignoreColor?: RGB): RGB[] => {
  // 1. Initialize centroids randomly from data
  let centroids: RGB[] = [];
  const pixels: RGB[] = [];
  
  // Sampling to speed up initial clustering (stride of 40)
  for (let i = 0; i < imageData.length; i += 4 * 40) {
    const r = imageData[i];
    const g = imageData[i + 1];
    const b = imageData[i + 2];
    const a = imageData[i + 3];

    if (a < 128) continue; // Skip transparent
    
    // If we are ignoring a background color
    if (ignoreColor) {
      if (colorDistance({r,g,b}, ignoreColor) < 30) continue;
    }

    pixels.push({ r, g, b });
  }

  if (pixels.length < k) return pixels;

  // Pick random initial centroids
  for (let i = 0; i < k; i++) {
    centroids.push(pixels[Math.floor(Math.random() * pixels.length)]);
  }

  // 2. Iterate
  const maxIterations = 10;
  for (let iter = 0; iter < maxIterations; iter++) {
    const assignments: number[] = new Array(pixels.length).fill(0);
    const sums: RGB[] = new Array(k).fill(null).map(() => ({ r: 0, g: 0, b: 0 }));
    const counts: number[] = new Array(k).fill(0);

    // Assign pixels to nearest centroid
    for (let p = 0; p < pixels.length; p++) {
      let minDist = Infinity;
      let clusterIdx = 0;
      for (let c = 0; c < k; c++) {
        const dist = colorDistance(pixels[p], centroids[c]);
        if (dist < minDist) {
          minDist = dist;
          clusterIdx = c;
        }
      }
      assignments[p] = clusterIdx;
      sums[clusterIdx].r += pixels[p].r;
      sums[clusterIdx].g += pixels[p].g;
      sums[clusterIdx].b += pixels[p].b;
      counts[clusterIdx]++;
    }

    // Update centroids
    let changed = false;
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) continue;
      const newR = Math.round(sums[c].r / counts[c]);
      const newG = Math.round(sums[c].g / counts[c]);
      const newB = Math.round(sums[c].b / counts[c]);

      if (centroids[c].r !== newR || centroids[c].g !== newG || centroids[c].b !== newB) {
        centroids[c] = { r: newR, g: newG, b: newB };
        changed = true;
      }
    }

    if (!changed) break;
  }

  return centroids;
};
