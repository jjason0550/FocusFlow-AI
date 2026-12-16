import argparse
import json
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"

SENTENCE_ENDINGS = ("。", "！", "？", "；", ".", "!", "?", ";")
SOFT_ENDINGS = ("，", ",", "、", "：", ":")


def build_units(data):
    units = []
    missing_timestamps = 0

    for segment in data.get("segments", []):
        words = segment.get("words", [])

        if words:
            for word in words:
                text = word.get("word", "")

                if not text.strip():
                    continue

                units.append({
                    "start": float(word["start"]),
                    "end": float(word["end"]),
                    "text": text
                })
        else:
            missing_timestamps += 1

            units.append({
                "start": float(segment["start"]),
                "end": float(segment["end"]),
                "text": segment.get("text", "")
            })

    return units, missing_timestamps


def make_chunk(units):
    start = units[0]["start"]
    end = units[-1]["end"]

    return {
        "start": round(start, 2),
        "end": round(end, 2),
        "duration": round(end - start, 2),
        "text": "".join(item["text"] for item in units).strip()
    }


def choose_cut(units, start_index, min_duration, max_duration):
    start_time = units[start_index]["start"]

    sentence_candidates = []
    soft_candidates = []
    all_candidates = []

    index = start_index

    while index < len(units):
        duration = units[index]["end"] - start_time
        text = "".join(
            item["text"] for item in units[start_index:index + 1]
        ).rstrip()

        if min_duration <= duration <= max_duration:
            all_candidates.append(index)

            if text.endswith(SENTENCE_ENDINGS):
                sentence_candidates.append(index)
            elif text.endswith(SOFT_ENDINGS):
                soft_candidates.append(index)

        if duration >= max_duration:
            break

        index += 1

    if index >= len(units):
        final_duration = units[-1]["end"] - start_time

        if final_duration < max_duration:
            return len(units) - 1

    candidates = (
        sentence_candidates
        or soft_candidates
        or all_candidates
    )

    if candidates:
        return max(
            candidates,
            key=lambda i: units[i]["end"] - start_time
        )

    return min(index, len(units) - 1)


def rebalance_tail(chunks, min_duration, max_duration):
    if len(chunks) < 2:
        return chunks

    previous = chunks[-2]
    last = chunks[-1]

    if last["duration"] >= min_duration:
        return chunks

    combined = previous["_units"] + last["_units"]

    start_time = combined[0]["start"]
    total_duration = combined[-1]["end"] - start_time

    candidates = []

    for index in range(len(combined) - 1):
        left_duration = combined[index]["end"] - start_time
        right_duration = (
            combined[-1]["end"] - combined[index + 1]["start"]
        )

        if (
            min_duration <= left_duration <= max_duration
            and min_duration <= right_duration <= max_duration
        ):
            candidates.append(index)

    if not candidates:
        return chunks

    sentence_candidates = []
    soft_candidates = []

    for index in candidates:
        text = "".join(
            item["text"] for item in combined[:index + 1]
        ).rstrip()

        if text.endswith(SENTENCE_ENDINGS):
            sentence_candidates.append(index)
        elif text.endswith(SOFT_ENDINGS):
            soft_candidates.append(index)

    preferred = sentence_candidates or soft_candidates or candidates

    target_duration = total_duration - min_duration

    cut_index = min(
        preferred,
        key=lambda i: abs(
            (combined[i]["end"] - start_time) - target_duration
        )
    )

    new_chunks = [
        make_chunk(combined[:cut_index + 1]),
        make_chunk(combined[cut_index + 1:])
    ]

    new_chunks[0]["_units"] = combined[:cut_index + 1]
    new_chunks[1]["_units"] = combined[cut_index + 1:]

    chunks[-2:] = new_chunks

    return chunks


def split_segments(data, min_duration=15, max_duration=30):
    units, missing = build_units(data)

    if not units:
        raise ValueError("JSON 中沒有可供分段的語音資料")

    chunks = []
    start_index = 0

    while start_index < len(units):
        cut_index = choose_cut(
            units,
            start_index,
            min_duration,
            max_duration
        )

        selected_units = units[start_index:cut_index + 1]

        chunk = make_chunk(selected_units)
        chunk["_units"] = selected_units
        chunks.append(chunk)

        start_index = cut_index + 1

    chunks = rebalance_tail(
        chunks,
        min_duration,
        max_duration
    )

    for chunk in chunks:
        chunk.pop("_units", None)

    return chunks, missing


def main():
    parser = argparse.ArgumentParser(
        description="FocusFlow AI 逐字稿分段工具"
    )

    parser.add_argument(
        "file",
        help="Whisper 輸出的 JSON 檔案"
    )

    parser.add_argument(
        "--min-duration",
        type=float,
        default=15
    )

    parser.add_argument(
        "--max-duration",
        type=float,
        default=30
    )

    parser.add_argument(
        "--output-dir",
        default=None,
        help="指定分段結果輸出資料夾"
    )

    args = parser.parse_args()

    if args.min_duration <= 0:
        parser.error("最小分段時間必須大於 0")

    if args.max_duration < args.min_duration:
        parser.error("最大分段時間不可小於最小分段時間")

    input_path = Path(args.file)

    if not input_path.exists():
        raise FileNotFoundError(f"找不到檔案：{input_path}")

    with open(input_path, "r", encoding="utf-8") as file:
        data = json.load(file)

    chunks, missing = split_segments(
        data,
        min_duration=args.min_duration,
        max_duration=args.max_duration
    )

    output_data = {
        "filename": data.get("filename"),
        "language": data.get("language"),
        "total_chunks": len(chunks),
        "settings": {
            "min_duration": args.min_duration,
            "max_duration": args.max_duration
        },
        "chunks": chunks
    }

    if args.output_dir is None:
        output_dir = OUTPUT_DIR
    else:
        output_dir = Path(args.output_dir)

    output_dir.mkdir(parents=True, exist_ok=True)

    output_path = output_dir / f"{input_path.stem}_segments.json"

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(output_data, file, ensure_ascii=False, indent=2)

    print("\n分段完成！")
    print(f"總共分成：{len(chunks)} 段")

    if missing:
        print(
            f"提醒：有 {missing} 個語音片段"
            "沒有逐字時間戳記，已使用整段時間。"
        )

    for index, chunk in enumerate(chunks, start=1):
        print(
            f"\n第 {index} 段"
            f"[{chunk['start']}s - {chunk['end']}s] "
            f"({chunk['duration']} 秒)"
        )
        print(chunk["text"])

    print(f"\n輸出檔案：{output_path}")


if __name__ == "__main__":
    main()