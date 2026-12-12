import { onCleanup, onMount, createSignal, createEffect } from "solid-js";
import type { Component } from "solid-js";
import { particleMode } from "../utils/state";
import { palette } from "../palette";
import { look } from "../secrets/look";

const COMMIT_GREENS = ["#0e4429", "#006d32", "#26a641", "#39d353"];
const CHOIR = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
let choir: AudioContext | undefined;

function chime(at: number) {
  choir ??= new AudioContext();
  const ctx = choir;
  if (ctx.state !== "running") return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = CHOIR[Math.floor(at * CHOIR.length) % CHOIR.length];
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.025, ctx.currentTime + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 1.5);
}

interface Particle {
  x: number;
  y: number;
  maxSize: number;
  currentSize: number;
  increasing: boolean;
  speedX: number;
  speedY: number;
  emoji?: string;
  isImage?: boolean;
  tint?: string;
}

const Particles: Component = () => {
  const SPEED = 0.1;
  const SIZE = 2;
  const GROWTH = 0.01;
  const MAX_AMOUNT = 120;
  const COLOR = palette.starlight;
  const ALPHA = 0.5;
  const LINK = 110;

  const EMOJI_SIZE = 50;
  const EMOJI_GROWTH = 0.1;

  const IMAGE_SIZE = 48;
  const IMAGE_GROWTH = 0.12;

  const [canvasSize, setCanvasSize] = createSignal({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  let currentAmount = 0;
  let canvasRef: HTMLCanvasElement | undefined;
  const particles: Particle[] = [];
  let animationFrameId: number;

  const [spriteImage, setSpriteImage] = createSignal<HTMLImageElement | null>(null);
  const [spriteReady, setSpriteReady] = createSignal(false);

  const handleResize = () => {
    setCanvasSize({ width: window.innerWidth, height: window.innerHeight });

    // Clear existing particles and reinitialize to prevent stretching
    particles.length = 0;
    currentAmount = 0;

    // Update canvas dimensions immediately
    if (canvasRef) {
      canvasRef.width = window.innerWidth;
      canvasRef.height = window.innerHeight;
    }
  };

  const initParticles = () => {
    const canvas = canvasRef;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Update canvas dimensions
    const { width, height } = canvasSize();
    canvas.width = width;
    canvas.height = height;

    const createParticle = () => {
      currentAmount++;
      const mode = particleMode();
      const isEmojiMode = mode.kind === "emoji";
      const isImageMode = mode.kind === "image";
      const particleSize = isEmojiMode ? EMOJI_SIZE : isImageMode ? IMAGE_SIZE : mode.kind === "moons" ? SIZE * 4 : mode.kind === "commits" ? SIZE * 2.5 : SIZE;

      const particle: Particle = {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        maxSize: Math.random() * particleSize + (isEmojiMode ? 20 : 1),
        currentSize: 0,
        increasing: true,
        speedX: Math.random() * SPEED - SPEED / 2,
        speedY: Math.random() * SPEED - SPEED / 2,
      };

      if (isEmojiMode) {
        particle.emoji = mode.emoji;
      }

      if (isImageMode) {
        particle.isImage = true;
      }

      if (mode.kind === "commits") particle.tint = COMMIT_GREENS[Math.floor(Math.random() * COMMIT_GREENS.length)];

      particles.push(particle);
    };

    const animateParticles = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const mode = particleMode();
      const isEmojiMode = mode.kind === "emoji";
      const isImageMode = mode.kind === "image";
      const { scene, marks } = look();
      const pace = scene.slow ? 0.25 : 1;
      const currentGrowth = (isEmojiMode ? EMOJI_GROWTH : isImageMode ? IMAGE_GROWTH : GROWTH) * pace;

      if (marks.includes("lines")) {
        ctx.strokeStyle = COLOR;
        ctx.lineWidth = 0.6;
        for (let i = 0; i < particles.length; i++)
          for (let j = i + 1; j < particles.length; j++) {
            const d = Math.hypot(particles[i].x - particles[j].x, particles[i].y - particles[j].y);
            if (d > LINK) continue;
            ctx.globalAlpha = 0.18 * (1 - d / LINK);
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        ctx.globalAlpha = 1;
      }

      const img = spriteImage();
      const canDrawImage = isImageMode && spriteReady() && img;

      for (let i = 0; i < particles.length; i++) {
        let p = particles[i];

        if (p.emoji) {
          // Render emoji
          ctx.font = `${p.currentSize}px Arial`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          // Set opacity based on size for fade effect
          const opacity = p.currentSize / p.maxSize;
          ctx.globalAlpha = opacity;

          // Draw the emoji
          ctx.fillText(p.emoji, p.x, p.y);

          // Reset global alpha
          ctx.globalAlpha = 1;
        } else if (p.isImage && canDrawImage) {
          const opacity = p.currentSize / p.maxSize;
          ctx.globalAlpha = opacity;

          const size = Math.max(1, p.currentSize);
          ctx.drawImage(img, p.x - size / 2, p.y - size / 2, size, size);

          ctx.globalAlpha = 1;
        } else if (mode.kind === "moons") {
          const r = Math.max(0.5, p.currentSize);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, -Math.PI / 2, Math.PI / 2);
          ctx.ellipse(p.x, p.y, r * 0.45, r, 0, Math.PI / 2, -Math.PI / 2, true);
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = palette.moon;
          ctx.fill();
          ctx.globalAlpha = 1;
        } else if (mode.kind === "commits") {
          const r = Math.max(0.5, p.currentSize);
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = p.tint ?? COMMIT_GREENS[2];
          ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
          ctx.globalAlpha = 1;
        } else if (mode.kind === "highlight") {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.currentSize, 0, Math.PI * 2);
          ctx.shadowColor = palette.gold;
          ctx.shadowBlur = 8;
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = palette.gold;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        } else {
          // Render circle
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.currentSize, 0, Math.PI * 2);
          ctx.globalAlpha = ALPHA;
          ctx.fillStyle = COLOR;
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        if (scene.gravity) p.speedY = Math.min(4, p.speedY + 0.015);
        p.x += p.speedX * pace;
        p.y += p.speedY * pace;
        if (p.increasing) {
          p.currentSize += currentGrowth;
          if (p.currentSize >= p.maxSize) {
            p.increasing = false;
            if (marks.includes("choir") && Math.random() < 0.04) chime(p.x / canvas.width);
          }
        } else {
          p.currentSize -= currentGrowth;
          const minSize = p.emoji || p.isImage ? 2 : 0.2;
          if (p.currentSize <= minSize || p.y > canvas.height + p.maxSize) {
            particles.splice(i, 1);
            i--;
            currentAmount--;
          }
        }
      }
      if (currentAmount < MAX_AMOUNT) {
        createParticle();
      }
      animationFrameId = requestAnimationFrame(animateParticles);
    };

    animateParticles();

    onCleanup(() => {
      cancelAnimationFrame(animationFrameId);
    });
  };

  onMount(() => {
    window.addEventListener("resize", handleResize);
    initParticles();
  });

  onCleanup(() => {
    window.removeEventListener("resize", handleResize);
    cancelAnimationFrame(animationFrameId);
  });

  createEffect(() => {
    // Clear existing particles and (if needed) preload the sprite when mode changes.
    const mode = particleMode();
    particles.length = 0;
    currentAmount = 0;

    if (mode.kind !== "image") {
      setSpriteReady(false);
      setSpriteImage(null);
      return;
    }

    const src = mode.src;
    setSpriteReady(false);
    setSpriteImage(null);

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      setSpriteImage(img);
      setSpriteReady(true);
    };
    img.onerror = () => {
      setSpriteReady(false);
      setSpriteImage(null);
    };
    img.src = src;
  });

  createEffect(() => {
    // Handle canvas size changes
    const { width, height } = canvasSize();
    if (canvasRef) {
      canvasRef.width = width;
      canvasRef.height = height;
    }
  });

  return <canvas ref={canvasRef} data-testid="particles" class="fixed top-0 left-0 w-full h-full z-0"></canvas>;
};

export default Particles;
