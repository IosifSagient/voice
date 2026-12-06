import { File } from "expo-file-system";
import { deleteRecording } from "../src/services/recordingFiles";

const mockDelete = jest.fn();
let mockExists = true;
jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    get exists() {
      return mockExists;
    },
    delete: mockDelete,
  })),
}));

const MockFile = File as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockExists = true;
});

describe("deleteRecording", () => {
  it("deletes the file at the uri", () => {
    deleteRecording("file:///cache/ExpoAudio/recording-1.m4a");

    expect(MockFile).toHaveBeenCalledWith("file:///cache/ExpoAudio/recording-1.m4a");
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });

  it("skips a file that is already gone", () => {
    mockExists = false;
    deleteRecording("file:///cache/ExpoAudio/recording-1.m4a");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("never throws, and logs the failure with its source", () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("read-only");
    mockDelete.mockImplementationOnce(() => {
      throw failure;
    });

    expect(() => deleteRecording("file:///cache/ExpoAudio/recording-1.m4a")).not.toThrow();
    expect(consoleError).toHaveBeenCalledWith(
      "[recordingFiles:deleteRecording] failed to delete recording",
      failure,
    );
    consoleError.mockRestore();
  });
});
