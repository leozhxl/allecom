"use client";
import { useActionState } from "react";
import { ArrowRight, Lock } from "lucide-react";
import { login } from "@/lib/actions";
import { ClockText, LuxClock } from "@/components/live-clock";

const Line = ({ d, children }: { d: number; children: React.ReactNode }) => <span className="reveal"><span style={{ "--d": d } as React.CSSProperties}>{children}</span></span>;

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <main className="grain relative grid min-h-dvh overflow-hidden bg-ink text-cream lg:grid-cols-[1fr_minmax(400px,29%)]">
      {/* Lado institucional */}
      <section className="relative hidden flex-col justify-between p-12 lg:flex xl:p-16">
        <span aria-hidden className="pointer-events-none absolute right-[-8%] top-[-6vh] h-[min(90vh,52vw)] w-[min(90vh,52vw)] rounded-full bg-[radial-gradient(closest-side,rgba(19,214,195,0.10),rgba(43,68,201,0.06)_55%,transparent)]" />
        <div aria-hidden className="fade-up pointer-events-none absolute right-[5%] top-[9vh] h-[min(60vh,33vw)] w-[min(60vh,33vw)]" style={{ "--d": 200 } as React.CSSProperties}><LuxClock /></div>

        <header className="fade-up relative flex items-center gap-5" style={{ "--d": 0 } as React.CSSProperties}>
          <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-12 w-auto" />
          <span className="h-8 w-px bg-white/15" />
          <span className="text-[11px] uppercase tracking-[0.32em] text-white/50">Gestão de ponto<br />e jornada</span>
        </header>

        <div className="relative max-w-[640px]">
          <p className="fade-up mb-8 flex items-center gap-3 text-[11px] uppercase tracking-[0.32em] text-white/45" style={{ "--d": 100 } as React.CSSProperties}><span className="brand-line h-px w-10" />ALL.ECOMM Time</p>
          <h1 className="font-display text-[clamp(3rem,4.6vw,5.5rem)] font-light leading-[0.98] tracking-[-0.02em]">
            <Line d={150}>Cada minuto</Line>
            <Line d={260}>registrado com</Line>
            <Line d={370}><em className="brand-text pr-2 font-normal">precisão.</em></Line>
          </h1>
          <dl className="fade-up mt-16 grid max-w-[600px] grid-cols-[1.4fr_1fr_1fr] gap-8 border-t border-white/10 pt-6 text-sm" style={{ "--d": 600 } as React.CSSProperties}>
            <div className="col-span-3 xl:col-span-1"><dt className="text-[10px] uppercase tracking-[0.28em] text-white/40">Horário oficial</dt><dd className="mt-2 text-white/85"><ClockText /></dd></div>
            <div className="hidden xl:block"><dt className="text-[10px] uppercase tracking-[0.28em] text-white/40">Comprovante</dt><dd className="mt-2 text-white/85">NSR + assinatura hash</dd></div>
            <div className="hidden xl:block"><dt className="text-[10px] uppercase tracking-[0.28em] text-white/40">Jornada</dt><dd className="mt-2 tabular-nums text-white/85">07:00 — 17:18</dd></div>
          </dl>
        </div>
      </section>

      {/* Acesso */}
      <section className="relative z-10 flex flex-col justify-between border-white/[0.06] bg-[#0d0d0d]/80 px-8 py-10 backdrop-blur-xl lg:border-l lg:px-14">
        <div className="flex items-center justify-between lg:justify-end">
          <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-10 w-auto lg:hidden" />
          <span className="text-[11px] text-white/40 lg:hidden"><ClockText /></span>
        </div>

        <form action={action} className="fade-up mx-auto w-full max-w-[360px] py-12" style={{ "--d": 300 } as React.CSSProperties}>
          <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.32em] text-white/45"><span className="h-1.5 w-1.5 rounded-full bg-lime shadow-[0_0_10px_#8cf43f]" />Acesso restrito</p>
          <h2 className="mt-5 font-display text-[2.6rem] font-light leading-[1.05] tracking-[-0.01em]">Bem-vindo<br />de volta.</h2>
          <p className="mt-3 text-sm text-white/45">Entre com seu e-mail corporativo.</p>

          <div className="mt-12 space-y-8">
            <div><label htmlFor="email" className="text-[10px] uppercase tracking-[0.28em] text-white/45">E-mail ou celular</label><input id="email" name="email" type="text" autoComplete="username" required placeholder="Celular com DDD ou e-mail" className="lux-input" /></div>
            <div><label htmlFor="password" className="text-[10px] uppercase tracking-[0.28em] text-white/45">Senha</label><input id="password" name="password" type="password" autoComplete="current-password" required placeholder="••••••••" className="lux-input" /></div>
          </div>

          {state?.error && <p role="alert" className="mt-6 border-l-2 border-red-400 bg-red-500/10 px-3 py-2 text-sm text-red-200">{state.error}</p>}

          <button disabled={pending} className="group mt-10 flex h-14 w-full items-center justify-between bg-cream px-6 text-sm font-medium tracking-wide text-ink transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal disabled:opacity-60">
            {pending ? "Verificando…" : "Entrar"}
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.5} />
          </button>
          <p className="mt-6 text-center text-xs text-white/40">Esqueceu a senha? Fale com o RH para redefinição segura.</p>
          <a href="/app" className="mt-8 flex h-12 items-center justify-center gap-2 border border-white/10 text-xs uppercase tracking-[0.24em] text-white/60 transition hover:border-teal hover:text-cream"><span className="h-1.5 w-1.5 rounded-full bg-teal" />Registrar ponto pelo celular</a>
          <p className="mt-4 text-center text-xs text-white/40"><a href="/ajuda" className="underline underline-offset-4 hover:text-cream">Primeira vez aqui? Veja como funciona</a></p>
        </form>

        <footer className="flex items-center justify-between gap-4 whitespace-nowrap text-[10px] uppercase tracking-[0.2em] text-white/30">
          <span>© {new Date().getFullYear()} ALL.ECOMM</span>
          <span className="flex items-center gap-1.5"><Lock className="h-3 w-3" strokeWidth={1.5} />Conexão protegida</span>
        </footer>
      </section>
    </main>
  );
}
