
import argparse
import json
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer


MODEL_NAME = "BAAI/bge-m3"

# 初期測試門檻，之後要用更多課程資料調整
MIN_SIMILARITY = 0.45


def load_course_data(file_path):
    file_path = Path(file_path)

    if not file_path.exists():
        raise FileNotFoundError(f"找不到向量檔案：{file_path}")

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

        if not isinstance(vector, list) or len(vector) != 1024:
            raise ValueError("發現格式錯誤的向量資料。")

        if not chunk.get("text", "").strip():
            raise ValueError("發現空白課程內容。")

    return data, chunks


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

        evidence.append({
            "similarity": float(similarities[index]),
            "start": chunk.get("start"),
            "end": chunk.get("end"),
            "text": chunk["text"]
        })

    return evidence


def build_grounded_response(question, course_data, evidence):
    relevant_evidence = [
        item for item in evidence
        if item["similarity"] >= MIN_SIMILARITY
    ]

    response = {
        "question": question,
        "course": course_data.get("filename"),
        "has_evidence": bool(relevant_evidence),
        "answer": "",
        "sources": []
    }

    if not relevant_evidence:
        response["answer"] = (
            "目前在這門課程中找不到足夠相關的內容，"
            "因此無法根據課程資料回答這個問題。"
        )
        return response

    response["answer"] = (
        "根據課程影片內容，找到以下相關資訊：\n"
        + "\n".join(
            f"- {item['text']}"
            for item in relevant_evidence
        )
    )

    for item in relevant_evidence:
        response["sources"].append({
            "start": item["start"],
            "end": item["end"],
            "similarity": round(item["similarity"], 4),
            "text": item["text"]
        })

    return response


def main():
    parser = argparse.ArgumentParser(
        description="FocusFlow AI 本機 RAG 證據整理"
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

    print("FocusFlow AI RAG 證據整理")
    print(f"課程：{course_data.get('filename')}")
    print(f"可搜尋切片：{len(chunks)}")

    print("\n正在載入 BGE-M3...")

    model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    print("模型載入成功！")

    while True:
        question = input(
            "\n請輸入課程問題（輸入 exit 離開）："
        ).strip()

        if question.lower() == "exit":
            print("已結束 RAG 測試。")
            break

        if not question:
            print("問題不能為空。")
            continue

        evidence = retrieve_evidence(
            question,
            chunks,
            model,
            args.top_k
        )

        result = build_grounded_response(
            question,
            course_data,
            evidence
        )

        print("\n========== RAG 回覆 ==========")
        print(result["answer"])

        if result["sources"]:
            print("\n========== 影片來源 ==========")

            for index, source in enumerate(
                result["sources"],
                start=1
            ):
                print(f"\n來源 {index}")
                print(
                    f"時間：{source['start']} 秒"
                    f" - {source['end']} 秒"
                )
                print(f"相似度：{source['similarity']}")
                print(f"內容：{source['text']}")

        print("\n是否找到證據：", result["has_evidence"])


if __name__ == "__main__":
    main()
