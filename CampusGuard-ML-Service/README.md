# CampusGuard Layer-2 ML Forensics Service

Lightweight Python FastAPI service for deep media forensics (zero per-call API cost):
- **Images**: Perceptual `dHash`, FFT Moire screen-replay check, JPEG Error Level Analysis (`ELA`), EXIF inspection, optional Hugging Face `umm-maybe/AI-image-detector`, and CLIP `pgvector` campus zone matching.
- **Video**: Extracts 3–4 keyframes via OpenCV/`ffmpeg` and checks Moire patterns + temporal frame movement consistency.
- **Audio**: Checks silence-floor sharpness & ambient noise variance + optional `AASIST`/`Wav2Vec2-XLSR` voice anti-spoof.

## Run Locally / Free Cloud (Hugging Face Spaces, Render, Railway)
```bash
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Set `ML_SERVICE_URL=https://<your-host>` in Supabase Edge Function secrets to enable Layer-2 enrichment automatically on `POST /reports`.
