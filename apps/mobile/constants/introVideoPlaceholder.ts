/**
 * Dev builds only: a silent animatic of the intro script, so the tour can be
 * tried in the app before the real video is uploaded. Release bundles never
 * include the file: Metro inlines `__DEV__` as false and drops the require
 * before it collects assets.
 *
 * Regenerate with `scripts/make-intro-placeholder.sh` after changing the script.
 */
export const INTRO_VIDEO_PLACEHOLDER: number | null = __DEV__
  ? require("@/assets/video/intro-placeholder.mp4")
  : null;
