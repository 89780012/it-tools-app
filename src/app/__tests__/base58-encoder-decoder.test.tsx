import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/compat";
import Page from "../[locale]/tools/base58-encoder-decoder/page";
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
const output = () => screen.getByLabelText("Conversion result");
afterEach(() => vi.unstubAllGlobals());
describe("Base58 page", () => {
  it("runs examples, invalidates stale results, selects alphabets and clears with focus", () => {
    mount();
    click("Load example");
    click("Convert");
    expect(output()).toHaveValue("2NEpo7TZRRrLZSi2U");
    change("Operation", "decode");
    expect(
      screen.queryByLabelText("Conversion result"),
    ).not.toBeInTheDocument();
    click("Load example");
    click("Convert");
    expect(output()).toHaveValue("Hello World!");
    change("Alphabet", "flickr");
    expect(
      screen.queryByLabelText("Conversion result"),
    ).not.toBeInTheDocument();
    click("Load example");
    click("Convert");
    expect(output()).toHaveValue("Hello World!");
    change("Byte representation", "hex");
    click("Convert");
    expect(output()).toHaveValue("48656c6c6f20576f726c6421");
    change("Operation", "encode");
    click("Load example");
    click("Convert");
    expect((output() as HTMLTextAreaElement).value).toMatch(/^11/);
    click("Clear");
    expect(screen.getByLabelText("Input data")).toHaveValue("");
    expect(screen.getByLabelText("Input data")).toHaveFocus();
    expect(screen.getByLabelText("Operation")).toHaveValue("encode");
    expect(screen.getByLabelText("Byte representation")).toHaveValue("text");
    expect(screen.getByLabelText("Alphabet")).toHaveValue("bitcoin");
    expect(
      screen.queryByLabelText("Conversion result"),
    ).not.toBeInTheDocument();
  });
  it("shows accessible errors and recovers from non-UTF-8 in hex mode", () => {
    mount();
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter data to convert.",
    );
    expect(screen.getByLabelText("Input data")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Input data")).toHaveAttribute(
      "aria-describedby",
      "b58-hint b58-error",
    );
    expect(screen.getByLabelText("Input data")).toHaveFocus();
    change("Operation", "decode");
    change("Input data", "110");
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent("position 3");
    change("Input data", "5Q");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    click("Convert");
    expect(screen.getByRole("alert")).toHaveTextContent("not valid UTF-8");
    change("Byte representation", "hex");
    click("Convert");
    expect(output()).toHaveValue("ff");
  });
  it("copies exact output, handles failure and resets feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mount();
    click("Load example");
    click("Convert");
    click("Copy");
    expect(writeText).toHaveBeenCalledWith("2NEpo7TZRRrLZSi2U");
    expect(await screen.findByRole("status")).toHaveTextContent("Copied");
    writeText.mockRejectedValueOnce(new Error("denied"));
    click("Copy");
    expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change("Input data", "test");
    click("Convert");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
