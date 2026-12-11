import { useEffect, useRef, useState, useCallback } from 'react';
import { COLORS, BRUSH_SIZES, TOOLS } from '../config';
import { useGame } from '../context/GameContext';

/* ============================================================================
   Draw & Guess — drawing surface
   ----------------------------------------------------------------------------
   Server contract is UNCHANGED: still `draw_stroke` { roomCode, stroke } and
   `clear_canvas` { roomCode }. Everything below happens on the client.

   Features:
   • Normalized (0..1) coordinates & width fractions across all screens
   • Solid, continuous smooth crayon/brush strokes without dashed gaps
   • Stroke-level Undo (Ctrl+Z): removes entire last stroke and syncs across all players
   • 4 Tools: Crayon, Translucent Marker, Paint Bucket (Fill), Eraser
   • Live brush ring cursor, shortcuts, taped paper styling
   ============================================================================ */

const PAPER = '#fffdf7';

function readPaint(op, w, h) {
  return {
    x0: op.x0 * w,
    y0: op.y0 * h,
    x1: op.x1 * w,
    y1: op.y1 * h,
    width: Math.max(1, op.size * w),
  };
}

function drawSegment(ctx, op, w, h) {
  const p = readPaint(op, w, h);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = p.width;

  if (op.tool === 'erase') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = op.color;
    ctx.globalAlpha = op.tool === 'marker' ? 0.32 : 1;
  }

  ctx.beginPath();
  ctx.moveTo(p.x0, p.y0);
  if (op.cx != null && op.cy != null) {
    ctx.quadraticCurveTo(op.cx * w, op.cy * h, p.x1, p.y1);
  } else {
    ctx.lineTo(p.x1, p.y1);
  }
  ctx.stroke();
  ctx.restore();
}

/* Scanline flood fill on the backing store. */
function floodFill(canvas, ctx, nx, ny, hex) {
  const W = canvas.width;
  const H = canvas.height;
  const sx = Math.floor(nx * W);
  const sy = Math.floor(ny * H);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;

  const img = ctx.getImageData(0, 0, W, H);
  const data = img.data;
  const at = (x, y) => (y * W + x) * 4;

  const start = at(sx, sy);
  const target = [data[start], data[start + 1], data[start + 2], data[start + 3]];

  const n = hex.replace('#', '');
  const fill = [
    parseInt(n.slice(0, 2), 16),
    parseInt(n.slice(2, 4), 16),
    parseInt(n.slice(4, 6), 16),
    255,
  ];
  const near = (i) =>
    Math.abs(data[i] - target[0]) < 24 &&
    Math.abs(data[i + 1] - target[1]) < 24 &&
    Math.abs(data[i + 2] - target[2]) < 24 &&
    Math.abs(data[i + 3] - target[3]) < 24;

  if (fill.every((v, k) => v === target[k])) return;

  const stack = [[sx, sy]];
  while (stack.length) {
    const [px, py] = stack.pop();
    let x = px;
    while (x >= 0 && near(at(x, py))) x--;
    x++;
    let up = false;
    let down = false;
    while (x < W && near(at(x, py))) {
      const i = at(x, py);
      data[i] = fill[0];
      data[i + 1] = fill[1];
      data[i + 2] = fill[2];
      data[i + 3] = 255;

      if (py > 0) {
        const upHit = near(at(x, py - 1));
        if (upHit && !up) {
          stack.push([x, py - 1]);
          up = true;
        } else if (!upHit) up = false;
      }
      if (py < H - 1) {
        const downHit = near(at(x, py + 1));
        if (downHit && !down) {
          stack.push([x, py + 1]);
          down = true;
        } else if (!downHit) down = false;
      }
      x++;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export default function DrawingCanvas() {
  const { isDrawer, roomCode, socket, phase, word, wordLength } = useGame();

  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const opsRef = useRef([]); // every op painted, in order
  const myStrokeIdsRef = useRef([]); // stroke IDs created by this user
  const currentStrokeIdRef = useRef(null);
  const isUndoingRef = useRef(false);
  const drawingRef = useRef(false);
  const lastRef = useRef(null);
  const widthRef = useRef(0);

  const [color, setColor] = useState(COLORS[0]);
  const [brushSize, setBrushSize] = useState(BRUSH_SIZES[1]);
  const [tool, setTool] = useState('draw');
  const [cursor, setCursor] = useState(null);
  const [canUndo, setCanUndo] = useState(false);

  const canDraw = isDrawer && (phase === 'drawing' || phase === 'choosing');

  /* ---------------- rendering ---------------- */

  const paintPaper = useCallback((ctx, w, h) => {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }, []);

  const renderAll = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    paintPaper(ctx, w, h);
    opsRef.current.forEach((op) => {
      if (op.tool === 'fill') floodFill(canvas, ctx, op.x0, op.y0, op.color);
      else drawSegment(ctx, op, w, h);
    });
  }, [paintPaper]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    widthRef.current = width;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxRef.current = ctx;
    renderAll();
  }, [renderAll]);

  const applyOp = useCallback((op) => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    opsRef.current.push(op);
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    if (op.tool === 'fill') floodFill(canvas, ctx, op.x0, op.y0, op.color);
    else drawSegment(ctx, op, canvas.width / dpr, canvas.height / dpr);
  }, []);

  const clearLocal = useCallback(() => {
    opsRef.current = [];
    myStrokeIdsRef.current = [];
    currentStrokeIdRef.current = null;
    setCanUndo(false);
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    paintPaper(ctx, canvas.width / dpr, canvas.height / dpr);
  }, [paintPaper]);

  useEffect(() => {
    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    if (canvasRef.current) observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, [resizeCanvas]);

  useEffect(() => {
    const onStroke = (data) => data?.stroke && applyOp(data.stroke);
    const onClear = () => {
      if (isUndoingRef.current) {
        // Ignore own undo clear_canvas bounce from server
        return;
      }
      clearLocal();
    };
    socket.on('draw_stroke', onStroke);
    socket.on('clear_canvas', onClear);
    return () => {
      socket.off('draw_stroke', onStroke);
      socket.off('clear_canvas', onClear);
    };
  }, [socket, applyOp, clearLocal]);

  useEffect(() => {
    clearLocal();
  }, [phase, clearLocal]);

  /* ---------------- input ---------------- */

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return {
      x: (t.clientX - rect.left) / rect.width,
      y: (t.clientY - rect.top) / rect.height,
      px: t.clientX - rect.left,
      py: t.clientY - rect.top,
    };
  };

  const emit = (op) => {
    applyOp(op);
    socket.emit('draw_stroke', { roomCode, stroke: op });
  };

  const relSize = () => brushSize / Math.max(1, widthRef.current);

  const handleDown = (e) => {
    if (!canDraw) return;
    e.preventDefault();
    const p = getPoint(e);

    const strokeId = `${Date.now()}-${Math.random()}`;
    currentStrokeIdRef.current = strokeId;
    myStrokeIdsRef.current.push(strokeId);
    setCanUndo(true);

    if (tool === 'fill') {
      emit({ strokeId, tool: 'fill', x0: p.x, y0: p.y, x1: p.x, y1: p.y, color, size: 0 });
      return;
    }

    drawingRef.current = true;
    lastRef.current = p;

    // Dot mark for tap
    emit({
      strokeId,
      x0: p.x,
      y0: p.y,
      x1: p.x + 0.0001,
      y1: p.y,
      color,
      size: relSize(),
      tool,
    });
  };

  const handleMove = (e) => {
    if (!canDraw) return;
    const p = getPoint(e);
    setCursor({ x: p.px, y: p.py });
    if (!drawingRef.current) return;
    e.preventDefault();

    const last = lastRef.current;
    if (!last) {
      lastRef.current = p;
      return;
    }

    const dist = Math.hypot(p.x - last.x, p.y - last.y);
    if (dist < 0.0003) return; // avoid redundant identical points

    // Subtle speed taper for crayon feel
    const taper = Math.max(0.78, 1 - dist * 2);

    // Continuous segment from last point to current point (no gaps)
    emit({
      strokeId: currentStrokeIdRef.current,
      x0: last.x,
      y0: last.y,
      x1: p.x,
      y1: p.y,
      color,
      size: relSize() * (tool === 'erase' ? 1 : taper),
      tool,
    });

    lastRef.current = p;
  };

  const handleUp = () => {
    drawingRef.current = false;
    lastRef.current = null;
    currentStrokeIdRef.current = null;
  };

  const handleClear = () => {
    if (!canDraw) return;
    clearLocal();
    socket.emit('clear_canvas', { roomCode });
  };

  /* Undo: remove entire last stroke, re-render, and sync to other players */
  const handleUndo = useCallback(() => {
    if (!canDraw || myStrokeIdsRef.current.length === 0) return;
    const strokeIdToUndo = myStrokeIdsRef.current.pop();
    setCanUndo(myStrokeIdsRef.current.length > 0);

    // Filter out all operations belonging to this stroke
    opsRef.current = opsRef.current.filter((op) => op.strokeId !== strokeIdToUndo);

    // Re-render local canvas
    renderAll();

    // Replay remaining board to other players
    isUndoingRef.current = true;
    socket.emit('clear_canvas', { roomCode });
    const replay = opsRef.current.slice();
    replay.forEach((op) => socket.emit('draw_stroke', { roomCode, stroke: op }));

    setTimeout(() => {
      isUndoingRef.current = false;
    }, 250);
  }, [canDraw, renderAll, socket, roomCode]);

  /* ---------------- keyboard shortcuts ---------------- */
  useEffect(() => {
    if (!canDraw) return undefined;
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (k === 'b') setTool('draw');
      else if (k === 'm') setTool('marker');
      else if (k === 'f') setTool('fill');
      else if (k === 'e') setTool('erase');
      else if (k === '[')
        setBrushSize((s) => BRUSH_SIZES[Math.max(0, BRUSH_SIZES.indexOf(s) - 1)] ?? s);
      else if (k === ']')
        setBrushSize(
          (s) =>
            BRUSH_SIZES[Math.min(BRUSH_SIZES.length - 1, BRUSH_SIZES.indexOf(s) + 1)] ?? s,
        );
      else if (/^[1-9]$/.test(k)) {
        const c = COLORS[Number(k) - 1];
        if (c) {
          setColor(c);
          setTool((t) => (t === 'erase' ? 'draw' : t));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canDraw, handleUndo]);

  const activeTool = TOOLS.find((t) => t.id === tool);

  return (
    <div className="canvas-panel">
      {/* ---- crayon tin & tools ---- */}
      <div className="canvas-toolbar" data-locked={!canDraw}>
        <div className="crayon-tin" role="group" aria-label="Colours">
          {COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              className={`crayon ${color === c && tool !== 'erase' ? 'active' : ''}`}
              style={{ '--crayon': c }}
              disabled={!canDraw}
              onClick={() => {
                setColor(c);
                if (tool === 'erase') setTool('draw');
              }}
              title={i < 9 ? `Colour (${i + 1})` : 'Colour'}
              aria-label={`Colour ${c}`}
            >
              <span className="crayon-tip" />
              <span className="crayon-body" />
            </button>
          ))}
        </div>

        <div className="tool-rack" role="group" aria-label="Tools">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tool-btn ${tool === t.id ? 'active' : ''}`}
              disabled={!canDraw}
              onClick={() => setTool(t.id)}
              title={`${t.label} (${t.hint})`}
            >
              <span aria-hidden="true">{t.icon}</span>
              <span className="tool-name">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="size-rack" role="group" aria-label="Brush size">
          {BRUSH_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              className={`size-dot ${brushSize === s ? 'active' : ''}`}
              disabled={!canDraw}
              onClick={() => setBrushSize(s)}
              title={`${s}px`}
              aria-label={`Brush ${s} pixels`}
            >
              <span style={{ width: s / 1.4 + 6, height: s / 1.4 + 6 }} />
            </button>
          ))}
        </div>

        <div className="canvas-actions">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={!canDraw || !canUndo}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
          >
            ↩ Undo
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger-soft"
            disabled={!canDraw}
            onClick={handleClear}
            title="Clear the page"
          >
            🗑 Clear
          </button>
        </div>
      </div>

      {/* ---- the drawing page ---- */}
      <div className={`canvas-container ${canDraw ? 'can-draw' : 'view-only'}`}>
        <canvas
          ref={canvasRef}
          className={`drawing-canvas tool-${tool}`}
          onMouseDown={handleDown}
          onMouseMove={handleMove}
          onMouseUp={handleUp}
          onMouseLeave={() => {
            handleUp();
            setCursor(null);
          }}
          onTouchStart={handleDown}
          onTouchMove={handleMove}
          onTouchEnd={handleUp}
        />

        {canDraw && cursor && tool !== 'fill' && (
          <span
            className="brush-cursor"
            style={{
              left: cursor.x,
              top: cursor.y,
              width: brushSize,
              height: brushSize,
              borderColor: tool === 'erase' ? 'var(--ink-soft)' : color,
            }}
          />
        )}

        {canDraw && word && (
          <div className="canvas-word-chip">
            <span>you're drawing</span>
            <strong>{word}</strong>
          </div>
        )}

        {!isDrawer && phase === 'drawing' && wordLength > 0 && (
          <div className="canvas-word-chip canvas-word-mask" aria-label={`${wordLength} letters`}>
            <span>{wordLength} letters</span>
            <strong>{Array(wordLength).fill('_').join(' ')}</strong>
          </div>
        )}

        {canDraw && (
          <div className="canvas-hotkeys">
            {activeTool?.label} · 1-9 colours · [ ] size · Ctrl+Z undo
          </div>
        )}

        {!canDraw && phase !== 'lobby' && (
          <div className="canvas-overlay-hint">
            <span className="hint-doodle" aria-hidden="true">
              {isDrawer ? '🖍️' : '👀'}
            </span>
            {isDrawer ? 'Pick a word to start drawing!' : 'Watch closely and guess!'}
          </div>
        )}

        {phase === 'lobby' && (
          <div className="canvas-overlay-hint">
            <span className="hint-doodle" aria-hidden="true">
              ✏️
            </span>
            Waiting for the host to start…
          </div>
        )}
      </div>
    </div>
  );
}
