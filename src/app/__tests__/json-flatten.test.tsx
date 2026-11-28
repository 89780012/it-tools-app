import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/compat";
import Page from "../[locale]/tools/json-flatten/page";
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
afterEach(() => vi.unstubAllGlobals());
describe("JSON flatten page", () => {
  it("converts both examples, invalidates results and resets controls and focus", () => {
    mount();
    click("Load example");
    click("Convert");
    expect(
      (screen.getByLabelText("Result JSON") as HTMLTextAreaElement).value,
    ).toContain("9007199254740993");
    expect(screen.getByText("Path entries: 5")).toBeVisible();
    change("Operation", "unflatten");
    expect(screen.queryByLabelText("Result JSON")).not.toBeInTheDocument();
    click("Load example");
    change("Output format", "compact");
    click("Convert");
    expect(screen.getByLabelText("Result JSON")).toHaveValue(
      '{"user":{"name":"Ada","active":false},"a/b":{"~key":9007199254740993},"items":[{"id":1},2],"empty":{}}',
    );
    change("Output format", "4");
    expect(screen.queryByLabelText("Result JSON")).not.toBeInTheDocument();
    click("Clear");
    expect(screen.getByLabelText("Input JSON")).toHaveValue("");
    expect(screen.getByLabelText("Input JSON")).toHaveFocus();
    expect(screen.getByLabelText("Operation")).toHaveValue("flatten");
    expect(screen.getByLabelText("Output format")).toHaveValue("2");
  });
  it("associates errors with input, focuses it and recovers after edits", () => {
    mount();
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter JSON to convert.",
    );
    expect(screen.getByLabelText("Input JSON")).toHaveAttribute(
      "aria-describedby",
      "flatten-hint flatten-error",
    );
    expect(screen.getByLabelText("Input JSON")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Input JSON")).toHaveFocus();
    change("Input JSON", "{");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid JSON");
    change("Operation", "unflatten");
    change("Input JSON", '{"/a":1,"/a/b":2}');
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent(
      'Overlapping paths at "/a/b"',
    );
    change("Input JSON", '{"/a":null}');
    click("Convert");
    expect(screen.getByLabelText("Result JSON")).toHaveValue(
      '{\n  "a": null\n}',
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    change("Input JSON", "{}");
    expect(screen.queryByLabelText("Result JSON")).not.toBeInTheDocument();
  });
  it("copies exact precision-preserving output and handles clipboard failure", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mount();
    change("Input JSON", '{"a":9007199254740993}');
    change("Output format", "compact");
    click("Convert");
    click("Copy");
    expect(writeText).toHaveBeenCalledWith('{"/a":9007199254740993}');
    expect(await screen.findByRole("status")).toHaveTextContent("Copied");
    writeText.mockRejectedValueOnce(new Error("denied"));
    click("Copy");
    expect(await screen.findByText(/Copy failed/)).toBeVisible();
    click("Load example");
    click("Convert");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
