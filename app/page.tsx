'use client';

import { useState, useRef, useEffect } from 'react';
import { 
  UploadCloud, 
  Code, 
  Play, 
  Download, 
  Loader2, 
  PenTool, 
  Image as ImageIcon, 
  Copy, 
  Check, 
  Eraser, 
  Trash2, 
  Paintbrush 
} from 'lucide-react';

export default function Home() {
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ html: string; css: string; js: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview');
  const [inputTab, setInputTab] = useState<'upload' | 'draw'>('upload');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Drawing whiteboard states
  const [brushColor, setBrushColor] = useState('#000000');
  const [brushSize, setBrushSize] = useState(4);
  const [isEraser, setIsEraser] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  // Initialize and clear canvas to solid white
  useEffect(() => {
    if (inputTab === 'draw' && canvasRef.current) {
      clearCanvas();
    }
  }, [inputTab]);

  // Auto-scale drawing coordinates relative to responsive container bounding client box
  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const getTouchCoordinates = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || e.touches.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const touch = e.touches[0];
    return {
      x: (touch.clientX - rect.left) * scaleX,
      y: (touch.clientY - rect.top) * scaleY
    };
  };

  // Mouse drawing event handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coords = getCoordinates(e);
    if (!coords) return;

    ctx.beginPath();
    ctx.moveTo(coords.x, coords.y);
    
    // Set active stroke styles
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isEraser ? '#ffffff' : brushColor;
    ctx.lineWidth = brushSize;

    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coords = getCoordinates(e);
    if (!coords) return;

    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  };

  // Touch drawing event handlers (Mobile and Tablets)
  const startDrawingTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coords = getTouchCoordinates(e);
    if (!coords) return;

    // Prevent scrolling when drawing on touchscreen surfaces
    e.preventDefault();

    ctx.beginPath();
    ctx.moveTo(coords.x, coords.y);
    
    // Set active stroke styles
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isEraser ? '#ffffff' : brushColor;
    ctx.lineWidth = brushSize;

    setIsDrawing(true);
  };

  const drawTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coords = getTouchCoordinates(e);
    if (!coords) return;

    e.preventDefault();

    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (isDrawing) {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.getContext('2d')?.closePath();
      }
      setIsDrawing(false);
    }
  };

  // Drag and Drop File Handlers
  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      readFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      readFile(file);
    }
  };

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setImage(e.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  // API Call to convert sketch into CSS/HTML/JS
  const generateCode = async () => {
    let imageToProcess = image;

    if (inputTab === 'draw' && canvasRef.current) {
      imageToProcess = canvasRef.current.toDataURL('image/png');
    }

    if (!imageToProcess) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ image: imageToProcess }),
      });

      const data = await res.json();

      if (!res.ok) {
        let message = data.error || 'Failed to generate code';

        if (res.status === 429) {
          message = 'Rate limit or quota exceeded for Gemini. Please wait, enable billing, or try again later.';
        } else if (res.status === 503) {
          message = 'Gemini service is temporarily unavailable. Please try again in a few minutes.';
        }

        throw new Error(message);
      }

      setResult(data.code);
      setImage(imageToProcess);
      setActiveTab('preview'); // Automatically open preview on success
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      setError(errorMsg || 'An error occurred during code generation.');
    } finally {
      setLoading(false);
    }
  };

  // Assemble full HTML wrapper for interactive live previews
  const combinedCode = result ? `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vision to Code Generated Preview</title>
  <style>
    /* Reset & Clean Defaults */
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background-color: #f8fafc;
    }
    ${result.css}
  </style>
</head>
<body>
  ${result.html}
  <script>
    try {
      ${result.js}
    } catch (err) {
      console.error("Generated Script Error:", err);
    }
  </script>
</body>
</html>` : '';

  const downloadCode = () => {
    if (!combinedCode) return;
    const blob = new Blob([combinedCode], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vision-generated.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = async () => {
    if (!combinedCode) return;
    try {
      await navigator.clipboard.writeText(combinedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  return (
    <main className="main-container">
      <header className="hero">
        <div className="badge">AI-Powered Whiteboard</div>
        <h1>Vision to Code</h1>
        <p>Transform your hand-drawn wireframes and whiteboard sketches into stunning, production-ready web interfaces instantly.</p>
      </header>

      {error && (
        <div className="error-alert">
          <div className="error-indicator" />
          <div className="error-message">
            <strong>Generation Error:</strong> {error}
          </div>
        </div>
      )}

      <div className="app-grid">
        {/* Input Panel */}
        <section className="panel glass-panel">
          <div className="panel-header">
            <h2 className="panel-title">
              {inputTab === 'upload' ? <ImageIcon size={20} className="accent-icon-blue" /> : <PenTool size={20} className="accent-icon-purple" />}
              Input Wireframe
            </h2>
            <div className="tabs">
              <button 
                className={`tab ${inputTab === 'upload' ? 'active' : ''}`}
                onClick={() => setInputTab('upload')}
              >
                Upload File
              </button>
              <button 
                className={`tab ${inputTab === 'draw' ? 'active' : ''}`}
                onClick={() => setInputTab('draw')}
              >
                Draw Canvas
              </button>
            </div>
          </div>

          {inputTab === 'upload' ? (
            <div 
              className="upload-area"
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleFileDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/*" 
                className="hidden-input"
              />
              {image ? (
                <div className="image-preview-wrapper">
                  <img src={image} alt="Uploaded sketch" className="preview-image" />
                  <div className="image-change-overlay">
                    <span>Click or Drag to replace image</span>
                  </div>
                </div>
              ) : (
                <div className="upload-placeholder">
                  <UploadCloud className="upload-icon" />
                  <p className="upload-text">
                    Drag and drop your wireframe here<br/>
                    or <span>click to browse files</span>
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="whiteboard-container">
              {/* Whiteboard Drawing Toolbar */}
              <div className="whiteboard-toolbar">
                <div className="toolbar-group">
                  <span className="toolbar-label" title="Brush Color">
                    <Paintbrush size={14} style={{ marginRight: '4px' }} /> Color
                  </span>
                  <div className="color-presets">
                    {[
                      { name: 'Black', value: '#000000' },
                      { name: 'Blue', value: '#3b82f6' },
                      { name: 'Red', value: '#ef4444' },
                      { name: 'Green', value: '#10b981' },
                    ].map((c) => (
                      <button
                        key={c.value}
                        className={`color-preset-btn ${brushColor === c.value && !isEraser ? 'active' : ''}`}
                        style={{ backgroundColor: c.value }}
                        onClick={() => {
                          setBrushColor(c.value);
                          setIsEraser(false);
                        }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>

                <div className="toolbar-divider" />

                <div className="toolbar-group">
                  <button
                    className={`btn-toolbar ${isEraser ? 'active' : ''}`}
                    onClick={() => setIsEraser(!isEraser)}
                    title="Eraser Tool"
                  >
                    <Eraser size={14} />
                    <span>Eraser</span>
                  </button>
                </div>

                <div className="toolbar-divider" />

                <div className="toolbar-group brush-size-control">
                  <span className="toolbar-label">Size: <strong>{brushSize}px</strong></span>
                  <input
                    type="range"
                    min="1"
                    max="20"
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="size-slider"
                  />
                </div>

                <div className="toolbar-divider" />

                <button 
                  className="btn-toolbar danger-btn" 
                  onClick={clearCanvas} 
                  title="Clear whiteboard canvas"
                >
                  <Trash2 size={14} />
                  <span>Clear</span>
                </button>
              </div>

              {/* Drawing Board wrapper */}
              <div className="canvas-wrapper">
                <canvas 
                  ref={canvasRef}
                  width={800}
                  height={600}
                  className="whiteboard-canvas"
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawingTouch}
                  onTouchMove={drawTouch}
                  onTouchEnd={stopDrawing}
                />
              </div>
            </div>
          )}

          <button 
            className="btn btn-primary" 
            onClick={generateCode} 
            disabled={loading || (inputTab === 'upload' && !image)}
          >
            {loading ? (
              <>
                <Loader2 size={18} className="spinner" />
                Generating Code...
              </>
            ) : (
              <>
                <Play size={18} />
                Generate Web App
              </>
            )}
          </button>
        </section>

        {/* Output Panel */}
        <section className="panel glass-panel">
          <div className="panel-header">
            <h2 className="panel-title">
              {activeTab === 'preview' ? <Play size={20} className="accent-icon-green" /> : <Code size={20} className="accent-icon-orange" />}
              Interactive Output
            </h2>
            <div className="tabs">
              <button 
                className={`tab ${activeTab === 'preview' ? 'active' : ''}`}
                onClick={() => setActiveTab('preview')}
                disabled={!result}
              >
                Live Preview
              </button>
              <button 
                className={`tab ${activeTab === 'code' ? 'active' : ''}`}
                onClick={() => setActiveTab('code')}
                disabled={!result}
              >
                Source Code
              </button>
            </div>
          </div>

          <div className="output-container">
            {!result && !loading ? (
              <div className="output-placeholder">
                <div className="placeholder-content">
                  <Code size={40} className="placeholder-icon" />
                  <p>Sketch your wireframe or upload an image, then click &quot;Generate Web App&quot; to view your functional preview and clean source code here.</p>
                </div>
              </div>
            ) : null}

            {loading && (
              <div className="loading-overlay">
                <div className="spinner"></div>
                <h4>AI Frontend Architect Working...</h4>
                <p>Generating clean semantic HTML, premium Vanilla CSS responsive styles, and interactive JavaScript behaviors.</p>
              </div>
            )}

            {result && activeTab === 'preview' && (
              <div className="preview-frame-container">
                <div className="preview-header-bar">
                  <div className="window-dots">
                    <span className="dot-red"></span>
                    <span className="dot-yellow"></span>
                    <span className="dot-green"></span>
                  </div>
                  <div className="preview-address-bar">localhost:3000/preview.html</div>
                </div>
                <iframe 
                  srcDoc={combinedCode} 
                  className="preview-iframe"
                  sandbox="allow-scripts"
                  title="Interactive Preview"
                />
              </div>
            )}

            {result && activeTab === 'code' && (
              <div className="code-viewer-container">
                <div className="code-viewer-header">
                  <span>vision-generated.html</span>
                  <button className="btn-copy" onClick={copyToClipboard}>
                    {copied ? (
                      <>
                        <Check size={14} className="copied-check" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="code-viewer">
                  <code>{combinedCode}</code>
                </pre>
              </div>
            )}
          </div>
          
          <div className="action-buttons-footer">
            <button 
              className="btn btn-secondary btn-full" 
              onClick={downloadCode} 
              disabled={!result || loading}
            >
              <Download size={18} />
              Download HTML Template
            </button>
            {result && (
              <button 
                className="btn btn-secondary" 
                onClick={copyToClipboard}
                title="Copy complete source code"
              >
                {copied ? <Check size={18} style={{ color: '#10b981' }} /> : <Copy size={18} />}
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
