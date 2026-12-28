# AnimeVerse 🎌

Your ultimate destination for anime discovery, ad-free native streaming, tracking, and manga reading.

![AnimeVerse](./Frontend/public/Animeverse.png)

## 🌟 Key Features

- **Floating Island Capsule Navbar**: Futuristic pill-shaped navigation with dynamic frosted glassmorphism (`backdrop-blur-2xl`), rich mega-card dropdowns with icons & descriptions, global `⌘K` / `Ctrl+K` keyboard shortcut live search autocomplete, quick Random Anime dice shortcut, and authenticated user profile card.
- **Cinematic Multi-Scene Hero & Parallax Showcase (`/`)**: 4 curated 4K Sakuga video loops (Demon Slayer, Jujutsu Kaisen, Frieren, Attack on Titan) with synchronized high-visibility poster fallbacks, decoupled timer progress (React 19 StrictMode safe), live UI mockups, and deep anime background scenery with multi-speed parallax scrolling (`useScroll` / `useTransform`).
- **Dedicated Stream Catalog Hub (`/home`)**: Split routing architecture separating the cinematic landing page from the stream catalog feed. Features smooth Ken-Burns crossfading Spotlight carousel (`AnimatePresence initial={false}`), strict synopsis truncation and HTML sanitization, interactive tabs (Airing / Trending / Top Rated), Continue Watching shelf with 1-click resume, and Trending Manga rail.
- **Native In-Platform Manga Reader (`/read/:id/:chapter`)**: Distraction-free, ad-free reader with 3 viewing modes: **Webtoon (Continuous Vertical Strip)**, **Single Page Flip**, and authentic **Double Page Spread (Japanese RTL tankōbon)**. Includes auto-hiding top & bottom HUDs, an interactive page scrubber slider, full keyboard shortcuts (`←`/`→`, `[`/`]`, `F`, `M`, `Esc`), reading direction switcher, canvas themes (Pure Black, Dark Gray, Sepia), and image fit options (Fit Width, Fit Height, Original).
- **Multi-Source Manga Content Engine & Zero-Storage Proxy**: High-resilience waterfall sourcing (MangaDex official REST API $\rightarrow$ MangaPill Scraper fallback $\rightarrow$ zero-storage Express streaming proxy). Injects required `Referer` headers to bypass third-party CDN hotlink protection with 0 bytes saved on disk/DB and a 7-day browser cache. Features a 15-slot backend concurrency queue and frontend viewport lazy-loading (`IntersectionObserver`) with auto-retry to prevent upstream CDN rate limits on rapid scrolling.
- **Interactive Manga Chapter Selector & Deliberate Tracking**: 50-chapter range pagination tabs (`1-50`, `51-100`, etc.), real-time chapter search across all chapters, sort toggle (`1 → Latest` / `Latest → 1`), read status checkmark badges `✓`, dynamic "Read Chapter 1" / "Continue Reading Ch X" CTAs, "Resume Ch X" Watchlist buttons, and a "Continue Reading" shelf on the home feed. Strictly adheres to deliberate user choice (exploring chapters updates reading history without auto-adding to Watchlist).
- **Hybrid Ad-Free Native Video Player & Triple-Server Fallback**: In-house **AnimeVerse Native** player (`artplayer` + `hls.js`) replacing ad-heavy embeds with direct adaptive HLS/MP4 playback—live quality badge, multi-audio & subtitle switcher (local `.vtt`/`.srt` upload + styling/offset), **AniSkip** OP/ED seekbar highlights & auto-skip, resume prompt, and hotkeys (`Space`, `←`/`→`, `↑`/`↓`, `M`, `C`, hold-for-2×). Backed by tiered extraction (Zoko XOR → AnimeEmbed session, plus an 18+ HentaiMama/WatchHentai fast-path), a 4-hour MongoDB TTL cache (`AnimeStreamCache`), and a zero-storage Express proxy (SSRF-allowlisted, 30-slot queue, HTTP `206` seeking). Fails over seamlessly to 3 iframe servers—Server 1 (`MegaPlay`), Server 2 (`Zoko`), and Server 3 (`AnimeEmbed`)—with Sub/Dub/HSub tracks, persistent server selection, and hotkey cycling (`S`).
- **Theater & Lights-Off (Cinema) Modes**: YouTube-style wide theater mode (82vh) and viewport-wide cinema dimming (`z-[60]`) with custom keyboard shortcuts (`N`, `P`, `S`, `T`, `L`, `F`, `Esc`).
- **Otaku Pulse ⚡ Community Blogging & Discussion Platform**: Full-stack rich-content publication and community engine.
  - **Headless TipTap Studio (`/pulse/write`, `/pulse/edit/:id`)**: Rich text authoring with custom interactive Anime Spoiler marks (`filter: blur(8px)`, click-to-reveal), inline Cloudinary image insertion, YouTube embeds, sticky top toolbar, floating selection bubble menu, and slash `/` command quick inserts.
  - **Smart Cloudinary Media Pipeline**: Direct stream uploading via Multer memory buffer with instant previews, 5-second `localStorage` draft protection, and publish-time orphan asset pruning (unreferenced/backspaced images and removed banners are automatically deleted from Cloudinary in the background; complete asset cleanup on post deletion).
  - **Reddit-Style Atomic Voting Engine**: Real-time upvoting/downvoting with compound score calculations (`pulseScore`), concurrency safety, and authenticated user vote states (`up`, `down`, `null`).
  - **Threaded Discussion Trees**: Recursive nested comment hierarchies (up to 4 levels) with Reddit-style graceful deletion masking (preserving conversation continuity when replies exist), comment voting, and author/admin comment locking.
  - **Otaku Pulse Hub & Reader Pages (`/pulse`, `/pulse/:slug`, `/pulse/my-pulses`)**: Public spotlight carousel, multi-tag filtering, sort tabs (Trending, Top, Latest), real-time search, automated reading time estimation, XSS sanitization via DOMPurify, author dashboard, and two-way catalog cross-linking with anime and manga detail pages.
- **Comprehensive 46-Genre Taxonomy & Collapsible Filter**: Complete AniList & MyAnimeList unified genre taxonomy (46 canonical genres) with a clean collapsible filter component (`CollapsibleGenreFilter`), showing 12 popular genres upfront with one-click full catalog expansion and auto-expansion on niche genres across Browse Anime and Browse Manga.
- **Two-Tier Dynamic Tab Title & SEO Management**: Custom native React 19 `useDocumentTitle` hook paired with global `TitleManager` route listener. Automatically formats browser tab titles: `${Anime} - Episode ${Ep} • AnimeVerse` (Watch), `Top Anime of All Time • AnimeVerse` (Top Charts), `${Season} ${Year} Seasonal Anime • AnimeVerse` (Seasonal Hub), catalog browse titles, and search queries.
- **Interactive Episode Selector**: 50-episode range pagination, search filter, Grid vs List view toggling, and full episode list/title resolution for both completed and ongoing/long-running series (AniList `nextAiringEpisode` + batched Kitsu mapping fallback, without the 500-episode cap).
- **Database-First High Performance**: Instantaneous response times (< 15ms) powered by local MongoDB caching and automated write-through fallback to AniList.
- **Unified Progress Tracking & Dynamic CTAs**: Synchronized episode tracking across `localStorage` and MongoDB Watchlist, with dynamic "Watch Episode 1" / "Continue Watching Ep X" CTAs on Anime Details, Hero, and Home.
- **Personalized Recommendations**: Contextual anime and manga recommendations with smooth horizontal snap-scroll rails.
- **Top & Seasonal Airing**: Explore all-time top-rated anime, current seasonal releases, and historical seasonal archives.
- **Character & Staff Database**: In-depth character profiles with Japanese voice actors and full production staff.
- **Auto-Expanding Pagination**: Seamless infinite browsing that dynamically fetches and caches new pages from AniList when database pages are exhausted.
- **Unified Frosted-Glass Dark UI**: Site-wide dark design system across every page and shared component — midnight-slate `#0C0E18` canvas with subtle ambient radial glow, translucent frosted-glass cards (`backdrop-blur-xl`), domain color coding (`primary` coral for anime, `purple` for manga), and full desktop/tablet/mobile responsiveness.
- **Custom Lists (`/lists`)**: Create, rank, like, and browse public or private Top 10 / thematic anime & manga lists with live debounced search, reorderable items, and quick `Add to List` buttons on detail pages. Accessible from the Navbar dropdown, Dashboard, and Profile.
- **Community Hub & Per-Episode Comments**: Unified tabbed Community panels on Anime Details (`Reviews` with default `MAL` + `AnimeVerse` toggle, and `Pulses & Theories`) and Manga Details (`Comments` + `Pulses & Theories`), plus dedicated per-episode comments on the Watch page (both normal and theater modes).
- **Watchlist Export, MAL Import & Stats Charts**: Download watchlists as JSON or formula-safe CSV, import MyAnimeList XML/JSON exports, and visualize watching progress with Recharts Donut, Top Genres, and Score Distribution charts on Dashboard and Profile.
- **Personalized Recommendations & Airing Countdowns**: Genre-affinity recommendations (`GET /api/anime/recommendations/for-me`) weighted by user favorites & ratings, plus live `nextAiringEpisode` countdown badges on Seasonal cards and Anime Details.
- **Installable PWA & Code-Split Performance**: Configured with `vite-plugin-pwa` (manifest, 192/512 icons, `NetworkOnly` API caching) and route-level `React.lazy` + vendor chunk splitting (entry chunk reduced from ~2.23 MB to `377 kB`).

## 🚀 Tech Stack

### Frontend
- **React 19** (`^19.2.0`) - Modern React UI component library with concurrent features
- **Vite 7** (`^7.2.4`) - High-performance next-generation frontend build tool (< 2.5s production bundling)
- **Tailwind CSS 3** (`^3.4.17`) - Utility-first styling with custom dark theme, glassmorphic blur, and neon glow presets
- **TipTap Rich Text Suite** (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`) - Extensible headless rich text editor powering the Otaku Pulse Studio with custom Anime Spoiler extension
- **Framer Motion 12** (`^12.23.24`) - Smooth layout transitions, Ken-Burns carousel crossfades, and parallax scroll transforms
- **React Router 7** (`^7.9.6`) - Client-side single page application routing with split landing/home routes
- **DOMPurify** (`^3.3.1`) - Ultra-fast XSS sanitizer for safe rich-text article and comment rendering
- **Heroicons 2** (`^2.2.0`) - Clean, modern SVG iconography
- **Axios 1** (`^1.13.2`) - HTTP client with request deduplication and in-memory caching
- **Artplayer 5** (`^5.4.0`) - Customizable HTML5 video player UI powering the native ad-free Watch experience
- **HLS.js 1** (`^1.7.4`) - Adaptive HTTP Live Streaming (`.m3u8`) playback engine with multi-audio and dynamic quality level switching
- **Recharts** - Responsive SVG charts for Watchlist statistics (status donut, top genres, score distribution)
- **vite-plugin-pwa** - PWA manifest generation and Workbox service worker integration

### Backend
- **Node.js & Express** - Scalable REST API framework
- **MongoDB & Mongoose** - Document database with schema indexing and database-first caching
- **Cloudinary SDK** (`^2.11.0`) - Cloud-based media management for automated optimization, storage, and programmatic cleanup
- **Multer** (`^2.5.0`) - Memory-buffer file upload middleware for direct Cloudinary streaming
- **AniList GraphQL Client** - Resilient external data provider client (`graphql.anilist.co`)
- **JWT (JSON Web Tokens)** - Stateless authentication
- **Bcrypt** - Salted password hashing
- **Express Rate Limit** - API abuse protection
- **Helmet** - Enterprise security headers

### External API & Streaming Providers
- **AniList GraphQL API v2** - High-speed, modern GraphQL catalog API for anime, manga, and characters
- **Cloudinary Media CDN** - Cloud infrastructure for blog cover art and inline rich-text images with auto-format and smart orphan pruning
- **Server 1: MegaPlay (`megaplay.buzz`)** - High-speed iframe fallback provider with Sub/Dub audio tracks
- **Server 2: ZokoAnime (`zokoanime.video`)** - Primary Tier 1 native stream extraction source (XOR deobfuscation) and iframe fallback with Auto-Skip intro/outro, Sub/Dub/HSub tracks, and custom purple accent skin
- **Server 3: AnimeEmbed (`animeembed.com`)** - Secondary Tier 2 native stream extraction source (`/internal/source` session flow) and clean unbranded iframe fallback with dynamic AniList ID mapping
- **HentaiMama (`hentaimama.io` / `hentaidoge.org`)** - Primary 18+ (`Rx` / `Hentai`) native adaptive HLS extractor with persistent slug/postId mapping, signed URL expiry refresh, and `hls-mp4` embed fallback
- **WatchHentai (`watchhentai.net` / `userfiles.net`)** - Secondary 18+ backup extractor serving multi-quality (`1080p`/`720p`/`480p`) MP4 streams with XOR media URL decoding and persistent mapping
- **AniSkip API (`api.aniskip.com`)** - Community-verified opening (OP) and ending (ED) timestamp provider powering Native player skip buttons, auto-skip, and seekbar highlight bands
- **Kitsu API (`kitsu.io`)** - Secondary episode mapping provider ensuring complete episode lists and titles for long-running series
- **MangaDex REST API (`api.mangadex.org`)** - Primary manga chapter and page metadata provider with distributed MangaDex@Home CDN direct delivery
- **MangaPill Scraper (`mangapill.com`)** - Secondary fallback content scraper ensuring comprehensive coverage on licensed Shonen Jump & mainstream manga titles

## 📦 Installation

### Prerequisites
- Node.js (v18 or higher recommended)
- MongoDB (local community edition or MongoDB Atlas)
- Cloudinary Account (free tier) for Otaku Pulse blog media uploads
- npm or yarn

### Backend Setup

1. Navigate to the `Backend` directory:
```bash
cd Backend
```

2. Install dependencies:
```bash
npm install
```

3. Configure your `.env` file:
```env
PORT=3000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/anime-site
JWT_SECRET=your_jwt_secret_key
ANILIST_API_URL=https://graphql.anilist.co
FRONTEND_URL=http://localhost:5173

# Cloudinary Media Pipeline (Otaku Pulse)
CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>
# Or discrete variables:
# CLOUDINARY_CLOUD_NAME=your_cloud_name
# CLOUDINARY_API_KEY=your_api_key
# CLOUDINARY_API_SECRET=your_api_secret

# Admin Access Controls (comma-separated email list)
ADMIN_EMAILS=admin@animeverse.com
# Optional secret token for authenticating POST /api/anime/sync-airing cron calls
CRON_SECRET=your_cron_secret_key
```

4. Seed initial catalog data (Optional but recommended):
```bash
# Seed top 1,000 anime
npm run seed:anime

# Seed top 100 manga catalog
npm run seed:manga

# Synchronize currently airing anime episodes
npm run sync:airing
```

5. Start the backend development server:
```bash
npm run dev
```

### Frontend Setup

1. Navigate to the `Frontend` directory:
```bash
cd Frontend
```

2. Install dependencies:
```bash
npm install
```

3. Configure your `.env` file:
```env
VITE_API_URL=http://localhost:3000/api
```

4. Start the frontend development server:
```bash
npm run dev
```

## 🛠️ Available Scripts

### Backend (`/Backend`)
- `npm run dev` - Start development server with Nodemon auto-reload
- `npm start` - Run production server
- `npm run seed:anime` - Batch seed top 1,000 popular anime titles from AniList into MongoDB
- `npm run seed:manga` - Batch seed top 100 popular manga titles from AniList into MongoDB
- `npm run sync:airing` - Refresh episode counts, airing statuses, and scores for currently releasing anime

### Frontend (`/Frontend`)
- `npm run dev` - Start Vite development server
- `npm run build` - Build optimized production assets in `dist/` (< 2.5s)
- `npm run preview` - Preview production build locally

## 📚 API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new account
- `POST /api/auth/login` - Authenticate user & issue JWT
- `GET /api/auth/me` - Retrieve current authenticated user profile
- `PUT /api/auth/profile` - Update user bio, avatar, and preferences

### Anime
- `GET /api/anime` - Paginated anime catalog with filters (genre, status, rating, sort)
- `GET /api/anime/search` - Advanced search and multi-filter browse with AniList auto-fallback
- `GET /api/anime/top` - Get all-time top-rated anime
- `GET /api/anime/seasonal/:year/:season` - Seasonal anime releases (e.g. `2026/winter`)
- `GET /api/anime/:id` - Full anime details (characters, voice actors, staff, recommendations)
- `GET /api/anime/:id/characters` - Anime character roster with Japanese voice actors
- `GET /api/anime/:id/recommendations` - Contextual recommendations (genre-matched fallback)
- `GET /api/anime/:id/episodes` - Complete episode list with resolved titles (AniList `streamingEpisodes`/`nextAiringEpisode` + batched Kitsu fallback)
- `GET /api/anime/:id/stream/:episode` - Resolve native HLS stream contract (MongoDB 4h cache → Zoko Tier 1 → AnimeEmbed Tier 2)
- `GET /api/anime/proxy-stream` - Zero-storage HLS streaming proxy for manifests, multi-audio playlists, WebVTT subtitles, and video segments (rate-exempt, SSRF-whitelisted)

### Manga
- `GET /api/manga` - Paginated manga catalog with database-first caching
- `GET /api/manga/search` - Search and browse manga with adult content toggles
- `GET /api/manga/top` - Top-rated manga titles
- `GET /api/manga/:id` - Full manga details, chapters, volumes, and authors
- `GET /api/manga/:id/characters` - Characters appearing in manga
- `GET /api/manga/:id/recommendations` - Related manga recommendations
- `GET /api/manga/:id/chapters` - Multi-source chapter index with 24h MongoDB caching
- `GET /api/manga/:id/chapter/:chapterNumber` - Chapter pages and prev/next metadata with 7-day TTL caching
- `GET /api/manga/proxy-image` - Zero-storage streaming proxy for protected manga CDN images (rate-exempt)

### Characters
- `GET /api/characters/:id` - Detailed character profile with about summary and anime appearances
- `GET /api/characters/:id/pictures` - High-resolution character artwork

### Watchlist
- `GET /api/watchlist` - Fetch user's personal anime watchlist
- `POST /api/watchlist` - Add anime to watchlist
- `PUT /api/watchlist/:id` - Update watched episode progress, status, or personal score
- `DELETE /api/watchlist/:id` - Remove anime from watchlist
- `GET /api/watchlist/stats` - Compute user tracking statistics (total episodes, mean score, distribution)

### Otaku Pulse (Community Blog & Discussions)
- `GET /api/pulses` - Public feed with filters (sort, tag, mediaId, search, page, limit)
- `POST /api/pulses` - Publish a new Pulse or save draft (Authenticated)
- `GET /api/pulses/:slug` - Public reader view (increments view count)
- `GET /api/pulses/id/:id` - Fetch pulse by Mongo ID (used by authoring editor)
- `PUT /api/pulses/:id` - Edit Pulse and reconcile media assets (Author only)
- `DELETE /api/pulses/:id` - Delete Pulse and purge all Cloudinary assets (Author or Admin)
- `POST /api/pulses/:id/vote` - Upvote / Downvote a Pulse (`direction: 'up' | 'down'`)
- `PATCH /api/pulses/:id/toggle-comments` - Lock/Unlock comments (Author or Admin)
- `POST /api/pulses/upload-image` - Stream image buffer to Cloudinary (Authenticated)
- `POST /api/pulses/cleanup-assets` - Clean up discarded session assets from Cloudinary (Authenticated)
- `GET /api/pulses/:id/comments` - Retrieve nested discussion tree ($O(N)$ tree structure)
- `POST /api/pulses/:id/comments` - Post root comment or nested reply up to 4 levels (Authenticated)
- `DELETE /api/pulses/:id/comments/:commentId` - Delete comment with Reddit graceful masking (Author or Admin)
- `POST /api/pulses/:id/comments/:commentId/vote` - Upvote / Downvote a comment (Authenticated)

## 🔒 Security & Performance Features

- **Database-First Caching Engine**: Over 90% of requests served directly from indexed MongoDB collections in < 15ms.
- **Stale-While-Revalidate (SWR)**: High-speed local cache return paired with background revalidation.
- **Zero-Storage Streaming Proxies (Manga & HLS Video)**: Bypasses third-party hotlink protection on demand via Node.js stream piping (`Readable.fromWeb().pipe(res)`), saving 0 bytes to server disk/DB. Manga images use a 15-slot queue with 7-day browser caching; HLS video streams use a 30-slot queue, SSRF hostname whitelist, `Range` / HTTP 206 seeking, dynamic `Origin`/`Referer` injection, `URI="..."` multi-audio manifest rewriting, `no-store` manifest headers with `&_nocache=` busting, and graceful client-abort stream cleanup.
- **Viewport-Only Lazy Loading & Concurrency Queue**: Front-end `IntersectionObserver` with a 600px buffer and a 15-slot backend concurrency queue prevents upstream CDN 429 burst rate limits during rapid scrolling.
- **Auto-Expanding Pagination**: Clean, infinite load-more flow that queries AniList on database exhaustion and persists new records automatically.
- **JWT Authentication with Security Cookies**: Protected user state with bcrypt salted hashing.
- **Enterprise Middleware & Hardening**: Helmet HTTP security headers, strict CORS origin allowlist, Express Rate Limiting (`trust proxy` aware), server-side HTML sanitization (`Backend/utils/sanitizeHtml.js`), regex escaping (`Backend/utils/escapeRegex.js`), SSRF host allowlist + 15 MB streaming cap on the manga proxy, `POST` + admin/`CRON_SECRET` auth on `sync-airing`, and atomic `$addToSet`/`$pull` vote/like updates.

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

## 🙏 Acknowledgments

- Metadata provided by the [AniList GraphQL API](https://graphql.anilist.co)
- UI Icons by [Heroicons](https://heroicons.com)
- Motion design by [Framer Motion](https://www.framer.com/motion)

---

Made with ❤️ for anime and manga fans worldwide
