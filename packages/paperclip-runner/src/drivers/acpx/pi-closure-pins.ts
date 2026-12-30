/**
 * Candidate closure pins from the isolated npm lock and official Node 24.24.0.
 * Pi 1.8.0 uses the same npm graph on all three supported targets.
 * Native platform execution and paid qualification remain separately required.
 * Changing any package, helper, extension or bootstrap requires regenerating all
 * three pins. Never accept a digest supplied only by an installed manifest.
 */
export const PI_DISTRIBUTION_LOCK_SHA256 = "637d095ba5b8aa6f6716fe683655b035cff2a310f3a4303ffeb482ba9ca2435c";
export const PI_DISTRIBUTION_CLOSURE_SHA256 = Object.freeze({
  "darwin-arm64": "a21467aac5fe3039fa59baaf2c686e16b5d1a758625179f1ce1832be0909bb7e",
  "darwin-x64": "c0f5f687d24a6f9ed045241573f9060d7c51f89fc2f0df556d52aab79ba9b1a4",
  "linux-x64": "cc6010744498032137f6ad6a5c9f30955b78f40503028a613d930172cd778b4e",
});
