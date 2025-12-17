import React, { useState, useEffect, useCallback } from 'react';
import { Upload, Layers, Download, Palette, AlertTriangle, Wand2, Info, SquareDashed, LayoutTemplate, PenTool, Image as ImageIcon, FileText } from 'lucide-react';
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
  const [activeTab, setActiveTab] = useState<'layout' | 'editor' | 'layers'>('layout');
  
  // Separation View Toggle: 'colored' | 'black'
  const [separationView, setSeparationView] = useState<'colored' | 'black'>('black');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      const url = URL.createObjectURL(selectedFile);
      setImageUrl(url);
      setResult(null); // Reset previous results
      setAnalysis(null);
      
      // Reset layout defaults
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
      setTimeout(async () => {
        const bgRgb: RGB = hexToRgb(bgColor);
        const options: ProcessingOptions = {
            numColors,
            removeBackground,
            backgroundColor: bgRgb,
            trapping: 1
        };

        const layers = await processImage(imageUrl, options, layout);
        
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
        setActiveTab('editor'); 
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
    setResult({ ...result, layers: newLayers });
  };

  const handleDownloadPDF = () => {
    if (!result || !file) return;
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
          <div className="hidden sm:block">
            <span className="text-xs text-slate-400 px-3 py-1 bg-slate-900/50 rounded-full border border-slate-700">Pre-Press Professional v2.5</span>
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
          
          {analysis && (
             <div className="bg-slate-800 p-4 rounded-xl border border-indigo-500/30 shadow-lg bg-gradient-to-b from-indigo-900/10 to-transparent">
                 <h2 className="text-sm font-semibold text-indigo-300 uppercase tracking-wider mb-3 flex items-center">
                     <Wand2 className="h-4 w-4 mr-2" /> AI Press Advisor
                 </h2>
                 <div className="space-y-3 text-xs">
                     <div className="flex justify-between items-center">
                         <span className="text-slate-400">Complexity</span>
                         <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${analysis.complexity === 'High' ? 'bg-red-500/20 text-red-300' : analysis.complexity === 'Medium' ? 'bg-yellow-500/20 text-yellow-300' : 'bg-green-500/20 text-green-300'}`}>
                             {analysis.complexity}
                         </span>
                     </div>
                     <div>
                         <span className="block text-slate-400 text-[10px] mb-0.5">Recommended Mesh</span>
                         <span className="text-slate-200 font-medium">{analysis.recommendedMesh}</span>
                     </div>
                     {analysis.warnings.length > 0 && (
                         <div className="p-2 bg-red-900/20 border border-red-900/30 rounded">
                             <ul className="space-y-1">
                                 {analysis.warnings.map((w, i) => (
                                     <li key={i} className="flex items-start">
                                         <AlertTriangle className="h-3 w-3 text-red-400 mt-0.5 mr-2 shrink-0" />
                                         <span className="text-red-200/80">{w}</span>
                                     </li>
                                 ))}
                             </ul>
                         </div>
                     )}
                     <p className="italic text-slate-400 border-t border-slate-700 pt-2 leading-relaxed">
                         "{analysis.summary}"
                     </p>
                 </div>
             </div>
          )}

        </section>

        {/* Right Panel: Workspace */}
        <section className="lg:col-span-9 flex flex-col h-full min-h-[500px]">
          {/* Main Navigation Tabs */}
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
                className={`flex items-center px-4 py-2 rounded-md text-sm font-medium transition-all ${
                  activeTab === 'layers' 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'text-slate-400 hover:text-white disabled:opacity-30'
                }`}
              >
                <Layers className="h-4 w-4 mr-2" />
                Separations
              </button>
          </div>

          {/* Workspace Area */}
          <div className={`flex-1 ${activeTab !== 'layout' && activeTab !== 'editor' ? 'bg-slate-800/50 border-2 border-dashed border-slate-700' : ''} rounded-xl flex items-center justify-center relative overflow-hidden group p-4`}>
            
            {!imageUrl && (
              <div className="text-center text-slate-600">
                <Layers className="h-16 w-16 mx-auto mb-4 opacity-50" />
                <p>Upload artwork to generate films</p>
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
              <div className="w-full h-full flex flex-col">
                 {/* Separation View Toggle Tabs */}
                 <div className="flex justify-between items-center mb-6">
                    <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
                      <button
                        onClick={() => setSeparationView('colored')}
                        className={`flex items-center px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
                          separationView === 'colored' 
                            ? 'bg-slate-700 text-indigo-400 shadow-inner' 
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <ImageIcon className="h-3.5 w-3.5 mr-2" />
                        Colored
                      </button>
                      <button
                        onClick={() => setSeparationView('black')}
                        className={`flex items-center px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
                          separationView === 'black' 
                            ? 'bg-slate-700 text-slate-100 shadow-inner' 
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5 mr-2" />
                        Black Film
                      </button>
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium bg-slate-800/50 px-3 py-1.5 rounded border border-slate-700/50">
                      Showing {result.layers.length} Color Separations
                    </div>
                 </div>

                 {/* Layers Grid */}
                 <div className="flex-1 overflow-y-auto pr-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 pb-20">
                        {result.layers.map((layer, idx) => (
                            <LayerPreview key={idx} layer={layer} index={idx} viewMode={separationView} />
                        ))}
                    </div>
                 </div>
              </div>
            )}
            
            {/* Action Fab */}
            {result && activeTab !== 'layout' && (
                <div className="absolute bottom-6 right-6 z-30">
                    <Button onClick={handleDownloadPDF} className="shadow-2xl shadow-indigo-900/80 py-3.5 px-8 flex items-center rounded-full scale-110">
                        <Download className="h-5 w-5 mr-3" />
                        Export Film PDF
                    </Button>
                </div>
            )}
          </div>
          
          <div className="mt-4 flex items-center text-[10px] text-slate-500 bg-slate-800/30 p-2 rounded border border-slate-700/30">
             <Info className="h-3 w-3 mr-2 text-indigo-400" />
             <span className="tracking-wide">Format: A4 Portrait • Output: 300 DPI Binary • Registration Marks: Standard Crosshairs • Ink: Solid Black</span>
          </div>

        </section>
      </main>
    </div>
  );
};

export default App;