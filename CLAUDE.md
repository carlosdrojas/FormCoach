# FormCoach - Jump Form Coach

## Project Overview
A browser-based real-time jump form analysis app using MediaPipe Pose estimation. Grades standing vertical and approach vertical jumps with coaching feedback.

## Tech Stack
- **Framework**: Next.js 14 (App Router) + TypeScript
- **Pose Estimation**: MediaPipe Pose Landmarker (in-browser, WASM/GPU)
- **Storage**: localStorage for rep history
- **Styling**: Inline styles (no CSS framework)

## Architecture
- `/app/` - Next.js App Router pages (single page app)
- `/components/` - React components (CameraPose, MetricsPanel, FeedbackPanel, HistoryPanel, DebugPanel, ReplayView)
- `/lib/pose/` - Pose loading (MediaPipe), math utilities, EMA filter
- `/lib/analysis/` - Phase detection state machine, metrics computation, feedback engine
- `/lib/storage.ts` - localStorage persistence
- `/lib/types.ts` - All TypeScript types and constants

## Key Design Decisions
- All inference runs client-side in the browser (no server)
- COM proxy = 60% hip midpoint + 40% shoulder midpoint
- MediaPipe y-axis: 0=top, 1=bottom (y decreasing = going up)
- Landmarks normalized by torso length for threshold generalization
- EMA filter alpha=0.35 for landmark smoothing
- Phase detection uses COM velocity + ankle velocity heuristics
- Recording uses a frame buffer (max 300 frames ~10s)
- Replay draws skeleton from stored landmarks (no video frames stored)

## Common Commands
```bash
npm run dev    # Start dev server
npm run build  # Production build
npm run lint   # Lint
```

## MediaPipe Landmark Indices
Key landmarks defined in `lib/types.ts` as `MP` constant. 33 landmarks total.
Critical ones: shoulders (11,12), hips (23,24), knees (25,26), ankles (27,28).

## Gotchas
- CORS headers needed for MediaPipe WASM (configured in next.config.js)
- Camera permission must be granted by user
- All components are 'use client' (no SSR for pose/camera)
- MediaPipe loaded dynamically to avoid SSR issues
- Performance depends on device GPU capability
