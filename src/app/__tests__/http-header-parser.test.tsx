import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/compat";
import Page from "../[locale]/tools/http-header-parser/page";
const mount = () =>
  render(
    <MemoryRouter>
      <LocaleProvider locale="en">
        <Page />
      </LocaleProvider>
    </MemoryRouter>,
  );
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const change = (value: string) =>
  fireEvent.change(screen.getByLabelText("Raw HTTP headers"), {
    target: { value },
  });
const output = () =>
  screen.getByLabelText("Headers JSON") as HTMLTextAreaElement;
afterEach(() => vi.unstubAllGlobals());

describe("HTTP header parser page", () => {
  it("loads example, changes output structure immediately, invalidates on edits and clears with focus", () => {
    mount();
    click("Load example");
    click("Parse headers");
    expect(JSON.parse(output().value).headers).toHaveLength(6);
    expect(
      screen.getByText("Header fields: 6; distinct names: 5"),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText("JSON structure"), {
      target: { value: "grouped" },
    });
    expect(JSON.parse(output().value).headers["set-cookie"]).toHaveLength(2);
    change("A: b");
    expect(screen.queryByLabelText("Headers JSON")).not.toBeInTheDocument();
    click("Parse headers");
    expect(JSON.parse(output().value).headers).toEqual({ a: ["b"] });
    click("Clear");
    expect(screen.getByLabelText("Raw HTTP headers")).toHaveValue("");
    expect(screen.getByLabelText("Raw HTTP headers")).toHaveFocus();
    expect(screen.getByLabelText("JSON structure")).toHaveValue("ordered");
    expect(screen.queryByLabelText("Headers JSON")).not.toBeInTheDocument();
  });
  it("associates errors with input, focuses, removes stale output and recovers", () => {
    mount();
    click("Parse headers");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter an HTTP header block.",
    );
    const input = screen.getByLabelText("Raw HTTP headers");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "headers-hint headers-error",
    );
    change("X: y\n bad");
    click("Parse headers");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Line 2: Lines beginning",
    );
    change("X: y");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "false");
    click("Parse headers");
    expect(output()).toBeVisible();
    change("Bad Name: value");
    click("Parse headers");
    expect(screen.queryByLabelText("Headers JSON")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Line 1: Expected Name: value",
    );
    click("Load example");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("copies exact JSON, handles failure and resets feedback when format changes", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mount();
    change("X: y");
    click("Parse headers");
    const expected = output().value;
    click("Copy");
    expect(writeText).toHaveBeenCalledWith(expected);
    expect(await screen.findByRole("status")).toHaveTextContent("Copied");
    writeText.mockRejectedValueOnce(new Error("denied"));
    click("Copy");
    expect(await screen.findByText(/Copy failed/)).toBeVisible();
    fireEvent.change(screen.getByLabelText("JSON structure"), {
      target: { value: "grouped" },
    });
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
