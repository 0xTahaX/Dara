import { MOCK_CATEGORIES } from "./mock-data";
import type { Category } from "./types";

export interface CategoriesRepository {
  list(): Promise<Category[]>;
}

// Supplies preview categories while the other feature repositories use Supabase.
export class MockCategoriesRepository implements CategoriesRepository {
  async list() {
    return MOCK_CATEGORIES.map((category) => ({ ...category }));
  }
}

export const categoriesRepository: CategoriesRepository =
  new MockCategoriesRepository();
