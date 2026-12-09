/**
 * Legal pages read these so the operator name and contact address can be set
 * per deployment without editing copy.
 */
export const legal = {
  product: "Sales Assist",
  entity: process.env.LEGAL_ENTITY ?? "Be Different Packaging",
  email: process.env.LEGAL_EMAIL ?? "hello@bedifferentpackaging.com",
  jurisdiction: process.env.LEGAL_JURISDICTION ?? "South Africa",
  updated: "9 December 2026",
};
