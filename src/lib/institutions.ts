// The shared institution every self-signed-up Praxxt Anatomy learner belongs
// to (created by the anatomy_plans migration). It isn't a school, so the
// Praxxt portal leaves it out of schools and billing.
export const ANATOMY_LEARNERS_INSTITUTION_ID = "anatomy-learners";

export const SCHOOLS_ONLY = { id: { not: ANATOMY_LEARNERS_INSTITUTION_ID } } as const;

// "Accra, Greater Accra Region, Ghana" + "Ghana" without saying Ghana twice.
export function placeLine(location: string | null, country: string): string {
  if (!location) return country;
  return location.toLowerCase().includes(country.toLowerCase()) ? location : `${location}, ${country}`;
}
