
import argparse
import json
import re
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer


MODEL_NAME = "BAAI/bge-m3"
DIMENSIONS = 1024

MAX_CHUNK_CHARS = 500
CHUNK_OVERLAP = 80

BASE_DIR = Path(__file__).resolve().parent


def split_note_text(text):
    """將長筆記切成適合語意搜尋的文字片段。"""

    text = str(text or "").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text).strip()

    if not text:
        return []

    paragraphs = [
        item.strip()
        for item in re.split(r"\n\s*\n", text)
        if item.strip()
    ]

    chunks = []
    current = ""

    def add_chunk(value):
        value = value.strip()
        if value:
            chunks.append(value)

    for paragraph in paragraphs:

        if len(paragraph) <= MAX_CHUNK_CHARS:
            candidate = (
                current + "\n" + paragraph
                if current else paragraph
            )

            if len(candidate) <= MAX_CHUNK_CHARS:
                current = candidate
            else:
                add_chunk(current)
                current = paragraph

            continue

        # 先保存前面累積的內容
        add_chunk(current)
        current = ""

        # 超長段落採用重疊切割，避免上下文突然中斷
        step = MAX_CHUNK_CHARS - CHUNK_OVERLAP

        for start in range(0, len(paragraph), step):
            piece = paragraph[start:start + MAX_CHUNK_CHARS]
            add_chunk(piece)

    add_chunk(current)

    return chunks


def read_input(input_path):
    input_path = Path(input_path).resolve()

    if not input_path.is_file():
        raise FileNotFoundError(
            f"找不到筆記輸入檔案：{input_path}"
        )

    with open(input_path, "r", encoding="utf-8") as file:
        data = json.load(file)

    course_id = str(data.get("courseId", "")).strip()

    if not re.fullmatch(r"[0-9a-fA-F]{24}", course_id):
        raise ValueError("課程 ID 格式錯誤。")

    notes = data.get("notes", [])

    if not isinstance(notes, list):
        raise ValueError("notes 必須是陣列。")

    return course_id.lower(), notes


def prepare_chunks(notes):
    results = []

    for note in notes:

        if not isinstance(note, dict):
            continue

        video_id = str(note.get("videoId", "")).strip()

        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
            continue

        video_title = str(
            note.get("videoTitle", "YouTube video")
        ).strip() or "YouTube video"

        content = str(note.get("content", "")).strip()

        if not content:
            continue

        note_chunks = split_note_text(content)

        updated_at = str(note.get("updatedAt", ""))

        for index, chunk_text in enumerate(note_chunks, start=1):

            results.append({
                "chunk_id": len(results) + 1,
                "source_type": "note",
                "video_id": video_id,
                "video_title": video_title,
                "note_chunk_index": index,
                "updated_at": updated_at,
                "start": None,
                "end": None,
                "duration": None,
                "text": chunk_text
            })

    return results


def write_json_atomic(output_path, data):
    """使用暫存檔寫入，避免中途失敗留下不完整 JSON。"""

    output_path = Path(output_path)
    temporary_path = output_path.with_name(
        output_path.name + ".tmp"
    )

    try:
        with open(
            temporary_path,
            "w",
            encoding="utf-8"
        ) as file:
            json.dump(
                data,
                file,
                ensure_ascii=False,
                indent=2,
                allow_nan=False
            )

        temporary_path.replace(output_path)

    finally:
        if temporary_path.exists():
            temporary_path.unlink()


def create_note_index(input_path, output_dir):

    course_id, notes = read_input(input_path)

    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    print("=" * 45)
    print("FocusFlow AI 影片筆記索引")
    print("=" * 45)

    print(f"課程 ID：{course_id}")
    print(f"筆記數量：{len(notes)}")
    print(f"Embedding 模型：{MODEL_NAME}")
    print("運算裝置：CPU")

    chunks = prepare_chunks(notes)

    print(f"文字片段數量：{len(chunks)}")

    segments_path = output_dir / "video_notes_segments.json"
    embeddings_path = output_dir / "video_notes_embeddings_local.json"

    # 即使沒有筆記，也保留空的 segments 檔案供後端確認。
    segments_data = {
        "course_id": course_id,
        "source_type": "note",
        "filename": "video_notes",
        "total_chunks": len(chunks),
        "notes_count": len([
            note for note in notes
            if isinstance(note, dict)
            and str(note.get("content", "")).strip()
        ]),
        "chunks": [
            {
                key: value
                for key, value in chunk.items()
                if key != "embedding"
            }
            for chunk in chunks
        ]
    }

    write_json_atomic(segments_path, segments_data)

    if not chunks:
        # 清除舊的筆記向量，避免已刪除的筆記繼續被 AI 搜尋。
        if embeddings_path.exists():
            embeddings_path.unlink()

        print("\n目前沒有可建立索引的筆記。")
        print("舊筆記向量已清除（若原本存在）。")
        print(f"Segments：{segments_path}")
        return

    print("\n正在載入 BGE-M3...")

    model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    texts = [
        "影片標題：" + chunk["video_title"] +
        "\n學習筆記：" + chunk["text"]
        for chunk in chunks
    ]

    print("開始產生筆記向量...")

    embeddings = model.encode(
        texts,
        batch_size=1,
        normalize_embeddings=True,
        convert_to_numpy=True,
        show_progress_bar=True
    )

    if embeddings.shape != (len(chunks), DIMENSIONS):
        raise ValueError(
            f"Embedding 維度錯誤：{embeddings.shape}"
        )

    if not np.isfinite(embeddings).all():
        raise ValueError("Embedding 含有無效數值。")

    final_chunks = []

    for chunk, vector in zip(chunks, embeddings):

        final_chunk = dict(chunk)
        final_chunk["embedding"] = vector.tolist()

        final_chunks.append(final_chunk)

    output_data = {
        "filename": "video_notes",
        "course_id": course_id,
        "source_type": "note",
        "model": MODEL_NAME,
        "dimensions": DIMENSIONS,
        "total_chunks": len(final_chunks),
        "chunks": final_chunks
    }

    write_json_atomic(
        embeddings_path,
        output_data
    )

    print("\n" + "=" * 45)
    print("影片筆記 Embedding 完成！")
    print("=" * 45)
    print(f"筆記數量：{len(notes)}")
    print(f"文字片段：{len(final_chunks)}")
    print(f"向量維度：{DIMENSIONS}")
    print(f"Segments：{segments_path}")
    print(f"Embeddings：{embeddings_path}")


def main():

    parser = argparse.ArgumentParser(
        description="FocusFlow AI 影片筆記 BGE-M3 索引"
    )

    parser.add_argument(
        "file",
        help="後端產生的筆記 JSON 輸入檔"
    )

    parser.add_argument(
        "--output-dir",
        required=True,
        help="指定課程知識庫資料夾"
    )

    args = parser.parse_args()

    create_note_index(
        args.file,
        args.output_dir
    )


if __name__ == "__main__":

    try:
        main()

    except Exception as error:
        print(f"\n影片筆記索引失敗：{error}")
        raise
