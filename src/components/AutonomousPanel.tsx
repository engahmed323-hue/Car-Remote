import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  OctagonAlert,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type {
  AiParkingPlan,
  DriveSubMode,
  FollowDistance,
  GearPosition,
  ParkingManeuver,
  VehicleTelemetry,
} from "../types/vehicle";

interface AutonomousPanelProps {
  telemetry: VehicleTelemetry;
  subMode: DriveSubMode;
  onSubModeChange: (mode: DriveSubMode) => void;
  onTelemetryPatch: (patch: Partial<VehicleTelemetry>) => void;
  onActiveManeuverChange: (active: boolean) => void;
  emergencySignal: number;
}

interface CarPose {
  x: number;
  y: number;
  angleRad: number;
  steerDeg: number;
  gear: GearPosition;
  speedKmh: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function samplePose(waypoints: CarPose[], progress: number): CarPose {
  const clamped = Math.max(0, Math.min(1, progress));
  const maxIdx = waypoints.length - 1;
  const scaled = clamped * maxIdx;
  const i = Math.min(Math.floor(scaled), maxIdx - 1);
  const localT = easeInOutCubic(scaled - i);
  const a = waypoints[i];
  const b = waypoints[i + 1];
  return {
    x: lerp(a.x, b.x, localT),
    y: lerp(a.y, b.y, localT),
    angleRad: lerp(a.angleRad, b.angleRad, localT),
    steerDeg: lerp(a.steerDeg, b.steerDeg, localT),
    gear: localT < 0.92 ? a.gear : b.gear,
    speedKmh: lerp(a.speedKmh, b.speedKmh, localT),
  };
}

// Logical coordinate space: 800 x 440
const PARALLEL_PATH: CarPose[] = [
  { x: 175, y: 150, angleRad: 0, steerDeg: 0, gear: "D", speedKmh: 0 },
  { x: 430, y: 150, angleRad: 0, steerDeg: 0, gear: "D", speedKmh: 7 },
  { x: 545, y: 154, angleRad: 0, steerDeg: -34, gear: "R", speedKmh: 4 },
  { x: 465, y: 215, angleRad: -0.58, steerDeg: -26, gear: "R", speedKmh: 4 },
  { x: 405, y: 274, angleRad: -0.18, steerDeg: 32, gear: "R", speedKmh: 3 },
  { x: 382, y: 286, angleRad: 0, steerDeg: 0, gear: "P", speedKmh: 0 },
];

const PERPENDICULAR_PATH: CarPose[] = [
  { x: 185, y: 146, angleRad: 0, steerDeg: 0, gear: "D", speedKmh: 0 },
  { x: 475, y: 146, angleRad: 0, steerDeg: -38, gear: "D", speedKmh: 6 },
  { x: 525, y: 162, angleRad: 0.45, steerDeg: 38, gear: "R", speedKmh: 4 },
  { x: 455, y: 222, angleRad: 1.05, steerDeg: 28, gear: "R", speedKmh: 3 },
  { x: 402, y: 294, angleRad: Math.PI / 2, steerDeg: 0, gear: "R", speedKmh: 2 },
  { x: 402, y: 318, angleRad: Math.PI / 2, steerDeg: 0, gear: "P", speedKmh: 0 },
];

const EXIT_PATH: CarPose[] = [
  { x: 382, y: 286, angleRad: 0, steerDeg: 0, gear: "R", speedKmh: 0 },
  { x: 356, y: 286, angleRad: 0, steerDeg: -36, gear: "D", speedKmh: 3 },
  { x: 425, y: 245, angleRad: -0.45, steerDeg: -24, gear: "D", speedKmh: 5 },
  { x: 510, y: 175, angleRad: -0.15, steerDeg: 26, gear: "D", speedKmh: 7 },
  { x: 605, y: 150, angleRad: 0, steerDeg: 0, gear: "D", speedKmh: 8 },
];

function drawTopDownCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  length: number,
  width: number,
  options: {
    bodyColor: string;
    roofColor: string;
    isHero?: boolean;
    steerDeg?: number;
    reversing?: boolean;
    turningLeft?: boolean;
    turningRight?: boolean;
    strokeColor?: string;
  },
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  const halfL = length / 2;
  const halfW = width / 2;

  // Soft ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.roundRect(-halfL + 3, -halfW + 6, length, width, 12);
  ctx.fill();

  // Front steerable wheels
  const wheelAngle = ((options.steerDeg ?? 0) * Math.PI) / 180;
  const drawWheel = (wx: number, wy: number, rot: number) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(rot);
    ctx.fillStyle = "#090B0E";
    ctx.beginPath();
    ctx.roundRect(-9, -4, 18, 8, 2);
    ctx.fill();
    ctx.restore();
  };
  drawWheel(halfL - 22, -halfW + 1, wheelAngle * 0.65);
  drawWheel(halfL - 22, halfW - 1, wheelAngle * 0.65);
  drawWheel(-halfL + 22, -halfW + 1, 0);
  drawWheel(-halfL + 22, halfW - 1, 0);

  // Body chassis
  ctx.fillStyle = options.bodyColor;
  ctx.strokeStyle = options.strokeColor ?? "rgba(255,255,255,0.16)";
  ctx.lineWidth = options.isHero ? 1.5 : 1;
  ctx.beginPath();
  ctx.roundRect(-halfL, -halfW, length, width, 13);
  ctx.fill();
  ctx.stroke();

  // Hood crease lines
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(halfL - 10, -halfW + 10);
  ctx.lineTo(halfL - 38, -halfW + 14);
  ctx.moveTo(halfL - 10, halfW - 10);
  ctx.lineTo(halfL - 38, halfW - 14);
  ctx.stroke();

  // Glass cabin roof
  ctx.fillStyle = options.roofColor;
  ctx.beginPath();
  ctx.roundRect(-halfL + 18, -halfW + 7, length - 48, width - 14, 9);
  ctx.fill();

  // Roof center metallic panel
  ctx.fillStyle = options.isHero ? "#182029" : "#151920";
  ctx.beginPath();
  ctx.roundRect(-halfL + 36, -halfW + 10, length - 82, width - 20, 6);
  ctx.fill();

  // Side mirrors
  ctx.fillStyle = options.bodyColor;
  ctx.beginPath();
  ctx.roundRect(halfL - 44, -halfW - 5, 11, 6, 3);
  ctx.roundRect(halfL - 44, halfW - 1, 11, 6, 3);
  ctx.fill();

  if (options.isHero) {
    // DRL Headlights
    ctx.fillStyle = "#E6FFF6";
    ctx.beginPath();
    ctx.roundRect(halfL - 4, -halfW + 8, 4, 12, 2);
    ctx.roundRect(halfL - 4, halfW - 20, 4, 12, 2);
    ctx.fill();

    // Soft light cone
    const headGrad = ctx.createLinearGradient(halfL, 0, halfL + 75, 0);
    headGrad.addColorStop(0, "rgba(210, 255, 240, 0.22)");
    headGrad.addColorStop(1, "rgba(210, 255, 240, 0)");
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(halfL, -halfW + 6);
    ctx.lineTo(halfL + 75, -halfW - 16);
    ctx.lineTo(halfL + 75, halfW + 16);
    ctx.lineTo(halfL, halfW - 6);
    ctx.closePath();
    ctx.fill();

    // Taillights
    ctx.fillStyle = options.reversing ? "#FFFFFF" : "#EF4444";
    ctx.beginPath();
    ctx.roundRect(-halfL, -halfW + 8, 4, 13, 2);
    ctx.roundRect(-halfL, halfW - 21, 4, 13, 2);
    ctx.fill();

    // Amber turn signals if active
    if (options.turningLeft) {
      ctx.fillStyle = "#F59E0B";
      ctx.beginPath();
      ctx.arc(halfL - 4, -halfW + 4, 4, 0, Math.PI * 2);
      ctx.arc(-halfL + 4, -halfW + 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (options.turningRight) {
      ctx.fillStyle = "#F59E0B";
      ctx.beginPath();
      ctx.arc(halfL - 4, halfW - 4, 4, 0, Math.PI * 2);
      ctx.arc(-halfL + 4, halfW - 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function AutonomousPanel({
  telemetry,
  subMode,
  onSubModeChange,
  onTelemetryPatch,
  onActiveManeuverChange,
  emergencySignal,
}: AutonomousPanelProps) {
  // Auto-park state
  const [maneuver, setManeuver] = useState<ParkingManeuver>("parallel");
  const [parkRunning, setParkRunning] = useState(false);
  const [parkProgress, setParkProgress] = useState(0);
  const [parkStatus, setParkStatus] = useState("جاهز لبدء المناورة");
  const [sensorsCm, setSensorsCm] = useState({ front: 215, rear: 185, left: 160, right: 120 });

  // AI Parking plan state
  const [aiPlan, setAiPlan] = useState<AiParkingPlan | null>(null);
  const [aiPlanLoading, setAiPlanLoading] = useState(false);
  const [aiPlanError, setAiPlanError] = useState<string | null>(null);

  // Autopilot state
  const [apEngaged, setApEngaged] = useState(false);
  const [targetSpeedKmh, setTargetSpeedKmh] = useState(90);
  const [followDist, setFollowDist] = useState<FollowDistance>("medium");
  const [laneIndex, setLaneIndex] = useState<-1 | 0 | 1>(0);
  const [leadDistMeters, setLeadDistMeters] = useState(42);
  const [apStatus, setApStatus] = useState("وضع الاستعداد — تحكم السائق");

  const parkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const apCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const laneVisualRef = useRef(0);
  const roadOffsetRef = useRef(0);
  const speedRef = useRef(telemetry.speedKmh);
  const parkProgressRef = useRef(parkProgress);
  const patchRef = useRef(onTelemetryPatch);
  const lastTelemetryPushRef = useRef(0);

  useEffect(() => {
    speedRef.current = telemetry.speedKmh;
  }, [telemetry.speedKmh]);

  useEffect(() => {
    parkProgressRef.current = parkProgress;
  }, [parkProgress]);

  useEffect(() => {
    patchRef.current = onTelemetryPatch;
  }, [onTelemetryPatch]);

  // Handle global emergency stop button from Top Bar
  useEffect(() => {
    if (emergencySignal === 0) return;
    setParkRunning(false);
    setApEngaged(false);
    setParkStatus("تم تفعيل إيقاف الطوارئ الفوري");
    setApStatus("تم فصل القيادة الذاتية وتفعيل التهدئة");
    onTelemetryPatch({ speedKmh: 0, rpm: telemetry.engineRunning ? 780 : 0, gear: "P", throttlePercent: 0, steeringAngleDeg: 0 });
    onActiveManeuverChange(false);
  }, [emergencySignal]);

  // Notify parent when autonomous system is active
  useEffect(() => {
    const active = (subMode === "park" && parkRunning) || (subMode === "autopilot" && apEngaged);
    onActiveManeuverChange(active);
  }, [subMode, parkRunning, apEngaged, onActiveManeuverChange]);

  // Auto-park animation loop
  useEffect(() => {
    if (subMode !== "park") return;
    let rafId = 0;
    let lastTs = performance.now();

    const path =
      maneuver === "perpendicular" ? PERPENDICULAR_PATH : maneuver === "exit" ? EXIT_PATH : PARALLEL_PATH;

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      let nextProg = parkProgress;
      if (parkRunning) {
        nextProg = Math.min(1, parkProgress + dt * 0.115);
        setParkProgress(nextProg);

        const pose = samplePose(path, nextProg);
        const targetRpm = pose.speedKmh > 0 ? 1050 + pose.speedKmh * 90 : 780;
        onTelemetryPatch({
          engineRunning: true,
          ignitionStage: "running",
          gear: pose.gear,
          speedKmh: Math.round(pose.speedKmh),
          rpm: Math.round(targetRpm),
          steeringAngleDeg: Math.round(pose.steerDeg),
          throttlePercent: pose.speedKmh > 0 ? 14 : 0,
          activeModeLabel: maneuver === "exit" ? "خروج آلي من الموقف" : maneuver === "perpendicular" ? "ركن عمودي ذاتي" : "ركن موازي ذاتي",
        });

        // Update ultrasonic sensors smoothly
        const f = Math.round(Math.max(28, 220 - nextProg * 145 + Math.sin(ts / 350) * 8));
        const r = Math.round(Math.max(24, maneuver === "exit" ? 160 + nextProg * 80 : 190 - Math.sin(nextProg * Math.PI) * 140));
        const l = Math.round(Math.max(38, 170 - nextProg * 90));
        const ri = Math.round(Math.max(26, maneuver === "parallel" ? 120 - nextProg * 72 : 95 - nextProg * 35));
        setSensorsCm({ front: f, rear: r, left: l, right: ri });

        if (nextProg < 0.25) {
          setParkStatus(maneuver === "exit" ? "فحص المسار الجانبي والخروج..." : "فحص أبعاد الموقف بالحساسات...");
        } else if (nextProg < 0.72) {
          setParkStatus(pose.gear === "R" ? "الرجوع وتوجيه المقود آلياً..." : "مناورة تعديل الزاوية...");
        } else if (nextProg < 1) {
          setParkStatus("تثبيت السيارة داخل الخطوط...");
        } else {
          setParkRunning(false);
          setParkStatus(maneuver === "exit" ? "اكتمل الخروج الآلي بأمان" : "تم ركن السيارة بنجاح — الغيار على P");
          onTelemetryPatch({ gear: "P", speedKmh: 0, rpm: 780, steeringAngleDeg: 0, throttlePercent: 0 });
        }
      }

      const canvas = parkCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Base asphalt surface
          ctx.fillStyle = "#0F1318";
          ctx.fillRect(0, 0, w, h);

          // Subtle architectural grid
          ctx.strokeStyle = "rgba(255,255,255,0.035)";
          ctx.lineWidth = 1;
          for (let gx = 0; gx < w; gx += 40) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
            ctx.stroke();
          }
          for (let gy = 0; gy < h; gy += 40) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
          }

          // Road lane & curb
          ctx.fillStyle = "#141921";
          ctx.fillRect(0, 88, w, 128);
          ctx.strokeStyle = "rgba(255,255,255,0.12)";
          ctx.setLineDash([18, 16]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 152);
          ctx.lineTo(w, 152);
          ctx.stroke();
          ctx.setLineDash([]);

          // Curb edge
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 218);
          ctx.lineTo(w, 218);
          ctx.stroke();

          // Draw parking bay & parked neighbor cars depending on maneuver
          if (maneuver === "perpendicular") {
            const bayLines = [265, 355, 445, 535];
            ctx.strokeStyle = "rgba(255,255,255,0.25)";
            ctx.lineWidth = 2;
            bayLines.forEach((bx) => {
              ctx.beginPath();
              ctx.moveTo(bx, 232);
              ctx.lineTo(bx, 392);
              ctx.stroke();
            });
            // Target center bay highlight
            ctx.fillStyle = "rgba(16, 185, 129, 0.10)";
            ctx.strokeStyle = "rgba(16, 185, 129, 0.72)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(359, 236, 82, 154, 8);
            ctx.fill();
            ctx.stroke();

            // Neighbor parked cars
            drawTopDownCar(ctx, 310, 318, Math.PI / 2, 126, 56, { bodyColor: "#28303B", roofColor: "#151920" });
            drawTopDownCar(ctx, 490, 318, Math.PI / 2, 126, 56, { bodyColor: "#242B35", roofColor: "#14181F" });
          } else {
            // Parallel bay
            ctx.fillStyle = "rgba(16, 185, 129, 0.10)";
            ctx.strokeStyle = "rgba(16, 185, 129, 0.72)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(306, 246, 154, 78, 8);
            ctx.fill();
            ctx.stroke();

            // Neighbor parked cars
            drawTopDownCar(ctx, 212, 286, 0, 134, 58, { bodyColor: "#2A323D", roofColor: "#151920" });
            drawTopDownCar(ctx, 558, 286, 0, 134, 58, { bodyColor: "#232A34", roofColor: "#14181F" });
          }

          // Planned trajectory path
          ctx.strokeStyle = "rgba(16, 185, 129, 0.65)";
          ctx.lineWidth = 2.5;
          ctx.setLineDash([7, 7]);
          ctx.beginPath();
          for (let s = 0; s <= 40; s++) {
            const p = samplePose(path, s / 40);
            if (s === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          // Active hero car pose
          const current = samplePose(path, parkProgress);

          // Ultrasonic radar arcs around hero car
          ctx.save();
          ctx.translate(current.x, current.y);
          ctx.rotate(current.angleRad);
          const sweepPulse = (ts % 1600) / 1600;
          [0, 0.5].forEach((offset) => {
            const phase = (sweepPulse + offset) % 1;
            const radius = 56 + phase * 42;
            const alpha = (1 - phase) * 0.28;
            ctx.strokeStyle = sensorsCm.rear < 55 || sensorsCm.front < 55 ? `rgba(245,158,11,${alpha})` : `rgba(16,185,129,${alpha})`;
            ctx.lineWidth = 2;
            // Rear arc
            ctx.beginPath();
            ctx.arc(-50, 0, radius, Math.PI * 0.72, Math.PI * 1.28);
            ctx.stroke();
            // Front arc
            ctx.beginPath();
            ctx.arc(50, 0, radius * 0.85, -Math.PI * 0.26, Math.PI * 0.26);
            ctx.stroke();
          });
          ctx.restore();

          drawTopDownCar(ctx, current.x, current.y, current.angleRad, 134, 58, {
            bodyColor: "#46515E",
            roofColor: "#1E2732",
            isHero: true,
            steerDeg: current.steerDeg,
            reversing: current.gear === "R",
            turningLeft: parkRunning && current.steerDeg < -12,
            turningRight: parkRunning && current.steerDeg > 12,
            strokeColor: parkRunning ? "rgba(16,185,129,0.75)" : "rgba(255,255,255,0.28)",
          });

          // Corner canvas label (subtle)
          ctx.fillStyle = "rgba(243,245,247,0.72)";
          ctx.font = "500 13px 'IBM Plex Mono', monospace";
          ctx.textAlign = "left";
          ctx.fillText(`GEAR ${current.gear}  |  STEER ${Math.round(current.steerDeg)}°`, 24, 34);
          ctx.fillStyle = "rgba(16,185,129,0.9)";
          ctx.textAlign = "right";
          ctx.fillText(`${Math.round(parkProgress * 100)}%`, w - 24, 34);
        }
      }

      if (parkRunning) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [subMode, maneuver, parkRunning, parkProgress, sensorsCm.front, sensorsCm.rear]);

  // Autopilot highway canvas animation loop
  useEffect(() => {
    if (subMode !== "autopilot") return;
    let rafId = 0;
    let lastTs = performance.now();

    const followGapMap: Record<FollowDistance, number> = {
      close: 24,
      medium: 42,
      far: 64,
    };

    const renderAp = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const prevSpeed = speedRef.current;
      const desiredSpeed = apEngaged ? targetSpeedKmh : 0;
      const smoothSpeed = apEngaged
        ? prevSpeed + (desiredSpeed - prevSpeed) * Math.min(1, dt * 1.8)
        : Math.max(0, prevSpeed - dt * 28);
      speedRef.current = smoothSpeed;

      const laneTarget = laneIndex;
      laneVisualRef.current = lerp(laneVisualRef.current, laneTarget, Math.min(1, dt * 3.2));
      roadOffsetRef.current += smoothSpeed * dt * 2.1;

      const desiredGap = followGapMap[followDist] + Math.sin(ts / 2200) * 3.2;
      if (apEngaged && ts - lastTelemetryPushRef.current > 180) {
        lastTelemetryPushRef.current = ts;
        setLeadDistMeters(Math.round(desiredGap));
        const rpm = Math.round(1150 + smoothSpeed * 24);
        const steerDelta = (laneTarget - laneVisualRef.current) * 18;
        patchRef.current({
          engineRunning: true,
          ignitionStage: "running",
          gear: "D",
          speedKmh: Math.round(smoothSpeed),
          rpm,
          throttlePercent: Math.round(Math.min(68, 10 + smoothSpeed * 0.45)),
          steeringAngleDeg: Math.round(steerDelta),
          activeModeLabel: "القيادة الذاتية — مثبت مسار وتكيّف سرعة",
        });
        if (Math.abs(laneTarget - laneVisualRef.current) > 0.14) {
          setApStatus(laneTarget < laneVisualRef.current ? "تغيير المسار لليسار بأمان..." : "تغيير المسار لليمين بأمان...");
        } else {
          setApStatus(`ثبات في المسار — سرعة ${Math.round(smoothSpeed)} كم/س`);
        }
      }

      const canvas = apCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const horizonY = 128;
          const vanishX = w / 2 - laneVisualRef.current * 42;

          ctx.clearRect(0, 0, w, h);

          // Night sky gradient
          const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
          sky.addColorStop(0, "#090B0E");
          sky.addColorStop(1, "#12171F");
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, w, horizonY);

          // Ground shoulder
          ctx.fillStyle = "#0D1116";
          ctx.fillRect(0, horizonY, w, h - horizonY);

          // 3-lane highway trapezoid
          const leftBottom = w / 2 - 360 - laneVisualRef.current * 110;
          const rightBottom = w / 2 + 360 - laneVisualRef.current * 110;
          const leftTop = vanishX - 52;
          const rightTop = vanishX + 52;

          ctx.fillStyle = "#141922";
          ctx.beginPath();
          ctx.moveTo(leftTop, horizonY);
          ctx.lineTo(rightTop, horizonY);
          ctx.lineTo(rightBottom, h);
          ctx.lineTo(leftBottom, h);
          ctx.closePath();
          ctx.fill();

          // Outer road edges
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(leftTop, horizonY);
          ctx.lineTo(leftBottom, h);
          ctx.moveTo(rightTop, horizonY);
          ctx.lineTo(rightBottom, h);
          ctx.stroke();

          // Active lane corridor fill
          if (apEngaged) {
            const cTopL = vanishX - 18 + laneVisualRef.current * 18;
            const cTopR = vanishX + 18 + laneVisualRef.current * 18;
            const cBotL = w / 2 - 118;
            const cBotR = w / 2 + 118;
            const corridorGrad = ctx.createLinearGradient(0, horizonY, 0, h - 60);
            corridorGrad.addColorStop(0, "rgba(16, 185, 129, 0.04)");
            corridorGrad.addColorStop(1, "rgba(16, 185, 129, 0.24)");
            ctx.fillStyle = corridorGrad;
            ctx.beginPath();
            ctx.moveTo(cTopL, horizonY + 18);
            ctx.lineTo(cTopR, horizonY + 18);
            ctx.lineTo(cBotR, h);
            ctx.lineTo(cBotL, h);
            ctx.closePath();
            ctx.fill();
          }

          // Animated dashed lane dividers (2 interior dividers for 3 lanes)
          const numDashes = 10;
          [0.333, 0.666].forEach((ratio) => {
            for (let d = 0; d < numDashes; d++) {
              const p1 = ((d + (roadOffsetRef.current % 120) / 120) / numDashes);
              const p2 = p1 + 0.048;
              const y1 = horizonY + Math.pow(p1, 2.2) * (h - horizonY);
              const y2 = horizonY + Math.pow(Math.min(1, p2), 2.2) * (h - horizonY);
              const xTop = lerp(leftTop, rightTop, ratio);
              const xBot = lerp(leftBottom, rightBottom, ratio);
              const x1 = lerp(xTop, xBot, Math.pow(p1, 2.2));
              const x2 = lerp(xTop, xBot, Math.pow(Math.min(1, p2), 2.2));

              ctx.strokeStyle = `rgba(255,255,255,${0.12 + p1 * 0.45})`;
              ctx.lineWidth = 1 + p1 * 3;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
            }
          });

          // Lead vehicle ahead in center lane
          const gapNorm = Math.max(0.26, Math.min(0.68, desiredGap / 95));
          const leadY = horizonY + (1 - gapNorm) * 145;
          const leadScale = 0.48 + (1 - gapNorm) * 0.46;
          const leadX = lerp(vanishX, w / 2 - laneVisualRef.current * 110, (leadY - horizonY) / (h - horizonY));

          // Radar lock line to lead car
          if (apEngaged) {
            ctx.strokeStyle = "rgba(16,185,129,0.75)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(leadX - 24 * leadScale, leadY + 26 * leadScale);
            ctx.lineTo(leadX + 24 * leadScale, leadY + 26 * leadScale);
            ctx.stroke();

            ctx.fillStyle = "rgba(16,185,129,0.92)";
            ctx.font = "500 12px 'IBM Plex Mono', monospace";
            ctx.textAlign = "center";
            ctx.fillText(`${Math.round(desiredGap)}m`, leadX, leadY - 28 * leadScale);
          }

          // Lead car rear silhouette
          ctx.save();
          ctx.translate(leadX, leadY);
          ctx.scale(leadScale, leadScale);
          ctx.fillStyle = "#29323D";
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-42, -24, 84, 42, 10);
          ctx.fill();
          ctx.stroke();
          // Rear windshield
          ctx.fillStyle = "#121820";
          ctx.beginPath();
          ctx.roundRect(-31, -20, 62, 17, 6);
          ctx.fill();
          // Taillights
          ctx.fillStyle = "#EF4444";
          ctx.fillRect(-36, -1, 16, 5);
          ctx.fillRect(20, -1, 16, 5);
          ctx.restore();

          // Hero vehicle rear view anchored at bottom center
          ctx.save();
          ctx.translate(w / 2, h - 54);
          // Shadow
          ctx.fillStyle = "rgba(0,0,0,0.5)";
          ctx.beginPath();
          ctx.ellipse(0, 32, 76, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          // Lower body
          ctx.fillStyle = "#3E4854";
          ctx.strokeStyle = apEngaged ? "rgba(16,185,129,0.75)" : "rgba(255,255,255,0.24)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-64, -22, 128, 52, 14);
          ctx.fill();
          ctx.stroke();
          // Cabin glass
          ctx.fillStyle = "#151C25";
          ctx.beginPath();
          ctx.roundRect(-48, -42, 96, 28, 12);
          ctx.fill();
          // LED taillight bar
          ctx.fillStyle = apEngaged ? "#10B981" : "#EF4444";
          ctx.fillRect(-52, -4, 104, 4);
          // License plate indent
          ctx.fillStyle = "#1A212B";
          ctx.beginPath();
          ctx.roundRect(-18, 8, 36, 12, 3);
          ctx.fill();
          ctx.restore();

          // HUD Speed & Lane label
          ctx.fillStyle = "#F3F5F7";
          ctx.font = "600 28px 'IBM Plex Mono', monospace";
          ctx.textAlign = "left";
          ctx.fillText(`${Math.round(smoothSpeed)}`, 24, 42);
          ctx.fillStyle = "rgba(152,162,176,0.85)";
          ctx.font = "500 12px 'IBM Plex Sans Arabic', sans-serif";
          ctx.fillText("كم/س", 24, 60);

          ctx.fillStyle = apEngaged ? "rgba(16,185,129,0.95)" : "rgba(152,162,176,0.75)";
          ctx.font = "500 12px 'IBM Plex Mono', monospace";
          ctx.textAlign = "right";
          ctx.fillText(apEngaged ? "AUTOPILOT ENGAGED" : "STANDBY", w - 24, 34);
        }
      }

      rafId = requestAnimationFrame(renderAp);
    };

    rafId = requestAnimationFrame(renderAp);
    return () => cancelAnimationFrame(rafId);
  }, [subMode, apEngaged, targetSpeedKmh, followDist, laneIndex]);

  const handleManeuverSelect = (next: ParkingManeuver) => {
    setManeuver(next);
    setParkRunning(false);
    setParkProgress(0);
    setAiPlan(null);
    setAiPlanError(null);
    setParkStatus("تم تحديث نوع الموقف — جاهز للبدء");
  };

  const handleRequestAiParkingPlan = async () => {
    setAiPlanLoading(true);
    setAiPlanError(null);
    try {
      const response = await fetch("/api/ai/parking-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maneuver,
          spaceLengthM: maneuver === "perpendicular" ? 5.2 : 5.9,
          spaceWidthM: maneuver === "perpendicular" ? 2.55 : 2.4,
          batteryVolts: telemetry.batteryVolts,
          fuelPercent: telemetry.fuelPercent,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.plan) {
        setAiPlanError(data.error || "تعذر إنشاء خطة الركن الآن.");
      } else {
        setAiPlan(data.plan as AiParkingPlan);
      }
    } catch {
      setAiPlanError("تعذر الاتصال بالخادم لتوليد خطة الركن.");
    } finally {
      setAiPlanLoading(false);
    }
  };

  const toggleAutopilot = () => {
    if (!apEngaged) {
      setApEngaged(true);
      onTelemetryPatch({ engineRunning: true, ignitionStage: "running", gear: "D" });
    } else {
      setApEngaged(false);
      setApStatus("تم فصل القيادة الذاتية — تحكم السائق");
      onTelemetryPatch({ speedKmh: 0, rpm: telemetry.engineRunning ? 780 : 0, gear: "P", throttlePercent: 0, steeringAngleDeg: 0 });
    }
  };

  return (
    <section className="space-y-8">
      {/* Section Heading & Sub-Mode Segmented Control */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.08] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-emerald-400">الخيار الأول · أنظمة المساعدة الذكية</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F7]">
            القيادة الذاتية والركن الذاتي
          </h1>
          <p className="text-sm text-[#98A2B0] max-w-2xl">
            محاكاة تفاعلية حية لمناورات الركن الآلي وتثبيت المسار مرتبطة بقراءات وحدة OBD-II ومخطط الذكاء الاصطناعي.
          </p>
        </div>

        {/* Segmented Control (Interactive Filter Buttons) */}
        <div className="inline-flex items-center gap-1 p-1 bg-[#12161B] rounded-lg border border-white/[0.08] self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              setApEngaged(false);
              onSubModeChange("park");
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subMode === "park"
                ? "bg-emerald-500 text-[#07110D]"
                : "text-[#98A2B0] hover:text-[#F3F5F7]"
            }`}
          >
            الركن الذاتي
          </button>
          <button
            type="button"
            onClick={() => {
              setParkRunning(false);
              onSubModeChange("autopilot");
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subMode === "autopilot"
                ? "bg-emerald-500 text-[#07110D]"
                : "text-[#98A2B0] hover:text-[#F3F5F7]"
            }`}
          >
            القيادة الذاتية
          </button>
        </div>
      </div>

      {/* Main Split Grid: Canvas Viewport + Control Column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Canvas Stage */}
        <div className="lg:col-span-8 bg-[#12161B] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col">
          {subMode === "park" ? (
            <>
              <div className="relative flex-1 min-h-[320px] sm:min-h-[390px] bg-[#0F1318]">
                <canvas
                  ref={parkCanvasRef}
                  width={800}
                  height={440}
                  className="w-full h-full object-cover block"
                />
              </div>
              {/* Canvas Footer Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-t border-white/[0.08] text-sm">
                <div className="flex items-center gap-2 text-[#F3F5F7]">
                  <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{parkStatus}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#98A2B0] font-mono tabular-nums">
                  <span>أمام: {sensorsCm.front} cm</span>
                  <span>خلف: {sensorsCm.rear} cm</span>
                  <span>يسار: {sensorsCm.left} cm</span>
                  <span>يمين: {sensorsCm.right} cm</span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="relative flex-1 min-h-[320px] sm:min-h-[390px] bg-[#090B0E]">
                <canvas
                  ref={apCanvasRef}
                  width={800}
                  height={440}
                  className="w-full h-full object-cover block"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-t border-white/[0.08] text-sm">
                <div className="flex items-center gap-2 text-[#F3F5F7]">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{apStatus}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#98A2B0] font-mono tabular-nums">
                  <span>مسافة الأمان: {leadDistMeters} m</span>
                  <span>الهدف: {targetSpeedKmh} km/h</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Control Column (RTL: Left Side) */}
        <div className="lg:col-span-4 bg-[#12161B] border border-white/[0.08] rounded-xl p-6 flex flex-col justify-between gap-6">
          {subMode === "park" ? (
            <>
              <div className="space-y-6">
                <div className="space-y-3">
                  <h2 className="text-sm font-semibold text-[#F3F5F7]">اختر نوع الركن</h2>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "parallel" as const, label: "موازي" },
                      { id: "perpendicular" as const, label: "عمودي" },
                      { id: "exit" as const, label: "خروج" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleManeuverSelect(opt.id)}
                        className={`py-2.5 px-3 text-sm font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                          maneuver === opt.id
                            ? "bg-emerald-500/15 border-emerald-500/60 text-emerald-300"
                            : "bg-[#181D24] border-white/[0.08] text-[#98A2B0] hover:text-[#F3F5F7]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#98A2B0]">
                    <span>تقدم المناورة</span>
                    <span className="font-mono tabular-nums text-[#F3F5F7]">
                      {Math.round(parkProgress * 100)}%
                    </span>
                  </div>
                  <div className="h-2 bg-white/[0.08] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-[width] duration-150"
                      style={{ width: `${Math.round(parkProgress * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Clean Key-Value Readouts */}
                <div className="divide-y divide-white/[0.07] text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-[#98A2B0]">وضع الغيار</span>
                    <span className="font-mono font-semibold text-[#F3F5F7]">{telemetry.gear}</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-[#98A2B0]">زاوية المقود</span>
                    <span className="font-mono tabular-nums text-[#F3F5F7]">{telemetry.steeringAngleDeg}°</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-[#98A2B0]">السرعة الحالية</span>
                    <span className="font-mono tabular-nums text-[#F3F5F7]">{telemetry.speedKmh} كم/س</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-[#98A2B0]">حالة البطارية</span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      {telemetry.batteryVolts.toFixed(1)} V
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (parkProgress >= 1) setParkProgress(0);
                    setParkRunning((prev) => !prev);
                  }}
                  className="w-full py-3 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07110D] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {parkRunning ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>إيقاف مؤقت</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>{parkProgress >= 1 ? "إعادة المناورة" : "بدء الركن الذاتي"}</span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setParkRunning(false);
                      setParkProgress(0);
                      setParkStatus("تمت إعادة التهيئة");
                      onTelemetryPatch({ gear: "P", speedKmh: 0, steeringAngleDeg: 0 });
                    }}
                    className="py-2.5 px-3 rounded-lg bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-[#F3F5F7] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestAiParkingPlan}
                    disabled={aiPlanLoading}
                    className="py-2.5 px-3 rounded-lg bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-emerald-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiPlanLoading ? "جاري التخطيط..." : "خطة AI"}</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#F3F5F7] flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                      <span>السرعة المستهدفة</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-400">
                      {targetSpeedKmh} كم/س
                    </span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={130}
                    step={5}
                    value={targetSpeedKmh}
                    onChange={(e) => setTargetSpeedKmh(Number(e.target.value))}
                    className="w-full cockpit-slider"
                    aria-label="السرعة المستهدفة"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-[#647082]">
                    <span>30 km/h</span>
                    <span>80 km/h</span>
                    <span>130 km/h</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <span className="text-sm font-medium text-[#F3F5F7] block">مسافة التتابع الذكي</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "close" as const, label: "قريب" },
                      { id: "medium" as const, label: "متوسط" },
                      { id: "far" as const, label: "بعيد" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFollowDist(opt.id)}
                        className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          followDist === opt.id
                            ? "bg-emerald-500/15 border-emerald-500/60 text-emerald-300"
                            : "bg-[#181D24] border-white/[0.08] text-[#98A2B0] hover:text-[#F3F5F7]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <span className="text-sm font-medium text-[#F3F5F7] block">تغيير المسار التلقائي</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!apEngaged || laneIndex === 1}
                      onClick={() => setLaneIndex((prev) => (prev === -1 ? 0 : 1))}
                      className="py-2.5 px-3 rounded-lg bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-[#F3F5F7] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>مسار يمين</span>
                    </button>
                    <button
                      type="button"
                      disabled={!apEngaged || laneIndex === -1}
                      onClick={() => setLaneIndex((prev) => (prev === 1 ? 0 : -1))}
                      className="py-2.5 px-3 rounded-lg bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-[#F3F5F7] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>مسار يسار</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={toggleAutopilot}
                  className={`w-full py-3 px-4 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    apEngaged
                      ? "bg-red-500/90 hover:bg-red-500 text-white"
                      : "bg-emerald-500 hover:bg-emerald-400 text-[#07110D]"
                  }`}
                >
                  {apEngaged ? (
                    <>
                      <OctagonAlert className="w-4 h-4" />
                      <span>إيقاف القيادة الذاتية</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>تفعيل القيادة الذاتية</span>
                    </>
                  )}
                </button>
                <p className="text-xs text-[#647082] leading-relaxed">
                  هذا الوضع يعمل كمحاكي تفاعلي متزامن مع بيانات السيارة ولا يغني عن إشراف السائق.
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Live AI Parking Plan Output (when requested) */}
      {subMode === "park" && (aiPlan || aiPlanError) && (
        <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-6 space-y-4">
          {aiPlanError ? (
            <p className="text-sm text-amber-400">{aiPlanError}</p>
          ) : aiPlan ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#F3F5F7]">خطة الركن المقترحة من الذكاء الاصطناعي</h3>
                  <p className="text-sm text-[#98A2B0] mt-0.5">{aiPlan.summary}</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#98A2B0] font-mono tabular-nums">
                  <span className="text-emerald-400 font-sans font-semibold">{aiPlan.readiness}</span>
                  <span>·</span>
                  <span>السرعة القصوى {aiPlan.maxSpeedKmh} كم/س</span>
                  <span>·</span>
                  <span>أقصى توجيه {aiPlan.maxSteeringDeg}°</span>
                </div>
              </div>
              <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {aiPlan.steps.map((step, idx) => (
                  <li key={idx} className="space-y-1.5">
                    <span className="font-mono text-xs text-emerald-400">0{idx + 1}.</span>
                    <p className="text-sm text-[#E2E7EC] leading-relaxed">{step}</p>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </div>
      )}

      {/* Full-Width Telemetry Readout Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-2 border-t border-white/[0.08]">
        <div>
          <p className="text-xs text-[#98A2B0]">سرعة المحرك</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#F3F5F7] mt-1">
            {telemetry.rpm} <span className="text-xs font-normal text-[#647082]">RPM</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-[#98A2B0]">حرارة التبريد</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#F3F5F7] mt-1">
            {Math.round(telemetry.coolantTempC)} <span className="text-xs font-normal text-[#647082]">°C</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-[#98A2B0]">مستوى الوقود</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#F3F5F7] mt-1">
            {Math.round(telemetry.fuelPercent)} <span className="text-xs font-normal text-[#647082]">%</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-[#98A2B0]">فتحة الخانق</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#F3F5F7] mt-1">
            {Math.round(telemetry.throttlePercent)} <span className="text-xs font-normal text-[#647082]">%</span>
          </p>
        </div>
      </div>
    </section>
  );
}
