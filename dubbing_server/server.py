import asyncio
from collections import OrderedDict
from aiohttp import web
import edge_tts

HOST = "127.0.0.1"
PORT = 5055
ALLOWED_VOICES = {
    "tr-TR-EmelNeural",
    "tr-TR-AhmetNeural",
}
MAX_CACHE = 400
audio_cache: OrderedDict[str, bytes] = OrderedDict()


def cors_headers():
    return {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "*",
    }


async def handle_options(_request):
    return web.Response(status=204, headers=cors_headers())


async def handle_health(_request):
    return web.json_response(
        {"ok": True, "voices": sorted(ALLOWED_VOICES)},
        headers=cors_headers(),
    )


async def handle_tts(request):
    text = (request.query.get("text") or "").strip()
    voice = (request.query.get("voice") or "tr-TR-EmelNeural").strip()
    if voice not in ALLOWED_VOICES:
        voice = "tr-TR-EmelNeural"

    if not text:
        return web.json_response({"ok": False, "error": "Empty text"}, status=400, headers=cors_headers())

    # Trim overly long text defensively
    if len(text) > 500:
        text = text[:500]

    cache_key = f"{voice}::{text}"
    if cache_key in audio_cache:
        audio_cache.move_to_end(cache_key)
        return web.Response(
            body=audio_cache[cache_key],
            content_type="audio/mpeg",
            headers=cors_headers(),
        )

    try:
        communicate = edge_tts.Communicate(text, voice=voice)
        chunks = []
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        audio_bytes = b"".join(chunks)

        if not audio_bytes:
            return web.json_response({"ok": False, "error": "No audio generated"}, status=502, headers=cors_headers())

        audio_cache[cache_key] = audio_bytes
        if len(audio_cache) > MAX_CACHE:
            audio_cache.popitem(last=False)

        return web.Response(
            body=audio_bytes,
            content_type="audio/mpeg",
            headers=cors_headers(),
        )
    except Exception as exc:
        return web.json_response(
            {"ok": False, "error": str(exc)},
            status=500,
            headers=cors_headers(),
        )


def main():
    app = web.Application()
    app.router.add_route("OPTIONS", "/{tail:.*}", handle_options)
    app.router.add_get("/health", handle_health)
    app.router.add_get("/tts", handle_tts)
    print(f"GokturkSub Neural Dublaj Sunucusu calisiyor: http://{HOST}:{PORT}")
    print("Sesler: tr-TR-EmelNeural (Kadin), tr-TR-AhmetNeural (Erkek)")
    print("Kapatmak icin Ctrl+C veya bu pencereyi kapatabilirsiniz.")
    web.run_app(app, host=HOST, port=PORT, print=None)


if __name__ == "__main__":
    main()
