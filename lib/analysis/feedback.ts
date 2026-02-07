import {
  StandingMetrics,
  ApproachMetrics,
  JumpMetrics,
  JumpMode,
  FeedbackCue,
  FeedbackResult,
  MP,
} from '../types';

function standingFeedback(m: StandingMetrics): FeedbackResult {
  const cues: FeedbackCue[] = [];
  const problematicJoints: number[] = [];
  let score = 70; // base

  // 1. Countermovement depth
  // Positive = COM went down (good). Optimal ~0.3-0.5 normalized.
  if (m.countermovementDepth < 0.15) {
    cues.push({
      area: 'Countermovement',
      issue: 'Countermovement is too shallow — you\'re not loading enough.',
      drill: 'Practice pause squats: squat to parallel, pause 2s, then jump. Focus on feeling the stretch reflex.',
      severity: 'warning',
    });
    score -= 10;
  } else if (m.countermovementDepth > 0.6) {
    cues.push({
      area: 'Countermovement',
      issue: 'Countermovement is too deep — you may be losing elastic energy.',
      drill: 'Try a quarter-squat depth jump. Drop from a low box, land, and immediately jump with minimal bend.',
      severity: 'warning',
    });
    score -= 8;
  } else {
    score += 5;
  }

  // 2. Knee angles at bottom (ideal: 80-110°)
  const avgKnee = (m.kneeAngleBottomL + m.kneeAngleBottomR) / 2;
  if (avgKnee < 70) {
    cues.push({
      area: 'Knee Flexion',
      issue: `Knees are bending too much at the bottom (${avgKnee.toFixed(0)}°). This wastes energy.`,
      drill: 'Focus on a quick, shallow countermovement. Practice wall sits at 90° to find optimal depth.',
      severity: 'warning',
    });
    problematicJoints.push(MP.LEFT_KNEE, MP.RIGHT_KNEE);
    score -= 8;
  } else if (avgKnee > 140) {
    cues.push({
      area: 'Knee Flexion',
      issue: `Knees barely bending (${avgKnee.toFixed(0)}°). You need more countermovement.`,
      drill: 'Practice squat jumps: full squat then explode up. Build comfort with deeper flexion.',
      severity: 'warning',
    });
    problematicJoints.push(MP.LEFT_KNEE, MP.RIGHT_KNEE);
    score -= 8;
  } else {
    score += 5;
  }

  // 3. Trunk lean at takeoff (ideal: <15° from vertical)
  if (m.trunkLeanAtTakeoff > 20) {
    cues.push({
      area: 'Trunk Position',
      issue: `Excessive forward lean at takeoff (${m.trunkLeanAtTakeoff.toFixed(0)}°). This directs force forward instead of up.`,
      drill: 'Practice jumping with hands behind head. Focus on chest up and driving hips through at takeoff.',
      severity: 'bad',
    });
    problematicJoints.push(MP.LEFT_SHOULDER, MP.RIGHT_SHOULDER);
    score -= 12;
  } else if (m.trunkLeanAtTakeoff > 12) {
    score += 3;
  } else {
    score += 5;
  }

  // 4. Valgus (knee cave)
  const maxValgus = Math.max(Math.abs(m.valgusIndicatorL), Math.abs(m.valgusIndicatorR));
  if (maxValgus > 0.15) {
    const side = Math.abs(m.valgusIndicatorL) > Math.abs(m.valgusIndicatorR) ? 'left' : 'right';
    cues.push({
      area: 'Knee Valgus',
      issue: `${side.charAt(0).toUpperCase() + side.slice(1)} knee is caving inward during loading. This is an injury risk and power leak.`,
      drill: 'Band walks and single-leg mini squats with a band above knees. Focus on pushing knees out over toes.',
      severity: 'bad',
    });
    problematicJoints.push(
      side === 'left' ? MP.LEFT_KNEE : MP.RIGHT_KNEE
    );
    score -= 15;
  } else {
    score += 5;
  }

  // 5. Arm swing timing (ideal: arms start swinging 100-300ms before takeoff)
  if (m.armSwingTiming > -50) {
    cues.push({
      area: 'Arm Swing',
      issue: 'Arms are late — they should start swinging up before takeoff.',
      drill: 'Practice arm swing drills: swing arms overhead while standing, then coordinate with a jump. Arms should lead the takeoff.',
      severity: 'warning',
    });
    problematicJoints.push(MP.LEFT_WRIST, MP.RIGHT_WRIST);
    score -= 8;
  } else if (m.armSwingTiming < -500) {
    cues.push({
      area: 'Arm Swing',
      issue: 'Arms are swinging too early — they\'re decoupled from the jump.',
      drill: 'Focus on timing: arms should reach peak velocity at the moment of takeoff. Practice with a 3-2-1-jump countdown.',
      severity: 'warning',
    });
    score -= 5;
  } else {
    score += 5;
  }

  // 6. Jump height bonus
  if (m.jumpHeight > 0.6) {
    score += 10;
  } else if (m.jumpHeight > 0.4) {
    score += 5;
  }

  // Hip angle feedback
  const avgHip = (m.hipAngleBottomL + m.hipAngleBottomR) / 2;
  if (avgHip < 60) {
    cues.push({
      area: 'Hip Flexion',
      issue: `Hips are closing too much at the bottom (${avgHip.toFixed(0)}°). This limits power output.`,
      drill: 'Work on hip mobility: deep goblet squats and hip flexor stretches. Aim for a more upright torso.',
      severity: 'warning',
    });
    problematicJoints.push(MP.LEFT_HIP, MP.RIGHT_HIP);
    score -= 5;
  }

  score = Math.max(0, Math.min(100, score));

  // Ensure we have at least 3 cues
  if (cues.length === 0) {
    cues.push({
      area: 'Overall',
      issue: 'Solid jump mechanics! Focus on explosive power development.',
      drill: 'Progress to depth jumps and weighted jump squats to increase power output.',
      severity: 'good',
    });
  }

  return { score, cues, problematicJoints };
}

function approachFeedback(m: ApproachMetrics): FeedbackResult {
  const cues: FeedbackCue[] = [];
  const problematicJoints: number[] = [];
  let score = 70;

  // 1. Approach speed
  if (m.approachSpeed < 0.5) {
    cues.push({
      area: 'Approach Speed',
      issue: 'Approach speed is low. More speed = more energy to convert.',
      drill: 'Practice 3-step and 4-step approaches at increasing speeds. Mark your steps for consistency.',
      severity: 'warning',
    });
    score -= 8;
  } else if (m.approachSpeed > 3.0) {
    cues.push({
      area: 'Approach Speed',
      issue: 'Very fast approach — make sure you can control the plant.',
      drill: 'Practice approach speed control: run at 80% then gradually increase while maintaining form.',
      severity: 'warning',
    });
    score -= 3;
  } else {
    score += 5;
  }

  // 2. Speed drop at plant (some drop is expected, too much = energy loss)
  if (m.speedDropAtPlant > 1.0) {
    cues.push({
      area: 'Plant Braking',
      issue: 'Too much speed lost at the plant foot. You\'re braking instead of converting.',
      drill: 'Practice penultimate-plant drills: focus on a long penultimate step and quick plant. The plant foot should be slightly ahead, not way out front.',
      severity: 'bad',
    });
    problematicJoints.push(MP.LEFT_ANKLE, MP.RIGHT_ANKLE);
    score -= 12;
  } else if (m.speedDropAtPlant < 0.1) {
    cues.push({
      area: 'Plant Conversion',
      issue: 'Not enough horizontal-to-vertical conversion at plant. You may be running through the jump.',
      drill: 'Work on plant foot placement: step slightly ahead of your COM. Think "up" not "forward" at plant.',
      severity: 'warning',
    });
    score -= 8;
  } else {
    score += 5;
  }

  // 3. Penultimate step length
  if (m.penultimateStepLength < 0.3) {
    cues.push({
      area: 'Penultimate Step',
      issue: 'Penultimate step is too short. This step should be your longest to lower COM for conversion.',
      drill: 'Mark your penultimate step with tape. Practice extending it while keeping speed. Think "long-short" for the last two steps.',
      severity: 'warning',
    });
    score -= 8;
  } else if (m.penultimateStepLength > 1.5) {
    cues.push({
      area: 'Penultimate Step',
      issue: 'Penultimate step is excessively long — you may be overreaching.',
      drill: 'Shorten your approach marks slightly. The penultimate should lower your COM, not cause you to lunge.',
      severity: 'warning',
    });
    score -= 5;
  } else {
    score += 5;
  }

  // 4. Plant stiffness (higher = stiffer/better for energy transfer)
  if (m.plantStiffness < 50) {
    cues.push({
      area: 'Plant Stiffness',
      issue: 'Plant leg is too soft — knee is collapsing at plant. This leaks energy.',
      drill: 'Strengthen plant leg: single-leg box landings, landing stiff and bouncing up immediately. Think "pogo stick" at the plant.',
      severity: 'bad',
    });
    problematicJoints.push(MP.LEFT_KNEE, MP.RIGHT_KNEE);
    score -= 12;
  } else {
    score += 5;
  }

  // 5. Takeoff angle (ideal: 60-80° from horizontal for volleyball/basketball)
  if (m.takeoffAngle < 45) {
    cues.push({
      area: 'Takeoff Angle',
      issue: `Takeoff angle is too flat (${m.takeoffAngle.toFixed(0)}°). You're jumping forward more than up.`,
      drill: 'Focus on driving your hips up at takeoff. Swing arms straight up, not forward. Plant foot should be slightly ahead of COM.',
      severity: 'warning',
    });
    score -= 8;
  } else if (m.takeoffAngle > 85) {
    cues.push({
      area: 'Takeoff Angle',
      issue: `Takeoff angle is very vertical (${m.takeoffAngle.toFixed(0)}°). You may not be using approach momentum.`,
      drill: 'Don\'t brake completely at the plant. Allow some forward momentum to carry through for a more natural trajectory.',
      severity: 'warning',
    });
    score -= 5;
  } else {
    score += 5;
  }

  // 6. Jump height
  if (m.jumpHeight > 0.7) {
    score += 10;
  } else if (m.jumpHeight > 0.4) {
    score += 5;
  }

  score = Math.max(0, Math.min(100, score));

  if (cues.length === 0) {
    cues.push({
      area: 'Overall',
      issue: 'Great approach jump mechanics! Focus on consistency and power.',
      drill: 'Progress to higher-speed approaches and add sport-specific movements (e.g., arm swing for volleyball spike).',
      severity: 'good',
    });
  }

  return { score, cues, problematicJoints };
}

export function generateFeedback(mode: JumpMode, metrics: JumpMetrics): FeedbackResult {
  return mode === 'standing'
    ? standingFeedback(metrics as StandingMetrics)
    : approachFeedback(metrics as ApproachMetrics);
}
