/** Some photos didn't upload. The save stopped there, so it's safe to try again. */
export class PhotosNotUploadedError extends Error {
  constructor(public readonly count: number) {
    super(`${count} photo(s) failed to upload`);
    this.name = "PhotosNotUploadedError";
  }
}
