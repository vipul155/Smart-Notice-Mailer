from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from app.schemas import NoticeSummaryRequest, NoticeSummaryResponse
from app.summarizer import summarize_notice

load_dotenv()

app = FastAPI(
    title="Smart Notice AI Service",
    description="Extracts text from notice attachments and generates AI summaries.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"ok": True, "service": "smart-notice-ai-service"}


@app.post("/summarize-notice", response_model=NoticeSummaryResponse)
def summarize(payload: NoticeSummaryRequest):
    return summarize_notice(payload)
