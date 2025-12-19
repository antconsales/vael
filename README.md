# VAEL - Virtual Artificial Evolving Lifeforms

An emergent artificial life simulation where digital creatures evolve, learn, communicate, and develop culture autonomously.

## Overview

VAEL simulates an ecosystem of artificial beings ("Animae") that:
- **Learn** through 3 parallel ML systems (Neural Networks, Q-Learning, NEAT)
- **Evolve** morphologically with fitness-based natural selection
- **Communicate** through emergent compositional language (glyphs)
- **Develop culture** including rituals, myths, and collective consciousness
- **Persist** their world state across sessions

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Database**: SQLite (better-sqlite3)
- **Rendering**: Canvas API + WebGL
- **Voice**: ElevenLabs TTS
- **AI Narration**: Google Gemini

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Setup

Copy the example environment file and add your API keys:

```bash
cp .env.example .env.local
```

Edit `.env.local` with your keys:

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_ELEVENLABS_API_KEY` | Optional | Voice generation for Animae |
| `NEXT_PUBLIC_GEMINI_API_KEY` | Optional | AI narrator and event descriptions |

**Get free API keys:**
- ElevenLabs: https://elevenlabs.io/ (10k chars/month free)
- Gemini: https://makersuite.google.com/app/apikey

### 3. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the simulation.

## Project Structure

```
vael/
├── src/
│   ├── app/              # Next.js routes & pages
│   │   ├── api/          # API endpoints
│   │   ├── interactive/  # Main simulation UI
│   │   └── stream/       # Streaming view
│   ├── components/       # React components
│   ├── hooks/            # Custom React hooks
│   └── lib/
│       ├── engine/       # Core simulation engine
│       ├── kronos/       # AI Director system
│       └── audio/        # Sound generation
├── data/                 # Database & snapshots (gitignored)
└── public/               # Static assets
```

## Key Features

### Emergent Intelligence
- Neural networks with backpropagation
- Q-Learning with hereditary Q-tables
- NEAT (NeuroEvolution of Augmenting Topologies)

### Emergent Language
- Animae create and share glyphs
- Compositional grammar emerges
- Semantic evolution over generations

### Natural Selection
- Fitness metrics: survival, energy, social, reproductive, cultural
- High fitness = reproduction probability
- Low fitness = death probability

### World Systems
- Day/night cycles (600 ticks/cycle)
- Seasons (4 per year)
- 6 biomes with different physics
- 8 resource types
- 9 alien weather events

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /api/world` | Current world state snapshot |
| `GET /api/stream` | SSE real-time updates |
| `POST /api/action` | User interactions |
| `GET /api/kronos` | AI Director cinematics |
| `GET /api/emergent` | Culture & mythology data |

## Data Persistence

World state is automatically saved to SQLite (`data/vael.db`).
Periodic snapshots are stored in `data/snapshots/`.

**Note**: Database files are gitignored. Each installation starts fresh or can import snapshots.

## Development

```bash
# Development with hot reload
npm run dev

# Type checking
npm run lint

# Production build
npm run build
npm start
```

## License

MIT
