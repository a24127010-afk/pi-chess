import { describe, expect, it } from "vitest";
import { translateText } from "./i18n";

describe("Arabic and English localization", () => {
  it("translates a complete Arabic interface label into English", () => {
    expect(translateText("اللعب الجماعي", "en")).toBe("Multiplayer");
  });

  it("translates a complete English label back into Arabic", () => {
    expect(translateText("Multiplayer", "ar")).toBe("اللعب الجماعي");
  });

  it("translates dynamic text while preserving its changing value", () => {
    expect(translateText("نقلة الكمبيوتر: e4", "en")).toBe("Computer move: e4");
    expect(translateText("Computer move: e4", "ar")).toBe("نقلة الكمبيوتر: e4");
  });

  it("does not alter text that is already in the selected language", () => {
    expect(translateText("Chess is ready", "en")).toBe("Chess is ready");
  });

  it("localizes incoming challenge notifications with a changing count", () => {
    expect(translateText("لديك 3 تحديات واردة بانتظار ردك.", "en")).toBe("You have 3 Incoming challenges waiting for your response.");
    expect(translateText("You have 2 Incoming challenges waiting for your response.", "ar")).toBe("لديك 2 تحديات واردة بانتظار ردك.");
  });

  it("localizes the browser page title", () => {
    expect(translateText("PiChess — العب الشطرنج مع العالم", "en")).toBe("PiChess — Play Chess with the World");
  });
});
