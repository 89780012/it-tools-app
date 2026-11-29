import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/compat";
import Page from "../[locale]/tools/content-disposition-parser/page";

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
const input = () =>
  screen.getByLabelText("Content-Disposition header or value");
const change = (value: string) =>
  fireEvent.change(input(), { target: { value } });
const output = () =>
  screen.getByLabelText("Parsed header (JSON)") as HTMLTextAreaElement;
afterEach(() => vi.unstubAllGlobals());

describe("Content-Disposition page", () => {
  it("loads sample, shows decoded summary and clears stale results on edits and reset", () => {
    mount();
    click("Load example");
    click("Parse header");
    expect(JSON.parse(output().value).filename).toBe("报告-2026.pdf");
    expect(screen.getByTestId("disposition-filename")).toHaveTextContent(
      "报告-2026.pdf",
    );
    change("inline");
    expect(
      screen.queryByLabelText("Parsed header (JSON)"),
    ).not.toBeInTheDocument();
    click("Parse header");
    expect(screen.getByTestId("disposition-filename")).toHaveTextContent(
      "Not provided",
    );
    change('inline; filename=""');
    click("Parse header");
    expect(screen.getByTestId("disposition-filename")).toHaveTextContent(
      "Empty string",
    );
    click("Clear");
    expect(input()).toHaveValue("");
    expect(input()).toHaveFocus();
    expect(
      screen.queryByLabelText("Parsed header (JSON)"),
    ).not.toBeInTheDocument();
  });
  it("associates errors with the focused input and recovers without unsafe HTML", () => {
    mount();
    click("Parse header");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a Content-Disposition",
    );
    expect(input()).toHaveFocus();
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(input()).toHaveAttribute(
      "aria-describedby",
      "disposition-hint disposition-error",
    );
    change("attachment; filename=a; Filename=b");
    click("Parse header");
    expect(screen.getByRole("alert")).toHaveTextContent("must be unique");
    change('inline; filename="<img src=x onerror=alert(1)>"');
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    click("Parse header");
    expect(screen.getByTestId("disposition-filename")).toHaveTextContent(
      "<img src=x onerror=alert(1)>",
    );
    expect(document.querySelector("[data-tool] img")).toBeNull();
  });
  it("copies exact JSON, reports clipboard failure and resets feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mount();
    change("inline");
    click("Parse header");
    click("Copy");
    expect(writeText).toHaveBeenCalledWith(output().value);
    expect(await screen.findByText("Copied")).toBeVisible();
    writeText.mockRejectedValueOnce(new Error("denied"));
    click("Copy");
    expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change("attachment");
    click("Parse header");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
