import os
import re
import datetime
import zipfile
import json
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree
from typing import AsyncIterator, Literal
import httpx
import bcrypt
import jwt
import pymupdf as fitz
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import create_engine, Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.orm import sessionmaker, declarative_base, Session

# ---------- Configuration (environment variables) ----------
# Local development reads backend/.env; deployed environments continue to use real environment variables.
load_dotenv(Path(__file__).with_name(".env"))
SECRET = os.getenv("SECRET_KEY")
if not SECRET:
    raise RuntimeError("Set the SECRET_KEY environment variable before starting")

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./app.db")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")

def now():
    return datetime.datetime.now(datetime.timezone.utc)

# ---------- Database ----------
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=now)

class Document(Base):
    __tablename__ = "documents"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    filename = Column(String, nullable=False)
    subject = Column(String, nullable=False)
    module = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    uploaded_at = Column(DateTime, default=now)

class ChatHistory(Base):
    __tablename__ = "chat_history"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    document_id = Column(Integer, ForeignKey("documents.id"), nullable=False)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    marks = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=now)

Base.metadata.create_all(engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ---------- Validation schemas ----------
class SignupIn(BaseModel):
    name: str = Field(min_length=2)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)

class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=72)

class AskIn(BaseModel):
    document_id: int | None = None
    document_ids: list[int] | None = None
    question: str = Field(min_length=1)
    marks: int
    task: Literal["answer", "questions", "quiz", "flashcards"] = "answer"

# ---------- Auth helpers ----------
def make_token(user_id: int) -> str:
    exp = now() + datetime.timedelta(hours=12)
    return jwt.encode({"sub": str(user_id), "exp": exp}, SECRET, algorithm="HS256")

bearer = HTTPBearer()

def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer),
                 db: Session = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(cred.credentials, SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = db.get(User, int(payload["sub"]))
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# ---------- App ----------
app = FastAPI(title="IndicAcademic AI API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok"}

# ---------- Auth endpoints ----------
@app.post("/auth/signup", status_code=201)
def signup(data: SignupIn, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    hashed = bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode()
    user = User(name=data.name, email=data.email, password_hash=hashed)
    db.add(user)
    db.commit()
    return {"message": "Account created"}

@app.post("/auth/login")
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email).first()
    if not user or not bcrypt.checkpw(data.password.encode(), user.password_hash.encode()):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {"access_token": make_token(user.id), "token_type": "bearer"}

@app.get("/auth/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.name, "email": user.email}

# ---------- Documents (CRUD) ----------
def find_doc(db: Session, doc_id: int, user: User) -> Document:
    doc = db.query(Document).filter(Document.id == doc_id,
                                    Document.user_id == user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc

def infer_labels(filename: str, text: str) -> tuple[str, str]:
    """Best-effort automatic labels until LLM classification is configured."""
    stem = Path(filename).stem.replace("_", " ").replace("-", " ").strip()
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    meaningful = [line for line in lines if len(line) >= 4 and not re.fullmatch(r"[\d\W_]+", line)]
    title = meaningful[0] if meaningful else stem
    title = title[:100]
    subject = stem.title() if stem else title
    module = title if title.lower() != subject.lower() else "Uploaded material"
    return subject[:100], module[:150]

def extract_text(filename: str, data: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        pdf = fitz.open(stream=data, filetype="pdf")
        return "\n".join(page.get_text() for page in pdf)
    if suffix in {".txt", ".md"}:
        return data.decode("utf-8-sig", errors="replace")
    if suffix == ".pptx":
        with zipfile.ZipFile(BytesIO(data)) as presentation:
            slide_files = sorted(name for name in presentation.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", name))
            chunks = []
            for slide in slide_files:
                root = ElementTree.fromstring(presentation.read(slide))
                words = [node.text for node in root.iter() if node.tag.endswith("}t") and node.text]
                if words:
                    chunks.append(" ".join(words))
            return "\n".join(chunks)
    raise HTTPException(status_code=400, detail="Supported formats: PDF, PPTX, TXT, and Markdown")

@app.post("/documents", status_code=201)
async def upload_documents(
    files: list[UploadFile] = File(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if not files:
        raise HTTPException(status_code=400, detail="Choose at least one file")
    uploaded, errors = [], []
    for file in files:
        try:
            data = await file.read()
            if len(data) > 10 * 1024 * 1024:
                raise ValueError("File too large (max 10 MB)")
            text = extract_text(file.filename or "untitled", data).replace("\x00", "")
            if not text.strip():
                raise ValueError("No readable text found (scanned PDFs need OCR)")
            subject, module = infer_labels(file.filename or "untitled", text)
            doc = Document(user_id=user.id, filename=file.filename or "untitled", subject=subject, module=module, content=text)
            db.add(doc)
            db.flush()
            uploaded.append({"id": doc.id, "filename": doc.filename, "subject": subject, "module": module})
        except HTTPException as exc:
            errors.append({"filename": file.filename, "error": exc.detail})
        except Exception as exc:
            errors.append({"filename": file.filename, "error": str(exc) or "Could not read this file"})
    if uploaded:
        db.commit()
    else:
        db.rollback()
        raise HTTPException(status_code=400, detail=errors)
    return {"uploaded": uploaded, "errors": errors}

@app.get("/documents")
def list_documents(user: User = Depends(current_user), db: Session = Depends(get_db)):
    docs = db.query(Document).filter(Document.user_id == user.id).all()
    return [{"id": d.id, "filename": d.filename, "subject": d.subject,
             "module": d.module, "uploaded_at": d.uploaded_at} for d in docs]

@app.get("/documents/{doc_id}")
def get_document(doc_id: int, user: User = Depends(current_user),
                 db: Session = Depends(get_db)):
    doc = find_doc(db, doc_id, user)
    return {"id": doc.id, "filename": doc.filename, "subject": doc.subject,
            "module": doc.module, "uploaded_at": doc.uploaded_at,
            "preview": doc.content[:500]}

@app.delete("/documents/{doc_id}")
def delete_document(doc_id: int, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    doc = find_doc(db, doc_id, user)
    db.query(ChatHistory).filter(ChatHistory.document_id == doc_id).delete()
    db.delete(doc)
    db.commit()
    return {"message": "Deleted"}

# ---------- Exam-style question answering ----------
def tokens(text: str) -> set:
    return set(re.findall(r"[a-z]{3,}", text.lower()))

def split_sentences(text: str) -> list:
    text = re.sub(r"\s+", " ", text)
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.strip()) > 30]

def chunks(text: str, size: int = 1200, overlap: int = 180) -> list[str]:
    clean = re.sub(r"\s+", " ", text).strip()
    if not clean:
        return []
    return [clean[start:start + size] for start in range(0, len(clean), size - overlap)]

def selected_documents(data: AskIn, user: User, db: Session) -> list[Document]:
    selected_ids = data.document_ids or ([data.document_id] if data.document_id else [])
    query = db.query(Document).filter(Document.user_id == user.id)
    if selected_ids:
        query = query.filter(Document.id.in_(selected_ids))
    docs = query.all()
    if not docs:
        raise HTTPException(status_code=404, detail="No study sources found")
    return docs

def retrieve_context(question: str, docs: list[Document], allow_broad_context: bool = False) -> tuple[str, list[str]]:
    query_words = tokens(question)
    candidates = [(doc, chunk) for doc in docs for chunk in chunks(doc.content)]
    ranked = sorted(
        candidates,
        key=lambda item: len(query_words & tokens(item[1])),
        reverse=True,
    )[:8]
    relevant = [(doc, chunk) for doc, chunk in ranked if query_words & tokens(chunk)]
    if not relevant and allow_broad_context:
        relevant = ranked[:4]
    sources = list(dict.fromkeys(doc.filename for doc, _ in relevant))
    context = "\n\n".join(f"[Source: {doc.filename}]\n{chunk}" for doc, chunk in relevant)
    return context[:12000], sources

def study_instruction(task: str, marks: int) -> str:
    instructions = {
        "answer": f"Answer the student's question as a {marks}-mark exam response.",
        "questions": "Create 8 varied practice questions, from recall to application. Do not include answers unless asked.",
        "quiz": "Create a short 5-question quiz with multiple-choice options, then provide a separate answer key.",
        "flashcards": "Create 10 concise flashcards in the format 'Front: ...' and 'Back: ...'.",
    }
    return instructions[task]

async def groq_stream(messages: list[dict]) -> AsyncIterator[str]:
    key = os.getenv("GROQ_API_KEY")
    if not key:
        raise RuntimeError("GROQ_API_KEY is not configured")
    payload = {"model": os.getenv("GROQ_MODEL", "openai/gpt-oss-20b"), "messages": messages, "temperature": 0.2, "max_tokens": 1400, "stream": True}
    async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=15.0)) as client:
        async with client.stream("POST", "https://api.groq.com/openai/v1/chat/completions", headers={"Authorization": f"Bearer {key}"}, json=payload) as response:
            if response.is_error:
                raise RuntimeError(f"Groq returned HTTP {response.status_code}")
            async for line in response.aiter_lines():
                if not line.startswith("data: "):
                    continue
                data = line[6:]
                if data == "[DONE]":
                    return
                delta = json.loads(data).get("choices", [{}])[0].get("delta", {}).get("content")
                if delta:
                    yield delta

async def gemini_stream(system: str, prompt: str) -> AsyncIterator[str]:
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse"
    payload = {"system_instruction": {"parts": [{"text": system}]}, "contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.2, "maxOutputTokens": 1400}}
    async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=15.0)) as client:
        async with client.stream("POST", url, headers={"x-goog-api-key": key}, json=payload) as response:
            if response.is_error:
                raise RuntimeError(f"Gemini returned HTTP {response.status_code}")
            async for line in response.aiter_lines():
                if not line.startswith("data: "):
                    continue
                data = json.loads(line[6:])
                for part in data.get("candidates", [{}])[0].get("content", {}).get("parts", []):
                    if part.get("text"):
                        yield part["text"]

def sse(event: str, data: object) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"

def casual_reply(message: str) -> str | None:
    """Handle lightweight chat without spending an AI request or pretending it came from a source."""
    normalized = re.sub(r"[^a-z\s]", "", message.lower()).strip()
    if re.fullmatch(r"(hi|hello|hey|hii+|heyy+|good morning|good afternoon|good evening)", normalized):
        return "Hello! Add study sources or ask me a question about the material you have uploaded."
    if normalized in {"thanks", "thank you", "thx", "thankyou"}:
        return "You’re welcome. Ask whenever you want to explore your study material."
    if normalized in {"help", "what can you do", "how does this work"}:
        return "Upload PDFs, slides, text, or Markdown, then ask questions or generate practice questions, quizzes, and flashcards from those sources."
    return None

@app.post("/ask")
def ask(data: AskIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if data.marks not in (2, 5, 10):
        raise HTTPException(status_code=400, detail="Marks must be 2, 5 or 10")
    casual = casual_reply(data.question)
    if casual:
        return {"answer": casual, "marks": data.marks, "sources": []}
    selected_ids = data.document_ids or ([data.document_id] if data.document_id else [])
    docs_query = db.query(Document).filter(Document.user_id == user.id)
    if selected_ids:
        docs_query = docs_query.filter(Document.id.in_(selected_ids))
    docs = docs_query.all()
    if not docs:
        raise HTTPException(status_code=404, detail="No study sources found")

    q_words = tokens(data.question)
    source_sentences = [(doc, sentence) for doc in docs for sentence in split_sentences(doc.content)]
    scores = [len(q_words & tokens(sentence)) for _, sentence in source_sentences]
    k = {2: 2, 5: 5, 10: 8}[data.marks]
    best = sorted(range(len(source_sentences)), key=lambda i: scores[i], reverse=True)[:k]
    picked = sorted(i for i in best if scores[i] > 0)
    pts = [(source_sentences[i][0], source_sentences[i][1]) for i in picked]

    if not pts:
        answer = "No source found."
    elif data.marks == 2:
        answer = " ".join(sentence for _, sentence in pts)
    elif data.marks == 10 and len(pts) >= 3:
        body = "\n".join(f"{n}. {sentence}" for n, (_, sentence) in enumerate(pts[1:-1], 1))
        answer = f"Introduction:\n{pts[0][1]}\n\nKey points:\n{body}\n\nConclusion:\n{pts[-1][1]}"
    else:
        answer = "\n".join(f"{n}. {sentence}" for n, (_, sentence) in enumerate(pts, 1))

    db.add(ChatHistory(user_id=user.id, document_id=docs[0].id, question=data.question,
                       answer=answer, marks=data.marks))
    db.commit()
    sources = list(dict.fromkeys(doc.filename for doc, _ in pts))
    return {"answer": answer, "marks": data.marks, "sources": sources}

@app.post("/ask/stream")
async def ask_stream(data: AskIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if data.marks not in (2, 5, 10):
        raise HTTPException(status_code=400, detail="Marks must be 2, 5 or 10")
    casual = casual_reply(data.question)
    if casual:
        async def casual_events() -> AsyncIterator[str]:
            yield sse("token", casual)
            yield sse("done", {"sources": [], "provider": None})
        return StreamingResponse(casual_events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
    docs = selected_documents(data, user, db)
    # Always give the model the best available source excerpts. Keyword retrieval is only
    # a ranking signal; it must not decide the answer before the model sees the sources.
    context, sources = retrieve_context(data.question, docs, allow_broad_context=True)
    if not context:
        async def no_source_events() -> AsyncIterator[str]:
            yield sse("token", "No source found.")
            yield sse("done", {"sources": [], "provider": None})
        return StreamingResponse(no_source_events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    system = (
        "You are IndicAcademic, a strict source-grounded study assistant. Use only the supplied source context. "
        "Never use outside knowledge, assumptions, or facts. If the requested answer is not explicitly supported by the source context, reply with exactly: No source found. "
        "Do not try to be helpful beyond the sources and do not fabricate citations or facts. "
        "Write clear, useful Markdown but keep it concise."
    )
    prompt = f"{study_instruction(data.task, data.marks)}\n\nStudent request: {data.question}\n\nSource context:\n{context}"
    messages = [{"role": "system", "content": system}, {"role": "user", "content": prompt}]

    async def events() -> AsyncIterator[str]:
        answer_parts: list[str] = []
        emitted = False
        provider = "groq" if os.getenv("GROQ_API_KEY") else "gemini"
        try:
            stream = groq_stream(messages) if provider == "groq" else gemini_stream(system, prompt)
            async for token in stream:
                emitted = True
                answer_parts.append(token)
                yield sse("token", token)
        except Exception as exc:
            # A fallback is only safe before a provider emitted text; this avoids duplicate answers and extra Groq calls.
            if emitted or provider == "gemini" or not os.getenv("GEMINI_API_KEY"):
                yield sse("error", f"The AI provider could not complete this response ({exc}). Check its API key, selected model, and quota.")
                return
            try:
                async for token in gemini_stream(system, prompt):
                    answer_parts.append(token)
                    yield sse("token", token)
            except Exception as fallback_exc:
                yield sse("error", f"No configured AI provider could complete this response ({fallback_exc}).")
                return

        answer = "".join(answer_parts).strip()
        if answer:
            db.add(ChatHistory(user_id=user.id, document_id=docs[0].id, question=data.question, answer=answer, marks=data.marks))
            db.commit()
        yield sse("done", {"sources": sources, "provider": provider})

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
