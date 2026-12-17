from typing import Any, Dict, List, Optional
from fastapi import FastAPI
from pydantic import BaseModel

from .forensics import (
    _compute_clip_embedding,
    _decode_data_url,
    analyze_audio_bytes,
    analyze_image_bytes,
    analyze_video_bytes,
)

app = FastAPI(title="CampusGuard Layer-2 ML Forensics Service", version="1.0.0")


class ImageRequest(BaseModel):
    imageDataUrl: str
    referenceZones: Optional[List[Dict[str, Any]]] = None


class VideoRequest(BaseModel):
    videoDataUrl: str


class AudioRequest(BaseModel):
    audioDataUrl: str


class ReportVerifyRequest(BaseModel):
    collegeCode: str = "GFIT"
    loc: str = ""
    mod: str = ""
    type: str = ""
    text: str = ""
    photo: Optional[str] = None
    audioData: Optional[str] = None
    mediaMeta: Optional[Dict[str, Any]] = None
    audioMeta: Optional[Dict[str, Any]] = None
    referenceZones: Optional[List[Dict[str, Any]]] = None


class EmbedZoneRequest(BaseModel):
    zoneName: str
    imageDataUrl: str


@app.get("/health")
def health():
    return {"ok": True, "service": "campusguard-ml-forensics"}


@app.post("/verify-image")
def verify_image(req: ImageRequest):
    raw = _decode_data_url(req.imageDataUrl)
    if not raw:
        return {"fakeRiskScore": 70.0, "reason": "Empty image payload"}
    return analyze_image_bytes(raw, req.referenceZones)


@app.post("/verify-video")
def verify_video(req: VideoRequest):
    raw = _decode_data_url(req.videoDataUrl)
    if not raw:
        return {"fakeRiskScore": 70.0, "reason": "Empty video payload"}
    return analyze_video_bytes(raw)


@app.post("/verify-audio")
def verify_audio(req: AudioRequest):
    raw = _decode_data_url(req.audioDataUrl)
    if not raw:
        return {"fakeRiskScore": 70.0, "reason": "Empty audio payload"}
    return analyze_audio_bytes(raw)


@app.post("/embed-zone")
def embed_zone(req: EmbedZoneRequest):
    from PIL import Image
    import io

    raw = _decode_data_url(req.imageDataUrl)
    img = Image.open(io.BytesIO(raw))
    emb = _compute_clip_embedding(img)
    return {"zoneName": req.zoneName, "embedding": emb, "dimensions": len(emb) if emb else 0}


@app.post("/verify-report")
def verify_report(req: ReportVerifyRequest):
    risks: List[float] = [12.0]
    reasons: List[str] = []
    phash = ""
    campus_match = None

    if req.photo and not (req.mediaMeta or {}).get("isVideo"):
        try:
            raw_img = _decode_data_url(req.photo)
            if raw_img:
                res_img = analyze_image_bytes(raw_img, req.referenceZones)
                risks.append(res_img["fakeRiskScore"])
                reasons.append(res_img["reason"])
                phash = res_img.get("phash", "")
                campus_match = res_img.get("campusMatch")
        except Exception as exc:
            reasons.append(f"Image decode fallback: {exc}")

    if req.audioData:
        try:
            raw_aud = _decode_data_url(req.audioData)
            if raw_aud:
                res_aud = analyze_audio_bytes(raw_aud)
                risks.append(res_aud["fakeRiskScore"])
                reasons.append(res_aud["reason"])
        except Exception as exc:
            reasons.append(f"Audio decode fallback: {exc}")

    return {
        "fakeRiskScore": round(max(risks), 1),
        "phash": phash,
        "campusMatch": campus_match,
        "reason": " · ".join(reasons) if reasons else "Layer-2 check complete.",
    }
