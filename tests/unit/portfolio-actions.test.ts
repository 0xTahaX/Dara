import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  repos: vi.fn(),
  user: vi.fn(),
  bypass: vi.fn(),
  revalidate: vi.fn(),
  create: vi.fn(),
  close: vi.fn(),
  journal: vi.fn(),
  void: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/shared/data-repositories", () => ({
  getRepositories: mocks.repos,
}));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: mocks.user }));
vi.mock("@/lib/auth/e2e-bypass", () => ({
  isE2eAuthBypassEnabled: mocks.bypass,
}));
import {
  closePortfolioTradeAction,
  createPortfolioTradeAction,
  savePortfolioJournalAction,
  voidPortfolioTradeAction,
} from "@/app/actions/portfolio";

const tradeId = "7c70d303-4d65-495e-a9b0-9bf89079a84a";
const validTrade = {
  symbol: "BTC",
  name: "Bitcoin",
  side: "buy",
  quantityMilliunits: "125",
  priceMinor: "3500000000",
  feeMinor: "12000",
  date: "2026-12-07",
  idempotencyKey: "d7df2e88-f3b1-4428-8f92-1a1ecdb6c283",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.bypass.mockReturnValue(false);
  mocks.user.mockResolvedValue({ id: "verified-owner" });
  mocks.create.mockResolvedValue(tradeId);
  mocks.close.mockResolvedValue(tradeId);
  mocks.journal.mockResolvedValue(tradeId);
  mocks.void.mockResolvedValue(tradeId);
  mocks.repos.mockResolvedValue({
    portfolio: {
      create: mocks.create,
      close: mocks.close,
      saveJournal: mocks.journal,
      void: mocks.void,
    },
  });
});

describe("portfolio Server Actions", () => {
  it("rejects malformed amounts without throwing or reaching the repository", async () => {
    await expect(
      createPortfolioTradeAction({ ...validTrade, priceMinor: "not-a-number" }),
    ).resolves.toMatchObject({ ok: false });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("requires the verified owner and sends only validated trade data", async () => {
    mocks.user.mockResolvedValue(null);
    await expect(createPortfolioTradeAction(validTrade)).resolves.toMatchObject(
      { ok: false },
    );
    expect(mocks.create).not.toHaveBeenCalled();

    mocks.user.mockResolvedValue({ id: "verified-owner" });
    await expect(createPortfolioTradeAction(validTrade)).resolves.toEqual({
      ok: true,
      id: tradeId,
    });
    expect(mocks.create).toHaveBeenCalledWith(validTrade);
    expect(mocks.revalidate).toHaveBeenCalledWith("/portfolio");
  });

  it("validates the one-entry journal payload and closes with a positive exit value", async () => {
    await expect(
      savePortfolioJournalAction({
        tradeId,
        date: "2026-12-07",
        strategy: "",
        mentalState: "",
        thesis: "",
        notes: "",
      }),
    ).resolves.toMatchObject({ ok: false });
    expect(mocks.journal).not.toHaveBeenCalled();

    const journal = {
      tradeId,
      date: "2026-12-07",
      strategy: "breakout",
      mentalState: "calm",
      thesis: "volume",
      notes: "",
    };
    await expect(savePortfolioJournalAction(journal)).resolves.toMatchObject({
      ok: true,
      id: tradeId,
    });
    expect(mocks.journal).toHaveBeenCalledWith(journal);

    await expect(
      closePortfolioTradeAction({ tradeId, exitPriceMinor: "0" }),
    ).resolves.toMatchObject({ ok: false });
    await expect(
      closePortfolioTradeAction({ tradeId, exitPriceMinor: "3700000000" }),
    ).resolves.toMatchObject({ ok: true, id: tradeId });
    expect(mocks.close).toHaveBeenCalledWith(tradeId, "3700000000");

    await expect(
      voidPortfolioTradeAction({ tradeId, reason: "" }),
    ).resolves.toMatchObject({ ok: false });
    await expect(
      voidPortfolioTradeAction({ tradeId, reason: "ورود اشتباه" }),
    ).resolves.toMatchObject({ ok: true, id: tradeId });
    expect(mocks.void).toHaveBeenCalledWith(tradeId, "ورود اشتباه");
  });
});
