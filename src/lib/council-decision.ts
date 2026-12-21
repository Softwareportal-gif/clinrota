import type { CouncilDecision } from "@/generated/prisma/client";

export const COUNCIL_DECISION_LABEL: Record<CouncilDecision, string> = {
  PENDING: "Awaiting the council",
  REGISTERED: "Registered for the examination",
  QUERIED: "Queried by the council",
  NOT_ACCEPTED: "Not accepted",
};

export const COUNCIL_DECISIONS: CouncilDecision[] = ["PENDING", "REGISTERED", "QUERIED", "NOT_ACCEPTED"];
