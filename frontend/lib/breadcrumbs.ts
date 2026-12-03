/** Routes for breadcrumb labels that represent stable application pages. */
const breadcrumbRoutes: Record<string, string> = {
  "Product Management": "/projects",
  Products: "/projects",
  Types: "/types",
  "Specifications & Media": "/specifications",
  "Konfigurasi Fasilitas": "/product-configuration/facilities",
  "Availability & Reservation": "/availability",
  Availability: "/availability",
  "Project Availability": "/availability",
  Reservation: "/reservation",
  Reservations: "/reservation",
  "Pricing Management": "/pricing",
  Pricing: "/pricing",
  "Leads Management": "/leads",
  "Visit Schedule Leads": "/viewings",
  Customers: "/customers",
  Organizations: "/organizations",
  "Kelola Company": "/admin/companies",
  "User Management": "/admin/users",
  "CRM Configuration": "/crm-configuration/leads-label",
};

export const breadcrumbHref = (label: string) => breadcrumbRoutes[label];
