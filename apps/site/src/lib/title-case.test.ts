import { describe, expect, it } from "vitest";
import { titleCase } from "./title-case.ts";

describe("titleCase", () => {
  it.each([
    ["creative design across formats and industries", "Creative Design Across Formats and Industries"],
    ["your global white-label design & creative production partner.", "Your Global White-Label Design & Creative Production Partner."],
    ["one creative partner. a connected design ecosystem.", "One Creative Partner. A Connected Design Ecosystem."],
    ["what is it for", "What Is It For"], // last word capitalised even if small
    ["the brief: a page in the life", "The Brief: A Page in the Life"],
    ["files for JOB-0142 and 24pp edition", "Files for JOB-0142 and 24pp Edition"], // codes untouched
    ["“quoted” headline", "“Quoted” Headline"],
  ])("%s", (input, expected) => {
    expect(titleCase(input)).toBe(expected);
  });
});
