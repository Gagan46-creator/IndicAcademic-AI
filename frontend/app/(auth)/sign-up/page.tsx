"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api("/auth/signup", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      const data = await api<{ access_token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("token", data.access_token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-black text-white lg:grid-cols-[1fr_520px]">
      <section className="hidden flex-col justify-between border-r border-white/10 p-10 lg:flex">
        <Link href="/" className="text-sm font-semibold">IndicAcademic<span className="text-blue-500">.ai</span></Link>
        <div className="max-w-md">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-blue-500">Start a study space</p>
          <h1 className="mt-4 text-5xl font-semibold tracking-tight">Bring your course material to life.</h1>
          <p className="mt-5 text-base leading-7 text-white/55">Upload sources, ask grounded questions, and turn them into practice in one place.</p>
        </div>
        <p className="text-xs text-white/35">Made for focused learning.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <form onSubmit={handleSubmit} className="w-full max-w-sm">
          <Link href="/" className="text-sm font-semibold lg:hidden">IndicAcademic<span className="text-blue-500">.ai</span></Link>
          <p className="mt-12 text-xs font-medium uppercase tracking-[0.18em] text-blue-500 lg:mt-0">Create account</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight">Start studying smarter.</h2>
          <p className="mt-2 text-sm leading-6 text-white/55">Your password must contain at least 8 characters.</p>
          {error && <p className="mt-6 border-l-2 border-blue-500 pl-3 text-sm text-white/75">{error}</p>}
          <label className="mt-8 block text-sm text-white/75">Name</label>
          <Input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="mt-2" autoComplete="name" />
          <label className="mt-5 block text-sm text-white/75">Email</label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2" autoComplete="email" />
          <label className="mt-5 block text-sm text-white/75">Password</label>
          <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2" autoComplete="new-password" />
          <Button type="submit" disabled={loading} className="mt-7 w-full">{loading ? "Creating account..." : "Create account"}</Button>
          <p className="mt-6 text-center text-sm text-white/55">Already registered? <Link href="/sign-in" className="text-blue-500 hover:text-blue-400">Sign in</Link></p>
        </form>
      </section>
    </main>
  );
}
