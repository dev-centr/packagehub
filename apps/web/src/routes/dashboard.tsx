import { Title } from "@solidjs/meta";

export default function Dashboard() {
  return (
    <>
      <Title>Dashboard — PackageHub</Title>
      <h1>Dashboard</h1>
      <p>Connect your GitHub repos and package registries here.</p>
      <p>
        (Placeholder: OAuth, repo list, registry connections, and managed
        workflow triggers will go here.)
      </p>
      <p>
        <a href="/org-icons">Configure organization icon source (<code>/.well-known/identity.json</code>)</a>
      </p>
    </>
  );
}
