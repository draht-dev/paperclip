import { vi } from "vitest";

type ActivityRequest = (url: string, body: unknown) => Promise<{ data: unknown }>;

interface TeamsHttp {
  clone(...args: unknown[]): TeamsHttp;
  post: ActivityRequest;
  put: ActivityRequest;
}

// The SDK clones the HTTP client for each regional API and again when sending
// an activity. Keep both real clones and intercept only their final requests.
export function mockTeamsActivityHttp(adapter: unknown) {
  const { app } = adapter as {
    app: { api: { serviceUrl: string; http: TeamsHttp } };
  };
  const post = vi.fn<ActivityRequest>();
  const put = vi.fn<ActivityRequest>();
  function interceptClones(http: TeamsHttp) {
    const clone = http.clone.bind(http);
    vi.spyOn(http, "clone").mockImplementation((...args) => {
      const scoped = clone(...args);
      interceptClones(scoped);
      scoped.post = (url, body) => post(url, body);
      scoped.put = (url, body) => put(url, body);
      return scoped;
    });
  }
  interceptClones(app.api.http);
  return { app, post, put };
}
