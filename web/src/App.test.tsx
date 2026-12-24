import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "./App";

describe("App", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the app title", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Local IPTV" })).toBeTruthy();
  });
});
