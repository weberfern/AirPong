/**
 * Filtro One-Euro para suavização adaptativa de posição:
 * - Baixa frequência de corte quando a mão está parada (elimina tremor).
 * - Alta frequência de corte em movimentos rápidos (baixa latência nas rebatidas).
 */
class LowPassFilter {
  private y: number | null = null;

  filter(value: number, alpha: number): number {
    if (this.y === null) {
      this.y = value;
      return value;
    }
    this.y = alpha * value + (1 - alpha) * this.y;
    return this.y;
  }

  last(): number | null {
    return this.y;
  }

  reset(): void {
    this.y = null;
  }
}

function smoothingFactor(dt: number, cutoff: number): number {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

export class OneEuroFilter {
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTime: number | null = null;

  constructor(
    private readonly minCutoff = 1.6,
    private readonly beta = 0.045,
    private readonly dCutoff = 1.0,
  ) {}

  filter(value: number, timestampMs: number): number {
    if (this.lastTime === null) {
      this.lastTime = timestampMs;
      this.dxFilter.filter(0, 1);
      return this.xFilter.filter(value, 1);
    }

    const dt = Math.max(0.001, (timestampMs - this.lastTime) / 1000);
    this.lastTime = timestampMs;

    const prevX = this.xFilter.last() ?? value;
    const dx = (value - prevX) / dt;
    const edx = this.dxFilter.filter(dx, smoothingFactor(dt, this.dCutoff));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, smoothingFactor(dt, cutoff));
  }

  reset(): void {
    this.lastTime = null;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}

export class OneEuroFilter2D {
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;

  constructor(minCutoff = 1.8, beta = 14, dCutoff = 1.2) {
    // Em coordenadas normalizadas [0, 1], velocidades típicas são ~0.5..6 un/s,
    // então beta=14 abre rapidamente o cutoff em rebatidas rápidas.
    this.fx = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.fy = new OneEuroFilter(minCutoff, beta, dCutoff);
  }

  filter(x: number, y: number, timestampMs: number): { x: number; y: number } {
    return {
      x: this.fx.filter(x, timestampMs),
      y: this.fy.filter(y, timestampMs),
    };
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
  }
}
