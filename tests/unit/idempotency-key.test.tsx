// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function RetryHarness({
  send,
}: {
  send: (request: unknown) => Promise<{ ok: boolean }>;
}) {
  const [amount, setAmount] = useState("500");
  const key = useIdempotencyKey();
  const submit = async () => {
    const result = await send({
      amount,
      idempotencyKey: key.keyFor({ amount }),
    });
    if (result.ok) key.reset();
  };
  return (
    <div>
      <input
        aria-label="amount"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <button type="button" onClick={submit}>
        submit
      </button>
    </div>
  );
}

describe("idempotency attempt keys", () => {
  it("reuses the key after a failed request and creates a new key after success", async () => {
    const user = userEvent.setup();
    const randomUUID = vi.spyOn(crypto, "randomUUID");
    randomUUID
      .mockReturnValueOnce("first-attempt")
      .mockReturnValueOnce("next-attempt");
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false });
    render(<RetryHarness send={send} />);

    await user.click(screen.getByRole("button", { name: "submit" }));
    await user.click(screen.getByRole("button", { name: "submit" }));
    await user.click(screen.getByRole("button", { name: "submit" }));

    expect(
      send.mock.calls.map(
        ([request]) => (request as { idempotencyKey: string }).idempotencyKey,
      ),
    ).toEqual(["first-attempt", "first-attempt", "next-attempt"]);
  });

  it("rotates the key when any attempt input changes after failure", async () => {
    const user = userEvent.setup();
    const randomUUID = vi.spyOn(crypto, "randomUUID");
    randomUUID
      .mockReturnValueOnce("before-edit")
      .mockReturnValueOnce("after-edit");
    const send = vi.fn().mockResolvedValue({ ok: false });
    render(<RetryHarness send={send} />);

    await user.click(screen.getByRole("button", { name: "submit" }));
    fireEvent.change(screen.getByLabelText("amount"), {
      target: { value: "501" },
    });
    await user.click(screen.getByRole("button", { name: "submit" }));

    expect(
      send.mock.calls.map(
        ([request]) => (request as { idempotencyKey: string }).idempotencyKey,
      ),
    ).toEqual(["before-edit", "after-edit"]);
  });
});
