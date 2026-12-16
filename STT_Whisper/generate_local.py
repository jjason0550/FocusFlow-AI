
import argparse
import json
import requests
import numpy as np

from pathlib import Path
from sentence_transformers import SentenceTransformer


# ==============================
# 基本設定
# ==============================

MODEL_NAME = "BAAI/bge-m3"
OLLAMA_MODEL = "qwen3:4b-instruct"
OLLAMA_URL = "http://localhost:11434/api/chat"
OLLAMA_TAGS_URL = "http://localhost:11434/api/tags"

MIN_SIMILARITY = 0.45
BASE_DIR = Path(__file__).resolve().parent


# ==============================
# 載入課程向量資料
# ==============================

def load_course_data(file_path):
    file_path = Path(file_path)

    if not file_path.exists():
        raise FileNotFoundError(
            f"找不到課程向量檔案：{file_path}"
        )

    with open(file_path, "r", encoding="utf-8") as file:
        data = json.load(file)

    if data.get("model") != MODEL_NAME:
        raise ValueError("Embedding 模型不一致。")

    if data.get("dimensions") != 1024:
        raise ValueError("向量維度必須是 1024。")

    chunks = data.get("chunks", [])

    if not chunks:
        raise ValueError("課程沒有可用的文字切片。")

    for chunk in chunks:
        vector = chunk.get("embedding")
        text = chunk.get("text")

        if not isinstance(vector, list) or len(vector) != 1024:
            raise ValueError("發現格式錯誤的向量資料。")

        if not isinstance(text, str) or not text.strip():
            raise ValueError("發現空白課程內容。")

    return data, chunks


# ==============================
# BGE-M3 語意檢索
# ==============================

def retrieve_evidence(question, chunks, model, top_k=3):

    query_vector = model.encode(
        [question],
        normalize_embeddings=True,
        convert_to_numpy=True
    )[0]

    stored_vectors = np.asarray(
        [chunk["embedding"] for chunk in chunks],
        dtype=np.float32
    )

    if not np.isfinite(stored_vectors).all():
        raise ValueError("課程向量包含無效數值。")

    similarities = stored_vectors @ query_vector

    ranked_indices = np.argsort(similarities)[::-1][:top_k]

    evidence = []

    for index in ranked_indices:
        chunk = chunks[int(index)]
        similarity = float(similarities[index])

        if similarity < MIN_SIMILARITY:
            continue

        source_type = chunk.get("source_type", "caption")

        evidence.append({
            "similarity": similarity,
            "source_type": source_type,
            "video_id": (
                chunk.get("video_id") or
                chunk.get("videoId")
            ),
            "video_title": chunk.get("video_title", ""),
            "note_chunk_index": chunk.get("note_chunk_index"),
            "start": chunk.get("start"),
            "end": chunk.get("end"),
            "text": chunk["text"]
        })

    return evidence


# ==============================
# 建立 AI 閱讀的上下文
# ==============================

def build_evidence_context(evidence):

    context_parts = []

    for index, item in enumerate(evidence, start=1):

        if item.get("source_type") == "note":

            context_parts.append(
                f"""
資料 {index}
資料來源：影片學習筆記
影片名稱：{item.get('video_title') or '未提供影片名稱'}
筆記片段：{item.get('note_chunk_index') or '未提供'}
筆記內容：
{item['text']}
"""
            )

        else:

            start = item.get("start")
            end = item.get("end")

            if start is None or end is None:
                time_text = "未提供時間位置"
            else:
                time_text = f"{start} - {end} 秒"

            context_parts.append(
                f"""
資料 {index}
資料來源：影片字幕
影片名稱：{item.get('video_title') or '未提供影片名稱'}
影片時間：{time_text}
字幕內容：
{item['text']}
"""
            )

    return "\n".join(context_parts)


# ==============================
# Qwen3 生成回答
# ==============================

def generate_answer(question, evidence):

    if not evidence:
        return (
            "目前在這門課程的影片字幕及學習筆記中，"
            "找不到足夠相關的內容，"
            "因此無法根據課程資料回答這個問題。"
        )

    context = build_evidence_context(evidence)

    system_prompt = """
你是 FocusFlow AI，一套協助學生複習課程影片的 AI 學習助理。

請嚴格遵守以下規則：

1. 全程使用繁體中文。
2. 只能使用提供的課程字幕及學習筆記回答。
3. 不可以使用外部知識補充答案。
4. 不可以編造課程沒有提到的內容。
5. 如果資料沒有明確回答問題，請直接表示：
   「目前課程資料沒有提供足夠資訊，無法回答這個問題。」
6. 可以整理、歸納字幕和筆記內容，但不能改變原意。
7. 不要將推測描述成課程事實。
8. 回答簡潔、清楚，適合學生閱讀。
9. 如果多筆資料描述相同概念，可以整合說明。
10. 不要輸出分析過程、推理過程、思考紀錄或自我檢查。
11. 只輸出最後答案，不要重複學生問題。
"""

    user_prompt = f"""
以下是從這門課程檢索到的資料：

{context}

學生問題：
{question}

請判斷資料是否足以回答問題。

如果足夠，請根據提供的資料回答。
如果不足，請明確表示無法回答。

只輸出最終答案。
"""

    payload = {
        "model": OLLAMA_MODEL,
        "messages": [
            {
                "role": "system",
                "content": system_prompt
            },
            {
                "role": "user",
                "content": user_prompt
            }
        ],
        "stream": False,
        "think": False,
        "options": {
            "temperature": 0.1
        }
    }

    print("\nAI 正在整理答案，請稍候...\n")

    response = requests.post(
        OLLAMA_URL,
        json=payload,
        timeout=(10, 600)
    )

    response.raise_for_status()

    result = response.json()

    answer = result.get(
        "message", {}
    ).get("content", "").strip()

    if not answer:
        return "AI 暫時無法產生答案，請稍後再試。"

    return answer


# ==============================
# 顯示檢索來源
# ==============================

def display_sources(evidence):

    if not evidence:
        return

    print("\n========== 課程知識來源 ==========")

    for index, source in enumerate(evidence, start=1):

        print(f"\n來源 {index}")

        if source.get("source_type") == "note":

            print("類型：影片學習筆記")

            print(
                "影片名稱：",
                source.get("video_title") or "未提供"
            )

            print(
                "筆記片段：",
                source.get("note_chunk_index") or "未提供"
            )

        else:

            print("類型：影片字幕")

            print(
                f"影片時間：{source.get('start')} "
                f"- {source.get('end')} 秒"
            )

            if source.get("video_title"):
                print("影片名稱：", source["video_title"])

        print(f"相似度：{source['similarity']:.4f}")


# ==============================
# 主程式
# ==============================

def main():

    parser = argparse.ArgumentParser(
        description="FocusFlow AI 本機生成式 RAG"
    )

    parser.add_argument(
        "file",
        help="課程 Embedding JSON 檔案"
    )

    parser.add_argument(
        "--top-k",
        type=int,
        default=3,
        help="檢索前幾個相關片段"
    )

    args = parser.parse_args()

    if args.top_k < 1:
        raise ValueError("top-k 必須大於 0。")

    course_data, chunks = load_course_data(args.file)

    print("=" * 45)
    print("FocusFlow AI 生成式 RAG")
    print("=" * 45)

    print(f"課程：{course_data.get('filename')}")
    print(f"可搜尋切片：{len(chunks)}")

    print("\n正在載入 BGE-M3...")

    embedding_model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    print("BGE-M3 載入成功！")

    print("\n正在確認 Ollama...")

    try:
        response = requests.get(
            OLLAMA_TAGS_URL,
            timeout=5
        )
        response.raise_for_status()

        models = response.json().get("models", [])

        available_models = [
            item.get("name", "") for item in models
        ]

        if not any(
            name == OLLAMA_MODEL
            or name.startswith(OLLAMA_MODEL + ":")
            for name in available_models
        ):
            raise RuntimeError(
                f"找不到模型 {OLLAMA_MODEL}，請先下載模型。"
            )

    except requests.RequestException as error:
        raise RuntimeError(
            "無法連接 Ollama，請確認 Ollama 正在執行。"
        ) from error

    print("Ollama 與 Qwen3 模型確認成功！")

    while True:

        question = input(
            "\n請輸入課程問題（輸入 exit 離開）："
        ).strip()

        if question.lower() == "exit":
            print("已結束 FocusFlow AI 測試。")
            break

        if not question:
            print("問題不能為空。")
            continue

        print("\n正在搜尋課程資料...")

        evidence = retrieve_evidence(
            question,
            chunks,
            embedding_model,
            args.top_k
        )

        print(f"找到相關課程片段：{len(evidence)} 段")

        answer = generate_answer(
            question,
            evidence
        )

        print("\n" + "=" * 45)
        print("FocusFlow AI 回答")
        print("=" * 45)

        print(answer)

        display_sources(evidence)

        print("\n" + "=" * 45)


if __name__ == "__main__":

    try:
        main()

    except Exception as error:
        print(f"\n執行失敗：{error}")
        raise
