# Scroll & Speak

Scroll & Speak is a browser-based English reading and speaking practice app presented as an illuminated, leather-bound book. It combines timed scrolling passages, text-to-speech playback, microphone-assisted word tracking, reading speed controls, and bilingual vocabulary summaries.

> **Migration in progress.** The app is being rebuilt with Next.js. See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the plan and roadmap. The original static app, which this README describes, now lives in [`legacy/index.html`](legacy/index.html) and still works when you open it directly. Where this README says `index.html`, read `legacy/index.html`.
>
> To run the new app: `npm install`, then `npm run dev`, then open <http://localhost:3000>. Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. The README will be rewritten for v2 in Phase 9.

The original project is a dependency-free static site: the complete interface, content library, styling, and application logic live in [`legacy/index.html`](legacy/index.html).

## Features

- Animated opening-book introduction with reduced-motion support
- 8 learning topics and 32 curated reading passages
- Category and subtopic selection
- Random “Surprise me” passage selection
- Automatic scrolling with 110, 140, and 170 words-per-minute modes
- Three-second countdown before playback begins
- Word-level highlighting as the passage advances
- Click-to-hear individual words
- Full-passage text-to-speech playback
- Optional speech-recognition check for spoken words
- End-of-passage vocabulary cards with English meanings and Arabic translations
- Previous and next passage controls
- Pause, restart, and progress controls
- Keyboard shortcuts
- Light and dark color schemes
- Responsive desktop and mobile layouts
- Persistent reading-speed preference through `localStorage`

## Included Topics

| Topic | Example subtopics |
| --- | --- |
| Space | Planets; Stars & galaxies |
| Human Body | The brain; Body facts |
| History | Ancient world; Inventions |
| Psychology | Habits & mind; People & society |
| Nature & Animals | Ocean; Animals |
| Business & Money | Famous companies; Money & economics |
| Language & Culture | Words; Food & traditions |
| Technology | The internet; Computers & AI |

Every passage includes a title, English reading text, and three vocabulary entries. Each vocabulary entry contains an English word, an English definition, and an Arabic translation.

## How to Use

1. Open `index.html` in a modern browser.
2. Wait for the introductory book animation or select **Enter** to skip it.
3. Choose **Surprise me** or select a topic.
4. Choose a subtopic, or choose the category-wide option.
5. Use the reader controls to:
   - Pause or resume the scrolling text
   - Restart the passage
   - Change reading speed
   - Hear the complete passage
   - Open the microphone check
   - Move to another passage
6. Tap an individual word in the reader to hear that word spoken.
7. At the end of the passage, review the vocabulary and use its speaker buttons.

## Controls

| Control or key | Action |
| --- | --- |
| `Space` | Pause or resume while the reading stage is active |
| `R` | Restart the current passage |
| `Escape` | Close the reading stage or topic dialog |
| `Enter` | Skip the introduction |
| Speaker button | Hear the selected word or passage |
| “Check me” | Start or stop browser speech recognition |

The `Escape` behavior also closes the topic selection sheet when it is open.

## Running Locally

No build step or package installation is required.

### Option 1: Open the file directly

Open [`index.html`](index.html) in a browser.

### Option 2: Use a local server

Run a static server from the project directory:

```powershell
cd C:\Users\نوران\Downloads\Scroll-Speak
python -m http.server 5500
```

Then visit <http://localhost:5500>.

You can also use the VS Code **Live Server** extension or any other local static-file server.

> A local web server is recommended for consistent browser permissions and reliable speech-recognition behavior.

## Deployment

Because the app is entirely static, it can be deployed to GitHub Pages, Netlify, Cloudflare Pages, Vercel, or another static hosting provider.

For GitHub Pages:

1. Push the repository to GitHub.
2. Open **Settings > Pages**.
3. Select the repository’s deployment branch and the root folder.
4. Save and wait for GitHub Pages to publish the site.

No environment variables or server-side configuration are required.

## Browser Support

### Core reading experience

The core app requires a modern browser with support for:

- CSS `light-dark()` and custom properties
- `ResizeObserver`
- `requestAnimationFrame`
- `localStorage`
- the Web Speech API

### Text-to-speech

Full-passage and word playback uses `SpeechSynthesisUtterance` from the Web Speech API. The app requests an English (`en-US`) voice when one is available and otherwise uses the browser’s default English voice.

Available voices vary by operating system and browser.

### Speech recognition

“Check me” uses `SpeechRecognition` or `webkitSpeechRecognition`. Support is currently strongest in Chrome and Edge.

Speech recognition:

- Requires secure context access over HTTPS or on `localhost`
- Requires microphone permission
- Uses the browser/operating system’s speech-recognition service
- Cannot run in some browsers, private contexts, or unsupported environments

If recognition is unavailable or blocked, the app displays a user-facing message and leaves the rest of the reading experience available.

## Privacy and Data

- Passage and vocabulary content is bundled in the page.
- The app does not send reading selections to a project-owned backend.
- Reading speed is stored locally in the browser under the `wpm` key.
- Browser speech recognition may be processed by the browser vendor or operating system provider.
- Microphone access is only requested after the user selects **Check me**.
- Google Fonts are requested when the page is loaded, so the browser may send standard network information to Google Fonts.

Review browser and hosting privacy policies if deploying speech-recognition or third-party-font features in a sensitive environment.

## Project Structure

```text
Scroll-Speak/
├── index.html    # Complete app: markup, styles, content, and JavaScript
└── README.md     # Project documentation
```

The repository currently has no build configuration, source directory, package manifest, test suite, or server-side application.

## Code Organization

Although everything is in one file, [`index.html`](index.html) is organized into several distinct sections:

- **Document metadata and introduction:** animated book and quote
- **Home view:** topic grid and category selection
- **Category sheet:** subtopic selection
- **Reading stage:** scrolling viewport, controls, progress, and end screen
- **Embedded styles:** themes, ornaments, responsive layout, and animations
- **Embedded content:** `DATA`, topic icons, and vocabulary records
- **Selection logic:** random passage selection and passage history
- **Reader logic:** scrolling, timing, highlighting, speed, and keyboard controls
- **Speech output:** word and passage playback
- **Speech input:** microphone recognition and word matching
- **End screen:** vocabulary cards and next-passage actions

## Adding a Passage

Add a new item to an existing subtopic in the `DATA` array inside [`index.html`](index.html):

```js
{
  h: "Passage title",
  p: "The complete English reading paragraph.",
  v: [
    ["word", "English meaning", "Arabic translation"],
    ["second-word", "English meaning", "Arabic translation"],
    ["third-word", "English meaning", "Arabic translation"]
  ]
}
```

For a complete reader-friendly passage:

- Use clear sentence boundaries.
- Keep the passage reasonably short enough for a mobile viewport.
- Use plain HTML-free text in `p`.
- Provide exactly three useful vocabulary entries when possible.
- Escape any literal HTML characters through normal JavaScript string syntax.

To add a topic, add an entry to `DATA` with:

- A unique `id`
- A display name
- A CSS color
- One or more subtopics
- An icon entry in `IC`

## Accessibility

The interface includes:

- Semantic buttons for interactive controls
- Visible keyboard focus styles
- Dialog and stage labels
- Arabic text marked with `lang="ar"` and `dir="rtl"`
- Reduced-motion handling for users who disable animations
- Responsive text and control sizing

Speech recognition and text-to-speech availability remain browser-dependent. An interface control should not be considered accessible when the underlying browser API is unavailable.

## Validation and Testing

Before publishing changes, perform a manual smoke test:

1. Open the introduction and verify the skip button.
2. Open every topic category.
3. Start a passage using both a subtopic and “Surprise me.”
4. Pause, resume, restart, and change reading speed.
5. Tap a word to verify speech output.
6. Test “Listen” and complete the passage.
7. Test “Check me” in Chrome or Edge over `localhost` or HTTPS.
8. Reach the end screen and test all vocabulary audio buttons.
9. Test the next-passage, repeat, and back actions.
10. Resize the browser and test narrow/mobile layouts.
11. Test a browser where speech recognition is unavailable.

For automated browser testing, the recommended approach is to serve the page through a local static server and use Playwright or Cypress. There is no project test runner configured today.

## Troubleshooting

### Microphone permission is blocked

- Open the site through `localhost` or HTTPS.
- Allow microphone access in the browser site settings.
- Reload the page and try **Check me** again.
- Use Chrome or Edge.

### Speech audio does not play

- Confirm that the browser and device volume are enabled.
- Check whether system voices are installed.
- Some browsers block speech until a user gesture; use a visible control button to start playback.
- Try another browser or operating system voice.

### The page does not load over a local server

- Confirm the server is started in the repository directory.
- Open `http://localhost:5500` or the exact port reported by your server.
- Check the server output for a missing `index.html` or blocked port.

### The opening animation is too fast or intrusive

Enable the operating system’s reduced-motion preference. The app detects `prefers-reduced-motion` and removes the introduction in that mode.
