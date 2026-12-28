# AnimeVerse - Full-Stack MERN Anime Tracking Platform
## Project Report

---

## 📑 Contents

- [Executive Summary](#-executive-summary)
- [Project Objectives](#-project-objectives)
- [System Architecture](#-system-architecture)
- [Database Design](#-database-design)
- [API Endpoints](#-api-endpoints)
- [Frontend Architecture](#-frontend-architecture)
- [Key Features Implementation](#-key-features-implementation)
- [UI/UX Design Principles](#-uiux-design-principles)
- [Technical Challenges & Solutions](#-technical-challenges--solutions)
- [Performance Metrics](#-performance-metrics)
- [Testing Strategy](#-testing-strategy)
- [Deployment Guide](#-deployment-guide)
- [Future Enhancements](#-future-enhancements)
- [Key Learnings](#-key-learnings)
- [References & Resources](#-references--resources)
- [Conclusion](#-conclusion)
- [Developer Information](#-developer-information)
- [Appendix](#-appendix)

---

## 📋 Executive Summary

**Project Name:** AnimeVerse - Ultimate Destination for Anime Discovery & Tracking  
**Team Members:** [Your Name]  
**Technology Stack:** MongoDB, Express.js, React.js, Node.js (MERN)  
**Project Duration:** [Start Date] - November 27, 2025  
**GitHub Repository:** https://github.com/cross-entropy0/Anime-Verse-ultimate-destination-for-anime-discovery-tracking-

### Project Overview
AnimeVerse is a comprehensive full-stack web application that allows users to discover, stream, read, track, and discuss anime and manga collections. The platform integrates with the AniList GraphQL API v2 to provide rich anime/manga metadata while implementing an intelligent database-first caching strategy with automated write-through fallback to optimize performance (< 15ms response times). It features a **hybrid ad-free native HLS video player** (`Artplayer` + `hls.js` with zero-storage streaming proxy and triple-server iframe fallback), an ad-free in-platform manga reader, and **Otaku Pulse ⚡** — a complete community blogging, rich-text authoring, and nested discussion engine with spoiler protection and Cloudinary media streaming.

---

## 🎯 Project Objectives

### Primary Goals
1. **Content Discovery & Streaming:** Enable users to browse, search, and discover anime and manga content with an ad-free native HLS/MP4 video player (with triple-server iframe fallback) and native multi-mode manga reading
2. **Community Expression & Discussions:** Provide a full-featured blogging and discussion platform (**Otaku Pulse ⚡**) with rich-text authoring, custom anime spoiler masks, and Reddit-style nested discussion trees
3. **Personal Tracking:** Provide unified watchlist and reading list functionality with deliberate-choice progress synchronization
4. **Rich Information:** Display comprehensive details including characters, voice actors, production staff, reviews, and catalog cross-links
5. **Responsive Design:** Create a modern, mobile-first dark-mode user interface with fluid animations
6. **Performance & Media Optimization:** Implement database-first caching, zero-storage manga streaming, and smart Cloudinary orphan media reconciliation

### Learning Outcomes
- Full-stack MERN development
- RESTful API design and implementation
- Third-party API integration and management
- Database modeling and optimization
- Authentication and authorization
- State management in React
- Responsive UI/UX design with Tailwind CSS

---

## 🏗️ System Architecture

### Architecture Pattern: MVC (Model-View-Controller)

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT LAYER                          │
│  React.js 19 + Vite 7 + Tailwind + Artplayer/HLS.js + TipTap │
│  (Frontend SPA running on port 5173)                        │
└──────────────────┬──────────────────────────────────────────┘
                   │ HTTP/REST API
                   │ (JSON & Multipart Form-Data)
┌──────────────────▼──────────────────────────────────────────┐
│                      SERVER LAYER                            │
│  Express.js + Node.js (Backend API on port 3000)           │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Routes → Controllers → Services → External APIs     │  │
│  │  (Auth, Rate Limiting, Cloudinary Stream, Proxy)     │  │
│  └──────────────────────────────────────────────────────┘  │
└──────┬───────────────────────┬───────────────────────┬──────┘
       │                       │                       │
┌──────▼───────────┐  ┌────────▼───────────┐  ┌────────▼───────────┐
│   DATABASE       │  │   EXTERNAL API     │  │   MEDIA CDN        │
│   MongoDB        │  │   AniList API v2   │  │   Cloudinary       │
│   (Local/Atlas)  │  │   (GraphQL Client) │  │   (Stream & Prune) │
└──────────────────┘  └────────────────────┘  └────────────────────┘
```

### Technology Stack Details

#### Frontend (React 19 + Vite 7)
- **React 19.2.0** - Modern React UI component library with concurrent features
- **React Router 7.9.6** - Client-side routing with split landing/home routes and Otaku Pulse blog routes
- **Vite 7.2.4** - High-performance next-generation frontend build tool (< 3.0s production bundling)
- **Tailwind CSS 3.4.17** - Utility-first CSS framework with custom dark theme, glassmorphic blur, and neon glow presets
- **TipTap Rich Text Suite** (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`, `@tiptap/extension-image`, `@tiptap/extension-youtube`) - Headless rich text editor with custom Anime Spoiler extension
- **DOMPurify 3.3.1** - Ultra-fast XSS sanitizer for safe HTML rendering across blog posts and comments
- **@tailwindcss/typography** - Beautiful prose styles for markdown and rich-text blogs
- **Framer Motion 12.23.24** - Motion library for layout animations, Ken-Burns crossfades, and parallax scroll transforms
- **Axios 1.13.2** - HTTP client with request deduplication and in-memory caching
- **Artplayer 5.4.0** - Customizable HTML5 video player UI for the ad-free native Watch experience
- **HLS.js 1.7.4** - Adaptive HLS (`.m3u8`) playback engine with multi-audio and dynamic quality level switching
- **Heroicons 2.2.0** - Modern SVG iconography library

#### Backend (Node.js + Express)
- **Node.js** - JavaScript runtime
- **Express 4.21.2** - Web application framework
- **MongoDB 6.12.0** - NoSQL database driver
- **Mongoose 8.9.0** - MongoDB ODM
- **Cloudinary SDK 2.11.0** - Cloud media management for stream upload and smart background orphan asset pruning
- **Multer 2.5.0** - Memory-buffer file upload middleware for direct streaming
- **JWT (jsonwebtoken 9.0.2)** - Authentication tokens
- **bcryptjs 2.4.3** - Password hashing
- **cors 2.8.5** - Cross-origin resource sharing
- **express-rate-limit 7.5.0** - Rate limiting middleware
- **helmet 7.1.0** - Security headers

#### External APIs & Providers
- **AniList GraphQL API v2** - Modern, official GraphQL API for Anime, Manga, and Characters
  - Endpoint: https://graphql.anilist.co
  - Rate Limit: 90 requests/minute
  - Capability: Single-request nested relational fetching (details + cast + staff + relations in 1 call)
- **Cloudinary Media CDN** - Fast, optimized image hosting with automated format transformation, secure uploads, and orphan asset pruning
- **MangaDex REST API** - Official manga scanlation & metadata provider
  - Endpoint: https://api.mangadex.org
  - Delivery: MangaDex@Home distributed image CDN
- **MangaPill Scraper** - High-resilience fallback content provider
  - Coverage: Comprehensive chapter indexes and image strips for licensed Shonen Jump & mainstream manga
- **Kitsu API** - Episode title mapping provider (`kitsu.io/api/edge/mappings`)
- **Video Streaming & Skip Providers (Hybrid Native Player)**
  - **ZokoAnime (`zokoanime.video`)** - Tier 1 native HLS extractor (XOR deobfuscation) & Server 2 iframe fallback
  - **AnimeEmbed (`animeembed.com`)** - Tier 2 native HLS extractor (`/internal/source` session flow) & Server 3 iframe fallback
  - **MegaPlay (`megaplay.buzz`)** - Server 1 iframe fallback (Sub/Dub)
  - **HentaiMama (`hentaimama.io`) & WatchHentai (`watchhentai.net`)** - 18+ (`Rx` / `Hentai`) native HLS & multi-quality MP4 extractors
  - **AniSkip API (`api.aniskip.com`)** - OP/ED timestamps for seekbar highlights and auto-skip

#### Development Tools
- **Nodemon 3.1.11** - Auto-restart development server
- **ESLint** - Code linting
- **Git** - Version control

---

## 💾 Database Design

### MongoDB Collections

#### 1. Users Collection
```javascript
{
  _id: ObjectId,
  username: String (unique, required),
  email: String (unique, required),
  password: String (hashed with bcrypt),
  avatar: String (URL),
  createdAt: Date,
  preferences: {
    favoriteGenres: [String],
    theme: String
  }
}
```

#### 2. Anime Collection (Cache)
```javascript
{
  _id: ObjectId,
  malId: Number (unique, indexed),
  anilistId: Number (indexed),
  title: String,
  titleEnglish: String,
  titleJapanese: String,
  synopsis: String,
  imageUrl: String,
  trailerUrl: String,
  episodes: Number,
  status: String,
  aired: { from: Date, to: Date },
  score: Number,
  scoredBy: Number,
  rank: Number,
  popularity: Number,
  genres: [String],
  themes: [String],
  demographics: [String],
  studios: [String],
  year: Number,
  season: String,
  lastUpdated: Date (for cache invalidation)
}
```

#### 3. Manga Collection (Cache)
```javascript
{
  _id: ObjectId,
  malId: Number (unique, indexed),
  title: String,
  titleEnglish: String,
  synopsis: String,
  imageUrl: String,
  type: String,
  chapters: Number,
  volumes: Number,
  status: String,
  score: Number,
  genres: [String],
  authors: [{ malId: Number, name: String }],
  lastUpdated: Date
}
```

#### 4. Character Collection (Cache)
```javascript
{
  _id: ObjectId,
  malId: Number (unique, indexed),
  name: String,
  nameKanji: String,
  about: String,
  imageUrl: String,
  favorites: Number,
  animeAppearances: [{
    malId: Number,
    title: String,
    role: String
  }],
  voiceActors: [{
    malId: Number,
    name: String,
    imageUrl: String,
    language: String
  }],
  lastUpdated: Date
}
```

#### 5. Watchlist Collection
```javascript
{
  _id: ObjectId,
  userId: ObjectId (ref: 'User', indexed),
  malId: Number (indexed),
  animeData: {
    title: String,
    imageUrl: String,
    episodes: Number
  },
  status: String (watching/completed/plan-to-watch/dropped),
  episodesWatched: Number,
  userRating: Number (0-10),
  isFavorite: Boolean,
  isManga: Boolean,
  startedAt: Date,
  completedAt: Date,
  createdAt: Date,
  updatedAt: Date
}
// Compound unique index: { userId: 1, malId: 1, isManga: 1 }
```

### 6. MangaChapterIndex Schema (`mangachapterindexes`)
```javascript
{
  malId: Number (required, unique, indexed),
  provider: String ('mangadex' | 'mangapill', default: 'mangadex'),
  totalChapters: Number (default: 0),
  chapters: [
    {
      id: String (required),
      chapter: String (required),
      title: String,
      volume: String,
      date: Date
    }
  ],
  lastUpdated: Date (default: Date.now, 24-hour cache invalidation)
}
// Unique index: { malId: 1 }
```

### 7. MangaChapterPages Schema (`mangachapterpages`)
```javascript
{
  mangaId: Number (required, indexed),
  chapter: String (required, indexed),
  totalPages: Number (default: 0),
  provider: String ('mangadex' | 'mangapill', default: 'mangadex'),
  pages: [
    {
      pageNumber: Number (required),
      rawCdnUrl: String (required),
      proxyUrl: String
    }
  ],
  createdAt: Date (default: Date.now, TTL index: 604800s - 7 days)
}
// Compound index: { mangaId: 1, chapter: 1 }
// TTL auto-expiry index: { createdAt: 1 }, expireAfterSeconds: 604800
```

### 8. AnimeStreamCache Schema (`animestreamcaches`)
```javascript
{
  malId: Number (required, indexed),
  episode: Number (required, indexed),
  track: String ('sub' | 'dub', default: 'sub'),
  provider: String ('zoko' | 'animeembed' | 'hentaimama' | 'watchhentai', required),
  data: Mixed (required - normalized stream contract, sources, expiresAt, subtitles, intro/outro),
  createdAt: Date (default: Date.now, TTL index: 14400s - 4 hours)
}
// Compound unique index: { malId: 1, episode: 1, track: 1 }
// TTL auto-expiry index: { createdAt: 1 }, expireAfterSeconds: 14400
```

### 9. StreamProviderMapping Schema (`streamprovidermappings`)
```javascript
{
  malId: Number (required, indexed),
  provider: String ('hentaimama' | 'watchhentai', required),
  status: String ('matched' | 'not_found', default: 'matched'),
  slug: String (resolved provider series slug),
  seriesUrl: String,
  episodes: Map<String, String> (episodeNumber -> postId / playerUrl),
  confidence: Number (fuzzy match score),
  negativeExpiresAt: Date (6-hour negative cache for not_found entries),
  createdAt: Date,
  updatedAt: Date
}
// Compound unique index: { malId: 1, provider: 1 }
```

### 9. Pulse Schema (`pulses`)
```javascript
{
  title: String (required, trim, max: 180),
  slug: String (required, unique, indexed, lowercase),
  excerpt: String (trim, max: 320),
  content: String (required, rich-text HTML),
  coverImage: {
    url: String,
    publicId: String
  },
  author: ObjectId (ref: 'User', required, indexed),
  tags: [String] (lowercase, indexed),
  relatedMedia: [
    {
      mediaId: Number (required),
      mediaType: String (enum: ['anime', 'manga'], required),
      title: String,
      coverImage: String
    }
  ],
  hasSpoilers: Boolean (default: false),
  commentsEnabled: Boolean (default: true),
  readingTimeMinutes: Number (default: 1),
  status: String (enum: ['draft', 'published'], default: 'published', indexed),
  views: Number (default: 0),
  pulseScore: Number (default: 0, indexed),
  upvotes: [ObjectId (ref: 'User')],
  downvotes: [ObjectId (ref: 'User')],
  createdAt: Date,
  updatedAt: Date
}
// Unique index: { slug: 1 }
// Compound indexes:
//   { status: 1, pulseScore: -1, createdAt: -1 } (Feed ranking)
//   { author: 1, status: 1, updatedAt: -1 } (Author dashboard)
//   { 'relatedMedia.mediaId': 1, status: 1 } (Catalog cross-linking)
//   { tags: 1, status: 1 } (Tag filtering)
```

### 10. PulseComment Schema (`pulsecomments`)
```javascript
{
  pulseId: ObjectId (ref: 'Pulse', required, indexed),
  author: ObjectId (ref: 'User', required),
  parentId: ObjectId (ref: 'PulseComment', default: null, indexed),
  content: String (required, max: 2000),
  depth: Number (default: 0, min: 0, max: 4),
  pulseScore: Number (default: 0),
  upvotes: [ObjectId (ref: 'User')],
  downvotes: [ObjectId (ref: 'User')],
  isDeleted: Boolean (default: false),
  createdAt: Date,
  updatedAt: Date
}
// Compound indexes:
//   { pulseId: 1, parentId: 1, createdAt: 1 }
//   { pulseId: 1, pulseScore: -1, createdAt: 1 }
```

### Indexing Strategy
- **malId**: Indexed in all cache collections (`Anime`, `Manga`, `MangaChapterIndex`) for fast lookups (< 15ms)
- **anilistId**: Indexed in `Anime` collection for instant cross-provider resolution in Server 3 (AnimeEmbed)
- **userId + malId**: Compound unique index in Watchlist for data integrity
- **mangaId + chapter**: Compound index in `MangaChapterPages` for instant page retrieval
- **createdAt (TTL)**: MongoDB auto-expiring indexes in `MangaChapterPages` (7-day TTL) and `AnimeStreamCache` (4-hour TTL) for zero-maintenance cache cleanup
- **malId + episode + track**: Compound unique index on `AnimeStreamCache` for sub-50ms native stream resolution
- **slug**: Unique index on `Pulse` for instantaneous reader lookup by URL slug
- **status + pulseScore + createdAt**: Compound index on `Pulse` powering Trending, Top, and Latest feed queries
- **author + status**: Compound index on `Pulse` for author's private draft and published dashboard tabs
- **pulseId + parentId**: Compound index on `PulseComment` enabling linear O(N) nested tree assembly
- **status**: Indexed in Watchlist for efficient filtering
- **lastUpdated**: Used for 24-hour revalidation in `MangaChapterIndex`

---

## 🔌 API Endpoints

### Authentication Routes (`/api/auth`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/register` | Register new user | No |
| POST | `/login` | Login user | No |
| POST | `/logout` | Logout user | No |
| GET | `/me` | Get current user | Yes |
| PUT | `/profile` | Update profile | Yes |

### Anime Routes (`/api/anime`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get all anime (paginated) | No |
| GET | `/search?q=query` | Search anime | No |
| GET | `/top` | Get top-rated anime | No |
| GET | `/random` | Get random anime | No |
| GET | `/seasonal/:year/:season` | Get seasonal anime | No |
| GET | `/:id` | Get anime details | No |
| GET | `/:id/characters` | Get characters | No |
| GET | `/:id/staff` | Get staff | No |
| GET | `/:id/pictures` | Get pictures | No |
| GET | `/:id/recommendations` | Get recommendations | No |
| GET | `/:id/reviews` | Get reviews | No |
| GET | `/:id/episodes` | Get full episode list (AniList + batched Kitsu fallback) | No |
| GET | `/:id/stream/:episode?track=sub` | Resolve native HLS stream contract (4h cache → Zoko → AnimeEmbed) | No |
| GET | `/proxy-stream?url=...` | Zero-storage HLS streaming proxy (manifests, subs, chunks; rate-exempt) | No |

### Manga Routes (`/api/manga`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Browse manga | No |
| GET | `/search?q=query` | Search manga | No |
| GET | `/top` | Get top manga | No |
| GET | `/random` | Get random manga | No |
| GET | `/:id` | Get manga details | No |
| GET | `/:id/characters` | Get characters | No |
| GET | `/:id/pictures` | Get pictures | No |
| GET | `/:id/recommendations` | Get recommendations | No |
| GET | `/:id/chapters` | Get multi-source chapter list (24h cache) | No |
| GET | `/:id/chapter/:chapterNumber` | Get chapter pages & navigation (7d TTL cache) | No |
| GET | `/proxy-image?url=...` | Zero-storage streaming proxy for protected CDN images | No |

### Watchlist Routes (`/api/watchlist`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get user's watchlist | Yes |
| POST | `/` | Add to watchlist | Yes |
| PUT | `/:id` | Update watchlist item | Yes |
| DELETE | `/:id` | Remove from watchlist | Yes |
| GET | `/stats` | Get user statistics | Yes |

### Character Routes (`/api/characters`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/:id` | Get character details | No |
| GET | `/:id/anime` | Get anime appearances | No |
| GET | `/:id/pictures` | Get character pictures | No |

### Otaku Pulse Routes (`/api/pulses`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get pulses feed with sort/tag/search filters | No |
| POST | `/` | Create a new Pulse or save draft | Yes |
| GET | `/:slug` | Get pulse by slug for public reader (increments views) | No |
| GET | `/id/:id` | Get pulse by Mongo ID for author studio | Yes |
| PUT | `/:id` | Update pulse and reconcile media assets | Yes (Author) |
| DELETE | `/:id` | Delete pulse and purge associated Cloudinary assets | Yes (Author/Admin) |
| POST | `/:id/vote` | Atomic upvote / downvote on a pulse | Yes |
| PATCH | `/:id/toggle-comments` | Enable or disable discussions on a pulse | Yes (Author/Admin) |
| POST | `/upload-image` | Upload image buffer directly to Cloudinary CDN | Yes |
| POST | `/cleanup-assets` | Clean up uncommitted/discarded draft uploads | Yes |
| GET | `/:id/comments` | Retrieve nested discussion tree (O(N) tree builder) | No |
| POST | `/:id/comments` | Post root comment or nested reply (depth up to 4) | Yes |
| DELETE | `/:id/comments/:commentId` | Delete comment with Reddit-style graceful masking | Yes (Author/Admin) |
| POST | `/:id/comments/:commentId/vote` | Atomic upvote / downvote on a comment | Yes |

---

## 🎨 Frontend Architecture

### Page Structure (25+ Pages)

#### Public Pages
1. **Cinematic Landing Page (`/`)** - Multi-scene 4K Sakuga video hero showcase, live UI mockups, feature comparison matrix, and deep anime background scenery with parallax scrolling
2. **Home Stream Catalog (`/home`)** - Dedicated streaming catalog feed, Ken-Burns crossfade Spotlight carousel, Continue Watching shelf with 1-click resume, and trending manga shelf
3. **Browse Anime (`/browse`)** - Advanced filterable grid with the comprehensive 46-genre collapsible taxonomy
4. **Browse Manga (`/manga`)** - Manga discovery page with 46-genre filter and 18+ adult scope toggles
5. **Anime Details (`/anime/:id`)** - Comprehensive anime metadata, voice actors, staff, reviews, and dynamic "Watch" CTAs
6. **Watch Page (`/watch/:id/:episode?`)** - Embedded streaming video player with dual servers, theater & cinema modes, interactive episode selector, progress sync, and 18+ adult warning notice
7. **Manga Details (`/manga/:id`)** - Detailed manga overview, chapter/volume statistics, author credits, and related community Pulses
8. **Character Details (`/character/:id`)** - Character biography, high-resolution artwork gallery, and anime appearances
9. **Search Results (`/search`)** - Unified live search for anime and manga with query-matched tab titles
10. **Seasonal Hub (`/seasonal`)** - Seasonal archives and upcoming releases with reactive tab title updating
11. **Random Discovery (`/random`)** - Instant randomized anime suggestions with rolling dice animations
12. **Otaku Pulse Community Feed (`/pulse`)** - Public community blogging hub with Hero spotlight carousel, tag filter rail, sort tabs (Trending, Top, Latest), real-time search, and reading times
13. **Otaku Pulse Reader (`/pulse/:slug`)** - Immersive reader experience with DOMPurify sanitization, interactive Anime Spoiler mask click-to-reveal, author bio card, social share, voting widget, and threaded discussions
14. **Login (`/login`)** - User authentication
15. **Register (`/register`)** - New user registration

#### Protected Pages (Authentication Required)
16. **Dashboard (`/dashboard`)** - User overview with tracking statistics and distribution charts
17. **Watchlist (`/watchlist`)** - Personal anime/manga tracking library with progress sync
18. **Profile (`/profile`)** - User settings, avatar customization, and viewing history
19. **Pulse Studio (`/pulse/write`, `/pulse/edit/:id`)** - Headless TipTap rich text studio with custom Anime Spoiler extension, sticky toolbar, bubble menu, slash `/` commands, Cloudinary cover drag-and-drop, and 5-second `localStorage` draft protection
20. **My Pulses Dashboard (`/pulse/my-pulses`)** - Author management hub with status filtering (All, Published, Drafts), comment locking toggles, edit shortcuts, and article deletion

### Component Architecture

#### Reusable Components (35+ Components)
- **Navbar (Option B: Floating Island Capsule)** - Floating glass pill navigation with dynamic backdrop blur (`backdrop-blur-2xl`), rich mega-card dropdowns with icons, `⚡ Otaku Pulse` pills, global `⌘K` shortcut live search, dice shortcut, and authenticated user card
- **CollapsibleGenreFilter** - Reusable 46-genre filter component with popular pills upfront, smooth expand/collapse toggle, and auto-expansion on niche genres
- **TitleManager** - Centralized route listener that automatically synchronizes browser tab `<title>` on route navigation
- **TipTapStudio** - Container for rich text editing, file upload listeners, and autosave syncing
- **StickyToolbar** - Fixed formatting toolbar with reactive mark toggling and video/image inserters
- **EditorBubbleMenu** - Floating selection menu for formatting highlights without mouse travel
- **SlashCommandMenu** - Notion-style slash `/` command quick insertion menu with dynamic cursor positioning
- **PulseVoting** - Reddit-style upvote/downvote widget with optimistic count updates
- **PulseCommentSection** - Threaded discussion tree manager with collapse toggles and lock indicators
- **PulseCommentItem** - Recursive comment renderer with depth limiters and graceful deletion masks
- **PulseCard** - Rich article preview card with author byline, spoiler tags, read times, and voting
- **PulseHeroSpotlight** - Animated gradient spotlight banner showcasing top community pulses
- **RelatedPulsesSection** - Catalog cross-linking section embedded in anime and manga details pages
- **Footer** - Site information and links
- **NativePlayer** - Ad-free Artplayer + Hls.js player consuming proxied HLS streams with adaptive quality switcher + live quality badge, multi-audio track switcher (`hls.audioTracks`), multi-track subtitle switcher with local `.vtt`/`.srt` upload and size/box/offset controls, AniSkip OP/ED seekbar highlights and manual/auto-skip, resume playback prompt, persisted preferences, hotkeys (`M`, `C`, ±10s) + 2× fast-forward, and automatic server failover
- **VideoPlayer** - Embedded iframe fallback player wrapper with unified postMessage router, container fullscreen sync, and failover banner
- **ServerSwitcher** - Hybrid 4-option switcher (`AnimeVerse Native [AD-FREE]`, Server 1: MegaPlay, Server 2: Zoko, Server 3: AnimeEmbed) with Sub/Dub/HSub audio tracks and persistent `localStorage` selection
- **PlayerControls** - Prev/Next navigation, Auto-Next, server-aware Auto-Skip toggle (indicating Native vs Zoko/embed support), Theater mode, Lights on/off, and Fullscreen toggles
- **EpisodeSelector** - 50-episode tab pagination, Grid/List view toggle, real episode titles, search filter, and active/watched indicators
- **CinemaOverlay** - High z-index backdrop overlay (`z-[60]`) dimming the viewport and fixed navbar for distraction-free viewing
- **AdultStreamNotice** - Collapsible 18+ adult streaming warning banner with safe navigation toggles
- **RelatedAnimeList** - Horizontal snap-scroll rail with chevron controls for recommendations
- **AnimeCard** - Anime thumbnail with quick actions
- **MangaCard** - Manga thumbnail display
- **CharacterCard** - Character display with VA info
- **Carousel** - Horizontal scrolling component
- **ImageGallery** - Lightbox image viewer
- **AddToWatchlistModal** - Watchlist management modal
- **InfoSidebar** - Anime/manga information panel
- **Loader** - Loading spinner/skeleton
- **Toast** - Success/error notifications
- **ProtectedRoute** - Route guard for authentication
- **ErrorBoundary** - Error handling wrapper
- **SearchAutocomplete** - Live debounced search suggestions dropdown with poster art, score, format badges, and keyboard navigation (`⌘K` badge)
- **FilterBar** - Content filtering controls

### State Management

#### Context API Pattern
```javascript
// AuthContext - Global authentication state
{
  user: Object | null,
  isAuthenticated: Boolean,
  loading: Boolean,
  login: Function,
  register: Function,
  logout: Function,
  updateUser: Function
}

// ThemeContext - UI theme preferences
{
  theme: 'dark' | 'light',
  toggleTheme: Function
}
```

#### Custom Hooks
- **`useDocumentTitle(title, options)`** - Dynamically manages browser tab `<title>` across SPA routes and asynchronous data loads with brand suffixing.

#### Local Component State (useState & useMemo)
- Form inputs and validation
- Modal and dropdown visibility
- Ken-Burns carousel slide indexing & hover pause
- Parallax scroll transforms (`useScroll`, `useTransform`)
- Filter selections & active genres

### Routing Strategy
```javascript
// React Router v7 configuration (Split Landing & Home Architecture)
<Router>
  <TitleManager />
  <div className="min-h-screen bg-dark-100 flex flex-col">
    <Navbar />
    <main className="flex-1 pt-20 sm:pt-24">
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/home" element={<Home />} />
        <Route path="/browse" element={<Browse />} />
        <Route path="/anime/top" element={<TopAnime />} />
        <Route path="/anime/:id" element={<AnimeDetails />} />
        <Route path="/watch/:id" element={<Watch />} />
        <Route path="/watch/:id/:episode" element={<Watch />} />
        <Route path="/seasonal" element={<Seasonal />} />
        <Route path="/random" element={<Random />} />
        <Route path="/manga" element={<MangaBrowse />} />
        <Route path="/manga/top" element={<TopManga />} />
        <Route path="/manga/:id" element={<MangaDetails />} />
        
        {/* Protected Routes */}
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        } />
      </Routes>
    </main>
  </div>
</Router>
```

---

## 🚀 Key Features Implementation

### 1. Database-First Caching & Auto-Expanding Fallback System

**Objective:** Sub-15ms response times, zero reliance on fragile third-party scrapers, and resilience against external rate limits.  
**Solution:** Database-First multi-tier architecture with MongoDB caching, Stale-While-Revalidate (SWR), and AniList GraphQL write-through expansion.

#### Cache Strategy
```javascript
// High-Speed MongoDB Indexed Collections
ANIME: Database-First (< 15ms)
MANGA: Database-First (< 15ms)
CHARACTER: Database-First (< 15ms)
RECOMMENDATIONS: Local genre-affinity fallback + embedded GraphQL
PICTURES: High-resolution CDN URLs
```

#### Cache & Pagination Flow (Option A)
1. **Database-First Check:** Incoming query checks local indexed MongoDB collections.
2. **Instant Cache Hit (< 15ms):** If matches exist in MongoDB, return immediately.
3. **Auto-Expanding Fallback:** If page results are exhausted in MongoDB (e.g. browsing page 6+), dynamically query AniList GraphQL API for that exact page.
4. **Write-Through Upsert:** Automatically persist newly fetched titles into MongoDB using `findOneAndUpdate({ malId }, data, { upsert: true })`.
5. **Continuous Growth:** The database organically expands its catalog on every unique browse or search query without duplication.

### 2. Rate Limiting & GraphQL Optimization

#### Backend Rate Limiting
```javascript
// Express rate limiter
windowMs: 1 minute
max: 100 requests per IP
```

#### AniList GraphQL Efficiency
```javascript
// Single-call efficiency replaces multi-second waterfalls
ENDPOINT: https://graphql.anilist.co
RATE_LIMIT: 90 requests/minute
REQUEST_TIMEOUT: 8 seconds
CAPABILITY: Fetches main metadata, characters, Japanese voice actors, and staff in a single GraphQL query
```

#### Instant Details Rendering
```javascript
// Anime Details page load sequence
1. Main anime data + embedded cast (0 - 15ms from MongoDB)
2. Asynchronous background revalidation (SWR) if cache exceeds TTL
3. Sub-resources render without sequential waterfall bottlenecks
```

### 3. Authentication System

#### JWT Token Flow
```javascript
// Registration
1. Hash password with bcrypt (10 salt rounds)
2. Create user in MongoDB
3. Generate JWT token (30-day expiration)
4. Store token in localStorage
5. Return user data

// Login
1. Verify email exists
2. Compare password with bcrypt
3. Generate JWT token
4. Return token + user data

// Protected Routes
1. Extract token from Authorization header
2. Verify JWT signature
3. Attach user to req.user
4. Proceed to route handler
```

#### Frontend Auth State
```javascript
// Persistent authentication
1. Check localStorage on app mount
2. Verify token with backend
3. Set authentication state
4. Redirect to protected routes
```

### 4. Watchlist Management

#### Features
- **Multiple Status Types:**
  - 🔵 Watching/Reading (Blue)
  - ✅ Completed (Green)
  - 📌 Plan to Watch/Read (Orange)
  - 💔 Dropped (Red)

- **Progress Tracking:**
  - Episodes watched / Total episodes
  - Chapters read / Total chapters
  - Progress bar visualization (capped at 100%)

- **User Ratings:** 0-10 scale with star display

#### Database Operations
```javascript
// Add to watchlist
1. Check for existing entry (unique: userId + malId)
2. Fetch anime/manga data from cache or API
3. Store with animeData snapshot
4. Background fetch if uncached
5. Return updated watchlist

// Auto-repair on fetch
1. Detect missing/incomplete animeData
2. Fetch from MongoDB cache
3. Update database entry
4. Return repaired data
```

### 5. Responsive Design

#### Mobile-First Approach
```css
/* Tailwind breakpoints */
sm: 640px   (Small tablets)
md: 768px   (Tablets)
lg: 1024px  (Laptops)
xl: 1280px  (Desktops)
2xl: 1536px (Large screens)

/* Grid patterns */
Mobile: 1 column
Tablet: 2-3 columns
Desktop: 4-5 columns
```

#### Optimizations
- Lazy loading images with Intersection Observer
- Collapsible sections on mobile
- Touch-friendly controls
- Adaptive navigation

### 6. Search & Discovery

#### Search Implementation
```javascript
// Multi-field search
- Title (English, Japanese, Romaji)
- Genres
- Studios
- Demographics

// Search debouncing: 300ms delay
// Autocomplete suggestions
// Real-time results
```

#### Filter Options
- Genre (Action, Romance, Fantasy, etc.)
- Year (1960-2025)
- Season (Winter, Spring, Summer, Fall)
- Status (Airing, Completed, Upcoming)
- Type (TV, Movie, OVA, Special)
- Rating (G, PG, PG-13, R, R+)

### 7. User Dashboard

#### Statistics Display
- Total anime watched
- Total episodes viewed
- Average rating given
- Time spent watching (calculated)
- Favorite genres
- Completion rate

#### Continue Watching Section
- Recently started anime
- Progress bars
- Quick access to next episode
- Status badges

#### Recently Completed
- Last 5 completed shows
- Ratings display
- Review links

### 8. Hybrid Ad-Free Native HLS Player & Triple-Server Fallback (`/watch`)

**Objective:** Replace ad-heavy third-party iframe embeds with an independent, ad-free in-platform HLS player while preserving existing embed servers as a zero-downtime fallback.  
**Solution:** A decoupled backend extraction pipeline (`Backend/services/streaming/`), a 4-hour MongoDB TTL stream cache (`AnimeStreamCache`), a zero-storage Express HLS proxy (`streamingController.js`), and a React `NativePlayer.jsx` component built on **Artplayer 5 + Hls.js 1** — paired with the legacy triple-server iframe player (`VideoPlayer.jsx`) for guaranteed availability.

#### Hybrid Streaming & Extraction Architecture
- **AnimeVerse Native (Default Primary — `AD-FREE`):**
  - **Tier 0 (`AnimeStreamCache`):** Compound-indexed 4-hour MongoDB TTL cache (`malId + episode + track`) serving repeat requests in < 50ms, with automatic expiry re-extraction when a signed CDN URL (`expiresAt`) is within 5 minutes of expiring.
  - **Tier 1 (`zokoExtractor.js`):** Decodes ZokoAnime's `window.__P` payload via XOR deobfuscation (`otaku-embed-v1`) to extract master `.m3u8` URLs and WebVTT subtitles.
  - **Tier 2 (`animeEmbedExtractor.js`):** Fetches session tokens from AnimeEmbed and resolves adaptive HLS sources via `/internal/source?session=...` using `anilistId`.
  - **Adult Fast-Path & Fallback (`hentaiMamaExtractor.js` & `watchHentaiExtractor.js`):**
    - For `isAdult` / `Rx` / `Hentai` titles, `streamManager.js` routes directly to **HentaiMama** (adaptive HLS via `hentaidoge.org` with `dt_embed=hls` / `hls-mp4` fallback and signed URL `expiresAt` parsing) → **WatchHentai** (multi-quality `1080p`/`720p`/`480p` MP4 via `userfiles.net` with `whDecodeMediaUrl` XOR decoding) before trying standard embed tiers, avoiding 8s+ embed timeouts.
    - Both extractors use persistent MongoDB slug/episode caching (`StreamProviderMapping`) with normalized fuzzy title matching (`0.78` threshold, sequel/number mismatch penalty, year tie-breaker), 1× transient retries, structured error codes, and 6-hour negative caching (`not_found`).
  - **Intro / Outro Enrichment (`aniSkipService.js`):** Fetches OP/ED intervals from the AniSkip API (`types[]=op&types[]=ed`, 4s timeout, graceful fallback) and persists them inside `AnimeStreamCache` alongside each resolved stream.
  - **Native Player Controls & Customization (`NativePlayer.jsx`):**
    - **Adaptive HLS & Direct MP4 Playback:** Supports both adaptive `.m3u8` streams (`hls.js` + dynamic `hls.levels` selector) and multi-quality direct `.mp4` streams (`sources[]` quality switching + `Accept-Ranges: bytes` seeking), paired with a clickable control-bar quality badge (`Auto · 1080p`, `720p`, etc.).
    - **Audio Track Switcher:** Exposes multi-audio tracks from `hls.audioTracks` inside Artplayer settings when `> 1` track is available, with `localStorage` language persistence.
    - **Subtitle Switcher & Controls:** Multi-track selector (`Off` + all available WebVTT tracks), local `.vtt`/`.srt` file upload, **Subtitle Size** (`Small` / `Normal` / `Large` / `XL`), **Subtitle Box** background toggle, built-in **Subtitle Offset** (`subtitleOffset: true`), and `localStorage` preference persistence.
    - **Skip Intro / Outro & Seekbar Highlights:** Renders shaded OP (purple) and ED (amber) range bands plus tooltip markers on the progress bar, with both instant auto-skip (when `Auto-Skip` is ON) and a floating manual `"Skip Intro"` / `"Skip Outro"` button (when OFF).
    - **Resume Playback & Preferences:** Saves playback position per `(malId, episode)` every ~3s in `watchStorage.js`, prompts with a dismissible `"Resume from MM:SS?"` bar when returning mid-episode, and persists volume/muted state across episodes.
    - **Hotkeys & Gestures:** `←`/`→` seek ±10s (`Artplayer.SEEK_STEP = 10`), `M` (mute/unmute), `C` (toggle subtitles), and hold-for-2× fast-forward (`fastForward: true`).
  - **Server-Aware Auto-Skip UI (`PlayerControls.jsx`):** Reflects actual support per server (`Native` active, `Zoko` `?asi=` hint, `MegaPlay`/`AnimeEmbed` cross-origin embed note).
  - **Zero-Storage Streaming Proxy (`GET /api/anime/proxy-stream`):**
    - Exempt from `apiLimiter` in `Backend/server.js` with a dedicated 30-slot concurrency limiter and strict SSRF hostname whitelist (`ALLOWED_STREAM_HOSTS`).
    - Injects upstream `Origin` and `Referer` headers via a per-host header map (`UPSTREAM_HOST_HEADERS`) to bypass CDN hotlink `403` blocks (covering Zoko, AnimeEmbed, HentaiMama/`hentaidoge.org`, and WatchHentai/`userfiles.net`).
    - Rewrites master/sub-playlist manifests on the fly — including `#EXT-X-MEDIA` / `#EXT-X-KEY` / `#EXT-X-MAP` `URI="..."` attributes for multi-audio releases and all segment URLs — with `no-store` headers and `&_nocache=` query parameters to defeat browser disk-caching of failed responses.
    - Pipes video/audio segments (`.ts`/`.ts.jpg`/`.aac`/`.m4s`) and direct `.mp4` streams directly to clients with `Accept-Ranges: bytes` / HTTP `206` seeking support and client-abort stream cleanup (0 bytes stored on disk).
- **Existing Iframe Fallbacks (Guaranteed Uptime):**
  - **Server 1: MegaPlay (`megaplay.buzz`):** HLS iframe fallback using MAL IDs (`/stream/mal/:id/:ep/:lang`) with `sub` and `dub` tracks.
  - **Server 2: ZokoAnime (`zokoanime.video`):** Feature-rich iframe fallback supporting custom accent (`color=8B5CF6`), Auto-Skip (`asi=1`), `autonext=1`, and `sub`/`dub`/`hsub` tracks.
  - **Server 3: AnimeEmbed (`animeembed.com`):** Clean unbranded iframe fallback using dynamic `anilistId` resolution with automatic DB backfill.
- **Persistence & Cyclical Server Switching (`S`):** `watchStorage.js` persists all 4 choices (`native`, `server1`, `server2`, `server3`) in `localStorage`. Pressing <kbd>S</kbd> cycles `native → server1 → server2 → server3 → native`, sanitizing Zoko-exclusive `hsub` back to `sub` when switching away from Server 2.
- **Automated Error Recovery & Failover:** `NativePlayer.jsx` attempts HLS network/media recovery on fatal errors, and falls back to iframe servers when stream extraction or initialization fails.

#### Full Episode List & Title Resolution Engine
- **AniList GraphQL (`episodes`, `status`, `nextAiringEpisode`, `streamingEpisodes`):** Derives true aired counts for ongoing series (e.g., *One Piece*: `nextAiringEpisode.episode - 1` = **1180**) instead of defaulting unknown totals to `12`, parses actual episode numbers from `streamingEpisodes` titles, and filters out out-of-season entries above the known episode count (e.g., keeping *Solo Leveling* S1 at `12`).
- **Batched Kitsu API Mapping Fallback:** Queries `kitsu.io/api/edge/mappings` with `sort=number` in batches of 8 (removing the former 500-episode cap; safety cap 2500) and merges Kitsu + AniList titles into a continuous `1..N` list with TTL caching (1h for ongoing, 24h for completed).
- **Frontend Count Safety:** `Watch.jsx` derives `totalEpisodes` from `anime.episodes` or `episodeList.length` (never from the URL `episode` param), preventing URL-driven truncation or inflation in `EpisodeSelector.jsx`.

#### Viewing Layouts & Responsive Modes
1. **Default Mode (2-Column Desktop):**
   - 70% left column: Episode header, 16:9 player, server switchers, player controls, synopsis, and horizontal recommendations rail.
   - 30% right column: Sticky episode selector card with range tabs and search filter.
2. **Theater Mode (YouTube Style):**
   - Player expands to maximum container width (`w-full max-h-[82vh] aspect-video mx-auto`) allowing full-width viewing while preventing top clipping beneath the fixed 64px navbar.
   - Controls and episode selector dynamically reposition below the player.
3. **Lights-Off Mode (Cinema Experience):**
   - Fullscreen backdrop overlay with elevated `z-[60]` covers the viewport and completely dims the fixed navbar (`z-50`).
   - The active video player shines unobscured at `z-[70]` with a vibrant purple glow shadow (`shadow-[0_0_80px_rgba(139,92,246,0.55)]`).

#### Interactive Episode Selector
- **50-Episode Range Tabs:** Fast pagination for massive anime (e.g., *One Piece* 1000+ eps) with auto-tab switching based on current episode.
- **Grid vs List View Switcher:** Toggle between compact numbered grid tiles and detailed vertical list rows displaying full episode titles.
- **Persistent Watched Styling:** Visual checkmark badge `✓` and dimmed pale styling (`bg-dark-300/40 text-gray-500`) for completed episodes.
- **Movie Adaptation:** Automatically detects feature films (`anime.type === 'Movie'` or `episodes === 1`), hiding episode tabs and Prev/Next buttons in favor of a single `"Play Full Movie"` action.

#### Cross-Site CTAs & Progress Synchronization
- **85% Completion Detection:** Listens to iframe `watching-log` / `ended` events to automatically mark episodes as watched.
- **Dual-Layer Persistence:** Local guest tracking in `watchStorage.js` (`localStorage`) and remote account synchronization via `watchlistService.updateProgress`.
- **Contextual CTAs:** Dynamic "Watch Episode 1" / "Continue Watching Ep X" primary action buttons wired directly into `AnimeDetails.jsx`, `Hero.jsx`, and `Home.jsx`.
- **Keyboard Shortcuts:** Quick hotkey navigation: `N` (Next), `P` (Prev), `S` (Switch Server), `T` (Theater), `L` (Lights), `F` (Fullscreen), and `Esc` (Exit Cinema).

---

### 9. Floating Island Capsule Navbar & Command-K Search Engine
- **Floating Island Architecture (Option B):** Detached, rounded pill capsule (`rounded-full mx-auto max-w-7xl top-3`) with dynamic frosted glassmorphism (`backdrop-blur-2xl bg-[#0B0C15]/80`). Elevation transitions add a subtle bottom ambient accent line on scroll (`border-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.7)]`).
- **Interactive Mega-Dropdown Cards:** Replaces standard text dropdowns with rich glass cards featuring icon tiles, descriptive subtitles, and badges (`[HOT]`, `[ROLL]`, `[POPULAR]`) for both Anime and Manga catalogs.
- **Global `⌘K` / `Ctrl+K` Keyboard Hotkey:** Global event listener automatically focuses the search input when the user presses `Cmd+K` or `Ctrl+K` anywhere on the site, coupled with a keyboard shortcut badge inside the search capsule.
- **Random Anime Dice Tool:** Dedicated 1-click randomized discovery shortcut with 45° hover rotation that routes instantly to `/random`.
- **Authenticated VIP Profile Card:** Displays the user avatar with an emerald online status dot, username, "AnimeVerse Member" tier badge, quick library links, and styled logout action.

---

### 10. Multi-Scene 4K Sakuga Video Showcase & Parallax Hero (`/`)
- **4 Curated Sakuga Video Loops:** Integrated high-bitrate video loops from iconic anime battles (*Demon Slayer*, *Jujutsu Kaisen*, *Frieren: Beyond Journey's End*, *Attack on Titan*) with instant 4K poster fallbacks.
- **Decoupled Progress Timer:** Resolved React 19 StrictMode double-execution issues by decoupling the scene progress timer from the scene advancement trigger.
- **Deep Anime Parallax Scenery:** Utilizes Framer Motion's `useScroll` and `useTransform` to drive multi-speed vertical depth across background anime artwork layers (`y: -80px` to `+100px`).
- **Interactive Feature Matrix:** Comprehensive comparison table and live animated UI mockups showcasing platform streaming advantages.

---

### 11. Unified 46-Genre Taxonomy & Collapsible Filter System
- **Taxonomy Standardization:** Analyzed AniList GraphQL schemas and MyAnimeList mapping structures to extract 46 canonical genres.
- **`CollapsibleGenreFilter` Component:**
  - Displays 12 essential popular genres upfront (*Action, Adventure, Comedy, Drama, Fantasy, Horror, Mystery, Psychological, Romance, Sci-Fi, Slice of Life, Supernatural*) to keep filter sidebars clean and compact.
  - Smooth expansion toggle (**"Show All 46 Genres" / "Show Fewer Genres"**) with scrollable pill container.
  - **Auto-Expansion on Niche Query:** Automatically opens the full taxonomy when a user navigates to a niche genre (e.g., `?genre=Mecha` or `?genre=Workplace`), highlighting the active pill immediately.
  - Integrated across both **Browse Anime (`/browse`)** and **Browse Manga (`/manga`)**.

---

### 12. Two-Tier Dynamic Browser Title & SEO Management
- **Native React 19 Hook (`useDocumentTitle`):** Lightweight, zero-dependency custom hook updating `document.title` on state changes with automatic ` • AnimeVerse` branding suffix.
- **Global `TitleManager` Route Listener:** Centralized router component mounted at the root of `App.jsx` ensuring baseline titles are set instantaneously on navigation.
- **Context-Aware Title Formatting:**
  - Streaming Player: `Solo Leveling - Episode 12 • AnimeVerse`
  - Top Charts: `Top Anime of All Time • AnimeVerse`
  - Seasonal Hub: `Winter 2026 Seasonal Anime • AnimeVerse` (updates reactively when users toggle season/year dropdowns)
  - Detail Pages: `${title} • AnimeVerse`
  - Search Queries: `Search results for "${query}" • AnimeVerse`

---

### 13. Native In-Platform Manga Reader & Multi-Source Content Engine (`/read/:id/:chapter`)

**Objective:** Deliver a distraction-free, ad-free in-platform manga reading experience with zero invasive third-party popups, iframes, or redirections.  
**Solution:** Multi-tier waterfall acquisition engine (MangaDex API $\rightarrow$ MangaPill Scraper fallback $\rightarrow$ Zero-Storage Streaming Proxy), three specialized layout reading modes (Webtoon vertical scroll, Single Page flip, and authentic Japanese Double Page spread), auto-hiding HUDs, and strict deliberate-choice reading synchronization.

#### Multi-Source Waterfall Content Acquisition Engine
1. **Tier 1: MangaDex Official REST API (`api.mangadex.org`):**
   - High-speed catalog search mapping MyAnimeList IDs to MangaDex UUIDs.
   - Retrieves English scanlation chapters and resolves high-quality images via the distributed MangaDex@Home CDN (`/at-home/server/{chapterId}`).
   - Direct client browser loading without backend proxy overhead.
2. **Tier 2: MangaPill Scraper Fallback (`mangapill.com`):**
   - Seamlessly activates when MangaDex returns 0 English chapters or restricts licensed Shonen Jump & mainstream titles (*Naruto*, *One Piece*, *Jujutsu Kaisen*, *Chainsaw Man*, *Solo Leveling*).
   - High-resilience HTML parsing extracts complete chapter lists and image strip URLs (`data-src`).
3. **Tier 3: Zero-Storage Streaming Proxy (`/api/manga/proxy-image`):**
   - Third-party manga CDNs (e.g. `cdn.readdetectiveconan.com`) enforce hotlink blocking, returning `HTTP 403 Forbidden` to external client origins.
   - Node.js streaming proxy injects required `Referer: https://mangapill.com/` and user-agent headers, piping image binary streams directly (`Readable.fromWeb().pipe(res)`) with 0 bytes written to server disk or database.
   - Injects `Cache-Control: public, max-age=604800, immutable` for 7-day browser caching.

#### Three Dedicated Reading Modes
- **Webtoon Mode (Continuous Long Strip):**
  - Seamless vertical infinite scrolling optimized for webtoons and manhwa.
  - Viewport-only lazy loading with `IntersectionObserver` (600px buffer) loads visible artwork dynamically while keeping skipped pages dormant to eliminate network storms.
  - Native touch actions (`touch-action: pan-y pinch-zoom`) support smooth mobile pinch-to-zoom without jarring horizontal scroll jitter.
- **Single Page Flip Mode:**
  - Distraction-free book mode displaying one full page centered on screen with fit toggles (Fit Width, Fit Height, Original).
  - Preloads the next 2 upcoming pages in memory (`new Image().src`) for instantaneous zero-latency page flips.
  - Screen tap navigation zones: Left zone (next in RTL / prev in LTR), Center zone (toggle HUD), and Right zone.
- **Double Page Spread Mode (Authentic Japanese RTL Tankōbon):**
  - Displays two pages side-by-side in authentic Right-to-Left Japanese reading order (`[Page 3 | Page 2]`).
  - Automatically isolates cover pages and odd single final pages in centered solo layout.

#### Distraction-Free HUD & Customization Suite
- **Auto-Hiding Floating HUDs:** Top header and bottom footer with backdrop glassmorphism (`backdrop-blur-xl bg-dark-200/90`) disappear after 3 seconds of inactivity or scroll down, reappearing on hover, tap, or scroll up.
- **Interactive Scrubber Slider:** Real-time range scrubber reflecting the current visible page number and allowing instant scrub jumps.
- **Side Chapter Drawer:** Slide-over navigation panel with 50-chapter range tabs (`1-50`, `51-100`, etc.), real-time chapter search, and read status checkmark badges `✓`.
- **Reader Settings Modal:**
  - Mode Switcher: Webtoon / Single Page / Double Page
  - Reading Direction: Right-to-Left (RTL, default) / Left-to-Right (LTR)
  - Canvas Theme: Pure Black (`#000000`), Dark Gray (`#121212`), Warm Sepia (`#1f1b16`)
  - Width Constraint: 100%, 1200px, 900px, 700px
- **Comprehensive Keyboard Hotkeys:** `←`/`A` (Prev Page), `→`/`D` (Next Page), `[` (Prev Chapter), `]` (Next Chapter), `F` (Toggle Fullscreen), `M` (Cycle Reading Modes), `Esc` (Close Drawers/HUDs).

#### Deliberate-Choice Reading Progress Synchronization
- **Dual-Layer Tracking:** Local guest progress persisted in `readStorage.js` (`localStorage`); authenticated accounts synchronize `episodesWatched` in MongoDB Watchlist.
- **Deliberate Choice Invariant:** Reading an exploratory chapter updates reading history and bookmarks but NEVER auto-creates a watchlist document with status `watching` unless the user deliberately clicked "Add to List".
- **Cross-Site CTAs:** Contextual "Read Chapter 1" / "Continue Reading Ch X" on `MangaDetails.jsx`, "Resume Ch X" buttons in `Watchlist.jsx`, and a "Continue Reading" shelf on the home feed.

---

### 14. Otaku Pulse ⚡ Community Blogging & Discussion Platform

**Objective:** Deliver an expansive, creator-first blogging and community discussion ecosystem where anime and manga fans can publish long-form essays, episodic theories, seasonal reviews, and tier lists with interactive spoiler protection, multimedia streaming, and Reddit-style nested discussion trees.  
**Solution:** A headless TipTap rich-text studio (`TipTapStudio`), custom Anime Spoiler mark extension, smart Cloudinary media streaming pipeline with background orphan pruning, Reddit-style compound voting engine, $O(N)$ nested comment tree builder, author management dashboard, and two-way catalog cross-linking.

#### 1. Headless TipTap Studio & Interactive Spoiler Extension (`/pulse/write`, `/pulse/edit/:id`)
- **Extensible Headless Architecture:** Built on `@tiptap/react` and ProseMirror with `@tiptap/starter-kit`, Image, Link, YouTube, and Placeholder extensions.
- **Custom Anime Spoiler Mark (`SpoilerMark.js`):**
  - Custom TipTap mark rendering `<span data-spoiler="true" class="anime-spoiler-blur">`.
  - Unrevealed spoilers render with `filter: blur(8px)`, low opacity, and selection prevention (`user-select: none`).
  - Interactive click listener dynamically toggles `.revealed` with smooth CSS transitions (`filter: blur(0)`), allowing readers to safely consume articles without accidental plot leaks.
- **Authoring Tooling Suite:**
  - **Sticky Top Toolbar (`StickyToolbar.jsx`):** Fixed formatting controls with synchronized transaction listening (`editor.on('transaction')`) ensuring active marks (Bold, Italic, Headings, Spoiler, Code) reflect state immediately.
  - **Floating Bubble Menu (`BubbleMenu.jsx`):** Floats above text selections for zero-travel formatting highlights.
  - **Slash Command Quick Menu (`SlashCommandMenu.jsx`):** Notion-style command palette triggered by typing `/`. Calculates dynamic cursor coordinates via `editor.view.coordsAtPos($from.pos)` with viewport boundary overflow detection and capturing-phase keydown interception (`{ capture: true }`) for instant formatting application.
  - **Autosave Protection:** 5-second interval synchronizes draft state to `localStorage`, safely restoring content, title, tags, and uploaded media upon page reloads.

#### 2. Smart Cloudinary Media Pipeline & Orphan Asset Pruning
- **Direct Memory Streaming:** Multer memory buffer streams uploaded images directly to Cloudinary (`animeverse/pulses/`) without writing temporary files to server disk.
- **Safe Undo/Redo & Immediate Previews:** Inline images and cover banners upload immediately upon selection, providing immediate previews and short URLs that fit safely into `localStorage` (preventing 5MB quota crashes).
- **Publish-Time Reconciliation (Approach B):**
  - Maintains `sessionUploadedAssetsRef` tracking every asset public ID generated in the authoring session.
  - On **Publish** or **Update**, the backend parses the final HTML content via `extractCloudinaryPublicIds(html)` and compares them against the session uploads.
  - Any asset removed with <kbd>Backspace</kbd> or banner removal is safely identified as an orphan and deleted from Cloudinary in the background (`deleteMultipleImages(orphanIds)`).
  - On **Clear Draft**, uncommitted uploads are purged via `POST /api/pulses/cleanup-assets`.
  - On **Post Deletion**, all inline images in `pulse.content` and the cover image are completely removed from Cloudinary.

#### 3. Reddit-Style Atomic Voting Engine
- **Compound Score (`pulseScore = upvotes - downvotes`):**
  - Atomic transition handling prevents duplicate voting or desynchronization.
  - Clicking an active vote removes the vote (toggle off); switching votes (e.g. up $\rightarrow$ down) atomically decrements the score by 2.
- **Optimistic UI Updates:** `PulseVoting.jsx` reflects score and arrow highlights instantaneously while dispatching background API requests, automatically rolling back on network errors.

#### 4. Threaded Discussion Trees & Reddit-Style Graceful Deletion
- **Linear $O(N)$ Tree Builder (`commentTree.js`):** Transforms flat MongoDB comment arrays into recursive reply trees (up to 4 levels) in a single linear pass with map lookups, mapping user vote states and stripping sensitive ObjectId arrays.
- **Graceful Deletion Masking:**
  - If a user deletes a comment that has child replies, the comment content is masked to `"[This comment has been deleted by author]"` and the author username is sanitized to `"[deleted]"`.
  - Preserves thread context and nested replies, matching Reddit's discussion model.
  - If a deleted leaf comment has 0 replies, it is permanently pruned.

#### 5. Two-Way Catalog Integration & Community Discovery
- **Public Feed (`/pulse`):** Top/trending Hero spotlight banner, multi-tag filtering, sort tabs (Trending, Top, Latest), real-time search, and automated reading time computation ($words / 200\text{ wpm}$).
- **Catalog Cross-Linking (`RelatedPulsesSection.jsx`):** Embedded directly on `AnimeDetails.jsx` and `MangaDetails.jsx`, querying community pulses related to the current media item and providing a "Write a Pulse about this Anime" CTA with pre-filled tags.
- **Admin Moderation Guardrails:** Platform admins (`ADMIN_EMAILS`) can delete rule-breaking Pulses or lock discussions via `verifyPulseAuthorOrAdmin`, but are strictly blocked from editing another user's content (`verifyPulseAuthorOnly`).

---

## 🎨 UI/UX Design Principles

### Design System

#### Color Palette
```css
/* Dark Theme */
--dark-100: #0f0f23  /* Deep background */
--dark-200: #1a1a2e  /* Card backgrounds */
--dark-300: #2a2a3e  /* Hover states */
--primary: #ff6b6b   /* Coral red - CTAs */
--secondary: #4ecdc4 /* Teal - highlights */

/* Status Colors */
--blue: #3498db      /* Watching */
--green: #2ecc71     /* Completed */
--orange: #f39c12    /* Plan to Watch */
--red: #e74c3c       /* Dropped */
```

#### Typography
```css
/* Font Stack */
font-family: -apple-system, BlinkMacSystemFont, 
             'Segoe UI', Roboto, sans-serif

/* Scale */
H1: 3xl-5xl (Hero titles)
H2: 2xl (Section headers)
H3: xl (Subsections)
Body: base (14-16px)
Small: sm-xs (12-14px)
```

#### Spacing System
```css
/* 4px base unit */
1 = 4px
2 = 8px
3 = 12px
4 = 16px
6 = 24px
8 = 32px
12 = 48px
```

### Animation & Transitions

#### Micro-interactions
```css
/* Hover effects */
Cards: scale(1.05) + shadow-2xl
Buttons: brightness(110%)
Images: slight zoom

/* Transitions */
Duration: 200-300ms
Easing: ease-in-out

/* Loading states */
Skeleton screens
Spinning loaders
Progressive disclosure
```

#### Framer Motion Animations
```javascript
// Staggered card entrance
variants={{
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 }
}}
transition={{ delay: index * 0.05 }}
```

### Accessibility Features

#### WCAG AA Compliance
- ✅ 4.5:1 contrast ratio for text
- ✅ Focus indicators on all interactive elements
- ✅ Semantic HTML (nav, main, article, section)
- ✅ Alt text on all images
- ✅ ARIA labels on icon buttons
- ✅ Keyboard navigation support
- ✅ Screen reader friendly

#### Performance
- ✅ First Contentful Paint < 1.5s
- ✅ Time to Interactive < 3.5s
- ✅ Lighthouse score > 90

---

## 🔧 Technical Challenges & Solutions

### Challenge 1: Third-Party API Downtime & Rate Limiting
**Problem:** The legacy Jikan REST API suffered frequent 429 rate limit throttles, slow multi-second response times, and eventual permanent service shutdown.  
**Solution:**
- Completely migrated external provider infrastructure to the official **AniList GraphQL API v2**.
- Architected a **Database-First Caching Engine**: MongoDB is queried first, returning catalog pages and details in < 15ms.
- Built **Option A Auto-Expanding Pagination**: Queries seamlessly fall back to AniList only when local pages are exhausted, auto-upserting new titles into MongoDB.
- Single GraphQL queries fetch comprehensive nested schemas (anime, characters, Japanese voice actors, and staff) in one network roundtrip.

### Challenge 2: Data Synchronization
**Problem:** Watchlist showing outdated anime information  
**Solution:**
- Snapshot animeData in watchlist entries
- Auto-repair on fetch (detect missing data → fetch from cache)
- Background fetch on add (non-blocking cache update)
- 2-hour cache invalidation for fresh data

### Challenge 3: Authentication Persistence
**Problem:** Users getting logged out randomly on page refresh  
**Solution:**
- Separate loading state from authentication state
- Wait for auth initialization before checking watchlist
- Graceful token verification (keep user logged in on API errors)
- Proper useEffect dependency management

### Challenge 4: Button State Sync
**Problem:** "Add to List" button not updating after adding to watchlist  
**Solution:**
- Async onSuccess callback in modal
- Wait for watchlist status check to complete
- Close modal only after state update
- Type-safe malId comparison (parseInt for consistency)

### Challenge 5: Progress Bar Overflow
**Problem:** Progress bars exceeding 100% when episodes watched > total  
**Solution:**
```javascript
// Capped calculation
width: Math.min(
  (episodesWatched / totalEpisodes) * 100, 
  100
) + '%'
```

### Challenge 6: Mobile Performance
**Problem:** Heavy images slowing mobile load  
**Solution:**
- WebP format with JPG fallback
- Lazy loading with Intersection Observer
- Responsive images with srcset
- Blur placeholder while loading

### Challenge 7: Iframe Player Isolation & Triple-Server Synchronization
**Problem:** Embedded iframe streaming servers halt playback, crash media decoders, or block fullscreen if embedded with overly strict `sandbox` flags. Switching episode `src` inside an iframe causes the browser to forcefully exit fullscreen mode. Additionally, all three streaming servers (Server 1: MegaPlay, Server 2: ZokoAnime, Server 3: AnimeEmbed) post messages on different channel names, event schemas, and ID standards (MAL ID vs AniList ID).  
**Solution:**
- Calibrated and omitted restrictive `sandbox` attributes on the player iframe, restoring uninhibited media playback, WebAssembly decoding, and container fullscreen synchronization, while maintaining strict origin check validation in the message listener.
- Managed fullscreen locks at the parent container wrapper level (`containerRef.current.requestFullscreen()`), maintaining uninterrupted fullscreen viewing when episodes or servers cycle.
- Built a unified `postMessage` event router handling `zokoanime` channels (`watching-log`, `ended`, `fullscreen`), `megacloud` channels (`complete`, `time`, `error`), and `animeembed` channels (`ended`, `error`).
- Implemented lazy asynchronous backfill of `anilistId` in `Anime.js` and `aniListApi.js`, ensuring AnimeEmbed receives required AniList IDs seamlessly even for legacy-cached anime records.

### Challenge 8: Episode Title Completeness for Long-Running Anime
**Problem:** AniList GraphQL `streamingEpisodes` typically only stores the first licensed season (e.g. 26 episodes for *Naruto*, leaving episodes 27–220 without titles). Relying on Jikan for episode titles caused frequent timeouts.  
**Solution:**
- Integrated the free, rate-limit resilient Kitsu API mapping endpoint (`kitsu.io/api/edge/mappings?filter[externalSite]=myanimelist/anime&filter[externalId]={malId}&include=item`).
- Added automatic resolution in `aniListApi.js`: whenever AniList returns fewer episode titles than the anime's total episode count, the server transparently fetches all episode records from Kitsu, mapping them cleanly with 1-hour in-memory caching.

### Challenge 9: Viewport Z-Index Layering in Cinema & Theater Modes
**Problem:** The global fixed Navbar (`z-50`) remained visible over the backdrop during Lights-Off mode, distracting the user. In Theater mode, tall player containers clipped under the 64px fixed header on typical 1080p and laptop screens.  
**Solution:**
- Elevated the Lights-Off overlay to `z-[60]` with a `fixed inset-0 bg-black/95 backdrop-blur-md` barrier that dims both page body and fixed navigation elements, while the active player shines prominently at `z-[70]`.
- Calibrated Theater mode sizing to `w-full max-h-[82vh] aspect-video mx-auto`, preserving 16:9 widescreen proportions while leaving clear breathing room beneath the 64px navbar.

### Challenge 10: React 19 StrictMode Timer Concurrency in Multi-Scene Showcase
**Problem:** In React 19 development mode (StrictMode), calling state setters (`setProgress(prev => ...)` combined with `setActiveSceneIndex(...)`) inside interval callbacks executed twice per interval, causing the hero slider to alternate solely between scene 1 and scene 3 (1 → 3 → 1 → 3) and completely skipping scenes 2 and 4.  
**Solution:**
- Fully decoupled the timer progress from the scene index advancement.
- The 100ms interval exclusively increments numeric progress (`0` to `100`), while a dedicated reactive `useEffect` triggers index advancement (`(prev + 1) % scenes.length`) strictly when progress reaches 100%, restoring deterministic sequential playback across all 4 curated sakuga loops.

### Challenge 11: Spotlight Carousel Transition Jitter & Text Overflow in Streaming Feed
**Problem:** In the `/home` streaming catalog feed, advancing the Spotlight carousel snapped background banners and text abruptly without crossfading. Long anime synopses (frequently exceeding 1,500 characters or containing raw HTML tags) pushed buttons and indicators off-screen.  
**Solution:**
- Wrapped background banners in Framer Motion's `<AnimatePresence initial={false}>` with absolute positioned `motion.div` layers, enabling a buttery-smooth 0.7s crossfade with subtle Ken-Burns scaling.
- Wrapped slide content in `<AnimatePresence mode="wait">` for a smooth fade-in-up transition on title, badges, and action buttons.
- Implemented `cleanSynopsis(text, 130)`: a regex-based helper that strips raw HTML/markdown tags and strictly clamps text to 130 characters with an ellipsis, paired with `line-clamp-2 max-w-xl overflow-hidden`.
- Added hover-pause (`onMouseEnter`/`onMouseLeave`) so rotation pauses while the user is reading or clicking.

### Challenge 12: Dynamic Browser Title Synchronization Across Asynchronous Player State
**Problem:** Single-page client-side routing left the browser tab title permanently fixed at the static `index.html` string. Video player users could not distinguish which tab was playing an episode, and search or seasonal filters offered no tab context.  
**Solution:**
- Built a two-tier dynamic title architecture:
  1. **`TitleManager.jsx`:** A global route listener mounted inside `<Router>` that immediately sets baseline titles on route changes.
  2. **`useDocumentTitle(title, options)`:** A zero-dependency custom hook for asynchronous content pages, dynamically producing contextual titles:
     - Player: `Solo Leveling - Episode 12 • AnimeVerse`
     - Top Charts: `Top Anime of All Time • AnimeVerse`
     - Seasonal Hub: `Winter 2026 Seasonal Anime • AnimeVerse` (updates reactively upon dropdown selection)
     - Catalog / Search: `Action Anime • AnimeVerse` / `Search results for "naruto" • AnimeVerse`

### Challenge 13: Manga Hotlink Protection & Zero-Storage Streaming Proxy (HTTP 403 Forbidden)
**Problem:** Third-party manga content CDNs (e.g., `cdn.readdetectiveconan.com`) strictly enforce origin and referrer hotlink protection, returning `HTTP 403 Forbidden` when requested directly by frontend client browsers on `localhost:5173` or production domains.  
**Solution:**
- Implemented a high-speed, zero-storage Node.js streaming proxy endpoint (`GET /api/manga/proxy-image?url=...&referer=...`).
- Directly streams incoming chunks from the upstream CDN to the client using native stream piping (`Readable.fromWeb(upstreamResponse.body).pipe(res)`), guaranteeing 0 bytes are stored on disk or MongoDB.
- Injects required upstream headers (`Referer: https://mangapill.com/` and browser `User-Agent`).
- Sets `Cache-Control: public, max-age=604800, immutable` so browsers cache pages for 7 days without repeat network trips.
- Configured Express `apiLimiter` to exempt `/api/manga/proxy-image` so chapters with 50+ images never trigger client rate-limit blocks.

### Challenge 14: Fast-Scrolling Upstream CDN Burst Throttling (HTTP 429 & Connection Resets)
**Problem:** In Webtoon long-strip reading mode, rapid scrolling from Page 1 down to Page 20 triggered browsers to initiate 40–60 simultaneous image fetches within 50ms. The upstream CDN's anti-DDoS firewall detected this sudden connection storm from the server IP, temporarily returning `HTTP 429 Too Many Requests` or closing TCP sockets ("Failed to load page: upstream server blocked or timed out").  
**Solution:**
- Engineered a two-tier client + server throttling architecture:
  1. **Frontend Viewport Lazy-Loading (`WebtoonView.jsx`):** Employs an `IntersectionObserver` with a controlled 600px lookahead buffer. Skipped intermediate pages remain dormant skeletons with fixed container min-height, preventing layout jumps while completely suppressing premature network calls. When a user scrolls back up, the observer triggers and seamlessly loads the visible pages.
  2. **Backend Concurrency Limiter Queue (`ConcurrencyLimiter` in `mangaController.js`):** Restricts active upstream connections to a pool of 15 parallel streams (~150 images/sec). If a client navigates away or disconnects, queued tasks are cancelled immediately before dispatching upstream requests.
  3. **Automatic Retry Backoff:** Handles transient upstream 429 or 503 responses on the backend with an automatic 400ms retry backoff, coupled with frontend exponential backoff before displaying the manual retry button.

### Challenge 15: Deliberate User Choice Invariant for Watchlist & Reading Progress
**Problem:** When a logged-in user explored a manga chapter, the previous progress tracking logic automatically added the manga to their MongoDB Watchlist with status `watching`, altering library state without explicit user consent.  
**Solution:**
- Enforced a strict deliberate-choice design rule across `updateMangaProgress` and `watchlistService.js`.
- If a title does not already exist in the user's Watchlist, the server updates local reading history (`readStorage.js`) and chapter bookmarks without creating an unwanted database document.
- Only when the user deliberately clicks "Add to List" does the manga enter their personal library, preserving user trust and data integrity.

### Challenge 16: TipTap Studio Cursor Coords, Keyboard Traps, and Cloudinary Smart Orphan Cleanup
**Problem:** In the Otaku Pulse authoring studio, several subtle technical challenges arose:
1. **Slash Command Positioning & Keyboard Collision:** Hardcoded positioning placed the slash command menu at the screen edges rather than adjacent to the cursor. When pressing <kbd>Enter</kbd> to apply an item, ProseMirror's default keymap intercepted the event, creating a newline before the command menu could execute.
2. **Toolbar Mark Toggle Reactivity:** Toggling an active formatting mark (e.g. Bold or Italic) without text selected changed ProseMirror's stored marks, but did not update React component state, leaving the toolbar icon highlighted until typed text appeared.
3. **Cloudinary Orphan Storage Bloat:** Uploading images immediately upon selection allowed instant previews and safe draft autosaving, but if an author hit <kbd>Backspace</kbd> or replaced a banner, the discarded asset remained in Cloudinary indefinitely. Deleting a post also left all inline content images orphaned.
**Solution:**
- **Dynamic ProseMirror Coordinates:** Positioned `SlashCommandMenu.jsx` dynamically using `editor.view.coordsAtPos($from.pos)` with screen boundary overflow detection (flipping above cursor if overflowing the bottom viewport).
- **Capturing-Phase Keydown Interception:** Registered keydown listener using `{ capture: true }` with `e.preventDefault()` and `e.stopPropagation()`, ensuring <kbd>Enter</kbd> executes the slash command before ProseMirror inserts a newline.
- **Synchronous Transaction Subscription:** Added state tick listener on `editor.on('transaction')` and `editor.on('selectionUpdate')` in `StickyToolbar.jsx` and `BubbleMenu.jsx`, guaranteeing instantaneous button toggle re-renders.
- **Smart Orphan Reconciliation (Approach B):**
  - Studio tracks all uploaded `publicId`s during an author's session (`sessionUploadedAssetsRef`).
  - On Publish / Update, backend helper `extractCloudinaryPublicIds(html)` extracts active IDs from the final content body and cover banner, computing the difference and purging unreferenced assets in the background (`deleteMultipleImages(orphanIds)`).
  - On Post Deletion, `deletePulse` parses all embedded inline images in `pulse.content` and purges both the cover and all content images from Cloudinary.

### Challenge 17: Custom Native HLS Extraction, Multi-Audio Proxying, Artplayer Validation & Long-Series Indexing
**Problem:** Moving from third-party iframe embeds to an ad-free native player exposed several subtle production issues:
1. **CDN Hotlink & Disk Cache Traps:** Upstream CDN segments (e.g., `hls1.drama1.cfd`) reject browser requests lacking `Origin: https://zokoanime.video` with `HTTP 403`, and Chrome caches failed `403` manifest/segment responses on disk.
2. **Multi-Audio HLS Manifests (404 Stall):** Skipping `#`-prefixed lines during `.m3u8` rewriting left `#EXT-X-MEDIA` `URI="aud/a0/index.m3u8"` tags relative, causing `404`s and infinite loading on multi-audio titles (e.g., MAL `59088`).
3. **Artplayer Strict Option Validation:** Passing `subtitle: undefined` for subtitle-less releases (e.g., MAL `2921`) threw `[Type Error]: 'option.subtitle' require 'object' type` and broke initialization.
4. **MangaDex UA Blocking & Sparse Cache Traps:** Spoofed Chrome `User-Agent` headers triggered `HTTP 403` on `api.mangadex.org`, unpaginated `limit=500` requests truncated long series, and sparse MangaDex results (e.g., 1 promo chapter for *One Piece*) blocked fallback to MangaPill.
5. **Ongoing Episode List Truncation:** Defaulting null `anime.episodes` to `12`, capping Kitsu at `500`, and passing `totalEpisodes || currentEpisode` in `Watch.jsx` truncated/inflated episode selectors based on the URL episode number.
**Solution:**
- Routed manifests, subtitles, and segments through the zero-storage Express proxy (`streamingController.js`) with `Origin`/`Referer` injection, `URI="([^"]+)"` rewriting across all `#EXT-X-*` tags, `no-store` manifest headers, dynamic `&_nocache=` busting, and `hls.js` `xhrSetup`.
- Omitted the `subtitle` key via conditional object spread when no subtitle track exists in `NativePlayer.jsx`.
- Switched MangaDex API calls to `User-Agent: AnimeVerse/1.0`, added offset pagination, scored MangaPill search candidates, added sparse-result fallback comparison (keeping whichever provider has more chapters), and guarded `MangaDetails.jsx` chapter loading state with a spinner + `isMounted` cleanup.
- Resolved ongoing episode totals via AniList `nextAiringEpisode`, batched Kitsu pagination up to `2500`, filtered out-of-season AniList streaming entries, and removed the `|| currentEpisode` override in `Watch.jsx`.
- Distilled the extraction, anti-bot, proxy, and decay triage patterns into a reusable `SKILL.md`-compliant Agent Skill directory (`others/skill -video-provider-maintenance/`, local/gitignored).

---

## 📊 Performance Metrics

### Backend Performance
- **Average Response Time:** < 100ms (cached)
- **Cache Hit Rate:** ~85% after initial load
- **Concurrent Users Supported:** 100+ (with rate limiting)
- **Database Query Time:** < 50ms (indexed queries)

### Frontend Performance
- **Initial Bundle Size:** ~450KB (gzipped)
- **First Paint:** < 1.5s
- **Time to Interactive:** < 3s
- **Lighthouse Scores:**
  - Performance: 92
  - Accessibility: 95
  - Best Practices: 100
  - SEO: 90

### Caching Efficiency
- **Bandwidth Saved:** ~70% (via caching)
- **API Calls Reduced:** ~80% compared to no-cache
- **Page Load Improvement:** 3x faster (cache vs API)

---

## 🧪 Testing Strategy

### Manual Testing Performed

#### Functional Testing
- ✅ User registration and login
- ✅ Browse anime/manga with filters
- ✅ Search functionality
- ✅ Add/update/remove from watchlist
- ✅ View anime/manga details
- ✅ Character page navigation
- ✅ Recommendations display
- ✅ Reviews loading
- ✅ Dashboard statistics
- ✅ Profile updates

#### Cross-Browser Testing
- ✅ Chrome (primary)
- ✅ Firefox
- ✅ Safari
- ✅ Edge

#### Responsive Testing
- ✅ iPhone SE (375px)
- ✅ iPad (768px)
- ✅ Desktop (1920px)
- ✅ 4K (2560px)

#### Edge Cases
- ✅ Empty watchlist
- ✅ No recommendations available
- ✅ Missing character data
- ✅ Network errors
- ✅ Rate limit handling
- ✅ Token expiration

### Test Scenarios Covered

| Feature | Test Case | Result |
|---------|-----------|--------|
| Authentication | Register with existing email | ❌ Error shown |
| Authentication | Login with wrong password | ❌ Error shown |
| Watchlist | Add duplicate anime | ✅ Updates existing |
| Watchlist | Progress > 100% | ✅ Capped at 100% |
| Search | Empty query | ✅ All results shown |
| Cache | Data older than 2 hours | ✅ Refreshed from API |
| Rate Limit | 100+ requests/minute | ✅ Blocked with 429 |
| Otaku Pulse | Author publish with backspaced inline image | ✅ Discarded image pruned from Cloudinary |
| Otaku Pulse | Author deletes comment with active replies | ✅ Masked as "[deleted]" preserving child tree |
| Otaku Pulse | Non-author attempts editing another author's pulse | ❌ Blocked with 403 Forbidden |
| Otaku Pulse | Admin deletes rule-breaking pulse | ✅ Pulse and all Cloudinary assets deleted |

### Automated Smoke Test Suite (`pulseSmokeTest.js`)
A dedicated automated backend testing harness wired to `npm test` in `/Backend` covering critical business logic:
- **Test 1:** Comment Tree O(N) recursive builder, user vote mapping (`up`, `down`, `null`), and Reddit-style graceful deletion masking.
- **Test 2:** Mongoose `Pulse` schema constraint validation, default values, and status enums.
- **Test 3:** Mongoose `PulseComment` hierarchy validation and maximum depth constraints (0 to 4).
- **Test 4:** Word count and reading time algorithm computation ($words / 200\text{ wpm}$ with 1-min baseline).
- **Test 5:** Cloudinary media service module loading and interface exports.
- **Test 6:** Smart orphan media extraction regex and diff reconciliation algorithm.

---

## 🚀 Deployment Guide

### Prerequisites
- Node.js 18+ installed
- MongoDB running (local or Atlas)
- Git installed

### Backend Setup
```bash
# Navigate to backend
cd Backend

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
# Edit .env with your MongoDB URI and JWT secret

# Start development server
npm run dev
# Server runs on http://localhost:3000
```

### Frontend Setup
```bash
# Navigate to frontend
cd Frontend

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
# Edit .env with backend API URL

# Start development server
npm run dev
# App runs on http://localhost:5173
```

### Production Build
```bash
# Frontend
npm run build
# Output in dist/ folder

# Backend
# Set NODE_ENV=production in .env
# Use PM2 or similar for process management
pm2 start server.js --name anime-api
```

### Environment Variables

**Backend (.env):**
```env
MONGO_URI=mongodb://localhost:27017/anime-site
JWT_SECRET=your-super-secret-key-here
PORT=3000
NODE_ENV=development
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
```

**Frontend (.env):**
```env
VITE_API_URL=http://localhost:3000/api
```

---

## 📈 Future Enhancements

### Phase 1 - Social Features
- [ ] User profiles (public view)
- [ ] Follow system
- [ ] Activity feed
- [x] Comments on anime/manga (per-episode comments on Watch page, including theater mode, plus comments on Manga Details and unified Reviews/Pulses panel on Anime Details)
- [ ] Like/upvote system
- [ ] Share to social media

### Phase 2 - Advanced Features
- [ ] Anime/manga recommendations engine (ML-based) *(genre-affinity personalized `/api/anime/recommendations/for-me` implemented; ML-based deferred)*
- [ ] Watch party feature (synchronized viewing)
- [ ] Notification system (new episodes, friend activity)
- [x] Advanced statistics (charts, trends) (Recharts Status Donut, Top Genres, and 1–10 Score Distribution on Dashboard & Profile)
- [x] Export watchlist (CSV, JSON) (RFC-4180 formula-injection-safe CSV & JSON download)
- [x] Import from MyAnimeList (MAL XML/JSON import with status mapping & bulk upsert)

### Phase 3 - Content Expansion
- [x] Hybrid Ad-Free Native HLS Video Player (`Artplayer` + `hls.js`, Zoko/AnimeEmbed extraction, 4h MongoDB TTL cache, zero-storage HLS proxy, and persistent server selection)
- [x] Triple-Server Embedded Video Streaming Fallback (MegaPlay, ZokoAnime & AnimeEmbed with theater mode, cinema mode, AniList ID mapping, and full ongoing episode resolution)
- [x] Native In-Platform Manga Reader (Multi-source waterfall with MangaDex & MangaPill fallback, zero-storage streaming proxy, Webtoon/Single/Double reading modes, and deliberate choice tracking)
- [x] News and articles section (Otaku Pulse ⚡ Community Hub, Headless TipTap Studio, Cloudinary Media Stream)
- [x] Forum/community discussions (Nested Reddit-style threaded discussions with spoiler protection and atomic score voting)
- [x] User-generated lists (top 10s, thematic) (`/lists`, `/lists/new`, `/lists/:id`, `/lists/:id/edit` with live anime/manga search, ranking, likes & quick `AddToListButton`)
- [x] Seasonal anime tracker with countdowns (`nextAiringEpisode` pill badges on Seasonal cards & live ticking banner on Anime Details)

### Phase 4 - Platform Improvements
- [ ] Mobile app (React Native)
- [x] Progressive Web App (PWA) (`vite-plugin-pwa`, standalone manifest, 192/512 icons, `NetworkOnly` `/api/` rule)
- [ ] Offline mode
- [ ] Multi-language support
- [ ] Dark/Light theme toggle
- [ ] Custom user themes

### Technical Debt & Optimizations
- [ ] Implement comprehensive testing (Jest, React Testing Library)
- [ ] Add E2E tests (Playwright/Cypress)
- [ ] Implement Redis caching for even faster responses
- [ ] Set up CI/CD pipeline (GitHub Actions)
- [ ] Add monitoring and logging (Sentry, LogRocket)
- [ ] Implement GraphQL for flexible data fetching
- [ ] Add WebSocket for real-time features
- [x] Optimize bundle size (code splitting, tree shaking) (route-level `React.lazy` + Rollup `manualChunks`; entry chunk ~2.23 MB → `377 kB`)

---

## 💡 Key Learnings

### Technical Skills Gained
1. **Full-Stack Development:** End-to-end application development from database to UI
2. **API Integration:** Working with third-party APIs, rate limiting, error handling
3. **State Management:** Context API, useEffect dependencies, async state updates
4. **Performance Optimization:** Caching strategies, lazy loading, progressive enhancement
5. **Authentication:** JWT implementation, secure password handling, session management
6. **Database Design:** Schema modeling, indexing, query optimization
7. **Responsive Design:** Mobile-first approach, Tailwind CSS mastery
8. **Version Control:** Git workflows, branch management, collaboration

### Problem-Solving Approaches
1. **Debugging Methodology:** Console logging, network inspection, backend log analysis
2. **Performance Profiling:** Identifying bottlenecks, measuring improvements
3. **Error Handling:** Graceful degradation, user-friendly error messages
4. **Code Organization:** Component reusability, separation of concerns
5. **Documentation:** Clear comments, README files, API documentation

### Best Practices Implemented
- ✅ DRY (Don't Repeat Yourself) principles
- ✅ Separation of concerns (MVC pattern)
- ✅ Error-first callback pattern
- ✅ Async/await over callbacks
- ✅ Environment-based configuration
- ✅ Secure authentication practices
- ✅ RESTful API design
- ✅ Responsive and accessible UI

---

## 📚 References & Resources

### Official Documentation
- [React Documentation](https://react.dev/)
- [Express.js Guide](https://expressjs.com/)
- [MongoDB Manual](https://docs.mongodb.com/)
- [Tailwind CSS Docs](https://tailwindcss.com/docs)
- [AniList GraphQL API Docs](https://anilist.gitbook.io/anilist-apiv2-docs/)
- [MangaDex API Documentation](https://api.mangadex.org/docs/)

### Learning Resources
- MDN Web Docs (JavaScript, HTML, CSS)
- Stack Overflow (community support)
- GitHub (open-source examples)
- YouTube tutorials (MERN stack)

### Tools & Libraries
- Postman (API testing)
- MongoDB Compass (database GUI)
- VS Code (IDE)
- Git & GitHub (version control)
- Chrome DevTools (debugging)

---

## 🎓 Conclusion

AnimeVerse successfully demonstrates the implementation of a full-stack MERN application with real-world complexity. The project addresses key challenges in modern web development including:

- **Scalable Architecture:** Clean separation of concerns with MVC pattern
- **Performance Optimization:** Multi-tier caching reducing API calls by 80%
- **User Experience:** Responsive design, progressive loading, intuitive interface
- **Data Management:** Efficient MongoDB schema design with proper indexing
- **Security:** JWT authentication, password hashing, input validation, server-side HTML sanitization (`Backend/utils/sanitizeHtml.js`), regex escaping (`Backend/utils/escapeRegex.js`), SSRF host allowlist + 15 MB streaming cap on `proxyMangaImage`, strict CORS origin allowlist, `POST` + admin/`CRON_SECRET` auth on `sync-airing`, and atomic `$addToSet`/`$pull` vote/like updates
- **UI Design System:** Unified frosted-glass dark theme across all pages and shared components (midnight-slate `#0C0E18` canvas with subtle fixed radial ambient glow, translucent `bg-[#141728]/60 backdrop-blur-xl` cards with inner glass highlight, and domain color coding: coral `primary` for anime and `purple` for manga)
- **Third-Party Integration:** Modern AniList GraphQL API client with database-first caching and auto-expanding fallback

The application serves as a comprehensive learning experience in full-stack development, demonstrating proficiency in:
- Frontend development with React and modern tooling
- Backend API design and implementation
- Database modeling and optimization
- Authentication and authorization
- Performance optimization
- Responsive UI/UX design

### Project Statistics
- **Total Lines of Code:** ~20,000+
- **Components:** 35+ reusable React components
- **Pages:** 25+ routes
- **API Endpoints:** 55+ endpoints
- **Database Collections:** 10 collections (Users, Anime, Manga, Watchlist, MangaChapterIndex, MangaChapterPages, AnimeStreamCache, StreamProviderMapping, Pulses, PulseComments)
- **Development Time:** [Your duration]
- **Commits:** [Check with `git log --oneline | wc -l`]

### Success Metrics
✅ All core features implemented and functional  
✅ Responsive design working across all devices  
✅ Performance targets met (Lighthouse 90+)  
✅ Secure authentication system  
✅ Efficient caching reducing API load by 80%  
✅ User-friendly interface with smooth interactions  

This project has provided invaluable hands-on experience in building production-ready web applications and has equipped me with skills essential for modern full-stack development.

---

## 👨‍💻 Developer Information

**Name:** [Your Name]  
**Student ID:** [Your ID]  
**Course:** [Course Name]  
**Institution:** [University Name]  
**Submission Date:** November 27, 2025  

**GitHub Repository:** https://github.com/cross-entropy0/Anime-Verse-ultimate-destination-for-anime-discovery-tracking-  
**Live Demo:** [If deployed, add link here]  

---

## 📝 Appendix

### A. Installation Instructions
See "Deployment Guide" section above.

### B. API Endpoint Examples

**Get Anime by ID:**
```http
GET http://localhost:3000/api/anime/5114
Response: { success: true, data: {...} }
```

**Add to Watchlist:**
```http
POST http://localhost:3000/api/watchlist
Headers: { Authorization: "Bearer <token>" }
Body: {
  "malId": 5114,
  "status": "watching",
  "episodesWatched": 5
}
```

### C. Database Queries

**Find all watching anime:**
```javascript
db.watchlists.find({
  userId: ObjectId("..."),
  status: "watching"
})
```

**Get user statistics:**
```javascript
db.watchlists.aggregate([
  { $match: { userId: ObjectId("...") } },
  { $group: {
    _id: "$status",
    count: { $sum: 1 }
  }}
])
```

### D. Screenshots
[Add screenshots of key pages:
- Home page
- Anime details
- Watchlist
- Dashboard
- Mobile view]

---

**End of Report**
