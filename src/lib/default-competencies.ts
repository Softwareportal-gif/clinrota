import { AMSAT_TEMPLATE_ID, LCJR_TEMPLATE_ID } from "@/lib/discipline-template";

// The case types (competencies) a new programme starts with, chosen by its
// evaluation criteria, so students can log a case from day one. The
// coordinator edits them under Competencies.
const BY_TEMPLATE: Record<string, string[]> = {
  [LCJR_TEMPLATE_ID]: [
    "Performs a comprehensive head-to-toe assessment",
    "Demonstrates aseptic technique during wound care",
    "Administers medication safely (5 rights)",
    "Performs venipuncture / IV cannulation",
    "Documents nursing care accurately",
  ],
  [AMSAT_TEMPLATE_ID]: [
    "Performs a focused maternal assessment",
    "Conducts active management of third stage of labour",
    "Performs a normal vaginal delivery",
    "Provides essential newborn care",
    "Counsels on family planning methods",
  ],
  // Mini-CEX (Medicine)
  "00000000-0000-0000-0000-000000000003": [
    "Takes a focused history and examination",
    "Formulates a differential diagnosis",
    "Requests and interprets basic investigations",
    "Performs venepuncture and IV cannulation",
    "Presents a patient on a ward round",
  ],
  // MTCCP (Physiotherapy)
  "00000000-0000-0000-0000-000000000004": [
    "Completes a subjective and objective assessment",
    "Uses validated outcome measures",
    "Sets treatment goals with the patient",
    "Delivers safe exercise therapy",
    "Teaches a home exercise programme",
  ],
  // Pharmacy
  "00000000-0000-0000-0000-000000000005": [
    "Takes an accurate medication history",
    "Screens prescriptions for safety",
    "Identifies drug-related problems",
    "Counsels patients on their medicines",
    "Documents pharmaceutical interventions",
  ],
  // Mini-CEX (Physician Assistant)
  "00000000-0000-0000-0000-000000000006": [
    "Takes a focused history and examination",
    "Formulates a differential diagnosis",
    "Performs minor procedures safely",
    "Works within scope and escalates appropriately",
    "Communicates a management plan",
  ],
};

const GENERIC = [
  "Takes a patient history",
  "Performs a physical assessment",
  "Carries out a clinical procedure safely",
  "Communicates with patients and families",
  "Documents care accurately",
];

export function defaultCompetencies(templateId: string): string[] {
  return BY_TEMPLATE[templateId] ?? GENERIC;
}
