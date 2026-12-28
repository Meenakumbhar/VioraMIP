# Banner video sources

Each `.html` file is one scene; `window.seek(seconds)` draws any moment of it. To change a video, edit its scene, then from the project root:

1. `node docs/mockups/hero-videos-source/render.mjs banner frames` (`banner` and `banner-tall` for the homepage, `industries` or `how-we-work`)
2. `ffmpeg -framerate 30 -i frames/%04d.png -c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -movflags +faststart -an apps/site/src/assets/video/home.mp4` (`home-tall.mp4` for `banner-tall`)
3. Save one frame as the matching `.webp`: it's the still picture shown first.
