export function getViewBounds(camera, distance) {
  const views = camera.cameras?.length ? camera.cameras : [camera];
  const extents = views.map((view) => {
    const p = view.projectionMatrix.elements;
    return {
      left: (distance * (p[8] - 1)) / p[0],
      right: (distance * (p[8] + 1)) / p[0],
      bottom: (distance * (p[9] - 1)) / p[5],
      top: (distance * (p[9] + 1)) / p[5],
    };
  });
  const left = Math.max(...extents.map((view) => view.left));
  const right = Math.min(...extents.map((view) => view.right));
  const bottom = Math.max(...extents.map((view) => view.bottom));
  const top = Math.min(...extents.map((view) => view.top));
  return { left, right, bottom, top, width: right - left, height: top - bottom };
}
