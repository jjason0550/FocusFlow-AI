import re
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from sentence_transformers import SentenceTransformer

from generate_local import (
    MODEL_NAME,
    BASE_DIR,
    load_course_data,
    retrieve_evidence,
    generate_answer,
)


app = FastAPI(
    title="FocusFlow AI API",
    description="FocusFlow AI 課程專屬問答服務",
    version="1.1.0",
)

# 每門課程獨立的資料夾
COURSES_DIR = BASE_DIR / "output" / "courses"

# AI 模型只需要載入一次
model = None
model_lock = Lock()

# 各課程的向量資料快取
course_cache = {}
course_cache_lock = Lock()


class AskRequest(BaseModel):
    course_id: str = Field(..., min_length=24, max_length=24)
    question: str = Field(..., min_length=1, max_length=500)
    top_k: int = Field(default=3, ge=1, le=10)


def initialize_model():
    global model

    if model is None:
        with model_lock:
            if model is None:
                model = SentenceTransformer(
                    MODEL_NAME,
                    device="cpu"
                )

    return model


def get_course_directory(course_id):
    # MongoDB ObjectId 必須是 24 位十六進位字元
    if not re.fullmatch(r"[0-9a-fA-F]{24}", course_id):
        raise HTTPException(
            status_code=400,
            detail="課程 ID 格式錯誤"
        )

    course_dir = (
        COURSES_DIR / course_id.lower()
    ).resolve()

    root_dir = COURSES_DIR.resolve()

    # 防止透過路徑操作讀取課程資料夾以外的檔案
    if course_dir.parent != root_dir:
        raise HTTPException(
            status_code=400,
            detail="不允許存取此資料夾"
        )

    return course_dir


def load_course_chunks(course_id):
    course_dir = get_course_directory(course_id)

    if not course_dir.is_dir():
        raise HTTPException(
            status_code=404,
            detail="這門課程目前沒有 AI 知識庫"
        )

    # 只讀取該課程資料夾內的 Embedding 檔案
    course_files = sorted(
        course_dir.glob("*_embeddings_local.json")
    )

    if not course_files:
        raise HTTPException(
            status_code=404,
            detail="這門課程尚未建立 Embedding 資料"
        )

    # 記錄檔案大小和修改時間，資料更新後自動重新載入
    signature = tuple(
        (
            file.name,
            file.stat().st_mtime_ns,
            file.stat().st_size
        )
        for file in course_files
    )

    with course_cache_lock:
        cached = course_cache.get(course_id)

        if cached and cached["signature"] == signature:
            return cached["chunks"]

        all_chunks = []

        for file_path in course_files:
            resolved_file = file_path.resolve()

            if resolved_file.parent != course_dir:
                raise HTTPException(
                    status_code=400,
                    detail="課程資料檔案位置不合法"
                )

            _, chunks = load_course_data(resolved_file)

            all_chunks.extend(chunks)

        if not all_chunks:
            raise HTTPException(
                status_code=404,
                detail="課程知識庫沒有可使用的資料"
            )

        course_cache[course_id] = {
            "signature": signature,
            "chunks": all_chunks
        }

        return all_chunks


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "FocusFlow AI API"
    }


@app.post("/api/ask")
def ask_question(request: AskRequest):
    try:
        # 取得指定課程自己的知識庫
        chunks = load_course_chunks(request.course_id)

        # 載入 AI 模型
        current_model = initialize_model()

        # 只從這門課程的資料中搜尋證據
        evidence = retrieve_evidence(
            request.question,
            chunks,
            current_model,
            top_k=request.top_k
        )

        answer = generate_answer(
            request.question,
            evidence
        )

        sources = [
            {
                "source_type": item.get("source_type", "caption"),
                "video_id": item.get("video_id"),
                "video_title": item.get("video_title", ""),
                "note_chunk_index": item.get("note_chunk_index"),
                "start": item.get("start"),
                "end": item.get("end"),
                "similarity": round(
                    float(item["similarity"]),
                    4
                ),
                "text": item["text"]
            }
            for item in evidence
        ]
        return {
            "success": True,
            "course_id": request.course_id,
            "question": request.question,
            "answer": answer,
            "sources": sources
        }

    except HTTPException:
        raise

    except Exception as error:
        print("AI 問答錯誤：", error)

        raise HTTPException(
            status_code=500,
            detail="AI 問答服務發生錯誤"
        )