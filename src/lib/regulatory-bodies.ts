// Licensing bodies a school's eligibility letters go to. Ghana first; more
// countries are added here as Praxxt expands.
export type RegulatoryBody = {
  code: string;
  short: string;
  name: string;
  country: string;
  // Who the eligibility letter is addressed to.
  addressee: string;
  address: string;
};

export const REGULATORY_BODIES: RegulatoryBody[] = [
  {
    code: "NMC",
    short: "N&MC",
    name: "Nursing and Midwifery Council of Ghana",
    country: "GH",
    addressee: "The Registrar",
    address: "Accra",
  },
  {
    code: "AHPC",
    short: "AHPC",
    name: "Allied Health Professions Council, Ghana",
    country: "GH",
    addressee: "The Registrar",
    address: "Accra",
  },
  {
    code: "PCGH",
    short: "Pharmacy Council",
    name: "Pharmacy Council, Ghana",
    country: "GH",
    addressee: "The Registrar",
    address: "Accra",
  },
  {
    code: "MDC",
    short: "MDC",
    name: "Medical and Dental Council, Ghana",
    country: "GH",
    addressee: "The Registrar",
    address: "Accra",
  },
];

export function regulatoryBody(code: string): RegulatoryBody | undefined {
  return REGULATORY_BODIES.find((b) => b.code === code);
}
