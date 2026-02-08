'use client';

import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from 'react';
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import { EMAFilter } from '@/lib/pose/filter';
import { comProxy, avgConfidence } from '@/lib/pose/math';
import {
  PoseLandmarks,
  CapturedFrame,
  COMPoint,
  SKELETON_CONNECTIONS,
  RecordingState,
} from '@/lib/types';

interface CameraPoseProps {
  onFrame?: (frame: CapturedFrame) => void;
  recordingState: RecordingState;
  countdown?: number;
  problematicJoints?: number[];
  showDebug?: boolean;
}

export interface CameraPoseHandle {
  getCanvas: () => HTMLCanvasElement | null;
}

const TARGET_FPS = 24;
const FRAME_INTERVAL = 1000 / TARGET_FPS;

const CameraPose = forwardRef<CameraPoseHandle, CameraPoseProps>(
  ({ onFrame, recordingState, countdown = 0, problematicJoints = [], showDebug = false }, ref) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const landmarkerRef = useRef<PoseLandmarker | null>(null);
    const filterRef = useRef(new EMAFilter(0.35));
    const rafRef = useRef<number>(0);
    const lastTimeRef = useRef<number>(0);
    const fpsRef = useRef<number>(0);
    const fpsCountRef = useRef<number>(0);
    const fpsTimerRef = useRef<number>(0);
    const [status, setStatus] = useState<string>('Initializing...');
    const [fps, setFps] = useState(0);
    const [confidence, setConfidence] = useState(0);
    const streamRef = useRef<MediaStream | null>(null);

    useImperativeHandle(ref, () => ({
      getCanvas: () => canvasRef.current,
    }));

    // Initialize camera and model
    useEffect(() => {
      let cancelled = false;

      async function init() {
        setStatus('Loading pose model...');

        // Dynamically import to avoid SSR issues
        const { loadPoseLandmarker } = await import('@/lib/pose/loader');

        try {
          const lm = await loadPoseLandmarker();
          if (cancelled) return;
          landmarkerRef.current = lm;
          setStatus('Requesting camera...');
        } catch (err) {
          setStatus(`Model load failed: ${err}`);
          return;
        }

        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach(t => t.stop());
            return;
          }
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play();
            setStatus('');
          }
        } catch (err) {
          setStatus(`Camera access denied. Please allow camera permissions. (${err})`);
        }
      }

      init();

      return () => {
        cancelled = true;
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(t => t.stop());
        }
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
        }
      };
    }, []);

    // Detection loop
    const detect = useCallback(
      (now: number) => {
        rafRef.current = requestAnimationFrame(detect);

        if (now - lastTimeRef.current < FRAME_INTERVAL) return;
        lastTimeRef.current = now;

        const video = videoRef.current;
        const canvas = canvasRef.current;
        const landmarker = landmarkerRef.current;
        if (!video || !canvas || !landmarker || video.readyState < 2) return;

        // FPS counter
        fpsCountRef.current++;
        if (now - fpsTimerRef.current > 1000) {
          fpsRef.current = fpsCountRef.current;
          setFps(fpsCountRef.current);
          fpsCountRef.current = 0;
          fpsTimerRef.current = now;
        }

        // Resize canvas to match video
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Run pose detection
        let result;
        try {
          result = landmarkerRef.current!.detectForVideo(video, Math.round(now));
        } catch {
          return;
        }

        // Draw video frame
        ctx.save();
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1); // mirror
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        ctx.restore();

        if (!result.landmarks || result.landmarks.length === 0) return;

        const rawLandmarks = result.landmarks[0].map(l => ({
          x: l.x,
          y: l.y,
          z: l.z,
          visibility: l.visibility ?? 0,
        })) as PoseLandmarks;

        const smoothedLandmarks = filterRef.current.filter(rawLandmarks);

        const conf = avgConfidence(rawLandmarks);
        setConfidence(conf);

        const com = comProxy(smoothedLandmarks);
        const comPoint: COMPoint = { x: com.x, y: com.y, t: now };

        // Draw skeleton
        drawSkeleton(ctx, smoothedLandmarks, canvas.width, canvas.height, problematicJoints);

        // Draw COM indicator if debug
        if (showDebug) {
          const rawCom = comProxy(rawLandmarks);
          // Raw COM (blue, small)
          ctx.fillStyle = 'rgba(0,100,255,0.6)';
          ctx.beginPath();
          ctx.arc((1 - rawCom.x) * canvas.width, rawCom.y * canvas.height, 4, 0, Math.PI * 2);
          ctx.fill();
          // Smoothed COM (yellow, larger)
          ctx.fillStyle = 'rgba(255,255,0,0.8)';
          ctx.beginPath();
          ctx.arc((1 - com.x) * canvas.width, com.y * canvas.height, 6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Recording indicator
        if (recordingState === 'recording') {
          ctx.fillStyle = 'rgba(255,0,0,0.7)';
          ctx.beginPath();
          ctx.arc(30, 30, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'white';
          ctx.font = '14px sans-serif';
          ctx.fillText('REC', 46, 35);
        }

        // Fire frame callback
        if (onFrame) {
          // Capture image data for replay when recording
          let imageData: ImageData | undefined;
          if (recordingState === 'recording') {
            try {
              imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            } catch {
              // ignore capture failures
            }
          }
          onFrame({
            landmarks: rawLandmarks,
            smoothedLandmarks,
            com: comPoint,
            timestamp: now,
            imageData,
          });
        }
      },
      [onFrame, recordingState, problematicJoints, showDebug]
    );

    // Start detection loop when status clears (camera ready)
    useEffect(() => {
      if (status === '') {
        rafRef.current = requestAnimationFrame(detect);
        return () => {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
      }
    }, [status, detect]);

    return (
      <div style={{ position: 'relative', width: '100%', maxWidth: 640 }}>
        <video
          ref={videoRef}
          playsInline
          muted
          style={{ display: 'none' }}
        />
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: 'auto',
            borderRadius: 8,
            background: '#111',
            display: 'block',
          }}
        />
        {status && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.7)',
              color: '#fff',
              borderRadius: 8,
              padding: 20,
              textAlign: 'center',
              fontSize: 14,
            }}
          >
            {status}
          </div>
        )}
        {recordingState === 'countdown' && countdown > 0 && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.4)',
              borderRadius: 8,
              pointerEvents: 'none',
            }}
          >
            <div style={{
              fontSize: 96,
              fontWeight: 800,
              color: '#fff',
              textShadow: '0 0 30px rgba(68,170,255,0.8)',
            }}>
              {countdown}
            </div>
          </div>
        )}
        {showDebug && !status && (
          <div
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              background: 'rgba(0,0,0,0.6)',
              color: '#0f0',
              padding: '4px 8px',
              borderRadius: 4,
              fontSize: 11,
              fontFamily: 'monospace',
            }}
          >
            FPS: {fps} | Conf: {(confidence * 100).toFixed(0)}%
          </div>
        )}
      </div>
    );
  }
);

CameraPose.displayName = 'CameraPose';

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: PoseLandmarks,
  w: number,
  h: number,
  problematicJoints: number[]
) {
  const toScreen = (lm: { x: number; y: number }) => ({
    x: (1 - lm.x) * w, // mirror
    y: lm.y * h,
  });

  // Draw connections
  ctx.lineWidth = 2;
  for (const [i, j] of SKELETON_CONNECTIONS) {
    const a = landmarks[i];
    const b = landmarks[j];
    if ((a.visibility ?? 0) < 0.3 || (b.visibility ?? 0) < 0.3) continue;
    const pa = toScreen(a);
    const pb = toScreen(b);

    const isProblematic =
      problematicJoints.includes(i) || problematicJoints.includes(j);
    ctx.strokeStyle = isProblematic
      ? 'rgba(255,60,60,0.9)'
      : 'rgba(0,255,128,0.7)';
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  // Draw joints
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i];
    if ((lm.visibility ?? 0) < 0.3) continue;
    const p = toScreen(lm);
    const isProblematic = problematicJoints.includes(i);
    ctx.fillStyle = isProblematic
      ? 'rgba(255,40,40,0.9)'
      : 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, isProblematic ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export default CameraPose;
