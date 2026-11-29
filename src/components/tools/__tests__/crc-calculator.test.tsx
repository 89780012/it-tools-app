import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { LocaleProvider } from "@/i18n/compat";
import { CrcCalculator } from "../crc-calculator";

afterEach(cleanup);
function mount() {
  render(
    <MemoryRouter>
      <LocaleProvider locale="en">
        <CrcCalculator />
      </LocaleProvider>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Input type"), {
    target: { value: "file" },
  });
}
function choose(file: File) {
  fireEvent.change(screen.getByLabelText("Choose a file"), {
    target: { files: [file] },
  });
}
describe("CRC asynchronous file handling", () => {
  it("does not publish a stale checksum after switching mode during a file read", async () => {
    mount();
    let finish!: (value: ArrayBuffer) => void;
    const file = new File([], "deferred.bin");
    Object.defineProperty(file, "arrayBuffer", {
      value: () =>
        new Promise<ArrayBuffer>((resolve) => {
          finish = resolve;
        }),
    });
    choose(file);
    fireEvent.click(
      screen.getByRole("button", { name: "Calculate checksums" }),
    );
    expect(screen.getByRole("button", { name: "Calculating…" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Input type"), {
      target: { value: "text" },
    });
    fireEvent.change(screen.getByLabelText("Text"), {
      target: { value: "123456789" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Calculate checksums" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("crc32-hex")).toHaveTextContent("CBF43926"),
    );
    await act(async () => finish(new Uint8Array([0]).buffer));
    expect(screen.getByTestId("crc32-hex")).toHaveTextContent("CBF43926");
    expect(screen.getByTestId("crc-bytes")).toHaveTextContent("9");
  });
  it("reports a read failure, focuses the file field and allows a subsequent successful calculation", async () => {
    mount();
    const file = new File([], "unreadable.bin");
    Object.defineProperty(file, "arrayBuffer", {
      value: () => Promise.reject(new Error("unavailable")),
    });
    choose(file);
    fireEvent.click(
      screen.getByRole("button", { name: "Calculate checksums" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The file could not be read. Choose it again.",
      ),
    );
    expect(screen.getByLabelText("Choose a file")).toHaveFocus();
    expect(screen.queryByTestId("tool-output")).not.toBeInTheDocument();
    const valid = new File([], "empty.bin");
    Object.defineProperty(valid, "arrayBuffer", {
      value: () => Promise.resolve(new ArrayBuffer(0)),
    });
    choose(valid);
    fireEvent.click(
      screen.getByRole("button", { name: "Calculate checksums" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("crc32c-hex")).toHaveTextContent("00000000"),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
