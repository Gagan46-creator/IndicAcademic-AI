# IndicAcademic AI — Product Tracker

## Product promise

IndicAcademic is a source-grounded study companion, inspired by NotebookLM. A student creates a study space by dropping in their own material; the system understands the material and helps them learn from it. It should never make a student perform filing work before they can start studying.

## Non-negotiable experience requirements

- Accept multiple sources in one upload: PDF, PowerPoint (`.pptx`), and text (`.txt` / `.md`).
- Do not require a subject, module, course, semester, or other manual metadata during upload.
- Extract text and infer a useful source label/topic automatically from the filename and document text. Let students correct it later, but never block upload on it.
- Treat a collection of uploads as one study library. Students must be able to ask a question across all sources or narrow it to selected sources.
- Keep answers grounded in uploaded content and show the sources used.
- Make the next learning actions first-class: explain, generate practice questions, run a mock test, and create/review flashcards.
- Handle empty, unreadable, and scanned material with clear recovery guidance.

## Current milestone — frictionless source ingestion

- [x] Document the product contract.
- [x] Remove mandatory subject/module fields from the upload experience.
- [x] Support batch upload and source-library question scope.
- [x] Support text-based PDF, PPTX, TXT, and Markdown extraction.
- [x] Infer source labels automatically.
- [ ] Add OCR for image-only/scanned PDFs.
- [ ] Replace lexical retrieval with embeddings + LLM answer synthesis.
- [ ] Return precise source citations (file and page/slide/section).

## Study tools milestone

- [ ] Generate a set of questions from chosen sources, with difficulty and answer keys.
- [ ] Run a timed mock test; collect answers and provide grounded feedback and scoring.
- [ ] Create editable flashcards, review them with spaced repetition, and track mastery.
- [ ] Save conversations and generated study artifacts inside a study library.

## Quality and safety

- [ ] Explain when the answer is not supported by the selected material; do not invent facts.
- [ ] Show processing state and per-file upload/extraction errors.
- [ ] Enforce ownership on every source, conversation, test, and card request.
- [ ] Add automated tests for extraction, scope selection, and grounded-answer behaviour.
