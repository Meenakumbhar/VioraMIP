import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useLogin } from "../api.ts";
import { MOCKING } from "../lib/http.ts";
import { Button } from "../components/ui/Button.tsx";
import { TextField } from "../components/ui/Field.tsx";
import { FormError } from "../components/ui/States.tsx";

/** Fictional demo personas (mock API only). */
const PERSONAS = [
  { email: "priya@example.test", name: "Priya Shah", role: "Client · Northshire Press" },
  { email: "grace@example.test", name: "Grace Okafor", role: "Client · Meridian Funeral Care" },
  { email: "arjun@example.test", name: "Arjun Mehta", role: "Viora studio · Designer" },
  { email: "kavya@example.test", name: "Kavya Menon", role: "Viora studio · Proofreader" },
  { email: "vikram@example.test", name: "Vikram Iyer", role: "Viora studio · Admin" },
  { email: "neha@example.test", name: "Neha Patel", role: "Viora studio · Owner" },
];

export default function Login() {
  const login = useLogin();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");

  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await login.mutateAsync({ email: String(fd.get("email")), password: String(fd.get("password")) });
    navigate({ to: "/" });
  }
  async function asPersona(email: string) {
    await login.mutateAsync({ email, password: "demo" });
    navigate({ to: "/" });
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-navy p-14 text-white lg:flex">
        <p className="flex items-center gap-2.5">
          <span className="block size-7 -rotate-[20deg] rounded-[50%_0_50%_0] bg-[linear-gradient(135deg,#5e2a84,#e0856a_60%,#e4a85c)]" aria-hidden="true" />
          <span className="leading-none">
            <span className="block text-[0.625rem] font-semibold tracking-[0.14em] uppercase opacity-75">Viora</span>
            <span className="block font-bold">Memories in Prints</span>
          </span>
        </p>
        <div>
          <p className="mb-4 flex items-center gap-2.5 text-xs font-semibold tracking-[0.12em] uppercase">
            <span className="h-[3px] w-6 rounded-sm bg-blue" aria-hidden="true" />
            Client &amp; studio portal
          </p>
          <h1 className="max-w-[16ch] text-[2.75rem] leading-tight font-bold">Briefs, Proofs and Approvals — in One Place.</h1>
          <ul className="mt-8 grid gap-3 text-muted-on-navy">
            <li>✓ Submit requests and files</li>
            <li>✓ Review proofs and leave pinned comments</li>
            <li>✓ Approve and download final artwork</li>
          </ul>
        </div>
        <p className="text-xs text-muted-on-navy">© Viora Memories In Prints Pvt Ltd</p>
      </section>

      <section className="grid place-items-center bg-offwhite p-6">
        <div className="w-full max-w-sm rounded-md border border-rule bg-white p-8 shadow-1">
          <h2 className="text-2xl font-bold text-navy">Sign In</h2>
          <p className="mt-1 mb-6 text-small text-muted">Use the email your Viora contact invited.</p>
          <form onSubmit={signIn} className="grid gap-4">
            <TextField label="Email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
            <p className="-mt-1 text-right text-xs text-muted">Forgot password? (coming soon)</p>
            <FormError error={login.error} />
            <Button type="submit" loading={login.isPending}>
              Sign in
            </Button>
          </form>

          {MOCKING && (
            <div className="mt-6 rounded-sm border border-dashed border-input-border p-4">
              <p className="text-xs font-semibold tracking-wider text-navy uppercase">Demo mode — sign in as</p>
              <ul className="mt-3 grid gap-2">
                {PERSONAS.map((p) => (
                  <li key={p.email}>
                    <button type="button" onClick={() => asPersona(p.email)} disabled={login.isPending} className="w-full rounded-sm border border-rule px-3 py-2 text-left text-small hover:border-blue hover:bg-blue-50">
                      <span className="font-semibold text-navy">{p.name}</span>
                      <span className="block text-xs text-muted">{p.role}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">Fictional demo accounts. Any password works with a demo email.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
