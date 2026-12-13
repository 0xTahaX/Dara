import { MOCK_PROFILE } from "./mock-data";
import type { Profile } from "./types";

export interface ProfileRepository {
  get(): Promise<Profile>;
}

// Returns the mock identity through an interface for a future account source.
export class MockProfileRepository implements ProfileRepository {
  async get() {
    return { ...MOCK_PROFILE };
  }
}

export const profileRepository: ProfileRepository = new MockProfileRepository();
