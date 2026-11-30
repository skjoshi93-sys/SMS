import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ZoomIn, ZoomOut, Maximize2, X, RefreshCw } from 'lucide-react';

export interface OcrScanImageViewerProps {
  src: string;
  title?: string;
  onClose: () => void;
  footerAction?: React.ReactNode;
}

export const OcrScanImageViewer: React.FC<OcrScanImageViewerProps> = ({
  src,
  title = 'OCR Scan Image File',
  onClose,
  footerAction,
}) => {
  // Container & Image refs
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Natural dimensions of image
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  // Container dimensions
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  // Zoom & Pan state
  // scaleRel = 1.0 means exact "Fit" state
  const [scaleRel, setScaleRel] = useState<number>(1.0);
  const [tx, setTx] = useState<number>(0);
  const [ty, setTy] = useState<number>(0);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);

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
    setNaturalSize(null);
  }, [src]);

  // Handle window key shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-') {
        handleZoomOut();
      } else if (e.key === '0' || e.key === 'f' || e.key === 'F') {
        handleFit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Monitor container dimensions via ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect) {
          setContainerSize({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Compute fitted dimensions & bounds
  const naturalWidth = naturalSize?.width || 0;
  const naturalHeight = naturalSize?.height || 0;
  const containerWidth = containerSize.width;
  const containerHeight = containerSize.height;

  const fitScale = (naturalWidth > 0 && naturalHeight > 0 && containerWidth > 0 && containerHeight > 0)
    ? Math.min(containerWidth / naturalWidth, containerHeight / naturalHeight)
    : 1;

  const fitWidth = naturalWidth * fitScale;
  const fitHeight = naturalHeight * fitScale;

  // Rendered width & height at scaleRel
  const renderedWidth = fitWidth * scaleRel;
  const renderedHeight = fitHeight * scaleRel;

  const maxTx = Math.max(0, (renderedWidth - containerWidth) / 2);
  const maxTy = Math.max(0, (renderedHeight - containerHeight) / 2);

  // Clamp pan function
  const clampPan = useCallback((x: number, y: number, currentScaleRel: number) => {
    const rW = fitWidth * currentScaleRel;
    const rH = fitHeight * currentScaleRel;
    const limitX = Math.max(0, (rW - containerWidth) / 2);
    const limitY = Math.max(0, (rH - containerHeight) / 2);

    return {
      x: currentScaleRel <= 1.001 ? 0 : Math.min(limitX, Math.max(-limitX, x)),
      y: currentScaleRel <= 1.001 ? 0 : Math.min(limitY, Math.max(-limitY, y)),
    };
  }, [fitWidth, fitHeight, containerWidth, containerHeight]);

  // Re-clamp position whenever container size or scale changes
  useEffect(() => {
    if (scaleRel <= 1.001) {
      setTx(0);
      setTy(0);
    } else {
      setTx((prevTx) => {
        const limitX = Math.max(0, (renderedWidth - containerWidth) / 2);
        return Math.min(limitX, Math.max(-limitX, prevTx));
      });
      setTy((prevTy) => {
        const limitY = Math.max(0, (renderedHeight - containerHeight) / 2);
        return Math.min(limitY, Math.max(-limitY, prevTy));
      });
    }
  }, [containerWidth, containerHeight, renderedWidth, renderedHeight, scaleRel]);

  // Image load handler
  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    setNaturalSize({
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    });
    setScaleRel(1.0);
    setTx(0);
    setTy(0);
  };

  // Zoom centered on a focal point relative to container center (cx, cy)
  const zoomAtPoint = useCallback((targetScaleRel: number, cx: number, cy: number, smooth = false) => {
    const clampedScale = Math.min(8.0, Math.max(1.0, targetScaleRel));

    setScaleRel((prevScale) => {
      if (Math.abs(prevScale - clampedScale) < 0.001) return prevScale;

      if (clampedScale <= 1.001) {
        setTx(0);
        setTy(0);
        return 1.0;
      }

      setTx((prevTx) => {
        setTy((prevTy) => {
          const ratio = clampedScale / prevScale;
          const newTx = cx - (cx - prevTx) * ratio;
          const newTy = cy - (cy - prevTy) * ratio;

          const rW = fitWidth * clampedScale;
          const rH = fitHeight * clampedScale;
          const limitX = Math.max(0, (rW - containerWidth) / 2);
          const limitY = Math.max(0, (rH - containerHeight) / 2);

          const finalTx = Math.min(limitX, Math.max(-limitX, newTx));
          const finalTy = Math.min(limitY, Math.max(-limitY, newTy));

          // Set final ty
          return finalTy;
        });

        // Set final tx calculation using closure
        const ratio = clampedScale / prevScale;
        const newTx = cx - (cx - prevTx) * ratio;
        const rW = fitWidth * clampedScale;
        const limitX = Math.max(0, (rW - containerWidth) / 2);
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
  }, [fitWidth, fitHeight, containerWidth, containerHeight]);

  // Button actions
  const handleZoomIn = () => {
    zoomAtPoint(scaleRel * 1.35, 0, 0, true);
  };

  const handleZoomOut = () => {
    zoomAtPoint(scaleRel / 1.35, 0, 0, true);
  };

  const handleFit = () => {
    setIsAnimating(true);
    setScaleRel(1.0);
    setTx(0);
    setTy(0);
    setTimeout(() => setIsAnimating(false), 150);
  };

  // Mouse wheel zoom event listener (non-passive to prevent page scroll)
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

  // Touch event listeners for 1-finger drag and 2-finger pinch (non-passive)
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

  // Zoom percentage text display
  const zoomPercent = Math.round(scaleRel * 100);

  const viewerMarkup = (
    <div className="no-print fixed inset-0 z-[9995] bg-slate-950/90 backdrop-blur-md flex flex-col justify-between overflow-hidden text-slate-100 select-none">
      {/* Viewer Header */}
      <div className="px-4 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between z-10 shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden pr-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
          <h3 className="text-sm md:text-base font-bold text-slate-100 truncate">
            {title}
          </h3>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-all flex items-center gap-1.5 font-bold text-xs shrink-0 border border-slate-700"
          title="Close"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close</span>
        </button>
      </div>

      {/* Main Responsive Canvas Container */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`flex-1 w-full relative overflow-hidden bg-slate-950 flex items-center justify-center select-none touch-none ${
          scaleRel > 1.001 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      >
        {/* Loading Spinner */}
        {!naturalSize && (
          <div className="flex flex-col items-center justify-center gap-3 text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
            <span className="text-xs font-bold">Loading scan page...</span>
          </div>
        )}

        <img
          ref={imgRef}
          src={src}
          alt={title}
          onLoad={handleImageLoad}
          draggable={false}
          className="max-w-none max-h-none block"
          style={{
            width: fitWidth > 0 ? `${fitWidth}px` : 'auto',
            height: fitHeight > 0 ? `${fitHeight}px` : 'auto',
            transform: `translate3d(${tx}px, ${ty}px, 0px) scale(${scaleRel})`,
            transformOrigin: 'center center',
            transition: isAnimating ? 'transform 0.15s ease-out' : 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
            pointerEvents: 'none',
            imageRendering: 'auto',
            opacity: naturalSize ? 1 : 0,
          }}
        />
      </div>

      {/* Optional Footer Extra (e.g. Checkbox) */}
      {footerAction && (
        <div className="px-4 py-2 bg-slate-900/90 border-t border-slate-800 text-xs flex items-center justify-center text-slate-200">
          {footerAction}
        </div>
      )}

      {/* Dedicated Bottom Responsive Controls Bar */}
      <div className="px-4 py-3 bg-slate-900/95 border-t border-slate-800/80 flex items-center justify-between sm:justify-center gap-2 sm:gap-6 z-10 shrink-0 shadow-2xl">
        {/* Compact Controls: Zoom Out, Fit, Zoom In */}
        <div className="flex items-center gap-1.5 sm:gap-3 bg-slate-950/80 p-1.5 rounded-2xl border border-slate-800 shadow-inner mx-auto">
          {/* Zoom Out (-) Button */}
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scaleRel <= 1.001}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-white font-bold text-sm transition-all flex items-center gap-1.5 active:scale-95 border border-slate-700/60"
            title="Zoom Out (−)"
          >
            <ZoomOut className="w-4 h-4 text-slate-200" />
            <span className="text-base leading-none font-black">−</span>
          </button>

          {/* Fit Button */}
          <button
            type="button"
            onClick={handleFit}
            className={`px-4 py-2 rounded-xl font-extrabold text-xs transition-all flex items-center gap-1.5 active:scale-95 border ${
              Math.abs(scaleRel - 1.0) < 0.01
                ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700/60'
            }`}
            title="Return to Fit view"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Fit</span>
            {scaleRel > 1.05 && (
              <span className="text-[10px] opacity-80 font-mono">({zoomPercent}%)</span>
            )}
          </button>

          {/* Zoom In (+) Button */}
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scaleRel >= 7.99}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-white font-bold text-sm transition-all flex items-center gap-1.5 active:scale-95 border border-slate-700/60"
            title="Zoom In (+)"
          >
            <ZoomIn className="w-4 h-4 text-slate-200" />
            <span className="text-base leading-none font-black">+</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(viewerMarkup, document.body)
    : viewerMarkup;
};

export default OcrScanImageViewer;
