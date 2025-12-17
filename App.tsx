import React, { useState, useEffect, useCallback } from 'react';
import { Upload, Layers, Download, Palette, AlertTriangle, Wand2, Info, SquareDashed, LayoutTemplate, PenTool } from 'lucide-react';
import { Button } from './components/Button';
import { LayerPreview } from './components/LayerPreview';
import { ArtworkEditor } from './components/ArtworkEditor';
import { PostProcessEditor } from './components/PostProcessEditor';
import { ProcessingOptions, ProcessingResult, RGB, GeminiAnalysis, ArtworkLayout } from './types';
import { processImage, createCompositePreview } from './utils/imageProcessing';
import { generateSeparationPDF } from './utils/pdfGenerator';
import { analyzeArtwork } from './services/geminiService';
import { hexToRgb, rgbToHex } from './utils/colorUtils';

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<ProcessingResult | null>(null);
  const [analysis, setAnalysis] = useState<GeminiAnalysis | null>(null);
  
  // Options
  const [numColors, setNumColors] = useState(4);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [includeGuides, setIncludeGuides] = useState(false);
  
  // Layout State
  const [layout, setLayout] = useState<ArtworkLayout>({
      width: 0, height: 0, x: 0, y: 0, unit: 'mm', maintainAspectRatio: true
  });
  
  // Tabs: 'layout' | 'editor' | 'layers'
  // Renamed 'preview' to 'editor' for Post-Process Editing
  const [activeTab, setActiveTab] = useState<'layout' | 'editor' | 'layers'>('layout');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      const url = URL.createObjectURL(selectedFile);
      setImageUrl(url);
      setResult(null); // Reset previous results
      setAnalysis(null);
      
      // Reset layout defaults will happen inside ArtworkEditor when url changes
      setLayout({ width: 0, height: 0, x: 0, y: 0, unit: 'mm', maintainAspectRatio: true });

      setActiveTab('layout');
      
      // Auto-analyze
      triggerAnalysis(selectedFile);
    }
  };

  const triggerAnalysis = async (file: File) => {
    setIsAnalyzing(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = (reader.result as string).split(',')[1];
      const result = await analyzeArtwork(base64);
      setAnalysis(result);
      if (result.colorCountSuggestion) {
        setNumColors(Math.min(Math.max(result.colorCountSuggestion, 2), 8));
      }
      setIsAnalyzing(false);
    };
    reader.readAsDataURL(file);
  };

  const handleProcess = async () => {
    if (!imageUrl) return;
    setIsProcessing(true);

    try {
      // Small delay to let UI render loading state
      setTimeout(async () => {
        const bgRgb: RGB = hexToRgb(bgColor);
        const options: ProcessingOptions = {
            numColors,
            removeBackground,
            backgroundColor: bgRgb,
            trapping: 1
        };

        const layers = await processImage(imageUrl, options, layout);
        
        // Create composite preview (initial)
        const w = layers[0].imageData.width;
        const h = layers[0].imageData.height;
        const previewUrl = createCompositePreview(layers, w, h, options.removeBackground ? {r:255,g:255,b:255} : bgRgb);

        setResult({
            layers,
            previewUrl,
            originalUrl: imageUrl,
            width: w,
            height: h
        });
        setActiveTab('editor'); // Switch to editor immediately
        setIsProcessing(false);
      }, 100);
    } catch (err) {
      console.error(err);
      setIsProcessing(false);
      alert("Error processing image");
    }
  };

  const handleLayerUpdate = (index: number, newImageData: ImageData) => {
    if (!result) return;
    const newLayers = [...result.layers];
    newLayers[index] = { ...newLayers[index], imageData: newImageData };
    
    // We update the whole result object
    setResult({ ...result, layers: newLayers });
    // Note: We don't necessarily need to regenerate previewUrl string since PostProcessEditor renders from ImageData directly
  };

  const handleDownloadPDF = () => {
    if (!result || !file) return;
    // PDF generator uses the current 'layout' state and 'result.layers'
    generateSeparationPDF(result.layers, result.width, result.height, file.name, includeGuides, layout);
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 p-4 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <Layers className="h-6 w-6 text-indigo-500" />
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400">
              ScreenSep Pro
            </h1>
          </div>
          <div>
            <span className="text-xs text-slate-400">Professional Separation Tool</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Panel: Controls */}
        <section className="lg:col-span-3 space-y-6">
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 shadow-lg">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center">
              <Upload className="h-4 w-4 mr-2" /> Input
            </h2>
            
            <div className="relative border-2 border-dashed border-slate-600 rounded-lg p-6 hover:border-indigo-500 transition-colors bg-slate-800/50 text-center">
              <input 
                type="file" 
                accept="image/png, image/jpeg, image/jpg"
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div className="flex flex-col items-center pointer-events-none">
                <Upload className="h-8 w-8 text-slate-500 mb-2" />
                <span className="text-sm text-slate-400 font-medium">Click to Upload Artwork</span>
                <span className="text-xs text-slate-500 mt-1">PNG, JPG (Max 5MB)</span>
              </div>
            </div>
            
            {file && (
              <div className="mt-4 p-3 bg-slate-900/50 rounded flex items-center justify-between">
                <span className="text-xs text-slate-300 truncate max-w-[150px]">{file.name}</span>
                <span className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
              </div>
            )}
          </div>

          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 shadow-lg">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center">
              <Palette className="h-4 w-4 mr-2" /> Configuration
            </h2>

            <div className="space-y-5">
              <div>
                <label className="flex justify-between text-sm text-slate-400 mb-2">
                  <span>Spot Colors</span>
                  <span className="text-indigo-400 font-mono">{numColors}</span>
                </label>
                <input 
                  type="range" 
                  min="2" 
                  max="8" 
                  value={numColors} 
                  onChange={(e) => setNumColors(parseInt(e.target.value))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
                <div className="flex justify-between text-xs text-slate-600 mt-1">
                  <span>2</span>
                  <span>8</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <label className="text-sm text-slate-400">Remove Background</label>
                <button 
                  onClick={() => setRemoveBackground(!removeBackground)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${removeBackground ? 'bg-indigo-600' : 'bg-slate-600'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${removeBackground ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>

              {removeBackground && (
                 <div>
                    <label className="block text-xs text-slate-500 mb-2">Background Color to Remove</label>
                    <div className="flex items-center space-x-2">
                        <input 
                            type="color" 
                            value={bgColor}
                            onChange={(e) => setBgColor(e.target.value)}
                            className="h-8 w-8 rounded cursor-pointer border-none bg-transparent"
                        />
                        <span className="text-xs text-slate-400 font-mono">{bgColor}</span>
                    </div>
                 </div>
              )}
              
              <div className="border-t border-slate-700 pt-4 mt-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center">
                        <SquareDashed className="h-4 w-4 text-slate-400 mr-2" />
                        <label className="text-sm text-slate-300">Guide Boxes</label>
                    </div>
                    <button 
                    onClick={() => setIncludeGuides(!includeGuides)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${includeGuides ? 'bg-indigo-600' : 'bg-slate-600'}`}
                    >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${includeGuides ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1 pl-6">
                    Adds 5mm solid squares to corners for screen registration.
                </p>
              </div>

              <Button 
                onClick={handleProcess} 
                className="w-full mt-2" 
                disabled={!imageUrl}
                isLoading={isProcessing}
              >
                Generate Separations
              </Button>
            </div>
          </div>
          
          {/* Gemini Analysis Panel */}
          {analysis && (
             <div className="bg-slate-800 p-4 rounded-xl border border-indigo-500/30 shadow-lg bg-gradient-to-b from-indigo-900/10 to-transparent">
                 <h2 className="text-sm font-semibold text-indigo-300 uppercase tracking-wider mb-3 flex items-center">
                     <Wand2 className="h-4 w-4 mr-2" /> AI Press Advisor
                 </h2>
                 <div className="space-y-3">
                     <div className="flex justify-between items-center text-sm">
                         <span className="text-slate-400">Complexity</span>
                         <span className={`px-2 py-0.5 rounded text-xs font-medium ${analysis.complexity === 'High' ? 'bg-red-500/20 text-red-300' : analysis.complexity === 'Medium' ? 'bg-yellow-500/20 text-yellow-300' : 'bg-green-500/20 text-green-300'}`}>
                             {analysis.complexity}
                         </span>
                     </div>
                     <div className="text-sm">
                         <span className="block text-slate-400 text-xs">Recommended Mesh</span>
                         <span className="text-slate-200">{analysis.recommendedMesh}</span>
                     </div>
                     {analysis.warnings.length > 0 && (
                         <div className="p-2 bg-red-900/20 border border-red-900/30 rounded">
                             <div className="flex items-start">
                                 <AlertTriangle className="h-3 w-3 text-red-400 mt-0.5 mr-2 shrink-0" />
                                 <ul className="text-xs text-red-300 space-y-1">
                                     {analysis.warnings.map((w, i) => <li key={i}>{w}</li>)}
                                 </ul>
                             </div>
                         </div>
                     )}
                     <p className="text-xs text-slate-400 italic mt-2 border-t border-slate-700 pt-2">
                         "{analysis.summary}"
                     </p>
                 </div>
             </div>
          )}

        </section>

        {/* Right Panel: Workspace */}
        <section className="lg:col-span-9 flex flex-col h-full min-h-[500px]">
          {/* Tabs */}
          <div className="flex space-x-1 bg-slate-800 p-1 rounded-lg border border-slate-700 mb-4 w-fit">
              <button
                onClick={() => setActiveTab('layout')}
                disabled={!imageUrl}
                className={`flex items-center px-4 py-2 rounded-md text-sm font-medium transition-all ${
                  activeTab === 'layout' 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'text-slate-400 hover:text-white disabled:opacity-30'
                }`}
              >
                <LayoutTemplate className="h-4 w-4 mr-2" />
                Layout
              </button>
              <button
                onClick={() => setActiveTab('editor')}
                disabled={!result}
                className={`flex items-center px-4 py-2 rounded-md text-sm font-medium transition-all ${
                  activeTab === 'editor' 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'text-slate-400 hover:text-white disabled:opacity-30'
                }`}
              >
                <PenTool className="h-4 w-4 mr-2" />
                Editor
              </button>
              <button
                onClick={() => setActiveTab('layers')}
                disabled={!result}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                  activeTab === 'layers' 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'text-slate-400 hover:text-white disabled:opacity-30'
                }`}
              >
                Separations
              </button>
          </div>

          {/* Canvas Area */}
          <div className={`flex-1 ${activeTab !== 'layout' && activeTab !== 'editor' ? 'bg-slate-800/50 border-2 border-dashed border-slate-700' : ''} rounded-xl p-4 flex items-center justify-center relative overflow-hidden group`}>
            {!imageUrl && (
              <div className="text-center text-slate-600">
                <Layers className="h-16 w-16 mx-auto mb-4 opacity-50" />
                <p>Upload an image to start separating</p>
              </div>
            )}

            {imageUrl && activeTab === 'layout' && (
                <div className="w-full h-full">
                    <ArtworkEditor imageUrl={imageUrl} layout={layout} onChange={setLayout} />
                </div>
            )}

            {result && activeTab === 'editor' && (
               <div className="w-full h-full">
                  <PostProcessEditor 
                    layers={result.layers} 
                    layout={layout} 
                    bgColor={hexToRgb(bgColor)}
                    onUpdateLayout={setLayout}
                    onUpdateLayer={handleLayerUpdate}
                  />
               </div>
            )}

            {result && activeTab === 'layers' && (
              <div className="w-full h-full overflow-y-auto pr-2">
                 <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {result.layers.map((layer, idx) => (
                        <LayerPreview key={idx} layer={layer} index={idx} />
                    ))}
                 </div>
              </div>
            )}
            
            {/* Download Fab */}
            {result && activeTab !== 'layout' && (
                <div className="absolute bottom-6 right-6">
                    <Button onClick={handleDownloadPDF} className="shadow-2xl shadow-indigo-900/50 py-3 px-6 flex items-center">
                        <Download className="h-5 w-5 mr-2" />
                        Download PDF
                    </Button>
                </div>
            )}
          </div>
          
          <div className="mt-4 flex items-center text-xs text-slate-500">
             <Info className="h-3 w-3 mr-1" />
             <span>Output format: A4 • 300 DPI • Registration marks included • Black ink only</span>
          </div>

        </section>
      </main>
    </div>
  );
};

export default App;