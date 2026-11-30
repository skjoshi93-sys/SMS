import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

export interface InlineOcrImageViewerProps {
  src: string;
  alt?: string;
  className?: string;
}

export const InlineOcrImageViewer: React.FC<InlineOcrImageViewerProps> = ({
  src,
  alt = 'OCR Scanned Image',
  className = '',
}) => {
  // Container & Image refs
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Zoom & Pan state (scaleRel = 1.0 means default "Fit" state)
  const [scaleRel, setScaleRel] = useState<number>(1.0);
  const [tx, setTx] = useState<number>(0);
  const [ty, setTy] = useState<number>(0);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  // Drag tracking refs
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; tx: number; ty: number }>({ x: 0, y: 0, tx: 0, ty: 0 });

  // Touch tracking refs
  const touchPinchRef = useRef<{ initialDist: number; initialScale: number; initialCenter: { x: number; y: number } } | null>(null);
  const lastTouchPosRef = useRef<{ x: number; y: number } | null>(null);

  // Reset viewer state whenever source image changes
  useEffect(() => {
    setScaleRel(1.0);
    setTx(0);
    setTy(0);
    setIsLoaded(false);

    if (imgRef.current?.complete) {
      setIsLoaded(true);
    }
  }, [src]);

  // Helper to get container and image rendered dimensions
  const getDimensions = useCallback(() => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img) return { cW: 1, cH: 1, fW: 1, fH: 1 };

    const cW = container.clientWidth || 1;
    const cH = container.clientHeight || 1;

    // Measured rendered base size of image when scale = 1
    const fW = img.clientWidth || (img.naturalWidth ? Math.min(cW, img.naturalWidth) : cW);
    const fH = img.clientHeight || (img.naturalHeight ? Math.min(cH, img.naturalHeight) : cH);

    return { cW, cH, fW, fH };
  }, []);

  // Clamp pan position so zoomed image stays within container boundaries
  const clampPan = useCallback((x: number, y: number, currentScaleRel: number) => {
    if (currentScaleRel <= 1.001) {
      return { x: 0, y: 0 };
    }
    const { cW, cH, fW, fH } = getDimensions();
    const rW = fW * currentScaleRel;
    const rH = fH * currentScaleRel;

    const limitX = Math.max(0, (rW - cW) / 2);
    const limitY = Math.max(0, (rH - cH) / 2);

    return {
      x: Math.min(limitX, Math.max(-limitX, x)),
      y: Math.min(limitY, Math.max(-limitY, y)),
    };
  }, [getDimensions]);

  // Zoom centered around focal point relative to container center (cx, cy)
  const zoomAtPoint = useCallback((targetScaleRel: number, cx: number, cy: number, smooth = false) => {
    const clampedScale = Math.min(8.0, Math.max(1.0, targetScaleRel));

    setScaleRel((prevScale) => {
      if (Math.abs(prevScale - clampedScale) < 0.001) return prevScale;

      if (clampedScale <= 1.001) {
        setTx(0);
        setTy(0);
        return 1.0;
      }

      const { cW, cH, fW, fH } = getDimensions();

      setTx((prevTx) => {
        setTy((prevTy) => {
          const ratio = clampedScale / prevScale;
          const newTy = cy - (cy - prevTy) * ratio;

          const rH = fH * clampedScale;
          const limitY = Math.max(0, (rH - cH) / 2);

          return Math.min(limitY, Math.max(-limitY, newTy));
        });

        const ratio = clampedScale / prevScale;
        const newTx = cx - (cx - prevTx) * ratio;
        const rW = fW * clampedScale;
        const limitX = Math.max(0, (rW - cW) / 2);
        return Math.min(limitX, Math.max(-limitX, newTx));
      });

      if (smooth) {
        setIsAnimating(true);
        setTimeout(() => setIsAnimating(false), 150);
      } else {
        setIsAnimating(false);
      }

      return clampedScale;
    });
  }, [getDimensions]);

  // Control Actions
  const handleZoomIn = () => zoomAtPoint(scaleRel * 1.35, 0, 0, true);
  const handleZoomOut = () => zoomAtPoint(scaleRel / 1.35, 0, 0, true);
  const handleFit = () => {
    setIsAnimating(true);
    setScaleRel(1.0);
    setTx(0);
    setTy(0);
    setTimeout(() => setIsAnimating(false), 150);
  };

  // Mouse Wheel Zoom Event Listener (non-passive to prevent outer page scroll)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = container.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);

      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      zoomAtPoint(scaleRel * factor, cx, cy, false);
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [scaleRel, zoomAtPoint]);

  // Touch Event Listeners (non-passive for 2-finger pinch zoom and 1-finger drag pan)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const getTouchDistAndCenter = (touches: TouchList) => {
      const rect = container.getBoundingClientRect();
      const t1 = touches[0];
      const t2 = touches[1];

      const dx = t2.clientX - t1.clientX;
      const dy = t2.clientY - t1.clientY;
      const dist = Math.hypot(dx, dy);

      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;

      const cx = midX - (rect.left + rect.width / 2);
      const cy = midY - (rect.top + rect.height / 2);

      return { dist, cx, cy };
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        lastTouchPosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        touchPinchRef.current = null;
      } else if (e.touches.length === 2) {
        e.preventDefault();
        const { dist, cx, cy } = getTouchDistAndCenter(e.touches);
        touchPinchRef.current = {
          initialDist: dist,
          initialScale: scaleRel,
          initialCenter: { x: cx, y: cy },
        };
        lastTouchPosRef.current = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && touchPinchRef.current) {
        e.preventDefault();
        const { dist, cx, cy } = getTouchDistAndCenter(e.touches);
        const ratio = dist / touchPinchRef.current.initialDist;
        const targetScale = touchPinchRef.current.initialScale * ratio;

        zoomAtPoint(targetScale, cx, cy, false);
      } else if (e.touches.length === 1 && lastTouchPosRef.current && scaleRel > 1.001) {
        e.preventDefault();
        const touch = e.touches[0];
        const dx = touch.clientX - lastTouchPosRef.current.x;
        const dy = touch.clientY - lastTouchPosRef.current.y;
        lastTouchPosRef.current = { x: touch.clientX, y: touch.clientY };

        setTx((prevTx) => {
          setTy((prevTy) => {
            const clamped = clampPan(prevTx + dx, prevTy + dy, scaleRel);
            return clamped.y;
          });
          const clamped = clampPan(prevTx + dx, ty, scaleRel);
          return clamped.x;
        });
      }
    };

    const handleTouchEnd = () => {
      touchPinchRef.current = null;
      lastTouchPosRef.current = null;
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);
    container.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [scaleRel, zoomAtPoint, clampPan, ty]);

  // Mouse Drag handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (scaleRel <= 1.001 || e.button !== 0) return;
    e.preventDefault();
    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      tx,
      ty,
    };
    setIsAnimating(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    e.preventDefault();
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;

    const newTx = dragStartRef.current.tx + dx;
    const newTy = dragStartRef.current.ty + dy;

    const clamped = clampPan(newTx, newTy, scaleRel);
    setTx(clamped.x);
    setTy(clamped.y);
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const zoomPercent = Math.round(scaleRel * 100);

  return (
    <div className={`relative flex flex-col w-full flex-1 min-h-[350px] sm:min-h-0 h-full rounded-2xl overflow-hidden border-[3px] border-slate-900 dark:border-slate-100 shadow-md bg-slate-950/5 dark:bg-slate-950 ${className}`}>
      {/* Viewport Container */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`flex-1 w-full min-h-[300px] sm:min-h-0 relative overflow-hidden flex items-center justify-center p-0 select-none touch-none ${
          scaleRel > 1.001 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      >
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          onLoad={() => setIsLoaded(true)}
          draggable={false}
          className="w-full h-full object-cover block m-auto select-none pointer-events-none transition-opacity duration-200"
          style={{
            transform: `translate3d(${tx}px, ${ty}px, 0px) scale(${scaleRel})`,
            transformOrigin: 'center center',
            transition: isAnimating ? 'transform 0.15s ease-out' : 'none',
            imageRendering: 'auto',
            opacity: isLoaded || imgRef.current?.complete ? 1 : 0.95,
          }}
        />
      </div>

      {/* Integrated Control Bar */}
      <div className="bg-slate-900 dark:bg-slate-900 border-t border-slate-800/80 px-3 py-2 flex items-center justify-between gap-2 shrink-0 z-10 text-slate-100 select-none">
        <span className="text-[11px] font-bold text-slate-300 truncate">
          {scaleRel > 1.05 ? `Zoom: ${zoomPercent}% (Drag to pan)` : 'Scroll wheel or pinch to zoom'}
        </span>

        {/* Compact Controls: Zoom Out, Fit, Zoom In */}
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scaleRel <= 1.001}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white transition-all flex items-center justify-center border border-slate-700/60 active:scale-95"
            title="Zoom Out (−)"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleFit}
            className={`px-2.5 py-1 rounded-lg font-extrabold text-xs transition-all flex items-center gap-1 border active:scale-95 ${
              Math.abs(scaleRel - 1.0) < 0.01
                ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700/60'
            }`}
            title="Default (100%)"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Default (100%)</span>
          </button>

          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scaleRel >= 7.99}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white transition-all flex items-center justify-center border border-slate-700/60 active:scale-95"
            title="Zoom In (+)"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default InlineOcrImageViewer;
