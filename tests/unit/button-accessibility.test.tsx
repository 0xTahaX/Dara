// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, buttonVariants } from "@/components/ui/button";

describe("button theme foreground", () => {
  it("keeps the default foreground when the compact size sets caption text", () => {
    expect(buttonVariants({ size: "sm" })).toContain("text-primary-foreground");

    render(<Button size="sm">ایجاد هدف</Button>);
    expect(screen.getByRole("button", { name: "ایجاد هدف" })).toHaveClass(
      "text-primary-foreground",
    );
  });
});
