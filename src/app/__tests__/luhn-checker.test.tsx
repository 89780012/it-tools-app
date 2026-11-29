import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/compat";
import Page from "../[locale]/tools/luhn-checker/page";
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
  fireEvent.change(screen.getByLabelText("Numbers, one per line"), {
    target: { value },
  });
const output = () =>
  screen.getByLabelText("Results (TSV)") as HTMLTextAreaElement;
const select = (value: string) =>
  fireEvent.change(screen.getByLabelText("Operation"), { target: { value } });
afterEach(() => vi.unstubAllGlobals());

describe("Luhn checker page", () => {
  it("validates sample, clears stale results on edit/mode change and loads a generation sample", () => {
    mount();
    click("Load example");
    click("Calculate");
    expect(screen.getByText("Checked: 3; passed: 2; failed: 1")).toBeVisible();
    expect(output().value).toContain("2\t79927398714\t4\t3\tFail");
    select("generate");
    expect(screen.queryByLabelText("Results (TSV)")).not.toBeInTheDocument();
    click("Load example");
    click("Calculate");
    expect(output().value).toContain("1\t7992739871\t3\t79927398713");
    change("0");
    expect(screen.queryByLabelText("Results (TSV)")).not.toBeInTheDocument();
    click("Calculate");
    expect(output().value).toContain("1\t0\t0\t00");
    click("Clear");
    expect(screen.getByLabelText("Numbers, one per line")).toHaveValue("");
    expect(screen.getByLabelText("Numbers, one per line")).toHaveFocus();
    expect(screen.getByLabelText("Operation")).toHaveValue("validate");
    expect(screen.queryByLabelText("Results (TSV)")).not.toBeInTheDocument();
  });
  it("links errors to the focused input, reports physical line and recovers", () => {
    mount();
    click("Calculate");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter at least one number.",
    );
    const input = screen.getByLabelText("Numbers, one per line");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "luhn-hint luhn-error");
    change("00\n\n12a");
    click("Calculate");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Line 3: Use ASCII digits",
    );
    change("00");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "false");
    click("Calculate");
    expect(output().value).toContain("1\t00\t0\t0\tPass");
  });
  it("copies exact results, handles clipboard failure and resets feedback on edits", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mount();
    change("00");
    click("Calculate");
    click("Copy");
    expect(writeText).toHaveBeenCalledWith(output().value);
    expect(await screen.findByText("Copied")).toBeVisible();
    writeText.mockRejectedValueOnce(new Error("denied"));
    click("Copy");
    expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change("18");
    click("Calculate");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
