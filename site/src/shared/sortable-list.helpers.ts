/** The CSS transform for a row being dragged, moved but never scaled. */
export function dragTransform(offset: { x: number; y: number } | null): string | undefined {
  return offset
    ? `translate3d(${Math.round(offset.x)}px, ${Math.round(offset.y)}px, 0)`
    : undefined;
}
