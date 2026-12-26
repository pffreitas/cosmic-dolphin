import { textStyle } from "@/constants/fonts";

it.each(["title1", "page", "lead", "title2", "title3"] as const)(
  "sets the %s title in a serif cut made for its size",
  (role) => {
    expect(textStyle(role).fontFamily).toMatch(/^CosmicReading\d+$/);
  },
);
