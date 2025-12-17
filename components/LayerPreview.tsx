import React, { useEffect, useRef } from 'react';
import { SeparationLayer } from '../types';
import { rgbToHex } from '../utils/colorUtils';

interface LayerPreviewProps {
  layer: SeparationLayer;
  index: number;
  viewMode: 'colored' | 'black';
}

export const LayerPreview: React.FC<LayerPreviewProps> = ({ layer, index, viewMode }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current && layer.imageData) {
      const canvas = canvasRef.current;
      const w = layer.imageData.width;
      const h = layer.imageData.height;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Clear and set background
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);

        if (viewMode === 'black') {
          // Standard film view: Black ink on white
          ctx.putImageData(layer.imageData, 0, 0);
        } else {
          // Colored spot view
          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = w;
          tempCanvas.height = h;
          const tempCtx = tempCanvas.getContext('2d');
          if (tempCtx) {
            tempCtx.putImageData(layer.imageData, 0, 0);
            tempCtx.globalCompositeOperation = 'source-in';
            tempCtx.fillStyle = `rgb(${layer.color.r}, ${layer.color.g}, ${layer.color.b})`;
            tempCtx.fillRect(0, 0, w, h);
            ctx.drawImage(tempCanvas, 0, 0);
          }
        }
      }
    }
  }, [layer, viewMode]);

  return (
    <div className="bg-slate-800 p-4 rounded-lg border border-slate-700 flex flex-col items-center">
      <div className="flex items-center justify-between w-full mb-3">
        <div className="flex flex-col">
          <span className="font-semibold text-slate-200 text-sm">Layer {index + 1}</span>
          <span className="text-[10px] text-slate-500 truncate max-w-[100px]">{layer.name}</span>
        </div>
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
      <div className="relative w-full aspect-[3/4] bg-white rounded-sm overflow-hidden border border-slate-600 group">
        <canvas 
            ref={canvasRef} 
            className="w-full h-full object-contain"
        />
        {/* Subtle hover overlay with label moved to top-right corner */}
        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-black/5 flex items-start justify-end p-2 transition-opacity pointer-events-none">
          <span className="bg-indigo-600 text-white text-[9px] px-1.5 py-0.5 rounded shadow-md font-bold uppercase tracking-tighter">
            {viewMode === 'black' ? 'Film' : 'Spot'}
          </span>
        </div>
      </div>
      <div className="mt-3 text-[10px] text-slate-500 w-full flex justify-between px-1">
         <span>300 DPI Output</span>
         <span>{viewMode === 'black' ? 'High Contrast' : 'Visual Preview'}</span>
      </div>
    </div>
  );
};