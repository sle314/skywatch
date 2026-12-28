/** Hands a file to the device's share sheet. */
export const shareFile = (file: File, title: string) => navigator.share({ files: [file], title });

const REVOKE_AFTER_MS = 40_000;

/** Saves a file as a download. */
export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari can start reading a download's blob tasks later, so freeing it soon saves nothing.
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Whether a share failed because the visitor closed the sheet. */
export const sharingCancelled = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

/** Whether a share was refused for want of a recent tap. */
export const sharingRefused = (error: unknown) =>
  error instanceof DOMException && error.name === "NotAllowedError";
