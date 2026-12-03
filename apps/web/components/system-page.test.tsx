import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RetryCountdown, SystemPage, useOnline } from "./system-page";

describe("system pages", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders Arabic and English not-found copy with a reference on errors", () => {
    const ar = render(<SystemPage locale="ar" kind="404" />);
    expect(ar.getByRole("heading").textContent).toMatch(/[\u0600-\u06FF]/);
    ar.unmount();
    render(<SystemPage locale="en" kind="500" requestId="req_42" />);
    expect(screen.getByText(/req_42/)).toBeInTheDocument();
    expect(screen.getByRole("heading").textContent).toBe("Something went wrong on our side");
  });

  it("counts down from Retry-After seconds", () => {
    vi.useFakeTimers();
    render(<RetryCountdown seconds={2} />);
    expect(screen.getByText("2")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("follows online and offline events", () => {
    const { result } = renderHook(() => useOnline());
    expect(result.current).toBe(true);
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(result.current).toBe(false);
  });
});
