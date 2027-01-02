export const KIMI_RUNTIME_VERSION = "2.3.3" as const;
export const KIMI_NODE_VERSION = "24.21.0" as const;
export const KIMI_DISTRIBUTION_LOCK_SHA256 = "75d7b8bf2e93809d860a4b4fac1afee1698f7c89508863f7deb335594604478c";
export const KIMI_NODE_DISTRIBUTIONS = Object.freeze({
  "darwin-arm64": Object.freeze({ archiveSha256: "bed7eea5325e1108f32ce5228ddd6a5f0f08a499ee42aa7442aea583702f6057", executableSha256: "e4b5a3af0e05c75de2eae013904145f40fe7fc2a6e6f17510128bf45cca4e79b", executableSize: 122129232 }),
  "linux-x64": Object.freeze({ archiveSha256: "6e1db87ef58b8819e5d5402eff1536491b18edd8eb7bee5ef7897876e88dc5ff", executableSha256: "7fde7b8afa198da66257f42ee2001d874c7355631e6d1579a5fb5ef1f246df4c", executableSize: 126595440 }),
});

export const KIMI_DISTRIBUTION_CLOSURE_SHA256 = Object.freeze({
  "darwin-arm64": "cadb3fa96168657e69cfe1c200558ba24c5a0b0632bb05df619365a977064095",
  "linux-x64": "c7917c5152c22edf5ab85bcbda3d37e1efd4c21cc266651025c44b2bca2b113c",
});
