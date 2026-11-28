import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { appendSpoken, useDictation } from "@/components/somban/useDictation";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

class FakeRecognition {
  static last: FakeRecognition;
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn(() => this.onend?.());
  constructor() {
    FakeRecognition.last = this;
  }
  hear(transcript: string, isFinal: boolean) {
    this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript } }] });
  }
}

beforeEach(() => vi.stubGlobal("webkitSpeechRecognition", FakeRecognition));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("adds a phrase after typed text with one space", () => {
  expect(appendSpoken("", " សួស្តី ")).toBe("សួស្តី");
  expect(appendSpoken("សួស្តី", "បង")).toBe("សួស្តី បង");
  expect(appendSpoken("សួស្តី\n", "បង")).toBe("សួស្តី\nបង");
  expect(appendSpoken("សួស្តី", "  ")).toBe("សួស្តី");
});

it("listens in Khmer, shows unfinished words and passes on only finished phrases", () => {
  const onPhrase = vi.fn();
  const { result } = renderHook(() => useDictation(onPhrase));
  act(() => result.current.toggle());
  expect(FakeRecognition.last.lang).toBe("km-KH");
  expect(result.current.listening).toBe(true);

  act(() => FakeRecognition.last.hear("សួស", false));
  expect(result.current.interim).toBe("សួស");
  expect(onPhrase).not.toHaveBeenCalled();

  act(() => FakeRecognition.last.hear("សួស្តី", true));
  expect(onPhrase).toHaveBeenCalledExactlyOnceWith("សួស្តី");
  expect(result.current.interim).toBe("");

  act(() => result.current.toggle());
  expect(FakeRecognition.last.stop).toHaveBeenCalled();
  expect(result.current.listening).toBe(false);
});

it("drops late words after cancel, and can start again", () => {
  const onPhrase = vi.fn();
  const { result } = renderHook(() => useDictation(onPhrase));
  act(() => result.current.toggle());
  const first = FakeRecognition.last;
  act(() => result.current.cancel());
  expect(first.abort).toHaveBeenCalled();
  act(() => first.hear("យឺត", true));
  expect(onPhrase).not.toHaveBeenCalled();

  act(() => result.current.toggle());
  expect(FakeRecognition.last).not.toBe(first);
  expect(result.current.listening).toBe(true);
});

it("turns the microphone off when the chat closes", () => {
  const { result, unmount } = renderHook(() => useDictation(vi.fn()));
  act(() => result.current.toggle());
  unmount();
  expect(FakeRecognition.last.abort).toHaveBeenCalled();
});

it("explains a refused microphone", () => {
  const { result } = renderHook(() => useDictation(vi.fn()));
  act(() => result.current.toggle());
  act(() => {
    FakeRecognition.last.onerror?.({ error: "not-allowed" });
    FakeRecognition.last.onend?.();
  });
  expect(toast.error).toHaveBeenCalledOnce();
  expect(result.current.listening).toBe(false);
});

it("says so when the browser has no speech input", () => {
  vi.stubGlobal("webkitSpeechRecognition", undefined);
  const { result } = renderHook(() => useDictation(vi.fn()));
  act(() => result.current.toggle());
  expect(toast.error).toHaveBeenCalledOnce();
  expect(result.current.listening).toBe(false);
});
