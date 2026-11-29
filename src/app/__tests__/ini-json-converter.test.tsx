import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/compat";
import Page from "../[locale]/tools/ini-json-converter/page";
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
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const output = () =>
  screen.getByLabelText("Conversion result") as HTMLTextAreaElement;
afterEach(() => vi.unstubAllGlobals());
describe("INI converter page", () => {
  it("loads examples in both directions, invalidates results and clears with focus", () => {
    mount();
    click("Load example");
    click("Convert");
    expect(JSON.parse(output().value).server.port).toBe("8080");
    change("Conversion direction", "toIni");
    expect(
      screen.queryByLabelText("Conversion result"),
    ).not.toBeInTheDocument();
    click("Load example");
    click("Convert");
    expect(output().value).toContain('port="8080"');
    change("Configuration input", "a=1");
    expect(
      screen.queryByLabelText("Conversion result"),
    ).not.toBeInTheDocument();
    click("Clear");
    expect(screen.getByLabelText("Configuration input")).toHaveValue("");
    expect(screen.getByLabelText("Configuration input")).toHaveFocus();
    expect(screen.getByLabelText("Conversion direction")).toHaveValue("toJson");
  });
  it("associates errors and line numbers with the input and recovers on editing", () => {
    mount();
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a configuration.",
    );
    const input = screen.getByLabelText("Configuration input");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "ini-hint ini-error");
    expect(input).toHaveFocus();
    change("Configuration input", "a=1\na=2");
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Line 2: Duplicate key",
    );
    change("Configuration input", "a=2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    click("Convert");
    expect(JSON.parse(output().value)).toEqual({ a: "2" });
    change("Conversion direction", "toIni");
    change("Configuration input", '{"a":2}');
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent("Use a JSON object");
    expect(
      screen.queryByLabelText("Conversion result"),
    ).not.toBeInTheDocument();
  });
  it("copies exact output, handles clipboard failure and resets feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mount();
    change("Configuration input", "a=1");
    click("Convert");
    click("Copy");
    expect(writeText).toHaveBeenCalledWith('{\n  "a": "1"\n}');
    expect(await screen.findByRole("status")).toHaveTextContent("Copied");
    writeText.mockRejectedValueOnce(new Error("denied"));
    click("Copy");
    expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change("Configuration input", "a=2");
    click("Convert");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
