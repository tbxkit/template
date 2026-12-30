import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { DemoBanner } from "./demo-banner";

it("says that the store is a demo, and how to replace it", () => {
  render(<DemoBanner />);

  const notice = screen.getByRole("complementary", { name: "Demo notice" });
  expect(notice).toHaveTextContent("demo with invented sample data");
  expect(notice).toHaveTextContent("TEBEX_PUBLIC_TOKEN");
});
