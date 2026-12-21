// The shared institution every self-signed-up Praxxt Anatomy learner belongs
// to (created by the anatomy_plans migration). It isn't a school, so the
// Praxxt portal leaves it out of schools and billing.
export const ANATOMY_LEARNERS_INSTITUTION_ID = "anatomy-learners";

// The shared institution licensing council staff belong to (created by the
// agency_portal migration). Not a school either.
export const AGENCIES_INSTITUTION_ID = "regulatory-agencies";

const NON_SCHOOL_IDS = [ANATOMY_LEARNERS_INSTITUTION_ID, AGENCIES_INSTITUTION_ID];

export const SCHOOLS_ONLY = { id: { notIn: NON_SCHOOL_IDS } };

export function isNonSchool(institutionId: string): boolean {
  return NON_SCHOOL_IDS.includes(institutionId);
}

// "Accra, Greater Accra Region, Ghana" + "Ghana" without saying Ghana twice.
export function placeLine(location: string | null, country: string): string {
  if (!location) return country;
  return location.toLowerCase().includes(country.toLowerCase()) ? location : `${location}, ${country}`;
}
