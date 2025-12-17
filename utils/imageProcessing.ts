import { RGB, SeparationLayer, ProcessingOptions, ArtworkLayout } from '../types';
import { colorDistance, quantizeColors, rgbToHex } from './colorUtils';

// Helper: Grayscale Conversion
const getGrayscale = (data: Uint8ClampedArray, width: number, height: number) => {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return gray;
};

// Helper: Sobel Edge Detection
const computeGradients = (gray: Uint8Array, width: number, height: number) => {
  const magnitudes = new Uint8Array(width * height);
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;

      // Sobel Kernels
      // Gx: [-1 0 1]
      //     [-2 0 2]
      //     [-1 0 1]
      const gx = 
        (-1 * gray[i - width - 1]) + (1 * gray[i - width + 1]) +
        (-2 * gray[i - 1])         + (2 * gray[i + 1]) +
        (-1 * gray[i + width - 1]) + (1 * gray[i + width + 1]);

      // Gy: [-1 -2 -1]
      //     [ 0  0  0]
      //     [ 1  2  1]
      const gy = 
        (-1 * gray[i - width - 1]) + (-2 * gray[i - width]) + (-1 * gray[i - width + 1]) +
        (1 * gray[i + width - 1])  + (2 * gray[i + width])  + (1 * gray[i + width + 1]);

      const mag = Math.sqrt(gx * gx + gy * gy);
      magnitudes[i] = mag > 255 ? 255 : mag;
    }
  }
  return magnitudes;
};

// Helper: Morphological Operations (Erode/Dilate)
const performMorphology = (mask: Uint8Array, width: number, height: number, type: 'erode' | 'dilate') => {
  const result = new Uint8Array(mask.length);
  const radius = 1; // 3x3 kernel

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const val = mask[i];

      if (type === 'erode') {
        // Erode: 1 only if all neighbors are 1
        if (val === 1) {
          let keep = true;
          for (let ky = -radius; ky <= radius; ky++) {
            for (let kx = -radius; kx <= radius; kx++) {
              const ny = y + ky;
              const nx = x + kx;
              if (ny >= 0 && ny < height && nx >= 0 && nx < width) {
                if (mask[ny * width + nx] === 0) {
                  keep = false;
                  break;
                }
              } else {
                keep = false; // Border handling
                break;
              }
            }
            if (!keep) break;
          }
          result[i] = keep ? 1 : 0;
        } else {
          result[i] = 0;
        }
      } else {
        // Dilate: 1 if any neighbor is 1
        if (val === 0) {
          let becomeOne = false;
          for (let ky = -radius; ky <= radius; ky++) {
            for (let kx = -radius; kx <= radius; kx++) {
              const ny = y + ky;
              const nx = x + kx;
              if (ny >= 0 && ny < height && nx >= 0 && nx < width) {
                if (mask[ny * width + nx] === 1) {
                  becomeOne = true;
                  break;
                }
              }
            }
            if (becomeOne) break;
          }
          result[i] = becomeOne ? 1 : 0;
        } else {
          result[i] = 1;
        }
      }
    }
  }
  return result;
};

// Helper: Flood Fill
export const performFloodFill = (
  imageData: ImageData,
  startX: number,
  startY: number,
  mode: 'ink' | 'eraser' = 'ink'
): ImageData => {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;
  
  // Create a copy to mutate
  const newImageData = new ImageData(
    new Uint8ClampedArray(data),
    width,
    height
  );
  const pixelData = newImageData.data;

  // Get starting pixel alpha
  const startIdx = (startY * width + startX) * 4;
  const startAlpha = pixelData[startIdx + 3];

  // Validity check:
  // If mode is ink (fill), we need start pixel to be transparent (alpha < 128)
  if (mode === 'ink' && startAlpha >= 128) return newImageData; 
  // If mode is eraser, we need start pixel to be opaque (alpha >= 128)
  if (mode === 'eraser' && startAlpha < 128) return newImageData;

  const stack = [[startX, startY]];
  
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const idx = (y * width + x) * 4;

    if (x < 0 || x >= width || y < 0 || y >= height) continue;
    
    const currentAlpha = pixelData[idx + 3];
    let shouldAct = false;

    if (mode === 'ink') {
        // Fill: Target is transparent
        if (currentAlpha < 128) shouldAct = true;
    } else {
        // Erase: Target is opaque
        if (currentAlpha >= 128) shouldAct = true;
    }

    if (shouldAct) {
      if (mode === 'ink') {
          // Set to solid black ink
          pixelData[idx] = 0;
          pixelData[idx + 1] = 0;
          pixelData[idx + 2] = 0;
          pixelData[idx + 3] = 255;
      } else {
          // Set to transparent
          pixelData[idx + 3] = 0;
      }

      // Push neighbors
      stack.push([x + 1, y]);
      stack.push([x - 1, y]);
      stack.push([x, y + 1]);
      stack.push([x, y - 1]);
    }
  }
  
  return newImageData;
};

export const processImage = async (
  imageUrl: string,
  options: ProcessingOptions,
  layout?: ArtworkLayout
): Promise<SeparationLayer[]> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.src = imageUrl;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error("Could not get canvas context"));
        return;
      }

      // 1. Resize/Normalize Logic
      let targetWidth = 1500;
      let targetHeight = 1500;

      if (layout && layout.width > 0) {
        const dpi = 300;
        const mmToInch = 1 / 25.4;
        const widthInches = layout.width * mmToInch;
        const heightInches = layout.height * mmToInch;
        
        targetWidth = Math.round(widthInches * dpi);
        targetHeight = Math.round(heightInches * dpi);
        
        // Clamp
        const MAX_PX = 4096;
        if (targetWidth > MAX_PX || targetHeight > MAX_PX) {
            const ratio = Math.min(MAX_PX / targetWidth, MAX_PX / targetHeight);
            targetWidth = Math.round(targetWidth * ratio);
            targetHeight = Math.round(targetHeight * ratio);
        }
      } else {
          // Fallback
          const MAX_DIM = 1500;
          let width = img.width;
          let height = img.height;
          if (width > MAX_DIM || height > MAX_DIM) {
            const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          targetWidth = width;
          targetHeight = height;
      }

      canvas.width = targetWidth;
      canvas.height = targetHeight;
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
      const data = imageData.data;

      // 2. Advanced Background Removal
      if (options.removeBackground) {
        const gray = getGrayscale(data, targetWidth, targetHeight);
        const gradients = computeGradients(gray, targetWidth, targetHeight);
        let mask = new Uint8Array(targetWidth * targetHeight);
        
        const bg = options.backgroundColor;
        const colorThreshold = 40;
        const looseColorThreshold = 20;
        const edgeThreshold = 50;

        for (let i = 0; i < targetWidth * targetHeight; i++) {
            const idx = i * 4;
            const dist = colorDistance(
                {r: data[idx], g: data[idx+1], b: data[idx+2]}, 
                bg
            );
            const grad = gradients[i];

            if (dist > colorThreshold || (dist > looseColorThreshold && grad > edgeThreshold)) {
                mask[i] = 1;
            } else {
                mask[i] = 0;
            }
        }

        mask = performMorphology(mask, targetWidth, targetHeight, 'erode');
        mask = performMorphology(mask, targetWidth, targetHeight, 'dilate');

        for (let i = 0; i < targetWidth * targetHeight; i++) {
            if (mask[i] === 0) {
                data[i * 4 + 3] = 0;
            } else {
                if (data[i * 4 + 3] < 20) data[i * 4 + 3] = 255; 
            }
        }
        
        ctx.putImageData(imageData, 0, 0);
      }

      // 3. Identify Palette (K-Means)
      const palette = quantizeColors(
        data, 
        options.numColors, 
        options.removeBackground ? options.backgroundColor : undefined
      );

      // 4. Generate Layers
      const layers: SeparationLayer[] = palette.map((color, index) => {
        return {
          color,
          name: `Spot Color ${index + 1} (${rgbToHex(color.r, color.g, color.b)})`,
          imageData: new ImageData(targetWidth, targetHeight),
          frequency: 0
        };
      });

      // 5. Pixel Assignment
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];

        if (a < 128) continue;

        let minDist = Infinity;
        let closestIdx = -1;

        for (let j = 0; j < palette.length; j++) {
          const dist = colorDistance({r,g,b}, palette[j]);
          if (dist < minDist) {
            minDist = dist;
            closestIdx = j;
          }
        }

        if (closestIdx !== -1) {
          const layerData = layers[closestIdx].imageData.data;
          
          const layerIdx = i;
          layerData[layerIdx] = 0;     // R
          layerData[layerIdx + 1] = 0; // G
          layerData[layerIdx + 2] = 0; // B
          layerData[layerIdx + 3] = 255; // A
          
          layers[closestIdx].frequency = (layers[closestIdx].frequency || 0) + 1;
        }
      }

      resolve(layers);
    };
    img.onerror = (err) => reject(err);
  });
};

export const createCompositePreview = (layers: SeparationLayer[], width: number, height: number, bgColor: RGB): string => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = `rgb(${bgColor.r}, ${bgColor.g}, ${bgColor.b})`;
  ctx.fillRect(0, 0, width, height);

  layers.forEach(layer => {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return;

    tempCtx.putImageData(layer.imageData, 0, 0);

    tempCtx.globalCompositeOperation = 'source-in';
    tempCtx.fillStyle = `rgb(${layer.color.r}, ${layer.color.g}, ${layer.color.b})`;
    tempCtx.fillRect(0, 0, width, height);

    ctx.drawImage(tempCanvas, 0, 0);
  });

  return canvas.toDataURL('image/png');
};
