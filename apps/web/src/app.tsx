import { MetaProvider, Title } from "@solidjs/meta";
import { Router } from "@solidjs/router";
import { FileRoutes } from "@solidjs/start/router";
import { Suspense } from "solid-js";
import "./app.css";

export default function App() {
  return (
    <MetaProvider>
      <Title>PackageHub — Publish across registries</Title>
      <Router
        root={(props) => (
          <>
            <nav style="padding: 1rem 2rem; border-bottom: 1px solid #eee; display: flex; align-items: center; gap: 1rem;">
              <a href="/" style="display: inline-flex; align-items: center; gap: 0.5rem; font-weight: 650; text-decoration: none; color: inherit;">
                <img src="/logo.svg" alt="" width="28" height="28" style="display: block;" />
                <span>PackageHub</span>
              </a>
              <a href="/">Home</a>
              <a href="/dashboard">Dashboard</a>
              <a href="/org-icons">Organization icons</a>
              <a href="/registries">Registries</a>
            </nav>
            <main>
              <Suspense>{props.children}</Suspense>
            </main>
          </>
        )}
      >
        <FileRoutes />
      </Router>
    </MetaProvider>
  );
}
