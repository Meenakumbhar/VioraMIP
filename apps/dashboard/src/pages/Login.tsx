import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useLogin } from "../api.ts";
import { googleError, googleReady, startGoogle } from "../lib/google.ts";
import { MOCKING } from "../lib/http.ts";
import { LoginDoodle } from "../components/LoginDoodle.tsx";
import { Button } from "../components/ui/Button.tsx";
import { TextField } from "../components/ui/Field.tsx";
import { Icon } from "../components/ui/Icon.tsx";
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

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export default function Login() {
  const login = useLogin();
  const navigate = useNavigate();
  const { error } = useSearch({ from: "/login" });
  const ready = useQuery({ queryKey: ["google-ready"], queryFn: googleReady, staleTime: Infinity });
  const google = useMutation({ mutationFn: startGoogle });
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
      <section className="login-art sticky top-0 hidden h-svh min-h-[40rem] flex-col justify-between overflow-hidden p-14 lg:flex">
        <span className="login-leaf -right-[22%] -bottom-[14%] w-[62%] bg-plum/12" aria-hidden="true" />
        <span className="login-leaf -right-[28%] -bottom-[24%] w-[62%] bg-coral/25" style={{ animationDelay: "150ms" }} aria-hidden="true" />
        <LoginDoodle className="login-doodle absolute right-6 bottom-6 w-36 xl:right-10 xl:bottom-10 xl:w-72" />
        <p className="relative flex text-navy items-center gap-2.5">
          <span className="block size-7 -rotate-[20deg] rounded-[50%_0_50%_0] bg-[linear-gradient(135deg,#5e2a84,#e0856a_60%,#e4a85c)]" aria-hidden="true" />
          <span className="leading-none">
            <span className="block text-[0.625rem] font-semibold tracking-[0.14em] uppercase opacity-75">Viora</span>
            <span className="block font-bold">Memories in Prints</span>
          </span>
        </p>
        <div className="relative">
          <p className="mb-4 flex items-center gap-2.5 text-xs text-navy font-semibold tracking-[0.12em] uppercase">
            <span className="h-[3px] w-6 rounded-sm bg-blue" aria-hidden="true" />
            Client &amp; studio portal
          </p>
          <h1 className="max-w-[16ch] text-[2.75rem] leading-tight font-bold text-navy">Briefs, Proofs and Approvals — in One Place.</h1>
          <ul className="mt-8 grid gap-3 text-charcoal">
            {["Submit requests and files", "Review proofs and leave pinned comments", "Approve and download final artwork"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Icon name="check" className="size-4" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-charcoal">© Viora Memories In Prints Pvt Ltd</p>
      </section>

      <section className="grid place-items-center bg-offwhite p-6">
        <div className="w-full max-w-sm rounded-md border border-rule bg-white p-8 shadow-1">
          <h2 className="text-2xl font-bold text-navy">Sign In</h2>
          <p className="mt-1 mb-6 text-small text-muted">Use the email your Viora contact invited.</p>
          <FormError error={google.error ?? (error ? new Error(googleError(error)) : null)} />
          {ready.data && (
            <>
              <Button variant="secondary" className="mt-4 w-full" onClick={() => google.mutate()} loading={google.isPending || google.isSuccess}>
                <GoogleMark />
                Sign in with Google
              </Button>
              <p className="my-5 flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-rule after:h-px after:flex-1 after:bg-rule">or</p>
            </>
          )}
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
