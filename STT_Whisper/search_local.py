
import argparse
import json
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer


MODEL_NAME = "BAAI/bge-m3"


def load_embeddings(file_path):
    file_path = Path(file_path)

    if not file_path.exists():
        raise FileNotFoundError(f"找不到向量檔案：{file_path}")

    with open(file_path, "r", encoding="utf-8") as file:
        data = json.load(file)

    if data.get("model") != MODEL_NAME:
        raise ValueError("向量檔案使用的模型與搜尋模型不一致。")

    if data.get("dimensions") != 1024:
        raise ValueError("向量維度不正確，預期為 1024。")

    chunks = data.get("chunks", [])

    if not chunks:
        raise ValueError("向量檔案沒有任何切片。")

    return data, chunks


def search_similar_chunks(question, chunks, model, top_k=3):
    print("\n正在將問題轉換成向量...")

    query_vector = model.encode(
        [question],
        normalize_embeddings=True,
        convert_to_numpy=True
    )[0]

    stored_vectors = np.array(
        [chunk["embedding"] for chunk in chunks],
        dtype=np.float32
    )

    if stored_vectors.ndim != 2 or stored_vectors.shape[1] != 1024:
        raise ValueError("儲存的向量格式不正確。")

    if not np.isfinite(stored_vectors).all():
        raise ValueError("向量資料包含無效數值。")

    if not np.isfinite(query_vector).all():
        raise ValueError("問題向量包含無效數值。")

    similarities = stored_vectors @ query_vector

    ranked_indices = np.argsort(similarities)[::-1][:top_k]

    results = []

    for rank, index in enumerate(ranked_indices, start=1):
        chunk = chunks[int(index)]

        results.append({
            "rank": rank,
            "similarity": float(similarities[index]),
            "start": chunk.get("start"),
            "end": chunk.get("end"),
            "duration": chunk.get("duration"),
            "text": chunk.get("text", "")
        })

    return results


def main():
    parser = argparse.ArgumentParser(
        description="FocusFlow AI 本機語意搜尋"
    )

    parser.add_argument(
        "file",
        help="Embedding JSON 檔案路徑"
    )

    parser.add_argument(
        "--top-k",
        type=int,
        default=3,
        help="顯示最相關的幾段，預設 3"
    )

    args = parser.parse_args()

    if args.top_k < 1:
        raise ValueError("top-k 必須大於 0。")

    data, chunks = load_embeddings(args.file)

    print("FocusFlow AI 語意搜尋")
    print(f"課程影片：{data.get('filename')}")
    print(f"可搜尋切片：{len(chunks)}")

    print("\n正在載入 BGE-M3 模型...")

    model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    print("\n模型載入成功！")

    while True:
        question = input(
            "\n請輸入問題（輸入 exit 離開）："
        ).strip()

        if question.lower() == "exit":
            print("已結束搜尋。")
            break

        if not question:
            print("問題不能為空，請重新輸入。")
            continue

        results = search_similar_chunks(
            question,
            chunks,
            model,
            args.top_k
        )

        print("\n===== 最相關的課程內容 =====")

        for result in results:
            print(f"\n排名：第 {result['rank']} 名")
            print(
                f"相似度：{result['similarity']:.4f}"
            )
            print(
                f"影片時間：{result['start']} 秒"
                f" - {result['end']} 秒"
            )
            print(f"內容：{result['text']}")


if __name__ == "__main__":
    main()
