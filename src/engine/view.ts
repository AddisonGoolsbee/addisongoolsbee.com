export const VIEW = { horizontal: 80, vertical: 75, narrowest: 55, tallest: 95 };

const across = (degrees: number, aspect: number) => (2 * Math.atan(Math.tan((degrees * Math.PI) / 360) / aspect) * 180) / Math.PI;

export const widenFov = (fov: number, aspect: number) => Math.min(VIEW.tallest, Math.max(fov, across(VIEW.narrowest, aspect)));

export const viewFov = (aspect: number) => widenFov(Math.min(VIEW.vertical, across(VIEW.horizontal, aspect)), aspect);
