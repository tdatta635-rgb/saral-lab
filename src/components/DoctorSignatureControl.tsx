import React, { useRef, useState } from 'react';
import { Upload, PenTool, Trash2, Check, X } from 'lucide-react';

interface DoctorSignatureControlProps {
  value: string;
  onChange: (dataUrl: string) => void;
}

const MAX_DATA_URL_LENGTH = 115000;
const TARGET_MAX_WIDTH = 420;
const TARGET_MAX_HEIGHT = 140;

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

async function compressSignatureFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image is too large. Please select an image under 5 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read this image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, TARGET_MAX_WIDTH / Math.max(1, img.width), TARGET_MAX_HEIGHT / Math.max(1, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser could not process the signature image.');
    }

    // Preserve transparency for PNG/WebP when small enough.
    ctx.drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return dataUrl;
    }

    // Fallback: flatten onto white background as compact JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return dataUrl;
    }

    // Second pass: slightly smaller JPEG if still large.
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(width * 0.7));
    smallCanvas.height = Math.max(1, Math.round(height * 0.7));
    const sCtx = smallCanvas.getContext('2d');
    if (!sCtx) throw new Error('Could not compress signature image.');
    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
    sCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
    dataUrl = smallCanvas.toDataURL('image/jpeg', 0.72);
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('Image is too complex. Please use a simpler white-background signature.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function DoctorSignatureControl({ value, onChange }: DoctorSignatureControlProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const hasStrokeRef = useRef(false);

  const [showPad, setShowPad] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const dataUrl = await compressSignatureFile(file);
      onChange(dataUrl);
      setShowPad(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load signature image.');
    } finally {
      setBusy(false);
    }
  };

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    hasStrokeRef.current = true;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasStrokeRef.current = false;
  };

  const applyDrawnSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) {
      setError('Draw the signature first, then click Use Signature.');
      return;
    }
    setError('');
    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      setError('Signature is too large. Please clear and draw again.');
      return;
    }
    onChange(dataUrl);
    setShowPad(false);
    hasStrokeRef.current = false;
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700">Doctor Signature (Optional)</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            {busy ? 'Loading...' : 'Upload Image'}
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowPad((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <PenTool className="w-3.5 h-3.5" />
            {showPad ? 'Close Pad' : 'Draw'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                setError('');
                onChange('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>

      {value && !showPad && (
        <div className="border border-[#DCE3EC] rounded-lg bg-white p-3 flex items-center justify-center min-h-20">
          <img
            src={value}
            alt="Doctor signature preview"
            className="max-h-14 max-w-full object-contain"
          />
        </div>
      )}

      {!value && !showPad && (
        <div className="border border-dashed border-[#CBD5E1] rounded-lg bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
          No signature added yet. Upload a scanned PNG/JPG or draw one above.
        </div>
      )}

      {showPad && (
        <div className="border border-[#CBD5E1] rounded-lg bg-white p-3 space-y-2.5">
          <p className="text-[11px] text-slate-500">Draw signature below using mouse or finger:</p>
          <canvas
            ref={canvasRef}
            width={420}
            height={140}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-28 bg-slate-50 border border-dashed border-[#CBD5E1] rounded touch-none cursor-crosshair"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={clearPad}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-[#CBD5E1] text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
            <button
              type="button"
              onClick={applyDrawnSignature}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Use Signature
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
