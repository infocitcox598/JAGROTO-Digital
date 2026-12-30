# JAGROTO Digital — Live Streaming Relay Server Deployment Guide

This folder contains the deployable **MediaMTX + Node.js + FFmpeg** backend required to broadcast the real **JAGROTO Digital** Program Output to **Facebook Live** and **YouTube Live** simultaneously.

```
Android / Desktop Browser
  -> JAGROTO Digital Program Output (Canvas + Web Audio)
  -> WebRTC / WHIP Publisher
  -> MediaMTX (HTTPS reverse proxy)
  -> Internal RTSP (Docker network only)
  -> FFmpeg Relay (H.264 + AAC)
  -> Facebook Live (RTMPS) + YouTube Live (RTMPS)
```

---

## 1. Minimum VPS Requirements

- **OS:** Ubuntu 22.04 LTS or 24.04 LTS (64-bit)
- **CPU:** 2 vCPU minimum (4 vCPU recommended for simultaneous 1080p Facebook + YouTube transcoding)
- **RAM:** 4 GB minimum (8 GB recommended)
- **Network:** At least 50 Mbps symmetrical bandwidth (low latency to Dhaka/Singapore)
- **Domain:** One DNS `A` record pointing to your VPS public IP, e.g. `relay.example.com`

---

## 2. Firewall / Required Ports

| Port | Protocol | Purpose |
| --- | --- | --- |
| `80`, `443` | TCP | HTTPS reverse proxy (Caddy/Nginx) for Relay API & WHIP |
| `8189` | UDP & TCP | MediaMTX WebRTC media traffic |
| `3478` | UDP & TCP | Optional `coturn` TURN server (recommended for 4G/mobile networks) |

**Do NOT expose** `8554` (RTSP), `9997` (MediaMTX API), or `8080` (Relay API) directly to the public internet.

---

## 3. Install Docker & Deploy

```bash
# Install Docker
curl -fsSL https://get.docker.com | sh

# Copy this /server directory to your VPS (e.g. /opt/jagroto-relay)
cd /opt/jagroto-relay

# Create .env from template
cp .env.example .env

# Generate a strong API token
openssl rand -hex 32
```

Edit `.env`:
- Paste the generated token into `STUDIO_API_TOKEN`.
- Set `ALLOWED_ORIGINS` to your JAGROTO Digital frontend HTTPS origin (comma-separated, no trailing slash).

Edit `mediamtx.yml`:
- Replace `YOUR_STUDIO_DOMAIN` in `webrtcAllowOrigin`.
- Replace `YOUR_VPS_PUBLIC_IP` in `webrtcAdditionalHosts`.

Start the stack:

```bash
docker compose up -d --build
docker compose logs -f
```

---

## 4. Enable HTTPS with Caddy (Recommended)

Install Caddy and configure `/etc/caddy/Caddyfile`:

```caddyfile
relay.example.com {
    # Relay control API
    handle /api/* {
        reverse_proxy 127.0.0.1:8080
    }

    # MediaMTX WHIP signaling endpoint
    handle /jagroto/* {
        reverse_proxy 127.0.0.1:8889
    }
}
```

Reload Caddy:

```bash
sudo systemctl reload caddy
```

Your production URLs will be:
- **Relay API Base URL:** `https://relay.example.com`
- **WHIP Publish URL:** `https://relay.example.com/jagroto/program/whip`

> **Note:** Secure MediaMTX WHIP publishing with HTTP auth or reverse-proxy token checks before exposing a production channel publicly.

---

## 5. Optional TURN Server (Recommended for Mobile 4G/5G)

Mobile carriers in Bangladesh often sit behind strict Carrier-Grade NAT (CGNAT). If WebRTC fails to connect over mobile data, install `coturn`:

```bash
sudo apt install -y coturn
```

Configure `/etc/turnserver.conf` with a strong static credential and open UDP/TCP `3478` plus the relay port range (`49152-65535/udp`). Then enter the TURN URL (`turn:turn.example.com:3478`), username, and credential inside the JAGROTO Digital **Streaming Setup** panel (and optionally uncomment `webrtcICEServers2` in `mediamtx.yml`).

---

## 6. Getting Facebook & YouTube Stream Keys

### Facebook Live
1. Open **Facebook Live Producer** (`facebook.com/live/producer`).
2. Create or schedule a live video.
3. Copy:
   - **Server URL:** `rtmps://live-api-s.facebook.com:443/rtmp/`
   - **Stream Key** (never share publicly; always paste into the masked input in JAGROTO Digital).

### YouTube Live
1. Open **YouTube Studio** -> **Go Live**.
2. Create a stream or select your default stream key.
3. Copy:
   - **Stream URL:** `rtmps://a.rtmps.youtube.com/live2`
   - **Stream Key** (keep private; paste into the masked input).

---

## 7. First Real Live Broadcast — Step-by-Step

1. Open **JAGROTO Digital** in Chrome on Android (landscape recommended) or Desktop over HTTPS.
2. Go to **ক্যামেরা** -> grant Camera & Microphone permissions and verify live feed.
3. Go to **লাইভ স্টুডিও** -> select your starting scene and press **TAKE** so it is active on **PROGRAM**.
4. Go to **স্ট্রিমিং সেটআপ**:
   - Enter **Relay API Base URL** (`https://relay.example.com`).
   - Enter **WHIP URL** (`https://relay.example.com/jagroto/program/whip`).
   - Enter **Studio API Token** (matches `STUDIO_API_TOKEN` in `.env`; kept in memory only, never saved to disk).
   - Click **সার্ভার যাচাই করুন** — verify both **FFmpeg** and **MediaMTX** show green.
   - Paste your **Facebook** and/or **YouTube** RTMPS URL and Stream Key.
   - Select resolution (`1280x720` recommended for 4G mobile), FPS (`30`), video bitrate (`3500–4500 kbps`), and audio bitrate (`128 kbps`).
5. Click **START BOTH** (or **START FACEBOOK** / **START YOUTUBE** individually):
   - First, WebRTC/WHIP publishes the live **PROGRAM** canvas + mixed audio to MediaMTX.
   - Next, the backend starts independent FFmpeg RTMPS pipelines.
   - Wait for the server-confirmed red **ON AIR** badge (it turns red only when FFmpeg confirms live frames are being sent).
6. Switch scenes in **লাইভ স্টুডিও** or toggle graphics in **গ্রাফিক্স স্টুডিও** — changes appear directly in the live broadcast.
7. Click **STOP LIVE** (or stop each platform independently) when finished.

---

## Security Notes

- Stream keys and API tokens are **never** saved to `localStorage`, `IndexedDB`, or server disk.
- The relay server enforces Bearer token authentication, CORS allowlist validation, `shell: false` FFmpeg spawning, strict `rtmps://` host allowlisting, and automatic secret redaction in error messages.
- Rotate `STUDIO_API_TOKEN` and platform stream keys immediately if accidentally exposed.
