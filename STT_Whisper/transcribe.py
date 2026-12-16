import argparse
import json
from pathlib import Path

from faster_whisper import WhisperModel


BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"


def transcribe_audio(file_path, model_size="small", output_dir=None):
    file_path = Path(file_path)

    if not file_path.exists():
        raise FileNotFoundError(f"找不到音訊檔案：{file_path}")

    if output_dir is None:
        output_dir = OUTPUT_DIR
    else:
        output_dir = Path(output_dir)

    output_dir.mkdir(parents=True, exist_ok=True)

    print(f"正在載入 Whisper 模型：{model_size}")

    model = WhisperModel(
        model_size,
        device="cpu",
        compute_type="int8"
    )

    print(f"開始轉錄：{file_path.name}")

    segments, info = model.transcribe(
        str(file_path),
        language=None,
        beam_size=5,
        vad_filter=True,
        word_timestamps=True
    )

    results = []

    for segment in segments:
        words = []

        if segment.words:
            for word in segment.words:
                words.append({
                    "start": round(word.start, 2),
                    "end": round(word.end, 2),
                    "word": word.word,
                    "probability": round(word.probability, 4)
                })

        item = {
            "start": round(segment.start, 2),
            "end": round(segment.end, 2),
            "text": segment.text.strip(),
            "words": words
        }

        results.append(item)

        print(
            f"[{item['start']:.2f}s - "
            f"{item['end']:.2f}s] {item['text']}"
        )

    output_data = {
        "filename": file_path.name,
        "language": info.language,
        "language_probability": info.language_probability,
        "duration": info.duration,
        "segments": results
    }

    json_path = output_dir / f"{file_path.stem}.json"
    txt_path = output_dir / f"{file_path.stem}.txt"

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(output_data, f, ensure_ascii=False, indent=2)

    with open(txt_path, "w", encoding="utf-8") as f:
        for item in results:
            f.write(
                f"[{item['start']:.2f}s - "
                f"{item['end']:.2f}s] "
                f"{item['text']}\n"
            )

    print("\n轉錄完成！")
    print(f"JSON：{json_path}")
    print(f"TXT：{txt_path}")
    print(f"語言：{info.language}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="FocusFlow AI Whisper 音訊轉錄工具"
    )

    parser.add_argument(
        "file",
        help="音訊檔案路徑"
    )

    parser.add_argument(
        "--model",
        default="small",
        help="Whisper 模型：tiny、base、small、medium"
    )

    parser.add_argument(
        "--output-dir",
        default=None,
        help="指定逐字稿輸出資料夾"
    )

    args = parser.parse_args()

    transcribe_audio(
        args.file,
        args.model,
        args.output_dir
    )