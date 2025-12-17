import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Move, PaintBucket, Eraser, Eye, EyeOff,
  AlignHorizontalJustifyCenter, AlignVerticalJustifyCenter, 
  Maximize
} from 'lucide-react';
import { ArtworkLayout, SeparationLayer, RGB } from '../types';
import { performFloodFill } from '../utils/imageProcessing';
import { rgbToHex } from '../utils/colorUtils';

interface PostProcessEditorProps {
  layers: SeparationLayer[];
  layout: ArtworkLayout;
  bgColor: RGB;
  onUpdateLayout: (layout: ArtworkLayout) => void;
  onUpdateLayer: (index: number, newData: ImageData) => void;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_MM = 10;

// Helpers
const fromMM = (val: number, unit: 'mm' | 'cm' | 'in') => {
  if (unit === 'cm') return Number((val / 10).toFixed(2));
  if (unit === 'in') return Number((val / 25.4).toFixed(2));
  return Number(val.toFixed(1));
};

export const PostProcessEditor: React.FC<PostProcessEditorProps> = ({
  layers,
  layout,
  bgColor,
  onUpdateLayout,
  onUpdateLayer
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Tools: 'move' | 'fill'
  const [activeTool, setActiveTool] = useState<'move' | 'fill'>('move');
  const [fillMode, setFillMode] = useState<'ink' | 'eraser'>('ink');
  const [selectedLayerIdx, setSelectedLayerIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'composite' | 'single'>('composite');
  
  // Transform State
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [initialLayout, setInitialLayout] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const [activeHandle, setActiveHandle] = useState<string | null>(null);
  const [showSnapLines, setShowSnapLines] = useState<{v: boolean, h: boolean}>({v: false, h: false});

  // Render Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || layers.length === 0) return;
    
    // We render at high res based on the image data, but scale via CSS
    const w = layers[0].imageData.width;
    const h = layers[0].imageData.height;
    
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fill BG
    if (viewMode === 'composite') {
        ctx.fillStyle = `rgb(${bgColor.r}, ${bgColor.g}, ${bgColor.b})`;
    } else {
        // In single mode, use a checkerboard or white
        ctx.fillStyle = '#FFFFFF';
    }
    ctx.fillRect(0, 0, w, h);

    const layersToRender = viewMode === 'single' ? [layers[selectedLayerIdx]] : layers;

    // Composite Layers
    layersToRender.forEach((layer, idx) => {
      // If we are in single view, the idx is always 0 in this filtered array, so we need actual index for color matching if needed
      // But we just render the layer passed.
      
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = w;
      tempCanvas.height = h;
      const tempCtx = tempCanvas.getContext('2d');
      if (!tempCtx) return;

      tempCtx.putImageData(layer.imageData, 0, 0);
      tempCtx.globalCompositeOperation = 'source-in';
      
      // Use layer color
      tempCtx.fillStyle = `rgb(${layer.color.r}, ${layer.color.g}, ${layer.color.b})`;
      tempCtx.fillRect(0, 0, w, h);

      ctx.drawImage(tempCanvas, 0, 0);
      
      // Highlight: If in composite view and fill tool, dim non-selected layers
      if (viewMode === 'composite' && activeTool === 'fill') {
        const actualIdx = layers.indexOf(layer);
        if (actualIdx !== selectedLayerIdx) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'; // Tint others
            ctx.fillRect(0, 0, w, h);
        }
      }
    });

  }, [layers, bgColor, activeTool, selectedLayerIdx, viewMode]);

  // Handle Drag / Resize (Similar to ArtworkEditor but for Post-Process)
  const handleDragStart = (e: React.MouseEvent) => {
    if (activeTool !== 'move') return;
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
    const rect = containerRef.current.getBoundingClientRect();
    const scale = A4_WIDTH_MM / rect.width;

    const dxPx = e.clientX - dragStart.x;
    const dyPx = e.clientY - dragStart.y;
    const dxMM = dxPx * scale;
    const dyMM = dyPx * scale;

    let snapV = false;
    let snapH = false;

    if (isDragging) {
      let newX = initialLayout.x + dxMM;
      let newY = initialLayout.y + dyMM;

      // Snap to Center Logic
      const centerX = A4_WIDTH_MM / 2;
      const centerY = A4_HEIGHT_MM / 2;
      const myCenterX = newX + (initialLayout.w / 2);
      const myCenterY = newY + (initialLayout.h / 2);
      
      if (Math.abs(myCenterX - centerX) < 2) {
          newX = centerX - (initialLayout.w / 2);
          snapV = true;
      }
      if (Math.abs(myCenterY - centerY) < 2) {
          newY = centerY - (initialLayout.h / 2);
          snapH = true;
      }

      // Clamp
      newX = Math.max(0, Math.min(newX, A4_WIDTH_MM - initialLayout.w));
      newY = Math.max(0, Math.min(newY, A4_HEIGHT_MM - initialLayout.h));

      onUpdateLayout({ ...layout, x: newX, y: newY });
    } else if (activeHandle) {
      // Resize Logic
      let newW = initialLayout.w;
      let newH = initialLayout.h;
      let newX = initialLayout.x;
      let newY = initialLayout.y;
      const aspectRatio = initialLayout.w / initialLayout.h;

      if (activeHandle.includes('e')) newW = initialLayout.w + dxMM;
      if (activeHandle.includes('w')) { newW = initialLayout.w - dxMM; newX = initialLayout.x + dxMM; }
      if (activeHandle.includes('s')) newH = initialLayout.h + dyMM;
      if (activeHandle.includes('n')) { newH = initialLayout.h - dyMM; newY = initialLayout.y + dyMM; }

      if (layout.maintainAspectRatio) {
        if (activeHandle === 'se' || activeHandle === 'e' || activeHandle === 's') {
            if (activeHandle === 's') newW = newH * aspectRatio;
            else newH = newW / aspectRatio;
        } else if (activeHandle === 'sw') {
            newH = newW / aspectRatio;
        } else if (activeHandle === 'nw' || activeHandle === 'ne') {
            newH = newW / aspectRatio;
            newY = initialLayout.y + (initialLayout.h - newH);
        }
      }

      if (newW < 10) newW = 10;
      if (newH < 10) newH = 10;

      onUpdateLayout({
        ...layout,
        width: newW, height: newH,
        x: activeHandle.includes('w') ? initialLayout.x + (initialLayout.w - newW) : newX,
        y: activeHandle.includes('n') ? initialLayout.y + (initialLayout.h - newH) : newY
      });
    }
    setShowSnapLines({ v: snapV, h: snapH });
  }, [isDragging, activeHandle, dragStart, initialLayout, layout, onUpdateLayout]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setActiveHandle(null);
    setShowSnapLines({ v: false, h: false });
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


  // Fill Tool Interaction
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (activeTool !== 'fill') return;
    if (!canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Map DOM coord to Image Pixel coord
    const w = layers[0].imageData.width;
    const h = layers[0].imageData.height;
    
    const pixelX = Math.floor((clickX / rect.width) * w);
    const pixelY = Math.floor((clickY / rect.height) * h);

    // Perform Flood Fill
    const targetLayer = layers[selectedLayerIdx];
    const newImageData = performFloodFill(targetLayer.imageData, pixelX, pixelY, fillMode);
    
    // Update Layer
    onUpdateLayer(selectedLayerIdx, newImageData);
  };

  // Alignment Helpers
  const alignCenter = (axis: 'h' | 'v' | 'both') => {
    let updates: Partial<ArtworkLayout> = {};
    if (axis === 'h' || axis === 'both') {
      updates.x = (A4_WIDTH_MM - layout.width) / 2;
    }
    if (axis === 'v' || axis === 'both') {
      updates.y = (A4_HEIGHT_MM - layout.height) / 2;
    }
    onUpdateLayout({ ...layout, ...updates });
  };

  const autoFit = () => {
    const safeW = A4_WIDTH_MM - (MARGIN_MM * 2);
    const safeH = A4_HEIGHT_MM - (MARGIN_MM * 2);
    
    const imgRatio = layout.width / layout.height;
    let newW = safeW;
    let newH = safeW / imgRatio;

    if (newH > safeH) {
      newH = safeH;
      newW = safeH * imgRatio;
    }
    
    onUpdateLayout({
      ...layout,
      width: newW,
      height: newH,
      x: MARGIN_MM + (safeW - newW) / 2,
      y: MARGIN_MM + (safeH - newH) / 2
    });
  };

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Post-Process Toolbar */}
      <div className="bg-slate-800 p-2 rounded-lg border border-slate-700 flex flex-wrap gap-4 items-center justify-between text-xs">
         
         <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTool('move')}
              className={`p-2 rounded flex items-center gap-2 ${activeTool === 'move' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-700'}`}
              title="Move & Resize"
            >
              <Move size={16} /> 
              <span className="hidden sm:inline">Transform</span>
            </button>
            <button
              onClick={() => setActiveTool('fill')}
              className={`p-2 rounded flex items-center gap-2 ${activeTool === 'fill' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-700'}`}
              title="Fill & Erase"
            >
              <PaintBucket size={16} />
              <span className="hidden sm:inline">Edit Layer</span>
            </button>
         </div>

         {activeTool === 'fill' && (
           <div className="flex items-center gap-3 border-l border-slate-700 pl-4">
             
             {/* Mode Toggle */}
             <div className="flex bg-slate-900 rounded p-0.5 border border-slate-700">
                <button 
                  onClick={() => setFillMode('ink')}
                  className={`px-2 py-1 rounded-sm flex items-center gap-1 ${fillMode === 'ink' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                  title="Fill (Add Ink)"
                >
                   <PaintBucket size={12} /> Ink
                </button>
                <button 
                  onClick={() => setFillMode('eraser')}
                  className={`px-2 py-1 rounded-sm flex items-center gap-1 ${fillMode === 'eraser' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                  title="Erase (Remove Ink)"
                >
                   <Eraser size={12} /> Erase
                </button>
             </div>

             {/* Layer Select */}
             <div className="flex items-center gap-2">
                <span className="text-slate-400">Layer:</span>
                <select 
                value={selectedLayerIdx}
                onChange={(e) => setSelectedLayerIdx(Number(e.target.value))}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200"
                >
                {layers.map((l, i) => (
                    <option key={i} value={i}>{l.name}</option>
                ))}
                </select>
                <div className="w-4 h-4 rounded-full border border-slate-500" style={{backgroundColor: rgbToHex(layers[selectedLayerIdx].color.r, layers[selectedLayerIdx].color.g, layers[selectedLayerIdx].color.b)}}></div>
             </div>

             {/* View Mode Toggle */}
             <button 
               onClick={() => setViewMode(viewMode === 'composite' ? 'single' : 'composite')}
               className={`p-1.5 rounded hover:bg-slate-700 ${viewMode === 'single' ? 'text-indigo-400' : 'text-slate-400'}`}
               title={viewMode === 'composite' ? "Show Single Layer" : "Show Composite"}
             >
                {viewMode === 'composite' ? <Eye size={16} /> : <EyeOff size={16} />}
             </button>
           </div>
         )}

         {activeTool === 'move' && (
            <div className="flex items-center gap-1 border-l border-slate-700 pl-4">
               <button onClick={() => alignCenter('h')} className="p-1.5 rounded hover:bg-slate-700 text-slate-300" title="Center Horizontal"><AlignHorizontalJustifyCenter size={16}/></button>
               <button onClick={() => alignCenter('v')} className="p-1.5 rounded hover:bg-slate-700 text-slate-300 transform rotate-90" title="Center Vertical"><AlignHorizontalJustifyCenter size={16}/></button>
               <button onClick={() => alignCenter('both')} className="p-1.5 rounded hover:bg-slate-700 text-slate-300" title="Center Page"><AlignVerticalJustifyCenter size={16}/></button>
               <div className="w-px h-4 bg-slate-700 mx-1"></div>
               <button onClick={autoFit} className="p-1.5 rounded hover:bg-slate-700 text-slate-300 flex items-center gap-1" title="Auto Fit">
                 <Maximize size={16}/> Auto-Fit
               </button>
            </div>
         )}
         
         <div className="ml-auto flex items-center gap-2 text-slate-500 font-mono">
            <span>{fromMM(layout.width, layout.unit)} x {fromMM(layout.height, layout.unit)} {layout.unit}</span>
         </div>
      </div>

      {/* Editor Canvas Area */}
      <div className="flex-1 bg-slate-800/50 rounded-xl overflow-hidden flex items-center justify-center p-8 relative border-2 border-dashed border-slate-700">
        
        <div 
          ref={containerRef}
          className="bg-white shadow-2xl relative"
          style={{
            aspectRatio: `${A4_WIDTH_MM}/${A4_HEIGHT_MM}`,
            height: '100%',
            maxHeight: '100%',
          }}
        >
          {/* Snap Guides */}
          {showSnapLines.v && <div className="absolute top-0 bottom-0 left-1/2 w-px bg-indigo-500 z-20"></div>}
          {showSnapLines.h && <div className="absolute left-0 right-0 top-1/2 h-px bg-indigo-500 z-20"></div>}
          
          {/* Printable Margin Guide */}
          <div className="absolute inset-0 border border-dashed border-blue-200 pointer-events-none" style={{ margin: '10px' }} />

          {/* Render Layers & Interaction Layer */}
          <div
            onMouseDown={handleDragStart}
            onClick={handleCanvasClick}
            className={`absolute ${activeTool === 'move' ? 'cursor-move' : 'cursor-crosshair'} group select-none`}
            style={{
              left: `${(layout.x / A4_WIDTH_MM) * 100}%`,
              top: `${(layout.y / A4_HEIGHT_MM) * 100}%`,
              width: `${(layout.width / A4_WIDTH_MM) * 100}%`,
              height: `${(layout.height / A4_HEIGHT_MM) * 100}%`,
            }}
          >
             <canvas 
               ref={canvasRef}
               className="w-full h-full object-fill pointer-events-none" 
             />

             {/* Bounding Box for Move Tool */}
             {activeTool === 'move' && (
                <div className="absolute inset-0 border border-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity">
                    {/* Handles */}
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
             )}
          </div>
          
          <div className="absolute bottom-2 right-2 text-[10px] text-slate-300 pointer-events-none">A4 (210 x 297mm)</div>
        </div>
      </div>
      
      <div className="text-center text-xs text-slate-500">
         {activeTool === 'move' 
            ? 'Drag to move • Drag corners to resize • Snap to center enabled' 
            : 'Click to Fill/Erase in selected layer • Use "Single" view to isolate layer'}
      </div>
    </div>
  );
};
