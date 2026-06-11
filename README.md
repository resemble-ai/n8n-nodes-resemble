# n8n-nodes-resemble

This is an n8n community node for [Resemble AI](https://www.resemble.ai) **Detect + Intelligence** — deepfake detection, media intelligence, and invisible watermarking for audio, image, and video.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation) · [Operations](#operations) · [Credentials](#credentials) · [Compatibility](#compatibility) · [Usage](#usage) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. Use the package name:

```
n8n-nodes-resemble
```

## Operations

### Detection
- **Analyze Media** — submit a public media URL for deepfake detection and wait for the verdict. Optional toggles: run intelligence, audio source tracing (which AI voice vendor generated it), visual heatmaps, reverse search, out-of-distribution detector, zero-retention mode, model type override, or a `callback_url` for fully async workflows.
- **Get Result** — fetch a detection by UUID (pairs with the Webhook node when using `callback_url`).
- **Ask Question** — ask natural-language questions grounded in a completed detection (e.g. *"which segments are most likely synthetic?"*).

### Intelligence
- **Analyze Media** — transcription, translation, speaker info, emotion, scene description, and misinformation signals as structured JSON.

### Watermark
- **Apply** — embed an invisible provenance watermark (strength + custom message).
- **Check** — verify whether media carries a Resemble watermark.

## Credentials

Create a **Resemble AI API** credential with your API key from the [Resemble app](https://app.resemble.ai). Authentication is a Bearer token; the credential test calls the detections list endpoint.

## Compatibility

Built and tested against `n8n-workflow` ≥ 1.70, Node.js ≥ 20.15. No runtime dependencies.

## Usage

Media must be a **public HTTPS URL**. Detection and intelligence jobs are asynchronous — the node polls until completion (configurable `Max Wait`), or returns immediately if you provide a `Callback URL` (pair it with an n8n **Webhook** node to receive the finished result push-style).

The node is also exposed as a **tool for AI Agents** (`usableAsTool`), so an agent can decide to verify suspicious media mid-conversation.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Resemble Detect documentation](https://docs.app.resemble.ai/docs/detect)

## License

[MIT](LICENSE.md)
