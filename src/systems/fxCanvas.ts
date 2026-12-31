interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rot: number;
  vrot: number;
  shape: 'star' | 'confetti' | 'circle';
}

interface SunMote {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
}

const CELEBRATION_COLORS = ['#ff6b7a', '#ffd84d', '#3da9fc', '#38b85b', '#ff9824', '#c56cf0'];

export class FxCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private motes: SunMote[] = [];
  private width = 1;
  private height = 1;
  private dpr = 1;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D context for fx-canvas');
    }
    this.ctx = ctx;
    this.resize();
    this.seedMotes();
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private seedMotes(): void {
    this.motes = [];
    for (let i = 0; i < 24; i++) {
      this.motes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 2 + Math.random() * 4.5,
        speedY: -6 - Math.random() * 12,
        driftX: (Math.random() - 0.5) * 10,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  burstSparkles(x: number, y: number, count = 18): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 90 + Math.random() * 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 6 + Math.random() * 7,
        color: CELEBRATION_COLORS[i % CELEBRATION_COLORS.length],
        alpha: 1,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        shape: i % 2 === 0 ? 'star' : 'circle',
      });
    }
  }

  burstConfetti(count = 75): void {
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const x = fromLeft ? this.width * (0.15 + Math.random() * 0.3) : this.width * (0.55 + Math.random() * 0.3);
      const y = this.height * (0.2 + Math.random() * 0.15);
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 340,
        vy: -140 - Math.random() * 240,
        size: 7 + Math.random() * 6,
        color: CELEBRATION_COLORS[i % CELEBRATION_COLORS.length],
        alpha: 1,
        life: 0,
        maxLife: 1.6 + Math.random() * 0.9,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        shape: 'confetti',
      });
    }
  }

  step(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;

    for (const m of this.motes) {
      m.y += m.speedY * safeDt;
      m.x += Math.sin(this.time * 0.9 + m.phase) * m.driftX * safeDt;
      if (m.y < -12) {
        m.y = this.height + 12;
        m.x = Math.random() * this.width;
      }
      if (m.x < -12) m.x = this.width + 12;
      if (m.x > this.width + 12) m.x = -12;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += (p.shape === 'confetti' ? 320 : 260) * safeDt;
      p.vx *= 0.985;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.rot += p.vrot * safeDt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Warm floating sunlit dust motes
    for (const m of this.motes) {
      const a = 0.22 + 0.16 * Math.sin(this.time * 1.8 + m.phase);
      ctx.fillStyle = `rgba(255, 248, 212, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active celebration particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'confetti') {
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else if (p.shape === 'star') {
        this.drawStar(ctx, 0, 0, 5, p.size, p.size * 0.48);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spikes: number,
    outerR: number,
    innerR: number
  ): void {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }
}
