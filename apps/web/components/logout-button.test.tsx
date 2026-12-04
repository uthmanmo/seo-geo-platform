import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LogoutButton } from "./logout-button";

describe("LogoutButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts to logout and then leaves for the login page, even if the request fails", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(url);
      return Promise.reject(new Error("offline"));
    });
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    render(<LogoutButton label="Log out" loginHref="/en/login" />);
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/en/login");
    });
    expect(calls).toEqual(["/api/auth/logout"]);
  });
});
