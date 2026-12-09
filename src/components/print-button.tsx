"use client";
export function PrintButton() {
  return <button onClick={() => window.print()} className="h-12 w-full border border-white/15 text-sm text-white/80">Salvar / imprimir comprovante</button>;
}
