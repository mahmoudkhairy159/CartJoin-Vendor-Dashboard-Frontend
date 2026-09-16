/**
 * `Modules/Faqs/App/resources/Vendor/FaqCategory/FaqCategoryResource`
 * (`Modules/Faqs/routes/vendor-api.php`: `GET faq-categories[/{id}]`).
 * Read-only, tenant-scoped server-side.
 */
export interface FaqCategory {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
}

/**
 * `Modules/Faqs/App/resources/Vendor/Faq/FaqResource`
 * (`Modules/Faqs/routes/vendor-api.php`: `GET faqs[/{id}]`). Read-only,
 * tenant-scoped server-side. `faq_category` is present only when the index
 * eager-loads it (`FaqController::index` always loads `faqCategory.translations`).
 */
export interface Faq {
  id: number;
  faq_category_id: number;
  question: string;
  answer: string;
  sort_order: number;
  faq_category?: {
    id: number;
    name: string;
  } | null;
}
