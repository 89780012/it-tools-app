import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  parseContentDisposition as parse,
  DispositionError,
  DISPOSITION_EXAMPLE,
  DISPOSITION_MAX_INPUT,
  type DispositionErrorCode,
} from "../content-disposition";

function fails(input: string, code: DispositionErrorCode) {
  expect(() => parse(input)).toThrow(DispositionError);
  try {
    parse(input);
  } catch (error) {
    expect(error).toMatchObject({ code });
  }
}
describe("Content-Disposition response field", () => {
  it("decodes an international filename while retaining both parameters", () => {
    expect(parse(DISPOSITION_EXAMPLE)).toEqual({
      disposition: "attachment",
      filename: "报告-2026.pdf",
      filenameSource: "filename*",
      charset: "utf-8",
      language: "zh",
      parameters: [
        { name: "filename", value: "report-2026.pdf" },
        { name: "filename*", value: "UTF-8'zh'%E6%8A%A5%E5%91%8A-2026.pdf" },
      ],
    });
  });
  it.each(["attachment", "INLINE", "x-custom"])(
    "accepts %s without a filename",
    (input) => {
      expect(parse(input)).toEqual({
        disposition: input.toLowerCase(),
        filename: null,
        filenameSource: null,
        charset: null,
        language: null,
        parameters: [],
      });
    },
  );
  it("normalizes names, preserves order, unescapes quoted pairs and keeps percent/plus literal in plain names", () => {
    expect(
      parse(
        ' \tCoNtEnT-DiSpOsItIoN : ATTACHMENT\t; X = "a; b=\\\"c\\\"" ; FILENAME = "a%20b+c\\\\d.txt" \t',
      ),
    ).toMatchObject({
      disposition: "attachment",
      filename: "a%20b+c\\d.txt",
      filenameSource: "filename",
      parameters: [
        { name: "x", value: 'a; b="c"' },
        { name: "filename", value: "a%20b+c\\d.txt" },
      ],
    });
  });
  it.each([
    ["UTF-8''%e2%82%ac%20rates", "€ rates", "utf-8", ""],
    ["utf-8'en-US'a+b%2B%25.txt", "a+b+%.txt", "utf-8", "en-US"],
    ["ISO-8859-1'fr'caf%E9.txt", "café.txt", "iso-8859-1", "fr"],
    ["UTF-8''%F0%9F%92%A1.txt", "💡.txt", "utf-8", ""],
    ["UTF-8''%EF%BB%BFfile", "\uFEFFfile", "utf-8", ""],
    ["UTF-8''", "", "utf-8", ""],
  ])(
    "decodes %s in either parameter order",
    (extended, filename, charset, language) => {
      for (const suffix of [
        `filename=backup; filename*=${extended}`,
        `filename*=${extended}; FILENAME=backup`,
      ]) {
        expect(parse(`attachment; ${suffix}`)).toMatchObject({
          filename,
          filenameSource: "filename*",
          charset,
          language,
        });
      }
    },
  );
  it("distinguishes missing, empty and literal Latin-1 filenames without pretending to sanitize paths", () => {
    expect(parse('inline; filename=""').filename).toBe("");
    expect(parse('inline; filename="café.txt"').filename).toBe("café.txt");
    expect(parse('attachment; filename="../secret.txt"').filename).toBe(
      "../secret.txt",
    );
    expect(parse('attachment; filename="<script>.txt"').filename).toBe(
      "<script>.txt",
    );
    expect(
      parse("attachment; filename*0*=one; filename*1*=two").filename,
    ).toBeNull();
    expect(parse("x; __proto__=a; constructor=b").parameters).toHaveLength(2);
  });
  it.each(["", " \t "])("rejects empty input %j", (input) =>
    fails(input, "empty"),
  );
  it.each([
    "Content-Disposition:",
    "; filename=a",
    "attachment;",
    "attachment; filename",
    "attachment; =a",
    "attachment; filename=",
    "attachment; filename=a b",
    'attachment; filename="open',
    'attachment; filename="open\\',
    'attachment; filename="a"junk',
    "attachment, inline",
    "attachment; filename=a; ; x=b",
    "Content-Type: text/plain",
    'attachment; filename="报告.txt"',
  ])("rejects malformed syntax %j", (input) => fails(input, "syntax"));
  it.each([
    "attachment; a=1; A=2",
    "attachment; filename*=UTF-8''a; FILENAME*=UTF-8''b",
    "attachment; Filename=a; filename=b",
  ])("rejects duplicate names %j", (input) => fails(input, "duplicate"));
  it.each([
    "UTF-8'a",
    "UTF-8''abc%",
    "UTF-8''%Q0",
    "UTF-8''abc'def",
    "\"UTF-8''a\"",
    "UTF-8'en_US'a",
    "UTF-8''a*b",
  ])("rejects malformed extended value %j", (value) =>
    fails(`attachment; filename*=${value}`, "extended"),
  );
  it.each(["ASCII''a", "UTF-16''%00%41", "''abc"])(
    "rejects unsupported charset %j",
    (value) => fails(`attachment; filename*=${value}`, "charset"),
  );
  it.each(["%FF", "%C0%AF", "%E2%82", "%ED%A0%80", "%F4%90%80%80"])(
    "rejects invalid UTF-8 %s",
    (value) => fails(`attachment; filename*=UTF-8''${value}`, "encoding"),
  );
  it.each([
    "attachment\r\nX: evil",
    "attachment\n",
    'attachment; filename="a\x00b"',
    "attachment; filename*=UTF-8''a%0Ab",
    "attachment; filename*=ISO-8859-1''%80",
    'attachment; filename="a\tb"',
    "attachment; filename=\"\x85\"; filename*=UTF-8''ok",
  ])("rejects raw and decoded controls %j", (input) => fails(input, "control"));
  it("enforces size and parameter boundaries inclusively", () => {
    expect(parse("inline".padEnd(DISPOSITION_MAX_INPUT, " ")).disposition).toBe(
      "inline",
    );
    fails("inline".padEnd(DISPOSITION_MAX_INPUT + 1, " "), "inputLimit");
    const parameters = Array.from({ length: 64 }, (_, i) => `; p${i}=v`).join(
      "",
    );
    expect(parse("inline" + parameters).parameters).toHaveLength(64);
    fails("inline" + parameters + "; p64=v", "parameterLimit");
    const filename = "a".repeat(
      DISPOSITION_MAX_INPUT - 'attachment; filename=""'.length,
    );
    expect(parse(`attachment; filename="${filename}"`).filename).toBe(filename);
  });
  it("round-trips Unicode filenames against independent percent encoding", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.constantFrom(
            "a",
            " ",
            "+",
            "%",
            "é",
            "中",
            "💡",
            "ع",
            "ह",
            "한",
            "я",
            "\\",
            '"',
          ),
          { maxLength: 100 },
        ),
        (parts) => {
          const value = parts.join("");
          const encoded = encodeURIComponent(value).replace(
            /[!'()*]/g,
            (character) => "%" + character.charCodeAt(0).toString(16),
          );
          expect(
            parse(`attachment; filename*=UTF-8''${encoded}`).filename,
          ).toBe(value);
        },
      ),
      { numRuns: 300 },
    );
  });
});
