"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent,
} from "react";
import { Button } from "@/components/ui/button";

type Point = { x: number; y: number };

export function SignaturePad({
  value,
  onChange,
  clearLabel,
  ariaLabel,
}: {
  value: string | null;
  onChange: (signature: string | null) => void;
  clearLabel: string;
  ariaLabel: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const strokesRef = useRef<Point[][]>([]);
  const drawingRef = useRef(false);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    const bounds = canvas.getBoundingClientRect();
    if (!context || bounds.width === 0 || bounds.height === 0) return;

    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, bounds.width, bounds.height);

    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      context.drawImage(image, 0, 0, bounds.width, bounds.height);
    }

    context.strokeStyle = getComputedStyle(canvas).color;
    context.lineWidth = 2.2;
    context.lineCap = "round";
    context.lineJoin = "round";

    for (const stroke of strokesRef.current) {
      if (stroke.length === 0) continue;
      context.beginPath();
      context.moveTo(stroke[0].x * bounds.width, stroke[0].y * bounds.height);
      for (const point of stroke.slice(1)) {
        context.lineTo(point.x * bounds.width, point.y * bounds.height);
      }
      if (stroke.length === 1) {
        context.lineTo(
          stroke[0].x * bounds.width + 0.1,
          stroke[0].y * bounds.height + 0.1,
        );
      }
      context.stroke();
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);
    redraw();
    return () => observer.disconnect();
  }, [redraw]);

  useEffect(() => {
    imageRef.current = null;
    if (!value) {
      redraw();
      return;
    }

    const image = new Image();
    image.onload = () => {
      imageRef.current = image;
      redraw();
    };
    image.src = value;
    return () => {
      image.onload = null;
    };
  }, [redraw, value]);

  const getPoint = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
    };
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange(canvas.toDataURL("image/png"));
    strokesRef.current = [];
  };

  const clear = () => {
    imageRef.current = null;
    strokesRef.current = [];
    drawingRef.current = false;
    redraw();
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        aria-label={ariaLabel}
        className="h-36 w-full touch-none border border-dashed border-border bg-background text-foreground"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drawingRef.current = true;
          strokesRef.current.push([getPoint(event)]);
          redraw();
        }}
        onPointerMove={(event) => {
          if (!drawingRef.current) return;
          strokesRef.current.at(-1)?.push(getPoint(event));
          redraw();
        }}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
      />
      {value && (
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={clear}>
            {clearLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
