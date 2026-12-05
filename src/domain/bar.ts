/** 一根日线。规则、图、缓存都只认这四个价和一个日期。 */
export interface Bar {
  /** `YYYY-MM-DD` */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}
