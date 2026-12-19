import { useEffect, useRef, useState } from 'react';
import { Button } from '@/cad/components/ui';

export function SignaturePad({ onConfirm, onClear }: { onConfirm: (pngBase64: string) => void; onClear?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [desenhada, setDesenhada] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#102a43';
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.lineJoin = 'round';
  }, []);

  function ponto(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * canvas.width, y: ((event.clientY - rect.top) / rect.height) * canvas.height };
  }
  function iniciar(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    const pos = ponto(event);
    if (!canvas || !context || !pos) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    context.beginPath();
    context.moveTo(pos.x, pos.y);
  }
  function mover(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const context = canvasRef.current?.getContext('2d');
    const pos = ponto(event);
    if (!context || !pos) return;
    event.preventDefault();
    context.lineTo(pos.x, pos.y);
    context.stroke();
    setDesenhada(true);
  }
  function finalizar() { drawingRef.current = false; }
  function limpar() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    setDesenhada(false);
    onClear?.();
  }
  function confirmar() {
    const canvas = canvasRef.current;
    if (canvas && desenhada) onConfirm(canvas.toDataURL('image/png'));
  }
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-border bg-white">
        <canvas ref={canvasRef} width={600} height={180} className="block h-36 w-full touch-none cursor-crosshair"
          aria-label="Área para assinatura manuscrita" onPointerDown={iniciar} onPointerMove={mover}
          onPointerUp={finalizar} onPointerCancel={finalizar} onLostPointerCapture={finalizar} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Assine com o dedo, caneta digital ou mouse. A assinatura é opcional.</p>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={limpar}>Limpar assinatura</Button>
          <Button type="button" size="sm" onClick={confirmar} disabled={!desenhada}>Confirmar assinatura</Button>
        </div>
      </div>
    </div>
  );
}
