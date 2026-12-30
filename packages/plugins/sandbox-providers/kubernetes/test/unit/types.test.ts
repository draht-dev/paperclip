import { describe, it, expect } from "vitest";
import { kubernetesProviderConfigSchema, parseKubernetesProviderConfig } from "../../src/types.js";

describe("kubernetesProviderConfigSchema", () => {
  it("accepts inCluster=true with no kubeconfig", () => {
    const parsed = parseKubernetesProviderConfig({ inCluster: true });
    expect(parsed.inCluster).toBe(true);
    expect(parsed.namespacePrefix).toBe("paperclip-");
    expect(parsed.imageAllowList).toEqual([]);
    expect(parsed.egressMode).toBe("standard");
    expect(parsed.jobTtlSecondsAfterFinished).toBe(900);
  });

  it("accepts only string values in annotations and adapter defaults", () => {
    const config = {
      inCluster: true,
      serviceAccountAnnotations: { "example.org/team": "ops" },
      adapters: [{ adapterType: "claude_local", defaultEnv: { LOG_LEVEL: "info" } }],
    };
    const parsed = parseKubernetesProviderConfig(config);
    expect(parsed.serviceAccountAnnotations).toEqual(config.serviceAccountAnnotations);
    expect(parsed.adapters?.[0]?.defaultEnv).toEqual({ LOG_LEVEL: "info" });
    expect(kubernetesProviderConfigSchema.safeParse({
      ...config, serviceAccountAnnotations: { team: 42 },
    }).success).toBe(false);
    expect(kubernetesProviderConfigSchema.safeParse({
      ...config, adapters: [{ adapterType: "claude_local", defaultEnv: { LOG_LEVEL: false } }],
    }).success).toBe(false);
  });

  it("accepts inline kubeconfig", () => {
    const parsed = parseKubernetesProviderConfig({
      inCluster: false,
      kubeconfig: "apiVersion: v1\nkind: Config\n",
    });
    expect(parsed.kubeconfig).toContain("apiVersion");
  });

  it("rejects when neither inCluster nor any kubeconfig source is set", () => {
    expect(() => parseKubernetesProviderConfig({ inCluster: false })).toThrow(
      /requires one of `inCluster` or `kubeconfig`/,
    );
  });

  it("rejects invalid companySlug", () => {
    expect(() =>
      parseKubernetesProviderConfig({ inCluster: true, companySlug: "INVALID UPPER" }),
    ).toThrow();
  });

  it("rejects egressAllowCidrs entries that are not valid CIDR", () => {
    expect(() =>
      parseKubernetesProviderConfig({ inCluster: true, egressAllowCidrs: ["not-a-cidr"] }),
    ).toThrow(/CIDR/i);
  });
});
