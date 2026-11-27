# Royal Rugs Indonesia — Cinematic 3D Website

A cinematic, scroll-choreographed 3D showcase and complete product catalogue for **Royal Rugs Indonesia**.

## Features

- **Interactive 3D Procedural Rug (Three.js + GLSL):** Custom vertex & fragment shaders for spiral unrolling, cloth wave motion, rectangle-to-circle SDF morphing, and seasonal palette transitions.
- **Cinematic Scroll Choreography (GSAP ScrollTrigger + Lenis):** Letterbox framing, word-by-word story reveals, horizontal interior gallery, live film HUD & timecode, custom magnetic cursor, and premiere video showcase.
- **Complete Self-Contained Catalogue (`catalogue.html`):** All **135 rugs across 7 collections** (*Spring, Autumn, Winter, Shaggy, Sajadah, Karpet Eropa,* and *Explore More*) with every size, Rupiah price, search & price sorting, specifications, optimized WebP imagery, and one-tap ordering via WhatsApp, Shopee, Tokopedia, and TikTok Shop.

## Local Development

Serve the project directory over HTTP (required for ES modules):

```bash
python -m http.server 5173
```

Then open `http://localhost:5173`.

## Deploying on GitHub Pages

1. Push this repository to GitHub (e.g., `royal-rugs-indonesia`, **Public**).
2. In your GitHub repository, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select branch **`main`** and folder **`/ (root)`**, and click **Save**.
4. Your live site will publish within ~1 minute at `https://<your-username>.github.io/royal-rugs-indonesia/`.
