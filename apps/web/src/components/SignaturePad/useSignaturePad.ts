import { useRef } from "react";

export function useSignaturePad(onChange: (data: string) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  function pos(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) * (ref.current!.width / r.width), (e.clientY - r.top) * (ref.current!.height / r.height)] as const;
  }
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => { drawing.current = true; const [x, y] = pos(e); const c = ref.current!.getContext("2d")!; c.beginPath(); c.moveTo(x, y); };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const [x, y] = pos(e); const c = ref.current!.getContext("2d")!; c.lineWidth = 4; c.lineCap = "round"; c.strokeStyle = "#141433"; c.lineTo(x, y); c.stroke(); };
  const onPointerUp = () => { drawing.current = false; onChange(ref.current!.toDataURL()); };
  return { ref, onPointerDown, onPointerMove, onPointerUp };
}
