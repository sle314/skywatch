/** A slider's value, which Base UI gives as a number or a one-thumb array. */
export function sliderValue(value: number | readonly number[], fallback: number): number {
  return typeof value === "number" ? value : (value[0] ?? fallback);
}
