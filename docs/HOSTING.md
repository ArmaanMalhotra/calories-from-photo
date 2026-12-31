# Where the photo recogniser is served from

The recogniser's model is 57.6 MB (54.4 MB compressed). Everything else a first visit needs is about 1.5 MB. So the model decides both how fast the first photo is and how much bandwidth the site uses.

| | This site (GitHub Pages) | The model's public host (Hugging Face) |
|---|---|---|
| Who sees a visitor's internet address | GitHub, which already served the page | A second company and its content network |
| Compression | Yes, about 5% smaller | No |
| What can go wrong | GitHub's soft limit of 100 GB a month, about 1,700 first-time photo users | Rate limits, blocked networks, the file moving |
| Can a visitor get different bytes than we tested? | No | No: the revision is pinned |

**Choice: this site first, the public host only when this site fails.** That adds no new company for almost everyone, and going over the soft limit doesn't break the app.

- The model is served in seven parts. Each is kept as it arrives, so a dropped connection only repeats one part.
- Every part is checked against a SHA-256 checksum, whichever host it came from.
- It downloads only after someone asks for a photo or presses "Download now". On phones the app asks first, because iPhones don't tell websites whether they are on Wi-Fi.
- It is kept in the browser and works offline after that.

The parts are made by `app/scripts/recogniser/get-recogniser.mjs`, and downloaded by `app/public/recogniser/worker.js`.
