"use client";
import { useActionState, useState } from "react";
import { Upload } from "lucide-react";
import { importCsv } from "@/lib/employees";

export function ImportCsv() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(importCsv, null);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn border border-slate-300 bg-white text-navy hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"><Upload size={16} />Importar CSV</button>
      {open && (
        <div role="dialog" aria-modal aria-labelledby="imp" className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <form action={action} className="card w-full max-w-md space-y-4">
            <h2 id="imp" className="text-lg font-semibold">Importar funcionários</h2>
            <p className="muted">Colunas: <code>nome;matricula;email;cpf;cargo;admissao</code> (data em AAAA-MM-DD). Se alguma linha tiver erro, nada é importado.</p>
            <input type="file" name="file" accept=".csv,text/csv" required className="input" />
            {state?.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
            {state?.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setOpen(false)} className="btn bg-transparent text-slate-600 hover:bg-slate-100">Fechar</button><button className="btn" disabled={pending}>{pending ? "Importando…" : "Importar"}</button></div>
          </form>
        </div>
      )}
    </>
  );
}
