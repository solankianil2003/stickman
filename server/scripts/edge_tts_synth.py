import asyncio
import json
import sys
import edge_tts


async def main() -> None:
    if len(sys.argv) < 5:
        print("Usage: edge_tts_synth.py <text_file> <voice> <mp3_out> <meta_out>", file=sys.stderr)
        sys.exit(2)

    text_file, voice, mp3_out, meta_out = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
    with open(text_file, "r", encoding="utf-8") as f:
        text = f.read().strip()

    communicate = edge_tts.Communicate(text, voice, boundary="WordBoundary")
    audio_bytes = bytearray()
    words = []

    async for chunk in communicate.stream():
        ctype = chunk.get("type")
        if ctype == "audio":
            audio_bytes.extend(chunk["data"])
        elif ctype == "WordBoundary":
            start_ms = round(chunk["offset"] / 10000)
            dur_ms = max(50, round(chunk["duration"] / 10000))
            words.append(
                {
                    "word": chunk["text"],
                    "startMs": start_ms,
                    "endMs": start_ms + dur_ms,
                }
            )

    with open(mp3_out, "wb") as f:
        f.write(audio_bytes)

    with open(meta_out, "w", encoding="utf-8") as f:
        json.dump({"voice": voice, "words": words, "audioBytes": len(audio_bytes)}, f)


if __name__ == "__main__":
    asyncio.run(main())
