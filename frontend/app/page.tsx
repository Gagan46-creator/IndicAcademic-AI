import Link from "next/link";

const features = [
  { icon: "📚", title: "Source Library", text: "Upload your study material without manually filing subjects or modules.", soon: false },
  { icon: "🤖", title: "AI Question Answering", text: "Ask questions from your academic materials and receive relevant explanations.", soon: false },
  { icon: "📝", title: "Exam-Oriented Answers", text: "Generate structured answers according to 2-mark, 5-mark, and 10-mark requirements.", soon: false },
  { icon: "📄", title: "Academic Document Support", text: "Upload PDFs, notes, and textbooks for academic assistance.", soon: false },
  { icon: "🧠", title: "Smart Quizzes", text: "Practice your subjects using automatically generated quizzes and concept-check questions.", soon: true },
  { icon: "📊", title: "Learning Progress", text: "Track your quiz performance and academic learning progress in one place.", soon: true },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-black text-white">
      <nav className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <h1 className="text-base font-semibold tracking-tight">
              IndicAcademic<span className="text-blue-500">.ai</span>
            </h1>
            <p className="text-xs text-white/45">Source-grounded study support</p>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/sign-in"
              className="rounded-md px-3 py-2 text-sm text-white/65 transition hover:text-white"
            >
              Login
            </Link>
            <Link
              href="/sign-up"
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium transition hover:bg-blue-500"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-6 inline-block border-l-2 border-blue-500 pl-3 text-xs font-medium uppercase tracking-[0.2em] text-blue-500">
            A study workspace for your material
          </div>
          <h2 className="text-5xl font-semibold leading-tight tracking-tight md:text-6xl">
            Understand more from every
            <span className="block text-blue-500">source you trust.</span>
          </h2>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-white/55">
            Study smarter with syllabus-aligned AI assistance designed
            specifically for Indian university curricula.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link
              href="/sign-up"
              className="rounded-md bg-blue-600 px-6 py-3 text-sm font-medium transition hover:bg-blue-500"
            >
              Start Learning
            </Link>
            <a
              href="#features"
              className="rounded-md border border-white/15 px-6 py-3 text-sm font-medium text-white/75 transition hover:border-white/35 hover:text-white"
            >
              Explore Features
            </a>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-6 pb-24">
        <div className="mb-12 text-center">
          <h3 className="text-3xl font-semibold tracking-tight">One focused study space</h3>
          <p className="mt-3 text-white/55">Sources, grounded chat, and study tools in one place.</p>
        </div>
        <div className="grid gap-px overflow-hidden border border-white/10 bg-white/10 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="bg-black p-7">
              <div className="hidden">{f.icon}</div>
              <h4 className="text-xl font-semibold">{f.title}</h4>
              <p className="mt-3 leading-7 text-white/55">{f.text}</p>
              {f.soon && (
                <span className="mt-4 inline-block rounded-full border border-white/15 px-3 py-1 text-xs text-white/50">
                  Coming soon
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-white/10">
        <div className="mx-auto max-w-4xl px-6 py-20 text-center">
          <h3 className="text-3xl font-semibold tracking-tight">Ready to study from your sources?</h3>
          <p className="mx-auto mt-4 max-w-2xl text-white/55">
            Upload your academic materials and let IndicAcademic AI become
            your intelligent study companion.
          </p>
          <Link
            href="/sign-up"
            className="mt-8 inline-block rounded-md bg-blue-600 px-6 py-3 text-sm font-medium transition hover:bg-blue-500"
          >
            Get Started
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/10 px-6 py-6 text-center">
        <p className="text-sm text-white/40">
          © 2026 IndicAcademic AI. Intelligent Academic Companion for Indian Curricula.
        </p>
      </footer>
    </main>
  );
}
