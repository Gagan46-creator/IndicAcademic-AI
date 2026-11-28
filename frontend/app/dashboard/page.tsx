"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_URL, api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type User = { id: number; name: string; email: string };
type Doc = { id: number; filename: string; subject: string; module: string };
type StudyTask = "answer" | "questions" | "quiz" | "flashcards";
type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: string[];
  pending?: boolean;
};

export default function DashboardPage() {
  const router = useRouter();
  const [token] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem("token") ?? ""
  );
  const [user, setUser] = useState<User | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [uploadMsg, setUploadMsg] = useState("");
  const [uploading, setUploading] = useState(false);
  const [docId, setDocId] = useState("");
  const [question, setQuestion] = useState("");
  const [marks, setMarks] = useState(5);
  const [task, setTask] = useState<StudyTask>("answer");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");

  const signOut = useCallback(() => {
    localStorage.removeItem("token");
    router.replace("/sign-in");
  }, [router]);

  const loadDocs = useCallback(
    async (t: string) => {
      try {
        const list = await api<Doc[]>("/documents", {}, t);
        setDocs(list);
      } catch {
        signOut();
      }
    },
    [signOut]
  );

  useEffect(() => {
    if (!token) {
      router.replace("/sign-in");
      return;
    }
    api<User>("/auth/me", {}, token).then(setUser).catch(signOut);
    api<Doc[]>("/documents", {}, token)
      .then((list) => {
        setDocs(list);
      })
      .catch(signOut);
  }, [router, signOut, loadDocs, token]);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (!files.length) {
      setUploadMsg("Choose one or more sources first");
      return;
    }
    setUploading(true);
    setUploadMsg("");
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    try {
      const res = await fetch(`${API_URL}/documents`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Upload failed");
      }
      const failed = data.errors?.length ? ` ${data.errors.length} could not be read.` : "";
      setUploadMsg(`Added ${data.uploaded?.length ?? 0} source(s).${failed}`);
      setFiles([]);
      formEl.reset();
      await loadDocs(token);
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: number) {
    try {
      await api(`/documents/${id}`, { method: "DELETE" }, token);
      if (String(id) === docId) setDocId("");
      await loadDocs(token);
    } catch {
      setUploadMsg("Could not delete that document");
    }
  }

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const prompt = question.trim();
    if (!prompt || asking) return;

    setAskError("");
    const userMessageId = `user-${Date.now()}`;
    const assistantMessageId = `assistant-${Date.now()}`;
    const request = docId
      ? { document_id: Number(docId), question: prompt, marks, task }
      : { question: prompt, marks, task };
    setMessages((current) => [
      ...current,
      { id: userMessageId, role: "user", content: prompt },
      { id: assistantMessageId, role: "assistant", content: "", pending: true },
    ]);
    setQuestion("");
    setAsking(true);
    try {
      const res = await fetch(`${API_URL}/ask/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(request),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not start the answer");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const event of events) {
          const name = event.match(/^event: (.+)$/m)?.[1];
          const data = event.match(/^data: (.+)$/m)?.[1];
          if (!name || !data) continue;
          const payload = JSON.parse(data) as string | { sources?: string[] };
          if (name === "token" && typeof payload === "string") {
            setMessages((current) => current.map((message) =>
              message.id === assistantMessageId
                ? { ...message, content: message.content + payload }
                : message
            ));
          }
          if (name === "done" && typeof payload !== "string") {
            setMessages((current) => current.map((message) =>
              message.id === assistantMessageId
                ? { ...message, sources: payload.sources ?? [], pending: false }
                : message
            ));
          }
          if (name === "error" && typeof payload === "string") throw new Error(payload);
        }
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : "Request failed";
      setAskError(error);
      setMessages((current) => current.map((message) =>
        message.id === assistantMessageId
          ? { ...message, content: error, pending: false }
          : message
      ));
    } finally {
      setMessages((current) => current.map((message) =>
        message.id === assistantMessageId ? { ...message, pending: false } : message
      ));
      setAsking(false);
    }
  }

  function chooseTask(nextTask: StudyTask) {
    const prompts: Record<Exclude<StudyTask, "answer">, string> = {
      questions: "Generate practice questions from these sources.",
      quiz: "Create a quiz from these sources.",
      flashcards: "Create flashcards from these sources.",
    };
    setTask(nextTask);
    setQuestion(nextTask === "answer" ? "" : prompts[nextTask]);
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black text-white/60">
        Loading...
      </main>
    );
  }

  return (
    <main className="h-screen overflow-hidden bg-black text-white">
      <header className="flex h-14 items-center justify-between border-b border-white/10 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold tracking-tight">IndicAcademic<span className="text-blue-500">.ai</span></h1>
          <span className="hidden h-4 border-l border-white/15 sm:block" />
          <span className="hidden text-sm text-white/50 sm:block">{docs.length ? `${docs.length} sources` : "New study space"}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-white/45 md:inline">{user.email}</span>
          <Button onClick={signOut} variant="ghost" className="h-8 px-2 text-xs">Logout</Button>
        </div>
      </header>

      <div className="grid h-[calc(100dvh-3.5rem)] min-h-0 overflow-hidden lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="flex h-full min-h-0 flex-col overflow-hidden border-r border-white/10 bg-white/[0.02]">
          <div className="shrink-0 border-b border-white/10 p-4">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">Sources</p>
                <p className="mt-1 text-xs text-white/45">Your private study library</p>
              </div>
              <span className="rounded-full border border-white/15 px-2 py-0.5 text-xs text-white/55">{docs.length}</span>
            </div>
            <form onSubmit={upload}>
              <Input
                type="file"
                multiple
                accept=".pdf,.pptx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown"
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                className="h-auto cursor-pointer text-xs text-white/60 file:rounded file:bg-white file:text-black file:hover:bg-blue-500 file:hover:text-white"
              />
              <Button type="submit" disabled={uploading || !files.length} className="mt-3 w-full">
                {uploading ? "Reading sources..." : files.length ? `Add ${files.length} source${files.length === 1 ? "" : "s"}` : "Add sources"}
              </Button>
              {uploadMsg && <p className="mt-3 border-l-2 border-blue-500 pl-2 text-xs leading-5 text-white/65">{uploadMsg}</p>}
            </form>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {docs.length === 0 ? (
              <div className="px-3 py-8 text-center text-sm text-white/45">Add course material to begin.</div>
            ) : (
              <ul className="space-y-1">
                {docs.map((d) => (
                  <li key={d.id} className={`group flex items-start gap-2 rounded-md px-3 py-3 transition ${String(d.id) === docId ? "bg-blue-500/15" : "hover:bg-white/[0.05]"}`}>
                    <button type="button" onClick={() => setDocId(String(d.id))} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-sm text-white/90">{d.filename}</p>
                      <p className="mt-1 truncate text-xs text-white/45">{d.subject} · {d.module}</p>
                    </button>
                    <Button type="button" onClick={() => remove(d.id)} variant="ghost" className="h-6 w-6 shrink-0 p-0 text-white/35 opacity-0 group-hover:opacity-100" aria-label={`Delete ${d.filename}`}>×</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="shrink-0 border-t border-white/10 p-3">
            <button type="button" onClick={() => setDocId("")} className={`w-full rounded-md px-3 py-2 text-left text-xs transition ${!docId ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/[0.05] hover:text-white"}`}>
              Search all sources
            </button>
          </div>
        </aside>

        <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-8">
            <div>
              <p className="text-sm font-semibold">Chat</p>
              <p className="mt-1 text-xs text-white/45">{docId ? "Answering from one selected source" : "Answering across all selected sources"}</p>
            </div>
            <div className="flex items-center gap-1">
              {(["questions", "quiz", "flashcards"] as const).map((action) => (
                <Button key={action} type="button" variant={task === action ? "default" : "outline"} onClick={() => chooseTask(action)} className="h-8 px-2.5 text-xs">
                  {action === "questions" ? "Questions" : action === "quiz" ? "Quiz" : "Flashcards"}
                </Button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-8">
            <div className="mx-auto max-w-3xl">
              {messages.length === 0 ? (
                <div className="pt-10 text-center sm:pt-20">
                  <p className="text-2xl font-semibold tracking-tight">What would you like to understand?</p>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/50">Ask about your sources, request an exam-style explanation, or explore connections across your material.</p>
                  <div className="mx-auto mt-7 flex max-w-xl flex-wrap justify-center gap-2">
                    {["Summarize the key ideas", "Explain this simply", "Make a 5-mark answer", "What should I revise first?"].map((prompt) => (
                      <Button key={prompt} type="button" variant="outline" onClick={() => { setTask("answer"); setQuestion(prompt); }} className="h-9 text-xs text-white/70">{prompt}</Button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-7 pb-4">
                  {messages.map((message) => message.role === "user" ? (
                    <div key={message.id} className="ml-auto max-w-xl rounded-2xl rounded-tr-sm bg-blue-600 px-4 py-3 text-sm leading-6 text-white">
                      {message.content}
                    </div>
                  ) : (
                    <article key={message.id}>
                      <p className="text-xs font-medium uppercase tracking-[0.18em] text-blue-500">IndicAcademic</p>
                      <p className="mt-3 whitespace-pre-line text-[15px] leading-7 text-white/85">
                        {message.content || (message.pending ? "Thinking..." : "No response received.")}
                      </p>
                      {message.sources?.length ? <div className="mt-5 border-t border-white/10 pt-4"><p className="text-xs text-white/45">Grounded in {message.sources.join(", ")}</p></div> : null}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 border-t border-white/10 bg-black px-5 py-4 sm:px-8">
            <form onSubmit={ask} className="mx-auto max-w-3xl">
              <div className="rounded-xl border border-white/15 bg-white/[0.03] p-2 transition focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
                <Textarea
                  required
                  minLength={1}
                  rows={2}
                  value={question}
                  onChange={(e) => { setTask("answer"); setQuestion(e.target.value); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (!asking && question.trim().length) {
                        e.currentTarget.form?.requestSubmit();
                      }
                    }
                  }}
                  placeholder={docs.length ? "Ask about your sources..." : "Say hello, or add a source to study"}
                  disabled={asking}
                  className="min-h-0 resize-none border-0 bg-transparent p-2 focus:ring-0"
                />
                <div className="flex items-center justify-between gap-3 px-2 pb-1">
                  <div className="flex gap-1">
                    {[2, 5, 10].map((m) => <Button key={m} type="button" variant={marks === m ? "default" : "ghost"} onClick={() => setMarks(m)} className="h-7 px-2 text-xs">{m} marks</Button>)}
                  </div>
                  <Button type="submit" disabled={asking || !question.trim()} className="h-8 px-3 text-xs">{asking ? "Thinking..." : "Send"}</Button>
                </div>
              </div>
              {askError && <p className="mt-2 text-xs text-white/60">{askError}</p>}
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
