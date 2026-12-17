// MOCK DATA - replaced by Supabase in Phase 8
import type { Money } from "@/features/shared/types";
import { getJalaliMonthKey } from "@/lib/format/dates";
import type { IncomeExpenseTransaction, Transaction, Transfer } from "./types";

const money = (amount: number): Money => ({ amount, currency: "IRT" });

const income = (
  id: string,
  description: string,
  date: string,
  amount: number,
  accountId: string,
  categoryId: string,
): IncomeExpenseTransaction => ({
  id,
  description,
  date,
  amount: money(amount),
  accountId,
  categoryId,
  type: "income",
  status: "active",
});

const expense = (
  id: string,
  description: string,
  date: string,
  amount: number,
  accountId: string,
  categoryId: string,
  status: "active" | "void" = "active",
): IncomeExpenseTransaction => ({
  id,
  description,
  date,
  amount: money(amount),
  accountId,
  categoryId,
  type: "expense",
  status,
});

const transfer = (
  id: string,
  description: string,
  date: string,
  amount: number,
  fromAccountId: string,
  toAccountId: string,
): Transfer => ({
  id,
  description,
  date,
  amount: money(amount),
  fromAccountId,
  toAccountId,
  type: "transfer",
  status: "active",
});

type HistoricalExpense = {
  id: string;
  description: string;
  date: string;
  amount: number;
  categoryId: string;
};

type HistoricalMonth = {
  key: string;
  date: string;
  bankMainExpenses: Array<Omit<HistoricalExpense, "id" | "date">>;
  reserveExpenses: Array<Omit<HistoricalExpense, "id" | "date">>;
};

const HISTORICAL_MONTHS: HistoricalMonth[] = [
  {
    key: "1404-10",
    date: "2025-12-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 8_000_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 5_000_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_000_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 3_000_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_000_000, categoryId: "health" },
      { description: "تفریح", amount: 1_500_000, categoryId: "leisure" },
    ],
  },
  {
    key: "1404-11",
    date: "2026-01-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 8_200_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 5_000_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_000_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 3_200_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_100_000, categoryId: "health" },
      {
        description: "خرید روزانه",
        amount: 1_500_000,
        categoryId: "groceries",
      },
    ],
  },
  {
    key: "1404-12",
    date: "2026-02-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 8_300_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 5_200_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_100_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 3_400_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_200_000, categoryId: "health" },
      { description: "تفریح", amount: 1_500_000, categoryId: "leisure" },
    ],
  },
  {
    key: "1405-01",
    date: "2026-03-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 8_500_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 5_400_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_100_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 3_600_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_300_000, categoryId: "health" },
      {
        description: "خرید روزانه",
        amount: 1_500_000,
        categoryId: "groceries",
      },
    ],
  },
  {
    key: "1405-02",
    date: "2026-04-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 8_800_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 5_500_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_300_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 3_900_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_300_000, categoryId: "health" },
      { description: "تفریح", amount: 1_600_000, categoryId: "leisure" },
    ],
  },
  {
    key: "1405-03",
    date: "2026-05-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 9_000_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 5_800_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_500_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 4_200_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_400_000, categoryId: "health" },
      { description: "تفریح", amount: 1_600_000, categoryId: "leisure" },
    ],
  },
  {
    key: "1405-04",
    date: "2026-06-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 9_200_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 6_000_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_600_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 4_300_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_400_000, categoryId: "health" },
      {
        description: "خرید روزانه",
        amount: 1_700_000,
        categoryId: "groceries",
      },
    ],
  },
  {
    key: "1405-05",
    date: "2026-07-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 9_500_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 6_100_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_700_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 4_500_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_500_000, categoryId: "health" },
      { description: "تفریح", amount: 1_700_000, categoryId: "leisure" },
    ],
  },
  {
    key: "1405-06",
    date: "2026-08-25T12:00:00",
    bankMainExpenses: [
      { description: "اجاره خانه", amount: 9_800_000, categoryId: "housing" },
      {
        description: "خرید روزانه",
        amount: 6_200_000,
        categoryId: "groceries",
      },
      {
        description: "رفت‌وآمد ماهانه",
        amount: 2_800_000,
        categoryId: "transport",
      },
      { description: "تفریح ماهانه", amount: 4_700_000, categoryId: "leisure" },
    ],
    reserveExpenses: [
      { description: "سلامت", amount: 1_500_000, categoryId: "health" },
      {
        description: "خرید روزانه",
        amount: 1_800_000,
        categoryId: "groceries",
      },
    ],
  },
];

// These real sample payments are ledger expenses and offset only within the mock month.
const HISTORICAL_INSTALLMENT_EXPENSES: HistoricalExpense[] = [
  {
    id: "tx-plan-laptop-prepayment",
    description: "پیش‌پرداخت خرید لپ‌تاپ",
    date: "2025-12-26T12:00:00",
    amount: 10_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-laptop-1",
    description: "پرداخت قسط لپ‌تاپ",
    date: "2026-01-25T12:00:00",
    amount: 10_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-laptop-2",
    description: "پرداخت قسط لپ‌تاپ",
    date: "2026-02-25T12:00:00",
    amount: 10_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-laptop-3",
    description: "پرداخت قسط لپ‌تاپ",
    date: "2026-03-25T12:00:00",
    amount: 10_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-laptop-4",
    description: "پرداخت قسط لپ‌تاپ",
    date: "2026-04-25T12:00:00",
    amount: 10_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-laptop-5",
    description: "پرداخت قسط لپ‌تاپ",
    date: "2026-05-25T12:00:00",
    amount: 10_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-phone-prepayment",
    description: "پیش‌پرداخت خرید گوشی",
    date: "2026-06-25T12:00:00",
    amount: 4_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-phone-1",
    description: "پرداخت قسط گوشی",
    date: "2026-07-25T12:00:00",
    amount: 4_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-phone-2",
    description: "پرداخت قسط گوشی",
    date: "2026-08-25T12:00:00",
    amount: 4_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-washer-prepayment",
    description: "پیش‌پرداخت خرید ماشین لباسشویی",
    date: "2026-08-05T12:00:00",
    amount: 3_000_000,
    categoryId: "installment",
  },
  {
    id: "tx-plan-washer-1",
    description: "پرداخت بخشی از قسط ماشین لباسشویی",
    date: "2026-09-05T12:00:00",
    amount: 1_000_000,
    categoryId: "installment",
  },
];

// Builds a fixed twelve-month ledger while keeping each historical account month balanced.
function createHistoricalTransactions(): Transaction[] {
  return HISTORICAL_MONTHS.flatMap((month) => {
    const installmentExpenses = HISTORICAL_INSTALLMENT_EXPENSES.filter(
      (record) => getJalaliMonthKey(record.date) === month.key,
    );
    const mainBaseTotal = month.bankMainExpenses.reduce(
      (sum, record) => sum + record.amount,
      0,
    );
    const reserveTotal = month.reserveExpenses.reduce(
      (sum, record) => sum + record.amount,
      0,
    );
    const mainIncome =
      mainBaseTotal +
      installmentExpenses.reduce((sum, record) => sum + record.amount, 0);

    return [
      income(
        `tx-history-${month.key}-salary`,
        "حقوق ماهانه",
        month.date,
        mainIncome,
        "bank-main",
        "salary",
      ),
      ...month.bankMainExpenses.map((record, index) =>
        expense(
          `tx-history-${month.key}-main-${index + 1}`,
          record.description,
          month.date,
          record.amount,
          "bank-main",
          record.categoryId,
        ),
      ),
      ...installmentExpenses.map((record) =>
        expense(
          record.id,
          record.description,
          record.date,
          record.amount,
          "bank-main",
          record.categoryId,
        ),
      ),
      income(
        `tx-history-${month.key}-reserve`,
        "درآمد پروژه‌ای",
        month.date,
        reserveTotal,
        "bank-reserve",
        "freelance",
      ),
      ...month.reserveExpenses.map((record, index) =>
        expense(
          `tx-history-${month.key}-reserve-${index + 1}`,
          record.description,
          month.date,
          record.amount,
          "bank-reserve",
          record.categoryId,
        ),
      ),
    ];
  });
}

export const MOCK_TRANSACTIONS: Transaction[] = [
  income(
    "tx-01",
    "حقوق شهریور",
    "2026-09-25T12:00:00",
    40_000_000,
    "bank-main",
    "salary",
  ),
  expense(
    "tx-02",
    "خرید هفتگی",
    "2026-09-27T12:00:00",
    4_200_000,
    "bank-main",
    "groceries",
  ),
  expense(
    "tx-03",
    "اجاره خانه",
    "2026-10-01T12:00:00",
    11_000_000,
    "bank-main",
    "housing",
  ),
  expense(
    "tx-04",
    "هزینه رفت‌وآمد",
    "2026-10-04T12:00:00",
    850_000,
    "cash",
    "transport",
  ),
  income(
    "tx-05",
    "درآمد پروژه طراحی",
    "2026-10-08T12:00:00",
    2_500_000,
    "bank-reserve",
    "freelance",
  ),
  transfer(
    "tx-06",
    "انتقال به کیف پول",
    "2026-10-10T12:00:00",
    3_000_000,
    "bank-main",
    "wallet",
  ),
  expense(
    "tx-07",
    "دارو و درمان",
    "2026-10-13T12:00:00",
    550_000,
    "bank-main",
    "health",
  ),
  transfer(
    "tx-08",
    "انتقال به وجه نقد",
    "2026-10-16T12:00:00",
    500_000,
    "wallet",
    "cash",
  ),
  expense(
    "tx-09",
    "کافه و تفریح",
    "2026-10-19T12:00:00",
    900_000,
    "wallet",
    "leisure",
  ),
  expense(
    "tx-10",
    "تراکنش باطل‌شده",
    "2026-10-21T12:00:00",
    6_000_000,
    "cash",
    "groceries",
    "void",
  ),

  income(
    "tx-11",
    "حقوق مهر",
    "2026-10-24T12:00:00",
    42_000_000,
    "bank-main",
    "salary",
  ),
  expense(
    "tx-12",
    "خرید سوپرمارکت",
    "2026-10-26T12:00:00",
    4_600_000,
    "bank-main",
    "groceries",
  ),
  expense(
    "tx-13",
    "اجاره خانه",
    "2026-11-01T12:00:00",
    11_500_000,
    "bank-main",
    "housing",
  ),
  expense(
    "tx-14",
    "هزینه رفت‌وآمد",
    "2026-11-04T12:00:00",
    1_100_000,
    "cash",
    "transport",
  ),
  income(
    "tx-15",
    "درآمد پروژه محتوا",
    "2026-11-08T12:00:00",
    3_200_000,
    "bank-reserve",
    "freelance",
  ),
  transfer(
    "tx-16",
    "انتقال به کیف پول",
    "2026-11-10T12:00:00",
    2_000_000,
    "bank-main",
    "wallet",
  ),
  expense(
    "tx-17",
    "هزینه درمانگاه",
    "2026-11-13T12:00:00",
    750_000,
    "bank-reserve",
    "health",
  ),
  expense(
    "tx-18",
    "تفریح آخر هفته",
    "2026-11-16T12:00:00",
    1_400_000,
    "wallet",
    "leisure",
  ),
  transfer(
    "tx-19",
    "انتقال به وجه نقد",
    "2026-11-19T12:00:00",
    700_000,
    "bank-reserve",
    "cash",
  ),
  expense(
    "tx-20",
    "خرید روزانه",
    "2026-11-21T12:00:00",
    1_600_000,
    "wallet",
    "groceries",
  ),

  income(
    "tx-21",
    "حقوق آبان",
    "2026-11-24T12:00:00",
    45_000_000,
    "bank-main",
    "salary",
  ),
  income(
    "tx-22",
    "درآمد پروژه ترجمه",
    "2026-11-25T12:00:00",
    6_500_000,
    "bank-reserve",
    "freelance",
  ),
  expense(
    "tx-23",
    "خرید هفتگی",
    "2026-11-27T12:00:00",
    4_200_000,
    "bank-main",
    "groceries",
  ),
  expense(
    "tx-24",
    "اجاره خانه",
    "2026-11-29T12:00:00",
    12_000_000,
    "bank-main",
    "housing",
  ),
  expense(
    "tx-25",
    "هزینه رفت‌وآمد",
    "2026-12-01T12:00:00",
    1_100_000,
    "cash",
    "transport",
  ),
  expense(
    "tx-26",
    "ویزیت و دارو",
    "2026-12-03T12:00:00",
    1_500_000,
    "bank-reserve",
    "health",
  ),
  expense("tx-27", "کافه", "2026-12-04T12:00:00", 850_000, "wallet", "leisure"),
  transfer(
    "tx-28",
    "انتقال به کیف پول",
    "2026-12-05T12:00:00",
    2_500_000,
    "bank-main",
    "wallet",
  ),
  transfer(
    "tx-29",
    "بازگشت وجه به حساب بانکی",
    "2026-12-06T12:00:00",
    500_000,
    "cash",
    "bank-main",
  ),
  expense(
    "tx-30",
    "هزینه ثبت‌شده و باطل‌شده",
    "2026-12-07T12:00:00",
    8_000_000,
    "bank-reserve",
    "health",
    "void",
  ),
  ...createHistoricalTransactions(),
];
