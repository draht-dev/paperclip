export const KIMI_RUNTIME_VERSION = "2.3.3" as const;
export const KIMI_NODE_VERSION = "24.24.0" as const;
export const KIMI_DISTRIBUTION_LOCK_SHA256 = "75d7b8bf2e93809d860a4b4fac1afee1698f7c89508863f7deb335594604478c";
export const KIMI_NODE_DISTRIBUTIONS = Object.freeze({
  "darwin-arm64": Object.freeze({ archiveSha256: "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14", executableSha256: "83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37", executableSize: 122846176 }),
  "linux-x64": Object.freeze({ archiveSha256: "dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937", executableSha256: "33a44002e9325102d5c6b62ded489d780fa5de598991538bc3c83187718ce48f", executableSize: 126954960 }),
});

export const KIMI_DISTRIBUTION_CLOSURE_SHA256 = Object.freeze({
  "darwin-arm64": "f723c9c1a620287f6b8787da89fa4f6f6b21381e8e3571277c948558a4063209",
  "linux-x64": "3324539cefc788d832120651d95b85f7b1dff4df36b490bbefd40d47420a08d8",
});
