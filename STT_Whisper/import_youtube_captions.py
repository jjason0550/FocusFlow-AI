
import argparse
import html
import json
import re
from pathlib import Path

from segment import split_segments
from embedding_local import create_embeddings


BASE_DIR = Path(__file__).resolve().parent
COURSES_DIR = BASE_DIR / "output" / "courses"

VIDEO_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{11}$")

TIMECODE = r"(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?"

TIMING_RE = re.compile(
    rf"(?P<start>{TIMECODE})\s*-->\s*(?P<end>{TIMECODE})"
)

PLAIN_TIMESTAMP_RE = re.compile(
    rf"^\s*(?P<time>{TIMECODE})\s*(?P<text>.*)$"
)


def parse_time(value):
    value = value.strip().replace(",", ".")
    parts = value.split(":")

    if len(parts) == 2:
        minutes, seconds = parts
        hours = 0
    elif len(parts) == 3:
        hours, minutes, seconds = parts
    else:
        raise ValueError(f"Invalid timestamp: {value}")

    return (
        int(hours) * 3600
        + int(minutes) * 60
        + float(seconds)
    )


def clean_caption(text):
    text = re.sub(r"<[^>]*>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def parse_srt_vtt(content):
    segments = []

    blocks = re.split(r"\n\s*\n", content)

    for block in blocks:
        lines = block.strip().splitlines()

        if not lines:
            continue

        timing_index = -1
        match = None

        for index, line in enumerate(lines):
            match = TIMING_RE.search(line)

            if match:
                timing_index = index
                break

        if match is None:
            continue

        start = parse_time(match.group("start"))
        end = parse_time(match.group("end"))

        if end <= start:
            continue

        text = clean_caption(
            " ".join(lines[timing_index + 1:])
        )

        if not text:
            continue

        segments.append({
            "start": start,
            "end": end,
            "text": text
        })

    return segments


def parse_timestamped_text(content):
    records = []
    current_start = None
    current_text = []

    def save_current():
        if current_start is not None and current_text:
            text = clean_caption(" ".join(current_text))

            if text:
                records.append({
                    "start": current_start,
                    "text": text
                })

    for line in content.splitlines():
        match = PLAIN_TIMESTAMP_RE.match(line)

        if match:
            save_current()

            current_start = parse_time(match.group("time"))
            current_text = []

            text = clean_caption(match.group("text"))

            if text:
                current_text.append(text)

        elif current_start is not None and line.strip():
            current_text.append(line.strip())

    save_current()

    segments = []

    for index, item in enumerate(records):
        start = item["start"]

        if index + 1 < len(records):
            end = records[index + 1]["start"]
        else:
            end = start + 5

        if end <= start:
            continue

        segments.append({
            "start": start,
            "end": end,
            "text": item["text"]
        })

    return segments


def load_captions(file_path):
    file_path = Path(file_path)

    if not file_path.is_file():
        raise FileNotFoundError(
            f"Caption file not found: {file_path}"
        )

    if file_path.stat().st_size > 10 * 1024 * 1024:
        raise ValueError("Caption file exceeds 10 MB")

    content = file_path.read_text(
        encoding="utf-8-sig"
    ).replace("\r\n", "\n")

    suffix = file_path.suffix.lower()

    if suffix in (".srt", ".vtt"):
        segments = parse_srt_vtt(content)
    elif suffix == ".txt":
        segments = parse_timestamped_text(content)
    else:
        raise ValueError(
            "Supported formats: .srt, .vtt, .txt"
        )

    if not segments:
        raise ValueError(
            "No valid timestamped captions found"
        )

    segments.sort(key=lambda item: item["start"])

    return segments


def main():
    parser = argparse.ArgumentParser(
        description="Import authorized YouTube captions into FocusFlow AI"
    )

    parser.add_argument(
        "caption_file",
        help="Authorized SRT, VTT or timestamped TXT file"
    )

    parser.add_argument(
        "--course-id",
        required=True
    )

    parser.add_argument(
        "--video-id",
        required=True
    )

    parser.add_argument(
        "--language",
        default="zh"
    )

    parser.add_argument(
        "--overwrite",
        action="store_true"
    )

    args = parser.parse_args()

    if not re.fullmatch(
        r"[0-9a-fA-F]{24}",
        args.course_id
    ):
        raise ValueError("Invalid course ID")

    if not VIDEO_ID_PATTERN.fullmatch(args.video_id):
        raise ValueError("Invalid YouTube video ID")

    course_id = args.course_id.lower()

    course_dir = (
        COURSES_DIR / course_id
    ).resolve()

    if course_dir.parent != COURSES_DIR.resolve():
        raise ValueError("Invalid course directory")

    segments_path = (
        course_dir /
        f"youtube_{args.video_id}_segments.json"
    )

    embeddings_path = (
        course_dir /
        f"youtube_{args.video_id}_embeddings_local.json"
    )

    if not args.overwrite:
        if segments_path.exists() or embeddings_path.exists():
            raise FileExistsError(
                "Video knowledge files already exist. "
                "Use --overwrite only when replacement is intended."
            )

    # 1. Read authorized timestamped captions
    print("Reading YouTube captions...")

    segments = load_captions(args.caption_file)

    print(f"Valid caption segments: {len(segments)}")

    # 2. Reuse the existing segmentation logic
    print("\nSplitting transcript...")

    chunks, missing = split_segments(
        {"segments": segments},
        min_duration=15,
        max_duration=30
    )

    if not chunks:
        raise ValueError("No valid text chunks generated")

    # 3. Save in the format expected by embedding_local.py
    course_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    segment_data = {
        "filename": f"youtube_{args.video_id}",
        "language": args.language,
        "total_chunks": len(chunks),
        "settings": {
            "min_duration": 15,
            "max_duration": 30
        },
        "chunks": chunks
    }

    segments_path.write_text(
        json.dumps(
            segment_data,
            ensure_ascii=False,
            indent=2
        ),
        encoding="utf-8"
    )

    print(f"Segments created: {len(chunks)}")
    print(f"Saved: {segments_path}")

    # 4. Reuse the existing BGE-M3 embedding function
    print("\nGenerating BGE-M3 embeddings...")

    create_embeddings(
        segments_path,
        output_dir=course_dir
    )

    if not embeddings_path.exists():
        raise RuntimeError(
            "Embedding output file was not created"
        )

    print("\n========== IMPORT SUCCESS ==========")
    print(f"Course ID: {course_id}")
    print(f"YouTube ID: {args.video_id}")
    print(f"Segments: {len(chunks)}")
    print(f"Embedding: {embeddings_path}")


if __name__ == "__main__":
    main()
