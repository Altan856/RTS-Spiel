/** Misst, wie lange die Grafikkarte an einem Bild rechnet. Nicht jeder Browser erlaubt das, dann bleibt die Liste leer. */

/** Werte aus EXT_disjoint_timer_query_webgl2, sie fehlen in den Typen des Browsers. */
const TIME_ELAPSED = 0x88bf;
const GPU_DISJOINT = 0x8fbb;

export class GpuTimer {
  private readonly allowed: boolean;
  private readonly waiting: { query: WebGLQuery; tell: (ms: number) => void }[] = [];
  private running = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.allowed = gl.getExtension('EXT_disjoint_timer_query_webgl2') !== null;
  }

  /** `tell` bekommt das Ergebnis einige Bilder später. */
  measure(draw: () => void, tell: (ms: number) => void): void {
    this.collect();
    const query = this.allowed && !this.running && this.waiting.length < 12 ? this.gl.createQuery() : null;
    if (!query) return draw();
    this.gl.beginQuery(TIME_ELAPSED, query);
    this.running = true;
    try {
      draw();
    } finally {
      this.gl.endQuery(TIME_ELAPSED);
      this.running = false;
      this.waiting.push({ query, tell });
    }
  }

  private collect(): void {
    const { gl, waiting } = this;
    // Nach einer Störung, etwa einem Taktwechsel, sind die offenen Werte ungültig
    const broken = waiting.length > 0 && (gl.getParameter(GPU_DISJOINT) as boolean);
    while (waiting.length && gl.getQueryParameter(waiting[0]!.query, gl.QUERY_RESULT_AVAILABLE)) {
      const { query, tell } = waiting.shift()!;
      if (!broken) tell((gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6);
      gl.deleteQuery(query);
    }
  }
}
