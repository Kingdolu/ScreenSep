import React, { useEffect, useRef } from 'react';
import { SeparationLayer } from '../types';
import { rgbToHex } from '../utils/colorUtils';

interface LayerPreviewProps {
  layer: SeparationLayer;
  index: number;
}

export const LayerPreview: React.FC<LayerPreviewProps> = ({ layer, index }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current && layer.imageData) {
      const canvas = canvasRef.current;
      canvas.width = layer.imageData.width;
      canvas.height = layer.imageData.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Draw the black mask
        ctx.putImageData(layer.imageData, 0, 0);
      }
    }
  }, [layer]);

  return (
    <div className="bg-slate-800 p-4 rounded-lg border border-slate-700 flex flex-col items-center">
      <div className="flex items-center justify-between w-full mb-2">
        <span className="font-semibold text-slate-200">Layer {index + 1}</span>
        <div className="flex items-center space-x-2">
            <div 
                className="w-4 h-4 rounded-full border border-slate-500 shadow-sm"
                style={{ backgroundColor: rgbToHex(layer.color.r, layer.color.g, layer.color.b) }}
            />
            <span className="text-xs text-slate-400 font-mono">
                {rgbToHex(layer.color.r, layer.color.g, layer.color.b)}
            </span>
        </div>
      </div>
      <div className="relative w-full aspect-[3/4] bg-white rounded-sm overflow-hidden border border-slate-600">
        <canvas 
            ref={canvasRef} 
            className="w-full h-full object-contain"
        />
      </div>
      <div className="mt-2 text-xs text-slate-400 w-full text-center">
         Black area represents ink
      </div>
    </div>
  );
};