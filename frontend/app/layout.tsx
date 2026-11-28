import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IndicAcademic AI — Intelligent Academic Companion",
  description:
    "Study smarter with syllabus-aligned AI assistance for Indian university curricula, academic documents, exam preparation, and quizzes.",
  openGraph: {
    title: "IndicAcademic AI — Intelligent Academic Companion",
    description:
      "Study smarter with syllabus-aligned AI assistance for Indian university curricula, academic documents, exam preparation, and quizzes.",
    type: "website",
    locale: "en_IN",
    siteName: "IndicAcademic AI",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
