
import argparse
import json
import os
import sys
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai


BASE_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BASE_DIR.parent
OUTPUT_DIR = BASE_DIR / "output"

MODEL_NAME = "gemini-embedding-2"
OUTPUT_DIMENSIONALITY = 768


def create_embeddings(input_path):
    input_path = Path(input_path)

    if not input_path.is_absolute():
        input_path = Path.cwd() / input_path

    if not input_path.exists():
        raise FileNotFoundError(f"找不到切片檔案：{input_path}")

    load_dotenv(PROJECT_DIR / ".env")

    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise RuntimeError(
            "找不到 GEMINI_API_KEY，請確認專案根目錄的 .env。"
        )

    with open(input_path, "r", encoding="utf-8") as file:
        source_data = json.load(file)

    chunks = source_data.get("chunks", [])

    if not chunks:
        raise ValueError("JSON 中沒有 chunks 資料。")

    client = genai.Client(api_key=api_key)

    results = []

    print(f"來源檔案：{input_path.name}")
    print(f"切片數量：{len(chunks)}")
    print(f"Embedding 模型：{MODEL_NAME}")
    print("開始產生向量...\n")

    for index, chunk in enumerate(chunks, start=1):
        text = chunk.get("text", "").strip()

        if not text:
            print(f"略過第 {index} 段：文字內容為空")
            continue

        document_text = (
            f"title: {source_data.get('filename', '課程影片')} "
            f"| text: {text}"
        )

        response = client.models.embed_content(
            model=MODEL_NAME,
            contents=document_text,
            config={
                "output_dimensionality": OUTPUT_DIMENSIONALITY
            }
        )

        if not response.embeddings:
            raise RuntimeError(f"第 {index} 段沒有取得向量。")

        vector = response.embeddings[0].values

        if not vector:
            raise RuntimeError(f"第 {index} 段的向量是空的。")

        results.append({
            "chunk_id": index,
            "start": chunk.get("start"),
            "end": chunk.get("end"),
            "duration": chunk.get("duration"),
            "text": text,
            "embedding": vector
        })

        print(
            f"完成第 {index}/{len(chunks)} 段 "
            f"({len(vector)} 維)"
        )

        # 避免連續請求過快
        if index < len(chunks):
            time.sleep(0.5)

    output_data = {
        "filename": source_data.get("filename"),
        "language": source_data.get("language"),
        "model": MODEL_NAME,
        "dimensions": OUTPUT_DIMENSIONALITY,
        "total_chunks": len(results),
        "chunks": results
    }

    output_path = (
        OUTPUT_DIR / f"{input_path.stem.replace('_segments', '')}_embeddings.json"
    )

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(
            output_data,
            file,
            ensure_ascii=False,
            indent=2
        )

    print("\nEmbedding 完成！")
    print(f"成功產生：{len(results)} 段")
    print(f"向量維度：{OUTPUT_DIMENSIONALITY}")
    print(f"輸出檔案：{output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="FocusFlow AI Gemini Embedding"
    )

    parser.add_argument(
        "file",
        help="輸入切片 JSON 檔案路徑"
    )

    args = parser.parse_args()

    try:
        create_embeddings(args.file)
    except Exception as error:
        print(f"\n執行失敗：{error}")
        sys.exit(1)
