import { MousePointer2, SquareDashed, PenTool, Database, X, ChevronDown, Copy, Download, Share2, Settings } from 'lucide-react';
import React, { useMemo, useState, useEffect, useRef } from 'react';

export default function PlotCanvas({ 
  activeState, showXHist, showYHist, hasSelection, setHasSelection, hasY2, showCoreData,
  pointShape, filteredOpacity, pointBorder, borderColor, activeTheme
}: any) {
  const [colorMode, setColorMode] = useState('Well');
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number } | null>(null);
  const [activeTool, setActiveTool] = useState<'pan' | 'box' | 'facies'>('facies');
  const canvasRef = useRef<HTMLDivElement>(null);

  // Sync activeTool with hasSelection for backwards compatibility
  useEffect(() => {
    if (hasSelection && activeTool !== 'facies') setActiveTool('facies');
    if (!hasSelection && activeTool === 'facies') setActiveTool('pan');
  }, [hasSelection]);

  const handleToolChange = (tool: 'pan' | 'box' | 'facies') => {
    setActiveTool(tool);
    setHasSelection(tool === 'facies');
    setContextMenu(null);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (contextMenu) setContextMenu(null);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [contextMenu]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      setContextMenu({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    }
  };

  const getThemeColors = (theme: string) => {
    switch (theme) {
      case 'Deuteranopia safe': return ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2'];
      case 'Dark High Contrast': return ['#00FF00', '#00FFFF', '#FF00FF', '#FFFF00', '#FF0000'];
      case 'North Sea conventions': return ['#10b981', '#f59e0b', '#3b82f6', '#ef4444', '#8b5cf6'];
      case 'Gulf of Mexico conventions': return ['#f43f5e', '#06b6d4', '#eab308', '#10b981', '#a855f7'];
      default: return ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#a855f7'];
    }
  };
  const themeColors = getThemeColors(activeTheme);

  if (activeState === 'empty') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 relative">
        <div className="max-w-md w-full flex flex-col items-center">
          <Database className="w-12 h-12 text-slate-700 mb-6" />
          <h2 className="text-xl font-medium text-slate-300 mb-2">Drop a well to begin</h2>
          <div className="w-full h-px bg-slate-800 mb-8"></div>
          
          <p className="text-sm text-slate-500 mb-4">Drag from Project Browser or select recent:</p>
          
          <div className="w-full border border-slate-800 rounded-lg overflow-hidden bg-[#13161E] mb-8">
            <button className="w-full flex items-center px-4 py-3 hover:bg-slate-800/50 transition-colors border-b border-slate-800/50 text-left cursor-pointer">
              <div className="w-2 h-2 rounded-full bg-emerald-500 mr-3"></div>
              <span className="text-sm text-slate-300 font-medium">15/9-19</span>
              <span className="text-xs text-slate-500 ml-2">/ Raw LAS</span>
            </button>
            <button className="w-full flex items-center px-4 py-3 hover:bg-slate-800/50 transition-colors text-left cursor-pointer">
              <div className="w-2 h-2 rounded-full bg-blue-500 mr-3"></div>
              <span className="text-sm text-slate-300 font-medium">31/2-7</span>
              <span className="text-xs text-slate-500 ml-2">/ Run 2</span>
            </button>
          </div>
          
          <p className="text-sm text-slate-500">Then choose two curves for the axes.</p>
        </div>
      </div>
    );
  }

  // Active State rendering
  
  // NPHI: 0.45 to -0.15
  const nphiTicks = [0.45, 0.40, 0.35, 0.30, 0.25, 0.20, 0.15, 0.10, 0.05, 0.00, -0.05, -0.15];
  // RHOB: 1.95 to 2.95
  const rhobTicks = [1.95, 2.00, 2.10, 2.20, 2.30, 2.40, 2.50, 2.60, 2.65, 2.71, 2.87, 2.95];

  // Map values to percentages (0-100)
  const mapX = (val: number) => ((0.45 - val) / (0.45 - -0.15)) * 100;
  const mapY = (val: number) => ((val - 1.95) / (2.95 - 1.95)) * 100;

  // Mineral Lines
  const sandstone = { x1: mapX(-0.02), y1: mapY(2.65), x2: mapX(0.38), y2: mapY(1.99) };
  const limestone = { x1: mapX(-0.08), y1: mapY(2.71), x2: mapX(0.42), y2: mapY(1.96) };
  const dolomite = { x1: mapX(0.02), y1: mapY(2.87), x2: mapX(0.42), y2: mapY(2.32) };

  // Generate fake scatter points and histograms
  const { points, xBins, yBins } = useMemo(() => {
    const pts = [];
    const xB = new Array(40).fill(0).map(() => ({ total: 0, c1: 0, c2: 0, c3: 0 }));
    const yB = new Array(40).fill(0).map(() => ({ total: 0, c1: 0, c2: 0, c3: 0 }));

    // Sandstone cluster
    for(let i=0; i<300; i++) {
      const t = Math.random();
      const x = -0.02 + t * 0.3 + (Math.random()-0.5)*0.05;
      const y = 2.65 - t * 0.5 + (Math.random()-0.5)*0.05;
      if (x <= 0.45 && x >= -0.15 && y >= 1.95 && y <= 2.95) {
        pts.push({ x: mapX(x), y: mapY(y), color: '#10b981', class: 1 }); // emerald
      }
    }
    // Limestone cluster
    for(let i=0; i<200; i++) {
      const t = Math.random();
      const x = -0.08 + t * 0.4 + (Math.random()-0.5)*0.04;
      const y = 2.71 - t * 0.6 + (Math.random()-0.5)*0.04;
      if (x <= 0.45 && x >= -0.15 && y >= 1.95 && y <= 2.95) {
        pts.push({ x: mapX(x), y: mapY(y), color: '#3b82f6', class: 2 }); // blue
      }
    }
    // Dolomite cluster
    for(let i=0; i<100; i++) {
      const t = Math.random();
      const x = 0.02 + t * 0.4 + (Math.random()-0.5)*0.04;
      const y = 2.87 - t * 0.55 + (Math.random()-0.5)*0.04;
      if (x <= 0.45 && x >= -0.15 && y >= 1.95 && y <= 2.95) {
        pts.push({ x: mapX(x), y: mapY(y), color: '#f59e0b', class: 3 }); // amber
      }
    }

    pts.forEach(p => {
      const xIndex = Math.floor((p.x / 100) * 40);
      if (xIndex >= 0 && xIndex < 40) {
        xB[xIndex].total++;
        if (p.class === 1) xB[xIndex].c1++;
        if (p.class === 2) xB[xIndex].c2++;
        if (p.class === 3) xB[xIndex].c3++;
      }
      const yIndex = Math.floor((p.y / 100) * 40);
      if (yIndex >= 0 && yIndex < 40) {
        yB[yIndex].total++;
        if (p.class === 1) yB[yIndex].c1++;
        if (p.class === 2) yB[yIndex].c2++;
        if (p.class === 3) yB[yIndex].c3++;
      }
    });

    const maxXBin = Math.max(...xB.map(b => b.total), 1);
    const maxYBin = Math.max(...yB.map(b => b.total), 1);

    return { 
      points: pts, 
      xBins: xB.map(b => ({ ...b, normTotal: b.total/maxXBin, normC1: b.c1/maxXBin, normC2: b.c2/maxXBin, normC3: b.c3/maxXBin })), 
      yBins: yB.map(b => ({ ...b, normTotal: b.total/maxYBin, normC1: b.c1/maxYBin, normC2: b.c2/maxYBin, normC3: b.c3/maxYBin })) 
    };
  }, []);

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden bg-[#0F1117]" ref={canvasRef} onContextMenu={handleContextMenu}>
      {/* Context Menu */}
      {contextMenu && (
        <div 
          className="absolute z-50 w-48 bg-[#1A1D27] border border-slate-700 rounded-md shadow-2xl py-1"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button 
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${activeTool === 'pan' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
            onClick={() => handleToolChange('pan')}
          >
            <MousePointer2 className="w-3.5 h-3.5" /> Pan (Hand)
          </button>
          <button 
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${activeTool === 'box' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
            onClick={() => handleToolChange('box')}
          >
            <SquareDashed className="w-3.5 h-3.5" /> Box Select
          </button>
          <button 
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${activeTool === 'facies' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
            onClick={() => handleToolChange('facies')}
          >
            <PenTool className="w-3.5 h-3.5" /> Facies Picker
          </button>
          <div className="h-px bg-slate-700 my-1"></div>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
            <Copy className="w-3.5 h-3.5" /> Copy Image
          </button>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export Data (CSV)
          </button>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
            <Share2 className="w-3.5 h-3.5" /> Share Plot
          </button>
          <div className="h-px bg-slate-700 my-1"></div>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
            <Settings className="w-3.5 h-3.5" /> Plot Settings
          </button>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-1 bg-[#13161E] border border-slate-800 rounded-md p-1 shadow-lg">
        <button 
          className={`p-1.5 rounded transition-colors cursor-pointer ${activeTool === 'pan' ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
          title="Pan (Hand)"
          onClick={() => handleToolChange('pan')}
        >
          <MousePointer2 className="w-4 h-4" />
        </button>
        <button 
          className={`p-1.5 rounded transition-colors cursor-pointer ${activeTool === 'box' ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
          title="Box Select"
          onClick={() => handleToolChange('box')}
        >
          <SquareDashed className="w-4 h-4" />
        </button>
        <button 
          className={`p-1.5 rounded transition-colors cursor-pointer ${activeTool === 'facies' ? 'bg-purple-500/20 text-purple-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
          title="Facies Picker"
          onClick={() => handleToolChange('facies')}
        >
          <PenTool className="w-4 h-4" />
        </button>
      </div>

      {/* Color Mode Switcher */}
      <div className="absolute top-4 right-4 z-20 bg-[#13161E] border border-slate-800 rounded-md p-1 shadow-lg flex flex-col">
        <div className="text-[10px] text-slate-500 font-semibold px-2 pt-1 pb-0.5 tracking-wider">COLOR BY:</div>
        <div className="flex items-center gap-0.5 px-1 pb-1">
          {['Well', 'Depth', 'Formation', 'Fluid', 'Cluster'].map(mode => (
            <button 
              key={mode}
              onClick={() => setColorMode(mode)}
              className={`px-2 py-1 text-xs rounded font-medium transition-colors cursor-pointer ${colorMode === mode ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            >
              {mode}
            </button>
          ))}
          <button className="px-2 py-1 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded transition-colors cursor-pointer flex items-center gap-1">Attr <ChevronDown className="w-3 h-3" /></button>
        </div>
      </div>

      {/* Color Classification Legend */}
      <div className="absolute top-20 right-4 z-20 bg-[#13161E]/90 backdrop-blur-sm border border-slate-800 rounded-md p-2 shadow-lg flex flex-col min-w-[120px]">
        {colorMode === 'Well' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-slate-500 font-semibold tracking-wider mb-1">WELLS</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[0] }}></div> 15/9-19</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[1] }}></div> 31/2-7</div>
          </div>
        )}
        {colorMode === 'Depth' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-slate-500 font-semibold tracking-wider mb-1">DEPTH (M)</div>
            <div className="h-2 w-full rounded bg-gradient-to-r from-blue-500 via-emerald-500 to-red-500"></div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>3000</span>
              <span>3200</span>
            </div>
          </div>
        )}
        {colorMode === 'Formation' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-slate-500 font-semibold tracking-wider mb-1">FORMATIONS</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[2] }}></div> Tarbert</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[3] }}></div> Ness</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[4] }}></div> Etive</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[0] }}></div> Rannoch</div>
          </div>
        )}
        {colorMode === 'Fluid' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-slate-500 font-semibold tracking-wider mb-1">FLUIDS</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[0] }}></div> Oil</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[3] }}></div> Gas</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[1] }}></div> Water</div>
          </div>
        )}
        {colorMode === 'Cluster' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-slate-500 font-semibold tracking-wider mb-1">CLUSTERS</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[4] }}></div> Cluster 1</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[1] }}></div> Cluster 2</div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: themeColors[2] }}></div> Cluster 3</div>
          </div>
        )}
      </div>

      {/* Plot Area */}
      <div className="flex-1 relative mt-20 ml-16 mb-12 mr-12">
        
        {/* Y Axis Label */}
        <div className="absolute -left-12 top-1/2 -translate-y-1/2 -rotate-90 text-sm font-medium text-slate-400 tracking-wider">
          {hasY2 ? 'SW (V/V)' : 'DEN (G/CC)'}
        </div>

        {/* Y2 Axis Label */}
        {hasY2 && (
          <div className="absolute -right-12 top-1/2 -translate-y-1/2 rotate-90 text-sm font-medium text-slate-400 tracking-wider">
            HEIGHT (M)
          </div>
        )}

        {/* X Axis Label */}
        <div className="absolute -bottom-10 left-1/2 -translate-x-1/2 text-sm font-medium text-slate-400 tracking-wider">
          NEU (V/V)
        </div>

        {/* Grid Layout for Histograms and Scatter Plot */}
        <div className="w-full h-full grid" style={{
          gridTemplateColumns: showYHist ? 'minmax(0, 1fr) 80px' : 'minmax(0, 1fr)',
          gridTemplateRows: showXHist ? '80px minmax(0, 1fr)' : 'minmax(0, 1fr)',
          gap: '8px'
        }}>
          
          {/* X Histogram (Top) */}
          {showXHist && (
            <div className="col-start-1 row-start-1 relative border-b border-slate-800">
              <svg className="w-full h-full overflow-visible" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="xHistGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#3b82f6" />
                    <stop offset="100%" stopColor="#ef4444" />
                  </linearGradient>
                </defs>
                {xBins.map((bin, i) => {
                  if (colorMode === 'Depth') {
                    return (
                      <rect
                        key={`xbin-${i}`}
                        x={`${(i / 40) * 100}%`}
                        y={`${100 - bin.normTotal * 100}%`}
                        width={`${100 / 40}%`}
                        height={`${bin.normTotal * 100}%`}
                        fill="url(#xHistGradient)"
                        stroke="#0F1117"
                        strokeWidth="1"
                        opacity="0.8"
                      />
                    );
                  }
                  
                  // Stacked bars for other modes
                  let yOffset = 100;
                  return (
                    <g key={`xbin-${i}`}>
                      {bin.normC1 > 0 && (
                        <rect x={`${(i / 40) * 100}%`} y={`${yOffset - bin.normC1 * 100}%`} width={`${100 / 40}%`} height={`${bin.normC1 * 100}%`} fill={colorMode === 'Formation' ? themeColors[2] : colorMode === 'Fluid' ? themeColors[0] : colorMode === 'Cluster' ? themeColors[4] : themeColors[0]} stroke="#0F1117" strokeWidth="1" opacity="0.8" />
                      )}
                      {bin.normC2 > 0 && (
                        <rect x={`${(i / 40) * 100}%`} y={`${yOffset - (bin.normC1 + bin.normC2) * 100}%`} width={`${100 / 40}%`} height={`${bin.normC2 * 100}%`} fill={colorMode === 'Formation' ? themeColors[3] : colorMode === 'Fluid' ? themeColors[3] : colorMode === 'Cluster' ? themeColors[1] : themeColors[1]} stroke="#0F1117" strokeWidth="1" opacity="0.8" />
                      )}
                      {bin.normC3 > 0 && (
                        <rect x={`${(i / 40) * 100}%`} y={`${yOffset - (bin.normC1 + bin.normC2 + bin.normC3) * 100}%`} width={`${100 / 40}%`} height={`${bin.normC3 * 100}%`} fill={colorMode === 'Formation' ? themeColors[4] : colorMode === 'Fluid' ? themeColors[1] : colorMode === 'Cluster' ? themeColors[2] : themeColors[4]} stroke="#0F1117" strokeWidth="1" opacity="0.8" />
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Y Histogram (Right) */}
          {showYHist && (
            <div className={`col-start-2 ${showXHist ? 'row-start-2' : 'row-start-1'} relative border-l border-slate-800`}>
              <svg className="w-full h-full overflow-visible" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="yHistGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="100%" stopColor="#3b82f6" />
                  </linearGradient>
                </defs>
                {yBins.map((bin, i) => {
                  if (colorMode === 'Depth') {
                    return (
                      <rect
                        key={`ybin-${i}`}
                        x="0"
                        y={`${(i / 40) * 100}%`}
                        width={`${bin.normTotal * 100}%`}
                        height={`${100 / 40}%`}
                        fill="url(#yHistGradient)"
                        stroke="#0F1117"
                        strokeWidth="1"
                        opacity="0.8"
                      />
                    );
                  }

                  // Stacked bars for other modes
                  let xOffset = 0;
                  return (
                    <g key={`ybin-${i}`}>
                      {bin.normC1 > 0 && (
                        <rect x={`${xOffset}%`} y={`${(i / 40) * 100}%`} width={`${bin.normC1 * 100}%`} height={`${100 / 40}%`} fill={colorMode === 'Formation' ? themeColors[2] : colorMode === 'Fluid' ? themeColors[0] : colorMode === 'Cluster' ? themeColors[4] : themeColors[0]} stroke="#0F1117" strokeWidth="1" opacity="0.8" />
                      )}
                      {bin.normC2 > 0 && (
                        <rect x={`${(bin.normC1) * 100}%`} y={`${(i / 40) * 100}%`} width={`${bin.normC2 * 100}%`} height={`${100 / 40}%`} fill={colorMode === 'Formation' ? themeColors[3] : colorMode === 'Fluid' ? themeColors[3] : colorMode === 'Cluster' ? themeColors[1] : themeColors[1]} stroke="#0F1117" strokeWidth="1" opacity="0.8" />
                      )}
                      {bin.normC3 > 0 && (
                        <rect x={`${(bin.normC1 + bin.normC2) * 100}%`} y={`${(i / 40) * 100}%`} width={`${bin.normC3 * 100}%`} height={`${100 / 40}%`} fill={colorMode === 'Formation' ? themeColors[4] : colorMode === 'Fluid' ? themeColors[1] : colorMode === 'Cluster' ? themeColors[2] : themeColors[4]} stroke="#0F1117" strokeWidth="1" opacity="0.8" />
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Main Scatter Plot */}
          <div className={`col-start-1 ${showXHist ? 'row-start-2' : 'row-start-1'} relative`}>
            <svg className="w-full h-full overflow-visible" preserveAspectRatio="none">
              <defs>
                <circle id="shape-Circle" cx="0" cy="0" r="2.5" />
                <polygon id="shape-Diamond" points="0,-3.5 3.5,0 0,3.5 -3.5,0" />
                <rect id="shape-Square" x="-2.5" y="-2.5" width="5" height="5" />
                <polygon id="shape-Triangle" points="0,-3 3,2.5 -3,2.5" />
                <path id="shape-Cross" d="M -3 0 L 3 0 M 0 -3 L 0 3" />
                <path id="shape-X mark" d="M -2.5 -2.5 L 2.5 2.5 M -2.5 2.5 L 2.5 -2.5" />
              </defs>

              {/* Grid Lines */}
              {nphiTicks.map(tick => (
                <line key={`grid-x-${tick}`} x1={`${mapX(tick)}%`} y1="0" x2={`${mapX(tick)}%`} y2="100%" stroke="#1E2530" strokeWidth="1" />
              ))}
              {rhobTicks.map(tick => (
                <line key={`grid-y-${tick}`} x1="0" y1={`${mapY(tick)}%`} x2="100%" y2={`${mapY(tick)}%`} stroke="#1E2530" strokeWidth="1" />
              ))}

              {/* Mineral Reference Lines */}
              {!hasY2 && (
                <g opacity="0.6">
                  <line x1={`${sandstone.x1}%`} y1={`${sandstone.y1}%`} x2={`${sandstone.x2}%`} y2={`${sandstone.y2}%`} stroke="#F59E0B" strokeWidth="1.5" />
                  <text x={`${sandstone.x2 + 1}%`} y={`${sandstone.y2}%`} fill="#F59E0B" fontSize="10" fontFamily="Inter" alignmentBaseline="middle">Sandstone</text>
                  
                  <line x1={`${limestone.x1}%`} y1={`${limestone.y1}%`} x2={`${limestone.x2}%`} y2={`${limestone.y2}%`} stroke="#94A3B8" strokeWidth="1.5" />
                  <text x={`${limestone.x2 + 1}%`} y={`${limestone.y2}%`} fill="#94A3B8" fontSize="10" fontFamily="Inter" alignmentBaseline="middle">Limestone</text>
                  
                  <line x1={`${dolomite.x1}%`} y1={`${dolomite.y1}%`} x2={`${dolomite.x2}%`} y2={`${dolomite.y2}%`} stroke="#06B6D4" strokeWidth="1.5" />
                  <text x={`${dolomite.x2 + 1}%`} y={`${dolomite.y2}%`} fill="#06B6D4" fontSize="10" fontFamily="Inter" alignmentBaseline="middle">Dolomite</text>
                </g>
              )}

              {/* Grain Density Horizontal Markers */}
              {!hasY2 && (
                <>
                  <line x1="0" y1={`${mapY(2.65)}%`} x2="100%" y2={`${mapY(2.65)}%`} stroke="#F59E0B" strokeWidth="1" strokeDasharray="4 4" opacity="0.3" />
                  <line x1="0" y1={`${mapY(2.71)}%`} x2="100%" y2={`${mapY(2.71)}%`} stroke="#94A3B8" strokeWidth="1" strokeDasharray="4 4" opacity="0.3" />
                  <line x1="0" y1={`${mapY(2.87)}%`} x2="100%" y2={`${mapY(2.87)}%`} stroke="#06B6D4" strokeWidth="1" strokeDasharray="4 4" opacity="0.3" />
                </>
              )}

              {/* Saturation Height Function Curve */}
              {hasY2 && (
                <path 
                  d={`M ${mapX(0.35)} ${mapY(2.9)} Q ${mapX(0.25)} ${mapY(2.5)} ${mapX(0.05)} ${mapY(2.0)}`} 
                  fill="none" 
                  stroke="#8B5CF6" 
                  strokeWidth="2" 
                  strokeDasharray="4 4" 
                />
              )}

              {/* Scatter Points */}
              {points.map((p, i) => {
                let pointColor = p.color;
                if (hasY2) {
                  pointColor = i % 2 === 0 ? themeColors[1] : themeColors[0];
                } else {
                  if (colorMode === 'Well') {
                    pointColor = p.class === 1 ? themeColors[0] : p.class === 2 ? themeColors[1] : themeColors[0];
                  } else if (colorMode === 'Depth') {
                    const depthRatio = p.y / 100;
                    pointColor = `hsl(${240 - depthRatio * 240}, 80%, 50%)`;
                  } else if (colorMode === 'Formation') {
                    pointColor = p.class === 1 ? themeColors[2] : p.class === 2 ? themeColors[3] : themeColors[4];
                  } else if (colorMode === 'Fluid') {
                    pointColor = p.class === 1 ? themeColors[0] : p.class === 2 ? themeColors[3] : themeColors[1];
                  } else if (colorMode === 'Cluster') {
                    pointColor = p.class === 1 ? themeColors[4] : p.class === 2 ? themeColors[1] : themeColors[2];
                  }
                }

                const isActive = !hasSelection || (p.x > 25 && p.x < 50 && p.y > 15 && p.y < 40);
                if (!isActive && filteredOpacity === 0) return null;

                const opacity = isActive ? 0.6 : filteredOpacity / 100;
                const strokeW = pointBorder === 'None' ? 0 : pointBorder === 'Thin' ? 1 : 2;
                const sColor = borderColor === 'Auto' ? '#ffffff' : '#a855f7';
                const isLineShape = pointShape === 'Cross' || pointShape === 'X mark';

                return (
                  <use 
                    key={i} 
                    href={`#shape-${pointShape}`}
                    x={`${p.x}%`} 
                    y={`${p.y}%`} 
                    fill={isLineShape ? 'none' : pointColor} 
                    stroke={isLineShape ? pointColor : (strokeW > 0 ? sColor : 'none')}
                    strokeWidth={isLineShape ? 1.5 : strokeW}
                    opacity={opacity} 
                  />
                );
              })}

              {/* Core Data Points */}
              {!hasY2 && showCoreData && (
                <g>
                  <rect x={`${mapX(0.28) - 1}%`} y={`${mapY(2.3) - 1}%`} width="2%" height="2%" fill="#f87171" stroke="#450a0a" strokeWidth="1" />
                  <rect x={`${mapX(0.25) - 1}%`} y={`${mapY(2.35) - 1}%`} width="2%" height="2%" fill="#f87171" stroke="#450a0a" strokeWidth="1" />
                  <rect x={`${mapX(0.3) - 1}%`} y={`${mapY(2.25) - 1}%`} width="2%" height="2%" fill="#f87171" stroke="#450a0a" strokeWidth="1" />
                  <rect x={`${mapX(0.15) - 1}%`} y={`${mapY(2.5) - 1}%`} width="2%" height="2%" fill="#f87171" stroke="#450a0a" strokeWidth="1" />
                  <rect x={`${mapX(0.1) - 1}%`} y={`${mapY(2.55) - 1}%`} width="2%" height="2%" fill="#f87171" stroke="#450a0a" strokeWidth="1" />
                </g>
              )}

              {/* Highlighted Point (Hover Simulation) */}
              {points.length > 150 && !hasSelection && (
                <>
                  <circle cx={`${points[150].x}%`} cy={`${points[150].y}%`} r="5" fill={points[150].color} stroke="#fff" strokeWidth="1.5" />
                  
                  {/* Tooltip Simulation */}
                  <g transform={`translate(${points[150].x + 2}, ${points[150].y - 10})`}>
                    <rect x="0" y="0" width="140" height="75" fill="#13161E" stroke="#334155" rx="4" />
                    <circle cx="12" cy="15" r="3" fill={points[150].color} />
                    <text x="20" y="18" fill="#e2e8f0" fontSize="11" fontFamily="Inter" fontWeight="500">15/9-19</text>
                    <text x="10" y="35" fill="#94a3b8" fontSize="10" fontFamily="Inter">Depth: <tspan fill="#e2e8f0" fontFamily="JetBrains Mono">3,672.4 m</tspan></text>
                    <text x="10" y="50" fill="#94a3b8" fontSize="10" fontFamily="Inter">NEU:   <tspan fill="#e2e8f0" fontFamily="JetBrains Mono">0.284 V/V</tspan></text>
                    <text x="10" y="65" fill="#94a3b8" fontSize="10" fontFamily="Inter">DEN:   <tspan fill="#e2e8f0" fontFamily="JetBrains Mono">2.312 G/CC</tspan></text>
                  </g>
                </>
              )}

              {/* Facies Picker Polygon Simulation */}
              {hasSelection && (
                <polygon 
                  points={`${mapX(0.2)},${mapY(2.1)} ${mapX(0.3)},${mapY(2.15)} ${mapX(0.28)},${mapY(2.35)} ${mapX(0.15)},${mapY(2.25)}`} 
                  fill="rgba(139,92,246,0.1)" 
                  stroke="#8B5CF6" 
                  strokeWidth="2" 
                  strokeDasharray="4 4" 
                />
              )}

              {/* Axes Lines */}
              <line x1="0" y1="0" x2="0" y2="100%" stroke="#475569" strokeWidth="1.5" />
              <line x1="0" y1="100%" x2="100%" y2="100%" stroke="#475569" strokeWidth="1.5" />
              <line x1="100%" y1="0" x2="100%" y2="100%" stroke="#334155" strokeWidth="1" />
              <line x1="0" y1="0" x2="100%" y2="0" stroke="#334155" strokeWidth="1" />
            </svg>

            {/* X Axis Ticks */}
            <div className="absolute left-0 right-0 -bottom-6 h-6">
              {nphiTicks.map(tick => (
                <div key={`tick-x-${tick}`} className="absolute top-0 flex flex-col items-center" style={{ left: `${mapX(tick)}%`, transform: 'translateX(-50%)' }}>
                  <div className="w-px h-1.5 bg-slate-500"></div>
                  <span className="text-[10px] font-mono text-slate-400 mt-0.5">{tick.toFixed(2)}</span>
                </div>
              ))}
            </div>

            {/* Y Axis Ticks */}
            <div className="absolute top-0 bottom-0 -left-8 w-8">
              {rhobTicks.map(tick => (
                <div key={`tick-y-${tick}`} className="absolute right-0 flex items-center justify-end" style={{ top: `${mapY(tick)}%`, transform: 'translateY(-50%)' }}>
                  <span className="text-[10px] font-mono text-slate-400 mr-1.5">{hasY2 ? (tick - 1.95).toFixed(2) : tick.toFixed(2)}</span>
                  <div className="w-1.5 h-px bg-slate-500"></div>
                </div>
              ))}
            </div>

            {/* Y2 Axis Ticks */}
            {hasY2 && (
              <div className="absolute top-0 bottom-0 -right-8 w-8">
                {rhobTicks.map(tick => (
                  <div key={`tick-y2-${tick}`} className="absolute left-0 flex items-center justify-start" style={{ top: `${mapY(tick)}%`, transform: 'translateY(-50%)' }}>
                    <div className="w-1.5 h-px bg-slate-500"></div>
                    <span className="text-[10px] font-mono text-slate-400 ml-1.5">{((tick - 1.95) * 100).toFixed(0)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Instant Insight Panel */}
        {hasSelection && (
          <div className="absolute bottom-4 right-4 z-30 w-80 bg-[#13161E] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-slate-800/50 px-3 py-2 border-b border-slate-700 flex justify-between items-center">
              <span className="text-xs font-semibold text-slate-200">Selection Insight</span>
              <button onClick={() => setHasSelection(false)} className="text-slate-400 hover:text-white cursor-pointer"><X className="w-3 h-3" /></button>
            </div>
            <div className="p-3 space-y-3">
              <div className="flex justify-between items-end">
                <span className="text-sm font-medium text-emerald-400">12 points selected</span>
                <span className="text-[10px] font-mono text-slate-400">Depth: 3,085.6 – 3,090.2 m</span>
              </div>
              
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono bg-[#0F1117] p-2 rounded border border-slate-800">
                <div>
                  <div className="text-slate-500 mb-1">NEU</div>
                  <div className="text-slate-300">avg: 0.224</div>
                  <div className="text-slate-400">rng: 0.18–0.31</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-1">DEN</div>
                  <div className="text-slate-300">avg: 2.214</div>
                  <div className="text-slate-400">rng: 2.09–2.38</div>
                </div>
              </div>

              <div className="flex items-start gap-2 text-xs bg-purple-500/10 text-purple-300 p-2 rounded border border-purple-500/20">
                <span className="font-semibold shrink-0">Agent:</span>
                <span>Probable clean sand (GR avg: 28.4)</span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 rounded transition-colors cursor-pointer border border-slate-700">Name as rock type</button>
                <button className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 rounded transition-colors cursor-pointer border border-slate-700">Go to depth</button>
                <button className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 rounded transition-colors cursor-pointer border border-slate-700">Export</button>
              </div>

              <button className="w-full mt-1 flex items-center justify-center gap-1.5 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded text-xs font-medium transition-colors cursor-pointer">
                <span>▶</span> Run formation evaluation on selection
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
