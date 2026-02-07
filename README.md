# Jump Form Coach

Real-time AI-powered vertical jump form analysis that runs entirely in your browser. Uses MediaPipe Pose estimation to detect your body position, segment jump phases, compute biomechanical metrics, and generate coaching feedback.

## Features

- **Two modes**: Standing Vertical and Approach Vertical
- **Real-time pose estimation** with skeleton overlay on camera feed
- **Automatic phase detection**: countermovement, takeoff, peak, landing (and approach-specific phases)
- **Biomechanical metrics**: knee/hip angles, trunk lean, valgus, arm swing timing, approach speed, plant stiffness, and more
- **Coaching feedback**: 3-6 actionable cues with drills, scored 0-100
- **Replay**: Scrub through recorded reps with skeleton overlay and phase markers
- **History**: All reps saved locally with scores and timestamps
- **Visual indicators**: Problematic joints highlighted in red
- **Debug panel**: Raw/smoothed COM, phase events, FPS, confidence
- **Fully client-side**: No data leaves your device

## Installation

```bash
# Clone or navigate to the project directory
cd FormCoach

# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

1. **Allow camera access** when prompted
2. **Position your camera** to the side (profile view) so your full body is visible head to toe
3. **Select mode**: Standing Vertical or Approach Vertical
4. Click **Start Rep**, perform your jump, then click **Stop Recording** (or wait for auto-stop at 8 seconds)
5. Review your **metrics**, **coaching feedback**, and optionally **replay** the recorded skeleton
6. Click **New Rep** to record another

## Camera Placement Tips

- **Side view** (profile) gives the best results for angle measurements
- Ensure **full body** is visible from head to feet
- Stand **2-3 meters** from the camera
- Good **lighting** improves pose estimation accuracy
- For approach jumps, make sure the approach path is visible in frame

## Troubleshooting

### Camera not working
- Check that you've **granted camera permissions** in your browser
- On iOS Safari, ensure the site has camera access in Settings > Safari
- Try a different browser (Chrome recommended)
- Check if another app is using the camera

### Pose estimation not loading
- Ensure you have a **stable internet connection** (MediaPipe model is downloaded from CDN on first load, ~5MB)
- Try refreshing the page
- Check browser console for errors
- WebGPU/WebGL must be supported — try Chrome or Edge

### Low FPS / Laggy
- Close other tabs and applications
- The app targets 24 FPS; slower devices may run at 10-15 FPS which still works
- Chrome generally has better WebGL performance than Firefox

### Jump not detected
- Make sure you perform a clear vertical jump with a visible countermovement
- The camera should capture your full body throughout the jump
- Very small hops may not register — aim for at least a moderate jump

## Tech Stack

- **Next.js 14** (App Router) + TypeScript
- **MediaPipe Pose Landmarker** (33 landmarks, GPU-accelerated WASM)
- **All processing client-side** — no server inference

## Architecture

```
FormCoach/
├── app/
│   ├── layout.tsx          # Root layout
│   └── page.tsx            # Main page (all state management)
├── components/
│   ├── CameraPose.tsx      # Camera + pose detection + skeleton drawing
│   ├── MetricsPanel.tsx    # Metrics display
│   ├── FeedbackPanel.tsx   # Coaching cues display
│   ├── HistoryPanel.tsx    # Rep history list
│   ├── DebugPanel.tsx      # Debug info + COM sparkline
│   └── ReplayView.tsx      # Skeleton replay with scrubber
├── lib/
│   ├── types.ts            # All TypeScript types + constants
│   ├── storage.ts          # localStorage persistence
│   ├── pose/
│   │   ├── loader.ts       # MediaPipe model loading
│   │   ├── filter.ts       # EMA landmark smoothing
│   │   └── math.ts         # Angles, distances, COM, valgus
│   └── analysis/
│       ├── phaseDetection.ts  # Jump phase state machine
│       ├── metrics.ts         # Biomechanical metrics computation
│       └── feedback.ts        # Coaching feedback engine
├── CLAUDE.md
├── package.json
├── tsconfig.json
└── next.config.js
```

## Limitations & Next Steps

### Current Limitations
- **Side view only**: Metrics are most accurate from a profile camera angle. Front view gives limited depth info.
- **Single camera**: No stereo depth. Z-coordinates from MediaPipe are estimates.
- **Normalized metrics**: Jump height and distances are normalized by torso length, not absolute measurements. Relative comparisons between reps are valid.
- **Phase detection heuristics**: Based on velocity thresholds. Very fast or very slow jumps may have phase boundaries shifted by a few frames.
- **No video replay**: Replay shows skeleton only (not the original video frames) to keep memory usage low.
- **Valgus detection**: Best from front view, limited accuracy from side view.

### Potential Next Steps
- Add front-view mode for better valgus/rotation analysis
- Store video frames for full video replay (with memory management)
- Add rep comparison (overlay two skeletons)
- Calibration step to measure actual heights/distances
- Export data as CSV/JSON
- Add audio coaching cues during the jump
- Progressive web app (PWA) for offline use
- Multi-person support
- Integration with jump mat or force plate data
