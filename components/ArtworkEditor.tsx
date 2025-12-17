import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Move, Lock, Unlock, ArrowRight, CornerRightDown } from 'lucide-react';
import { ArtworkLayout } from '../types';

interface ArtworkEditorProps {
  imageUrl: string;
  layout: ArtworkLayout;
  onChange: (layout: ArtworkLayout) => void;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

// Helpers for unit conversion
const toMM = (val: number, unit: 'mm' | 'cm' | 'in') => {
  if (unit === 'cm') return val * 10;
  if (unit === 'in') return val * 25.4;
  return val;
};

const fromMM = (val: number, unit: 'mm' | 'cm' | 'in') => {
  if (unit === 'cm') return Number((val / 10).toFixed(2));
  if (unit === 'in') return Number((val / 25.4).toFixed(2));
  return Number(val.toFixed(1));
};

export const ArtworkEditor: React.FC<ArtworkEditorProps> = ({ imageUrl, layout, onChange }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [initialLayout, setInitialLayout] = useState({ x: 0, y: 0, w: 0, h: 0 });
  
  const [activeHandle, setActiveHandle] = useState<string | null>(null);

  // Initialize layout if zero
  useEffect(() => {
    if (layout.width === 0 || layout.height === 0) {
      const img = new Image();
      img.src = imageUrl;
      img.onload = () => {
        // Default fit to width - margin
        const margin = 20;
        const targetW = A4_WIDTH_MM - (margin * 2);
        const ratio = img.height / img.width;
        const targetH = targetW * ratio;
        
        onChange({
          ...layout,
          width: targetW,
          height: targetH,
          x: (A4_WIDTH_MM - targetW) / 2,
          y: (A4_HEIGHT_MM - targetH) / 2
        });
      };
    }
  }, [imageUrl]);

  const handleDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
    setInitialLayout({ x: layout.x, y: layout.y, w: layout.width, h: layout.height });
  };

  const handleResizeStart = (e: React.MouseEvent, handle: string) => {
    e.stopPropagation();
    e.preventDefault();
    setActiveHandle(handle);
    setDragStart({ x: e.clientX, y: e.clientY });
    setInitialLayout({ x: layout.x, y: layout.y, w: layout.width, h: layout.height });
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!containerRef.current) return;
    
    // Calculate pixels per mm based on current container size
    const rect = containerRef.current.getBoundingClientRect();
    const scale = A4_WIDTH_MM / rect.width; // mm per pixel

    const dxPx = e.clientX - dragStart.x;
    const dyPx = e.clientY - dragStart.y;
    
    const dxMM = dxPx * scale;
    const dyMM = dyPx * scale;

    if (isDragging) {
      // Move logic
      let newX = initialLayout.x + dxMM;
      let newY = initialLayout.y + dyMM;
      
      // Clamp to page
      newX = Math.max(0, Math.min(newX, A4_WIDTH_MM - initialLayout.w));
      newY = Math.max(0, Math.min(newY, A4_HEIGHT_MM - initialLayout.h));

      onChange({ ...layout, x: newX, y: newY });
    } else if (activeHandle) {
      // Resize logic
      let newW = initialLayout.w;
      let newH = initialLayout.h;
      let newX = initialLayout.x;
      let newY = initialLayout.y;

      const aspectRatio = initialLayout.w / initialLayout.h;

      if (activeHandle.includes('e')) newW = initialLayout.w + dxMM;
      if (activeHandle.includes('w')) {
        newW = initialLayout.w - dxMM;
        newX = initialLayout.x + dxMM;
      }
      if (activeHandle.includes('s')) newH = initialLayout.h + dyMM;
      if (activeHandle.includes('n')) {
        newH = initialLayout.h - dyMM;
        newY = initialLayout.y + dyMM;
      }

      // Maintain Aspect Ratio
      if (layout.maintainAspectRatio) {
        if (activeHandle === 'se' || activeHandle === 'e' || activeHandle === 's') {
            // Priority to Width for E/SE, Height for S
            if (activeHandle === 's') newW = newH * aspectRatio;
            else newH = newW / aspectRatio;
        } else if (activeHandle === 'sw') {
            newH = newW / aspectRatio;
            // X is already adjusted above, but since H changed, Y is fine (bottom anchor)
        } else if (activeHandle === 'nw') {
            newH = newW / aspectRatio;
            newY = initialLayout.y + (initialLayout.h - newH); // Anchor bottom-right relative to change
        } else if (activeHandle === 'ne') {
            newH = newW / aspectRatio;
            newY = initialLayout.y + (initialLayout.h - newH);
        }
      }

      // Minimum size constraint (10mm)
      if (newW < 10) newW = 10;
      if (newH < 10) newH = 10;

      // Update
      onChange({
        ...layout,
        width: newW,
        height: newH,
        x: activeHandle.includes('w') ? initialLayout.x + (initialLayout.w - newW) : newX,
        y: activeHandle.includes('n') ? initialLayout.y + (initialLayout.h - newH) : newY
      });
    }
  }, [isDragging, activeHandle, dragStart, initialLayout, layout, onChange]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setActiveHandle(null);
  }, []);

  useEffect(() => {
    if (isDragging || activeHandle) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, activeHandle, handleMouseMove, handleMouseUp]);

  // Handle Input Changes
  const handleInputChange = (field: 'width' | 'height' | 'x' | 'y', value: string) => {
    const num = parseFloat(value);
    if (isNaN(num)) return;
    
    const mmVal = toMM(num, layout.unit);
    let updates: Partial<ArtworkLayout> = { [field]: mmVal };

    if (layout.maintainAspectRatio) {
      const ratio = layout.width / layout.height;
      if (field === 'width') {
        updates.height = mmVal / ratio;
      } else if (field === 'height') {
        updates.width = mmVal * ratio;
      }
    }

    onChange({ ...layout, ...updates });
  };

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Toolbar */}
      <div className="bg-slate-800 p-2 rounded-lg border border-slate-700 flex flex-wrap gap-4 items-center justify-center text-xs">
         <div className="flex items-center space-x-2 border-r border-slate-700 pr-4">
            <span className="text-slate-400">Unit:</span>
            <select 
              value={layout.unit} 
              onChange={(e) => onChange({...layout, unit: e.target.value as any})}
              className="bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-slate-200 focus:ring-1 focus:ring-indigo-500 outline-none"
            >
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="in">in</option>
            </select>
         </div>

         <div className="flex items-center space-x-2">
           <label className="text-slate-400">W:</label>
           <input 
             type="number" 
             step="0.1"
             value={fromMM(layout.width, layout.unit)}
             onChange={(e) => handleInputChange('width', e.target.value)}
             className="w-16 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-slate-200 text-center"
           />
           <label className="text-slate-400">H:</label>
           <input 
             type="number" 
             step="0.1"
             value={fromMM(layout.height, layout.unit)}
             onChange={(e) => handleInputChange('height', e.target.value)}
             className="w-16 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-slate-200 text-center"
           />
           <button 
             onClick={() => onChange({...layout, maintainAspectRatio: !layout.maintainAspectRatio})}
             className={`p-1 rounded hover:bg-slate-700 ${layout.maintainAspectRatio ? 'text-indigo-400' : 'text-slate-500'}`}
             title="Lock Aspect Ratio"
           >
             {layout.maintainAspectRatio ? <Lock size={14} /> : <Unlock size={14} />}
           </button>
         </div>

         <div className="flex items-center space-x-2 border-l border-slate-700 pl-4">
            <label className="text-slate-400">X:</label>
            <input 
             type="number"
             step="1"
             value={fromMM(layout.x, layout.unit)}
             onChange={(e) => handleInputChange('x', e.target.value)}
             className="w-14 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-slate-200 text-center"
           />
            <label className="text-slate-400">Y:</label>
            <input 
             type="number"
             step="1"
             value={fromMM(layout.y, layout.unit)}
             onChange={(e) => handleInputChange('y', e.target.value)}
             className="w-14 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-slate-200 text-center"
           />
         </div>
         
         <div className="text-slate-500 ml-auto flex items-center">
            <span className="mr-1">{layout.width < A4_WIDTH_MM && layout.height < A4_HEIGHT_MM ? 'Fits A4' : 'Oversize'}</span>
            <div className={`w-2 h-2 rounded-full ${layout.width <= A4_WIDTH_MM && layout.height <= A4_HEIGHT_MM ? 'bg-green-500' : 'bg-red-500'}`}></div>
         </div>
      </div>

      {/* Canvas Area */}
      <div className="flex-1 bg-slate-800/50 rounded-xl overflow-hidden flex items-center justify-center p-8 relative border-2 border-dashed border-slate-700">
        
        {/* A4 Paper */}
        <div 
          ref={containerRef}
          className="bg-white shadow-2xl relative"
          style={{
            aspectRatio: `${A4_WIDTH_MM}/${A4_HEIGHT_MM}`,
            height: '100%',
            maxHeight: '100%',
          }}
        >
          {/* Printable Area Guides (Safe Margin) */}
          <div className="absolute inset-0 border border-dashed border-blue-200 pointer-events-none" style={{ margin: '10px' }} />

          {/* Artwork Container */}
          <div
            onMouseDown={handleDragStart}
            className="absolute cursor-move group select-none"
            style={{
              left: `${(layout.x / A4_WIDTH_MM) * 100}%`,
              top: `${(layout.y / A4_HEIGHT_MM) * 100}%`,
              width: `${(layout.width / A4_WIDTH_MM) * 100}%`,
              height: `${(layout.height / A4_HEIGHT_MM) * 100}%`,
            }}
          >
            {/* Image */}
            <img 
              src={imageUrl} 
              alt="Artwork" 
              className="w-full h-full object-fill pointer-events-none opacity-90 group-hover:opacity-100 transition-opacity"
            />
            
            {/* Bounding Box (Visible on Hover or Active) */}
            <div className="absolute inset-0 border border-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity">
               {/* Drag Overlay */}
               <div className="absolute inset-0 bg-indigo-500/10 pointer-events-none"></div>

               {/* Size Label */}
               <div className="absolute -top-6 left-0 bg-indigo-600 text-white text-[10px] px-1 rounded shadow pointer-events-none whitespace-nowrap">
                  {fromMM(layout.width, layout.unit)} x {fromMM(layout.height, layout.unit)} {layout.unit}
               </div>

               {/* Resize Handles */}
               {['nw', 'ne', 'sw', 'se'].map((h) => (
                 <div
                   key={h}
                   onMouseDown={(e) => handleResizeStart(e, h)}
                   className={`absolute w-3 h-3 bg-white border-2 border-indigo-600 rounded-full z-10 hover:bg-indigo-100
                     ${h === 'nw' ? '-top-1.5 -left-1.5 cursor-nw-resize' : ''}
                     ${h === 'ne' ? '-top-1.5 -right-1.5 cursor-ne-resize' : ''}
                     ${h === 'sw' ? '-bottom-1.5 -left-1.5 cursor-sw-resize' : ''}
                     ${h === 'se' ? '-bottom-1.5 -right-1.5 cursor-se-resize' : ''}
                   `}
                 />
               ))}
            </div>
          </div>
          
          {/* A4 Watermark */}
          <div className="absolute bottom-2 right-2 text-[10px] text-slate-300 pointer-events-none">A4 (210 x 297mm)</div>
        </div>
      </div>
      
      <div className="text-center text-xs text-slate-500">
         Drag artwork to position • Use handles to resize • Final output respects these settings
      </div>
    </div>
  );
};
