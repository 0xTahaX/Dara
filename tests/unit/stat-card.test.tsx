// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StatCard } from "@/components/dara/stat-card";

afterEach(cleanup);

describe("StatCard sample badge", () => {
  it("renders the optional badge beside the title", () => {
    render(<StatCard title="پس‌انداز هدف" badge="نمونه" value="۹۵۰" />);
    expect(screen.getByText("نمونه")).toBeInTheDocument();
  });

  it("does not render a badge for ordinary cards", () => {
    render(<StatCard title="درآمد این ماه" value="۱۲۰۰" />);
    expect(screen.queryByText("نمونه")).not.toBeInTheDocument();
  });
});
