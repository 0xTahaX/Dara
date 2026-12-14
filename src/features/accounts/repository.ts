import { MOCK_ACCOUNTS } from "./mock-data";
import type { Account } from "./types";

export interface AccountsRepository {
  list(): Promise<Account[]>;
  create?(input: {
    name: string;
    type: Account["type"];
    openingBalanceMinor: string;
    institution?: string;
  }): Promise<string>;
  getBalances?(): Promise<
    Array<{ accountId: string; currency: string; balanceMinor: string }>
  >;
}

// Supplies stable preview data in unit tests and the CI auth bypass.
export class MockAccountsRepository implements AccountsRepository {
  async list() {
    return MOCK_ACCOUNTS.map((account) => ({ ...account }));
  }
}

export const accountsRepository: AccountsRepository =
  new MockAccountsRepository();
