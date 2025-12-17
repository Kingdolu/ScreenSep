export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface ProcessingOptions {
  numColors: number;
  removeBackground: boolean;
  backgroundColor: RGB; // The color to treat as background
  trapping: number; // Pixels to expand
}

export interface SeparationLayer {
  color: RGB;
  name: string;
  imageData: ImageData; // The binary mask (black ink on white)
  frequency?: number; // Usage frequency in image
}

export interface ProcessingResult {
  layers: SeparationLayer[];
  previewUrl: string; // URL of the simulated print
  originalUrl: string;
  width: number;
  height: number;
}

export interface GeminiAnalysis {
  complexity: 'Low' | 'Medium' | 'High';
  recommendedMesh: string;
  warnings: string[];
  colorCountSuggestion: number;
  summary: string;
}

export interface ArtworkLayout {
  width: number; // mm
  height: number; // mm
  x: number; // mm (from left)
  y: number; // mm (from top)
  unit: 'mm' | 'cm' | 'in';
  maintainAspectRatio: boolean;
}
