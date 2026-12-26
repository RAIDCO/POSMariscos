export interface DemoDataStatusDto {
  present: boolean;
  salesCount: number;
}

export interface DateRangeInput {
  /** Inclusive start / exclusive end, ISO UTC. null means "no limit". */
  fromIso: string | null;
  toIso: string | null;
}
