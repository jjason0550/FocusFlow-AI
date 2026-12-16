import argparse
import json
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer


BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"

MODEL_NAME = "BAAI/bge-m3"


def create_embeddings(input_path, output_dir=None):
    input_path = Path(input_path)

    if not input_path.is_absolute():
        input_path = Path.cwd() / input_path

    if not input_path.exists():
        raise FileNotFoundError(f"找不到輸入檔案：{input_path}")

    with open(input_path, "r", encoding="utf-8") as file:
        source_data = json.load(file)

    chunks = source_data.get("chunks", [])

    if not chunks:
        raise ValueError("JSON 中沒有 chunks 資料")

    valid_chunks = [
        chunk for chunk in chunks
        if chunk.get("text", "").strip()
    ]

    if not valid_chunks:
        raise ValueError("沒有可供 Embedding 使用的文字")

    print(f"讀取檔案：{input_path.name}")
    print(f"有效段落：{len(valid_chunks)}")
    print(f"Embedding 模型：{MODEL_NAME}")
    print("運算裝置：CPU")
    print("\n正在載入 BGE-M3 模型...")

    model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    texts = [
        chunk["text"].strip()
        for chunk in valid_chunks
    ]

    print("開始產生向量...\n")

    embeddings = model.encode(
        texts,
        batch_size=1,
        normalize_embeddings=True,
        convert_to_numpy=True,
        show_progress_bar=True
    )

    results = []

    for index, (chunk, vector) in enumerate(
        zip(valid_chunks, embeddings),
        start=1
    ):
        results.append({
            "chunk_id": index,
            "start": chunk.get("start"),
            "end": chunk.get("end"),
            "duration": chunk.get("duration"),
            "text": chunk["text"].strip(),
            "embedding": vector.tolist()
        })

        print(f"完成第 {index}/{len(valid_chunks)} 段")

    if output_dir is None:
        output_dir = OUTPUT_DIR
    else:
        output_dir = Path(output_dir)

    output_dir.mkdir(parents=True, exist_ok=True)

    output_data = {
        "filename": source_data.get("filename"),
        "language": source_data.get("language"),
        "model": MODEL_NAME,
        "dimensions": int(embeddings.shape[1]),
        "total_chunks": len(results),
        "chunks": results
    }

    output_name = input_path.stem.replace(
        "_segments", ""
    ) + "_embeddings_local.json"

    output_path = output_dir / output_name

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(
            output_data,
            file,
            ensure_ascii=False,
            indent=2,
            allow_nan=False
        )

    print("\nEmbedding 完成！")
    print(f"總共：{len(results)} 段")
    print(f"向量維度：{embeddings.shape[1]}")
    print(f"輸出檔案：{output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="FocusFlow AI BGE-M3 Embedding"
    )

    parser.add_argument(
        "file",
        help="輸入 JSON 檔案路徑"
    )

    parser.add_argument(
        "--output-dir",
        default=None,
        help="指定 Embedding 輸出資料夾"
    )

    args = parser.parse_args()

    try:
        create_embeddings(
            args.file,
            args.output_dir
        )
    except Exception as error:
        print(f"\n發生錯誤：{error}")
        raise