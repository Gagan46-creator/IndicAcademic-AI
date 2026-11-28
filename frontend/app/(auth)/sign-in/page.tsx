"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api<{ access_token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("token", data.access_token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-black text-white lg:grid-cols-[1fr_520px]">
      <section className="hidden flex-col justify-between border-r border-white/10 p-10 lg:flex">
        <Link href="/" className="text-sm font-semibold">IndicAcademic<span className="text-blue-500">.ai</span></Link>
        <div className="max-w-md">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-blue-500">Your study workspace</p>
          <h1 className="mt-4 text-5xl font-semibold tracking-tight">Learn from the material you trust.</h1>
          <p className="mt-5 text-base leading-7 text-white/55">Keep your sources, questions, quizzes, and flashcards in one focused space.</p>
        </div>
        <p className="text-xs text-white/35">Source-grounded study support.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <form onSubmit={handleSubmit} className="w-full max-w-sm">
          <Link href="/" className="text-sm font-semibold lg:hidden">IndicAcademic<span className="text-blue-500">.ai</span></Link>
          <p className="mt-12 text-xs font-medium uppercase tracking-[0.18em] text-blue-500 lg:mt-0">Welcome back</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight">Sign in to study.</h2>
          <p className="mt-2 text-sm leading-6 text-white/55">Continue where you left off.</p>
          {error && <p className="mt-6 border-l-2 border-blue-500 pl-3 text-sm text-white/75">{error}</p>}
          <label className="mt-8 block text-sm text-white/75">Email</label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2" autoComplete="email" />
          <label className="mt-5 block text-sm text-white/75">Password</label>
          <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2" autoComplete="current-password" />
          <Button type="submit" disabled={loading} className="mt-7 w-full">{loading ? "Signing in..." : "Sign in"}</Button>
          <p className="mt-6 text-center text-sm text-white/55">No account? <Link href="/sign-up" className="text-blue-500 hover:text-blue-400">Create one</Link></p>
        </form>
      </section>
    </main>
  );
}
