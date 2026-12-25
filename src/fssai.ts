// The shop's own FSSAI licence number, a build setting (README, "Settings").

/** Null until the setting has a number, so a page can leave the licence out. */
export function fssaiLicence(): string | null {
  return import.meta.env.VITE_FSSAI_LICENCE?.trim() || null
}
