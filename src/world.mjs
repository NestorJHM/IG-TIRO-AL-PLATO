import { LAKE } from "./config.mjs";
export { LAKE, LAUNCHER_POSITION, SUN_POSITION } from "./config.mjs";

export function isInsideLake(x, z) {
  return ((x - LAKE.centerX) / LAKE.radiusX) ** 2 +
    ((z - LAKE.centerZ) / LAKE.radiusZ) ** 2 < 1;
}
