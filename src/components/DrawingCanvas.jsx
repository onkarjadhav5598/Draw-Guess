import { useEffect, useRef, useState, useCallback } from "react";
import { COLORS, BRUSH_SIZES } from "../config";
import { useGame } from "../context/GameContext";

function drawStroke(ctx, stroke) {
  const { x0, y0, x1, y1, color, size, tool } = stroke;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = size;

  if (tool === "erase") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "rgba(0,0,0,1)";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = color;
  }

  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

export default function DrawingCanvas() {
  const { isDrawer, roomCode, socket, phase } = useGame();
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const ctxRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const strokesRef = useRef([]);

  const [color, setColor] = useState(COLORS[0]);
  const [brushSize, setBrushSize] = useState(BRUSH_SIZES[2]);
  const [isEraser, setIsEraser] = useState(false);

  const canDraw = isDrawer && (phase === "drawing" || phase === "choosing");

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Read the canvas's own CSS size (set to 100%×100% by stylesheet).
    // Do NOT write back to canvas.style.width/height — that would nudge the
    // container and re-trigger the ResizeObserver in an infinite loop.
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (width === 0 || height === 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctxRef.current = ctx;

    strokesRef.current.forEach((stroke) => drawStroke(ctx, stroke));
  }, []);

  const clearLocal = useCallback(() => {
    strokesRef.current = [];
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;
    const w = canvas.width / (window.devicePixelRatio || 1);
    const h = canvas.height / (window.devicePixelRatio || 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }, []);

  const applyStroke = useCallback((stroke) => {
    strokesRef.current.push(stroke);
    if (ctxRef.current) {
      drawStroke(ctxRef.current, stroke);
    }
  }, []);

  useEffect(() => {
    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    if (canvasRef.current) observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, [resizeCanvas]);

  useEffect(() => {
    const onStroke = (data) => {
      if (data.stroke) applyStroke(data.stroke);
    };
    const onClear = () => clearLocal();

    socket.on("draw_stroke", onStroke);
    socket.on("clear_canvas", onClear);

    return () => {
      socket.off("draw_stroke", onStroke);
      socket.off("clear_canvas", onClear);
    };
  }, [socket, applyStroke, clearLocal]);

  useEffect(() => {
    clearLocal();
  }, [phase, clearLocal]);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const emitStroke = (x0, y0, x1, y1) => {
    const stroke = {
      x0,
      y0,
      x1,
      y1,
      color: isEraser ? "#ffffff" : color,
      size: brushSize,
      tool: isEraser ? "erase" : "draw",
    };
    applyStroke(stroke);
    socket.emit("draw_stroke", { roomCode, stroke });
  };

  const handlePointerDown = (e) => {
    if (!canDraw) return;
    e.preventDefault();
    drawingRef.current = true;
    lastPointRef.current = getPoint(e);
  };

  const handlePointerMove = (e) => {
    if (!canDraw || !drawingRef.current) return;
    e.preventDefault();
    const point = getPoint(e);
    const last = lastPointRef.current;
    if (last) {
      emitStroke(last.x, last.y, point.x, point.y);
    }
    lastPointRef.current = point;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleClear = () => {
    if (!canDraw) return;
    clearLocal();
    socket.emit("clear_canvas", { roomCode });
  };

  const pickColor = (c) => {
    setColor(c);
    setIsEraser(false);
  };

  return (
    <div className="canvas-panel">
      <div className="canvas-toolbar">
        <div className="color-palette">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch ${
                color === c && !isEraser ? "active" : ""
              }`}
              style={{ backgroundColor: c }}
              disabled={!canDraw}
              onClick={() => pickColor(c)}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>

        <div className="brush-controls">
          <label className="brush-label">
            Size
            <input
              type="range"
              min={BRUSH_SIZES[0]}
              max={BRUSH_SIZES[BRUSH_SIZES.length - 1]}
              value={brushSize}
              disabled={!canDraw}
              onChange={(e) => setBrushSize(Number(e.target.value))}
            />
            <span>{brushSize}px</span>
          </label>

          <button
            type="button"
            className={`btn btn-tool ${isEraser ? "active" : ""}`}
            disabled={!canDraw}
            onClick={() => setIsEraser((v) => !v)}
          >
            🧽 Eraser
          </button>

          <button
            type="button"
            className="btn btn-tool btn-danger-soft"
            disabled={!canDraw}
            onClick={handleClear}
          >
            🗑 Clear
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`canvas-container ${canDraw ? "can-draw" : "view-only"}`}
      >
        <canvas
          ref={canvasRef}
          className="drawing-canvas"
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
        />
        {!canDraw && phase !== "lobby" && (
          <div className="canvas-overlay-hint">
            {isDrawer ? "Pick a word to start drawing!" : "Watch and guess!"}
          </div>
        )}
        {phase === "lobby" && (
          <div className="canvas-overlay-hint">
            Waiting for the host to start…
          </div>
        )}
      </div>
    </div>
  );
}
