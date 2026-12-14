/**
 * Legal pages read these so the operator name and contact address can be set
 * per deployment without editing copy.
 */
export const legal = {
  product: "whatsmynextline",
  entity: process.env.LEGAL_ENTITY ?? "Be Different Packaging",
  email: process.env.LEGAL_EMAIL ?? "georgie@bedifferentpackaging.com",
  jurisdiction: process.env.LEGAL_JURISDICTION ?? "South Africa",
  updated: "10 December 2026",
};
